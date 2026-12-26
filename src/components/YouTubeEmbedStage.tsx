import { useEffect, useRef, useState } from 'react';

interface YouTubePlayerInstance {
  destroy?: () => void;
}

interface YouTubeErrorEvent {
  data: number;
}

interface YouTubeGlobal {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width?: string;
      height?: string;
      host?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onError?: (event: YouTubeErrorEvent) => void;
      };
    }
  ) => YouTubePlayerInstance;
}

declare global {
  interface Window {
    YT?: YouTubeGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<boolean> | null = null;

function loadYouTubeIframeApi(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(true);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    const prevCallback = window.onYouTubeIframeAPIReady;
    const timeout = window.setTimeout(() => {
      resolve(Boolean(window.YT && typeof window.YT.Player === 'function'));
    }, 5000);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout);
      if (typeof prevCallback === 'function') {
        try {
          prevCallback();
        } catch {
          // ignore previous handler errors
        }
      }
      resolve(true);
    };

    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeout);
        resolve(false);
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

function describeYouTubeError(code: number): string {
  switch (code) {
    case 101:
    case 150:
      return 'The video owner disabled external website embedding ("Video unavailable").';
    case 100:
      return 'This YouTube video was removed or marked private.';
    case 5:
      return 'This YouTube video could not play in the HTML5 embed player.';
    default:
      return 'YouTube returned a playback error for this video.';
  }
}

interface YouTubeEmbedStageProps {
  videoId: string;
  title: string;
  langCode: string;
  vq: string;
  onEmbedError: (videoId: string, reason: string, errorCode: number) => void;
}

/**
 * Mounts a YouTube video via the official IFrame Player API so embed-disabled errors
 * (codes 100, 101, 150, 5, 2) are detected in real time and can fall back automatically
 * to Dailymotion or Archive.org MP4.
 * Falls back cleanly to a plain youtube-nocookie iframe if the IFrame API script is blocked.
 */
export function YouTubeEmbedStage({
  videoId,
  title,
  langCode,
  vq,
  onEmbedError,
}: YouTubeEmbedStageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const plainIframeRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const onErrorRef = useRef(onEmbedError);
  onErrorRef.current = onEmbedError;

  const [usePlainIframe, setUsePlainIframe] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setUsePlainIframe(false);

    const mountPlayer = async () => {
      const loaded = await loadYouTubeIframeApi();
      if (cancelled) return;
      if (!loaded || !window.YT || !hostRef.current) {
        setUsePlainIframe(true);
        return;
      }

      // Clear any previous node inside hostRef before creating a fresh YT.Player
      hostRef.current.innerHTML = '';
      const target = document.createElement('div');
      target.className = 'h-full w-full';
      hostRef.current.appendChild(target);

      const origin =
        typeof window !== 'undefined' && window.location.origin.startsWith('http')
          ? window.location.origin
          : undefined;

      const playerVars: Record<string, string | number> = {
        autoplay: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
        hl: langCode,
        cc_lang_pref: langCode,
        vq,
      };
      if (origin) {
        playerVars.origin = origin;
      }

      try {
        playerRef.current = new window.YT.Player(target, {
          videoId,
          width: '100%',
          height: '100%',
          host: 'https://www.youtube-nocookie.com',
          playerVars,
          events: {
            onError: (event) => {
              if (cancelled) return;
              const code = Number(event?.data ?? 0);
              onErrorRef.current(videoId, describeYouTubeError(code), code);
            },
          },
        });
      } catch {
        if (!cancelled) {
          setUsePlainIframe(true);
        }
      }
    };

    void mountPlayer();

    return () => {
      cancelled = true;
      try {
        playerRef.current?.destroy?.();
      } catch {
        // ignore teardown errors
      }
      playerRef.current = null;
      if (hostRef.current) {
        const iframes = hostRef.current.querySelectorAll('iframe');
        iframes.forEach((frame) => {
          try {
            frame.src = 'about:blank';
          } catch {
            // ignore blanking errors
          }
          frame.remove();
        });
        hostRef.current.innerHTML = '';
      }
    };
  }, [videoId, langCode, vq]);

  useEffect(() => {
    const frame = plainIframeRef.current;
    return () => {
      if (frame) {
        try {
          frame.src = 'about:blank';
        } catch {
          // ignore blanking errors
        }
      }
    };
  }, [usePlainIframe, videoId]);

  if (usePlainIframe) {
    const originParam =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? `&origin=${encodeURIComponent(window.location.origin)}`
        : '';
    const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
      videoId
    )}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&vq=${encodeURIComponent(
      vq
    )}&hl=${encodeURIComponent(langCode)}&cc_lang_pref=${encodeURIComponent(
      langCode
    )}${originParam}`;

    return (
      <iframe
        ref={plainIframeRef}
        src={src}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen; web-share"
        allowFullScreen
        className="h-full w-full border-0"
      />
    );
  }

  return (
    <div
      ref={hostRef}
      aria-label={title}
      className="h-full w-full [&_iframe]:h-full [&_iframe]:w-full [&_iframe]:border-0"
    />
  );
}
