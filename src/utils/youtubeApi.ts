import type { YouTubeLongVideo } from '../types';
import {
  executeWithKeyRotation,
  parseApiKeyPool,
  reportStreamSource,
} from './apiOrchestrator';
import { getCached, setCached } from './cache';
import { fetchWithTimeout } from './resilientFetch';
import {
  computeMovieMinDurationSeconds,
  scoreDurationProximity,
} from './runtimeMatch';
import {
  isDisallowedFullMovieUpload,
  isFakePartOneLoop,
  isGenuineRealVideo,
  isTextFamilySafe,
} from './safeFilter';
import {
  isSouthIndianMovie,
  verifyAudioLanguage,
  type AudioLanguagePreference,
} from './audioLanguage';
import {
  cleanRequestedTitle,
  isUnwantedCartoonResult,
  scoreTitleMatch,
  verifyReleaseYear,
} from './titleMatch';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';
const YT_CACHE_TTL = 30 * 60 * 1000;

function getYoutubeEnvKeys(): Array<string | undefined> {
  return [
    import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined,
    import.meta.env.VITE_YOUTUBE_API_KEYS as string | undefined,
    import.meta.env.VITE_YOUTUBE_API_KEY_1 as string | undefined,
    import.meta.env.VITE_YOUTUBE_API_KEY_2 as string | undefined,
    import.meta.env.VITE_YOUTUBE_API_KEY_3 as string | undefined,
    import.meta.env.VITE_YOUTUBE_API_KEY_4 as string | undefined,
    import.meta.env.VITE_YOUTUBE_API_KEY_5 as string | undefined,
  ];
}

export function getYoutubeKeyPool(customKey?: string): string[] {
  return parseApiKeyPool(customKey, getYoutubeEnvKeys());
}

export function getEffectiveYoutubeApiKey(customKey?: string): string {
  const fromPrefs = customKey?.trim();
  if (fromPrefs) return fromPrefs;
  const pool = getYoutubeKeyPool();
  return pool[0] || '';
}

