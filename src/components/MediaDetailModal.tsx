import { useEffect, useState } from 'react';
import { Bookmark, Check, Download, Globe, Loader2, Play, X } from 'lucide-react';
import { CATEGORY_LABELS, LANGUAGES_13 } from '../constants';
import type { MediaItem } from '../types';
import { fetchTmdbDetails } from '../utils/tmdb';
import { PosterArtwork } from './PosterArtwork';

interface MediaDetailModalProps {
  item: MediaItem;
  tmdbApiKey: string;
  isSaved: boolean;
  isDownloaded: boolean;
  onPlay: (item: MediaItem, overrideYoutubeId?: string, initialMode?: 'full' | 'trailer') => void;
  onToggleSave: (item: MediaItem) => void;
  onSaveOffline: (item: MediaItem) => void;
  onDirectDownload?: (item: MediaItem, overrideYoutubeId?: string) => Promise<void> | void;
  onClose: () => void;
}

export function MediaDetailModal({
  item,
  tmdbApiKey,
  isSaved,
  isDownloaded,
  onPlay,
  onToggleSave,
  onSaveOffline,
  onDirectDownload,
  onClose,
}: MediaDetailModalProps) {
  const [cast, setCast] = useState<string[]>(item.cast);
  const [trailerId, setTrailerId] = useState<string | undefined>(item.youtubeId);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (item.source === 'tmdb' && item.tmdbId && item.mediaType && tmdbApiKey.trim()) {
      setLoadingDetails(true);
      void fetchTmdbDetails(tmdbApiKey, item.tmdbId, item.mediaType)
        .then((details) => {
          if (details.cast.length > 0) setCast(details.cast);
          if (details.youtubeId) setTrailerId(details.youtubeId);
        })
        .finally(() => setLoadingDetails(false));
    }
  }, [item, tmdbApiKey]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-[#121216] sm:rounded-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="absolute right-3 top-3 z-20 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-sm transition-colors hover:bg-black"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Backdrop header */}
        <div className="relative h-56 shrink-0 overflow-hidden bg-zinc-950 sm:h-72">
          <PosterArtwork
            src={item.backdropUrl || item.posterUrl}
            alt={item.title}
            title={item.title}
            subtitle={item.genre}
            tone={item.accentTone}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#121216] via-[#121216]/40 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-zinc-300">
              <span>{CATEGORY_LABELS[item.category]}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{item.year}</span>
              <span aria-hidden="true">·</span>
              <span>{item.duration}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{item.rating.toFixed(1)} / 10</span>
              <span aria-hidden="true">·</span>
              <span>{item.ageRating}</span>
            </p>
            <h2 className="font-display mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {item.title}
            </h2>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onPlay(item, trailerId, 'full')}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711]"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>
                {item.category === 'movie' ||
                item.category === 'bollywood' ||
                item.category === 'punjabi' ||
                item.category === 'south_indian'
                  ? 'Watch Full Movie'
                  : 'Watch Full Episode'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onPlay(item, trailerId, 'trailer')}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Official Trailer</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(item)}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800"
            >
              {isSaved ? (
                <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isSaved ? 'In Watchlist' : 'Watchlist'}</span>
            </button>

            {onDirectDownload ? (
              <button
                type="button"
                disabled={downloading}
                onClick={() => {
                  setDownloading(true);
                  void Promise.resolve(onDirectDownload(item, trailerId)).finally(() => {
                    setDownloading(false);
                  });
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-950/50 px-4 py-2.5 text-sm font-semibold text-emerald-200 transition-colors hover:bg-emerald-900/60 disabled:opacity-60"
              >
                {downloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{downloading ? 'Finding File...' : 'Download'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onSaveOffline(item)}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800"
            >
              {isDownloaded ? (
                <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isDownloaded ? 'In Vault' : 'Offline Vault'}</span>
            </button>
          </div>

          <p className="text-sm leading-relaxed text-zinc-300">{item.overview}</p>

          <div className="grid gap-5 border-t border-white/10 pt-5 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-400">Cast</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-200">
                {loadingDetails
                  ? 'Loading cast from TMDB...'
                  : cast.length > 0
                    ? cast.join(' · ')
                    : 'Cast details appear automatically when a TMDB key is configured.'}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-zinc-400">Quality &amp; Languages</h3>
              <p className="mt-1.5 text-sm text-zinc-200">
                Auto (Best) · 4K Ultra HD (2160p) · 1080p Full HD · 720p HD · 480p · 360p
              </p>
              <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-zinc-400">
                <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {LANGUAGES_13.map((l) => l.name).join(' · ')}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
