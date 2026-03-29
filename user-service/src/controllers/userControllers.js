// Servipro Ltd. — User Controller
// Business logic for all user operations.

const bcrypt = require("bcryptjs");
const jwt    = require("jsonwebtoken");
const User   = require("../models/user");
const redis  = require("../config/redis");

const JWT_SECRET  = process.env.JWT_SECRET  || "servipro-secret-change-in-production";
const JWT_EXPIRES = process.env.JWT_EXPIRES || "24h";

// ── Helper ────────────────────────────────────────────────

function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );
}

// ── Auth ──────────────────────────────────────────────────

async function register(req, res) {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: "name, email and password are required" });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    const existing = await User.findByEmail(email);
    if (existing) {
      return res.status(409).json({ error: "Email already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, hashedPassword, role });
    const token = generateToken(user);

    res.status(201).json({
      message: "Account created successfully",
      token,
      user,
    });
  } catch (err) {
    console.error("Register error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "email and password are required" });
    }

    const user = await User.findByEmail(email);
    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const token = generateToken(user);

    // Cache the session in Redis (TTL: 24h)
    await redis.setex(`session:${user.id}`, 86400, token);

    res.status(200).json({
      message: "Login successful",
      token,
      user: {
        id:    user.id,
        name:  user.name,
        email: user.email,
        role:  user.role,
      },
    });
  } catch (err) {
    console.error("Login error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function logout(req, res) {
  try {
    const token = req.headers.authorization.split(" ")[1];

    // Blacklist the token in Redis until it naturally expires (24h)
    await redis.setex(`blacklist:${token}`, 86400, "true");

    // Remove the session cache
    await redis.del(`session:${req.user.id}`);

    res.status(200).json({ message: "Logged out successfully" });
  } catch (err) {
    console.error("Logout error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

// ── Profile ───────────────────────────────────────────────

async function getProfile(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found" });
    res.status(200).json(user);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
}

async function updateProfile(req, res) {
  try {
    const updated = await User.updateById(req.user.id, req.body);
    if (!updated) return res.status(404).json({ error: "User not found" });
    res.status(200).json({ message: "Profile updated", user: updated });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
}

// ── Admin ─────────────────────────────────────────────────

async function getAllUsers(req, res) {
  try {
    const users = await User.findAll();
    res.status(200).json({ total: users.length, users });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
}

async function deleteUser(req, res) {
  try {
    const deleted = await User.deleteById(parseInt(req.params.id));
    if (!deleted) return res.status(404).json({ error: "User not found" });
    res.status(200).json({ message: `User ${req.params.id} deleted` });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
}

module.exports = {
  register,
  login,
  logout,
  getProfile,
  updateProfile,
  getAllUsers,
  deleteUser,
};