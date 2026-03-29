// Servipro Ltd. — User model
// All PostgreSQL queries for the users table live here.

const pool = require("../config/db");

// ── Find ──────────────────────────────────────────────────

async function findByEmail(email) {
  const result = await pool.query(
    "SELECT * FROM users WHERE email = $1",
    [email]
  );
  return result.rows[0] || null;
}

async function findById(id) {
  const result = await pool.query(
    "SELECT id, name, email, role, created_at, updated_at FROM users WHERE id = $1",
    [id]
  );
  return result.rows[0] || null;
}

async function findAll() {
  const result = await pool.query(
    "SELECT id, name, email, role, created_at, updated_at FROM users ORDER BY created_at DESC"
  );
  return result.rows;
}

// ── Create ────────────────────────────────────────────────

async function create({ name, email, hashedPassword, role = "customer" }) {
  const result = await pool.query(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at`,
    [name, email, hashedPassword, role]
  );
  return result.rows[0];
}

// ── Update ────────────────────────────────────────────────

async function updateById(id, { name, email }) {
  const result = await pool.query(
    `UPDATE users
     SET name = COALESCE($1, name),
         email = COALESCE($2, email),
         updated_at = NOW()
     WHERE id = $3
     RETURNING id, name, email, role, updated_at`,
    [name, email, id]
  );
  return result.rows[0] || null;
}

// ── Delete ────────────────────────────────────────────────

async function deleteById(id) {
  const result = await pool.query(
    "DELETE FROM users WHERE id = $1 RETURNING id",
    [id]
  );
  return result.rowCount > 0;
}

module.exports = {
  findByEmail,
  findById,
  findAll,
  create,
  updateById,
  deleteById,
};