import { useEffect, useMemo, useRef } from 'react';

interface YouTubeEmbedStageProps {
  videoId: string;
  title: string;
  langCode: string;
  vq: string;
  onEmbedError: (videoId: string, reason: string, errorCode: number) => void;
}

/**
 * Mounts a clean https://www.youtube.com/embed/{videoId}?autoplay=1&rel=0&modestbranding=1&playsinline=1
 * iframe with explicit full dimensions and NO enablejsapi / origin params or YT.Player hijacking
 * so Chrome renders both video picture and audio reliably (never a black screen).
 */
export function YouTubeEmbedStage({
  videoId,
  title,
  vq,
  onEmbedError,
}: YouTubeEmbedStageProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const onErrorRef = useRef(onEmbedError);
  const loadedRef = useRef(false);
  const reportedErrorRef = useRef(false);
  const watchdogRef = useRef<number | null>(null);
  onErrorRef.current = onEmbedError;

  const embedSrc = useMemo(() => {
    const base = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
    return vq ? `${base}&vq=${encodeURIComponent(vq)}` : base;
  }, [videoId, vq]);

  useEffect(() => {
    let cancelled = false;
    loadedRef.current = false;
    reportedErrorRef.current = false;

    // Auto-skip to next server if iframe never finishes loading within 3s
    watchdogRef.current = window.setTimeout(() => {
      if (!cancelled && !loadedRef.current && !reportedErrorRef.current) {
        reportedErrorRef.current = true;
        onErrorRef.current(videoId, 'YouTube iframe did not finish loading within 3 seconds.', -1);
      }
    }, 3000);

    return () => {
      cancelled = true;
      if (watchdogRef.current) {
        window.clearTimeout(watchdogRef.current);
        watchdogRef.current = null;
      }
      const frame = iframeRef.current;
      if (frame) {
        try {
          frame.src = 'about:blank';
        } catch {
          // ignore cross-origin teardown errors
        }
      }
    };
  }, [videoId, embedSrc]);

  return (
    <iframe
      ref={iframeRef}
      key={videoId}
      src={embedSrc}
      title={title}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
      onLoad={() => {
        loadedRef.current = true;
        if (watchdogRef.current) {
          window.clearTimeout(watchdogRef.current);
          watchdogRef.current = null;
        }
      }}
      className="relative z-20 block h-full w-full min-h-[380px] border-0 bg-black md:min-h-[480px]"
    />
  );
}
