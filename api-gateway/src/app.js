// Servipro Ltd. — API Gateway Express App
// Single entry point for all client requests.
// Responsibilities:
//   1. Rate limiting (Redis)
//   2. JWT authentication
//   3. Route to the correct downstream service

const express     = require("express");
const app         = express();

const rateLimiter = require("./middleware/ratelimiter");
const { authenticate } = require("./middleware/auth");
const {
  userProxy,
  productProxy,
  orderProxy,
  notificationProxy,
} = require("./middleware/proxy");

app.use(express.json());

// ── Global middleware ─────────────────────────────────────
app.use(rateLimiter);    // 1. Rate limit every request by IP
app.use(authenticate);   // 2. Verify JWT (skip for public routes)

// ── Gateway health check ──────────────────────────────────
app.get("/health", (req, res) => {
  res.status(200).json({
    status:      "ok",
    service:     "api-gateway",
    company:     "Servipro Ltd.",
    version:     process.env.APP_VERSION || "local",
    environment: process.env.NODE_ENV    || "development",
    timestamp:   new Date().toISOString(),
  });
});

// ── Route map ─────────────────────────────────────────────
// /api/users/*         → user-service:3001
// /api/products/*      → product-service:3002
// /api/orders/*        → order-service:3003
// /api/notifications/* → notification-service:3004

app.use("/api/users",         userProxy);
app.use("/api/products",      productProxy);
app.use("/api/orders",        orderProxy);
app.use("/api/notifications", notificationProxy);

// ── 404 fallback ──────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    error:     "Route not found",
    available: [
      "/health",
      "/api/users",
      "/api/products",
      "/api/orders",
      "/api/notifications",
    ],
  });
});

module.exports = app;