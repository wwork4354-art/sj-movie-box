import type { YouTubeLongVideo } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { isTextFamilySafe } from './safeFilter';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';
const YT_CACHE_TTL = 20 * 60 * 1000;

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

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/**
 * Searches YouTube Data API v3 strictly for embeddable, family-safe, LONG (>20 min) full-length videos.
 * Always enforces: type=video, videoDuration=long, videoEmbeddable=true, safeSearch=strict.
 */
export async function searchYouTubeLongVideos(
  query: string,
  apiKey: string,
  signal?: AbortSignal,
  maxResults = 8
): Promise<{ videos: YouTubeLongVideo[]; error?: string }> {
  const cleanedKey = apiKey.trim();
  const cleanedQuery = query.trim();

  if (!cleanedKey) {
    return { videos: [] };
  }
  if (!cleanedQuery || !isTextFamilySafe(cleanedQuery)) {
    return {
      videos: [],
      error: 'Search blocked by the strict Family-Friendly Safe Filter.',
    };
  }

  const cacheKey = `yt:${hashKeyPart(cleanedKey)}:${maxResults}:${cleanedQuery.toLowerCase()}`;
  const cached = getCached<YouTubeLongVideo[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { videos: cached };
  }

  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoDuration: 'long',
    videoEmbeddable: 'true',
    safeSearch: 'strict',
    maxResults: String(maxResults),
    q: cleanedQuery,
    key: cleanedKey,
  });

  try {
    const res = await fetch(`${YT_API_BASE}/search?${params.toString()}`, { signal });
    const data = (await res.json()) as YouTubeSearchResponse;

    if (!res.ok || data.error) {
      return {
        videos: [],
        error: data.error?.message || `YouTube API returned status ${res.status}`,
      };
    }

    const items = Array.isArray(data.items) ? data.items : [];
    const safeVideos: YouTubeLongVideo[] = items
      .filter((item) => {
        const videoId = item.id?.videoId;
        const title = decodeHtmlEntities(item.snippet?.title ?? '');
        const desc = decodeHtmlEntities(item.snippet?.description ?? '');
        const channel = decodeHtmlEntities(item.snippet?.channelTitle ?? '');
        if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return false;
        return (
          isTextFamilySafe(title) &&
          isTextFamilySafe(desc) &&
          isTextFamilySafe(channel)
        );
      })
      .map((item) => {
        const videoId = item.id!.videoId!;
        const title = decodeHtmlEntities(item.snippet?.title ?? 'Full-Length Video');
        const channelTitle = decodeHtmlEntities(item.snippet?.channelTitle ?? 'YouTube');
        const thumbnailUrl =
          item.snippet?.thumbnails?.high?.url ||
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.default?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        return {
          videoId,
          title,
          channelTitle,
          thumbnailUrl,
          publishedAt: item.snippet?.publishedAt ?? '',
        };
      });

    if (safeVideos.length > 0) {
      setCached(cacheKey, safeVideos, YT_CACHE_TTL);
    }
    return { videos: safeVideos };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      return { videos: [] };
    }
    return {
      videos: [],
      error: 'Could not reach YouTube Data API v3. Using backup safe embed.',
    };
  }
}

export async function verifyYouTubeApiKey(
  apiKey: string
): Promise<{ ok: boolean; message: string }> {
  const key = apiKey.trim();
  if (!key) {
    return { ok: false, message: 'Enter a YouTube Data API v3 key to verify.' };
  }
  const result = await searchYouTubeLongVideos('Big Buck Bunny full movie', key, undefined, 2);
  if (result.error) {
    return { ok: false, message: result.error };
  }
  return {
    ok: true,
    message: `Connected to YouTube Data API v3 (videoDuration=long & safeSearch=strict active). Found ${result.videos.length} full-length matches.`,
  };
}
