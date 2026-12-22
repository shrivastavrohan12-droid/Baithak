import { Server } from "socket.io";
import { env } from "../config/env.js";

export const connectToSocket = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        // Allow requests with no origin, configured CORS_ORIGIN, or any localhost port in dev
        if (
          !origin ||
          origin === env.CORS_ORIGIN ||
          /^http:\/\/localhost:\d+$/.test(origin)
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

  io.on("connection", (socket) => {
    socket.on("join-call", (rawPath) => {
      const room = (rawPath || "").trim();
      if (!room) return;

      if (!rooms.has(room)) {
        rooms.set(room, new Set());
        roomMessages.set(room, []);
      }

      const roomMembers = rooms.get(room);
      roomMembers.add(socket.id);
      socketRoomMap.set(socket.id, room);

      const membersList = Array.from(roomMembers);

      // Notify all members in the room that a user joined
      membersList.forEach((memberId) => {
        io.to(memberId).emit("user-joined", socket.id, membersList);
      });

      // Send chat history to the newly connected user
      const pastMessages = roomMessages.get(room) || [];
      pastMessages.forEach((msg) => {
        socket.emit("chat-message", msg.data, msg.sender, msg.socketId);
      });
    });

    socket.on("signal", (toId, signalData) => {
      if (toId && signalData) {
        io.to(toId).emit("signal", socket.id, signalData);
      }
    });

    socket.on("chat-message", (data, sender) => {
      const room = socketRoomMap.get(socket.id);
      if (!room || !rooms.has(room)) return;

      const messageObj = {
        sender: sender || "Anonymous",
        data,
        socketId: socket.id,
        time: new Date(),
      };

      const messagesList = roomMessages.get(room);
      if (messagesList) {
        messagesList.push(messageObj);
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
