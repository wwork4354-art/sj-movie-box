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

export interface YouTubeSearchOptions {
  videoDefinition?: 'any' | 'high' | 'standard';
  prefer4K?: boolean;
  videoDuration?: 'any' | 'long' | 'medium' | 'short';
  videoCategoryId?: string;
  isMusic?: boolean;
}

const MUSIC_QUERY_REGEX =
  /\b(song|songs|music|audio|naat|naats|qawwali|qawwalis|nasheed|ghazal|surah|quran|lyrics?|soundtrack|ost)\b/i;

export function isMusicSearchQuery(query: string): boolean {
  return MUSIC_QUERY_REGEX.test(query.trim());
}

const ANTI_FAKE_QUERY_EXCLUSIONS =
  '-cam -hdcam -print -fanmade -spoof -trailer -teaser -review -explained -status -shorts';

const LOW_QUALITY_OR_FAKE_REGEX =
  /\b(cam\s*rip|hdcam|hdts|ts\s*print|pre\s*dvd|dvdscr|hall\s*print|theatre\s*print|theater\s*print|fan\s*made|fanmade|spoof|trailer|teaser|review|explained|whatsapp\s*status|full\s*movie\s*fact|#shorts|reaction)\b/i;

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

function detectYouTubeDefinitionLabel(title: string, videoDefinition: string): string | undefined {
  if (/\b(4k|2160p|uhd|ultra\s*hd)\b/i.test(title)) return '4K UHD';
  if (/\b(1080p|full\s*hd|fhd)\b/i.test(title)) return '1080p FHD';
  if (/\b(720p|hd)\b/i.test(title) || videoDefinition === 'high') return 'HD';
  return undefined;
}

/**
 * Searches YouTube Data API v3 strictly for genuine, official HD, embeddable, family-safe, LONG (>20 min) videos.
 * Always enforces: part=snippet, type=video, videoDefinition=high, videoEmbeddable=true, videoSyndicated=true, safeSearch=strict.
 * Excludes cam-rips, fan-made uploads, trailers, teasers, reviews, explained clips, status clips, and Shorts.
 * Boosts verified official studio channels first and tags them for the "Official Verified HD" badge.
 */
export async function searchYouTubeLongVideos(
  query: string,
  apiKey: string,
  signal?: AbortSignal,
  maxResults = 10,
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

  const prefer4K = Boolean(options?.prefer4K);
  const isMusic = Boolean(options?.isMusic) || isMusicSearchQuery(baseQuery);
  const videoDuration: 'any' | 'long' | 'medium' | 'short' =
    options?.videoDuration ?? (isMusic ? 'any' : 'long');
  const videoCategoryId = options?.videoCategoryId ?? (isMusic ? '10' : undefined);

  // Strictly enforce videoDefinition=high to block low-quality cam-rips and blurry uploads
  const videoDefinition = 'high';
  const withQuality =
    prefer4K && !/\b(4k|2160p|uhd|ultra\s*hd)\b/i.test(baseQuery)
      ? `${baseQuery} 4K Ultra HD`
      : baseQuery;
  const effectiveQuery = `${withQuality} ${ANTI_FAKE_QUERY_EXCLUSIONS}`;

  const cacheKey = `yt:v3:${hashKeyPart(cleanedKey)}:${maxResults}:${videoDuration}:${videoCategoryId ?? 'all'}:${videoDefinition}:${prefer4K ? '4k' : 'hd'}:${withQuality.toLowerCase()}`;
  const cached = getCached<YouTubeLongVideo[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { videos: cached };
  }

  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoDuration,
    videoDefinition,
    videoEmbeddable: 'true',
    videoSyndicated: 'true',
    safeSearch: 'strict',
    maxResults: String(maxResults),
    q: effectiveQuery,
    key: cleanedKey,
  });
  if (videoCategoryId) {
    params.set('videoCategoryId', videoCategoryId);
  }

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
        if (LOW_QUALITY_OR_FAKE_REGEX.test(title)) return false;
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
        const officialStudio = matchOfficialStudio(channelTitle);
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
          definitionLabel: detectYouTubeDefinitionLabel(title, videoDefinition),
          isOfficialVerified: Boolean(officialStudio),
          officialStudio: officialStudio ?? undefined,
        };
      });

    // Double-check embeddability via videos?part=status so stale search results with disabled embeds are dropped
    let embeddableVideos = safeVideos;
    if (safeVideos.length > 0) {
      const verifiedSet = await verifyEmbeddableYouTubeIds(
        safeVideos.map((v) => v.videoId),
        cleanedKey,
        signal
      );
      if (verifiedSet) {
        embeddableVideos = safeVideos.filter((v) => verifiedSet.has(v.videoId));
      }
    }

    // Always rank verified official studio uploads first, then 4K / 1080p FHD resolution signals
    const defRank = (v: YouTubeLongVideo) => {
      if (v.definitionLabel === '4K UHD') return 3;
      if (v.definitionLabel === '1080p FHD') return 2;
      if (v.definitionLabel === 'HD') return 1;
      return 0;
    };
    embeddableVideos.sort((a, b) => {
      const aOfficial = a.isOfficialVerified ? 1 : 0;
      const bOfficial = b.isOfficialVerified ? 1 : 0;
      if (aOfficial !== bOfficial) return bOfficial - aOfficial;
      if (prefer4K) return defRank(b) - defRank(a);
      return defRank(b) - defRank(a);
    });

    if (embeddableVideos.length > 0) {
      setCached(cacheKey, embeddableVideos, YT_CACHE_TTL);
    }
    return { videos: embeddableVideos };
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

interface YouTubeVideosStatusResponse {
  items?: {
    id?: string;
    status?: {
      embeddable?: boolean;
      privacyStatus?: string;
      uploadStatus?: string;
    };
  }[];
}

/**
 * Verifies with YouTube Data API v3 `videos?part=status` that the given video IDs are
 * public, processed, and explicitly allow external website embedding (`status.embeddable === true`).
 * Returns null if the verification request fails so callers can gracefully retain search results.
 */
export async function verifyEmbeddableYouTubeIds(
  videoIds: string[],
  apiKey: string,
  signal?: AbortSignal
): Promise<Set<string> | null> {
  const key = apiKey.trim();
  const uniqueIds = Array.from(new Set(videoIds.filter((id) => /^[a-zA-Z0-9_-]{11}$/.test(id)))).slice(
    0,
    50
  );
  if (!key || uniqueIds.length === 0) return null;

  try {
    const params = new URLSearchParams({
      part: 'status',
      id: uniqueIds.join(','),
      key,
    });
    const res = await fetch(`${YT_API_BASE}/videos?${params.toString()}`, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as YouTubeVideosStatusResponse;
    const items = Array.isArray(data.items) ? data.items : [];
    const allowed = new Set<string>();
    for (const item of items) {
      if (
        item.id &&
        item.status?.embeddable === true &&
        item.status?.privacyStatus === 'public' &&
        (item.status?.uploadStatus === undefined || item.status?.uploadStatus === 'processed')
      ) {
        allowed.add(item.id);
      }
    }
    return allowed;
  } catch {
    return null;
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
    message: `Connected to YouTube Data API v3 (videoEmbeddable=true, videoDuration=long & safeSearch=strict active). Found ${result.videos.length} embeddable full-length matches.`,
  };
}
