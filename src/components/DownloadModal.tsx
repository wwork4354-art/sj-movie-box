import { useEffect } from 'react';
import { Download, ExternalLink, Film, X } from 'lucide-react';
import { buildSSYouTubeUrl } from '../utils/directDownload';
import { buildSjDownloaderHref } from '../utils/safeFilter';

export interface DownloadModalTarget {
  title: string;
  youtubeId?: string;
  fallbackVideoUrl?: string;
  isAudio?: boolean;
}

interface DownloadModalProps {
  target: DownloadModalTarget;
  sjDownloaderUrl?: string;
  onClose: () => void;
}

export function DownloadModal({
  target,
  sjDownloaderUrl,
  onClose,
}: DownloadModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const ssYoutubeHref = target.youtubeId ? buildSSYouTubeUrl(target.youtubeId) : null;
  const videoUrlForWorker =
    target.fallbackVideoUrl ||
    (target.youtubeId
      ? `https://www.youtube.com/watch?v=${encodeURIComponent(target.youtubeId)}`
      : null);
  const sjWorkerHref = buildSjDownloaderHref(sjDownloaderUrl, videoUrlForWorker);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Download ${target.title}`}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md overflow-hidden rounded-t-2xl border border-white/15 bg-[#121216] p-5 shadow-2xl sm:rounded-2xl sm:p-6"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close download popup"
          className="absolute right-3 top-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/5 text-zinc-300 transition-colors hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-start gap-3 pr-8">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e50914]/15 text-[#e50914]">
            <Download className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-white sm:text-lg">
              Download {target.isAudio ? 'MP3 Audio' : 'Video'}
            </h3>
            <p className="mt-0.5 truncate text-xs text-zinc-400">{target.title}</p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-zinc-900/70 p-3.5 text-xs leading-relaxed text-zinc-300">
          {ssYoutubeHref ? (
            <p>
              No direct public-domain {target.isAudio ? 'MP3' : 'MP4'} file was found on{' '}
              <span className="font-medium text-white">
                {target.isAudio ? 'Jamendo' : 'Archive.org'}
              </span>
              . Because YouTube restricts direct in-browser MP4 downloads, click below to open{' '}
              <span className="font-semibold text-white">SSYouTube</span> with this exact video
              already pre-loaded — no copying or pasting needed.
            </p>
          ) : (
            <p>
              No direct public-domain {target.isAudio ? 'MP3' : 'MP4'} copy was found yet for this
              title. Use <span className="font-semibold text-white">SJ Downloader</span> below with
              the active link pre-loaded.
            </p>
          )}
        </div>

        <div className="mt-5 space-y-2.5">
          {ssYoutubeHref ? (
            <a
              href={ssYoutubeHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#e50914] px-4 text-sm font-semibold text-white shadow-lg shadow-[#e50914]/25 transition-colors hover:bg-[#c80711]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download via SSYouTube</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-90" aria-hidden="true" />
            </a>
          ) : null}

          <a
            href={sjWorkerHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
              ssYoutubeHref
                ? 'border border-white/15 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white'
                : 'bg-[#e50914] text-sm text-white hover:bg-[#c80711]'
            }`}
          >
            <Film className="h-4 w-4" aria-hidden="true" />
            <span>Download via SJ Downloader</span>
            <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          </a>
        </div>

        {target.youtubeId ? (
          <p className="mt-3 text-center font-mono text-[11px] text-zinc-500">
            Video ID pre-loaded: <span className="text-zinc-300">{target.youtubeId}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
