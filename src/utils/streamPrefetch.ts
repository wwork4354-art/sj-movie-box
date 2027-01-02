import type {
  AudiusTrack,
  DailymotionVideo,
  MediaItem,
  VimeoVideo,
  YouTubeLongVideo,
} from '../types';
import {
  deriveInitialAudioLanguage,
  getAudioLanguageOption,
  isSouthIndianMovie,
  type AudioLanguagePreference,
} from './audioLanguage';
import { resolveArchiveMp4Verified, searchArchiveOrgSafe } from './archive';
import { searchAudiusTracks } from './audius';
import { getCached, setCached } from './cache';
import { searchDailymotionDirect } from './dailymotion';
import { getEffectiveFreesoundApiKey, searchFreesoundClips } from './freesound';
import { getEffectiveJamendoClientId, searchJamendoTracks } from './jamendo';
import { buildQuranSurahMp3Url, fetchAllSurahs, QURAN_QARIS } from './quran';
import { searchRadioStations } from './radio';
import { scoreDurationProximity } from './runtimeMatch';
import { cleanRequestedTitle } from './titleMatch';
import { getEffectiveVimeoToken, getVimeoTokenPool, searchVimeoSafeVideos } from './vimeo';
import { getEffectiveYoutubeApiKey, getYoutubeKeyPool, searchYouTubeLongVideos } from './youtubeApi';

export type CachedStreamWinner =
  | { source: 'youtube'; video: YouTubeLongVideo; runtimeMinutes: number | null }
  | {
      source: 'archive';
      identifier: string;
      mp4Url: string;
      title: string;
      year: number;
      runtimeMinutes: number | null;
    }
  | { source: 'dailymotion'; video: DailymotionVideo; runtimeMinutes: number | null }
  | { source: 'vimeo'; video: VimeoVideo; runtimeMinutes: number | null };

export function buildStreamWinnerCacheKey(params: {
  isMovieSession: boolean;
  isDramaSession: boolean;
  audioLanguage: AudioLanguagePreference;
  officialHindiUrduOnly: boolean;
  year?: number | null;
  title: string;
}): string {
  const kind = params.isMovieSession ? 'm' : params.isDramaSession ? 'd' : 'o';
  const hu = params.officialHindiUrduOnly ? 'hu' : 'all';
  const yr = params.year ?? 'any';
  const normalizedTitle = (cleanRequestedTitle(params.title) || params.title).trim().toLowerCase();
  return `stream:winner:v2:${kind}:${params.audioLanguage}:${hu}:${yr}:${normalizedTitle}`;
}

export interface PrefetchContext {
  youtubeApiKey?: string;
  vimeoToken?: string;
  languageCode?: string;
}

let globalPrefetchContext: PrefetchContext = {};

export function setGlobalPrefetchContext(ctx: PrefetchContext): void {
  globalPrefetchContext = ctx;
}

const inFlightPrefetches = new Set<string>();
const lastPrefetchAt = new Map<string, number>();
const PREFETCH_COOLDOWN_MS = 90_000;
const MAX_CONCURRENT_PREFETCHES = 2;

let activePrefetchCount = 0;

function warmOrigin(url: string): void {
  if (typeof document === 'undefined') return;
  try {
    const origin = new URL(url).origin;
    if (!origin || origin === 'null') return;
    const selector = `link[rel="preconnect"][href="${origin}"]`;
    if (document.head.querySelector(selector)) return;
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.href = origin;
    link.crossOrigin = 'anonymous';
    document.head.appendChild(link);
  } catch {
    // Ignore malformed URLs
  }
}

/**
 * Predictive background stream resolver triggered on card hover/touch/scroll-near.
 * Fires YouTube (with key rotation), Internet Archive, and Dailymotion in parallel,
 * caching the fastest verified full-length winner for 0ms click-to-play.
 */
