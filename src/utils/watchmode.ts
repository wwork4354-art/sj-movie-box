import type { WatchmodeSource } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { resilientApiFetch } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const WATCHMODE_API_BASE = 'https://api.watchmode.com/v1';
const WATCHMODE_CACHE_TTL = 30 * 60 * 1000; // 30 minutes

interface WatchmodeTitleHit {
  id: number;
  name?: string;
  title?: string;
  type?: string;
  year?: number | null;
  imdb_id?: string | null;
  tmdb_id?: number | null;
}

interface WatchmodeSearchResponse {
  title_results?: WatchmodeTitleHit[];
}

interface WatchmodeSourceRaw {
  source_id?: number;
  name?: string;
  type?: string;
  region?: string;
  ios_url?: string;
  android_url?: string;
  web_url?: string;
  format?: string;
  price?: number | null;
}

export interface WatchmodeAvailabilityResult {
  watchmodeId: number;
  matchedTitle: string;
  matchedYear?: number | null;
  sources: WatchmodeSource[];
}

export function hasEnvWatchmodeApiKey(): boolean {
  return Boolean((import.meta.env.VITE_WATCHMODE_API_KEY as string | undefined)?.trim());
}

export function getEffectiveWatchmodeApiKey(customKey?: string): string {
  const fromPrefs = customKey?.trim();
  const fromEnv = (import.meta.env.VITE_WATCHMODE_API_KEY as string | undefined)?.trim();
  return fromPrefs || fromEnv || '';
}

function formatTypeLabel(rawType?: string): {
  type: WatchmodeSource['type'];
  label: string;
} {
  const normalized = (rawType || '').toLowerCase();
  if (normalized === 'sub') return { type: 'sub', label: 'Subscription' };
  if (normalized === 'free') return { type: 'free', label: 'Free' };
  if (normalized === 'rent') return { type: 'rent', label: 'Rent' };
  if (normalized === 'buy') return { type: 'buy', label: 'Buy' };
  if (normalized === 'tve') return { type: 'tve', label: 'TV Everywhere' };
  return { type: 'other', label: 'Stream' };
}

function safeHttpsUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!/^https:\/\//i.test(trimmed)) return '';
  return trimmed;
}

const SOURCE_PRIORITY: Record<WatchmodeSource['type'], number> = {
  free: 0,
  sub: 1,
  tve: 2,
  rent: 3,
  buy: 4,
  other: 5,
};

export async function searchWatchmodeTitle(
  rawQuery: string,
  customApiKey?: string,
  signal?: AbortSignal
): Promise<WatchmodeTitleHit | null> {
  const apiKey = getEffectiveWatchmodeApiKey(customApiKey);
  if (!apiKey) return null;

  const { safe, cleaned } = sanitizeSearchQuery(rawQuery);
  if (!safe || !cleaned) return null;

  const cacheKey = `watchmode:search:${cleaned.toLowerCase()}:${hashKeyPart(apiKey)}`;
  const cached = getCached<WatchmodeTitleHit>(cacheKey);
  if (cached) return cached;

  try {
    // search_type=1 searches both movies & TV shows by title
    const url = `${WATCHMODE_API_BASE}/search/?apiKey=${encodeURIComponent(apiKey)}&search_value=${encodeURIComponent(cleaned)}&search_type=1`;
    const res = await resilientApiFetch('watchmode', url, {}, 4000, signal);
    if (!res.ok) return null;

    const data = (await res.json()) as WatchmodeSearchResponse;
    const hits = Array.isArray(data.title_results) ? data.title_results : [];
    const firstSafe = hits.find((h) => {
      const label = h.name || h.title || '';
      return Boolean(h.id && label && isTextFamilySafe(label));
    });
    if (!firstSafe) return null;

    setCached(cacheKey, firstSafe, WATCHMODE_CACHE_TTL);
    return firstSafe;
  } catch {
    return null;
  }
}

export async function fetchWatchmodeSourcesById(
  watchmodeId: number,
  customApiKey?: string,
  signal?: AbortSignal
): Promise<WatchmodeSource[]> {
  const apiKey = getEffectiveWatchmodeApiKey(customApiKey);
  if (!apiKey || !watchmodeId) return [];

  const cacheKey = `watchmode:sources:${watchmodeId}:${hashKeyPart(apiKey)}`;
  const cached = getCached<WatchmodeSource[]>(cacheKey);
  if (cached) return cached;

  try {
    const url = `${WATCHMODE_API_BASE}/title/${watchmodeId}/sources/?apiKey=${encodeURIComponent(apiKey)}`;
    const res = await resilientApiFetch('watchmode', url, {}, 4000, signal);
    if (!res.ok) return [];

    const data = (await res.json()) as WatchmodeSourceRaw[];
    if (!Array.isArray(data)) return [];

    const seen = new Set<string>();
    const normalized: WatchmodeSource[] = [];

    for (const raw of data) {
      const name = raw.name?.trim();
      const webUrl = safeHttpsUrl(raw.web_url);
      if (!name || !webUrl) continue;

      const { type, label } = formatTypeLabel(raw.type);
      const region = (raw.region || 'US').toUpperCase();
      const dedupeKey = `${name.toLowerCase()}::${type}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      normalized.push({
        sourceId: raw.source_id ?? normalized.length + 1,
        name,
        type,
        typeLabel: label,
        region,
        webUrl,
        format: raw.format?.trim() || undefined,
        price: typeof raw.price === 'number' ? raw.price : null,
      });
    }

    normalized.sort((a, b) => SOURCE_PRIORITY[a.type] - SOURCE_PRIORITY[b.type]);
    const finalSources = normalized.slice(0, 12);

    if (finalSources.length > 0) {
      setCached(cacheKey, finalSources, WATCHMODE_CACHE_TTL);
    }
    return finalSources;
  } catch {
    return [];
  }
}

export async function fetchWatchmodeAvailability(
  title: string,
  customApiKey?: string,
  signal?: AbortSignal
): Promise<WatchmodeAvailabilityResult | null> {
  const apiKey = getEffectiveWatchmodeApiKey(customApiKey);
  if (!apiKey || !title.trim()) return null;

  const hit = await searchWatchmodeTitle(title, apiKey, signal);
  if (!hit || signal?.aborted) return null;

  const sources = await fetchWatchmodeSourcesById(hit.id, apiKey, signal);
  if (sources.length === 0) return null;

  return {
    watchmodeId: hit.id,
    matchedTitle: (hit.name || hit.title || title).trim(),
    matchedYear: hit.year ?? null,
    sources,
  };
}

export async function verifyWatchmodeApiKey(
  apiKey: string
): Promise<{ ok: boolean; message: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, message: 'Please enter a valid Watchmode API key.' };
  }
  try {
    const res = await fetch(
      `${WATCHMODE_API_BASE}/search/?apiKey=${encodeURIComponent(trimmed)}&search_value=Inception&search_type=1`
    );
    if (res.ok) {
      return { ok: true, message: 'Watchmode API verified! Streaming availability lookup is active.' };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: 'Watchmode rejected this API key. Please check your key.' };
    }
    return { ok: false, message: `Watchmode returned status ${res.status}.` };
  } catch {
    return { ok: false, message: 'Unable to reach Watchmode right now. Please try again.' };
  }
}
