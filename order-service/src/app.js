// Servipro Ltd. — Order Service Express App

const express = require("express");
const app     = express();

app.use(express.json());

const orderRoutes = require("./routes/orders");

app.get("/health", (req, res) => {
  res.status(200).json({
    status:      "ok",
    service:     "order-service",
    company:     "Servipro Ltd.",
    version:     process.env.APP_VERSION || "local",
    environment: process.env.NODE_ENV    || "development",
    timestamp:   new Date().toISOString(),
  });
});

app.use("/orders", orderRoutes);

app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

module.exports = app;