import type { LiveNewsChannel, NewsArticle } from '../types';
import { getCached, setCached } from './cache';
import { fetchWithTimeout } from './resilientFetch';
import { isTextFamilySafe, sanitizePlainText } from './safeFilter';

const RSS2JSON_BASE = 'https://api.rss2json.com/v1/api.json?rss_url=';
const NEWS_CACHE_TTL = 15 * 60 * 1000; // 15 minutes for fresh headlines

interface NewsFeedDef {
  id: string;
  source: string;
  region: 'pakistan' | 'world';
  category: string;
  rssUrl: string;
  accentTone: NewsArticle['accentTone'];
}

const NEWS_FEEDS: NewsFeedDef[] = [
  {
    id: 'dawn',
    source: 'Dawn News',
    region: 'pakistan',
    category: 'Pakistan',
    rssUrl: 'https://www.dawn.com/feeds/home',
    accentTone: 'emerald',
  },
  {
    id: 'geo',
    source: 'Geo News',
    region: 'pakistan',
    category: 'Pakistan',
    rssUrl: 'https://www.geo.tv/rss/1/1',
    accentTone: 'indigo',
  },
  {
    id: 'tribune',
    source: 'Express Tribune',
    region: 'pakistan',
    category: 'Pakistan',
    rssUrl: 'https://tribune.com.pk/feed/home',
    accentTone: 'amber',
  },
  {
    id: 'bbc',
    source: 'BBC World',
    region: 'world',
    category: 'World',
    rssUrl: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    accentTone: 'crimson',
  },
  {
    id: 'aljazeera',
    source: 'Al Jazeera',
    region: 'world',
    category: 'World',
    rssUrl: 'https://www.aljazeera.com/xml/rss/all.xml',
    accentTone: 'teal',
  },
];

export const LIVE_NEWS_CHANNELS: LiveNewsChannel[] = [
  {
    id: 'geo-news',
    name: 'Geo News Live',
    shortName: 'GEO',
    region: 'Pakistan',
    language: 'Urdu',
    tagline: '24/7 Breaking Pakistan & World Headlines',
    youtubeQuery: 'Geo News Live stream Pakistan',
    accentClass: 'from-blue-600 to-indigo-900',
  },
  {
    id: 'ary-news',
    name: 'ARY News Live',
    shortName: 'ARY',
    region: 'Pakistan',
    language: 'Urdu',
    tagline: 'Live Current Affairs, Bulletins & Sports',
    youtubeQuery: 'ARY News Live stream Pakistan',
    accentClass: 'from-red-600 to-rose-950',
  },
  {
    id: 'samaa-tv',
    name: 'Samaa TV Live',
    shortName: 'SAMAA',
    region: 'Pakistan',
    language: 'Urdu',
    tagline: 'Latest Pakistan News, Analysis & Talk Shows',
    youtubeQuery: 'Samaa TV Live stream Pakistan',
    accentClass: 'from-sky-500 to-blue-950',
  },
  {
    id: 'express-news',
    name: 'Express News Live',
    shortName: 'EXP',
    region: 'Pakistan',
    language: 'Urdu',
    tagline: 'Live National Coverage & Evening Bulletins',
    youtubeQuery: 'Express News Live stream Pakistan',
    accentClass: 'from-amber-500 to-red-950',
  },
  {
    id: 'al-jazeera',
    name: 'Al Jazeera English Live',
    shortName: 'AJE',
    region: 'World',
    language: 'English',
    tagline: 'Live Global Journalism, Reports & World Desk',
    youtubeQuery: 'Al Jazeera English Live stream',
    accentClass: 'from-amber-600 to-stone-900',
  },
];

interface Rss2JsonItem {
  guid?: string;
  title?: string;
  pubDate?: string;
  link?: string;
  author?: string;
  thumbnail?: string;
  description?: string;
  content?: string;
  enclosure?: {
    link?: string;
    thumbnail?: string;
  };
}

interface Rss2JsonResponse {
  status?: string;
  items?: Rss2JsonItem[];
}

function stripHtmlToText(html?: string): string {
  if (!html) return '';
  // Preserve paragraph breaks before stripping tags safely
  const withBreaks = html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<\/(p|div|li|h[1-6]|br)\s*>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const decoded = withBreaks
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 31 && code < 127 ? String.fromCharCode(code) : ' ';
    });

  return decoded
    .split(/\n{2,}/)
    .map((block) => block.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
}

