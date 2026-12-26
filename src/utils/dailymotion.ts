import type { DailymotionVideo } from '../types';
import { getCached, setCached } from './cache';
import { isTextFamilySafe } from './safeFilter';
import { cleanRequestedTitle, isUnwantedCartoonResult, scoreTitleMatch } from './titleMatch';

const DM_API_BASE = 'https://api.dailymotion.com/videos';
const DM_CACHE_TTL = 15 * 60 * 1000;

export type DailymotionCategoryFilter =
  | 'all'
  | 'drama'
  | 'movie'
  | 'turkish'
  | 'cartoon';

export const DAILYMOTION_FILTER_PRESETS: {
  id: DailymotionCategoryFilter;
  label: string;
  query: string;
}[] = [
  { id: 'all', label: 'All Full-Length', query: 'pakistani drama full episode' },
  { id: 'drama', label: 'Pakistani Dramas', query: 'pakistani drama full episode urdu' },
  { id: 'movie', label: 'Full Movies', query: 'bollywood punjabi full movie' },
  { id: 'turkish', label: 'Turkish Dramas', query: 'turkish drama urdu dubbed full episode' },
  { id: 'cartoon', label: 'Full Cartoons', query: 'kids cartoon full episode' },
];

interface DailymotionApiItem {
  id?: string;
  title?: string;
  thumbnail_720_url?: string;
  duration?: number;
  explicit?: boolean;
  'owner.screenname'?: string;
}

interface DailymotionApiResponse {
  list?: DailymotionApiItem[];
  error?: { message?: string };
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

export function buildDailymotionEmbedUrl(videoId: string): string {
  return `https://www.dailymotion.com/embed/video/${encodeURIComponent(
    videoId
  )}?autoplay=1&ui-highlight=e50914&sharing-enable=false`;
}

export function buildDailymotionWatchUrl(videoId: string): string {
  return `https://www.dailymotion.com/video/${encodeURIComponent(videoId)}`;
}

/**
 * Searches the keyless Dailymotion public API for full-length (>20 min) family-safe videos.
 * Enforces longer_than=20 (minutes in Dailymotion v1 API), family_filter=true, and client-side safe checks.
 */
export async function searchDailymotionLongVideos(
  query: string,
  signal?: AbortSignal,
  limit = 15,
  options?: { expectedTitle?: string }
): Promise<{ videos: DailymotionVideo[]; error?: string }> {
  const cleaned = query.trim();
  if (!cleaned) {
    return { videos: [] };
  }
  if (!isTextFamilySafe(cleaned)) {
    return {
      videos: [],
      error: 'Blocked by the strict Family-Friendly Safe Filter.',
    };
  }

  const expectedTitle = options?.expectedTitle
    ? cleanRequestedTitle(options.expectedTitle)
    : '';
  const cacheKey = `dm:v2:${limit}:${expectedTitle.toLowerCase() || 'preset'}:${cleaned.toLowerCase()}`;
  const cached = getCached<DailymotionVideo[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { videos: cached };
  }

  const params = new URLSearchParams({
    search: cleaned,
    fields: 'id,title,thumbnail_720_url,duration,explicit,owner.screenname',
    longer_than: '20',
    family_filter: 'true',
    limit: String(limit),
  });

  try {
    const res = await fetch(`${DM_API_BASE}?${params.toString()}`, { signal });
    if (!res.ok) {
      return {
        videos: [],
        error: `Dailymotion API returned status ${res.status}.`,
      };
    }

    const data = (await res.json()) as DailymotionApiResponse;
    if (data.error) {
      return {
        videos: [],
        error: data.error.message || 'Dailymotion search returned an error.',
      };
    }

    const rawList = Array.isArray(data.list) ? data.list : [];
    const scored = new Map<string, { video: DailymotionVideo; score: number }>();

    for (const item of rawList) {
      const id = item.id?.trim();
      const title = item.title?.trim() ?? '';
      const owner = item['owner.screenname']?.trim() || 'Dailymotion';
      const durationSeconds = Number(item.duration ?? 0);

      if (
        !id ||
        !/^[a-zA-Z0-9]+$/.test(id) ||
        !title ||
        item.explicit === true ||
        durationSeconds < 1200 ||
        !isTextFamilySafe(title) ||
        !isTextFamilySafe(owner)
      ) {
        continue;
      }

      let matchScore = 100;
      if (expectedTitle) {
        if (isUnwantedCartoonResult(expectedTitle, title)) continue;
        const match = scoreTitleMatch(expectedTitle, title);
        if (!match.matched) continue;
        matchScore = match.score;
      }

      if (!scored.has(id)) {
        scored.set(id, {
          score: matchScore,
          video: {
            id,
            title,
            thumbnailUrl: item.thumbnail_720_url || '',
            durationSeconds,
            durationLabel: formatDurationSeconds(durationSeconds),
            ownerName: owner,
            embedUrl: buildDailymotionEmbedUrl(id),
            watchUrl: buildDailymotionWatchUrl(id),
          },
        });
      }
    }

    const videos = Array.from(scored.values())
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.video);
    if (videos.length > 0) {
      setCached(cacheKey, videos, DM_CACHE_TTL);
    }
    return { videos };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      return { videos: [] };
    }
    return {
      videos: [],
      error: 'Could not reach Dailymotion public API right now.',
    };
  }
}
