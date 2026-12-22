import React from "react";
import { IconButton, Badge } from "@mui/material";
import VideocamIcon from "@mui/icons-material/Videocam";
import VideocamOffIcon from "@mui/icons-material/VideocamOff";
import CallEndIcon from "@mui/icons-material/CallEnd";
import MicIcon from "@mui/icons-material/Mic";
import MicOffIcon from "@mui/icons-material/MicOff";
import ScreenShareIcon from "@mui/icons-material/ScreenShare";
import StopScreenShareIcon from "@mui/icons-material/StopScreenShare";
import ChatIcon from "@mui/icons-material/Chat";
import styles from "../styles/videoComponent.module.css";

export const ControlBar = ({
  video,
  audio,
  screen,
  screenAvailable,
  newMessages,
  onToggleVideo,
  onToggleAudio,
  onToggleScreen,
  onToggleChat,
  onEndCall,
}) => {
  return (
    <div className={styles.buttonContainers}>
      <IconButton
        onClick={onToggleVideo}
        color={video ? "primary" : "inherit"}
        title={video ? "Turn camera off" : "Turn camera on"}
      >
        {video ? <VideocamIcon /> : <VideocamOffIcon />}
      </IconButton>

      <IconButton
        onClick={onEndCall}
        sx={{
          bgcolor: "error.main",
          color: "white",
          "&:hover": { bgcolor: "error.dark" },
          mx: 1,
        }}
        title="End call"
      >
        <CallEndIcon />
      </IconButton>

      <IconButton
        onClick={onToggleAudio}
        color={audio ? "primary" : "inherit"}
        title={audio ? "Mute microphone" : "Unmute microphone"}
      >
        {audio ? <MicIcon /> : <MicOffIcon />}
      </IconButton>

      {screenAvailable && (
        <IconButton
          onClick={onToggleScreen}
          color={screen ? "secondary" : "inherit"}
          title={screen ? "Stop screen share" : "Share screen"}
        >
          {screen ? <StopScreenShareIcon /> : <ScreenShareIcon />}
        </IconButton>
      )}

      <Badge badgeContent={newMessages} max={99} color="primary">
        <IconButton onClick={onToggleChat} color="inherit" title="Toggle chat">
          <ChatIcon />
        </IconButton>
      </Badge>
    </div>
  );
};
