import type { AuthUser, LoginMethod } from '../types';
import { recordUserActivity, sanitizeAvatarUrl } from './ownerRegistry';

const AUTH_ACCOUNTS_KEY = 'sj_auth_accounts_v1';
const AUTH_SESSION_KEY = 'sj_auth_session_v1';

interface StoredAccount {
  id: string;
  name: string;
  identifier: string; // normalized lowercase email or digits-only phone
  displayIdentifier: string;
  contactType: 'email' | 'phone';
  salt: string;
  passwordHash: string;
  createdAt: number;
}

export interface GoogleAccountProfile {
  name: string;
  email: string;
  avatarUrl?: string;
}

function normalizeIdentifier(raw: string): {
  normalized: string;
  display: string;
  type: 'email' | 'phone' | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { normalized: '', display: '', type: null };

  if (trimmed.includes('@')) {
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
    return {
      normalized: trimmed.toLowerCase(),
      display: trimmed.toLowerCase(),
      type: emailOk ? 'email' : null,
    };
  }

  const digits = trimmed.replace(/[^\d+]/g, '');
  const numericOnly = digits.replace(/\D/g, '');
  if (numericOnly.length >= 7 && numericOnly.length <= 15) {
    return {
      normalized: `tel:${numericOnly}`,
      display: trimmed,
      type: 'phone',
    };
  }

  return { normalized: '', display: trimmed, type: null };
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const payload = `${salt}::${password}::sj-movie-box`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback non-cryptographic digest for restricted non-HTTPS contexts
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
}

function readAccounts(): StoredAccount[] {
  try {
    const raw = window.localStorage.getItem(AUTH_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredAccount[]) : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: StoredAccount[]): void {
  try {
    window.localStorage.setItem(AUTH_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore quota errors
  }
}

function persistSession(user: AuthUser): void {
  try {
    window.localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(user));
  } catch {
    // ignore quota errors
  }
}

export function getActiveSession(): AuthUser | null {
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.name !== 'string') {
      return null;
    }
    const validMethods: LoginMethod[] = ['google', 'email', 'phone', 'guest'];
    const inferredMethod: LoginMethod = parsed.isGuest
      ? 'guest'
      : typeof parsed.contact === 'string' && parsed.contact.includes('@')
        ? 'email'
        : 'phone';
    const method =
      parsed.loginMethod && validMethods.includes(parsed.loginMethod)
        ? parsed.loginMethod
        : inferredMethod;
    return {
      id: parsed.id,
      name: parsed.name,
      contact: typeof parsed.contact === 'string' ? parsed.contact : '',
      isGuest: Boolean(parsed.isGuest),
      loginMethod: method,
      avatarUrl: sanitizeAvatarUrl(parsed.avatarUrl),
      signedInAt: typeof parsed.signedInAt === 'number' ? parsed.signedInAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function logoutUser(): void {
  try {
    window.localStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export function signInAsGuest(): AuthUser {
  const user: AuthUser = {
    id: 'guest-demo',
    name: 'Guest Viewer',
    contact: 'Demo Access · Full Catalog',
    isGuest: true,
    loginMethod: 'guest',
    signedInAt: Date.now(),
  };
  persistSession(user);
  recordUserActivity(user);
  return user;
}

export function signInWithGoogle(
  profile: GoogleAccountProfile
): { ok: true; user: AuthUser } | { ok: false; error: string } {
  const cleanName = profile.name.trim();
  const cleanEmail = profile.email.trim().toLowerCase();
  if (cleanName.length < 2) {
    return { ok: false, error: 'Please enter a valid Google account display name.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid Gmail or Google email address.' };
  }

  const slug = cleanEmail.replace(/[^a-z0-9]/g, '').slice(0, 24);
  const user: AuthUser = {
    id: `google-${slug}`,
    name: cleanName.slice(0, 48),
    contact: cleanEmail,
    isGuest: false,
    loginMethod: 'google',
    avatarUrl: sanitizeAvatarUrl(profile.avatarUrl),
    signedInAt: Date.now(),
  };
  persistSession(user);
  recordUserActivity(user);
  return { ok: true, user };
}

export function decodeGoogleIdToken(credential: string): GoogleAccountProfile | null {
  try {
    const parts = credential.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join('')
    );
    const payload = JSON.parse(json) as {
      name?: string;
      email?: string;
      picture?: string;
    };
    if (!payload.email) return null;
    return {
      name: payload.name || payload.email.split('@')[0],
      email: payload.email,
      avatarUrl: sanitizeAvatarUrl(payload.picture),
    };
  } catch {
    return null;
  }
}

export async function registerAccount(input: {
  name: string;
  contact: string;
  password: string;
}): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }> {
  const cleanName = input.name.trim();
  if (cleanName.length < 2) {
    return { ok: false, error: 'Please enter your full name (at least 2 characters).' };
  }

  const parsedContact = normalizeIdentifier(input.contact);
  if (!parsedContact.type) {
    return { ok: false, error: 'Please enter a valid email address or phone number.' };
  }

  if (input.password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters long.' };
  }

  const accounts = readAccounts();
  if (accounts.some((a) => a.identifier === parsedContact.normalized)) {
    return {
      ok: false,
      error: 'An account with this email or phone already exists. Please Sign In instead.',
    };
  }

  const salt = generateSalt();
  const passwordHash = await hashPassword(input.password, salt);
  const newAccount: StoredAccount = {
    id: `usr-${Date.now().toString(36)}-${salt.slice(0, 6)}`,
    name: cleanName.slice(0, 48),
    identifier: parsedContact.normalized,
    displayIdentifier: parsedContact.display,
    contactType: parsedContact.type,
    salt,
    passwordHash,
    createdAt: Date.now(),
  };

  writeAccounts([newAccount, ...accounts]);

  const user: AuthUser = {
    id: newAccount.id,
    name: newAccount.name,
    contact: newAccount.displayIdentifier,
    isGuest: false,
    loginMethod: newAccount.contactType,
    signedInAt: Date.now(),
  };
  persistSession(user);
  recordUserActivity(user);
  return { ok: true, user };
}

export async function signInWithAccount(input: {
  contact: string;
  password: string;
}): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }> {
  const parsedContact = normalizeIdentifier(input.contact);
  if (!parsedContact.type) {
    return { ok: false, error: 'Enter the email address or phone number for your account.' };
  }
  if (!input.password) {
    return { ok: false, error: 'Please enter your password.' };
  }

  const accounts = readAccounts();
  const found = accounts.find((a) => a.identifier === parsedContact.normalized);
  if (!found) {
    return {
      ok: false,
      error: 'No account found with that email or phone. Create a free account or continue with Google.',
    };
  }

  const candidateHash = await hashPassword(input.password, found.salt);
  if (candidateHash !== found.passwordHash) {
    return { ok: false, error: 'Incorrect password. Please try again.' };
  }

  const user: AuthUser = {
    id: found.id,
    name: found.name,
    contact: found.displayIdentifier,
    isGuest: false,
    loginMethod: found.contactType,
    signedInAt: Date.now(),
  };
  persistSession(user);
  recordUserActivity(user);
  return { ok: true, user };
}
