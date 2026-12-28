import type { TraktItem } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { resilientApiFetch } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const TRAKT_API_BASE = 'https://api.trakt.tv';
const TRAKT_CACHE_TTL = 30 * 60 * 1000; // 30 minutes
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

export function hasEnvTraktClientId(): boolean {
  return Boolean((import.meta.env.VITE_TRAKT_CLIENT_ID as string | undefined)?.trim());
}

export function getEffectiveTraktClientId(customKey?: string): string {
  const fromPrefs = customKey?.trim();
  const fromEnv = (import.meta.env.VITE_TRAKT_CLIENT_ID as string | undefined)?.trim();
  return fromPrefs || fromEnv || '';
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
  if (!isTextFamilySafe(raw.title) || !isTextFamilySafe(raw.overview || '')) return false;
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
  const clientId = getEffectiveTraktClientId(customClientId);
  if (!clientId) return [];

  const cacheKey = `trakt:trending:movies:${limit}:${hashKeyPart(clientId)}`;
  const cached = getCached<TraktItem[]>(cacheKey);
  if (cached) return cached;

  try {
    const url = `${TRAKT_API_BASE}/movies/trending?extended=full&limit=${limit}`;
    const res = await resilientApiFetch(
      'trakt',
      url,
      { headers: buildHeaders(clientId) },
      4000,
      signal
    );
    if (!res.ok) return [];
    const data = (await res.json()) as TraktTrendingEntry[];
    if (!Array.isArray(data)) return [];

    const items: TraktItem[] = [];
    data.forEach((entry, idx) => {
      if (!entry?.movie) return;
      const mapped = mapRawToTraktItem(entry.movie, 'movie', entry.watchers, idx);
      if (mapped) items.push(mapped);
    });

    if (items.length > 0) {
      setCached(cacheKey, items, TRAKT_CACHE_TTL);
    }
    return items;
  } catch {
    return [];
  }
}

export async function fetchTraktTrendingShows(
  customClientId?: string,
  limit = 24,
  signal?: AbortSignal
): Promise<TraktItem[]> {
  const clientId = getEffectiveTraktClientId(customClientId);
  if (!clientId) return [];

  const cacheKey = `trakt:trending:shows:${limit}:${hashKeyPart(clientId)}`;
  const cached = getCached<TraktItem[]>(cacheKey);
  if (cached) return cached;

  try {
    const url = `${TRAKT_API_BASE}/shows/trending?extended=full&limit=${limit}`;
    const res = await resilientApiFetch(
      'trakt',
      url,
      { headers: buildHeaders(clientId) },
      4000,
      signal
    );
    if (!res.ok) return [];
    const data = (await res.json()) as TraktTrendingEntry[];
    if (!Array.isArray(data)) return [];

    const items: TraktItem[] = [];
    data.forEach((entry, idx) => {
      if (!entry?.show) return;
      const mapped = mapRawToTraktItem(entry.show, 'show', entry.watchers, idx);
      if (mapped) items.push(mapped);
    });

    if (items.length > 0) {
      setCached(cacheKey, items, TRAKT_CACHE_TTL);
    }
    return items;
  } catch {
    return [];
  }
}

export async function searchTraktTitles(
  rawQuery: string,
  customClientId?: string,
  limit = 24,
  signal?: AbortSignal
): Promise<{ items: TraktItem[]; blockedReason?: string }> {
  const clientId = getEffectiveTraktClientId(customClientId);
  const { safe, reason, cleaned } = sanitizeSearchQuery(rawQuery);
  if (!safe) return { items: [], blockedReason: reason };
  if (!clientId || !cleaned) return { items: [] };

  const cacheKey = `trakt:search:${cleaned.toLowerCase()}:${limit}:${hashKeyPart(clientId)}`;
  const cached = getCached<TraktItem[]>(cacheKey);
  if (cached) return { items: cached };

  try {
    const url = `${TRAKT_API_BASE}/search/movie,show?query=${encodeURIComponent(cleaned)}&extended=full&limit=${limit}`;
    const res = await resilientApiFetch(
      'trakt',
      url,
      { headers: buildHeaders(clientId) },
      4000,
      signal
    );
    if (!res.ok) return { items: [] };
    const data = (await res.json()) as TraktSearchEntry[];
    if (!Array.isArray(data)) return { items: [] };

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

    if (items.length > 0) {
      setCached(cacheKey, items, TRAKT_CACHE_TTL);
    }
    return { items };
  } catch {
    return { items: [] };
  }
}

/**
 * Optionally resolves a high-resolution poster image from TMDB using the Trakt tmdbId.
 * Falls back gracefully to undefined when TMDB key isn't configured.
 */
export async function resolveTraktPosterUrl(
  item: TraktItem,
  tmdbApiKey?: string,
  signal?: AbortSignal
): Promise<string | undefined> {
  const key = (tmdbApiKey?.trim() || (import.meta.env.VITE_TMDB_API_KEY as string | undefined)?.trim()) || '';
  if (!key || !item.tmdbId) return undefined;

  const cacheKey = `trakt:poster:${item.kind}:${item.tmdbId}`;
  const cached = getCached<string>(cacheKey);
  if (cached) return cached;

  try {
    const path = item.kind === 'movie' ? 'movie' : 'tv';
    const res = await resilientApiFetch(
      'tmdb',
      `https://api.themoviedb.org/3/${path}/${item.tmdbId}?api_key=${encodeURIComponent(key)}`,
      {},
      3500,
      signal
    );
    if (!res.ok) return undefined;
    const data = (await res.json()) as { poster_path?: string | null };
    if (!data.poster_path) return undefined;
    const url = `https://image.tmdb.org/t/p/w500${data.poster_path}`;
    setCached(cacheKey, url, 24 * 60 * 60 * 1000);
    return url;
  } catch {
    return undefined;
  }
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
