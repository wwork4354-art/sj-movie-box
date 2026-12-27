import type { WikimediaVideo } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const WIKIMEDIA_API = 'https://commons.wikimedia.org/w/api.php';
const WIKI_TTL = 20 * 60 * 1000;

interface RawWikiInfo {
  url?: string;
  thumburl?: string;
  descriptionurl?: string;
  mime?: string;
  width?: number;
  height?: number;
  duration?: number;
  extmetadata?: {
    ImageDescription?: { value?: string };
    ObjectName?: { value?: string };
  };
}

interface RawWikiPage {
  pageid?: number;
  title?: string;
  videoinfo?: RawWikiInfo[];
  imageinfo?: RawWikiInfo[];
}

function stripHtml(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanFileTitle(raw?: string): string {
  if (!raw) return 'Public Domain Video';
  return raw
    .replace(/^File:/i, '')
    .replace(/\.(webm|mp4|ogv|ogg|mov|mpeg|mpg)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return 'HD Clip';
  const safe = Math.round(seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const WIKIMEDIA_PRESETS = [
  { id: 'nature', label: 'Nature & Earth', query: 'nature landscape timelapse' },
  { id: 'space', label: 'NASA & Space', query: 'NASA space moon launch' },
  { id: 'history', label: 'History Films', query: 'historical documentary film' },
  { id: 'science', label: 'Science & Tech', query: 'science animation physics' },
  { id: 'cities', label: 'World Cities', query: 'city aerial street timelapse' },
  { id: 'wildlife', label: 'Wildlife', query: 'wildlife bird ocean animals' },
] as const;

export async function searchWikimediaVideos(
  rawQuery: string,
  signal?: AbortSignal,
  limit = 12
): Promise<{ videos: WikimediaVideo[]; error?: string; blockedReason?: string }> {
  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      videos: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  const q = check.cleaned || 'nature landscape timelapse';

  const cacheKey = `wikimedia:vid:v1:${hashKeyPart(q.toLowerCase())}:${limit}`;
  const cached = getCached<WikimediaVideo[]>(cacheKey);
  if (cached) return { videos: cached };

  try {
    const searchParam = `${q} filetype:video`;
    const url = `${WIKIMEDIA_API}?action=query&generator=search&gsrsearch=${encodeURIComponent(
      searchParam
    )}&gsrnamespace=6&prop=videoinfo|imageinfo&iiprop=url|size|mime|extmetadata&viprop=url|size|mime|derivatives&iiurlwidth=640&gsrlimit=${limit}&format=json&origin=*`;

    const res = await fetch(url, { signal });
    if (!res.ok) {
      return { videos: [], error: `Wikimedia Commons returned HTTP ${res.status}.` };
    }
    const json = (await res.json()) as {
      query?: { pages?: Record<string, RawWikiPage> };
    };
    const pagesObj = json.query?.pages;
    if (!pagesObj) return { videos: [] };

    const videos: WikimediaVideo[] = [];
    for (const page of Object.values(pagesObj)) {
      const info = page.videoinfo?.[0] ?? page.imageinfo?.[0];
      const videoUrl = info?.url?.replace(/^http:\/\//i, 'https://') || '';
      const mime = (info?.mime || '').toLowerCase();
      if (!videoUrl || (!mime.startsWith('video/') && !/\.(webm|mp4|ogv|ogg)$/i.test(videoUrl))) {
        continue;
      }

      const title = cleanFileTitle(page.title);
      const description =
        stripHtml(info?.extmetadata?.ImageDescription?.value) ||
        'Public-domain HD video clip from Wikimedia Commons.';

      if (!isTextFamilySafe(title) || !isTextFamilySafe(description)) continue;

      videos.push({
        pageId: page.pageid ?? Math.floor(Math.random() * 1_000_000),
        title,
        description,
        videoUrl,
        thumbUrl: info?.thumburl?.replace(/^http:\/\//i, 'https://') || '',
        mime: mime || 'video/webm',
        width: info?.width ?? 1280,
        height: info?.height ?? 720,
        durationSeconds: info?.duration,
        durationLabel: formatDuration(info?.duration),
        pageUrl:
          info?.descriptionurl?.replace(/^http:\/\//i, 'https://') ||
          `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title || '')}`,
      });
    }

    if (videos.length > 0) {
      setCached(cacheKey, videos, WIKI_TTL);
    }
    return { videos };
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return { videos: [] };
    return { videos: [], error: 'Unable to reach Wikimedia Commons right now.' };
  }
}
