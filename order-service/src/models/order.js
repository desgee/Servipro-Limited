// Servipro Ltd. — Order model
// Handles both the orders table and order_items table.
// Uses a PostgreSQL transaction when creating orders to ensure
// both the order and its items are saved atomically.

const pool = require("../config/db");

async function findAll({ customerId, status } = {}) {
  let query  = `
    SELECT o.*,
           json_agg(
             json_build_object(
               'id',           oi.id,
               'product_id',   oi.product_id,
               'product_name', oi.product_name,
               'quantity',     oi.quantity,
               'unit_price',   oi.unit_price,
               'subtotal',     oi.subtotal
             )
           ) AS items
    FROM orders o
    LEFT JOIN order_items oi ON oi.order_id = o.id
  `;
  const conditions = [];
  const params     = [];

  if (customerId) {
    params.push(customerId);
    conditions.push(`o.customer_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    conditions.push(`o.status = $${params.length}`);
  }
  if (conditions.length > 0) {
    query += " WHERE " + conditions.join(" AND ");
  }

  query += " GROUP BY o.id ORDER BY o.created_at DESC";

  const result = await pool.query(query, params);
  return result.rows;
}

async function findById(id) {
  const result = await pool.query(
    `SELECT o.*,
            json_agg(
              json_build_object(
                'id',           oi.id,
                'product_id',   oi.product_id,
                'product_name', oi.product_name,
                'quantity',     oi.quantity,
                'unit_price',   oi.unit_price,
                'subtotal',     oi.subtotal
              )
            ) AS items
     FROM orders o
     LEFT JOIN order_items oi ON oi.order_id = o.id
     WHERE o.id = $1
     GROUP BY o.id`,
    [id]
  );
  return result.rows[0] || null;
}

async function create({ customerId, customerName, customerEmail, items, total }) {
  // Use a transaction — either BOTH the order and items are saved, or neither is
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Insert the order
    const orderResult = await client.query(
      `INSERT INTO orders (customer_id, customer_name, customer_email, total)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [customerId, customerName, customerEmail, total]
    );
    const order = orderResult.rows[0];

    // Insert each order item
    for (const item of items) {
      await client.query(
        `INSERT INTO order_items
           (order_id, product_id, product_name, quantity, unit_price, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          order.id,
          item.productId,
          item.productName,
          item.quantity,
          item.unitPrice,
          item.quantity * item.unitPrice,
        ]
      );
    }

    await client.query("COMMIT");
    return await findById(order.id);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function updateStatus(id, status) {
  const result = await pool.query(
    `UPDATE orders
     SET status     = $1,
         updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [status, id]
  );
  return result.rows[0] || null;
}

async function deleteById(id) {
  // ON DELETE CASCADE handles order_items automatically
  const result = await pool.query(
    "DELETE FROM orders WHERE id = $1 RETURNING id",
    [id]
  );
  return result.rowCount > 0;
}

module.exports = { findAll, findById, create, updateStatus, deleteById };