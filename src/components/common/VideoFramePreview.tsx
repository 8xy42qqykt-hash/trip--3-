import React, { useEffect, useRef, useState } from 'react';

const videoFrameCache = new Map<string, string>();

interface VideoFramePreviewProps {
  url: string;
  className: string;
}

export const VideoFramePreview: React.FC<VideoFramePreviewProps> = ({ url, className }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isNearViewport, setIsNearViewport] = useState(false);
  const [poster, setPoster] = useState(() => videoFrameCache.get(url) || '');

  useEffect(() => {
    setPoster(videoFrameCache.get(url) || '');
    setIsNearViewport(false);
  }, [url]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || poster || isNearViewport) return;
    if (!('IntersectionObserver' in window)) {
      setIsNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setIsNearViewport(true);
      observer.disconnect();
    }, { rootMargin: '240px' });
    observer.observe(video);
    return () => observer.disconnect();
  }, [isNearViewport, poster, url]);

  const captureFirstFrame = (event: React.SyntheticEvent<HTMLVideoElement>) => {
    const video = event.currentTarget;
    if (videoFrameCache.has(url)) {
      setPoster(videoFrameCache.get(url) || '');
      return;
    }
    if (!video.videoWidth || !video.videoHeight) return;

    try {
      const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Canvas 2D context is unavailable.');
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const frame = canvas.toDataURL('image/webp', 0.72);
      videoFrameCache.set(url, frame);
      setPoster(frame);
      video.pause();
    } catch (error) {
      console.error('Could not create a video frame preview:', error);
    }
  };

  return poster ? (
    <img src={poster} alt="" className={className} aria-hidden="true" />
  ) : (
    <video
      ref={videoRef}
      src={isNearViewport ? url : undefined}
      muted
      playsInline
      preload={isNearViewport ? 'auto' : 'none'}
      onLoadedData={captureFirstFrame}
      onError={(event) => console.error('Could not load a video frame preview:', event.currentTarget.error)}
      className={className}
      aria-hidden="true"
    />
  );
};
