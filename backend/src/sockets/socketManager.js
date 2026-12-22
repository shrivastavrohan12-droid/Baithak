import { Server } from "socket.io";
import { env } from "../config/env.js";

export const connectToSocket = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        // Allow requests with no origin, configured CORS_ORIGIN, or any localhost port in dev
        if (
          !origin ||
          origin === env.FRONTEND_URL ||
          (env.NODE_ENV !== "production" && /^http:\/\/localhost:\d+$/.test(origin))
        ) {
          callback(null, true);
        } else {
          callback(new Error("CORS blocked"));
        }
      },
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // In-memory room and message tracking
  const rooms = new Map(); // roomName -> Set<socketId>
  const roomMessages = new Map(); // roomName -> Array<{ sender, data, socketId, time }>
  const socketRoomMap = new Map(); // socketId -> roomName
  const isValidRoom = (room) => typeof room === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(room) && !["home", "auth", "history"].includes(room.toLowerCase());

  io.on("connection", (socket) => {
    socket.on("join-call", (rawPath, rawName) => {
      if (typeof rawPath !== "string") return;
      const room = rawPath.trim();
      if (!isValidRoom(room)) return;
      const displayName = typeof rawName === "string" && rawName.trim() ? rawName.trim().slice(0, 50) : "Participant";
      socket.data.displayName = displayName;

      const previousRoom = socketRoomMap.get(socket.id);
      if (previousRoom && previousRoom !== room) {
        const previousMembers = rooms.get(previousRoom);
        previousMembers?.delete(socket.id);
        previousMembers?.forEach((memberId) => io.to(memberId).emit("user-left", socket.id));
        if (previousMembers?.size === 0) { rooms.delete(previousRoom); roomMessages.delete(previousRoom); }
      }

      if (!rooms.has(room)) {
        rooms.set(room, new Set());
        roomMessages.set(room, []);
      }

      const roomMembers = rooms.get(room);
      roomMembers.add(socket.id);
      socketRoomMap.set(socket.id, room);

      const membersList = Array.from(roomMembers);
      const memberNames = Object.fromEntries(membersList.map((memberId) => [memberId, io.sockets.sockets.get(memberId)?.data.displayName || "Participant"]));

      // Notify all members in the room that a user joined
      membersList.forEach((memberId) => {
        io.to(memberId).emit("user-joined", socket.id, membersList, displayName, memberNames);
      });

      // Send chat history to the newly connected user
      const pastMessages = roomMessages.get(room) || [];
      pastMessages.forEach((msg) => {
        socket.emit("chat-message", msg.data, msg.sender, msg.socketId);
      });
    });

    socket.on("signal", (toId, signalData) => {
      const room = socketRoomMap.get(socket.id);
      if (room && toId && signalData && rooms.get(room)?.has(toId)) {
        io.to(toId).emit("signal", socket.id, signalData);
      }
    });

    socket.on("chat-message", (data, sender) => {
      const room = socketRoomMap.get(socket.id);
      if (!room || !rooms.has(room)) return;
      if (typeof data !== "string" || data.length === 0 || data.length > 1000) return;
      if (typeof sender !== "string" || sender.length === 0 || sender.length > 50) return;
      const now = Date.now();
      const recentMessages = socket.data.chatTimestamps || [];
      socket.data.chatTimestamps = recentMessages.filter((time) => now - time < 10000);
      if (socket.data.chatTimestamps.length >= 10) return;
      socket.data.chatTimestamps.push(now);

      const messageObj = {
        sender: sender || "Anonymous",
        data,
        socketId: socket.id,
        time: new Date(),
      };

      const messagesList = roomMessages.get(room);
      if (messagesList) {
        messagesList.push(messageObj);
        if (messagesList.length > 100) messagesList.shift();
      }

      const roomMembers = rooms.get(room);
      if (roomMembers) {
        roomMembers.forEach((memberId) => {
          io.to(memberId).emit("chat-message", data, messageObj.sender, socket.id);
        });
      }
    });

    socket.on("disconnect", () => {
      const room = socketRoomMap.get(socket.id);
      if (!room) return;

      socketRoomMap.delete(socket.id);
      const roomMembers = rooms.get(room);

      if (roomMembers) {
        roomMembers.delete(socket.id);

        // Notify remaining peers in the room
        roomMembers.forEach((memberId) => {
          io.to(memberId).emit("user-left", socket.id);
        });

        // Clean up empty rooms to prevent memory leaks
        if (roomMembers.size === 0) {
          rooms.delete(room);
          roomMessages.delete(room);
        }
      }
    });
  });

  return io;
};
