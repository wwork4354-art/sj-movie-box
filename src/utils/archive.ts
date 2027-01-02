import type { ArchiveItem, MediaCategory } from '../types';
import { getCached, setCached } from './cache';
import { fetchWithTimeout } from './resilientFetch';
import {
  computeMovieMinDurationSeconds,
  scoreDurationProximity,
} from './runtimeMatch';
import { isDisallowedFullMovieUpload, isGenuineRealVideo, isTextFamilySafe } from './safeFilter';
import { scoreTitleMatch, verifyReleaseYear } from './titleMatch';
import {
  isSouthIndianMovie,
  verifyAudioLanguage,
  type AudioLanguagePreference,
} from './audioLanguage';

const ARCHIVE_MP4_TTL = 60 * 60 * 1000;
const ARCHIVE_SEARCH_TTL = 30 * 60 * 1000;

/**
 * Curated verified public-domain, strictly family-friendly full-length movies & cartoons
 * hosted on the Internet Archive (archive.org).
 */
export const CURATED_ARCHIVE_ITEMS: ArchiveItem[] = [
  {
    id: 'arc-gullivers-travels',
    identifier: 'GulliversTravels1939_201707',
    title: "Gulliver's Travels",
    kind: 'cartoon',
    year: 1939,
    duration: '1h 16m',
    description:
      'Classic Fleischer Studios full-length animated adventure where a shipwrecked traveler washes ashore in the miniature kingdom of Lilliput.',
    creator: 'Fleischer Studios · Public Domain',
    thumbnailUrl: 'https://archive.org/services/img/GulliversTravels1939_201707',
    accentTone: 'rose',
  },
  {
    id: 'arc-big-buck-bunny',
    identifier: 'BigBuckBunny_124',
    title: 'Big Buck Bunny (Full HD)',
    kind: 'cartoon',
    year: 2008,
    duration: '10m · Full Short',
    description:
      'Open-source 3D animated family comedy by Blender Foundation following a kind-hearted rabbit restoring peace in his forest meadow.',
    creator: 'Blender Foundation · CC Open',
    thumbnailUrl: 'https://archive.org/services/img/BigBuckBunny_124',
    accentTone: 'emerald',
  },
  {
    id: 'arc-the-general',
    identifier: 'The_General_Buster_Keaton',
    title: 'The General',
    kind: 'movie',
    year: 1926,
    duration: '1h 19m',
    description:
      'Buster Keaton’s celebrated full-length action-comedy epic featuring legendary real-steam locomotive stunts and timeless humor.',
    creator: 'Buster Keaton · Public Domain',
    thumbnailUrl: 'https://archive.org/services/img/The_General_Buster_Keaton',
    accentTone: 'amber',
  },
  {
    id: 'arc-superman-monsters',
    identifier: 'superman_the_mechanical_monsters',
    title: 'Superman: The Mechanical Monsters',
    kind: 'cartoon',
    year: 1941,
    duration: '10m · Classic Cartoon',
    description:
      'Iconic restored Fleischer animated adventure pitting Superman against giant flying robots across Metropolis.',
    creator: 'Fleischer Studios · Public Domain',
    thumbnailUrl: 'https://archive.org/services/img/superman_the_mechanical_monsters',
    accentTone: 'indigo',
  },
  {
    id: 'arc-his-girl-friday',
    identifier: 'his_girl_friday',
    title: 'His Girl Friday',
    kind: 'movie',
    year: 1940,
    duration: '1h 32m',
    description:
      'Fast-paced screwball newsroom comedy directed by Howard Hawks starring Cary Grant and Rosalind Russell.',
    creator: 'Howard Hawks · Public Domain',
    thumbnailUrl: 'https://archive.org/services/img/his_girl_friday',
    accentTone: 'slate',
  },
  {
    id: 'arc-royal-wedding',
    identifier: 'royal_wedding',
    title: 'Royal Wedding',
    kind: 'movie',
    year: 1951,
    duration: '1h 33m',
    description:
      'Joyful Technicolor musical comedy following a brother-and-sister dance team performing in London during a royal celebration.',
    creator: 'MGM Classic · Public Domain',
    thumbnailUrl: 'https://archive.org/services/img/royal_wedding',
    accentTone: 'teal',
  },
  {
    id: 'arc-sherlock-woman-green',
    identifier: 'Sherlock.Holmes.The.Woman.in.Green.1945',
    title: 'Sherlock Holmes: The Woman in Green',
    kind: 'movie',
    year: 1945,
    duration: '1h 08m',
    description:
      'Classic Basil Rathbone mystery where Sherlock Holmes and Dr. Watson unravel an elaborate deception in London.',
    creator: 'Universal Classic · Public Domain',
    thumbnailUrl: 'https://archive.org/services/img/Sherlock.Holmes.The.Woman.in.Green.1945',
    accentTone: 'indigo',
  },
  {
    id: 'arc-cartoon-classics-vol1',
    identifier: 'cartoon-classics-vol-1-25-favorite-cartoons-3-hours',
    title: '25 Classic Cartoons Marathon',
    kind: 'cartoon',
    year: 1945,
    duration: '3h 00m · Collection',
    description:
      'Three-hour family marathon featuring 25 beloved vintage public-domain cartoons in full length.',
    creator: 'Classic Animation Vault',
    thumbnailUrl:
      'https://archive.org/services/img/cartoon-classics-vol-1-25-favorite-cartoons-3-hours',
    accentTone: 'crimson',
  },
];

