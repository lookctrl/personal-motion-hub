import { useRef } from "react";
import { Box, Film, Sparkles } from "lucide-react";
import type { Motion } from "../types";

export function MotionPreview({ motion, controls = false, autoPlay = false, className = "" }: {
  motion: Motion;
  controls?: boolean;
  autoPlay?: boolean;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canPlayVideo = motion.previewKind === "video" && Boolean(motion.previewUrl);
  if (canPlayVideo) {
    return (
      <video
        ref={videoRef}
        className={`motion-media ${className}`}
        src={motion.previewUrl ?? undefined}
        poster={motion.posterUrl ?? undefined}
        muted
        loop
        playsInline
        controls={controls}
        autoPlay={autoPlay}
        preload={controls ? "metadata" : "metadata"}
        onMouseEnter={(event) => {
          const video = event.currentTarget;
          if (!controls) {
            video.muted = true;
            void video.play().catch(() => undefined);
          }
        }}
        onMouseLeave={(event) => {
          if (!controls) event.currentTarget.pause();
        }}
      />
    );
  }
  if (motion.previewKind === "image" && (motion.previewUrl || motion.posterUrl)) {
    return (
      <img
        className={`motion-media ${className}`}
        src={motion.previewUrl || motion.posterUrl || undefined}
        alt={motion.title}
        loading="lazy"
      />
    );
  }
  const Icon = motion.category === "icons" ? Sparkles : motion.source === "shotcraft" ? Film : Box;
  return (
    <div className={`motion-media motion-placeholder ${className}`}>
      <Icon size={34} strokeWidth={1.5} />
      <span>{motion.categoryLabel || motion.title}</span>
    </div>
  );
}
