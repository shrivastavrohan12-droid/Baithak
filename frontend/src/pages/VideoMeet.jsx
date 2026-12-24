import React, { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import io from "socket.io-client";
import SERVER_URL from "../config/env";
import { useMediaControls } from "../hooks/useMediaControls";
import { useWebRTC } from "../hooks/useWebRTC";
import { useChat } from "../hooks/useChat";
import { Lobby } from "../components/Lobby";
import { ControlBar } from "../components/ControlBar";
import { ChatPanel } from "../components/ChatPanel";
import { VideoTile } from "../components/VideoTile";
import styles from "../styles/videoComponent.module.css";

export default function VideoMeet() {
  const { url: meetingCode } = useParams();
  const navigate = useNavigate();
  const [inLobby, setInLobby] = useState(true);
  const [username, setUsername] = useState("");
  const [connectionError, setConnectionError] = useState("");

  const socketRef = useRef(null);
  const memberNamesRef = useRef({});

  const {
    localStreamRef,
    video,
    audio,
    screen,
    screenAvailable,
    mediaError,
    initCamera,
    toggleVideo,
    toggleAudio,
    startScreenShare,
    stopScreenShare,
    stopAllMedia,
  } = useMediaControls();

  const {
    videos,
    handleSignal,
    handleUserJoined,
    handleUserLeft,
    replaceOutgoingVideoTrack,
    cleanupPeers,
  } = useWebRTC();

  const {
    messages,
    showChat,
    newMessages,
    toggleChat,
    addIncomingMessage,
    sendChatMessage,
  } = useChat();

  // Initialize camera for lobby preview
  useEffect(() => {
    initCamera();
    return () => {
      stopAllMedia();
      cleanupPeers();
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connectToRoom = async () => {
    if (!username.trim()) return;

    const stream = await initCamera();
    if (!stream) {
      setConnectionError("Camera or microphone could not be started.");
      return;
    }

    const socket = io(SERVER_URL, {
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      const roomPath = meetingCode || window.location.pathname;
      socket.emit("join-call", roomPath, username);
    });

    socket.on("connect_error", () => setConnectionError("Unable to reach the meeting server. Check your connection and try again."));
    socket.on("user-joined", (joinedId, clients, displayName, memberNames) => {
      memberNamesRef.current = memberNames || {};
      handleUserJoined(joinedId, clients, socket, localStreamRef.current, displayName, memberNames);
    });

    socket.on("signal", (fromId, payload) => {
      handleSignal(fromId, payload, socket, localStreamRef.current, memberNamesRef.current);
    });

    socket.on("chat-message", (data, sender, senderId) => {
      addIncomingMessage(data, sender, senderId, socket.id);
    });

    socket.on("user-left", (peerId) => {
      handleUserLeft(peerId);
    });

    setInLobby(false);
  };

  const handleToggleScreen = async () => {
    if (screen) {
      await stopScreenShare(replaceOutgoingVideoTrack);
    } else {
      await startScreenShare(replaceOutgoingVideoTrack);
    }
  };

  const handleEndCall = () => {
    stopAllMedia();
    cleanupPeers();
    if (socketRef.current) {
      socketRef.current.disconnect();
    }
    const token = localStorage.getItem("token");
    navigate(token ? "/home" : "/");
  };

  if (inLobby) {
    return (
      <Lobby
        username={username}
        setUsername={setUsername}
        onConnect={connectToRoom}
        localStream={localStreamRef.current}
      />
    );
  }

  return (
    <div className={styles.meetVideoContainer}>
      {mediaError && (
        <div className={styles.cameraWarningBanner}>
          <span>⚠️ {mediaError}</span>
        </div>
      )}
      {connectionError && <div className={styles.cameraWarningBanner}>{connectionError}</div>}

      {showChat && (
        <ChatPanel
          messages={messages}
          onClose={toggleChat}
          onSendMessage={(text) =>
            sendChatMessage(socketRef.current, text, username)
          }
        />
      )}

      <ControlBar
        video={video}
        audio={audio}
        screen={screen}
        screenAvailable={screenAvailable}
        newMessages={newMessages}
        onToggleVideo={toggleVideo}
        onToggleAudio={toggleAudio}
        onToggleScreen={handleToggleScreen}
        onToggleChat={toggleChat}
        onEndCall={handleEndCall}
      />

      {/* Local participant floating tile */}
      <VideoTile
        stream={localStreamRef.current}
        isLocal={true}
        label={username || "You"}
        className={styles.meetUserVideo}
      />

      {/* Remote participants video conference grid */}
      <div className={styles.conferenceView}>
        {videos.map((item) => (
          <VideoTile
            key={item.socketId}
            stream={item.stream}
            isLocal={false}
            label={item.displayName || "Participant"}
          />
        ))}
      </div>
    </div>
  );
}
