const model = require("../models/salesModel");
const { asyncHandler } = require("../middleware/errorHandler");

const getSaleOrderSummary = asyncHandler(async (req, res) => {
  const result = await model.getSaleOrderSummary(req.user.id, req.query);
  res.json({ success: true, ...result });
});

module.exports = { getSaleOrderSummary };
