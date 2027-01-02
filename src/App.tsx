import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CURATED_MUSIC,
  FULL_DRAMAS_YOUTUBE,
  FULL_MOVIES_YOUTUBE,
  LANGUAGES_13,
  ULTRA_HD_MOVIES,
  normalizeQualityOption,
} from './constants';
import type {
  AppTab,
  ArchiveItem,
  AudiusTrack,
  AuthUser,
  DailymotionVideo,
  JikanAnime,
  LiveNewsChannel,
  MediaCategory,
  MediaItem,
  MusicTrack,
  NasaVideoItem,
  PlayerSession,
  PixabayVideo,
  QualityOption,
  TraktItem,
  TvmazeShow,
  UserPreferences,
  VaultEntry,
  VimeoVideo,
  WikimediaVideo,
  YouTubeLongVideo,
} from './types';
import { getActiveSession, logoutUser } from './utils/auth';
import { getRegisteredUsers, isOwnerEmail, recordUserActivity } from './utils/ownerRegistry';
import { getEffectiveFreesoundApiKey } from './utils/freesound';
import { getEffectiveJamendoClientId } from './utils/jamendo';
import { getEffectiveOmdbApiKey } from './utils/omdb';
import { getEffectivePixabayApiKey } from './utils/pixabay';
import {
  filterMediaItems,
  isGenuineRealVideo,
  isReleasedContent,
} from './utils/safeFilter';
import {
  fetchAutoUpdatingTmdbCatalog,
  fetchTmdbDetails,
  getEffectiveTmdbApiKey,
  getTmdbKeyPool,
} from './utils/tmdb';
import {
  extractYouTubeIdFromTrailer,
  fetchTraktTrendingMovies,
  fetchTraktTrendingShows,
  getEffectiveTraktClientId,
  mapTraktItemToMediaItem,
} from './utils/trakt';
import { fetchLiveTvmazeMediaItems } from './utils/tvmaze';
import { getEffectiveVimeoToken } from './utils/vimeo';
import { getEffectiveWatchmodeApiKey } from './utils/watchmode';
import {
  findArchiveDirectMp4ForTitle,
  sanitizeDownloadFilename,
  triggerNativeBrowserDownload,
} from './utils/directDownload';
import { resolveArchiveMp4Url, searchArchiveOrgSafe } from './utils/archive';
import { reportMetadataSource, reportStreamSource } from './utils/apiOrchestrator';
import { isApiCoolingDown } from './utils/resilientFetch';
import { setGlobalPrefetchContext } from './utils/streamPrefetch';
import { getEffectiveYoutubeApiKey, isMusicSearchQuery } from './utils/youtubeApi';
import { AudiusMusicSection } from './components/AudiusMusicSection';
import { AudiusPlayerBar } from './components/AudiusPlayerBar';
import { AuthGate } from './components/AuthGate';
import { BottomNav } from './components/BottomNav';
import { DailymotionSection } from './components/DailymotionSection';
import { DownloadModal, type DownloadModalTarget } from './components/DownloadModal';
import { ExploreView } from './components/ExploreView';
import { Footer } from './components/Footer';
import { FreeArchiveSection } from './components/FreeArchiveSection';
import { FreesoundSection } from './components/FreesoundSection';
import {
  GLOBAL_CATEGORY_TABS,
  GlobalCategoryTabs,
  type GlobalCategoryId,
} from './components/GlobalCategoryTabs';
import { GlobalCategoryFeed } from './components/GlobalCategoryFeed';
import { GutendexBooksSection } from './components/GutendexBooksSection';
import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { JamendoMusicSection } from './components/JamendoMusicSection';
import { JikanAnimeModal } from './components/JikanAnimeModal';
import { JikanAnimeSection } from './components/JikanAnimeSection';
import { LibriVoxSection } from './components/LibriVoxSection';
import { LiveNewsSection } from './components/LiveNewsSection';
import { LiveRadioSection } from './components/LiveRadioSection';
import { MediaDetailModal } from './components/MediaDetailModal';
import { MediaRow } from './components/MediaRow';
import { MusicView } from './components/MusicView';
import { NasaSpaceSection } from './components/NasaSpaceSection';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OwnerAdminDashboardModal, OwnerPinModal } from './components/OwnerAdminModal';
import { PixabaySection } from './components/PixabaySection';
import { PlayerPrewarmHost } from './components/PlayerPrewarmHost';
import { QuranTilawatSection } from './components/QuranTilawatSection';
import { SettingsView } from './components/SettingsView';
import { TraktTrendingSection } from './components/TraktTrendingSection';
import { TVmazeSection } from './components/TVmazeSection';
import { TVmazeShowModal } from './components/TVmazeShowModal';
import { UserProfileModal } from './components/UserProfileModal';
import { VaultView } from './components/VaultView';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { VimeoSection } from './components/VimeoSection';
import { WikimediaSection } from './components/WikimediaSection';
import { Play } from 'lucide-react';

const STORAGE_KEYS = {
  watchlist: 'movix_watchlist_v1',
  downloads: 'movix_downloads_v1',
  prefs: 'movix_prefs_v1',
};