interface ArchiveFileEntry {
  name: string;
  format?: string;
  size?: string;
  source?: string;
  length?: string | number;
  width?: string | number;
  height?: string | number;
}

function parseArchiveLengthSeconds(raw?: string | number): number {
  if (raw === undefined || raw === null) return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, raw);
  const str = String(raw).trim();
  if (!str) return 0;
  if (/^\d+(?:\.\d+)?$/.test(str)) return Math.max(0, Number(str));
  const parts = str.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

export type ArchiveQualityTier =
  | 'auto'
  | '8k'
  | '4k'
  | '2k'
  | '1080p'
  | '720p'
  | '480p'
  | '360p'
  | '240p'
  | '144p';

function filePixels(file: ArchiveFileEntry): number {
  const w = Number(file.width || 0);
  const h = Number(file.height || 0);
  if (w > 0 && h > 0) return w * h;
  if (/4320|8k/i.test(file.name)) return 7680 * 4320;
  if (/2160|4k|uhd/i.test(file.name)) return 3840 * 2160;
  if (/1440|2k|qhd/i.test(file.name)) return 2560 * 1440;
  if (/1080/i.test(file.name)) return 1920 * 1080;
  if (/720/i.test(file.name)) return 1280 * 720;
  if (/480|512kb/i.test(file.name)) return 854 * 480;
  if (/360/i.test(file.name)) return 640 * 360;
  if (/240/i.test(file.name)) return 426 * 240;
  if (/144/i.test(file.name)) return 256 * 144;
  return 0;
}

function formatQualityScore(file: ArchiveFileEntry): number {
  const fmt = (file.format ?? '').toLowerCase();
  let score = 0;
  if (fmt.includes('h.264') || fmt.includes('mpeg4')) score += 3;
  if (file.source === 'original') score += 2;
  if (/\.mp4$/i.test(file.name)) score += 1;
  return score;
}

/**
 * Resolves a real, direct playable & downloadable MP4 URL from Internet Archive metadata JSON,
 * filtering strictly to verified MPEG4 / h.264 files and choosing the highest-bitrate stream
 * for Auto/8K/4K/2K/1080p (or smaller derivatives for 480p/360p/240p/144p data saver).
 */
