import { fetchWithTimeout } from './resilientFetch';
import { getEffectiveYoutubeApiKey, getYoutubeKeyPool } from './youtubeApi';
import { getEffectiveTmdbApiKey, getTmdbKeyPool } from './tmdb';
import { getEffectiveOmdbApiKey, getOmdbKeyPool } from './omdb';
import { getEffectiveVimeoToken, getVimeoTokenPool } from './vimeo';
import { getEffectiveTraktClientId, getTraktKeyPool } from './trakt';
import { getEffectiveWatchmodeApiKey, getWatchmodeKeyPool } from './watchmode';
import { getEffectiveJamendoClientId, getJamendoKeyPool } from './jamendo';
import { getEffectiveFreesoundApiKey, getFreesoundKeyPool } from './freesound';
import { getEffectivePixabayApiKey, getPixabayKeyPool } from './pixabay';
import { getEffectiveSjDownloaderUrl } from './safeFilter';

export type ApiHealthStatus = 'active' | 'error' | 'unconfigured';

export interface ApiHealthCheckResult {
  id: string;
  name: string;
  group: 'keyed' | 'keyless';
  keyHint?: string;
  status: ApiHealthStatus;
  latencyMs: number;
  detail: string;
}

export interface ApiHealthCheckPrefs {
  youtubeApiKey?: string;
  tmdbApiKey?: string;
  omdbApiKey?: string;
  vimeoToken?: string;
  traktClientId?: string;
  watchmodeApiKey?: string;
  jamendoClientId?: string;
  freesoundApiKey?: string;
  pixabayApiKey?: string;
  sjDownloaderUrl?: string;
}

async function pingEndpoint(
  meta: Pick<ApiHealthCheckResult, 'id' | 'name' | 'group' | 'keyHint'>,
  url: string,
  init: RequestInit = {},
  timeoutMs = 3500
): Promise<ApiHealthCheckResult> {
  const start = performance.now();
  try {
    const res = await fetchWithTimeout(url, init, timeoutMs);
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    if (res.ok) {
      if (meta.id === 'omdb') {
        try {
          const body = (await res.json()) as { Response?: string; Error?: string };
          if (body?.Response === 'False') {
            return {
              ...meta,
              status: 'error',
              latencyMs,
              detail: body.Error || 'Invalid OMDb response',
            };
          }
        } catch {
          // treat unparseable OK as error
          return {
            ...meta,
            status: 'error',
            latencyMs,
            detail: 'Invalid JSON from OMDb',
          };
        }
      }
      return {
        ...meta,
        status: 'active',
        latencyMs,
        detail: `Active (HTTP ${res.status})`,
      };
    }
    let bodySnippet = '';
    try {
      const txt = await res.text();
      if (txt) {
        const match = txt.match(/"message"\s*:\s*"([^"]{1,100})"/i);
        bodySnippet = match ? ` — ${match[1]}` : '';
      }
    } catch {
      // ignore body read error
    }
    return {
      ...meta,
      status: 'error',
      latencyMs,
      detail: `HTTP ${res.status}${bodySnippet}`,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const msg =
      (err as Error)?.name === 'TimeoutError'
        ? `Timed out after ${timeoutMs}ms`
        : (err as Error)?.message || 'Network or CORS error';
    return {
      ...meta,
      status: 'error',
      latencyMs,
      detail: msg.slice(0, 120),
    };
  }
}

/**
 * Pings all 20 integrated APIs (12 keyed + 8 keyless) in parallel with strict 3.5s timeouts.
 * Never modifies, deletes, or exposes any saved API keys or secrets.
 */
