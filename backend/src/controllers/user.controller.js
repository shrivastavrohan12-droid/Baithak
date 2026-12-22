import crypto from "node:crypto";
import bcrypt from "bcrypt";
import httpStatus from "http-status";
import { User } from "../models/user.model.js";
import { Meeting } from "../models/meeting.model.js";

export const register = async (req, res) => {
  const { name, username, password } = req.body || {};

  if (!name?.trim() || !username?.trim() || !password || password.length < 6) {
    return res.status(httpStatus.BAD_REQUEST).json({
      message: "Name, username, and password (at least 6 characters) are required.",
    });
  }

  try {
    const trimmedUsername = username.trim().toLowerCase();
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
      error: error.message,
    });
  }
};

export const login = async (req, res) => {
  const { username, password } = req.body || {};

  if (!username?.trim() || !password) {
    return res.status(httpStatus.BAD_REQUEST).json({
      message: "Username and password are required.",
    });
  }

  try {
    const trimmedUsername = username.trim().toLowerCase();
    const user = await User.findOne({ username: trimmedUsername });
    if (!user) {
      return res.status(httpStatus.NOT_FOUND).json({ message: "User Not Found" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid Username or password" });
    }

    const token = crypto.randomBytes(24).toString("hex");
    user.token = token;
    await user.save();

    return res.status(httpStatus.OK).json({ token });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({
      message: "Unable to log in right now",
      error: error.message,
    });
  }
};

export const addToHistory = async (req, res) => {
  const { token, meeting_code, meetingCode } = req.body || {};
  const code = (meeting_code || meetingCode || "").trim();

  if (!code) {
    return res.status(httpStatus.BAD_REQUEST).json({ message: "Meeting code is required." });
  }

  try {
    let userId = "guest";
    if (token) {
      const user = await User.findOne({ token });
      if (user) {
        userId = user.username;
      }
    }

    const newMeeting = new Meeting({
      user_id: userId,
      meetingCode: code,
      date: new Date(),
    });

    await newMeeting.save();
    return res.status(httpStatus.CREATED).json({ message: "Meeting saved to history." });
  } catch (error) {
    console.error("Add history error:", error.message);
    return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({
      message: "Unable to save meeting history.",
      error: error.message,
    });
  }
};

export const getUserHistory = async (req, res) => {
  const { token } = req.query || {};

  if (!token) {
    // Always return an array to prevent meetings.map crashes
    return res.status(httpStatus.OK).json([]);
  }

  try {
    const user = await User.findOne({ token });
    if (!user) {
      return res.status(httpStatus.OK).json([]);
    }

    const meetings = await Meeting.find({ user_id: user.username }).sort({ date: -1 });
    return res.status(httpStatus.OK).json(Array.isArray(meetings) ? meetings : []);
  } catch (error) {
    console.error("Get history error:", error.message);
    // Guarantees empty array fallback on unexpected server error
    return res.status(httpStatus.OK).json([]);
  }
};
