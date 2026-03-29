// Servipro Ltd. — Order Service Entry Point

const app    = require("./app");
const pool   = require("./config/db");
const rabbit = require("./config/rabbitmq");
const fs     = require("fs");
const path   = require("path");

const PORT = process.env.PORT || 3003;

async function runMigrations() {
  try {
    const sql = fs.readFileSync(
      path.join(__dirname, "../migrations/001_create_orders.sql"),
      "utf8"
    );
    await pool.query(sql);
    console.log("✅ Migrations applied — orders + order_items tables ready");
  } catch (err) {
    console.error("❌ Migration failed:", err.message);
    process.exit(1);
  }
}

async function start() {
  await runMigrations();
  await rabbit.connect();
  app.listen(PORT, () => {
    console.log(`
  ╔══════════════════════════════════════════╗
  ║         Servipro Ltd.                   ║
  ║         Order Service                   ║
  ║         Running on port ${PORT}            ║
  ╚══════════════════════════════════════════╝
    `);
  });
}

start();