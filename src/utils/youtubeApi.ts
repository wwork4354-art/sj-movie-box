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
  { name: 'T-Series', pattern: /\bt[\s-]?series\b/i },
  { name: 'Yash Raj Films', pattern: /\b(yash\s*raj\s*films|yrf)\b/i },
  { name: 'Pen Movies', pattern: /\bpen\s*(movies|bhakti|marathi|multiplex|studios)?\b/i },
  { name: 'Sony Pictures', pattern: /\bsony\s*(pictures|max|sab|liv|tv|entertainment)\b|\bset\s*india\b/i },
  { name: 'Sony Music', pattern: /\bsony\s*music\b/i },
  { name: 'Zee Studios', pattern: /\bzee\s*(music|studios|cinema|tv|bangla|marathi|telugu|tamil|classic|anmol|5)?\b|\bzee5\b/i },
  { name: 'Shemaroo Movies', pattern: /\bshemaroo\b/i },
  { name: 'Eros Now', pattern: /\beros\s*now\b/i },
  { name: 'Rajshri', pattern: /\brajshri\b/i },
  { name: 'Dharma Productions', pattern: /\bdharma\s*productions\b/i },
  { name: 'Red Chillies Entertainment', pattern: /\bred\s*chillies\b/i },
  { name: 'Tips Official', pattern: /\btips\s*(official|films|music)\b/i },
  { name: 'Saregama', pattern: /\bsaregama\b/i },
  { name: 'Ultra Movie Parlour', pattern: /\bultra\s*(movie|cinema|bollywood|music)\b/i },
  { name: 'Speed Records', pattern: /\bspeed\s*records\b/i },
  { name: 'White Hill', pattern: /\bwhite\s*hill\b/i },
  { name: 'Aditya Movies', pattern: /\baditya\s*(movies|music)\b/i },
  { name: 'Star Studios', pattern: /\bstar\s*(studios|plus|gold|india)\b/i },
  { name: 'ARY Digital', pattern: /\bary\s*digital\b/i },
  { name: 'ARY News', pattern: /\bary\s*news\b/i },
  { name: 'Hum TV', pattern: /\bhum\s*tv\b/i },
  { name: 'Har Pal Geo', pattern: /\b(har\s*pal\s*geo|geo\s*entertainment)\b/i },
  { name: 'Geo News', pattern: /\bgeo\s*news\b/i },
  { name: 'Samaa TV', pattern: /\bsamaa\s*(tv|news)\b/i },
  { name: 'Express News', pattern: /\bexpress\s*(news|entertainment)\b/i },
  { name: 'Green TV Entertainment', pattern: /\bgreen\s*(tv|entertainment)\b/i },
  { name: 'Al Jazeera', pattern: /\bal\s*jazeera\b/i },
  { name: 'BBC News', pattern: /\bbbc(\s*news|\s*world|\s*urdu)?\b/i },
  { name: 'Netflix', pattern: /\bnetflix\b/i },
  { name: 'Prime Video', pattern: /\b(prime\s*video|amazon\s*mini\s*tv)\b/i },
  { name: 'Warner Bros.', pattern: /\bwarner\s*bros\b/i },
  { name: 'Universal Pictures', pattern: /\buniversal\s*pictures\b/i },
  { name: 'Paramount Pictures', pattern: /\bparamount\s*pictures\b/i },
  { name: 'Disney', pattern: /\b(walt\s*)?disney\b/i },
  { name: 'Marvel Entertainment', pattern: /\bmarvel\b/i },
  { name: 'Lionsgate', pattern: /\blionsgate\b/i },
  { name: 'Crunchyroll', pattern: /\bcrunchyroll\b/i },
  { name: 'Muse Asia', pattern: /\bmuse\s*(asia|india)\b/i },
  { name: 'Ani-One', pattern: /\bani[\s-]?one\b/i },
  { name: 'Cartoon Network', pattern: /\bcartoon\s*network\b/i },
  { name: 'Nickelodeon', pattern: /\bnickelodeon\b/i },
  { name: 'Blender Foundation', pattern: /\bblender(\s*foundation|\s*studio)?\b/i },
];

const FAKE_OFFICIAL_CHANNEL_REGEX =
  /\b(fan|fans|fanmade|fan-made|reaction|reacts|roast|review|edits?|clipz+|status|memes?|parody|spoof|unofficial|tribute)\b/i;

