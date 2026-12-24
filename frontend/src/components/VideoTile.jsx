import React, { useEffect, useRef, useState } from "react";
import styles from "../styles/videoComponent.module.css";

export const VideoTile = ({ stream, isLocal = false, label, className, onDebugState }) => {
  const videoRef = useRef(null);
  const onDebugStateRef = useRef(onDebugState);
  const [needsPlay, setNeedsPlay] = useState(false);

  useEffect(() => {
    onDebugStateRef.current = onDebugState;
  }, [onDebugState]);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().then(() => setNeedsPlay(false)).catch(() => setNeedsPlay(true));
    }
  }, [stream]);

  useEffect(() => {
    if (isLocal || !stream || !onDebugStateRef.current) return undefined;
    const report = () => {
      const track = stream.getVideoTracks()[0];
      onDebugStateRef.current?.({
        videoPaused: videoRef.current?.paused ?? true,
        videoReadyState: videoRef.current?.readyState ?? 0,
        trackMuted: track?.muted ?? false,
        trackEnded: track?.readyState === "ended",
      });
    };
    const video = videoRef.current;
    ["playing", "pause", "waiting", "loadeddata"].forEach((event) => video?.addEventListener(event, report));
    report();
    const interval = setInterval(report, 2000);
    return () => {
      clearInterval(interval);
      ["playing", "pause", "waiting", "loadeddata"].forEach((event) => video?.removeEventListener(event, report));
    };
  }, [stream, isLocal]);

  const play = () => videoRef.current?.play().then(() => setNeedsPlay(false)).catch(() => setNeedsPlay(true));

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
      <div className={styles.videoLabel}>
        {tileLabel}
      </div>
      {needsPlay && <button className={styles.playButton} onClick={play}>Tap to start video and audio</button>}
    </div>
  );
};
