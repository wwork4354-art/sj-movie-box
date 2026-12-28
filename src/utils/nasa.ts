import type { NasaVideoItem } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { resilientApiFetch } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const NASA_SEARCH_API = 'https://images-api.nasa.gov/search';
const NASA_TTL = 30 * 60 * 1000;

interface RawNasaItemData {
  nasa_id?: string;
  title?: string;
  description?: string;
  date_created?: string;
  center?: string;
  keywords?: string[];
  media_type?: string;
}

interface RawNasaItem {
  href?: string;
  data?: RawNasaItemData[];
  links?: Array<{ href?: string; rel?: string; render?: string }>;
}

export const NASA_PRESETS = [
  { id: 'featured', label: 'Featured Space', query: 'earth from space nebula' },
  { id: 'jwst', label: 'James Webb 4K', query: 'james webb telescope' },
  { id: 'mars', label: 'Mars Rovers', query: 'mars perseverance rover' },
  { id: 'apollo', label: 'Apollo & Moon', query: 'apollo moon landing' },
  { id: 'iss', label: 'Space Station (ISS)', query: 'international space station earth' },
  { id: 'blackhole', label: 'Galaxies & Black Holes', query: 'galaxy black hole' },
  { id: 'rocket', label: 'Rocket Launches', query: 'rocket launch artemis' },
] as const;

function toHttps(url?: string): string | undefined {
  if (!url) return undefined;
  return url.trim().replace(/^http:\/\//i, 'https://');
}

export async function searchNasaVideos(
  rawQuery = 'earth from space nebula',
  signal?: AbortSignal,
  limit = 24
): Promise<{ items: NasaVideoItem[]; blockedReason?: string }> {
  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      items: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  const q = check.cleaned || 'earth from space nebula';
  const cacheKey = `nasa:vid:v1:${hashKeyPart(q.toLowerCase())}:${limit}`;
  const cached = getCached<NasaVideoItem[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { items: cached };
  }

  try {
    const url = `${NASA_SEARCH_API}?q=${encodeURIComponent(q)}&media_type=video`;
    const res = await resilientApiFetch('nasa', url, {}, 4000, signal);
    if (!res.ok) return { items: [] };

    const json = (await res.json()) as {
      collection?: { items?: RawNasaItem[] };
    };
    const rawItems = Array.isArray(json.collection?.items) ? json.collection!.items! : [];

    const items: NasaVideoItem[] = [];
    for (const raw of rawItems) {
      const meta = raw.data?.[0];
      const manifestUrl = toHttps(raw.href);
      const title = meta?.title?.trim();
      const nasaId = meta?.nasa_id?.trim();
      if (!nasaId || !title || !manifestUrl) continue;

      const description =
        meta?.description?.replace(/<[^>]*>/g, '').trim() ||
        'High-resolution public-domain space & science video from NASA.';
      if (!isTextFamilySafe(title) || !isTextFamilySafe(description)) continue;

      const thumbLink =
        raw.links?.find((l) => l.rel === 'preview')?.href || raw.links?.[0]?.href;

      items.push({
        nasaId,
        title,
        description,
        dateCreated: meta?.date_created?.slice(0, 10),
        center: meta?.center?.trim() || 'NASA',
        thumbnailUrl: toHttps(thumbLink),
        manifestUrl,
        keywords: Array.isArray(meta?.keywords) ? meta!.keywords!.slice(0, 4) : [],
      });

      if (items.length >= limit) break;
    }

    if (items.length > 0) {
      setCached(cacheKey, items, NASA_TTL);
    }
    return { items };
  } catch {
    return { items: [] };
  }
}

/**
 * Fetches NASA asset manifest JSON array (`item.href`) and selects the best playable MP4 URL.
 */
export async function resolveNasaMp4Url(
  manifestUrl: string,
  signal?: AbortSignal
): Promise<string | null> {
  const safeManifest = toHttps(manifestUrl);
  if (!safeManifest) return null;

  const cacheKey = `nasa:mp4:v1:${hashKeyPart(safeManifest)}`;
  const cached = getCached<string>(cacheKey);
  if (cached) return cached;

  try {
    const res = await resilientApiFetch('nasa', safeManifest, {}, 4000, signal);
    if (!res.ok) return null;
    const assets = (await res.json()) as string[];
    if (!Array.isArray(assets)) return null;

    const mp4s = assets
      .filter((u): u is string => typeof u === 'string' && /\.mp4(\?|$)/i.test(u))
      .map((u) => u.replace(/^http:\/\//i, 'https://'));

    if (mp4s.length === 0) return null;

    const chosen =
      mp4s.find((u) => /~medium\.mp4/i.test(u)) ||
      mp4s.find((u) => /~large\.mp4/i.test(u)) ||
      mp4s.find((u) => /~orig\.mp4/i.test(u)) ||
      mp4s.find((u) => /~mobile\.mp4/i.test(u)) ||
      mp4s[0];

    setCached(cacheKey, chosen, NASA_TTL);
    return chosen;
  } catch {
    return null;
  }
}
