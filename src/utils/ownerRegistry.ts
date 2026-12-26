import type {
  AuthUser,
  LoginMethod,
  RegisteredUserRecord,
  SupabaseSyncConfig,
} from '../types';

export const REGISTERED_USERS_KEY = 'sj_registered_users';
const OWNER_SYNC_CONFIG_KEY = 'sj_owner_sync_v1';
const OWNER_LOCKOUT_KEY = 'sj_owner_pin_lock_v1';
const OWNER_SEC_LOG_KEY = 'sj_owner_sec_log_v1';
const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 24 * 60 * 60 * 1000;
const MAX_SEC_LOG_ITEMS = 50;

const OWNER_EMAIL = 'wwork4354@gmail.com';
const OWNER_PIN_SALT = 'sj-owner-salt-2026';
const OWNER_PIN_SHA256 =
  '926bdeba5c87f6985f1b978c2c177710b1e3371449f684f16ee8da029f1eaaa5';
const OWNER_PIN_FALLBACK = 'ae5c4fa6fc8e5993';

export interface PinLockoutState {
  failedAttempts: number;
  lockedUntil: number;
  lastFailedAt?: number;
}

export interface PinSecurityEvent {
  id: string;
  timestamp: number;
  attemptNumber: number;
  triggeredLockout: boolean;
  note: string;
}

