import { useState } from 'react';
import { Download, Monitor, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide when already launched as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Install SJ Movie Box App"
        title="Install SJ Movie Box as a standalone Mobile or PC app"
        className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-zinc-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:border-white/25 hover:bg-zinc-800 sm:px-3.5 sm:text-sm"
      >
        <Download className="h-4 w-4 shrink-0 text-[#e50914]" aria-hidden="true" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showGuide ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install SJ Movie Box App"
          onClick={() => setShowGuide(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#121216] p-6 text-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-white">
                  Install SJ Movie Box App
                </h2>
                <p className="text-xs text-zinc-400">
                  Run SJ Movie Box full-screen directly from your home screen or desktop with faster offline loading.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 rounded-xl border border-white/10 bg-zinc-950/70 p-4 text-sm text-zinc-200">
                <p className="flex items-center gap-2 font-semibold text-white">
                  <Smartphone className="h-4 w-4 text-[#e50914]" aria-hidden="true" />
                  <span>iPhone &amp; iPad (Safari)</span>
                </p>
                <ol className="space-y-2 text-xs leading-relaxed text-zinc-300">
                  <li className="flex items-start gap-2">
                    <span className="font-semibold text-white">1.</span>
                    <span className="flex flex-wrap items-center gap-1">
                      Tap the <strong className="text-white">Share</strong> button
                      <Share className="inline h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                      in Safari&apos;s toolbar.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-semibold text-white">2.</span>
                    <span>
                      Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                    </span>
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs leading-relaxed text-zinc-300">
                <div className="rounded-xl border border-white/10 bg-zinc-950/70 p-3.5">
                  <p className="mb-1 flex items-center gap-2 font-semibold text-white">
                    <Smartphone className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <span>Android (Chrome / Edge)</span>
                  </p>
                  <p>
                    Open browser menu (<strong className="text-white">⋮</strong>) and tap{' '}
                    <strong className="text-white">Install app</strong> or{' '}
                    <strong className="text-white">Add to Home screen</strong>.
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-zinc-950/70 p-3.5">
                  <p className="mb-1 flex items-center gap-2 font-semibold text-white">
                    <Smartphone className="h-4 w-4 text-sky-400" aria-hidden="true" />
                    <span>iPhone &amp; iPad (Safari)</span>
                  </p>
                  <p>
                    Tap <strong className="text-white">Share</strong> and choose{' '}
                    <strong className="text-white">Add to Home Screen</strong>.
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-zinc-950/70 p-3.5">
                  <p className="mb-1 flex items-center gap-2 font-semibold text-white">
                    <Monitor className="h-4 w-4 text-[#e50914]" aria-hidden="true" />
                    <span>Windows / Mac PC (Chrome or Edge)</span>
                  </p>
                  <p>
                    Click the <strong className="text-white">Install</strong> icon on the right side of the address bar (or Menu →{' '}
                    <strong className="text-white">Save and share → Install SJ Movie Box</strong>).
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="min-h-[42px] w-full cursor-pointer rounded-lg bg-[#e50914] text-sm font-semibold text-white transition-colors hover:bg-[#c80711]"
            >
              Got It
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
