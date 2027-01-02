import { isLowMemoryDevice } from './devicePerf';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  staleUntil?: number;
}

const CACHE_PREFIX = 'sj_cache_v1:';
const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightRevalidations = new Set<string>();
const STALE_GRACE_MS = 24 * 60 * 60 * 1000; // Serve stale instantly for up to 24h while revalidating

function getCacheLimits() {
  const lowMem = isLowMemoryDevice();
  return {
    maxMemoryItems: lowMem ? 64 : 180,
    maxLocalItems: lowMem ? 64 : 160,
    maxLocalBytes: lowMem ? 1024 * 1024 : 3072 * 1024, // 1 MB on 2GB RAM, 3 MB otherwise
  };
}

/**
 * Simple deterministic hash so API keys/tokens aren't written raw into cache keys.
 */
export function hashKeyPart(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function getStaleDeadline(entry: Partial<CacheEntry<unknown>>): number {
  if (typeof entry.staleUntil === 'number') return entry.staleUntil;
  if (typeof entry.expiresAt === 'number') return entry.expiresAt + STALE_GRACE_MS;
  return 0;
}

function pruneMemoryCache(): void {
  const { maxMemoryItems } = getCacheLimits();
  const now = Date.now();
  for (const [k, entry] of memoryCache.entries()) {
    if (getStaleDeadline(entry) <= now) {
      memoryCache.delete(k);
    }
  }
  while (memoryCache.size > maxMemoryItems) {
    const oldestKey = memoryCache.keys().next().value;
    if (!oldestKey) break;
    memoryCache.delete(oldestKey);
  }
}

function pruneLocalStorage(): void {
  try {
    const { maxLocalItems, maxLocalBytes } = getCacheLimits();
    const keys: { key: string; expiresAt: number; size: number }[] = [];
    const now = Date.now();
    let totalBytes = 0;

    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(CACHE_PREFIX)) continue;
      const raw = window.localStorage.getItem(k);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as Partial<CacheEntry<unknown>>;
        if (!parsed.expiresAt || getStaleDeadline(parsed) <= now) {
          window.localStorage.removeItem(k);
        } else {
          const size = raw.length * 2; // approx UTF-16 byte size
          totalBytes += size;
          keys.push({ key: k, expiresAt: parsed.expiresAt, size });
        }
      } catch {
        window.localStorage.removeItem(k);
      }
    }

    if (keys.length > maxLocalItems || totalBytes > maxLocalBytes) {
      keys.sort((a, b) => a.expiresAt - b.expiresAt);
      let idx = 0;
      while (
        idx < keys.length &&
        (keys.length - idx > maxLocalItems || totalBytes > maxLocalBytes)
      ) {
        window.localStorage.removeItem(keys[idx].key);
        totalBytes -= keys[idx].size;
        idx += 1;
      }
    }
  } catch {
    // Ignore storage access errors in private/restricted browsers
  }
}

export const DEFAULT_CACHE_TTL = 30 * 60 * 1000; // 30 minutes

function readRawEntry<T>(key: string): CacheEntry<T> | null {
  const now = Date.now();

  // 1. Check fast in-memory cache first (0ms)
  const mem = memoryCache.get(key);
  if (mem) {
    if (getStaleDeadline(mem) > now) {
      memoryCache.delete(key);
      memoryCache.set(key, mem);
      return mem as CacheEntry<T>;
    }
    memoryCache.delete(key);
  }

  if (typeof window === 'undefined') return null;

  // 2. Check sessionStorage tier for instant tab switches / reloads
  try {
    const sRaw = window.sessionStorage.getItem(CACHE_PREFIX + key);
    if (sRaw) {
      const sParsed = JSON.parse(sRaw) as CacheEntry<T>;
      if (sParsed && typeof sParsed.expiresAt === 'number' && getStaleDeadline(sParsed) > now) {
        memoryCache.set(key, sParsed);
        pruneMemoryCache();
        return sParsed;
      }
      window.sessionStorage.removeItem(CACHE_PREFIX + key);
    }
  } catch {
    // Ignore sessionStorage restrictions
  }

  // 3. Fall back to persistent localStorage cache
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.expiresAt !== 'number' || getStaleDeadline(parsed) <= now) {
      window.localStorage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    memoryCache.set(key, parsed);
    pruneMemoryCache();
    try {
      window.sessionStorage.setItem(CACHE_PREFIX + key, raw);
    } catch {
      // Ignore sessionStorage quota limits
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getCached<T>(key: string): T | null {
  const entry = readRawEntry<T>(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) return null;
  return entry.value;
}

/**
 * Stale-While-Revalidate reader: returns cached data immediately (even if stale)
 * so UI renders at 0ms while callers refresh silently in the background.
 */
export function getStaleCached<T>(key: string): { value: T; isStale: boolean } | null {
  const entry = readRawEntry<T>(key);
  if (!entry) return null;
  return {
    value: entry.value,
    isStale: entry.expiresAt <= Date.now(),
  };
}

/**
 * Deduplicated silent background refresh for Stale-While-Revalidate caching.
 */
export function revalidateInBackground<T>(
  key: string,
  fetcher: () => Promise<T | null | undefined>,
  ttlMs = DEFAULT_CACHE_TTL
): void {
  if (inFlightRevalidations.has(key)) return;
  inFlightRevalidations.add(key);
  void Promise.resolve()
    .then(fetcher)
    .then((fresh) => {
      if (fresh !== null && fresh !== undefined) {
        if (Array.isArray(fresh) && fresh.length === 0) return;
        setCached(key, fresh, ttlMs);
      }
    })
    .catch(() => {
      // Keep stale cache intact on transient network failure
    })
    .finally(() => {
      inFlightRevalidations.delete(key);
    });
}

export function setCached<T>(key: string, value: T, ttlMs = DEFAULT_CACHE_TTL): void {
  const now = Date.now();
  const entry: CacheEntry<T> = {
    value,
    expiresAt: now + ttlMs,
    staleUntil: now + ttlMs + STALE_GRACE_MS,
  };
  memoryCache.delete(key);
  memoryCache.set(key, entry);
  pruneMemoryCache();

  if (typeof window === 'undefined') return;
  try {
    const { maxLocalBytes } = getCacheLimits();
    const serialized = JSON.stringify(entry);
    // Skip persisting oversized single payloads on low-memory devices
    if (serialized.length * 2 > maxLocalBytes / 2) {
      return;
    }
    try {
      window.sessionStorage.setItem(CACHE_PREFIX + key, serialized);
    } catch {
      // Ignore sessionStorage quota errors
    }
    window.localStorage.setItem(CACHE_PREFIX + key, serialized);
    pruneLocalStorage();
  } catch {
    // Quota hit — prune expired/oldest entries and retry once
    pruneLocalStorage();
    try {
      window.localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry));
    } catch {
      // Keep memory cache active even if localStorage is full
    }
  }
}

export function clearApiCache(): void {
  memoryCache.clear();
  if (typeof window === 'undefined') return;
  try {
    const toRemoveLocal: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) toRemoveLocal.push(k);
    }
    for (const k of toRemoveLocal) {
      window.localStorage.removeItem(k);
    }
    const toRemoveSession: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) toRemoveSession.push(k);
    }
    for (const k of toRemoveSession) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}
