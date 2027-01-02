import { useEffect, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Loader2,
  Music2,
  Pause,
  Play,
  Search,
  ShieldCheck,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import type { JamendoTrack } from '../types';
import {
  JAMENDO_PRESETS,
  type JamendoPresetId,
  searchJamendoTracks,
} from '../utils/jamendo';
import {
  sanitizeDownloadFilename,
  triggerNativeBrowserDownload,
} from '../utils/directDownload';
import { sanitizeSearchQuery } from '../utils/safeFilter';
import { prefetchAudioStream } from '../utils/streamPrefetch';
import { PosterArtwork } from './PosterArtwork';

interface JamendoMusicSectionProps {
  clientId: string;
  onNotify: (msg: string) => void;
  compactHome?: boolean;
}

const ACCENT_TONES = ['emerald', 'amber', 'indigo', 'teal', 'crimson', 'slate'] as const;

export function JamendoMusicSection({
  clientId,
  onNotify,
  compactHome = false,
}: JamendoMusicSectionProps) {
  const [preset, setPreset] = useState<JamendoPresetId>('trending');
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<JamendoTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [activeTrack, setActiveTrack] = useState<JamendoTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activePreset =
    JAMENDO_PRESETS.find((p) => p.id === preset) ?? JAMENDO_PRESETS[0];

  useEffect(() => {
    if (query.trim()) return;
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    setBlockedMsg(null);

    void searchJamendoTracks(activePreset.query, clientId, controller.signal, 20)
      .then((res) => {
        if (controller.signal.aborted) return;
        setTracks(res.tracks);
        if (res.error) setErrorMsg(res.error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [activePreset.query, clientId, query]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setBlockedMsg(null);
      setErrorMsg(null);
      return;
    }
    const check = sanitizeSearchQuery(trimmed);
    if (!check.safe) {
      setBlockedMsg(check.reason ?? 'Blocked by strict Family-Safe Filter.');
      setTracks([]);
      return;
    }
    setBlockedMsg(null);
    setErrorMsg(null);
    setLoading(true);
    const res = await searchJamendoTracks(check.cleaned, clientId, undefined, 20);
    setTracks(res.tracks);
    setLoading(false);
    if (res.error) {
      setErrorMsg(res.error);
    } else if (res.tracks.length === 0) {
      onNotify(`No family-safe MP3 songs matched "${check.cleaned}" on Jamendo.`);
    }
  };

  const handlePlayTrack = (track: JamendoTrack) => {
    if (activeTrack?.id === track.id && audioRef.current) {
      if (audioRef.current.paused) {
        void audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
      return;
    }
    setActiveTrack(track);
    setIsPlaying(true);
  };

  const handleSkip = (dir: -1 | 1) => {
    if (!activeTrack || tracks.length === 0) return;
    const idx = tracks.findIndex((t) => t.id === activeTrack.id);
    const nextIdx = (idx + dir + tracks.length) % tracks.length;
    setActiveTrack(tracks[nextIdx]);
    setIsPlaying(true);
  };

  useEffect(() => {
    if (!activeTrack || !audioRef.current) return;
    audioRef.current.preload = 'auto';
    audioRef.current.src = activeTrack.audioUrl;
    audioRef.current.load();
    void audioRef.current.play().catch(() => {});
  }, [activeTrack]);

  const visibleTracks = compactHome ? tracks.slice(0, 8) : tracks;

  return (
    <section
      id="jamendo-music-section"
      className={compactHome ? 'space-y-5 px-4 sm:px-6 lg:px-10' : 'space-y-5'}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Jamendo Music API · Full MP3 Audio &amp; 1-Click Download</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            Full MP3 Songs &amp; Music
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Stream full-length Creative Commons MP3 songs inline with instant 1-click MP3 download — strictly family-safe filtered.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="cinema-scroll flex items-center gap-1 overflow-x-auto rounded-lg bg-[#141418] p-1">
            {JAMENDO_PRESETS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPreset(tab.id);
                  if (query.trim()) setQuery('');
                }}
                className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors ${
                  preset === tab.id && !query.trim()
                    ? 'bg-[#e50914] text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => void handleSearch(e)} className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!e.target.value.trim()) {
                    setBlockedMsg(null);
                    setErrorMsg(null);
                  }
                }}
                placeholder="Search full MP3 songs..."
                className="min-h-[38px] w-full rounded-lg border border-white/10 bg-[#141418] pl-8 pr-8 text-xs text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setBlockedMsg(null);
                    setErrorMsg(null);
                  }}
                  aria-label="Clear MP3 search"
                  className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-zinc-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              <span>Search</span>
            </button>
          </form>
        </div>
      </div>

      {/* Inline Full MP3 Audio Player Bar */}
      {activeTrack ? (
        <div className="rounded-xl border border-emerald-500/25 bg-[#121216] p-4 shadow-lg">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-zinc-900">
                <PosterArtwork
                  src={activeTrack.imageUrl || undefined}
                  alt={activeTrack.title}
                  title={activeTrack.title}
                  subtitle={activeTrack.artist}
                  tone="emerald"
                  kind="music"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{activeTrack.title}</p>
                <p className="truncate text-xs text-zinc-400">
                  {activeTrack.artist} · {activeTrack.albumName} ·{' '}
                  <span className="font-mono tabular-nums">{activeTrack.durationLabel}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center lg:max-w-xl">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleSkip(-1)}
                  aria-label="Previous MP3 track"
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                >
                  <SkipBack className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handlePlayTrack(activeTrack)}
                  aria-label={isPlaying ? 'Pause MP3 track' : 'Play MP3 track'}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-[#e50914] text-white hover:bg-[#c80711]"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-0.5 fill-current" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSkip(1)}
                  aria-label="Next MP3 track"
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                >
                  <SkipForward className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <audio
                ref={audioRef}
                controls
                preload="auto"
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => handleSkip(1)}
                className="h-9 w-full flex-1"
              />
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <a
                href={activeTrack.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={`${activeTrack.title.replace(/[^a-z0-9]+/gi, '_')}.mp3`}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/50 px-3 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-900/60"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download MP3</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  audioRef.current?.pause();
                  setActiveTrack(null);
                  setIsPlaying(false);
                }}
                aria-label="Close inline audio player"
                className="inline-flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {blockedMsg ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-4 text-xs text-amber-200">
          {blockedMsg}
        </div>
      ) : null}

      {errorMsg && !blockedMsg ? (
        <div className="rounded-xl border border-white/10 bg-[#121216] p-4 text-xs text-zinc-300">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: compactHome ? 4 : 8 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#121216] p-3"
            >
              <div className="h-14 w-14 shrink-0 animate-pulse rounded-lg bg-zinc-800" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-zinc-800" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-800" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleTracks.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {visibleTracks.map((track, idx) => {
            const isActive = activeTrack?.id === track.id;
            return (
              <article
                key={track.id}
                onMouseEnter={() => prefetchAudioStream(track.audioUrl)}
                onTouchStart={() => prefetchAudioStream(track.audioUrl)}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                  isActive
                    ? 'border-[#e50914] bg-[#e50914]/10'
                    : 'border-white/10 bg-[#121216] hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handlePlayTrack(track)}
                    className="group relative h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-lg bg-zinc-950"
                    aria-label={isActive && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                  >
                    <PosterArtwork
                      src={track.imageUrl || undefined}
                      alt={track.title}
                      title={track.title}
                      subtitle={track.artist}
                      tone={ACCENT_TONES[idx % ACCENT_TONES.length]}
                      kind="music"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/40 transition-colors group-hover:bg-black/55">
                      {isActive && isPlaying ? (
                        <Pause className="h-4 w-4 fill-current text-white" aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4 translate-x-0.5 fill-current text-white" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <h3 className="font-display truncate text-sm font-semibold text-white">
                      {track.title}
                    </h3>
                    <p className="truncate text-xs text-zinc-400">{track.artist}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500">
                      <Music2 className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      <span className="font-mono tabular-nums">{track.durationLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">MP3</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePlayTrack(track)}
                    className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                  >
                    {isActive && isPlaying ? (
                      <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    )}
                    <span>{isActive && isPlaying ? 'Pause' : 'Play MP3'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void triggerNativeBrowserDownload(
                        track.downloadUrl,
                        sanitizeDownloadFilename(track.title, 'mp3'),
                        onNotify
                      );
                    }}
                    aria-label={`Download ${track.title} MP3`}
                    title="1-Click MP3 Download"
                    className="inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-3 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-900/60"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>MP3</span>
                  </button>

                  <a
                    href={track.shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${track.title} on Jamendo`}
                    title="Open on Jamendo"
                    className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-white/10 bg-zinc-900 px-2.5 text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      ) : !blockedMsg && !errorMsg ? (
        <div className="rounded-xl border border-white/10 bg-[#121216] p-6 text-center text-xs text-zinc-400">
          No family-safe MP3 songs matched this filter. Try another genre or search term.
        </div>
      ) : null}
    </section>
  );
}
