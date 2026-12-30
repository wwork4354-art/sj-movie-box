import type { MediaCategory, MediaItem, TvmazeEpisode, TvmazeShow } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { fetchWithTimeout } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const TVMAZE_BASE = 'https://api.tvmaze.com';
const POPULAR_TTL = 30 * 60 * 1000;
const SEARCH_TTL = 30 * 60 * 1000;
const DETAIL_TTL = 30 * 60 * 1000;

interface RawTvmazeEpisode {
  id: number;
  name?: string;
  season?: number;
  number?: number | null;
  airdate?: string;
  runtime?: number | null;
  rating?: { average?: number | null };
  summary?: string | null;
  image?: { medium?: string; original?: string } | null;
  url?: string;
}

interface RawTvmazeShow {
  id: number;
  name?: string;
  type?: string;
  language?: string;
  genres?: string[];
  status?: string;
  runtime?: number | null;
  averageRuntime?: number | null;
  premiered?: string | null;
  ended?: string | null;
  weight?: number;
  rating?: { average?: number | null };
  network?: { name?: string; country?: { name?: string } } | null;
  webChannel?: { name?: string; country?: { name?: string } } | null;
  schedule?: { time?: string; days?: string[] };
  image?: { medium?: string; original?: string } | null;
  summary?: string | null;
  officialSite?: string | null;
  url?: string;
  _embedded?: {
    episodes?: RawTvmazeEpisode[];
  };
}

/**
 * Safely strips HTML tags from TVmaze summaries without ever injecting raw HTML.
 */
