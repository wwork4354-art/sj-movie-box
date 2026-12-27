import { useEffect, useId, useMemo, useRef } from 'react';

interface YouTubePlayerInstance {
  destroy?: () => void;
}

interface YouTubeErrorEvent {
  data: number;
}

interface YouTubeStateEvent {
  data: number;
}

interface YouTubeGlobal {
  Player: new (
    element: HTMLElement | string,
    options: {
      events?: {
        onReady?: () => void;
        onStateChange?: (event: YouTubeStateEvent) => void;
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
      return 'The video owner disabled external website embedding (error ' + code + ').';
    case 100:
      return 'This YouTube video was removed or marked private (error 100).';
    case 5:
      return 'This YouTube video could not decode in the HTML5 player (error 5).';
    case -1:
      return 'YouTube iframe did not finish loading in time.';
    default:
      return `YouTube returned playback error (${code}).`;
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
 * Mounts a standard https://www.youtube.com/embed/{id} iframe directly with
 * strict-origin-when-cross-origin referrer policy and full playback permissions so
 * browsers never render a black screen while audio/timer runs.
 * Attaches both the YouTube IFrame API listener and a postMessage + load watchdog
 * to catch error codes 100, 101, 150 (and load timeouts) and switch servers automatically.
 */
export function YouTubeEmbedStage({
  videoId,
  title,
  langCode,
  vq,
  onEmbedError,
}: YouTubeEmbedStageProps) {
  const reactId = useId();
  const iframeId = useMemo(
    () => `sj-yt-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}-${videoId}`,
    [reactId, videoId]
  );
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const onErrorRef = useRef(onEmbedError);
  const reportedErrorRef = useRef(false);
  const loadedRef = useRef(false);
  const watchdogRef = useRef<number | null>(null);
  onErrorRef.current = onEmbedError;

  const emitErrorOnce = (code: number) => {
    if (reportedErrorRef.current) return;
    reportedErrorRef.current = true;
    if (watchdogRef.current) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
    onErrorRef.current(videoId, describeYouTubeError(code), code);
  };

  const embedSrc = useMemo(() => {
    const params = new URLSearchParams({
      autoplay: '1',
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
      enablejsapi: '1',
      hl: langCode || 'en',
      cc_lang_pref: langCode || 'en',
    });
    if (vq) params.set('vq', vq);
    if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
      params.set('origin', window.location.origin);
    }
    return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
  }, [videoId, langCode, vq]);

  useEffect(() => {
    let cancelled = false;
    reportedErrorRef.current = false;
    loadedRef.current = false;

    // 1) Playback load watchdog: if iframe never fires load/ready within 9s, auto-switch server
    watchdogRef.current = window.setTimeout(() => {
      if (!cancelled && !loadedRef.current) {
        emitErrorOnce(-1);
      }
    }, 9000);

    // 2) Belt-and-suspenders postMessage listener for YouTube onError payloads (codes 100/101/150/5)
    const handleMessage = (event: MessageEvent) => {
      if (cancelled) return;
      if (
        typeof event.origin !== 'string' ||
        !/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/i.test(event.origin)
      ) {
        return;
      }
      if (iframeRef.current?.contentWindow && event.source !== iframeRef.current.contentWindow) {
        return;
      }
      try {
        const payload =
          typeof event.data === 'string' ? (JSON.parse(event.data) as Record<string, unknown>) : event.data;
        if (!payload || typeof payload !== 'object') return;
        const evt = (payload as { event?: string; info?: unknown }).event;
        const info = (payload as { event?: string; info?: unknown }).info;
        if (evt === 'onReady' || evt === 'initialDelivery' || evt === 'infoDelivery') {
          loadedRef.current = true;
          if (watchdogRef.current) {
            window.clearTimeout(watchdogRef.current);
            watchdogRef.current = null;
          }
        }
        if (evt === 'onError' && typeof info === 'number') {
          emitErrorOnce(info);
        }
      } catch {
        // ignore non-JSON messages from iframe
      }
    };
    window.addEventListener('message', handleMessage);

    // 3) Attach official YouTube IFrame API directly to the mounted standard youtube.com iframe
    const attachApi = async () => {
      const apiReady = await loadYouTubeIframeApi();
      if (cancelled || !apiReady || !window.YT || !iframeRef.current) return;
      try {
        playerRef.current = new window.YT.Player(iframeRef.current, {
          events: {
            onReady: () => {
              if (cancelled) return;
              loadedRef.current = true;
              if (watchdogRef.current) {
                window.clearTimeout(watchdogRef.current);
                watchdogRef.current = null;
              }
            },
            onStateChange: () => {
              if (cancelled) return;
              loadedRef.current = true;
              if (watchdogRef.current) {
                window.clearTimeout(watchdogRef.current);
                watchdogRef.current = null;
              }
            },
            onError: (event) => {
              if (cancelled) return;
              const code = Number(event?.data ?? 0);
              emitErrorOnce(code);
            },
          },
        });
      } catch {
        // Direct iframe still plays cleanly even if YT.Player attachment throws
      }
    };

    void attachApi();

    return () => {
      cancelled = true;
      window.removeEventListener('message', handleMessage);
      if (watchdogRef.current) {
        window.clearTimeout(watchdogRef.current);
        watchdogRef.current = null;
      }
      try {
        playerRef.current?.destroy?.();
      } catch {
        // ignore teardown errors
      }
      playerRef.current = null;
      const frame = iframeRef.current;
      if (frame) {
        try {
          frame.src = 'about:blank';
        } catch {
          // ignore blanking errors
        }
      }
    };
  }, [videoId, embedSrc]);

  return (
    <iframe
      ref={iframeRef}
      id={iframeId}
      src={embedSrc}
      title={title}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
      onLoad={() => {
        loadedRef.current = true;
        if (watchdogRef.current) {
          window.clearTimeout(watchdogRef.current);
          watchdogRef.current = null;
        }
        // Enable YouTube postMessage event subscription on the standard iframe
        try {
          iframeRef.current?.contentWindow?.postMessage(
            JSON.stringify({ event: 'listening', id: iframeId }),
            'https://www.youtube.com'
          );
        } catch {
          // ignore cross-origin postMessage restrictions
        }
      }}
      className="block h-full w-full min-h-[360px] border-0 bg-black md:min-h-[480px]"
    />
  );
}
