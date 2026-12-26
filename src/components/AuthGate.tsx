import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Play,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { HERO_BACKDROP_IMG } from '../constants';
import type { AuthUser } from '../types';
import {
  decodeGoogleIdToken,
  registerAccount,
  signInAsGuest,
  signInWithAccount,
  signInWithGoogle,
  type GoogleAccountProfile,
} from '../utils/auth';
import { getRegisteredUsers } from '../utils/ownerRegistry';
import { PWAInstallButton } from './PWAInstallButton';
import { SJLogoMark } from './SJLogo';

interface AuthGateProps {
  onAuthenticated: (user: AuthUser) => void;
}

interface GoogleIdentityGlobal {
  accounts?: {
    id?: {
      initialize: (config: {
        client_id: string;
        callback: (response: { credential?: string }) => void;
        auto_select?: boolean;
      }) => void;
      renderButton: (
        parent: HTMLElement,
        options: {
          theme?: string;
          size?: string;
          width?: number;
          text?: string;
          shape?: string;
        }
      ) => void;
    };
  };
}

function GoogleIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

const GOOGLE_CLIENT_ID =
  typeof import.meta !== 'undefined' && import.meta.env
    ? String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
    : '';

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Google account selector modal (instant fallback when no OAuth client ID is set)
  const [googlePickerOpen, setGooglePickerOpen] = useState(false);
  const [googleName, setGoogleName] = useState('');
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googleOAuthReady, setGoogleOAuthReady] = useState(false);
  const googleBtnHostRef = useRef<HTMLDivElement | null>(null);

  // Only show previously used Google profiles on this browser (never leak counts or other accounts)
  const savedGoogleProfiles = useMemo<GoogleAccountProfile[]>(() => {
    if (!googlePickerOpen) return [];
    return getRegisteredUsers()
      .filter((u) => u.method === 'google' && u.contact.includes('@'))
      .slice(0, 4)
      .map((u) => ({
        name: u.name,
        email: u.contact,
        avatarUrl: u.avatarUrl,
      }));
  }, [googlePickerOpen]);

  // Optional live Google Identity Services OAuth button when VITE_GOOGLE_CLIENT_ID is provided
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    const initGoogleButton = () => {
      const g = (window as unknown as { google?: GoogleIdentityGlobal }).google;
      if (!g?.accounts?.id || !googleBtnHostRef.current) return;
      try {
        g.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (resp) => {
            if (!resp.credential) return;
            const profile = decodeGoogleIdToken(resp.credential);
            if (!profile) {
              setError('Unable to read your Google profile. Please try again.');
              return;
            }
            const res = signInWithGoogle(profile);
            if (!res.ok) {
              setError(res.error);
              return;
            }
            onAuthenticated(res.user);
          },
        });
        googleBtnHostRef.current.innerHTML = '';
        g.accounts.id.renderButton(googleBtnHostRef.current, {
          theme: 'filled_black',
          size: 'large',
          width: 360,
          text: 'continue_with',
          shape: 'pill',
        });
        setGoogleOAuthReady(true);
      } catch {
        setGoogleOAuthReady(false);
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-google-gsi="true"]'
    );
    if (existingScript) {
      initGoogleButton();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.googleGsi = 'true';
    script.onload = initGoogleButton;
    script.onerror = () => setGoogleOAuthReady(false);
    document.head.appendChild(script);
  }, [onAuthenticated]);

  const switchMode = (next: 'signin' | 'signup') => {
    setMode(next);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'signup') {
      if (password !== confirmPassword) {
        setError('Passwords do not match. Please double-check and try again.');
        return;
      }
      setSubmitting(true);
      const res = await registerAccount({ name, contact, password });
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.user);
      return;
    }

    setSubmitting(true);
    const res = await signInWithAccount({ contact, password });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onAuthenticated(res.user);
  };

  const handleInstantGoogleConnect = () => {
    setError(null);
    const existingGoogle = getRegisteredUsers().find(
      (u) => u.method === 'google' && u.contact.includes('@')
    );
    const quickProfile: GoogleAccountProfile = existingGoogle
      ? {
          name: existingGoogle.name,
          email: existingGoogle.contact,
          avatarUrl: existingGoogle.avatarUrl,
        }
      : {
          name: 'Google User',
          email: 'google.viewer@gmail.com',
        };
    const res = signInWithGoogle(quickProfile);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onAuthenticated(res.user);
  };

  const handleGoogleProfileSelect = (profile: GoogleAccountProfile) => {
    setGoogleError(null);
    const res = signInWithGoogle(profile);
    if (!res.ok) {
      setGoogleError(res.error);
      return;
    }
    setGooglePickerOpen(false);
    onAuthenticated(res.user);
  };

  const handleGoogleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleGoogleProfileSelect({
      name: googleName || googleEmail.split('@')[0] || 'Google User',
      email: googleEmail,
    });
  };

  const handleGuestAccess = () => {
    const guest = signInAsGuest();
    onAuthenticated(guest);
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#060608] text-zinc-100">
      {/* Subtle atmospheric cinema backdrop */}
      <img
        src={HERO_BACKDROP_IMG}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full scale-105 object-cover opacity-20 blur-sm"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#060608]/90 via-[#09090b]/85 to-[#060608]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(229,9,20,0.22),_transparent_58%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_80%_20%,_rgba(234,179,8,0.10),_transparent_42%)]"
      />

      {/* Minimal top branding header */}
      <header className="relative z-10 flex items-center justify-between px-4 py-4 sm:px-8 lg:px-12">
        <div className="flex items-center gap-2.5">
          <SJLogoMark className="h-9 w-9 sm:h-10 sm:w-10" />
          <div>
            <p className="font-display text-lg font-bold tracking-tight text-white sm:text-xl">
              <span className="text-[#e50914]">SJ</span>{' '}
              <span className="bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-300 bg-clip-text text-transparent">
                Movie Box
              </span>
            </p>
            <p className="text-[10px] tracking-wide text-zinc-400">
              Family-Safe Cinema Hub
            </p>
          </div>
        </div>

        <PWAInstallButton />
      </header>

      {/* Main Centered Login / Sign Up Card */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-6 sm:px-6">
        <div className="w-full max-w-[440px] rounded-2xl border border-amber-400/20 bg-[#101014]/92 p-6 shadow-2xl shadow-black/80 backdrop-blur-xl sm:p-8">
          {/* Custom Neon Red & Gold Emblem Showcase */}
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-4">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 rounded-[26px] bg-gradient-to-tr from-[#e50914]/35 via-amber-400/20 to-[#e50914]/35 blur-md"
              />
              <img
                src="/assets/aistudio/image_65073403_7bad0fb2.jpg"
                alt="SJ Movie Box Logo"
                className="relative h-20 w-20 rounded-2xl border border-amber-400/35 object-cover shadow-lg sm:h-24 sm:w-24"
              />
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-[26px]">
              {mode === 'signin' ? 'Welcome back' : 'Create free account'}
            </h1>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-zinc-400 sm:text-sm">
              Sign in to stream full movies, Pakistani &amp; Turkish dramas, 4K cinema, cartoons, and full MP3 songs.
            </p>
          </div>

          {/* Prominent Google Sign-In CTA */}
          <div className="mt-6 space-y-2">
            {GOOGLE_CLIENT_ID ? (
              <div
                ref={googleBtnHostRef}
                className={`flex justify-center ${googleOAuthReady ? 'min-h-[44px]' : 'hidden'}`}
              />
            ) : null}

            {!googleOAuthReady ? (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={handleInstantGoogleConnect}
                  className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-white/15 bg-white px-4 text-sm font-semibold text-zinc-900 shadow-md transition-all hover:bg-zinc-100 active:scale-[0.99]"
                >
                  <GoogleIcon className="h-5 w-5 shrink-0" />
                  <span>Continue with Google</span>
                </button>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setGoogleError(null);
                      setGooglePickerOpen(true);
                    }}
                    className="cursor-pointer text-[11px] font-medium text-zinc-400 underline decoration-white/20 underline-offset-2 transition-colors hover:text-zinc-200"
                  >
                    Use a different Google account
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              or with email / phone
            </span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          {/* Segmented Mode Switcher */}
          <div
            role="tablist"
            aria-label="Account access mode"
            className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-zinc-950/90 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => switchMode('signin')}
              className={`min-h-[38px] cursor-pointer rounded-lg text-xs font-semibold transition-colors sm:text-sm ${
                mode === 'signin'
                  ? 'bg-[#e50914] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => switchMode('signup')}
              className={`min-h-[38px] cursor-pointer rounded-lg text-xs font-semibold transition-colors sm:text-sm ${
                mode === 'signup'
                  ? 'bg-[#e50914] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Create Account
            </button>
          </div>

          {/* Auth Form */}
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5" noValidate>
            {mode === 'signup' ? (
              <div className="space-y-1">
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Full Name
                </label>
                <div className="relative flex items-center">
                  <User
                    className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-500"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="min-h-[44px] w-full rounded-xl border border-white/10 bg-zinc-950/90 pl-10 pr-3.5 text-sm text-white placeholder-zinc-500 transition-colors focus:border-amber-400/70 focus:outline-none"
                  />
                </div>
              </div>
            ) : null}

            <div className="space-y-1">
              <label
                htmlFor="auth-contact"
                className="block text-xs font-medium text-zinc-300"
              >
                Email or Phone Number
              </label>
              <div className="relative flex items-center">
                <Mail
                  className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  id="auth-contact"
                  type="text"
                  autoComplete="username"
                  required
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="name@example.com or +92 300 0000000"
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-zinc-950/90 pl-10 pr-3.5 text-sm text-white placeholder-zinc-500 transition-colors focus:border-amber-400/70 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-zinc-300"
              >
                Password
              </label>
              <div className="relative flex items-center">
                <Lock
                  className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'Minimum 6 characters' : 'Enter your password'}
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-zinc-950/90 pl-10 pr-11 text-sm text-white placeholder-zinc-500 transition-colors focus:border-amber-400/70 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-200"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'signup' ? (
              <div className="space-y-1">
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Confirm Password
                </label>
                <div className="relative flex items-center">
                  <Lock
                    className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-500"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="min-h-[44px] w-full rounded-xl border border-white/10 bg-zinc-950/90 pl-10 pr-3.5 text-sm text-white placeholder-zinc-500 transition-colors focus:border-amber-400/70 focus:outline-none"
                  />
                </div>
              </div>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="rounded-xl border border-red-500/35 bg-red-950/40 px-3.5 py-2.5 text-xs leading-relaxed text-red-200"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e50914] via-[#d90b16] to-[#b80710] px-4 text-sm font-semibold text-white shadow-lg shadow-red-950/50 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{mode === 'signup' ? 'Creating account...' : 'Signing in...'}</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>{mode === 'signup' ? 'Create Free Account' : 'Sign In & Start Watching'}</span>
                </>
              )}
            </button>
          </form>

          {/* 1-Click Guest / Demo access */}
          <button
            type="button"
            onClick={handleGuestAccess}
            className="mt-3 inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 text-xs font-semibold text-amber-200 transition-colors hover:border-amber-400/55 hover:bg-amber-500/20 hover:text-amber-100 sm:text-sm"
          >
            <User className="h-4 w-4" aria-hidden="true" />
            <span>Continue as Guest / Demo</span>
          </button>

          <div className="mt-5 rounded-xl border border-emerald-500/25 bg-emerald-950/25 px-3.5 py-2.5 text-center">
            <p className="flex items-start justify-center gap-1.5 text-[11px] leading-relaxed text-emerald-100">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-emerald-200">Verified Official App</strong> • 100% Free Access — Never share your password or OTP with anyone.
              </span>
            </p>
          </div>
        </div>
      </main>

      {/* Instant Google Account Profile Selector Modal */}
      {googlePickerOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="google-picker-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setGooglePickerOpen(false)}
        >
          <div
            className="w-full max-w-[400px] rounded-2xl border border-white/15 bg-[#141418] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow">
                  <GoogleIcon className="h-5 w-5" />
                </span>
                <div>
                  <h2
                    id="google-picker-title"
                    className="text-base font-semibold text-white"
                  >
                    Sign in with Google
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Choose an account to continue to SJ Movie Box
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGooglePickerOpen(false)}
                aria-label="Close Google sign-in"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {savedGoogleProfiles.length > 0 ? (
              <div className="mt-4 space-y-1.5">
                <p className="px-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
                  Saved on this device
                </p>
                {savedGoogleProfiles.map((profile) => (
                  <button
                    key={profile.email}
                    type="button"
                    onClick={() => handleGoogleProfileSelect(profile)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-zinc-900/80 p-2.5 text-left transition-colors hover:border-white/25 hover:bg-zinc-800/90"
                  >
                    {profile.avatarUrl ? (
                      <img
                        src={profile.avatarUrl}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-sm font-bold text-white">
                        {profile.name.trim().charAt(0).toUpperCase() || 'G'}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{profile.name}</p>
                      <p className="truncate text-xs text-zinc-400">{profile.email}</p>
                    </div>
                    <Check className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
                  </button>
                ))}
                <div className="py-1.5 text-center text-[11px] text-zinc-500">
                  or use another Google account
                </div>
              </div>
            ) : null}

            <form onSubmit={handleGoogleFormSubmit} className="mt-3 space-y-3" noValidate>
              <div className="space-y-1">
                <label
                  htmlFor="google-name-input"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Google Display Name
                </label>
                <input
                  id="google-name-input"
                  type="text"
                  required
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  placeholder="Your Name"
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-zinc-950/90 px-3.5 text-sm text-white placeholder-zinc-500 focus:border-blue-400/70 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="google-email-input"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Gmail / Google Email
                </label>
                <input
                  id="google-email-input"
                  type="email"
                  required
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-zinc-950/90 px-3.5 text-sm text-white placeholder-zinc-500 focus:border-blue-400/70 focus:outline-none"
                />
              </div>

              {googleError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-red-500/35 bg-red-950/40 px-3 py-2 text-xs text-red-200"
                >
                  {googleError}
                </p>
              ) : null}

              <button
                type="submit"
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-white px-4 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-100"
              >
                <GoogleIcon className="h-4 w-4" />
                <span>Continue with Google Account</span>
              </button>
            </form>
          </div>
        </div>
      ) : null}

      <footer className="relative z-10 px-4 py-4 text-center text-xs text-zinc-500">
        Created &amp; Developed by <span className="font-medium text-zinc-300">Salman Jatt</span> · SJ Movie Box
      </footer>
    </div>
  );
}
