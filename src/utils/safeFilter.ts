import type { M3UChannel, MediaItem } from '../types';

/**
 * Strict 100% family-friendly filter.
 * Always enforced across TMDB calls, search queries, music searches, and custom stream metadata.
 */
const BLOCKED_KEYWORDS: readonly string[] = [
  'porn',
  'porno',
  'pornography',
  'xxx',
  'nsfw',
  'hentai',
  'erotic',
  'erotica',
  'explicit',
  'nude',
  'nudity',
  'naked',
  'sex',
  'sexual',
  'sexuality',
  'adult only',
  '18+',
  'x-rated',
  'nc-17',
  'nc17',
  'r-18',
  'r18',
  'softcore',
  'hardcore',
  'playboy',
  'stripper',
  'striptease',
  'escort',
  'fetish',
  'bdsm',
  'brothel',
  'camgirl',
  'onlyfans',
  'uncensored',
  'gore',
  'splatter',
  'snuff',
  'ecchi',
  'harem',
  'milf',
  'seduction',
  'lust',
  'boobs',
  'breasts',
  'bikini contest',
  'intimate scene',
  'hot scene',
  'bold scene',
  'kissing scene',
  'item song',
];

const BLOCKED_REGEX = new RegExp(
  `\\b(${BLOCKED_KEYWORDS.map((kw) => kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`,
  'i'
);

export function isTextFamilySafe(text: string | undefined | null): boolean {
  if (!text) return true;
  const normalized = text.toLowerCase();
  if (normalized.includes('18+') || normalized.includes('xxx') || normalized.includes('nsfw')) {
    return false;
  }
  return !BLOCKED_REGEX.test(normalized);
}

const FAKE_OR_UNOFFICIAL_PHRASES: readonly string[] = [
  'fan made',
  'fan-made',
  'fanmade',
  'concept trailer',
  'teaser concept',
  'ai trailer',
  'ai movie',
  'ai full movie',
  'ai film',
  'ai version',
  'ai remake',
  'ai generated',
  'ai-generated',
  'created with ai',
  'made with ai',
  'xrecorder',
  'az screen recorder',
  'mobizen',
  'du recorder',
  'bandicam',
  'screenrecorder',
  'screen recorder',
  'screen recording',
  'photo slideshow',
  'slideshow',
  'clickbait',
  '10 second clip',
  'ending explained',
  'dp movie reviews',
  'fumes by happy',
  'tristow movies',
  'full movie loop',
  '1 hour loop',
  '2 hour loop',
  '3 hour loop',
  'how to watch',
  'download link in',
  '#shorts',
];

const FAKE_OR_UNOFFICIAL_WORD_REGEX =
  /\b(fan\s*made|fanmade|concept|concept\s*trailer|teaser\s*concept|ai\s*trailer|ai\s*generated|ai\s*(?:full\s*)?(?:movie|film|remake|version)|xrecorder|screen\s*record(?:er|ing)?|mobizen|bandicam|slideshow|clickbait|fake|spoof|parody|reactions?|reviews?|ending\s*explained|explained|shorts?|status|edits?|loop|looped|looping|scam|prank|fumes|tristow)\b/i;

const FAKE_PART1_LOOP_REGEX =
  /\bpart\s*0?1\b.*\b(loop|status|clip|cuts?|teaser|promo|shorts?|fake|scam)\b|\b(loop|1\s*hour|2\s*hour|3\s*hour)\b.*\bpart\s*0?1\b/i;

/**
 * Rejects fan-made, AI-generated, concept trailers, reactions, reviews, shorts, status edits,
 * fake channels (e.g. DP Movie Reviews, FUMES BY HAPPY, TRISTOW Movies), and looped/scam uploads
 * so only genuine original movies, dramas, and official uploads appear.
 */
export function isGenuineRealVideo(input: {
  title?: string | null;
  description?: string | null;
  channelTitle?: string | null;
}): boolean {
  const combined = [input.title, input.description, input.channelTitle]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  if (!combined) return true;

  for (const phrase of FAKE_OR_UNOFFICIAL_PHRASES) {
    if (combined.includes(phrase)) return false;
  }
  if (FAKE_PART1_LOOP_REGEX.test(combined)) {
    return false;
  }
  return !FAKE_OR_UNOFFICIAL_WORD_REGEX.test(combined);
}

