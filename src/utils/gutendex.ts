import type { GutendexBook } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { fetchWithTimeout, resilientApiFetch } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const GUTENDEX_API = 'https://gutendex.com/books';
const OPEN_LIBRARY_API = 'https://openlibrary.org/search.json';
const IA_SEARCH_API = 'https://archive.org/advancedsearch.php';
const BOOKS_TTL = 30 * 60 * 1000;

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

interface RawOpenLibraryDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
  edition_count?: number;
  language?: string[];
  subject?: string[];
  ia?: string[];
}

interface RawArchiveTextDoc {
  identifier?: string;
  title?: string;
  creator?: string | string[];
  description?: string | string[];
  downloads?: number;
  language?: string | string[];
}

function toHttps(url?: string): string | undefined {
  if (!url) return undefined;
  return url.trim().replace(/^http:\/\//i, 'https://');
}

function stableNumericId(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return 1_000_000 + (Math.abs(hash) % 900_000_000);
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
    languages: Array.isArray(raw.languages)
      ? raw.languages.map((l) => l.toUpperCase())
      : ['EN'],
    downloadCount: typeof raw.download_count === 'number' ? raw.download_count : 0,
    coverUrl,
    htmlUrl,
    epubUrl,
    textUrl,
    readUrl: htmlUrl || `https://www.gutenberg.org/ebooks/${id}`,
    source: 'gutendex',
  };
}

function mapOpenLibraryDoc(doc: RawOpenLibraryDoc): GutendexBook | null {
  const key = doc.key?.trim();
  const title = doc.title?.trim();
  if (!key || !title) return null;
  if (!isTextFamilySafe(title)) return null;

  const archiveId = Array.isArray(doc.ia)
    ? doc.ia.find((id) => typeof id === 'string' && id.trim().length > 0)?.trim()
    : undefined;
  const coverUrl =
    typeof doc.cover_i === 'number' && doc.cover_i > 0
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
      : archiveId
        ? `https://archive.org/services/img/${encodeURIComponent(archiveId)}`
        : undefined;

  const authors = Array.isArray(doc.author_name)
    ? doc.author_name.map((a) => a.trim()).filter(Boolean).slice(0, 3)
    : [];
  const langs = Array.isArray(doc.language)
    ? doc.language.map((l) => l.toUpperCase().slice(0, 3))
    : ['EN'];

  return {
    id: stableNumericId(`ol:${key}`),
    title,
    authors: authors.length > 0 ? authors : ['Classic Author'],
    subjects: Array.isArray(doc.subject) ? doc.subject.slice(0, 4) : [],
    languages: langs.length > 0 ? langs : ['EN'],
    downloadCount: 0,
    coverUrl,
    epubUrl: archiveId
      ? `https://archive.org/download/${encodeURIComponent(archiveId)}/${encodeURIComponent(archiveId)}.epub`
      : undefined,
    pdfUrl: archiveId
      ? `https://archive.org/download/${encodeURIComponent(archiveId)}/${encodeURIComponent(archiveId)}.pdf`
      : undefined,
    readUrl: `https://openlibrary.org${key.startsWith('/') ? key : `/${key}`}`,
    source: 'openlibrary',
    openLibraryKey: key.startsWith('/') ? key : `/${key}`,
    archiveId,
    firstPublishYear:
      typeof doc.first_publish_year === 'number' ? doc.first_publish_year : undefined,
    editionCount:
      typeof doc.edition_count === 'number' ? doc.edition_count : undefined,
  };
}

function firstString(value?: string | string[]): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    return value
      .map((v) => String(v ?? '').trim())
      .filter(Boolean)
      .join(', ');
  }
  return '';
}

function mapArchiveTextDoc(doc: RawArchiveTextDoc): GutendexBook | null {
  const identifier = doc.identifier?.trim();
  const title = doc.title?.trim();
  if (!identifier || !title) return null;
  const rawDesc = firstString(doc.description).replace(/<[^>]*>/g, '').trim();
  if (!isTextFamilySafe(title) || !isTextFamilySafe(rawDesc)) return null;

  const creator = firstString(doc.creator) || 'Classic Author';
  const language = firstString(doc.language) || 'EN';

  return {
    id: stableNumericId(`ia:${identifier}`),
    title,
    authors: [creator],
    subjects: [],
    languages: [language.toUpperCase().slice(0, 3)],
    downloadCount: typeof doc.downloads === 'number' ? doc.downloads : 0,
    coverUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
    epubUrl: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(identifier)}.epub`,
    pdfUrl: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(identifier)}.pdf`,
    readUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
    source: 'archive',
    archiveId: identifier,
    description: rawDesc || undefined,
  };
}

