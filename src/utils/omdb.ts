import { DEFAULT_OMDB_API_KEY } from '../constants';
import type { MediaItem } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { resilientApiFetch } from './resilientFetch';
import { isTextFamilySafe } from './safeFilter';
import { cleanRequestedTitle } from './titleMatch';

const OMDB_API_BASE = 'https://www.omdbapi.com/';
const OMDB_CACHE_TTL = 30 * 60 * 1000;

export interface OmdbDetails {
  imdbId: string;
  title: string;
  year: string;
  rated?: string;
  runtime?: string;
  genre?: string;
  director?: string;
  actors?: string;
  plot?: string;
  awards?: string;
  posterUrl?: string;
  imdbRating?: string;
  imdbVotes?: string;
  rottenTomatoes?: string;
  boxOffice?: string;
  type: 'movie' | 'series';
}

interface OmdbRawResponse {
  Response?: 'True' | 'False';
  Error?: string;
  imdbID?: string;
  Title?: string;
  Year?: string;
  Rated?: string;
  Runtime?: string;
  Genre?: string;
  Director?: string;
  Actors?: string;
  Plot?: string;
  Awards?: string;
  Poster?: string;
  imdbRating?: string;
  imdbVotes?: string;
  BoxOffice?: string;
  Type?: string;
  Ratings?: Array<{ Source?: string; Value?: string }>;
}

interface OmdbSearchRawResponse {
  Response?: 'True' | 'False';
  Search?: Array<{
    Title?: string;
    Year?: string;
    imdbID?: string;
    Type?: string;
    Poster?: string;
  }>;
}

function cleanField(val?: string): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed.toUpperCase() === 'N/A') return undefined;
  return trimmed;
}

export function getEffectiveOmdbApiKey(customKey?: string): string {
  const fromPrefs = customKey?.trim();
  const fromEnv = (import.meta.env.VITE_OMDB_API_KEY as string | undefined)?.trim();
  if (fromPrefs && fromPrefs !== DEFAULT_OMDB_API_KEY) return fromPrefs;
  if (fromEnv) return fromEnv;
  return fromPrefs || DEFAULT_OMDB_API_KEY;
}

export function hasEnvOmdbApiKey(): boolean {
  return Boolean((import.meta.env.VITE_OMDB_API_KEY as string | undefined)?.trim());
}

