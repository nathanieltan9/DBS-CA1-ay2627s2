-- ST0525 DBS CA1: combined database setup and verification.
-- Contains all SQL additions previously supplied in scripts 01 and 02.
-- Prerequisite: restore the supplied database containing its five original tables.
-- Run this WHOLE file in pgAdmin Query Tool for a fresh restored ecommerce DB.
-- If you already ran both earlier scripts successfully, no further run is needed.
-- Existing review/comment tables cause a safe stop; no tables/data are dropped.
-- This file preserves the supplied five schemas and does not include their seed data.
-- Actor IDs passed to functions must come from verified login tokens in the app.
-- pgAdmin tests use trusted, explicitly supplied member IDs.

BEGIN;

-- SECTION 1: CREATE REVIEW AND COMMENT TABLES, CONSTRAINTS, AND INDEXES
DO $$
DECLARE
    v_table_name TEXT;
BEGIN
    FOREACH v_table_name IN ARRAY ARRAY[
        'public.member_role', 'public.member', 'public.product',
        'public.sale_order', 'public.sale_order_item'
    ]
    LOOP
        IF to_regclass(v_table_name) IS NULL THEN
            RAISE EXCEPTION 'Required table % is missing. Connect to the restored ecommerce database.', v_table_name;
        END IF;
    END LOOP;

    IF to_regclass('public.review') IS NOT NULL
       OR to_regclass('public.comment') IS NOT NULL THEN
        RAISE EXCEPTION 'A review or comment table already exists. Stop and inspect it before applying this script.';
    END IF;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE public.review (
    id SERIAL,
    member_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    rating SMALLINT NOT NULL,
    review_text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT review_pkey PRIMARY KEY (id),
    CONSTRAINT review_member_product_key UNIQUE (member_id, product_id),
    CONSTRAINT review_member_fkey FOREIGN KEY (member_id)
        REFERENCES public.member (id) ON DELETE NO ACTION,
    CONSTRAINT review_product_fkey FOREIGN KEY (product_id)
        REFERENCES public.product (id) ON DELETE NO ACTION,
    CONSTRAINT review_rating_check CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT review_text_check CHECK (
        char_length(review_text) BETWEEN 1 AND 2000
        AND review_text ~ '[^[:space:]]'
        AND review_text = regexp_replace(
            review_text, '^[[:space:]]+|[[:space:]]+$', '', 'g'
        )
    ),
    CONSTRAINT review_timestamps_check CHECK (updated_at >= created_at)
);

CREATE TABLE public.comment (
    id SERIAL,
    review_id INTEGER NOT NULL,
    member_id INTEGER NOT NULL,
    parent_comment_id INTEGER,
    comment_text TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ,

    CONSTRAINT comment_pkey PRIMARY KEY (id),
    CONSTRAINT comment_id_review_key UNIQUE (id, review_id),
    CONSTRAINT comment_review_fkey FOREIGN KEY (review_id)
        REFERENCES public.review (id) ON DELETE CASCADE,
    CONSTRAINT comment_member_fkey FOREIGN KEY (member_id)
        REFERENCES public.member (id) ON DELETE NO ACTION,
    CONSTRAINT comment_parent_review_fkey FOREIGN KEY (parent_comment_id, review_id)
        REFERENCES public.comment (id, review_id) ON DELETE NO ACTION,
    CONSTRAINT comment_not_own_parent_check CHECK (
        parent_comment_id IS NULL OR parent_comment_id <> id
    ),
    CONSTRAINT comment_state_check CHECK (
        (
            deleted_at IS NULL
            AND comment_text IS NOT NULL
            AND char_length(comment_text) BETWEEN 1 AND 1000
            AND comment_text ~ '[^[:space:]]'
            AND comment_text = regexp_replace(
                comment_text, '^[[:space:]]+|[[:space:]]+$', '', 'g'
            )
        )
        OR (deleted_at IS NOT NULL AND comment_text IS NULL)
    ),
    CONSTRAINT comment_timestamps_check CHECK (
        deleted_at IS NULL OR deleted_at >= created_at
    )
);

CREATE INDEX review_product_display_idx
    ON public.review (product_id, updated_at DESC, id DESC);

CREATE INDEX comment_review_display_idx
    ON public.comment (review_id, created_at, id);

CREATE INDEX comment_parent_idx
    ON public.comment (parent_comment_id);

CREATE INDEX comment_member_idx
    ON public.comment (member_id);