export async function resolveArchiveMp4Verified(
  identifier: string,
  qualityTier: ArchiveQualityTier = 'auto',
  minDurationSeconds = 0,
  expectedRuntimeMinutes?: number | null
): Promise<{ url: string; durationSeconds: number; sizeBytes: number } | null> {
  const effectiveMinDurationSeconds =
    minDurationSeconds >= 3600
      ? computeMovieMinDurationSeconds(expectedRuntimeMinutes, minDurationSeconds)
      : Math.max(0, minDurationSeconds);
  const cacheKey = `arc:mp4:v4:${identifier}:${qualityTier}:${effectiveMinDurationSeconds}:${expectedRuntimeMinutes ?? 'any'}`;
  const cached = getCached<{ url: string; durationSeconds: number; sizeBytes: number }>(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetchWithTimeout(
      `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
      {},
      4500
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { files?: ArchiveFileEntry[] };
    const files = Array.isArray(data.files) ? data.files : [];

    // Filter strictly to safe full-length .mp4 (MPEG4 / h.264) video files — block trailers, teasers, promos, clips, scenes, reviews, explained, status, shorts
    const mp4Files = files.filter((f) => {
      if (!f.name || !f.name.toLowerCase().endsWith('.mp4')) return false;
      const lower = f.name.toLowerCase();
      if (
        /\b(trailers?|teasers?|samples?|previews?|promos?|clips?|scenes?|reviews?|explained|status|shorts?|featurette|interview|bts|xrecorder|slideshow)\b/i.test(
          lower
        ) ||
        !isTextFamilySafe(f.name)
      ) {
        return false;
      }
      if (effectiveMinDurationSeconds > 0) {
        const len = parseArchiveLengthSeconds(f.length);
        const sizeBytes = Number(f.size || 0);
        if (len > 0 && len < effectiveMinDurationSeconds) {
          return false;
        }
        // When length metadata is absent on a full-movie request, reject files under 200MB (and under 40MB for dramas)
        if (len === 0 && effectiveMinDurationSeconds >= 3600 && sizeBytes < 200 * 1024 * 1024) {
          return false;
        }
        if (len === 0 && effectiveMinDurationSeconds >= 2700 && sizeBytes > 0 && sizeBytes < 40 * 1024 * 1024) {
          return false;
        }
      }
      return true;
    });

    if (mp4Files.length === 0) return null;

    // If an item contains multiple MP4s (e.g. a feature + a shorter bonus reel), prioritize those closest to official runtime
    let candidatePool = mp4Files;
    if (effectiveMinDurationSeconds >= 3600 && mp4Files.length > 1) {
      const scoredByDur = mp4Files.map((f) => ({
        file: f,
        prox: scoreDurationProximity(parseArchiveLengthSeconds(f.length), expectedRuntimeMinutes),
      }));
      const bestProx = Math.max(...scoredByDur.map((x) => x.prox));
      if (bestProx > 0) {
        const closeMatches = scoredByDur
          .filter((x) => x.prox >= bestProx - 100)
          .map((x) => x.file);
        if (closeMatches.length > 0) {
          candidatePool = closeMatches;
        }
      }
    }

    let chosen: ArchiveFileEntry;

    if (
      qualityTier === '144p' ||
      qualityTier === '240p' ||
      qualityTier === '360p' ||
      qualityTier === '480p'
    ) {
      const sortedSmall = [...candidatePool].sort(
        (a, b) => Number(a.size || 0) - Number(b.size || 0)
      );
      chosen =
        sortedSmall.find((f) => Number(f.size || 0) >= 5 * 1024 * 1024) ?? sortedSmall[0];
    } else if (qualityTier === '720p' || qualityTier === 'auto') {
      // Auto (Fast Start) and 720p both prefer crisp 720p MP4 first for instant 1-2s playback
      const with720 = candidatePool.filter(
        (f) =>
          (Number(f.height || 0) >= 600 && Number(f.height || 0) <= 800) ||
          /720/i.test(f.name)
      );
      if (with720.length > 0) {
        with720.sort((a, b) => formatQualityScore(b) - formatQualityScore(a) || Number(a.size || 0) - Number(b.size || 0));
        chosen = with720[0];
      } else {
        const sortedAsc = [...candidatePool].sort(
          (a, b) => Number(a.size || 0) - Number(b.size || 0)
        );
        chosen = sortedAsc[Math.floor((sortedAsc.length - 1) / 2)];
      }
    } else {
      const sortedHigh = [...candidatePool].sort((a, b) => {
        const aPx = filePixels(a);
        const bPx = filePixels(b);
        if (aPx !== bPx) return bPx - aPx;
        const aScore = formatQualityScore(a);
        const bScore = formatQualityScore(b);
        if (aScore !== bScore) return bScore - aScore;
        return Number(b.size || 0) - Number(a.size || 0);
      });
      chosen = sortedHigh[0];
    }

    const encodedPath = chosen.name
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/');
    const result = {
      url: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`,
      durationSeconds: Math.round(parseArchiveLengthSeconds(chosen.length)),
      sizeBytes: Number(chosen.size || 0),
    };
    setCached(cacheKey, result, ARCHIVE_MP4_TTL);
    return result;
  } catch {
    return null;
  }
}

export async function resolveArchiveMp4Url(
  identifier: string,
  qualityTier: ArchiveQualityTier = 'auto',
  minDurationSeconds = 0,
  expectedRuntimeMinutes?: number | null
): Promise<string | null> {
  const verified = await resolveArchiveMp4Verified(
    identifier,
    qualityTier,
    minDurationSeconds,
    expectedRuntimeMinutes
  );
  return verified?.url ?? null;
}

interface ArchiveSearchDoc {
  identifier: string;
  title?: string;
  description?: string | string[];
  subject?: string | string[];
  year?: number | string;
  creator?: string | string[];
  collection?: string | string[];
}

/**
 * Searches Internet Archive public-domain movies & cartoons with strict family-friendly filters.
 */
