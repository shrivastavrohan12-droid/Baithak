import { useState, useRef, useCallback } from "react";

export const useChat = () => {
  const [messages, setMessages] = useState([]);
  const [showChat, setShowChat] = useState(false);
  const showChatRef = useRef(false);
  const [newMessages, setNewMessages] = useState(0);

  const toggleChat = useCallback(() => {
    setShowChat((prev) => {
      const next = !prev;
      showChatRef.current = next;
      if (next) {
        setNewMessages(0);
      }
      return next;
    });
  }, []);

  const addIncomingMessage = useCallback(
    (data, sender, senderId, currentSocketId) => {
      setMessages((prev) => [...prev, { sender, data }]);
      const isFromOther = senderId && currentSocketId && senderId !== currentSocketId;
      if (!showChatRef.current && isFromOther) {
        setNewMessages((prev) => prev + 1);
      }
    },
    []
  );

  const sendChatMessage = useCallback((socket, text, username) => {
    const trimmed = (text || "").trim();
    if (!trimmed || !socket) return false;

    socket.emit("chat-message", trimmed, username || "Guest");
    return true;
  }, []);

  return {
    messages,
    showChat,
    newMessages,
    toggleChat,
    addIncomingMessage,
    sendChatMessage,
  };
};
