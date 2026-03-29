// Servipro Ltd. — User Routes

const express    = require("express");
const router     = express.Router();
const controller = require("../controllers/userController");
const { protect, adminOnly } = require("../middleware/auth");

// ── Public ────────────────────────────────────────────────
router.post("/register", controller.register);
router.post("/login",    controller.login);

// ── Authenticated ─────────────────────────────────────────
router.post("/logout",          protect, controller.logout);
router.get("/profile",          protect, controller.getProfile);
router.put("/profile",          protect, controller.updateProfile);

// ── Admin only ────────────────────────────────────────────
router.get("/",                 protect, adminOnly, controller.getAllUsers);
router.delete("/:id",           protect, adminOnly, controller.deleteUser);

module.exports = router;