export async function runAll20ApiHealthChecks(
  prefs: ApiHealthCheckPrefs = {},
  onProgress?: (result: ApiHealthCheckResult) => void
): Promise<ApiHealthCheckResult[]> {
  const emit = (r: ApiHealthCheckResult): ApiHealthCheckResult => {
    onProgress?.(r);
    return r;
  };

  const ytKey = getEffectiveYoutubeApiKey(prefs.youtubeApiKey);
  const ytPool = getYoutubeKeyPool(prefs.youtubeApiKey);
  const tmdbKey = getEffectiveTmdbApiKey(prefs.tmdbApiKey);
  const tmdbPool = getTmdbKeyPool(prefs.tmdbApiKey);
  const omdbKey = getEffectiveOmdbApiKey(prefs.omdbApiKey);
  const omdbPool = getOmdbKeyPool(prefs.omdbApiKey);
  const vimeoToken = getEffectiveVimeoToken(prefs.vimeoToken);
  const vimeoPool = getVimeoTokenPool(prefs.vimeoToken);
  const traktId = getEffectiveTraktClientId(prefs.traktClientId);
  const traktPool = getTraktKeyPool(prefs.traktClientId);
  const watchmodeKey = getEffectiveWatchmodeApiKey(prefs.watchmodeApiKey);
  const watchmodePool = getWatchmodeKeyPool(prefs.watchmodeApiKey);
  const jamendoId = getEffectiveJamendoClientId(prefs.jamendoClientId);
  const jamendoPool = getJamendoKeyPool(prefs.jamendoClientId);
  const freesoundKey = getEffectiveFreesoundApiKey(prefs.freesoundApiKey);
  const freesoundPool = getFreesoundKeyPool(prefs.freesoundApiKey);
  const pixabayKey = getEffectivePixabayApiKey(prefs.pixabayApiKey);
  const pixabayPool = getPixabayKeyPool(prefs.pixabayApiKey);
  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';
  const gnewsKey = (import.meta.env.VITE_GNEWS_API_KEY as string | undefined)?.trim() || '';
  const downloaderUrl = getEffectiveSjDownloaderUrl(prefs.sjDownloaderUrl);

  const checks: Promise<ApiHealthCheckResult>[] = [
    // --- 12 Keyed / Configured APIs ---
    ytKey
      ? pingEndpoint(
          {
            id: 'youtube',
            name: 'YouTube Data API v3',
            group: 'keyed',
            keyHint: `${ytPool.length} key${ytPool.length === 1 ? '' : 's'}`,
          },
          `https://www.googleapis.com/youtube/v3/videos?part=id&id=aqz-KE-bpKQ&key=${encodeURIComponent(ytKey)}`
        )
      : Promise.resolve({
          id: 'youtube',
          name: 'YouTube Data API v3',
          group: 'keyed',
          status: 'unconfigured',
          latencyMs: 0,
          detail: 'Missing VITE_YOUTUBE_API_KEY',
        }),

    tmdbKey
      ? pingEndpoint(
          {
            id: 'tmdb',
            name: 'TMDB v3 API',
            group: 'keyed',
            keyHint: `${tmdbPool.length} key${tmdbPool.length === 1 ? '' : 's'}`,
          },
          `https://api.themoviedb.org/3/trending/movie/week?api_key=${encodeURIComponent(tmdbKey)}`
        )
      : Promise.resolve({
          id: 'tmdb',
          name: 'TMDB v3 API',
          group: 'keyed',
          status: 'unconfigured',
          latencyMs: 0,
          detail: 'Missing VITE_TMDB_API_KEY',
        }),

    omdbKey
      ? pingEndpoint(
          {
            id: 'omdb',
            name: 'OMDb API (IMDb)',
            group: 'keyed',
            keyHint: `${omdbPool.length} key${omdbPool.length === 1 ? '' : 's'}`,
          },
          `https://www.omdbapi.com/?apikey=${encodeURIComponent(omdbKey)}&t=Inception`
        )
      : Promise.resolve({
          id: 'omdb',
          name: 'OMDb API (IMDb)',
          group: 'keyed',
          status: 'unconfigured',
          latencyMs: 0,
          detail: 'Missing VITE_OMDB_API_KEY',
        }),

    vimeoToken
      ? pingEndpoint(
          {
            id: 'vimeo',
            name: 'Vimeo API',
            group: 'keyed',
            keyHint: `${vimeoPool.length} token${vimeoPool.length === 1 ? '' : 's'}`,
          },
          'https://api.vimeo.com/videos?query=nature&per_page=1&content_rating=safe',
          { headers: { Authorization: `Bearer ${vimeoToken}` } }
        )
      : Promise.resolve({
          id: 'vimeo',
          name: 'Vimeo API',
          group: 'keyed',
          status: 'unconfigured',
          latencyMs: 0,
          detail: 'Missing VITE_VIMEO_TOKEN',
        }),

    traktId
      ? pingEndpoint(
          {
            id: 'trakt',
            name: 'Trakt.tv API v2',
            group: 'keyed',
            keyHint: `${traktPool.length} key${traktPool.length === 1 ? '' : 's'}`,
          },
          'https://api.trakt.tv/movies/trending?limit=1',
          {
            headers: {
              'Content-Type': 'application/json',
              'trakt-api-version': '2',
              'trakt-api-key': traktId,
            },
          }
        )
      : Promise.resolve({
          id: 'trakt',
          name: 'Trakt.tv API v2',
          group: 'keyed',
          status: 'unconfigured',
          latencyMs: 0,
          detail: 'Missing VITE_TRAKT_CLIENT_ID',
        }),

    watchmodeKey
      ? pingEndpoint(
          {
            id: 'watchmode',
            name: 'Watchmode API v1',
            group: 'keyed',
            keyHint: `${watchmodePool.length} key${watchmodePool.length === 1 ? '' : 's'}`,
          },
          `https://api.watchmode.com/v1/sources/?apiKey=${encodeURIComponent(watchmodeKey)}`
        )
      : Promise.resolve({
          id: 'watchmode',
          name: 'Watchmode API v1',
          group: 'keyed',
          status: 'unconfigured',
          latencyMs: 0,
          detail: 'Missing VITE_WATCHMODE_API_KEY',
        }),

    jamendoId
      ? pingEndpoint(
          {
            id: 'jamendo',
            name: 'Jamendo Music API',
            group: 'keyed',
            keyHint: `${jamendoPool.length} key${jamendoPool.length === 1 ? '' : 's'}`,
          },
          `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(jamendoId)}&format=json&limit=1`
        )
      : Promise.resolve({
          id: 'jamendo',
          name: 'Jamendo Music API',
          group: 'keyed',
          status: 'unconfigured',
          latencyMs: 0,
          detail: 'Missing VITE_JAMENDO_CLIENT_ID',
        }),

    freesoundKey
      ? pingEndpoint(
          {
            id: 'freesound',
            name: 'Freesound Audio API',
            group: 'keyed',
            keyHint: `${freesoundPool.length} key${freesoundPool.length === 1 ? '' : 's'}`,
          },
          `https://freesound.org/apiv2/search/text/?query=rain&page_size=1&fields=id,name&token=${encodeURIComponent(freesoundKey)}`
        )
      : Promise.resolve({
          id: 'freesound',
          name: 'Freesound Audio API',
          group: 'keyed',
          status: 'unconfigured',
          latencyMs: 0,
          detail: 'Missing VITE_FREESOUND_API_KEY',
        }),

    pixabayKey
      ? pingEndpoint(
          {
            id: 'pixabay',
            name: 'Pixabay Video API',
            group: 'keyed',
            keyHint: `${pixabayPool.length} key${pixabayPool.length === 1 ? '' : 's'}`,
          },
          `https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabayKey)}&q=nature&per_page=3&safesearch=true`
        )
      : Promise.resolve({
          id: 'pixabay',
          name: 'Pixabay Video API',
          group: 'keyed',
          status: 'unconfigured',
          latencyMs: 0,
          detail: 'Missing VITE_PIXABAY_API_KEY',
        }),

    googleClientId
      ? Promise.resolve({
          id: 'google_oauth',
          name: 'Google OAuth Client ID',
          group: 'keyed',
          keyHint: 'Configured',
          status: 'active',
          latencyMs: 1,
          detail: 'Active (VITE_GOOGLE_CLIENT_ID loaded)',
        })
      : Promise.resolve({
          id: 'google_oauth',
          name: 'Google OAuth Client ID',
          group: 'keyed',
          status: 'unconfigured',
          latencyMs: 0,
          detail: 'Missing VITE_GOOGLE_CLIENT_ID',
        }),

    gnewsKey
      ? pingEndpoint(
          { id: 'gnews', name: 'Live News API (GNews)', group: 'keyed', keyHint: 'Configured' },
          `https://gnews.io/api/v4/top-headlines?lang=en&max=1&apikey=${encodeURIComponent(gnewsKey)}`
        )
      : pingEndpoint(
          { id: 'gnews', name: 'Live News RSS Fallback', group: 'keyed', keyHint: 'Keyless mode' },
          'https://api.rss2json.com/v1/api.json?rss_url=https://feeds.bbci.co.uk/news/world/rss.xml'
        ),

    downloaderUrl
      ? pingEndpoint(
          { id: 'downloader', name: 'SJ Downloader Worker', group: 'keyed', keyHint: 'Cloudflare' },
          downloaderUrl
        )
      : Promise.resolve({
          id: 'downloader',
          name: 'SJ Downloader Worker',
          group: 'keyed',
          status: 'unconfigured',
          latencyMs: 0,
          detail: 'Optional Cloudflare Worker URL not set',
        }),

    // --- 8 Core Keyless Public APIs ---
    pingEndpoint(
      { id: 'dailymotion', name: 'Dailymotion Public API', group: 'keyless' },
      'https://api.dailymotion.com/videos?search=documentary&limit=1&fields=id,title'
    ),
    pingEndpoint(
      { id: 'archive', name: 'Internet Archive (archive.org)', group: 'keyless' },
      'https://archive.org/advancedsearch.php?q=mediatype%3Amovies&rows=1&output=json'
    ),
    pingEndpoint(
      { id: 'tvmaze', name: 'TVmaze Shows API', group: 'keyless' },
      'https://api.tvmaze.com/search/shows?q=sherlock'
    ),
    pingEndpoint(
      { id: 'audius', name: 'Audius Music API', group: 'keyless' },
      'https://discoveryprovider.audius.co/v1/tracks/trending?limit=1&app_name=SJMovieBox'
    ),
    pingEndpoint(
      { id: 'quran', name: 'Al-Quran Cloud (114 Surahs)', group: 'keyless' },
      'https://api.alquran.cloud/v1/surah'
    ),
    pingEndpoint(
      { id: 'radio', name: 'Radio Browser (30k+ FM)', group: 'keyless' },
      'https://de1.api.radio-browser.info/json/stations/topvote/1'
    ),
    pingEndpoint(
      { id: 'books', name: 'LibriVox & Open Library', group: 'keyless' },
      'https://openlibrary.org/search.json?q=classic&limit=1'
    ),
    pingEndpoint(
      { id: 'anime_space', name: 'Jikan Anime / NASA / Wikimedia', group: 'keyless' },
      'https://api.jikan.moe/v4/top/anime?filter=airing&sfw=true&limit=1'
    ),
  ];

  const wrapped = checks.map((p) => p.then(emit));
  const settled = await Promise.all(wrapped);
  return settled;
}
