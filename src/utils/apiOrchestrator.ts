import type { MediaCategory } from '../types';
import { hashKeyPart } from './cache';
import { OFFICIAL_CHANNEL_PRESETS } from './archive';
import { markApiFailed, markApiHealthy, type ResilientApiName } from './resilientFetch';

const KEY_COOLDOWN_PREFIX = 'sj_key_cooldown_v1:';
const QUOTA_COOLDOWN_MS = 10 * 60 * 1000;
const TRANSIENT_COOLDOWN_MS = 60 * 1000;

const keyCooldownMemory = new Map<string, number>();

function cooldownStorageKey(api: ResilientApiName, apiKey: string): string {
  return `${KEY_COOLDOWN_PREFIX}${api}:${hashKeyPart(apiKey)}`;
}

export function isPoolKeyCoolingDown(api: ResilientApiName, apiKey: string): boolean {
  const storageKey = cooldownStorageKey(api, apiKey);
  let until = keyCooldownMemory.get(storageKey) ?? 0;
  if (until <= 0 && typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(storageKey);
      const parsed = raw ? Number(raw) : 0;
      if (Number.isFinite(parsed) && parsed > 0) {
        until = parsed;
        keyCooldownMemory.set(storageKey, until);
      }
    } catch {
      // ignore sessionStorage restrictions
    }
  }
  if (until <= 0) return false;
  if (Date.now() >= until) {
    clearPoolKeyCooldown(api, apiKey);
    return false;
  }
  return true;
}

export function markPoolKeyFailed(api: ResilientApiName, apiKey: string, status?: number): void {
  const isQuotaOrAuth = status === 401 || status === 403 || status === 429;
  const duration = isQuotaOrAuth ? QUOTA_COOLDOWN_MS : TRANSIENT_COOLDOWN_MS;
  const until = Date.now() + duration;
  const storageKey = cooldownStorageKey(api, apiKey);
  keyCooldownMemory.set(storageKey, until);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(storageKey, String(until));
  } catch {
    // ignore storage errors
  }
}

export function clearPoolKeyCooldown(api: ResilientApiName, apiKey: string): void {
  const storageKey = cooldownStorageKey(api, apiKey);
  keyCooldownMemory.delete(storageKey);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // ignore storage errors
  }
}

/**
 * Parses one or multiple API keys (comma, newline, or semicolon separated) from user prefs
 * and environment variables into a deduplicated ordered pool without altering stored prefs.
 */
export function parseApiKeyPool(
  customValue?: string,
  envValues: Array<string | undefined> = [],
  fallbackDefault?: string
): string[] {
  const seen = new Set<string>();
  const pool: string[] = [];

  const pushRaw = (raw?: string) => {
    if (!raw) return;
    const parts = raw
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const part of parts) {
      if (!seen.has(part)) {
        seen.add(part);
        pool.push(part);
      }
    }
  };

  pushRaw(customValue);
  for (const envVal of envValues) {
    pushRaw(envVal);
  }
  if (fallbackDefault) {
    pushRaw(fallbackDefault);
  }

  return pool;
}

/**
 * Returns the candidate keys ordered with healthy (non-cooling-down) keys first,
 * falling back to cooling-down keys only if every key in the pool has cooled down.
 */
export function getOrderedPoolKeys(api: ResilientApiName, pool: string[]): {
  key: string;
  keyIndex: number; // 1-based index within the original pool
}[] {
  if (pool.length === 0) return [];
  const indexed = pool.map((key, idx) => ({
    key,
    keyIndex: idx + 1,
    cooling: isPoolKeyCoolingDown(api, key),
  }));
  const healthy = indexed.filter((item) => !item.cooling);
  const cooling = indexed.filter((item) => item.cooling);
  const ordered = healthy.length > 0 ? healthy : cooling;
  return ordered.map(({ key, keyIndex }) => ({ key, keyIndex }));
}

export interface KeyRotationAttemptResult<T> {
  ok: boolean;
  value?: T;
  quotaOrAuthError?: boolean;
  status?: number;
}

/**
 * Executes an API operation across every key in a pool, silently switching to the next
 * available key on 401/403/429 quota/rate-limit or transient errors without user interruption.
 */
