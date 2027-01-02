import type { AudiusTrack } from '../types';
import {
  getStaleCached,
  hashKeyPart,
  revalidateInBackground,
  setCached,
} from './cache';
import { fetchWithTimeout } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const APP_NAME = 'SJMovieBox';
const DEFAULT_AUDIUS_HOST = 'https://discoveryprovider.audius.co';
const AUDIUS_DISCOVERY_INDEX = 'https://api.audius.co';
const AUDIUS_TTL = 30 * 60 * 1000;

let resolvedHostCache: string | null = null;

interface RawAudiusArtwork {
  '150x150'?: string;
  '480x480'?: string;
  '1000x1000'?: string;
}

interface RawAudiusTrack {
  id?: string;
  title?: string;
  genre?: string;
  mood?: string | null;
  duration?: number;
  play_count?: number;
  permalink?: string;
  artwork?: RawAudiusArtwork | null;
  user?: {
    name?: string;
    handle?: string;
  } | null;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatPlayCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(count >= 10_000 ? 0 : 1)}K`;
  return String(count);
}

function toHttps(url?: string | null): string {
  if (!url) return '';
  return url.replace(/^http:\/\//i, 'https://');
}

export function buildAudiusStreamUrl(trackId: string, host?: string): string {
  const base = (host || resolvedHostCache || DEFAULT_AUDIUS_HOST).replace(/\/+$/, '');
  return `${base}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`;
}

async function resolveAudiusHost(signal?: AbortSignal): Promise<string> {
  if (resolvedHostCache) return resolvedHostCache;
  try {
    const res = await fetchWithTimeout(AUDIUS_DISCOVERY_INDEX, {}, 3500, signal);
    if (res.ok) {
      const json = (await res.json()) as { data?: string[] };
      const first = Array.isArray(json.data)
        ? json.data.find((h) => typeof h === 'string' && h.startsWith('https://'))
        : undefined;
      if (first) {
        resolvedHostCache = first.replace(/\/+$/, '');
        return resolvedHostCache;
      }
    }
  } catch {
    // Fall back to default public discovery provider
  }
  return DEFAULT_AUDIUS_HOST;
}

function mapAudiusTrack(raw: RawAudiusTrack, host: string): AudiusTrack | null {
  const id = raw.id?.trim();
  const title = raw.title?.trim();
  if (!id || !title) return null;

  const artist = raw.user?.name?.trim() || raw.user?.handle?.trim() || 'Audius Artist';
  if (!isTextFamilySafe(title) || !isTextFamilySafe(artist)) return null;

  const artworkUrl = toHttps(
    raw.artwork?.['480x480'] || raw.artwork?.['1000x1000'] || raw.artwork?.['150x150']
  );
  const durationSeconds = typeof raw.duration === 'number' ? raw.duration : 0;
  const playCount = typeof raw.play_count === 'number' ? raw.play_count : 0;
  const permalinkRaw = raw.permalink?.trim();
  const permalink = permalinkRaw
    ? permalinkRaw.startsWith('http')
      ? permalinkRaw
      : `https://audius.co${permalinkRaw.startsWith('/') ? '' : '/'}${permalinkRaw}`
    : `https://audius.co`;

  return {
    id,
    title,
    artist,
    handle: raw.user?.handle?.trim() || '',
    genre: raw.genre?.trim() || 'Music',
    mood: raw.mood?.trim() || undefined,
    durationSeconds,
    durationLabel: formatDuration(durationSeconds),
    playCount,
    playCountLabel: formatPlayCount(playCount),
    artworkUrl,
    streamUrl: buildAudiusStreamUrl(id, host),
    permalink,
  };
}

export const AUDIUS_PRESETS = [
  { id: 'trending', label: 'Trending', query: '' },
  { id: 'bollywood', label: 'Bollywood / Hindi', query: 'bollywood hindi' },
  { id: 'punjabi', label: 'Punjabi', query: 'punjabi' },
  { id: 'urdu', label: 'Urdu / Qawwali', query: 'urdu qawwali' },
  { id: 'pop', label: 'Pop', query: 'pop hits' },
  { id: 'electronic', label: 'Electronic', query: 'electronic' },
  { id: 'hiphop', label: 'Hip-Hop', query: 'hip hop' },
  { id: 'lofi', label: 'Lo-Fi & Chill', query: 'lofi chill' },
  { id: 'acoustic', label: 'Acoustic', query: 'acoustic' },
] as const;

