import { DEFAULT_VIMEO_TOKEN } from '../constants';
import type { VimeoVideo } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { formatDurationSeconds } from './dailymotion';
import { isTextFamilySafe } from './safeFilter';
import { cleanRequestedTitle, scoreTitleMatch } from './titleMatch';

const VIMEO_API_BASE = 'https://api.vimeo.com/videos';
const VIMEO_CACHE_TTL = 15 * 60 * 1000;

export type VimeoCategoryFilter =
  | 'all'
  | 'documentary'
  | 'film'
  | 'animation'
  | 'nature';

export const VIMEO_FILTER_PRESETS: {
  id: VimeoCategoryFilter;
  label: string;
  query: string;
}[] = [
  { id: 'all', label: 'All HD Films', query: 'documentary short film' },
  { id: 'documentary', label: 'Documentaries', query: 'full documentary hd' },
  { id: 'film', label: 'Feature & Indie', query: 'award winning short film' },
  { id: 'animation', label: 'Animation', query: '3d animation family film' },
  { id: 'nature', label: 'Travel & Nature', query: '4k nature travel film' },
];

export function getEffectiveVimeoToken(customToken?: string): string {
  const fromPrefs = customToken?.trim();
  const fromEnv = (import.meta.env.VITE_VIMEO_TOKEN as string | undefined)?.trim();
  if (fromPrefs && fromPrefs !== DEFAULT_VIMEO_TOKEN) return fromPrefs;
  if (fromEnv) return fromEnv;
  return fromPrefs || DEFAULT_VIMEO_TOKEN;
}

export function hasEnvVimeoToken(): boolean {
  return Boolean((import.meta.env.VITE_VIMEO_TOKEN as string | undefined)?.trim());
}

export function buildVimeoEmbedUrl(videoId: string): string {
  return `https://player.vimeo.com/video/${encodeURIComponent(
    videoId
  )}?autoplay=1&title=0&byline=0&portrait=0`;
}

export function buildVimeoWatchUrl(videoId: string): string {
  return `https://vimeo.com/${encodeURIComponent(videoId)}`;
}

interface VimeoApiItem {
  uri?: string;
  name?: string;
  description?: string | null;
  duration?: number;
  width?: number;
  height?: number;
  link?: string;
  content_rating_class?: string;
  privacy?: { embed?: string };
  user?: { name?: string };
  pictures?: {
    sizes?: { width?: number; link?: string }[];
  };
}

interface VimeoApiResponse {
  data?: VimeoApiItem[];
  error?: string;
  developer_message?: string;
}

function extractVimeoId(uri?: string): string | null {
  if (!uri) return null;
  const match = uri.match(/\/videos\/(\d+)/);
  return match ? match[1] : null;
}

function getVimeoQualityLabel(width?: number, height?: number, title = ''): string {
  const w = Number(width || 0);
  const h = Number(height || 0);
  if (w >= 3840 || h >= 2160 || /\b(4k|uhd|2160p|ultra\s*hd)\b/i.test(title)) {
    return '4K UHD';
  }
  if (w >= 1920 || h >= 1080 || /\b(1080p|full\s*hd|fhd)\b/i.test(title)) {
    return '1080p FHD';
  }
  if (w >= 1280 || h >= 720) {
    return '720p HD';
  }
  return 'HD';
}

/**
 * Searches Vimeo API for family-safe HD films & documentaries.
 * Strictly enforces filter=content_rating&filter_content_rating=safe&per_page=15.
 * When prefer4K is true, adds 4K/UHD keywords and prioritizes 2160p/1080p videos first.
 */
