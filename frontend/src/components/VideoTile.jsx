import React, { useEffect, useRef, useState } from "react";
import styles from "../styles/videoComponent.module.css";

export const VideoTile = ({ stream, isLocal = false, label, className }) => {
  const videoRef = useRef(null);
  const [needsPlay, setNeedsPlay] = useState(false);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().then(() => setNeedsPlay(false)).catch(() => setNeedsPlay(true));
    }
  }, [stream]);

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
      />
      <div className={styles.videoLabel}>
        {tileLabel}
      </div>
      {needsPlay && <button className={styles.playButton} onClick={play}>Tap to play</button>}
    </div>
  );
};
