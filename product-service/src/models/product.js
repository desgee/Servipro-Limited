// Servipro Ltd. — Product model
// All PostgreSQL queries for the products table live here.

const pool = require("../config/db");

async function findAll({ category } = {}) {
  if (category) {
    const result = await pool.query(
      `SELECT * FROM products
       WHERE LOWER(category) = LOWER($1)
       ORDER BY created_at DESC`,
      [category]
    );
    return result.rows;
  }
  const result = await pool.query(
    "SELECT * FROM products ORDER BY created_at DESC"
  );
  return result.rows;
}

async function findById(id) {
  const result = await pool.query(
    "SELECT * FROM products WHERE id = $1",
    [id]
  );
  return result.rows[0] || null;
}

async function findBySku(sku) {
  const result = await pool.query(
    "SELECT * FROM products WHERE sku = $1",
    [sku]
  );
  return result.rows[0] || null;
}

async function create({ name, description, category, price, stock, sku }) {
  const result = await pool.query(
    `INSERT INTO products (name, description, category, price, stock, sku)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [name, description, category, price, stock, sku]
  );
  return result.rows[0];
}

async function updateById(id, fields) {
  const { name, description, category, price, stock } = fields;
  const result = await pool.query(
    `UPDATE products
     SET name        = COALESCE($1, name),
         description = COALESCE($2, description),
         category    = COALESCE($3, category),
         price       = COALESCE($4, price),
         stock       = COALESCE($5, stock),
         updated_at  = NOW()
     WHERE id = $6
     RETURNING *`,
    [name, description, category, price, stock, id]
  );
  return result.rows[0] || null;
}

async function decrementStock(id, quantity) {
  const result = await pool.query(
    `UPDATE products
     SET stock      = stock - $1,
         updated_at = NOW()
     WHERE id = $2 AND stock >= $1
     RETURNING *`,
    [quantity, id]
  );
  return result.rows[0] || null;
}

async function deleteById(id) {
  const result = await pool.query(
    "DELETE FROM products WHERE id = $1 RETURNING id",
    [id]
  );
  return result.rowCount > 0;
}

module.exports = {
  findAll,
  findById,
  findBySku,
  create,
  updateById,
  decrementStock,
  deleteById,
};