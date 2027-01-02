import type { MediaItem, TraktItem } from '../types';
import {
  executeWithKeyRotation,
  parseApiKeyPool,
  reportMetadataSource,
} from './apiOrchestrator';
import { getCached, setCached } from './cache';
import { fetchWithTimeout } from './resilientFetch';
import {
  isGenuineRealVideo,
  isReleasedContent,
  isTextFamilySafe,
  sanitizeSearchQuery,
} from './safeFilter';
import { getTmdbKeyPool } from './tmdb';

const TRAKT_API_BASE = 'https://api.trakt.tv';
const TRAKT_CACHE_TTL = 15 * 60 * 1000; // 15 minutes
const BLOCKED_CERTIFICATIONS = new Set(['NC-17', 'NC17', 'X', 'XXX', 'R18', 'R-18', 'TV-MA']);
const ACCENT_TONES: ReadonlyArray<TraktItem['accentTone']> = [
  'crimson',
  'indigo',
  'amber',
  'teal',
  'emerald',
  'rose',
  'slate',
];

interface TraktIds {
  trakt?: number;
  slug?: string;
  imdb?: string | null;
  tmdb?: number | null;
}

interface TraktMediaRaw {
  title?: string;
  year?: number | null;
  ids?: TraktIds;
  tagline?: string | null;
  overview?: string | null;
  runtime?: number | null;
  rating?: number | null;
  votes?: number | null;
  genres?: string[];
  certification?: string | null;
  trailer?: string | null;
}

interface TraktTrendingEntry {
  watchers?: number;
  movie?: TraktMediaRaw;
  show?: TraktMediaRaw;
}

interface TraktSearchEntry {
  type?: string;
  score?: number;
  movie?: TraktMediaRaw;
  show?: TraktMediaRaw;
}

export function getTraktKeyPool(customKey?: string): string[] {
  return parseApiKeyPool(customKey, [
    import.meta.env.VITE_TRAKT_CLIENT_ID as string | undefined,
    import.meta.env.VITE_TRAKT_CLIENT_IDS as string | undefined,
    import.meta.env.VITE_TRAKT_CLIENT_ID_1 as string | undefined,
    import.meta.env.VITE_TRAKT_CLIENT_ID_2 as string | undefined,
  ]);
}

export function hasEnvTraktClientId(): boolean {
  return Boolean((import.meta.env.VITE_TRAKT_CLIENT_ID as string | undefined)?.trim());
}

export function getEffectiveTraktClientId(customKey?: string): string {
  const fromPrefs = customKey?.trim();
  if (fromPrefs) return fromPrefs;
  return getTraktKeyPool()[0] || '';
}

function buildHeaders(clientId: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'trakt-api-version': '2',
    'trakt-api-key': clientId,
  };
}

function isSafeTraktMedia(raw: TraktMediaRaw): boolean {
  if (!raw.title) return false;
  if (!isReleasedContent(undefined, raw.year)) return false;
  if (!isTextFamilySafe(raw.title) || !isTextFamilySafe(raw.overview || '')) return false;
  if (!isGenuineRealVideo({ title: raw.title, description: raw.overview })) return false;
  const cert = raw.certification?.trim().toUpperCase();
  if (cert && BLOCKED_CERTIFICATIONS.has(cert)) return false;
  return true;
}

function mapRawToTraktItem(
  raw: TraktMediaRaw,
  kind: 'movie' | 'show',
  watchers?: number,
  index = 0
): TraktItem | null {
  if (!isSafeTraktMedia(raw)) return null;
  const id = raw.ids?.trakt;
  if (!id || !raw.title) return null;

  const trailerRaw = raw.trailer?.trim();
  const trailerUrl =
    trailerRaw && /^https:\/\//i.test(trailerRaw) ? trailerRaw : undefined;

  return {
    id,
    kind,
    title: raw.title.trim(),
    year: typeof raw.year === 'number' ? raw.year : null,
    slug: raw.ids?.slug || String(id),
    imdbId: raw.ids?.imdb || undefined,
    tmdbId: typeof raw.ids?.tmdb === 'number' ? raw.ids.tmdb : undefined,
    rating: typeof raw.rating === 'number' ? Math.round(raw.rating * 10) / 10 : 0,
    votes: typeof raw.votes === 'number' ? raw.votes : 0,
    watchers: typeof watchers === 'number' ? watchers : undefined,
    overview: (raw.overview || 'Trending worldwide on Trakt.tv.').trim(),
    genres: Array.isArray(raw.genres) ? raw.genres.slice(0, 3) : [],
    runtime: typeof raw.runtime === 'number' ? raw.runtime : null,
    certification: raw.certification?.trim() || undefined,
    tagline: raw.tagline?.trim() || undefined,
    trailerUrl,
    accentTone: ACCENT_TONES[index % ACCENT_TONES.length],
  };
}