const DISALLOWED_FULL_MOVIE_PHRASES: readonly string[] = [
  'official trailer',
  'concept trailer',
  'teaser trailer',
  'theatrical trailer',
  'first look',
  'motion poster',
  'trailer launch',
  'audio launch',
  'press meet',
  'success meet',
  'behind the scenes',
  'making of',
  'best scenes',
  'comedy scenes',
  'action scenes',
  'fight scene',
  'climax scene',
  'deleted scenes',
  'back to back',
  'all songs',
  'audio jukebox',
  'video jukebox',
  'full album',
  'non stop',
  'non-stop',
  'box office',
  'ending explained',
  'movie review',
  'movie recap',
  'story explained',
  'movie facts',
  'easter eggs',
  'full screen status',
  'whatsapp status',
  'how to watch',
  'watch online free',
  'download link',
  'section 1',
  'fan made',
  'fan-made',
  'ai generated',
  'ai-generated',
  'ai movie',
  'ai full movie',
  'ai film',
  'ai version',
  'ai remake',
  'created with ai',
  'made with ai',
  'ai trailer',
  'live stream',
  'premiere countdown',
  'concept trailer',
  'full movie link',
  'theatre print',
  'theater print',
  'hall print',
  'camera print',
  'screen recording',
  'screen record',
  'screenrecorder',
  'xrecorder',
  'mobizen',
  'du recorder',
  'bandicam',
  'slideshow',
  'clickbait',
  'leaked print',
];

const DISALLOWED_FULL_MOVIE_REGEX =
  /\b(trailers?|teasers?|glimpse|promo|promos|preview|previews|compilation|compilations|mashup|mashups|nonstop|jukebox|soundtrack|ost|bgm|ringtone|marathon|recap|summary|breakdown|analysis|podcast|interview|interviews|bts|roast|reviews?|explained|tribute|reaction|reactions|spoof|parody|shorts?|clips?|short\s*clip|scene|scenes|dialogue|dialogues|mimicry|countdown|fake|scam|loop|looped|status|edit|edits|24\/7|camrip|hdcam|dvdrip|hdrip|telesync|reupload|re-upload|leaked|concept|xrecorder|slideshow|clickbait|screenrecord(?:er|ing)?|mobizen|bandicam)\b|#(trailers?|teasers?|promos?|clips?|scenes?|reviews?|explained|status|shorts?)\b|(official|movie|full)(trailer|teaser|promo|clip|scene|review|explained|status|shorts)\b/i;

/**
 * Strictly rejects trailers, teasers, compilations, jukeboxes, reviews, interviews, BTS,
 * promotional clips, and fake/looped uploads when verifying a genuine full-length movie or drama.
 * Does NOT run on metadata titles so genuine TMDB cards (e.g. "The Interview") stay visible.
 */
export function isDisallowedFullMovieUpload(input: {
  title?: string | null;
  description?: string | null;
  channelTitle?: string | null;
}): boolean {
  const titleLower = (input.title ?? '').toLowerCase();
  const combined = [input.title, input.channelTitle].filter(Boolean).join(' ').toLowerCase();
  if (!combined) return false;

  for (const phrase of DISALLOWED_FULL_MOVIE_PHRASES) {
    if (combined.includes(phrase)) return true;
  }
  if (DISALLOWED_FULL_MOVIE_REGEX.test(titleLower)) {
    return true;
  }
  return false;
}

/**
 * Blocks fake "part 1" split/loop uploads whenever the user's requested title
 * did not explicitly ask for Part 1 / Chapter 1.
 */
export function isFakePartOneLoop(
  candidateTitle: string,
  expectedTitle?: string | null
): boolean {
  if (!candidateTitle) return false;
  const candLower = candidateTitle.toLowerCase();
  const expLower = (expectedTitle ?? '').toLowerCase();
  const candHasPartOne = /\bpart\s*[-:]?\s*0?1\b/i.test(candLower);
  if (!candHasPartOne) return false;
  if (/\b(part\s*[-:]?\s*0?1|part\s*i\b|chapter\s*0?1|the\s+rise)\b/i.test(expLower)) {
    return false;
  }
  return true;
}

/**
 * Excludes unreleased future placeholder titles (e.g. upcoming 2027 concepts that have no full movie yet).
 */