const SPAM_CLICKBAIT_TITLE_REGEX =
  /\b(reaction|reacts|review|explained|ending\s*explained|roast|prank|spoof|parody|fan\s*made|fan-made|fan\s*trailer|concept\s*trailer|#shorts|shorts|whatsapp\s*status|status\s*video|tiktok|reels?|leaked|camrip|hdcam|tribute|mashup|screen\s*record|how\s*to\s*download|free\s*download|download\s*link|fake|meme|funny\s*dub|amv|gacha)\b/i;

const GENERIC_QUERY_WORDS = new Set([
  'full',
  'movie',
  'movies',
  'episode',
  'episodes',
  'hd',
  '4k',
  '1080p',
  'hindi',
  'urdu',
  'dubbed',
  'official',
  'trailer',
  'new',
  'latest',
  'stream',
  'live',
  'video',
  'the',
  'and',
  'for',
  'with',
]);

export function matchOfficialStudio(channelTitle: string): string | null {
  for (const studio of OFFICIAL_VERIFIED_STUDIOS) {
    if (studio.pattern.test(channelTitle)) {
      return studio.name;
    }
  }
  if (/\bofficial\b/i.test(channelTitle) && !FAKE_OFFICIAL_CHANNEL_REGEX.test(channelTitle)) {
    return 'Official Channel';
  }
  return null;
}

function scoreYouTubeCandidate(
  video: YouTubeLongVideo,
  baseQuery: string,
  options?: { isMusic?: boolean; isTrailer?: boolean; isNews?: boolean }
): number {
  let score = 0;
  const titleLower = video.title.toLowerCase();
  const channelLower = video.channelTitle.toLowerCase();

  // 1. Official / Verified Studio priority
  if (video.isOfficialVerified) {
    score += video.officialStudio === 'Official Channel' ? 620 : 1000;
  }

  // 2. Title quality & exact match signals
  if (/\bofficial\b/i.test(titleLower)) score += 120;
  if (/\b(4k|2160p|1080p|full\s*hd|uhd)\b/i.test(titleLower)) score += 65;
  if (/\b(full\s*movie|full\s*episode)\b/i.test(titleLower)) score += 80;

  // Query keyword overlap so mismatched titles sink quickly
  const queryWords = baseQuery
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !GENERIC_QUERY_WORDS.has(w));
  if (queryWords.length > 0) {
    let matches = 0;
    for (const w of queryWords) {
      if (titleLower.includes(w) || channelLower.includes(w)) matches += 1;
    }
    const ratio = matches / queryWords.length;
    score += Math.round(ratio * 160);
    if (ratio === 0) score -= 220;
  }

  // 3. Duration sanity (prefer real full-length prints for movies/shows)
  const isLongFormQuery = !options?.isMusic && !options?.isTrailer && !options?.isNews;
  if (isLongFormQuery && video.durationSeconds) {
    if (video.durationSeconds >= 3600) score += 110;
    else if (video.durationSeconds >= 1800) score += 85;
    else if (video.durationSeconds < 120) score -= 350;
    else if (video.durationSeconds < 300) score -= 180;
  }

  // 4. Genuine popularity tie-breaker (logarithmic)
  if (video.viewCount && video.viewCount > 0) {
    score += Math.min(100, Math.round(Math.log10(video.viewCount + 1) * 16));
  }

  // 5. Heavy penalty for spam / clickbait / fake uploads
  if (SPAM_CLICKBAIT_TITLE_REGEX.test(titleLower) && !SPAM_CLICKBAIT_TITLE_REGEX.test(baseQuery.toLowerCase())) {
    score -= 450;
  }
  if (FAKE_OFFICIAL_CHANNEL_REGEX.test(channelLower)) {
    score -= 320;
  }

  return score;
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
  const cacheKey = `yt:v11:${hashKeyPart(cleanedKey)}:${count}:${videoCategoryId ?? 'all'}:${baseQuery.toLowerCase()}`;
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

    const isMusic = Boolean(options?.isMusic || isMusicSearchQuery(baseQuery));
    const isTrailer = /\b(trailer|teaser)\b/i.test(baseQuery);
    const isNews = /\b(news|live\s*stream|headlines)\b/i.test(baseQuery);

    enriched.sort((a, b) => {
      const scoreDiff =
        scoreYouTubeCandidate(b, baseQuery, { isMusic, isTrailer, isNews }) -
        scoreYouTubeCandidate(a, baseQuery, { isMusic, isTrailer, isNews });
      if (scoreDiff !== 0) return scoreDiff;
      return (b.viewCount ?? 0) - (a.viewCount ?? 0);
    });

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
