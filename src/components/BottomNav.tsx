import { Compass, Download, Home, Music2, Settings } from 'lucide-react';
import type { AppTab } from '../types';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  vaultCount: number;
}

const MOBILE_TABS: { id: AppTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'music', label: 'Music', icon: Music2 },
  { id: 'vault', label: 'Vault', icon: Download },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function BottomNav({ activeTab, onSelectTab, vaultCount }: BottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#09090b]/95 backdrop-blur-md md:hidden"
    >
      <div className="grid h-15 grid-cols-5 items-center">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-1 transition-colors ${
                isActive ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <span className="relative">
                <Icon
                  className={`h-5 w-5 ${isActive ? 'text-[#e50914]' : 'text-current'}`}
                  strokeWidth={isActive ? 2.4 : 1.8}
                  aria-hidden="true"
                />
                {tab.id === 'vault' && vaultCount > 0 ? (
                  <span className="absolute -top-1.5 -right-2.5 font-mono text-[10px] font-medium tabular-nums text-[#e50914]">
                    {vaultCount}
                  </span>
                ) : null}
              </span>
              <span className="text-[11px] font-medium leading-none tracking-tight">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
