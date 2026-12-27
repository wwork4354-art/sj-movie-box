import { useEffect, useMemo, useState } from 'react';
import { Loader2, Play, Search, ShieldCheck, Star, Tv, X } from 'lucide-react';
import type { TvmazeShow } from '../types';
import {
  TVMAZE_GENRE_FILTERS,
  fetchPopularTvmazeShows,
  searchTvmazeShows,
} from '../utils/tvmaze';
import { PosterArtwork } from './PosterArtwork';

interface TVmazeSectionProps {
  onSelectShow: (show: TvmazeShow) => void;
  onPlayShowYouTube: (query: string) => void;
  onNotify?: (msg: string) => void;
}

const ACCENT_TONES = ['indigo', 'crimson', 'teal', 'amber', 'slate', 'rose'] as const;

export function TVmazeSection({
  onSelectShow,
  onPlayShowYouTube,
  onNotify,
}: TVmazeSectionProps) {
  const [popularShows, setPopularShows] = useState<TvmazeShow[]>([]);
  const [searchResults, setSearchResults] = useState<TvmazeShow[] | null>(null);
  const [genre, setGenre] = useState<(typeof TVMAZE_GENRE_FILTERS)[number]>('All');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);

    void fetchPopularTvmazeShows(controller.signal, 60)
      .then((res) => {
        if (controller.signal.aborted) return;
        setPopularShows(res.shows);
        if (res.error) setErrorMsg(res.error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults(null);
      setBlockedMsg(null);
      setErrorMsg(null);
      return;
    }

    setSearching(true);
    setBlockedMsg(null);
    setErrorMsg(null);
    const res = await searchTvmazeShows(trimmed, undefined, 20);
    setSearching(false);

    if (res.blockedReason) {
      setBlockedMsg(res.blockedReason);
      setSearchResults([]);
      return;
    }
    if (res.error) {
      setErrorMsg(res.error);
    }
    setSearchResults(res.shows);
    if (res.shows.length === 0 && !res.error) {
      onNotify?.(`No family-safe TVmaze shows matched "${trimmed}".`);
    }
  };

  const displayedShows = useMemo(() => {
    if (searchResults !== null && query.trim()) {
      return searchResults;
    }
    if (genre === 'All') {
      return popularShows.slice(0, 18);
    }
    return popularShows
      .filter((s) => s.genres.some((g) => g.toLowerCase() === genre.toLowerCase()))
      .slice(0, 18);
  }, [popularShows, searchResults, query, genre]);

  return (
    <section id="tvmaze-section" className="perf-row space-y-5 px-4 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-sky-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>TVmaze Public API · Zero API Key · Full Seasons &amp; Episodes</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            TV Shows &amp; Dramas (TVmaze)
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Explore popular worldwide TV series and dramas with full episode guides. Click any show to browse seasons, ratings, and watch trailers or full episodes via YouTube.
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
                  setSearchResults(null);
                  setBlockedMsg(null);
                  setErrorMsg(null);
                }
              }}
              placeholder="Search any TV show or drama..."
              className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#141418] pl-9 pr-8 text-xs text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSearchResults(null);
                  setBlockedMsg(null);
                  setErrorMsg(null);
                }}
                aria-label="Clear TVmaze search"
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

      {/* Genre filter chips */}
      <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
        {TVMAZE_GENRE_FILTERS.map((g) => {
          const active = genre === g && !(searchResults !== null && query.trim());
          return (
            <button
              key={g}
              type="button"
              onClick={() => {
                setGenre(g);
                if (query.trim()) {
                  setQuery('');
                  setSearchResults(null);
                }
              }}
              aria-pressed={active}
              className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                active
                  ? 'border-[#e50914] bg-[#e50914]/20 text-white'
                  : 'border-white/10 bg-[#141418] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
              }`}
            >
              {g === 'Science-Fiction' ? 'Sci-Fi' : g}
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

      {loading || searching ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-zinc-900" />
              <div className="h-3.5 w-3/4 animate-pulse rounded bg-zinc-800" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-900" />
            </div>
          ))}
        </div>
      ) : displayedShows.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {displayedShows.map((show, idx) => {
            const year = show.premiered ? show.premiered.slice(0, 4) : '';
            return (
              <article key={show.id} className="group flex flex-col gap-2">
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/[0.06] bg-zinc-900 transition-colors group-hover:border-white/25">
                  <button
                    type="button"
                    onClick={() => onSelectShow(show)}
                    className="block h-full w-full cursor-pointer text-left"
                    aria-label={`View ${show.name} episodes and details`}
                  >
                    <PosterArtwork
                      src={show.posterUrl}
                      alt={show.name}
                      title={show.name}
                      subtitle={show.genres[0] || show.network || 'TV Show'}
                      tone={ACCENT_TONES[idx % ACCENT_TONES.length]}
                      className="transition-transform duration-300 group-hover:scale-105"
                    />
                  </button>

                  {show.rating !== null && show.rating !== undefined ? (
                    <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 tabular-nums backdrop-blur-sm">
                      <Star className="h-2.5 w-2.5 fill-amber-300" aria-hidden="true" />
                      {show.rating.toFixed(1)}
                    </span>
                  ) : null}

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-2.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayShowYouTube(`${show.name} trailer full episode`);
                      }}
                      className="pointer-events-auto inline-flex min-h-[34px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] px-2 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>Watch</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectShow(show)}
                  className="cursor-pointer space-y-0.5 text-left"
                >
                  <h3 className="truncate text-sm font-medium text-zinc-100 transition-colors group-hover:text-white">
                    {show.name}
                  </h3>
                  <p className="flex items-center gap-1 truncate text-xs text-zinc-400 tabular-nums">
                    {year ? <span>{year}</span> : null}
                    {year && (show.genres[0] || show.network) ? <span aria-hidden="true">·</span> : null}
                    <span className="truncate">{show.genres[0] || show.network || show.language}</span>
                  </p>
                </button>
              </article>
            );
          })}
        </div>
      ) : !blockedMsg && !errorMsg ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#121216] p-8 text-center">
          <Tv className="h-6 w-6 text-zinc-500" aria-hidden="true" />
          <p className="text-xs text-zinc-400">
            No shows matched this filter. Try searching for any series, drama, or anime above.
          </p>
        </div>
      ) : null}
    </section>
  );
}
