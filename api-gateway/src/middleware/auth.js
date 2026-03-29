// Servipro Ltd. — Gateway JWT Middleware
// Validates JWT tokens at the gateway level BEFORE
// forwarding requests to downstream services.
// This means individual services don't need to re-validate tokens.

const jwt   = require("jsonwebtoken");
const redis = require("../config/redis");

const JWT_SECRET = process.env.JWT_SECRET || "servipro-secret-change-in-production";

// Routes that do NOT require authentication
const PUBLIC_ROUTES = [
  { method: "POST", path: "/api/users/register" },
  { method: "POST", path: "/api/users/login"    },
  { method: "GET",  path: "/api/products"       },
  { method: "GET",  path: "/health"             },
];

function isPublicRoute(method, path) {
  return PUBLIC_ROUTES.some(
    (r) => r.method === method && path.startsWith(r.path)
  );
}

async function authenticate(req, res, next) {
  // Skip auth for public routes
  if (isPublicRoute(req.method, req.path)) {
    return next();
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const token = authHeader.split(" ")[1];

  // Check Redis blacklist (handles logged-out tokens)
  const blacklisted = await redis.get(`blacklist:${token}`);
  if (blacklisted) {
    return res.status(401).json({ error: "Token has been invalidated" });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    // Forward user info to downstream services via headers
    req.headers["x-user-id"]   = String(decoded.id);
    req.headers["x-user-email"] = decoded.email;
    req.headers["x-user-role"]  = decoded.role;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

module.exports = { authenticate, isPublicRoute };