export async function executeWithKeyRotation<T>(
  api: ResilientApiName,
  pool: string[],
  signal: AbortSignal | undefined,
  attemptFn: (
    apiKey: string,
    keyIndex: number,
    keyCount: number
  ) => Promise<KeyRotationAttemptResult<T>>
): Promise<{
  value?: T;
  keyIndex?: number;
  keyCount: number;
}> {
  const candidates = getOrderedPoolKeys(api, pool);
  if (candidates.length === 0) {
    return { keyCount: 0 };
  }

  let anySuccess = false;
  let lastStatus: number | undefined;

  for (const { key, keyIndex } of candidates) {
    if (signal?.aborted) break;
    try {
      const outcome = await attemptFn(key, keyIndex, pool.length);
      if (outcome.ok && outcome.value !== undefined) {
        anySuccess = true;
        clearPoolKeyCooldown(api, key);
        markApiHealthy(api);
        return {
          value: outcome.value,
          keyIndex,
          keyCount: pool.length,
        };
      }
      lastStatus = outcome.status;
      if (outcome.quotaOrAuthError || outcome.status === 401 || outcome.status === 403 || outcome.status === 429) {
        markPoolKeyFailed(api, key, outcome.status ?? 429);
      } else if (outcome.status && outcome.status >= 500) {
        markPoolKeyFailed(api, key, outcome.status);
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') break;
      markPoolKeyFailed(api, key);
    }
  }

  if (!anySuccess && lastStatus && (lastStatus === 403 || lastStatus === 429 || lastStatus >= 500)) {
    markApiFailed(api, lastStatus);
  }
  return { keyCount: pool.length };
}

// ---------------------------------------------------------------------------
// Live Orchestrator Status Telemetry (discreet badge in Player & Settings)
// ---------------------------------------------------------------------------

export interface OrchestratorStatus {
  metadataLabel: string;
  streamLabel: string;
  updatedAt: number;
}

let currentStatus: OrchestratorStatus = {
  metadataLabel: 'TMDB + Catalog',
  streamLabel: 'YouTube Key #1',
  updatedAt: Date.now(),
};

const listeners = new Set<(status: OrchestratorStatus) => void>();

function notifyStatusListeners() {
  const snapshot = { ...currentStatus };
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // ignore listener errors
    }
  }
}

export function getOrchestratorStatus(): OrchestratorStatus {
  return { ...currentStatus };
}

