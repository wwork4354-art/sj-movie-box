import { useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  Loader2,
  Play,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AudiusTrack, LibriVoxBook, LibriVoxChapter } from '../types';
import {
  sanitizeDownloadFilename,
  triggerNativeBrowserDownload,
} from '../utils/directDownload';
import {
  LIBRIVOX_PRESETS,
  resolveLibriVoxChapters,
  searchLibriVoxBooks,
} from '../utils/librivox';
import { PosterArtwork } from './PosterArtwork';

interface LibriVoxSectionProps {
  onPlayAudioTrack: (track: AudiusTrack, queue: AudiusTrack[]) => void;
  onNotify?: (msg: string) => void;
}

const ACCENT_TONES = ['amber', 'indigo', 'teal', 'rose', 'slate', 'emerald'] as const;

export function LibriVoxSection({ onPlayAudioTrack, onNotify }: LibriVoxSectionProps) {
  const [preset, setPreset] = useState<(typeof LIBRIVOX_PRESETS)[number]['id']>('adventure');
  const [query, setQuery] = useState('');
  const [books, setBooks] = useState<LibriVoxBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [chaptersMap, setChaptersMap] = useState<Record<string, LibriVoxChapter[]>>({});
  const [loadingBookId, setLoadingBookId] = useState<string | null>(null);

  const activePreset =
    LIBRIVOX_PRESETS.find((p) => p.id === preset) ?? LIBRIVOX_PRESETS[0];

  useEffect(() => {
    if (query.trim()) return;
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    setBlockedMsg(null);
    setActiveBookId(null);

    void searchLibriVoxBooks(activePreset.query, controller.signal, 24)
      .then((res) => {
        if (controller.signal.aborted) return;
        setBooks(res.books);
        if (res.error) setErrorMsg(res.error);
        if (res.blockedReason) setBlockedMsg(res.blockedReason);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [activePreset.query, query]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setBlockedMsg(null);
      setErrorMsg(null);
      return;
    }

    setLoading(true);
    setBlockedMsg(null);
    setErrorMsg(null);
    setActiveBookId(null);
    const res = await searchLibriVoxBooks(trimmed, undefined, 24);
    setBooks(res.books);
    setLoading(false);
    if (res.blockedReason) setBlockedMsg(res.blockedReason);
    else if (res.error) setErrorMsg(res.error);
    else if (res.books.length === 0) {
      onNotify?.(`No free audiobooks matched "${trimmed}". Try another title or author.`);
    }
  };

  const toAudioTrack = (book: LibriVoxBook, ch: LibriVoxChapter, idx: number): AudiusTrack => ({
    id: `lv-${book.id}-${idx}`,
    title: `${book.title} — ${ch.title}`,
    artist: book.author,
    handle: 'librivox',
    genre: `Audiobook · ${book.language}`,
    durationSeconds: 0,
    durationLabel: ch.durationLabel || 'MP3 Chapter',
    playCount: 0,
    playCountLabel: '',
    artworkUrl: book.coverUrl || '',
    streamUrl: ch.mp3Url,
    permalink: book.librivoxUrl,
    sourceLabel: 'LibriVox Audiobook',
  });

  const handleListenBook = async (book: LibriVoxBook) => {
    if (!book.archiveId) {
      window.open(book.librivoxUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    setActiveBookId((prev) => (prev === book.id ? null : book.id));
    let chapters = chaptersMap[book.id];
    if (!chapters) {
      setLoadingBookId(book.id);
      chapters = await resolveLibriVoxChapters(book.archiveId);
      setLoadingBookId(null);
      setChaptersMap((prev) => ({ ...prev, [book.id]: chapters }));
    }

    if (chapters.length > 0) {
      const queue = chapters.map((ch, idx) => toAudioTrack(book, ch, idx));
      onPlayAudioTrack(queue[0], queue);
      onNotify?.(`Playing "${book.title}" (${chapters.length} free MP3 chapters).`);
    } else {
      onNotify?.('No direct MP3 chapters found — open Internet Archive page for full files.');
    }
  };

  const handleDownloadChapter = async (book: LibriVoxBook, ch: LibriVoxChapter, idx: number) => {
    await triggerNativeBrowserDownload(
      ch.mp3Url,
      sanitizeDownloadFilename(`${book.title} - Ch${idx + 1}`, 'mp3'),
      onNotify ?? (() => {})
    );
  };

  const handleDownloadBook = async (book: LibriVoxBook) => {
    if (book.archiveId) {
      setLoadingBookId(book.id);
      const chapters = chaptersMap[book.id] ?? (await resolveLibriVoxChapters(book.archiveId));
      setLoadingBookId(null);
      if (!chaptersMap[book.id]) {
        setChaptersMap((prev) => ({ ...prev, [book.id]: chapters }));
      }
      if (chapters[0]) {
        await handleDownloadChapter(book, chapters[0], 0);
        return;
      }
    }
    onNotify?.('Opening Internet Archive page for direct downloads.');
    window.open(book.librivoxUrl, '_blank', 'noopener,noreferrer');
  };

  const expandedBook = books.find((b) => b.id === activeBookId) ?? null;
  const expandedChapters = expandedBook ? chaptersMap[expandedBook.id] ?? [] : [];

  return (
    <section id="librivox-section" className="perf-row space-y-5 px-4 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-amber-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Internet Archive · LibriVox Collection · Zero CORS · Free MP3 Audiobooks</span>
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            Audiobooks &amp; Stories (LibriVox)
          </h2>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Listen to classic adventures, Sherlock Holmes, Arabian Nights, fairy tales, and world novels directly via Internet Archive with instant MP3 chapter streaming and 1-click downloads.
          </p>
        </div>

        <form onSubmit={(e) => void handleSearch(e)} className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim()) {
                  setBlockedMsg(null);
                  setErrorMsg(null);
                }
              }}
              placeholder="Search audiobook titles..."
              className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#141418] pl-9 pr-8 text-xs text-white placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setBlockedMsg(null);
                  setErrorMsg(null);
                }}
                aria-label="Clear LibriVox search"
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            <span>Search</span>
          </button>
        </form>
      </div>

      <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
        {LIBRIVOX_PRESETS.map((p) => {
          const active = preset === p.id && !query.trim();
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPreset(p.id);
                if (query.trim()) setQuery('');
              }}
              aria-pressed={active}
              className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                active
                  ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                  : 'border-white/10 bg-[#141418] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {blockedMsg ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-4 text-xs text-amber-200">
          {blockedMsg}
        </div>
      ) : null}

      {errorMsg && !blockedMsg ? (
        <div className="rounded-xl border border-white/10 bg-[#121216] p-4 text-xs text-zinc-300">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="overflow-hidden rounded-xl border border-white/10 bg-[#121216] p-3.5">
              <div className="aspect-[4/3] w-full animate-pulse rounded-lg bg-zinc-900" />
              <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-zinc-800" />
              <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-zinc-900" />
            </div>
          ))}
        </div>
      ) : books.length > 0 ? (
        <>
          {expandedBook && expandedChapters.length > 0 ? (
            <div className="rounded-xl border border-amber-400/30 bg-[#141418] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <BookOpen className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>{expandedBook.title} — Chapters ({expandedChapters.length})</span>
                </p>
                <button
                  type="button"
                  onClick={() => setActiveBookId(null)}
                  className="cursor-pointer text-xs text-zinc-400 hover:text-white"
                >
                  Hide
                </button>
              </div>
              <div className="cinema-scroll flex max-h-60 flex-col gap-1 overflow-y-auto">
                {expandedChapters.map((ch, idx) => (
                  <div
                    key={ch.mp3Url}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/10"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const queue = expandedChapters.map((c, i) => toAudioTrack(expandedBook, c, i));
                        onPlayAudioTrack(queue[idx], queue);
                      }}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left text-xs text-zinc-200"
                    >
                      <Play className="h-3 w-3 shrink-0 fill-current text-[#e50914]" aria-hidden="true" />
                      <span className="truncate">{ch.title}</span>
                    </button>
                    <div className="flex shrink-0 items-center gap-2">
                      {ch.durationLabel ? (
                        <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                          {ch.durationLabel}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void handleDownloadChapter(expandedBook, ch, idx)}
                        aria-label={`Download ${ch.title} MP3`}
                        title="Download Chapter MP3"
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-emerald-500/30 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/60"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {books.slice(0, 24).map((book, idx) => (
              <article
                key={book.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] transition-colors hover:border-amber-400/50"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950">
                  <PosterArtwork
                    src={book.coverUrl}
                    alt={book.title}
                    title={book.title}
                    subtitle={book.author}
                    tone={ACCENT_TONES[idx % ACCENT_TONES.length]}
                    kind="music"
                    className="transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200 tabular-nums">
                    {book.totalTime}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                  <div className="space-y-1">
                    <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white">
                      {book.title}
                    </h3>
                    <p className="truncate text-xs text-zinc-400">
                      {book.author} · {book.language}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={loadingBookId === book.id}
                      onClick={() => void handleListenBook(book)}
                      className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
                    >
                      {loadingBookId === book.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      )}
                      <span>Listen</span>
                    </button>

                    <button
                      type="button"
                      disabled={loadingBookId === book.id}
                      onClick={() => void handleDownloadBook(book)}
                      aria-label={`Download ${book.title} MP3`}
                      title="Download Chapter 1 MP3"
                      className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <a
                      href={book.librivoxUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${book.title} on Internet Archive`}
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : !blockedMsg && !errorMsg ? (
        <div className="rounded-xl border border-white/10 bg-[#121216] p-6 text-center text-xs text-zinc-400">
          No audiobooks matched this query. Try searching another title or author.
        </div>
      ) : null}
    </section>
  );
}
