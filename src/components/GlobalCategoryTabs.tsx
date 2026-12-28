import React from 'react';
import {
  Archive,
  Baby,
  BookMarked,
  BookOpen,
  Clapperboard,
  Film,
  Flame,
  LayoutGrid,
  Music,
  Music2,
  Newspaper,
  Radio,
  Rocket,
  Sparkles,
  Tv,
  Video,
  Volume2,
  Wand2,
} from 'lucide-react';

export type GlobalCategoryId =
  | 'all'
  | 'movies'
  | 'trakt_trending'
  | 'tv_shows'
  | 'dramas'
  | 'archive_vault'
  | 'music'
  | 'audiobooks'
  | 'free_books'
  | 'hd_clips'
  | 'space_science'
  | 'sound_effects'
  | 'naat_qawwali'
  | 'quran_tilawat'
  | 'live_radio'
  | 'live_news'
  | 'cartoons'
  | 'anime'
  | 'rhymes';

export interface GlobalCategoryDefinition {
  id: GlobalCategoryId;
  label: string;
  shortLabel: string;
  query: string;
  isMusic?: boolean;
  subtitle: string;
  Icon: React.ComponentType<{ className?: string }>;
}

export const GLOBAL_CATEGORY_TABS: GlobalCategoryDefinition[] = [
  {
    id: 'all',
    label: 'All',
    shortLabel: 'All',
    query: '',
    subtitle: 'Full global entertainment catalog in 8K, 4K & Full HD across every source',
    Icon: LayoutGrid,
  },
  {
    id: 'movies',
    label: 'Movies',
    shortLabel: 'Movies',
    query: 'Bollywood Hollywood South Indian full movie Hindi dubbed 4K Full HD',
    subtitle: 'Bollywood, Hollywood, South Indian, Punjabi, Korean & world full movies in 4K / Full HD',
    Icon: Film,
  },
  {
    id: 'trakt_trending',
    label: 'Trakt Trending',
    shortLabel: 'Trakt',
    query: '',
    subtitle: 'Live global trending movies & TV shows with ratings, watcher counts & Watchmode availability',
    Icon: Flame,
  },
  {
    id: 'tv_shows',
    label: 'TV Shows',
    shortLabel: 'TV Shows',
    query: 'popular TV show web series full episode 4K Full HD',
    subtitle: 'TVmaze episode guides, web series, comedy, sci-fi, anime & documentaries in Full HD / 4K',
    Icon: Tv,
  },
  {
    id: 'dramas',
    label: 'Dramas',
    shortLabel: 'Dramas',
    query: 'Pakistani Turkish Korean drama full episode HD 4K',
    subtitle: 'Pakistani, Turkish, Korean, Indian & world drama full episodes in Full HD',
    Icon: Clapperboard,
  },
  {
    id: 'archive_vault',
    label: 'Archive Vault',
    shortLabel: 'Archive',
    query: '',
    subtitle: 'Free public-domain full movies, classic cartoons & MP3 audio from Internet Archive',
    Icon: Archive,
  },
  {
    id: 'music',
    label: 'Music & Audio',
    shortLabel: 'Music',
    query: 'latest Hindi Punjabi Urdu English hit songs official 4K',
    subtitle: 'Audius, Jamendo MP3 & official global music videos in 4K / HD',
    Icon: Music,
  },
  {
    id: 'audiobooks',
    label: 'Audiobooks',
    shortLabel: 'Audiobooks',
    query: '',
    subtitle: 'Free public-domain audiobooks & classic stories from LibriVox',
    Icon: BookOpen,
  },
  {
    id: 'free_books',
    label: 'Free Books & Stories',
    shortLabel: 'Books',
    query: '',
    subtitle: 'Classic free ebooks & stories from Gutendex (Project Gutenberg) with online reader & EPUB download',
    Icon: BookMarked,
  },
  {
    id: 'hd_clips',
    label: 'HD Clips',
    shortLabel: 'HD Clips',
    query: '',
    subtitle: 'Public-domain Wikimedia Commons videos & royalty-free Pixabay 4K clips/wallpapers',
    Icon: Video,
  },
  {
    id: 'space_science',
    label: 'Space & Science (NASA)',
    shortLabel: 'NASA Space',
    query: '',
    subtitle: 'Public-domain HD/4K NASA launches, James Webb, Mars rovers & Earth videos with MP4 download',
    Icon: Rocket,
  },
  {
    id: 'sound_effects',
    label: 'Sound Effects',
    shortLabel: 'SFX',
    query: '',
    subtitle: 'Search, preview & download sound effects and ambient audio clips from Freesound',
    Icon: Volume2,
  },
  {
    id: 'naat_qawwali',
    label: 'Naat & Qawwali',
    shortLabel: 'Naat & Qawwali',
    query: 'beautiful Naat Sharif Qawwali official HD 4K',
    subtitle: 'Soulful Naat Sharif, Hamd, Nasheed, Quran recitation & classic Qawwali in HD',
    Icon: Sparkles,
  },
  {
    id: 'quran_tilawat',
    label: 'Quran Tilawat',
    shortLabel: 'Quran',
    query: '',
    subtitle: 'All 114 Surahs MP3 recitations, Qaris & Arabic/Urdu/English verses via Al-Quran Cloud',
    Icon: BookOpen,
  },
  {
    id: 'live_radio',
    label: 'Live FM Radio',
    shortLabel: 'FM Radio',
    query: '',
    subtitle: 'Live Pakistani FM & top global radio stations via Radio Browser API',
    Icon: Radio,
  },
  {
    id: 'live_news',
    label: 'Live News & Headlines',
    shortLabel: 'Live News',
    query: '',
    subtitle: 'Live Pakistani & world news TV (Geo, ARY, Samaa, Express, Al Jazeera) plus latest headlines',
    Icon: Newspaper,
  },
  {
    id: 'cartoons',
    label: 'Cartoons & Kids',
    shortLabel: 'Cartoons',
    query: 'kids cartoon full episodes animated movie family 4K HD',
    subtitle: 'Family-safe cartoons, anime (Jikan SFW), animated movies & kids series in 4K / Full HD',
    Icon: Baby,
  },
  {
    id: 'anime',
    label: 'Anime',
    shortLabel: 'Anime',
    query: 'anime full episodes movie English Hindi dubbed HD 4K',
    subtitle: 'Top & popular family-safe anime from Jikan (MyAnimeList) with instant in-app streaming',
    Icon: Wand2,
  },
  {
    id: 'rhymes',
    label: 'Kids Rhymes',
    shortLabel: 'Rhymes',
    query: 'kids nursery rhymes baby songs ABC 123 animation 4K HD',
    subtitle: 'English nursery rhymes, Urdu & Hindi poems, ABC/123 learning & bedtime stories in HD / 4K',
    Icon: Music2,
  },
];

