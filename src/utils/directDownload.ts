import { resolveArchiveMp4Url } from './archive';
import { getEffectiveJamendoClientId } from './jamendo';
import { isTextFamilySafe, isTrustedExternalUrl } from './safeFilter';
import { cleanRequestedTitle, scoreTitleMatch } from './titleMatch';

const MAX_BLOB_BYTES_LOW_MEM = 45 * 1024 * 1024;
const MAX_BLOB_BYTES_DEFAULT = 110 * 1024 * 1024;

export interface DirectDownloadMatch {
  url: string;
  title: string;
  filename: string;
  source: 'archive' | 'jamendo' | 'direct';
  identifier?: string;
  artist?: string;
}

export function sanitizeDownloadFilename(
  title: string,
  ext: 'mp4' | 'mp3' | 'webm' | 'zip' | 'epub' | 'html' | 'txt' | 'pdf'
): string {
  const cleaned = cleanRequestedTitle(title || 'sj_movie_box')
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);
  return `${cleaned || 'sj_movie_box'}.${ext}`;
}

export function buildSSYouTubeUrl(videoId: string): string | null {
  const cleaned = videoId.trim();
  if (!/^[a-zA-Z0-9_-]{11}$/.test(cleaned)) return null;
  return `https://ssyoutube.com/watch?v=${encodeURIComponent(cleaned)}`;
}

function clickHiddenDownloadAnchor(href: string, filename: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Triggers an immediate native browser file download directly into the user's
 * Mobile/PC Downloads folder without opening external tabs.
 * Uses a same-origin Blob URL when CORS allows and the file fits safely in memory
 * (protecting 2GB RAM devices), and falls back cleanly to a direct in-page download anchor.
 */
export async function triggerNativeBrowserDownload(
  url: string,
  filename: string,
  onStatus?: (message: string) => void
): Promise<boolean> {
  const cleanedUrl = url.trim();
  if (!cleanedUrl || !isTrustedExternalUrl(cleanedUrl)) {
    onStatus?.('Download blocked: untrusted source link.');
    return false;
  }

  const safeFilename = filename.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim() || 'download.mp4';
  onStatus?.('Downloading directly to your device...');

  const isAudio = safeFilename.toLowerCase().endsWith('.mp3');
  const devMem =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4)
      : 4;
  const maxBlobBytes = devMem <= 2 ? MAX_BLOB_BYTES_LOW_MEM : MAX_BLOB_BYTES_DEFAULT;

  // Attempt Blob download for small MP3/MP4 files so the browser forces the exact filename
  // into Downloads even across origins, without navigating away or opening a new tab.
  let shouldTryBlob = isAudio;
  if (!isAudio) {
    try {
      const headController = new AbortController();
      const headTimer = window.setTimeout(() => headController.abort(), 3500);
      const headRes = await fetch(cleanedUrl, {
        method: 'HEAD',
        signal: headController.signal,
      });
      window.clearTimeout(headTimer);
      if (headRes.ok) {
        const len = Number(headRes.headers.get('content-length') || 0);
        if (len > 0 && len <= maxBlobBytes) {
          shouldTryBlob = true;
        }
      }
    } catch {
      // HEAD blocked or slow — skip buffering into RAM and use direct native download below
      shouldTryBlob = false;
    }
  }

  if (shouldTryBlob) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), isAudio ? 20000 : 12000);
      const res = await fetch(cleanedUrl, { signal: controller.signal });
      window.clearTimeout(timer);

      if (res.ok) {
        const contentLen = Number(res.headers.get('content-length') || 0);
        if (!contentLen || contentLen <= maxBlobBytes) {
          const blob = await res.blob();
          if (blob.size > 0 && blob.size <= maxBlobBytes) {
            const blobUrl = URL.createObjectURL(blob);
            clickHiddenDownloadAnchor(blobUrl, safeFilename);
            window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
            onStatus?.(`Saved "${safeFilename}" to your Downloads folder.`);
            return true;
          }
        }
      }
    } catch {
      // Fall back to direct in-page anchor download if CORS prevents fetch/blob
    }
  }

  clickHiddenDownloadAnchor(cleanedUrl, safeFilename);
  onStatus?.(`Downloading "${safeFilename}" directly to your device...`);
  return true;
}

