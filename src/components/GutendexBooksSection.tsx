import { useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { GutendexBook } from '../types';
import {
  GUTENDEX_PRESETS,
  fetchBookReaderText,
  fetchGutendexBooks,
  formatDownloadCount,
} from '../utils/gutendex';
import {
  sanitizeDownloadFilename,
  triggerNativeBrowserDownload,
} from '../utils/directDownload';
import { PosterArtwork } from './PosterArtwork';

interface GutendexBooksSectionProps {
  onNotify: (msg: string) => void;
}

const ACCENT_TONES = ['amber', 'indigo', 'teal', 'rose', 'slate', 'crimson'] as const;

export function GutendexBooksSection({ onNotify }: GutendexBooksSectionProps) {
  const [books, setBooks] = useState<GutendexBook[]>([]);
  const [sourceLabel, setSourceLabel] = useState('Open Library & Project Gutenberg');
  const [activePreset, setActivePreset] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const [readerBook, setReaderBook] = useState<GutendexBook | null>(null);
  const [readerText, setReaderText] = useState<string | null>(null);
  const [readerTruncated, setReaderTruncated] = useState(false);
  const [readerIsSynopsis, setReaderIsSynopsis] = useState(false);
  const [readerLoading, setReaderLoading] = useState(false);
  const [fontSize, setFontSize] = useState<'sm' | 'base' | 'lg'>('base');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setBlockedMsg(null);
    void fetchGutendexBooks(activePreset, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res.blockedReason) setBlockedMsg(res.blockedReason);
        if (res.sourceLabel) setSourceLabel(res.sourceLabel);
        setBooks(res.books);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [activePreset]);

  useEffect(() => {
    if (!readerBook) {
      setReaderText(null);
      setReaderTruncated(false);
      setReaderIsSynopsis(false);
      return;
    }
    const controller = new AbortController();
    setReaderLoading(true);
    void fetchBookReaderText(readerBook, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res) {
          setReaderText(res.text);
          setReaderTruncated(res.truncated);
          setReaderIsSynopsis(Boolean(res.isSynopsis));
        } else {
          setReaderText(null);
          setReaderIsSynopsis(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setReaderLoading(false);
      });
    return () => controller.abort();
  }, [readerBook]);

  useEffect(() => {
    if (!readerBook) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReaderBook(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readerBook]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setActivePreset('');
      setBlockedMsg(null);
      return;
    }
    setSearching(true);
    setBlockedMsg(null);
    const res = await fetchGutendexBooks(trimmed);
    setSearching(false);
    if (res.blockedReason) {
      setBlockedMsg(res.blockedReason);
      setBooks([]);
      return;
    }
    if (res.sourceLabel) setSourceLabel(res.sourceLabel);
    setBooks(res.books);
    if (res.books.length === 0) {
      onNotify(`No free books matched "${trimmed}". Try another title or author.`);
    }
  };

  const handleDownload = async (
    book: GutendexBook,
    prefer: 'epub' | 'html' | 'pdf' = 'epub'
  ) => {
    const url =
      prefer === 'pdf'
        ? book.pdfUrl || book.epubUrl || book.htmlUrl || book.textUrl
        : prefer === 'html'
          ? book.htmlUrl || book.epubUrl || book.pdfUrl || book.textUrl
          : book.epubUrl || book.pdfUrl || book.htmlUrl || book.textUrl;
    if (!url) {
      window.open(book.readUrl, '_blank', 'noopener,noreferrer');
      onNotify('Opening online book page for reading and downloads.');
      return;
    }
    const ext =
      url === book.epubUrl
        ? 'epub'
        : url === book.pdfUrl
          ? 'pdf'
          : url === book.htmlUrl
            ? 'html'
            : 'txt';
    setDownloadingId(book.id);
    try {
      const filename = sanitizeDownloadFilename(book.title, ext);
      await triggerNativeBrowserDownload(url, filename, onNotify);
    } finally {
      setDownloadingId(null);
    }
  };

  const getBookStatLabel = (book: GutendexBook): string => {
    if (book.downloadCount > 0) return `${formatDownloadCount(book.downloadCount)} downloads`;
    if (book.editionCount && book.editionCount > 0) return `${book.editionCount} editions`;
    if (book.firstPublishYear) return `${book.firstPublishYear}`;
    return 'Free Read';
  };

  const getBookBadgeLabel = (book: GutendexBook): string => {
    if (book.downloadCount > 0) return formatDownloadCount(book.downloadCount);
    if (book.firstPublishYear) return String(book.firstPublishYear);
    return 'FREE';
  };

  return (
    <section id="gutendex-books-section" className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-xs font-medium text-amber-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{sourceLabel} · 100% Free &amp; Keyless</span>
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Free Books &amp; Stories
          </h1>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Read classic world literature, adventures, and fairy tales online via Open Library, Project Gutenberg, and Internet Archive with 1-click EPUB, PDF &amp; HTML downloads.
          </p>
        </div>

        <form onSubmit={(e) => void handleSearchSubmit(e)} className="flex items-center gap-2">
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
                  setActivePreset('');
                  setBlockedMsg(null);
                }
              }}
              placeholder="Search book or author..."
              className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#141418] pl-9 pr-8 text-xs text-white placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActivePreset('');
                  setBlockedMsg(null);
                }}
                aria-label="Clear book search"
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
          >
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            <span>Search</span>
          </button>
        </form>
      </div>

      {/* Preset Chips */}
      <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
        {GUTENDEX_PRESETS.map((p) => {
          const active = activePreset === p.query && !query.trim();
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setQuery('');
                setActivePreset(p.query);
              }}
              aria-pressed={active}
              className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                active
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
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

      {loading || searching ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-zinc-900" />
              <div className="h-3.5 w-3/4 animate-pulse rounded bg-zinc-800" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-900" />
            </div>
          ))}
        </div>
      ) : books.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {books.map((book, idx) => {
            const isBusy = downloadingId === book.id;
            return (
              <article key={`${book.source ?? 'bk'}-${book.id}`} className="group flex flex-col gap-2">
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/[0.06] bg-zinc-900 transition-colors group-hover:border-amber-400/40">
                  <button
                    type="button"
                    onClick={() => setReaderBook(book)}
                    className="block h-full w-full cursor-pointer text-left"
                    aria-label={`Read ${book.title}`}
                  >
                    <PosterArtwork
                      src={book.coverUrl}
                      alt={book.title}
                      title={book.title}
                      subtitle={book.authors[0] || 'Classic'}
                      tone={ACCENT_TONES[idx % ACCENT_TONES.length]}
                      className="transition-transform duration-300 group-hover:scale-105"
                    />
                  </button>

                  <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200 tabular-nums backdrop-blur-sm">
                    {getBookBadgeLabel(book)}
                  </span>

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/95 via-black/60 to-transparent p-2.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReaderBook(book);
                      }}
                      className="pointer-events-auto inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-amber-500 px-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
                    >
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Read</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDownload(book, 'epub');
                      }}
                      aria-label={`Download ${book.title}`}
                      title="Download / Open Book"
                      className="pointer-events-auto inline-flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-emerald-400/40 bg-emerald-950/80 text-emerald-200 transition-colors hover:bg-emerald-900 disabled:opacity-60"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setReaderBook(book)}
                    className="block w-full cursor-pointer text-left"
                  >
                    <h2 className="line-clamp-2 text-xs font-semibold leading-snug text-zinc-100 group-hover:text-amber-100 sm:text-sm">
                      {book.title}
                    </h2>
                  </button>
                  <p className="truncate text-[11px] text-zinc-400">{book.authors[0]}</p>
                  <p className="font-mono text-[10px] text-zinc-500 tabular-nums">
                    {getBookStatLabel(book)} · {book.languages[0]}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      ) : !blockedMsg ? (
        <div className="rounded-xl border border-white/10 bg-[#121216] p-8 text-center text-xs text-zinc-400">
          No books matched your search. Try searching another title or author.
        </div>
      ) : null}

      {/* Clean Safe Reader Modal */}
      {readerBook ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Read ${readerBook.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
          onClick={() => setReaderBook(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#121110] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0d0c0b] px-5 py-4">
              <div className="min-w-0 space-y-0.5">
                <h2 className="truncate font-display text-lg font-bold text-white sm:text-xl">
                  {readerBook.title}
                </h2>
                <p className="truncate text-xs text-zinc-400">
                  {readerBook.authors.join(', ')} · {getBookStatLabel(readerBook)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="mr-1 hidden items-center rounded-lg border border-white/10 bg-zinc-900 p-0.5 sm:flex">
                  {(['sm', 'base', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setFontSize(sz)}
                      className={`cursor-pointer rounded px-2 py-1 text-[11px] font-semibold ${
                        fontSize === sz
                          ? 'bg-amber-500 text-zinc-950'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {sz === 'sm' ? 'A-' : sz === 'base' ? 'A' : 'A+'}
                    </button>
                  ))}
                </div>
                {readerBook.epubUrl ? (
                  <button
                    type="button"
                    onClick={() => void handleDownload(readerBook, 'epub')}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/70"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>EPUB</span>
                  </button>
                ) : null}
                {readerBook.pdfUrl ? (
                  <button
                    type="button"
                    onClick={() => void handleDownload(readerBook, 'pdf')}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>PDF</span>
                  </button>
                ) : null}
                {readerBook.htmlUrl ? (
                  <button
                    type="button"
                    onClick={() => void handleDownload(readerBook, 'html')}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>HTML</span>
                  </button>
                ) : null}
                <a
                  href={readerBook.readUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open</span>
                </a>
                <button
                  type="button"
                  onClick={() => setReaderBook(null)}
                  aria-label="Close reader"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="cinema-scroll flex-1 overflow-y-auto px-5 py-6 sm:px-8">
              {readerLoading ? (
                <div className="flex flex-col items-center justify-center gap-2 py-20 text-zinc-400">
                  <Loader2 className="h-6 w-6 animate-spin text-amber-400" aria-hidden="true" />
                  <p className="text-xs">Loading book text for clean reading...</p>
                </div>
              ) : readerText ? (
                <article
                  className={`mx-auto max-w-2xl whitespace-pre-wrap font-serif leading-relaxed text-zinc-200 ${
                    fontSize === 'sm'
                      ? 'text-sm'
                      : fontSize === 'lg'
                        ? 'text-lg leading-loose'
                        : 'text-base leading-relaxed'
                  }`}
                >
                  {readerIsSynopsis ? (
                    <p className="mb-3 font-sans text-xs font-semibold uppercase tracking-wide text-amber-300">
                      About this Book
                    </p>
                  ) : null}
                  {readerText}
                  {readerIsSynopsis ? (
                    <div className="mt-8 flex flex-wrap items-center gap-2 font-sans">
                      <a
                        href={readerBook.readUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-500 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        <span>Read Full Book Online</span>
                      </a>
                      {readerBook.epubUrl ? (
                        <button
                          type="button"
                          onClick={() => void handleDownload(readerBook, 'epub')}
                          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                          <span>Download EPUB</span>
                        </button>
                      ) : null}
                    </div>
                  ) : readerTruncated ? (
                    <div className="mt-8 rounded-xl border border-amber-400/30 bg-amber-950/30 p-4 font-sans text-xs text-amber-100">
                      Previewing the opening chapters in-app for fast mobile loading. Download the full{' '}
                      <strong>EPUB</strong> or open online above to continue reading.
                    </div>
                  ) : null}
                </article>
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                  <BookOpen className="h-8 w-8 text-amber-300" aria-hidden="true" />
                  <p className="max-w-md text-sm text-zinc-300">
                    Inline preview is unavailable for this edition. Open it online on Open Library / Internet Archive or download EPUB/PDF directly.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <a
                      href={readerBook.readUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-500 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      <span>Read Online</span>
                    </a>
                    {readerBook.epubUrl ? (
                      <button
                        type="button"
                        onClick={() => void handleDownload(readerBook, 'epub')}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        <span>Download EPUB</span>
                      </button>
                    ) : null}
                    {readerBook.pdfUrl ? (
                      <button
                        type="button"
                        onClick={() => void handleDownload(readerBook, 'pdf')}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-800 px-4 text-xs font-semibold text-white hover:bg-zinc-700"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        <span>Download PDF</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