const DEFAULT_PREFS: UserPreferences = {
  tmdbApiKey: getEffectiveTmdbApiKey(),
  youtubeApiKey: '',
  vimeoToken: getEffectiveVimeoToken(),
  jamendoClientId: getEffectiveJamendoClientId(),
  omdbApiKey: getEffectiveOmdbApiKey(),
  pixabayApiKey: '',
  freesoundApiKey: '',
  traktClientId: '',
  watchmodeApiKey: '',
  sjDownloaderUrl: '',
  defaultQuality: 'Auto (Best)',
  defaultLanguage: 'ur',
  autoplayNext: true,
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => getActiveSession());
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [globalCategory, setGlobalCategory] = useState<GlobalCategoryId>('all');
  const [exploreCategory, setExploreCategory] = useState<MediaCategory | 'all'>('all');
  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    const stored = readStorage<UserPreferences>(STORAGE_KEYS.prefs, DEFAULT_PREFS);
    return {
      ...DEFAULT_PREFS,
      ...stored,
      tmdbApiKey: getEffectiveTmdbApiKey(stored.tmdbApiKey),
      vimeoToken: getEffectiveVimeoToken(stored.vimeoToken),
      jamendoClientId: getEffectiveJamendoClientId(stored.jamendoClientId),
      omdbApiKey: getEffectiveOmdbApiKey(stored.omdbApiKey),
      sjDownloaderUrl:
        stored.sjDownloaderUrl?.trim() &&
        !/^https?:\/\/(www\.)?workers\.dev\/?$/i.test(stored.sjDownloaderUrl.trim())
          ? stored.sjDownloaderUrl.trim()
          : '',
      defaultQuality: normalizeQualityOption(stored.defaultQuality),
    };
  });
  const [watchlist, setWatchlist] = useState<VaultEntry[]>(() =>
    readStorage<VaultEntry[]>(STORAGE_KEYS.watchlist, [])
  );
  const [downloads, setDownloads] = useState<VaultEntry[]>(() =>
    readStorage<VaultEntry[]>(STORAGE_KEYS.downloads, [])
  );

  const [tmdbItems, setTmdbItems] = useState<MediaItem[]>([]);
  const [tvmazeLiveItems, setTvmazeLiveItems] = useState<MediaItem[]>([]);
  const [traktLiveItems, setTraktLiveItems] = useState<MediaItem[]>([]);
  const [tmdbStatus, setTmdbStatus] = useState<'fallback' | 'loading' | 'live' | 'error'>(
    'fallback'
  );
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);
  const [selectedTvmazeShow, setSelectedTvmazeShow] = useState<TvmazeShow | null>(null);
  const [selectedJikanAnime, setSelectedJikanAnime] = useState<JikanAnime | null>(null);
  const [playerSession, setPlayerSession] = useState<PlayerSession | null>(null);
  const [playerQuality, setPlayerQuality] = useState<QualityOption>(
    () => preferences.defaultQuality
  );
  const [playerLanguage, setPlayerLanguage] = useState<string>(
    () => preferences.defaultLanguage
  );
  const [toast, setToast] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [ownerPinOpen, setOwnerPinOpen] = useState(false);
  const [adminUnlockOpen, setAdminUnlockOpen] = useState(false);
  const [adminUnlocked, setAdminUnlocked] = useState(() => {
    try {
      return window.sessionStorage.getItem('sj_admin_unlocked') === '1';
    } catch {
      return false;
    }
  });
  const [ownerDashboardOpen, setOwnerDashboardOpen] = useState(false);
  const [downloadModalTarget, setDownloadModalTarget] = useState<DownloadModalTarget | null>(null);
  const [audiusQueue, setAudiusQueue] = useState<AudiusTrack[]>([]);
  const [activeAudiusTrack, setActiveAudiusTrack] = useState<AudiusTrack | null>(null);
  const [audiusIsPlaying, setAudiusIsPlaying] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const handlePlayAudiusTrack = useCallback((track: AudiusTrack, queue: AudiusTrack[]) => {
    setAudiusQueue(queue.length > 0 ? queue : [track]);
    setActiveAudiusTrack((prev) => {
      if (prev?.id === track.id) {
        setAudiusIsPlaying((p) => !p);
        return prev;
      }
      setAudiusIsPlaying(true);
      return track;
    });
  }, []);

  const handleAudiusSkip = useCallback(
    (direction: 'next' | 'prev') => {
      if (!activeAudiusTrack || audiusQueue.length === 0) return;
      const idx = audiusQueue.findIndex((t) => t.id === activeAudiusTrack.id);
      if (idx === -1) return;
      const nextIdx =
        direction === 'next'
          ? (idx + 1) % audiusQueue.length
          : (idx - 1 + audiusQueue.length) % audiusQueue.length;
      setActiveAudiusTrack(audiusQueue[nextIdx]);
      setAudiusIsPlaying(true);
    },
    [activeAudiusTrack, audiusQueue]
  );

  // Backfill an already-active pre-upgrade session into the local user registry once
  useEffect(() => {
    if (!currentUser) return;
    if (getRegisteredUsers().length === 0) {
      recordUserActivity(currentUser);
    }
  }, [currentUser]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist user data locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(preferences));
    } catch {
      // ignore quota error
    }
  }, [preferences]);

  // Keep predictive hover/touch stream pre-fetcher aligned with active keys & audio language filter
  useEffect(() => {
    setGlobalPrefetchContext({
      youtubeApiKey: getEffectiveYoutubeApiKey(preferences.youtubeApiKey),
      vimeoToken: getEffectiveVimeoToken(preferences.vimeoToken),
      languageCode: playerLanguage || preferences.defaultLanguage,
    });
  }, [
    preferences.youtubeApiKey,
    preferences.vimeoToken,
    preferences.defaultLanguage,
    playerLanguage,
  ]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.watchlist, JSON.stringify(watchlist));
    } catch {
      // ignore quota error
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.downloads, JSON.stringify(downloads));
    } catch {
      // ignore quota error
    }
  }, [downloads]);

  // Keyboard shortcut '/' focuses the live search bar in the top header
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Auto-update catalog from TMDB whenever a key pool is available
  const loadTmdbCatalog = useCallback(
    async (apiKey: string, signal?: AbortSignal, forceRefresh = false) => {
      const pool = getTmdbKeyPool(apiKey);
      if (pool.length === 0) {
        setTmdbItems([]);
        setTmdbStatus('fallback');
        return;
      }
      setTmdbStatus('loading');
      try {
        const items = await fetchAutoUpdatingTmdbCatalog(apiKey.trim(), signal, forceRefresh);
        if (items.length > 0) {
          setTmdbItems(items);
          setTmdbStatus('live');
        } else {
          setTmdbItems([]);
          setTmdbStatus('error');
        }
      } catch {
        setTmdbItems([]);
        setTmdbStatus('error');
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadTmdbCatalog(preferences.tmdbApiKey, controller.signal);

    void fetchLiveTvmazeMediaItems(controller.signal, 40)
      .then((items) => {
        if (!controller.signal.aborted && items.length > 0) {
          setTvmazeLiveItems(items);
        }
      })
      .catch(() => {});

    const traktId = getEffectiveTraktClientId(preferences.traktClientId);
    if (traktId) {
      void Promise.allSettled([
        fetchTraktTrendingMovies(traktId, 24, controller.signal),
        fetchTraktTrendingShows(traktId, 24, controller.signal),
      ]).then(([mRes, sRes]) => {
        if (controller.signal.aborted) return;
        const movies = mRes.status === 'fulfilled' && Array.isArray(mRes.value) ? mRes.value : [];
        const shows = sRes.status === 'fulfilled' && Array.isArray(sRes.value) ? sRes.value : [];
        const mapped = [...movies, ...shows].map(mapTraktItemToMediaItem);
        if (mapped.length > 0) {
          setTraktLiveItems(mapped);
        }
      });
    }

    return () => controller.abort();
  }, [preferences.tmdbApiKey, preferences.traktClientId, loadTmdbCatalog]);

  // Advance simulated offline vault downloads smoothly
  useEffect(() => {
    const hasActive = downloads.some((d) => d.status === 'downloading');
    if (!hasActive) return;
    const timer = window.setInterval(() => {
      setDownloads((prev) =>
        prev.map((d) => {
          if (d.status !== 'downloading') return d;
          const next = Math.min(100, d.progress + 20);
          return {
            ...d,
            progress: next,
            status: next >= 100 ? 'downloaded' : 'downloading',
          };
        })
      );
    }, 450);
    return () => window.clearInterval(timer);
  }, [downloads]);

  const currentYear = new Date().getFullYear();

  // Strictly filtered & deduplicated merged catalog: verified full-length uploads + live released TMDB/Trakt/TVmaze titles
  const catalog = useMemo(() => {
    const unique = new Map<string, MediaItem>();
    for (const item of [
      ...tmdbItems,
      ...traktLiveItems,
      ...tvmazeLiveItems,
      ...FULL_MOVIES_YOUTUBE,
      ...FULL_DRAMAS_YOUTUBE,
    ]) {
      if (!isReleasedContent(undefined, item.year)) continue;
      if (!isGenuineRealVideo({ title: item.title, description: item.overview })) continue;
      if (!unique.has(item.id)) {
        unique.set(item.id, item);
      }
    }
    return filterMediaItems(Array.from(unique.values()));
  }, [tmdbItems, traktLiveItems, tvmazeLiveItems]);

  // Prioritize already released, verified playable full movies first on Home Hero banner
  const featuredItem =
    catalog.find(
      (i) =>
        i.category !== 'cartoon' &&
        i.category !== 'pak_drama' &&
        i.category !== 'turkish_drama' &&
        i.year <= currentYear &&
        Boolean(i.playExactYoutube || i.directVideoUrl) &&
        Boolean(i.backdropUrl || i.posterUrl)
    ) ??
    tmdbItems.find(
      (i) =>
        i.category === 'movie' &&
        isReleasedContent(undefined, i.year) &&
        i.year < currentYear &&
        Boolean(i.backdropUrl)
    ) ??
    catalog.find((i) => i.isFeatured && isReleasedContent(undefined, i.year)) ??
    catalog[0];

  const trendingRow = useMemo(
    () =>
      catalog
        .filter((i) => i.isTrending && isReleasedContent(undefined, i.year))
        .sort((a, b) => {
          const aPlayable = a.playExactYoutube || a.directVideoUrl ? 1 : 0;
          const bPlayable = b.playExactYoutube || b.directVideoUrl ? 1 : 0;
          if (bPlayable !== aPlayable) return bPlayable - aPlayable;
          const aPriorYear = a.year < currentYear ? 1 : 0;
          const bPriorYear = b.year < currentYear ? 1 : 0;
          if (bPriorYear !== aPriorYear) return bPriorYear - aPriorYear;
          return b.rating - a.rating;
        }),
    [catalog, currentYear]
  );
  const hollywoodRow = useMemo(
    () => catalog.filter((i) => i.category === 'movie' && !i.isTrending),
    [catalog]
  );
  const bollywoodRow = useMemo(() => catalog.filter((i) => i.category === 'bollywood'), [catalog]);
  const punjabiRow = useMemo(() => catalog.filter((i) => i.category === 'punjabi'), [catalog]);
  const southIndianRow = useMemo(
    () => catalog.filter((i) => i.category === 'south_indian'),
    [catalog]
  );
  const seriesRow = useMemo(() => catalog.filter((i) => i.category === 'series'), [catalog]);
  const pakRow = useMemo(() => catalog.filter((i) => i.category === 'pak_drama'), [catalog]);
  const turkishRow = useMemo(() => catalog.filter((i) => i.category === 'turkish_drama'), [catalog]);
  const cartoonsRow = useMemo(() => catalog.filter((i) => i.category === 'cartoon'), [catalog]);

  const savedIds = useMemo(() => new Set(watchlist.map((w) => w.id)), [watchlist]);
  const downloadedIds = useMemo(() => new Set(downloads.map((d) => d.id)), [downloads]);

  const languageName = (code: string) =>
    LANGUAGES_13.find((l) => l.code === code)?.name ?? 'Urdu';

  const mediaToVault = (item: MediaItem): VaultEntry => ({
    id: item.id,
    kind: 'media',
    title: item.title,
    subtitle: `${item.year} · ${item.genre} · ${item.duration}`,
    posterUrl: item.posterUrl,
    accentTone: item.accentTone,
    quality: preferences.defaultQuality,
    language: languageName(preferences.defaultLanguage),
    sizeMB: item.category === 'cartoon' ? 680 : item.category === 'movie' ? 1240 : 490,
    status: 'saved',
    progress: 0,
    addedAt: Date.now(),
    youtubeId: item.youtubeId,
    directVideoUrl: item.directVideoUrl,
    dailymotionId: item.dailymotionId,
    vimeoId: item.vimeoId,
    mediaCategory: item.category,
  });

  const trackToVault = (track: MusicTrack): VaultEntry => ({
    id: track.id,
    kind: 'music',
    title: track.title,
    subtitle: `${track.artist} · ${track.duration}`,
    posterUrl: `https://i.ytimg.com/vi/${track.youtubeId}/hqdefault.jpg`,
    accentTone: track.thumbnailTone,
    quality: '1080p Full HD',
    language: track.category,
    sizeMB: track.category === 'Quran Recitations' ? 42 : 18,
    status: 'saved',
    progress: 0,
    addedAt: Date.now(),
    youtubeId: track.youtubeId,
    musicCategory: track.category,
  });

  const toggleSaveMedia = (item: MediaItem) => {
    setWatchlist((prev) => {
      const exists = prev.some((w) => w.id === item.id);
      if (exists) {
        showToast(`Removed "${item.title}" from Watchlist`);
        return prev.filter((w) => w.id !== item.id);
      }
      showToast(`Saved "${item.title}" to Watchlist`);
      return [mediaToVault(item), ...prev];
    });
  };

  const toggleSaveTrack = (track: MusicTrack) => {
    setWatchlist((prev) => {
      const exists = prev.some((w) => w.id === track.id);
      if (exists) {
        showToast(`Removed "${track.title}" from Watchlist`);
        return prev.filter((w) => w.id !== track.id);
      }
      showToast(`Saved "${track.title}" to Watchlist`);
      return [trackToVault(track), ...prev];
    });
  };

  const enqueueDownload = (entry: VaultEntry) => {
    setDownloads((prev) => {
      if (prev.some((d) => d.id === entry.id)) {
        showToast(`"${entry.title}" is already in Offline Vault`);
        return prev;
      }
      showToast(`Saving "${entry.title}" to Offline Vault`);
      return [{ ...entry, status: 'downloading', progress: 20 }, ...prev];
    });
  };

  const openMediaPlayer = (
    item: MediaItem,
    overrideYoutubeId?: string,
    initialMode: 'full' | 'trailer' = 'full'
  ) => {
    setSelectedMedia(null);
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    const initialYt = overrideYoutubeId || item.youtubeId;
    reportMetadataSource(
      item.source === 'tmdb'
        ? 'TMDB'
        : item.source === 'trakt'
          ? 'Trakt'
          : item.source === 'tvmaze'
            ? 'TVmaze'
            : item.source === 'archive'
              ? 'Archive.org'
              : item.source === 'dailymotion'
                ? 'Dailymotion'
                : item.source === 'vimeo'
                  ? 'Vimeo HD'
                  : 'Catalog'
    );
    if (item.directVideoUrl) {
      reportStreamSource(
        item.source === 'archive' || item.archiveIdentifier ? 'Archive.org MP4' : 'Direct MP4'
      );
    } else if (item.playExactYoutube && initialYt) {
      reportStreamSource('YouTube Curated');
    }

    setPlayerSession({
      title: item.title,
      subtitle: `${item.year} · ${item.genre} · ${item.ageRating}`,
      overview: item.overview,
      youtubeId: initialYt || undefined,
      directVideoUrl: item.directVideoUrl,
      initialMode: item.directVideoUrl
        ? 'mp4'
        : item.playExactYoutube && initialYt
          ? 'trailer'
          : initialMode,
      mediaItem: item,
    });

    if (
      !initialYt &&
      !item.directVideoUrl &&
      item.source === 'tmdb' &&
      item.tmdbId &&
      item.mediaType &&
      getTmdbKeyPool(preferences.tmdbApiKey).length > 0
    ) {
      void fetchTmdbDetails(preferences.tmdbApiKey, item.tmdbId, item.mediaType).then(
        (details) => {
          setPlayerSession((prev) => {
            if (!prev || prev.mediaItem?.id !== item.id) return prev;
            return {
              ...prev,
              youtubeId: details.youtubeId || prev.youtubeId,
            };
          });
        }
      );
    }
  };

  const openArchivePlayer = (item: ArchiveItem, resolvedMp4Url: string) => {
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    reportMetadataSource('Archive.org');
    reportStreamSource('Archive.org MP4');
    const mappedMedia: MediaItem = {
      id: item.id,
      title: item.title,
      category: item.kind === 'cartoon' ? 'cartoon' : 'movie',
      year: item.year,
      rating: 8.6,
      duration: item.duration,
      genre: item.kind === 'cartoon' ? 'Classic Cartoon' : 'Public Domain Classic',
      language: 'English · Multi Sub',
      ageRating: 'U / Family',
      overview: item.description,
      cast: [item.creator],
      posterUrl: item.thumbnailUrl,
      backdropUrl: item.thumbnailUrl,
      accentTone: item.accentTone,
      directVideoUrl: resolvedMp4Url,
      archiveIdentifier: item.identifier,
      source: 'archive',
    };
    setPlayerSession({
      title: item.title,
      subtitle: `${item.year} · ${item.duration} · Internet Archive MP4`,
      overview: item.description,
      directVideoUrl: resolvedMp4Url,
      archiveIdentifier: item.identifier,
      initialMode: 'mp4',
      mediaItem: mappedMedia,
    });
  };

  const openTrackPlayer = (track: MusicTrack) => {
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    setPlayerSession({
      title: track.title,
      subtitle: `${track.artist} · ${track.category}`,
      overview: track.description,
      youtubeId: track.youtubeId,
      musicTrack: track,
    });
  };

  const openDailymotionPlayer = (video: DailymotionVideo) => {
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    const mappedMedia: MediaItem = {
      id: `dm-${video.id}`,
      title: video.title,
      category: /drama|episode/i.test(video.title)
        ? /turkish|urdu dubbed|osman|ertugrul/i.test(video.title)
          ? 'turkish_drama'
          : 'pak_drama'
        : /cartoon|kids|animation/i.test(video.title)
          ? 'cartoon'
          : 'movie',
      year: new Date().getFullYear(),
      rating: 8.4,
      duration: video.durationLabel,
      genre: 'Dailymotion Full-Length',
      language: 'Multi Language',
      ageRating: 'U / Family',
      overview: `Full-length family-safe stream uploaded by ${video.ownerName} on Dailymotion (${video.durationLabel}).`,
      cast: [video.ownerName],
      posterUrl: video.thumbnailUrl || undefined,
      backdropUrl: video.thumbnailUrl || undefined,
      accentTone: 'indigo',
      dailymotionId: video.id,
      source: 'dailymotion',
    };
    setPlayerSession({
      title: video.title,
      subtitle: `${video.durationLabel} · ${video.ownerName} · Dailymotion`,
      dailymotionId: video.id,
      initialMode: 'dailymotion',
      mediaItem: mappedMedia,
    });
  };

  const openVimeoPlayer = (video: VimeoVideo) => {
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    const mappedMedia: MediaItem = {
      id: `vimeo-${video.id}`,
      title: video.title,
      category: 'movie',
      year: new Date().getFullYear(),
      rating: 8.5,
      duration: video.durationLabel,
      genre: 'Vimeo HD Film / Doc',
      language: 'Multi Language',
      ageRating: 'U / Family',
      overview: video.description,
      cast: [video.ownerName],
      posterUrl: video.thumbnailUrl || undefined,
      backdropUrl: video.thumbnailUrl || undefined,
      accentTone: 'teal',
      vimeoId: video.id,
      source: 'vimeo',
    };
    setPlayerSession({
      title: video.title,
      subtitle: `${video.durationLabel} · ${video.ownerName} · Vimeo HD`,
      overview: video.description,
      vimeoId: video.id,
      initialMode: 'vimeo',
      mediaItem: mappedMedia,
    });
  };

  const openPixabayVideoPlayer = (video: PixabayVideo) => {
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    const title = video.tags.split(',')[0]?.trim() || 'Pixabay HD Clip';
    const displayTitle = title.charAt(0).toUpperCase() + title.slice(1);
    const mappedMedia: MediaItem = {
      id: `pixabay-${video.id}`,
      title: displayTitle,
      category: 'movie',
      year: new Date().getFullYear(),
      rating: 8.5,
      duration: video.durationLabel,
      genre: `Pixabay ${video.qualityLabel} Clip`,
      language: 'Ambient / Universal',
      ageRating: 'U / Family',
      overview: `Royalty-free HD clip (${video.tags}) shared by ${video.user} on Pixabay.`,
      cast: [video.user],
      posterUrl: video.thumbnailUrl || undefined,
      backdropUrl: video.thumbnailUrl || undefined,
      accentTone: 'emerald',
      directVideoUrl: video.mp4Url,
      source: 'curated',
    };
    setPlayerSession({
      title: displayTitle,
      subtitle: `${video.durationLabel} · ${video.qualityLabel} · ${video.user} · Pixabay`,
      overview: mappedMedia.overview,
      directVideoUrl: video.mp4Url,
      initialMode: 'mp4',
      mediaItem: mappedMedia,
    });
  };

  const openWikimediaVideoPlayer = (video: WikimediaVideo) => {
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    const mappedMedia: MediaItem = {
      id: `wiki-${video.pageId}`,
      title: video.title,
      category: 'movie',
      year: new Date().getFullYear(),
      rating: 8.4,
      duration: video.durationLabel,
      genre: 'Wikimedia Public Domain',
      language: 'Universal',
      ageRating: 'U / Family',
      overview: video.description,
      cast: ['Wikimedia Commons'],
      posterUrl: video.thumbUrl || undefined,
      backdropUrl: video.thumbUrl || undefined,
      accentTone: 'teal',
      directVideoUrl: video.videoUrl,
      source: 'curated',
    };
    setPlayerSession({
      title: video.title,
      subtitle: `${video.durationLabel} · ${video.width}×${video.height} · Wikimedia Commons`,
      overview: video.description,
      directVideoUrl: video.videoUrl,
      initialMode: 'mp4',
      mediaItem: mappedMedia,
    });
  };

  const openNasaVideoPlayer = (item: NasaVideoItem, mp4Url: string) => {
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    const mappedMedia: MediaItem = {
      id: `nasa-${item.nasaId}`,
      title: item.title,
      category: 'movie',
      year: Number(item.dateCreated?.slice(0, 4)) || new Date().getFullYear(),
      rating: 9.0,
      duration: 'NASA HD',
      genre: 'Space & Science (NASA)',
      language: 'English',
      ageRating: 'U / Family',
      overview: item.description,
      cast: [item.center || 'NASA'],
      posterUrl: item.thumbnailUrl,
      backdropUrl: item.thumbnailUrl,
      accentTone: 'indigo',
      directVideoUrl: mp4Url,
      source: 'curated',
    };
    setPlayerSession({
      title: item.title,
      subtitle: `${item.center || 'NASA'}${item.dateCreated ? ` · ${item.dateCreated}` : ''} · Public Domain MP4`,
      overview: item.description,
      directVideoUrl: mp4Url,
      initialMode: 'mp4',
      mediaItem: mappedMedia,
    });
  };

  const openVaultPlayer = (entry: VaultEntry) => {
    setPlayerQuality(normalizeQualityOption(entry.quality));
    setPlayerLanguage(preferences.defaultLanguage);
    setPlayerSession({
      title: entry.title,
      subtitle: entry.subtitle,
      youtubeId: entry.youtubeId || undefined,
      directVideoUrl: entry.directVideoUrl,
      dailymotionId: entry.dailymotionId,
      vimeoId: entry.vimeoId,
      initialMode: entry.vimeoId
        ? 'vimeo'
        : entry.dailymotionId
          ? 'dailymotion'
          : entry.directVideoUrl
            ? 'mp4'
            : 'full',
    });
  };

  const openYouTubeSearchPlayer = (
    searchQuery: string,
    options?: { isMusic?: boolean; officialHindiUrdu?: boolean }
  ) => {
    const cleaned = searchQuery.trim();
    if (!cleaned) return;
    setSelectedMedia(null);
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    const musicIntent = Boolean(options?.isMusic) || isMusicSearchQuery(cleaned);
    setPlayerSession({
      title: cleaned,
      subtitle: musicIntent
        ? 'Top matching music videos & audio · Family-Safe'
        : 'Top matching Full HD / 4K uploads · Family-Safe',
      customSearchQuery: cleaned,
      isMusicSearch: musicIntent,
      initialMode: 'full',
      initialOfficialHindiUrdu: options?.officialHindiUrdu,
    });
  };

  const openTraktPlayer = (item: TraktItem) => {
    setSelectedMedia(null);
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    reportMetadataSource('Trakt');

    const trailerYtId = extractYouTubeIdFromTrailer(item.trailerUrl);

    const mappedMedia: MediaItem = {
      id: `trakt-${item.kind}-${item.id}`,
      tmdbId: item.tmdbId,
      mediaType: item.kind === 'show' ? 'tv' : 'movie',
      title: item.title,
      category: item.kind === 'show' ? 'series' : 'movie',
      year: item.year || new Date().getFullYear(),
      rating: item.rating || 7.5,
      duration: item.runtime ? `${item.runtime} min` : item.kind === 'show' ? 'Series' : 'Feature',
      genre: item.genres.slice(0, 2).join(' · ') || (item.kind === 'show' ? 'TV Show' : 'Movie'),
      language: 'Multi Language',
      ageRating: item.certification || 'PG',
      overview: item.overview,
      cast: [],
      posterUrl: item.posterUrl,
      accentTone: item.accentTone || 'crimson',
      youtubeId: trailerYtId,
      source: 'curated',
    };

    const metaParts = [
      item.kind === 'show' ? 'Trakt Trending Show' : 'Trakt Trending Movie',
      item.year ? String(item.year) : null,
      item.rating > 0 ? `★ ${item.rating.toFixed(1)}` : null,
      typeof item.watchers === 'number' && item.watchers > 0
        ? `${item.watchers.toLocaleString()} watching`
        : null,
    ].filter(Boolean);

    setPlayerSession({
      title: item.title,
      subtitle: metaParts.join(' · '),
      overview: item.overview,
      youtubeId: trailerYtId,
      mediaItem: mappedMedia,
      initialMode: 'full',
    });
  };

  const openLiveNewsPlayer = (channel: LiveNewsChannel) => {
    setSelectedMedia(null);
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    setPlayerSession({
      title: channel.name,
      subtitle: `${channel.region} · ${channel.language} · 24/7 Live News`,
      overview: channel.tagline,
      customSearchQuery: channel.youtubeQuery,
      initialMode: 'full',
    });
  };

  const openJikanPlayer = (
    anime: JikanAnime,
    mode: 'episodes' | 'trailer' | 'archive' = 'episodes'
  ) => {
    setSelectedJikanAnime(null);
    setSelectedMedia(null);
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);

    const effectiveYtKey = getEffectiveYoutubeApiKey(preferences.youtubeApiKey);
    const searchQuery =
      mode === 'trailer'
        ? `${anime.title} official trailer anime`
        : anime.type === 'Movie'
          ? `${anime.title} full movie anime cartoon`
          : `${anime.title} full episode anime cartoon`;

    const epText =
      anime.type === 'Movie'
        ? 'Movie'
        : anime.episodes
          ? `${anime.episodes} Episodes`
          : anime.type;

    const mappedMedia: MediaItem = {
      id: `jikan-${anime.malId}`,
      title: anime.title,
      category: 'cartoon',
      year: anime.year || new Date().getFullYear(),
      rating: anime.score ?? 8.0,
      duration: epText,
      genre: anime.genres.slice(0, 2).join(' · ') || 'Anime',
      language: 'Multi Language',
      ageRating: anime.ratingLabel || 'SFW / Family',
      overview: anime.synopsis,
      cast: anime.studios.length > 0 ? anime.studios : ['Jikan · SFW'],
      posterUrl: anime.largePosterUrl || anime.posterUrl,
      backdropUrl: anime.largePosterUrl || anime.posterUrl,
      accentTone: 'rose',
      youtubeId: mode === 'trailer' ? anime.trailerYoutubeId : undefined,
      source: 'curated',
    };

    setPlayerSession({
      title: anime.title,
      subtitle: `${epText}${anime.score ? ` · ★ ${anime.score.toFixed(1)}` : ''} · Jikan SFW`,
      overview: anime.synopsis,
      youtubeId: mode === 'trailer' ? anime.trailerYoutubeId : undefined,
      customSearchQuery: searchQuery,
      initialMode: mode === 'trailer' ? 'trailer' : 'full',
      mediaItem: mappedMedia,
    });

    const shouldTryArchive =
      mode === 'archive' || !effectiveYtKey.trim() || isApiCoolingDown('youtube');

    if (shouldTryArchive) {
      if (mode === 'archive') {
        showToast(`Searching Internet Archive for "${anime.title}"...`);
      }
      void (async () => {
        const archiveHits = await searchArchiveOrgSafe(anime.title, 'cartoon', undefined, {
          expectedYear: anime.year || undefined,
          expectedTitle: anime.title,
        });
        const firstHit = archiveHits[0];
        if (!firstHit) {
          if (mode === 'archive') {
            showToast('No direct Archive MP4 found — streaming via video player fallback.');
          }
          return;
        }
        const mp4Url = await resolveArchiveMp4Url(firstHit.identifier);
        if (!mp4Url) return;
        setPlayerSession((prev) => {
          if (!prev || prev.mediaItem?.id !== mappedMedia.id) return prev;
          return {
            ...prev,
            subtitle: `${epText} · Internet Archive MP4`,
            directVideoUrl: mp4Url,
            archiveIdentifier: firstHit.identifier,
            initialMode: 'mp4',
            mediaItem: {
              ...mappedMedia,
              directVideoUrl: mp4Url,
              archiveIdentifier: firstHit.identifier,
              source: 'archive',
            },
          };
        });
      })();
    }
  };

  const openCategoryYouTubePlayer = (
    video: YouTubeLongVideo,
    allMatches: YouTubeLongVideo[],
    categoryQuery: string,
    isMusic: boolean
  ) => {
    setSelectedMedia(null);
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    reportMetadataSource('YouTube Catalog');
    reportStreamSource('YouTube');
    const meta = [video.durationLabel, video.viewCountLabel, video.channelTitle]
      .filter(Boolean)
      .join(' · ');
    setPlayerSession({
      title: video.title,
      subtitle: meta || video.channelTitle,
      youtubeId: video.videoId,
      customSearchQuery: categoryQuery,
      isMusicSearch: isMusic,
      initialMode: 'full',
      initialYtMatches: allMatches,
    });
  };

  const openDailymotionSearchPlayer = (searchQuery: string) => {
    const cleaned = searchQuery.trim();
    if (!cleaned) return;
    setSelectedMedia(null);
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    const musicIntent = isMusicSearchQuery(cleaned);
    setPlayerSession({
      title: cleaned,
      subtitle: 'Exact title match · Dailymotion family-safe stream',
      customSearchQuery: cleaned,
      isMusicSearch: musicIntent,
      initialMode: 'dailymotion',
    });
  };

  const openCustomStreamPlayer = () => {
    setPlayerQuality(preferences.defaultQuality);
    setPlayerLanguage(preferences.defaultLanguage);
    setPlayerSession({
      title: 'Custom Stream / M3U Player',
      subtitle: 'Paste .m3u8, .m3u playlist, .mp4 or YouTube URL',
      isCustomStream: true,
    });
  };

  const handleSeeAllCategory = (cat: MediaCategory) => {
    setExploreCategory(cat);
    setActiveTab('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTab = (tab: AppTab) => {
    if (tab === 'home') {
      setGlobalCategory('all');
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activePlayerEntryId =
    playerSession?.mediaItem?.id ?? playerSession?.musicTrack?.id ?? '';

  const isOwnerAccount = Boolean(currentUser && isOwnerEmail(currentUser.contact));
  const isSettingsAdmin = isOwnerAccount || adminUnlocked;

  const handleVersionSecretTrigger = () => {
    if (isSettingsAdmin) {
      showToast('Developer Admin panel is already unlocked');
      return;
    }
    setAdminUnlockOpen(true);
  };

  const handleSecretOwnerTrigger = () => {
    if (isOwnerAccount) {
      setOwnerDashboardOpen(true);
      return;
    }
    setOwnerPinOpen(true);
  };

  const handleLogout = () => {
    try {
      window.sessionStorage.removeItem('sj_admin_unlocked');
    } catch {
      // ignore storage errors
    }
    logoutUser();
    setPlayerSession(null);
    setSelectedMedia(null);
    setProfileOpen(false);
    setOwnerPinOpen(false);
    setAdminUnlockOpen(false);
    setAdminUnlocked(false);
    setOwnerDashboardOpen(false);
    setActiveTab('home');
    setCurrentUser(null);
  };

  if (!currentUser) {
    return (
      <>
        <AuthGate
          onAuthenticated={(user) => {
            setCurrentUser(user);
            showToast(
              user.isGuest
                ? 'Signed in as Guest / Demo Viewer'
                : `Welcome to SJ Movie Box, ${user.name.split(' ')[0]}!`
            );
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <Header
        activeTab={activeTab}
        catalog={catalog}
        tmdbApiKey={preferences.tmdbApiKey}
        omdbApiKey={getEffectiveOmdbApiKey(preferences.omdbApiKey)}
        traktClientId={getEffectiveTraktClientId(preferences.traktClientId)}
        watchmodeApiKey={getEffectiveWatchmodeApiKey(preferences.watchmodeApiKey)}
        youtubeApiKey={getEffectiveYoutubeApiKey(preferences.youtubeApiKey)}
        jamendoClientId={getEffectiveJamendoClientId(preferences.jamendoClientId)}
        pixabayApiKey={getEffectivePixabayApiKey(preferences.pixabayApiKey)}
        freesoundApiKey={getEffectiveFreesoundApiKey(preferences.freesoundApiKey)}
        user={currentUser}
        searchInputRef={searchInputRef}
        onSelectTab={handleSelectTab}
        onOpenCustomStream={openCustomStreamPlayer}
        onSelectMedia={(item) => setSelectedMedia(item)}
        onPlayMedia={(item) => openMediaPlayer(item)}
        onPlayTrack={openTrackPlayer}
        onPlayAudiusTrack={handlePlayAudiusTrack}
        onPlayArchive={openArchivePlayer}
        onPlayYouTubeSearch={openYouTubeSearchPlayer}
        onPlayYouTubeVideo={openCategoryYouTubePlayer}
        onPlayDailymotionSearch={openDailymotionSearchPlayer}
        onSelectTvmazeShow={(show) => setSelectedTvmazeShow(show)}
        onSelectJikanAnime={(anime) => setSelectedJikanAnime(anime)}
        onPlayNasaVideo={openNasaVideoPlayer}
        onOpenGlobalCategory={(category) => {
          setActiveTab('home');
          setGlobalCategory(category);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenProfile={() => setProfileOpen(true)}
        onSecretOwnerTrigger={handleSecretOwnerTrigger}
        onLogout={handleLogout}
      />

      <main className="min-h-[calc(100vh-140px)]">
        {activeTab === 'home' ? (
          <div className="pb-6">
            <GlobalCategoryTabs
              activeCategory={globalCategory}
              onSelectCategory={(id) => {
                setGlobalCategory(id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />

            {globalCategory === 'archive_vault' ? (
              <div className="mx-auto max-w-[1440px] py-8">
                <FreeArchiveSection
                  onPlayArchiveItem={openArchivePlayer}
                  onNotify={showToast}
                />
              </div>
            ) : globalCategory === 'audiobooks' ? (
              <div className="mx-auto max-w-[1440px] py-8">
                <LibriVoxSection
                  onPlayAudioTrack={handlePlayAudiusTrack}
                  onNotify={showToast}
                />
              </div>
            ) : globalCategory === 'free_books' ? (
              <GutendexBooksSection onNotify={showToast} />
            ) : globalCategory === 'space_science' ? (
              <NasaSpaceSection
                onPlayVideo={openNasaVideoPlayer}
                onNotify={showToast}
              />
            ) : globalCategory === 'hd_clips' ? (
              <div className="mx-auto max-w-[1440px] space-y-12 py-8">
                <WikimediaSection
                  onPlayVideo={openWikimediaVideoPlayer}
                  onNotify={showToast}
                />
                <PixabaySection
                  apiKey={getEffectivePixabayApiKey(preferences.pixabayApiKey)}
                  onPlayVideo={openPixabayVideoPlayer}
                  onOpenSettings={() => handleSelectTab('settings')}
                  onNotify={showToast}
                />
              </div>
            ) : globalCategory === 'sound_effects' ? (
              <div className="mx-auto max-w-[1440px] py-8">
                <FreesoundSection
                  apiKey={getEffectiveFreesoundApiKey(preferences.freesoundApiKey)}
                  activeTrackId={activeAudiusTrack?.id}
                  isPlaying={audiusIsPlaying}
                  onPlayAudioTrack={handlePlayAudiusTrack}
                  onOpenSettings={() => handleSelectTab('settings')}
                  onNotify={showToast}
                />
              </div>
            ) : globalCategory === 'trakt_trending' ? (
              <div className="mx-auto max-w-[1440px] space-y-10 py-6">
                <TraktTrendingSection
                  defaultTab="movies"
                  traktClientId={getEffectiveTraktClientId(preferences.traktClientId)}
                  watchmodeApiKey={getEffectiveWatchmodeApiKey(preferences.watchmodeApiKey)}
                  tmdbApiKey={getEffectiveTmdbApiKey(preferences.tmdbApiKey)}
                  onPlayItem={openTraktPlayer}
                  onNotify={showToast}
                />
                {!getEffectiveTraktClientId(preferences.traktClientId) ? (
                  <div className="mx-4 rounded-2xl border border-white/10 bg-[#121216] p-6 text-center sm:mx-6 lg:mx-10">
                    <h2 className="font-display text-lg font-bold text-white">
                      Trakt.tv Live Trending
                    </h2>
                    <p className="mx-auto mt-1 max-w-lg text-xs text-zinc-400 sm:text-sm">
                      Live Trakt trending rankings and ratings will appear automatically once{' '}
                      <code className="font-mono text-zinc-200">VITE_TRAKT_CLIENT_ID</code> is configured. Enjoy the full catalog below in the meantime!
                    </p>
                  </div>
                ) : null}
                <GlobalCategoryFeed
                  category={
                    GLOBAL_CATEGORY_TABS.find((t) => t.id === 'movies') ??
                    GLOBAL_CATEGORY_TABS[1]
                  }
                  youtubeApiKey={getEffectiveYoutubeApiKey(preferences.youtubeApiKey)}
                  onPlayYouTubeVideo={openCategoryYouTubePlayer}
                  onPlayDailymotionVideo={openDailymotionPlayer}
                  onOpenSearchPlayer={(q, isMusic) =>
                    openYouTubeSearchPlayer(q, { isMusic })
                  }
                  onPlayArchiveItem={openArchivePlayer}
                  onPlayAudiusTrack={handlePlayAudiusTrack}
                />
              </div>
            ) : globalCategory === 'tv_shows' ? (
              <div className="mx-auto max-w-[1440px] space-y-10 py-6">
                <TraktTrendingSection
                  defaultTab="shows"
                  traktClientId={getEffectiveTraktClientId(preferences.traktClientId)}
                  watchmodeApiKey={getEffectiveWatchmodeApiKey(preferences.watchmodeApiKey)}
                  tmdbApiKey={getEffectiveTmdbApiKey(preferences.tmdbApiKey)}
                  onPlayItem={openTraktPlayer}
                  onNotify={showToast}
                />
                <TVmazeSection
                  onSelectShow={(show) => setSelectedTvmazeShow(show)}
                  onPlayShowYouTube={(q) => openYouTubeSearchPlayer(q)}
                  onNotify={showToast}
                />
                <GlobalCategoryFeed
                  category={
                    GLOBAL_CATEGORY_TABS.find((t) => t.id === 'tv_shows') ??
                    GLOBAL_CATEGORY_TABS[1]
                  }
                  youtubeApiKey={getEffectiveYoutubeApiKey(preferences.youtubeApiKey)}
                  onPlayYouTubeVideo={openCategoryYouTubePlayer}
                  onPlayDailymotionVideo={openDailymotionPlayer}
                  onOpenSearchPlayer={(q, isMusic) =>
                    openYouTubeSearchPlayer(q, { isMusic })
                  }
                  onPlayArchiveItem={openArchivePlayer}
                  onPlayAudiusTrack={handlePlayAudiusTrack}
                />
              </div>
            ) : globalCategory === 'music' ? (
              <div className="mx-auto max-w-[1440px] space-y-10 py-6">
                <AudiusMusicSection
                  activeTrackId={activeAudiusTrack?.id}
                  isPlaying={audiusIsPlaying}
                  onPlayTrack={handlePlayAudiusTrack}
                  onNotify={showToast}
                />
                <JamendoMusicSection
                  clientId={getEffectiveJamendoClientId(preferences.jamendoClientId)}
                  onNotify={showToast}
                />
                <GlobalCategoryFeed
                  category={
                    GLOBAL_CATEGORY_TABS.find((t) => t.id === 'music') ??
                    GLOBAL_CATEGORY_TABS[1]
                  }
                  youtubeApiKey={getEffectiveYoutubeApiKey(preferences.youtubeApiKey)}
                  onPlayYouTubeVideo={openCategoryYouTubePlayer}
                  onPlayDailymotionVideo={openDailymotionPlayer}
                  onOpenSearchPlayer={(q, isMusic) =>
                    openYouTubeSearchPlayer(q, { isMusic })
                  }
                  onPlayArchiveItem={openArchivePlayer}
                  onPlayAudiusTrack={handlePlayAudiusTrack}
                />
              </div>
            ) : globalCategory === 'movies' ? (
              <div className="mx-auto max-w-[1440px] space-y-10 py-6">
                <TraktTrendingSection
                  defaultTab="movies"
                  traktClientId={getEffectiveTraktClientId(preferences.traktClientId)}
                  watchmodeApiKey={getEffectiveWatchmodeApiKey(preferences.watchmodeApiKey)}
                  tmdbApiKey={getEffectiveTmdbApiKey(preferences.tmdbApiKey)}
                  onPlayItem={openTraktPlayer}
                  onNotify={showToast}
                />
                <GlobalCategoryFeed
                  category={
                    GLOBAL_CATEGORY_TABS.find((t) => t.id === 'movies') ??
                    GLOBAL_CATEGORY_TABS[1]
                  }
                  youtubeApiKey={getEffectiveYoutubeApiKey(preferences.youtubeApiKey)}
                  onPlayYouTubeVideo={openCategoryYouTubePlayer}
                  onPlayDailymotionVideo={openDailymotionPlayer}
                  onOpenSearchPlayer={(q, isMusic) =>
                    openYouTubeSearchPlayer(q, { isMusic })
                  }
                  onPlayArchiveItem={openArchivePlayer}
                  onPlayAudiusTrack={handlePlayAudiusTrack}
                />
                <VimeoSection
                  vimeoToken={getEffectiveVimeoToken(preferences.vimeoToken)}
                  onPlayVideo={openVimeoPlayer}
                  onOpenSettings={() => handleSelectTab('settings')}
                  onNotify={showToast}
                />
              </div>
            ) : globalCategory === 'cartoons' ? (
              <div className="mx-auto max-w-[1440px] space-y-10 py-6">
                <JikanAnimeSection
                  defaultPreset="kids"
                  sectionTitle="Cartoons, Kids & Family Anime (Jikan SFW)"
                  sectionSubtitle="Keyless SFW cartoons, family animated movies & series with ratings, episode counts, and synopses. Click any card to stream inside SJ Movie Box via YouTube or Internet Archive."
                  onPlayAnime={(anime, mode) => openJikanPlayer(anime, mode)}
                  onSelectDetails={(anime) => setSelectedJikanAnime(anime)}
                  onNotify={showToast}
                />
                <GlobalCategoryFeed
                  category={
                    GLOBAL_CATEGORY_TABS.find((t) => t.id === 'cartoons') ??
                    GLOBAL_CATEGORY_TABS[1]
                  }
                  youtubeApiKey={getEffectiveYoutubeApiKey(preferences.youtubeApiKey)}
                  onPlayYouTubeVideo={openCategoryYouTubePlayer}
                  onPlayDailymotionVideo={openDailymotionPlayer}
                  onOpenSearchPlayer={(q, isMusic) =>
                    openYouTubeSearchPlayer(q, { isMusic })
                  }
                  onPlayArchiveItem={openArchivePlayer}
                  onPlayAudiusTrack={handlePlayAudiusTrack}
                />
              </div>
            ) : globalCategory === 'anime' ? (
              <div className="mx-auto max-w-[1440px] space-y-10 py-6">
                <JikanAnimeSection
                  defaultPreset="top"
                  sectionTitle="Top & Popular Anime (Jikan SFW)"
                  sectionSubtitle="Explore top-rated, currently airing, and classic family-safe anime from Jikan (MyAnimeList). Click any card to play trailers or episodes directly inside SJ Movie Box."
                  onPlayAnime={(anime, mode) => openJikanPlayer(anime, mode)}
                  onSelectDetails={(anime) => setSelectedJikanAnime(anime)}
                  onNotify={showToast}
                />
                <GlobalCategoryFeed
                  category={
                    GLOBAL_CATEGORY_TABS.find((t) => t.id === 'anime') ??
                    GLOBAL_CATEGORY_TABS[1]
                  }
                  youtubeApiKey={getEffectiveYoutubeApiKey(preferences.youtubeApiKey)}
                  onPlayYouTubeVideo={openCategoryYouTubePlayer}
                  onPlayDailymotionVideo={openDailymotionPlayer}
                  onOpenSearchPlayer={(q, isMusic) =>
                    openYouTubeSearchPlayer(q, { isMusic })
                  }
                  onPlayArchiveItem={openArchivePlayer}
                  onPlayAudiusTrack={handlePlayAudiusTrack}
                />
              </div>
            ) : globalCategory === 'quran_tilawat' ? (
              <QuranTilawatSection
                activeTrackId={activeAudiusTrack?.id}
                isPlaying={audiusIsPlaying}
                onPlayAudioTrack={handlePlayAudiusTrack}
                onNotify={showToast}
              />
            ) : globalCategory === 'live_news' ? (
              <LiveNewsSection
                onPlayChannel={openLiveNewsPlayer}
                onNotify={showToast}
              />
            ) : globalCategory === 'live_radio' ? (
              <LiveRadioSection
                activeTrackId={activeAudiusTrack?.id}
                isPlaying={audiusIsPlaying}
                onPlayAudioTrack={handlePlayAudiusTrack}
                onNotify={showToast}
              />
            ) : globalCategory !== 'all' ? (
              <GlobalCategoryFeed
                category={
                  GLOBAL_CATEGORY_TABS.find((t) => t.id === globalCategory) ??
                  GLOBAL_CATEGORY_TABS[1]
                }
                youtubeApiKey={getEffectiveYoutubeApiKey(preferences.youtubeApiKey)}
                onPlayYouTubeVideo={openCategoryYouTubePlayer}
                onPlayDailymotionVideo={openDailymotionPlayer}
                onOpenSearchPlayer={(q, isMusic) =>
                  openYouTubeSearchPlayer(q, { isMusic })
                }
                onPlayArchiveItem={openArchivePlayer}
                onPlayAudiusTrack={handlePlayAudiusTrack}
              />
            ) : (
              <div className="space-y-10 sm:space-y-12">
                <HeroBanner
                  item={featuredItem}
                  savedIds={savedIds}
                  isSaved={savedIds.has(featuredItem.id)}
                  onPlay={(item) => openMediaPlayer(item)}
                  onToggleSave={toggleSaveMedia}
                  onOpenDetails={(item) => setSelectedMedia(item)}
                  onPlaySearch={openYouTubeSearchPlayer}
                />

                <div className="mx-auto max-w-[1440px] space-y-10 sm:space-y-12">
              <MediaRow
                title="Watch Full Movies Free (2+ Hours)"
                subtitle="Official full-length uploads from Goldmines, Shemaroo, Rajshri & Blender Open Cinema — click to play immediately"
                items={FULL_MOVIES_YOUTUBE}
                savedIds={savedIds}
                onSelect={(item) => openMediaPlayer(item)}
                onPlay={(item) => openMediaPlayer(item)}
                onToggleSave={toggleSaveMedia}
                onSeeAll={() => handleSeeAllCategory('bollywood')}
              />

              <MediaRow
                title="Full Pakistani & Turkish Dramas"
                subtitle="Real 40+ minute Episode 1 uploads from ARY Digital, HUM TV & Urdu-dubbed Turkish epics"
                items={FULL_DRAMAS_YOUTUBE}
                savedIds={savedIds}
                onSelect={(item) => openMediaPlayer(item)}
                onPlay={(item) => openMediaPlayer(item)}
                onToggleSave={toggleSaveMedia}
                onSeeAll={() => handleSeeAllCategory('pak_drama')}
              />

              <MediaRow
                title="4K Ultra HD & Full HD Movies (2160p / 1080p)"
                subtitle="Curated 4K 60fps open cinema and Full HD 1080p family-safe full-length movies"
                items={ULTRA_HD_MOVIES}
                savedIds={savedIds}
                onSelect={(item) => openMediaPlayer(item)}
                onPlay={(item) => openMediaPlayer(item)}
                onToggleSave={toggleSaveMedia}
                onSeeAll={() => handleSeeAllCategory('movie')}
              />

              {trendingRow.length > 0 ? (
                <MediaRow
                  title="Trending Now"
                  subtitle="Popular movies and shows worldwide via TMDB (family-safe filtered)"
                  items={trendingRow}
                  savedIds={savedIds}
                  onSelect={setSelectedMedia}
                  onPlay={(item) => openMediaPlayer(item)}
                  onToggleSave={toggleSaveMedia}
                  onSeeAll={() => handleSeeAllCategory('movie')}
                />
              ) : null}

              <MediaRow
                title="Hollywood Movies"
                subtitle="Latest family-safe blockbusters and global hits"
                items={hollywoodRow}
                savedIds={savedIds}
                onSelect={setSelectedMedia}
                onPlay={(item) => openMediaPlayer(item)}
                onToggleSave={toggleSaveMedia}
                onSeeAll={() => handleSeeAllCategory('movie')}
              />

              <MediaRow
                title="Bollywood Movies"
                subtitle="Trending Hindi cinema with real posters and trailers"
                items={bollywoodRow}
                savedIds={savedIds}
                onSelect={setSelectedMedia}
                onPlay={(item) => openMediaPlayer(item)}
                onToggleSave={toggleSaveMedia}
                onSeeAll={() => handleSeeAllCategory('bollywood')}
              />

              <MediaRow
                title="Punjabi Cinema"
                subtitle="Popular Punjabi films and family comedies"
                items={punjabiRow}
                savedIds={savedIds}
                onSelect={setSelectedMedia}
                onPlay={(item) => openMediaPlayer(item)}
                onToggleSave={toggleSaveMedia}
                onSeeAll={() => handleSeeAllCategory('punjabi')}
              />

              <MediaRow
                title="South Indian Movies"
                subtitle="Tamil, Telugu, Malayalam, and Kannada hits"
                items={southIndianRow}
                savedIds={savedIds}
                onSelect={setSelectedMedia}
                onPlay={(item) => openMediaPlayer(item)}
                onToggleSave={toggleSaveMedia}
                onSeeAll={() => handleSeeAllCategory('south_indian')}
              />

              <MediaRow
                title="Pakistani Dramas"
                subtitle="Popular Urdu & Punjabi television serials"
                items={pakRow}
                savedIds={savedIds}
                onSelect={setSelectedMedia}
                onPlay={(item) => openMediaPlayer(item)}
                onToggleSave={toggleSaveMedia}
                onSeeAll={() => handleSeeAllCategory('pak_drama')}
              />

              <MediaRow
                title="Turkish Dramas"
                subtitle="Historical epics and acclaimed Anatolian series"
                items={turkishRow}
                savedIds={savedIds}
                onSelect={setSelectedMedia}
                onPlay={(item) => openMediaPlayer(item)}
                onToggleSave={toggleSaveMedia}
                onSeeAll={() => handleSeeAllCategory('turkish_drama')}
              />

              <MediaRow
                title="Web Series & Documentaries"
                subtitle="Curated multi-episode adventures and trending shows"
                items={seriesRow}
                savedIds={savedIds}
                onSelect={setSelectedMedia}
                onPlay={(item) => openMediaPlayer(item)}
                onToggleSave={toggleSaveMedia}
                onSeeAll={() => handleSeeAllCategory('series')}
              />

              <MediaRow
                title="Cartoons & Family Animation"
                subtitle="Safe animated worlds crafted for kids and family movie night"
                items={cartoonsRow}
                savedIds={savedIds}
                onSelect={setSelectedMedia}
                onPlay={(item) => openMediaPlayer(item)}
                onToggleSave={toggleSaveMedia}
                onSeeAll={() => handleSeeAllCategory('cartoon')}
              />

              {/* Dedicated TV Shows & Dramas section via free TVmaze Public API (no key required) */}
              <TVmazeSection
                onSelectShow={(show) => setSelectedTvmazeShow(show)}
                onPlayShowYouTube={(q) => openYouTubeSearchPlayer(q)}
                onNotify={showToast}
              />

              {/* Dedicated Dailymotion Full Dramas & Movies section (keyless public API, 20+ min) */}
              <DailymotionSection
                onPlayVideo={openDailymotionPlayer}
                onNotify={showToast}
              />

              {/* Dedicated Archive Full Movies & Cartoons (MP4) section via Internet Archive */}
              <FreeArchiveSection
                onPlayArchiveItem={openArchivePlayer}
                onNotify={showToast}
              />

              {/* Optional Vimeo HD Films & Docs section (Bearer token, safe content rating) */}
              <VimeoSection
                vimeoToken={getEffectiveVimeoToken(preferences.vimeoToken)}
                onPlayVideo={openVimeoPlayer}
                onOpenSettings={() => handleSelectTab('settings')}
                onNotify={showToast}
              />

              {/* Dedicated Wikimedia Commons Public-Domain HD Videos & Historical Clips */}
              <WikimediaSection
                onPlayVideo={openWikimediaVideoPlayer}
                onNotify={showToast}
              />

              {/* Optional Pixabay Free HD Video Clips & 4K Wallpapers section */}
              <PixabaySection
                apiKey={getEffectivePixabayApiKey(preferences.pixabayApiKey)}
                onPlayVideo={openPixabayVideoPlayer}
                onOpenSettings={() => handleSelectTab('settings')}
                onNotify={showToast}
              />

              {/* Dedicated Free Audiobooks & Stories section via LibriVox (zero API key) */}
              <LibriVoxSection
                onPlayAudioTrack={handlePlayAudiusTrack}
                onNotify={showToast}
              />

              {/* Dedicated Music & Audio Songs section via free Audius Public REST API (zero API key) */}
              <AudiusMusicSection
                activeTrackId={activeAudiusTrack?.id}
                isPlaying={audiusIsPlaying}
                onPlayTrack={handlePlayAudiusTrack}
                onNotify={showToast}
                compactHome
              />

              {/* Optional Freesound Sound Effects & Audio Clips section */}
              <FreesoundSection
                apiKey={getEffectiveFreesoundApiKey(preferences.freesoundApiKey)}
                activeTrackId={activeAudiusTrack?.id}
                isPlaying={audiusIsPlaying}
                onPlayAudioTrack={handlePlayAudiusTrack}
                onOpenSettings={() => handleSelectTab('settings')}
                onNotify={showToast}
              />

              {/* Dedicated Full MP3 Songs & Music section via Jamendo Music API */}
              <JamendoMusicSection
                clientId={getEffectiveJamendoClientId(preferences.jamendoClientId)}
                onNotify={showToast}
                compactHome
              />

              {/* Quick Songs & Quran Recitations preview row */}
              <section className="space-y-4 px-4 sm:px-6 lg:px-10">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold tracking-tight text-white sm:text-xl">
                      Songs, Music &amp; Quran Recitations
                    </h2>
                    <p className="mt-0.5 text-xs text-zinc-400 sm:text-sm">
                      Punjabi, Hindi, Urdu, English videos and serene full Surahs
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('music')}
                    className="shrink-0 cursor-pointer whitespace-nowrap text-xs font-medium text-zinc-400 transition-colors hover:text-white sm:text-sm"
                  >
                    Open Music
                  </button>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  {CURATED_MUSIC.slice(0, 4).map((track) => (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => openTrackPlayer(track)}
                      className="group flex cursor-pointer items-center gap-3.5 rounded-xl border border-white/10 bg-[#121216] p-3 text-left transition-colors hover:border-white/20 hover:bg-[#18181d]"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#e50914] text-white transition-transform duration-200 group-hover:scale-105">
                        <Play className="h-4 w-4 translate-x-0.5 fill-current" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">
                          {track.title}
                        </p>
                        <p className="truncate text-xs text-zinc-400">
                          {track.category} · {track.duration}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </div>
              </div>
            )}
          </div>
        ) : null}

        {activeTab === 'explore' ? (
          <ExploreView
            catalog={catalog}
            tmdbApiKey={preferences.tmdbApiKey}
            omdbApiKey={getEffectiveOmdbApiKey(preferences.omdbApiKey)}
            traktClientId={getEffectiveTraktClientId(preferences.traktClientId)}
            savedIds={savedIds}
            initialCategory={exploreCategory}
            onSelect={setSelectedMedia}
            onPlay={(item) => openMediaPlayer(item)}
            onPlayYouTubeSearch={openYouTubeSearchPlayer}
            onSelectTvmazeShow={(show) => setSelectedTvmazeShow(show)}
          />
        ) : null}

        {activeTab === 'music' ? (
          <MusicView
            jamendoClientId={getEffectiveJamendoClientId(preferences.jamendoClientId)}
            freesoundApiKey={getEffectiveFreesoundApiKey(preferences.freesoundApiKey)}
            savedIds={savedIds}
            downloadedIds={downloadedIds}
            activeAudiusTrackId={activeAudiusTrack?.id}
            isAudiusPlaying={audiusIsPlaying}
            onPlayAudiusTrack={handlePlayAudiusTrack}
            onPlayTrack={openTrackPlayer}
            onPlayYouTubeSearch={(q) => openYouTubeSearchPlayer(q, { isMusic: true })}
            onToggleSaveTrack={toggleSaveTrack}
            onDownloadTrack={(track) => enqueueDownload(trackToVault(track))}
            onRequestFallbackDownload={(target) => setDownloadModalTarget(target)}
            onOpenSettings={() => setActiveTab('settings')}
            onNotify={showToast}
          />
        ) : null}

        {activeTab === 'vault' ? (
          <VaultView
            watchlist={watchlist}
            downloads={downloads}
            onPlayEntry={openVaultPlayer}
            onRemoveWatchlist={(id) =>
              setWatchlist((prev) => prev.filter((w) => w.id !== id))
            }
            onRemoveDownload={(id) =>
              setDownloads((prev) => prev.filter((d) => d.id !== id))
            }
            onMoveToDownloads={(entry) => enqueueDownload(entry)}
            onClearAllDownloads={() => {
              setDownloads([]);
              showToast('Offline Vault cleared');
            }}
            onExplore={() => handleSelectTab('explore')}
          />
        ) : null}

        {activeTab === 'settings' ? (
          <SettingsView
            preferences={preferences}
            tmdbStatus={tmdbStatus}
            liveCount={tmdbItems.length}
            isAdmin={isSettingsAdmin}
            isOwnerAccount={isOwnerAccount}
            isUnlockedByCode={adminUnlocked}
            onUpdatePreferences={(next) => {
              setPreferences(next);
              setPlayerQuality(next.defaultQuality);
              setPlayerLanguage(next.defaultLanguage);
            }}
            onRefreshCatalog={() => void loadTmdbCatalog(preferences.tmdbApiKey, undefined, true)}
            onOpenCustomStream={openCustomStreamPlayer}
            onVersionSecretTrigger={handleVersionSecretTrigger}
            onLockAdmin={() => {
              try {
                window.sessionStorage.removeItem('sj_admin_unlocked');
              } catch {
                // ignore storage errors
              }
              setAdminUnlocked(false);
              showToast('Developer Admin panel locked');
            }}
            onOpenOwnerDashboard={() => setOwnerDashboardOpen(true)}
          />
        ) : null}
      </main>

      <Footer
        onSelectTab={handleSelectTab}
        onOpenCustomStream={openCustomStreamPlayer}
        onVersionSecretTrigger={handleVersionSecretTrigger}
      />

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        vaultCount={downloads.length + watchlist.length}
      />

      {/* Media Detail Sheet */}
      {selectedMedia ? (
        <MediaDetailModal
          item={selectedMedia}
          tmdbApiKey={preferences.tmdbApiKey}
          omdbApiKey={getEffectiveOmdbApiKey(preferences.omdbApiKey)}
          youtubeApiKey={getEffectiveYoutubeApiKey(preferences.youtubeApiKey)}
          vimeoToken={getEffectiveVimeoToken(preferences.vimeoToken)}
          isSaved={savedIds.has(selectedMedia.id)}
          isDownloaded={downloadedIds.has(selectedMedia.id)}
          onPlay={(item, ytId, mode) => openMediaPlayer(item, ytId, mode)}
          onToggleSave={toggleSaveMedia}
          onSaveOffline={(item) => enqueueDownload(mediaToVault(item))}
          onDirectDownload={async (item, overrideYoutubeId) => {
            if (item.directVideoUrl && item.directVideoUrl.toLowerCase().includes('.mp4')) {
              await triggerNativeBrowserDownload(
                item.directVideoUrl,
                sanitizeDownloadFilename(item.title, 'mp4'),
                showToast
              );
              return;
            }
            showToast('Searching Archive.org for direct MP4 download...');
            const match = await findArchiveDirectMp4ForTitle(item.title);
            if (match) {
              enqueueDownload(mediaToVault(item));
              await triggerNativeBrowserDownload(match.url, match.filename, showToast);
              return;
            }
            setDownloadModalTarget({
              title: item.title,
              youtubeId: overrideYoutubeId || item.youtubeId,
            });
          }}
          onPlaySimilar={(q) => {
            setSelectedMedia(null);
            openYouTubeSearchPlayer(q);
          }}
          onClose={() => setSelectedMedia(null)}
        />
      ) : null}

      {/* TVmaze Show Details & Seasons/Episodes Modal */}
      {selectedTvmazeShow ? (
        <TVmazeShowModal
          show={selectedTvmazeShow}
          onPlayYouTubeSearch={(q) => {
            setSelectedTvmazeShow(null);
            openYouTubeSearchPlayer(q);
          }}
          onClose={() => setSelectedTvmazeShow(null)}
        />
      ) : null}

      {/* Jikan Anime & Cartoon Synopsis Modal */}
      {selectedJikanAnime ? (
        <JikanAnimeModal
          anime={selectedJikanAnime}
          onPlayEpisodes={(anime) => openJikanPlayer(anime, 'episodes')}
          onPlayTrailer={(anime) => openJikanPlayer(anime, 'trailer')}
          onPlayArchive={(anime) => openJikanPlayer(anime, 'archive')}
          onClose={() => setSelectedJikanAnime(null)}
        />
      ) : null}

      {/* Full-Screen Landscape Player */}
      {playerSession ? (
        <VideoPlayerModal
          session={playerSession}
          youtubeApiKey={getEffectiveYoutubeApiKey(preferences.youtubeApiKey)}
          vimeoToken={getEffectiveVimeoToken(preferences.vimeoToken)}
          jamendoClientId={getEffectiveJamendoClientId(preferences.jamendoClientId)}
          tmdbApiKey={getEffectiveTmdbApiKey(preferences.tmdbApiKey)}
          omdbApiKey={getEffectiveOmdbApiKey(preferences.omdbApiKey)}
          traktClientId={getEffectiveTraktClientId(preferences.traktClientId)}
          watchmodeApiKey={getEffectiveWatchmodeApiKey(preferences.watchmodeApiKey)}
          sjDownloaderUrl={preferences.sjDownloaderUrl}
          quality={playerQuality}
          languageCode={playerLanguage}
          isSaved={Boolean(activePlayerEntryId && savedIds.has(activePlayerEntryId))}
          isDownloaded={Boolean(
            activePlayerEntryId && downloadedIds.has(activePlayerEntryId)
          )}
          onChangeQuality={(q) => setPlayerQuality(q)}
          onChangeLanguage={(code) => setPlayerLanguage(code)}
          onToggleSave={() => {
            if (playerSession.mediaItem) toggleSaveMedia(playerSession.mediaItem);
            else if (playerSession.musicTrack) toggleSaveTrack(playerSession.musicTrack);
          }}
          onSaveOffline={() => {
            if (playerSession.mediaItem) enqueueDownload(mediaToVault(playerSession.mediaItem));
            else if (playerSession.musicTrack)
              enqueueDownload(trackToVault(playerSession.musicTrack));
          }}
          onSelectRelatedMedia={(item) => {
            setPlayerSession(null);
            window.setTimeout(() => openMediaPlayer(item), 0);
          }}
          onNotify={showToast}
          onClose={() => setPlayerSession(null)}
        />
      ) : null}

      {profileOpen ? (
        <UserProfileModal
          user={currentUser}
          watchlistCount={watchlist.length}
          downloadsCount={downloads.length}
          onOpenVault={() => handleSelectTab('vault')}
          onOpenOwnerDashboard={() => setOwnerDashboardOpen(true)}
          onLogout={handleLogout}
          onClose={() => setProfileOpen(false)}
        />
      ) : null}

      {ownerPinOpen ? (
        <OwnerPinModal
          onUnlocked={() => {
            setOwnerPinOpen(false);
            setOwnerDashboardOpen(true);
          }}
          onClose={() => setOwnerPinOpen(false)}
        />
      ) : null}

      {adminUnlockOpen ? (
        <OwnerPinModal
          title="Admin Unlock"
          subtitle="Enter admin code to reveal developer settings"
          placeholder="Admin unlock code"
          submitLabel="Unlock Admin Panel"
          onUnlocked={() => {
            try {
              window.sessionStorage.setItem('sj_admin_unlocked', '1');
            } catch {
              // ignore storage errors
            }
            setAdminUnlockOpen(false);
            setAdminUnlocked(true);
            setActiveTab('settings');
            showToast('Developer Admin panel unlocked');
          }}
          onClose={() => setAdminUnlockOpen(false)}
        />
      ) : null}

      {ownerDashboardOpen ? (
        <OwnerAdminDashboardModal
          onClose={() => setOwnerDashboardOpen(false)}
          onNotify={showToast}
        />
      ) : null}

      {downloadModalTarget ? (
        <DownloadModal
          target={downloadModalTarget}
          sjDownloaderUrl={preferences.sjDownloaderUrl}
          onClose={() => setDownloadModalTarget(null)}
        />
      ) : null}

      {activeAudiusTrack ? (
        <AudiusPlayerBar
          track={activeAudiusTrack}
          isPlaying={audiusIsPlaying}
          canSkip={audiusQueue.length > 1}
          onTogglePlay={() => setAudiusIsPlaying((p) => !p)}
          onNext={() => handleAudiusSkip('next')}
          onPrev={() => handleAudiusSkip('prev')}
          onClose={() => {
            setAudiusIsPlaying(false);
            setActiveAudiusTrack(null);
          }}
          onNotify={showToast}
        />
      ) : null}

      <PlayerPrewarmHost />

      <OfflineIndicator />

      {/* Quiet toast confirmation */}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 z-50 -translate-x-1/2 rounded-lg border border-white/15 bg-zinc-900/95 px-4 py-2.5 text-xs font-medium text-white shadow-xl backdrop-blur-md ${
            activeAudiusTrack ? 'bottom-36 md:bottom-24' : 'bottom-20 md:bottom-6'
          }`}
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}
