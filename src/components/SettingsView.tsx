import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Film,
  Flame,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Lock,
  Music2,
  RefreshCw,
  Shield,
  ShieldCheck,
  Star,
  Tv,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_JAMENDO_CLIENT_ID,
  DEFAULT_OMDB_API_KEY,
  DEFAULT_VIMEO_TOKEN,
  LANGUAGES_13,
  QUALITY_OPTIONS,
} from '../constants';
import type { QualityOption, UserPreferences } from '../types';
import {
  getEffectiveJamendoClientId,
  hasEnvJamendoClientId,
  verifyJamendoClientId,
} from '../utils/jamendo';
import {
  getEffectiveOmdbApiKey,
  hasEnvOmdbApiKey,
  verifyOmdbApiKey,
} from '../utils/omdb';
import {
  getEffectivePixabayApiKey,
  hasEnvPixabayApiKey,
  verifyPixabayApiKey,
} from '../utils/pixabay';
import {
  getEffectiveFreesoundApiKey,
  hasEnvFreesoundApiKey,
  verifyFreesoundApiKey,
} from '../utils/freesound';
import {
  getEffectiveTraktClientId,
  hasEnvTraktClientId,
  verifyTraktClientId,
} from '../utils/trakt';
import {
  getEffectiveWatchmodeApiKey,
  hasEnvWatchmodeApiKey,
  verifyWatchmodeApiKey,
} from '../utils/watchmode';
import {
  getEffectiveTmdbApiKey,
  hasEnvTmdbApiKey,
  verifyTmdbKey,
} from '../utils/tmdb';
import {
  getEffectiveVimeoToken,
  hasEnvVimeoToken,
  verifyVimeoToken,
} from '../utils/vimeo';
import {
  getEffectiveSjDownloaderUrl,
  isTrustedExternalUrl,
  maskApiKey,
} from '../utils/safeFilter';
import {
  formatOrchestratorBadge,
  getOrchestratorStatus,
  subscribeOrchestratorStatus,
} from '../utils/apiOrchestrator';
import {
  getEffectiveYoutubeApiKey,
  hasEnvYoutubeApiKey,
  verifyYouTubeApiKey,
} from '../utils/youtubeApi';
import { AdminApiHealthMonitor } from './AdminApiHealthMonitor';

const APP_VERSION = 'v2.0.0';

interface SettingsViewProps {
  preferences: UserPreferences;
  tmdbStatus: 'fallback' | 'loading' | 'live' | 'error';
  liveCount: number;
  isAdmin: boolean;
  isOwnerAccount: boolean;
  isUnlockedByCode: boolean;
  onUpdatePreferences: (next: UserPreferences) => void;
  onRefreshCatalog: () => void;
  onOpenCustomStream: () => void;
  onVersionSecretTrigger: () => void;
  onLockAdmin: () => void;
  onOpenOwnerDashboard: () => void;
}

interface AdminApiSettingsPanelProps {
  preferences: UserPreferences;
  tmdbStatus: 'fallback' | 'loading' | 'live' | 'error';
  liveCount: number;
  isOwnerAccount: boolean;
  isUnlockedByCode: boolean;
  onUpdatePreferences: (next: UserPreferences) => void;
  onRefreshCatalog: () => void;
  onOpenCustomStream: () => void;
  onLockAdmin: () => void;
  onOpenOwnerDashboard: () => void;
}

