import { useEffect, useState } from 'react';
import {
  Clock,
  ExternalLink,
  Film,
  Loader2,
  Play,
  Search,
  Settings2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { VimeoVideo } from '../types';
import { sanitizeSearchQuery } from '../utils/safeFilter';
import {
  VIMEO_FILTER_PRESETS,
  type VimeoCategoryFilter,
  searchVimeoSafeVideos,
} from '../utils/vimeo';
import { PosterArtwork } from './PosterArtwork';

interface VimeoSectionProps {
  vimeoToken: string;
  onPlayVideo: (video: VimeoVideo) => void;
  onOpenSettings: () => void;
  onNotify: (msg: string) => void;
}

const ACCENT_TONES = ['teal', 'slate', 'indigo', 'emerald', 'amber', 'crimson'] as const;

export function VimeoSection({
  vimeoToken,
  onPlayVideo,
  onOpenSettings,
  onNotify,
}: VimeoSectionProps) {
  const [filter, setFilter] = useState<VimeoCategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [videos, setVideos] = useState<VimeoVideo[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);

  const hasToken = Boolean(vimeoToken.trim());
  const activePreset =
    VIMEO_FILTER_PRESETS.find((p) => p.id === filter) ?? VIMEO_FILTER_PRESETS[0];

  useEffect(() => {
    if (!hasToken || query.trim()) return;
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    setBlockedMsg(null);

    void searchVimeoSafeVideos(activePreset.query, vimeoToken, controller.signal, 15)
      .then((res) => {
        if (controller.signal.aborted) return;
        setVideos(res.videos);
        if (res.error) setErrorMsg(res.error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [hasToken, vimeoToken, activePreset.query, query]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasToken) {
      onOpenSettings();
      return;
    }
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
    const res = await searchVimeoSafeVideos(check.cleaned, vimeoToken, undefined, 15);
    setVideos(res.videos);
    setLoading(false);
    if (res.error) {
      setErrorMsg(res.error);
    } else if (res.videos.length === 0) {
      onNotify(`No family-safe Vimeo HD videos matched "${check.cleaned}".`);
    }
  };

  return (
    <section
      id="vimeo-section"
      className="space-y-5 px-4 sm:px-6 lg:px-10"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-teal-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Vimeo API (Optional) · Content Rating Safe · HD Films &amp; Docs</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            Vimeo HD Films &amp; Docs
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Curated high-definition independent films, documentaries, and family animations streamed directly from Vimeo with safe content filtering enabled.
          </p>
        </div>

        {hasToken ? (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="cinema-scroll flex items-center gap-1 overflow-x-auto rounded-lg bg-[#141418] p-1">
              {VIMEO_FILTER_PRESETS.map((tab) => (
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
                  placeholder="Search Vimeo HD..."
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
                    aria-label="Clear Vimeo search"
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
        ) : null}
      </div>

      {!hasToken ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-white/10 bg-[#121216] p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 text-teal-300">
              <Film className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-semibold text-white sm:text-base">
                Connect your optional Vimeo access token
              </h3>
              <p className="max-w-xl text-xs leading-relaxed text-zinc-400 sm:text-sm">
                Add <code className="font-mono text-zinc-200">VITE_VIMEO_TOKEN</code> or paste a Vimeo Bearer token in Profile &amp; Settings to browse and stream safe HD films &amp; documentaries here and inside the video player modal.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-zinc-800 px-4 text-xs font-semibold text-white transition-colors hover:bg-zinc-700"
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            <span>Open Settings</span>
          </button>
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

      {hasToken && loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-xl border border-white/10 bg-[#121216]"
            >
              <div className="aspect-video w-full animate-pulse bg-zinc-900" />
              <div className="space-y-2.5 p-3.5">
                <div className="h-3 w-24 animate-pulse rounded bg-zinc-800" />
                <div className="h-4 w-full animate-pulse rounded bg-zinc-800" />
                <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-800" />
              </div>
            </div>
          ))}
        </div>
      ) : hasToken && videos.length > 0 ? (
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
                {video.durationSeconds > 0 ? (
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/80 px-2 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums backdrop-blur-sm">
                    <Clock className="h-3 w-3 text-teal-400" aria-hidden="true" />
                    {video.durationLabel}
                  </span>
                ) : null}
                <div className="absolute inset-0 flex items-center justify-center bg-black/30 transition-colors group-hover:bg-black/45">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg transition-transform duration-200 group-hover:scale-110">
                    <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
                  </span>
                </div>
              </button>

              <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                <div className="space-y-1">
                  <p className="truncate text-[11px] font-medium text-zinc-400">
                    Vimeo HD · {video.ownerName}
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
                    <span>Watch HD</span>
                  </button>

                  <a
                    href={video.watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${video.title} on Vimeo`}
                    title="Open on Vimeo"
                    className="inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : hasToken && !blockedMsg && !errorMsg ? (
        <div className="rounded-xl border border-white/10 bg-[#121216] p-6 text-center text-xs text-zinc-400">
          No safe HD films matched this filter on Vimeo. Try another category or search term.
        </div>
      ) : null}
    </section>
  );
}
