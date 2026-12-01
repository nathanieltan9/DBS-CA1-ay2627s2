-- ST0525 DBS CA1: add the review and comment tables.
-- Open this file in pgAdmin Query Tool connected to the restored ecommerce DB.
-- Run the whole file once to create the tables and verify their structure.
-- It does not drop, seed, or alter the five base tables.
-- Existing review/comment tables cause an error instead of being overwritten.

BEGIN;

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

-- Verify the new structure before committing the setup.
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

-- Final confirmation. This query is skipped if the transaction has failed.
SELECT 'Review and comment table setup completed successfully' AS result,
       current_database() AS database_name,
       to_regclass('public.review') IS NOT NULL AS review_table_exists,
       to_regclass('public.comment') IS NOT NULL AS comment_table_exists;

COMMIT;

-- Completed-purchase eligibility, ownership, comment permissions, and friendly
-- validation errors will be added in the database routines at the next stage.
