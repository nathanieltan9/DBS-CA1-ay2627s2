const router = require("express").Router();
const controller = require("../controllers/salesController");
const { verifyToken, verifyAdmin } = require("../middleware/auth");

router.get(
  "/salesOrderSummary",
  verifyToken,
  verifyAdmin,
  controller.getSaleOrderSummary,
);

module.exports = router;