export function extractYouTubeIdFromTrailer(trailerUrl?: string): string | undefined {
  if (!trailerUrl) return undefined;
  try {
    const u = new URL(trailerUrl);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '').trim();
      return id || undefined;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v')?.trim();
      return v || undefined;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function fetchTraktTrendingMovies(
  customClientId?: string,
  limit = 24,
  signal?: AbortSignal
): Promise<TraktItem[]> {
  const pool = getTraktKeyPool(customClientId);
  if (pool.length === 0) return [];

  const cacheKey = `trakt:trending:movies:v2:${limit}`;
  const cached = getCached<TraktItem[]>(cacheKey);
  if (cached) {
    reportMetadataSource('Trakt', 1, pool.length);
    return cached;
  }

  const rotated = await executeWithKeyRotation<TraktItem[]>(
    'trakt',
    pool,
    signal,
    async (activeKey) => {
      const url = `${TRAKT_API_BASE}/movies/trending?extended=full&limit=${limit}`;
      const res = await fetchWithTimeout(
        url,
        { headers: buildHeaders(activeKey) },
        3500,
        signal
      );
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { ok: false, quotaOrAuthError: true, status: res.status };
      }
      if (!res.ok) return { ok: false, status: res.status };
      const data = (await res.json()) as TraktTrendingEntry[];
      if (!Array.isArray(data)) return { ok: true, value: [] };

      const items: TraktItem[] = [];
      data.forEach((entry, idx) => {
        if (!entry?.movie) return;
        const mapped = mapRawToTraktItem(entry.movie, 'movie', entry.watchers, idx);
        if (mapped) items.push(mapped);
      });
      return { ok: true, value: items };
    }
  );

  const items = rotated.value ?? [];
  if (items.length > 0) {
    setCached(cacheKey, items, TRAKT_CACHE_TTL);
    if (rotated.keyIndex) reportMetadataSource('Trakt', rotated.keyIndex, rotated.keyCount);
  }
  return items;
}

export async function fetchTraktTrendingShows(
  customClientId?: string,
  limit = 24,
  signal?: AbortSignal
): Promise<TraktItem[]> {
  const pool = getTraktKeyPool(customClientId);
  if (pool.length === 0) return [];

  const cacheKey = `trakt:trending:shows:v2:${limit}`;
  const cached = getCached<TraktItem[]>(cacheKey);
  if (cached) {
    reportMetadataSource('Trakt', 1, pool.length);
    return cached;
  }

  const rotated = await executeWithKeyRotation<TraktItem[]>(
    'trakt',
    pool,
    signal,
    async (activeKey) => {
      const url = `${TRAKT_API_BASE}/shows/trending?extended=full&limit=${limit}`;
      const res = await fetchWithTimeout(
        url,
        { headers: buildHeaders(activeKey) },
        3500,
        signal
      );
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { ok: false, quotaOrAuthError: true, status: res.status };
      }
      if (!res.ok) return { ok: false, status: res.status };
      const data = (await res.json()) as TraktTrendingEntry[];
      if (!Array.isArray(data)) return { ok: true, value: [] };

      const items: TraktItem[] = [];
      data.forEach((entry, idx) => {
        if (!entry?.show) return;
        const mapped = mapRawToTraktItem(entry.show, 'show', entry.watchers, idx);
        if (mapped) items.push(mapped);
      });
      return { ok: true, value: items };
    }
  );

  const items = rotated.value ?? [];
  if (items.length > 0) {
    setCached(cacheKey, items, TRAKT_CACHE_TTL);
    if (rotated.keyIndex) reportMetadataSource('Trakt', rotated.keyIndex, rotated.keyCount);
  }
  return items;
}