function readPinLockoutState(): PinLockoutState {
  try {
    const raw = window.localStorage.getItem(OWNER_LOCKOUT_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<PinLockoutState>;
    const now = Date.now();
    const lockedUntil = typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : 0;
    // Automatically clear expired lockout window
    if (lockedUntil > 0 && lockedUntil <= now) {
      window.localStorage.removeItem(OWNER_LOCKOUT_KEY);
      return { failedAttempts: 0, lockedUntil: 0 };
    }
    return {
      failedAttempts: typeof parsed.failedAttempts === 'number' ? Math.max(0, parsed.failedAttempts) : 0,
      lockedUntil,
      lastFailedAt: typeof parsed.lastFailedAt === 'number' ? parsed.lastFailedAt : undefined,
    };
  } catch {
    return { failedAttempts: 0, lockedUntil: 0 };
  }
}

export function getPinLockoutStatus(): {
  isLocked: boolean;
  lockedUntil: number;
  remainingMs: number;
  failedAttempts: number;
  attemptsLeft: number;
} {
  const state = readPinLockoutState();
  const now = Date.now();
  const isLocked = state.lockedUntil > now;
  return {
    isLocked,
    lockedUntil: isLocked ? state.lockedUntil : 0,
    remainingMs: isLocked ? state.lockedUntil - now : 0,
    failedAttempts: state.failedAttempts,
    attemptsLeft: Math.max(0, MAX_PIN_ATTEMPTS - state.failedAttempts),
  };
}

export function getPinSecurityLog(): PinSecurityEvent[] {
  try {
    const raw = window.localStorage.getItem(OWNER_SEC_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is PinSecurityEvent =>
          Boolean(e) && typeof e.id === 'string' && typeof e.timestamp === 'number'
      )
      .slice(0, MAX_SEC_LOG_ITEMS);
  } catch {
    return [];
  }
}

export function clearPinSecurityLog(): void {
  try {
    window.localStorage.removeItem(OWNER_SEC_LOG_KEY);
  } catch {
    // ignore errors
  }
}

export function recordFailedPinAttempt(): {
  isLocked: boolean;
  lockedUntil: number;
  remainingMs: number;
  failedAttempts: number;
  attemptsLeft: number;
} {
  const now = Date.now();
  const current = readPinLockoutState();
  const nextAttempts = current.failedAttempts + 1;
  const triggeredLockout = nextAttempts >= MAX_PIN_ATTEMPTS;
  const lockedUntil = triggeredLockout ? now + LOCKOUT_DURATION_MS : 0;

  try {
    window.localStorage.setItem(
      OWNER_LOCKOUT_KEY,
      JSON.stringify({
        failedAttempts: nextAttempts,
        lockedUntil,
        lastFailedAt: now,
      } satisfies PinLockoutState)
    );

    const log = getPinSecurityLog();
    const entry: PinSecurityEvent = {
      id: `sec-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      attemptNumber: nextAttempts,
      triggeredLockout,
      note: triggeredLockout
        ? '5 wrong PIN attempts — admin access locked for 24 hours'
        : `Failed owner PIN attempt (${nextAttempts}/${MAX_PIN_ATTEMPTS})`,
    };
    window.localStorage.setItem(
      OWNER_SEC_LOG_KEY,
      JSON.stringify([entry, ...log].slice(0, MAX_SEC_LOG_ITEMS))
    );
  } catch {
    // ignore quota errors
  }

  return {
    isLocked: triggeredLockout,
    lockedUntil,
    remainingMs: triggeredLockout ? LOCKOUT_DURATION_MS : 0,
    failedAttempts: nextAttempts,
    attemptsLeft: Math.max(0, MAX_PIN_ATTEMPTS - nextAttempts),
  };
}

export function resetPinAttempts(): void {
  try {
    window.localStorage.removeItem(OWNER_LOCKOUT_KEY);
  } catch {
    // ignore errors
  }
}

export function formatRemainingDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

export function isOwnerEmail(contact?: string | null): boolean {
  if (!contact) return false;
  return contact.trim().toLowerCase() === OWNER_EMAIL;
}

export function sanitizeAvatarUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

async function computePinHash(pin: string): Promise<{ sha256?: string; fallback: string }> {
  const payload = `${OWNER_PIN_SALT}::${pin}::sj-movie-box`;
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const fallback = `${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;

  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    const sha256 = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return { sha256, fallback };
  }
  return { fallback };
}

export async function verifyOwnerPin(pin: string): Promise<boolean> {
  if (getPinLockoutStatus().isLocked) {
    return false;
  }
  const trimmed = pin.trim();
  if (!trimmed) return false;
  const { sha256, fallback } = await computePinHash(trimmed);
  if (sha256) {
    return sha256 === OWNER_PIN_SHA256;
  }
  return fallback === OWNER_PIN_FALLBACK;
}

export function getRegisteredUsers(): RegisteredUserRecord[] {
  try {
    const raw = window.localStorage.getItem(REGISTERED_USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validMethods: LoginMethod[] = ['google', 'email', 'phone', 'guest'];
    return parsed
      .filter(
        (item): item is RegisteredUserRecord =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.contact === 'string'
      )
      .map((item) => ({
        id: item.id,
        name: item.name,
        contact: item.contact,
        method: validMethods.includes(item.method) ? item.method : 'email',
        avatarUrl: sanitizeAvatarUrl(item.avatarUrl),
        firstJoinedAt: typeof item.firstJoinedAt === 'number' ? item.firstJoinedAt : Date.now(),
        lastLoginAt: typeof item.lastLoginAt === 'number' ? item.lastLoginAt : Date.now(),
        loginCount: typeof item.loginCount === 'number' && item.loginCount > 0 ? item.loginCount : 1,
      }))
      .sort((a, b) => b.lastLoginAt - a.lastLoginAt);
  } catch {
    return [];
  }
}

function saveRegisteredUsers(users: RegisteredUserRecord[]): void {
  try {
    window.localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(users));
  } catch {
    // ignore quota errors
  }
}

export function recordUserActivity(user: AuthUser): RegisteredUserRecord[] {
  const now = user.signedInAt || Date.now();
  const normalizedContact = user.contact.trim().toLowerCase();
  const existing = getRegisteredUsers();

  const matchIndex = existing.findIndex(
    (entry) =>
      entry.id === user.id ||
      (!user.isGuest &&
        normalizedContact.length > 0 &&
        entry.contact.trim().toLowerCase() === normalizedContact &&
        entry.method === user.loginMethod)
  );

  let next: RegisteredUserRecord[];
  if (matchIndex >= 0) {
    const prev = existing[matchIndex];
    const updated: RegisteredUserRecord = {
      ...prev,
      name: user.name || prev.name,
      contact: user.contact || prev.contact,
      avatarUrl: sanitizeAvatarUrl(user.avatarUrl) || prev.avatarUrl,
      lastLoginAt: now,
      loginCount: prev.loginCount + 1,
    };
    next = [updated, ...existing.filter((_, idx) => idx !== matchIndex)];
  } else {
    const created: RegisteredUserRecord = {
      id: user.id,
      name: user.name,
      contact: user.contact,
      method: user.loginMethod,
      avatarUrl: sanitizeAvatarUrl(user.avatarUrl),
      firstJoinedAt: now,
      lastLoginAt: now,
      loginCount: 1,
    };
    next = [created, ...existing];
  }

  saveRegisteredUsers(next);

  // Fire-and-forget optional Supabase cloud sync if the owner configured it
  const syncCfg = getSupabaseSyncConfig();
  if (syncCfg) {
    void pushUsersToSupabase(syncCfg, next).catch(() => {
      // keep silent when offline or misconfigured
    });
  }

  return next;
}

export function clearRegisteredUsers(): void {
  try {
    window.localStorage.removeItem(REGISTERED_USERS_KEY);
  } catch {
    // ignore errors
  }
}

export function isTimestampToday(ts: number): boolean {
  const d = new Date(ts);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  // Prevent CSV formula injection in Excel / Google Sheets
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportUsersToCsv(users: RegisteredUserRecord[]): void {
  const headers = [
    'ID',
    'Name',
    'Email / Phone',
    'Login Method',
    'First Joined',
    'Last Active',
    'Login Count',
  ];
  const rows = users.map((u) => [
    escapeCsvCell(u.id),
    escapeCsvCell(u.name),
    escapeCsvCell(u.contact),
    escapeCsvCell(u.method.toUpperCase()),
    escapeCsvCell(new Date(u.firstJoinedAt).toISOString()),
    escapeCsvCell(new Date(u.lastLoginAt).toISOString()),
    escapeCsvCell(u.loginCount),
  ]);
  const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sj-movie-box-users-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportUsersToJson(users: RegisteredUserRecord[]): void {
  const json = JSON.stringify(users, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sj-movie-box-users-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getSupabaseSyncConfig(): SupabaseSyncConfig | null {
  try {
    const raw = window.localStorage.getItem(OWNER_SYNC_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SupabaseSyncConfig>;
    if (!parsed.url || !parsed.anonKey) return null;
    const cleanUrl = sanitizeSupabaseUrl(parsed.url);
    if (!cleanUrl) return null;
    const tableName = (parsed.tableName || 'sj_registered_users').replace(/[^a-zA-Z0-9_]/g, '') || 'sj_registered_users';
    return {
      url: cleanUrl,
      anonKey: parsed.anonKey.trim(),
      tableName,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function sanitizeSupabaseUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function saveSupabaseSyncConfig(config: SupabaseSyncConfig | null): void {
  try {
    if (!config) {
      window.localStorage.removeItem(OWNER_SYNC_CONFIG_KEY);
      return;
    }
    const cleanUrl = sanitizeSupabaseUrl(config.url);
    if (!cleanUrl) return;
    window.localStorage.setItem(
      OWNER_SYNC_CONFIG_KEY,
      JSON.stringify({
        url: cleanUrl,
        anonKey: config.anonKey.trim(),
        tableName: config.tableName.replace(/[^a-zA-Z0-9_]/g, '') || 'sj_registered_users',
        lastSyncedAt: config.lastSyncedAt,
      })
    );
  } catch {
    // ignore errors
  }
}

export async function pushUsersToSupabase(
  config: SupabaseSyncConfig,
  users: RegisteredUserRecord[]
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const cleanUrl = sanitizeSupabaseUrl(config.url);
  if (!cleanUrl) {
    return { ok: false, error: 'Supabase URL must start with https://.' };
  }
  const table = config.tableName.replace(/[^a-zA-Z0-9_]/g, '') || 'sj_registered_users';
  const payload = users.map((u) => ({
    id: u.id,
    name: u.name,
    contact: u.contact,
    method: u.method,
    avatar_url: u.avatarUrl ?? null,
    first_joined_at: new Date(u.firstJoinedAt).toISOString(),
    last_login_at: new Date(u.lastLoginAt).toISOString(),
    login_count: u.loginCount,
  }));

  try {
    const res = await fetch(`${cleanUrl}/rest/v1/${table}`, {
      method: 'POST',
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return { ok: false, error: `Cloud sync failed (HTTP ${res.status}). Check table name and RLS policy.` };
    }
    saveSupabaseSyncConfig({ ...config, lastSyncedAt: Date.now() });
    return { ok: true, count: users.length };
  } catch {
    return { ok: false, error: 'Network error while reaching Supabase.' };
  }
}

export async function pullUsersFromSupabase(
  config: SupabaseSyncConfig
): Promise<{ ok: true; users: RegisteredUserRecord[] } | { ok: false; error: string }> {
  const cleanUrl = sanitizeSupabaseUrl(config.url);
  if (!cleanUrl) {
    return { ok: false, error: 'Supabase URL must start with https://.' };
  }
  const table = config.tableName.replace(/[^a-zA-Z0-9_]/g, '') || 'sj_registered_users';

  try {
    const res = await fetch(`${cleanUrl}/rest/v1/${table}?select=*&order=last_login_at.desc`, {
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
      },
    });
    if (!res.ok) {
      return { ok: false, error: `Pull failed (HTTP ${res.status}). Check table name and read policy.` };
    }
    const rows = (await res.json()) as Array<{
      id?: string;
      name?: string;
      contact?: string;
      method?: LoginMethod;
      avatar_url?: string | null;
      first_joined_at?: string;
      last_login_at?: string;
      login_count?: number;
    }>;

    const merged = new Map<string, RegisteredUserRecord>();
    for (const local of getRegisteredUsers()) {
      merged.set(local.id, local);
    }
    for (const row of rows) {
      if (!row.id || !row.name || !row.contact) continue;
      const incoming: RegisteredUserRecord = {
        id: row.id,
        name: row.name,
        contact: row.contact,
        method:
          row.method === 'google' || row.method === 'email' || row.method === 'phone' || row.method === 'guest'
            ? row.method
            : 'email',
        avatarUrl: sanitizeAvatarUrl(row.avatar_url),
        firstJoinedAt: row.first_joined_at ? Date.parse(row.first_joined_at) || Date.now() : Date.now(),
        lastLoginAt: row.last_login_at ? Date.parse(row.last_login_at) || Date.now() : Date.now(),
        loginCount: typeof row.login_count === 'number' && row.login_count > 0 ? row.login_count : 1,
      };
      const prev = merged.get(incoming.id);
      if (!prev || incoming.lastLoginAt >= prev.lastLoginAt) {
        merged.set(incoming.id, incoming);
      }
    }

    const next = Array.from(merged.values()).sort((a, b) => b.lastLoginAt - a.lastLoginAt);
    saveRegisteredUsers(next);
    saveSupabaseSyncConfig({ ...config, lastSyncedAt: Date.now() });
    return { ok: true, users: next };
  } catch {
    return { ok: false, error: 'Network error while pulling from Supabase.' };
  }
}
