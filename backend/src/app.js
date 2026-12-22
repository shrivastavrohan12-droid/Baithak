import http from "node:http";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { connectToSocket } from "./sockets/socketManager.js";
import userRoutes from "./routes/users.routes.js";
import { errorHandler } from "./middleware/errorHandler.js";

const app = express();
const server = http.createServer(app);

const PORT = Number(process.env.PORT) || env.PORT || 8000;
app.set("trust proxy", 1);

// Initialize WebRTC signaling & chat Socket.IO instance
const io = connectToSocket(server);

// Middleware
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        origin === env.FRONTEND_URL ||
        (env.NODE_ENV !== "production" && /^http:\/\/localhost:\d+$/.test(origin))
      ) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
  })
);
app.use(express.json({ limit: "40kb" }));
app.use(express.urlencoded({ limit: "40kb", extended: true }));

// Health Check
app.get("/health", (_req, res) => res.status(200).send("ok"));

// API Routes
app.use("/api/v1/users", userRoutes);

// Centralized error handler
app.use(errorHandler);

// Attach error handler to HTTP server before listen to handle EADDRINUSE cleanly
server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(
      `Port ${PORT} is already in use. Stop the other process or change PORT in .env`
    );
  } else {
    console.error("Server error:", error.message || error);
  }
  process.exit(1);
});

// Graceful shutdown on termination signals
let isShuttingDown = false;
const gracefulShutdown = () => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  const forceExitTimer = setTimeout(() => {
    process.exit(1);
  }, 5000);
  forceExitTimer.unref();

  io.close(() => {
    server.close(async () => {
      try {
        await mongoose.connection.close();
      } catch {}
      process.exit(0);
    });
  });
};

process.on("SIGINT", gracefulShutdown);
process.on("SIGTERM", gracefulShutdown);

// Bootstrap server
const startServer = async () => {
  try {
    await connectDB();
    server.listen(PORT, () => {
      console.log(`Listening on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

startServer();

export { app, server };