export async function searchTraktTitles(
  rawQuery: string,
  customClientId?: string,
  limit = 24,
  signal?: AbortSignal
): Promise<{ items: TraktItem[]; blockedReason?: string }> {
  const pool = getTraktKeyPool(customClientId);
  const { safe, reason, cleaned } = sanitizeSearchQuery(rawQuery);
  if (!safe) return { items: [], blockedReason: reason };
  if (pool.length === 0 || !cleaned) return { items: [] };

  const cacheKey = `trakt:search:v2:${cleaned.toLowerCase()}:${limit}`;
  const cached = getCached<TraktItem[]>(cacheKey);
  if (cached) {
    reportMetadataSource('Trakt', 1, pool.length);
    return { items: cached };
  }

  const rotated = await executeWithKeyRotation<TraktItem[]>(
    'trakt',
    pool,
    signal,
    async (activeKey) => {
      const url = `${TRAKT_API_BASE}/search/movie,show?query=${encodeURIComponent(cleaned)}&extended=full&limit=${limit}`;
      const res = await fetchWithTimeout(
        url,
        { headers: buildHeaders(activeKey) },
        3500,
        signal
      );
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { ok: false, quotaOrAuthError: true, status: res.status };
      }
      if (!res.ok) return { ok: false, status: res.status };
      const data = (await res.json()) as TraktSearchEntry[];
      if (!Array.isArray(data)) return { ok: true, value: [] };

      const items: TraktItem[] = [];
      data.forEach((entry, idx) => {
        if (entry.type === 'movie' && entry.movie) {
          const mapped = mapRawToTraktItem(entry.movie, 'movie', undefined, idx);
          if (mapped) items.push(mapped);
        } else if (entry.type === 'show' && entry.show) {
          const mapped = mapRawToTraktItem(entry.show, 'show', undefined, idx);
          if (mapped) items.push(mapped);
        }
      });
      return { ok: true, value: items };
    }
  );

  const items = rotated.value ?? [];
  if (items.length > 0) {
    setCached(cacheKey, items, TRAKT_CACHE_TTL);
    if (rotated.keyIndex) reportMetadataSource('Trakt', rotated.keyIndex, rotated.keyCount);
  }
  return { items };
}

/**
 * Optionally resolves a high-resolution poster image from TMDB using the Trakt tmdbId.
 * Rotates across all configured TMDB keys seamlessly.
 */
export async function resolveTraktPosterUrl(
  item: TraktItem,
  tmdbApiKey?: string,
  signal?: AbortSignal
): Promise<string | undefined> {
  const pool = getTmdbKeyPool(tmdbApiKey);
  if (pool.length === 0 || !item.tmdbId) return undefined;

  const cacheKey = `trakt:poster:${item.kind}:${item.tmdbId}`;
  const cached = getCached<string>(cacheKey);
  if (cached) return cached;

  const path = item.kind === 'movie' ? 'movie' : 'tv';
  const rotated = await executeWithKeyRotation<string | undefined>(
    'tmdb',
    pool,
    signal,
    async (activeKey) => {
      const res = await fetchWithTimeout(
        `https://api.themoviedb.org/3/${path}/${item.tmdbId}?api_key=${encodeURIComponent(activeKey)}`,
        {},
        3500,
        signal
      );
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { ok: false, quotaOrAuthError: true, status: res.status };
      }
      if (!res.ok) return { ok: false, status: res.status };
      const data = (await res.json()) as { poster_path?: string | null };
      const posterUrl = data.poster_path
        ? `https://image.tmdb.org/t/p/w342${data.poster_path}`
        : undefined;
      return { ok: true, value: posterUrl };
    }
  );

  if (rotated.value) {
    setCached(cacheKey, rotated.value, 24 * 60 * 60 * 1000);
  }
  return rotated.value;
}

