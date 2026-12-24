import { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Link2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { DEFAULT_TMDB_API_KEY, LANGUAGES_13, QUALITY_OPTIONS } from '../constants';
import type { QualityOption, UserPreferences } from '../types';
import { verifyTmdbKey } from '../utils/tmdb';

interface SettingsViewProps {
  preferences: UserPreferences;
  tmdbStatus: 'fallback' | 'loading' | 'live' | 'error';
  liveCount: number;
  onUpdatePreferences: (next: UserPreferences) => void;
  onRefreshCatalog: () => void;
  onOpenCustomStream: () => void;
}

export function SettingsView({
  preferences,
  tmdbStatus,
  liveCount,
  onUpdatePreferences,
  onRefreshCatalog,
  onOpenCustomStream,
}: SettingsViewProps) {
  const [keyDraft, setKeyDraft] = useState(preferences.tmdbApiKey);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSaveAndTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = keyDraft.trim() || DEFAULT_TMDB_API_KEY;
    setKeyDraft(cleaned);
    onUpdatePreferences({ ...preferences, tmdbApiKey: cleaned });
    setTesting(true);
    const res = await verifyTmdbKey(cleaned);
    setTestResult(
      keyDraft.trim()
        ? res
        : {
            ok: res.ok,
            message: res.ok
              ? 'Restored built-in default TMDB API key. Live catalog is active.'
              : res.message,
          }
    );
    setTesting(false);
    if (res.ok) {
      onRefreshCatalog();
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 pb-12 pt-22 sm:px-6 md:pt-24 lg:px-8">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Profile &amp; Settings
        </h1>
        <p className="text-sm text-zinc-400">
          Manage your SJ Movie Box profile, TMDB catalog connection, playback quality, and preferred language.
        </p>
      </div>

      {/* Profile & Creator Credit Card */}
      <section className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#e50914] font-display text-xl font-bold tracking-tight text-white">
            SJ
          </div>
          <div className="space-y-0.5">
            <h2 className="font-display text-lg font-bold text-white">SJ Movie Box</h2>
            <p className="text-sm text-zinc-300">
              Created &amp; Developed by <span className="font-semibold text-white">Salman Jatt</span>
            </p>
            <p className="text-xs text-zinc-400">
              Family-safe streaming profile · 13 languages · Offline Vault enabled
            </p>
          </div>
        </div>
      </section>

      {/* TMDB API Key Configuration */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-white">
              <KeyRound className="h-5 w-5 text-[#e50914]" aria-hidden="true" />
              <span>TMDB Auto-Updating Catalog</span>
            </h2>
            <p className="max-w-xl text-sm text-zinc-400">
              Add your free TMDB v3 API key to automatically pull latest Movies, Web Series, Pakistani &amp; Turkish Dramas, and Cartoons with cast &amp; official trailers. Stored only in your browser.
            </p>
          </div>
          <a
            href="https://www.themoviedb.org/settings/api"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            <span>Get free key</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={(e) => void handleSaveAndTest(e)} className="space-y-3">
          <label htmlFor="tmdb-key" className="block text-xs font-medium text-zinc-300">
            TMDB v3 API Key
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="tmdb-key"
              type="password"
              autoComplete="off"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="Paste your 32-character TMDB v3 API key..."
              className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3.5 font-mono text-sm text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
            />
            <button
              type="submit"
              disabled={testing}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
            >
              {testing ? (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{testing ? 'Checking...' : 'Save & Sync'}</span>
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3 text-xs">
          <span className="text-zinc-400">
            Active catalog source:{' '}
            <span className="font-medium text-zinc-200">
              {tmdbStatus === 'live'
                ? `TMDB Live (${liveCount} safe titles loaded)`
                : tmdbStatus === 'loading'
                  ? 'Syncing TMDB catalog...'
                  : 'Built-in Curated SJ Movie Box Catalog'}
            </span>
          </span>
          {preferences.tmdbApiKey ? (
            <button
              type="button"
              onClick={onRefreshCatalog}
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-zinc-300 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh now</span>
            </button>
          ) : null}
        </div>

        {testResult ? (
          <p
            className={`text-xs ${
              testResult.ok ? 'text-emerald-400' : 'text-amber-300'
            }`}
          >
            {testResult.message}
          </p>
        ) : null}
      </section>

      {/* Default Playback Quality & Language */}
      <section className="grid gap-6 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:grid-cols-2 sm:p-6">
        <div className="space-y-3">
          <h2 className="font-display text-base font-semibold text-white">
            Default Video Quality
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {QUALITY_OPTIONS.map((q) => {
              const active = preferences.defaultQuality === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() =>
                    onUpdatePreferences({
                      ...preferences,
                      defaultQuality: q.id as QualityOption,
                    })
                  }
                  className={`flex min-h-[44px] cursor-pointer flex-col items-start justify-center rounded-lg border px-3 py-2 text-left transition-colors ${
                    active
                      ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                      : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <span className="text-xs font-semibold">{q.label}</span>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                    {q.res}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          <label
            htmlFor="default-language"
            className="font-display block text-base font-semibold text-white"
          >
            Preferred Language (13 Languages)
          </label>
          <select
            id="default-language"
            value={preferences.defaultLanguage}
            onChange={(e) =>
              onUpdatePreferences({ ...preferences, defaultLanguage: e.target.value })
            }
            className="min-h-[44px] w-full rounded-lg border border-white/10 bg-zinc-950 px-3 text-sm text-white focus:border-[#e50914] focus:outline-none"
          >
            {LANGUAGES_13.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name} — {lang.nativeName}
              </option>
            ))}
          </select>
          <p className="text-xs text-zinc-400">
            Applied automatically to subtitles, YouTube caption preferences, and the fullscreen player.
          </p>
        </div>
      </section>

      {/* Strict 100% Family-Safe Filter Lock */}
      <section className="flex flex-col gap-4 rounded-2xl border border-emerald-500/20 bg-emerald-950/20 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-1">
          <h2 className="font-display flex items-center gap-2 text-base font-semibold text-emerald-200">
            <ShieldCheck className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            <span>100% Family-Friendly Safe Filter</span>
          </h2>
          <p className="max-w-xl text-xs leading-relaxed text-emerald-100/80 sm:text-sm">
            Permanently locked ON. All TMDB requests enforce <code className="font-mono text-emerald-200">include_adult=false</code>, and explicit or 18+ keywords are blocked across searches, catalog rows, songs, and custom M3U playlists.
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>Always Active</span>
        </span>
      </section>

      {/* Custom Stream / M3U Launcher */}
      <section className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-white">
            Custom Stream &amp; M3U Playlist Player
          </h2>
          <p className="text-xs text-zinc-400 sm:text-sm">
            Open your own `.m3u8`, `.m3u` playlist file, `.mp4`/`.webm` link, or official YouTube URL in the landscape player.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCustomStream}
          className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white hover:bg-[#c80711]"
        >
          <Link2 className="h-4 w-4" aria-hidden="true" />
          <span>Launch Player</span>
        </button>
      </section>

      <p className="text-center text-xs text-zinc-500">
        SJ Movie Box · Created &amp; Developed by Salman Jatt
      </p>
    </div>
  );
}
