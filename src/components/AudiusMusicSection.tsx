import { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  Headphones,
  Loader2,
  Music2,
  Pause,
  Play,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AudiusTrack } from '../types';
import {
  AUDIUS_PRESETS,
  type AudiusPresetId,
  fetchTrendingAudiusTracks,
  searchAudiusTracks,
} from '../utils/audius';
import {
  sanitizeDownloadFilename,
  triggerNativeBrowserDownload,
} from '../utils/directDownload';
import { prefetchAudioStream } from '../utils/streamPrefetch';
import { PosterArtwork } from './PosterArtwork';

interface AudiusMusicSectionProps {
  activeTrackId?: string;
  isPlaying?: boolean;
  onPlayTrack: (track: AudiusTrack, queue: AudiusTrack[]) => void;
  onNotify: (msg: string) => void;
  compactHome?: boolean;
}

const ACCENT_TONES = ['indigo', 'crimson', 'emerald', 'amber', 'teal', 'rose'] as const;

export function AudiusMusicSection({
  activeTrackId,
  isPlaying = false,
  onPlayTrack,
  onNotify,
  compactHome = false,
}: AudiusMusicSectionProps) {
  const [preset, setPreset] = useState<AudiusPresetId>('trending');
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<AudiusTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const activePreset =
    AUDIUS_PRESETS.find((p) => p.id === preset) ?? AUDIUS_PRESETS[0];

  useEffect(() => {
    if (query.trim()) return;
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    setBlockedMsg(null);

    const req =
      activePreset.id === 'trending'
        ? fetchTrendingAudiusTracks(controller.signal, compactHome ? 12 : 20)
        : searchAudiusTracks(activePreset.query, controller.signal, compactHome ? 12 : 20);

    void req
      .then((res) => {
        if (controller.signal.aborted) return;
        setTracks(res.tracks);
        if (res.error) setErrorMsg(res.error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [activePreset.id, activePreset.query, query, compactHome]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setBlockedMsg(null);
      setErrorMsg(null);
      return;
    }

    setLoading(true);
    setBlockedMsg(null);
    setErrorMsg(null);

    const res = await searchAudiusTracks(trimmed, undefined, 20);
    setLoading(false);

    if (res.blockedReason) {
      setBlockedMsg(res.blockedReason);
      setTracks([]);
      return;
    }
    if (res.error) {
      setErrorMsg(res.error);
    }
    setTracks(res.tracks);
    if (res.tracks.length === 0 && !res.error) {
      onNotify(`No family-safe songs matched "${trimmed}" on Audius.`);
    }
  };

  const handleDownload = async (track: AudiusTrack) => {
    setDownloadingId(track.id);
    try {
      const filename = sanitizeDownloadFilename(`${track.artist} - ${track.title}`, 'mp3');
      await triggerNativeBrowserDownload(track.streamUrl, filename, onNotify);
    } finally {
      setDownloadingId(null);
    }
  };

  const visibleTracks = compactHome ? tracks.slice(0, 8) : tracks;

  return (
    <section
      id="audius-section"
      className={compactHome ? 'perf-row space-y-5 px-4 sm:px-6 lg:px-10' : 'space-y-5'}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-purple-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Audius Public REST API · Zero API Key · Direct Audio Stream</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            Music &amp; Audio Songs (Audius)
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Stream trending songs, search any artist or track, and download MP3 audio directly — powered by Audius with zero API keys required.
          </p>
        </div>

        <form onSubmit={(e) => void handleSearch(e)} className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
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
              placeholder="Search songs or artists on Audius..."
              className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#141418] pl-9 pr-8 text-xs text-white placeholder-zinc-500 focus:border-purple-400 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setBlockedMsg(null);
                  setErrorMsg(null);
                }}
                aria-label="Clear Audius search"
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            <span>Search</span>
          </button>
        </form>
      </div>

      {/* Preset genre/mood chips */}
      <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
        {AUDIUS_PRESETS.map((p) => {
          const active = preset === p.id && !query.trim();
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPreset(p.id);
                if (query.trim()) setQuery('');
              }}
              aria-pressed={active}
              className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                active
                  ? 'border-purple-400/70 bg-purple-500/20 text-purple-100'
                  : 'border-white/10 bg-[#141418] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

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
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: compactHome ? 8 : 12 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-xl border border-white/10 bg-[#121216] p-3"
            >
              <div className="aspect-square w-full animate-pulse rounded-lg bg-zinc-900" />
              <div className="mt-3 h-3.5 w-3/4 animate-pulse rounded bg-zinc-800" />
              <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-zinc-900" />
            </div>
          ))}
        </div>
      ) : visibleTracks.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {visibleTracks.map((track, idx) => {
            const active = activeTrackId === track.id;
            const currentlyPlaying = active && isPlaying;
            return (
              <article
                key={track.id}
                onMouseEnter={() => prefetchAudioStream(track.streamUrl)}
                onTouchStart={() => prefetchAudioStream(track.streamUrl)}
                className={`group flex flex-col overflow-hidden rounded-xl border transition-colors ${
                  active
                    ? 'border-purple-400/60 bg-[#171422]'
                    : 'border-white/10 bg-[#121216] hover:border-white/25'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onPlayTrack(track, tracks)}
                  className="relative aspect-square w-full cursor-pointer overflow-hidden bg-zinc-950 text-left"
                  aria-label={`${currentlyPlaying ? 'Pause' : 'Play'} ${track.title} by ${track.artist}`}
                >
                  <PosterArtwork
                    src={track.artworkUrl || undefined}
                    alt={track.title}
                    title={track.title}
                    subtitle={track.artist}
                    tone={ACCENT_TONES[idx % ACCENT_TONES.length]}
                    kind="music"
                    className="transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums backdrop-blur-sm">
                    {track.durationLabel}
                  </span>
                  <div
                    className={`absolute inset-0 flex items-center justify-center bg-black/35 transition-opacity ${
                      active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg transition-transform duration-200 group-hover:scale-105">
                      {currentlyPlaying ? (
                        <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
                      )}
                    </span>
                  </div>
                </button>

                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                  <div className="space-y-0.5">
                    <h3 className="line-clamp-1 text-sm font-semibold text-white">
                      {track.title}
                    </h3>
                    <p className="truncate text-xs text-zinc-400">{track.artist}</p>
                    <p className="flex items-center gap-1.5 truncate text-[11px] text-zinc-500">
                      <span className="truncate">{track.genre}</span>
                      {track.playCountLabel ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums">
                            <Headphones className="h-3 w-3" aria-hidden="true" />
                            {track.playCountLabel}
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, tracks)}
                      className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                    >
                      {currentlyPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          <span>Play</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={downloadingId === track.id}
                      onClick={() => void handleDownload(track)}
                      aria-label={`Download ${track.title}`}
                      title="Direct Audio Download"
                      className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-950/40 text-emerald-200 transition-colors hover:bg-emerald-900/60 disabled:opacity-60"
                    >
                      {downloadingId === track.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>

                    <a
                      href={track.permalink}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${track.title} on Audius`}
                      title="Open on Audius"
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : !blockedMsg && !errorMsg ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#121216] p-8 text-center">
          <Music2 className="h-6 w-6 text-zinc-500" aria-hidden="true" />
          <p className="text-xs text-zinc-400">
            No Audius tracks matched this filter. Try searching another song or artist above.
          </p>
        </div>
      ) : null}
    </section>
  );
}
