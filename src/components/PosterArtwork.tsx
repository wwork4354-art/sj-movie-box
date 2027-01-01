import { useState } from 'react';
import { Film, Music2 } from 'lucide-react';

const TONE_STYLES: Record<string, string> = {
  amber: 'from-amber-900/90 via-stone-900 to-zinc-950',
  crimson: 'from-red-950/90 via-zinc-900 to-zinc-950',
  emerald: 'from-emerald-950/90 via-zinc-900 to-zinc-950',
  indigo: 'from-indigo-950/90 via-zinc-900 to-zinc-950',
  teal: 'from-teal-950/90 via-zinc-900 to-zinc-950',
  rose: 'from-rose-950/90 via-zinc-900 to-zinc-950',
  slate: 'from-slate-800/90 via-zinc-900 to-zinc-950',
};

const TONE_ACCENT: Record<string, string> = {
  amber: 'text-amber-300/80',
  crimson: 'text-red-300/80',
  emerald: 'text-emerald-300/80',
  indigo: 'text-indigo-300/80',
  teal: 'text-teal-300/80',
  rose: 'text-rose-300/80',
  slate: 'text-zinc-300/80',
};

interface PosterArtworkProps {
  src?: string;
  alt: string;
  title: string;
  subtitle?: string;
  tone?: string;
  kind?: 'media' | 'music';
  className?: string;
}

export function PosterArtwork({
  src,
  alt,
  title,
  subtitle,
  tone = 'slate',
  kind = 'media',
  className = '',
}: PosterArtworkProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (src && !failed) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-zinc-900">
        {!loaded ? (
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-pulse bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-800"
          />
        ) : null}
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'} ${className}`}
        />
      </div>
    );
  }

  const gradient = TONE_STYLES[tone] ?? TONE_STYLES.slate;
  const accent = TONE_ACCENT[tone] ?? TONE_ACCENT.slate;
  const Icon = kind === 'music' ? Music2 : Film;

  return (
    <div
      className={`poster-grain relative flex h-full w-full flex-col justify-between bg-gradient-to-br ${gradient} p-4 select-none ${className}`}
    >
      <div className="flex items-center justify-between">
        <span className={`text-[11px] font-medium tracking-wide ${accent}`}>
          {kind === 'music' ? 'SJ Audio' : 'SJ Movie Box'}
        </span>
        <Icon className={`h-4 w-4 ${accent}`} aria-hidden="true" />
      </div>

      {/* Subtle architectural geometric frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-1/2 -translate-y-1/2 border-y border-white/10 py-10 opacity-40"
      />

      <div className="relative z-10 space-y-1.5">
        <p className="font-display line-clamp-3 text-base leading-tight font-bold tracking-tight text-white">
          {title}
        </p>
        {subtitle ? (
          <p className="line-clamp-1 text-xs text-zinc-400">{subtitle}</p>
        ) : null}
      </div>
    </div>
  );
}
