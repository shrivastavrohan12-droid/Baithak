import React, { useState } from "react";
import { TextField, Button } from "@mui/material";
import styles from "../styles/videoComponent.module.css";

export const ChatPanel = ({ messages, onSendMessage, onClose }) => {
  const [inputText, setInputText] = useState("");

  const handleSend = () => {
    if (!inputText.trim()) return;
    onSendMessage(inputText.trim());
    setInputText("");
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <aside className={styles.chatRoom}>
      <div className={styles.chatContainer}>
        <div className={styles.chatHeader}>
          <h2>Chat</h2>
          <button className={styles.chatCloseButton} onClick={onClose} aria-label="Close chat">×</button>
        </div>
        <div className={styles.chattingDisplay}>
          {messages.length === 0 ? (
            <p style={{ color: "#6b7280", textAlign: "center", marginTop: "24px" }}>
              No Messages Yet
            </p>
          ) : (
            messages.map((item, index) => (
              <div key={index} style={{ marginBottom: "10px", wordBreak: "break-word" }}>
                <strong style={{ color: "#2563eb" }}>{item.sender}: </strong>
                <span style={{ color: "#1f2937" }}>{item.data}</span>
              </div>
            ))
          )}
        </div>
        <div className={styles.chattingArea}>
          <TextField
            size="small"
            placeholder="Enter your chat"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            fullWidth
            sx={{ bgcolor: "#f9fafb", borderRadius: 1 }}
          />
          <Button variant="contained" onClick={handleSend} sx={{ ml: 1 }}>
            Send
          </Button>
        </div>
      </div>
    </aside>
  );
};
