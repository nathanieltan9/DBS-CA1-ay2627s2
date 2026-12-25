const model = require("../models/commentModel");
const { asyncHandler } = require("../middleware/errorHandler");

const getComments = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    comments: await model.getComments(req.params.reviewId),
  });
});

const createComment = asyncHandler(async (req, res) => {
  const { reviewId, commentText, parentCommentId } = req.body || {};
  const commentId = await model.createComment(
    req.user.id,
    reviewId,
    commentText,
    parentCommentId,
  );
  res.status(201).json({ success: true, commentId, message: "Comment saved." });
});

const deleteComment = asyncHandler(async (req, res) => {
  const commentId = await model.deleteComment(req.user.id, req.params.id);
  res.json({
    success: true,
    commentId,
    message: "Comment deleted. Replies were kept.",
  });
});

const updateComment = asyncHandler(async (req, res) => {
  const { commentText } = req.body || {};
  const commentId = await model.updateComment(
    req.user.id,
    req.params.id,
    commentText,
  );
  res.json({ success: true, commentId, message: "Comment updated." });
});

module.exports = { getComments, createComment, updateComment, deleteComment };
