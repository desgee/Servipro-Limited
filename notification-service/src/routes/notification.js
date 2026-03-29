// Servipro Ltd. — Notification Routes (read-only)

const express    = require("express");
const router     = express.Router();
const controller = require("../controllers/notificationController");

router.get("/",                       controller.getAllNotifications);
router.get("/order/:orderId",         controller.getNotificationsByOrder);
router.get("/:id",                    controller.getNotificationById);

module.exports = router;