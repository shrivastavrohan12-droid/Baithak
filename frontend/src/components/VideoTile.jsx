import React, { useEffect, useRef } from "react";
import styles from "../styles/videoComponent.module.css";

export const VideoTile = ({ stream, isLocal = false, label, className }) => {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  }, [stream]);

  const tileLabel = label || (isLocal ? "You" : "Participant");

  if (isLocal) {
    return (
      <div style={{ position: "relative" }}>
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
      />
      <div className={styles.videoLabel}>
        {tileLabel}
      </div>
    </div>
  );
};
