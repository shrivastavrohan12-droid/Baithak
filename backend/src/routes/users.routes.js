import { Router } from "express";
import { rateLimit } from 'express-rate-limit';
import {
  register,
  login,
  addToHistory,
  getUserHistory,
  getMe,
  logout,
} from "../controllers/user.controller.js";

const router = Router();

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { message: "Too many attempts. Try again later." } });
router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/add_to_activity", addToHistory);
router.get("/get_all_activity", getUserHistory);
router.get("/me", getMe);
router.post("/logout", logout);

export default router;
