// Servipro Ltd. — User Service Express App

const express = require("express");
const app     = express();

app.use(express.json());

const userRoutes = require("./routes/users");

// Health check — used by Docker and CI/CD pipeline
app.get("/health", (req, res) => {
  res.status(200).json({
    status:      "ok",
    service:     "user-service",
    company:     "Servipro Ltd.",
    version:     process.env.APP_VERSION || "local",
    environment: process.env.NODE_ENV    || "development",
    timestamp:   new Date().toISOString(),
  });
});

app.use("/users", userRoutes);

// 404 fallback
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

module.exports = app;