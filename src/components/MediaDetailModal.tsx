import { useEffect, useState } from 'react';
import { Award, Bookmark, Check, Download, Globe, Loader2, Play, Sparkles, Star, X } from 'lucide-react';
import { CATEGORY_LABELS, LANGUAGES_13 } from '../constants';
import type { MediaItem } from '../types';
import { resolveArchiveMp4Verified, searchArchiveOrgSafe } from '../utils/archive';
import { searchDailymotionDirect } from '../utils/dailymotion';
import { fetchOmdbByTitle, type OmdbDetails } from '../utils/omdb';
import { fetchTmdbDetails } from '../utils/tmdb';
import {
  getYoutubeKeyPool,
  searchYouTubeLongVideos,
  verifyYouTubeVideoOEmbed,
} from '../utils/youtubeApi';
import { PosterArtwork } from './PosterArtwork';

interface MediaDetailModalProps {
  item: MediaItem;
  tmdbApiKey: string;
  omdbApiKey?: string;
  youtubeApiKey?: string;
  isSaved: boolean;
  isDownloaded: boolean;
  onPlay: (item: MediaItem, overrideYoutubeId?: string, initialMode?: 'full' | 'trailer') => void;
  onToggleSave: (item: MediaItem) => void;
  onSaveOffline: (item: MediaItem) => void;
  onDirectDownload?: (item: MediaItem, overrideYoutubeId?: string) => Promise<void> | void;
  onPlaySimilar?: (query: string) => void;
  onClose: () => void;
}

interface SmartGuideResult {
  tagline: string;
  whyWatch: string;
  mood: string;
  similarTitles: string[];
}

