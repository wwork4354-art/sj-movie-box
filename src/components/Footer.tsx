import { useRef } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { AppTab } from '../types';

interface FooterProps {
  onSelectTab: (tab: AppTab) => void;
  onOpenCustomStream: () => void;
  onVersionSecretTrigger?: () => void;
}

export function Footer({
  onSelectTab,
  onOpenCustomStream,
  onVersionSecretTrigger,
}: FooterProps) {
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);

  const handleVersionClick = () => {
    if (!onVersionSecretTrigger) return;
    tapCountRef.current += 1;
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
    }
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      onVersionSecretTrigger();
      return;
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 3000);
  };

  return (
    <footer className="mt-16 border-t border-white/5 bg-[#09090b] pb-24 pt-10 md:pb-12">
      <div className="mx-auto max-w-[1440px] space-y-6 px-4 sm:px-6 lg:px-10">
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-950/20 px-4 py-3 text-xs text-emerald-100">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-emerald-200">Verified Official App</strong> • 100% Free Access — Never share your password or OTP with anyone.
          </span>
        </div>

        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <p className="font-display text-lg font-bold tracking-tight text-white">
                <span className="text-[#e50914]">SJ</span> Movie Box
              </p>
              <button
                type="button"
                onClick={handleVersionClick}
                className="inline-flex cursor-default select-none items-center rounded border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-emerald-300"
              >
                Live v2
              </button>
            </div>
            <p className="text-sm text-zinc-400">
              Created &amp; Developed by <span className="font-medium text-zinc-200">Salman Jatt</span>
            </p>
            <p className="max-w-md text-xs leading-relaxed text-zinc-500">
              Family-safe entertainment hub supporting official TMDB discovery, open trailers, YouTube music &amp; Quran recitations, and trusted M3U/HLS streams.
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

        <div className="border-t border-white/5 pt-5 text-center text-xs text-zinc-500 sm:text-left">
          © 2026 SJ Movie Box — Developed by Salman Jatt
        </div>
      </div>
    </footer>
  );
}
