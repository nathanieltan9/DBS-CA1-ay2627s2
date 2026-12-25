const { query } = require("../config/database");

const getComments = async (reviewId) => {
  const result = await query("SELECT * FROM public.get_comments($1::INTEGER)", [
    reviewId,
  ]);
  return result.rows;
};

const createComment = async (
  memberId,
  reviewId,
  commentText,
  parentCommentId,
) => {
  const result = await query(
    "SELECT public.create_comment($1::INTEGER, $2::INTEGER, $3::TEXT, $4::INTEGER) AS id",
    [memberId, reviewId ?? null, commentText ?? null, parentCommentId ?? null],
  );
  return result.rows[0].id;
};

const deleteComment = async (memberId, commentId) => {
  const result = await query(
    "SELECT public.delete_comment($1::INTEGER, $2::INTEGER) AS id",
    [memberId, commentId],
  );
  return result.rows[0].id;
};

const updateComment = async (memberId, commentId, commentText) => {
  const result = await query(
    "SELECT public.update_comment($1::INTEGER, $2::INTEGER, $3::TEXT) AS id",
    [memberId, commentId, commentText ?? null],
  );
  return result.rows[0].id;
};

module.exports = { getComments, createComment, updateComment, deleteComment };
