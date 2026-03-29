// Servipro Ltd. — API Gateway Entry Point

const app = require("./app");

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`
  ╔══════════════════════════════════════════╗
  ║         Servipro Ltd.                   ║
  ║         API Gateway                     ║
  ║         Running on port ${PORT}            ║
  ╚══════════════════════════════════════════╝

  Routes:
    /api/users         → user-service:3001
    /api/products      → product-service:3002
    /api/orders        → order-service:3003
    /api/notifications → notification-service:3004
  `);
});