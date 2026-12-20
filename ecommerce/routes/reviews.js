const router = require("express").Router();
const controller = require("../controllers/reviewController");
const { verifyToken } = require("../middleware/auth");

router.use(verifyToken);
router.get("/retrieve/all", controller.getReviews);
router.get("/eligibleProducts", controller.getReviewableProducts);
router.post("/create", controller.createReview);
router.put("/update/:id", controller.updateReview);
router.delete("/delete/:id", controller.deleteReview);

module.exports = router;
