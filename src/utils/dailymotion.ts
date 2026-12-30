import type { DailymotionVideo } from '../types';
import { getCached, setCached } from './cache';
import { fetchWithTimeout } from './resilientFetch';
import { isGenuineRealVideo, isTextFamilySafe } from './safeFilter';
import { cleanRequestedTitle, isUnwantedCartoonResult, scoreTitleMatch } from './titleMatch';

const DM_API_BASE = 'https://api.dailymotion.com/videos';
const DM_CACHE_TTL = 30 * 60 * 1000;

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
  thumbnail_480_url?: string;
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
 * Searches the keyless Dailymotion public API for full-length family-safe videos.
 * Supports `minDurationSeconds` (e.g., 3600 for 60+ minute full movies, 1200 default for episodes),
 * enforces `family_filter=true`, and prioritizes 60+ min full movies first.
 */
export async function searchDailymotionLongVideos(
  query: string,
  signal?: AbortSignal,
  limit = 15,
  options?: { expectedTitle?: string; minDurationSeconds?: number }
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

  const minDurationSeconds = Math.max(0, options?.minDurationSeconds ?? 1200);
  const expectedTitle = options?.expectedTitle
    ? cleanRequestedTitle(options.expectedTitle)
    : '';
  const cacheKey = `dm:v5:${limit}:${minDurationSeconds}:${expectedTitle.toLowerCase() || 'direct'}:${cleaned.toLowerCase()}`;
  const cached = getCached<DailymotionVideo[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { videos: cached };
  }

  const params = new URLSearchParams({
    search: cleaned,
    fields: 'id,title,duration,thumbnail_480_url,thumbnail_720_url,explicit,owner.screenname',
    family_filter: 'true',
    limit: String(limit),
  });
  if (minDurationSeconds > 0) {
    const longerThanMinutes =
      minDurationSeconds >= 3600
        ? '59'
        : String(Math.max(1, Math.floor(minDurationSeconds / 60)));
    params.set('longer_than', longerThanMinutes);
  }

  try {
    const res = await fetchWithTimeout(`${DM_API_BASE}?${params.toString()}`, {}, 4000, signal);
    if (!res.ok) {
      return { videos: [] };
    }

    const data = (await res.json()) as DailymotionApiResponse;
    if (data.error) {
      return { videos: [] };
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
        durationSeconds < minDurationSeconds ||
        !isTextFamilySafe(title) ||
        !isTextFamilySafe(owner) ||
        !isGenuineRealVideo({ title, channelTitle: owner })
      ) {
        continue;
      }

      // Block all trailers, teasers, shorts, and clips under 45 minutes for full-length mode
      const TRAILER_OR_SHORT_REGEX =
        /\b(official\s*trailer|teaser|concept\s*trailer|trailer|promo|short\s*clip|clips?|preview|scene|scenes|status|shorts?|#shorts?|tribute|reaction|review|explained)\b/i;
      if (minDurationSeconds >= 2700 && TRAILER_OR_SHORT_REGEX.test(title)) {
        continue;
      }
      if (minDurationSeconds >= 2700 && durationSeconds < 2700) {
        continue;
      }
      if (minDurationSeconds >= 3600 && durationSeconds < 3600) {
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
            thumbnailUrl: item.thumbnail_720_url || item.thumbnail_480_url || '',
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
      .sort((a, b) => {
        const aFull = a.video.durationSeconds >= 3600 ? 1 : 0;
        const bFull = b.video.durationSeconds >= 3600 ? 1 : 0;
        if (bFull !== aFull) return bFull - aFull;
        if (b.score !== a.score) return b.score - a.score;
        return b.video.durationSeconds - a.video.durationSeconds;
      })
      .map((entry) => entry.video);
    if (videos.length > 0) {
      setCached(cacheKey, videos, DM_CACHE_TTL);
    }
    return { videos };
  } catch {
    return { videos: [] };
  }
}

/**
 * Searches Dailymotion specifically for full-length movies (duration >= 3600s / 60+ minutes)
 * using `limit=10` and `thumbnail_480_url` so users stay inside SJ Movie Box when YouTube
 * restricts third-party embedding or has no 80+ minute official movie upload.
 */
export async function searchDailymotionFullMovies(
  title: string,
  signal?: AbortSignal,
  year?: number | null
): Promise<{ videos: DailymotionVideo[]; error?: string }> {
  const cleanedTitle = cleanRequestedTitle(title);
  if (!cleanedTitle) {
    return { videos: [] };
  }
  const yearToken =
    typeof year === 'number' && year >= 1920 && year <= new Date().getFullYear()
      ? ` ${year}`
      : '';
  return searchDailymotionLongVideos(`${cleanedTitle}${yearToken} official full movie`, signal, 10, {
    expectedTitle: cleanedTitle,
    minDurationSeconds: 3600,
  });
}

/**
 * Direct keyless Dailymotion search (`limit=10`), honoring optional `minDurationSeconds`
 * (e.g. 2400s for 40+ min movies & dramas) and anti-fake title filtering.
 */
export async function searchDailymotionDirect(
  query: string,
  signal?: AbortSignal,
  limit = 10,
  options?: { expectedTitle?: string; minDurationSeconds?: number }
): Promise<{ videos: DailymotionVideo[]; error?: string }> {
  return searchDailymotionLongVideos(query, signal, limit, {
    expectedTitle: options?.expectedTitle,
    minDurationSeconds: options?.minDurationSeconds ?? 0,
  });
}
