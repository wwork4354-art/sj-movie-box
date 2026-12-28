import type { JikanAnime } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { resilientApiFetch } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const JIKAN_BASE = 'https://api.jikan.moe/v4';
const JIKAN_CACHE_TTL = 30 * 60 * 1000;

interface RawJikanImageSet {
  image_url?: string | null;
  small_image_url?: string | null;
  large_image_url?: string | null;
}

interface RawJikanNamed {
  name?: string;
}

interface RawJikanItem {
  mal_id?: number;
  url?: string;
  title?: string;
  title_english?: string | null;
  type?: string | null;
  episodes?: number | null;
  status?: string | null;
  duration?: string | null;
  rating?: string | null;
  score?: number | null;
  synopsis?: string | null;
  year?: number | null;
  aired?: { prop?: { from?: { year?: number | null } } };
  images?: {
    jpg?: RawJikanImageSet;
    webp?: RawJikanImageSet;
  };
  genres?: RawJikanNamed[];
  demographics?: RawJikanNamed[];
  themes?: RawJikanNamed[];
  studios?: RawJikanNamed[];
  trailer?: {
    youtube_id?: string | null;
  } | null;
}

export type JikanPresetId =
  | 'top'
  | 'kids'
  | 'movies'
  | 'popular'
  | 'airing'
  | 'adventure'
  | 'comedy';

export interface JikanPreset {
  id: JikanPresetId;
  label: string;
  endpoint: string;
}

export const JIKAN_PRESETS: JikanPreset[] = [
  { id: 'top', label: 'Top Anime', endpoint: '/top/anime?sfw=true&limit=24' },
  {
    id: 'kids',
    label: 'Kids & Family',
    endpoint: '/anime?genres=15&sfw=true&order_by=score&sort=desc&limit=24',
  },
  {
    id: 'movies',
    label: 'Animated Movies',
    endpoint: '/top/anime?type=movie&sfw=true&limit=24',
  },
  {
    id: 'popular',
    label: 'Popular Series',
    endpoint: '/top/anime?type=tv&filter=bypopularity&sfw=true&limit=24',
  },
  {
    id: 'airing',
    label: 'Airing Now',
    endpoint: '/top/anime?filter=airing&sfw=true&limit=24',
  },
  {
    id: 'adventure',
    label: 'Fantasy & Adventure',
    endpoint: '/anime?genres=2,10&sfw=true&order_by=score&sort=desc&limit=24',
  },
  {
    id: 'comedy',
    label: 'Comedy',
    endpoint: '/anime?genres=4&sfw=true&order_by=score&sort=desc&limit=24',
  },
];

function isRatingFamilySafe(rating?: string | null): boolean {
  if (!rating) return true;
  const normalized = rating.trim().toLowerCase();
  if (normalized.startsWith('rx') || normalized.startsWith('r+')) return false;
  if (normalized.includes('hentai') || normalized.includes('mild nudity')) return false;
  return true;
}

