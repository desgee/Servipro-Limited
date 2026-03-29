// Servipro Ltd. — Notification model

const pool = require("../config/db");

async function create({ orderId, customerName, customerEmail, eventType, message }) {
  const result = await pool.query(
    `INSERT INTO notifications
       (order_id, customer_name, customer_email, event_type, message)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [orderId, customerName, customerEmail, eventType, message]
  );
  return result.rows[0];
}

async function findAll({ customerEmail, eventType } = {}) {
  let query       = "SELECT * FROM notifications";
  const conditions = [];
  const params     = [];

  if (customerEmail) {
    params.push(customerEmail);
    conditions.push(`customer_email = $${params.length}`);
  }
  if (eventType) {
    params.push(eventType);
    conditions.push(`event_type = $${params.length}`);
  }
  if (conditions.length > 0) {
    query += " WHERE " + conditions.join(" AND ");
  }

  query += " ORDER BY created_at DESC";
  const result = await pool.query(query, params);
  return result.rows;
}

async function findByOrderId(orderId) {
  const result = await pool.query(
    "SELECT * FROM notifications WHERE order_id = $1 ORDER BY created_at DESC",
    [orderId]
  );
  return result.rows;
}

async function findById(id) {
  const result = await pool.query(
    "SELECT * FROM notifications WHERE id = $1",
    [id]
  );
  return result.rows[0] || null;
}

module.exports = { create, findAll, findByOrderId, findById };