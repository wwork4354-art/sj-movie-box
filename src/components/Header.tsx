import { Link2 } from 'lucide-react';
import type { AppTab } from '../types';

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenCustomStream: () => void;
}

const NAV_ITEMS: { id: AppTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'explore', label: 'Explore' },
  { id: 'music', label: 'Music' },
  { id: 'vault', label: 'Vault' },
  { id: 'settings', label: 'Settings' },
];

export function Header({ activeTab, onSelectTab, onOpenCustomStream }: HeaderProps) {
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-white/5 bg-[#09090b]/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-10 md:h-16">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="font-display shrink-0 cursor-pointer whitespace-nowrap text-left text-base font-bold tracking-tight text-white transition-opacity hover:opacity-90 sm:text-lg"
        >
          Jatt CineGen <span className="text-[#e50914]">MOVIX</span>
        </button>

        {/* Zone 2: 5 clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative shrink-0 cursor-pointer whitespace-nowrap py-1 text-sm font-medium transition-colors ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {item.label}
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[1px] h-[2px] rounded-full bg-[#e50914]"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onOpenCustomStream}
            className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#e50914] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] sm:px-4 sm:text-sm"
          >
            <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Play Link</span>
          </button>
        </div>
      </div>
    </header>
  );
}
