import React, { useEffect, useRef } from "react";
import { TextField, Button } from "@mui/material";
import styles from "../styles/videoComponent.module.css";

export const Lobby = ({
  username,
  setUsername,
  onConnect,
  localStream,
}) => {
  const previewVideoRef = useRef(null);

  useEffect(() => {
    if (previewVideoRef.current && localStream) {
      previewVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && username.trim()) {
      onConnect();
    }
  };

  return (
    <div className={styles.lobby}>
      <h2>Enter into Lobby</h2>
      <TextField
        label="Your name"
        variant="outlined"
        value={username}
        autoFocus
        onChange={(e) => setUsername(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Enter your name"
      />
      <Button
        variant="contained"
        color="primary"
        disabled={!username.trim()}
        onClick={onConnect}
      >
        Connect
      </Button>
      <video
        ref={previewVideoRef}
        autoPlay
        muted
        playsInline
        style={{ width: "min(100%, 480px)", borderRadius: "12px", marginTop: "12px" }}
      />
    </div>
  );
};