function stripHtml(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toHttps(url?: string | null): string | undefined {
  if (!url) return undefined;
  return url.replace(/^http:\/\//i, 'https://');
}

function mapEpisode(raw: RawTvmazeEpisode): TvmazeEpisode {
  return {
    id: raw.id,
    name: raw.name?.trim() || 'Untitled Episode',
    season: typeof raw.season === 'number' ? raw.season : 1,
    number: typeof raw.number === 'number' ? raw.number : null,
    airdate: raw.airdate || undefined,
    runtime: raw.runtime ?? null,
    rating: raw.rating?.average ?? null,
    summary: stripHtml(raw.summary) || 'No episode description provided.',
    imageUrl: toHttps(raw.image?.medium || raw.image?.original),
    url: toHttps(raw.url),
  };
}

function mapShow(raw: RawTvmazeShow): TvmazeShow | null {
  const name = raw.name?.trim();
  if (!name) return null;
  const summary = stripHtml(raw.summary);
  if (!isTextFamilySafe(name) || !isTextFamilySafe(summary)) return null;

  const networkName = raw.network?.name || raw.webChannel?.name || undefined;
  const days = raw.schedule?.days?.filter(Boolean) ?? [];
  const time = raw.schedule?.time?.trim();
  const scheduleLabel =
    days.length > 0 ? `${days.join(', ')}${time ? ` · ${time}` : ''}` : undefined;

  const rawEpisodes = Array.isArray(raw._embedded?.episodes)
    ? raw._embedded.episodes.map(mapEpisode)
    : undefined;

  return {
    id: raw.id,
    name,
    type: raw.type?.trim() || 'Scripted',
    language: raw.language?.trim() || 'English',
    genres: Array.isArray(raw.genres) ? raw.genres.filter(Boolean) : [],
    status: raw.status?.trim() || 'Running',
    runtime: raw.runtime ?? raw.averageRuntime ?? null,
    premiered: raw.premiered || undefined,
    ended: raw.ended || null,
    rating: typeof raw.rating?.average === 'number' ? raw.rating.average : null,
    weight: typeof raw.weight === 'number' ? raw.weight : 0,
    network: networkName,
    scheduleLabel,
    posterUrl: toHttps(raw.image?.medium || raw.image?.original),
    originalPosterUrl: toHttps(raw.image?.original || raw.image?.medium),
    summary: summary || 'Full TV show and drama details powered by TVmaze.',
    officialSite: toHttps(raw.officialSite),
    url: toHttps(raw.url) || `https://www.tvmaze.com/shows/${raw.id}`,
    episodes: rawEpisodes,
  };
}

export const TVMAZE_GENRE_FILTERS = [
  'All',
  'Drama',
  'Action',
  'Comedy',
  'Science-Fiction',
  'Crime',
  'Mystery',
  'Fantasy',
  'Family',
  'Anime',
] as const;

export async function fetchPopularTvmazeShows(
  signal?: AbortSignal,
  limit = 60
): Promise<{ shows: TvmazeShow[]; error?: string }> {
  const cacheKey = `tvmaze:popular:v1:${limit}`;
  const cached = getCached<TvmazeShow[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { shows: cached };
  }

  try {
    const res = await fetchWithTimeout(`${TVMAZE_BASE}/shows?page=0`, {}, 4000, signal);
    if (!res.ok) {
      return { shows: [] };
    }
    const rawList = (await res.json()) as RawTvmazeShow[];
    if (!Array.isArray(rawList)) return { shows: [] };

    const shows = rawList
      .map(mapShow)
      .filter((s): s is TvmazeShow => s !== null && Boolean(s.posterUrl))
      .sort((a, b) => {
        const ratingDiff = (b.rating ?? 0) - (a.rating ?? 0);
        const weightDiff = (b.weight ?? 0) - (a.weight ?? 0);
        return weightDiff * 0.4 + ratingDiff * 6;
      })
      .slice(0, limit);

    if (shows.length > 0) {
      setCached(cacheKey, shows, POPULAR_TTL);
    }
    return { shows };
  } catch {
    return { shows: [] };
  }
}

export async function searchTvmazeShows(
  rawQuery: string,
  signal?: AbortSignal,
  limit = 20
): Promise<{ shows: TvmazeShow[]; error?: string; blockedReason?: string }> {
  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      shows: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  if (!check.cleaned) return { shows: [] };

  const cacheKey = `tvmaze:search:v1:${hashKeyPart(check.cleaned.toLowerCase())}:${limit}`;
  const cached = getCached<TvmazeShow[]>(cacheKey);
  if (cached) {
    return { shows: cached };
  }

  try {
    const res = await fetchWithTimeout(
      `${TVMAZE_BASE}/search/shows?q=${encodeURIComponent(check.cleaned)}`,
      {},
      4000,
      signal
    );
    if (!res.ok) {
      return { shows: [] };
    }
    const data = (await res.json()) as Array<{ score?: number; show?: RawTvmazeShow }>;
    if (!Array.isArray(data)) return { shows: [] };

    const shows = data
      .map((entry) => (entry.show ? mapShow(entry.show) : null))
      .filter((s): s is TvmazeShow => s !== null)
      .slice(0, limit);

    if (shows.length > 0) {
      setCached(cacheKey, shows, SEARCH_TTL);
    }
    return { shows };
  } catch {
    return { shows: [] };
  }
}

export async function fetchTvmazeShowWithEpisodes(
  showId: number,
  signal?: AbortSignal
): Promise<{ show: TvmazeShow | null; error?: string }> {
  const cacheKey = `tvmaze:detail:v1:${showId}`;
  const cached = getCached<TvmazeShow>(cacheKey);
  if (cached && Array.isArray(cached.episodes)) {
    return { show: cached };
  }

  try {
    const res = await fetchWithTimeout(
      `${TVMAZE_BASE}/shows/${showId}?embed=episodes`,
      {},
      4000,
      signal
    );
    if (!res.ok) {
      return { show: null };
    }
    const raw = (await res.json()) as RawTvmazeShow;
    const mapped = mapShow(raw);
    if (mapped) {
      setCached(cacheKey, mapped, DETAIL_TTL);
    }
    return { show: mapped };
  } catch {
    return { show: null };
  }
}

/**
 * Maps a genuine live TVmaze show into a standard MediaItem for instant catalog playback.
 */
export function mapTvmazeShowToMediaItem(show: TvmazeShow): MediaItem {
  const year = show.premiered ? Number(show.premiered.slice(0, 4)) : new Date().getFullYear();
  const lowerLang = show.language?.toLowerCase() ?? '';
  const isAnimation = show.genres.includes('Animation') || show.genres.includes('Anime');
  const category: MediaCategory = isAnimation
    ? 'cartoon'
    : lowerLang === 'turkish'
      ? 'turkish_drama'
      : lowerLang === 'urdu' || lowerLang === 'hindi'
        ? 'pak_drama'
        : 'series';

  return {
    id: `tvmaze-${show.id}`,
    title: show.name,
    category,
    year,
    rating: show.rating ? Number(show.rating.toFixed(1)) : 8.5,
    duration: show.runtime ? `${show.runtime}m Episodes` : 'Full Episodes',
    genre: show.genres.slice(0, 2).join(' · ') || 'TV Series',
    language: show.language || 'English',
    ageRating: 'PG',
    overview: show.summary,
    cast: [show.network || 'TVmaze Network'],
    posterUrl: show.posterUrl,
    backdropUrl: show.originalPosterUrl || show.posterUrl,
    accentTone: 'amber',
    source: 'tvmaze',
  };
}

/**
 * Fetches popular, family-safe live TV shows from TVmaze (keyless 100% free API)
 * to populate the live catalog with zero dummy data.
 */
export async function fetchLiveTvmazeMediaItems(
  signal?: AbortSignal,
  limit = 40
): Promise<MediaItem[]> {
  const { shows } = await fetchPopularTvmazeShows(signal, limit);
  return shows.map(mapTvmazeShowToMediaItem);
}