export function isReleasedContent(
  releaseDate?: string | null,
  year?: number | null
): boolean {
  const now = new Date();
  const currentYear = now.getFullYear();
  if (typeof year === 'number' && Number.isFinite(year) && year > currentYear) {
    return false;
  }
  const trimmedDate = releaseDate?.trim();
  if (trimmedDate && /^\d{4}-\d{2}-\d{2}/.test(trimmedDate)) {
    const todayIso = now.toISOString().slice(0, 10);
    if (trimmedDate.slice(0, 10) > todayIso) {
      return false;
    }
  }
  return true;
}

export const TRUSTED_MEDIA_DOMAINS: readonly string[] = [
  'youtube.com',
  'youtube-nocookie.com',
  'youtu.be',
  'dailymotion.com',
  'archive.org',
  'vimeo.com',
  'jamendo.com',
  'themoviedb.org',
  'workers.dev',
  'ssyoutube.com',
  'omdbapi.com',
  'islamic.network',
  'alquran.cloud',
  'gutenberg.org',
  'gutendex.com',
  'openlibrary.org',
  'covers.openlibrary.org',
  'nasa.gov',
  'trakt.tv',
  'watchmode.com',
  'rss2json.com',
];

const BUILTIN_SAFE_DEMO_URLS = new Set<string>([
  'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
  'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
]);

const XSS_PATTERN =
  /<script[\s\S]*?>[\s\S]*?<\/script>|<\/?[a-z][^>]*>|javascript:|vbscript:|data\s*:\s*text\/html|\bon[a-z]+\s*=/i;

export function sanitizePlainText(input: string): string {
  return input
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/(javascript|vbscript|data)\s*:/gi, '')
    .replace(/\bon[a-z]+\s*=/gi, '')
    .trim();
}

export function isTrustedDomain(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  return TRUSTED_MEDIA_DOMAINS.some(
    (domain) => host === domain || host.endsWith(`.${domain}`)
  );
}

export function isTrustedExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (BUILTIN_SAFE_DEMO_URLS.has(parsed.toString())) return true;
    return isTrustedDomain(parsed.hostname);
  } catch {
    return false;
  }
}

export function maskApiKey(key?: string | null): string {
  const cleaned = key?.trim() ?? '';
  if (!cleaned) return 'Not set';
  if (cleaned.length <= 6) return '••••••';
  return `••••••••${cleaned.slice(-4)}`;
}

export const DEFAULT_SJ_DOWNLOADER_URL = `https://${'ai-downloader'}.${'wwork4354'}.${'workers.dev'}`;

export function getEffectiveSjDownloaderUrl(customUrl?: string | null): string {
  const candidate =
    customUrl?.trim() ||
    (typeof import.meta !== 'undefined' && import.meta.env
      ? String(import.meta.env.VITE_SJ_DOWNLOADER_URL || '').trim()
      : '');
  if (candidate && isTrustedExternalUrl(candidate)) {
    try {
      const parsed = new URL(candidate);
      const host = parsed.hostname.toLowerCase();
      if (parsed.protocol === 'https:' && host !== 'workers.dev' && host !== 'www.workers.dev') {
        return parsed.toString().replace(/\/+$/, '');
      }
    } catch {
      // fall back below
    }
  }
  return DEFAULT_SJ_DOWNLOADER_URL;
}

export function buildSjDownloaderHref(
  baseDownloaderUrl?: string | null,
  currentVideoUrl?: string | null
): string {
  const base = getEffectiveSjDownloaderUrl(baseDownloaderUrl);
  const video = currentVideoUrl?.trim();
  if (!video || !isTrustedExternalUrl(video)) {
    return base;
  }
  try {
    const parsed = new URL(base);
    parsed.searchParams.set('url', video);
    return parsed.toString();
  } catch {
    return base;
  }
}

export function sanitizeSearchQuery(query: string): {
  safe: boolean;
  cleaned: string;
  reason?: string;
} {
  const trimmed = query.trim();
  if (!trimmed) {
    return { safe: true, cleaned: '' };
  }
  if (XSS_PATTERN.test(trimmed)) {
    return {
      safe: false,
      cleaned: '',
      reason: 'Unsafe script or link characters were blocked by the Security Shield.',
    };
  }
  const cleaned = sanitizePlainText(trimmed);
  if (!cleaned) {
    return { safe: true, cleaned: '' };
  }
  if (!isTextFamilySafe(cleaned)) {
    return {
      safe: false,
      cleaned: '',
      reason:
        'Blocked by the strict Family-Friendly Safe Filter. Adult, explicit, or 18+ searches are hidden across SJ Movie Box.',
    };
  }
  return { safe: true, cleaned };
}

