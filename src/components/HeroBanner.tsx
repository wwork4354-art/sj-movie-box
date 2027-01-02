import { useEffect, useRef, useState } from 'react';
import { Bookmark, Check, ChevronLeft, ChevronRight, Info, Play, Sparkles } from 'lucide-react';
import { CATEGORY_LABELS } from '../constants';
import type { MediaItem } from '../types';
import { prefetchMediaStream } from '../utils/streamPrefetch';

export interface HeroSlide {
  id: string;
  badgeLabel: string;
  title: string;
  subtitle: string;
  secondaryTagline: string;
  primaryBackdrop: string;
  fallbackBackdrop: string;
  accentTone: 'crimson' | 'amber' | 'indigo';
  gradientOverlay: string;
  searchQuery: string;
  isOfficialHindiUrdu?: boolean;
  isMusic?: boolean;
  mediaItem: MediaItem;
}

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'hero-allu-arjun',
    badgeLabel: 'Featured Star · South Indian Hindi Blockbusters',
    title: 'Allu Arjun — Blockbuster Hindi Full Movies',
    subtitle: 'Official full-length Hindi dubbed action & drama movies from Goldmines & verified channels.',
    secondaryTagline: 'Pushpa 2 · Sarrainodu · Lucky The Racer · Ala Vaikunthapurramuloo · Official 1080p FHD',
    primaryBackdrop: 'https://i.ytimg.com/vi/B6h-kQLQqec/maxresdefault.jpg',
    fallbackBackdrop: 'https://i.ytimg.com/vi/B6h-kQLQqec/hqdefault.jpg',
    accentTone: 'crimson',
    gradientOverlay: 'from-red-950/40 via-[#09090b]/80 to-[#09090b]',
    searchQuery: 'Allu Arjun full movie Hindi official Goldmines',
    isOfficialHindiUrdu: true,
    mediaItem: {
      id: 'hero-allu-arjun',
      title: 'Allu Arjun — Blockbuster Hindi Full Movies',
      category: 'south_indian',
      year: 2024,
      rating: 9.3,
      duration: '2h 39m · Full Length HD',
      genre: 'South Indian Action · Goldmines Hindi Dubbed',
      language: 'Hindi Dubbed',
      ageRating: 'U/A 13+',
      overview:
        'Official full-length Hindi dubbed action & drama blockbusters starring Allu Arjun from Goldmines Telefilms and verified studios. High-octane action, drama, and iconic entertainment.',
      cast: ['Allu Arjun', 'Rashmika Mandanna', 'Fahadh Faasil'],
      posterUrl: 'https://i.ytimg.com/vi/B6h-kQLQqec/hqdefault.jpg',
      backdropUrl: 'https://i.ytimg.com/vi/B6h-kQLQqec/maxresdefault.jpg',
      accentTone: 'crimson',
      youtubeId: 'B6h-kQLQqec',
      playExactYoutube: true,
      qualityBadge: 'FULL HD 1080P',
      source: 'curated',
    },
  },
  {
    id: 'hero-kurulus-osman',
    badgeLabel: 'Trending Historical Epic · Turkish Drama in Urdu',
    title: 'Kuruluş: Osman — Official Urdu Dubbed Series',
    subtitle: 'Watch full official Urdu episodes of the legendary Turkish historical drama.',
    secondaryTagline: 'Burak Özçivit · Ottoman Empire Saga · Official Urdu Dubbing · Full 45+ Min Episodes',
    primaryBackdrop: 'https://i.ytimg.com/vi/X2DnXfwOK98/maxresdefault.jpg',
    fallbackBackdrop: 'https://i.ytimg.com/vi/X2DnXfwOK98/hqdefault.jpg',
    accentTone: 'amber',
    gradientOverlay: 'from-amber-950/40 via-[#09090b]/80 to-[#09090b]',
    searchQuery: 'Kurulus Osman Urdu official full episode',
    isOfficialHindiUrdu: true,
    mediaItem: {
      id: 'drama-kurulus-osman',
      title: 'Kuruluş: Osman — Official Urdu Dubbed Series',
      category: 'turkish_drama',
      year: 2024,
      rating: 9.2,
      duration: '45m Full Episodes',
      genre: 'Turkish Historical Epic · Urdu Dub',
      language: 'Urdu Dubbed',
      ageRating: 'U / Family',
      overview:
        'Watch full official Urdu episodes of the legendary Turkish historical drama starring Burak Özçivit as Osman Ghazi, son of Ertugrul. The journey of valor, leadership, and statehood.',
      cast: ['Burak Özçivit', 'Özge Törer', 'Yıldız Çağrı Atiksoy'],
      posterUrl: 'https://i.ytimg.com/vi/X2DnXfwOK98/hqdefault.jpg',
      backdropUrl: 'https://i.ytimg.com/vi/X2DnXfwOK98/maxresdefault.jpg',
      accentTone: 'amber',
      youtubeId: 'X2DnXfwOK98',
      playExactYoutube: true,
      qualityBadge: 'FULL HD 1080P',
      source: 'curated',
    },
  },
  {
    id: 'hero-sidhu-moose-wala',
    badgeLabel: 'Legendary Music & Cinema · Punjabi Superhits',
    title: 'Sidhu Moose Wala — Official Punjabi Hits & Films',
    subtitle: 'Stream and download official HD Punjabi songs, jukeboxes, and films.',
    secondaryTagline: '295 · The Last Ride · So High · Moosetape · Official Jukebox & HD Music Videos',
    primaryBackdrop: 'https://i.ytimg.com/vi/cl0a3i2wFcc/maxresdefault.jpg',
    fallbackBackdrop: 'https://i.ytimg.com/vi/cl0a3i2wFcc/hqdefault.jpg',
    accentTone: 'indigo',
    gradientOverlay: 'from-indigo-950/40 via-[#09090b]/80 to-[#09090b]',
    searchQuery: 'Sidhu Moose Wala official song HD',
    isMusic: true,
    mediaItem: {
      id: 'hero-sidhu-moose-wala',
      title: 'Sidhu Moose Wala — Official Punjabi Hits & Films',
      category: 'punjabi',
      year: 2024,
      rating: 9.6,
      duration: 'Official HD Music & Films',
      genre: 'Punjabi Hits · Official HD Jukebox',
      language: 'Punjabi',
      ageRating: 'U / Family',
      overview:
        'Stream and download official HD Punjabi songs, jukeboxes, and films by legendary artist Sidhu Moose Wala. Authentic Punjabi music, iconic lyrics, and celebrated productions.',
      cast: ['Sidhu Moose Wala', 'The Kidd', 'Snappy', 'Byg Byrd'],
      posterUrl: 'https://i.ytimg.com/vi/cl0a3i2wFcc/hqdefault.jpg',
      backdropUrl: 'https://i.ytimg.com/vi/cl0a3i2wFcc/maxresdefault.jpg',
      accentTone: 'indigo',
      youtubeId: 'cl0a3i2wFcc',
      playExactYoutube: true,
      qualityBadge: 'FULL HD 1080P',
      source: 'curated',
    },
  },
];