-- SECTION 2: DATABASE FUNCTIONS
-- Shared validation helper; this validates identity existence, not login tokens.
CREATE OR REPLACE FUNCTION public._ca1_require_member(p_member_id INTEGER)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
    IF p_member_id IS NULL OR p_member_id <= 0 THEN
        RAISE EXCEPTION 'A valid member ID is required.' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.member AS m WHERE m.id = p_member_id) THEN
        RAISE EXCEPTION 'Member not found.' USING ERRCODE = 'P0002';
    END IF;
END;
$$;

-- 1. CREATE REVIEW: one current review per member/product pair.
-- NUMERIC preserves fractional input so validation rejects it before SMALLINT conversion.
CREATE OR REPLACE FUNCTION public.create_review(
    p_member_id INTEGER, p_product_id INTEGER,
    p_rating NUMERIC, p_review_text TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_text TEXT;
    v_id INTEGER;
    v_constraint TEXT;
BEGIN
    PERFORM public._ca1_require_member(p_member_id);
    IF p_product_id IS NULL OR p_product_id <= 0 THEN
        RAISE EXCEPTION 'A valid product ID is required.' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.product AS p WHERE p.id = p_product_id) THEN
        RAISE EXCEPTION 'Product not found.' USING ERRCODE = 'P0002';
    END IF;
    IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 OR p_rating <> trunc(p_rating) THEN
        RAISE EXCEPTION 'Rating must be a whole number from 1 to 5.' USING ERRCODE = '22023';
    END IF;
    v_text := regexp_replace(p_review_text, '^[[:space:]]+|[[:space:]]+$', '', 'g');
    IF v_text IS NULL OR char_length(v_text) NOT BETWEEN 1 AND 2000 THEN
        RAISE EXCEPTION 'Review text must contain 1 to 2000 characters.' USING ERRCODE = '22023';
    END IF;

    -- Lock one qualifying purchase until this transaction completes so it cannot
    -- be removed or changed out of COMPLETED while the review is being created.
    PERFORM so.id
    FROM public.sale_order AS so
    JOIN public.sale_order_item AS soi ON soi.sale_order_id = so.id
    WHERE so.member_id = p_member_id
      AND so.status = 'COMPLETED'
      AND soi.product_id = p_product_id
    LIMIT 1
    FOR SHARE OF so, soi;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'You may review this product only after an order containing it is completed.'
            USING ERRCODE = '42501';
    END IF;

    BEGIN
        INSERT INTO public.review (member_id, product_id, rating, review_text, created_at, updated_at)
        VALUES (p_member_id, p_product_id, p_rating::SMALLINT, v_text, statement_timestamp(), statement_timestamp())
        RETURNING id INTO v_id;
    EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
        IF v_constraint = 'review_member_product_key' THEN
            RAISE EXCEPTION 'You already reviewed this product. Update your existing review instead.'
                USING ERRCODE = '23505';
        END IF;
        RAISE;
    END;
    RETURN v_id;
END;
$$;

