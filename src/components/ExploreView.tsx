import { useEffect, useState } from 'react';
import { Play, Search, ShieldCheck, Star, Tv, X } from 'lucide-react';
import { CATEGORY_LABELS } from '../constants';
import type { MediaCategory, MediaItem, TvmazeShow } from '../types';
import { searchOmdbFallback } from '../utils/omdb';
import { sanitizeSearchQuery } from '../utils/safeFilter';
import { prefetchMediaStream } from '../utils/streamPrefetch';
import { getTmdbKeyPool, searchTmdbSafe } from '../utils/tmdb';
import { getTraktKeyPool, mapTraktItemToMediaItem, searchTraktTitles } from '../utils/trakt';
import { searchTvmazeShows } from '../utils/tvmaze';
import { PosterArtwork } from './PosterArtwork';

interface ExploreViewProps {
  catalog: MediaItem[];
  tmdbApiKey: string;
  omdbApiKey?: string;
  traktClientId?: string;
  savedIds: Set<string>;
  initialCategory?: MediaCategory | 'all';
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onSelect: (item: MediaItem) => void;
  onPlay: (item: MediaItem) => void;
  onPlayYouTubeSearch: (query: string) => void;
  onSelectTvmazeShow?: (show: TvmazeShow) => void;
}

const FILTER_TABS: { id: MediaCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All Titles' },
  { id: 'movie', label: 'Hollywood' },
  { id: 'bollywood', label: 'Bollywood' },
  { id: 'punjabi', label: 'Punjabi' },
  { id: 'south_indian', label: 'South Indian' },
  { id: 'series', label: 'TV & Web Series' },
  { id: 'pak_drama', label: 'Pakistani Dramas' },
  { id: 'turkish_drama', label: 'Turkish Dramas' },
  { id: 'cartoon', label: 'Cartoons & Rhymes' },
];

