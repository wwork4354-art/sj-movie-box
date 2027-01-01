import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  ExternalLink,
  Loader2,
  Play,
  Star,
  Tv,
  X,
} from 'lucide-react';
import type { TvmazeEpisode, TvmazeShow } from '../types';
import { fetchTvmazeShowWithEpisodes } from '../utils/tvmaze';
import { PosterArtwork } from './PosterArtwork';

interface TVmazeShowModalProps {
  show: TvmazeShow;
  onPlayYouTubeSearch: (query: string) => void;
  onClose: () => void;
}

function formatEpisodeCode(ep: TvmazeEpisode): string {
  const s = String(ep.season).padStart(2, '0');
  const n = ep.number !== null ? String(ep.number).padStart(2, '0') : 'SP';
  return `S${s}E${n}`;
}

export function TVmazeShowModal({
  show,
  onPlayYouTubeSearch,
  onClose,
}: TVmazeShowModalProps) {
  const [detailedShow, setDetailedShow] = useState<TvmazeShow>(show);
  const [loadingEpisodes, setLoadingEpisodes] = useState(!Array.isArray(show.episodes));
  const [episodeError, setEpisodeError] = useState<string | null>(null);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  useEffect(() => {
    setDetailedShow(show);
    if (Array.isArray(show.episodes)) {
      setLoadingEpisodes(false);
      setEpisodeError(null);
      return;
    }

    const controller = new AbortController();
    setLoadingEpisodes(true);
    setEpisodeError(null);

    void fetchTvmazeShowWithEpisodes(show.id, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res.show) {
          setDetailedShow(res.show);
          const firstSeason = res.show.episodes?.[0]?.season ?? 1;
          setSelectedSeason(firstSeason);
        }
        if (res.error) setEpisodeError(res.error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingEpisodes(false);
      });

    return () => controller.abort();
  }, [show]);

  const seasonMap = useMemo(() => {
    const map = new Map<number, TvmazeEpisode[]>();
    const eps = detailedShow.episodes ?? [];
    for (const ep of eps) {
      const list = map.get(ep.season) ?? [];
      list.push(ep);
      map.set(ep.season, list);
    }
    return map;
  }, [detailedShow.episodes]);

  const seasons = useMemo(
    () => Array.from(seasonMap.keys()).sort((a, b) => a - b),
    [seasonMap]
  );

  useEffect(() => {
    if (seasons.length > 0 && !seasonMap.has(selectedSeason)) {
      setSelectedSeason(seasons[0]);
    }
  }, [seasons, seasonMap, selectedSeason]);

  const activeEpisodes = seasonMap.get(selectedSeason) ?? [];
  const totalEpisodes = detailedShow.episodes?.length ?? 0;
  const yearLabel = detailedShow.premiered ? detailedShow.premiered.slice(0, 4) : '';
  const poster = detailedShow.originalPosterUrl || detailedShow.posterUrl;

  const handleWatchTrailerOrEpisodes = () => {
    onPlayYouTubeSearch(`${detailedShow.name} trailer full episode`);
  };

  const handleWatchTrailerOnly = () => {
    onPlayYouTubeSearch(`${detailedShow.name} official trailer HD`);
  };

  const handleWatchEpisode = (ep: TvmazeEpisode) => {
    const code = formatEpisodeCode(ep);
    onPlayYouTubeSearch(`${detailedShow.name} ${code} ${ep.name} full episode`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${detailedShow.name} details`}
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0f0f14] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close show details"
          className="absolute right-3 top-3 z-20 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-black/75 text-white backdrop-blur-md transition-colors hover:bg-black"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="cinema-scroll flex-1 overflow-y-auto">
          {/* Header Banner with Poster & Metadata */}
          <div className="relative border-b border-white/10 bg-[#09090b] p-5 sm:p-7">
            {poster ? (
              <img
                src={poster}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 blur-xl"
              />
            ) : null}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0f0f14] via-[#0f0f14]/80 to-[#0f0f14]/60"
            />

            <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-start">
              <div className="mx-auto aspect-[2/3] w-36 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-zinc-900 shadow-xl sm:mx-0 sm:w-44">
                <PosterArtwork
                  src={poster}
                  alt={detailedShow.name}
                  title={detailedShow.name}
                  subtitle={detailedShow.network || 'TVmaze'}
                  tone="indigo"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-3.5 pt-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-zinc-300">
                  <span className="inline-flex items-center gap-1 text-sky-300">
                    <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                    TVmaze
                  </span>
                  {yearLabel ? (
                    <>
                      <span aria-hidden="true" className="text-zinc-500">·</span>
                      <span className="tabular-nums">{yearLabel}</span>
                    </>
                  ) : null}
                  {detailedShow.language ? (
                    <>
                      <span aria-hidden="true" className="text-zinc-500">·</span>
                      <span>{detailedShow.language}</span>
                    </>
                  ) : null}
                  {detailedShow.network ? (
                    <>
                      <span aria-hidden="true" className="text-zinc-500">·</span>
                      <span>{detailedShow.network}</span>
                    </>
                  ) : null}
                  <span aria-hidden="true" className="text-zinc-500">·</span>
                  <span
                    className={
                      detailedShow.status === 'Running' ? 'text-emerald-300' : 'text-zinc-300'
                    }
                  >
                    {detailedShow.status}
                  </span>
                </div>

                <h2 className="font-display text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
                  {detailedShow.name}
                </h2>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-zinc-300">
                  {detailedShow.rating !== null && detailedShow.rating !== undefined ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-amber-200 tabular-nums">
                      <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
                      {detailedShow.rating.toFixed(1)} / 10
                    </span>
                  ) : null}
                  {detailedShow.runtime ? (
                    <span className="inline-flex items-center gap-1 tabular-nums text-zinc-300">
                      <Clock className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                      {detailedShow.runtime} min/ep
                    </span>
                  ) : null}
                  {seasons.length > 0 ? (
                    <span className="tabular-nums text-zinc-300">
                      {seasons.length} Season{seasons.length > 1 ? 's' : ''} · {totalEpisodes} Episodes
                    </span>
                  ) : null}
                  {detailedShow.scheduleLabel ? (
                    <span className="inline-flex items-center gap-1 text-zinc-400">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {detailedShow.scheduleLabel}
                    </span>
                  ) : null}
                </div>

                {detailedShow.genres.length > 0 ? (
                  <p className="text-xs text-zinc-400">{detailedShow.genres.join(' · ')}</p>
                ) : null}

                <p className="max-w-2xl text-sm leading-relaxed text-zinc-300">
                  {detailedShow.summary}
                </p>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleWatchTrailerOrEpisodes}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711]"
                  >
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Watch Trailer / Full Episodes</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleWatchTrailerOnly}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900/90 px-4 text-xs font-semibold text-zinc-100 transition-colors hover:bg-zinc-800"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Official Trailer</span>
                  </button>

                  <a
                    href={detailedShow.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <span>TVmaze Page</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Seasons & Episodes List */}
          <div className="space-y-4 p-5 sm:p-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="font-display text-base font-semibold text-white sm:text-lg">
                Seasons &amp; Episodes
              </h3>

              {seasons.length > 0 ? (
                <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
                  {seasons.map((s) => {
                    const active = s === selectedSeason;
                    const count = seasonMap.get(s)?.length ?? 0;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSelectedSeason(s)}
                        aria-pressed={active}
                        className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#e50914] bg-[#e50914]/20 text-white'
                            : 'border-white/10 bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                        }`}
                      >
                        Season {s} <span className="font-mono text-[10px] opacity-75">({count})</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {loadingEpisodes ? (
              <div className="flex items-center justify-center gap-2.5 py-12 text-sm text-zinc-400">
                <Loader2 className="h-5 w-5 animate-spin text-[#e50914]" aria-hidden="true" />
                <span>Loading seasons and episodes from TVmaze...</span>
              </div>
            ) : episodeError ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-4 text-xs text-amber-200">
                {episodeError}
              </div>
            ) : activeEpisodes.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#141418] p-6 text-center text-xs text-zinc-400">
                No episode guide is published on TVmaze yet for this show. Click &ldquo;Watch Trailer / Full Episodes&rdquo; above to search YouTube directly.
              </div>
            ) : (
              <div className="grid gap-2.5">
                {activeEpisodes.map((ep) => (
                  <article
                    key={ep.id}
                    className="group flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#141418] p-3 transition-colors hover:border-white/20 hover:bg-[#191920] sm:flex-row sm:items-center"
                  >
                    <button
                      type="button"
                      onClick={() => handleWatchEpisode(ep)}
                      className="relative aspect-video w-full shrink-0 cursor-pointer overflow-hidden rounded-lg bg-zinc-950 sm:w-36"
                    >
                      {ep.imageUrl ? (
                        <img
                          src={ep.imageUrl}
                          alt={ep.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-zinc-900 font-mono text-xs font-bold text-zinc-500">
                          {formatEpisodeCode(ep)}
                        </div>
                      )}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-85 transition-opacity group-hover:opacity-100">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e50914] text-white shadow">
                          <Play className="h-4 w-4 translate-x-0.5 fill-current" aria-hidden="true" />
                        </span>
                      </div>
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-zinc-400">
                        <span className="font-mono font-semibold text-zinc-200">
                          {formatEpisodeCode(ep)}
                        </span>
                        {ep.airdate ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{ep.airdate}</span>
                          </>
                        ) : null}
                        {ep.runtime ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{ep.runtime} min</span>
                          </>
                        ) : null}
                        {ep.rating !== null && ep.rating !== undefined ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 tabular-nums text-amber-300">
                              <Star className="h-3 w-3 fill-amber-300" aria-hidden="true" />
                              {ep.rating.toFixed(1)}
                            </span>
                          </>
                        ) : null}
                      </div>
                      <h4 className="font-display text-sm font-semibold text-white">
                        {ep.name}
                      </h4>
                      <p className="line-clamp-2 text-xs leading-relaxed text-zinc-400">
                        {ep.summary}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleWatchEpisode(ep)}
                      className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3.5 text-xs font-semibold text-white transition-colors hover:border-[#e50914] hover:bg-[#e50914]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>Play</span>
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