export function hasEnvYoutubeApiKey(): boolean {
  return getYoutubeKeyPool().length > 0;
}

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    publishedAt?: string;
    liveBroadcastContent?: string;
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
  snippet?: {
    description?: string;
    tags?: string[];
    defaultAudioLanguage?: string;
    defaultLanguage?: string;
  };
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
  minDurationSeconds?: number;
  videoCategoryId?: string;
  isMusic?: boolean;
  expectedTitle?: string;
  strictExactTitle?: boolean;
  releaseYear?: number;
  expectedRuntimeMinutes?: number | null;
  audioLanguage?: AudioLanguagePreference;
  isSouthIndian?: boolean;
  isDrama?: boolean;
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
  { name: 'Pen Movies', pattern: /\bpen\s*(movies|bhakti|marathi|multiplex|studios)\b/i },
  { name: 'Sony Pictures', pattern: /\bsony\s*(pictures|max|sab|liv|tv|entertainment|india)\b|\bset\s*india\b/i },
  { name: 'Sony Music', pattern: /\bsony\s*music\b/i },
  { name: 'Zee Music Company', pattern: /\bzee\s*music\b/i },
  { name: 'Zee Studios', pattern: /\bzee\s*(studios|cinema|tv|bangla|marathi|telugu|tamil|classic|anmol|5)\b|\bzee5\b/i },
  { name: 'Shemaroo Movies', pattern: /\bshemaroo\b/i },
  { name: 'Eros Now', pattern: /\beros\s*now\b/i },
  { name: 'Rajshri', pattern: /\brajshri\b/i },
  { name: 'Dharma Productions', pattern: /\bdharma\s*productions\b/i },
  { name: 'Red Chillies Entertainment', pattern: /\bred\s*chillies\b/i },
  { name: 'Tips Official', pattern: /\btips\s*(official|films|music)\b/i },
  { name: 'Saregama', pattern: /\bsaregama\b/i },
  { name: 'Ultra Movie Parlour', pattern: /\bultra\s*(movie\s*parlour|movie|cinema|bollywood|music)\b/i },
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
  { name: 'Green TV Entertainment', pattern: /\bgreen\s*(tv\s*entertainment|entertainment)\b/i },
  { name: 'Al Jazeera', pattern: /\bal\s*jazeera\b/i },
  { name: 'BBC News', pattern: /\bbbc(\s*news|\s*world|\s*urdu)\b/i },
  { name: 'Netflix', pattern: /^netflix(\s*india|\s*pakistan|\s*asia|\s*film|\s*family)?$/i },
  { name: 'Prime Video', pattern: /^(amazon\s*)?(prime\s*video|amazon\s*mini\s*tv)(\s*india|\s*pakistan|\s*uk|\s*us)?$/i },
  { name: 'Warner Bros.', pattern: /\bwarner\s*bros\b/i },
  { name: 'Universal Pictures', pattern: /\buniversal\s*pictures\b/i },
  { name: 'Paramount Pictures', pattern: /\bparamount\s*pictures\b/i },
  { name: 'Disney', pattern: /^(walt\s*)?disney(\s*studios|\s*india|\s*pictures|\s*plus|\s*animation|\s*channel)?$/i },
  { name: 'Marvel Entertainment', pattern: /\bmarvel(\s*entertainment|\s*studios)?\b/i },
  { name: 'Lionsgate', pattern: /\blionsgate\b/i },
  { name: 'Crunchyroll', pattern: /\bcrunchyroll\b/i },
  { name: 'Muse Asia', pattern: /\bmuse\s*(asia|india)\b/i },
  { name: 'Ani-One', pattern: /\bani[\s-]?one\b/i },
  { name: 'Cartoon Network', pattern: /\bcartoon\s*network\b/i },
  { name: 'Nickelodeon', pattern: /\bnickelodeon\b/i },
  { name: 'Blender Foundation', pattern: /^blender(\s*foundation|\s*studio)?$/i },
  { name: 'YouTube Movies', pattern: /^youtube\s*movies$/i },
  { name: 'Popcornflix', pattern: /\bpopcornflix\b/i },
  { name: 'FilmRise', pattern: /\bfilmrise\b/i },
  { name: 'Maverick Movies', pattern: /\bmaverick\s*movies\b/i },
  { name: 'Movie Central', pattern: /^movie\s*central$/i },
  { name: 'Shout! Studios', pattern: /\bshout!?\s*studios\b/i },
  { name: 'MGM', pattern: /\b(metro[\s-]?goldwyn[\s-]?mayer|\bmgm\b)/i },
  { name: '20th Century Studios', pattern: /\b20th\s*century\s*(studios|fox)\b/i },
  { name: 'A24', pattern: /^a24$/i },
  { name: 'MUBI', pattern: /^mubi$/i },
  { name: 'Sun NXT', pattern: /\bsun\s*(nxt|tv|pictures)\b/i },
  { name: 'atv', pattern: /^(kurulus\s*osman\s*urdu\s*by\s*atv|atv|atv\s*turkiye|atv\s*official)$/i },
  { name: 'TRT', pattern: /\btrt\s*(1|world|urdu|ertugul|ertugrul|television|arsiv)\b/i },
  { name: 'Classic Cinema', pattern: /^(classic\s*cinema|timeless\s*classic\s*movies|public\s*domain\s*movies)$/i },
];

const FAKE_OFFICIAL_CHANNEL_REGEX =
  /\b(fan|fans|fanmade|fan-made|reaction|reacts|roast|review|reviews|explained|recap|edits?|clipz+|status|memes?|parody|spoof|unofficial|tribute|hub|free\s*movies|full\s*movies\s*hd|reupload|re-upload|pirat|camrip|leaked)\b/i;

export function matchOfficialStudio(channelTitle: string): string | null {
  const cleaned = channelTitle.trim();
  if (!cleaned || FAKE_OFFICIAL_CHANNEL_REGEX.test(cleaned)) {
    return null;
  }
  for (const studio of OFFICIAL_VERIFIED_STUDIOS) {
    if (studio.pattern.test(cleaned)) {
      return studio.name;
    }
  }
  return null;
}

