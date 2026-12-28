import { useEffect } from 'react';
import { Archive, Film, Play, ShieldCheck, Star, Wand2, X } from 'lucide-react';
import type { JikanAnime } from '../types';
import { PosterArtwork } from './PosterArtwork';

interface JikanAnimeModalProps {
  anime: JikanAnime;
  onPlayEpisodes: (anime: JikanAnime) => void;
  onPlayTrailer: (anime: JikanAnime) => void;
  onPlayArchive: (anime: JikanAnime) => void;
  onClose: () => void;
}

export function JikanAnimeModal({
  anime,
  onPlayEpisodes,
  onPlayTrailer,
  onPlayArchive,
  onClose,
}: JikanAnimeModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const poster = anime.largePosterUrl || anime.posterUrl;
  const epLabel =
    anime.type === 'Movie'
      ? 'Feature Movie'
      : anime.episodes
        ? `${anime.episodes} Episodes`
        : anime.type;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${anime.title} details`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0f0f14] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close anime details"
          className="absolute right-3 top-3 z-20 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/75 text-zinc-200 transition-colors hover:bg-black hover:text-white"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="cinema-scroll flex-1 overflow-y-auto">
          <div className="relative bg-[#09090b] p-5 sm:p-7">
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
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0f0f14] via-[#0f0f14]/85 to-[#0f0f14]/65"
            />

            <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-start">
              <div className="mx-auto aspect-[2/3] w-36 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-zinc-900 shadow-xl sm:mx-0 sm:w-48">
                <PosterArtwork
                  src={poster}
                  alt={anime.title}
                  title={anime.title}
                  subtitle={anime.type}
                  tone="rose"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-3.5 pt-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-zinc-300">
                  <span className="inline-flex items-center gap-1 text-rose-300">
                    <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Jikan · SFW
                  </span>
                  {anime.year ? (
                    <>
                      <span aria-hidden="true" className="text-zinc-500">·</span>
                      <span className="tabular-nums">{anime.year}</span>
                    </>
                  ) : null}
                  <span aria-hidden="true" className="text-zinc-500">·</span>
                  <span>{epLabel}</span>
                  {anime.status ? (
                    <>
                      <span aria-hidden="true" className="text-zinc-500">·</span>
                      <span className={anime.status.includes('Airing') ? 'text-emerald-300' : 'text-zinc-300'}>
                        {anime.status}
                      </span>
                    </>
                  ) : null}
                </div>

                <h2 className="font-display text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
                  {anime.title}
                </h2>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-zinc-300">
                  {anime.score !== null ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-amber-200 tabular-nums">
                      <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
                      {anime.score.toFixed(1)} / 10
                    </span>
                  ) : null}
                  {anime.ratingLabel ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      {anime.ratingLabel}
                    </span>
                  ) : null}
                  {anime.duration ? <span className="text-zinc-400">{anime.duration}</span> : null}
                </div>

                {anime.genres.length > 0 ? (
                  <p className="text-xs text-zinc-400">{anime.genres.join(' · ')}</p>
                ) : null}

                {anime.studios.length > 0 ? (
                  <p className="text-xs text-zinc-400">
                    Studio: <span className="text-zinc-200">{anime.studios.join(', ')}</span>
                  </p>
                ) : null}

                <p className="text-sm leading-relaxed text-zinc-300">{anime.synopsis}</p>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => onPlayEpisodes(anime)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711]"
                  >
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Watch Full Episodes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onPlayTrailer(anime)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900/90 px-4 text-xs font-semibold text-zinc-100 transition-colors hover:bg-zinc-800"
                  >
                    <Film className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Watch Trailer</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onPlayArchive(anime)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-950/40 px-4 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-900/60"
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Try Archive Vault</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
