import { DEFAULT_JAMENDO_CLIENT_ID } from '../constants';
import type { JamendoTrack } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { isTextFamilySafe } from './safeFilter';

const JAMENDO_API_BASE = 'https://api.jamendo.com/v3.0/tracks/';
const JAMENDO_CACHE_TTL = 15 * 60 * 1000;

export type JamendoPresetId =
  | 'trending'
  | 'acoustic'
  | 'instrumental'
  | 'ambient'
  | 'cinematic'
  | 'relaxing';

export const JAMENDO_PRESETS: {
  id: JamendoPresetId;
  label: string;
  query: string;
}[] = [
  { id: 'trending', label: 'Popular', query: 'pop' },
  { id: 'acoustic', label: 'Acoustic', query: 'acoustic' },
  { id: 'instrumental', label: 'Instrumental', query: 'instrumental' },
  { id: 'ambient', label: 'Ambient', query: 'ambient' },
  { id: 'cinematic', label: 'Cinematic', query: 'cinematic' },
  { id: 'relaxing', label: 'Relaxing', query: 'relaxing' },
];

export function getEffectiveJamendoClientId(customId?: string): string {
  const fromPrefs = customId?.trim();
  const fromEnv = (import.meta.env.VITE_JAMENDO_CLIENT_ID as string | undefined)?.trim();
  if (fromPrefs && fromPrefs !== DEFAULT_JAMENDO_CLIENT_ID) return fromPrefs;
  if (fromEnv) return fromEnv;
  return fromPrefs || DEFAULT_JAMENDO_CLIENT_ID;
}

export function hasEnvJamendoClientId(): boolean {
  return Boolean((import.meta.env.VITE_JAMENDO_CLIENT_ID as string | undefined)?.trim());
}

export function formatTrackDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

interface JamendoApiTrack {
  id?: string;
  name?: string;
  artist_name?: string;
  album_name?: string;
  duration?: number;
  releasedate?: string;
  album_image?: string;
  image?: string;
  audio?: string;
  audiodownload?: string;
  shareurl?: string;
}

interface JamendoApiResponse {
  headers?: {
    status?: string;
    code?: number;
    error_message?: string;
  };
  results?: JamendoApiTrack[];
}

/**
 * Searches Jamendo Music API v3.0 for full streamable & downloadable MP3 tracks.
 * Always applies strict family-friendly keyword filtering on query, track, artist, and album.
 */
export async function searchJamendoTracks(
  query: string,
  clientId: string,
  signal?: AbortSignal,
  limit = 20
): Promise<{ tracks: JamendoTrack[]; error?: string }> {
  const cleanedId = clientId.trim() || DEFAULT_JAMENDO_CLIENT_ID;
  const cleanedQuery = query.trim();

  if (cleanedQuery && !isTextFamilySafe(cleanedQuery)) {
    return {
      tracks: [],
      error: 'Blocked by the strict Family-Friendly Safe Filter.',
    };
  }

  const effectiveQuery = cleanedQuery || 'acoustic';
  const cacheKey = `jamendo:${hashKeyPart(cleanedId)}:${limit}:${effectiveQuery.toLowerCase()}`;
  const cached = getCached<JamendoTrack[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { tracks: cached };
  }

  const params = new URLSearchParams({
    client_id: cleanedId,
    format: 'json',
    limit: String(limit),
    search: cleanedQuery || 'acoustic',
  });

  try {
    const res = await fetch(`${JAMENDO_API_BASE}?${params.toString()}`, { signal });
    if (!res.ok) {
      return {
        tracks: [],
        error: `Jamendo API returned status ${res.status}.`,
      };
    }

    const data = (await res.json()) as JamendoApiResponse;
    if (data.headers?.status && data.headers.status !== 'success') {
      return {
        tracks: [],
        error: data.headers.error_message || 'Jamendo API returned an error.',
      };
    }

    const results = Array.isArray(data.results) ? data.results : [];
    const byId = new Map<string, JamendoTrack>();

    for (const item of results) {
      const id = item.id?.trim();
      const title = item.name?.trim() ?? '';
      const artist = item.artist_name?.trim() || 'Independent Artist';
      const albumName = item.album_name?.trim() || 'Single';
      const audioUrl = item.audio?.trim() ?? '';
      const downloadUrl = item.audiodownload?.trim() || audioUrl;

      if (
        !id ||
        !title ||
        !audioUrl ||
        !isTextFamilySafe(title) ||
        !isTextFamilySafe(artist) ||
        !isTextFamilySafe(albumName)
      ) {
        continue;
      }

      const durationSeconds = Number(item.duration ?? 0);
      if (!byId.has(id)) {
        byId.set(id, {
          id,
          title,
          artist,
          albumName,
          durationSeconds,
          durationLabel: formatTrackDuration(durationSeconds),
          imageUrl: item.album_image || item.image || '',
          audioUrl,
          downloadUrl,
          shareUrl: item.shareurl || `https://www.jamendo.com/track/${encodeURIComponent(id)}`,
          releaseDate: item.releasedate || '',
        });
      }
    }

    const tracks = Array.from(byId.values());
    if (tracks.length > 0) {
      setCached(cacheKey, tracks, JAMENDO_CACHE_TTL);
    }
    return { tracks };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      return { tracks: [] };
    }
    return {
      tracks: [],
      error: 'Could not reach Jamendo Music API right now.',
    };
  }
}

export async function verifyJamendoClientId(
  clientId: string
): Promise<{ ok: boolean; message: string }> {
  const cleaned = clientId.trim() || DEFAULT_JAMENDO_CLIENT_ID;
  const res = await searchJamendoTracks('acoustic', cleaned, undefined, 2);
  if (res.error) {
    return { ok: false, message: res.error };
  }
  return {
    ok: true,
    message: `Connected to Jamendo Music API. Found ${res.tracks.length} full MP3 tracks with 1-click download.`,
  };
}
