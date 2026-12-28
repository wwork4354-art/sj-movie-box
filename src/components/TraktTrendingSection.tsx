import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  Eye,
  Film,
  Flame,
  Loader2,
  Play,
  Search,
  Star,
  Tv,
  X,
} from 'lucide-react';
import type { TraktItem, WatchmodeSource } from '../types';
import {
  fetchTraktTrendingMovies,
  fetchTraktTrendingShows,
  getEffectiveTraktClientId,
  resolveTraktPosterUrl,
  searchTraktTitles,
} from '../utils/trakt';
import {
  fetchWatchmodeAvailability,
  getEffectiveWatchmodeApiKey,
} from '../utils/watchmode';
import { PosterArtwork } from './PosterArtwork';

interface TraktTrendingSectionProps {
  defaultTab?: 'movies' | 'shows';
  traktClientId?: string;
  watchmodeApiKey?: string;
  tmdbApiKey?: string;
  onPlayItem: (item: TraktItem) => void;
  onNotify?: (msg: string) => void;
}

const SOURCE_BADGE_STYLE: Record<WatchmodeSource['type'], string> = {
  free: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  sub: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  tve: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200',
  rent: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  buy: 'border-purple-400/40 bg-purple-500/15 text-purple-200',
  other: 'border-white/15 bg-zinc-800 text-zinc-200',
};