interface ArchiveQuickDoc {
  identifier?: string;
  title?: string;
}

/**
 * Queries Internet Archive strictly for MPEG4 movies matching the requested title,
 * then resolves the direct `.mp4` download URL from `/metadata/{identifier}`.
 */
export async function findArchiveDirectMp4ForTitle(
  rawTitle: string,
  signal?: AbortSignal
): Promise<DirectDownloadMatch | null> {
  const cleanedTitle = cleanRequestedTitle(rawTitle);
  if (!cleanedTitle || !isTextFamilySafe(cleanedTitle)) return null;

  const q = `title:(${cleanedTitle})+AND+mediatype:movies+AND+format:MPEG4`;
  const searchUrl = `https://archive.org/advancedsearch.php?q=${q.replace(/\s+/g, '+')}&fl[]=identifier,title&rows=3&output=json`;

  try {
    const res = await fetch(searchUrl, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      response?: { docs?: ArchiveQuickDoc[] };
    };
    const docs = Array.isArray(data.response?.docs) ? data.response.docs : [];
    if (docs.length === 0) return null;

    const scored = docs
      .map((doc) => {
        const identifier = doc.identifier?.trim() || '';
        const title = (doc.title || '').trim();
        if (!identifier || !title || !isTextFamilySafe(title)) return null;
        const match = scoreTitleMatch(cleanedTitle, title);
        if (!match.matched) return null;
        return { identifier, title, score: match.score };
      })
      .filter((x): x is { identifier: string; title: string; score: number } => Boolean(x))
      .sort((a, b) => b.score - a.score);

    for (const candidate of scored) {
      const mp4Url = await resolveArchiveMp4Url(candidate.identifier);
      if (mp4Url) {
        return {
          url: mp4Url,
          title: candidate.title,
          filename: sanitizeDownloadFilename(candidate.title, 'mp4'),
          source: 'archive',
          identifier: candidate.identifier,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

interface JamendoQuickResponse {
  results?: Array<{
    name?: string;
    artist_name?: string;
    audiodownload?: string;
    audio?: string;
  }>;
}

/**
 * Queries Jamendo API v3.0 for a matching song/audio and returns its direct
 * `audiodownload` `.mp3` file URL.
 */
export async function findJamendoDirectMp3ForTitle(
  rawTitle: string,
  customClientId?: string,
  signal?: AbortSignal
): Promise<DirectDownloadMatch | null> {
  const cleanedTitle = cleanRequestedTitle(rawTitle);
  if (!cleanedTitle || !isTextFamilySafe(cleanedTitle)) return null;

  const clientId = getEffectiveJamendoClientId(customClientId);
  const url = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(
    clientId
  )}&format=json&limit=1&search=${encodeURIComponent(cleanedTitle)}`;

  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as JamendoQuickResponse;
    const track = Array.isArray(data.results) ? data.results[0] : undefined;
    if (!track) return null;

    const title = track.name?.trim() || cleanedTitle;
    const artist = track.artist_name?.trim() || 'Artist';
    const mp3Url = track.audiodownload?.trim() || track.audio?.trim() || '';

    if (
      !mp3Url ||
      !isTextFamilySafe(title) ||
      !isTextFamilySafe(artist) ||
      !isTrustedExternalUrl(mp3Url)
    ) {
      return null;
    }

    return {
      url: mp3Url,
      title,
      artist,
      filename: sanitizeDownloadFilename(title, 'mp3'),
      source: 'jamendo',
    };
  } catch {
    return null;
  }
}