export function ExploreView({
  catalog,
  tmdbApiKey,
  omdbApiKey = '',
  traktClientId = '',
  initialCategory = 'all',
  searchInputRef,
  onSelect,
  onPlay,
  onPlayYouTubeSearch,
  onSelectTvmazeShow,
}: ExploreViewProps) {
  const [category, setCategory] = useState<MediaCategory | 'all'>(initialCategory);
  const [query, setQuery] = useState('');
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [tmdbResults, setTmdbResults] = useState<MediaItem[]>([]);
  const [omdbResults, setOmdbResults] = useState<MediaItem[]>([]);
  const [traktResults, setTraktResults] = useState<MediaItem[]>([]);
  const [tvmazeResults, setTvmazeResults] = useState<TvmazeShow[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  // 300ms debounced parallel TMDB + OMDb + Trakt + TVmaze live search
  useEffect(() => {
    const check = sanitizeSearchQuery(query);
    if (!check.safe) {
      setBlockedMsg(check.reason ?? 'Blocked by safe filter.');
      setTmdbResults([]);
      setOmdbResults([]);
      setTraktResults([]);
      setTvmazeResults([]);
      setSearching(false);
      return;
    }
    setBlockedMsg(null);

    if (!check.cleaned) {
      setTmdbResults([]);
      setOmdbResults([]);
      setTraktResults([]);
      setTvmazeResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      const tmdbPromise =
        getTmdbKeyPool(tmdbApiKey).length > 0
          ? searchTmdbSafe(tmdbApiKey, check.cleaned, controller.signal).catch(() => [])
          : Promise.resolve<MediaItem[]>([]);
      const omdbPromise = searchOmdbFallback(check.cleaned, omdbApiKey, controller.signal).catch(
        () => [] as MediaItem[]
      );
      const traktPromise =
        getTraktKeyPool(traktClientId).length > 0
          ? searchTraktTitles(check.cleaned, traktClientId, 10, controller.signal)
              .then((res) => res.items.map(mapTraktItemToMediaItem))
              .catch(() => [] as MediaItem[])
          : Promise.resolve<MediaItem[]>([]);
      const tvmazePromise = searchTvmazeShows(check.cleaned, controller.signal, 12)
        .then((res) => res.shows)
        .catch(() => [] as TvmazeShow[]);

      void Promise.allSettled([tmdbPromise, omdbPromise, traktPromise, tvmazePromise])
        .then(([tmdbRes, omdbRes, traktRes, mazeRes]) => {
          if (controller.signal.aborted) return;
          setTmdbResults(tmdbRes.status === 'fulfilled' ? tmdbRes.value : []);
          setOmdbResults(omdbRes.status === 'fulfilled' ? omdbRes.value : []);
          setTraktResults(traktRes.status === 'fulfilled' ? traktRes.value : []);
          setTvmazeResults(mazeRes.status === 'fulfilled' ? mazeRes.value : []);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, tmdbApiKey, omdbApiKey, traktClientId]);

  const check = sanitizeSearchQuery(query);
  const localMatches = check.safe
    ? catalog.filter((item) => {
        if (category !== 'all' && item.category !== category) return false;
        if (!check.cleaned) return true;
        const q = check.cleaned.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.genre.toLowerCase().includes(q) ||
          item.language.toLowerCase().includes(q) ||
          item.overview.toLowerCase().includes(q) ||
          item.cast.some((c) => c.toLowerCase().includes(q))
        );
      })
    : [];

  // Merge unique live TMDB, OMDb, Trakt & local catalog hits (deduped by normalized title + year)
  const mergedMap = new Map<string, MediaItem>();
  const addMerged = (item: MediaItem) => {
    if (category !== 'all' && item.category !== category) return;
    const key = `${item.title.trim().toLowerCase()}|${item.year}`;
    const existing = mergedMap.get(key);
    if (!existing) {
      mergedMap.set(key, item);
    } else if (!existing.posterUrl && item.posterUrl) {
      mergedMap.set(key, { ...existing, posterUrl: item.posterUrl });
    }
  };
  for (const item of localMatches) addMerged(item);
  for (const item of tmdbResults) addMerged(item);
  for (const item of omdbResults) addMerged(item);
  for (const item of traktResults) addMerged(item);
  const results = Array.from(mergedMap.values());

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 pb-10 pt-30 sm:px-6 md:pt-24 lg:px-10">
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Explore Catalog
        </h1>
        <p className="flex items-center gap-1.5 text-xs text-zinc-400 sm:text-sm">
          <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>Strict Family-Safe Filter is active across every row and search query.</span>
        </p>
      </div>

      {/* Search bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (check.safe && check.cleaned) {
            onPlayYouTubeSearch(check.cleaned);
          }
        }}
        className="relative max-w-2xl"
      >
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
          aria-hidden="true"
        />
        <input
          ref={searchInputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search movies, TV shows, dramas, songs, cartoons, rhymes, cast..."
          className="min-h-[46px] w-full rounded-xl border border-white/10 bg-[#141418] pl-10 pr-10 text-sm text-white placeholder-zinc-500 transition-colors focus:border-[#e50914] focus:outline-none"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </form>

      {/* Interactive filter tabs */}
      <div className="cinema-scroll flex items-center gap-2 overflow-x-auto pb-1">
        {FILTER_TABS.map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-4 text-xs font-medium transition-colors sm:text-sm ${
                active
                  ? 'bg-[#e50914] text-white'
                  : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {blockedMsg ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-5 text-sm text-amber-200">
          {blockedMsg}
        </div>
      ) : null}

      {searching ? (
        <p className="text-xs text-zinc-400">Searching TMDB safely (include_adult=false)...</p>
      ) : null}

      {/* Grid of matching titles */}
      {results.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {results.map((item) => (
            <article
              key={item.id}
              onMouseEnter={() => prefetchMediaStream(item)}
              onTouchStart={() => prefetchMediaStream(item)}
              className="group flex flex-col gap-2"
            >
              <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-zinc-900">
                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className="block h-full w-full cursor-pointer"
                >
                  <PosterArtwork
                    src={item.posterUrl}
                    alt={item.title}
                    title={item.title}
                    subtitle={CATEGORY_LABELS[item.category]}
                    tone={item.accentTone}
                    className="transition-transform duration-300 group-hover:scale-105"
                  />
                </button>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => onPlay(item)}
                    className="pointer-events-auto inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] text-xs font-semibold text-white hover:bg-[#c80711]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>Play</span>
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="cursor-pointer space-y-0.5 text-left"
              >
                <h3 className="truncate text-sm font-medium text-zinc-100">{item.title}</h3>
                <p className="truncate text-xs text-zinc-400 tabular-nums">
                  {item.year} · {item.rating.toFixed(1)} · {item.genre}
                </p>
              </button>
            </article>
          ))}
        </div>
      ) : !blockedMsg ? (
        <div className="space-y-4 rounded-xl border border-white/10 bg-[#121216] p-8 text-center">
          <p className="font-display text-base font-semibold text-white">
            {check.cleaned
              ? `Ready to play “${check.cleaned}” full-length`
              : 'Browse movies, TV shows, dramas, songs, cartoons & rhymes'}
          </p>
          <p className="mx-auto max-w-md text-xs text-zinc-400">
            {check.cleaned
              ? 'No exact TMDB card matched, so you can play official full-length YouTube uploads immediately inside the Theater Player.'
              : 'Use the search bar to find any movie, TV show, Pakistani or Turkish drama episode, song, cartoon, or kids rhyme in 144p–8K.'}
          </p>
          {check.cleaned ? (
            <button
              type="button"
              onClick={() => onPlayYouTubeSearch(check.cleaned)}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711]"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Play Full Video in Theater Player</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {tvmazeResults.length > 0 && onSelectTvmazeShow ? (
        <section className="space-y-4 border-t border-white/10 pt-6">
          <div className="flex items-center gap-2">
            <Tv className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-white">
              TV Shows &amp; Dramas (TVmaze)
            </h2>
            <span className="font-mono text-[11px] text-zinc-500">
              {tvmazeResults.length} results
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {tvmazeResults.map((show) => (
              <article key={`explore-tvmaze-${show.id}`} className="group flex flex-col gap-2">
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/[0.06] bg-zinc-900 transition-colors group-hover:border-white/25">
                  <button
                    type="button"
                    onClick={() => onSelectTvmazeShow(show)}
                    className="block h-full w-full cursor-pointer text-left"
                  >
                    <PosterArtwork
                      src={show.posterUrl}
                      alt={show.name}
                      title={show.name}
                      subtitle={show.genres[0] || show.network || 'TVmaze'}
                      tone="indigo"
                      className="transition-transform duration-300 group-hover:scale-105"
                    />
                  </button>
                  {show.rating !== null && show.rating !== undefined ? (
                    <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                      <Star className="h-2.5 w-2.5 fill-amber-300" aria-hidden="true" />
                      {show.rating.toFixed(1)}
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTvmazeShow(show)}
                  className="cursor-pointer space-y-0.5 text-left"
                >
                  <h3 className="truncate text-sm font-medium text-zinc-100">{show.name}</h3>
                  <p className="truncate text-xs text-zinc-400 tabular-nums">
                    {show.premiered ? `${show.premiered.slice(0, 4)} · ` : ''}
                    {show.genres[0] || show.network || 'TV Show'}
                  </p>
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
