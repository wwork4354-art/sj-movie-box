const DIRECT_FILE_EXT_RE = /\.(mp4|mp3|m4a|wav|pdf|epub)(?:$|[?#])/i;

const DIRECT_HOSTS = [
  'archive.org',
  'jamendo',
  'audius',
  'pixabay',
  'wikimedia',
  'nasa',
  'alquran.cloud',
  'librivox',
  'freesound',
];

const STREAM_HOSTS = [
  'youtube.com',
  'youtu.be',
  'dailymotion.com',
  'vimeo.com',
];

function sanitizeTitleForFilename(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  return cleaned || 'Media';
}

function inferExtension(url: string): string {
  const match = url.match(DIRECT_FILE_EXT_RE);
  return match?.[1] ? match[1].toLowerCase() : 'mp4';
}

function isDirectMediaUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (DIRECT_FILE_EXT_RE.test(lower)) return true;
  return DIRECT_HOSTS.some((host) => lower.includes(host));
}

function isStreamEmbedUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return STREAM_HOSTS.some((host) => lower.includes(host));
}

function showFastToast(message: string): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('sj-smart-download-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'sj-smart-download-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.textContent = message;
  toast.className =
    'fixed bottom-20 left-1/2 z-[90] -translate-x-1/2 rounded-full border border-emerald-400/40 bg-[#121216]/95 px-4 py-2 text-xs font-medium text-emerald-200 shadow-2xl backdrop-blur-md pointer-events-none';

  document.body.appendChild(toast);
  window.setTimeout(() => {
    toast.remove();
  }, 3200);
}

function triggerInstantNativeDownload(url: string, filename: string): void {
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

function buildExternalHelperUrl(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('youtube.com')) {
    return url.replace(/youtube\.com/i, 'ssyoutube.com');
  }
  if (lower.includes('youtu.be/')) {
    const idMatch = url.match(/youtu\.be\/([^?&#]+)/i);
    if (idMatch?.[1]) {
      return `https://www.ssyoutube.com/watch?v=${encodeURIComponent(idMatch[1])}`;
    }
  }
  return `https://cobalt.tools/?url=${encodeURIComponent(url)}`;
}

async function copyLinkFast(url: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
  }
}

export async function handleSmartDownload(media: {
  title: string;
  url: string;
}): Promise<void> {
  const url = (media.url || '').trim();
  const title = (media.title || 'Media').trim();
  if (!url) {
    showFastToast('No downloadable link found for this item yet.');
    return;
  }

  // 1) Direct media files & open-media hosts -> zero-memory instant native download (<100ms)
  if (isDirectMediaUrl(url) && !isStreamEmbedUrl(url)) {
    const filename = `SJ-Movie-Box-${sanitizeTitleForFilename(title)}.${inferExtension(url)}`;
    showFastToast(`Downloading ${filename}...`);
    triggerInstantNativeDownload(url, filename);
    return;
  }

  // 2) Stream / embed URLs (YouTube, Dailymotion, Vimeo)
  if (isStreamEmbedUrl(url)) {
    const workerBase = (import.meta.env.VITE_SJ_DOWNLOADER_URL as string | undefined)?.trim();
    const hasValidWorker =
      Boolean(workerBase) &&
      /^https?:\/\/.+/i.test(workerBase!) &&
      !/^https?:\/\/(www\.)?workers\.dev\/?$/i.test(workerBase!);

    if (hasValidWorker && workerBase) {
      const workerUrl = `${workerBase.replace(/\/+$/, '')}/?url=${encodeURIComponent(url)}`;
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch(workerUrl, {
          method: 'HEAD',
          signal: controller.signal,
        });
        window.clearTimeout(timeoutId);
        if (res.ok) {
          showFastToast('Opening SJ Downloader...');
          window.open(workerUrl, '_blank', 'noopener,noreferrer');
          return;
        }
      } catch {
        window.clearTimeout(timeoutId);
      }
    }

    // Instant fallback: copy link + non-blocking toast + lightweight external downloader tab
    await copyLinkFast(url);
    showFastToast('Link copied! Opening fast downloader...');
    window.open(buildExternalHelperUrl(url), '_blank', 'noopener,noreferrer');
    return;
  }

  // 3) Fallback native download for any other direct URL
  const filename = `SJ-Movie-Box-${sanitizeTitleForFilename(title)}.${inferExtension(url)}`;
  triggerInstantNativeDownload(url, filename);
}
