import { useState, useRef, useCallback, useEffect } from "react";

const turnUrl = process.env.REACT_APP_TURN_URL;
const PEER_CONFIG = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }, ...(turnUrl ? [{ urls: turnUrl, username: process.env.REACT_APP_TURN_USERNAME, credential: process.env.REACT_APP_TURN_CREDENTIAL }] : [])] };

export const useWebRTC = (debugEnabled = false) => {
  const peersRef = useRef({});
  const iceCandidatesQueueRef = useRef({});
  const [videos, setVideos] = useState([]);
  const [debugPeers, setDebugPeers] = useState({});

  const updateDebugPeer = useCallback((peerId, values) => {
    if (!debugEnabled) return;
    setDebugPeers((previous) => ({
      ...previous,
      [peerId]: { ...previous[peerId], ...values },
    }));
  }, [debugEnabled]);

  useEffect(() => {
    if (!debugEnabled) return undefined;
    const interval = setInterval(async () => {
      await Promise.all(Object.entries(peersRef.current).map(async ([peerId, peer]) => {
        try {
          const stats = await peer.getStats();
          const reports = new Map();
          stats.forEach((report) => reports.set(report.id, report));
          const inbound = [...reports.values()].find((report) => report.type === "inbound-rtp" && report.kind === "video");
          const transport = [...reports.values()].find((report) => report.type === "transport" && report.selectedCandidatePairId);
          const pair = reports.get(transport?.selectedCandidatePairId) || [...reports.values()].find((report) => report.type === "candidate-pair" && report.selected);
          const candidate = reports.get(pair?.localCandidateId);
          updateDebugPeer(peerId, {
            connectionState: peer.connectionState,
            iceConnectionState: peer.iceConnectionState,
            candidateType: candidate?.candidateType || "pending",
            bytesReceived: inbound?.bytesReceived ?? 0,
            framesDecoded: inbound?.framesDecoded ?? 0,
          });
        } catch {}
      }));
    }, 2000);
    return () => clearInterval(interval);
  }, [debugEnabled, updateDebugPeer]);

  const createPeer = useCallback((peerId, socket, localStream, displayName = "Participant") => {
    if (!peerId || peerId === socket?.id || peersRef.current[peerId]) {
      return peersRef.current[peerId];
    }

    const peer = new RTCPeerConnection(PEER_CONFIG);
    peersRef.current[peerId] = peer;
    iceCandidatesQueueRef.current[peerId] = [];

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
      if (candidate && socket) {
        socket.emit("signal", peerId, JSON.stringify({ ice: candidate }));
      }
    };

    peer.onconnectionstatechange = () => {
      updateDebugPeer(peerId, { connectionState: peer.connectionState, iceConnectionState: peer.iceConnectionState });
      if (peer.connectionState === "failed") {
        try {
          peer.restartIce();
          peer.createOffer({ iceRestart: true })
            .then((offer) => peer.setLocalDescription(offer))
            .then(() => socket?.emit("signal", peerId, JSON.stringify({ sdp: peer.localDescription })))
            .catch(() => {});
        } catch {}
      }
    };

    peer.oniceconnectionstatechange = () => {
      updateDebugPeer(peerId, { connectionState: peer.connectionState, iceConnectionState: peer.iceConnectionState });
    };

    // Remote Track Handler
    peer.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (!remoteStream) return;

      const track = event.track;
      const updateTrackState = () => updateDebugPeer(peerId, {
        trackMuted: track.muted,
        trackEnded: track.readyState === "ended",
      });
      track.onmute = updateTrackState;
      track.onunmute = updateTrackState;
      track.onended = updateTrackState;
      updateTrackState();

      setVideos((prev) => {
        const existing = prev.find((v) => v.socketId === peerId);
        if (existing) {
          return prev.map((v) =>
            v.socketId === peerId ? { ...v, stream: remoteStream } : v
          );
        }
        return [...prev, { socketId: peerId, stream: remoteStream, displayName }];
      });
    };

    return peer;
  }, [updateDebugPeer]);

  const handleSignal = useCallback(
    async (fromId, payload, socket, localStream, memberNames = {}) => {
      try {
        const signal = JSON.parse(payload);
        const peer = createPeer(fromId, socket, localStream, memberNames[fromId]);
        if (!peer) return;

        if (signal.sdp) {
          if (signal.sdp.type === "offer" && peer.signalingState !== "stable") {
            await peer.setLocalDescription({ type: "rollback" });
          }
          await peer.setRemoteDescription(new RTCSessionDescription(signal.sdp));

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
              JSON.stringify({ sdp: peer.localDescription })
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
    [createPeer]
  );

  const handleUserJoined = useCallback(
    async (joinedId, clients, socket, localStream, _displayName, memberNames = {}) => {
      clients.forEach((clientId) => {
        if (clientId !== socket?.id) {
          createPeer(clientId, socket, localStream, memberNames[clientId]);
        }
      });

      // If this client is the newly joined user, initiate offers to existing peers
      if (joinedId === socket?.id) {
        for (const peerId of Object.keys(peersRef.current)) {
          const peer = peersRef.current[peerId];
          if (peer && peer.signalingState !== "closed") {
            try {
              const offer = await peer.createOffer();
              await peer.setLocalDescription(offer);
              socket.emit(
                "signal",
                peerId,
                JSON.stringify({ sdp: peer.localDescription })
              );
            } catch (err) {
              console.warn("Offer creation error:", err.message);
            }
          }
        }
      }
    },
    [createPeer]
  );

  const handleUserLeft = useCallback((peerId) => {
    if (peersRef.current[peerId]) {
      try {
        peersRef.current[peerId].close();
      } catch {}
      delete peersRef.current[peerId];
    }
    delete iceCandidatesQueueRef.current[peerId];
    setDebugPeers((previous) => {
      const { [peerId]: _removed, ...remaining } = previous;
      return remaining;
    });
    setVideos((prev) => prev.filter((v) => v.socketId !== peerId));
  }, []);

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
      })
    );
  }, []);

  const cleanupPeers = useCallback(() => {
    Object.values(peersRef.current).forEach((peer) => {
      try {
        peer.close();
      } catch {}
    });
    peersRef.current = {};
    iceCandidatesQueueRef.current = {};
    setVideos([]);
    setDebugPeers({});
  }, []);

  return {
    videos,
    debugPeers,
    updateDebugPeer,
    peersRef,
    createPeer,
    handleSignal,
    handleUserJoined,
    handleUserLeft,
    replaceOutgoingVideoTrack,
    cleanupPeers,
  };
};
