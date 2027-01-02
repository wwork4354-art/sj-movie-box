import { DEFAULT_TMDB_API_KEY } from '../constants';
import type { MediaCategory, MediaItem } from '../types';
import {
  executeWithKeyRotation,
  parseApiKeyPool,
  reportMetadataSource,
} from './apiOrchestrator';
import { getCached, getStaleCached, revalidateInBackground, setCached } from './cache';
import { fetchOmdbByTitle } from './omdb';
import { fetchWithTimeout } from './resilientFetch';
import { parseRuntimeMinutes } from './runtimeMatch';
import {
  filterMediaItems,
  isGenuineRealVideo,
  isReleasedContent,
  isTextFamilySafe,
  isTmdbRecordFamilySafe,
} from './safeFilter';
import { cleanRequestedTitle, scoreTitleMatch, verifyReleaseYear } from './titleMatch';

function getTmdbEnvKeys(): Array<string | undefined> {
  return [
    import.meta.env.VITE_TMDB_API_KEY as string | undefined,
    import.meta.env.VITE_TMDB_API_KEYS as string | undefined,
    import.meta.env.VITE_TMDB_API_KEY_1 as string | undefined,
    import.meta.env.VITE_TMDB_API_KEY_2 as string | undefined,
  ];
}

export function hasEnvTmdbApiKey(): boolean {
  return Boolean((import.meta.env.VITE_TMDB_API_KEY as string | undefined)?.trim());
}

export function getTmdbKeyPool(customKey?: string): string[] {
  const fromPrefs = customKey?.trim();
  const custom = fromPrefs && fromPrefs !== DEFAULT_TMDB_API_KEY ? fromPrefs : undefined;
  return parseApiKeyPool(custom, getTmdbEnvKeys(), DEFAULT_TMDB_API_KEY);
}

export function getEffectiveTmdbApiKey(customKey?: string): string {
  const fromPrefs = customKey?.trim();
  const fromEnv = (import.meta.env.VITE_TMDB_API_KEY as string | undefined)?.trim();
  if (fromPrefs && fromPrefs !== DEFAULT_TMDB_API_KEY) return fromPrefs;
  if (fromEnv) return fromEnv;
  return fromPrefs || DEFAULT_TMDB_API_KEY;
}

const TMDB_CATALOG_TTL = 30 * 60 * 1000;
const TMDB_SEARCH_TTL = 30 * 60 * 1000;
const TMDB_DETAILS_TTL = 60 * 60 * 1000;

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_POSTER = 'https://image.tmdb.org/t/p/w342';
const TMDB_IMG_BACKDROP = 'https://image.tmdb.org/t/p/w780';

// Genre IDs known to be family-safe or broadly suitable
const GENRE_MAP: Record<number, string> = {
  12: 'Adventure',
  14: 'Fantasy',
  16: 'Animation',
  18: 'Drama',
  28: 'Action',
  35: 'Comedy',
  36: 'History',
  80: 'Mystery',
  99: 'Documentary',
  10402: 'Music',
  10751: 'Family',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10765: 'Sci-Fi & Fantasy',
  878: 'Sci-Fi',
};

interface TmdbResult {
  id: number;
  media_type?: 'movie' | 'tv';
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
  original_language?: string;
  adult?: boolean;
}

