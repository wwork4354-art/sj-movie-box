import type { FreesoundClip } from '../types';
import { executeWithKeyRotation, parseApiKeyPool } from './apiOrchestrator';
import { getCached, setCached } from './cache';
import { fetchWithTimeout } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const FREESOUND_API = 'https://freesound.org/apiv2/search/text/';
const FS_TTL = 30 * 60 * 1000;

interface RawFreesoundItem {
  id?: number;
  name?: string;
  username?: string;
  duration?: number;
  tags?: string[];
  url?: string;
  previews?: {
    'preview-hq-mp3'?: string;
    'preview-lq-mp3'?: string;
    'preview-hq-ogg'?: string;
  };
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, seconds);
  if (safe < 60) return `${safe.toFixed(1)}s`;
  const m = Math.floor(safe / 60);
  const s = Math.round(safe % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getFreesoundKeyPool(customKey?: string): string[] {
  return parseApiKeyPool(customKey, [
    import.meta.env.VITE_FREESOUND_API_KEY as string | undefined,
    import.meta.env.VITE_FREESOUND_API_KEYS as string | undefined,
  ]);
}

export function getEffectiveFreesoundApiKey(customKey?: string): string {
  const fromPrefs = customKey?.trim();
  if (fromPrefs) return fromPrefs;
  return getFreesoundKeyPool()[0] || '';
}

export function hasEnvFreesoundApiKey(): boolean {
  return Boolean((import.meta.env.VITE_FREESOUND_API_KEY as string | undefined)?.trim());
}

export const FREESOUND_PRESETS = [
  { id: 'rain', label: 'Rain & Thunder', query: 'rain thunder ambience' },
  { id: 'cinema', label: 'Cinema SFX', query: 'cinematic whoosh boom' },
  { id: 'birds', label: 'Birds & Forest', query: 'forest birds morning' },
  { id: 'ocean', label: 'Ocean Waves', query: 'ocean waves beach' },
  { id: 'piano', label: 'Piano & Chimes', query: 'soft piano chime' },
  { id: 'ui', label: 'Notification SFX', query: 'notification bell click' },
] as const;

export async function searchFreesoundClips(
  rawQuery: string,
  apiKey: string,
  signal?: AbortSignal,
  pageSize = 16
): Promise<{ clips: FreesoundClip[]; error?: string; blockedReason?: string }> {
  const pool = getFreesoundKeyPool(apiKey);
  if (pool.length === 0) return { clips: [] };

  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      clips: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  const q = check.cleaned || 'rain ambience';

  const cacheKey = `freesound:v2:${q.toLowerCase()}:${pageSize}`;
  const cached = getCached<FreesoundClip[]>(cacheKey);
  if (cached) return { clips: cached };

  const rotated = await executeWithKeyRotation<FreesoundClip[]>(
    'freesound',
    pool,
    signal,
    async (activeKey) => {
      const url = `${FREESOUND_API}?query=${encodeURIComponent(q)}&token=${encodeURIComponent(
        activeKey
      )}&fields=id,name,previews,duration,username,tags,url&page_size=${pageSize}`;
      const res = await fetchWithTimeout(url, {}, 4000, signal);
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { ok: false, quotaOrAuthError: true, status: res.status };
      }
      if (!res.ok) return { ok: false, status: res.status };
      const data = (await res.json()) as { results?: RawFreesoundItem[] };
      const results = Array.isArray(data.results) ? data.results : [];

      const clips: FreesoundClip[] = [];
      for (const item of results) {
        const previewUrl =
          item.previews?.['preview-hq-mp3'] ||
          item.previews?.['preview-lq-mp3'] ||
          item.previews?.['preview-hq-ogg'] ||
          '';
        const name = item.name?.trim() || 'Sound Effect';
        if (!item.id || !previewUrl || !isTextFamilySafe(name)) continue;

        const duration = typeof item.duration === 'number' ? item.duration : 0;
        clips.push({
          id: item.id,
          name,
          username: item.username?.trim() || 'Freesound Creator',
          durationSeconds: duration,
          durationLabel: formatDuration(duration),
          previewUrl,
          tags: Array.isArray(item.tags) ? item.tags.slice(0, 4) : [],
          pageUrl: item.url || `https://freesound.org/s/${item.id}/`,
        });
      }
      return { ok: true, value: clips };
    }
  );

  const clips = rotated.value ?? [];
  if (clips.length > 0) {
    setCached(cacheKey, clips, FS_TTL);
  }
  return { clips };
}

export async function verifyFreesoundApiKey(
  apiKey: string
): Promise<{ ok: boolean; message: string }> {
  const cleaned = apiKey.trim();
  if (!cleaned) {
    return { ok: false, message: 'Enter a Freesound API token to verify.' };
  }
  const res = await searchFreesoundClips('chime', cleaned, undefined, 3);
  if (res.error) return { ok: false, message: res.error };
  return {
    ok: true,
    message: `Connected! Freesound SFX previews are active (${res.clips.length} sample clips loaded).`,
  };
}
