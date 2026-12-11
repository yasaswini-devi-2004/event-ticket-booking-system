// Maps authentication endpoints to their controllers and security middleware.
import { Router } from "express";
import {
  currentUser,
  login,
  logout,
  register,
} from "../controllers/authControllers.js";
import authMiddleware from "../middleware/authMiddleware.js";
import csrfProtection from "../middleware/csrfProtection.js";

const router = Router();

router.post("/register", csrfProtection, register);
router.post("/login", csrfProtection, login);
router.get("/me", authMiddleware, currentUser);
router.post("/logout", csrfProtection, logout);

export default router;