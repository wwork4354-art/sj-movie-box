import { useEffect, useState } from 'react';
import {
  Clock,
  ExternalLink,
  Loader2,
  Play,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { DailymotionVideo } from '../types';
import {
  DAILYMOTION_FILTER_PRESETS,
  type DailymotionCategoryFilter,
  searchDailymotionLongVideos,
} from '../utils/dailymotion';
import { sanitizeSearchQuery } from '../utils/safeFilter';
import { PosterArtwork } from './PosterArtwork';

interface DailymotionSectionProps {
  onPlayVideo: (video: DailymotionVideo) => void;
  onNotify: (msg: string) => void;
}

const ACCENT_TONES = ['indigo', 'amber', 'crimson', 'teal', 'rose', 'slate'] as const;

export function DailymotionSection({
  onPlayVideo,
  onNotify,
}: DailymotionSectionProps) {
  const [filter, setFilter] = useState<DailymotionCategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [videos, setVideos] = useState<DailymotionVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);

  const activePreset =
    DAILYMOTION_FILTER_PRESETS.find((p) => p.id === filter) ??
    DAILYMOTION_FILTER_PRESETS[0];

  // Auto-load live 20+ minute family-safe dramas, movies & cartoons from Dailymotion (no API key required)
  useEffect(() => {
    if (query.trim()) return;
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    setBlockedMsg(null);

    void searchDailymotionLongVideos(activePreset.query, controller.signal, 15)
      .then((res) => {
        if (controller.signal.aborted) return;
        setVideos(res.videos);
        if (res.error) setErrorMsg(res.error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [activePreset.query, query]);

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
      setVideos([]);
      return;
    }

    setBlockedMsg(null);
    setErrorMsg(null);
    setLoading(true);
    const res = await searchDailymotionLongVideos(check.cleaned, undefined, 15);
    setVideos(res.videos);
    setLoading(false);
    if (res.error) {
      setErrorMsg(res.error);
    } else if (res.videos.length === 0) {
      onNotify(`No 20+ minute family-safe Dailymotion videos matched "${check.cleaned}".`);
    }
  };

  return (
    <section
      id="dailymotion-section"
      className="space-y-5 px-4 sm:px-6 lg:px-10"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-sky-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dailymotion Public API · 20+ Min Full Videos · Family-Safe</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            Dailymotion Full Dramas &amp; Movies
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Stream full-length Pakistani &amp; Turkish dramas, movies, and cartoons directly inside SJ Movie Box with zero API key required.
          </p>
        </div>

        {/* Category Filter Tabs & Live Search */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="cinema-scroll flex items-center gap-1 overflow-x-auto rounded-lg bg-[#141418] p-1">
            {DAILYMOTION_FILTER_PRESETS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id);
                  if (query.trim()) setQuery('');
                }}
                className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors ${
                  filter === tab.id && !query.trim()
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
                placeholder="Search Dailymotion..."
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
                  aria-label="Clear Dailymotion search"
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
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-xl border border-white/10 bg-[#121216]"
            >
              <div className="aspect-video w-full animate-pulse bg-zinc-900" />
              <div className="space-y-2.5 p-3.5">
                <div className="h-3 w-28 animate-pulse rounded bg-zinc-800" />
                <div className="h-4 w-full animate-pulse rounded bg-zinc-800" />
                <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-800" />
              </div>
            </div>
          ))}
        </div>
      ) : videos.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {videos.slice(0, 12).map((video, idx) => (
            <article
              key={video.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] transition-colors hover:border-white/20"
            >
              <button
                type="button"
                onClick={() => onPlayVideo(video)}
                className="relative aspect-video w-full cursor-pointer overflow-hidden bg-zinc-950 text-left"
              >
                <PosterArtwork
                  src={video.thumbnailUrl || undefined}
                  alt={video.title}
                  title={video.title}
                  subtitle={video.ownerName}
                  tone={ACCENT_TONES[idx % ACCENT_TONES.length]}
                  className="transition-transform duration-300 group-hover:scale-105"
                />
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/80 px-2 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums backdrop-blur-sm">
                  <Clock className="h-3 w-3 text-sky-400" aria-hidden="true" />
                  {video.durationLabel}
                </span>
                <div className="absolute inset-0 flex items-center justify-center bg-black/30 transition-colors group-hover:bg-black/45">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg transition-transform duration-200 group-hover:scale-110">
                    <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
                  </span>
                </div>
              </button>

              <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                <div className="space-y-1">
                  <p className="truncate text-[11px] font-medium text-zinc-400">
                    Dailymotion · {video.ownerName}
                  </p>
                  <h3 className="font-display line-clamp-2 text-sm font-semibold leading-snug text-white">
                    {video.title}
                  </h3>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onPlayVideo(video)}
                    className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>Watch Now</span>
                  </button>

                  <a
                    href={video.watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${video.title} on Dailymotion`}
                    title="Open on Dailymotion"
                    className="inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : !blockedMsg && !errorMsg ? (
        <div className="rounded-xl border border-white/10 bg-[#121216] p-6 text-center text-xs text-zinc-400">
          No 20+ minute family-safe videos found on Dailymotion for this filter. Try another category or search term.
        </div>
      ) : null}
    </section>
  );
}
