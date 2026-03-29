// Servipro Ltd. — JWT verification middleware
// Protects routes that require authentication.
// Also checks Redis to see if the token has been blacklisted (logged out).

const jwt  = require("jsonwebtoken");
const redis = require("../config/redis");

const JWT_SECRET = process.env.JWT_SECRET || "servipro-secret-change-in-production";

async function protect(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "No token provided" });
  }

  const token = authHeader.split(" ")[1];

  // Check if token has been blacklisted (user logged out)
  const blacklisted = await redis.get(`blacklist:${token}`);
  if (blacklisted) {
    return res.status(401).json({ error: "Token has been invalidated. Please log in again." });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;   // { id, email, role }
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

// Admin-only guard — use after protect()
function adminOnly(req, res, next) {
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Admin access required" });
  }
  next();
}

module.exports = { protect, adminOnly };