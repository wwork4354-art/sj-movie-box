import type { AppTab } from '../types';

interface FooterProps {
  onSelectTab: (tab: AppTab) => void;
  onOpenCustomStream: () => void;
}

export function Footer({ onSelectTab, onOpenCustomStream }: FooterProps) {
  return (
    <footer className="mt-16 border-t border-white/5 bg-[#09090b] pb-24 pt-10 md:pb-12">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:px-10">
        <div className="space-y-2">
          <p className="font-display text-lg font-bold tracking-tight text-white">
            Jatt CineGen <span className="text-[#e50914]">MOVIX</span>
          </p>
          <p className="text-sm text-zinc-400">
            Created and Developed by <span className="font-medium text-zinc-200">Salman Jatt</span>
          </p>
          <p className="max-w-md text-xs leading-relaxed text-zinc-500">
            Family-safe entertainment hub supporting official TMDB discovery, open trailers, YouTube music &amp; Quran recitations, and user-provided M3U/HLS streams.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-zinc-400">
          <button type="button" onClick={() => onSelectTab('home')} className="cursor-pointer transition-colors hover:text-white">
            Home
          </button>
          <button type="button" onClick={() => onSelectTab('explore')} className="cursor-pointer transition-colors hover:text-white">
            Explore
          </button>
          <button type="button" onClick={() => onSelectTab('music')} className="cursor-pointer transition-colors hover:text-white">
            Music
          </button>
          <button type="button" onClick={() => onSelectTab('vault')} className="cursor-pointer transition-colors hover:text-white">
            Offline Vault
          </button>
          <button type="button" onClick={onOpenCustomStream} className="cursor-pointer transition-colors hover:text-white">
            Custom M3U
          </button>
          <button type="button" onClick={() => onSelectTab('settings')} className="cursor-pointer transition-colors hover:text-white">
            Settings
          </button>
        </div>
      </div>
    </footer>
  );
}
