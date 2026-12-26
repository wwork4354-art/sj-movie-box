import type { YouTubeLongVideo } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { isTextFamilySafe } from './safeFilter';
import { cleanRequestedTitle, isUnwantedCartoonResult, scoreTitleMatch } from './titleMatch';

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

const ANTI_FAKE_QUERY_EXCLUSIONS =
  '-cam -hdcam -print -fanmade -spoof -trailer -teaser -review -explained -status -shorts';

const LOW_QUALITY_OR_FAKE_REGEX =
  /\b(cam\s*rip|hdcam|hdts|ts\s*print|pre\s*dvd|dvdscr|hall\s*print|theatre\s*print|theater\s*print|fan\s*made|fanmade|spoof|trailer|teaser|review|explained|whatsapp\s*status|full\s*movie\s*fact|#shorts|reaction|slide\s*show|photo\s*gallery|movie\s*story\s*in\s*hindi|story\s*explained|audio\s*commentary|voiceover\s*review)\b/i;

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

interface ScoredYouTubeVideo extends YouTubeLongVideo {
  _titleScore: number;
  _exactPhrase: boolean;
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
    const res = await fetch(`${YT_API_BASE}/videos?${params.toString()}`, { signal });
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

function getDurationRankTier(durationSeconds: number, isMusic: boolean): number {
  const mins = durationSeconds / 60;
  if (isMusic) {
    // Songs / Music / Naat / Qawwali: 2–10 min official uploads FIRST
    if (mins >= 2 && mins <= 10) return 4;
    if (mins >= 1 && mins <= 15) return 3;
    if (durationSeconds === 0) return 2;
    return 1;
  }
  // Movies & Dramas: 80+ min (1.3 to 4+ hours) FIRST, ahead of 20-30 min clips!
  if (mins >= 80) return 4;
  if (mins >= 40) return 3;
  if (mins >= 18) return 2;
  if (durationSeconds === 0) return 2;
  return 1;
}

/**
 * Dual YouTube Discovery:
 * Queries YouTube Data API v3 (`maxResults=25`, WITHOUT `videoEmbeddable=true` or `videoDuration=long`)
 * and fetches `snippet,contentDetails,statistics,status` in one batched `videos` request so real
 * high-view uploads are discovered even when third-party embedding is restricted.
 *
 * Quality & Fake-Upload Guards:
 * 1. Spelling-tolerant title verification (e.g. "Pushpa" matches "Puspa", "2" matches "II").
 * 2. Blocks fake 60+ min slideshow/commentary uploads (< 100,000 views unless verified official studio).
 * 3. Movies & Dramas: Ranks 80+ min full-length uploads FIRST by highest `viewCount`.
 * 4. Songs & Music: Ranks 2–10 min official uploads FIRST by highest `viewCount`.
 */
export async function searchYouTubeLongVideos(
  query: string,
  apiKey: string,
  signal?: AbortSignal,
  maxResults = 12,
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
  const videoCategoryId = options?.videoCategoryId ?? (isMusic ? '10' : undefined);
  const strictExactTitle = options?.strictExactTitle !== false;
  const targetTitle = cleanRequestedTitle(options?.expectedTitle || baseQuery);

  const hasFormatWord =
    /\b(full\s*movie|full\s*episode|episode|drama|cartoon|series|season|trailer)\b/i.test(
      baseQuery
    );
  const qualitySuffix =
    prefer4K && !/\b(4k|2160p|uhd|ultra\s*hd)\b/i.test(baseQuery) ? ' 4K Ultra HD' : '';
  const contextSuffix = isMusic || hasFormatWord ? '' : ' full movie';
  // Clean unquoted query lets YouTube return real top results even with spelling tweaks ("Puspa 2" <-> "Pushpa 2")
  const effectiveQuery = `${targetTitle || baseQuery}${contextSuffix}${qualitySuffix} ${ANTI_FAKE_QUERY_EXCLUSIONS}`.trim();

  const cacheKey = `yt:v8:${hashKeyPart(cleanedKey)}:${maxResults}:${videoCategoryId ?? 'all'}:${prefer4K ? '4k' : 'hd'}:${isMusic ? 'music' : 'movie'}:${strictExactTitle ? 'strict' : 'loose'}:${targetTitle.toLowerCase()}`;
  const cached = getCached<YouTubeLongVideo[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { videos: cached };
  }

  try {
    // 1) Dual Discovery: fetch Top 25 safe results WITHOUT forcing videoEmbeddable=true or videoDuration=long
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      safeSearch: 'strict',
      maxResults: '25',
      q: effectiveQuery,
      key: cleanedKey,
    });
    if (videoCategoryId) {
      params.set('videoCategoryId', videoCategoryId);
    }

    const res = await fetch(`${YT_API_BASE}/search?${params.toString()}`, { signal });
    const data = (await res.json()) as YouTubeSearchResponse;

    if (!res.ok || data.error) {
      return {
        videos: [],
        error: data.error?.message || `YouTube API returned status ${res.status}`,
      };
    }

    const items = Array.isArray(data.items) ? data.items : [];
    const byId = new Map<string, ScoredYouTubeVideo>();

    for (const item of items) {
      const videoId = item.id?.videoId;
      const title = decodeHtmlEntities(item.snippet?.title ?? '');
      const desc = decodeHtmlEntities(item.snippet?.description ?? '');
      const channel = decodeHtmlEntities(item.snippet?.channelTitle ?? '');
      if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) continue;
      if (LOW_QUALITY_OR_FAKE_REGEX.test(title)) continue;
      if (!isTextFamilySafe(title) || !isTextFamilySafe(desc) || !isTextFamilySafe(channel)) {
        continue;
      }
      if (isUnwantedCartoonResult(targetTitle, title)) {
        continue;
      }

      const match = scoreTitleMatch(targetTitle, title);
      if (strictExactTitle && !match.matched) {
        continue;
      }

      const officialStudio = matchOfficialStudio(channel);
      const thumbnailUrl =
        item.snippet?.thumbnails?.high?.url ||
        item.snippet?.thumbnails?.medium?.url ||
        item.snippet?.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      const prev = byId.get(videoId);
      if (!prev || match.score > prev._titleScore) {
        byId.set(videoId, {
          videoId,
          title,
          channelTitle: channel,
          thumbnailUrl,
          publishedAt: item.snippet?.publishedAt ?? '',
          definitionLabel: detectYouTubeDefinitionLabel(title),
          isOfficialVerified: Boolean(officialStudio),
          officialStudio: officialStudio ?? undefined,
          _titleScore: match.score,
          _exactPhrase: match.exactPhrase,
        });
      }
    }

    const candidates = Array.from(byId.values());
    if (candidates.length === 0) {
      return { videos: [] };
    }

    // 2) Fetch exact duration, viewCount, definition & embeddability in ONE batched videos API call
    const detailsMap = await fetchVideoDetailsBatch(
      candidates.map((v) => v.videoId),
      cleanedKey,
      signal
    );

    const enriched: ScoredYouTubeVideo[] = [];
    for (const v of candidates) {
      const detail = detailsMap?.get(v.videoId);
      let isEmbeddable = true;
      if (detailsMap) {
        if (!detail) continue;
        const isPublic = detail.status?.privacyStatus === 'public';
        const processed =
          detail.status?.uploadStatus === undefined ||
          detail.status?.uploadStatus === 'processed';
        if (!isPublic || !processed) {
          continue;
        }
        // Keep high-view uploads even when third-party embedding is restricted so the player
        // can show the real YouTube thumbnail & 1-click watch button instead of a fake slideshow.
        isEmbeddable = detail.status?.embeddable !== false;
      }

      const durationSeconds = parseIsoDurationSeconds(detail?.contentDetails?.duration);
      const viewCount = Number(detail?.statistics?.viewCount ?? 0) || 0;

      // Block fake 60+ min slideshow/commentary uploads under 100,000 views unless verified official studio
      if (!isMusic && durationSeconds >= 3600 && !v.isOfficialVerified && viewCount < 100_000) {
        continue;
      }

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

    // 3) Smart Ranking:
    //    - Movies & Dramas: 80+ min (1.5–4h) full-length uploads FIRST, ahead of 20-30 min clips!
    //    - Songs & Music: 2–10 min official music uploads FIRST!
    //    - Within the same duration tier, prioritize VERIFIED OFFICIAL STUDIOS (Goldmines,
    //      Shemaroo, YRF, T-Series, Sony, Hum TV, ARY Digital, etc.) FIRST once main title words match,
    //      then highest viewCount, then exact phrase/title score, then embeddability, then resolution.
    const defRank = (v: YouTubeLongVideo) => {
      if (v.definitionLabel === '4K UHD') return 3;
      if (v.definitionLabel === '1080p FHD') return 2;
      if (v.definitionLabel === 'HD') return 1;
      return 0;
    };

    enriched.sort((a, b) => {
      const aTier = getDurationRankTier(a.durationSeconds ?? 0, isMusic);
      const bTier = getDurationRankTier(b.durationSeconds ?? 0, isMusic);
      if (bTier !== aTier) return bTier - aTier;

      const aOfficial = a.isOfficialVerified ? 1 : 0;
      const bOfficial = b.isOfficialVerified ? 1 : 0;
      if (bOfficial !== aOfficial) return bOfficial - aOfficial;

      const aViews = a.viewCount ?? 0;
      const bViews = b.viewCount ?? 0;
      if (bViews !== aViews) return bViews - aViews;

      if (b._exactPhrase !== a._exactPhrase) return b._exactPhrase ? 1 : -1;
      if (b._titleScore !== a._titleScore) return b._titleScore - a._titleScore;

      const aEmbed = a.embeddable !== false ? 1 : 0;
      const bEmbed = b.embeddable !== false ? 1 : 0;
      if (bEmbed !== aEmbed) return bEmbed - aEmbed;

      return defRank(b) - defRank(a);
    });

    const finalVideos: YouTubeLongVideo[] = enriched
      .slice(0, maxResults)
      .map(({ _titleScore: _ts, _exactPhrase: _ep, ...rest }) => rest);

    if (finalVideos.length > 0) {
      setCached(cacheKey, finalVideos, YT_CACHE_TTL);
    }
    return { videos: finalVideos };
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
  const result = await searchYouTubeLongVideos('Big Buck Bunny full movie', key, undefined, 2, {
    expectedTitle: 'Big Buck Bunny',
  });
  if (result.error) {
    return { ok: false, message: result.error };
  }
  return {
    ok: true,
    message: `Connected to YouTube Data API v3 (Dual Discovery, 100K+ fake-upload filter, fuzzy title match & safeSearch=strict active). Found ${result.videos.length} verified matches.`,
  };
}
