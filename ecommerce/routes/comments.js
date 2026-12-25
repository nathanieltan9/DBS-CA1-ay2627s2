const router = require("express").Router();
const controller = require("../controllers/commentController");
const { verifyToken } = require("../middleware/auth");

router.use(verifyToken);
router.get("/retrieve/:reviewId", controller.getComments);
router.post("/create", controller.createComment);
router.put("/update/:id", controller.updateComment);
router.delete("/delete/:id", controller.deleteComment);

module.exports = router;
