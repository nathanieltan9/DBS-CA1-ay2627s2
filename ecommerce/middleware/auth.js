const jwt = require("jsonwebtoken");

const verifyToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token =
    typeof authHeader === "string" && /^Bearer\s+(\S+)$/i.exec(authHeader)?.[1];
  if (!token) {
    return res
      .status(401)
      .json({ success: false, message: "Access denied. No token provided." });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!Number.isInteger(decoded.id) || decoded.id <= 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid session. Please sign in again.",
      });
    }
    req.user = decoded;
    next();
  } catch (err) {
    return res
      .status(401)
      .json({ success: false, message: "Invalid or expired token." });
  }
};

const verifyAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 1) {
    return res
      .status(403)
      .json({ success: false, message: "Access denied. Admins only." });
  }
  next();
};

module.exports = { verifyToken, verifyAdmin };
