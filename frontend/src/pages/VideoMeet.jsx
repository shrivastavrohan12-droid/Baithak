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
  const debugEnabled = new URLSearchParams(window.location.search).get("debug") === "1";
  const relayOnly = new URLSearchParams(window.location.search).get("relay") === "1";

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
    debugPeers,
    turnEnvStatus,
    updateDebugPeer,
    handleSignal,
    handleUserJoined,
    handleUserLeft,
    retryPeer,
    replaceOutgoingVideoTrack,
    cleanupPeers,
  } = useWebRTC(debugEnabled, relayOnly);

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
      {debugEnabled && (
        <div className={styles.debugOverlay} aria-live="polite">
          <strong>WebRTC debug</strong>
          <div>
            TURN in build: url {turnEnvStatus.hasUrl ? "yes" : "no"} · user {turnEnvStatus.hasUsername ? "yes" : "no"} · cred {turnEnvStatus.hasCredential ? "yes" : "no"}
          </div>
          {Object.entries(debugPeers).length === 0 ? <div>Waiting for peer…</div> : Object.entries(debugPeers).map(([peerId, info]) => (
            <div key={peerId} className={styles.debugPeer}>
              <div>{peerId.slice(0, 6)} · {info.connectionState || "new"} / {info.iceConnectionState || "new"} · {info.candidateType || "pending"} ({info.relayMode ? "relay" : "direct"}, restarts {info.restartCount ?? 0}/3)</div>
              <div>relay gathered: {info.relayGathered ? "yes" : "no"} · ice errors: {info.iceErrorCodes?.length ? info.iceErrorCodes.join(", ") : "none"}</div>
              <div>video {info.bytesReceived ?? 0}B · frames {info.framesDecoded ?? 0} · audio {info.audioBytesReceived ?? 0}B · paused {String(info.videoPaused ?? true)} · ready {info.videoReadyState ?? 0}</div>
              <div>track muted {String(info.trackMuted ?? false)} · ended {String(info.trackEnded ?? false)}</div>
            </div>
          ))}
        </div>
      )}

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
            status={item.status || "Connecting"}
            onRetry={() => retryPeer(item.socketId, socketRef.current, localStreamRef.current)}
            onDebugState={debugEnabled ? (state) => updateDebugPeer(item.socketId, state) : undefined}
          />
        ))}
      </div>
    </div>
  );
}