export async function searchVimeoSafeVideos(
  query: string,
  token: string,
  signal?: AbortSignal,
  perPage = 15,
  prefer4K = false,
  expectedTitle?: string
): Promise<{ videos: VimeoVideo[]; error?: string }> {
  const cleanedToken = token.trim();
  const baseQuery = query.trim();

  if (!cleanedToken) {
    return { videos: [] };
  }
  if (!baseQuery || !isTextFamilySafe(baseQuery)) {
    return {
      videos: [],
      error: 'Blocked by the strict Family-Friendly Safe Filter.',
    };
  }

  const targetTitle = expectedTitle ? cleanRequestedTitle(expectedTitle) : '';
  const effectiveQuery =
    prefer4K && !/\b(4k|uhd|2160p|ultra\s*hd)\b/i.test(baseQuery)
      ? `${baseQuery} 4K UHD`
      : baseQuery;

  const cacheKey = `vimeo:v2:${hashKeyPart(cleanedToken)}:${perPage}:${prefer4K ? '4k' : 'hd'}:${targetTitle.toLowerCase() || 'preset'}:${effectiveQuery.toLowerCase()}`;
  const cached = getCached<VimeoVideo[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { videos: cached };
  }

  const params = new URLSearchParams({
    query: effectiveQuery,
    filter: 'content_rating',
    filter_content_rating: 'safe',
    per_page: String(perPage),
  });

  try {
    const res = await fetch(`${VIMEO_API_BASE}?${params.toString()}`, {
      signal,
      headers: {
        Authorization: `Bearer ${cleanedToken}`,
        Accept: 'application/vnd.vimeo.*+json;version=3.4',
      },
    });

    const data = (await res.json()) as VimeoApiResponse;

    if (!res.ok) {
      return {
        videos: [],
        error:
          data.error ||
          data.developer_message ||
          `Vimeo API returned status ${res.status}.`,
      };
    }

    const items = Array.isArray(data.data) ? data.data : [];
    const scored = new Map<string, { video: VimeoVideo; score: number }>();

    for (const item of items) {
      const id = extractVimeoId(item.uri);
      const title = item.name?.trim() ?? '';
      const description = item.description?.trim() ?? '';
      const ownerName = item.user?.name?.trim() || 'Vimeo Creator';
      const durationSeconds = Number(item.duration ?? 0);
      const width = Number(item.width ?? 0) || undefined;
      const height = Number(item.height ?? 0) || undefined;

      if (
        !id ||
        !title ||
        item.content_rating_class === 'unrated' ||
        item.privacy?.embed === 'private' ||
        !isTextFamilySafe(title) ||
        !isTextFamilySafe(description) ||
        !isTextFamilySafe(ownerName)
      ) {
        continue;
      }

      let matchScore = 100;
      if (targetTitle) {
        const match = scoreTitleMatch(targetTitle, title);
        if (!match.matched) continue;
        matchScore = match.score;
      }

      const sizes = item.pictures?.sizes ?? [];
      const preferredPic =
        sizes.find((s) => (s.width ?? 0) >= 640)?.link ||
        sizes[sizes.length - 1]?.link ||
        '';

      if (!scored.has(id)) {
        scored.set(id, {
          score: matchScore,
          video: {
            id,
            title,
            description: description || `Safe HD stream on Vimeo by ${ownerName}.`,
            thumbnailUrl: preferredPic,
            durationSeconds,
            durationLabel: formatDurationSeconds(durationSeconds),
            ownerName,
            embedUrl: buildVimeoEmbedUrl(id),
            watchUrl: item.link || buildVimeoWatchUrl(id),
            width,
            height,
            qualityLabel: getVimeoQualityLabel(width, height, title),
          },
        });
      }
    }

    const rank = (v: VimeoVideo) => {
      if (v.qualityLabel === '4K UHD') return 3;
      if (v.qualityLabel === '1080p FHD') return 2;
      if (v.qualityLabel === '720p HD') return 1;
      return 0;
    };
    const videos = Array.from(scored.values())
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (prefer4K) return rank(b.video) - rank(a.video) || (b.video.width ?? 0) - (a.video.width ?? 0);
        return 0;
      })
      .map((entry) => entry.video);

    if (videos.length > 0) {
      setCached(cacheKey, videos, VIMEO_CACHE_TTL);
    }
    return { videos };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      return { videos: [] };
    }
    return {
      videos: [],
      error: 'Could not reach Vimeo API. Check your access token and network connection.',
    };
  }
}

export async function verifyVimeoToken(
  token: string
): Promise<{ ok: boolean; message: string }> {
  const cleaned = token.trim();
  if (!cleaned) {
    return { ok: false, message: 'Enter a Vimeo API Bearer access token to verify.' };
  }
  const result = await searchVimeoSafeVideos('nature documentary', cleaned, undefined, 2);
  if (result.error) {
    return { ok: false, message: result.error };
  }
  return {
    ok: true,
    message: `Connected to Vimeo API (filter_content_rating=safe active). Found ${result.videos.length} HD safe matches.`,
  };
}
