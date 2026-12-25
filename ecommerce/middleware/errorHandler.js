const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

// Business rules and their messages come from the PostgreSQL functions.
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const statuses = {
    22023: 400,
    23514: 400,
    23505: 409,
    42501: 403,
    P0002: 404,
  };
  if (statuses[err.code]) {
    return res
      .status(statuses[err.code])
      .json({ success: false, message: err.message });
  }
  const inputMessages = {
    "22P02": "An ID or rating contains an invalid value.",
    22003: "A numeric value is outside the allowed range.",
    22007: "Enter dates in YYYY-MM-DD format.",
    22008: "Enter a valid calendar date.",
    23502: "A required value is missing.",
    23503:
      "The referenced record is no longer available. Reload the page and try again.",
  };
  if (inputMessages[err.code]) {
    return res
      .status(400)
      .json({ success: false, message: inputMessages[err.code] });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "The request must contain valid JSON.",
    });
  }
  console.error("Request failed:", err.code || err.name, err.message);
  res.status(500).json({
    success: false,
    message: "The request could not be completed. Please try again.",
  });
};

module.exports = { asyncHandler, errorHandler };
