import { useEffect, useState } from 'react';
import {
  Clock,
  Download,
  ExternalLink,
  Film,
  Loader2,
  Play,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { WikimediaVideo } from '../types';
import {
  sanitizeDownloadFilename,
  triggerNativeBrowserDownload,
} from '../utils/directDownload';
import { WIKIMEDIA_PRESETS, searchWikimediaVideos } from '../utils/wikimedia';

interface WikimediaSectionProps {
  onPlayVideo: (video: WikimediaVideo) => void;
  onNotify?: (msg: string) => void;
}

export function WikimediaSection({ onPlayVideo, onNotify }: WikimediaSectionProps) {
  const [preset, setPreset] = useState<(typeof WIKIMEDIA_PRESETS)[number]['id']>('nature');
  const [query, setQuery] = useState('');
  const [videos, setVideos] = useState<WikimediaVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const activePreset =
    WIKIMEDIA_PRESETS.find((p) => p.id === preset) ?? WIKIMEDIA_PRESETS[0];

  useEffect(() => {
    if (query.trim()) return;
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    setBlockedMsg(null);

    void searchWikimediaVideos(activePreset.query, controller.signal, 12)
      .then((res) => {
        if (controller.signal.aborted) return;
        setVideos(res.videos);
        if (res.error) setErrorMsg(res.error);
        if (res.blockedReason) setBlockedMsg(res.blockedReason);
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

    setLoading(true);
    setBlockedMsg(null);
    setErrorMsg(null);
    const res = await searchWikimediaVideos(trimmed, undefined, 12);
    setVideos(res.videos);
    setLoading(false);
    if (res.blockedReason) setBlockedMsg(res.blockedReason);
    else if (res.error) setErrorMsg(res.error);
    else if (res.videos.length === 0) {
      onNotify?.(`No public-domain Wikimedia videos matched "${trimmed}".`);
    }
  };

  const handleDownload = async (vid: WikimediaVideo) => {
    setDownloadingId(vid.pageId);
    const ext = vid.videoUrl.toLowerCase().includes('.mp4') ? 'mp4' : 'webm';
    try {
      await triggerNativeBrowserDownload(
        vid.videoUrl,
        sanitizeDownloadFilename(vid.title, ext),
        onNotify ?? (() => {})
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <section id="wikimedia-section" className="perf-row space-y-5 px-4 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-cyan-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Wikimedia Commons · Zero API Key · Public Domain HD Video</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            Wikimedia Commons (HD &amp; Historical Clips)
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Watch and download free public-domain nature timelapses, NASA footage, historical films, and science documentaries directly inside SJ Movie Box.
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
              placeholder="Search Wikimedia HD clips..."
              className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#141418] pl-9 pr-8 text-xs text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setBlockedMsg(null);
                  setErrorMsg(null);
                }}
                aria-label="Clear Wikimedia search"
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

      <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
        {WIKIMEDIA_PRESETS.map((p) => {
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
                  ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-100'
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="overflow-hidden rounded-xl border border-white/10 bg-[#121216]">
              <div className="aspect-video w-full animate-pulse bg-zinc-900" />
              <div className="space-y-2 p-3.5">
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-zinc-800" />
                <div className="h-8 w-full animate-pulse rounded-lg bg-zinc-900" />
              </div>
            </div>
          ))}
        </div>
      ) : videos.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {videos.slice(0, 8).map((vid) => (
            <article
              key={vid.pageId}
              className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] transition-colors hover:border-cyan-400/50"
            >
              <button
                type="button"
                onClick={() => onPlayVideo(vid)}
                className="relative aspect-video w-full cursor-pointer overflow-hidden bg-black text-left"
              >
                {vid.thumbUrl ? (
                  <img
                    src={vid.thumbUrl}
                    alt={vid.title}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-zinc-900 text-zinc-600">
                    <Film className="h-8 w-8" aria-hidden="true" />
                  </div>
                )}
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                  <Clock className="h-2.5 w-2.5 text-cyan-300" aria-hidden="true" />
                  {vid.durationLabel}
                </span>
                <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-cyan-500 text-zinc-950 shadow-lg">
                    <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
                  </span>
                </div>
              </button>

              <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                <div className="space-y-1">
                  <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white">
                    {vid.title}
                  </h3>
                  <p className="text-[11px] text-zinc-400 tabular-nums">
                    {vid.width}×{vid.height} · Public Domain
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onPlayVideo(vid)}
                    className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>Watch</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingId === vid.pageId}
                    onClick={() => void handleDownload(vid)}
                    aria-label={`Download ${vid.title}`}
                    title="Direct Download"
                    className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-60"
                  >
                    {downloadingId === vid.pageId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <a
                    href={vid.pageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${vid.title} on Wikimedia Commons`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white"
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
          No public-domain videos matched this search on Wikimedia Commons.
        </div>
      ) : null}
    </section>
  );
}
