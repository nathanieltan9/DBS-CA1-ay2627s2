const { query } = require("../config/database");

const getReviews = async (memberId) => {
  const result = await query("SELECT * FROM public.get_reviews($1::INTEGER)", [
    memberId,
  ]);
  return result.rows;
};

// This query supplies form options; create_review still validates every submission.
const getReviewableProducts = async (memberId, productId = null) => {
  const result = await query(
    `SELECT p.* FROM public.product AS p
     WHERE ($2::INTEGER IS NULL OR p.id = $2)
       AND EXISTS (
         SELECT 1 FROM public.sale_order AS so
         JOIN public.sale_order_item AS soi ON soi.sale_order_id = so.id
         WHERE so.member_id = $1 AND so.status = 'COMPLETED' AND soi.product_id = p.id
       )
       AND NOT EXISTS (
         SELECT 1 FROM public.review AS r WHERE r.member_id = $1 AND r.product_id = p.id
       )
     ORDER BY p.name, p.id`,
    [memberId, productId],
  );
  return result.rows;
};

const getProductReviews = async (productId) => {
  const result = await query(
    `SELECT r.*, COALESCE((
       SELECT jsonb_agg(to_jsonb(c) ORDER BY c.created_at, c.id)
       FROM public.get_comments(r.id) AS c
     ), '[]'::JSONB) AS comments
     FROM public.get_product_reviews($1::INTEGER) AS r
     ORDER BY r.updated_at DESC, r.id DESC`,
    [productId],
  );
  return result.rows;
};

const createReview = async (memberId, productId, rating, reviewText) => {
  const result = await query(
    "SELECT public.create_review($1::INTEGER, $2::INTEGER, $3::NUMERIC, $4::TEXT) AS id",
    [memberId, productId ?? null, rating ?? null, reviewText ?? null],
  );
  return result.rows[0].id;
};

const updateReview = async (memberId, reviewId, rating, reviewText) => {
  const result = await query(
    "SELECT public.update_review($1::INTEGER, $2::INTEGER, $3::NUMERIC, $4::TEXT) AS id",
    [memberId, reviewId, rating ?? null, reviewText ?? null],
  );
  return result.rows[0].id;
};

const deleteReview = async (memberId, reviewId) => {
  const result = await query(
    "SELECT public.delete_review($1::INTEGER, $2::INTEGER) AS id",
    [memberId, reviewId],
  );
  return result.rows[0].id;
};

module.exports = {
  getReviews,
  getReviewableProducts,
  getProductReviews,
  createReview,
  updateReview,
  deleteReview,
};
