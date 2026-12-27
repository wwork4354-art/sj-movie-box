import {
  Bookmark,
  Clock,
  Download,
  LogOut,
  Mail,
  Phone,
  Shield,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { AuthUser, LoginMethod } from '../types';
import { isOwnerEmail } from '../utils/ownerRegistry';

interface UserProfileModalProps {
  user: AuthUser;
  watchlistCount: number;
  downloadsCount: number;
  onOpenVault: () => void;
  onOpenOwnerDashboard: () => void;
  onLogout: () => void;
  onClose: () => void;
}

const METHOD_META: Record<
  LoginMethod,
  { label: string; badgeClass: string }
> = {
  google: {
    label: 'Google Account',
    badgeClass: 'border-blue-400/30 bg-blue-500/15 text-blue-200',
  },
  email: {
    label: 'Email Account',
    badgeClass: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  },
  phone: {
    label: 'Phone Account',
    badgeClass: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
  },
  guest: {
    label: 'Guest / Demo',
    badgeClass: 'border-zinc-500/40 bg-zinc-800/80 text-zinc-300',
  },
};

export function UserProfileModal({
  user,
  watchlistCount,
  downloadsCount,
  onOpenVault,
  onOpenOwnerDashboard,
  onLogout,
  onClose,
}: UserProfileModalProps) {
  const meta = METHOD_META[user.loginMethod] ?? METHOD_META.email;
  const isOwner = isOwnerEmail(user.contact);
  const signedInFormatted = new Date(user.signedInAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const ContactIcon =
    user.loginMethod === 'phone'
      ? Phone
      : user.loginMethod === 'guest'
        ? User
        : Mail;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-[360px] flex-col border-l border-white/10 bg-[#101014] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2
            id="profile-drawer-title"
            className="font-display text-base font-semibold text-white"
          >
            Your Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile drawer"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Profile body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Avatar + Identity */}
          <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-zinc-950/70 p-5 text-center">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                loading="lazy"
                decoding="async"
                className="h-20 w-20 rounded-full border-2 border-amber-400/40 object-cover shadow-lg"
              />
            ) : (
              <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-amber-400/40 bg-gradient-to-br from-[#e50914] to-amber-500 text-3xl font-bold text-white shadow-lg">
                {user.name.trim().charAt(0).toUpperCase() || 'S'}
              </span>
            )}

            <h3 className="mt-3.5 text-lg font-bold text-white">{user.name}</h3>
            <p className="mt-1 flex max-w-full items-center gap-1.5 truncate text-xs text-zinc-400">
              <ContactIcon className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
              <span className="truncate">{user.contact}</span>
            </p>

            <span
              className={`mt-3 inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${meta.badgeClass}`}
            >
              {meta.label}
            </span>
          </div>

          {/* Stats (user's own personal library only) */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenVault();
              }}
              className="flex cursor-pointer flex-col items-start rounded-xl border border-white/10 bg-zinc-900/70 p-3.5 text-left transition-colors hover:border-amber-400/40 hover:bg-zinc-900"
            >
              <span className="flex items-center gap-1.5 text-xs text-zinc-400">
                <Bookmark className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                Watchlist
              </span>
              <span className="mt-1.5 text-2xl font-bold text-white tabular-nums">
                {watchlistCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenVault();
              }}
              className="flex cursor-pointer flex-col items-start rounded-xl border border-white/10 bg-zinc-900/70 p-3.5 text-left transition-colors hover:border-emerald-400/40 hover:bg-zinc-900"
            >
              <span className="flex items-center gap-1.5 text-xs text-zinc-400">
                <Download className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Offline Vault
              </span>
              <span className="mt-1.5 text-2xl font-bold text-white tabular-nums">
                {downloadsCount}
              </span>
            </button>
          </div>

          {/* Session details */}
          <div className="space-y-2.5 rounded-xl border border-white/10 bg-zinc-900/50 p-4 text-xs">
            <div className="flex items-center justify-between gap-2 text-zinc-300">
              <span className="flex items-center gap-1.5 text-zinc-400">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Signed In
              </span>
              <span className="font-medium tabular-nums">{signedInFormatted}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-zinc-300">
              <span className="flex items-center gap-1.5 text-zinc-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Content Filter
              </span>
              <span className="font-medium text-emerald-300">Family-Safe Active</span>
            </div>
          </div>

          {/* Strictly Owner-Only shortcut (invisible to every non-owner user) */}
          {isOwner ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenOwnerDashboard();
              }}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 text-xs font-semibold text-amber-200 transition-colors hover:border-amber-400/60 hover:bg-amber-500/20"
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>Owner Admin Dashboard</span>
            </button>
          ) : null}
        </div>

        {/* Bottom Actions */}
        <div className="space-y-2.5 border-t border-white/10 p-5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenVault();
            }}
            className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-zinc-900 px-4 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800"
          >
            <Bookmark className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>Open Watchlist &amp; Vault</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#e50914] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#c80711]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