export const GUTENDEX_PRESETS = [
  { id: 'popular', label: 'Popular Classics', query: '' },
  { id: 'adventure', label: 'Adventure', query: 'adventure' },
  { id: 'mystery', label: 'Sherlock & Mystery', query: 'sherlock holmes' },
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

async function fetchOpenLibraryBooks(
  query: string,
  signal?: AbortSignal
): Promise<GutendexBook[]> {
  try {
    const searchTerm = query.trim() || 'classic literature';
    const params = new URLSearchParams({
      q: searchTerm,
      limit: '24',
      fields: 'key,title,author_name,cover_i,first_publish_year,edition_count,language,subject,ia',
    });
    const res = await resilientApiFetch(
      'openlibrary',
      `${OPEN_LIBRARY_API}?${params.toString()}`,
      {},
      6000,
      signal
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { docs?: RawOpenLibraryDoc[] };
    const docs = Array.isArray(json.docs) ? json.docs : [];
    return docs.map(mapOpenLibraryDoc).filter((b): b is GutendexBook => b !== null);
  } catch {
    return [];
  }
}

async function fetchGutendexOnly(
  query: string,
  signal?: AbortSignal
): Promise<GutendexBook[]> {
  try {
    const url = query.trim()
      ? `${GUTENDEX_API}?search=${encodeURIComponent(query.trim())}`
      : GUTENDEX_API;
    const res = await resilientApiFetch('gutendex', url, {}, 4000, signal);
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: RawGutendexBook[] };
    const list = Array.isArray(json.results) ? json.results : [];
    return list.map(mapGutendexBook).filter((b): b is GutendexBook => b !== null);
  } catch {
    return [];
  }
}

async function fetchArchiveTextBooks(
  query: string,
  signal?: AbortSignal
): Promise<GutendexBook[]> {
  try {
    const cleanQ = (query.trim() || 'classic literature').replace(/["'()]/g, ' ').trim();
    const params = new URLSearchParams();
    params.set(
      'q',
      `mediatype:(texts) AND (${cleanQ}) AND NOT (subject:erotica OR subject:adult OR subject:nsfw)`
    );
    params.append('fl[]', 'identifier');
    params.append('fl[]', 'title');
    params.append('fl[]', 'creator');
    params.append('fl[]', 'description');
    params.append('fl[]', 'downloads');
    params.append('fl[]', 'language');
    params.set('rows', '24');
    params.append('sort[]', 'downloads desc');
    params.set('output', 'json');
    const res = await fetchWithTimeout(`${IA_SEARCH_API}?${params.toString()}`, {}, 6000, signal);
    if (!res.ok) return [];
    const json = (await res.json()) as { response?: { docs?: RawArchiveTextDoc[] } };
    const docs = Array.isArray(json.response?.docs) ? json.response.docs : [];
    return docs.map(mapArchiveTextDoc).filter((b): b is GutendexBook => b !== null);
  } catch {
    return [];
  }
}

function dedupeBooks(list: GutendexBook[]): GutendexBook[] {
  const seen = new Set<string>();
  const out: GutendexBook[] = [];
  for (const book of list) {
    const key = book.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(book);
  }
  return out;
}

/**
 * Multi-source CORS-safe book fetcher:
 * 1) Fetches Open Library (fast, CORS-enabled, covers + read/download links) AND Gutendex in parallel.
 * 2) Merges results with Gutendex EPUB/HTML editions preserved when available.
 * 3) Falls back automatically to Internet Archive Texts API if both return empty.
 */
export async function fetchGutendexBooks(
  rawQuery = '',
  signal?: AbortSignal
): Promise<{ books: GutendexBook[]; sourceLabel?: string; blockedReason?: string }> {
  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      books: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  const q = check.cleaned;
  const cacheKey = `books:v2:${q ? hashKeyPart(q.toLowerCase()) : 'popular'}`;
  const cached = getCached<{ books: GutendexBook[]; sourceLabel: string }>(cacheKey);
  if (cached && cached.books.length > 0) {
    return cached;
  }

  // Run CORS-enabled Open Library and Gutendex in parallel so the grid loads immediately
  const [olSettled, gxSettled] = await Promise.allSettled([
    fetchOpenLibraryBooks(q, signal),
    fetchGutendexOnly(q, signal),
  ]);

  const olBooks = olSettled.status === 'fulfilled' ? olSettled.value : [];
  const gxBooks = gxSettled.status === 'fulfilled' ? gxSettled.value : [];

  let merged: GutendexBook[] = [];
  let sourceLabel = 'Open Library · Free Classics';

  if (gxBooks.length > 0 && olBooks.length > 0) {
    merged = dedupeBooks([...olBooks.slice(0, 12), ...gxBooks.slice(0, 12), ...olBooks.slice(12), ...gxBooks.slice(12)]).slice(0, 24);
    sourceLabel = 'Open Library & Project Gutenberg';
  } else if (olBooks.length > 0) {
    merged = dedupeBooks(olBooks).slice(0, 24);
    sourceLabel = 'Open Library · Zero CORS';
  } else if (gxBooks.length > 0) {
    merged = dedupeBooks(gxBooks).slice(0, 24);
    sourceLabel = 'Project Gutenberg (Gutendex)';
  } else if (!signal?.aborted) {
    // Third guaranteed CORS-enabled backup: Internet Archive Texts
    const iaBooks = await fetchArchiveTextBooks(q, signal);
    if (iaBooks.length > 0) {
      merged = dedupeBooks(iaBooks).slice(0, 24);
      sourceLabel = 'Internet Archive Texts';
    }
  }

  if (merged.length > 0) {
    setCached(cacheKey, { books: merged, sourceLabel }, BOOKS_TTL);
  }
  return { books: merged, sourceLabel };
}

/**
 * Loads clean plain-text content for the inline reader modal from whichever source
 * is available (Gutendex TXT → Internet Archive TXT → Open Library work synopsis).
 * Never injects raw HTML.
 */
export async function fetchBookReaderText(
  book: GutendexBook,
  signal?: AbortSignal
): Promise<{ text: string; truncated: boolean; isSynopsis?: boolean } | null> {
  const cacheKey = `books:text:v2:${book.source || 'gx'}:${book.id}`;
  const cached = getCached<{ text: string; truncated: boolean; isSynopsis?: boolean }>(cacheKey);
  if (cached) return cached;

  // 1) Gutendex direct plain text
  if (book.textUrl) {
    try {
      const res = await fetchWithTimeout(book.textUrl, {}, 5000, signal);
      if (res.ok) {
        const raw = await res.text();
        if (raw && raw.length >= 40) {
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
          setCached(cacheKey, payload, BOOKS_TTL);
          return payload;
        }
      }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null;
    }
  }

  // 2) Internet Archive CORS-enabled TXT preview when archiveId exists
  if (book.archiveId) {
    try {
      const metaRes = await fetchWithTimeout(
        `https://archive.org/metadata/${encodeURIComponent(book.archiveId)}`,
        {},
        5000,
        signal
      );
      if (metaRes.ok) {
        const meta = (await metaRes.json()) as {
          files?: Array<{ name?: string }>;
        };
        const files = Array.isArray(meta.files) ? meta.files : [];
        const txtFile = files.find(
          (f) => f.name && (/_djvu\.txt$/i.test(f.name) || /\.txt$/i.test(f.name))
        )?.name;
        if (txtFile) {
          const txtUrl = `https://archive.org/download/${encodeURIComponent(book.archiveId)}/${txtFile
            .split('/')
            .map((s) => encodeURIComponent(s))
            .join('/')}`;
          const txtRes = await fetchWithTimeout(txtUrl, {}, 6000, signal);
          if (txtRes.ok) {
            const raw = await txtRes.text();
            const cleaned = raw.replace(/\r\n/g, '\n').trim();
            if (cleaned.length >= 60) {
              const MAX_CHARS = 35000;
              const truncated = cleaned.length > MAX_CHARS;
              const payload = {
                text: truncated ? cleaned.slice(0, MAX_CHARS) : cleaned,
                truncated,
              };
              setCached(cacheKey, payload, BOOKS_TTL);
              return payload;
            }
          }
        }
      }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null;
    }
  }

  // 3) Open Library work synopsis fallback (always CORS-enabled)
  if (book.openLibraryKey) {
    try {
      const res = await fetchWithTimeout(
        `https://openlibrary.org${book.openLibraryKey}.json`,
        {},
        5000,
        signal
      );
      if (res.ok) {
        const data = (await res.json()) as {
          description?: string | { value?: string };
        };
        const rawDesc =
          typeof data.description === 'string'
            ? data.description
            : data.description?.value || '';
        const cleaned = rawDesc.trim();
        if (cleaned) {
          const payload = { text: cleaned, truncated: false, isSynopsis: true };
          setCached(cacheKey, payload, BOOKS_TTL);
          return payload;
        }
      }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null;
    }
  }

  if (book.description) {
    return { text: book.description, truncated: false, isSynopsis: true };
  }

  return null;
}