export function prefetchMediaStream(item: MediaItem, overrideCtx?: PrefetchContext): void {
  if (typeof window === 'undefined' || !item?.title) return;

  // Direct MP4 or curated exact YouTube IDs are already 0ms — just warm origin connection
  if (item.directVideoUrl) {
    warmOrigin(item.directVideoUrl);
    return;
  }
  if (item.playExactYoutube && item.youtubeId) {
    warmOrigin('https://www.youtube.com');
    warmOrigin('https://i.ytimg.com');
    return;
  }

  const ctx = { ...globalPrefetchContext, ...overrideCtx };
  const isDramaSession =
    item.category === 'pak_drama' ||
    item.category === 'turkish_drama' ||
    item.category === 'series' ||
    item.mediaType === 'tv';
  const isMovieSession =
    item.category === 'movie' ||
    item.category === 'bollywood' ||
    item.category === 'south_indian' ||
    item.category === 'punjabi' ||
    item.mediaType === 'movie';

  if (!isMovieSession && !isDramaSession) return;

  const langCode = ctx.languageCode || 'ur';
  const audioLanguage = deriveInitialAudioLanguage({
    appLanguageCode: langCode,
    officialHindiUrduOnly: false,
    category: item.category,
    mediaLanguage: item.language,
  });
  const officialHindiUrduOnly =
    audioLanguage === 'hi_ur' || audioLanguage === 'hi' || audioLanguage === 'ur';

  const cleanTitle = cleanRequestedTitle(item.title) || item.title.trim();
  const cacheKey = buildStreamWinnerCacheKey({
    isMovieSession,
    isDramaSession,
    audioLanguage,
    officialHindiUrduOnly,
    year: item.year,
    title: cleanTitle,
  });

  // Skip if already cached or recently prefetched
  if (getCached<CachedStreamWinner>(cacheKey)) return;
  if (inFlightPrefetches.has(cacheKey)) return;
  const lastTs = lastPrefetchAt.get(cacheKey) ?? 0;
  if (Date.now() - lastTs < PREFETCH_COOLDOWN_MS) return;
  if (activePrefetchCount >= MAX_CONCURRENT_PREFETCHES) return;

  const isSouthIndian = isSouthIndianMovie({
    category: item.category,
    title: cleanTitle,
    description: item.overview,
    language: item.language,
  });
  const langOpt = getAudioLanguageOption(audioLanguage);
  const yearPart = item.year ? ` ${item.year}` : '';
  const query = isDramaSession
    ? `${cleanTitle}${yearPart} ${langOpt.dramaSuffix}`
    : `${cleanTitle}${yearPart} ${langOpt.querySuffix}`;

  const minDurationSeconds = isMovieSession ? 3600 : 2700;
  const ytKey = getEffectiveYoutubeApiKey(ctx.youtubeApiKey);
  const vimToken = getEffectiveVimeoToken(ctx.vimeoToken);

  inFlightPrefetches.add(cacheKey);
  lastPrefetchAt.set(cacheKey, Date.now());
  activePrefetchCount += 1;

  const controller = new AbortController();
  const abortTimer = window.setTimeout(() => controller.abort(), 6000);

  const ytRace = (async (): Promise<CachedStreamWinner> => {
    if (getYoutubeKeyPool(ytKey).length === 0) throw new Error('no-yt-key');
    const res = await searchYouTubeLongVideos(query, ytKey, controller.signal, 12, {
      isMusic: false,
      videoDuration: 'long',
      minDurationSeconds,
      expectedTitle: cleanTitle,
      releaseYear: item.year,
      audioLanguage,
      isSouthIndian,
      isDrama: isDramaSession,
    });
    const valid = res.videos.filter(
      (v) => v.embeddable !== false && (v.durationSeconds ?? 0) >= minDurationSeconds
    );
    if (valid.length === 0) throw new Error('no-yt-match');
    const sorted = isMovieSession
      ? valid.sort(
          (a, b) =>
            scoreDurationProximity(b.durationSeconds ?? 0, null) -
            scoreDurationProximity(a.durationSeconds ?? 0, null)
        )
      : valid;
    const preferred =
      officialHindiUrduOnly
        ? sorted.find((v) => v.isOfficialVerified) ?? sorted[0]
        : sorted[0];
    return { source: 'youtube', video: preferred, runtimeMinutes: null };
  })();

  const archiveRace = (async (): Promise<CachedStreamWinner> => {
    const arcQuery = officialHindiUrduOnly ? `${cleanTitle} Hindi dubbed full movie` : cleanTitle;
    const hits = await searchArchiveOrgSafe(arcQuery, 'movie', controller.signal, {
      expectedYear: item.year,
      expectedTitle: cleanTitle,
      audioLanguage,
      isSouthIndian,
      isDrama: isDramaSession,
    });
    for (const hit of hits.slice(0, 2)) {
      if (controller.signal.aborted) throw new Error('aborted');
      const verified = await resolveArchiveMp4Verified(
        hit.identifier,
        'auto',
        minDurationSeconds,
        null
      );
      if (verified?.url) {
        return {
          source: 'archive',
          identifier: hit.identifier,
          mp4Url: verified.url,
          title: hit.title,
          year: hit.year,
          runtimeMinutes: null,
        };
      }
    }
    throw new Error('no-archive');
  })();

  const dmRace = (async (): Promise<CachedStreamWinner> => {
    const dmRes = await searchDailymotionDirect(query, controller.signal, 8, {
      expectedTitle: cleanTitle,
      minDurationSeconds,
      releaseYear: item.year,
      audioLanguage,
      isSouthIndian,
      isDrama: isDramaSession,
    });
    const valid = dmRes.videos.filter((v) => v.durationSeconds >= minDurationSeconds);
    if (valid.length === 0) throw new Error('no-dm');
    return { source: 'dailymotion', video: valid[0], runtimeMinutes: null };
  })();

  void Promise.any([ytRace, archiveRace, dmRace])
    .then((winner) => {
      if (!controller.signal.aborted) {
        setCached(cacheKey, winner, 30 * 60 * 1000);
        if (winner.source === 'archive') warmOrigin(winner.mp4Url);
        if (winner.source === 'youtube') warmOrigin('https://www.youtube.com');
        if (winner.source === 'dailymotion') warmOrigin('https://www.dailymotion.com');
      }
    })
    .catch(() => {
      if (controller.signal.aborted || getVimeoTokenPool(vimToken).length === 0) return;
      return searchVimeoSafeVideos(cleanTitle, vimToken, controller.signal, 6, false, cleanTitle, {
        minDurationSeconds,
        releaseYear: item.year,
        audioLanguage,
        isSouthIndian,
        isDrama: isDramaSession,
      })
        .then((vRes) => {
          const valid = vRes.videos.filter((v) => v.durationSeconds >= minDurationSeconds);
          if (valid.length > 0 && !controller.signal.aborted) {
            const winner: CachedStreamWinner = {
              source: 'vimeo',
              video: valid[0],
              runtimeMinutes: null,
            };
            setCached(cacheKey, winner, 30 * 60 * 1000);
          }
        })
        .catch(() => {});
    })
    .finally(() => {
      window.clearTimeout(abortTimer);
      inFlightPrefetches.delete(cacheKey);
      activePrefetchCount = Math.max(0, activePrefetchCount - 1);
    });
}