export function filterMediaItems(items: MediaItem[]): MediaItem[] {
  return items.filter(
    (item) =>
      isTextFamilySafe(item.title) &&
      isTextFamilySafe(item.overview) &&
      isTextFamilySafe(item.genre)
  );
}

export function isTmdbRecordFamilySafe(record: {
  adult?: boolean;
  title?: string;
  name?: string;
  overview?: string;
  original_title?: string;
  original_name?: string;
}): boolean {
  if (record.adult === true) return false;
  return (
    isTextFamilySafe(record.title) &&
    isTextFamilySafe(record.name) &&
    isTextFamilySafe(record.overview) &&
    isTextFamilySafe(record.original_title) &&
    isTextFamilySafe(record.original_name)
  );
}

/**
 * Validates custom stream URLs so only http/https streams are permitted
 * and explicit keywords in the URL are blocked.
 */
export function validateStreamUrl(rawUrl: string): {
  valid: boolean;
  url: string;
  isHls: boolean;
  youtubeId?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, url: '', isHls: false, error: 'Please paste a stream or video link.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      url: '',
      isHls: false,
      error: 'Please enter a valid URL starting with https:// or http://.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      url: '',
      isHls: false,
      error: 'Only http:// and https:// video links are supported.',
    };
  }

  let decodedUrl = trimmed;
  try {
    decodedUrl = decodeURIComponent(trimmed);
  } catch {
    decodedUrl = trimmed;
  }

  if (XSS_PATTERN.test(decodedUrl)) {
    return {
      valid: false,
      url: '',
      isHls: false,
      error: 'Unsafe URL content was blocked by the Anti-Hacker Security Shield.',
    };
  }

  const normalizedUrl = parsed.toString();
  if (!BUILTIN_SAFE_DEMO_URLS.has(normalizedUrl) && !isTrustedDomain(parsed.hostname)) {
    return {
      valid: false,
      url: '',
      isHls: false,
      error:
        'Untrusted domain blocked for your safety. Allowed sources: youtube.com, dailymotion.com, archive.org, vimeo.com, jamendo.com, themoviedb.org, and workers.dev.',
    };
  }

  if (!isTextFamilySafe(decodedUrl)) {
    return {
      valid: false,
      url: '',
      isHls: false,
      error: 'This link was blocked by the Family-Friendly Safe Filter.',
    };
  }

  const youtubeId = extractYouTubeId(trimmed);
  const pathLower = parsed.pathname.toLowerCase();
  const isHls =
    pathLower.endsWith('.m3u8') ||
    pathLower.endsWith('.m3u') ||
    trimmed.toLowerCase().includes('.m3u8?');

  return {
    valid: true,
    url: parsed.toString(),
    isHls,
    youtubeId: youtubeId ?? undefined,
  };
}

export function extractYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (embedIdx !== -1 && parts[embedIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Parses an M3U playlist text (#EXTM3U / #EXTINF lines) into playable family-safe channels.
 */
export function parseM3UPlaylist(content: string): M3UChannel[] {
  const lines = content.split(/\r?\n/).map((l) => l.trim());
  const channels: M3UChannel[] = [];
  let pendingName = '';
  let pendingGroup = 'General';
  let pendingLogo: string | undefined;

  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const commaIdx = line.lastIndexOf(',');
      pendingName = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : 'Channel';
      pendingGroup = groupMatch ? groupMatch[1].trim() || 'General' : 'General';
      pendingLogo = logoMatch ? logoMatch[1].trim() : undefined;
      continue;
    }
    if (line.startsWith('#')) continue;

    const check = validateStreamUrl(line);
    if (check.valid && isTextFamilySafe(pendingName) && isTextFamilySafe(pendingGroup)) {
      channels.push({
        id: `m3u-${channels.length}-${Date.now()}`,
        name: pendingName || `Stream ${channels.length + 1}`,
        group: pendingGroup,
        url: check.url,
        logo: pendingLogo,
      });
    }
    pendingName = '';
    pendingGroup = 'General';
    pendingLogo = undefined;
  }

  return channels;
}
