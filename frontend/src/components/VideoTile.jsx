import React, { useEffect, useRef, useState } from "react";
import styles from "../styles/videoComponent.module.css";

export const VideoTile = ({
  stream,
  isLocal = false,
  label,
  status = "Connecting",
  onRetry,
  className,
  onDebugState,
}) => {
  const videoRef = useRef(null);
  const onDebugStateRef = useRef(onDebugState);
  const [needsPlay, setNeedsPlay] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);

  useEffect(() => {
    onDebugStateRef.current = onDebugState;
  }, [onDebugState]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!stream) {
      video.srcObject = null;
      setHasFrame(false);
      setNeedsPlay(false);
      return;
    }
    if (video.srcObject !== stream) {
      video.srcObject = stream;
      setHasFrame(false);
    }
    video
      .play()
      .then(() => setNeedsPlay(false))
      .catch(() => setNeedsPlay(true));
  }, [stream]);

  useEffect(() => {
    if (isLocal || !stream) return undefined;
    const video = videoRef.current;
    const updateMediaState = () => {
      const hasVideo = Boolean(
        video && video.videoWidth > 0 && video.videoHeight > 0,
      );
      setHasFrame(hasVideo);
      if (onDebugStateRef.current) {
        const track = stream.getVideoTracks()[0];
        onDebugStateRef.current({
          videoPaused: video?.paused ?? true,
          videoReadyState: video?.readyState ?? 0,
          trackMuted: track?.muted ?? false,
          trackEnded: track?.readyState === "ended",
        });
      }
    };
    const events = ["playing", "pause", "waiting", "loadeddata", "resize"];
    events.forEach((event) => video?.addEventListener(event, updateMediaState));
    updateMediaState();
    const interval = setInterval(updateMediaState, 2000);
    return () => {
      clearInterval(interval);
      events.forEach((event) =>
        video?.removeEventListener(event, updateMediaState),
      );
    };
  }, [stream, isLocal]);

  const play = () =>
    videoRef.current
      ?.play()
      .then(() => setNeedsPlay(false))
      .catch(() => setNeedsPlay(true));

  const tileLabel = label || (isLocal ? "You" : "Participant");

  if (isLocal) {
    return (
      <div className={styles.localVideoWrapper}>
        <video
          ref={videoRef}
          className={className}
          autoPlay
          playsInline
          muted={true}
        />
      </div>
    );
  }

  const showStatusOverlay = status !== "Connected" || !stream || !hasFrame;

  return (
    <div className={styles.videoTileWrapper}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={false}
        onPause={() => setNeedsPlay(true)}
        onPlaying={() => setNeedsPlay(false)}
      />
      {showStatusOverlay && (
        <div className={styles.statusOverlay} role="status" aria-live="polite">
          <span>{status}</span>
          {status === "Failed" && onRetry && (
            <button
              type="button"
              className={styles.retryButton}
              onClick={onRetry}
            >
              Retry
            </button>
          )}
        </div>
      )}
      <div className={styles.videoLabel}>{tileLabel}</div>
      <div className={styles.videoStatusBadge} data-status={status}>
        {status}
      </div>
      {needsPlay && status === "Connected" && hasFrame && (
        <button type="button" className={styles.playButton} onClick={play}>
          Tap to start video and audio
        </button>
      )}
    </div>
  );
};
