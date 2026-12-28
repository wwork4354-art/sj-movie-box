import type { RadioStation } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { fetchWithTimeout, resilientApiFetch } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const RADIO_HOSTS = [
  'https://de1.api.radio-browser.info/json',
  'https://nl1.api.radio-browser.info/json',
];
const RADIO_CACHE_TTL = 30 * 60 * 1000;

interface RawRadioStation {
  stationuuid?: string;
  name?: string;
  url_resolved?: string;
  url?: string;
  homepage?: string;
  favicon?: string;
  country?: string;
  countrycode?: string;
  tags?: string;
  codec?: string;
  bitrate?: number;
  votes?: number;
}

function mapStation(raw: RawRadioStation): RadioStation | null {
  const uuid = raw.stationuuid?.trim();
  const name = raw.name?.trim();
  const stream = (raw.url_resolved || raw.url || '').trim();
  if (!uuid || !name || !stream) return null;
  if (!/^https?:\/\//i.test(stream)) return null;
  if (!isTextFamilySafe(name) || !isTextFamilySafe(raw.tags || '')) return null;

  const faviconRaw = raw.favicon?.trim();
  const favicon =
    faviconRaw && /^https?:\/\//i.test(faviconRaw)
      ? faviconRaw.replace(/^http:\/\//i, 'https://')
      : undefined;

  const tags = (raw.tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter((t) => Boolean(t) && isTextFamilySafe(t))
    .slice(0, 4);

  return {
    stationuuid: uuid,
    name,
    urlResolved: stream,
    homepage: raw.homepage?.trim() || undefined,
    favicon,
    country: raw.country?.trim() || 'Global',
    countryCode: raw.countrycode?.trim() || undefined,
    tags,
    codec: raw.codec?.trim() || undefined,
    bitrate: typeof raw.bitrate === 'number' && raw.bitrate > 0 ? raw.bitrate : undefined,
    votes: typeof raw.votes === 'number' ? raw.votes : 0,
  };
}

function dedupeStations(stations: RadioStation[]): RadioStation[] {
  const seen = new Set<string>();
  const out: RadioStation[] = [];
  for (const s of stations) {
    const key = s.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

async function fetchRadioPath(path: string, signal?: AbortSignal): Promise<RadioStation[]> {
  for (let i = 0; i < RADIO_HOSTS.length; i++) {
    const host = RADIO_HOSTS[i];
    try {
      const res =
        i === 0
          ? await resilientApiFetch('radio', `${host}${path}`, {}, 4000, signal)
          : await fetchWithTimeout(`${host}${path}`, {}, 4000, signal);
      if (!res.ok) continue;
      const json = (await res.json()) as RawRadioStation[];
      if (!Array.isArray(json)) continue;
      return dedupeStations(
        json.map(mapStation).filter((s): s is RadioStation => s !== null)
      );
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return [];
    }
  }
  return [];
}

export const RADIO_COUNTRY_PRESETS = [
  { id: 'Pakistan', label: 'Pakistan FM' },
  { id: 'global', label: 'Global Top 30' },
  { id: 'India', label: 'India' },
  { id: 'United Kingdom', label: 'UK' },
  { id: 'United Arab Emirates', label: 'UAE' },
  { id: 'Saudi Arabia', label: 'Saudi Arabia' },
  { id: 'Turkey', label: 'Turkey' },
  { id: 'The United States Of America', label: 'USA' },
] as const;

export async function fetchPakistanRadioStations(
  signal?: AbortSignal,
  limit = 30
): Promise<{ stations: RadioStation[] }> {
  return fetchRadioStationsByCountry('Pakistan', signal, limit);
}

export async function fetchGlobalTopRadioStations(
  signal?: AbortSignal,
  limit = 30
): Promise<{ stations: RadioStation[] }> {
  const cacheKey = `radio:topvote:v1:${limit}`;
  const cached = getCached<RadioStation[]>(cacheKey);
  if (cached && cached.length > 0) return { stations: cached };

  const stations = await fetchRadioPath(
    `/stations/topvote/${limit}?hidebroken=true`,
    signal
  );
  if (stations.length > 0) {
    setCached(cacheKey, stations, RADIO_CACHE_TTL);
  }
  return { stations };
}

export async function fetchRadioStationsByCountry(
  country: string,
  signal?: AbortSignal,
  limit = 30
): Promise<{ stations: RadioStation[] }> {
  const cacheKey = `radio:country:v1:${hashKeyPart(country.toLowerCase())}:${limit}`;
  const cached = getCached<RadioStation[]>(cacheKey);
  if (cached && cached.length > 0) return { stations: cached };

  const stations = await fetchRadioPath(
    `/stations/bycountry/${encodeURIComponent(country)}?limit=${limit}&hidebroken=true&order=votes&reverse=true`,
    signal
  );
  if (stations.length > 0) {
    setCached(cacheKey, stations, RADIO_CACHE_TTL);
  }
  return { stations };
}

export async function searchRadioStations(
  rawQuery: string,
  signal?: AbortSignal,
  limit = 30
): Promise<{ stations: RadioStation[]; blockedReason?: string }> {
  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      stations: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  if (!check.cleaned) {
    return fetchPakistanRadioStations(signal, limit);
  }

  const cacheKey = `radio:search:v1:${hashKeyPart(check.cleaned.toLowerCase())}:${limit}`;
  const cached = getCached<RadioStation[]>(cacheKey);
  if (cached && cached.length > 0) return { stations: cached };

  const q = encodeURIComponent(check.cleaned);
  let stations = await fetchRadioPath(
    `/stations/search?name=${q}&limit=${limit}&hidebroken=true&order=votes&reverse=true`,
    signal
  );
  if (stations.length === 0) {
    stations = await fetchRadioPath(
      `/stations/bycountry/${q}?limit=${limit}&hidebroken=true&order=votes&reverse=true`,
      signal
    );
  }
  if (stations.length > 0) {
    setCached(cacheKey, stations, RADIO_CACHE_TTL);
  }
  return { stations };
}
