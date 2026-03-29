// Servipro Ltd. — Product Service Entry Point

const app  = require("./app");
const pool = require("./config/db");
const fs   = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3002;

async function runMigrations() {
  try {
    const sql = fs.readFileSync(
      path.join(__dirname, "../migrations/001_create_products.sql"),
      "utf8"
    );
    await pool.query(sql);
    console.log("✅ Migrations applied — products table ready + seeded");
  } catch (err) {
    console.error("❌ Migration failed:", err.message);
    process.exit(1);
  }
}

async function start() {
  await runMigrations();
  app.listen(PORT, () => {
    console.log(`
  ╔══════════════════════════════════════════╗
  ║         Servipro Ltd.                   ║
  ║         Product Service                 ║
  ║         Running on port ${PORT}            ║
  ╚══════════════════════════════════════════╝
    `);
  });
}

start();