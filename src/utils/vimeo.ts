import { DEFAULT_VIMEO_TOKEN } from '../constants';
import type { VimeoVideo } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { formatDurationSeconds } from './dailymotion';
import { isTextFamilySafe } from './safeFilter';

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
  if (fromPrefs) return fromPrefs;
  const fromEnv = (import.meta.env.VITE_VIMEO_TOKEN as string | undefined)?.trim();
  return fromEnv || DEFAULT_VIMEO_TOKEN;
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

/**
 * Searches Vimeo API for family-safe HD films & documentaries.
 * Strictly enforces filter=content_rating&filter_content_rating=safe&per_page=15.
 */
export async function searchVimeoSafeVideos(
  query: string,
  token: string,
  signal?: AbortSignal,
  perPage = 15
): Promise<{ videos: VimeoVideo[]; error?: string }> {
  const cleanedToken = token.trim();
  const cleanedQuery = query.trim();

  if (!cleanedToken) {
    return { videos: [] };
  }
  if (!cleanedQuery || !isTextFamilySafe(cleanedQuery)) {
    return {
      videos: [],
      error: 'Blocked by the strict Family-Friendly Safe Filter.',
    };
  }

  const cacheKey = `vimeo:${hashKeyPart(cleanedToken)}:${perPage}:${cleanedQuery.toLowerCase()}`;
  const cached = getCached<VimeoVideo[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { videos: cached };
  }

  const params = new URLSearchParams({
    query: cleanedQuery,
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
    const byId = new Map<string, VimeoVideo>();

    for (const item of items) {
      const id = extractVimeoId(item.uri);
      const title = item.name?.trim() ?? '';
      const description = item.description?.trim() ?? '';
      const ownerName = item.user?.name?.trim() || 'Vimeo Creator';
      const durationSeconds = Number(item.duration ?? 0);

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

      const sizes = item.pictures?.sizes ?? [];
      const preferredPic =
        sizes.find((s) => (s.width ?? 0) >= 640)?.link ||
        sizes[sizes.length - 1]?.link ||
        '';

      if (!byId.has(id)) {
        byId.set(id, {
          id,
          title,
          description: description || `Safe HD stream on Vimeo by ${ownerName}.`,
          thumbnailUrl: preferredPic,
          durationSeconds,
          durationLabel: formatDurationSeconds(durationSeconds),
          ownerName,
          embedUrl: buildVimeoEmbedUrl(id),
          watchUrl: item.link || buildVimeoWatchUrl(id),
        });
      }
    }

    const videos = Array.from(byId.values());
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
