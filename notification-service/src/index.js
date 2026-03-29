// Servipro Ltd. — Notification Service Entry Point

const app      = require("./app");
const pool     = require("./config/db");
const rabbit   = require("./config/rabbitmq");
const { handleOrderEvent } = require("./messaging/consumer");
const fs       = require("fs");
const path     = require("path");

const PORT = process.env.PORT || 3004;

async function runMigrations() {
  try {
    const sql = fs.readFileSync(
      path.join(__dirname, "../migrations/001_create_notifications.sql"),
      "utf8"
    );
    await pool.query(sql);
    console.log("✅ Migrations applied — notifications table ready");
  } catch (err) {
    console.error("❌ Migration failed:", err.message);
    process.exit(1);
  }
}

async function start() {
  await runMigrations();

  // Connect to RabbitMQ and start consuming order events
  await rabbit.connect();
  await rabbit.startConsuming(handleOrderEvent);

  app.listen(PORT, () => {
    console.log(`
  ╔══════════════════════════════════════════╗
  ║         Servipro Ltd.                   ║
  ║         Notification Service            ║
  ║         Running on port ${PORT}            ║
  ╚══════════════════════════════════════════╝
    `);
  });
}

start();