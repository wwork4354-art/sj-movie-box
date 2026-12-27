import type { LibriVoxBook, LibriVoxChapter } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { fetchWithTimeout } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const LIBRIVOX_API = 'https://librivox.org/api/feed/audiobooks/';
const CORS_PROXY = 'https://api.allorigins.win/raw?url=';
const LV_TTL = 30 * 60 * 1000;

interface RawLibriVoxAuthor {
  first_name?: string;
  last_name?: string;
}

interface RawLibriVoxBook {
  id?: string | number;
  title?: string;
  description?: string;
  language?: string;
  totaltime?: string;
  num_sections?: string | number;
  url_zip_file?: string;
  url_iarchive?: string;
  url_librivox?: string;
  authors?: RawLibriVoxAuthor[];
}

function stripHtml(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractArchiveId(urlIarchive?: string): string | undefined {
  if (!urlIarchive) return undefined;
  const match = urlIarchive.match(/archive\.org\/details\/([^/?#]+)/i);
  return match?.[1];
}

function mapBook(raw: RawLibriVoxBook): LibriVoxBook | null {
  const id = String(raw.id ?? '').trim();
  const title = raw.title?.trim();
  if (!id || !title) return null;

  const description = stripHtml(raw.description) || 'Free public-domain audiobook from LibriVox.';
  if (!isTextFamilySafe(title) || !isTextFamilySafe(description)) return null;

  const author =
    Array.isArray(raw.authors) && raw.authors.length > 0
      ? raw.authors
          .map((a) => `${a.first_name ?? ''} ${a.last_name ?? ''}`.trim())
          .filter(Boolean)
          .join(', ')
      : 'Classic Author';

  const archiveId = extractArchiveId(raw.url_iarchive);

  return {
    id,
    title,
    author: author || 'Classic Author',
    description,
    language: raw.language?.trim() || 'English',
    totalTime: raw.totaltime?.trim() || 'Full Audio',
    numSections: Number(raw.num_sections || 0),
    zipUrl: raw.url_zip_file?.replace(/^http:\/\//i, 'https://') || undefined,
    archiveId,
    librivoxUrl:
      raw.url_librivox?.replace(/^http:\/\//i, 'https://') || 'https://librivox.org/',
    coverUrl: archiveId ? `https://archive.org/services/img/${encodeURIComponent(archiveId)}` : undefined,
  };
}

export const LIBRIVOX_PRESETS = [
  { id: 'adventure', label: 'Adventure', query: 'Adventure' },
  { id: 'sherlock', label: 'Sherlock Holmes', query: 'Sherlock' },
  { id: 'alice', label: 'Alice & Tales', query: 'Alice' },
  { id: 'arabian', label: 'Arabian Nights', query: 'Arabian' },
  { id: 'fables', label: 'Fairy Tales & Fables', query: 'Fairy' },
  { id: 'pride', label: 'Classic Novels', query: 'Pride' },
] as const;

export async function searchLibriVoxBooks(
  rawQuery: string,
  signal?: AbortSignal,
  limit = 16
): Promise<{ books: LibriVoxBook[]; error?: string; blockedReason?: string }> {
  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      books: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  const q = check.cleaned || 'Adventure';

  const cacheKey = `librivox:v1:${hashKeyPart(q.toLowerCase())}:${limit}`;
  const cached = getCached<LibriVoxBook[]>(cacheKey);
  if (cached && cached.length > 0) return { books: cached };

  const targetUrl = `${LIBRIVOX_API}?title=^${encodeURIComponent(q)}&format=json&limit=${limit}`;
  const urlsToTry = [targetUrl, `${CORS_PROXY}${encodeURIComponent(targetUrl)}`];

  for (const url of urlsToTry) {
    try {
      const res = await fetchWithTimeout(url, {}, 4000, signal);
      if (!res.ok) continue;
      const json = (await res.json()) as { books?: RawLibriVoxBook[] };
      if (!Array.isArray(json.books)) continue;

      const books = json.books
        .map(mapBook)
        .filter((b): b is LibriVoxBook => b !== null);

      if (books.length > 0) {
        setCached(cacheKey, books, LV_TTL);
      }
      return { books };
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return { books: [] };
    }
  }

  return {
    books: [],
    error: 'Unable to reach LibriVox right now (CORS or network issue). Try again shortly.',
  };
}

/**
 * Resolves playable MP3 chapter files for any LibriVox book via Internet Archive metadata.
 */
export async function resolveLibriVoxChapters(
  archiveId: string,
  signal?: AbortSignal
): Promise<LibriVoxChapter[]> {
  const cacheKey = `librivox:chapters:v1:${archiveId}`;
  const cached = getCached<LibriVoxChapter[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  try {
    const res = await fetchWithTimeout(
      `https://archive.org/metadata/${encodeURIComponent(archiveId)}`,
      {},
      4000,
      signal
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      files?: Array<{ name?: string; title?: string; format?: string; length?: string }>;
    };
    const files = Array.isArray(data.files) ? data.files : [];
    const mp3s = files
      .filter((f) => f.name && /\.mp3$/i.test(f.name) && !/_64kb\.mp3$/i.test(f.name))
      .slice(0, 40)
      .map((f, idx) => ({
        title: f.title?.trim() || f.name!.replace(/\.mp3$/i, '').replace(/[_-]+/g, ' ') || `Chapter ${idx + 1}`,
        mp3Url: `https://archive.org/download/${encodeURIComponent(archiveId)}/${encodeURIComponent(f.name!)}`,
        durationLabel: f.length || undefined,
      }));

    if (mp3s.length === 0) {
      const fallback64 = files
        .filter((f) => f.name && /\.mp3$/i.test(f.name))
        .slice(0, 40)
        .map((f, idx) => ({
          title: f.title?.trim() || `Chapter ${idx + 1}`,
          mp3Url: `https://archive.org/download/${encodeURIComponent(archiveId)}/${encodeURIComponent(f.name!)}`,
          durationLabel: f.length || undefined,
        }));
      if (fallback64.length > 0) setCached(cacheKey, fallback64, LV_TTL);
      return fallback64;
    }

    setCached(cacheKey, mp3s, LV_TTL);
    return mp3s;
  } catch {
    return [];
  }
}
