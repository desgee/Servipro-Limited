// Servipro Ltd. — Product Routes

const express    = require("express");
const router     = express.Router();
const controller = require("../controllers/productController");

// ── Public ────────────────────────────────────────────────
router.get("/",           controller.getAllProducts);
router.get("/:id",        controller.getProductById);

// ── Internal (called by Order Service) ───────────────────
// In production this would be protected by an internal API key
router.post("/:id/reserve-stock", controller.reserveStock);

// ── Admin (would be protected by JWT in production) ───────
router.post("/",          controller.createProduct);
router.put("/:id",        controller.updateProduct);
router.delete("/:id",     controller.deleteProduct);

module.exports = router;