function AdminApiSettingsPanel({
  preferences,
  tmdbStatus,
  liveCount,
  isOwnerAccount,
  isUnlockedByCode,
  onUpdatePreferences,
  onRefreshCatalog,
  onOpenCustomStream,
  onLockAdmin,
  onOpenOwnerDashboard,
}: AdminApiSettingsPanelProps) {
  const [keyDraft, setKeyDraft] = useState(preferences.tmdbApiKey);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [ytKeyDraft, setYtKeyDraft] = useState(preferences.youtubeApiKey);
  const [ytTesting, setYtTesting] = useState(false);
  const [ytTestResult, setYtTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const envHasYtKey = hasEnvYoutubeApiKey();
  const effectiveYtKey = getEffectiveYoutubeApiKey(preferences.youtubeApiKey);

  const [vimeoTokenDraft, setVimeoTokenDraft] = useState(preferences.vimeoToken);
  const [vimeoTesting, setVimeoTesting] = useState(false);
  const [vimeoTestResult, setVimeoTestResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const envHasVimeoToken = hasEnvVimeoToken();
  const effectiveVimeoToken = getEffectiveVimeoToken(preferences.vimeoToken);

  const [jamendoIdDraft, setJamendoIdDraft] = useState(preferences.jamendoClientId);
  const [jamendoTesting, setJamendoTesting] = useState(false);
  const [jamendoTestResult, setJamendoTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const envHasJamendoId = hasEnvJamendoClientId();
  const effectiveJamendoId = getEffectiveJamendoClientId(preferences.jamendoClientId);

  const [omdbKeyDraft, setOmdbKeyDraft] = useState(
    preferences.omdbApiKey ?? DEFAULT_OMDB_API_KEY
  );
  const [omdbTesting, setOmdbTesting] = useState(false);
  const [omdbTestResult, setOmdbTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const envHasOmdbKey = hasEnvOmdbApiKey();
  const effectiveOmdbKey = getEffectiveOmdbApiKey(preferences.omdbApiKey);

  const [pixabayKeyDraft, setPixabayKeyDraft] = useState(preferences.pixabayApiKey ?? '');
  const [pixabayTesting, setPixabayTesting] = useState(false);
  const [pixabayTestResult, setPixabayTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const envHasPixabayKey = hasEnvPixabayApiKey();
  const effectivePixabayKey = getEffectivePixabayApiKey(preferences.pixabayApiKey);

  const [freesoundKeyDraft, setFreesoundKeyDraft] = useState(
    preferences.freesoundApiKey ?? ''
  );
  const [freesoundTesting, setFreesoundTesting] = useState(false);
  const [freesoundTestResult, setFreesoundTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const envHasFreesoundKey = hasEnvFreesoundApiKey();
  const effectiveFreesoundKey = getEffectiveFreesoundApiKey(preferences.freesoundApiKey);

  const [traktDraft, setTraktDraft] = useState(preferences.traktClientId ?? '');
  const [traktTesting, setTraktTesting] = useState(false);
  const [traktTestResult, setTraktTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const envHasTraktKey = hasEnvTraktClientId();
  const effectiveTraktKey = getEffectiveTraktClientId(preferences.traktClientId);

  const [watchmodeDraft, setWatchmodeDraft] = useState(preferences.watchmodeApiKey ?? '');
  const [watchmodeTesting, setWatchmodeTesting] = useState(false);
  const [watchmodeTestResult, setWatchmodeTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const envHasWatchmodeKey = hasEnvWatchmodeApiKey();
  const effectiveWatchmodeKey = getEffectiveWatchmodeApiKey(preferences.watchmodeApiKey);

  const [downloaderUrlDraft, setDownloaderUrlDraft] = useState(
    preferences.sjDownloaderUrl ?? ''
  );
  const [downloaderResult, setDownloaderResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const effectiveDownloaderUrl = getEffectiveSjDownloaderUrl(preferences.sjDownloaderUrl);

  const handleSaveDownloaderUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = downloaderUrlDraft.trim();
    if (!cleaned) {
      onUpdatePreferences({ ...preferences, sjDownloaderUrl: '' });
      setDownloaderResult({
        ok: true,
        message: 'Reset to default SJ Downloader URL (supports VITE_SJ_DOWNLOADER_URL).',
      });
      return;
    }
    if (!cleaned.startsWith('https://') || !isTrustedExternalUrl(cleaned)) {
      setDownloaderResult({
        ok: false,
        message:
          'Please enter a valid https:// workers.dev URL (e.g. https://ai-downloader.wwork4354.workers.dev).',
      });
      return;
    }
    const normalized = cleaned.replace(/\/+$/, '');
    setDownloaderUrlDraft(normalized);
    onUpdatePreferences({ ...preferences, sjDownloaderUrl: normalized });
    setDownloaderResult({
      ok: true,
      message: 'SJ Downloader URL saved. Videos will open with ?url=... automatically.',
    });
  };

  const handleSaveAndTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = keyDraft.trim() || getEffectiveTmdbApiKey();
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
              ? hasEnvTmdbApiKey()
                ? 'Active via VITE_TMDB_API_KEY. Live catalog is synced.'
                : 'Restored built-in default TMDB API key. Live catalog is active.'
              : res.message,
          }
    );
    setTesting(false);
    if (res.ok) {
      onRefreshCatalog();
    }
  };

  const handleSaveAndTestYt = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = ytKeyDraft.trim();
    onUpdatePreferences({ ...preferences, youtubeApiKey: cleaned });
    const keyToVerify = getEffectiveYoutubeApiKey(cleaned);
    if (!keyToVerify) {
      setYtTestResult({
        ok: true,
        message:
          'Using backup YouTube safe search embeds. Add VITE_YOUTUBE_API_KEY in .env or paste a key above to enable direct >20 min YouTube Data API v3 lookup.',
      });
      return;
    }
    setYtTesting(true);
    const res = await verifyYouTubeApiKey(keyToVerify);
    setYtTestResult(res);
    setYtTesting(false);
  };

  const handleSaveAndTestVimeo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = vimeoTokenDraft.trim() || DEFAULT_VIMEO_TOKEN;
    setVimeoTokenDraft(cleaned);
    onUpdatePreferences({ ...preferences, vimeoToken: cleaned });
    const tokenToVerify = getEffectiveVimeoToken(cleaned);
    setVimeoTesting(true);
    const res = await verifyVimeoToken(tokenToVerify);
    setVimeoTestResult(
      vimeoTokenDraft.trim()
        ? res
        : {
            ok: res.ok,
            message: res.ok
              ? 'Restored built-in default Vimeo token. HD Films & Docs are active.'
              : res.message,
          }
    );
    setVimeoTesting(false);
  };

  const handleSaveAndTestJamendo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = jamendoIdDraft.trim() || DEFAULT_JAMENDO_CLIENT_ID;
    setJamendoIdDraft(cleaned);
    onUpdatePreferences({ ...preferences, jamendoClientId: cleaned });
    const idToVerify = getEffectiveJamendoClientId(cleaned);
    setJamendoTesting(true);
    const res = await verifyJamendoClientId(idToVerify);
    setJamendoTestResult(
      jamendoIdDraft.trim()
        ? res
        : {
            ok: res.ok,
            message: res.ok
              ? 'Restored built-in default Jamendo client_id. Full MP3 Songs are active.'
              : res.message,
          }
    );
    setJamendoTesting(false);
  };

  const handleSaveAndTestOmdb = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = omdbKeyDraft.trim() || DEFAULT_OMDB_API_KEY;
    setOmdbKeyDraft(cleaned);
    onUpdatePreferences({ ...preferences, omdbApiKey: cleaned });
    const keyToVerify = getEffectiveOmdbApiKey(cleaned);
    setOmdbTesting(true);
    const res = await verifyOmdbApiKey(keyToVerify);
    setOmdbTestResult(
      omdbKeyDraft.trim()
        ? res
        : {
            ok: res.ok,
            message: res.ok
              ? 'Restored built-in default OMDb API key. IMDb ratings & awards are active.'
              : res.message,
          }
    );
    setOmdbTesting(false);
  };

  const handleSaveAndTestPixabay = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pixabayKeyDraft.trim();
    onUpdatePreferences({ ...preferences, pixabayApiKey: cleaned });
    const keyToVerify = getEffectivePixabayApiKey(cleaned);
    if (!keyToVerify) {
      setPixabayTestResult({
        ok: true,
        message: 'Cleared custom Pixabay API key.',
      });
      return;
    }
    setPixabayTesting(true);
    const res = await verifyPixabayApiKey(keyToVerify);
    setPixabayTestResult(res);
    setPixabayTesting(false);
  };

  const handleSaveAndTestFreesound = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = freesoundKeyDraft.trim();
    onUpdatePreferences({ ...preferences, freesoundApiKey: cleaned });
    const keyToVerify = getEffectiveFreesoundApiKey(cleaned);
    if (!keyToVerify) {
      setFreesoundTestResult({
        ok: true,
        message: 'Cleared custom Freesound API token.',
      });
      return;
    }
    setFreesoundTesting(true);
    const res = await verifyFreesoundApiKey(keyToVerify);
    setFreesoundTestResult(res);
    setFreesoundTesting(false);
  };

  const handleSaveAndTestTrakt = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = traktDraft.trim();
    onUpdatePreferences({ ...preferences, traktClientId: cleaned });
    const keyToVerify = getEffectiveTraktClientId(cleaned);
    if (!keyToVerify) {
      setTraktTestResult({ ok: true, message: 'Cleared custom Trakt.tv Client ID.' });
      return;
    }
    setTraktTesting(true);
    const res = await verifyTraktClientId(keyToVerify);
    setTraktTestResult(res);
    setTraktTesting(false);
  };

  const handleSaveAndTestWatchmode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = watchmodeDraft.trim();
    onUpdatePreferences({ ...preferences, watchmodeApiKey: cleaned });
    const keyToVerify = getEffectiveWatchmodeApiKey(cleaned);
    if (!keyToVerify) {
      setWatchmodeTestResult({ ok: true, message: 'Cleared custom Watchmode API key.' });
      return;
    }
    setWatchmodeTesting(true);
    const res = await verifyWatchmodeApiKey(keyToVerify);
    setWatchmodeTestResult(res);
    setWatchmodeTesting(false);
  };

  return (
    <div className="space-y-8 border-t border-amber-400/20 pt-8">
      {/* Developer Admin Header Bar */}
      <section className="flex flex-col gap-4 rounded-2xl border border-amber-400/30 bg-amber-950/20 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-0.5">
            <h2 className="font-display text-lg font-bold text-white">
              API Keys &amp; Developer Admin
            </h2>
            <p className="text-xs text-amber-100/80">
              {isOwnerAccount
                ? 'Signed in as verified owner account. These controls are hidden from regular users.'
                : 'Unlocked for this session via admin code. These controls are hidden from regular users.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenOwnerDashboard}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3.5 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-500/25"
          >
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Admin Dashboard</span>
          </button>
          {isUnlockedByCode && !isOwnerAccount ? (
            <button
              type="button"
              onClick={onLockAdmin}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-200 transition-colors hover:bg-zinc-800"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lock Panel</span>
            </button>
          ) : null}
        </div>
      </section>

      {/* Admin-Only Live 20-API Health Monitor */}
      <AdminApiHealthMonitor preferences={preferences} />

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
                ? hasEnvTmdbApiKey() && preferences.tmdbApiKey === getEffectiveTmdbApiKey()
                  ? `Active via VITE_TMDB_API_KEY (${liveCount} safe titles loaded)`
                  : `TMDB Live (${liveCount} safe titles loaded)`
                : tmdbStatus === 'loading'
                  ? 'Syncing TMDB catalog...'
                  : 'Built-in Curated SJ Movie Box Catalog'}
            </span>
            {preferences.tmdbApiKey ? (
              <span className="ml-2 font-mono text-[11px] text-zinc-500">
                ({maskApiKey(preferences.tmdbApiKey)})
              </span>
            ) : null}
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
          <p className={`text-xs ${testResult.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
            {testResult.message}
          </p>
        ) : null}
      </section>

      {/* YouTube Data API v3 Full-Length (>20 min) Key Configuration */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-white">
              <Tv className="h-5 w-5 text-[#e50914]" aria-hidden="true" />
              <span>YouTube Data API v3 (Full 20+ Min Lookup)</span>
            </h2>
            <p className="max-w-xl text-sm text-zinc-400">
              Automatically finds and plays full-length (&gt;20 minute) embeddable movies, drama episodes, and cartoons using <code className="font-mono text-zinc-200">videoDuration=long</code> &amp; <code className="font-mono text-zinc-200">safeSearch=strict</code>. Reads <code className="font-mono text-zinc-200">VITE_YOUTUBE_API_KEY</code> automatically, or paste a key below.
            </p>
          </div>
          <a
            href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            <span>Get API key</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={(e) => void handleSaveAndTestYt(e)} className="space-y-3">
          <label htmlFor="yt-key" className="block text-xs font-medium text-zinc-300">
            YouTube Data API v3 Key (optional override)
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="yt-key"
              type="password"
              autoComplete="off"
              value={ytKeyDraft}
              onChange={(e) => setYtKeyDraft(e.target.value)}
              placeholder={
                envHasYtKey
                  ? 'Loaded from VITE_YOUTUBE_API_KEY (leave blank to use env)'
                  : 'Paste YouTube Data API v3 key (AIza...)...'
              }
              className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3.5 font-mono text-sm text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
            />
            <button
              type="submit"
              disabled={ytTesting}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
            >
              {ytTesting ? (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{ytTesting ? 'Checking...' : 'Save & Verify'}</span>
            </button>
          </div>
        </form>

        <p className="border-t border-white/5 pt-3 text-xs text-zinc-400">
          Status:{' '}
          <span className="font-medium text-zinc-200">
            {effectiveYtKey
              ? envHasYtKey && !preferences.youtubeApiKey
                ? 'Active via VITE_YOUTUBE_API_KEY (safeSearch=strict)'
                : 'Active via custom key (safeSearch=strict)'
              : 'Backup safe embed active (add VITE_YOUTUBE_API_KEY to enable direct API results)'}
          </span>
          {effectiveYtKey ? (
            <span className="ml-2 font-mono text-[11px] text-zinc-500">
              ({maskApiKey(effectiveYtKey)})
            </span>
          ) : null}
        </p>

        {ytTestResult ? (
          <p className={`text-xs ${ytTestResult.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
            {ytTestResult.message}
          </p>
        ) : null}
      </section>

      {/* Optional Vimeo API Bearer Token Configuration */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-white">
              <Film className="h-5 w-5 text-teal-400" aria-hidden="true" />
              <span>Vimeo API (HD Films &amp; Docs)</span>
            </h2>
            <p className="max-w-xl text-sm text-zinc-400">
              Optional Bearer access token for streaming safe HD independent films &amp; documentaries via <code className="font-mono text-zinc-200">filter_content_rating=safe</code>. Reads <code className="font-mono text-zinc-200">VITE_VIMEO_TOKEN</code> automatically, or paste a token below.
            </p>
          </div>
          <a
            href="https://developer.vimeo.com/apps"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            <span>Get Vimeo token</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={(e) => void handleSaveAndTestVimeo(e)} className="space-y-3">
          <label htmlFor="vimeo-token" className="block text-xs font-medium text-zinc-300">
            Vimeo API Access Token (optional override)
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="vimeo-token"
              type="password"
              autoComplete="off"
              value={vimeoTokenDraft}
              onChange={(e) => setVimeoTokenDraft(e.target.value)}
              placeholder={
                envHasVimeoToken
                  ? 'Loaded from VITE_VIMEO_TOKEN (leave blank to use env)'
                  : 'Paste Vimeo personal access token (Bearer)...'
              }
              className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3.5 font-mono text-sm text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
            />
            <button
              type="submit"
              disabled={vimeoTesting}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
            >
              {vimeoTesting ? (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{vimeoTesting ? 'Checking...' : 'Save & Verify'}</span>
            </button>
          </div>
        </form>

        <p className="border-t border-white/5 pt-3 text-xs text-zinc-400">
          Status:{' '}
          <span className="font-medium text-zinc-200">
            {envHasVimeoToken && !preferences.vimeoToken
              ? 'Active via VITE_VIMEO_TOKEN (filter_content_rating=safe)'
              : effectiveVimeoToken === DEFAULT_VIMEO_TOKEN
                ? 'Active via built-in default token (filter_content_rating=safe)'
                : 'Active via custom token (filter_content_rating=safe)'}
          </span>
          {effectiveVimeoToken ? (
            <span className="ml-2 font-mono text-[11px] text-zinc-500">
              ({maskApiKey(effectiveVimeoToken)})
            </span>
          ) : null}
        </p>

        {vimeoTestResult ? (
          <p className={`text-xs ${vimeoTestResult.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
            {vimeoTestResult.message}
          </p>
        ) : null}
      </section>

      {/* Jamendo Music API (Full MP3 Songs & 1-Click Download) Configuration */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-white">
              <Music2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <span>Jamendo Music API (Full MP3 Songs)</span>
            </h2>
            <p className="max-w-xl text-sm text-zinc-400">
              Streams and downloads full-length Creative Commons MP3 songs via Jamendo v3.0. Reads <code className="font-mono text-zinc-200">VITE_JAMENDO_CLIENT_ID</code> automatically, with a built-in default client ID pre-configured.
            </p>
          </div>
          <a
            href="https://developer.jamendo.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            <span>Get Jamendo ID</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={(e) => void handleSaveAndTestJamendo(e)} className="space-y-3">
          <label htmlFor="jamendo-id" className="block text-xs font-medium text-zinc-300">
            Jamendo Client ID
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="jamendo-id"
              type="password"
              autoComplete="off"
              value={jamendoIdDraft}
              onChange={(e) => setJamendoIdDraft(e.target.value)}
              placeholder={
                envHasJamendoId
                  ? 'Loaded from VITE_JAMENDO_CLIENT_ID'
                  : 'Enter Jamendo client_id...'
              }
              className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3.5 font-mono text-sm text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
            />
            <button
              type="submit"
              disabled={jamendoTesting}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
            >
              {jamendoTesting ? (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{jamendoTesting ? 'Checking...' : 'Save & Verify'}</span>
            </button>
          </div>
        </form>

        <p className="border-t border-white/5 pt-3 text-xs text-zinc-400">
          Status:{' '}
          <span className="font-medium text-zinc-200">
            {envHasJamendoId && !preferences.jamendoClientId
              ? 'Active via VITE_JAMENDO_CLIENT_ID'
              : effectiveJamendoId === DEFAULT_JAMENDO_CLIENT_ID
                ? 'Active via built-in default client_id (Full MP3 + download)'
                : 'Active via custom client_id (Full MP3 + download)'}
          </span>
          {effectiveJamendoId ? (
            <span className="ml-2 font-mono text-[11px] text-zinc-500">
              ({maskApiKey(effectiveJamendoId)})
            </span>
          ) : null}
        </p>

        {jamendoTestResult ? (
          <p className={`text-xs ${jamendoTestResult.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
            {jamendoTestResult.message}
          </p>
        ) : null}
      </section>

      {/* OMDb API (Official IMDb Ratings, Rotten Tomatoes & Awards) Configuration */}
      <section className="space-y-4 rounded-2xl border border-amber-400/20 bg-[#121216] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-white">
              <Star className="h-5 w-5 fill-amber-400 text-amber-400" aria-hidden="true" />
              <span>OMDb API (IMDb Ratings &amp; Awards)</span>
            </h2>
            <p className="max-w-xl text-sm text-zinc-400">
              Enriches movies and TV shows with official IMDb ratings, Rotten Tomatoes scores, runtime, box office, director, full cast, and awards. Reads <code className="font-mono text-zinc-200">VITE_OMDB_API_KEY</code> automatically, with a built-in default key pre-configured.
            </p>
          </div>
          <a
            href="https://www.omdbapi.com/apikey.aspx"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            <span>Get OMDb Key</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={(e) => void handleSaveAndTestOmdb(e)} className="space-y-3">
          <label htmlFor="omdb-key" className="block text-xs font-medium text-zinc-300">
            OMDb API Key
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="omdb-key"
              type="password"
              autoComplete="off"
              value={omdbKeyDraft}
              onChange={(e) => setOmdbKeyDraft(e.target.value)}
              placeholder={
                envHasOmdbKey ? 'Loaded from VITE_OMDB_API_KEY' : 'Enter OMDb API key...'
              }
              className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3.5 font-mono text-sm text-white placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={omdbTesting}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
            >
              {omdbTesting ? (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{omdbTesting ? 'Checking...' : 'Save & Verify'}</span>
            </button>
          </div>
        </form>

        <p className="border-t border-white/5 pt-3 text-xs text-zinc-400">
          Status:{' '}
          <span className="font-medium text-zinc-200">
            {envHasOmdbKey && !preferences.omdbApiKey
              ? 'Active via VITE_OMDB_API_KEY'
              : effectiveOmdbKey === DEFAULT_OMDB_API_KEY
                ? 'Active via built-in default key (IMDb, RT & Awards)'
                : 'Active via custom OMDb API key'}
          </span>
          {effectiveOmdbKey ? (
            <span className="ml-2 font-mono text-[11px] text-zinc-500">
              ({maskApiKey(effectiveOmdbKey)})
            </span>
          ) : null}
        </p>

        {omdbTestResult ? (
          <p className={`text-xs ${omdbTestResult.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
            {omdbTestResult.message}
          </p>
        ) : null}
      </section>

      {/* Pixabay API Key Configuration (Free HD Video Clips & Wallpapers) */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-white">
              <ImageIcon className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              Pixabay API (HD Video Clips &amp; Wallpapers)
            </h2>
            <p className="max-w-xl text-sm text-zinc-400">
              Unlocks royalty-free HD stock video clips and downloadable 4K widescreen wallpapers inside SJ Movie Box. Reads <code className="font-mono text-zinc-200">VITE_PIXABAY_API_KEY</code> automatically if configured.
            </p>
          </div>
          <a
            href="https://pixabay.com/api/docs/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            <span>Get Pixabay Key</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={(e) => void handleSaveAndTestPixabay(e)} className="space-y-3">
          <label htmlFor="pixabay-key" className="block text-xs font-medium text-zinc-300">
            Pixabay API Key (Optional)
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="pixabay-key"
              type="password"
              autoComplete="off"
              value={pixabayKeyDraft}
              onChange={(e) => setPixabayKeyDraft(e.target.value)}
              placeholder={
                envHasPixabayKey
                  ? 'Loaded from VITE_PIXABAY_API_KEY'
                  : 'Paste free Pixabay API key...'
              }
              className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3.5 font-mono text-sm text-white placeholder-zinc-500 focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={pixabayTesting}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
            >
              {pixabayTesting ? (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{pixabayTesting ? 'Checking...' : 'Save & Verify'}</span>
            </button>
          </div>
        </form>

        <p className="border-t border-white/5 pt-3 text-xs text-zinc-400">
          Status:{' '}
          <span className="font-medium text-zinc-200">
            {effectivePixabayKey
              ? envHasPixabayKey && !preferences.pixabayApiKey
                ? 'Active via VITE_PIXABAY_API_KEY'
                : 'Active via custom Pixabay API key'
              : 'Not configured (optional)'}
          </span>
          {effectivePixabayKey ? (
            <span className="ml-2 font-mono text-[11px] text-zinc-500">
              ({maskApiKey(effectivePixabayKey)})
            </span>
          ) : null}
        </p>

        {pixabayTestResult ? (
          <p className={`text-xs ${pixabayTestResult.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
            {pixabayTestResult.message}
          </p>
        ) : null}
      </section>

      {/* Freesound API Token Configuration (Sound Effects & Audio Clips) */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-white">
              <Volume2 className="h-5 w-5 text-rose-400" aria-hidden="true" />
              Freesound API (Sound Effects &amp; Audio Clips)
            </h2>
            <p className="max-w-xl text-sm text-zinc-400">
              Unlocks searchable sound effects and ambient audio clip previews. Reads <code className="font-mono text-zinc-200">VITE_FREESOUND_API_KEY</code> automatically if configured.
            </p>
          </div>
          <a
            href="https://freesound.org/apiv2/apply/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            <span>Get Freesound Token</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={(e) => void handleSaveAndTestFreesound(e)} className="space-y-3">
          <label htmlFor="freesound-key" className="block text-xs font-medium text-zinc-300">
            Freesound API Token (Optional)
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="freesound-key"
              type="password"
              autoComplete="off"
              value={freesoundKeyDraft}
              onChange={(e) => setFreesoundKeyDraft(e.target.value)}
              placeholder={
                envHasFreesoundKey
                  ? 'Loaded from VITE_FREESOUND_API_KEY'
                  : 'Paste free Freesound API token...'
              }
              className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3.5 font-mono text-sm text-white placeholder-zinc-500 focus:border-rose-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={freesoundTesting}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
            >
              {freesoundTesting ? (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{freesoundTesting ? 'Checking...' : 'Save & Verify'}</span>
            </button>
          </div>
        </form>

        <p className="border-t border-white/5 pt-3 text-xs text-zinc-400">
          Status:{' '}
          <span className="font-medium text-zinc-200">
            {effectiveFreesoundKey
              ? envHasFreesoundKey && !preferences.freesoundApiKey
                ? 'Active via VITE_FREESOUND_API_KEY'
                : 'Active via custom Freesound token'
              : 'Not configured (optional)'}
          </span>
          {effectiveFreesoundKey ? (
            <span className="ml-2 font-mono text-[11px] text-zinc-500">
              ({maskApiKey(effectiveFreesoundKey)})
            </span>
          ) : null}
        </p>

        {freesoundTestResult ? (
          <p className={`text-xs ${freesoundTestResult.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
            {freesoundTestResult.message}
          </p>
        ) : null}
      </section>

      {/* Trakt.tv API v2 Configuration (Trending Movies & TV Shows) */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-white">
              <Flame className="h-5 w-5 text-[#e50914]" aria-hidden="true" />
              Trakt.tv API (Trending Movies &amp; Shows)
            </h2>
            <p className="max-w-xl text-sm text-zinc-400">
              Unlocks real-time trending movies, trending TV shows, ratings, watcher counts, and search. Reads{' '}
              <code className="font-mono text-zinc-200">VITE_TRAKT_CLIENT_ID</code> automatically if configured.
            </p>
          </div>
          <a
            href="https://trakt.tv/oauth/applications"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            <span>Get Client ID</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={(e) => void handleSaveAndTestTrakt(e)} className="space-y-3">
          <label htmlFor="trakt-client-id" className="block text-xs font-medium text-zinc-300">
            Trakt.tv Client ID (Optional)
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="trakt-client-id"
              type="password"
              autoComplete="off"
              value={traktDraft}
              onChange={(e) => setTraktDraft(e.target.value)}
              placeholder={
                envHasTraktKey
                  ? 'Loaded from VITE_TRAKT_CLIENT_ID'
                  : 'Paste Trakt.tv Client ID...'
              }
              className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3.5 font-mono text-sm text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
            />
            <button
              type="submit"
              disabled={traktTesting}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
            >
              {traktTesting ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>{traktTesting ? 'Checking...' : 'Save & Verify'}</span>
            </button>
          </div>
        </form>

        <p className="border-t border-white/5 pt-3 text-xs text-zinc-400">
          Status:{' '}
          <span className="font-medium text-zinc-200">
            {effectiveTraktKey
              ? envHasTraktKey && !preferences.traktClientId
                ? 'Active via VITE_TRAKT_CLIENT_ID'
                : 'Active via custom Trakt Client ID'
              : 'Not configured (optional)'}
          </span>
          {effectiveTraktKey ? (
            <span className="ml-2 font-mono text-[11px] text-zinc-500">
              ({maskApiKey(effectiveTraktKey)})
            </span>
          ) : null}
        </p>

        {traktTestResult ? (
          <p className={`text-xs ${traktTestResult.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
            {traktTestResult.message}
          </p>
        ) : null}
      </section>

      {/* Watchmode API v1 Configuration (Streaming Availability) */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-white">
              <Tv className="h-5 w-5 text-sky-400" aria-hidden="true" />
              Watchmode API (Streaming Availability)
            </h2>
            <p className="max-w-xl text-sm text-zinc-400">
              Shows official platforms (subscription, free, rent, buy) where movies &amp; TV shows are available alongside the built-in player. Reads{' '}
              <code className="font-mono text-zinc-200">VITE_WATCHMODE_API_KEY</code> automatically if configured.
            </p>
          </div>
          <a
            href="https://api.watchmode.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            <span>Get API Key</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={(e) => void handleSaveAndTestWatchmode(e)} className="space-y-3">
          <label htmlFor="watchmode-api-key" className="block text-xs font-medium text-zinc-300">
            Watchmode API Key (Optional)
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="watchmode-api-key"
              type="password"
              autoComplete="off"
              value={watchmodeDraft}
              onChange={(e) => setWatchmodeDraft(e.target.value)}
              placeholder={
                envHasWatchmodeKey
                  ? 'Loaded from VITE_WATCHMODE_API_KEY'
                  : 'Paste Watchmode API key...'
              }
              className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3.5 font-mono text-sm text-white placeholder-zinc-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={watchmodeTesting}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
            >
              {watchmodeTesting ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>{watchmodeTesting ? 'Checking...' : 'Save & Verify'}</span>
            </button>
          </div>
        </form>

        <p className="border-t border-white/5 pt-3 text-xs text-zinc-400">
          Status:{' '}
          <span className="font-medium text-zinc-200">
            {effectiveWatchmodeKey
              ? envHasWatchmodeKey && !preferences.watchmodeApiKey
                ? 'Active via VITE_WATCHMODE_API_KEY'
                : 'Active via custom Watchmode API key'
              : 'Not configured (optional)'}
          </span>
          {effectiveWatchmodeKey ? (
            <span className="ml-2 font-mono text-[11px] text-zinc-500">
              ({maskApiKey(effectiveWatchmodeKey)})
            </span>
          ) : null}
        </p>

        {watchmodeTestResult ? (
          <p className={`text-xs ${watchmodeTestResult.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
            {watchmodeTestResult.message}
          </p>
        ) : null}
      </section>

      {/* SJ Downloader URL Configuration */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:p-6">
        <div className="space-y-1">
          <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-white">
            <Link2 className="h-5 w-5 text-[#e50914]" aria-hidden="true" />
            <span>SJ Downloader App URL</span>
          </h2>
          <p className="max-w-xl text-sm text-zinc-400">
            Set your deployed Cloudflare Worker URL (ending in <code className="font-mono text-zinc-200">.workers.dev</code>). Every &ldquo;Download via SJ Downloader&rdquo; button automatically passes the active video link as <code className="font-mono text-zinc-200">?url=...</code>.
          </p>
        </div>

        <form onSubmit={handleSaveDownloaderUrl} className="space-y-3">
          <label htmlFor="sj-downloader-url" className="block text-xs font-medium text-zinc-300">
            SJ Downloader URL
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="sj-downloader-url"
              type="url"
              autoComplete="off"
              value={downloaderUrlDraft}
              onChange={(e) => setDownloaderUrlDraft(e.target.value)}
              placeholder="https://ai-downloader.wwork4354.workers.dev"
              className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3.5 font-mono text-sm text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711]"
            >
              Save URL
            </button>
          </div>
        </form>

        <p className="border-t border-white/5 pt-3 text-xs text-zinc-400">
          Active URL:{' '}
          <span className="font-mono text-zinc-200">{effectiveDownloaderUrl}</span>
        </p>

        {downloaderResult ? (
          <p className={`text-xs ${downloaderResult.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
            {downloaderResult.message}
          </p>
        ) : null}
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
    </div>
  );
}

export function SettingsView({
  preferences,
  tmdbStatus,
  liveCount,
  isAdmin,
  isOwnerAccount,
  isUnlockedByCode,
  onUpdatePreferences,
  onRefreshCatalog,
  onOpenCustomStream,
  onVersionSecretTrigger,
  onLockAdmin,
  onOpenOwnerDashboard,
}: SettingsViewProps) {
  const versionClicksRef = useRef(0);
  const resetTimerRef = useRef<number | null>(null);
  const [orchestratorStatus, setOrchestratorStatus] = useState(() =>
    getOrchestratorStatus()
  );

  useEffect(() => {
    return subscribeOrchestratorStatus((next) => setOrchestratorStatus(next));
  }, []);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleVersionClick = () => {
    versionClicksRef.current += 1;
    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current);
    }
    if (versionClicksRef.current >= 5) {
      versionClicksRef.current = 0;
      onVersionSecretTrigger();
      return;
    }
    resetTimerRef.current = window.setTimeout(() => {
      versionClicksRef.current = 0;
    }, 3000);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 pb-12 pt-30 sm:px-6 md:pt-24 lg:px-8">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Profile &amp; Settings
        </h1>
        <p className="text-sm text-zinc-400">
          {isAdmin
            ? 'Manage your playback preferences, API keys, and developer admin controls.'
            : 'Manage your playback quality, preferred language, and family-safe viewing preferences.'}
        </p>
      </div>

      {/* Profile & Creator Credit Card */}
      <section className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#121216] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#e50914] font-display text-xl font-bold tracking-tight text-white">
            SJ
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold text-white">SJ Movie Box</h2>
              <button
                type="button"
                onClick={handleVersionClick}
                className="cursor-default select-none rounded border border-white/10 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-400"
              >
                {APP_VERSION}
              </button>
            </div>
            <p className="text-sm text-zinc-300">
              Created &amp; Developed by <span className="font-semibold text-white">Salman Jatt</span>
            </p>
            <p className="text-xs text-zinc-400">
              Family-safe streaming profile · 13 languages · Offline Vault enabled
            </p>
            <p className="pt-0.5 font-mono text-[11px] text-emerald-300/90">
              {formatOrchestratorBadge(orchestratorStatus)}
            </p>
          </div>
        </div>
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
              const isAuto = q.tier === 'auto';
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
                    isAuto ? 'col-span-2' : ''
                  } ${
                    active
                      ? q.tier === '8k'
                        ? 'border-fuchsia-400/70 bg-fuchsia-500/20 text-fuchsia-100'
                        : q.tier === '4k'
                          ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                          : q.tier === '2k'
                            ? 'border-indigo-400/70 bg-indigo-500/20 text-indigo-100'
                            : 'border-[#e50914] bg-[#e50914]/15 text-white'
                      : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <span className="text-xs font-semibold">{q.label}</span>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                    {q.res} · {q.bitrate}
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
            Applied automatically to subtitles, caption preferences, and the fullscreen player.
          </p>
        </div>
      </section>

      {/* Strict 100% Family-Friendly Safe Filter Lock */}
      <section className="flex flex-col gap-4 rounded-2xl border border-emerald-500/20 bg-emerald-950/20 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-1">
          <h2 className="font-display flex items-center gap-2 text-base font-semibold text-emerald-200">
            <ShieldCheck className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            <span>100% Family-Friendly Safe Mode</span>
          </h2>
          <p className="max-w-xl text-xs leading-relaxed text-emerald-100/80 sm:text-sm">
            Always enabled across movies, dramas, cartoons, anime, music, radio, books, and space videos so every viewing session stays clean and suitable for all ages.
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>Always Active</span>
        </span>
      </section>

      {/* Admin-Only API Keys & Developer Panel (completely unmounted for regular users) */}
      {isAdmin ? (
        <AdminApiSettingsPanel
          preferences={preferences}
          tmdbStatus={tmdbStatus}
          liveCount={liveCount}
          isOwnerAccount={isOwnerAccount}
          isUnlockedByCode={isUnlockedByCode}
          onUpdatePreferences={onUpdatePreferences}
          onRefreshCatalog={onRefreshCatalog}
          onOpenCustomStream={onOpenCustomStream}
          onLockAdmin={onLockAdmin}
          onOpenOwnerDashboard={onOpenOwnerDashboard}
        />
      ) : null}

      <p className="text-center text-xs text-zinc-500">
        SJ Movie Box ·{' '}
        <button
          type="button"
          onClick={handleVersionClick}
          className="cursor-default select-none font-mono text-xs text-zinc-500"
        >
          {APP_VERSION}
        </button>{' '}
        · Created &amp; Developed by Salman Jatt
      </p>
    </div>
  );
}