interface GlobalCategoryTabsProps {
  activeCategory: GlobalCategoryId;
  onSelectCategory: (id: GlobalCategoryId) => void;
}

export function GlobalCategoryTabs({
  activeCategory,
  onSelectCategory,
}: GlobalCategoryTabsProps) {
  return (
    <nav
      aria-label="Global categories"
      className="sticky top-[107px] z-30 mt-[107px] flex w-full border-b border-white/10 bg-[#09090b]/95 backdrop-blur-xl md:top-[65px] md:mt-[65px]"
    >
      <div className="cinema-scroll mx-auto flex w-full max-w-[1440px] touch-pan-x items-center gap-2 overflow-x-auto whitespace-nowrap px-3 py-2 sm:px-6 lg:px-10">
        {GLOBAL_CATEGORY_TABS.map((tab) => {
          const active = tab.id === activeCategory;
          const Icon = tab.Icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectCategory(tab.id)}
              aria-pressed={active}
              className={`relative inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors sm:px-4 sm:text-[13px] ${
                active
                  ? 'bg-white/5 text-white'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                  active ? 'text-[#e50914]' : 'text-zinc-500'
                }`}
                aria-hidden="true"
              />
              <span>{tab.label}</span>
              {active ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#e50914]"
                />
              ) : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
