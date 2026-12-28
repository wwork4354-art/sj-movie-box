import React, { useEffect, useState } from 'react';
import { Info, Loader2, Play, Search, ShieldCheck, Star, Wand2, X } from 'lucide-react';
import type { JikanAnime } from '../types';
import {
  JIKAN_PRESETS,
  type JikanPresetId,
  fetchJikanPreset,
  searchJikanAnime,
} from '../utils/jikan';
import { PosterArtwork } from './PosterArtwork';

interface JikanAnimeSectionProps {
  defaultPreset?: JikanPresetId;
  sectionTitle?: string;
  sectionSubtitle?: string;
  onPlayAnime: (anime: JikanAnime, mode?: 'episodes' | 'trailer') => void;
  onSelectDetails?: (anime: JikanAnime) => void;
  onNotify?: (msg: string) => void;
}

const ACCENT_TONES = ['rose', 'indigo', 'amber', 'teal', 'crimson', 'slate'] as const;

export function JikanAnimeSection({
  defaultPreset = 'top',
  sectionTitle = 'Anime & Animated Series (Jikan)',
  sectionSubtitle = 'Free keyless MyAnimeList catalog (SFW family-safe). Click any card to stream its trailer or full episodes directly inside SJ Movie Box via YouTube or Internet Archive fallback.',
  onPlayAnime,
  onSelectDetails,
  onNotify,
}: JikanAnimeSectionProps) {
  const [preset, setPreset] = useState<JikanPresetId>(defaultPreset);
  const [items, setItems] = useState<JikanAnime[]>([]);
  const [searchResults, setSearchResults] = useState<JikanAnime[] | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);

  useEffect(() => {
    setPreset(defaultPreset);
    setQuery('');
    setSearchResults(null);
    setBlockedMsg(null);
  }, [defaultPreset]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    void fetchJikanPreset(preset, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setItems(res.items);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [preset]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults(null);
      setBlockedMsg(null);
      return;
    }

    setSearching(true);
    setBlockedMsg(null);
    const res = await searchJikanAnime(trimmed, undefined, 24);
    setSearching(false);

    if (res.blockedReason) {
      setBlockedMsg(res.blockedReason);
      setSearchResults([]);
      return;
    }
    setSearchResults(res.items);
    if (res.items.length === 0) {
      onNotify?.(`No family-safe Jikan anime or cartoons matched "${trimmed}".`);
    }
  };

  const displayed =
    searchResults !== null && query.trim() ? searchResults : items;

  return (
    <section id="jikan-anime-section" className="perf-row space-y-5 px-4 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-rose-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Jikan API (SFW=true) · Zero API Key · Anime &amp; Family Cartoons</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            {sectionTitle}
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">{sectionSubtitle}</p>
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
                }
              }}
              placeholder="Search anime or cartoon..."
              className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#141418] pl-9 pr-8 text-xs text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSearchResults(null);
                  setBlockedMsg(null);
                }}
                aria-label="Clear Jikan search"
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

      {/* Preset Filter Chips */}
      <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
        {JIKAN_PRESETS.map((p) => {
          const active = preset === p.id && !(searchResults !== null && query.trim());
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPreset(p.id);
                if (query.trim()) {
                  setQuery('');
                  setSearchResults(null);
                  setBlockedMsg(null);
                }
              }}
              aria-pressed={active}
              className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                active
                  ? 'border-[#e50914] bg-[#e50914]/20 text-white'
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
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-zinc-900" />
              <div className="h-3.5 w-3/4 animate-pulse rounded bg-zinc-800" />
              <div className="h-3 w-full animate-pulse rounded bg-zinc-900" />
              <div className="h-3 w-2/3 animate-pulse rounded bg-zinc-900" />
            </div>
          ))}
        </div>
      ) : displayed.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {displayed.map((anime, idx) => {
            const epLabel =
              anime.type === 'Movie'
                ? 'Movie'
                : anime.episodes
                  ? `${anime.episodes} ep`
                  : anime.type;
            return (
              <article key={anime.malId} className="group flex flex-col gap-2">
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/[0.06] bg-zinc-900 transition-colors group-hover:border-white/25">
                  <button
                    type="button"
                    onClick={() => onPlayAnime(anime, 'episodes')}
                    className="block h-full w-full cursor-pointer text-left"
                    aria-label={`Play ${anime.title}`}
                  >
                    <PosterArtwork
                      src={anime.posterUrl}
                      alt={anime.title}
                      title={anime.title}
                      subtitle={anime.genres[0] || anime.type}
                      tone={ACCENT_TONES[idx % ACCENT_TONES.length]}
                      className="transition-transform duration-300 group-hover:scale-105"
                    />
                  </button>

                  {anime.score !== null ? (
                    <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 tabular-nums backdrop-blur-sm">
                      <Star className="h-2.5 w-2.5 fill-amber-300" aria-hidden="true" />
                      {anime.score.toFixed(1)}
                    </span>
                  ) : null}

                  <span className="pointer-events-none absolute right-2 top-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-100 tabular-nums backdrop-blur-sm">
                    {epLabel}
                  </span>

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-2.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayAnime(anime, 'episodes');
                      }}
                      className="pointer-events-auto inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#e50914] px-2 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>Play</span>
                    </button>
                    {onSelectDetails ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDetails(anime);
                        }}
                        aria-label={`View synopsis and details for ${anime.title}`}
                        className="pointer-events-auto inline-flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/20 bg-black/75 text-white transition-colors hover:bg-zinc-800"
                      >
                        <Info className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => onPlayAnime(anime, 'episodes')}
                    className="block w-full cursor-pointer text-left"
                  >
                    <h3 className="truncate text-sm font-medium text-zinc-100 transition-colors group-hover:text-white">
                      {anime.title}
                    </h3>
                  </button>
                  <p className="flex items-center gap-1 truncate text-[11px] text-zinc-400 tabular-nums">
                    {anime.year ? <span>{anime.year}</span> : null}
                    {anime.year ? <span aria-hidden="true">·</span> : null}
                    <span>{epLabel}</span>
                    {anime.genres[0] ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{anime.genres[0]}</span>
                      </>
                    ) : null}
                  </p>
                  <p className="line-clamp-2 text-[11px] leading-snug text-zinc-500">
                    {anime.synopsis}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      ) : !blockedMsg ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#121216] p-8 text-center">
          <Wand2 className="h-6 w-6 text-zinc-500" aria-hidden="true" />
          <p className="text-xs text-zinc-400">
            No family-safe anime matched right now. Try searching another title or switching filter chips.
          </p>
        </div>
      ) : null}
    </section>
  );
}
