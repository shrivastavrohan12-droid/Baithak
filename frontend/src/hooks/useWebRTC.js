import { useState, useRef, useCallback, useEffect } from "react";

const MAX_ICE_RESTARTS = 3;
const DISCONNECT_GRACE_MS = 5000;
const RESTART_TIMEOUT_MS = 15000;

const cleanEnvValue = (value = "") => {
  const trimmed = String(value).trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
};

export const getTurnEnvStatus = () => {
  const rawUrl = cleanEnvValue(process.env.REACT_APP_TURN_URL || "");
  const username = cleanEnvValue(process.env.REACT_APP_TURN_USERNAME || "");
  const credential = cleanEnvValue(process.env.REACT_APP_TURN_CREDENTIAL || "");
  const urls = rawUrl
    .split(",")
    .map((url) =>
      url
        .trim()
        .replace(/^['"]+|['"]+$/g, "")
        .trim(),
    )
    .filter(Boolean);

  return {
    hasUrl: urls.length > 0,
    hasUsername: Boolean(username),
    hasCredential: Boolean(credential),
    hasTurn: urls.length > 0 && Boolean(username) && Boolean(credential),
    turnServers:
      urls.length > 0 && username && credential
        ? urls.map((url) => ({ urls: url, username, credential }))
        : [],
  };
};

const createPeerConfig = (relayOnly) => {
  const { turnServers } = getTurnEnvStatus();

  return {
    iceServers:
      relayOnly && turnServers.length > 0
        ? turnServers
        : [{ urls: "stun:stun.l.google.com:19302" }, ...turnServers],
    ...(relayOnly ? { iceTransportPolicy: "relay" } : {}),
  };
};

const isPeerConnected = (peer) =>
  peer.connectionState === "connected" ||
  (!peer.connectionState &&
    (peer.iceConnectionState === "connected" ||
      peer.iceConnectionState === "completed"));

const isPeerFailed = (peer) =>
  peer.connectionState === "failed" || peer.iceConnectionState === "failed";

const isPeerDisconnected = (peer) =>
  peer.connectionState === "disconnected" ||
  peer.iceConnectionState === "disconnected";

export const useWebRTC = (debugEnabled = false, relayOnly = false) => {
  const peersRef = useRef({});
  const peerMetaRef = useRef({});
  const iceCandidatesQueueRef = useRef({});
  const disconnectTimersRef = useRef({});
  const restartTimersRef = useRef({});
  const remoteStreamsRef = useRef({});
  const [videos, setVideos] = useState([]);
  const [debugPeers, setDebugPeers] = useState({});

  const turnStatusRef = useRef(getTurnEnvStatus());

  const updateDebugPeer = useCallback(
    (peerId, values) => {
      if (!debugEnabled) return;
      setDebugPeers((previous) => ({
        ...previous,
        [peerId]: { ...previous[peerId], ...values },
      }));
    },
    [debugEnabled],
  );

  const updatePeerVideo = useCallback((peerId, updates) => {
    setVideos((prev) => {
      const existing = prev.find((v) => v.socketId === peerId);
      if (existing) {
        return prev.map((v) =>
          v.socketId === peerId ? { ...v, ...updates } : v,
        );
      }
      return [
        ...prev,
        {
          socketId: peerId,
          stream: updates.stream ?? null,
          displayName: updates.displayName || "Participant",
          status: updates.status || "Connecting",
        },
      ];
    });
  }, []);

  const clearPeerTimers = useCallback((peerId) => {
    clearTimeout(disconnectTimersRef.current[peerId]);
    delete disconnectTimersRef.current[peerId];
    clearTimeout(restartTimersRef.current[peerId]);
    delete restartTimersRef.current[peerId];
  }, []);

  const getOrCreateMeta = useCallback(
    (peerId, displayName) => {
      if (!peerMetaRef.current[peerId]) {
        peerMetaRef.current[peerId] = {
          displayName: displayName || "Participant",
          restartCount: 0,
          relayMode: relayOnly,
          generation: 0,
          recoveryInFlight: false,
          sawAttemptChange: false,
          relayGathered: false,
          iceErrorCodes: [],
        };
      } else if (displayName && displayName !== "Participant") {
        peerMetaRef.current[peerId].displayName = displayName;
      }
      return peerMetaRef.current[peerId];
    },
    [relayOnly],
  );

  useEffect(() => {
    if (!debugEnabled) return undefined;
    const interval = setInterval(async () => {
      await Promise.all(
        Object.entries(peersRef.current).map(async ([peerId, peer]) => {
          try {
            const stats = await peer.getStats();
            const reports = new Map();
            stats.forEach((report) => reports.set(report.id, report));
            const inboundVideo = [...reports.values()].find(
              (report) =>
                report.type === "inbound-rtp" && report.kind === "video",
            );
            const inboundAudio = [...reports.values()].find(
              (report) =>
                report.type === "inbound-rtp" && report.kind === "audio",
            );
            const transport = [...reports.values()].find(
              (report) =>
                report.type === "transport" && report.selectedCandidatePairId,
            );
            const pair =
              reports.get(transport?.selectedCandidatePairId) ||
              [...reports.values()].find(
                (report) => report.type === "candidate-pair" && report.selected,
              );
            const candidate = reports.get(pair?.localCandidateId);
            const meta = peerMetaRef.current[peerId];
            const statsHasRelay = [...reports.values()].some(
              (report) =>
                report.type === "local-candidate" &&
                report.candidateType === "relay",
            );
            if (statsHasRelay && meta && !meta.relayGathered) {
              meta.relayGathered = true;
            }
            updateDebugPeer(peerId, {
              connectionState: peer.connectionState,
              iceConnectionState: peer.iceConnectionState,
              candidateType: candidate?.candidateType || "pending",
              bytesReceived: inboundVideo?.bytesReceived ?? 0,
              audioBytesReceived: inboundAudio?.bytesReceived ?? 0,
              framesDecoded: inboundVideo?.framesDecoded ?? 0,
              relayGathered: Boolean(meta?.relayGathered),
              iceErrorCodes: meta?.iceErrorCodes || [],
              relayMode: Boolean(meta?.relayMode),
              restartCount: meta?.restartCount ?? 0,
            });
          } catch {}
        }),
      );
    }, 2000);
    return () => clearInterval(interval);
  }, [debugEnabled, updateDebugPeer]);

  const closePeerOnly = useCallback(
    (peerId) => {
      clearPeerTimers(peerId);
      const existing = peersRef.current[peerId];
      if (existing) {
        existing.onicecandidate = null;
        existing.onicecandidateerror = null;
        existing.onconnectionstatechange = null;
        existing.oniceconnectionstatechange = null;
        existing.ontrack = null;
        try {
          existing.close();
        } catch {}
        delete peersRef.current[peerId];
      }
      iceCandidatesQueueRef.current[peerId] = [];
      delete remoteStreamsRef.current[peerId];
    },
    [clearPeerTimers],
  );

  const sendOfferRef = useRef(null);
  const recoverPeerRef = useRef(null);

  const createPeer = useCallback(
    (
      peerId,
      socket,
      localStream,
      displayName = "Participant",
      options = {},
    ) => {
      if (!peerId || peerId === socket?.id) return undefined;
      if (!options.force && peersRef.current[peerId]) {
        const meta = getOrCreateMeta(peerId, displayName);
        if (displayName && displayName !== "Participant") {
          updatePeerVideo(peerId, { displayName: meta.displayName });
        }
        return peersRef.current[peerId];
      }

      if (options.force) {
        closePeerOnly(peerId);
      }

      const meta = getOrCreateMeta(peerId, displayName);
      if (typeof options.relayMode === "boolean") {
        meta.relayMode = options.relayMode;
      }
      if (typeof options.generation === "number") {
        meta.generation = options.generation;
      }
      meta.relayGathered = false;
      meta.iceErrorCodes = [];
      meta.sawAttemptChange = false;

      const peer = new RTCPeerConnection(createPeerConfig(meta.relayMode));
      const generation = meta.generation;
      peersRef.current[peerId] = peer;
      iceCandidatesQueueRef.current[peerId] = [];

      const initialStatus =
        meta.relayMode && !turnStatusRef.current.hasTurn
          ? "Failed"
          : options.initialStatus || "Connecting";

      updatePeerVideo(peerId, {
        stream: null,
        displayName: meta.displayName,
        status: initialStatus,
      });

      updateDebugPeer(peerId, {
        connectionState: peer.connectionState,
        iceConnectionState: peer.iceConnectionState,
        relayMode: meta.relayMode,
        relayGathered: false,
        iceErrorCodes: [],
        restartCount: meta.restartCount,
      });

      // Attach local media tracks
      if (localStream) {
        localStream.getTracks().forEach((track) => {
          try {
            peer.addTrack(track, localStream);
          } catch (e) {
            console.warn("Error adding track to peer:", e.message);
          }
        });
      }

      // ICE Candidate Exchange
      peer.onicecandidate = ({ candidate }) => {
        if (!candidate || peersRef.current[peerId] !== peer) return;
        const isRelay =
          candidate.type === "relay" ||
          (typeof candidate.candidate === "string" &&
            candidate.candidate.includes(" typ relay"));
        if (isRelay && !meta.relayGathered) {
          meta.relayGathered = true;
          updateDebugPeer(peerId, { relayGathered: true });
        }
        if (socket) {
          socket.emit(
            "signal",
            peerId,
            JSON.stringify({ ice: candidate, generation }),
          );
        }
      };

      peer.onicecandidateerror = (event) => {
        if (peersRef.current[peerId] !== peer) return;
        const code = event?.errorCode;
        if (code !== undefined && !meta.iceErrorCodes.includes(code)) {
          meta.iceErrorCodes = [...meta.iceErrorCodes, code];
          updateDebugPeer(peerId, { iceErrorCodes: meta.iceErrorCodes });
        }
      };

      const handleStateChange = () => {
        if (peersRef.current[peerId] !== peer) return;
        updateDebugPeer(peerId, {
          connectionState: peer.connectionState,
          iceConnectionState: peer.iceConnectionState,
          relayMode: meta.relayMode,
          restartCount: meta.restartCount,
        });

        if (meta.relayMode && !turnStatusRef.current.hasTurn) {
          updatePeerVideo(peerId, { status: "Failed" });
          return;
        }

        if (isPeerConnected(peer)) {
          clearPeerTimers(peerId);
          meta.recoveryInFlight = false;
          meta.sawAttemptChange = false;
          meta.restartCount = 0;
          updatePeerVideo(peerId, { status: "Connected" });
          updateDebugPeer(peerId, { restartCount: 0 });
          return;
        }

        if (
          peer.connectionState === "connecting" ||
          peer.iceConnectionState === "checking"
        ) {
          if (meta.recoveryInFlight) {
            meta.sawAttemptChange = true;
          }
          updatePeerVideo(peerId, {
            status:
              meta.restartCount > 0 || meta.relayMode
                ? "Reconnecting"
                : "Connecting",
          });
          return;
        }

        if (isPeerFailed(peer)) {
          clearTimeout(disconnectTimersRef.current[peerId]);
          delete disconnectTimersRef.current[peerId];
          if (meta.recoveryInFlight && !meta.sawAttemptChange) {
            return;
          }
          clearTimeout(restartTimersRef.current[peerId]);
          delete restartTimersRef.current[peerId];
          meta.recoveryInFlight = false;
          meta.sawAttemptChange = false;

          const isOwner = Boolean(socket?.id && socket.id < peerId);
          if (isOwner) {
            recoverPeerRef.current?.(peerId, socket, localStream);
          } else {
            updatePeerVideo(peerId, { status: "Failed" });
          }
          return;
        }

        if (isPeerDisconnected(peer)) {
          updatePeerVideo(peerId, { status: "Reconnecting" });
          if (!disconnectTimersRef.current[peerId]) {
            disconnectTimersRef.current[peerId] = setTimeout(() => {
              delete disconnectTimersRef.current[peerId];
              if (
                peersRef.current[peerId] === peer &&
                isPeerDisconnected(peer)
              ) {
                const isOwner = Boolean(socket?.id && socket.id < peerId);
                if (isOwner) {
                  recoverPeerRef.current?.(peerId, socket, localStream);
                } else {
                  updatePeerVideo(peerId, { status: "Failed" });
                }
              }
            }, DISCONNECT_GRACE_MS);
          }
        }
      };

      peer.onconnectionstatechange = handleStateChange;
      peer.oniceconnectionstatechange = handleStateChange;

      // Remote Track Handler
      peer.ontrack = (event) => {
        if (peersRef.current[peerId] !== peer) return;
        const track = event.track;
        // Some browsers provide no stream in RTCTrackEvent; do not discard that media.
        let remoteStream = event.streams[0] || remoteStreamsRef.current[peerId];
        if (!remoteStream) {
          remoteStream = new MediaStream();
          remoteStreamsRef.current[peerId] = remoteStream;
        }
        if (
          !remoteStream
            .getTracks()
            .some((existingTrack) => existingTrack.id === track.id)
        ) {
          remoteStream.addTrack(track);
        }
        const updateTrackState = () =>
          updateDebugPeer(peerId, {
            trackMuted: track.muted,
            trackEnded: track.readyState === "ended",
          });
        track.onmute = updateTrackState;
        track.onunmute = updateTrackState;
        track.onended = updateTrackState;
        updateTrackState();

        updatePeerVideo(peerId, {
          stream: remoteStream,
          displayName: meta.displayName,
        });
      };

      return peer;
    },
    [
      clearPeerTimers,
      closePeerOnly,
      getOrCreateMeta,
      updateDebugPeer,
      updatePeerVideo,
    ],
  );

  const sendOffer = useCallback(
    async (peerId, peer, socket, options = {}) => {
      if (!peer || peer.signalingState === "closed" || !socket) return;
      const meta = getOrCreateMeta(peerId);
      const generation = meta.generation;
      try {
        if (options.iceRestart) {
          if (peer.signalingState !== "stable") {
            await peer.setLocalDescription({ type: "rollback" });
          }
          peer.restartIce?.();
        }
        const offer = await peer.createOffer(
          options.iceRestart ? { iceRestart: true } : undefined,
        );
        await peer.setLocalDescription(offer);
        socket.emit(
          "signal",
          peerId,
          JSON.stringify({ sdp: peer.localDescription, generation }),
        );
      } catch (err) {
        console.warn("Offer creation error:", err.message);
        if (options.iceRestart) {
          meta.recoveryInFlight = false;
        }
      }
    },
    [getOrCreateMeta],
  );

  sendOfferRef.current = sendOffer;

  const rebuildInRelayMode = useCallback(
    (peerId, socket, localStream, isInitiator) => {
      const meta = getOrCreateMeta(peerId);
      const nextGeneration = meta.generation + 1;
      meta.relayMode = true;
      meta.restartCount = 0;
      meta.recoveryInFlight = false;
      meta.sawAttemptChange = false;
      meta.generation = nextGeneration;

      const peer = createPeer(peerId, socket, localStream, meta.displayName, {
        force: true,
        relayMode: true,
        generation: nextGeneration,
        initialStatus: "Reconnecting",
      });

      if (isInitiator && socket) {
        socket.emit(
          "signal",
          peerId,
          JSON.stringify({
            control: "relay-fallback",
            generation: nextGeneration,
          }),
        );
        sendOfferRef.current?.(peerId, peer, socket);
      }
    },
    [createPeer, getOrCreateMeta],
  );

  const recoverPeer = useCallback(
    async (peerId, socket, localStream) => {
      // Only the lower socket id owns automatic ICE restart / relay fallback.
      if (!socket?.id || socket.id > peerId) return;
      const peer = peersRef.current[peerId];
      if (!peer || peer.signalingState === "closed") return;
      const meta = getOrCreateMeta(peerId);
      if (meta.recoveryInFlight) return;

      if (meta.restartCount < MAX_ICE_RESTARTS) {
        meta.restartCount += 1;
        meta.recoveryInFlight = true;
        meta.sawAttemptChange = false;
        updatePeerVideo(peerId, { status: "Reconnecting" });
        updateDebugPeer(peerId, {
          restartCount: meta.restartCount,
          relayMode: meta.relayMode,
        });

        clearTimeout(restartTimersRef.current[peerId]);
        restartTimersRef.current[peerId] = setTimeout(() => {
          delete restartTimersRef.current[peerId];
          const currentPeer = peersRef.current[peerId];
          if (currentPeer === peer && !isPeerConnected(currentPeer)) {
            meta.recoveryInFlight = false;
            recoverPeerRef.current?.(peerId, socket, localStream);
          }
        }, RESTART_TIMEOUT_MS);

        await sendOffer(peerId, peer, socket, { iceRestart: true });
        return;
      }

      if (!meta.relayMode && turnStatusRef.current.hasTurn) {
        rebuildInRelayMode(peerId, socket, localStream, true);
        return;
      }

      updatePeerVideo(peerId, { status: "Failed" });
    },
    [
      getOrCreateMeta,
      rebuildInRelayMode,
      sendOffer,
      updateDebugPeer,
      updatePeerVideo,
    ],
  );

  recoverPeerRef.current = recoverPeer;

  const retryPeer = useCallback(
    (peerId, socket, localStream) => {
      if (!peerId || !socket?.id) return;
      const isOwner = socket.id < peerId;
      if (!isOwner) {
        updatePeerVideo(peerId, { status: "Reconnecting" });
        socket.emit(
          "signal",
          peerId,
          JSON.stringify({ control: "retry-request" }),
        );
        return;
      }

      const meta = getOrCreateMeta(peerId);
      clearPeerTimers(peerId);
      meta.recoveryInFlight = false;
      meta.sawAttemptChange = false;

      if (
        meta.restartCount >= MAX_ICE_RESTARTS &&
        !meta.relayMode &&
        turnStatusRef.current.hasTurn
      ) {
        rebuildInRelayMode(peerId, socket, localStream, true);
        return;
      }

      const nextGeneration = meta.generation + 1;
      meta.generation = nextGeneration;
      meta.restartCount = 0;

      const peer = createPeer(peerId, socket, localStream, meta.displayName, {
        force: true,
        relayMode: meta.relayMode,
        generation: nextGeneration,
        initialStatus: "Reconnecting",
      });

      socket.emit(
        "signal",
        peerId,
        JSON.stringify({
          control: "rebuild",
          relayMode: meta.relayMode,
          generation: nextGeneration,
        }),
      );
      sendOffer(peerId, peer, socket);
    },
    [
      clearPeerTimers,
      createPeer,
      getOrCreateMeta,
      rebuildInRelayMode,
      sendOffer,
      updatePeerVideo,
    ],
  );

  const handleSignal = useCallback(
    async (fromId, payload, socket, localStream, memberNames = {}) => {
      try {
        const signal = JSON.parse(payload);
        const meta = getOrCreateMeta(fromId, memberNames[fromId]);

        if (signal.control === "retry-request") {
          if (socket?.id && socket.id < fromId) {
            retryPeer(fromId, socket, localStream);
          }
          return;
        }

        if (signal.control === "relay-fallback") {
          const nextGeneration =
            typeof signal.generation === "number"
              ? signal.generation
              : meta.generation + 1;
          createPeer(fromId, socket, localStream, memberNames[fromId], {
            force: true,
            relayMode: true,
            generation: nextGeneration,
            initialStatus: "Reconnecting",
          });
          return;
        }

        if (signal.control === "rebuild") {
          const nextGeneration =
            typeof signal.generation === "number"
              ? signal.generation
              : meta.generation + 1;
          createPeer(fromId, socket, localStream, memberNames[fromId], {
            force: true,
            relayMode: Boolean(signal.relayMode),
            generation: nextGeneration,
            initialStatus: "Reconnecting",
          });
          return;
        }

        // Ignore stale signals from previous peer generations.
        if (
          typeof signal.generation === "number" &&
          signal.generation < meta.generation
        ) {
          return;
        }

        const peer = createPeer(
          fromId,
          socket,
          localStream,
          memberNames[fromId],
        );
        if (!peer) return;

        if (signal.sdp) {
          if (signal.sdp.type === "offer") {
            if (peer.signalingState !== "stable") {
              await peer.setLocalDescription({ type: "rollback" });
            }
            if (meta.relayMode && !turnStatusRef.current.hasTurn) {
              updatePeerVideo(fromId, { status: "Failed" });
            } else if (meta.relayMode || meta.restartCount > 0) {
              updatePeerVideo(fromId, { status: "Reconnecting" });
            }
          }
          await peer.setRemoteDescription(
            new RTCSessionDescription(signal.sdp),
          );

          // Process any buffered ICE candidates for this peer
          const queued = iceCandidatesQueueRef.current[fromId] || [];
          while (queued.length > 0) {
            const cand = queued.shift();
            await peer.addIceCandidate(new RTCIceCandidate(cand));
          }

          if (signal.sdp.type === "offer") {
            const answer = await peer.createAnswer();
            await peer.setLocalDescription(answer);
            socket.emit(
              "signal",
              fromId,
              JSON.stringify({
                sdp: peer.localDescription,
                generation: meta.generation,
              }),
            );
          }
        }

        if (signal.ice) {
          if (peer.remoteDescription && peer.remoteDescription.type) {
            await peer.addIceCandidate(new RTCIceCandidate(signal.ice));
          } else {
            // Buffer candidate until remote description is set
            if (!iceCandidatesQueueRef.current[fromId]) {
              iceCandidatesQueueRef.current[fromId] = [];
            }
            iceCandidatesQueueRef.current[fromId].push(signal.ice);
          }
        }
      } catch (err) {
        console.warn("Signal processing warning:", err.message);
      }
    },
    [createPeer, getOrCreateMeta, retryPeer, updatePeerVideo],
  );

  const handleUserJoined = useCallback(
    async (
      joinedId,
      clients,
      socket,
      localStream,
      _displayName,
      memberNames = {},
    ) => {
      clients.forEach((clientId) => {
        if (clientId !== socket?.id) {
          createPeer(clientId, socket, localStream, memberNames[clientId]);
        }
      });

      // If this client is the newly joined user, initiate offers to existing peers
      if (joinedId === socket?.id) {
        for (const peerId of Object.keys(peersRef.current)) {
          const peer = peersRef.current[peerId];
          await sendOffer(peerId, peer, socket);
        }
      }
    },
    [createPeer, sendOffer],
  );

  const handleUserLeft = useCallback(
    (peerId) => {
      closePeerOnly(peerId);
      delete peerMetaRef.current[peerId];
      setDebugPeers((previous) => {
        const { [peerId]: _removed, ...remaining } = previous;
        return remaining;
      });
      setVideos((prev) => prev.filter((v) => v.socketId !== peerId));
    },
    [closePeerOnly],
  );

  const replaceOutgoingVideoTrack = useCallback(async (newTrack) => {
    const peers = Object.values(peersRef.current);
    await Promise.all(
      peers.map(async (peer) => {
        try {
          const sender = peer
            .getSenders()
            .find((s) => s.track && s.track.kind === "video");
          if (sender) {
            await sender.replaceTrack(newTrack);
          }
        } catch (err) {
          console.warn("Track replace error:", err.message);
        }
      }),
    );
  }, []);

  const cleanupPeers = useCallback(() => {
    Object.keys(peersRef.current).forEach((peerId) => closePeerOnly(peerId));
    Object.values(disconnectTimersRef.current).forEach(clearTimeout);
    Object.values(restartTimersRef.current).forEach(clearTimeout);
    disconnectTimersRef.current = {};
    restartTimersRef.current = {};
    peerMetaRef.current = {};
    setVideos([]);
    setDebugPeers({});
  }, [closePeerOnly]);

  return {
    videos,
    debugPeers,
    turnEnvStatus: turnStatusRef.current,
    updateDebugPeer,
    peersRef,
    createPeer,
    handleSignal,
    handleUserJoined,
    handleUserLeft,
    retryPeer,
    replaceOutgoingVideoTrack,
    cleanupPeers,
  };
};
