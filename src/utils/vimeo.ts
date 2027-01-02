import { DEFAULT_VIMEO_TOKEN } from '../constants';
import type { VimeoVideo } from '../types';
import {
  executeWithKeyRotation,
  parseApiKeyPool,
  reportStreamSource,
} from './apiOrchestrator';
import { getCached, setCached } from './cache';
import { formatDurationSeconds } from './dailymotion';
import { fetchWithTimeout } from './resilientFetch';
import {
  computeMovieMinDurationSeconds,
  scoreDurationProximity,
} from './runtimeMatch';
import { isDisallowedFullMovieUpload, isGenuineRealVideo, isTextFamilySafe } from './safeFilter';
import { cleanRequestedTitle, scoreTitleMatch, verifyReleaseYear } from './titleMatch';
import {
  isSouthIndianMovie,
  verifyAudioLanguage,
  type AudioLanguagePreference,
} from './audioLanguage';

const VIMEO_API_BASE = 'https://api.vimeo.com/videos';
const VIMEO_CACHE_TTL = 30 * 60 * 1000;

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

export function getVimeoTokenPool(customToken?: string): string[] {
  const fromPrefs = customToken?.trim();
  const custom = fromPrefs && fromPrefs !== DEFAULT_VIMEO_TOKEN ? fromPrefs : undefined;
  return parseApiKeyPool(
    custom,
    [
      import.meta.env.VITE_VIMEO_TOKEN as string | undefined,
      import.meta.env.VITE_VIMEO_TOKENS as string | undefined,
    ],
    DEFAULT_VIMEO_TOKEN
  );
}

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
  )}?autoplay=1&title=0&byline=0&portrait=0&api=1`;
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
  tags?: { name?: string; tag?: string }[];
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
 * Searches Vimeo API for family-safe HD films & documentaries with automatic token rotation.
 */
export async function searchVimeoSafeVideos(
  query: string,
  token: string,
  signal?: AbortSignal,
  perPage = 15,
  prefer4K = false,
  expectedTitle?: string,
  options?: {
    minDurationSeconds?: number;
    releaseYear?: number | null;
    expectedRuntimeMinutes?: number | null;
    audioLanguage?: AudioLanguagePreference;
    isSouthIndian?: boolean;
    isDrama?: boolean;
  }
): Promise<{ videos: VimeoVideo[]; error?: string }> {
  const pool = getVimeoTokenPool(token);
  const baseQuery = query.trim();

  if (pool.length === 0) {
    return { videos: [] };
  }
  if (!baseQuery || !isTextFamilySafe(baseQuery)) {
    return {
      videos: [],
      error: 'Blocked by the strict Family-Friendly Safe Filter.',
    };
  }

  const targetTitle = expectedTitle ? cleanRequestedTitle(expectedTitle) : '';
  const rawMinDurationSeconds = Math.max(0, options?.minDurationSeconds ?? 0);
  const expectedRuntimeMinutes = options?.expectedRuntimeMinutes ?? null;
  const minDurationSeconds =
    rawMinDurationSeconds >= 3600
      ? computeMovieMinDurationSeconds(expectedRuntimeMinutes, rawMinDurationSeconds)
      : rawMinDurationSeconds;
  const releaseYear = options?.releaseYear ?? null;
  const audioLang = options?.audioLanguage ?? 'auto';
  const effectiveQuery =
    prefer4K && !/\b(4k|uhd|2160p|ultra\s*hd)\b/i.test(baseQuery)
      ? `${baseQuery} 4K UHD`
      : baseQuery;

  const cacheKey = `vimeo:v7:${perPage}:${audioLang}:${options?.isSouthIndian ? 's' : 'g'}:${prefer4K ? '4k' : 'hd'}:${minDurationSeconds}:${expectedRuntimeMinutes ?? 'any'}:${releaseYear ?? 'any'}:${targetTitle.toLowerCase() || 'preset'}:${effectiveQuery.toLowerCase()}`;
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

  const rotated = await executeWithKeyRotation<VimeoVideo[]>(
    'vimeo',
    pool,
    signal,
    async (activeToken) => {
      const res = await fetchWithTimeout(
        `${VIMEO_API_BASE}?${params.toString()}`,
        {
          headers: {
            Authorization: `Bearer ${activeToken}`,
            Accept: 'application/vnd.vimeo.*+json;version=3.4',
          },
        },
        4000,
        signal
      );

      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { ok: false, quotaOrAuthError: true, status: res.status };
      }
      if (!res.ok) return { ok: false, status: res.status };

      const data = (await res.json()) as VimeoApiResponse;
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
          !isTextFamilySafe(ownerName) ||
          !isGenuineRealVideo({ title, description, channelTitle: ownerName })
        ) {
          continue;
        }

        if (minDurationSeconds > 0 && durationSeconds < minDurationSeconds) {
          continue;
        }
        if (
          minDurationSeconds >= 2700 &&
          isDisallowedFullMovieUpload({ title, description, channelTitle: ownerName })
        ) {
          continue;
        }

        const tags = Array.isArray(item.tags)
          ? item.tags.map((t) => t.name || t.tag || '').filter(Boolean)
          : [];
        let audioScoreDelta = 0;
        if (audioLang !== 'auto') {
          const isSouthCtx =
            Boolean(options?.isSouthIndian) ||
            isSouthIndianMovie({
              title: targetTitle || title,
              description: `${description} ${tags.join(' ')}`,
            });
          const langCheck = verifyAudioLanguage(
            { title, description, tags, channelTitle: ownerName },
            audioLang,
            {
              isSouthIndian: isSouthCtx,
              requireDubbedForSouth: isSouthCtx && minDurationSeconds >= 2700,
              isDrama: options?.isDrama,
            }
          );
          if (!langCheck.ok) {
            continue;
          }
          audioScoreDelta = langCheck.scoreDelta;
        }

        let matchScore = 100 + audioScoreDelta;
        if (targetTitle) {
          const match = scoreTitleMatch(targetTitle, title);
          if (!match.matched) continue;
          const yearCheck = verifyReleaseYear(releaseYear, title);
          if (!yearCheck.ok) continue;
          matchScore = match.score + (yearCheck.matchedYear ? 180 : 0) + audioScoreDelta;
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
          if (minDurationSeconds >= 3600) {
            const aProx = scoreDurationProximity(a.video.durationSeconds, expectedRuntimeMinutes);
            const bProx = scoreDurationProximity(b.video.durationSeconds, expectedRuntimeMinutes);
            if (bProx !== aProx) return bProx - aProx;
          }
          if (b.score !== a.score) return b.score - a.score;
          if (prefer4K) return rank(b.video) - rank(a.video) || (b.video.width ?? 0) - (a.video.width ?? 0);
          return 0;
        })
        .map((entry) => entry.video);

      return { ok: true, value: videos };
    }
  );

  const videos = rotated.value ?? [];
  if (videos.length > 0) {
    setCached(cacheKey, videos, VIMEO_CACHE_TTL);
    if (rotated.keyIndex) {
      reportStreamSource('Vimeo HD', rotated.keyIndex, rotated.keyCount);
    }
  }
  return { videos };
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
