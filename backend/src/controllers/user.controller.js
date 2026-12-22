import crypto from "node:crypto";
import bcrypt from "bcrypt";
import httpStatus from "http-status";
import mongoose from "mongoose";
import { User } from "../models/user.model.js";
import { Meeting } from "../models/meeting.model.js";

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const getBearerToken = (req) => {
  const authorization = req.get("authorization");
  const match = typeof authorization === "string" && authorization.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
};
const findSessionUser = async (req) => {
  const token = getBearerToken(req);
  if (!token) return null;
  return User.findOne({
    tokenHash: hashToken(token),
    tokenExpiresAt: mongoose.trusted({ $gt: new Date() }),
  });
};

export const register = async (req, res) => {
  const { name, username, password } = req.body || {};

  if (
    typeof name !== "string" ||
    typeof username !== "string" ||
    typeof password !== "string" ||
    !name.trim() ||
    !username.trim() ||
    password.length < 6
  ) {
    return res.status(httpStatus.BAD_REQUEST).json({
      message: "Name, username, and password (at least 6 characters) are required.",
    });
  }

  try {
    const trimmedUsername = username.trim().toLowerCase();
    if (trimmedUsername === "guest") {
      return res.status(httpStatus.BAD_REQUEST).json({ message: "That username is reserved." });
    }
    const existingUser = await User.findOne({ username: trimmedUsername });
    if (existingUser) {
      return res.status(httpStatus.CONFLICT).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({
      name: name.trim(),
      username: trimmedUsername,
      password: hashedPassword,
    });

    await newUser.save();
    return res.status(httpStatus.CREATED).json({ message: "User Registered" });
  } catch (error) {
    console.error("Register error:", error.message);
    return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({
      message: "Unable to register right now",
    });
  }
};

export const login = async (req, res) => {
  const { username, password } = req.body || {};

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    !username.trim() ||
    !password
  ) {
    return res.status(httpStatus.BAD_REQUEST).json({
      message: "Username and password are required.",
    });
  }

  try {
    const trimmedUsername = username.trim().toLowerCase();
    const user = await User.findOne({ username: trimmedUsername });
    if (!user) {
      return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid username or password" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid username or password" });
    }

    const token = crypto.randomBytes(24).toString("hex");
    user.tokenHash = hashToken(token);
    user.tokenExpiresAt = new Date(Date.now() + SESSION_DURATION_MS);
    await user.save();

    return res.status(httpStatus.OK).json({ token });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({
      message: "Unable to log in right now",
    });
  }
};

export const addToHistory = async (req, res) => {
  const { meeting_code, meetingCode } = req.body || {};
  const codeInput = typeof meeting_code === "string" ? meeting_code : meetingCode;

  if (typeof codeInput !== "string" || !codeInput.trim()) {
    return res.status(httpStatus.BAD_REQUEST).json({ message: "Meeting code is required." });
  }
  const code = codeInput.trim();

  try {
    const user = await findSessionUser(req);
    if (!user || user.username === "guest") {
      return res.status(httpStatus.UNAUTHORIZED).json({ message: "Authentication is required." });
    }

    const newMeeting = new Meeting({
      user_id: user.username,
      meetingCode: code,
      date: new Date(),
    });

    await newMeeting.save();
    return res.status(httpStatus.CREATED).json({ message: "Meeting saved to history." });
  } catch (error) {
    console.error("Add history error:", error.message);
    return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({
      message: "Unable to save meeting history.",
    });
  }
};

export const getUserHistory = async (req, res) => {
  try {
    const user = await findSessionUser(req);
    if (!user || user.username === "guest") {
      return res.status(httpStatus.OK).json([]);
    }

    const meetings = await Meeting.find({ user_id: user.username }).sort({ date: -1 });
    return res.status(httpStatus.OK).json(Array.isArray(meetings) ? meetings : []);
  } catch (error) {
    console.error("Get history error:", error.message);
    return res.status(httpStatus.OK).json([]);
  }
};

export const getMe = async (req, res) => {
  try {
    const user = await findSessionUser(req);
    if (!user || user.username === "guest") return res.status(httpStatus.UNAUTHORIZED).json({ message: "Authentication is required." });
    return res.status(httpStatus.OK).json({ name: user.name, username: user.username });
  } catch (error) {
    console.error("Get me error:", error.message);
    return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Unable to verify session." });
  }
};

export const logout = async (req, res) => {
  try {
    const user = await findSessionUser(req);
    if (!user) return res.status(httpStatus.UNAUTHORIZED).json({ message: "Authentication is required." });
    user.tokenHash = "";
    user.tokenExpiresAt = null;
    await user.save();
    return res.status(httpStatus.OK).json({ message: "Logged out" });
  } catch (error) {
    console.error("Logout error:", error.message);
    return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Unable to log out." });
  }
};
