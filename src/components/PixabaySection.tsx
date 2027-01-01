import { useEffect, useState } from 'react';
import {
  Clock,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Loader2,
  Play,
  Search,
  Settings2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { PixabayImage, PixabayVideo } from '../types';
import {
  PIXABAY_PRESET_TOPICS,
  searchPixabayImages,
  searchPixabayVideos,
} from '../utils/pixabay';

interface PixabaySectionProps {
  apiKey: string;
  onPlayVideo: (video: PixabayVideo) => void;
  onOpenSettings: () => void;
  onNotify?: (msg: string) => void;
}

export function PixabaySection({
  apiKey,
  onPlayVideo,
  onOpenSettings,
  onNotify,
}: PixabaySectionProps) {
  const [mode, setMode] = useState<'videos' | 'wallpapers'>('videos');
  const [topic, setTopic] = useState<(typeof PIXABAY_PRESET_TOPICS)[number]['id']>('cinema');
  const [query, setQuery] = useState('');
  const [videos, setVideos] = useState<PixabayVideo[]>([]);
  const [images, setImages] = useState<PixabayImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<PixabayImage | null>(null);

  const hasKey = Boolean(apiKey.trim());
  const activeTopic =
    PIXABAY_PRESET_TOPICS.find((t) => t.id === topic) ?? PIXABAY_PRESET_TOPICS[0];

  useEffect(() => {
    if (!hasKey || query.trim()) return;
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    setBlockedMsg(null);

    if (mode === 'videos') {
      void searchPixabayVideos(activeTopic.query, apiKey, controller.signal, 8)
        .then((res) => {
          if (controller.signal.aborted) return;
          setVideos(res.videos);
          if (res.error) setErrorMsg(res.error);
          if (res.blockedReason) setBlockedMsg(res.blockedReason);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else {
      void searchPixabayImages(activeTopic.query, apiKey, controller.signal, 8)
        .then((res) => {
          if (controller.signal.aborted) return;
          setImages(res.images);
          if (res.error) setErrorMsg(res.error);
          if (res.blockedReason) setBlockedMsg(res.blockedReason);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }

    return () => controller.abort();
  }, [hasKey, apiKey, mode, activeTopic.query, query]);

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

    if (mode === 'videos') {
      const res = await searchPixabayVideos(trimmed, apiKey, undefined, 12);
      setVideos(res.videos);
      if (res.blockedReason) setBlockedMsg(res.blockedReason);
      else if (res.error) setErrorMsg(res.error);
      else if (res.videos.length === 0) onNotify?.(`No HD Pixabay clips matched "${trimmed}".`);
    } else {
      const res = await searchPixabayImages(trimmed, apiKey, undefined, 12);
      setImages(res.images);
      if (res.blockedReason) setBlockedMsg(res.blockedReason);
      else if (res.error) setErrorMsg(res.error);
      else if (res.images.length === 0) onNotify?.(`No HD Pixabay wallpapers matched "${trimmed}".`);
    }
    setLoading(false);
  };

  return (
    <section id="pixabay-section" className="perf-row space-y-5 px-4 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pixabay API · Royalty-Free HD Clips &amp; Wallpapers · SafeSearch</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            Free HD Video Clips &amp; Wallpapers (Pixabay)
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Stream royalty-free cinematic HD/4K clips directly inside the player or download crisp widescreen wallpapers powered by Pixabay.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#141418] p-1">
            <button
              type="button"
              onClick={() => setMode('videos')}
              aria-pressed={mode === 'videos'}
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors ${
                mode === 'videos' ? 'bg-[#e50914] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Film className="h-3.5 w-3.5" aria-hidden="true" />
              <span>HD Video Clips</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('wallpapers')}
              aria-pressed={mode === 'wallpapers'}
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors ${
                mode === 'wallpapers' ? 'bg-[#e50914] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>4K Wallpapers</span>
            </button>
          </div>
        </div>
      </div>

      {!hasKey ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-white">
              Connect Pixabay for free HD clips &amp; 4K wallpapers
            </p>
            <p className="max-w-xl text-xs text-zinc-400">
              Set <code className="font-mono text-zinc-200">VITE_PIXABAY_API_KEY</code> in your environment or paste a free Pixabay key inside Settings to unlock instant HD stock video clips and downloadable wallpapers.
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
              {PIXABAY_PRESET_TOPICS.map((t) => {
                const active = topic === t.id && !query.trim();
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTopic(t.id);
                      if (query.trim()) setQuery('');
                    }}
                    aria-pressed={active}
                    className={`min-h-[32px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      active
                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100'
                        : 'border-white/10 bg-[#141418] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                    }`}
                  >
                    {t.label}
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
                  placeholder={mode === 'videos' ? 'Search HD clips...' : 'Search wallpapers...'}
                  className="min-h-[36px] w-full rounded-lg border border-white/10 bg-[#141418] pl-8 pr-7 text-xs text-white placeholder-zinc-500 focus:border-emerald-400 focus:outline-none"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear Pixabay search"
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
              <Loader2 className="h-5 w-5 animate-spin text-emerald-400" aria-hidden="true" />
              <span>Loading Pixabay {mode === 'videos' ? 'HD video clips' : 'wallpapers'}...</span>
            </div>
          ) : mode === 'videos' ? (
            videos.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {videos.map((vid) => (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => onPlayVideo(vid)}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] text-left transition-colors hover:border-emerald-400/50"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-black">
                      {vid.thumbnailUrl ? (
                        <img
                          src={vid.thumbnailUrl}
                          alt={vid.tags}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-zinc-900 text-zinc-600">
                          <Film className="h-7 w-7" aria-hidden="true" />
                        </div>
                      )}
                      <span className="absolute left-2 top-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                        {vid.qualityLabel}
                      </span>
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                        <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                        {vid.durationLabel}
                      </span>
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity group-hover:opacity-100">
                        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500 text-zinc-950 shadow-lg">
                          <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1 p-3">
                      <p className="truncate text-xs font-semibold capitalize text-white">
                        {vid.tags}
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {vid.user} · {vid.views.toLocaleString()} views
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#121216] p-6 text-center text-xs text-zinc-400">
                No HD video clips found for this query.
              </div>
            )
          ) : images.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setPreviewImage(img)}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] text-left transition-colors hover:border-emerald-400/50"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-zinc-950">
                    <img
                      src={img.previewUrl}
                      alt={img.tags}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute left-2 top-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-zinc-100 tabular-nums">
                      {img.width}×{img.height}
                    </span>
                  </div>
                  <div className="space-y-1 p-3">
                    <p className="truncate text-xs font-semibold capitalize text-white">
                      {img.tags}
                    </p>
                    <p className="truncate text-[11px] text-zinc-400">
                      {img.user} · {img.likes.toLocaleString()} likes
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#121216] p-6 text-center text-xs text-zinc-400">
              No HD wallpapers found for this query.
            </div>
          )}
        </>
      )}

      {previewImage ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Wallpaper preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative w-full max-w-5xl overflow-hidden rounded-2xl border border-white/15 bg-[#0f0f14]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              aria-label="Close preview"
              className="absolute right-3 top-3 z-10 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-black/80 text-white hover:bg-black"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <img
              src={previewImage.largeUrl}
              alt={previewImage.tags}
              loading="lazy"
              decoding="async"
              className="max-h-[75vh] w-full bg-black object-contain"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 p-4">
              <div className="min-w-0 space-y-0.5">
                <p className="truncate text-sm font-semibold capitalize text-white">
                  {previewImage.tags}
                </p>
                <p className="text-xs text-zinc-400 tabular-nums">
                  {previewImage.user} · {previewImage.width}×{previewImage.height}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewImage.largeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download HD</span>
                </a>
                <a
                  href={previewImage.pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  <span>Pixabay</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
