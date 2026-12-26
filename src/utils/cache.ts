import { isLowMemoryDevice } from './devicePerf';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const CACHE_PREFIX = 'sj_cache_v1:';
const memoryCache = new Map<string, CacheEntry<unknown>>();

function getCacheLimits() {
  const lowMem = isLowMemoryDevice();
  return {
    maxMemoryItems: lowMem ? 24 : 50,
    maxLocalItems: lowMem ? 24 : 50,
    maxLocalBytes: lowMem ? 512 * 1024 : 1536 * 1024, // 512 KB on 2GB RAM, 1.5 MB otherwise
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

function pruneMemoryCache(): void {
  const { maxMemoryItems } = getCacheLimits();
  const now = Date.now();
  for (const [k, entry] of memoryCache.entries()) {
    if (entry.expiresAt <= now) {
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
        if (!parsed.expiresAt || parsed.expiresAt <= now) {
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

export function getCached<T>(key: string): T | null {
  const now = Date.now();

  // 1. Check fast in-memory cache first
  const mem = memoryCache.get(key);
  if (mem) {
    if (mem.expiresAt > now) {
      // Refresh insertion order for lightweight LRU behavior
      memoryCache.delete(key);
      memoryCache.set(key, mem);
      return mem.value as T;
    }
    memoryCache.delete(key);
  }

  // 2. Fall back to persistent localStorage cache
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= now) {
      window.localStorage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    // Warm in-memory tier within strict size cap
    memoryCache.set(key, parsed);
    pruneMemoryCache();
    return parsed.value;
  } catch {
    return null;
  }
}

export function setCached<T>(key: string, value: T, ttlMs: number): void {
  const entry: CacheEntry<T> = {
    value,
    expiresAt: Date.now() + ttlMs,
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
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) toRemove.push(k);
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}