export function subscribeOrchestratorStatus(
  listener: (status: OrchestratorStatus) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function reportMetadataSource(
  sourceName: string,
  keyIndex?: number,
  keyCount?: number
): void {
  const keySuffix =
    typeof keyIndex === 'number' && keyIndex > 0 && (keyCount ?? 1) >= 1
      ? keyCount && keyCount > 1
        ? ` (Key #${keyIndex}/${keyCount})`
        : ''
      : '';
  const nextLabel = `${sourceName}${keySuffix}`;
  if (currentStatus.metadataLabel === nextLabel) return;
  currentStatus = {
    ...currentStatus,
    metadataLabel: nextLabel,
    updatedAt: Date.now(),
  };
  notifyStatusListeners();
}

export function reportStreamSource(
  sourceLabel: string,
  keyIndex?: number,
  keyCount?: number
): void {
  const suffix =
    typeof keyIndex === 'number' && keyIndex > 0
      ? keyCount && keyCount > 1
        ? ` Key #${keyIndex}/${keyCount}`
        : ` Key #${keyIndex}`
      : '';
  const nextLabel = `${sourceLabel}${suffix}`;
  if (currentStatus.streamLabel === nextLabel) return;
  currentStatus = {
    ...currentStatus,
    streamLabel: nextLabel,
    updatedAt: Date.now(),
  };
  notifyStatusListeners();
}

export function formatOrchestratorBadge(status: OrchestratorStatus): string {
  return `Metadata: ${status.metadataLabel} | Stream: ${status.streamLabel}`;
}

// ---------------------------------------------------------------------------
// Metadata-Driven Search Query Builder (Title + Year + Language + Category)
// ---------------------------------------------------------------------------

const LANG_CODE_TO_KEYWORD: Record<string, string> = {
  hi: 'Hindi',
  pa: 'Punjabi',
  ur: 'Urdu',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  kn: 'Kannada',
  tr: 'Turkish',
  ko: 'Korean',
  ar: 'Arabic',
  fa: 'Persian',
  ja: 'Japanese',
  es: 'Spanish',
  fr: 'French',
};

function resolveLanguageHint(rawLanguage?: string, category?: MediaCategory): string {
  if (!rawLanguage) return '';
  const cleaned = rawLanguage.trim();
  if (!cleaned) return '';
  const upper = cleaned.toUpperCase();
  // Skip generic or English labels so English movies search cleanly without extra noise
  if (
    upper === 'EN' ||
    upper === 'ENGLISH' ||
    upper === 'MULTI LANGUAGE' ||
    upper === 'GLOBAL / ALL AGES' ||
    upper === 'UNIVERSAL' ||
    upper.includes('MULTI SUB')
  ) {
    return '';
  }

  const lower = cleaned.toLowerCase();
  if (LANG_CODE_TO_KEYWORD[lower]) {
    // For South Indian films, Hindi dubbed releases dominate full official uploads
    if (category === 'south_indian') return 'Hindi dubbed';
    if (category === 'turkish_drama') return 'Urdu dubbed';
    return LANG_CODE_TO_KEYWORD[lower];
  }

  if (lower.includes('hindi dubbed')) return 'Hindi dubbed';
  if (lower.includes('urdu dubbed')) return 'Urdu dubbed';
  if (lower === 'hindi' || lower === 'punjabi' || lower === 'urdu') return cleaned;
  return '';
}

export interface OrchestratedQueryInput {
  title: string;
  year?: number | null;
  language?: string;
  appLanguageCode?: string;
  category?: MediaCategory;
  isMusic?: boolean;
  channelPresetId?: string;
}

const SOUTH_ASIAN_LANG_REGEX =
  /^(hi|ur|pa|ta|te|ml|kn|bn|mr|gu|hindi|urdu|punjabi|tamil|telugu|malayalam|kannada|hindi dubbed|urdu dubbed)$/i;

const SOUTH_ASIAN_TITLE_HINT_REGEX =
  /\b(hindi|urdu|bollywood|tollywood|kollywood|punjabi|pakistani|pushpa|baahubali|bahubali|kgf|rrr|kalki|salaar|jawan|pathaan|dunki|animal|stree|bhool|singham|devara|war\s*2|kabir|tiger\s*3|gadar|sholay|ddlj|3\s*idiots|dangal|pk|sultan|bajrangi|maula\s*jatt|dilwale|kantara|vikram|leo|jailer|drishyam|hera\s*pheri|munna\s*bhai)\b/i;

export function isHindiOrUrduContext(input: {
  category?: MediaCategory;
  language?: string;
  appLanguageCode?: string;
  title?: string;
}): boolean {
  const appLang = (input.appLanguageCode ?? '').trim().toLowerCase();
  if (appLang === 'hi' || appLang === 'ur' || appLang === 'pa') {
    return true;
  }
  if (
    input.category === 'bollywood' ||
    input.category === 'south_indian' ||
    input.category === 'punjabi' ||
    input.category === 'pak_drama'
  ) {
    return true;
  }
  const mediaLang = (input.language ?? '').trim();
  if (mediaLang && SOUTH_ASIAN_LANG_REGEX.test(mediaLang)) {
    return true;
  }
  if (input.title && SOUTH_ASIAN_TITLE_HINT_REGEX.test(input.title)) {
    return true;
  }
  return false;
}

/**
 * Automatically combines title + release year + language from Metadata APIs (TMDB/OMDb/Trakt)
 * and appends category-accurate full-length official search terms for YouTube playback.
 */
export function buildOrchestratedVideoQuery({
  title,
  year,
  language,
  appLanguageCode,
  category,
  isMusic,
  channelPresetId,
}: OrchestratedQueryInput): string {
  const safeTitle = title.trim();
  if (!safeTitle) return '';

  const preset = OFFICIAL_CHANNEL_PRESETS.find((p) => p.id === channelPresetId);
  if (preset && preset.querySuffix && !isMusic) {
    return `${safeTitle} ${preset.querySuffix}`.trim();
  }

  if (isMusic) {
    return /\b(official|song|audio|video|naat|qawwali|surah)\b/i.test(safeTitle)
      ? safeTitle
      : `${safeTitle} official music video`;
  }

  const currentYear = new Date().getFullYear();
  const validYear =
    typeof year === 'number' && year >= 1920 && year <= currentYear + 1 ? String(year) : '';
  const hasYearInTitle = validYear ? safeTitle.includes(validYear) : false;
  const yearToken = validYear && !hasYearInTitle ? validYear : '';

  const langHint = resolveLanguageHint(language, category);
  const hasLangInTitle = langHint
    ? safeTitle.toLowerCase().includes(langHint.toLowerCase().split(' ')[0])
    : false;
  const langToken = langHint && !hasLangInTitle ? langHint : '';

  const preferHindiUrdu = isHindiOrUrduContext({
    category,
    language,
    appLanguageCode,
    title: safeTitle,
  });

  switch (category) {
    case 'pak_drama':
      return [safeTitle, 'full drama episode'].filter(Boolean).join(' ');
    case 'turkish_drama':
      return [safeTitle, langToken || 'urdu dubbed', 'full drama episode']
        .filter(Boolean)
        .join(' ');
    case 'series':
      return [safeTitle, 'full drama episode'].filter(Boolean).join(' ');
    case 'cartoon':
      return [safeTitle, yearToken, 'cartoon full episode official'].filter(Boolean).join(' ');
    case 'bollywood':
    case 'south_indian':
    case 'punjabi':
    default:
      if (preferHindiUrdu) {
        if (/\bhindi\b|\burdu\b/i.test(safeTitle)) {
          return [safeTitle, yearToken, 'official full movie'].filter(Boolean).join(' ');
        }
        return [safeTitle, yearToken, 'official full movie Hindi dubbed']
          .filter(Boolean)
          .join(' ');
      }
      return [safeTitle, yearToken, 'official full movie'].filter(Boolean).join(' ');
  }
}
