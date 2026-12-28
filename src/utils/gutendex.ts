import type { GutendexBook } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { fetchWithTimeout, resilientApiFetch } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const GUTENDEX_API = 'https://gutendex.com/books';
const CORS_PROXY = 'https://api.allorigins.win/raw?url=';
const GUTENDEX_TTL = 30 * 60 * 1000;

interface RawGutendexAuthor {
  name?: string;
}

interface RawGutendexBook {
  id?: number;
  title?: string;
  authors?: RawGutendexAuthor[];
  subjects?: string[];
  languages?: string[];
  download_count?: number;
  formats?: Record<string, string | undefined>;
}

function toHttps(url?: string): string | undefined {
  if (!url) return undefined;
  return url.trim().replace(/^http:\/\//i, 'https://');
}

function mapGutendexBook(raw: RawGutendexBook): GutendexBook | null {
  const id = typeof raw.id === 'number' ? raw.id : 0;
  const title = raw.title?.trim();
  if (!id || !title) return null;
  if (!isTextFamilySafe(title)) return null;

  const authors = Array.isArray(raw.authors)
    ? raw.authors
        .map((a) => {
          const name = a.name?.trim() || '';
          // Project Gutenberg uses "Last, First" — flip neatly for readability
          if (name.includes(',')) {
            const parts = name.split(',').map((p) => p.trim());
            if (parts.length === 2 && parts[0] && parts[1]) {
              return `${parts[1]} ${parts[0]}`;
            }
          }
          return name;
        })
        .filter(Boolean)
    : [];

  const formats = raw.formats ?? {};
  const coverUrl = toHttps(formats['image/jpeg']);
  const htmlUrl = toHttps(
    formats['text/html'] ||
      formats['text/html; charset=utf-8'] ||
      formats['text/html; charset=iso-8859-1']
  );
  const epubUrl = toHttps(formats['application/epub+zip']);
  const textUrl = toHttps(
    formats['text/plain; charset=utf-8'] ||
      formats['text/plain; charset=us-ascii'] ||
      formats['text/plain']
  );

  return {
    id,
    title,
    authors: authors.length > 0 ? authors : ['Classic Author'],
    subjects: Array.isArray(raw.subjects) ? raw.subjects.slice(0, 4) : [],
    languages: Array.isArray(raw.languages) ? raw.languages.map((l) => l.toUpperCase()) : ['EN'],
    downloadCount: typeof raw.download_count === 'number' ? raw.download_count : 0,
    coverUrl,
    htmlUrl,
    epubUrl,
    textUrl,
    readUrl: htmlUrl || `https://www.gutenberg.org/ebooks/${id}`,
  };
}

export const GUTENDEX_PRESETS = [
  { id: 'popular', label: 'Popular Classics', query: '' },
  { id: 'adventure', label: 'Adventure', query: 'adventure' },
  { id: 'mystery', label: 'Sherlock & Mystery', query: 'sherlock' },
  { id: 'scifi', label: 'Sci-Fi & Time', query: 'time machine' },
  { id: 'fables', label: 'Fairy Tales', query: 'fairy tales' },
  { id: 'history', label: 'History', query: 'history' },
] as const;

export function formatDownloadCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '0';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(count >= 10_000 ? 0 : 1)}K`;
  return String(count);
}

export async function fetchGutendexBooks(
  rawQuery = '',
  signal?: AbortSignal
): Promise<{ books: GutendexBook[]; blockedReason?: string }> {
  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      books: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  const q = check.cleaned;
  const cacheKey = `gutendex:v1:${q ? hashKeyPart(q.toLowerCase()) : 'popular'}`;
  const cached = getCached<GutendexBook[]>(cacheKey);
  if (cached && cached.length > 0) {
    return { books: cached };
  }

  try {
    const url = q
      ? `${GUTENDEX_API}?search=${encodeURIComponent(q)}`
      : GUTENDEX_API;
    const res = await resilientApiFetch('gutendex', url, {}, 4000, signal);
    if (!res.ok) return { books: [] };

    const json = (await res.json()) as { results?: RawGutendexBook[] };
    const list = Array.isArray(json.results) ? json.results : [];
    const books = list
      .map(mapGutendexBook)
      .filter((b): b is GutendexBook => b !== null);

    if (books.length > 0) {
      setCached(cacheKey, books, GUTENDEX_TTL);
    }
    return { books };
  } catch {
    return { books: [] };
  }
}

/**
 * Loads a clean plain-text excerpt from Project Gutenberg for safe inline reading inside the modal.
 * Never injects raw HTML.
 */
export async function fetchBookReaderText(
  book: GutendexBook,
  signal?: AbortSignal
): Promise<{ text: string; truncated: boolean } | null> {
  const cacheKey = `gutendex:text:v1:${book.id}`;
  const cached = getCached<{ text: string; truncated: boolean }>(cacheKey);
  if (cached) return cached;

  const target = book.textUrl;
  if (!target) return null;

  const urls = [target, `${CORS_PROXY}${encodeURIComponent(target)}`];
  for (const url of urls) {
    try {
      const res = await fetchWithTimeout(url, {}, 5000, signal);
      if (!res.ok) continue;
      const raw = await res.text();
      if (!raw || raw.length < 40) continue;
      const startMarker = raw.search(/\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG EBOOK/i);
      const slicedStart = startMarker >= 0 ? raw.slice(raw.indexOf('\n', startMarker) + 1) : raw;
      const endMarker = slicedStart.search(/\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG EBOOK/i);
      const body = (endMarker >= 0 ? slicedStart.slice(0, endMarker) : slicedStart).trim();

      const MAX_CHARS = 45000;
      const truncated = body.length > MAX_CHARS;
      const payload = {
        text: truncated ? body.slice(0, MAX_CHARS) : body,
        truncated,
      };
      setCached(cacheKey, payload, GUTENDEX_TTL);
      return payload;
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null;
    }
  }
  return null;
}
