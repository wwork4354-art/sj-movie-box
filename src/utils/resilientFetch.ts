/**
 * Resilient network helper providing:
 * 1) Strict fast timeout (default 4000ms) with caller AbortSignal forwarding.
 * 2) Per-API cooldown / circuit-breaker persisted in sessionStorage so quota-limited
 *    APIs (e.g. YouTube 403/429) fail over instantly in 0ms without blocking the UI
 *    and automatically retry once the cooldown window expires.
 */

export type ResilientApiName =
  | 'youtube'
  | 'tmdb'
  | 'omdb'
  | 'vimeo'
  | 'jamendo'
  | 'pixabay'
  | 'freesound'
  | 'dailymotion'
  | 'archive'
  | 'tvmaze'
  | 'audius'
  | 'wikimedia'
  | 'librivox'
  | 'jikan'
  | 'quran'
  | 'radio'
  | 'gutendex'
  | 'openlibrary'
  | 'nasa'
  | 'trakt'
  | 'watchmode'
  | 'news';

const COOLDOWN_PREFIX = 'sj_api_cooldown_v1:';
const DEFAULT_TIMEOUT_MS = 3500;
const QUOTA_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes on 403/429 quota limits
const TRANSIENT_COOLDOWN_MS = 90 * 1000; // 90 seconds on network/timeout/5xx

const memoryCooldowns = new Map<ResilientApiName, number>();

function readCooldownUntil(api: ResilientApiName): number {
  const mem = memoryCooldowns.get(api) ?? 0;
  if (mem > 0) return mem;
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.sessionStorage.getItem(COOLDOWN_PREFIX + api);
    const ts = raw ? Number(raw) : 0;
    if (Number.isFinite(ts) && ts > 0) {
      memoryCooldowns.set(api, ts);
      return ts;
    }
  } catch {
    // Ignore storage access errors in private browsing
  }
  return 0;
}

export function isApiCoolingDown(api: ResilientApiName): boolean {
  const until = readCooldownUntil(api);
  if (until <= 0) return false;
  if (Date.now() >= until) {
    // Cooldown elapsed — clear automatically so API is retried cleanly
    markApiHealthy(api);
    return false;
  }
  return true;
}

export function markApiFailed(api: ResilientApiName, status?: number): void {
  const isQuotaOrAuth = status === 403 || status === 429;
  const duration = isQuotaOrAuth ? QUOTA_COOLDOWN_MS : TRANSIENT_COOLDOWN_MS;
  const until = Date.now() + duration;
  memoryCooldowns.set(api, until);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(COOLDOWN_PREFIX + api, String(until));
  } catch {
    // Ignore storage quota errors
  }
}

export function markApiHealthy(api: ResilientApiName): void {
  memoryCooldowns.delete(api);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(COOLDOWN_PREFIX + api);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Fetches with a strict timeout (default 4000ms) while respecting any caller AbortSignal.
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      globalThis.clearTimeout(timer);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', forwardAbort, { once: true });
    }
  }

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    return res;
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error(`Request timed out after ${timeoutMs}ms`);
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', forwardAbort);
    }
  }
}

/**
 * Performs a resilient fetch tied to a named API's cooldown circuit-breaker.
 * Throws cleanly if the API is currently cooling down so callers fall back silently in 0ms.
 */
export async function resilientApiFetch(
  api: ResilientApiName,
  url: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
  externalSignal?: AbortSignal
): Promise<Response> {
  if (isApiCoolingDown(api)) {
    const err = new Error(`${api} is temporarily cooling down`);
    err.name = 'CooldownError';
    throw err;
  }

  try {
    const res = await fetchWithTimeout(url, init, timeoutMs, externalSignal);
    if (res.status === 403 || res.status === 429 || res.status >= 500) {
      markApiFailed(api, res.status);
    } else if (res.ok) {
      markApiHealthy(api);
    }
    return res;
  } catch (err) {
    if ((err as Error)?.name !== 'AbortError') {
      markApiFailed(api);
    }
    throw err;
  }
}
