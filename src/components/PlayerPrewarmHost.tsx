import { useEffect, useRef } from 'react';
import { registerPrewarmAudioElement } from '../utils/streamPrefetch';

/**
 * Hidden lightweight player container mounted once on the page so:
 * 1. An HTML5 <audio preload="auto"> element is always warmed for instant 0ms song/Quran/radio starts.
 * 2. Video/audio iframe engine origins stay warm without blocking UI, stealing focus, or emitting sound.
 */
export function PlayerPrewarmHost() {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    registerPrewarmAudioElement(audioRef.current);
    return () => {
      registerPrewarmAudioElement(null);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed -left-[9999px] top-0 h-0 w-0 overflow-hidden opacity-0"
    >
      <audio ref={audioRef} muted preload="auto" playsInline />
    </div>
  );
}