function extractFirstImageUrl(html?: string): string | undefined {
  if (!html) return undefined;
  const match = html.match(/<img[^>]+src=["'](https:\/\/[^"']+)["']/i);
  return match?.[1];
}

function safeImageUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().replace(/^http:\/\//i, 'https://');
  if (!/^https:\/\//i.test(trimmed)) return undefined;
  return trimmed;
}

function safeArticleUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim().replace(/^http:\/\//i, 'https://');
  if (!/^https:\/\//i.test(trimmed)) return '';
  return trimmed;
}

export function formatNewsTimestamp(pubDate: string, timestampMs: number): string {
  if (!timestampMs || !Number.isFinite(timestampMs)) return pubDate || 'Latest';
  const diffMin = Math.floor((Date.now() - timestampMs) / 60000);
  if (diffMin >= 0 && diffMin < 2) return 'Just now';
  if (diffMin >= 2 && diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr >= 1 && diffHr < 24) return `${diffHr}h ago`;
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestampMs));
  } catch {
    return pubDate;
  }
}

async function fetchSingleFeed(
  feed: NewsFeedDef,
  signal?: AbortSignal
): Promise<NewsArticle[]> {
  try {
    const url = `${RSS2JSON_BASE}${encodeURIComponent(feed.rssUrl)}`;
    const res = await fetchWithTimeout(url, {}, 4500, signal);
    if (!res.ok) return [];
    const data = (await res.json()) as Rss2JsonResponse;
    if (data.status !== 'ok' || !Array.isArray(data.items)) return [];

    const articles: NewsArticle[] = [];
    for (let i = 0; i < Math.min(data.items.length, 10); i++) {
      const item = data.items[i];
      const title = sanitizePlainText(stripHtmlToText(item.title));
      const link = safeArticleUrl(item.link);
      if (!title || !link) continue;

      const contentText = stripHtmlToText(item.content || item.description || '');
      const summaryRaw = stripHtmlToText(item.description || item.content || '');
      const summary = summaryRaw.slice(0, 220);

      if (!isTextFamilySafe(title) || !isTextFamilySafe(summary)) continue;

      const thumb =
        safeImageUrl(item.thumbnail) ||
        safeImageUrl(item.enclosure?.link) ||
        safeImageUrl(item.enclosure?.thumbnail) ||
        safeImageUrl(extractFirstImageUrl(item.content || item.description));

      const parsedDate = item.pubDate ? Date.parse(item.pubDate.replace(' ', 'T') + (item.pubDate.includes('Z') || item.pubDate.includes('+') ? '' : 'Z')) : NaN;
      const fallbackDate = item.pubDate ? Date.parse(item.pubDate) : NaN;
      const timestampMs = Number.isFinite(parsedDate)
        ? parsedDate
        : Number.isFinite(fallbackDate)
          ? fallbackDate
          : Date.now() - i * 600000;

      articles.push({
        id: `${feed.id}-${item.guid || link}-${i}`,
        title,
        source: feed.source,
        region: feed.region,
        category: feed.category,
        link,
        pubDate: item.pubDate || '',
        timestampMs,
        thumbnailUrl: thumb,
        summary: summary || 'Tap to read the full news headline and open the original report.',
        contentText: contentText || summary || title,
        author: item.author ? sanitizePlainText(item.author) : undefined,
        accentTone: feed.accentTone,
      });
    }
    return articles;
  } catch {
    return [];
  }
}

export async function fetchAllNewsHeadlines(
  forceRefresh = false,
  signal?: AbortSignal
): Promise<NewsArticle[]> {
  const cacheKey = 'news:headlines:all:v1';
  if (!forceRefresh) {
    const cached = getCached<NewsArticle[]>(cacheKey);
    if (cached && cached.length > 0) return cached;
  }

  const settled = await Promise.allSettled(
    NEWS_FEEDS.map((feed) => fetchSingleFeed(feed, signal))
  );

  const merged: NewsArticle[] = [];
  const seenTitles = new Set<string>();

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    for (const article of res.value) {
      const key = article.title.toLowerCase().slice(0, 60);
      if (seenTitles.has(key)) continue;
      seenTitles.add(key);
      merged.push(article);
    }
  }

  merged.sort((a, b) => b.timestampMs - a.timestampMs);

  if (merged.length > 0) {
    setCached(cacheKey, merged, NEWS_CACHE_TTL);
  }
  return merged;
}
