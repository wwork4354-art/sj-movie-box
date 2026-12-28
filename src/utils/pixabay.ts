import type { PixabayImage, PixabayVideo } from '../types';
import { executeWithKeyRotation, parseApiKeyPool } from './apiOrchestrator';
import { getCached, setCached } from './cache';
import { fetchWithTimeout } from './resilientFetch';
import { isTextFamilySafe, sanitizeSearchQuery } from './safeFilter';

const PIXABAY_VIDEO_API = 'https://pixabay.com/api/videos/';
const PIXABAY_IMAGE_API = 'https://pixabay.com/api/';
const PIXABAY_TTL = 30 * 60 * 1000;

interface RawPixabayVideoVariant {
  url?: string;
  width?: number;
  height?: number;
  size?: number;
  thumbnail?: string;
}

interface RawPixabayVideoHit {
  id: number;
  pageURL?: string;
  tags?: string;
  duration?: number;
  views?: number;
  likes?: number;
  user?: string;
  videos?: {
    large?: RawPixabayVideoVariant;
    medium?: RawPixabayVideoVariant;
    small?: RawPixabayVideoVariant;
    tiny?: RawPixabayVideoVariant;
  };
}

interface RawPixabayImageHit {
  id: number;
  pageURL?: string;
  tags?: string;
  previewURL?: string;
  webformatURL?: string;
  largeImageURL?: string;
  imageWidth?: number;
  imageHeight?: number;
  views?: number;
  likes?: number;
  user?: string;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getPixabayKeyPool(customKey?: string): string[] {
  return parseApiKeyPool(customKey, [
    import.meta.env.VITE_PIXABAY_API_KEY as string | undefined,
    import.meta.env.VITE_PIXABAY_API_KEYS as string | undefined,
  ]);
}

export function getEffectivePixabayApiKey(customKey?: string): string {
  const fromPrefs = customKey?.trim();
  if (fromPrefs) return fromPrefs;
  return getPixabayKeyPool()[0] || '';
}

export function hasEnvPixabayApiKey(): boolean {
  return Boolean((import.meta.env.VITE_PIXABAY_API_KEY as string | undefined)?.trim());
}

export const PIXABAY_PRESET_TOPICS = [
  { id: 'cinema', label: 'Cinema & Nature', query: 'cinema nature landscape' },
  { id: 'space', label: 'Space & Galaxy', query: 'space galaxy stars' },
  { id: 'city', label: 'Neon City 4K', query: 'city night lights' },
  { id: 'ocean', label: 'Ocean & Sky', query: 'ocean waves sunset' },
  { id: 'music', label: 'Music & Studio', query: 'music concert studio' },
  { id: 'wildlife', label: 'Wildlife', query: 'wildlife animals forest' },
] as const;

export async function searchPixabayVideos(
  rawQuery: string,
  apiKey: string,
  signal?: AbortSignal,
  perPage = 12
): Promise<{ videos: PixabayVideo[]; error?: string; blockedReason?: string }> {
  const pool = getPixabayKeyPool(apiKey);
  if (pool.length === 0) return { videos: [] };

  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      videos: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  const q = check.cleaned || 'cinema nature';

  const cacheKey = `pixabay:vid:v2:${q.toLowerCase()}:${perPage}`;
  const cached = getCached<PixabayVideo[]>(cacheKey);
  if (cached) return { videos: cached };

  const rotated = await executeWithKeyRotation<PixabayVideo[]>(
    'pixabay',
    pool,
    signal,
    async (activeKey) => {
      const url = `${PIXABAY_VIDEO_API}?key=${encodeURIComponent(activeKey)}&q=${encodeURIComponent(q)}&safesearch=true&per_page=${perPage}`;
      const res = await fetchWithTimeout(url, {}, 4000, signal);
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { ok: false, quotaOrAuthError: true, status: res.status };
      }
      if (!res.ok) return { ok: false, status: res.status };
      const data = (await res.json()) as { hits?: RawPixabayVideoHit[] };
      const hits = Array.isArray(data.hits) ? data.hits : [];

      const videos: PixabayVideo[] = [];
      for (const hit of hits) {
        const tags = hit.tags?.trim() || 'HD Clip';
        if (!isTextFamilySafe(tags)) continue;

        const best = hit.videos?.large?.url
          ? { variant: hit.videos.large, label: '4K / Full HD' }
          : hit.videos?.medium?.url
            ? { variant: hit.videos.medium, label: 'HD' }
            : hit.videos?.small?.url
              ? { variant: hit.videos.small, label: 'SD' }
              : null;
        if (!best?.variant.url) continue;

        const thumbnailUrl =
          best.variant.thumbnail ||
          hit.videos?.medium?.thumbnail ||
          hit.videos?.small?.thumbnail ||
          hit.videos?.tiny?.thumbnail ||
          '';

        videos.push({
          id: hit.id,
          tags,
          durationSeconds: hit.duration ?? 0,
          durationLabel: formatDuration(hit.duration ?? 0),
          thumbnailUrl,
          mp4Url: best.variant.url,
          qualityLabel:
            best.variant.width && best.variant.height
              ? `${best.variant.height}p`
              : best.label,
          width: best.variant.width ?? 1920,
          height: best.variant.height ?? 1080,
          views: hit.views ?? 0,
          likes: hit.likes ?? 0,
          user: hit.user?.trim() || 'Pixabay Creator',
          pageUrl: hit.pageURL || 'https://pixabay.com/videos/',
        });
      }
      return { ok: true, value: videos };
    }
  );

