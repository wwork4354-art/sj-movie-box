import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  Download,
  FileJson,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { LoginMethod, RegisteredUserRecord, SupabaseSyncConfig } from '../types';
import {
  REGISTERED_USERS_KEY,
  clearPinSecurityLog,
  clearRegisteredUsers,
  exportUsersToCsv,
  exportUsersToJson,
  formatRemainingDuration,
  getPinLockoutStatus,
  getPinSecurityLog,
  getRegisteredUsers,
  getSupabaseSyncConfig,
  isTimestampToday,
  pullUsersFromSupabase,
  pushUsersToSupabase,
  recordFailedPinAttempt,
  resetPinAttempts,
  saveSupabaseSyncConfig,
  verifyOwnerPin,
  type PinSecurityEvent,
} from '../utils/ownerRegistry';

interface OwnerPinModalProps {
  title?: string;
  subtitle?: string;
  placeholder?: string;
  submitLabel?: string;
  onUnlocked: () => void;
  onClose: () => void;
}

export function OwnerPinModal({
  title = 'Owner Verification',
  subtitle = 'Enter owner PIN to continue',
  placeholder = 'Owner PIN',
  submitLabel = 'Unlock Dashboard',
  onUnlocked,
  onClose,
}: OwnerPinModalProps) {
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockStatus, setLockStatus] = useState(() => getPinLockoutStatus());

  useEffect(() => {
    if (!lockStatus.isLocked) return;
    const timer = window.setInterval(() => {
      setLockStatus(getPinLockoutStatus());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockStatus.isLocked]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const freshStatus = getPinLockoutStatus();
    if (freshStatus.isLocked) {
      setLockStatus(freshStatus);
      setError(`Admin access locked for ${formatRemainingDuration(freshStatus.remainingMs)}.`);
      return;
    }
    setError(null);
    setChecking(true);
    const ok = await verifyOwnerPin(pin);
    setChecking(false);
    if (!ok) {
      const updated = recordFailedPinAttempt();
      setLockStatus(updated);
      setPin('');
      if (updated.isLocked) {
        setError(
          `Too many wrong code attempts. Admin access is locked for 24 hours (${formatRemainingDuration(updated.remainingMs)} remaining).`
        );
      } else {
        setError(
          `Invalid verification code. ${updated.attemptsLeft} attempt${updated.attemptsLeft === 1 ? '' : 's'} left before 24-hour lockout.`
        );
      }
      return;
    }
    resetPinAttempts();
    onUnlocked();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-pin-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] rounded-2xl border border-amber-400/25 bg-[#121216] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                lockStatus.isLocked
                  ? 'bg-red-500/20 text-red-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {lockStatus.isLocked ? (
                <Lock className="h-5 w-5" aria-hidden="true" />
              ) : (
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <div>
              <h2 id="owner-pin-title" className="text-base font-semibold text-white">
                {lockStatus.isLocked ? 'Admin Access Locked' : title}
              </h2>
              <p className="text-xs text-zinc-400">
                {lockStatus.isLocked
                  ? 'Anti-hack 24-hour brute-force lockout active'
                  : subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {lockStatus.isLocked ? (
          <div className="mt-5 space-y-3 rounded-xl border border-red-500/35 bg-red-950/35 p-4 text-center">
            <p className="text-xs leading-relaxed text-red-200">
              5 wrong code attempts were detected and logged. Try again after the security cooldown expires.
            </p>
            <p className="font-mono text-lg font-bold text-red-300 tabular-nums">
              {formatRemainingDuration(lockStatus.remainingMs)}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
            <input
              type="password"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder={placeholder}
              aria-label={placeholder}
              autoComplete="off"
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-950 px-3.5 text-sm text-white placeholder-zinc-500 focus:border-amber-400/70 focus:outline-none"
            />

            {error ? (
              <p
                role="alert"
                className="rounded-lg border border-red-500/35 bg-red-950/40 px-3 py-2 text-xs text-red-200"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={checking || !pin.trim()}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 px-4 text-sm font-semibold text-zinc-950 transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>{checking ? 'Verifying...' : submitLabel}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

interface OwnerAdminDashboardModalProps {
  onClose: () => void;
  onNotify?: (message: string) => void;
}

const METHOD_BADGES: Record<LoginMethod, string> = {
  google: 'border-blue-400/30 bg-blue-500/15 text-blue-200',
  email: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  phone: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
  guest: 'border-zinc-500/35 bg-zinc-800 text-zinc-300',
};

export function OwnerAdminDashboardModal({
  onClose,
  onNotify,
}: OwnerAdminDashboardModalProps) {
  const [users, setUsers] = useState<RegisteredUserRecord[]>(() => getRegisteredUsers());
  const [securityLog, setSecurityLog] = useState<PinSecurityEvent[]>(() => getPinSecurityLog());
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | LoginMethod>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  // Optional Supabase cloud sync panel
  const [showSync, setShowSync] = useState(false);
  const existingSync = useMemo(() => getSupabaseSyncConfig(), []);
  const [syncUrl, setSyncUrl] = useState(existingSync?.url ?? '');
  const [syncKey, setSyncKey] = useState(existingSync?.anonKey ?? '');
  const [syncTable, setSyncTable] = useState(existingSync?.tableName ?? REGISTERED_USERS_KEY);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(
    existingSync?.lastSyncedAt
      ? `Last synced ${new Date(existingSync.lastSyncedAt).toLocaleString()}`
      : null
  );

  const stats = useMemo(() => {
    const joinedUsers = users.filter((u) => u.method !== 'guest');
    const guestSessions = users.filter((u) => u.method === 'guest');
    const activeToday = users.filter((u) => isTimestampToday(u.lastLoginAt)).length;
    const totalLogins = users.reduce((sum, u) => sum + u.loginCount, 0);
    const byMethod: Record<LoginMethod, number> = {
      google: 0,
      email: 0,
      phone: 0,
      guest: guestSessions.length,
    };
    for (const u of joinedUsers) {
      byMethod[u.method] = (byMethod[u.method] || 0) + 1;
    }
    return {
      totalJoined: joinedUsers.length,
      totalAll: users.length,
      activeToday,
      totalLogins,
      byMethod,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (methodFilter !== 'all' && u.method !== methodFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.contact.toLowerCase().includes(q) ||
        u.method.toLowerCase().includes(q)
      );
    });
  }, [users, search, methodFilter]);

  const handleRefresh = () => {
    setUsers(getRegisteredUsers());
    setSecurityLog(getPinSecurityLog());
    onNotify?.('Owner user registry refreshed');
  };

  const handleClear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearRegisteredUsers();
    setUsers([]);
    setConfirmClear(false);
    onNotify?.('Local user registry cleared');
  };

  const buildSyncConfig = (): SupabaseSyncConfig | null => {
    if (!syncUrl.trim() || !syncKey.trim()) return null;
    return {
      url: syncUrl.trim(),
      anonKey: syncKey.trim(),
      tableName: syncTable.trim() || REGISTERED_USERS_KEY,
    };
  };

  const handlePushSync = async () => {
    const cfg = buildSyncConfig();
    if (!cfg) {
      setSyncStatus('Enter both Supabase Project URL and Anon Key first.');
      return;
    }
    setSyncBusy(true);
    saveSupabaseSyncConfig(cfg);
    const res = await pushUsersToSupabase(cfg, users);
    setSyncBusy(false);
    if (!res.ok) {
      setSyncStatus(res.error);
      return;
    }
    setSyncStatus(`Synced ${res.count} user record(s) to cloud.`);
  };

  const handlePullSync = async () => {
    const cfg = buildSyncConfig();
    if (!cfg) {
      setSyncStatus('Enter both Supabase Project URL and Anon Key first.');
      return;
    }
    setSyncBusy(true);
    saveSupabaseSyncConfig(cfg);
    const res = await pullUsersFromSupabase(cfg);
    setSyncBusy(false);
    if (!res.ok) {
      setSyncStatus(res.error);
      return;
    }
    setUsers(res.users);
    setSyncStatus(`Pulled and merged ${res.users.length} user record(s).`);
  };

  const handleDisconnectSync = () => {
    saveSupabaseSyncConfig(null);
    setSyncUrl('');
    setSyncKey('');
    setSyncStatus('Cloud sync disconnected.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-dashboard-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-400/25 bg-[#0e0e12] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#121218] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="owner-dashboard-title"
                className="font-display text-lg font-bold text-white"
              >
                Owner Admin Dashboard
              </h2>
              <p className="text-xs text-zinc-400">
                Private user analytics &amp; registry (<span className="font-mono text-zinc-300">{REGISTERED_USERS_KEY}</span>)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSync((v) => !v)}
              className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                showSync
                  ? 'border-blue-400/50 bg-blue-500/20 text-blue-200'
                  : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cloud Sync</span>
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              aria-label="Refresh user registry"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close owner dashboard"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-300 transition-colors hover:bg-red-950/50 hover:text-red-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-amber-400/20 bg-zinc-900/70 p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Joined Users</span>
                <Users className="h-4 w-4 text-amber-400" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                {stats.totalJoined}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                +{stats.byMethod.guest} guest profile{stats.byMethod.guest === 1 ? '' : 's'}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-400/20 bg-zinc-900/70 p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Active Today</span>
                <UserCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                {stats.activeToday}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                Signed in today
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-zinc-900/70 p-4">
              <p className="text-xs text-zinc-400">Total Sign-Ins</p>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                {stats.totalLogins}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Across all methods
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-zinc-900/70 p-4">
              <p className="text-xs text-zinc-400">Method Breakdown</p>
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-xs tabular-nums">
                <div className="rounded-lg bg-blue-500/10 py-1 text-blue-200">
                  <p className="font-bold">{stats.byMethod.google}</p>
                  <p className="text-[10px] text-blue-300/80">Google</p>
                </div>
                <div className="rounded-lg bg-emerald-500/10 py-1 text-emerald-200">
                  <p className="font-bold">{stats.byMethod.email}</p>
                  <p className="text-[10px] text-emerald-300/80">Email</p>
                </div>
                <div className="rounded-lg bg-amber-500/10 py-1 text-amber-200">
                  <p className="font-bold">{stats.byMethod.phone}</p>
                  <p className="text-[10px] text-amber-300/80">Phone</p>
                </div>
              </div>
            </div>
          </div>

          {/* Optional Supabase Cloud Sync Panel */}
          {showSync ? (
            <div className="space-y-3 rounded-xl border border-blue-400/25 bg-blue-950/15 p-4">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Optional Supabase Cloud Sync
                </h3>
                <p className="text-xs text-zinc-400">
                  By default, users are tracked locally on this browser. Connect a Supabase table (<span className="font-mono">id, name, contact, method, avatar_url, first_joined_at, last_login_at, login_count</span>) to merge records across devices.
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <input
                  type="url"
                  value={syncUrl}
                  onChange={(e) => setSyncUrl(e.target.value)}
                  placeholder="https://xxxx.supabase.co"
                  className="min-h-[38px] rounded-lg border border-white/10 bg-zinc-950 px-3 text-xs text-white placeholder-zinc-500 focus:border-blue-400/60 focus:outline-none"
                />
                <input
                  type="password"
                  value={syncKey}
                  onChange={(e) => setSyncKey(e.target.value)}
                  placeholder="Supabase Anon Public Key"
                  className="min-h-[38px] rounded-lg border border-white/10 bg-zinc-950 px-3 text-xs text-white placeholder-zinc-500 focus:border-blue-400/60 focus:outline-none"
                />
                <input
                  type="text"
                  value={syncTable}
                  onChange={(e) => setSyncTable(e.target.value)}
                  placeholder="sj_registered_users"
                  className="min-h-[38px] rounded-lg border border-white/10 bg-zinc-950 px-3 text-xs text-white placeholder-zinc-500 focus:border-blue-400/60 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => void handlePushSync()}
                  className="min-h-[34px] cursor-pointer rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  Push to Cloud
                </button>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => void handlePullSync()}
                  className="min-h-[34px] cursor-pointer rounded-lg border border-blue-400/35 bg-blue-500/15 px-3 text-xs font-semibold text-blue-200 hover:bg-blue-500/25 disabled:opacity-50"
                >
                  Pull &amp; Merge
                </button>
                {existingSync || syncUrl ? (
                  <button
                    type="button"
                    onClick={handleDisconnectSync}
                    className="min-h-[34px] cursor-pointer rounded-lg border border-white/10 px-3 text-xs text-zinc-400 hover:text-zinc-200"
                  >
                    Disconnect
                  </button>
                ) : null}
                {syncStatus ? (
                  <span className="text-xs text-zinc-300">{syncStatus}</span>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Toolbar: Search, Filter, Export */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[210px] flex-1 max-w-sm">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, email, or phone..."
                  className="min-h-[38px] w-full rounded-lg border border-white/10 bg-zinc-950 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:border-amber-400/60 focus:outline-none sm:text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['all', 'google', 'email', 'phone', 'guest'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethodFilter(m)}
                    className={`min-h-[34px] cursor-pointer rounded-lg border px-2.5 text-xs font-medium capitalize transition-colors ${
                      methodFilter === m
                        ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                        : 'border-white/10 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={filteredUsers.length === 0}
                onClick={() => {
                  exportUsersToCsv(filteredUsers);
                  onNotify?.('Exported user list as CSV');
                }}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                disabled={filteredUsers.length === 0}
                onClick={() => {
                  exportUsersToJson(filteredUsers);
                  onNotify?.('Exported user list as JSON');
                }}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
              >
                <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                disabled={users.length === 0}
                onClick={handleClear}
                onBlur={() => setConfirmClear(false)}
                className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-40 ${
                  confirmClear
                    ? 'border-red-500 bg-red-600 text-white'
                    : 'border-white/10 bg-zinc-900 text-zinc-400 hover:border-red-500/40 hover:text-red-300'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{confirmClear ? 'Confirm Clear' : 'Clear'}</span>
              </button>
            </div>
          </div>

          {/* Registered Users Table */}
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-zinc-950/60">
            {filteredUsers.length === 0 ? (
              <p className="py-12 text-center text-sm text-zinc-500">
                No matching user records yet. Every signup and login will appear here automatically.
              </p>
            ) : (
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-zinc-900/70 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Email / Phone</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">First Joined</th>
                    <th className="px-4 py-3">Last Active</th>
                    <th className="px-4 py-3 text-right">Logins</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="transition-colors hover:bg-white/[0.03]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {u.avatarUrl ? (
                            <img
                              src={u.avatarUrl}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              className="h-8 w-8 shrink-0 rounded-full object-cover"
                            />
                          ) : (
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e50914] to-amber-500 text-xs font-bold text-white">
                              {u.name.trim().charAt(0).toUpperCase() || 'U'}
                            </span>
                          )}
                          <span className="font-medium text-white">{u.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-300">{u.contact}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${METHOD_BADGES[u.method]}`}
                        >
                          {u.method}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-zinc-400 tabular-nums">
                        {new Date(u.firstJoinedAt).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3 text-zinc-300 tabular-nums">
                        {new Date(u.lastLoginAt).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-white tabular-nums">
                        {u.loginCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Failed PIN Attempt / Anti-Hack Security Log */}
          {securityLog.length > 0 ? (
            <div className="space-y-3 rounded-xl border border-red-500/25 bg-red-950/15 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-red-400" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-red-200">
                    Security Log — Failed PIN Attempts ({securityLog.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    clearPinSecurityLog();
                    setSecurityLog([]);
                    onNotify?.('Security log cleared');
                  }}
                  className="cursor-pointer rounded-lg border border-red-500/30 bg-red-950/40 px-2.5 py-1 text-[11px] font-medium text-red-200 hover:bg-red-900/50"
                >
                  Clear Log
                </button>
              </div>
              <ul className="space-y-1.5 text-xs">
                {securityLog.slice(0, 10).map((evt) => (
                  <li
                    key={evt.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-black/30 px-3 py-2"
                  >
                    <span
                      className={
                        evt.triggeredLockout ? 'font-semibold text-red-300' : 'text-zinc-300'
                      }
                    >
                      {evt.note}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      {new Date(evt.timestamp).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
