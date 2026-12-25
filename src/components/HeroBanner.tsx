import { Bookmark, Check, Info, Play } from 'lucide-react';
import { CATEGORY_LABELS, HERO_BACKDROP_IMG } from '../constants';
import type { MediaItem } from '../types';

interface HeroBannerProps {
  item: MediaItem;
  isSaved: boolean;
  onPlay: (item: MediaItem) => void;
  onToggleSave: (item: MediaItem) => void;
  onOpenDetails: (item: MediaItem) => void;
}

export function HeroBanner({
  item,
  isSaved,
  onPlay,
  onToggleSave,
  onOpenDetails,
}: HeroBannerProps) {
  const backdrop = item.backdropUrl || HERO_BACKDROP_IMG;

  return (
    <section className="relative min-h-[66vh] w-full overflow-hidden bg-[#09090b] pt-16 sm:min-h-[72vh] lg:min-h-[78vh]">
      {/* Backdrop photography with measured contrast scrims */}
      <img
        src={backdrop}
        alt={item.title}
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#09090b] via-[#09090b]/75 to-[#09090b]/20"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-transparent to-[#09090b]/40"
      />

      {/* Content */}
      <div className="relative z-10 mx-auto flex min-h-[calc(66vh-4rem)] max-w-[1440px] flex-col justify-end px-4 pb-12 pt-16 sm:min-h-[calc(72vh-4rem)] sm:px-6 sm:pb-16 lg:min-h-[calc(78vh-4rem)] lg:px-10 lg:pb-20">
        <div className="max-w-2xl space-y-4">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-zinc-300 sm:text-sm">
            <span>{CATEGORY_LABELS[item.category]}</span>
            <span aria-hidden="true" className="text-zinc-500">·</span>
            <span className="tabular-nums">{item.year}</span>
            <span aria-hidden="true" className="text-zinc-500">·</span>
            <span>{item.duration}</span>
            <span aria-hidden="true" className="text-zinc-500">·</span>
            <span className="tabular-nums">{item.rating.toFixed(1)} / 10</span>
            <span aria-hidden="true" className="text-zinc-500">·</span>
            <span>{item.ageRating}</span>
          </div>

          <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
            {item.title}
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
            {item.overview}
          </p>

          <p className="text-xs text-zinc-400">
            Audio &amp; Subtitles: 13 Languages including Urdu, Punjabi, Hindi, English, Arabic &amp; Turkish
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onPlay(item)}
              className="inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-lg bg-[#e50914] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711]"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Watch Now</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(item)}
              className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900/80 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-zinc-800"
            >
              {isSaved ? (
                <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isSaved ? 'In Watchlist' : 'Watchlist'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenDetails(item)}
              className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
              <span>Details</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
