import type { YouTubeLongVideo } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { resilientApiFetch } from './resilientFetch';
import { isTextFamilySafe } from './safeFilter';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';
const YT_CACHE_TTL = 30 * 60 * 1000;

export function getEffectiveYoutubeApiKey(customKey?: string): string {
  const fromPrefs = customKey?.trim();
  if (fromPrefs) return fromPrefs;
  const fromEnv = (import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined)?.trim();
  return fromEnv || '';
}

export function hasEnvYoutubeApiKey(): boolean {
  return Boolean((import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined)?.trim());
}

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    publishedAt?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

interface YouTubeSearchResponse {
  items?: YouTubeSearchItem[];
  error?: { message?: string; code?: number };
}

interface YouTubeVideoDetailItem {
  id?: string;
  contentDetails?: {
    duration?: string;
    definition?: string;
  };
  statistics?: {
    viewCount?: string;
  };
  status?: {
    embeddable?: boolean;
    privacyStatus?: string;
    uploadStatus?: string;
  };
}

interface YouTubeVideosDetailsResponse {
  items?: YouTubeVideoDetailItem[];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export function parseIsoDurationSeconds(iso?: string): number {
  if (!iso) return 0;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  return hours * 3600 + mins * 60 + secs;
}

export function formatYouTubeDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatViewCount(views?: number): string | undefined {
  if (!views || !Number.isFinite(views) || views <= 0) return undefined;
  if (views >= 1_000_000_000) return `${(views / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B views`;
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, '')}M views`;
  if (views >= 1_000) return `${Math.round(views / 1_000)}K views`;
  return `${views} views`;
}

export interface YouTubeSearchOptions {
  videoDefinition?: 'any' | 'high' | 'standard';
  prefer4K?: boolean;
  videoDuration?: 'any' | 'long' | 'medium' | 'short';
  videoCategoryId?: string;
  isMusic?: boolean;
  expectedTitle?: string;
  strictExactTitle?: boolean;
}

const MUSIC_QUERY_REGEX =
  /\b(song|songs|music|audio|naat|naats|qawwali|qawwalis|nasheed|ghazal|surah|quran|lyrics?|soundtrack|ost)\b/i;

export function isMusicSearchQuery(query: string): boolean {
  return MUSIC_QUERY_REGEX.test(query.trim());
}

export const OFFICIAL_VERIFIED_STUDIOS: { name: string; pattern: RegExp }[] = [
  { name: 'Goldmines', pattern: /\bgoldmines\b/i },
  { name: 'Shemaroo Movies', pattern: /\bshemaroo\b/i },
  { name: 'Yash Raj Films', pattern: /\b(yash\s*raj\s*films|yrf)\b/i },
  { name: 'T-Series', pattern: /\bt[\s-]?series\b/i },
  { name: 'Sony Pictures', pattern: /\bsony\s*pictures\b/i },
  { name: 'Sony Music India', pattern: /\bsony\s*music\b/i },
  { name: 'Eros Now', pattern: /\beros\s*now\b/i },
  { name: 'Rajshri', pattern: /\brajshri\b/i },
  { name: 'Hum TV', pattern: /\bhum\s*tv\b/i },
  { name: 'ARY Digital', pattern: /\bary\s*digital\b/i },
  { name: 'Har Pal Geo', pattern: /\b(har\s*pal\s*geo|geo\s*entertainment)\b/i },
  { name: 'Green TV Entertainment', pattern: /\bgreen\s*(tv|entertainment)\b/i },
  { name: 'Blender Foundation', pattern: /\bblender(\s*foundation|\s*studio)?\b/i },
];

export function matchOfficialStudio(channelTitle: string): string | null {
  for (const studio of OFFICIAL_VERIFIED_STUDIOS) {
    if (studio.pattern.test(channelTitle)) {
      return studio.name;
    }
  }
  return null;
}

function detectYouTubeDefinitionLabel(title: string, apiDefinition?: string): string | undefined {
  if (/\b(4k|2160p|uhd|ultra\s*hd)\b/i.test(title)) return '4K UHD';
  if (/\b(1080p|full\s*hd|fhd)\b/i.test(title)) return '1080p FHD';
  if (/\b(720p|hd)\b/i.test(title) || apiDefinition === 'hd') return 'HD';
  return undefined;
}

async function fetchVideoDetailsBatch(
  videoIds: string[],
  apiKey: string,
  signal?: AbortSignal
): Promise<Map<string, YouTubeVideoDetailItem> | null> {
  const uniqueIds = Array.from(
    new Set(videoIds.filter((id) => /^[a-zA-Z0-9_-]{11}$/.test(id)))
  ).slice(0, 50);
  if (uniqueIds.length === 0) return null;

  try {
    const params = new URLSearchParams({
      part: 'contentDetails,statistics,status',
      id: uniqueIds.join(','),
      key: apiKey,
    });
    const res = await resilientApiFetch(
      'youtube',
      `${YT_API_BASE}/videos?${params.toString()}`,
      {},
      4000,
      signal
    );
    if (!res.ok) return null;
    const data = (await res.json()) as YouTubeVideosDetailsResponse;
    const items = Array.isArray(data.items) ? data.items : [];
    const map = new Map<string, YouTubeVideoDetailItem>();
    for (const item of items) {
      if (item.id) map.set(item.id, item);
    }
    return map;
  } catch {
    return null;
  }
}

/**
 * Simple, direct YouTube Data API v3 search (`maxResults=20`, `type=video`, `safeSearch=strict`).
 * Returns up to 20 playable family-safe videos WITHOUT over-strict view-count, duration, or
 * title-rejection filters so every movie, drama, song, naat, qawwali, and cartoon plays smoothly.
 * Fetches `contentDetails,statistics,status` solely to enrich duration/views/embed metadata.
 */
export async function searchYouTubeLongVideos(
  query: string,
  apiKey: string,
  signal?: AbortSignal,
  maxResults = 20,
  options?: YouTubeSearchOptions
): Promise<{ videos: YouTubeLongVideo[]; error?: string }> {
  const cleanedKey = apiKey.trim();
  const baseQuery = query.trim();

  if (!cleanedKey) {
    return { videos: [] };
  }
  if (!baseQuery || !isTextFamilySafe(baseQuery)) {
    return {
      videos: [],
      error: 'Search blocked by the strict Family-Friendly Safe Filter.',
    };
  }

  const count = Math.min(Math.max(1, maxResults), 25);
  const videoCategoryId = options?.videoCategoryId;
  const cacheKey = `yt:v10:${hashKeyPart(cleanedKey)}:${count}:${videoCategoryId ?? 'all'}:${baseQuery.toLowerCase()}`;
  const cached = getCached<YouTubeLongVideo[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { videos: cached };
  }

  try {
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      videoEmbeddable: 'true',
      videoSyndicated: 'true',
      safeSearch: 'strict',
      maxResults: String(count),
      q: baseQuery,
      key: cleanedKey,
    });
    if (videoCategoryId) {
      params.set('videoCategoryId', videoCategoryId);
    }

    const res = await resilientApiFetch(
      'youtube',
      `${YT_API_BASE}/search?${params.toString()}`,
      {},
      4000,
      signal
    );
    const data = (await res.json()) as YouTubeSearchResponse;

    if (!res.ok || data.error) {
      return { videos: [] };
    }

    const items = Array.isArray(data.items) ? data.items : [];
    const byId = new Map<string, YouTubeLongVideo>();

    for (const item of items) {
      const videoId = item.id?.videoId;
      const title = decodeHtmlEntities(item.snippet?.title ?? '');
      const desc = decodeHtmlEntities(item.snippet?.description ?? '');
      const channel = decodeHtmlEntities(item.snippet?.channelTitle ?? '');
      if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) continue;
      if (!isTextFamilySafe(title) || !isTextFamilySafe(desc) || !isTextFamilySafe(channel)) {
        continue;
      }

      const officialStudio = matchOfficialStudio(channel);
      const thumbnailUrl =
        item.snippet?.thumbnails?.high?.url ||
        item.snippet?.thumbnails?.medium?.url ||
        item.snippet?.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      if (!byId.has(videoId)) {
        byId.set(videoId, {
          videoId,
          title: title || baseQuery,
          channelTitle: channel || 'YouTube',
          thumbnailUrl,
          publishedAt: item.snippet?.publishedAt ?? '',
          definitionLabel: detectYouTubeDefinitionLabel(title),
          isOfficialVerified: Boolean(officialStudio),
          officialStudio: officialStudio ?? undefined,
          embeddable: true,
        });
      }
    }

    const candidates = Array.from(byId.values());
    if (candidates.length === 0) {
      return { videos: [] };
    }

    // Fetch optional duration, viewCount, definition & embeddability metadata (never blocks valid uploads)
    const detailsMap = await fetchVideoDetailsBatch(
      candidates.map((v) => v.videoId),
      cleanedKey,
      signal
    );

    const enriched: YouTubeLongVideo[] = [];
    for (const v of candidates) {
      const detail = detailsMap?.get(v.videoId);
      if (detail && detail.status?.privacyStatus && detail.status.privacyStatus !== 'public') {
        continue;
      }

      const isEmbeddable = detail?.status?.embeddable !== false;
      if (!isEmbeddable) {
        continue;
      }
      const durationSeconds = parseIsoDurationSeconds(detail?.contentDetails?.duration);
      const viewCount = Number(detail?.statistics?.viewCount ?? 0) || 0;
      const definitionLabel = detectYouTubeDefinitionLabel(
        v.title,
        detail?.contentDetails?.definition
      );

      enriched.push({
        ...v,
        embeddable: isEmbeddable,
        definitionLabel,
        durationSeconds: durationSeconds > 0 ? durationSeconds : undefined,
        durationLabel: durationSeconds > 0 ? formatYouTubeDuration(durationSeconds) : undefined,
        viewCount: viewCount > 0 ? viewCount : undefined,
        viewCountLabel: formatViewCount(viewCount),
      });
    }

    const finalVideos = enriched.slice(0, count);
    if (finalVideos.length > 0) {
      setCached(cacheKey, finalVideos, YT_CACHE_TTL);
    }
    return { videos: finalVideos };
  } catch {
    return { videos: [] };
  }
}

export async function verifyYouTubeApiKey(
  apiKey: string
): Promise<{ ok: boolean; message: string }> {
  const key = apiKey.trim();
  if (!key) {
    return { ok: false, message: 'Enter a YouTube Data API v3 key to verify.' };
  }
  const result = await searchYouTubeLongVideos('Pushpa full movie', key, undefined, 5);
  if (result.error) {
    return { ok: false, message: result.error };
  }
  return {
    ok: true,
    message: `Connected to YouTube Data API v3 (Direct Top-20 search & safeSearch=strict active). Found ${result.videos.length} playable videos.`,
  };
}
