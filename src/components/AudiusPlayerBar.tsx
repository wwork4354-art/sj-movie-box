import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AudiusTrack } from '../types';
import { buildAudiusStreamUrl } from '../utils/audius';
import {
  sanitizeDownloadFilename,
  triggerNativeBrowserDownload,
} from '../utils/directDownload';

interface AudiusPlayerBarProps {
  track: AudiusTrack;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
  canSkip: boolean;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function AudiusPlayerBar({
  track,
  isPlaying,
  onTogglePlay,
  onNext,
  onPrev,
  onClose,
  onNotify,
  canSkip,
}: AudiusPlayerBarProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(track.durationSeconds || 0);
  const [buffering, setBuffering] = useState(true);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [downloading, setDownloading] = useState(false);
  const [triedFallbackHost, setTriedFallbackHost] = useState(false);
  const [streamUrl, setStreamUrl] = useState(track.streamUrl);

  useEffect(() => {
    setTriedFallbackHost(false);
    setStreamUrl(track.streamUrl);
    setCurrentTime(0);
    setDuration(track.durationSeconds || 0);
    setBuffering(true);
  }, [track.id, track.streamUrl, track.durationSeconds]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.muted = muted;
    el.volume = muted ? 0 : volume;
  }, [muted, volume]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      if (el.readyState === 0) {
        try {
          el.load();
        } catch {
          // ignore load errors
        }
      }
      void el.play().catch(() => {
        // Browser may require gesture on rare autoplay race
      });
    } else {
      el.pause();
    }
  }, [isPlaying, streamUrl]);

  // 3-second dead-source guard: swap Audius fallback host immediately if stream stalls
  useEffect(() => {
    if (!isPlaying || !buffering) return;
    const isAudiusTrack = !track.sourceLabel || track.sourceLabel === 'Audius';
    if (!isAudiusTrack || triedFallbackHost) return;
    const timer = window.setTimeout(() => {
      const el = audioRef.current;
      if (el && el.readyState < 2) {
        const fallbackUrl = buildAudiusStreamUrl(
          track.id,
          'https://discoveryprovider.audius.co'
        );
        if (fallbackUrl !== streamUrl) {
          setTriedFallbackHost(true);
          setStreamUrl(fallbackUrl);
        }
      }
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [isPlaying, buffering, track.id, track.sourceLabel, triedFallbackHost, streamUrl]);

  const handleSeek = (val: number) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(val)) return;
    el.currentTime = val;
    setCurrentTime(val);
  };

  const handleError = () => {
    const isAudiusTrack = !track.sourceLabel || track.sourceLabel === 'Audius';
    if (isAudiusTrack && !triedFallbackHost) {
      setTriedFallbackHost(true);
      const fallbackUrl = buildAudiusStreamUrl(
        track.id,
        'https://discoveryprovider.audius.co'
      );
      if (fallbackUrl !== streamUrl) {
        setStreamUrl(fallbackUrl);
        return;
      }
    }
    setBuffering(false);
    onNotify(
      track.isLive
        ? `Stream "${track.title}" is currently offline. Please pick another station.`
        : `Could not stream "${track.title}". Try downloading or picking another track.`
    );
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const filename = sanitizeDownloadFilename(`${track.artist} - ${track.title}`, 'mp3');
      await triggerNativeBrowserDownload(streamUrl, filename, onNotify);
    } finally {
      setDownloading(false);
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      role="region"
      aria-label="Audius audio player"
      className="fixed inset-x-0 bottom-[60px] z-40 border-t border-white/15 bg-[#0e0e13]/95 backdrop-blur-xl md:bottom-0"
    >
      <audio
        ref={audioRef}
        src={streamUrl}
        preload="auto"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
          setBuffering(false);
        }}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => setBuffering(false)}
        onEnded={() => {
          if (canSkip) onNext();
        }}
        onError={handleError}
      />

      {/* Slim interactive seek bar across top edge */}
      <div className="relative h-1 w-full bg-zinc-800">
        <div
          className={`h-full bg-[#e50914] transition-[width] duration-150 ${
            track.isLive ? 'w-full animate-pulse opacity-80' : ''
          }`}
          style={track.isLive ? undefined : { width: `${progressPct}%` }}
        />
        {!track.isLive ? (
          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 100}
            step={0.5}
            value={Math.min(currentTime, duration > 0 ? duration : 100)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label="Seek track position"
            className="absolute inset-x-0 -top-2 h-5 w-full cursor-pointer opacity-0"
          />
        ) : null}
      </div>

      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-3 py-2.5 sm:px-6 lg:px-10">
        {/* Track Info */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-zinc-900">
            {track.artworkUrl ? (
              <img
                src={track.artworkUrl}
                alt={track.title}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-zinc-500">
                <Music2 className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white sm:text-sm">
              {track.title}
            </p>
            <p className="flex items-center gap-1.5 truncate text-[11px] text-zinc-400">
              <span className="truncate">{track.artist}</span>
              <span aria-hidden="true">·</span>
              {track.isLive ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#e50914]/90 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-white uppercase">
                  Live
                </span>
              ) : (
                <span
                  className={
                    track.sourceLabel === 'Quran Tilawat'
                      ? 'shrink-0 text-emerald-300'
                      : 'shrink-0 text-purple-300'
                  }
                >
                  {track.sourceLabel || 'Audius'}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span className="hidden font-mono text-[11px] tabular-nums text-zinc-400 lg:inline">
            {track.isLive ? 'LIVE' : formatTime(currentTime)}
          </span>

          <button
            type="button"
            disabled={!canSkip}
            onClick={onPrev}
            aria-label="Previous track"
            className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 sm:inline-flex"
          >
            <SkipBack className="h-4 w-4 fill-current" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#e50914] text-white shadow-md shadow-[#e50914]/25 transition-colors hover:bg-[#c80711]"
          >
            {buffering && isPlaying ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 translate-x-0.5 fill-current" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            disabled={!canSkip}
            onClick={onNext}
            aria-label="Next track"
            className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 sm:inline-flex"
          >
            <SkipForward className="h-4 w-4 fill-current" aria-hidden="true" />
          </button>

          <span className="hidden font-mono text-[11px] tabular-nums text-zinc-400 lg:inline">
            {track.isLive ? 'FM' : formatTime(duration)}
          </span>
        </div>

        {/* Volume, Direct Download & Close */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="hidden items-center gap-1.5 md:flex">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                if (v > 0 && muted) setMuted(false);
              }}
              aria-label="Volume"
              className="h-1.5 w-20 cursor-pointer accent-[#e50914]"
            />
          </div>

          {!track.isLive ? (
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              title="Direct Audio Download (MP3)"
              aria-label={`Download ${track.title}`}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-2.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-900/60 disabled:opacity-60 sm:px-3"
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Download</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close audio player"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
