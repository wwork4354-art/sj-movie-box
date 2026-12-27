import React, { useEffect, useState } from 'react';
import { BadgeCheck, Loader2, Play, Search, Tv } from 'lucide-react';
import type { DailymotionVideo, YouTubeLongVideo } from '../types';
import { searchDailymotionDirect } from '../utils/dailymotion';
import { searchYouTubeLongVideos } from '../utils/youtubeApi';
import type { GlobalCategoryDefinition } from './GlobalCategoryTabs';

interface GlobalCategoryFeedProps {
  category: GlobalCategoryDefinition;
  youtubeApiKey: string;
  onPlayYouTubeVideo: (
    video: YouTubeLongVideo,
    allMatches: YouTubeLongVideo[],
    categoryQuery: string,
    isMusic: boolean
  ) => void;
  onPlayDailymotionVideo: (video: DailymotionVideo) => void;
  onOpenSearchPlayer: (query: string, isMusic: boolean) => void;
}

const SUB_CHIPS: Record<string, { label: string; query: string }[]> = {
  movies: [
    { label: 'All Movies', query: 'Bollywood Hollywood South Indian full movie Hindi dubbed 4K Full HD' },
    { label: 'Bollywood', query: 'Bollywood full movie Hindi 4K Full HD' },
    { label: 'Hollywood', query: 'Hollywood full movie English Hindi dubbed 4K Full HD' },
    { label: 'South Indian', query: 'South Indian Hindi dubbed full movie 4K Full HD' },
    { label: 'Punjabi', query: 'Punjabi full movie 4K Full HD' },
    { label: 'Korean', query: 'Korean full movie Hindi Urdu dubbed HD 4K' },
    { label: 'Animated Movies', query: 'family animated full movie 4K Full HD' },
    { label: 'Documentaries', query: 'world documentary full movie 4K Ultra HD' },
  ],
  tv_shows: [
    { label: 'All TV Shows', query: 'popular TV show web series full episode 4K Full HD' },
    { label: 'Web Series', query: 'Hindi Urdu English web series full episode HD 4K' },
    { label: 'Comedy & Reality', query: 'comedy TV show full episode HD' },
    { label: 'Action & Sci-Fi', query: 'action sci-fi TV series full episode HD 4K' },
    { label: 'Anime Series', query: 'anime full episodes English Hindi dubbed HD 4K' },
    { label: 'Nature & Science', query: 'nature science documentary 4K 8K Ultra HD' },
  ],
  dramas: [
    { label: 'All Dramas', query: 'Pakistani Turkish Korean drama full episode HD 4K' },
    { label: 'Pakistani Dramas', query: 'Pakistani drama latest full episode HD' },
    { label: 'Turkish Dramas', query: 'Turkish drama Urdu dubbed full episode HD' },
    { label: 'K-Dramas', query: 'Korean drama Hindi Urdu dubbed full episode HD' },
    { label: 'Indian Serials', query: 'Indian Hindi TV drama serial full episode HD' },
    { label: 'Arabic / World', query: 'Arabic Persian drama full episode HD' },
  ],
  music: [
    { label: 'Top Hits', query: 'latest Hindi Punjabi Urdu English hit songs official 4K' },
    { label: 'Bollywood', query: 'Bollywood songs official video 4K' },
    { label: 'Punjabi', query: 'Punjabi songs latest official video 4K' },
    { label: 'Urdu / Coke Studio', query: 'Coke Studio Pakistan Urdu songs official HD 4K' },
    { label: 'English', query: 'English pop songs official music video 4K' },
    { label: 'Arabic', query: 'Arabic hit songs official music video 4K' },
    { label: 'Lo-Fi / Relax', query: 'lofi chill instrumental music 4K' },
  ],
  naat_qawwali: [
    { label: 'All Spiritual', query: 'beautiful Naat Sharif Qawwali official HD 4K' },
    { label: 'Naat Sharif', query: 'latest Naat Sharif Urdu official HD' },
    { label: 'Classic Qawwali', query: 'Nusrat Fateh Ali Khan Rahat Qawwali full HD' },
    { label: 'Hamd & Nasheed', query: 'Hamd Nasheed Islamic vocals HD' },
    { label: 'Quran Recitation', query: 'Surah Yaseen Rahman full recitation HD 4K' },
  ],
  cartoons: [
    { label: 'All Cartoons', query: 'kids cartoon full episodes animated movie family 4K HD' },
    { label: 'Animated Movies', query: 'family animated full movie kids 4K HD' },
    { label: 'Classic Cartoons', query: 'classic cartoon full episodes HD' },
    { label: 'Kids Learning', query: 'kids educational cartoon stories HD 4K' },
    { label: 'Urdu / Hindi Cartoons', query: 'Hindi Urdu cartoon full episode kids HD' },
  ],
  rhymes: [
    { label: 'All Rhymes', query: 'kids nursery rhymes baby songs ABC 123 animation 4K HD' },
    { label: 'English Nursery Rhymes', query: 'English nursery rhymes for kids 3D animation 4K HD' },
    { label: 'Urdu & Hindi Poems', query: 'Urdu Hindi kids poems balgeet nursery rhymes HD' },
    { label: 'ABC & 123 Learning', query: 'ABC phonics 123 numbers song for kids HD' },
    { label: 'Bedtime Stories', query: 'kids bedtime moral stories cartoon HD' },
    { label: 'Kids Dance Songs', query: 'kids baby dance songs animated 4K HD' },
  ],
};

