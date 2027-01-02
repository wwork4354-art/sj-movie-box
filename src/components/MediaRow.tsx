import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Check, ChevronLeft, ChevronRight, Play } from 'lucide-react';
import type { MediaItem } from '../types';
import {
  ROW_INITIAL_CARDS_DEFAULT,
  ROW_INITIAL_CARDS_LOW_MEM,
  ROW_PAGE_STEP,
  isLowMemoryDevice,
} from '../utils/devicePerf';
import { prefetchMediaStream } from '../utils/streamPrefetch';
import { PosterArtwork } from './PosterArtwork';

interface MediaRowProps {
  title: string;
  subtitle?: string;
  items: MediaItem[];
  savedIds: Set<string>;
  onSelect: (item: MediaItem) => void;
  onPlay: (item: MediaItem) => void;
  onToggleSave: (item: MediaItem) => void;
  onSeeAll?: () => void;
}

export function MediaRow({
  title,
  subtitle,
  items,
  savedIds,
  onSelect,
  onPlay,
  onToggleSave,
  onSeeAll,
}: MediaRowProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const initialCount = useMemo(
    () => (isLowMemoryDevice() ? ROW_INITIAL_CARDS_LOW_MEM : ROW_INITIAL_CARDS_DEFAULT),
    []
  );
  const [visibleCount, setVisibleCount] = useState(initialCount);

  // Mobile/scroll-near predictive pre-warming for the lead card in each visible row
  useEffect(() => {
    const node = sectionRef.current;
    if (!node || items.length === 0 || typeof IntersectionObserver === 'undefined') return;
    let warmed = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!warmed && entries.some((e) => e.isIntersecting)) {
          warmed = true;
          prefetchMediaStream(items[0]);
          observer.disconnect();
        }
      },
      { rootMargin: '180px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [items]);

  if (items.length === 0) return null;

  const visibleItems = items.slice(0, visibleCount);
  const remainingCount = items.length - visibleItems.length;

  const scrollBy = (direction: 'left' | 'right') => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(el.clientWidth * 0.78, 320);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  return (
    <section ref={sectionRef} className="perf-row group/row relative space-y-3.5">
      <div className="flex items-end justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-white sm:text-xl">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-zinc-400 sm:text-sm">{subtitle}</p>
          ) : null}
        </div>
        {onSeeAll ? (
          <button
            type="button"
            onClick={onSeeAll}
            className="shrink-0 cursor-pointer whitespace-nowrap text-xs font-medium text-zinc-400 transition-colors hover:text-white sm:text-sm"
          >
            View all
          </button>
        ) : null}
      </div>

      <div className="relative">
        {/* Desktop hover scroll arrows */}
        <button
          type="button"
          onClick={() => scrollBy('left')}
          aria-label={`Scroll ${title} left`}
          className="absolute left-2 top-1/3 z-20 hidden h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/75 text-white opacity-0 backdrop-blur-sm transition-opacity hover:bg-black group-hover/row:opacity-100 md:flex"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div
          ref={scrollerRef}
          className="cinema-scroll flex gap-3.5 overflow-x-auto px-4 pb-2 sm:gap-4 sm:px-6 lg:px-10"
        >
          {visibleItems.map((item) => {
            const isSaved = savedIds.has(item.id);
            return (
              <article
                key={item.id}
                onMouseEnter={() => prefetchMediaStream(item)}
                onTouchStart={() => prefetchMediaStream(item)}
                onFocus={() => prefetchMediaStream(item)}
                className="group/card flex w-[148px] shrink-0 flex-col gap-2 sm:w-[172px] lg:w-[196px]"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-white/[0.06] bg-zinc-900 transition-colors group-hover/card:border-white/25">
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className="block h-full w-full cursor-pointer text-left"
                    aria-label={`Open ${item.title}`}
                  >
                    <PosterArtwork
                      src={item.posterUrl}
                      alt={item.title}
                      title={item.title}
                      subtitle={item.genre}
                      tone={item.accentTone}
                      className="transition-transform duration-300 group-hover/card:scale-105"
                    />
                  </button>

                  {item.qualityBadge ? (
                    <span
                      className={`pointer-events-none absolute left-2 top-2 z-10 rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider uppercase backdrop-blur-sm ${
                        item.qualityBadge === '4K ULTRA HD'
                          ? 'border-amber-400/60 bg-black/75 text-amber-300'
                          : 'border-white/25 bg-black/75 text-zinc-100'
                      }`}
                    >
                      {item.qualityBadge === '4K ULTRA HD' ? '4K UHD' : '1080p FHD'}
                    </span>
                  ) : null}

                  {/* Hover actions scrim */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/80 via-transparent to-black/40 p-2.5 opacity-0 transition-opacity duration-200 group-hover/card:opacity-100">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSave(item);
                        }}
                        aria-label={isSaved ? 'Remove from watchlist' : 'Add to watchlist'}
                        className="pointer-events-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-sm transition-colors hover:bg-black"
                      >
                        {isSaved ? (
                          <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Bookmark className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlay(item);
                      }}
                      className="pointer-events-auto inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>Play</span>
                    </button>
                  </div>
                </div>

                {/* Clean unboxed metadata below poster */}
                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className="cursor-pointer space-y-0.5 text-left"
                >
                  <h3 className="truncate text-sm font-medium text-zinc-100 transition-colors group-hover/card:text-white">
                    {item.title}
                  </h3>
                  <p className="flex items-center gap-1.5 truncate text-xs text-zinc-400 tabular-nums">
                    <span>{item.year}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.rating.toFixed(1)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{item.genre}</span>
                  </p>
                </button>
              </article>
            );
          })}

          {remainingCount > 0 ? (
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + ROW_PAGE_STEP)}
              className="flex aspect-[3/4] w-[148px] shrink-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#121216] px-4 text-center transition-colors hover:border-[#e50914]/50 hover:bg-[#18181f] sm:w-[172px] lg:w-[196px]"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white">
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-xs font-semibold text-white">
                Load More (+{remainingCount})
              </span>
              <span className="text-[11px] text-zinc-400">
                Lightweight view
              </span>
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => scrollBy('right')}
          aria-label={`Scroll ${title} right`}
          className="absolute right-2 top-1/3 z-20 hidden h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/75 text-white opacity-0 backdrop-blur-sm transition-opacity hover:bg-black group-hover/row:opacity-100 md:flex"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