// ---------------------------------------------------------------------------
// Silent Audio Stream Pre-Warmer (for Songs, Quran Surahs & Radio Stations)
// ---------------------------------------------------------------------------

let sharedPrewarmAudioEl: HTMLAudioElement | null = null;
let lastPrewarmedAudioUrl = '';

export function registerPrewarmAudioElement(el: HTMLAudioElement | null): void {
  sharedPrewarmAudioEl = el;
}

/**
 * Pre-buffers the first bytes of an audio URL (muted) on hover/touch so clicking Play
 * starts playback immediately with zero buffering delay.
 */
export function prefetchAudioStream(url?: string | null): void {
  if (typeof window === 'undefined' || !url || !/^https?:\/\//i.test(url)) return;
  if (url === lastPrewarmedAudioUrl) return;
  lastPrewarmedAudioUrl = url;
  warmOrigin(url);

  try {
    if (sharedPrewarmAudioEl) {
      sharedPrewarmAudioEl.muted = true;
      sharedPrewarmAudioEl.preload = 'auto';
      sharedPrewarmAudioEl.src = url;
      sharedPrewarmAudioEl.load();
    }
  } catch {
    // Ignore autoplay/preload restrictions
  }
}

/**
 * Fires Jamendo, Audius, Freesound, Al-Quran Cloud, and Radio Browser in parallel
 * so audio search returns playable tracks from whichever API responds first.
 */
export async function raceFastestAudioStreams(
  query: string,
  options?: {
    jamendoClientId?: string;
    freesoundApiKey?: string;
    signal?: AbortSignal;
    limit?: number;
  }
): Promise<AudiusTrack[]> {
  const cleaned = query.trim();
  if (!cleaned) return [];
  const limit = options?.limit ?? 12;
  const jamendoId = getEffectiveJamendoClientId(options?.jamendoClientId);
  const freesoundKey = getEffectiveFreesoundApiKey(options?.freesoundApiKey);

  const audiusPromise = searchAudiusTracks(cleaned, options?.signal, limit).then((res) => {
    if (res.tracks.length === 0) throw new Error('empty-audius');
    return res.tracks;
  });

  const jamendoPromise = jamendoId
    ? searchJamendoTracks(cleaned, jamendoId, options?.signal, limit).then((res) => {
        if (res.tracks.length === 0) throw new Error('empty-jamendo');
        return res.tracks.map(
          (t): AudiusTrack => ({
            id: `jam-${t.id}`,
            title: t.title,
            artist: t.artist,
            handle: 'jamendo',
            genre: t.albumName || 'MP3 Music',
            durationSeconds: t.durationSeconds,
            durationLabel: t.durationLabel,
            playCount: 0,
            playCountLabel: '',
            artworkUrl: t.imageUrl || '',
            streamUrl: t.audioUrl,
            permalink: t.shareUrl,
            sourceLabel: 'Jamendo MP3',
          })
        );
      })
    : Promise.reject(new Error('no-jamendo-key'));

  const freesoundPromise = freesoundKey
    ? searchFreesoundClips(cleaned, freesoundKey, options?.signal, limit).then((res) => {
        if (res.clips.length === 0) throw new Error('empty-freesound');
        return res.clips.map(
          (c): AudiusTrack => ({
            id: `fs-${c.id}`,
            title: c.name,
            artist: c.username,
            handle: 'freesound',
            genre: c.tags[0] || 'Audio Clip',
            durationSeconds: c.durationSeconds,
            durationLabel: c.durationLabel,
            playCount: 0,
            playCountLabel: '',
            artworkUrl: '',
            streamUrl: c.previewUrl,
            permalink: c.pageUrl,
            sourceLabel: 'Freesound',
          })
        );
      })
    : Promise.reject(new Error('no-freesound-key'));

  const quranPromise = /\b(quran|surah|tilawat|recit|yaseen|rahman|fatiha|mulk|kahf|baqarah|waqiah)\b/i.test(
    cleaned
  )
    ? fetchAllSurahs(options?.signal).then((res) => {
        const lower = cleaned.toLowerCase();
        const matches = res.surahs.filter(
          (s) =>
            lower.includes(s.englishName.toLowerCase()) ||
            lower.includes(String(s.number))
        );
        const list = matches.length > 0 ? matches.slice(0, 6) : res.surahs.slice(0, 4);
        if (list.length === 0) throw new Error('empty-quran');
        const qari = QURAN_QARIS[0];
        return list.map(
          (s): AudiusTrack => ({
            id: `quran-${qari.id}-${s.number}`,
            title: `${String(s.number).padStart(3, '0')} · Surah ${s.englishName}`,
            artist: qari.name,
            handle: 'quran',
            genre: 'Quran Tilawat',
            durationSeconds: 0,
            durationLabel: `${s.numberOfAyahs} Ayahs`,
            playCount: 0,
            playCountLabel: '',
            artworkUrl: '',
            streamUrl: buildQuranSurahMp3Url(qari.id, s.number),
            permalink: `https://alquran.cloud/surah/${s.number}`,
            sourceLabel: 'Quran Tilawat',
          })
        );
      })
    : Promise.reject(new Error('not-quran-query'));

  const radioPromise = /\b(radio|fm|station|live)\b/i.test(cleaned)
    ? searchRadioStations(cleaned, options?.signal, limit).then((res) => {
        if (res.stations.length === 0) throw new Error('empty-radio');
        return res.stations.map(
          (s): AudiusTrack => ({
            id: `radio-${s.stationuuid}`,
            title: s.name,
            artist: s.country,
            handle: 'radio',
            genre: s.tags[0] || 'Live FM Radio',
            durationSeconds: 0,
            durationLabel: 'LIVE',
            playCount: s.votes ?? 0,
            playCountLabel: '',
            artworkUrl: s.favicon || '',
            streamUrl: s.urlResolved,
            permalink: s.homepage || 'https://www.radio-browser.info/',
            sourceLabel: 'Live FM Radio',
            isLive: true,
          })
        );
      })
    : Promise.reject(new Error('not-radio-query'));

  try {
    return await Promise.any([
      audiusPromise,
      jamendoPromise,
      quranPromise,
      radioPromise,
      freesoundPromise,
    ]);
  } catch {
    return [];
  }
}
