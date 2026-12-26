import React from 'react';
import {
  Baby,
  Clapperboard,
  Film,
  LayoutGrid,
  Music,
  Sparkles,
} from 'lucide-react';

export type GlobalCategoryId =
  | 'all'
  | 'movies'
  | 'dramas'
  | 'music'
  | 'naat_qawwali'
  | 'cartoons';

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
    subtitle: 'Full global entertainment catalog across every source',
    Icon: LayoutGrid,
  },
  {
    id: 'movies',
    label: 'Full Movies (Bollywood / Hollywood / South)',
    shortLabel: 'Full Movies',
    query: 'Bollywood Hollywood South Indian full movie Hindi dubbed HD 4K',
    subtitle: 'Top playable Bollywood, Hollywood & South Indian full movies in HD / 4K',
    Icon: Film,
  },
  {
    id: 'dramas',
    label: 'Pakistani & World Dramas',
    shortLabel: 'Dramas',
    query: 'Pakistani Turkish drama full episode HD',
    subtitle: 'Popular Pakistani, Turkish & world drama full episodes in Full HD',
    Icon: Clapperboard,
  },
  {
    id: 'music',
    label: 'Songs & Music',
    shortLabel: 'Songs & Music',
    query: 'latest Hindi Punjabi Urdu English hit songs official 4K',
    subtitle: 'Top official Bollywood, Punjabi, Urdu & global music videos in HD / 4K',
    Icon: Music,
  },
  {
    id: 'naat_qawwali',
    label: 'Naat & Qawwali',
    shortLabel: 'Naat & Qawwali',
    query: 'beautiful Naat Sharif Qawwali official HD',
    subtitle: 'Soulful Naat Sharif, Hamd, Nasheed & classic Qawwali recitations in HD',
    Icon: Sparkles,
  },
  {
    id: 'cartoons',
    label: 'Cartoons & Kids',
    shortLabel: 'Cartoons & Kids',
    query: 'kids cartoon full episodes animated movie family HD',
    subtitle: 'Family-safe cartoons, animation & kids full episodes in Full HD / 4K',
    Icon: Baby,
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
      className="sticky top-[57px] z-30 border-b border-white/10 bg-[#09090b]/95 backdrop-blur-md sm:top-[61px]"
    >
      <div className="cinema-scroll mx-auto flex max-w-[1440px] items-center gap-2 overflow-x-auto px-4 py-2.5 sm:px-6 lg:px-10">
        {GLOBAL_CATEGORY_TABS.map((tab) => {
          const active = tab.id === activeCategory;
          const Icon = tab.Icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectCategory(tab.id)}
              aria-pressed={active}
              className={`inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-all sm:px-4 sm:text-[13px] ${
                active
                  ? 'border-[#e50914] bg-[#e50914] text-white shadow-md shadow-[#e50914]/25'
                  : 'border-white/10 bg-[#141418] text-zinc-300 hover:border-white/25 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
