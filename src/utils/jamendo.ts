import { DEFAULT_JAMENDO_CLIENT_ID } from '../constants';
import type { JamendoTrack } from '../types';
import { executeWithKeyRotation, parseApiKeyPool } from './apiOrchestrator';
import { getStaleCached, revalidateInBackground, setCached } from './cache';
import { fetchWithTimeout } from './resilientFetch';
import { isTextFamilySafe } from './safeFilter';

const JAMENDO_API_BASE = 'https://api.jamendo.com/v3.0/tracks/';
const JAMENDO_CACHE_TTL = 30 * 60 * 1000;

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

export function getJamendoKeyPool(customId?: string): string[] {
  const fromPrefs = customId?.trim();
  const custom = fromPrefs && fromPrefs !== DEFAULT_JAMENDO_CLIENT_ID ? fromPrefs : undefined;
  return parseApiKeyPool(
    custom,
    [
      import.meta.env.VITE_JAMENDO_CLIENT_ID as string | undefined,
      import.meta.env.VITE_JAMENDO_CLIENT_IDS as string | undefined,
    ],
    DEFAULT_JAMENDO_CLIENT_ID
  );
}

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
 * Searches Jamendo Music API v3.0 for full streamable & downloadable MP3 tracks with key rotation.
 */
export async function searchJamendoTracks(
  query: string,
  clientId: string,
  signal?: AbortSignal,
  limit = 20
): Promise<{ tracks: JamendoTrack[]; error?: string }> {
  const pool = getJamendoKeyPool(clientId);
  const cleanedQuery = query.trim();

  if (cleanedQuery && !isTextFamilySafe(cleanedQuery)) {
    return {
      tracks: [],
      error: 'Blocked by the strict Family-Friendly Safe Filter.',
    };
  }

  const effectiveQuery = cleanedQuery || 'acoustic';
  const cacheKey = `jamendo:v2:${limit}:${effectiveQuery.toLowerCase()}`;
  const swr = getStaleCached<JamendoTrack[]>(cacheKey);
  if (swr && swr.value.length > 0) {
    if (swr.isStale) {
      revalidateInBackground(
        cacheKey,
        async () => {
          const res = await fetchWithTimeout(
            `${JAMENDO_API_BASE}?${new URLSearchParams({
              client_id: pool[0] || DEFAULT_JAMENDO_CLIENT_ID,
              format: 'json',
              limit: String(limit),
              search: effectiveQuery,
            }).toString()}`,
            {},
            3500
          );
          if (!res.ok) return null;
          const data = (await res.json()) as JamendoApiResponse;
          if (!Array.isArray(data.results)) return null;
          const fresh: JamendoTrack[] = [];
          for (const item of data.results) {
            const id = item.id?.trim();
            const title = item.name?.trim() ?? '';
            const artist = item.artist_name?.trim() || 'Independent Artist';
            const albumName = item.album_name?.trim() || 'Single';
            const audioUrl = item.audio?.trim() ?? '';
            if (!id || !title || !audioUrl) continue;
            if (!isTextFamilySafe(title) || !isTextFamilySafe(artist) || !isTextFamilySafe(albumName)) continue;
            const durationSeconds = Number(item.duration ?? 0);
            fresh.push({
              id,
              title,
              artist,
              albumName,
              durationSeconds,
              durationLabel: formatTrackDuration(durationSeconds),
              imageUrl: item.album_image || item.image || '',
              audioUrl,
              downloadUrl: item.audiodownload?.trim() || audioUrl,
              shareUrl: item.shareurl || `https://www.jamendo.com/track/${encodeURIComponent(id)}`,
              releaseDate: item.releasedate || '',
            });
          }
          return fresh.length > 0 ? fresh : null;
        },
        JAMENDO_CACHE_TTL
      );
    }
    return { tracks: swr.value };
  }

  const rotated = await executeWithKeyRotation<JamendoTrack[]>(
    'jamendo',
    pool,
    signal,
    async (activeClientId) => {
      const params = new URLSearchParams({
        client_id: activeClientId,
        format: 'json',
        limit: String(limit),
        search: effectiveQuery,
      });

      const res = await fetchWithTimeout(
        `${JAMENDO_API_BASE}?${params.toString()}`,
        {},
        4000,
        signal
      );
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { ok: false, quotaOrAuthError: true, status: res.status };
      }
      if (!res.ok) return { ok: false, status: res.status };

      const data = (await res.json()) as JamendoApiResponse;
      if (data.headers?.status && data.headers.status !== 'success') {
        const msg = (data.headers.error_message || '').toLowerCase();
        return {
          ok: false,
          quotaOrAuthError: msg.includes('limit') || msg.includes('client'),
          status: 429,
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

      return { ok: true, value: Array.from(byId.values()) };
    }
  );

  const tracks = rotated.value ?? [];
  if (tracks.length > 0) {
    setCached(cacheKey, tracks, JAMENDO_CACHE_TTL);
  }
  return { tracks };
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