export async function verifyYouTubeVideoOEmbed(
  videoId: string,
  signal?: AbortSignal
): Promise<{ ok: boolean; title?: string; authorName?: string }> {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return { ok: false };
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetchWithTimeout(url, {}, 3500, signal);
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as { title?: string; author_name?: string };
    return {
      ok: true,
      title: data.title?.trim(),
      authorName: data.author_name?.trim(),
    };
  } catch {
    return { ok: false };
  }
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
      part: 'snippet,contentDetails,statistics,status',
      id: uniqueIds.join(','),
      key: apiKey,
    });
    const res = await fetchWithTimeout(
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
 * Direct YouTube Data API v3 search using true YouTube relevance ranking
 * (`order=relevance`, `type=video`, `videoEmbeddable=true`, `videoSyndicated=true`, `safeSearch=strict`).
 * Automatically rotates across all configured YouTube API keys on quota/rate limits.
 */
export async function searchYouTubeLongVideos(
  query: string,
  apiKey: string,
  signal?: AbortSignal,
  maxResults = 20,
  options?: YouTubeSearchOptions
): Promise<{ videos: YouTubeLongVideo[]; error?: string }> {
  const keyPool = getYoutubeKeyPool(apiKey);
  const baseQuery = query.trim();

  if (keyPool.length === 0) {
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
  const rawMinDurationSeconds = Math.max(0, options?.minDurationSeconds ?? 0);
  const expectedRuntimeMinutes = options?.expectedRuntimeMinutes ?? null;
  const minDurationSeconds =
    rawMinDurationSeconds >= 3600
      ? computeMovieMinDurationSeconds(expectedRuntimeMinutes, rawMinDurationSeconds)
      : rawMinDurationSeconds;
  const videoDurationParam =
    options?.videoDuration ?? (minDurationSeconds >= 1200 ? 'long' : undefined);
  const expectedTitle = options?.expectedTitle
    ? cleanRequestedTitle(options.expectedTitle)
    : '';
  const currentYear = new Date().getFullYear();
  const isRecentOttWindow =
    typeof options?.releaseYear === 'number' && options.releaseYear >= currentYear - 2;
  const releaseYear = options?.releaseYear;
  const audioLang = options?.audioLanguage ?? 'auto';
  const cacheKey = `yt:v21:${count}:${audioLang}:${options?.isSouthIndian ? 's' : 'g'}:${videoCategoryId ?? 'all'}:${videoDurationParam ?? 'any'}:${minDurationSeconds}:${expectedRuntimeMinutes ?? 'any'}:${releaseYear ?? 'any'}:${expectedTitle.toLowerCase() || 'any'}:${baseQuery.toLowerCase()}`;
  const cached = getCached<YouTubeLongVideo[]>(cacheKey);
  if (cached && cached.length > 0) {
    reportStreamSource('YouTube', 1, keyPool.length);
    return { videos: cached };
  }

  const rotated = await executeWithKeyRotation<YouTubeLongVideo[]>(
    'youtube',
    keyPool,
    signal,
    async (activeKey) => {
      const params = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        order: 'relevance',
        videoEmbeddable: 'true',
        videoSyndicated: 'true',
        safeSearch: 'strict',
        maxResults: String(count),
        q: baseQuery,
        key: activeKey,
      });
      if (videoDurationParam && videoDurationParam !== 'any') {
        params.set('videoDuration', videoDurationParam);
      }
      if (videoCategoryId) {
        params.set('videoCategoryId', videoCategoryId);
      }

      const res = await fetchWithTimeout(
        `${YT_API_BASE}/search?${params.toString()}`,
        {},
        4000,
        signal
      );

      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { ok: false, quotaOrAuthError: true, status: res.status };
      }

      const data = (await res.json()) as YouTubeSearchResponse;
      if (!res.ok || data.error) {
        const msg = (data.error?.message || '').toLowerCase();
        const isQuota =
          res.status === 403 ||
          res.status === 429 ||
          msg.includes('quota') ||
          msg.includes('limit') ||
          msg.includes('key');
        return { ok: false, quotaOrAuthError: isQuota, status: res.status };
      }

      const items = Array.isArray(data.items) ? data.items : [];
      const byId = new Map<
        string,
        { video: YouTubeLongVideo; titleScore: number; desc: string }
      >();

      for (const item of items) {
        const videoId = item.id?.videoId;
        const title = decodeHtmlEntities(item.snippet?.title ?? '');
        const desc = decodeHtmlEntities(item.snippet?.description ?? '');
        const channel = decodeHtmlEntities(item.snippet?.channelTitle ?? '');
        if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) continue;
        if (
          !isTextFamilySafe(title) ||
          !isTextFamilySafe(desc) ||
          !isTextFamilySafe(channel) ||
          !isGenuineRealVideo({ title, description: desc, channelTitle: channel })
        ) {
          continue;
        }

        // Reject live streams masquerading as full movies
        if (minDurationSeconds >= 2700 && item.snippet?.liveBroadcastContent && item.snippet.liveBroadcastContent !== 'none') {
          continue;
        }

        // Strictly block trailers, teasers, compilations, jukeboxes, reviews, interviews, BTS, promos, and shorts
        if (
          minDurationSeconds >= 2700 &&
          isDisallowedFullMovieUpload({ title, description: desc, channelTitle: channel })
        ) {
          continue;
        }

        const officialStudio = matchOfficialStudio(channel);

        // Require verified official studios/broadcasters when matching a specific full-length movie or drama
        if (minDurationSeconds >= 2700 && expectedTitle && !officialStudio) {
          continue;
        }

        let titleScore = 100;
        if (expectedTitle) {
          if (isUnwantedCartoonResult(expectedTitle, title)) continue;
          if (isFakePartOneLoop(title, expectedTitle)) continue;
          const match = scoreTitleMatch(expectedTitle, title);
          if (!match.matched) continue;

          // Verify release year against title and upload date (never accept wrong-era remakes or pre-release fakes)
          const yearCheck = verifyReleaseYear(options?.releaseYear, title, {
            publishedAt: item.snippet?.publishedAt,
          });
          if (!yearCheck.ok) continue;
          titleScore = match.score + (yearCheck.matchedYear ? 180 : 0);
        }

        if (!expectedTitle && !officialStudio && isFakePartOneLoop(title)) {
          continue;
        }
        const thumbnailUrl =
          item.snippet?.thumbnails?.high?.url ||
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.default?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        // Strict early audio language filter (skip Tamil/Telugu/Malayalam/Kannada when Hindi/Urdu is active)
        const isSouthCtx =
          Boolean(options?.isSouthIndian) ||
          isSouthIndianMovie({ title: expectedTitle || baseQuery, description: desc });
        if (!options?.isMusic && audioLang !== 'auto') {
          const earlyLangCheck = verifyAudioLanguage(
            { title, description: desc, channelTitle: channel },
            audioLang,
            {
              isSouthIndian: isSouthCtx,
              // Wait until full snippet.tags/description are fetched before strictly rejecting missing dub labels
              requireDubbedForSouth: false,
              isDrama: options?.isDrama,
            }
          );
          if (!earlyLangCheck.ok) {
            continue;
          }
        }

        if (!byId.has(videoId)) {
          byId.set(videoId, {
            titleScore,
            desc,
            video: {
              videoId,
              title: title || baseQuery,
              channelTitle: channel || 'YouTube',
              thumbnailUrl,
              publishedAt: item.snippet?.publishedAt ?? '',
              definitionLabel: detectYouTubeDefinitionLabel(title),
              isOfficialVerified: Boolean(officialStudio),
              officialStudio: officialStudio ?? undefined,
              embeddable: true,
            },
          });
        }
      }

      const candidates = Array.from(byId.values());
      if (candidates.length === 0) {
        return { ok: true, value: [] };
      }

      // Fetch duration, viewCount, definition & embeddability metadata
      const detailsMap = await fetchVideoDetailsBatch(
        candidates.map((c) => c.video.videoId),
        activeKey,
        signal
      );

      const scoredEnriched: { video: YouTubeLongVideo; rankScore: number }[] = [];
      for (const { video: v, titleScore, desc } of candidates) {
        const detail = detailsMap?.get(v.videoId);
        if (detail && detail.status?.privacyStatus && detail.status.privacyStatus !== 'public') {
          continue;
        }
        if (detail && detail.status?.uploadStatus && detail.status.uploadStatus !== 'processed') {
          continue;
        }

        const isEmbeddable = detail?.status?.embeddable !== false;
        if (!isEmbeddable) {
          continue;
        }
        const durationSeconds = parseIsoDurationSeconds(detail?.contentDetails?.duration);
        if (minDurationSeconds > 0) {
          if (!detailsMap || !durationSeconds) {
            continue;
          }
          if (durationSeconds < minDurationSeconds) {
            continue;
          }
          // Block all trailers, teasers, shorts, and clips under 45 minutes (2700s)
          if (minDurationSeconds >= 2700 && durationSeconds < 2700) {
            continue;
          }
          // For movie searches (3600+ seconds), strictly enforce 60+ minutes (3600s)
          if (minDurationSeconds >= 3600 && durationSeconds < 3600) {
            continue;
          }
        }
        const viewCount = Number(detail?.statistics?.viewCount ?? 0) || 0;

        // Require verified official channels for ALL full-length movie/drama searches
        if (minDurationSeconds >= 2700 && !v.isOfficialVerified) {
          continue;
        }
        // Extra guard: recent OTT-window releases (last 2 years) from unofficial uploads are always rejected
        if (minDurationSeconds >= 2700 && isRecentOttWindow && !v.isOfficialVerified) {
          continue;
        }

        const definitionLabel = detectYouTubeDefinitionLabel(
          v.title,
          detail?.contentDetails?.definition
        );

        const enrichedVideo: YouTubeLongVideo = {
          ...v,
          embeddable: isEmbeddable,
          definitionLabel,
          durationSeconds: durationSeconds > 0 ? durationSeconds : undefined,
          durationLabel: durationSeconds > 0 ? formatYouTubeDuration(durationSeconds) : undefined,
          viewCount: viewCount > 0 ? viewCount : undefined,
          viewCountLabel: formatViewCount(viewCount),
        };

        // Full audio language verification using snippet description, tags & defaultAudioLanguage
        let audioScoreDelta = 0;
        if (!options?.isMusic && audioLang !== 'auto') {
          const fullDesc = detail?.snippet?.description || desc;
          const tags = detail?.snippet?.tags ?? [];
          const defAudio = (detail?.snippet?.defaultAudioLanguage ?? '').toLowerCase();
          if (
            (audioLang === 'hi_ur' || audioLang === 'hi' || audioLang === 'ur') &&
            /^(ta|te|ml|kn)(-|$)/.test(defAudio)
          ) {
            continue;
          }
          const isSouthCtx =
            Boolean(options?.isSouthIndian) ||
            isSouthIndianMovie({
              title: expectedTitle || v.title,
              description: `${fullDesc} ${tags.join(' ')}`,
            });
          const langCheck = verifyAudioLanguage(
            {
              title: v.title,
              description: fullDesc,
              tags,
              channelTitle: v.channelTitle,
            },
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

        const officialBoost = enrichedVideo.isOfficialVerified ? 2000 : 0;
        const durationProximityBoost =
          minDurationSeconds >= 2700
            ? scoreDurationProximity(durationSeconds, expectedRuntimeMinutes)
            : 0;
        const fullMovieBonus = /\bfull\s*(movie|film|episode)\b/i.test(enrichedVideo.title)
          ? 220
          : 0;
        const hindiUrduBonus = /\b(hindi|urdu)\b/i.test(enrichedVideo.title) ? 150 : 0;
        const viewBonus =
          viewCount > 0 ? Math.min(200, Math.round(Math.log10(Math.max(10, viewCount)) * 25)) : 0;

        scoredEnriched.push({
          video: enrichedVideo,
          rankScore:
            titleScore +
            officialBoost +
            durationProximityBoost +
            fullMovieBonus +
            hindiUrduBonus +
            audioScoreDelta +
            viewBonus,
        });
      }

      const sorted = scoredEnriched
        .sort((a, b) => b.rankScore - a.rankScore)
        .map((entry) => entry.video);

      return { ok: true, value: sorted.slice(0, count) };
    }
  );

  const finalVideos = rotated.value ?? [];
  if (finalVideos.length > 0) {
    setCached(cacheKey, finalVideos, YT_CACHE_TTL);
    if (rotated.keyIndex) {
      reportStreamSource('YouTube', rotated.keyIndex, rotated.keyCount);
    }
  }
  return { videos: finalVideos };
}

