// Servipro Ltd. — Message Consumer
// Handles each event type published by the Order Service.
// In production this would send real emails via SendGrid/SES.
// Here we log to console + persist to PostgreSQL as the audit trail.

const Notification = require("../models/notification");

// ── Message templates ─────────────────────────────────────

function buildMessage(eventType, data) {
  switch (eventType) {
    case "ORDER_PLACED":
      return (
        `Hello ${data.customerName}, your Servipro Ltd. order #${data.orderId} ` +
        `has been placed successfully. Total: £${parseFloat(data.total).toFixed(2)}. ` +
        `We will notify you when it is being processed.`
      );

    case "ORDER_STATUS_UPDATED":
      return (
        `Hello ${data.customerName}, your Servipro Ltd. order #${data.orderId} ` +
        `status has been updated to: ${data.newStatus.toUpperCase()}. ` +
        `Thank you for shopping with us.`
      );

    case "ORDER_CANCELLED":
      return (
        `Hello ${data.customerName}, your Servipro Ltd. order #${data.orderId} ` +
        `has been cancelled. If you did not request this, please contact support.`
      );

    default:
      return `Servipro Ltd. notification for order #${data.orderId}: ${eventType}`;
  }
}

// ── Handler ───────────────────────────────────────────────

async function handleOrderEvent({ eventType, data }) {
  const message = buildMessage(eventType, data);

  // Simulate sending email (log to console)
  console.log("\n📧 ─────────────────────────────────────────");
  console.log(`   To:      ${data.customerEmail}`);
  console.log(`   Event:   ${eventType}`);
  console.log(`   Message: ${message}`);
  console.log("────────────────────────────────────────────\n");

  // Persist notification log to PostgreSQL
  const notification = await Notification.create({
    orderId:       data.orderId,
    customerName:  data.customerName,
    customerEmail: data.customerEmail,
    eventType,
    message,
  });

  console.log(`✅ Notification #${notification.id} logged to database`);
  return notification;
}

module.exports = { handleOrderEvent };