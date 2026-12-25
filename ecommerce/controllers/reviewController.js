const model = require("../models/reviewModel");
const { asyncHandler } = require("../middleware/errorHandler");

const getReviews = asyncHandler(async (req, res) => {
  res.json({ success: true, reviews: await model.getReviews(req.user.id) });
});

const getReviewableProducts = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    products: await model.getReviewableProducts(req.user.id),
  });
});

const createReview = asyncHandler(async (req, res) => {
  const { productId, rating, reviewText } = req.body || {};
  const reviewId = await model.createReview(
    req.user.id,
    productId,
    rating,
    reviewText,
  );
  res
    .status(201)
    .json({ success: true, reviewId, message: "Your review was published." });
});

const updateReview = asyncHandler(async (req, res) => {
  const { rating, reviewText } = req.body || {};
  const reviewId = await model.updateReview(
    req.user.id,
    req.params.id,
    rating,
    reviewText,
  );
  res.json({ success: true, reviewId, message: "Your review was updated." });
});

const deleteReview = asyncHandler(async (req, res) => {
  const reviewId = await model.deleteReview(req.user.id, req.params.id);
  res.json({
    success: true,
    reviewId,
    message: "Your review and its comments were deleted.",
  });
});

module.exports = {
  getReviews,
  getReviewableProducts,
  createReview,
  updateReview,
  deleteReview,
};
