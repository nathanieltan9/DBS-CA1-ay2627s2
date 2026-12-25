const productModel = require("../models/productModel");
const reviewModel = require("../models/reviewModel");

const getAllProducts = async (req, res) => {
  try {
    const products = await productModel.getAllProducts();
    res.json({ success: true, products });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

const getProductById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const data = await productModel.getProductWithReviews(id);
    if (!data.product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found." });
    }
    const eligible = await reviewModel.getReviewableProducts(req.user.id, id);
    res.json({ success: true, ...data, canReview: eligible.length > 0 });
  } catch (err) {
    next(err);
  }
};

module.exports = { getAllProducts, getProductById };
