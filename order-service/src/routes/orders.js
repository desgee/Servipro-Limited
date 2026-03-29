// Servipro Ltd. — Order Routes

const express    = require("express");
const router     = express.Router();
const controller = require("../controllers/orderController");

router.get("/",              controller.getAllOrders);
router.get("/:id",           controller.getOrderById);
router.post("/",             controller.createOrder);
router.patch("/:id/status",  controller.updateOrderStatus);
router.delete("/:id",        controller.cancelOrder);

module.exports = router;