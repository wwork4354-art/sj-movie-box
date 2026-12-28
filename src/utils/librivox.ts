import type { LibriVoxBook, LibriVoxChapter } from '../types';
import { getCached, hashKeyPart, setCached } from './cache';
import { fetchWithTimeout } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const IA_SEARCH_API = 'https://archive.org/advancedsearch.php';
const LV_TTL = 30 * 60 * 1000;

interface RawArchiveAudioDoc {
  identifier?: string;
  title?: string;
  creator?: string | string[];
  description?: string | string[];
  language?: string | string[];
  downloads?: number;
}

interface RawArchiveFile {
  name?: string;
  title?: string;
  format?: string;
  length?: string;
  track?: string;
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

function formatDownloads(count?: number): string {
  if (!count || !Number.isFinite(count) || count <= 0) return 'Free MP3';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M plays`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(count >= 10_000 ? 0 : 1)}K plays`;
  return `${count} plays`;
}

function formatTrackDuration(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.includes(':')) return trimmed;
  const sec = Math.floor(Number(trimmed));
  if (!Number.isFinite(sec) || sec <= 0) return undefined;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function mapArchiveDoc(doc: RawArchiveAudioDoc): LibriVoxBook | null {
  const identifier = doc.identifier?.trim();
  const title = doc.title?.trim();
  if (!identifier || !title) return null;

  const rawDesc = firstString(doc.description);
  const description =
    stripHtml(rawDesc) || 'Free public-domain LibriVox audiobook hosted on Internet Archive.';
  if (!isTextFamilySafe(title) || !isTextFamilySafe(description)) return null;

  const author = firstString(doc.creator) || 'Classic Author';
  const language = firstString(doc.language) || 'English';

  return {
    id: identifier,
    title,
    author,
    description,
    language: language.toUpperCase() === 'ENG' ? 'English' : language,
    totalTime: formatDownloads(doc.downloads),
    numSections: 0,
    archiveId: identifier,
    librivoxUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
    coverUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
  };
}

export const LIBRIVOX_PRESETS = [
  { id: 'adventure', label: 'Adventure', query: 'adventure' },
  { id: 'sherlock', label: 'Sherlock Holmes', query: 'sherlock holmes' },
  { id: 'alice', label: 'Alice & Tales', query: 'alice wonderland' },
  { id: 'arabian', label: 'Arabian Nights', query: 'arabian nights' },
  { id: 'fables', label: 'Fairy Tales & Fables', query: 'fairy tales' },
  { id: 'pride', label: 'Classic Novels', query: 'pride and prejudice' },
] as const;

async function queryArchiveLibriVox(
  expression: string,
  limit: number,
  signal?: AbortSignal
): Promise<LibriVoxBook[]> {
  const params = new URLSearchParams();
  params.set('q', expression);
  params.append('fl[]', 'identifier');
  params.append('fl[]', 'title');
  params.append('fl[]', 'creator');
  params.append('fl[]', 'description');
  params.append('fl[]', 'language');
  params.append('fl[]', 'downloads');
  params.set('rows', String(limit));
  params.append('sort[]', 'downloads desc');
  params.set('output', 'json');

  const url = `${IA_SEARCH_API}?${params.toString()}`;
  const res = await fetchWithTimeout(url, {}, 6000, signal);
  if (!res.ok) return [];

  const json = (await res.json()) as {
    response?: { docs?: RawArchiveAudioDoc[] };
  };
  const docs = Array.isArray(json.response?.docs) ? json.response.docs : [];
  return docs.map(mapArchiveDoc).filter((b): b is LibriVoxBook => b !== null);
}

/**
 * Fetches free LibriVox audiobooks directly from Internet Archive's CORS-enabled
 * advancedsearch.php API (collection:librivoxaudio). Zero CORS proxy needed.
 */
export async function searchLibriVoxBooks(
  rawQuery: string,
  signal?: AbortSignal,
  limit = 24
): Promise<{ books: LibriVoxBook[]; error?: string; blockedReason?: string }> {
  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      books: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  const q = (check.cleaned || 'adventure').replace(/["'()]/g, ' ').trim() || 'adventure';

  const cacheKey = `librivox:ia:v2:${hashKeyPart(q.toLowerCase())}:${limit}`;
  const cached = getCached<LibriVoxBook[]>(cacheKey);
  if (cached && cached.length > 0) return { books: cached };

  try {
    const safeFilter = 'NOT (subject:erotica OR subject:adult OR subject:nsfw)';
    const primaryQuery = `collection:(librivoxaudio) AND (${q}) AND ${safeFilter}`;
    let books = await queryArchiveLibriVox(primaryQuery, limit, signal);

    if (books.length === 0 && !signal?.aborted) {
      const broaderQuery = `mediatype:(audio) AND librivox AND (${q}) AND ${safeFilter}`;
      books = await queryArchiveLibriVox(broaderQuery, limit, signal);
    }

    if (books.length > 0) {
      setCached(cacheKey, books, LV_TTL);
    }
    return { books };
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return { books: [] };
    return {
      books: [],
      error: 'Unable to reach Internet Archive audiobooks right now. Please try again in a moment.',
    };
  }
}

/**
 * Resolves playable MP3 chapter files for any LibriVox audiobook directly via
 * Internet Archive's CORS-enabled metadata API.
 */
export async function resolveLibriVoxChapters(
  archiveId: string,
  signal?: AbortSignal
): Promise<LibriVoxChapter[]> {
  const cacheKey = `librivox:ia:chapters:v2:${archiveId}`;
  const cached = getCached<LibriVoxChapter[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  try {
    const res = await fetchWithTimeout(
      `https://archive.org/metadata/${encodeURIComponent(archiveId)}`,
      {},
      6000,
      signal
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { files?: RawArchiveFile[] };
    const files = Array.isArray(data.files) ? data.files : [];

    const allMp3 = files.filter((f) => Boolean(f.name && /\.mp3$/i.test(f.name)));
    // Prefer 128kb / original MP3 over 64kb duplicates when available
    const preferred = allMp3.filter((f) => !/_64kb\.mp3$/i.test(f.name!));
    const selected = (preferred.length > 0 ? preferred : allMp3).sort((a, b) => {
      const ta = Number.parseInt(a.track || '', 10);
      const tb = Number.parseInt(b.track || '', 10);
      if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta - tb;
      return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true });
    });

    const chapters: LibriVoxChapter[] = selected.slice(0, 60).map((f, idx) => {
      const safeName = f.name!;
      const encodedPath = safeName
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');
      return {
        title:
          f.title?.trim() ||
          safeName
            .split('/')
            .pop()
            ?.replace(/\.mp3$/i, '')
            .replace(/[_-]+/g, ' ') ||
          `Chapter ${idx + 1}`,
        mp3Url: `https://archive.org/download/${encodeURIComponent(archiveId)}/${encodedPath}`,
        durationLabel: formatTrackDuration(f.length),
      };
    });

    if (chapters.length > 0) {
      setCached(cacheKey, chapters, LV_TTL);
    }
    return chapters;
  } catch {
    return [];
  }
}