-- 2. UPDATE REVIEW: only the author can change rating/text.
CREATE OR REPLACE FUNCTION public.update_review(
    p_member_id INTEGER, p_review_id INTEGER,
    p_rating NUMERIC, p_review_text TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_owner INTEGER;
    v_text TEXT;
BEGIN
    PERFORM public._ca1_require_member(p_member_id);
    IF p_review_id IS NULL OR p_review_id <= 0 THEN
        RAISE EXCEPTION 'A valid review ID is required.' USING ERRCODE = '22023';
    END IF;
    SELECT r.member_id INTO v_owner
    FROM public.review AS r WHERE r.id = p_review_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Review not found.' USING ERRCODE = 'P0002';
    END IF;
    IF v_owner <> p_member_id THEN
        RAISE EXCEPTION 'You may update only your own reviews.' USING ERRCODE = '42501';
    END IF;
    IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 OR p_rating <> trunc(p_rating) THEN
        RAISE EXCEPTION 'Rating must be a whole number from 1 to 5.' USING ERRCODE = '22023';
    END IF;
    v_text := regexp_replace(p_review_text, '^[[:space:]]+|[[:space:]]+$', '', 'g');
    IF v_text IS NULL OR char_length(v_text) NOT BETWEEN 1 AND 2000 THEN
        RAISE EXCEPTION 'Review text must contain 1 to 2000 characters.' USING ERRCODE = '22023';
    END IF;
    UPDATE public.review AS r
    SET rating = p_rating::SMALLINT, review_text = v_text,
        updated_at = GREATEST(clock_timestamp(), r.created_at)
    WHERE r.id = p_review_id;
    RETURN p_review_id;
END;
$$;

-- 3. DELETE REVIEW: the table's foreign key removes its entire comment thread.
CREATE OR REPLACE FUNCTION public.delete_review(p_member_id INTEGER, p_review_id INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_owner INTEGER;
BEGIN
    PERFORM public._ca1_require_member(p_member_id);
    IF p_review_id IS NULL OR p_review_id <= 0 THEN
        RAISE EXCEPTION 'A valid review ID is required.' USING ERRCODE = '22023';
    END IF;
    SELECT r.member_id INTO v_owner
    FROM public.review AS r WHERE r.id = p_review_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Review not found.' USING ERRCODE = 'P0002';
    END IF;
    IF v_owner <> p_member_id THEN
        RAISE EXCEPTION 'You may delete only your own reviews.' USING ERRCODE = '42501';
    END IF;
    DELETE FROM public.review AS r WHERE r.id = p_review_id;
    RETURN p_review_id;
END;
$$;

-- 4. GET REVIEWS: retrieves only the acting member's reviews.
CREATE OR REPLACE FUNCTION public.get_reviews(p_member_id INTEGER)
RETURNS TABLE (
    id INTEGER, member_id INTEGER, member_username VARCHAR(50),
    product_id INTEGER, product_name VARCHAR(255), rating SMALLINT,
    review_text TEXT, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM public._ca1_require_member(p_member_id);
    RETURN QUERY
    SELECT r.id, r.member_id, m.username, r.product_id, p.name,
           r.rating, r.review_text, r.created_at, r.updated_at
    FROM public.review AS r
    JOIN public.member AS m ON m.id = r.member_id
    JOIN public.product AS p ON p.id = r.product_id
    WHERE r.member_id = p_member_id
    ORDER BY r.updated_at DESC, r.id DESC;
END;
$$;

-- Display helper for the product details page; distinct from get_reviews.
CREATE OR REPLACE FUNCTION public.get_product_reviews(p_product_id INTEGER)
RETURNS TABLE (
    id INTEGER, member_id INTEGER, member_username VARCHAR(50),
    product_id INTEGER, product_name VARCHAR(255), rating SMALLINT,
    review_text TEXT, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF p_product_id IS NULL OR p_product_id <= 0 THEN
        RAISE EXCEPTION 'A valid product ID is required.' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.product AS p WHERE p.id = p_product_id) THEN
        RAISE EXCEPTION 'Product not found.' USING ERRCODE = 'P0002';
    END IF;
    RETURN QUERY
    SELECT r.id, r.member_id, m.username, r.product_id, p.name,
           r.rating, r.review_text, r.created_at, r.updated_at
    FROM public.review AS r
    JOIN public.member AS m ON m.id = r.member_id
    JOIN public.product AS p ON p.id = r.product_id
    WHERE r.product_id = p_product_id
    ORDER BY r.updated_at DESC, r.id DESC;
END;
$$;

-- 5. CREATE COMMENT: null parent = top-level; otherwise reply to an active comment.
-- Thread changes take the review lock first, then the comment lock consistently.
CREATE OR REPLACE FUNCTION public.create_comment(
    p_member_id INTEGER, p_review_id INTEGER, p_comment_text TEXT,
    p_parent_comment_id INTEGER DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_review_owner INTEGER;
    v_parent public.comment%ROWTYPE;
    v_text TEXT;
    v_id INTEGER;
BEGIN
    PERFORM public._ca1_require_member(p_member_id);
    IF p_review_id IS NULL OR p_review_id <= 0 THEN
        RAISE EXCEPTION 'A valid review ID is required.' USING ERRCODE = '22023';
    END IF;
    v_text := regexp_replace(p_comment_text, '^[[:space:]]+|[[:space:]]+$', '', 'g');
    IF v_text IS NULL OR char_length(v_text) NOT BETWEEN 1 AND 1000 THEN
        RAISE EXCEPTION 'Comment text must contain 1 to 1000 characters.' USING ERRCODE = '22023';
    END IF;
    SELECT r.member_id INTO v_review_owner
    FROM public.review AS r WHERE r.id = p_review_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Review not found.' USING ERRCODE = 'P0002';
    END IF;

    IF p_parent_comment_id IS NULL THEN
        IF v_review_owner = p_member_id THEN
            RAISE EXCEPTION 'You cannot add a top-level comment to your own review. Reply to another member instead.'
                USING ERRCODE = '42501';
        END IF;
    ELSE
        IF p_parent_comment_id <= 0 THEN
            RAISE EXCEPTION 'A valid parent comment ID is required.' USING ERRCODE = '22023';
        END IF;
        SELECT c.* INTO v_parent
        FROM public.comment AS c WHERE c.id = p_parent_comment_id FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Parent comment not found.' USING ERRCODE = 'P0002';
        END IF;
        IF v_parent.review_id <> p_review_id THEN
            RAISE EXCEPTION 'A reply must belong to the same review as its parent comment.' USING ERRCODE = '22023';
        END IF;
        IF v_parent.deleted_at IS NOT NULL THEN
            RAISE EXCEPTION 'You cannot reply directly to a deleted comment.' USING ERRCODE = '22023';
        END IF;
        IF v_review_owner = p_member_id AND v_parent.member_id = p_member_id THEN
            RAISE EXCEPTION 'On your own review, reply to a comment written by another member.' USING ERRCODE = '42501';
        END IF;
    END IF;

    INSERT INTO public.comment (review_id, member_id, parent_comment_id, comment_text, created_at)
    VALUES (p_review_id, p_member_id, p_parent_comment_id, v_text, clock_timestamp())
    RETURNING id INTO v_id;
    RETURN v_id;
END;
$$;

-- 6. GET COMMENTS: return parent IDs for nested display, including placeholders.
CREATE OR REPLACE FUNCTION public.get_comments(p_review_id INTEGER)
RETURNS TABLE (
    id INTEGER, review_id INTEGER, member_id INTEGER, member_username VARCHAR(50),
    parent_comment_id INTEGER, comment_text TEXT, created_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ, is_deleted BOOLEAN
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF p_review_id IS NULL OR p_review_id <= 0 THEN
        RAISE EXCEPTION 'A valid review ID is required.' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.review AS r WHERE r.id = p_review_id) THEN
        RAISE EXCEPTION 'Review not found.' USING ERRCODE = 'P0002';
    END IF;
    RETURN QUERY
    SELECT c.id, c.review_id, c.member_id, m.username, c.parent_comment_id,
           c.comment_text, c.created_at, c.deleted_at, (c.deleted_at IS NOT NULL)
    FROM public.comment AS c
    JOIN public.member AS m ON m.id = c.member_id
    WHERE c.review_id = p_review_id
    ORDER BY c.created_at, c.id;
END;
$$;

-- 7. DELETE COMMENT: clear text and keep the placeholder and other authors' replies.
CREATE OR REPLACE FUNCTION public.delete_comment(p_member_id INTEGER, p_comment_id INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_review_id INTEGER;
    v_comment public.comment%ROWTYPE;
BEGIN
    PERFORM public._ca1_require_member(p_member_id);
    IF p_comment_id IS NULL OR p_comment_id <= 0 THEN
        RAISE EXCEPTION 'A valid comment ID is required.' USING ERRCODE = '22023';
    END IF;
    SELECT c.review_id INTO v_review_id
    FROM public.comment AS c WHERE c.id = p_comment_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Comment not found.' USING ERRCODE = 'P0002';
    END IF;
    PERFORM 1 FROM public.review AS r WHERE r.id = v_review_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Comment not found.' USING ERRCODE = 'P0002';
    END IF;
    SELECT c.* INTO v_comment
    FROM public.comment AS c WHERE c.id = p_comment_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Comment not found.' USING ERRCODE = 'P0002';
    END IF;
    IF v_comment.member_id <> p_member_id THEN
        RAISE EXCEPTION 'You may delete only your own comments.' USING ERRCODE = '42501';
    END IF;
    IF v_comment.deleted_at IS NOT NULL THEN
        RAISE EXCEPTION 'This comment has already been deleted.' USING ERRCODE = '22023';
    END IF;
    UPDATE public.comment AS c
    SET comment_text = NULL, deleted_at = GREATEST(clock_timestamp(), c.created_at)
    WHERE c.id = p_comment_id;
    RETURN p_comment_id;
END;
$$;

-- Optional comment editing: only the author may edit an active comment or reply.
-- Keep the author, review, parent link, and creation time unchanged.
CREATE OR REPLACE FUNCTION public.update_comment(
    p_member_id INTEGER, p_comment_id INTEGER, p_comment_text TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_review_id INTEGER;
    v_comment public.comment%ROWTYPE;
    v_text TEXT;
BEGIN
    PERFORM public._ca1_require_member(p_member_id);
    IF p_comment_id IS NULL OR p_comment_id <= 0 THEN
        RAISE EXCEPTION 'A valid comment ID is required.' USING ERRCODE = '22023';
    END IF;
    v_text := regexp_replace(p_comment_text, '^[[:space:]]+|[[:space:]]+$', '', 'g');
    IF v_text IS NULL OR char_length(v_text) NOT BETWEEN 1 AND 1000 THEN
        RAISE EXCEPTION 'Comment text must contain 1 to 1000 characters.' USING ERRCODE = '22023';
    END IF;
    SELECT c.review_id INTO v_review_id
    FROM public.comment AS c WHERE c.id = p_comment_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Comment not found.' USING ERRCODE = 'P0002';
    END IF;
    PERFORM 1 FROM public.review AS r WHERE r.id = v_review_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Comment not found.' USING ERRCODE = 'P0002';
    END IF;
    SELECT c.* INTO v_comment
    FROM public.comment AS c WHERE c.id = p_comment_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Comment not found.' USING ERRCODE = 'P0002';
    END IF;
    IF v_comment.member_id <> p_member_id THEN
        RAISE EXCEPTION 'You may edit only your own comments.' USING ERRCODE = '42501';
    END IF;
    IF v_comment.deleted_at IS NOT NULL THEN
        RAISE EXCEPTION 'Deleted comments cannot be edited.' USING ERRCODE = '22023';
    END IF;
    UPDATE public.comment AS c
    SET comment_text = v_text
    WHERE c.id = p_comment_id;
    RETURN p_comment_id;
END;
$$;

-- 8. ADMIN SALES SUMMARY: all joins/filtering/grouping/sorting/totals happen here.
-- Output JSON has {rows: [...], summary: {...}}; zero results still return zero totals.
-- Rows group by customer. Orders without a member appear as "Unassigned customer".
-- Amounts use quantity * the supplied product.unit_price because the fixed schema
-- has no historic order-line price. Under a category filter, amounts represent the
-- matching lines and average order value means matching amount / matching orders.
-- All statuses are included unless filtered; "total_revenue" is the matching order
-- amount, including PACKING/CANCELLED if selected, rather than recognised revenue.
CREATE OR REPLACE FUNCTION public.get_sale_order_summary(
    p_member_id INTEGER,
    p_start_date DATE DEFAULT NULL,
    p_end_date DATE DEFAULT NULL,
    p_product_type TEXT DEFAULT NULL,
    p_gender TEXT DEFAULT NULL,
    p_status TEXT DEFAULT NULL,
    p_sort_by TEXT DEFAULT 'order_date',
    p_sort_direction TEXT DEFAULT 'DESC',
    p_min_age INTEGER DEFAULT NULL,
    p_max_age INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_product_type TEXT := NULLIF(btrim(p_product_type), '');
    v_gender TEXT := upper(NULLIF(btrim(p_gender), ''));
    v_status TEXT := upper(NULLIF(btrim(p_status), ''));
    v_sort TEXT := lower(COALESCE(NULLIF(btrim(p_sort_by), ''), 'order_date'));
    v_direction TEXT := upper(COALESCE(NULLIF(btrim(p_sort_direction), ''), 'DESC'));
    v_result JSONB;
BEGIN
    PERFORM public._ca1_require_member(p_member_id);
    IF NOT EXISTS (
        SELECT 1 FROM public.member AS m
        JOIN public.member_role AS mr ON mr.id = m.role
        WHERE m.id = p_member_id AND upper(mr.name) = 'ADMIN'
    ) THEN
        RAISE EXCEPTION 'Only administrators may access the sales summary.' USING ERRCODE = '42501';
    END IF;
    IF p_start_date IS NOT NULL AND p_end_date IS NOT NULL AND p_start_date > p_end_date THEN
        RAISE EXCEPTION 'Start date must not be later than end date.' USING ERRCODE = '22023';
    END IF;
    IF v_gender IS NOT NULL AND v_gender NOT IN ('M', 'F') THEN
        RAISE EXCEPTION 'Gender filter must be M or F.' USING ERRCODE = '22023';
    END IF;
    IF v_status IS NOT NULL AND v_status NOT IN ('COMPLETED', 'PACKING', 'CANCELLED') THEN
        RAISE EXCEPTION 'Invalid order status filter.' USING ERRCODE = '22023';
    END IF;
    IF v_sort = 'total_spending' THEN v_sort := 'total_amount'; END IF;
    IF v_sort = 'latest_order_date' THEN v_sort := 'order_date'; END IF;
    IF v_sort NOT IN ('order_date', 'total_amount', 'total_orders', 'customer_name',
                      'status', 'total_quantity', 'average_order_value') THEN
        RAISE EXCEPTION 'Invalid sales summary sort field.' USING ERRCODE = '22023';
    END IF;
    IF v_direction NOT IN ('ASC', 'DESC') THEN
        RAISE EXCEPTION 'Sort direction must be ASC or DESC.' USING ERRCODE = '22023';
    END IF;
    IF (p_min_age IS NOT NULL AND p_min_age < 0)
       OR (p_max_age IS NOT NULL AND p_max_age < 0)
       OR (p_min_age IS NOT NULL AND p_max_age IS NOT NULL AND p_min_age > p_max_age) THEN
        RAISE EXCEPTION 'Age bounds must be non-negative and minimum age must not exceed maximum age.'
            USING ERRCODE = '22023';
    END IF;

    WITH line_data AS (
        SELECT m.id AS member_id,
               COALESCE(m.username, 'Unassigned customer') AS customer_name,
               m.gender,
               EXTRACT(YEAR FROM age(CURRENT_DATE, m.dob))::INTEGER AS age,
               so.id AS order_id, so.order_datetime, so.status,
               p.product_type, soi.quantity,
               soi.quantity * p.unit_price AS amount
        FROM public.sale_order AS so
        JOIN public.sale_order_item AS soi ON soi.sale_order_id = so.id
        JOIN public.product AS p ON p.id = soi.product_id
        LEFT JOIN public.member AS m ON m.id = so.member_id
        WHERE (p_start_date IS NULL OR so.order_datetime >= p_start_date::TIMESTAMP)
          AND (p_end_date IS NULL OR so.order_datetime < p_end_date::TIMESTAMP + INTERVAL '1 day')
          AND (v_product_type IS NULL OR p.product_type = v_product_type)
          AND (v_gender IS NULL OR m.gender = v_gender)
          AND (v_status IS NULL OR so.status = v_status)
          AND (p_min_age IS NULL OR EXTRACT(YEAR FROM age(CURRENT_DATE, m.dob)) >= p_min_age)
          AND (p_max_age IS NULL OR EXTRACT(YEAR FROM age(CURRENT_DATE, m.dob)) <= p_max_age)
    ), per_member AS (
        SELECT l.member_id, l.customer_name, l.gender, l.age,
               string_agg(DISTINCT l.product_type, ', ' ORDER BY l.product_type) AS product_types,
               string_agg(DISTINCT l.status, ', ' ORDER BY l.status) AS order_statuses,
               count(DISTINCT l.order_id) AS total_orders,
               sum(l.quantity) AS total_quantity,
               round(sum(l.amount), 2) AS total_spending,
               round(sum(l.amount) / NULLIF(count(DISTINCT l.order_id), 0), 2) AS average_order_value,
               max(l.order_datetime) AS latest_order_date
        FROM line_data AS l
        GROUP BY l.member_id, l.customer_name, l.gender, l.age
    ), sorted_rows AS (
        SELECT g.*, row_number() OVER (ORDER BY
            CASE WHEN v_sort = 'order_date' AND v_direction = 'ASC' THEN g.latest_order_date END ASC NULLS LAST,
            CASE WHEN v_sort = 'order_date' AND v_direction = 'DESC' THEN g.latest_order_date END DESC NULLS LAST,
            CASE WHEN v_sort = 'total_amount' AND v_direction = 'ASC' THEN g.total_spending END ASC NULLS LAST,
            CASE WHEN v_sort = 'total_amount' AND v_direction = 'DESC' THEN g.total_spending END DESC NULLS LAST,
            CASE WHEN v_sort = 'total_orders' AND v_direction = 'ASC' THEN g.total_orders END ASC NULLS LAST,
            CASE WHEN v_sort = 'total_orders' AND v_direction = 'DESC' THEN g.total_orders END DESC NULLS LAST,
            CASE WHEN v_sort = 'customer_name' AND v_direction = 'ASC' THEN g.customer_name END ASC NULLS LAST,
            CASE WHEN v_sort = 'customer_name' AND v_direction = 'DESC' THEN g.customer_name END DESC NULLS LAST,
            CASE WHEN v_sort = 'status' AND v_direction = 'ASC' THEN g.order_statuses END ASC NULLS LAST,
            CASE WHEN v_sort = 'status' AND v_direction = 'DESC' THEN g.order_statuses END DESC NULLS LAST,
            CASE WHEN v_sort = 'total_quantity' AND v_direction = 'ASC' THEN g.total_quantity END ASC NULLS LAST,
            CASE WHEN v_sort = 'total_quantity' AND v_direction = 'DESC' THEN g.total_quantity END DESC NULLS LAST,
            CASE WHEN v_sort = 'average_order_value' AND v_direction = 'ASC' THEN g.average_order_value END ASC NULLS LAST,
            CASE WHEN v_sort = 'average_order_value' AND v_direction = 'DESC' THEN g.average_order_value END DESC NULLS LAST,
            g.member_id ASC NULLS LAST
        ) AS sort_position
        FROM per_member AS g
    )
    SELECT jsonb_build_object(
        'rows', COALESCE((
            SELECT jsonb_agg(to_jsonb(s) - 'sort_position' ORDER BY s.sort_position)
            FROM sorted_rows AS s
        ), '[]'::JSONB),
        'summary', (
            SELECT jsonb_build_object(
                'total_orders', count(DISTINCT l.order_id),
                'total_revenue', round(COALESCE(sum(l.amount), 0), 2),
                'total_customers', count(DISTINCT l.member_id),
                'average_order_value', COALESCE(round(sum(l.amount) / NULLIF(count(DISTINCT l.order_id), 0), 2), 0)
            ) FROM line_data AS l
        )
    ) INTO v_result;
    RETURN v_result;
END;
$$;

-- SECTION 3: VERIFICATION
-- Expected: the five supplied table names plus review and comment.
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
ORDER BY table_name;

-- Expected: seven columns in review and seven columns in comment.
SELECT table_name, ordinal_position, column_name, data_type,
       is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('review', 'comment')
ORDER BY table_name, ordinal_position;

-- Inspect primary, unique, foreign-key, and check constraints.
SELECT c.relname AS table_name,
       con.conname AS constraint_name,
       pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint AS con
JOIN pg_class AS c ON c.oid = con.conrelid
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('review', 'comment')
ORDER BY c.relname, con.conname;

-- These four indexes are in addition to the primary/unique-key indexes.
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('review', 'comment')
ORDER BY tablename, indexname;

-- Verify all required signatures before committing. This performs no CRUD calls.
DO $$
DECLARE
    v_signature TEXT;
BEGIN
    FOREACH v_signature IN ARRAY ARRAY[
        'public.create_review(integer,integer,numeric,text)',
        'public.update_review(integer,integer,numeric,text)',
        'public.delete_review(integer,integer)',
        'public.get_reviews(integer)',
        'public.create_comment(integer,integer,text,integer)',
        'public.get_comments(integer)',
        'public.delete_comment(integer,integer)',
        'public.update_comment(integer,integer,text)',
        'public.get_sale_order_summary(integer,date,date,text,text,text,text,text,integer,integer)',
        'public.get_product_reviews(integer)',
        'public._ca1_require_member(integer)'
    ] LOOP
        IF to_regprocedure(v_signature) IS NULL THEN
            RAISE EXCEPTION 'Function verification failed: %', v_signature;
        END IF;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function list: 8 required functions, optional comment editing, and 2 helpers.
SELECT p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS parameters,
       pg_get_function_result(p.oid) AS returns
FROM pg_proc AS p
JOIN pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
      'create_review', 'update_review', 'delete_review', 'get_reviews',
      'create_comment', 'get_comments', 'delete_comment', 'update_comment',
      'get_sale_order_summary', 'get_product_reviews', '_ca1_require_member'
  )
ORDER BY p.proname;

SELECT 'Database tables, 8 required functions, optional comment editing, and 2 helpers are installed and verified.' AS result,
       current_database() AS database_name,
       to_regclass('public.review') IS NOT NULL AS review_table_exists,
       to_regclass('public.comment') IS NOT NULL AS comment_table_exists;

COMMIT;
