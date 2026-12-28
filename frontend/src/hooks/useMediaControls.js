import { useState, useRef, useCallback } from "react";

// Canvas fallback video track generator when physical webcam is locked or unavailable
const createFallbackVideoTrack = (label = "Camera in use / unavailable") => {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");

  const draw = () => {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Draw avatar circle
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2 - 20, 50, 0, Math.PI * 2);
    ctx.fill();
    // Draw status label
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 50);
  };

  draw();
  const timer = setInterval(draw, 1000);
  const stream = canvas.captureStream(15);
  const track = stream.getVideoTracks()[0];
  if (track) {
    const origStop = track.stop.bind(track);
    track.stop = () => {
      clearInterval(timer);
      origStop();
    };
  }
  return track;
};

export const useMediaControls = () => {
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const cameraRequestRef = useRef(null);
  const [video, setVideo] = useState(true);
  const [audio, setAudio] = useState(true);
  const [screen, setScreen] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [screenAvailable] = useState(
    Boolean(typeof navigator !== "undefined" && navigator.mediaDevices?.getDisplayMedia)
  );
  const [devicesAvailable, setDevicesAvailable] = useState({
    video: true,
    audio: true,
  });

  const initCamera = useCallback(async () => {
    if (localStreamRef.current?.getTracks().some((track) => track.readyState === "live")) {
      return localStreamRef.current;
    }
    if (cameraRequestRef.current) return cameraRequestRef.current;
    cameraRequestRef.current = (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        localStreamRef.current = stream;
        setDevicesAvailable({ video: true, audio: true });
        setMediaError("");
        setVideo(true);
        setAudio(true);
        return stream;
      } catch (err) {
        console.warn("getUserMedia error:", err.name, err.message);
        let errMsg = "Camera unavailable or in use by another app";
        if (err.name === "NotAllowedError") {
          errMsg = "Camera permission was denied";
        } else if (err.name === "NotFoundError") {
          errMsg = "No camera or microphone device found";
        }
        setMediaError(errMsg);

        // Graceful fallback: attempt audio-only if video is locked or failed
        let audioTrack = null;
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          audioTrack = audioStream.getAudioTracks()[0];
          setDevicesAvailable({ video: false, audio: true });
          setAudio(true);
        } catch (audioErr) {
          console.warn("getUserMedia (audio) error:", audioErr.name, audioErr.message);
          setDevicesAvailable({ video: false, audio: false });
          setAudio(false);
        }

        // Generate fallback video track so WebRTC negotiation and screen share swapping always succeed
        const fallbackVideoTrack = createFallbackVideoTrack(errMsg);
        const tracks = [];
        if (fallbackVideoTrack) tracks.push(fallbackVideoTrack);
        if (audioTrack) tracks.push(audioTrack);

        const fallbackStream = new MediaStream(tracks);
        localStreamRef.current = fallbackStream;
        setVideo(false);
        return fallbackStream;
      } finally {
        cameraRequestRef.current = null;
      }
    })();
    return cameraRequestRef.current;
  }, []);

  const toggleVideo = useCallback(() => {
    if (!localStreamRef.current) return;
    const next = !video;
    localStreamRef.current.getVideoTracks().forEach((track) => {
      track.enabled = next;
    });
    setVideo(next);
  }, [video]);

  const toggleAudio = useCallback(() => {
    if (!localStreamRef.current) return;
    const next = !audio;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
    setAudio(next);
  }, [audio]);

  const startScreenShare = useCallback(
    async (onTrackReplace) => {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        screenStreamRef.current = screenStream;

        const screenTrack = screenStream.getVideoTracks()[0];
        if (screenTrack) {
          if (onTrackReplace) {
            await onTrackReplace(screenTrack);
          }

          screenTrack.onended = async () => {
            await stopScreenShare(onTrackReplace);
          };
        }

        setScreen(true);
        return screenStream;
      } catch (err) {
        console.warn("getDisplayMedia error:", err.name, err.message);
        return null;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const stopScreenShare = useCallback(
    async (onTrackReplace) => {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        screenStreamRef.current = null;
      }

      const cameraTrack = localStreamRef.current?.getVideoTracks()[0];
      if (cameraTrack && onTrackReplace) {
        await onTrackReplace(cameraTrack);
      }
      setScreen(false);
    },
    []
  );

  const stopAllMedia = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      screenStreamRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      localStreamRef.current = null;
    }
  }, []);

  return {
    localStreamRef,
    video,
    audio,
    screen,
    screenAvailable,
    devicesAvailable,
    mediaError,
    initCamera,
    toggleVideo,
    toggleAudio,
    startScreenShare,
    stopScreenShare,
    stopAllMedia,
  };
};
