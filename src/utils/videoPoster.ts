const MAX_POSTER_EDGE = 480;
const FRAME_TIMEOUT_MS = 15_000;

export async function createVideoPoster(file: Blob): Promise<File> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    const frameReady = new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        cleanup();
        reject(new Error('Timed out while reading the first video frame.'));
      }, FRAME_TIMEOUT_MS);
      const cleanup = () => {
        window.clearTimeout(timeout);
        video.removeEventListener('loadeddata', onLoadedData);
        video.removeEventListener('error', onError);
      };
      const onLoadedData = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('Could not read the first video frame.'));
      };
      video.addEventListener('loadeddata', onLoadedData, { once: true });
      video.addEventListener('error', onError, { once: true });
    });

    video.src = objectUrl;
    video.load();
    const playback = video.play();
    if (playback) {
      void playback.catch((error: unknown) => {
        if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
          console.warn('Video frame generation could not start inline playback:', error);
        }
      });
    }
    await frameReady;
    video.pause();

    if (!video.videoWidth || !video.videoHeight) {
      throw new Error('The video did not provide frame dimensions.');
    }

    const scale = Math.min(1, MAX_POSTER_EDGE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Could not create a video thumbnail canvas.');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error('Could not encode the video thumbnail.'));
      }, 'image/jpeg', 0.78);
    });
    return new File([blob], 'video-thumbnail.jpg', { type: 'image/jpeg' });
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