export function GlobalCategoryFeed({
  category,
  youtubeApiKey,
  onPlayYouTubeVideo,
  onPlayDailymotionVideo,
  onOpenSearchPlayer,
}: GlobalCategoryFeedProps) {
  const chips = SUB_CHIPS[category.id] ?? [];
  const [activeChipQuery, setActiveChipQuery] = useState(category.query);
  const [quickQuery, setQuickQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [ytVideos, setYtVideos] = useState<YouTubeLongVideo[]>([]);
  const [dmVideos, setDmVideos] = useState<DailymotionVideo[]>([]);
  const [sourceUsed, setSourceUsed] = useState<'youtube' | 'dailymotion'>('youtube');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setActiveChipQuery(category.query);
    setQuickQuery('');
  }, [category.id, category.query]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setNotice(null);

    const run = async () => {
      if (youtubeApiKey.trim()) {
        const res = await searchYouTubeLongVideos(
          activeChipQuery,
          youtubeApiKey,
          controller.signal,
          20,
          { isMusic: Boolean(category.isMusic) }
        );
        if (controller.signal.aborted) return;
        if (!res.error && res.videos.length > 0) {
          setYtVideos(res.videos);
          setDmVideos([]);
          setSourceUsed('youtube');
          setLoading(false);
          return;
        }
        if (res.error) {
          setNotice(`${res.error} Showing Dailymotion results instead.`);
        }
      }

      const dmRes = await searchDailymotionDirect(activeChipQuery, controller.signal, 10);
      if (controller.signal.aborted) return;
      setYtVideos([]);
      setDmVideos(dmRes.videos);
      setSourceUsed('dailymotion');
      if (dmRes.error) {
        setNotice(dmRes.error);
      } else if (!youtubeApiKey.trim()) {
        setNotice('Showing instant keyless Dailymotion HD results. Add a YouTube API key in Settings for 20+ YouTube Full HD / 4K results per tab.');
      }
      setLoading(false);
    };

    void run();
    return () => controller.abort();
  }, [activeChipQuery, category.isMusic, youtubeApiKey]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickQuery.trim();
    if (!cleaned) return;
    onOpenSearchPlayer(cleaned, Boolean(category.isMusic));
  };

  return (
    <section className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {category.label}
            </h1>
            <span className="font-mono text-[11px] font-semibold tracking-wider text-amber-300/90 uppercase">
              8K · 4K · Full HD
            </span>
          </div>
          <p className="text-xs text-zinc-400 sm:text-sm">{category.subtitle}</p>
        </div>

        <form onSubmit={handleQuickSubmit} className="flex w-full gap-2 md:w-auto md:min-w-[320px]">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder={`Search & instant play in ${category.shortLabel}...`}
              className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#141418] pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Play</span>
          </button>
        </form>
      </div>

      {chips.length > 0 ? (
        <div className="cinema-scroll flex items-center gap-2 overflow-x-auto pb-1">
          {chips.map((chip) => {
            const active = activeChipQuery === chip.query;
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() => setActiveChipQuery(chip.query)}
                className={`min-h-[32px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'border-white/30 bg-white/15 text-white'
                    : 'border-white/10 bg-[#121216] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-100">
          {notice}
        </div>
      ) : null}

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#e50914]" aria-hidden="true" />
          <p className="text-sm text-zinc-300">
            Loading top Full HD / 4K results for {category.shortLabel}...
          </p>
        </div>
      ) : sourceUsed === 'youtube' && ytVideos.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {ytVideos.map((vid) => (
            <button
              key={vid.videoId}
              type="button"
              onClick={() =>
                onPlayYouTubeVideo(vid, ytVideos, activeChipQuery, Boolean(category.isMusic))
              }
              className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] text-left transition-all hover:border-[#e50914]/60 hover:bg-[#17171c]"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-black">
                <img
                  src={vid.thumbnailUrl}
                  alt={vid.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg">
                    <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
                  </span>
                </div>
                {vid.definitionLabel ? (
                  <span className="absolute left-2 top-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                    {vid.definitionLabel}
                  </span>
                ) : null}
                {vid.durationLabel ? (
                  <span className="absolute bottom-2 right-2 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {vid.durationLabel}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-1 flex-col justify-between gap-1.5 p-3.5">
                <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-zinc-100 transition-colors group-hover:text-white">
                  {vid.title}
                </h3>
                <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                  <span className="inline-flex min-w-0 items-center gap-1 truncate">
                    {vid.isOfficialVerified ? (
                      <BadgeCheck
                        className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="truncate">{vid.channelTitle}</span>
                  </span>
                  {vid.viewCountLabel ? (
                    <>
                      <span aria-hidden="true" className="text-zinc-600">·</span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                        {vid.viewCountLabel}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : dmVideos.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {dmVideos.map((vid) => (
            <button
              key={vid.id}
              type="button"
              onClick={() => onPlayDailymotionVideo(vid)}
              className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] text-left transition-all hover:border-sky-400/60 hover:bg-[#17171c]"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-black">
                {vid.thumbnailUrl ? (
                  <img
                    src={vid.thumbnailUrl}
                    alt={vid.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-zinc-600">
                    <Tv className="h-8 w-8" aria-hidden="true" />
                  </div>
                )}
                <span className="absolute left-2 top-2 rounded bg-sky-600/90 px-1.5 py-0.5 text-[10px] font-bold text-white uppercase">
                  Dailymotion
                </span>
                <span className="absolute bottom-2 right-2 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                  {vid.durationLabel}
                </span>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-1.5 p-3">
                <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white">
                  {vid.title}
                </h3>
                <p className="truncate text-xs text-zinc-400">{vid.ownerName}</p>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-[#121216] px-6 py-12 text-center">
          <p className="text-sm text-zinc-300">
            No results loaded yet. Try typing any title in the quick search box above.
          </p>
        </div>
      )}
    </section>
  );
}
