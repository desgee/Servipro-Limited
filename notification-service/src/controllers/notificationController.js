// Servipro Ltd. — Notification Controller
// Exposes read-only HTTP endpoints to view the notification log.
// Useful for admins and the CI/CD deployment dashboard.

const Notification = require("../models/notification");

async function getAllNotifications(req, res) {
  try {
    const { customerEmail, eventType } = req.query;
    const notifications = await Notification.findAll({ customerEmail, eventType });
    res.status(200).json({ total: notifications.length, notifications });
  } catch (err) {
    console.error("getAllNotifications error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function getNotificationsByOrder(req, res) {
  try {
    const orderId       = parseInt(req.params.orderId);
    const notifications = await Notification.findByOrderId(orderId);
    res.status(200).json({ total: notifications.length, notifications });
  } catch (err) {
    console.error("getNotificationsByOrder error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function getNotificationById(req, res) {
  try {
    const id           = parseInt(req.params.id);
    const notification = await Notification.findById(id);
    if (!notification) {
      return res.status(404).json({ error: `Notification ${id} not found` });
    }
    res.status(200).json(notification);
  } catch (err) {
    console.error("getNotificationById error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

module.exports = {
  getAllNotifications,
  getNotificationsByOrder,
  getNotificationById,
};