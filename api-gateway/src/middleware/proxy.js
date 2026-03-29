// Servipro Ltd. — Service Proxy Middleware
// Routes incoming requests to the correct downstream service.
// Each service URL is configurable via environment variables.

const proxy = require("express-http-proxy");

const SERVICES = {
  users:         process.env.USER_SERVICE_URL         || "http://localhost:3001",
  products:      process.env.PRODUCT_SERVICE_URL      || "http://localhost:3002",
  orders:        process.env.ORDER_SERVICE_URL        || "http://localhost:3003",
  notifications: process.env.NOTIFICATION_SERVICE_URL || "http://localhost:3004",
};

// Helper to create a proxy with consistent error handling
function createProxy(serviceUrl) {
  return proxy(serviceUrl, {
    proxyReqPathResolver: (req) => req.originalUrl.replace("/api", ""),
    proxyErrorHandler: (err, res, next) => {
      console.error(`Proxy error → ${serviceUrl}:`, err.message);
      if (err.code === "ECONNREFUSED") {
        return res.status(503).json({
          error: "Service temporarily unavailable. Please try again shortly.",
        });
      }
      next(err);
    },
  });
}

const userProxy         = createProxy(SERVICES.users);
const productProxy      = createProxy(SERVICES.products);
const orderProxy        = createProxy(SERVICES.orders);
const notificationProxy = createProxy(SERVICES.notifications);

module.exports = {
  userProxy,
  productProxy,
  orderProxy,
  notificationProxy,
  SERVICES,
};