interface HeroBannerProps {
  item?: MediaItem;
  isSaved?: boolean;
  savedIds?: Set<string>;
  onPlay: (item: MediaItem) => void;
  onToggleSave: (item: MediaItem) => void;
  onOpenDetails: (item: MediaItem) => void;
  onPlaySearch?: (
    query: string,
    options?: { isMusic?: boolean; officialHindiUrdu?: boolean }
  ) => void;
}

export function HeroBanner({
  item,
  isSaved = false,
  savedIds,
  onPlay,
  onToggleSave,
  onOpenDetails,
  onPlaySearch,
}: HeroBannerProps) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [imgSrcMap, setImgSrcMap] = useState<Record<string, string>>({});
  const touchStartX = useRef<number | null>(null);

  const activeSlide = HERO_SLIDES[currentSlide] ?? HERO_SLIDES[0];

  // Auto-rotate every 6.5 seconds, paused on hover or user interaction
  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  // Silently pre-warm the active hero slide stream so "Watch Now" starts instantly
  useEffect(() => {
    prefetchMediaStream(activeSlide.mediaItem);
  }, [activeSlide.mediaItem]);

  const handlePrevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  };

  const handleNextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) {
        handleNextSlide();
      } else {
        handlePrevSlide();
      }
    }
    touchStartX.current = null;
  };

  const handleWatchNow = () => {
    if (onPlaySearch) {
      onPlaySearch(activeSlide.searchQuery, {
        isMusic: activeSlide.isMusic,
        officialHindiUrdu: activeSlide.isOfficialHindiUrdu,
      });
    } else {
      onPlay(activeSlide.mediaItem);
    }
  };

  const isCurrentSaved = savedIds
    ? savedIds.has(activeSlide.mediaItem.id) ||
      (currentSlide === 0 && item ? savedIds.has(item.id) : false)
    : isSaved;

  return (
    <section
      aria-label="Featured showcase banner"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="group relative min-h-[64vh] w-full overflow-hidden bg-[#09090b] pt-16 select-none sm:min-h-[70vh] lg:min-h-[76vh]"
    >
      {/* Background slide transitions */}
      {HERO_SLIDES.map((slide, idx) => {
        const isActive = idx === currentSlide;
        const currentSrc = imgSrcMap[slide.id] || slide.primaryBackdrop;

        return (
          <div
            key={slide.id}
            aria-hidden={!isActive}
            className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
              isActive ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
            {/* Fallback ambient radial gradient so no broken visual or flash occurs */}
            <div
              className={`absolute inset-0 bg-gradient-to-br ${
                slide.accentTone === 'crimson'
                  ? 'from-red-950/60 via-[#12080a] to-[#09090b]'
                  : slide.accentTone === 'amber'
                    ? 'from-amber-950/60 via-[#140e06] to-[#09090b]'
                    : 'from-indigo-950/60 via-[#0b0c16] to-[#09090b]'
              }`}
            />

            {/* High-resolution backdrop image with graceful fallback */}
            <img
              src={currentSrc}
              alt={slide.title}
              referrerPolicy="no-referrer"
              loading={idx === 0 ? 'eager' : 'lazy'}
              decoding="async"
              onError={() => {
                if (imgSrcMap[slide.id] !== slide.fallbackBackdrop) {
                  setImgSrcMap((prev) => ({
                    ...prev,
                    [slide.id]: slide.fallbackBackdrop,
                  }));
                }
              }}
              className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-1000 ease-out group-hover:scale-[1.02]"
            />

            {/* Cinematic contrast scrims */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#09090b] via-[#09090b]/85 to-transparent sm:via-[#09090b]/75 lg:w-3/4"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-[#09090b]/35 to-[#09090b]/50"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-[#09090b]/60 via-transparent to-[#09090b]"
            />
          </div>
        );
      })}

      {/* Slide Content Layer */}
      <div className="relative z-10 mx-auto flex min-h-[calc(64vh-4rem)] max-w-[1440px] flex-col justify-end px-4 pb-10 pt-16 sm:min-h-[calc(70vh-4rem)] sm:px-6 sm:pb-14 lg:min-h-[calc(76vh-4rem)] lg:px-10 lg:pb-16">
        <div className="max-w-2xl space-y-4">
          {/* Unboxed clean metadata kicker */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-zinc-300 sm:text-sm">
            <span
              className={`inline-flex items-center gap-1.5 ${
                activeSlide.accentTone === 'crimson'
                  ? 'text-red-400'
                  : activeSlide.accentTone === 'amber'
                    ? 'text-amber-400'
                    : 'text-indigo-400'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activeSlide.badgeLabel}</span>
            </span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="text-zinc-200">
              {CATEGORY_LABELS[activeSlide.mediaItem.category]}
            </span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="tabular-nums text-amber-300">
              ★ {activeSlide.mediaItem.rating.toFixed(1)}
            </span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="font-mono text-[11px] font-bold tracking-wider text-emerald-400 uppercase">
              100% Genuine
            </span>
          </div>

          {/* Headline */}
          <h1 className="font-display text-balance text-3xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
            {activeSlide.title}
          </h1>

          {/* Primary Subtitle */}
          <p className="max-w-xl text-sm leading-relaxed text-zinc-200 sm:text-base">
            {activeSlide.subtitle}
          </p>

          {/* Secondary Subtitle / Features */}
          <p className="line-clamp-1 text-xs text-zinc-400 sm:text-sm">
            {activeSlide.secondaryTagline}
          </p>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleWatchNow}
              onMouseEnter={() => prefetchMediaStream(activeSlide.mediaItem)}
              onTouchStart={() => prefetchMediaStream(activeSlide.mediaItem)}
              className="inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-lg bg-[#e50914] px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-red-600/20 transition-all hover:bg-[#c80711] active:scale-95"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Watch Now</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(activeSlide.mediaItem)}
              className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900/80 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:border-white/30 hover:bg-zinc-800 active:scale-95"
            >
              {isCurrentSaved ? (
                <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isCurrentSaved ? 'In Watchlist' : 'Watchlist'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenDetails(activeSlide.mediaItem)}
              className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-4 py-2.5 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white active:scale-95"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
              <span>Details</span>
            </button>
          </div>
        </div>

        {/* Bottom slider controls: Prev / Next, Slide Dots & Fast-jump Tabs */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4 sm:flex-nowrap">
          {/* Quick jump slide buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {HERO_SLIDES.map((slide, idx) => {
              const isSelected = idx === currentSlide;
              const shortName =
                idx === 0
                  ? 'Allu Arjun'
                  : idx === 1
                    ? 'Kuruluş: Osman'
                    : 'Sidhu Moose Wala';

              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setCurrentSlide(idx)}
                  className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition-all ${
                    isSelected
                      ? 'border-[#e50914] bg-[#e50914]/20 text-white shadow-sm'
                      : 'border-white/10 bg-black/40 text-zinc-400 hover:border-white/20 hover:bg-white/5 hover:text-zinc-200'
                  }`}
                  aria-label={`Jump to slide ${idx + 1}: ${shortName}`}
                >
                  <span>{shortName}</span>
                </button>
              );
            })}
          </div>

          {/* Dots & Arrow buttons */}
          <div className="flex items-center gap-3">
            {/* Slide dots */}
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Hero slides">
              {HERO_SLIDES.map((slide, idx) => {
                const isActive = idx === currentSlide;
                return (
                  <button
                    key={`dot-${slide.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Slide ${idx + 1}`}
                    onClick={() => setCurrentSlide(idx)}
                    className={`h-2.5 cursor-pointer rounded-full transition-all duration-300 ${
                      isActive
                        ? 'w-7 bg-[#e50914] shadow-sm shadow-red-500/50'
                        : 'w-2.5 bg-white/30 hover:bg-white/60'
                    }`}
                  />
                );
              })}
            </div>

            {/* Left / Right arrow navigation */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevSlide}
                aria-label="Previous slide"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/50 text-zinc-300 transition-colors hover:border-white/30 hover:bg-zinc-800 hover:text-white active:scale-95"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleNextSlide}
                aria-label="Next slide"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/50 text-zinc-300 transition-colors hover:border-white/30 hover:bg-zinc-800 hover:text-white active:scale-95"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
