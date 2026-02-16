import { forwardRef } from 'react';

interface VideoPlayerProps {
  src: string;
  className?: string;
}

export const VideoPlayer = forwardRef<HTMLVideoElement, VideoPlayerProps>(
  ({ src, className }, ref) => {
    return (
      <video
        ref={ref}
        src={src}
        className={className}
        playsInline
        muted
        preload="auto"
        crossOrigin="anonymous"
      />
    );
  },
);

VideoPlayer.displayName = 'VideoPlayer';
