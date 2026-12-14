import React, { useCallback, useEffect, useRef, useState } from 'react';

const videoFrameCache = new Map<string, string>();
const videoFrameBlobCache = new Map<string, Blob>();

interface VideoFramePreviewProps {
  url: string;
  className: string;
  posterUrl?: string | null;
  onPosterReady?: (poster: Blob) => void | Promise<void>;
}

export const VideoFramePreview: React.FC<VideoFramePreviewProps> = ({
  url,
  className,
  posterUrl,
  onPosterReady,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isNearViewport, setIsNearViewport] = useState(false);
  const [corsFallback, setCorsFallback] = useState(false);
  const [poster, setPoster] = useState(() => posterUrl || videoFrameCache.get(url) || '');
  const notifiedUrlRef = useRef('');

  useEffect(() => {
    setPoster(posterUrl || videoFrameCache.get(url) || '');
    setIsNearViewport(false);
    setCorsFallback(false);
    notifiedUrlRef.current = '';
  }, [posterUrl, url]);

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

  const notifyPosterReady = useCallback((blob: Blob) => {
    if (!onPosterReady || notifiedUrlRef.current === url) return;
    notifiedUrlRef.current = url;
    try {
      void Promise.resolve(onPosterReady(blob)).catch((error: unknown) => {
        console.error('Could not save a video thumbnail:', error);
      });
    } catch (error) {
      console.error('Could not save a video thumbnail:', error);
    }
  }, [onPosterReady, url]);

  useEffect(() => {
    const blob = videoFrameBlobCache.get(url);
    if (!posterUrl && blob) notifyPosterReady(blob);
  }, [notifyPosterReady, posterUrl, url]);

  const captureFirstFrame = (event: React.SyntheticEvent<HTMLVideoElement>) => {
    const video = event.currentTarget;
    if (videoFrameCache.has(url)) {
      setPoster(videoFrameCache.get(url) || '');
      const blob = videoFrameBlobCache.get(url);
      if (blob) notifyPosterReady(blob);
      video.pause();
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
      const frame = canvas.toDataURL('image/jpeg', 0.78);
      videoFrameCache.set(url, frame);
      setPoster(frame);
      video.pause();
      canvas.toBlob((blob) => {
        if (!blob) {
          console.error('Could not encode a video thumbnail for storage.');
          return;
        }
        videoFrameBlobCache.set(url, blob);
        notifyPosterReady(blob);
      }, 'image/jpeg', 0.78);
    } catch (error) {
      video.pause();
      console.error('Could not create a video frame preview:', error);
    }
  };

  if (poster) {
    return <img src={poster} alt="" className={className} aria-hidden="true" />;
  }

  return (
    <video
      key={`${url}:${corsFallback ? 'fallback' : 'cors'}`}
      ref={videoRef}
      src={isNearViewport ? url : undefined}
      autoPlay
      muted
      playsInline
      preload={isNearViewport ? 'auto' : 'none'}
      crossOrigin={url.startsWith('blob:') || corsFallback ? undefined : 'anonymous'}
      onLoadedData={captureFirstFrame}
      onError={(event) => {
        if (!url.startsWith('blob:') && !corsFallback) {
          setCorsFallback(true);
          return;
        }
        console.error('Could not load a video frame preview:', event.currentTarget.error);
      }}
      className={className}
      aria-hidden="true"
    />
  );
};