export function MediaDetailModal({
  item,
  tmdbApiKey,
  omdbApiKey,
  youtubeApiKey,
  isSaved,
  isDownloaded,
  onPlay,
  onToggleSave,
  onSaveOffline,
  onDirectDownload,
  onPlaySimilar,
  onClose,
}: MediaDetailModalProps) {
  const [cast, setCast] = useState<string[]>(item.cast);
  const [trailerId, setTrailerId] = useState<string | undefined>(item.youtubeId);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [omdb, setOmdb] = useState<OmdbDetails | null>(null);
  const [smartGuide, setSmartGuide] = useState<SmartGuideResult | null>(null);
  const [guideLoading, setGuideLoading] = useState(false);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<'checking' | 'available' | 'unavailable'>(
    item.directVideoUrl ? 'available' : 'checking'
  );

  const isMovieItem =
    item.category === 'movie' ||
    item.category === 'bollywood' ||
    item.category === 'punjabi' ||
    item.category === 'south_indian';
  const isDramaItem =
    item.category === 'pak_drama' ||
    item.category === 'turkish_drama' ||
    item.category === 'series' ||
    item.mediaType === 'tv';
  const minDurationSeconds = isMovieItem ? 3600 : isDramaItem ? 2700 : 0;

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

    const controller = new AbortController();
    setOmdb(null);
    setSmartGuide(null);
    setGuideError(null);
    void fetchOmdbByTitle(item.title, item.year, omdbApiKey, controller.signal).then((info) => {
      if (!controller.signal.aborted && info) {
        setOmdb(info);
      }
    });

    // Verify genuine full-length stream availability separately from metadata
    if (item.directVideoUrl) {
      setAvailability('available');
    } else if (item.playExactYoutube && item.youtubeId) {
      setAvailability('checking');
      void verifyYouTubeVideoOEmbed(item.youtubeId, controller.signal).then((res) => {
        if (!controller.signal.aborted) {
          setAvailability(res.ok ? 'available' : 'unavailable');
        }
      });
    } else {
      setAvailability('checking');
      const arcKind: 'all' | 'movie' | 'cartoon' =
        item.category === 'cartoon' ? 'cartoon' : isMovieItem ? 'movie' : 'all';
      const searchQuery = isDramaItem
        ? `${item.title} full drama episode`
        : `${item.title}${item.year ? ` ${item.year}` : ''} official full movie`;

      const arcCheck = searchArchiveOrgSafe(item.title, arcKind, controller.signal, {
        expectedYear: item.year,
        expectedTitle: item.title,
      })
        .then(async (hits) => {
          for (const candidate of hits.slice(0, 4)) {
            if (controller.signal.aborted) return false;
            const verified = await resolveArchiveMp4Verified(
              candidate.identifier,
              'auto',
              minDurationSeconds
            );
            if (verified?.url) return true;
          }
          return false;
        })
        .catch(() => false);

      const dmCheck = searchDailymotionDirect(searchQuery, controller.signal, 8, {
        expectedTitle: item.title,
        minDurationSeconds,
        releaseYear: item.year,
      })
        .then((res) => !res.error && res.videos.length > 0)
        .catch(() => false);

      const ytKey = (youtubeApiKey || '').trim();
      const ytCheck =
        getYoutubeKeyPool(ytKey).length > 0
          ? searchYouTubeLongVideos(searchQuery, ytKey, controller.signal, 8, {
              videoDuration: isMovieItem || isDramaItem ? 'long' : undefined,
              minDurationSeconds,
              expectedTitle: item.title,
              releaseYear: item.year,
            })
              .then((res) => res.videos.some((v) => v.embeddable !== false))
              .catch(() => false)
          : Promise.resolve(false);

      void Promise.all([arcCheck, dmCheck, ytCheck]).then(([hasArc, hasDm, hasYt]) => {
        if (!controller.signal.aborted) {
          setAvailability(hasArc || hasDm || hasYt ? 'available' : 'unavailable');
        }
      });
    }

    return () => controller.abort();
  }, [item, tmdbApiKey, omdbApiKey, youtubeApiKey, isMovieItem, isDramaItem, minDurationSeconds]);

  const handleFetchSmartGuide = async () => {
    setGuideLoading(true);
    setGuideError(null);
    try {
      const res = await fetch('/api/gemini/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: item.title,
          year: omdb?.year || item.year,
          genre: omdb?.genre || item.genre,
          category: CATEGORY_LABELS[item.category],
          overview: omdb?.plot || item.overview,
        }),
      });
      const data = (await res.json()) as Partial<SmartGuideResult> & { error?: string };
      if (!res.ok) {
        setGuideError(data.error || 'Could not load smart picks right now.');
        return;
      }
      if (data.tagline && data.whyWatch) {
        setSmartGuide({
          tagline: data.tagline,
          whyWatch: data.whyWatch,
          mood: data.mood || 'Featured Pick',
          similarTitles: Array.isArray(data.similarTitles) ? data.similarTitles : [],
        });
      }
    } catch {
      setGuideError('Could not connect to the smart picks service right now.');
    } finally {
      setGuideLoading(false);
    }
  };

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
              <span className="tabular-nums">{omdb?.year || item.year}</span>
              <span aria-hidden="true">·</span>
              <span>{omdb?.runtime || item.duration}</span>
              <span aria-hidden="true">·</span>
              {omdb?.imdbRating ? (
                <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                  <span>IMDb {omdb.imdbRating}/10</span>
                </span>
              ) : (
                <span className="tabular-nums">{item.rating.toFixed(1)} / 10</span>
              )}
              {omdb?.rottenTomatoes ? (
                <span className="rounded border border-red-400/40 bg-red-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-red-200">
                  RT {omdb.rottenTomatoes}
                </span>
              ) : null}
              <span aria-hidden="true">·</span>
              <span>{omdb?.rated || item.ageRating}</span>
            </p>
            <h2 className="font-display mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {item.title}
            </h2>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2.5">
            {availability === 'available' ? (
              <button
                type="button"
                onClick={() => onPlay(item, undefined, 'full')}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711]"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>{isMovieItem ? 'Watch Full Movie' : 'Watch Full Episode'}</span>
              </button>
            ) : availability === 'checking' ? (
              <button
                type="button"
                disabled
                className="inline-flex min-h-[44px] cursor-wait items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-zinc-300 opacity-80"
              >
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Checking Availability...</span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex min-h-[44px] cursor-not-allowed items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-950/30 px-5 py-2.5 text-sm font-semibold text-amber-200/90"
              >
                <span>
                  {isMovieItem
                    ? 'Full Movie Currently Unavailable'
                    : 'Full Episode Currently Unavailable'}
                </span>
              </button>
            )}

            {trailerId ? (
              <button
                type="button"
                onClick={() => onPlay(item, trailerId, 'trailer')}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Official Trailer</span>
              </button>
            ) : null}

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

          <p className="text-sm leading-relaxed text-zinc-300">{omdb?.plot || item.overview}</p>

          {(omdb?.awards || omdb?.boxOffice || omdb?.director) ? (
            <div className="grid gap-3 rounded-xl border border-amber-400/15 bg-amber-950/15 p-3.5 text-xs sm:grid-cols-3">
              {omdb.director ? (
                <div>
                  <span className="text-zinc-400">Director</span>
                  <p className="mt-0.5 font-medium text-zinc-100">{omdb.director}</p>
                </div>
              ) : null}
              {omdb.boxOffice ? (
                <div>
                  <span className="text-zinc-400">Box Office</span>
                  <p className="mt-0.5 font-mono font-medium text-emerald-300">{omdb.boxOffice}</p>
                </div>
              ) : null}
              {omdb.awards ? (
                <div className={omdb.director && omdb.boxOffice ? '' : 'sm:col-span-2'}>
                  <span className="flex items-center gap-1 text-amber-300">
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Awards</span>
                  </span>
                  <p className="mt-0.5 font-medium text-zinc-100">{omdb.awards}</p>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-3 rounded-xl border border-white/10 bg-zinc-950/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                <Sparkles className="h-4 w-4 text-[#e50914]" aria-hidden="true" />
                <span>Smart Guide &amp; Similar Picks</span>
                {smartGuide?.mood ? (
                  <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-200">
                    {smartGuide.mood}
                  </span>
                ) : null}
              </div>
              {!smartGuide ? (
                <button
                  type="button"
                  disabled={guideLoading}
                  onClick={() => void handleFetchSmartGuide()}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-100 transition-colors hover:bg-zinc-800 disabled:opacity-60"
                >
                  {guideLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#e50914]" aria-hidden="true" />
                  )}
                  <span>{guideLoading ? 'Loading...' : 'Get Similar Picks'}</span>
                </button>
              ) : null}
            </div>

            {guideError ? (
              <p className="text-xs text-amber-300">{guideError}</p>
            ) : null}

            {smartGuide ? (
              <div className="space-y-3">
                <p className="text-sm font-semibold text-white">{smartGuide.tagline}</p>
                <p className="text-xs leading-relaxed text-zinc-300">{smartGuide.whyWatch}</p>
                {smartGuide.similarTitles.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {smartGuide.similarTitles.map((sim) => (
                      <button
                        key={sim}
                        type="button"
                        onClick={() =>
                          onPlaySimilar ? onPlaySimilar(sim) : onPlay(item, undefined, 'full')
                        }
                        className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-[#e50914]/60 hover:text-white"
                      >
                        <Play className="h-3 w-3 text-[#e50914]" aria-hidden="true" />
                        <span>{sim}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : !guideError && !guideLoading ? (
              <p className="text-xs text-zinc-400">
                Get a quick family-friendly overview, mood label, and 4 similar titles to watch next.
              </p>
            ) : null}
          </div>

          <div className="grid gap-5 border-t border-white/10 pt-5 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-400">Cast</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-200">
                {omdb?.actors
                  ? omdb.actors
                  : loadingDetails
                    ? 'Loading cast from TMDB...'
                    : cast.length > 0
                      ? cast.join(' · ')
                      : 'Cast details appear automatically when a TMDB or OMDb key is configured.'}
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