function TraktCard({
  item,
  tmdbApiKey,
  watchmodeApiKey,
  onPlayItem,
  onNotify,
}: {
  item: TraktItem;
  tmdbApiKey?: string;
  watchmodeApiKey?: string;
  onPlayItem: (item: TraktItem) => void;
  onNotify?: (msg: string) => void;
}) {
  const [posterUrl, setPosterUrl] = useState<string | undefined>(item.posterUrl);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [loadingSources, setLoadingSources] = useState(false);
  const [sources, setSources] = useState<WatchmodeSource[] | null>(null);

  const hasWatchmode = Boolean(getEffectiveWatchmodeApiKey(watchmodeApiKey));

  useEffect(() => {
    if (posterUrl || !item.tmdbId) return;
    const controller = new AbortController();
    void resolveTraktPosterUrl(item, tmdbApiKey, controller.signal).then((url) => {
      if (!controller.signal.aborted && url) setPosterUrl(url);
    });
    return () => controller.abort();
  }, [item, posterUrl, tmdbApiKey]);

  const handleToggleSources = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (sourcesOpen) {
      setSourcesOpen(false);
      return;
    }
    setSourcesOpen(true);
    if (sources !== null || !hasWatchmode) return;

    setLoadingSources(true);
    const result = await fetchWatchmodeAvailability(item.title, watchmodeApiKey);
    setLoadingSources(false);
    setSources(result?.sources ?? []);
    if (!result || result.sources.length === 0) {
      onNotify?.(`No official streaming listings found for "${item.title}".`);
    }
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] transition-colors hover:border-white/25">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onPlayItem(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPlayItem(item);
          }
        }}
        className="relative aspect-[2/3] w-full cursor-pointer overflow-hidden bg-zinc-950"
      >
        <PosterArtwork
          src={posterUrl}
          alt={item.title}
          title={item.title}
          subtitle={item.year ? String(item.year) : item.kind === 'movie' ? 'Movie' : 'TV Show'}
          tone={item.accentTone || 'crimson'}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />

        {/* Subtle gradient overlay */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />

        {/* Trakt rating */}
        {item.rating > 0 ? (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 backdrop-blur-sm">
            <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" aria-hidden="true" />
            <span>{item.rating.toFixed(1)}</span>
          </span>
        ) : null}

        {/* Live watcher count */}
        {typeof item.watchers === 'number' && item.watchers > 0 ? (
          <span
            title={`${item.watchers} watching right now on Trakt.tv`}
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md border border-rose-400/40 bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-200 backdrop-blur-sm"
          >
            <Eye className="h-2.5 w-2.5 text-[#e50914]" aria-hidden="true" />
            <span>{item.watchers.toLocaleString()}</span>
          </span>
        ) : null}

        {/* Bottom play CTA */}
        <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-200">
            {item.kind === 'movie' ? (
              <Film className="h-2.5 w-2.5 text-[#e50914]" aria-hidden="true" />
            ) : (
              <Tv className="h-2.5 w-2.5 text-[#e50914]" aria-hidden="true" />
            )}
            <span>{item.kind === 'movie' ? 'Movie' : 'Show'}</span>
          </span>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg transition-transform group-hover:scale-110">
            <Play className="h-3.5 w-3.5 fill-white pl-0.5" aria-hidden="true" />
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="space-y-0.5">
          <h3
            title={item.title}
            className="line-clamp-1 text-sm font-semibold text-white"
          >
            {item.title}
          </h3>
          <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
            {item.year ? <span>{item.year}</span> : null}
            {item.runtime ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{item.runtime} min</span>
              </>
            ) : null}
            {item.genres[0] ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{item.genres[0]}</span>
              </>
            ) : null}
          </p>
        </div>

        <p className="line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
          {item.overview}
        </p>

        <div className="mt-auto flex items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => onPlayItem(item)}
            className="inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
          >
            <Play className="h-3 w-3 fill-white" aria-hidden="true" />
            <span>Play</span>
          </button>
          {hasWatchmode ? (
            <button
              type="button"
              onClick={(e) => void handleToggleSources(e)}
              title="Check official streaming platforms via Watchmode"
              className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
            >
              <span>Stream</span>
            </button>
          ) : null}
        </div>

        {sourcesOpen ? (
          <div className="space-y-1.5 rounded-lg border border-white/10 bg-zinc-950/90 p-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-zinc-200">Where to Stream</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSourcesOpen(false);
                }}
                aria-label="Close streaming availability"
                className="cursor-pointer text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {loadingSources ? (
              <p className="flex items-center gap-1.5 text-zinc-400">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                <span>Checking Watchmode...</span>
              </p>
            ) : sources && sources.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {sources.slice(0, 6).map((src) => (
                  <a
                    key={`${src.sourceId}-${src.type}`}
                    href={src.webUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-85 ${SOURCE_BADGE_STYLE[src.type]}`}
                  >
                    <span>{src.name}</span>
                    <span className="opacity-75">· {src.typeLabel}</span>
                    <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-zinc-500">No official Watchmode listings found.</p>
            )}
          </div>
        ) : null}
      </div>
    </article>
  );
}

export function TraktTrendingSection({
  defaultTab = 'movies',
  traktClientId,
  watchmodeApiKey,
  tmdbApiKey,
  onPlayItem,
  onNotify,
}: TraktTrendingSectionProps) {
  const [tab, setTab] = useState<'movies' | 'shows'>(defaultTab);
  const [movies, setMovies] = useState<TraktItem[]>([]);
  const [shows, setShows] = useState<TraktItem[]>([]);
  const [searchResults, setSearchResults] = useState<TraktItem[] | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);

  const effectiveClientId = getEffectiveTraktClientId(traktClientId);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    if (!effectiveClientId) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    void Promise.allSettled([
      fetchTraktTrendingMovies(effectiveClientId, 24, controller.signal),
      fetchTraktTrendingShows(effectiveClientId, 24, controller.signal),
    ]).then(([mRes, sRes]) => {
      if (controller.signal.aborted) return;
      if (mRes.status === 'fulfilled') setMovies(mRes.value);
      if (sRes.status === 'fulfilled') setShows(sRes.value);
      setLoading(false);
    });
    return () => controller.abort();
  }, [effectiveClientId]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults(null);
      setBlockedMsg(null);
      return;
    }
    setSearching(true);
    setBlockedMsg(null);
    const res = await searchTraktTitles(trimmed, effectiveClientId, 24);
    setSearching(false);
    if (res.blockedReason) {
      setBlockedMsg(res.blockedReason);
      setSearchResults([]);
      return;
    }
    setSearchResults(res.items);
    if (res.items.length === 0) {
      onNotify?.(`No family-safe Trakt titles matched "${trimmed}".`);
    }
  };

  if (!effectiveClientId) {
    return null;
  }

  const displayed =
    searchResults !== null && query.trim()
      ? searchResults
      : tab === 'movies'
        ? movies
        : shows;

  return (
    <section id="trakt-trending-section" className="perf-row space-y-5 px-4 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-rose-400">
            <Flame className="h-3.5 w-3.5 text-[#e50914]" aria-hidden="true" />
            <span>Trakt.tv Live Trending · Ratings, Watchers &amp; Watchmode Availability</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            Trending Movies &amp; TV Shows (Trakt)
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Real-time global rankings with Trakt ratings, live watcher counts, and official streaming availability. Click any title to watch inside SJ Movie Box.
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
                  setSearchResults(null);
                  setBlockedMsg(null);
                }
              }}
              placeholder="Search Trakt movies & shows..."
              className="min-h-[40px] w-full rounded-lg border border-white/15 bg-zinc-950 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none sm:text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : 'Search'}
          </button>
        </form>
      </div>

      {/* Mode toggle tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setTab('movies');
            setSearchResults(null);
            setQuery('');
          }}
          className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
            tab === 'movies' && !searchResults
              ? 'border-[#e50914] bg-[#e50914] text-white'
              : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
          }`}
        >
          <Film className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Trending Movies</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('shows');
            setSearchResults(null);
            setQuery('');
          }}
          className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
            tab === 'shows' && !searchResults
              ? 'border-[#e50914] bg-[#e50914] text-white'
              : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
          }`}
        >
          <Tv className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Trending Shows</span>
        </button>
        {searchResults !== null && query.trim() ? (
          <button
            type="button"
            onClick={() => {
              setSearchResults(null);
              setQuery('');
              setBlockedMsg(null);
            }}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear search</span>
          </button>
        ) : null}
      </div>

      {blockedMsg ? (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          {blockedMsg}
        </p>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-[2/3] animate-pulse rounded-xl border border-white/5 bg-zinc-900"
            />
          ))}
        </div>
      ) : displayed.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {displayed.map((item) => (
            <TraktCard
              key={`${item.kind}-${item.id}`}
              item={item}
              tmdbApiKey={tmdbApiKey}
              watchmodeApiKey={watchmodeApiKey}
              onPlayItem={onPlayItem}
              onNotify={onNotify}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-[#121216] px-4 py-8 text-center text-xs text-zinc-400">
          No family-safe Trakt titles available right now. Try searching for a movie or show above.
        </div>
      )}
    </section>
  );
}