export type AudiusPresetId = (typeof AUDIUS_PRESETS)[number]['id'];

async function fetchAudiusEndpoint(
  path: string,
  signal?: AbortSignal
): Promise<{ data: RawAudiusTrack[]; host: string; error?: string }> {
  const tryHost = async (host: string): Promise<{ data: RawAudiusTrack[]; host: string }> => {
    const res = await fetchWithTimeout(`${host}${path}`, {}, 3500, signal);
    if (!res.ok) throw new Error(`audius-${res.status}`);
    const json = (await res.json()) as { data?: RawAudiusTrack[] };
    if (!Array.isArray(json.data)) throw new Error('audius-invalid');
    resolvedHostCache = host;
    return { data: json.data, host };
  };

  // Race known/default host immediately in parallel with dynamic host discovery
  const tasks: Promise<{ data: RawAudiusTrack[]; host: string }>[] = [
    tryHost(resolvedHostCache || DEFAULT_AUDIUS_HOST),
  ];
  if (!resolvedHostCache) {
    tasks.push(
      resolveAudiusHost(signal).then((discovered) => {
        if (discovered === DEFAULT_AUDIUS_HOST) throw new Error('same-host');
        return tryHost(discovered);
      })
    );
  }

  try {
    return await Promise.any(tasks);
  } catch {
    return {
      data: [],
      host: DEFAULT_AUDIUS_HOST,
    };
  }
}

export async function fetchTrendingAudiusTracks(
  signal?: AbortSignal,
  limit = 20
): Promise<{ tracks: AudiusTrack[]; error?: string }> {
  const cacheKey = `audius:trending:v1:${limit}`;
  const swr = getStaleCached<AudiusTrack[]>(cacheKey);
  if (swr && swr.value.length > 0) {
    if (swr.isStale) {
      revalidateInBackground(
        cacheKey,
        async () => {
          const { data, host } = await fetchAudiusEndpoint(`/v1/tracks/trending?app_name=${APP_NAME}`);
          return data
            .map((item) => mapAudiusTrack(item, host))
            .filter((t): t is AudiusTrack => t !== null)
            .slice(0, limit);
        },
        AUDIUS_TTL
      );
    }
    return { tracks: swr.value };
  }

  const { data, host, error } = await fetchAudiusEndpoint(
    `/v1/tracks/trending?app_name=${APP_NAME}`,
    signal
  );

  const tracks = data
    .map((item) => mapAudiusTrack(item, host))
    .filter((t): t is AudiusTrack => t !== null)
    .slice(0, limit);

  if (tracks.length > 0) {
    setCached(cacheKey, tracks, AUDIUS_TTL);
  }
  return { tracks, error: tracks.length === 0 ? error : undefined };
}

export async function searchAudiusTracks(
  rawQuery: string,
  signal?: AbortSignal,
  limit = 20
): Promise<{ tracks: AudiusTrack[]; error?: string; blockedReason?: string }> {
  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      tracks: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  if (!check.cleaned) {
    return fetchTrendingAudiusTracks(signal, limit);
  }

  const cacheKey = `audius:search:v1:${hashKeyPart(check.cleaned.toLowerCase())}:${limit}`;
  const swr = getStaleCached<AudiusTrack[]>(cacheKey);
  if (swr && swr.value.length > 0) {
    if (swr.isStale) {
      revalidateInBackground(
        cacheKey,
        async () => {
          const { data, host } = await fetchAudiusEndpoint(
            `/v1/tracks/search?query=${encodeURIComponent(check.cleaned)}&app_name=${APP_NAME}`
          );
          return data
            .map((item) => mapAudiusTrack(item, host))
            .filter((t): t is AudiusTrack => t !== null)
            .slice(0, limit);
        },
        AUDIUS_TTL
      );
    }
    return { tracks: swr.value };
  }

  const { data, host, error } = await fetchAudiusEndpoint(
    `/v1/tracks/search?query=${encodeURIComponent(check.cleaned)}&app_name=${APP_NAME}`,
    signal
  );

  const tracks = data
    .map((item) => mapAudiusTrack(item, host))
    .filter((t): t is AudiusTrack => t !== null)
    .slice(0, limit);

  if (tracks.length > 0) {
    setCached(cacheKey, tracks, AUDIUS_TTL);
  }
  return { tracks, error: tracks.length === 0 ? error : undefined };
}