export async function searchArchiveOrgSafe(
  query: string,
  kind: 'all' | 'movie' | 'cartoon' = 'all',
  signal?: AbortSignal,
  options?: {
    expectedYear?: number | null;
    expectedTitle?: string;
    audioLanguage?: AudioLanguagePreference;
    isSouthIndian?: boolean;
    isDrama?: boolean;
  }
): Promise<ArchiveItem[]> {
  const cleaned = query.trim();
  if (cleaned && !isTextFamilySafe(cleaned)) return [];

  const expectedYear = options?.expectedYear ?? null;
  const targetTitle = (options?.expectedTitle || cleaned).trim();
  const audioLang = options?.audioLanguage ?? 'auto';
  const cacheKey = `arc:search:v7:${kind}:${audioLang}:${options?.isSouthIndian ? 's' : 'g'}:${expectedYear ?? 'any'}:${cleaned.toLowerCase()}`;
  const cached = getCached<ArchiveItem[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  const curatedHits: { item: ArchiveItem; score: number }[] = [];
  if (targetTitle) {
    for (const cur of CURATED_ARCHIVE_ITEMS) {
      if (kind === 'cartoon' && cur.kind !== 'cartoon') continue;
      if (kind === 'movie' && cur.kind !== 'movie') continue;
      const match = scoreTitleMatch(targetTitle, cur.title);
      if (!match.matched) continue;
      const yearCheck = verifyReleaseYear(expectedYear, cur.title, {
        candidateYear: cur.year,
      });
      if (!yearCheck.ok) continue;
      curatedHits.push({ item: cur, score: match.score + 500 });
    }
  }

  const collectionClause =
    kind === 'cartoon'
      ? '(collection:animationandcartoons OR subject:cartoon OR subject:animation)'
      : kind === 'movie'
        ? '(collection:feature_films OR collection:moviesandfilms OR collection:classic_films OR collection:silent_films)'
        : '(collection:feature_films OR collection:animationandcartoons OR collection:moviesandfilms)';

  const textClause = cleaned ? `AND (title:(${cleaned}) OR description:(${cleaned}))` : '';
  const safetyExclusions =
    'AND -subject:(adult OR erotica OR xxx OR nsfw OR gore OR horror OR explicit OR nudity) AND -title:(trailer OR teaser OR promo OR clip OR scene OR review OR explained OR status OR shorts OR xrecorder OR slideshow OR "ai movie" OR "ai full movie" OR "ai generated")';

  const q = `mediatype:movies AND format:MPEG4 AND ${collectionClause} ${textClause} ${safetyExclusions}`;
  const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
    q
  )}&fl[]=identifier&fl[]=title&fl[]=description&fl[]=subject&fl[]=year&fl[]=creator&fl[]=collection&sort[]=downloads+desc&rows=20&page=1&output=json`;

  try {
    const res = await fetchWithTimeout(url, {}, 4000, signal);
    if (!res.ok) {
      return curatedHits.map((c) => c.item);
    }
    const data = (await res.json()) as { response?: { docs?: ArchiveSearchDoc[] } };
    const docs = data.response?.docs ?? [];

    const scored: { item: ArchiveItem; score: number }[] = [];
    for (const d of docs) {
      const desc = Array.isArray(d.description) ? d.description.join(' ') : d.description ?? '';
      const candidateTitle = d.title || d.identifier;
      if (
        !d.identifier ||
        !isTextFamilySafe(d.title) ||
        !isTextFamilySafe(desc) ||
        !isTextFamilySafe(d.identifier) ||
        !isGenuineRealVideo({ title: candidateTitle, description: desc }) ||
        isDisallowedFullMovieUpload({ title: `${candidateTitle} ${d.identifier}` })
      ) {
        continue;
      }

      const rawYear = d.year ? Number(String(d.year).slice(0, 4)) : undefined;
      const parsedYear = rawYear && Number.isFinite(rawYear) && rawYear >= 1900 ? rawYear : undefined;
      const subjectStr = Array.isArray(d.subject) ? d.subject.join(' ') : d.subject ?? '';
      const creatorStr = Array.isArray(d.creator) ? d.creator[0] : d.creator;

      // Strict Audio Language Verification against Archive title, description & subjects
      let audioScoreDelta = 0;
      if (audioLang !== 'auto' && kind !== 'cartoon') {
        const isSouthCtx =
          Boolean(options?.isSouthIndian) ||
          isSouthIndianMovie({
            title: targetTitle || candidateTitle,
            description: `${desc} ${subjectStr}`,
          });
        const langCheck = verifyAudioLanguage(
          {
            title: candidateTitle,
            description: desc,
            tags: subjectStr,
            channelTitle: creatorStr,
          },
          audioLang,
          {
            isSouthIndian: isSouthCtx,
            requireDubbedForSouth: isSouthCtx && kind === 'movie',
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
        const match = scoreTitleMatch(targetTitle, candidateTitle);
        if (!match.matched) continue;
        const yearCheck = verifyReleaseYear(expectedYear, candidateTitle, {
          candidateYear: parsedYear,
        });
        if (!yearCheck.ok) continue;
        matchScore = match.score + (yearCheck.matchedYear ? 180 : 0) + audioScoreDelta;
      }

      const rawDesc = Array.isArray(d.description)
        ? d.description.join(' ')
        : d.description ?? 'Public-domain full-length video on Internet Archive.';
      const cleanDesc = rawDesc.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
      const coll = Array.isArray(d.collection) ? d.collection.join(' ') : d.collection ?? '';
      const isCartoon =
        kind === 'cartoon' ||
        coll.toLowerCase().includes('animation') ||
        coll.toLowerCase().includes('cartoon') ||
        candidateTitle.toLowerCase().includes('cartoon');

      scored.push({
        score: matchScore,
        item: {
          id: `arc-${d.identifier}`,
          identifier: d.identifier,
          title: candidateTitle.slice(0, 72),
          kind: isCartoon ? 'cartoon' : 'movie',
          year: parsedYear ?? 0,
          duration: isCartoon ? 'Full Cartoon · MP4' : 'Full Movie · MP4',
          description: cleanDesc.slice(0, 180) || 'Free public-domain full-length MP4 stream.',
          creator: creatorStr || 'Internet Archive · Public Domain',
          thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
          accentTone: isCartoon ? 'rose' : 'amber',
        },
      });
    }

    const seen = new Set<string>();
    const mapped = [...curatedHits, ...scored]
      .sort((a, b) => b.score - a.score)
      .filter((s) => {
        if (seen.has(s.item.identifier)) return false;
        seen.add(s.item.identifier);
        return true;
      })
      .map((s) => s.item);

    if (mapped.length > 0) {
      setCached(cacheKey, mapped, ARCHIVE_SEARCH_TTL);
    }
    return mapped;
  } catch {
    return curatedHits.map((c) => c.item);
  }
}

export interface OfficialChannelPreset {
  id: string;
  label: string;
  querySuffix: string;
}

export const OFFICIAL_CHANNEL_PRESETS: OfficialChannelPreset[] = [
  { id: 'auto', label: 'Auto Best', querySuffix: '' },
  { id: 'goldmines', label: 'Goldmines', querySuffix: 'Goldmines full movie' },
  { id: 'shemaroo', label: 'Shemaroo', querySuffix: 'Shemaroo full movie' },
  { id: 'humtv', label: 'Hum TV', querySuffix: 'Hum TV full episode' },
  { id: 'ary', label: 'ARY Digital', querySuffix: 'ARY Digital full episode' },
  { id: 'tseries', label: 'T-Series', querySuffix: 'T-Series full video' },
  { id: 'cartoons', label: 'Official Cartoons', querySuffix: 'official full episode cartoon' },
];

/**
 * Builds a family-safe full-length official YouTube search query tailored to the title's category.
 */
export function buildFullYouTubeSearchQuery(
  title: string,
  category?: MediaCategory,
  channelPresetId?: string
): string {
  const safeTitle = title.trim();
  const preset = OFFICIAL_CHANNEL_PRESETS.find((p) => p.id === channelPresetId);
  if (preset && preset.querySuffix) {
    return `${safeTitle} ${preset.querySuffix}`;
  }

  switch (category) {
    case 'bollywood':
      return `${safeTitle} full movie hindi`;
    case 'south_indian':
      return `${safeTitle} full movie hindi dubbed`;
    case 'punjabi':
      return `${safeTitle} full punjabi movie official`;
    case 'pak_drama':
      return `${safeTitle} full episode official Hum TV OR ARY Digital`;
    case 'turkish_drama':
      return `${safeTitle} full episode urdu dubbed official`;
    case 'cartoon':
      return `${safeTitle} full episode official cartoon kids`;
    case 'series':
      return `${safeTitle} episode 1 full official`;
    default:
      return `${safeTitle} full movie official`;
  }
}

export function buildYouTubeSearchEmbedUrl(query: string, langCode = 'en'): string {
  return `https://www.youtube-nocookie.com/embed?listType=search&list=${encodeURIComponent(
    query
  )}&rel=0&modestbranding=1&hl=${encodeURIComponent(langCode)}&cc_lang_pref=${encodeURIComponent(
    langCode
  )}`;
}
