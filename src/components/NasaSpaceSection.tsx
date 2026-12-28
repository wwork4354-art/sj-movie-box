import { useEffect, useState } from 'react';
import { Download, Loader2, Play, Rocket, Search, X } from 'lucide-react';
import type { NasaVideoItem } from '../types';
import {
  NASA_PRESETS,
  resolveNasaMp4Url,
  searchNasaVideos,
} from '../utils/nasa';
import {
  sanitizeDownloadFilename,
  triggerNativeBrowserDownload,
} from '../utils/directDownload';

interface NasaSpaceSectionProps {
  onPlayVideo: (item: NasaVideoItem, mp4Url: string) => void;
  onNotify: (msg: string) => void;
}

export function NasaSpaceSection({ onPlayVideo, onNotify }: NasaSpaceSectionProps) {
  const [presetQuery, setPresetQuery] = useState<string>(NASA_PRESETS[0].query);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<NasaVideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [busyPlayId, setBusyPlayId] = useState<string | null>(null);
  const [busyDownloadId, setBusyDownloadId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setBlockedMsg(null);
    void searchNasaVideos(presetQuery, controller.signal, 24)
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res.blockedReason) setBlockedMsg(res.blockedReason);
        setItems(res.items);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [presetQuery]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setPresetQuery(NASA_PRESETS[0].query);
      setBlockedMsg(null);
      return;
    }
    setSearching(true);
    setBlockedMsg(null);
    const res = await searchNasaVideos(trimmed, undefined, 24);
    setSearching(false);
    if (res.blockedReason) {
      setBlockedMsg(res.blockedReason);
      setItems([]);
      return;
    }
    setItems(res.items);
    if (res.items.length === 0) {
      onNotify(`No NASA videos matched "${trimmed}".`);
    }
  };

  const handlePlay = async (item: NasaVideoItem) => {
    setBusyPlayId(item.nasaId);
    try {
      const mp4Url = await resolveNasaMp4Url(item.manifestUrl);
      if (!mp4Url) {
        onNotify(`Could not find a playable MP4 stream for "${item.title}".`);
        return;
      }
      onPlayVideo(item, mp4Url);
    } finally {
      setBusyPlayId(null);
    }
  };

  const handleDownload = async (item: NasaVideoItem) => {
    setBusyDownloadId(item.nasaId);
    try {
      const mp4Url = await resolveNasaMp4Url(item.manifestUrl);
      if (!mp4Url) {
        onNotify(`No downloadable MP4 file available for "${item.title}".`);
        return;
      }
      const filename = sanitizeDownloadFilename(`NASA_${item.title}`, 'mp4');
      await triggerNativeBrowserDownload(mp4Url, filename, onNotify);
    } finally {
      setBusyDownloadId(null);
    }
  };

  return (
    <section id="nasa-space-section" className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-xs font-medium text-sky-400">
            <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
            <span>NASA Image &amp; Video Library · 100% Free &amp; Keyless · Public Domain</span>
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Space &amp; Science (NASA)
          </h1>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Stream breathtaking HD/4K NASA launches, James Webb telescope captures, Mars rover missions, and Earth views directly inside SJ Movie Box with 1-click MP4 downloads.
          </p>
        </div>

        <form onSubmit={(e) => void handleSearchSubmit(e)} className="flex items-center gap-2">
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
                  setPresetQuery(NASA_PRESETS[0].query);
                  setBlockedMsg(null);
                }
              }}
              placeholder="Search Mars, Apollo, Nebula..."
              className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#141418] pl-9 pr-8 text-xs text-white placeholder-zinc-500 focus:border-sky-400 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setPresetQuery(NASA_PRESETS[0].query);
                  setBlockedMsg(null);
                }}
                aria-label="Clear NASA search"
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
          >
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            <span>Search</span>
          </button>
        </form>
      </div>

      {/* Topic Chips */}
      <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
        {NASA_PRESETS.map((p) => {
          const active = presetQuery === p.query && !query.trim();
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setQuery('');
                setPresetQuery(p.query);
              }}
              aria-pressed={active}
              className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                active
                  ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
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

      {loading || searching ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="aspect-video w-full animate-pulse rounded-xl bg-zinc-900" />
              <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-800" />
              <div className="h-3 w-full animate-pulse rounded bg-zinc-900" />
            </div>
          ))}
        </div>
      ) : items.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => {
            const isPlayingBusy = busyPlayId === item.nasaId;
            const isDownloading = busyDownloadId === item.nasaId;
            return (
              <article
                key={item.nasaId}
                className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] transition-all hover:border-sky-400/60 hover:bg-[#161820]"
              >
                <button
                  type="button"
                  disabled={isPlayingBusy}
                  onClick={() => void handlePlay(item)}
                  className="relative aspect-video w-full cursor-pointer overflow-hidden bg-black text-left"
                >
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-sky-400/70">
                      <Rocket className="h-8 w-8" aria-hidden="true" />
                    </div>
                  )}
                  <span className="absolute left-2 top-2 rounded bg-sky-600/90 px-1.5 py-0.5 text-[10px] font-bold text-white uppercase">
                    NASA MP4
                  </span>
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg">
                      {isPlayingBusy ? (
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
                      )}
                    </span>
                  </div>
                </button>

                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => void handlePlay(item)}
                      className="block w-full cursor-pointer text-left"
                    >
                      <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-white group-hover:text-sky-100">
                        {item.title}
                      </h2>
                    </button>
                    <p className="font-mono text-[10px] text-zinc-500 tabular-nums">
                      {item.center}
                      {item.dateCreated ? ` · ${item.dateCreated}` : ''}
                    </p>
                    <p className="line-clamp-2 text-xs leading-relaxed text-zinc-400">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 border-t border-white/5 pt-2.5">
                    <button
                      type="button"
                      disabled={isPlayingBusy}
                      onClick={() => void handlePlay(item)}
                      className="inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
                    >
                      {isPlayingBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      )}
                      <span>Play MP4</span>
                    </button>

                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() => void handleDownload(item)}
                      aria-label={`Download ${item.title} MP4`}
                      title="Download MP4"
                      className="inline-flex h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-2.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-900/60 disabled:opacity-60"
                    >
                      {isDownloading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span className="hidden sm:inline">MP4</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : !blockedMsg ? (
        <div className="rounded-xl border border-white/10 bg-[#121216] p-8 text-center text-xs text-zinc-400">
          No NASA videos matched right now. Try selecting a preset topic or searching another keyword.
        </div>
      ) : null}
    </section>
  );
}