function parseOmdbDetails(data: OmdbRawResponse): OmdbDetails | null {
  if (data.Response !== 'True' || !data.Title) return null;
  if (!isTextFamilySafe(data.Title) || !isTextFamilySafe(data.Plot)) return null;

  const rtEntry = Array.isArray(data.Ratings)
    ? data.Ratings.find((r) => /rotten\s*tomatoes/i.test(r.Source || ''))
    : undefined;

  const posterRaw = cleanField(data.Poster);
  const posterUrl =
    posterRaw && posterRaw.startsWith('http') ? posterRaw.replace(/^http:\/\//i, 'https://') : undefined;

  return {
    imdbId: data.imdbID || '',
    title: data.Title,
    year: data.Year || '',
    rated: cleanField(data.Rated),
    runtime: cleanField(data.Runtime),
    genre: cleanField(data.Genre),
    director: cleanField(data.Director),
    actors: cleanField(data.Actors),
    plot: cleanField(data.Plot),
    awards: cleanField(data.Awards),
    posterUrl,
    imdbRating: cleanField(data.imdbRating),
    imdbVotes: cleanField(data.imdbVotes),
    rottenTomatoes: cleanField(rtEntry?.Value),
    boxOffice: cleanField(data.BoxOffice),
    type: data.Type === 'series' ? 'series' : 'movie',
  };
}

/**
 * Fetches official IMDb rating, Rotten Tomatoes score, Runtime, Box Office, Director,
 * Actors, and Awards from OMDb API (`?t={TITLE}&y={YEAR}&apikey=...`).
 * Retries once without year if a regional title's release year differs slightly.
 */
export async function fetchOmdbByTitle(
  rawTitle: string,
  year?: number | string,
  customApiKey?: string,
  signal?: AbortSignal
): Promise<OmdbDetails | null> {
  const cleanedTitle = cleanRequestedTitle(rawTitle);
  if (!cleanedTitle || !isTextFamilySafe(cleanedTitle)) return null;

  const apiKey = getEffectiveOmdbApiKey(customApiKey);
  const yearStr = year ? String(year).replace(/[^0-9]/g, '').slice(0, 4) : '';
  const cacheKey = `omdb:v1:${hashKeyPart(apiKey)}:${cleanedTitle.toLowerCase()}:${yearStr}`;
  const cached = getCached<OmdbDetails>(cacheKey);
  if (cached) return cached;

  const attempt = async (withYear: boolean): Promise<OmdbDetails | null> => {
    const params = new URLSearchParams({
      t: cleanedTitle,
      apikey: apiKey,
    });
    if (withYear && yearStr.length === 4) {
      params.set('y', yearStr);
    }
    const res = await resilientApiFetch(
      'omdb',
      `${OMDB_API_BASE}?${params.toString()}`,
      {},
      4000,
      signal
    );
    if (!res.ok) return null;
    const data = (await res.json()) as OmdbRawResponse;
    return parseOmdbDetails(data);
  };

  try {
    let details = await attempt(Boolean(yearStr));
    if (!details && yearStr) {
      details = await attempt(false);
    }
    if (details) {
      setCached(cacheKey, details, OMDB_CACHE_TTL);
    }
    return details;
  } catch {
    return null;
  }
}

/**
 * Fallback search on OMDb (`?s={QUERY}&apikey=...`) used when TMDB returns no hits.
 */
export async function searchOmdbFallback(
  rawQuery: string,
  customApiKey?: string,
  signal?: AbortSignal
): Promise<MediaItem[]> {
  const cleaned = cleanRequestedTitle(rawQuery);
  if (!cleaned || !isTextFamilySafe(cleaned)) return [];

  const apiKey = getEffectiveOmdbApiKey(customApiKey);
  const cacheKey = `omdb:s:v1:${hashKeyPart(apiKey)}:${cleaned.toLowerCase()}`;
  const cached = getCached<MediaItem[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  try {
    const params = new URLSearchParams({
      s: cleaned,
      apikey: apiKey,
    });
    const res = await resilientApiFetch(
      'omdb',
      `${OMDB_API_BASE}?${params.toString()}`,
      {},
      4000,
      signal
    );
    if (!res.ok) return [];
    const data = (await res.json()) as OmdbSearchRawResponse;
    if (data.Response !== 'True' || !Array.isArray(data.Search)) return [];

    const items: MediaItem[] = [];
    for (const row of data.Search.slice(0, 8)) {
      const title = row.Title?.trim();
      const imdbId = row.imdbID?.trim();
      if (!title || !imdbId || !isTextFamilySafe(title)) continue;
      if (row.Type === 'game') continue;

      const parsedYear = Number((row.Year || '').match(/\d{4}/)?.[0] || new Date().getFullYear());
      const posterRaw = cleanField(row.Poster);
      const posterUrl =
        posterRaw && posterRaw.startsWith('http')
          ? posterRaw.replace(/^http:\/\//i, 'https://')
          : undefined;

      items.push({
        id: `omdb-${imdbId}`,
        title,
        category: row.Type === 'series' ? 'series' : 'movie',
        year: parsedYear,
        rating: 7.5,
        duration: row.Type === 'series' ? 'Series' : 'Feature Film',
        genre: row.Type === 'series' ? 'TV Series (OMDb)' : 'Movie (OMDb)',
        language: 'Multi Language',
        ageRating: 'PG / Family',
        overview: `${title} (${parsedYear}) — metadata enriched from OMDb / IMDb.`,
        cast: [],
        posterUrl,
        backdropUrl: posterUrl,
        accentTone: 'amber',
        source: 'tmdb',
      });
    }

    if (items.length > 0) {
      setCached(cacheKey, items, OMDB_CACHE_TTL);
    }
    return items;
  } catch {
    return [];
  }
}

export async function verifyOmdbApiKey(
  customApiKey?: string
): Promise<{ ok: boolean; message: string }> {
  const key = getEffectiveOmdbApiKey(customApiKey);
  try {
    const params = new URLSearchParams({
      t: 'Inception',
      y: '2010',
      apikey: key,
    });
    const res = await resilientApiFetch(
      'omdb',
      `${OMDB_API_BASE}?${params.toString()}`,
      {},
      4000
    );
    if (!res.ok) {
      return { ok: false, message: `OMDb API returned status ${res.status}.` };
    }
    const data = (await res.json()) as OmdbRawResponse;
    if (data.Response !== 'True') {
      return { ok: false, message: data.Error || 'Invalid OMDb API key.' };
    }
    return {
      ok: true,
      message: `Connected to OMDb API (IMDb ★ ${data.imdbRating || 'N/A'}/10 verified for ${data.Title}).`,
    };
  } catch {
    return { ok: false, message: 'Could not reach OMDb API right now.' };
  }
}