function mapTmdbRecord(
  record: TmdbResult,
  category: MediaCategory,
  fallbackType: 'movie' | 'tv'
): MediaItem {
  const mediaType = record.media_type ?? fallbackType;
  const dateStr = record.release_date || record.first_air_date || '2025';
  const year = parseInt(dateStr.slice(0, 4), 10) || 2025;
  const genreName =
    record.genre_ids && record.genre_ids.length > 0
      ? record.genre_ids
          .map((id) => GENRE_MAP[id])
          .filter(Boolean)
          .slice(0, 2)
          .join(' · ') || 'Feature'
      : 'Feature';

  const langCode = (record.original_language || 'en').toUpperCase();

  return {
    id: `tmdb-${mediaType}-${record.id}`,
    tmdbId: record.id,
    mediaType,
    title: (record.title || record.name || 'Untitled').trim(),
    category,
    year,
    rating: record.vote_average ? Math.round(record.vote_average * 10) / 10 : 7.5,
    duration: mediaType === 'movie' ? 'Feature Film' : 'Series',
    genre: genreName,
    language: langCode,
    ageRating: category === 'cartoon' ? 'G / Kids' : 'U / Family',
    overview:
      record.overview?.trim() ||
      'Available in HD with multi-language subtitles in SJ Movie Box.',
    cast: [],
    posterUrl: record.poster_path ? `${TMDB_IMG_POSTER}${record.poster_path}` : undefined,
    backdropUrl: record.backdrop_path
      ? `${TMDB_IMG_BACKDROP}${record.backdrop_path}`
      : undefined,
    accentTone:
      category === 'turkish_drama' || category === 'punjabi'
        ? 'amber'
        : category === 'pak_drama'
          ? 'indigo'
          : category === 'bollywood' || category === 'south_indian'
            ? 'crimson'
            : category === 'cartoon'
              ? 'rose'
              : 'slate',
    source: 'tmdb',
  };
}

