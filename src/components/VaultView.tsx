import { useState } from 'react';
import { Bookmark, Download, HardDrive, Play, Trash2 } from 'lucide-react';
import type { VaultEntry } from '../types';
import { PosterArtwork } from './PosterArtwork';

interface VaultViewProps {
  watchlist: VaultEntry[];
  downloads: VaultEntry[];
  onPlayEntry: (entry: VaultEntry) => void;
  onRemoveWatchlist: (id: string) => void;
  onRemoveDownload: (id: string) => void;
  onMoveToDownloads: (entry: VaultEntry) => void;
  onClearAllDownloads: () => void;
  onExplore: () => void;
}

export function VaultView({
  watchlist,
  downloads,
  onPlayEntry,
  onRemoveWatchlist,
  onRemoveDownload,
  onMoveToDownloads,
  onClearAllDownloads,
  onExplore,
}: VaultViewProps) {
  const [activeTab, setActiveTab] = useState<'watchlist' | 'downloads'>('downloads');

  const totalSizeMB = downloads.reduce((sum, item) => sum + item.sizeMB, 0);
  const totalSizeGB = (totalSizeMB / 1024).toFixed(2);
  const quotaGB = 10;
  const pct = Math.min(100, Math.round((totalSizeMB / (quotaGB * 1024)) * 100));

  const items = activeTab === 'watchlist' ? watchlist : downloads;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 pb-10 pt-22 sm:px-6 md:pt-24 lg:px-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            MovieBox Offline Vault
          </h1>
          <p className="text-sm text-zinc-400">
            Saved watchlist titles and offline vault queue stored on this device.
          </p>
        </div>

        {/* Local storage meter */}
        <div className="w-full space-y-1.5 rounded-xl border border-white/10 bg-[#121216] p-3.5 sm:w-72">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-zinc-300">
              <HardDrive className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              Vault Storage
            </span>
            <span className="font-mono tabular-nums text-zinc-400">
              {totalSizeGB} GB / {quotaGB} GB
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-[#e50914] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Segmented tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-[#141418] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('downloads')}
            className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-md px-4 text-xs font-medium transition-colors sm:text-sm ${
              activeTab === 'downloads'
                ? 'bg-[#e50914] text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Downloads ({downloads.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('watchlist')}
            className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-md px-4 text-xs font-medium transition-colors sm:text-sm ${
              activeTab === 'watchlist'
                ? 'bg-[#e50914] text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            <span>Watchlist ({watchlist.length})</span>
          </button>
        </div>

        {activeTab === 'downloads' && downloads.length > 0 ? (
          <button
            type="button"
            onClick={onClearAllDownloads}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Vault</span>
          </button>
        ) : null}
      </div>

      {/* Vault List */}
      {items.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((entry) => (
            <article
              key={`${activeTab}-${entry.id}`}
              className="flex gap-4 rounded-xl border border-white/10 bg-[#121216] p-3.5 transition-colors hover:border-white/20"
            >
              <button
                type="button"
                onClick={() => onPlayEntry(entry)}
                className="relative h-28 w-20 shrink-0 cursor-pointer overflow-hidden rounded-lg bg-zinc-950"
              >
                <PosterArtwork
                  src={entry.posterUrl}
                  alt={entry.title}
                  title={entry.title}
                  tone={entry.accentTone}
                  kind={entry.kind}
                />
              </button>

              <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="font-display truncate text-base font-semibold text-white">
                    {entry.title}
                  </h2>
                  <p className="truncate text-xs text-zinc-400">{entry.subtitle}</p>
                  <p className="font-mono text-[11px] tabular-nums text-zinc-400">
                    {entry.quality} · {entry.language} · {entry.sizeMB} MB
                  </p>
                  {activeTab === 'downloads' ? (
                    <div className="space-y-1 pt-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span
                          className={
                            entry.status === 'downloaded' ? 'text-emerald-400' : 'text-amber-300'
                          }
                        >
                          {entry.status === 'downloaded'
                            ? 'Ready in Offline Vault'
                            : `Saving to vault · ${entry.progress}%`}
                        </span>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            entry.status === 'downloaded' ? 'bg-emerald-500' : 'bg-[#e50914]'
                          }`}
                          style={{ width: `${entry.progress}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onPlayEntry(entry)}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#e50914] px-3 text-xs font-semibold text-white hover:bg-[#c80711]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>Play</span>
                  </button>

                  {activeTab === 'watchlist' ? (
                    <button
                      type="button"
                      onClick={() => onMoveToDownloads(entry)}
                      className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save Offline</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() =>
                      activeTab === 'watchlist'
                        ? onRemoveWatchlist(entry.id)
                        : onRemoveDownload(entry.id)
                    }
                    aria-label={`Remove ${entry.title}`}
                    className="ml-auto inline-flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="space-y-4 rounded-xl border border-white/10 bg-[#121216] p-10 text-center">
          <p className="font-display text-lg font-semibold text-white">
            {activeTab === 'downloads'
              ? 'Your Offline Vault is empty'
              : 'Your Watchlist is empty'}
          </p>
          <p className="mx-auto max-w-md text-sm text-zinc-400">
            Save any movie, drama, cartoon, song, or Quran recitation to keep it ready for quick playback anytime.
          </p>
          <button
            type="button"
            onClick={onExplore}
            className="inline-flex min-h-[42px] cursor-pointer items-center rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white hover:bg-[#c80711]"
          >
            Browse Catalog
          </button>
        </div>
      )}
    </div>
  );
}
