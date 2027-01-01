import { useEffect, useState } from 'react';
import { Download, Loader2, Play, Search, ShieldCheck, X } from 'lucide-react';
import type { ArchiveItem } from '../types';
import {
  CURATED_ARCHIVE_ITEMS,
  resolveArchiveMp4Verified,
  searchArchiveOrgSafe,
} from '../utils/archive';
import {
  sanitizeDownloadFilename,
  triggerNativeBrowserDownload,
} from '../utils/directDownload';
import { sanitizeSearchQuery } from '../utils/safeFilter';
import { PosterArtwork } from './PosterArtwork';

interface FreeArchiveSectionProps {
  onPlayArchiveItem: (item: ArchiveItem, resolvedMp4Url: string) => void;
  onNotify: (msg: string) => void;
}

export function FreeArchiveSection({
  onPlayArchiveItem,
  onNotify,
}: FreeArchiveSectionProps) {
  const [filter, setFilter] = useState<'all' | 'movie' | 'cartoon'>('all');
  const [query, setQuery] = useState('');
  const [liveItems, setLiveItems] = useState<ArchiveItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Auto-load live public-domain MP4 catalog from Internet Archive Advanced Search API (no key needed)
  useEffect(() => {
    if (query.trim()) return;
    const controller = new AbortController();
    void searchArchiveOrgSafe('', filter, controller.signal).then((hits) => {
      if (hits.length > 0) {
        setLiveItems(hits);
      }
    });
    return () => controller.abort();
  }, [filter, query]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = sanitizeSearchQuery(query);
    if (!check.safe) {
      setBlockedMsg(check.reason ?? 'Blocked by strict Family-Safe Filter.');
      setLiveItems([]);
      return;
    }
    setBlockedMsg(null);
    setSearching(true);
    const hits = await searchArchiveOrgSafe(check.cleaned, filter);
    setLiveItems(hits);
    setSearching(false);
    if (hits.length === 0) {
      onNotify('No extra public-domain MP4 matches found. Showing curated classics.');
    }
  };

  const displayedItems = (() => {
    const merged = new Map<string, ArchiveItem>();
    for (const item of liveItems) merged.set(item.identifier, item);
    for (const item of CURATED_ARCHIVE_ITEMS) {
      if (!merged.has(item.identifier)) merged.set(item.identifier, item);
    }
    return Array.from(merged.values()).filter((item) => {
      if (filter !== 'all' && item.kind !== filter) return false;
      const q = query.trim().toLowerCase();
      if (!q || liveItems.length > 0) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.creator.toLowerCase().includes(q)
      );
    });
  })();

  const handlePlay = async (item: ArchiveItem) => {
    setLoadingId(item.id);
    const minSecs = filter === 'movie' || item.kind === 'movie' ? 3600 : 0;
    const mp4 =
      item.directMp4Url ||
      (await resolveArchiveMp4Verified(item.identifier, 'auto', minSecs))?.url ||
      null;
    setLoadingId(null);
    if (!mp4) {
      onNotify('Full Movie Currently Unavailable — no verified playable MP4 stream was listed for this item.');
      return;
    }
    onPlayArchiveItem(item, mp4);
  };

  const handleDownload = async (item: ArchiveItem) => {
    setDownloadingId(item.id);
    const minSecs = filter === 'movie' || item.kind === 'movie' ? 3600 : 0;
    const mp4 =
      item.directMp4Url ||
      (await resolveArchiveMp4Verified(item.identifier, 'auto', minSecs))?.url ||
      null;
    setDownloadingId(null);
    if (!mp4) {
      onNotify('Direct MP4 link unavailable for this Archive.org item.');
      return;
    }

    await triggerNativeBrowserDownload(
      mp4,
      sanitizeDownloadFilename(item.title, 'mp4'),
      onNotify
    );
  };

  return (
    <section
      id="free-mp4-section"
      className="space-y-5 px-4 sm:px-6 lg:px-10"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Internet Archive Public Domain · Direct MP4 &amp; 1-Click Download</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            Classic Archive.org (Public Domain MP4)
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Dedicated library for public-domain classic movies and cartoons — completely separate from TMDB movies, dramas, and songs.
          </p>
        </div>

        {/* Filter & Live Archive Search */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="inline-flex rounded-lg bg-[#141418] p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'movie', label: 'Full Movies' },
                { id: 'cartoon', label: 'Full Cartoons' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[34px] cursor-pointer whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors ${
                  filter === tab.id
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
                    setLiveItems([]);
                    setBlockedMsg(null);
                  }
                }}
                placeholder="Search Archive MP4..."
                className="min-h-[38px] w-full rounded-lg border border-white/10 bg-[#141418] pl-8 pr-8 text-xs text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setLiveItems([]);
                    setBlockedMsg(null);
                  }}
                  aria-label="Clear Archive search"
                  className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-zinc-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={searching}
              className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {displayedItems.slice(0, 16).map((item) => {
          const isLoading = loadingId === item.id;
          const isDownloading = downloadingId === item.id;
          return (
            <article
              key={item.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] transition-colors hover:border-white/20"
            >
              <button
                type="button"
                onClick={() => void handlePlay(item)}
                className="relative aspect-video w-full cursor-pointer overflow-hidden bg-zinc-950 text-left"
              >
                <PosterArtwork
                  src={item.thumbnailUrl}
                  alt={item.title}
                  title={item.title}
                  subtitle={item.creator}
                  tone={item.accentTone}
                  className="transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/35 transition-colors group-hover:bg-black/50">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg transition-transform duration-200 group-hover:scale-110">
                    {isLoading ? (
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
                    )}
                  </span>
                </div>
              </button>

              <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                <div className="space-y-1">
                  <p className="truncate text-[11px] font-medium text-zinc-400 tabular-nums">
                    {item.kind === 'cartoon' ? 'Full Cartoon' : 'Full Movie'} · {item.year} ·{' '}
                    {item.duration}
                  </p>
                  <h3 className="font-display line-clamp-1 text-sm font-semibold text-white">
                    {item.title}
                  </h3>
                  <p className="line-clamp-2 text-xs leading-relaxed text-zinc-400">
                    {item.description}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => void handlePlay(item)}
                    className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
                  >
                    {isLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    )}
                    <span>Play Full MP4</span>
                  </button>

                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => void handleDownload(item)}
                    aria-label={`Download ${item.title} MP4`}
                    title="1-Click MP4 Download"
                    className="inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-60"
                  >
                    {isDownloading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>MP4</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