/**
 * Searches YouTube in parallel for Official Trailers, Teasers, Movie Clips, Parts, and Official Songs/Jukeboxes
 * while strictly prioritizing the user's selected audio language (e.g. Hindi/Urdu instead of Tamil/Telugu).
 */
export async function searchYouTubeOfficialTrailerOrSongs(
  title: string,
  year: number | undefined,
  apiKey: string,
  signal?: AbortSignal,
  preferHindiUrdu = false,
  options?: {
    audioLanguage?: AudioLanguagePreference;
    isSouthIndian?: boolean;
    isDrama?: boolean;
  }
): Promise<YouTubeLongVideo[]> {
  const cleaned = cleanRequestedTitle(title) || title.trim();
  if (!cleaned) return [];
  const validYear =
    typeof year === 'number' && year >= 1920 && year <= new Date().getFullYear() ? String(year) : '';

  const effectiveLang: AudioLanguagePreference =
    options?.audioLanguage && options.audioLanguage !== 'auto'
      ? options.audioLanguage
      : preferHindiUrdu
        ? 'hi_ur'
        : 'auto';

  const langWord =
    effectiveLang === 'hi_ur'
      ? 'Hindi'
      : effectiveLang === 'hi'
        ? 'Hindi'
        : effectiveLang === 'ur'
          ? 'Urdu'
          : effectiveLang === 'ta'
            ? 'Tamil'
            : effectiveLang === 'te'
              ? 'Telugu'
              : effectiveLang === 'ml'
                ? 'Malayalam'
                : effectiveLang === 'kn'
                  ? 'Kannada'
                  : effectiveLang === 'en'
                    ? 'English'
                    : preferHindiUrdu
                      ? 'Hindi'
                      : '';

  const isSouthCtx = Boolean(options?.isSouthIndian) || isSouthIndianMovie({ title: cleaned });

  const trailerQuery = [cleaned, validYear, 'official trailer', langWord].filter(Boolean).join(' ');
  const clipsPartsQuery = [
    cleaned,
    validYear,
    options?.isDrama ? 'episode clips promo' : 'movie clips scenes part 1',
    langWord,
  ]
    .filter(Boolean)
    .join(' ');
  const songsQuery = [
    cleaned,
    validYear,
    langWord ? `official songs jukebox ${langWord}` : 'official soundtrack music video',
  ]
    .filter(Boolean)
    .join(' ');

  const commonOpts = {
    minDurationSeconds: 0,
    expectedTitle: cleaned,
    releaseYear: year,
    audioLanguage: effectiveLang,
    isSouthIndian: isSouthCtx,
    isDrama: options?.isDrama,
  };

  const [trailerRes, clipsRes, songsRes] = await Promise.allSettled([
    searchYouTubeLongVideos(trailerQuery, apiKey, signal, 8, commonOpts),
    searchYouTubeLongVideos(clipsPartsQuery, apiKey, signal, 8, commonOpts),
    searchYouTubeLongVideos(songsQuery, apiKey, signal, 8, commonOpts),
  ]);

  const trailerList = trailerRes.status === 'fulfilled' ? trailerRes.value.videos : [];
  const clipsList = clipsRes.status === 'fulfilled' ? clipsRes.value.videos : [];
  const songsList = songsRes.status === 'fulfilled' ? songsRes.value.videos : [];

  const combinedMap = new Map<string, YouTubeLongVideo>();
  for (const vid of [...trailerList, ...clipsList, ...songsList]) {
    if (!combinedMap.has(vid.videoId)) {
      combinedMap.set(vid.videoId, vid);
    }
  }
  const combined = Array.from(combinedMap.values());
  if (combined.length === 0) return [];

  // Score so genuine Official Trailers/Teasers appear first for auto-play,
  // followed by Parts/Clips/Scenes and Official Songs/Jukebox, preferring studio-verified & language-matched uploads.
  const scoreClip = (v: YouTubeLongVideo): number => {
    const t = v.title.toLowerCase();
    let score = 0;
    if (v.isOfficialVerified) score += 1200;
    if (/\bofficial\s*trailer\b/.test(t)) score += 900;
    else if (/\btrailer\b/.test(t)) score += 650;
    else if (/\bofficial\s*teaser\b/.test(t)) score += 600;
    else if (/\bteaser\b/.test(t)) score += 450;
    else if (/\bpart\s*(1|2|one|two)\b/.test(t)) score += 400;
    else if (/\b(jukebox|full\s*album|official\s*(song|video|music|lyrical))\b/.test(t)) score += 320;
    else if (/\b(clip|scene|promo|glimpse)\b/.test(t)) score += 260;

    if (
      (effectiveLang === 'hi_ur' || effectiveLang === 'hi' || effectiveLang === 'ur') &&
      /\b(hindi|urdu)\b/.test(t)
    ) {
      score += 350;
    }
    if ((v.durationSeconds ?? 0) >= 60 && (v.durationSeconds ?? 0) <= 300) {
      // Ideal trailer length bonus
      score += 80;
    }
    return score;
  };

  return combined.sort((a, b) => scoreClip(b) - scoreClip(a)).slice(0, 16);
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