export async function verifyTraktClientId(clientId: string): Promise<{ ok: boolean; message: string }> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    return { ok: false, message: 'Please enter a valid Trakt.tv Client ID.' };
  }
  try {
    const res = await fetch(`${TRAKT_API_BASE}/movies/trending?limit=1`, {
      headers: buildHeaders(trimmed),
    });
    if (res.ok) {
      return { ok: true, message: 'Trakt.tv API v2 verified! Trending movies & shows are live.' };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: 'Trakt.tv rejected this Client ID. Check your Trakt API app settings.' };
    }
    return { ok: false, message: `Trakt.tv returned status ${res.status}.` };
  } catch {
    return { ok: false, message: 'Unable to reach Trakt.tv right now. Please try again.' };
  }
}

/**
 * Maps a live Trakt trending movie or show into a standard MediaItem for instant playback.
 */
export function mapTraktItemToMediaItem(item: TraktItem): MediaItem {
  return {
    id: `trakt-${item.kind}-${item.id}`,
    tmdbId: item.tmdbId,
    mediaType: item.kind === 'show' ? 'tv' : 'movie',
    title: item.title,
    category: item.kind === 'show' ? 'series' : 'movie',
    year: item.year || new Date().getFullYear(),
    rating: item.rating ? Number(item.rating.toFixed(1)) : 8.0,
    duration: item.runtime ? `${item.runtime} min` : item.kind === 'show' ? 'Series' : 'Feature',
    genre: item.genres.slice(0, 2).join(' · ') || (item.kind === 'show' ? 'TV Show' : 'Movie'),
    language: 'English · Multi Sub',
    ageRating: 'PG-13',
    overview: item.overview || `Official ${item.title} trending on Trakt.tv.`,
    cast: [
      item.watchers ? `${item.watchers.toLocaleString()} watching now on Trakt` : 'Trakt Trending',
    ],
    accentTone: item.accentTone,
    isTrending: true,
    source: 'trakt',
  };
}

/**
 * Fetches Trakt.tv related movies or shows for the "Related Movies & Dramas" carousel.
 */
export async function fetchTraktRelatedTitles(params: {
  title: string;
  kind: 'movie' | 'show';
  customClientId?: string;
  limit?: number;
  signal?: AbortSignal;
}): Promise<TraktItem[]> {
  const pool = getTraktKeyPool(params.customClientId);
  const cleaned = params.title.trim();
  if (!cleaned || pool.length === 0) return [];
  const limit = params.limit ?? 10;

  const cacheKey = `trakt:related:v1:${params.kind}:${limit}:${cleaned.toLowerCase()}`;
  const cached = getCached<TraktItem[]>(cacheKey);
  if (cached) return cached;

  const { items: matches } = await searchTraktTitles(cleaned, params.customClientId, 3, params.signal);
  const firstMatch = matches.find((m) => m.kind === params.kind) ?? matches[0];
  if (!firstMatch?.slug || params.signal?.aborted) return [];

  const endpoint = firstMatch.kind === 'show' ? 'shows' : 'movies';
  const rotated = await executeWithKeyRotation<TraktItem[]>(
    'trakt',
    pool,
    params.signal,
    async (activeKey) => {
      const url = `${TRAKT_API_BASE}/${endpoint}/${encodeURIComponent(firstMatch.slug)}/related?extended=full&limit=${limit}`;
      const res = await fetchWithTimeout(
        url,
        { headers: buildHeaders(activeKey) },
        3500,
        params.signal
      );
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { ok: false, quotaOrAuthError: true, status: res.status };
      }
      if (!res.ok) return { ok: false, status: res.status };
      const rows = (await res.json()) as TraktMediaRaw[];
      if (!Array.isArray(rows)) return { ok: true, value: [] };
      const items: TraktItem[] = [];
      rows.forEach((raw, idx) => {
        const mapped = mapRawToTraktItem(raw, firstMatch.kind, undefined, idx);
        if (mapped) items.push(mapped);
      });
      return { ok: true, value: items };
    }
  );

  const items = rotated.value ?? [];
  if (items.length > 0 && !params.signal?.aborted) {
    setCached(cacheKey, items, 15 * 60 * 1000);
  }
  return items;
}


