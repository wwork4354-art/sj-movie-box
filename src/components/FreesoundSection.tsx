import { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  Search,
  Settings2,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import type { AudiusTrack, FreesoundClip } from '../types';
import {
  sanitizeDownloadFilename,
  triggerNativeBrowserDownload,
} from '../utils/directDownload';
import { FREESOUND_PRESETS, searchFreesoundClips } from '../utils/freesound';

interface FreesoundSectionProps {
  apiKey: string;
  activeTrackId?: string;
  isPlaying?: boolean;
  onPlayAudioTrack: (track: AudiusTrack, queue: AudiusTrack[]) => void;
  onOpenSettings: () => void;
  onNotify?: (msg: string) => void;
}

export function FreesoundSection({
  apiKey,
  activeTrackId,
  isPlaying = false,
  onPlayAudioTrack,
  onOpenSettings,
  onNotify,
}: FreesoundSectionProps) {
  const [preset, setPreset] = useState<(typeof FREESOUND_PRESETS)[number]['id']>('rain');
  const [query, setQuery] = useState('');
  const [clips, setClips] = useState<FreesoundClip[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const hasKey = Boolean(apiKey.trim());
  const activePreset =
    FREESOUND_PRESETS.find((p) => p.id === preset) ?? FREESOUND_PRESETS[0];

  useEffect(() => {
    if (!hasKey || query.trim()) return;
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    setBlockedMsg(null);

    void searchFreesoundClips(activePreset.query, apiKey, controller.signal, 12)
      .then((res) => {
        if (controller.signal.aborted) return;
        setClips(res.clips);
        if (res.error) setErrorMsg(res.error);
        if (res.blockedReason) setBlockedMsg(res.blockedReason);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [hasKey, apiKey, activePreset.query, query]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasKey) {
      onOpenSettings();
      return;
    }
    const trimmed = query.trim();
    if (!trimmed) {
      setBlockedMsg(null);
      setErrorMsg(null);
      return;
    }

    setLoading(true);
    setBlockedMsg(null);
    setErrorMsg(null);
    const res = await searchFreesoundClips(trimmed, apiKey, undefined, 16);
    setClips(res.clips);
    setLoading(false);
    if (res.blockedReason) setBlockedMsg(res.blockedReason);
    else if (res.error) setErrorMsg(res.error);
    else if (res.clips.length === 0) {
      onNotify?.(`No sound effects matched "${trimmed}" on Freesound.`);
    }
  };

  const toAudioTrack = (clip: FreesoundClip): AudiusTrack => ({
    id: `fs-${clip.id}`,
    title: clip.name,
    artist: clip.username,
    handle: 'freesound',
    genre: clip.tags[0] || 'Sound Effect',
    durationSeconds: clip.durationSeconds,
    durationLabel: clip.durationLabel,
    playCount: 0,
    playCountLabel: '',
    artworkUrl: '',
    streamUrl: clip.previewUrl,
    permalink: clip.pageUrl,
  });

  const handleDownload = async (clip: FreesoundClip) => {
    setDownloadingId(clip.id);
    try {
      await triggerNativeBrowserDownload(
        clip.previewUrl,
        sanitizeDownloadFilename(clip.name, 'mp3'),
        onNotify ?? (() => {})
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <section id="freesound-section" className="perf-row space-y-5 px-4 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-rose-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Freesound API v2 · Sound Effects &amp; Ambient Audio Clips</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            Sound Effects &amp; Audio Clips (Freesound)
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Search, preview, and download cinema SFX, rain ambience, birds, music chimes, and notification sound effects for creators and listening.
          </p>
        </div>
      </div>

      {!hasKey ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-white">
              Connect Freesound for SFX &amp; audio clip previews
            </p>
            <p className="max-w-xl text-xs text-zinc-400">
              Set <code className="font-mono text-zinc-200">VITE_FREESOUND_API_KEY</code> in your environment or add a free Freesound API token inside Settings to preview and download thousands of sound effects.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-zinc-800"
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Configure in Settings</span>
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
              {FREESOUND_PRESETS.map((p) => {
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
                    className={`min-h-[32px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      active
                        ? 'border-rose-400/60 bg-rose-500/15 text-rose-100'
                        : 'border-white/10 bg-[#141418] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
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
                  placeholder="Search sound effects..."
                  className="min-h-[36px] w-full rounded-lg border border-white/10 bg-[#141418] pl-8 pr-7 text-xs text-white placeholder-zinc-500 focus:border-rose-400 focus:outline-none"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear Freesound search"
                    className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-zinc-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                Go
              </button>
            </form>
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
            <div className="flex items-center justify-center gap-2.5 py-12 text-xs text-zinc-400">
              <Loader2 className="h-5 w-5 animate-spin text-rose-400" aria-hidden="true" />
              <span>Loading Freesound audio clips...</span>
            </div>
          ) : clips.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {clips.map((clip) => {
                const trackId = `fs-${clip.id}`;
                const active = activeTrackId === trackId;
                const currentlyPlaying = active && isPlaying;
                return (
                  <article
                    key={clip.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                      active
                        ? 'border-rose-400/60 bg-[#1c1418]'
                        : 'border-white/10 bg-[#121216] hover:border-white/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const queue = clips.map(toAudioTrack);
                        const idx = clips.findIndex((c) => c.id === clip.id);
                        onPlayAudioTrack(queue[idx >= 0 ? idx : 0], queue);
                      }}
                      aria-label={`${currentlyPlaying ? 'Pause' : 'Play'} ${clip.name}`}
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#e50914] text-white transition-colors hover:bg-[#c80711]"
                    >
                      {currentlyPlaying ? (
                        <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4 translate-x-0.5 fill-current" aria-hidden="true" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <h3 className="truncate text-sm font-medium text-white">{clip.name}</h3>
                      <p className="flex items-center gap-1.5 truncate text-[11px] text-zinc-400">
                        <Volume2 className="h-3 w-3 shrink-0 text-rose-300" aria-hidden="true" />
                        <span className="truncate">{clip.username}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{clip.durationLabel}</span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={downloadingId === clip.id}
                        onClick={() => void handleDownload(clip)}
                        aria-label={`Download ${clip.name}`}
                        title="Download Preview MP3"
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-60"
                      >
                        {downloadingId === clip.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                      <a
                        href={clip.pageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${clip.name} on Freesound`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#121216] p-6 text-center text-xs text-zinc-400">
              No sound effects matched this search on Freesound.
            </div>
          )}
        </>
      )}
    </section>
  );
}