async function fetchTmdbJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetchWithTimeout(url, {}, 3500, signal);
  if (!res.ok) {
    const err = new Error(`TMDB responded with status ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return res.json() as Promise<T>;
}

async function fetchTmdbWithPool<T>(
  customKey: string,
  buildUrl: (apiKey: string) => string,
  signal?: AbortSignal
): Promise<T | null> {
  const pool = getTmdbKeyPool(customKey);
  const rotated = await executeWithKeyRotation<T>('tmdb', pool, signal, async (activeKey) => {
    const res = await fetchWithTimeout(buildUrl(activeKey), {}, 3500, signal);
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      return { ok: false, quotaOrAuthError: true, status: res.status };
    }
    if (!res.ok) {
      return { ok: false, status: res.status };
    }
    const json = (await res.json()) as T;
    return { ok: true, value: json };
  });

  if (rotated.value !== undefined && rotated.keyIndex) {
    reportMetadataSource('TMDB', rotated.keyIndex, rotated.keyCount);
    return rotated.value;
  }
  return null;
}

export async function verifyTmdbKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  const key = apiKey.trim();
  if (!key) {
    return { ok: false, message: 'Enter a TMDB v3 API key to verify.' };
  }
  try {
    const data = await fetchTmdbJson<{ results?: unknown[] }>(
      `${TMDB_BASE}/trending/movie/week?api_key=${encodeURIComponent(key)}&include_adult=false`
    );
    if (Array.isArray(data.results)) {
      return { ok: true, message: 'Connected to TMDB. Auto-updating catalog is active.' };
    }
    return { ok: false, message: 'Unexpected TMDB response.' };
  } catch {
    return { ok: false, message: 'Could not connect. Check that your TMDB v3 API key is valid.' };
  }
}

export async function fetchAutoUpdatingTmdbCatalog(
  apiKey: string,
  signal?: AbortSignal,
  forceRefresh = false
): Promise<MediaItem[]> {
  const cleanedKey = apiKey.trim();
  const pool = getTmdbKeyPool(cleanedKey);
  const cacheKey = `tmdb:catalog:v2`;
  if (!forceRefresh) {
    const swr = getStaleCached<MediaItem[]>(cacheKey);
    if (swr && swr.value.length > 0) {
      reportMetadataSource('TMDB', 1, pool.length);
      if (swr.isStale) {
        revalidateInBackground(
          cacheKey,
          () => fetchAutoUpdatingTmdbCatalog(cleanedKey, undefined, true),
          TMDB_CATALOG_TTL
        );
      }
      return swr.value;
    }
  }

  const rotated = await executeWithKeyRotation<MediaItem[]>(
    'tmdb',
    pool,
    signal,
    async (activeKey) => {
      const key = encodeURIComponent(activeKey);
      const todayIso = new Date().toISOString().slice(0, 10);
      const params = `api_key=${key}&include_adult=false&language=en-US&page=1`;

      const [
        trendingRes,
        hollywoodRes,
        bollywoodRes,
        punjabiRes,
        southRes,
        seriesRes,
        pakRes,
        turkRes,
        cartoonRes,
      ] = await Promise.allSettled([
        fetchTmdbJson<{ results: TmdbResult[] }>(
          `${TMDB_BASE}/trending/all/week?${params}`,
          signal
        ),
        fetchTmdbJson<{ results: TmdbResult[] }>(
          `${TMDB_BASE}/discover/movie?${params}&release_date.lte=${todayIso}&with_original_language=en&sort_by=popularity.desc&certification_country=US&certification.lte=PG-13`,
          signal
        ),
        fetchTmdbJson<{ results: TmdbResult[] }>(
          `${TMDB_BASE}/discover/movie?${params}&release_date.lte=${todayIso}&with_original_language=hi&with_origin_country=IN&sort_by=popularity.desc`,
          signal
        ),
        fetchTmdbJson<{ results: TmdbResult[] }>(
          `${TMDB_BASE}/discover/movie?${params}&release_date.lte=${todayIso}&with_original_language=pa&sort_by=popularity.desc`,
          signal
        ),
        fetchTmdbJson<{ results: TmdbResult[] }>(
          `${TMDB_BASE}/discover/movie?${params}&release_date.lte=${todayIso}&with_original_language=ta|te|ml|kn&with_origin_country=IN&sort_by=popularity.desc`,
          signal
        ),
        fetchTmdbJson<{ results: TmdbResult[] }>(
          `${TMDB_BASE}/discover/tv?${params}&first_air_date.lte=${todayIso}&sort_by=popularity.desc&without_genres=10767,10764`,
          signal
        ),
        fetchTmdbJson<{ results: TmdbResult[] }>(
          `${TMDB_BASE}/discover/tv?${params}&first_air_date.lte=${todayIso}&with_origin_country=PK&sort_by=popularity.desc`,
          signal
        ),
        fetchTmdbJson<{ results: TmdbResult[] }>(
          `${TMDB_BASE}/discover/tv?${params}&first_air_date.lte=${todayIso}&with_origin_country=TR&sort_by=popularity.desc`,
          signal
        ),
        fetchTmdbJson<{ results: TmdbResult[] }>(
          `${TMDB_BASE}/discover/movie?${params}&release_date.lte=${todayIso}&with_genres=16,10751&sort_by=popularity.desc`,
          signal
        ),
      ]);

      const settledList = [
        trendingRes,
        hollywoodRes,
        bollywoodRes,
        punjabiRes,
        southRes,
        seriesRes,
        pakRes,
        turkRes,
        cartoonRes,
      ];
      const anyAuthError = settledList.some(
        (s) =>
          s.status === 'rejected' &&
          [401, 403, 429].includes((s.reason as { status?: number })?.status ?? 0)
      );

      const byId = new Map<string, MediaItem>();
      const collect = (
        settled: PromiseSettledResult<{ results: TmdbResult[] }>,
        category: MediaCategory,
        fallbackType: 'movie' | 'tv',
        markTrending = false
      ) => {
        if (settled.status !== 'fulfilled' || !Array.isArray(settled.value.results)) return;
        const safeRecords = settled.value.results
          .filter(
            (r) =>
              (r.media_type === undefined || r.media_type === 'movie' || r.media_type === 'tv') &&
              isTmdbRecordFamilySafe(r) &&
              isReleasedContent(r.release_date || r.first_air_date) &&
              isGenuineRealVideo({ title: r.title || r.name, description: r.overview }) &&
              Boolean(r.poster_path)
          )
          .slice(0, 14);
        for (const r of safeRecords) {
          const resolvedCat: MediaCategory = markTrending
            ? r.genre_ids?.includes(16)
              ? 'cartoon'
              : r.original_language === 'tr'
                ? 'turkish_drama'
                : r.original_language === 'ur'
                  ? 'pak_drama'
                  : r.original_language === 'pa'
                    ? 'punjabi'
                    : r.original_language === 'hi'
                      ? 'bollywood'
                      : r.media_type === 'tv'
                        ? 'series'
                        : 'movie'
            : category;
          const mapped = mapTmdbRecord(r, resolvedCat, r.media_type ?? fallbackType);
          const existing = byId.get(mapped.id);
          if (existing) {
            byId.set(mapped.id, {
              ...existing,
              category: markTrending ? existing.category : category,
              isTrending: Boolean(existing.isTrending || markTrending),
            });
          } else {
            if (markTrending) mapped.isTrending = true;
            byId.set(mapped.id, mapped);
          }
        }
      };

      collect(trendingRes, 'movie', 'movie', true);
      collect(hollywoodRes, 'movie', 'movie');
      collect(bollywoodRes, 'bollywood', 'movie');
      collect(punjabiRes, 'punjabi', 'movie');
      collect(southRes, 'south_indian', 'movie');
      collect(seriesRes, 'series', 'tv');
      collect(pakRes, 'pak_drama', 'tv');
      collect(turkRes, 'turkish_drama', 'tv');
      collect(cartoonRes, 'cartoon', 'movie');

      const filtered = filterMediaItems(Array.from(byId.values()));
      if (filtered.length === 0 && anyAuthError) {
        return { ok: false, quotaOrAuthError: true, status: 429 };
      }
      return { ok: true, value: filtered };
    }
  );

  const filtered = rotated.value ?? [];
  if (filtered.length > 0) {
    setCached(cacheKey, filtered, TMDB_CATALOG_TTL);
    if (rotated.keyIndex) {
      reportMetadataSource('TMDB', rotated.keyIndex, rotated.keyCount);
    }
  }
  return filtered;
}

export async function searchTmdbSafe(
  apiKey: string,
  query: string,
  signal?: AbortSignal
): Promise<MediaItem[]> {
  const pool = getTmdbKeyPool(apiKey);
  if (pool.length === 0 || !query.trim() || !isTextFamilySafe(query)) {
    return [];
  }
  const cacheKey = `tmdb:search:v2:${query.trim().toLowerCase()}`;
  const cached = getCached<MediaItem[]>(cacheKey);
  if (cached) {
    reportMetadataSource('TMDB', 1, pool.length);
    return cached;
  }

  try {
    const data = await fetchTmdbWithPool<{ results?: TmdbResult[] }>(
      apiKey,
      (activeKey) =>
        `${TMDB_BASE}/search/multi?api_key=${encodeURIComponent(
          activeKey
        )}&include_adult=false&language=en-US&query=${encodeURIComponent(query.trim())}&page=1`,
      signal
    );
    if (!data) return [];

    const results = (data.results ?? [])
      .filter(
        (r) =>
          (r.media_type === 'movie' || r.media_type === 'tv') &&
          isTmdbRecordFamilySafe(r) &&
          isReleasedContent(r.release_date || r.first_air_date) &&
          isGenuineRealVideo({ title: r.title || r.name, description: r.overview })
      )
      .slice(0, 18)
      .map((r) => {
        const lang = r.original_language;
        const cat: MediaCategory = r.genre_ids?.includes(16)
          ? 'cartoon'
          : lang === 'tr'
            ? 'turkish_drama'
            : lang === 'ur'
              ? 'pak_drama'
              : lang === 'pa'
                ? r.media_type === 'tv'
                  ? 'pak_drama'
                  : 'punjabi'
                : lang === 'hi' && r.media_type === 'movie'
                  ? 'bollywood'
                  : (lang === 'ta' || lang === 'te' || lang === 'ml' || lang === 'kn') &&
                      r.media_type === 'movie'
                    ? 'south_indian'
                    : r.media_type === 'tv'
                      ? 'series'
                      : 'movie';
        return mapTmdbRecord(r, cat, r.media_type === 'tv' ? 'tv' : 'movie');
      });

    const filtered = filterMediaItems(results);
    if (filtered.length > 0) {
      setCached(cacheKey, filtered, TMDB_SEARCH_TTL);
    }
    return filtered;
  } catch {
    return [];
  }
}

export async function fetchTmdbDetails(
  apiKey: string,
  tmdbId: number,
  mediaType: 'movie' | 'tv'
): Promise<{ cast: string[]; youtubeId?: string; runtimeMinutes?: number }> {
  const pool = getTmdbKeyPool(apiKey);
  if (pool.length === 0) return { cast: [] };
  const detailsCacheKey = `tmdb:details:v2:${mediaType}:${tmdbId}`;
  const cachedDetails = getCached<{ cast: string[]; youtubeId?: string; runtimeMinutes?: number }>(
    detailsCacheKey
  );
  if (cachedDetails) return cachedDetails;

  try {
    const [videosRes, creditsRes, infoRes] = await Promise.allSettled([
      fetchTmdbWithPool<{
        results?: { site: string; type: string; key: string; name?: string; official?: boolean }[];
      }>(
        apiKey,
        (activeKey) =>
          `${TMDB_BASE}/${mediaType}/${tmdbId}/videos?api_key=${encodeURIComponent(activeKey)}&include_adult=false`
      ),
      fetchTmdbWithPool<{ cast?: { name: string }[] }>(
        apiKey,
        (activeKey) =>
          `${TMDB_BASE}/${mediaType}/${tmdbId}/credits?api_key=${encodeURIComponent(activeKey)}`
      ),
      fetchTmdbWithPool<{
        runtime?: number | null;
        episode_run_time?: number[];
        last_episode_to_air?: { runtime?: number | null } | null;
      }>(
        apiKey,
        (activeKey) =>
          `${TMDB_BASE}/${mediaType}/${tmdbId}?api_key=${encodeURIComponent(activeKey)}`
      ),
    ]);

    let youtubeId: string | undefined;
    if (
      videosRes.status === 'fulfilled' &&
      videosRes.value &&
      Array.isArray(videosRes.value.results)
    ) {
      const safeYt = videosRes.value.results.filter(
        (v) => v.site === 'YouTube' && isTextFamilySafe(v.name)
      );
      const preferred =
        safeYt.find((v) => v.type === 'Trailer' && v.official) ||
        safeYt.find((v) => v.type === 'Trailer') ||
        safeYt.find((v) => v.type === 'Teaser') ||
        safeYt[0];
      youtubeId = preferred?.key;
    }

    const cast: string[] =
      creditsRes.status === 'fulfilled' &&
      creditsRes.value &&
      Array.isArray(creditsRes.value.cast)
        ? creditsRes.value.cast.slice(0, 6).map((c) => c.name)
        : [];

    let runtimeMinutes: number | undefined;
    if (infoRes.status === 'fulfilled' && infoRes.value) {
      const rawRuntime =
        mediaType === 'movie'
          ? infoRes.value.runtime
          : infoRes.value.episode_run_time?.[0] ?? infoRes.value.last_episode_to_air?.runtime;
      runtimeMinutes = parseRuntimeMinutes(rawRuntime) ?? undefined;
    }

    const result = { cast, youtubeId, runtimeMinutes };
    if (cast.length > 0 || youtubeId || runtimeMinutes) {
      setCached(detailsCacheKey, result, TMDB_DETAILS_TTL);
    }
    return result;
  } catch {
    return { cast: [] };
  }
}

const RUNTIME_CACHE_TTL = 24 * 60 * 60 * 1000;

/**
 * Resolves the official release runtime (in minutes) of a movie from TMDB and OMDb in parallel.
 * Used before listing or playing movie streams to enforce >=60m and >=75% official runtime matching.
 */
export async function resolveOfficialMovieRuntime(params: {
  title: string;
  year?: number | null;
  tmdbId?: number;
  mediaType?: 'movie' | 'tv';
  tmdbApiKey?: string;
  omdbApiKey?: string;
  signal?: AbortSignal;
}): Promise<{ runtimeMinutes: number | null; source: 'tmdb' | 'omdb' | 'none' }> {
  const cleanedTitle = cleanRequestedTitle(params.title) || params.title.trim();
  if (!cleanedTitle && !params.tmdbId) {
    return { runtimeMinutes: null, source: 'none' };
  }

  const validYear =
    typeof params.year === 'number' && params.year >= 1920 && params.year <= new Date().getFullYear() + 1
      ? params.year
      : undefined;
  const targetMediaType = params.mediaType ?? 'movie';
  const cacheKey = `runtime:official:v1:${targetMediaType}:${params.tmdbId ?? 'search'}:${validYear ?? 'any'}:${cleanedTitle.toLowerCase()}`;
  const cached = getCached<{ runtimeMinutes: number | null; source: 'tmdb' | 'omdb' | 'none' }>(
    cacheKey
  );
  if (cached) return cached;

  const tmdbKey = getEffectiveTmdbApiKey(params.tmdbApiKey);
  const tmdbPromise = (async (): Promise<number | null> => {
    if (getTmdbKeyPool(tmdbKey).length === 0) return null;
    try {
      let resolvedId = params.tmdbId;
      if (!resolvedId && cleanedTitle) {
        const searchData = await fetchTmdbWithPool<{ results?: TmdbResult[] }>(
          tmdbKey,
          (activeKey) => {
            const qp = new URLSearchParams({
              api_key: activeKey,
              include_adult: 'false',
              language: 'en-US',
              query: cleanedTitle,
              page: '1',
            });
            if (validYear && targetMediaType === 'movie') {
              qp.set('primary_release_year', String(validYear));
            }
            return `${TMDB_BASE}/search/${targetMediaType}?${qp.toString()}`;
          },
          params.signal
        );
        const candidates = (searchData?.results ?? []).filter((r) => isTmdbRecordFamilySafe(r));
        const best = candidates
          .map((r) => {
            const recTitle = r.title || r.name || '';
            const m = scoreTitleMatch(cleanedTitle, recTitle);
            if (!m.matched) return null;
            const dateStr = r.release_date || r.first_air_date || '';
            const recYear = dateStr ? Number(dateStr.slice(0, 4)) : undefined;
            const yr = verifyReleaseYear(validYear, recTitle, { candidateYear: recYear });
            if (!yr.ok) return null;
            return { id: r.id, score: m.score + (yr.matchedYear ? 150 : 0) };
          })
          .filter((x): x is { id: number; score: number } => Boolean(x))
          .sort((a, b) => b.score - a.score)[0];
        resolvedId = best?.id;
      }
      if (!resolvedId || params.signal?.aborted) return null;

      const info = await fetchTmdbWithPool<{
        runtime?: number | null;
        episode_run_time?: number[];
        last_episode_to_air?: { runtime?: number | null } | null;
      }>(
        tmdbKey,
        (activeKey) =>
          `${TMDB_BASE}/${targetMediaType}/${resolvedId}?api_key=${encodeURIComponent(activeKey)}`,
        params.signal
      );
      if (!info) return null;
      const rawRuntime =
        targetMediaType === 'movie'
          ? info.runtime
          : info.episode_run_time?.[0] ?? info.last_episode_to_air?.runtime;
      return parseRuntimeMinutes(rawRuntime);
    } catch {
      return null;
    }
  })();

  const omdbPromise = cleanedTitle
    ? fetchOmdbByTitle(cleanedTitle, validYear, params.omdbApiKey, params.signal)
        .then((d) => d?.runtimeMinutes ?? parseRuntimeMinutes(d?.runtime))
        .catch(() => null)
    : Promise.resolve(null);

  const [tmdbMin, omdbMin] = await Promise.all([tmdbPromise, omdbPromise]);
  const outcome: { runtimeMinutes: number | null; source: 'tmdb' | 'omdb' | 'none' } =
    tmdbMin && tmdbMin > 0
      ? { runtimeMinutes: tmdbMin, source: 'tmdb' }
      : omdbMin && omdbMin > 0
        ? { runtimeMinutes: omdbMin, source: 'omdb' }
        : { runtimeMinutes: null, source: 'none' };

  if (outcome.runtimeMinutes !== null && !params.signal?.aborted) {
    setCached(cacheKey, outcome, RUNTIME_CACHE_TTL);
  }
  return outcome;
}

/**
 * Fetches family-safe TMDB Recommendations (falling back to Similar) for continuous discovery below the player.
 */
export async function fetchTmdbRecommendations(params: {
  tmdbId?: number;
  title?: string;
  mediaType?: 'movie' | 'tv';
  apiKey?: string;
  signal?: AbortSignal;
  limit?: number;
}): Promise<MediaItem[]> {
  const apiKey = params.apiKey ?? '';
  const pool = getTmdbKeyPool(apiKey);
  if (pool.length === 0) return [];

  const mediaType = params.mediaType === 'tv' ? 'tv' : 'movie';
  const limit = params.limit ?? 12;
  const cacheKey = `tmdb:rec:v1:${mediaType}:${params.tmdbId ?? 'q'}:${(params.title || '').trim().toLowerCase()}`;
  const cached = getCached<MediaItem[]>(cacheKey);
  if (cached && cached.length > 0) return cached.slice(0, limit);

  let targetId = params.tmdbId;
  if (!targetId && params.title?.trim()) {
    const searchHits = await fetchTmdbWithPool<{ results?: TmdbResult[] }>(
      apiKey,
      (activeKey) =>
        `${TMDB_BASE}/search/${mediaType}?api_key=${encodeURIComponent(activeKey)}&include_adult=false&query=${encodeURIComponent(params.title!.trim())}`,
      params.signal
    );
    const firstSafe = (searchHits?.results ?? []).find((r) => isTmdbRecordFamilySafe(r));
    targetId = firstSafe?.id;
  }
  if (!targetId || params.signal?.aborted) return [];

  const recRes = await fetchTmdbWithPool<{ results?: TmdbResult[] }>(
    apiKey,
    (activeKey) =>
      `${TMDB_BASE}/${mediaType}/${targetId}/recommendations?api_key=${encodeURIComponent(activeKey)}&include_adult=false&language=en-US&page=1`,
    params.signal
  );

  let raw = (recRes?.results ?? []).filter((r) => isTmdbRecordFamilySafe(r) && Boolean(r.poster_path));
  if (raw.length < 4 && !params.signal?.aborted) {
    const simRes = await fetchTmdbWithPool<{ results?: TmdbResult[] }>(
      apiKey,
      (activeKey) =>
        `${TMDB_BASE}/${mediaType}/${targetId}/similar?api_key=${encodeURIComponent(activeKey)}&include_adult=false&language=en-US&page=1`,
      params.signal
    );
    const seen = new Set(raw.map((r) => r.id));
    for (const item of simRes?.results ?? []) {
      if (!seen.has(item.id) && isTmdbRecordFamilySafe(item) && Boolean(item.poster_path)) {
        seen.add(item.id);
        raw.push(item);
      }
    }
  }

  const mapped = raw.slice(0, limit).map((r) => {
    const cat: MediaCategory =
      mediaType === 'tv'
        ? r.original_language === 'ur'
          ? 'pak_drama'
          : r.original_language === 'tr'
            ? 'turkish_drama'
            : 'series'
        : r.original_language === 'hi'
          ? 'bollywood'
          : r.original_language === 'pa'
            ? 'punjabi'
            : ['ta', 'te', 'ml', 'kn'].includes(r.original_language || '')
              ? 'south_indian'
              : 'movie';
    return mapTmdbRecord(r, cat, mediaType);
  });

  if (mapped.length > 0 && !params.signal?.aborted) {
    setCached(cacheKey, mapped, 15 * 60 * 1000);
  }
  return mapped;
}