  const videos = rotated.value ?? [];
  if (videos.length > 0) {
    setCached(cacheKey, videos, PIXABAY_TTL);
  }
  return { videos };
}

export async function searchPixabayImages(
  rawQuery: string,
  apiKey: string,
  signal?: AbortSignal,
  perPage = 12
): Promise<{ images: PixabayImage[]; error?: string; blockedReason?: string }> {
  const pool = getPixabayKeyPool(apiKey);
  if (pool.length === 0) return { images: [] };

  const check = sanitizeSearchQuery(rawQuery);
  if (!check.safe) {
    return {
      images: [],
      blockedReason: check.reason ?? 'Blocked by strict Family-Safe Filter.',
    };
  }
  const q = check.cleaned || 'cinema landscape';

  const cacheKey = `pixabay:img:v2:${q.toLowerCase()}:${perPage}`;
  const cached = getCached<PixabayImage[]>(cacheKey);
  if (cached) return { images: cached };

  const rotated = await executeWithKeyRotation<PixabayImage[]>(
    'pixabay',
    pool,
    signal,
    async (activeKey) => {
      const url = `${PIXABAY_IMAGE_API}?key=${encodeURIComponent(activeKey)}&q=${encodeURIComponent(q)}&safesearch=true&image_type=photo&orientation=horizontal&min_width=1280&per_page=${perPage}`;
      const res = await fetchWithTimeout(url, {}, 4000, signal);
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { ok: false, quotaOrAuthError: true, status: res.status };
      }
      if (!res.ok) return { ok: false, status: res.status };
      const data = (await res.json()) as { hits?: RawPixabayImageHit[] };
      const hits = Array.isArray(data.hits) ? data.hits : [];

      const images: PixabayImage[] = [];
      for (const hit of hits) {
        const tags = hit.tags?.trim() || 'HD Wallpaper';
        if (!isTextFamilySafe(tags)) continue;
        const largeUrl = hit.largeImageURL || hit.webformatURL || '';
        const previewUrl = hit.webformatURL || hit.previewURL || largeUrl;
        if (!largeUrl || !previewUrl) continue;

        images.push({
          id: hit.id,
          tags,
          previewUrl,
          largeUrl,
          width: hit.imageWidth ?? 1920,
          height: hit.imageHeight ?? 1080,
          views: hit.views ?? 0,
          likes: hit.likes ?? 0,
          user: hit.user?.trim() || 'Pixabay Creator',
          pageUrl: hit.pageURL || 'https://pixabay.com/',
        });
      }
      return { ok: true, value: images };
    }
  );

  const images = rotated.value ?? [];
  if (images.length > 0) {
    setCached(cacheKey, images, PIXABAY_TTL);
  }
  return { images };
}

export async function verifyPixabayApiKey(
  apiKey: string
): Promise<{ ok: boolean; message: string }> {
  const cleaned = apiKey.trim();
  if (!cleaned) {
    return { ok: false, message: 'Enter a Pixabay API key to verify.' };
  }
  const res = await searchPixabayImages('nature', cleaned, undefined, 3);
  if (res.error) {
    return { ok: false, message: res.error };
  }
  return {
    ok: true,
    message: `Connected! Pixabay HD clips & wallpapers are active (${res.images.length} sample wallpapers returned).`,
  };
}