function mapJikanAnime(raw: RawJikanItem): JikanAnime | null {
  const malId = typeof raw.mal_id === 'number' ? raw.mal_id : 0;
  const title = raw.title_english?.trim() || raw.title?.trim() || '';
  if (!malId || !title) return null;
  if (!isRatingFamilySafe(raw.rating)) return null;

  const synopsis = (raw.synopsis || '')
    .replace(/\[Written by MAL Rewrite\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!isTextFamilySafe(title) || !isTextFamilySafe(raw.title || '') || !isTextFamilySafe(synopsis)) {
    return null;
  }

  const posterUrl =
    raw.images?.webp?.large_image_url ||
    raw.images?.jpg?.large_image_url ||
    raw.images?.webp?.image_url ||
    raw.images?.jpg?.image_url ||
    undefined;

  const largePosterUrl =
    raw.images?.webp?.large_image_url ||
    raw.images?.jpg?.large_image_url ||
    posterUrl;

  const year =
    (typeof raw.year === 'number' ? raw.year : null) ??
    (typeof raw.aired?.prop?.from?.year === 'number' ? raw.aired.prop.from.year : null);

  const genres = Array.isArray(raw.genres)
    ? raw.genres.map((g) => g.name?.trim()).filter((x): x is string => Boolean(x))
    : [];
  const studios = Array.isArray(raw.studios)
    ? raw.studios.map((s) => s.name?.trim()).filter((x): x is string => Boolean(x))
    : [];

  return {
    malId,
    title,
    englishTitle: raw.title_english?.trim() || undefined,
    type: raw.type?.trim() || 'TV',
    episodes: typeof raw.episodes === 'number' && raw.episodes > 0 ? raw.episodes : null,
    score: typeof raw.score === 'number' && raw.score > 0 ? raw.score : null,
    year,
    status: raw.status?.trim() || 'Finished',
    duration: raw.duration?.trim() || undefined,
    ratingLabel: raw.rating?.trim() || undefined,
    synopsis: synopsis || 'Family-safe animated series & anime metadata powered by Jikan.',
    posterUrl: posterUrl ? posterUrl.replace(/^http:\/\//i, 'https://') : undefined,
    largePosterUrl: largePosterUrl ? largePosterUrl.replace(/^http:\/\//i, 'https://') : undefined,
    genres,
    studios,
    trailerYoutubeId: raw.trailer?.youtube_id?.trim() || undefined,
    url: raw.url?.replace(/^http:\/\//i, 'https://') || `https://myanimelist.net/anime/${malId}`,
  };
}

function dedupeAnime(items: JikanAnime[]): JikanAnime[] {
  const map = new Map<number, JikanAnime>();
  for (const item of items) {
    if (!map.has(item.malId)) {
      map.set(item.malId, item);
    }
  }
  return Array.from(map.values());
}

/**
 * Fetches top/popular SFW anime & cartoons from Jikan API v4 (no API key required).
 * Uses 4000ms timeout, cooldown failover, and 30-minute caching.
 */
export async function fetchJikanPreset(
  presetId: JikanPresetId = 'top',
  signal?: AbortSignal
): Promise<{ items: JikanAnime[]; error?: string }> {
  const preset = JIKAN_PRESETS.find((p) => p.id === presetId) ?? JIKAN_PRESETS[0];
  const cacheKey = `jikan:preset:v1:${preset.id}`;
  const cached = getCached<JikanAnime[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { items: cached };
  }

  try {
    const res = await resilientApiFetch(
      'jikan',
      `${JIKAN_BASE}${preset.endpoint}`,
      {},
      4000,
      signal
    );
    if (!res.ok) {
      return { items: [] };
    }
    const json = (await res.json()) as { data?: RawJikanItem[] };
    const rawList = Array.isArray(json.data) ? json.data : [];
    const items = dedupeAnime(
      rawList
        .map(mapJikanAnime)
        .filter((x): x is JikanAnime => x !== null && Boolean(x.posterUrl))
    );

    if (items.length > 0) {
      setCached(cacheKey, items, JIKAN_CACHE_TTL);
    }
    return { items };
  } catch {
    return { items: [] };
  }
}

/**
 * Searches Jikan API v4 with mandatory `sfw=true` so only family-safe anime & cartoons appear.
 */
export async function searchJikanAnime(
  rawQuery: string,
  signal?: AbortSignal,
  limit = 24
): Promise<{ items: JikanAnime[]; error?: string; blockedReason?: string }> {
  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      items: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  if (!check.cleaned) {
    return fetchJikanPreset('top', signal);
  }

  const cacheKey = `jikan:search:v1:${hashKeyPart(check.cleaned.toLowerCase())}:${limit}`;
  const cached = getCached<JikanAnime[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { items: cached };
  }

  try {
    const url = `${JIKAN_BASE}/anime?q=${encodeURIComponent(
      check.cleaned
    )}&sfw=true&limit=${limit}`;
    const res = await resilientApiFetch('jikan', url, {}, 4000, signal);
    if (!res.ok) {
      return { items: [] };
    }
    const json = (await res.json()) as { data?: RawJikanItem[] };
    const rawList = Array.isArray(json.data) ? json.data : [];
    const items = dedupeAnime(
      rawList.map(mapJikanAnime).filter((x): x is JikanAnime => x !== null)
    );

    if (items.length > 0) {
      setCached(cacheKey, items, JIKAN_CACHE_TTL);
    }
    return { items };
  } catch {
    return { items: [] };
  }
}
