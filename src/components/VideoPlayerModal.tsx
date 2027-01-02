import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  BadgeCheck,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Film,
  Globe,
  Link2,
  ListMusic,
  Loader2,
  Maximize,
  Minimize,
  Play,
  Ratio,
  RefreshCw,
  Settings2,
  Star,
  Tv,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  ASPECT_RATIO_OPTIONS,
  AUDIO_QUALITY_OPTIONS,
  LANGUAGES_13,
  QUALITY_OPTIONS,
  SAMPLE_STREAMS,
  getQualityMeta,
} from '../constants';
import type {
  ArchiveItem,
  AspectRatioMode,
  AudioQualityMode,
  DailymotionVideo,
  M3UChannel,
  MediaItem,
  PlayerSession,
  QualityOption,
  VimeoVideo,
  YouTubeLongVideo,
} from '../types';
import {
  OFFICIAL_CHANNEL_PRESETS,
  resolveArchiveMp4Verified,
  searchArchiveOrgSafe,
} from '../utils/archive';
import {
  buildDailymotionEmbedUrl,
  buildDailymotionWatchUrl,
  searchDailymotionDirect,
} from '../utils/dailymotion';
import { handleSmartDownload } from '../utils/smartDownload';
import {
  isDisallowedFullMovieUpload,
  isFakePartOneLoop,
  isGenuineRealVideo,
  parseM3UPlaylist,
  validateStreamUrl,
} from '../utils/safeFilter';
import {
  buildVimeoEmbedUrl,
  buildVimeoWatchUrl,
  getVimeoTokenPool,
  searchVimeoSafeVideos,
} from '../utils/vimeo';
import { getCached, setCached } from '../utils/cache';
import { fetchOmdbByTitle, type OmdbDetails } from '../utils/omdb';
import {
  computeMovieMinDurationSeconds,
  formatOfficialRuntimeLabel,
  scoreDurationProximity,
} from '../utils/runtimeMatch';
import {
  fetchTmdbRecommendations,
  resolveOfficialMovieRuntime,
} from '../utils/tmdb';
import {
  fetchTraktRelatedTitles,
  getTraktKeyPool,
  mapTraktItemToMediaItem,
} from '../utils/trakt';
import { prefetchMediaStream } from '../utils/streamPrefetch';
import {
  fetchWatchmodeAvailability,
  type WatchmodeAvailabilityResult,
} from '../utils/watchmode';
import {
  buildOrchestratedVideoQuery,
  formatOrchestratorBadge,
  getOrchestratorStatus,
  isHindiOrUrduContext,
  reportStreamSource,
  subscribeOrchestratorStatus,
} from '../utils/apiOrchestrator';
import { cleanRequestedTitle, verifyReleaseYear } from '../utils/titleMatch';
import {
  getYoutubeKeyPool,
  isMusicSearchQuery,
  searchYouTubeLongVideos,
  searchYouTubeOfficialTrailerOrSongs,
  verifyYouTubeVideoOEmbed,
} from '../utils/youtubeApi';
import {
  AUDIO_LANGUAGE_OPTIONS,
  deriveInitialAudioLanguage,
  getAudioLanguageOption,
  isSouthIndianMovie,
  verifyAudioLanguage,
  type AudioLanguagePreference,
} from '../utils/audioLanguage';
import { DownloadModal, type DownloadModalTarget } from './DownloadModal';
import { YouTubeEmbedStage } from './YouTubeEmbedStage';

interface VideoPlayerModalProps {
  session: PlayerSession;
  youtubeApiKey: string;
  vimeoToken: string;
  jamendoClientId?: string;
  tmdbApiKey?: string;
  omdbApiKey?: string;
  traktClientId?: string;
  watchmodeApiKey?: string;
  sjDownloaderUrl?: string;
  quality: QualityOption;
  languageCode: string;
  isSaved: boolean;
  isDownloaded: boolean;
  onChangeQuality: (q: QualityOption) => void;
  onChangeLanguage: (code: string) => void;
  onToggleSave: () => void;
  onSaveOffline: () => void;
  onSelectRelatedMedia?: (item: MediaItem) => void;
  onNotify?: (msg: string) => void;
  onClose: () => void;
}

export function VideoPlayerModal({
  session,
  youtubeApiKey,
  vimeoToken,
  jamendoClientId,
  tmdbApiKey,
  omdbApiKey,
  traktClientId = '',
  watchmodeApiKey,
  sjDownloaderUrl,
  quality,
  languageCode,
  isSaved,
  isDownloaded,
  onChangeQuality,
  onChangeLanguage,
  onToggleSave,
  onSaveOffline,
  onSelectRelatedMedia,
  onNotify,
  onClose,
}: VideoPlayerModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const embedIframeRef = useRef<HTMLIFrameElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const matchingRowRef = useRef<HTMLDivElement>(null);

  const isMusicSession = Boolean(session.musicTrack);
  const isMusicSearch =
    Boolean(session.isMusicSearch) ||
    isMusicSearchQuery(session.customSearchQuery || session.title);
  const hasDirectMp4 = Boolean(session.directVideoUrl);
  const isExactFullYoutube = Boolean(session.mediaItem?.playExactYoutube && session.youtubeId);

  const [playMode, setPlayMode] = useState<'full' | 'trailer' | 'mp4' | 'dailymotion' | 'vimeo'>(() => {
    if (session.customSearchQuery) return 'full';
    if (session.initialMode) return session.initialMode;
    if (session.vimeoId) return 'vimeo';
    if (session.dailymotionId) return 'dailymotion';
    if (session.isCustomStream || hasDirectMp4) return 'mp4';
    if (isMusicSession || isExactFullYoutube) return 'trailer';
    return 'full';
  });
  const [channelPreset, setChannelPreset] = useState<string>('auto');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showCustomBar, setShowCustomBar] = useState(Boolean(session.isCustomStream));
  const [customInput, setCustomInput] = useState(session.directVideoUrl ?? '');
  const [streamError, setStreamError] = useState<string | null>(null);
  const [activeYoutubeId, setActiveYoutubeId] = useState<string | undefined>(session.youtubeId);
  const [activeDirectUrl, setActiveDirectUrl] = useState<string | undefined>(session.directVideoUrl);
  const [activeTitle, setActiveTitle] = useState(session.title);
  const [activeSubtitle, setActiveSubtitle] = useState(session.subtitle);
  const [playlist, setPlaylist] = useState<M3UChannel[]>(session.initialPlaylist ?? []);
  const [showPlaylist, setShowPlaylist] = useState(
    Boolean(session.initialPlaylist && session.initialPlaylist.length > 0)
  );
  const [showSettingsMenu, setShowSettingsMenu] = useState<'none' | 'quality' | 'aspect' | 'language'>('none');

  // YouTube Data API v3 direct top-20 lookup & embed error fallback state
  const [ytLongMatches, setYtLongMatches] = useState<YouTubeLongVideo[]>(() =>
    (session.initialYtMatches ?? []).filter((v) =>
      isGenuineRealVideo({ title: v.title, channelTitle: v.channelTitle })
    )
  );
  const [selectedYtLongId, setSelectedYtLongId] = useState<string | null>(() => {
    if (session.initialYtMatches && session.initialYtMatches.length > 0 && session.youtubeId) {
      return session.youtubeId;
    }
    return null;
  });
  const [ytLoading, setYtLoading] = useState(false);
  const [ytEmbedError, setYtEmbedError] = useState<{ videoId: string; reason: string } | null>(
    null
  );
  const [ytFallbackNotice, setYtFallbackNotice] = useState<string | null>(null);
  const [officialPrintOnly, setOfficialPrintOnly] = useState(false);
  const [officialHindiUrduOnly, setOfficialHindiUrduOnly] = useState(() =>
    Boolean(session.initialOfficialHindiUrdu)
  );
  const [selectedAudioLang, setSelectedAudioLang] = useState<AudioLanguagePreference>(() =>
    deriveInitialAudioLanguage({
      appLanguageCode: languageCode,
      officialHindiUrduOnly: Boolean(session.initialOfficialHindiUrdu),
      category: session.mediaItem?.category,
      mediaLanguage: session.mediaItem?.language,
    })
  );
  const failedYtIdsRef = useRef<Set<string>>(new Set());
  const failedDmIdsRef = useRef<Set<string>>(new Set());
  const failedArchiveIdsRef = useRef<Set<string>>(new Set());
  const failedVimeoIdsRef = useRef<Set<string>>(new Set());
  const playbackReadyRef = useRef(false);
  const playbackTimeoutRef = useRef<number | null>(null);
  const handlePlaybackStalledRef = useRef<
    ((failedSource: 'mp4' | 'dailymotion' | 'vimeo' | 'full', reason: string) => void) | null
  >(null);
  const autoFallbackTriggeredRef = useRef(false);
  const triedArchiveFallbackRef = useRef(false);
  const triedDmFallbackRef = useRef(false);
  const triedVimeoFallbackRef = useRef(false);
  const preResolvedArchiveRef = useRef<{
    identifier: string;
    mp4Url: string;
    title: string;
    year: number | string;
  } | null>(null);
  const dmMatchesRef = useRef<DailymotionVideo[]>([]);
  const vimeoMatchesRef = useRef<VimeoVideo[]>([]);
  const parallelLookupRef = useRef<Promise<void> | null>(null);

  const clearPlaybackTimeout = () => {
    if (playbackTimeoutRef.current !== null) {
      window.clearTimeout(playbackTimeoutRef.current);
      playbackTimeoutRef.current = null;
    }
  };

  const markPlaybackReady = () => {
    playbackReadyRef.current = true;
    clearPlaybackTimeout();
  };

  useEffect(() => {
    return () => {
      clearPlaybackTimeout();
    };
  }, []);
  const [orchestratorStatus, setOrchestratorStatus] = useState(() =>
    getOrchestratorStatus()
  );

  useEffect(() => {
    return subscribeOrchestratorStatus((next) => setOrchestratorStatus(next));
  }, []);

  // Internet Archive (archive.org) direct MP4 live lookup state
  const [archiveMatches, setArchiveMatches] = useState<ArchiveItem[]>([]);
  const [activeArchiveId, setActiveArchiveId] = useState<string | null>(
    session.archiveIdentifier ?? null
  );
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);

  // Dailymotion public API (>20 min) live lookup state
  const [dmMatches, setDmMatches] = useState<DailymotionVideo[]>([]);
  const [activeDmId, setActiveDmId] = useState<string | null>(session.dailymotionId ?? null);
  const [dmLoading, setDmLoading] = useState(false);
  const [dmNotice, setDmNotice] = useState<string | null>(null);

  // Vimeo API (optional Bearer token, content_rating=safe) live lookup state
  const [vimeoMatches, setVimeoMatches] = useState<VimeoVideo[]>([]);
  const [activeVimeoId, setActiveVimeoId] = useState<string | null>(session.vimeoId ?? null);
  const [vimeoLoading, setVimeoLoading] = useState(false);
  const [vimeoNotice, setVimeoNotice] = useState<string | null>(null);

  // Audio Quality / EQ & Aspect Ratio controls
  const [audioMode, setAudioMode] = useState<AudioQualityMode>('original');
  const [aspectMode, setAspectMode] = useState<AspectRatioMode>('16:9');
  const [omdbDetails, setOmdbDetails] = useState<OmdbDetails | null>(null);
  const [officialRuntimeMinutes, setOfficialRuntimeMinutes] = useState<number | null>(null);
  const [runtimeResolvedKey, setRuntimeResolvedKey] = useState<string | null>(null);
  const [watchmodeAvailability, setWatchmodeAvailability] =
    useState<WatchmodeAvailabilityResult | null>(null);
  const [downloadingDirect, setDownloadingDirect] = useState(false);
  const [downloadToast, setDownloadToast] = useState<string | null>(null);
  const [downloadModalTarget, setDownloadModalTarget] = useState<DownloadModalTarget | null>(null);
  const [isCopyrightLockedRelease, setIsCopyrightLockedRelease] = useState(false);
  const [trailerFallbackActive, setTrailerFallbackActive] = useState(false);
  const [officialTrailerSongs, setOfficialTrailerSongs] = useState<YouTubeLongVideo[]>([]);
  const [trailerLoading, setTrailerLoading] = useState(false);
  const [relatedItems, setRelatedItems] = useState<MediaItem[]>([]);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [showBackupSourcesModal, setShowBackupSourcesModal] = useState(false);
  const relatedRowRef = useRef<HTMLDivElement>(null);
  const downloadToastTimerRef = useRef<number | null>(null);

  const showDownloadToast = (msg: string) => {
    setDownloadToast(msg);
    onNotify?.(msg);
    if (downloadToastTimerRef.current) {
      window.clearTimeout(downloadToastTimerRef.current);
    }
    downloadToastTimerRef.current = window.setTimeout(() => {
      setDownloadToast(null);
    }, 3600);
  };

  useEffect(() => {
    return () => {
      if (downloadToastTimerRef.current) {
        window.clearTimeout(downloadToastTimerRef.current);
      }
    };
  }, []);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const audioNodesRef = useRef<{
    hp?: BiquadFilterNode;
    lowShelf?: BiquadFilterNode;
    voicePeak?: BiquadFilterNode;
    highShelf?: BiquadFilterNode;
    compressor?: DynamicsCompressorNode;
  }>({});

  const selectedLang = LANGUAGES_13.find((l) => l.code === languageCode) ?? LANGUAGES_13[0];
  const selectedQuality = getQualityMeta(quality);
  const is4KSelected = selectedQuality.tier === '4k' || selectedQuality.tier === '8k';
  const qualityBadgeClass =
    selectedQuality.tier === '8k'
      ? 'border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-100'
      : selectedQuality.tier === '4k'
        ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
        : selectedQuality.tier === '2k'
          ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-100'
          : selectedQuality.tier === '1080p'
            ? 'border-[#e50914]/50 bg-[#e50914]/20 text-red-100'
            : selectedQuality.tier === '720p'
              ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
              : selectedQuality.tier === '480p' ||
                  selectedQuality.tier === '360p' ||
                  selectedQuality.tier === '240p' ||
                  selectedQuality.tier === '144p'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-white/20 bg-white/10 text-zinc-100';

  const officialYtMatches = ytLongMatches.filter(
    (v) =>
      v.isOfficialVerified &&
      (v.durationSeconds ?? 0) >= 2700 &&
      isGenuineRealVideo({ title: v.title, channelTitle: v.channelTitle })
  );
  const displayedYtMatches =
    officialHindiUrduOnly || officialPrintOnly
      ? officialYtMatches
      : ytLongMatches;
  const activeYtMatch = ytLongMatches.find((v) => v.videoId === selectedYtLongId) ?? null;
  const isCuratedOfficial = Boolean(
    session.mediaItem?.playExactYoutube &&
      /\b(goldmines|shemaroo|rajshri|hum tv|ary digital|blender|official)\b/i.test(
        session.mediaItem.genre
      )
  );
  const isOfficialVerifiedActive =
    (playMode === 'full' && Boolean(activeYtMatch?.isOfficialVerified)) ||
    (playMode === 'trailer' && isCuratedOfficial);
  const officialStudioName =
    playMode === 'full'
      ? activeYtMatch?.officialStudio
      : isCuratedOfficial
        ? session.mediaItem?.genre
        : undefined;

  // Note: archive.org/download/* 302-redirects to dn*.ca.archive.org without Access-Control-Allow-Origin,
  // so setting crossOrigin="anonymous" blocks Archive.org MP4 playback in Chrome with a CORS error.
  const isCorsEqSafe = Boolean(
    activeDirectUrl &&
      (() => {
        try {
          const parsed = new URL(activeDirectUrl, window.location.origin);
          if (parsed.origin === window.location.origin) return true;
          return (
            parsed.hostname.endsWith('mux.dev') ||
            parsed.hostname.endsWith('unified-streaming.com')
          );
        } catch {
          return false;
        }
      })()
  );

  const stageFrameClass = (() => {
    const smooth = 'transition-all duration-300 ease-out';
    switch (aspectMode) {
      case '21:9':
        return `relative mx-auto block aspect-[21/9] w-full max-w-[1440px] min-h-[300px] md:min-h-[420px] overflow-hidden bg-black ${smooth}`;
      case '18:9':
        return `relative mx-auto block aspect-[2/1] w-full max-w-[1440px] min-h-[320px] md:min-h-[440px] overflow-hidden bg-black ${smooth}`;
      case '4:3':
        return `relative mx-auto block aspect-[4/3] w-full max-w-[960px] min-h-[360px] md:min-h-[480px] overflow-hidden bg-black ${smooth}`;
      case '3:2':
        return `relative mx-auto block aspect-[3/2] w-full max-w-[1080px] min-h-[360px] md:min-h-[480px] overflow-hidden bg-black ${smooth}`;
      case '1:1':
        return `relative mx-auto block aspect-square w-full max-w-[680px] min-h-[360px] md:min-h-[480px] overflow-hidden bg-black ${smooth}`;
      case '9:16':
        return `relative mx-auto block aspect-[9/16] w-full max-w-[420px] min-h-[420px] md:min-h-[540px] overflow-hidden bg-black ${smooth}`;
      case 'zoom':
      case 'fit':
      case 'stretch':
        return `relative block aspect-video w-full min-h-[380px] md:min-h-[480px] max-h-[82vh] overflow-hidden bg-black ${smooth}`;
      default:
        return `relative mx-auto block aspect-video w-full max-w-[1360px] min-h-[380px] md:min-h-[480px] overflow-hidden bg-black ${smooth}`;
    }
  })();

  const mediaTransformClass = (() => {
    const smooth = 'transition-transform duration-300 ease-out';
    switch (aspectMode) {
      case 'zoom':
        return `${smooth} scale-[1.34]`;
      case '21:9':
        return `${smooth} scale-[1.16]`;
      case '18:9':
        return `${smooth} scale-[1.08]`;
      case 'stretch':
        return `${smooth} scale-x-[1.12] scale-y-[1.12]`;
      default:
        return `${smooth} scale-100`;
    }
  })();

  // Sync asynchronously loaded TMDB trailer ID into the open player
  useEffect(() => {
    if (session.youtubeId && !activeYoutubeId && !activeDirectUrl) {
      setActiveYoutubeId(session.youtubeId);
    }
  }, [session.youtubeId, activeYoutubeId, activeDirectUrl]);

  // Escape closes modal; F toggles fullscreen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else {
          onClose();
        }
      } else if (e.key === 'f' || e.key === 'F') {
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Lock body scroll while player is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Attach HLS.js / HTML5 video for direct MP4/M3U8 streams
  useEffect(() => {
    const video = videoRef.current;
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (playMode !== 'mp4' || !activeDirectUrl || !video) {
      return;
    }

    setStreamError(null);
    const isM3u8 =
      activeDirectUrl.toLowerCase().includes('.m3u8') ||
      activeDirectUrl.toLowerCase().includes('.m3u');

    if (isM3u8 && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
      });
      hlsRef.current = hls;
      hls.loadSource(activeDirectUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        const navConn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
        const slowNet = Boolean(
          navConn?.saveData ||
            navConn?.effectiveType === 'slow-2g' ||
            navConn?.effectiveType === '2g' ||
            navConn?.effectiveType === '3g'
        );
        const cap =
          selectedQuality.tier === 'auto'
            ? slowNet
              ? 480
              : 720 // Start fast at 480p/720p, then unlock 1080p+ after first buffered fragment
            : selectedQuality.tier === '144p'
              ? 144
              : selectedQuality.tier === '240p'
                ? 240
                : selectedQuality.tier === '360p'
                  ? 360
                  : selectedQuality.tier === '480p'
                    ? 480
                    : selectedQuality.tier === '720p'
                      ? 720
                      : selectedQuality.tier === '1080p'
                        ? 1080
                        : 0;
        if (cap > 0 && hls.levels.length > 0) {
          let maxIdx = -1;
          hls.levels.forEach((lvl, idx) => {
            if ((lvl.height ?? 0) <= cap && idx > maxIdx) maxIdx = idx;
          });
          hls.autoLevelCapping = maxIdx >= 0 ? maxIdx : 0;
        } else {
          hls.autoLevelCapping = -1;
        }
        if (selectedQuality.tier === 'auto') {
          let unlocked = false;
          hls.on(Hls.Events.FRAG_BUFFERED, () => {
            if (!unlocked) {
              unlocked = true;
              hls.autoLevelCapping = -1;
            }
          });
        }
        void video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          clearPlaybackTimeout();
          if (!session.isCustomStream && handlePlaybackStalledRef.current) {
            handlePlaybackStalledRef.current(
              'mp4',
              'HLS stream failed or was blocked by CORS.'
            );
            return;
          }
          setStreamError(
            'Unable to load this HLS stream. The link may require CORS permissions or may be offline.'
          );
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl') || !isM3u8) {
      video.src = activeDirectUrl;
      void video.play().catch(() => {});
    } else {
      setStreamError('Your browser cannot play this stream format directly.');
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // ignore media teardown errors
      }
    };
  }, [activeDirectUrl, playMode]);

  // Dynamically apply HLS quality cap when the user switches quality during M3U8 playback
  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls || hls.levels.length === 0) return;
    const cap =
      selectedQuality.tier === '360p'
        ? 360
        : selectedQuality.tier === '480p'
          ? 480
          : selectedQuality.tier === '720p'
            ? 720
            : selectedQuality.tier === '1080p'
              ? 1080
              : 0;
    if (cap > 0) {
      let maxIdx = -1;
      hls.levels.forEach((lvl, idx) => {
        if ((lvl.height ?? 0) <= cap && idx > maxIdx) maxIdx = idx;
      });
      hls.autoLevelCapping = maxIdx >= 0 ? maxIdx : 0;
      hls.nextLevel = maxIdx >= 0 ? maxIdx : 0;
    } else {
      hls.autoLevelCapping = -1;
      hls.nextLevel = -1;
    }
  }, [selectedQuality.tier]);

  // Safe Web Audio API EQ chain for CORS-enabled direct MP4/HLS streams
  useEffect(() => {
    const video = videoRef.current;
    if (playMode !== 'mp4' || !video || !isCorsEqSafe) return;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(video);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 20;

        const lowShelf = ctx.createBiquadFilter();
        lowShelf.type = 'lowshelf';
        lowShelf.frequency.value = 95;
        lowShelf.gain.value = 0;

        const voicePeak = ctx.createBiquadFilter();
        voicePeak.type = 'peaking';
        voicePeak.frequency.value = 2200;
        voicePeak.Q.value = 1.2;
        voicePeak.gain.value = 0;

        const highShelf = ctx.createBiquadFilter();
        highShelf.type = 'highshelf';
        highShelf.frequency.value = 7500;
        highShelf.gain.value = 0;

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.ratio.value = 1;

        source.connect(hp);
        hp.connect(lowShelf);
        lowShelf.connect(voicePeak);
        voicePeak.connect(highShelf);
        highShelf.connect(compressor);
        compressor.connect(ctx.destination);

        audioCtxRef.current = ctx;
        audioSourceRef.current = source;
        audioNodesRef.current = { hp, lowShelf, voicePeak, highShelf, compressor };
      }

      const ctx = audioCtxRef.current;
      const nodes = audioNodesRef.current;
      if (ctx.state === 'suspended' && audioMode !== 'original') {
        void ctx.resume().catch(() => {});
      }

      if (audioMode === 'voice_boost') {
        if (nodes.hp) nodes.hp.frequency.value = 115;
        if (nodes.lowShelf) nodes.lowShelf.gain.value = -1.5;
        if (nodes.voicePeak) nodes.voicePeak.gain.value = 5.5;
        if (nodes.highShelf) nodes.highShelf.gain.value = 2.0;
        if (nodes.compressor) nodes.compressor.ratio.value = 2.5;
      } else if (audioMode === 'high_bitrate') {
        if (nodes.hp) nodes.hp.frequency.value = 32;
        if (nodes.lowShelf) nodes.lowShelf.gain.value = 2.8;
        if (nodes.voicePeak) nodes.voicePeak.gain.value = 1.2;
        if (nodes.highShelf) nodes.highShelf.gain.value = 3.2;
        if (nodes.compressor) nodes.compressor.ratio.value = 1.8;
      } else {
        if (nodes.hp) nodes.hp.frequency.value = 20;
        if (nodes.lowShelf) nodes.lowShelf.gain.value = 0;
        if (nodes.voicePeak) nodes.voicePeak.gain.value = 0;
        if (nodes.highShelf) nodes.highShelf.gain.value = 0;
        if (nodes.compressor) nodes.compressor.ratio.value = 1;
      }
    } catch {
      // Leave native audio path untouched if browser restricts Web Audio nodes
    }
  }, [audioMode, playMode, activeDirectUrl, isCorsEqSafe]);

  useEffect(() => {
    return () => {
      try {
        audioSourceRef.current?.disconnect();
        void audioCtxRef.current?.close();
      } catch {
        // ignore audio context teardown errors
      }
      audioCtxRef.current = null;
      audioSourceRef.current = null;
      audioNodesRef.current = {};
    };
  }, []);

  const toggleFullscreen = async () => {
    const node = containerRef.current;
    if (!node) return;
    try {
      if (!document.fullscreenElement) {
        await node.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Graceful no-op inside restricted iframes
    }
  };

  const handleLoadCustomUrl = async (raw: string) => {
    const check = validateStreamUrl(raw);
    if (!check.valid) {
      setStreamError(check.error ?? 'Invalid stream link.');
      return;
    }
    setStreamError(null);

    if (check.youtubeId) {
      setActiveDirectUrl(undefined);
      setActiveYoutubeId(check.youtubeId);
      setPlayMode('trailer');
      setActiveTitle('Custom YouTube Stream');
      setActiveSubtitle(`Playing via safe embed · ${selectedLang.name}`);
      return;
    }

    if (check.url.toLowerCase().endsWith('.m3u')) {
      try {
        const res = await fetch(check.url);
        const text = await res.text();
        if (text.includes('#EXTINF')) {
          const channels = parseM3UPlaylist(text);
          if (channels.length > 0) {
            setPlaylist(channels);
            setShowPlaylist(true);
            setActiveYoutubeId(undefined);
            setActiveDirectUrl(channels[0].url);
            setPlayMode('mp4');
            setActiveTitle(channels[0].name);
            setActiveSubtitle(`M3U Playlist · ${channels.length} safe channels`);
            return;
          }
        }
      } catch {
        // Fall through to direct playback
      }
    }

    setActiveYoutubeId(undefined);
    setActiveDirectUrl(check.url);
    setPlayMode('mp4');
    setActiveTitle('Custom Stream');
    setActiveSubtitle(check.isHls ? 'HLS / M3U8 Adaptive Stream' : 'Direct Video Stream');
  };

  const handleUploadM3U = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      const channels = parseM3UPlaylist(content);
      if (channels.length === 0) {
        setStreamError('No family-safe playable http/https entries were found in that M3U file.');
        return;
      }
      setStreamError(null);
      setPlaylist(channels);
      setShowPlaylist(true);
      setActiveYoutubeId(undefined);
      setActiveDirectUrl(channels[0].url);
      setPlayMode('mp4');
      setActiveTitle(channels[0].name);
      setActiveSubtitle(`${channels[0].group} · ${channels.length} channels loaded`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectChannel = (ch: M3UChannel) => {
    const check = validateStreamUrl(ch.url);
    if (!check.valid) {
      setStreamError(check.error ?? 'Blocked stream URL');
      return;
    }
    setStreamError(null);
    if (check.youtubeId) {
      setActiveDirectUrl(undefined);
      setActiveYoutubeId(check.youtubeId);
      setPlayMode('trailer');
    } else {
      setActiveYoutubeId(undefined);
      setActiveDirectUrl(check.url);
      setPlayMode('mp4');
    }
    setActiveTitle(ch.name);
    setActiveSubtitle(`${ch.group} · ${selectedLang.name}`);
  };

  const fullModeLabel = isExactFullYoutube
    ? 'Search Other Sources'
    : isMusicSearch
      ? 'Play Official Song'
      : session.mediaItem?.category === 'pak_drama' ||
          session.mediaItem?.category === 'turkish_drama' ||
          session.mediaItem?.category === 'series' ||
          session.mediaItem?.category === 'cartoon'
        ? 'Watch Full Episode'
        : 'Watch Full Movie';

  const trailerTabLabel = isExactFullYoutube ? 'Play Official Full Upload' : 'Official Trailer';

  const cleanTitleForSearch = cleanRequestedTitle(activeTitle) || activeTitle.trim();
  const customQueryTrimmed = session.customSearchQuery?.trim() || '';
  const hasExplicitPlaybackKeyword =
    /\b(full\s*movie|full\s*episode|official\s*video|official\s*music|official\s*audio|live\s*tv|live\s*news|tilawat|surah|naat|qawwali|rhymes|trailer|episodes)\b/i.test(
      customQueryTrimmed
    );

  const isDramaFromQuery =
    /\b(full\s*episode|full\s*drama|drama\s*episode|episodes|turkish\s*drama|pakistani\s*drama|osman|ertugrul|kurulus|season\s*\d+)\b/i.test(
      customQueryTrimmed
    );

  const isCollectionOrStarSearch = Boolean(
    !session.mediaItem &&
      customQueryTrimmed &&
      /\b(allu\s*arjun|prabhas|mahesh\s*babu|sidhu\s*moose|goldmines|shemaroo|rajshri|t[\s-]?series|yrf|bollywood|hollywood|south\s*indian|punjabi\s*(?:full\s*)?movies?|pakistani\s*dramas?|turkish\s*dramas?|official\s*songs?|jukebox)\b/i.test(
        customQueryTrimmed
      )
  );

  // Use exact title + year verification for real movies/dramas; leave blank ONLY for broad star/channel collection queries
  // (which still strictly enforce official verified studios, anti-fake checks, and 45+/60+ min durations).
  const expectedTitleForMatch = isCollectionOrStarSearch ? '' : cleanTitleForSearch;

  const isLiveNewsSession =
    /\b(live\s*news|live\s*tv|24\/7\s*live)\b/i.test(session.subtitle) ||
    /\blive\b/i.test(customQueryTrimmed);
  const isShortAllowedTopic =
    isMusicSearch ||
    isLiveNewsSession ||
    session.mediaItem?.category === 'cartoon' ||
    /\b(cartoon|cartoons|anime|rhymes?|nursery|quran|tilawat|surah|naat|nasheed|qawwali|nasa|space|documentary\s*short|live|news|clip|trailer)\b/i.test(
      `${customQueryTrimmed} ${session.subtitle}`
    );

  const isDramaSession =
    session.mediaItem?.category === 'pak_drama' ||
    session.mediaItem?.category === 'turkish_drama' ||
    session.mediaItem?.category === 'series' ||
    session.mediaItem?.mediaType === 'tv' ||
    isDramaFromQuery;

  const isMovieSession =
    session.mediaItem?.category === 'movie' ||
    session.mediaItem?.category === 'bollywood' ||
    session.mediaItem?.category === 'south_indian' ||
    session.mediaItem?.category === 'punjabi' ||
    session.mediaItem?.mediaType === 'movie' ||
    (!isDramaSession && !isShortAllowedTopic);

  const isMovieOrDramaFull = isMovieSession || isDramaSession;
  const isSouthIndianContext = isSouthIndianMovie({
    category: session.mediaItem?.category,
    title: cleanTitleForSearch || session.title,
    description: session.mediaItem?.overview,
    language: session.mediaItem?.language,
  });
  const activeAudioLangOption = getAudioLanguageOption(selectedAudioLang);
  const isHindiUrduAudioSelected =
    selectedAudioLang === 'hi_ur' ||
    selectedAudioLang === 'hi' ||
    selectedAudioLang === 'ur' ||
    officialHindiUrduOnly;

  const baseFullSearchQuery =
    selectedAudioLang !== 'auto' &&
    !isMusicSearch &&
    !(isCollectionOrStarSearch && customQueryTrimmed)
      ? isDramaSession
        ? /\b(episode|urdu|hindi|tamil|telugu|malayalam|kannada)\b/i.test(customQueryTrimmed) &&
          !session.mediaItem
          ? customQueryTrimmed
          : `${cleanTitleForSearch}${session.mediaItem?.year ? ` ${session.mediaItem.year}` : ''} ${activeAudioLangOption.dramaSuffix}`
        : `${cleanTitleForSearch}${session.mediaItem?.year ? ` ${session.mediaItem.year}` : ''} ${activeAudioLangOption.querySuffix}`
      : officialHindiUrduOnly
        ? isCollectionOrStarSearch && customQueryTrimmed
          ? customQueryTrimmed
          : isDramaSession
            ? /\b(episode|urdu|hindi)\b/i.test(customQueryTrimmed) && !session.mediaItem
              ? customQueryTrimmed
              : `${cleanTitleForSearch}${session.mediaItem?.year ? ` ${session.mediaItem.year}` : ''} official Urdu full episode`
            : `${cleanTitleForSearch}${session.mediaItem?.year ? ` ${session.mediaItem.year}` : ''} official full movie Hindi dubbed`
        : customQueryTrimmed && channelPreset === 'auto' && (hasExplicitPlaybackKeyword || isMusicSearch)
          ? customQueryTrimmed
          : buildOrchestratedVideoQuery({
              title: customQueryTrimmed || cleanTitleForSearch,
              year: session.mediaItem?.year,
              language: session.mediaItem?.language,
              appLanguageCode: languageCode,
              category: session.mediaItem?.category,
              isMusic: isMusicSearch,
              channelPresetId: channelPreset,
            });

  const fullSearchQuery = baseFullSearchQuery.trim();

  // Strictly 45+ minutes (2700s) for movies & dramas so valid full uploads play immediately,
  // while scoreDurationProximity ranks full theatrical runtimes highest.
  const runtimeLookupKey =
    isMovieSession && !isCollectionOrStarSearch && !session.isCustomStream && !isMusicSession
      ? `${session.mediaItem?.tmdbId ?? 'search'}|${session.mediaItem?.year ?? 'any'}|${cleanTitleForSearch.toLowerCase()}`
      : null;
  const effectiveOfficialRuntimeMinutes =
    runtimeLookupKey && runtimeResolvedKey === runtimeLookupKey ? officialRuntimeMinutes : null;
  const isRuntimeCheckReady = !runtimeLookupKey || runtimeResolvedKey === runtimeLookupKey;
  const fullModeMinDurationSeconds = isMovieSession
    ? computeMovieMinDurationSeconds(effectiveOfficialRuntimeMinutes, 2700)
    : isDramaSession
      ? 900
      : 0;

  const isPublicDomainOrClassic = Boolean(
    (session.mediaItem?.year && session.mediaItem.year <= 1975) ||
    session.archiveIdentifier ||
    session.mediaItem?.source === 'archive' ||
    /\b(public\s*domain|classic\s*movie|classic\s*film|vintage)\b/i.test(
      `${session.mediaItem?.genre || ''} ${session.mediaItem?.overview || ''}`
    )
  );

  const hindiUrduMovieContext = isHindiOrUrduContext({
    category: session.mediaItem?.category,
    language: session.mediaItem?.language,
    appLanguageCode: languageCode,
    title: cleanTitleForSearch,
  });
  const secondaryHindiYouTubeQuery =
    hindiUrduMovieContext && isMovieOrDramaFull && !isMusicSearch && channelPreset === 'auto'
      ? isDramaSession
        ? `${cleanTitleForSearch} official Urdu full episode`.trim()
        : `${cleanTitleForSearch} official full movie Hindi`.trim()
      : null;

  const ytVqParam = encodeURIComponent(selectedQuality.ytVq);

  const activeYtVideoId =
    playMode === 'full' && !session.isCustomStream && !isMusicSession
      ? selectedYtLongId
      : playMode === 'trailer'
        ? activeYoutubeId ?? null
        : null;

  const activeYtLongMatch =
    playMode === 'full' && !session.isCustomStream && !isMusicSession && selectedYtLongId
      ? ytLongMatches.find((v) => v.videoId === selectedYtLongId) ?? null
      : null;

  const isSelectedYtEmbedDisabled = Boolean(
    activeYtLongMatch && activeYtLongMatch.embeddable === false
  );

  const iframeSrc =
    playMode === 'vimeo'
      ? activeVimeoId
        ? buildVimeoEmbedUrl(activeVimeoId)
        : null
      : playMode === 'dailymotion'
        ? activeDmId
          ? buildDailymotionEmbedUrl(activeDmId)
          : null
        : null;

  // Free Dailymotion / Vimeo iframe memory immediately when switching modes or closing player
  useEffect(() => {
    const frame = embedIframeRef.current;
    return () => {
      if (frame) {
        try {
          frame.src = 'about:blank';
        } catch {
          // ignore blanking errors
        }
      }
    };
  }, [iframeSrc, playMode]);

  // Close Web Audio API context when modal unmounts
  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const requestedExactTitle = cleanRequestedTitle(
    session.customSearchQuery || session.title || activeTitle
  );

  // Resolve official movie release runtime from TMDB / OMDb when not already handled by the full-mode parallel racer
  useEffect(() => {
    if (!runtimeLookupKey || (playMode === 'full' && !session.isCustomStream && !isMusicSession)) {
      if (!runtimeLookupKey) {
        setOfficialRuntimeMinutes(null);
      }
      return;
    }
    if (runtimeResolvedKey === runtimeLookupKey) return;
    const controller = new AbortController();
    const targetTitle = cleanTitleForSearch || session.title;
    void resolveOfficialMovieRuntime({
      title: targetTitle,
      year: session.mediaItem?.year,
      tmdbId: session.mediaItem?.tmdbId,
      mediaType: session.mediaItem?.mediaType ?? 'movie',
      tmdbApiKey,
      omdbApiKey,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        setOfficialRuntimeMinutes(res.runtimeMinutes);
        setRuntimeResolvedKey(runtimeLookupKey);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setOfficialRuntimeMinutes(null);
        setRuntimeResolvedKey(runtimeLookupKey);
      });
    return () => controller.abort();
  }, [
    playMode,
    session.isCustomStream,
    isMusicSession,
    runtimeLookupKey,
    runtimeResolvedKey,
    cleanTitleForSearch,
    session.title,
    session.mediaItem?.year,
    session.mediaItem?.tmdbId,
    session.mediaItem?.mediaType,
    tmdbApiKey,
    omdbApiKey,
  ]);

  // Enrich player header with official OMDb IMDb rating, RT score, runtime, box office, director, actors & awards
  useEffect(() => {
    if (session.isCustomStream || isMusicSession || isMusicSearch) {
      setOmdbDetails(null);
      return;
    }
    const target = requestedExactTitle || session.title;
    if (!target.trim()) return;
    const controller = new AbortController();
    void fetchOmdbByTitle(target, session.mediaItem?.year, omdbApiKey, controller.signal).then(
      (info) => {
        if (!controller.signal.aborted) {
          setOmdbDetails(info);
        }
      }
    );
    return () => controller.abort();
  }, [requestedExactTitle, session.title, session.mediaItem?.year, session.isCustomStream, isMusicSession, isMusicSearch, omdbApiKey]);

  // Fetch official streaming availability via Watchmode API alongside the built-in player
  useEffect(() => {
    if (session.isCustomStream || isMusicSession || isMusicSearch) {
      setWatchmodeAvailability(null);
      return;
    }
    const target = requestedExactTitle || session.title;
    if (!target.trim()) {
      setWatchmodeAvailability(null);
      return;
    }
    const controller = new AbortController();
    void fetchWatchmodeAvailability(target, watchmodeApiKey, controller.signal).then((res) => {
      if (!controller.signal.aborted) {
        setWatchmodeAvailability(res);
      }
    });
    return () => controller.abort();
  }, [requestedExactTitle, session.title, session.isCustomStream, isMusicSession, isMusicSearch, watchmodeApiKey]);

  const buildDmQueryForTitle = () => {
    const base = requestedExactTitle || cleanRequestedTitle(session.title);
    const yearHint =
      session.mediaItem?.year && session.mediaItem.year > 1920
        ? ` ${session.mediaItem.year}`
        : '';
    if (isMusicSearch) return base;
    if (selectedAudioLang !== 'auto') {
      return isDramaSession
        ? `${base} ${activeAudioLangOption.dramaSuffix}`
        : `${base}${yearHint} ${activeAudioLangOption.querySuffix}`;
    }
    if (isDramaSession) return `${base} full drama episode`;
    if (session.mediaItem?.category === 'cartoon') return `${base} cartoon full episode`;
    if (hindiUrduMovieContext) return `${base} official full movie Hindi dubbed`;
    return `${base}${yearHint} official full movie`;
  };

  const getValidOfficialTrailerId = (
    fallbackPool: YouTubeLongVideo[] = officialTrailerSongs
  ): string | null => {
    const candidates = [
      ...fallbackPool.map((v) => v.videoId),
      activeYoutubeId || null,
      session.youtubeId || null,
    ].filter((id): id is string => Boolean(id));
    for (const candidate of candidates) {
      if (failedYtIdsRef.current.has(candidate)) continue;
      if (
        candidate === 'aqz-KE-bpKQ' &&
        !/big\s*buck\s*bunny/i.test(requestedExactTitle)
      ) {
        continue;
      }
      return candidate;
    }
    return null;
  };

  const triggerSmartFallbackToDailymotionOrArchive = async (
    reason: string,
    signal?: AbortSignal
  ) => {
    if (signal?.aborted) return;
    setYtFallbackNotice(null);
    setDmNotice(null);
    setArchiveNotice(null);

    if (parallelLookupRef.current) {
      await parallelLookupRef.current.catch(() => {});
    }
    if (signal?.aborted) return;

    // Source 2: Internet Archive (archive.org) direct MP4 — already fetched in parallel when available
    if (!triedArchiveFallbackRef.current) {
      triedArchiveFallbackRef.current = true;
      if (
        preResolvedArchiveRef.current &&
        !failedArchiveIdsRef.current.has(preResolvedArchiveRef.current.identifier)
      ) {
        const pre = preResolvedArchiveRef.current;
        setActiveArchiveId(pre.identifier);
        setActiveDirectUrl(pre.mp4Url);
        setActiveSubtitle(`${pre.year} · Internet Archive MP4 (${selectedQuality.badge})`);
        setYtEmbedError(null);
        setIsCopyrightLockedRelease(false);
        setPlayMode('mp4');
        reportStreamSource('Archive.org MP4');
        setYtFallbackNotice(
          'Switched automatically to verified Source 2 (Archive.org Direct MP4) for uninterrupted playback.'
        );
        return;
      }

      setArchiveLoading(true);
      try {
        const archiveKind =
          session.mediaItem?.category === 'cartoon'
            ? 'cartoon'
            : session.mediaItem?.category === 'movie' ||
                session.mediaItem?.category === 'bollywood' ||
                session.mediaItem?.category === 'punjabi' ||
                session.mediaItem?.category === 'south_indian'
              ? 'movie'
              : 'all';
        const arcTitle = requestedExactTitle || cleanRequestedTitle(session.title) || activeTitle;
        const primaryArcQuery =
          isHindiUrduAudioSelected && isMovieOrDramaFull
            ? `${arcTitle} Hindi dubbed full movie`
            : hindiUrduMovieContext && isMovieOrDramaFull
              ? `${arcTitle} Hindi full movie`
              : arcTitle;
        const arcSearchOpts = {
          expectedYear: session.mediaItem?.year,
          expectedTitle: expectedTitleForMatch,
          audioLanguage: selectedAudioLang,
          isSouthIndian: isSouthIndianContext,
          isDrama: isDramaSession,
        };
        let archiveHits = await searchArchiveOrgSafe(primaryArcQuery, archiveKind, signal, arcSearchOpts);
        if (archiveHits.length === 0 && primaryArcQuery !== arcTitle && !signal?.aborted) {
          archiveHits = await searchArchiveOrgSafe(arcTitle, archiveKind, signal, arcSearchOpts);
        }
        if (signal?.aborted) return;
        const unfailedHits = archiveHits.filter(
          (item) => !failedArchiveIdsRef.current.has(item.identifier)
        );
        if (unfailedHits.length > 0) {
          setArchiveMatches(archiveHits);
          for (const candidate of unfailedHits.slice(0, 4)) {
            if (signal?.aborted) return;
            const verified = await resolveArchiveMp4Verified(
              candidate.identifier,
              selectedQuality.tier,
              fullModeMinDurationSeconds,
              effectiveOfficialRuntimeMinutes
            );
            if (signal?.aborted) return;
            if (verified?.url) {
              setActiveArchiveId(candidate.identifier);
              setActiveDirectUrl(verified.url);
              setActiveSubtitle(
                `${candidate.year} · Internet Archive MP4 (${selectedQuality.badge})`
              );
              setYtEmbedError(null);
              setIsCopyrightLockedRelease(false);
              setPlayMode('mp4');
              reportStreamSource('Archive.org MP4');
              setYtFallbackNotice(
                'Switched automatically to Source 2 (Archive.org Direct MP4) for uninterrupted playback.'
              );
              return;
            }
          }
        }
      } finally {
        if (!signal?.aborted) setArchiveLoading(false);
      }
    }

    if (signal?.aborted) return;

    // Source 3: Dailymotion full-length stream fallback (reusing parallel match when already loaded)
    if (!triedDmFallbackRef.current) {
      triedDmFallbackRef.current = true;
      const cachedDm = dmMatchesRef.current.filter((d) => !failedDmIdsRef.current.has(d.id));
      if (cachedDm.length > 0) {
        setDmMatches(dmMatchesRef.current);
        setActiveDmId(cachedDm[0].id);
        setActiveSubtitle(
          `${cachedDm[0].durationLabel} · ${cachedDm[0].ownerName} · Dailymotion`
        );
        setYtEmbedError(null);
        setIsCopyrightLockedRelease(false);
        setPlayMode('dailymotion');
        reportStreamSource('Dailymotion');
        setYtFallbackNotice(
          'Switched automatically to verified full-length Source 3 (Dailymotion) for instant playback.'
        );
        return;
      }

      setDmLoading(true);
      try {
        const dmQuery = session.customSearchQuery?.trim() || buildDmQueryForTitle();
        const dmOptions = {
          expectedTitle: expectedTitleForMatch,
          minDurationSeconds: fullModeMinDurationSeconds,
          releaseYear: session.mediaItem?.year,
          expectedRuntimeMinutes: effectiveOfficialRuntimeMinutes,
          audioLanguage: selectedAudioLang,
          isSouthIndian: isSouthIndianContext,
          isDrama: isDramaSession,
        };
        let dmRes = await searchDailymotionDirect(dmQuery, signal, 10, dmOptions);
        if (signal?.aborted) return;
        if ((dmRes.error || dmRes.videos.length === 0) && requestedExactTitle) {
          dmRes = await searchDailymotionDirect(requestedExactTitle, signal, 10, dmOptions);
        }
        if (signal?.aborted) return;

        const validDm = (dmRes.videos ?? []).filter((d) => !failedDmIdsRef.current.has(d.id));
        if (!dmRes.error && validDm.length > 0) {
          dmMatchesRef.current = dmRes.videos;
          setDmMatches(dmRes.videos);
          setActiveDmId(validDm[0].id);
          setActiveSubtitle(
            `${validDm[0].durationLabel} · ${validDm[0].ownerName} · Dailymotion`
          );
          setYtEmbedError(null);
          setIsCopyrightLockedRelease(false);
          setPlayMode('dailymotion');
          reportStreamSource('Dailymotion');
          setYtFallbackNotice(
            'Switched automatically to Source 3 (Dailymotion) for instant playback.'
          );
          return;
        }
      } finally {
        if (!signal?.aborted) setDmLoading(false);
      }
    }

    if (signal?.aborted) return;

    // Source 4: Vimeo HD full-length stream fallback (last resort, skipping failed/restricted IDs)
    if (!triedVimeoFallbackRef.current && getVimeoTokenPool(vimeoToken).length > 0) {
      triedVimeoFallbackRef.current = true;
      const cachedVimeo = vimeoMatchesRef.current.filter(
        (v) => !failedVimeoIdsRef.current.has(v.id)
      );
      if (cachedVimeo.length > 0) {
        setVimeoMatches(vimeoMatchesRef.current);
        setActiveVimeoId(cachedVimeo[0].id);
        setActiveSubtitle(
          `${cachedVimeo[0].durationLabel} · ${cachedVimeo[0].qualityLabel ?? 'HD'} · ${cachedVimeo[0].ownerName} · Vimeo`
        );
        setYtEmbedError(null);
        setIsCopyrightLockedRelease(false);
        setPlayMode('vimeo');
        reportStreamSource('Vimeo HD');
        setYtFallbackNotice(
          'Switched automatically to backup Source 4 (Vimeo HD).'
        );
        return;
      }
    }

    if (signal?.aborted) return;

    // Smart auto-fallback (Zero Dead Screens): when no >45m full movie is free on public APIs,
    // immediately auto-play the best language-matched Official Trailer / Teaser / Movie Clips playlist.
    setIsCopyrightLockedRelease(true);
    let clipsForAutoPlay: YouTubeLongVideo[] = officialTrailerSongs.filter(
      (v) => !failedYtIdsRef.current.has(v.videoId)
    );

    if (
      clipsForAutoPlay.length === 0 &&
      getYoutubeKeyPool(youtubeApiKey).length > 0 &&
      cleanTitleForSearch
    ) {
      setTrailerLoading(true);
      try {
        const studioClips = await searchYouTubeOfficialTrailerOrSongs(
          cleanTitleForSearch,
          session.mediaItem?.year,
          youtubeApiKey,
          signal,
          hindiUrduMovieContext || isHindiUrduAudioSelected,
          {
            audioLanguage: selectedAudioLang,
            isSouthIndian: isSouthIndianContext,
            isDrama: isDramaSession,
          }
        );
        if (signal?.aborted) return;
        clipsForAutoPlay = studioClips.filter((v) => !failedYtIdsRef.current.has(v.videoId));
        if (clipsForAutoPlay.length > 0) {
          setOfficialTrailerSongs(clipsForAutoPlay);
        }
      } catch {
        // Fall through to TMDB session trailer ID if available
      } finally {
        if (!signal?.aborted) setTrailerLoading(false);
      }
    }

    if (signal?.aborted) return;

    const autoTrailerId = getValidOfficialTrailerId(clipsForAutoPlay);
    if (autoTrailerId) {
      const pickedClip = clipsForAutoPlay.find((v) => v.videoId === autoTrailerId);
      setActiveYoutubeId(autoTrailerId);
      setActiveSubtitle(
        pickedClip
          ? `${pickedClip.durationLabel ? `${pickedClip.durationLabel} · ` : ''}${pickedClip.channelTitle} · Official Trailer & Clips`
          : `Official Trailer & Clips · ${activeAudioLangOption.label}`
      );
      setTrailerFallbackActive(true);
      setYtEmbedError(null);
      setPlayMode('trailer');
      setYtFallbackNotice(null);
      reportStreamSource('Official Trailer');
      return;
    }

    const yearSuffix = session.mediaItem?.year ? ` (${session.mediaItem.year})` : '';
    setYtEmbedError({
      videoId: activeYtVideoId || 'unavailable',
      reason: `No playable full stream or official trailer was found for "${activeTitle}"${yearSuffix}.${
        reason ? ` (${reason})` : ''
      } Try switching to Archive.org MP4, Dailymotion, or another audio language.`,
    });
  };

  // Verify curated exact YouTube uploads via oEmbed so deleted/blocked videos report unavailability honestly
  useEffect(() => {
    if (playMode !== 'trailer' || !isExactFullYoutube || !activeYoutubeId) return;
    const controller = new AbortController();
    void verifyYouTubeVideoOEmbed(activeYoutubeId, controller.signal).then((check) => {
      if (controller.signal.aborted) return;
      if (!check.ok) {
        failedYtIdsRef.current.add(activeYoutubeId);
        setYtEmbedError({
          videoId: activeYoutubeId,
          reason: `This curated upload for "${activeTitle}" is no longer available or embeddable on YouTube.`,
        });
      }
    });
    return () => controller.abort();
  }, [playMode, isExactFullYoutube, activeYoutubeId, activeTitle]);

  // Reset fallback guards and failed-source sets whenever the requested title/query/preset changes
  useEffect(() => {
    autoFallbackTriggeredRef.current = false;
    triedArchiveFallbackRef.current = false;
    triedDmFallbackRef.current = false;
    triedVimeoFallbackRef.current = false;
    failedYtIdsRef.current.clear();
    failedDmIdsRef.current.clear();
    failedArchiveIdsRef.current.clear();
    failedVimeoIdsRef.current.clear();
    setTrailerFallbackActive(false);
    setOfficialTrailerSongs([]);
    clearPlaybackTimeout();
  }, [session.title, session.customSearchQuery, session.mediaItem?.id, channelPreset, officialHindiUrduOnly, selectedAudioLang]);

  // Background fetch for Official Trailers, Teasers, Clips, Parts & Songs (language-prioritized)
  // so the "Official Trailer" tab and "Available Streams, Parts & Songs" strip are always populated immediately.
  useEffect(() => {
    if (
      session.isCustomStream ||
      isMusicSession ||
      !cleanTitleForSearch ||
      getYoutubeKeyPool(youtubeApiKey).length === 0
    ) {
      return;
    }
    if (officialTrailerSongs.length > 0) return;

    const controller = new AbortController();
    void searchYouTubeOfficialTrailerOrSongs(
      cleanTitleForSearch,
      session.mediaItem?.year,
      youtubeApiKey,
      controller.signal,
      hindiUrduMovieContext || isHindiUrduAudioSelected,
      {
        audioLanguage: selectedAudioLang,
        isSouthIndian: isSouthIndianContext,
        isDrama: isDramaSession,
      }
    )
      .then((clips) => {
        if (controller.signal.aborted || clips.length === 0) return;
        const valid = clips.filter((v) => !failedYtIdsRef.current.has(v.videoId));
        if (valid.length > 0) {
          setOfficialTrailerSongs(valid);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [
    session.isCustomStream,
    isMusicSession,
    cleanTitleForSearch,
    session.mediaItem?.year,
    youtubeApiKey,
    hindiUrduMovieContext,
    isHindiUrduAudioSelected,
    selectedAudioLang,
    isSouthIndianContext,
    isDramaSession,
    officialTrailerSongs.length,
  ]);

  // Parallel TMDB Recommendations + Trakt Related Titles for "Related Movies & Dramas" carousel
  useEffect(() => {
    if (session.isCustomStream || isMusicSession || !cleanTitleForSearch) {
      setRelatedItems([]);
      setRelatedLoading(false);
      return;
    }

    const controller = new AbortController();
    setRelatedLoading(true);

    const tmdbPromise = tmdbApiKey
      ? fetchTmdbRecommendations({
          tmdbId: session.mediaItem?.tmdbId,
          title: cleanTitleForSearch,
          mediaType: isDramaSession ? 'tv' : 'movie',
          apiKey: tmdbApiKey,
          signal: controller.signal,
          limit: 12,
        }).catch(() => [] as MediaItem[])
      : Promise.resolve<MediaItem[]>([]);

    const traktPromise =
      getTraktKeyPool(traktClientId).length > 0
        ? fetchTraktRelatedTitles({
            title: cleanTitleForSearch,
            kind: isDramaSession ? 'show' : 'movie',
            customClientId: traktClientId,
            limit: 10,
            signal: controller.signal,
          })
            .then((items) => items.map(mapTraktItemToMediaItem))
            .catch(() => [] as MediaItem[])
        : Promise.resolve<MediaItem[]>([]);

    void Promise.allSettled([tmdbPromise, traktPromise])
      .then(([tmdbRes, traktRes]) => {
        if (controller.signal.aborted) return;
        const combined = new Map<string, MediaItem>();
        const pushUnique = (item: MediaItem) => {
          const normTitle = item.title.trim().toLowerCase();
          if (normTitle === cleanTitleForSearch.trim().toLowerCase()) return;
          const key = `${normTitle}|${item.year}`;
          if (!combined.has(key)) combined.set(key, item);
        };
        if (tmdbRes.status === 'fulfilled') tmdbRes.value.forEach(pushUnique);
        if (traktRes.status === 'fulfilled') traktRes.value.forEach(pushUnique);
        setRelatedItems(Array.from(combined.values()).slice(0, 14));
      })
      .finally(() => {
        if (!controller.signal.aborted) setRelatedLoading(false);
      });

    return () => controller.abort();
  }, [
    session.isCustomStream,
    isMusicSession,
    session.mediaItem?.tmdbId,
    cleanTitleForSearch,
    isDramaSession,
    tmdbApiKey,
    traktClientId,
  ]);

  // Fastest-Source-Wins Parallel API Racing (YouTube + Internet Archive + Dailymotion + Vimeo + TMDB/OMDb Runtime)
  // Fires ALL sources simultaneously at t=0, uses Promise.any so the FIRST valid full-length stream plays immediately,
  // caches verified winning streams in memory & localStorage for 0ms repeat loads, and preserves strict >=60m & >=75% runtime rules.
  useEffect(() => {
    if (playMode !== 'full' || session.isCustomStream || isMusicSession) {
      return;
    }

    const winnerCacheKey =
      !isCollectionOrStarSearch && channelPreset === 'auto'
        ? `stream:winner:v2:${isMovieSession ? 'm' : isDramaSession ? 'd' : 'o'}:${selectedAudioLang}:${officialHindiUrduOnly ? 'hu' : 'all'}:${session.mediaItem?.year ?? 'any'}:${(cleanTitleForSearch || session.title).toLowerCase()}`
        : null;

    type CachedStreamWinner =
      | { source: 'youtube'; video: YouTubeLongVideo; runtimeMinutes: number | null }
      | { source: 'archive'; identifier: string; mp4Url: string; title: string; year: number; runtimeMinutes: number | null }
      | { source: 'dailymotion'; video: DailymotionVideo; runtimeMinutes: number | null }
      | { source: 'vimeo'; video: VimeoVideo; runtimeMinutes: number | null };

    // 0ms instant replay from memory/localStorage cache on revisit/tab switch
    if (winnerCacheKey && !selectedYtLongId && !activeDirectUrl && !activeDmId && !activeVimeoId) {
      const cachedWinner = getCached<CachedStreamWinner>(winnerCacheKey);
      if (cachedWinner) {
        if (cachedWinner.runtimeMinutes) {
          setOfficialRuntimeMinutes(cachedWinner.runtimeMinutes);
          if (runtimeLookupKey) setRuntimeResolvedKey(runtimeLookupKey);
        }
        if (cachedWinner.source === 'youtube' && !failedYtIdsRef.current.has(cachedWinner.video.videoId)) {
          setYtLongMatches((prev) => (prev.length > 0 ? prev : [cachedWinner.video]));
          setSelectedYtLongId(cachedWinner.video.videoId);
          setYtEmbedError(null);
          setYtLoading(false);
          reportStreamSource('YouTube');
          return;
        }
        if (cachedWinner.source === 'archive' && !failedArchiveIdsRef.current.has(cachedWinner.identifier)) {
          setActiveArchiveId(cachedWinner.identifier);
          setActiveDirectUrl(cachedWinner.mp4Url);
          setActiveSubtitle(`${cachedWinner.year} · Internet Archive Direct MP4 (${selectedQuality.badge})`);
          setYtEmbedError(null);
          setYtLoading(false);
          setIsCopyrightLockedRelease(false);
          setPlayMode('mp4');
          reportStreamSource('Archive.org MP4');
          return;
        }
        if (cachedWinner.source === 'dailymotion' && !failedDmIdsRef.current.has(cachedWinner.video.id)) {
          dmMatchesRef.current = [cachedWinner.video];
          setDmMatches([cachedWinner.video]);
          setActiveDmId(cachedWinner.video.id);
          setActiveSubtitle(`${cachedWinner.video.durationLabel} · ${cachedWinner.video.ownerName} · Dailymotion`);
          setYtEmbedError(null);
          setYtLoading(false);
          setIsCopyrightLockedRelease(false);
          setPlayMode('dailymotion');
          reportStreamSource('Dailymotion');
          return;
        }
        // Only replay a cached Vimeo winner for non-movie items; full movies prioritize YouTube / Archive.org / Dailymotion first
        if (
          cachedWinner.source === 'vimeo' &&
          !isMovieOrDramaFull &&
          !failedVimeoIdsRef.current.has(cachedWinner.video.id)
        ) {
          vimeoMatchesRef.current = [cachedWinner.video];
          setVimeoMatches([cachedWinner.video]);
          setActiveVimeoId(cachedWinner.video.id);
          setActiveSubtitle(
            `${cachedWinner.video.durationLabel} · ${cachedWinner.video.qualityLabel ?? 'HD'} · ${cachedWinner.video.ownerName} · Vimeo`
          );
          setYtEmbedError(null);
          setYtLoading(false);
          setIsCopyrightLockedRelease(false);
          setPlayMode('vimeo');
          reportStreamSource('Vimeo HD');
          return;
        }
      }
    }

    const validInitialMatches =
      session.initialYtMatches && session.initialYtMatches.length > 0
        ? session.initialYtMatches
            .filter((v) => {
              if (!isGenuineRealVideo({ title: v.title, channelTitle: v.channelTitle })) {
                return false;
              }
              if (v.embeddable === false) return false;
              if (!isMovieOrDramaFull) return true;
              if (
                isDisallowedFullMovieUpload({
                  title: v.title,
                  channelTitle: v.channelTitle,
                })
              ) {
                return false;
              }
              if (isFakePartOneLoop(v.title, expectedTitleForMatch)) return false;
              if (
                !verifyReleaseYear(session.mediaItem?.year, v.title, {
                  publishedAt: v.publishedAt,
                }).ok
              ) {
                return false;
              }
              const floorMin = isMovieSession
                ? computeMovieMinDurationSeconds(effectiveOfficialRuntimeMinutes, 2700)
                : isDramaSession
                  ? 900
                  : 0;
              if (typeof v.durationSeconds !== 'number' || v.durationSeconds < floorMin) {
                return false;
              }
              if (!v.isOfficialVerified) {
                return false;
              }
              if (
                selectedAudioLang !== 'auto' &&
                !verifyAudioLanguage(
                  { title: v.title, channelTitle: v.channelTitle },
                  selectedAudioLang,
                  {
                    isSouthIndian: isSouthIndianContext,
                    requireDubbedForSouth: isSouthIndianContext && isMovieSession,
                    isDrama: isDramaSession,
                  }
                ).ok
              ) {
                return false;
              }
              return true;
            })
            .sort((a, b) => {
              if (selectedAudioLang !== 'auto') {
                const langDiff =
                  verifyAudioLanguage(
                    { title: b.title, channelTitle: b.channelTitle },
                    selectedAudioLang,
                    { isSouthIndian: isSouthIndianContext, isDrama: isDramaSession }
                  ).scoreDelta -
                  verifyAudioLanguage(
                    { title: a.title, channelTitle: a.channelTitle },
                    selectedAudioLang,
                    { isSouthIndian: isSouthIndianContext, isDrama: isDramaSession }
                  ).scoreDelta;
                if (langDiff !== 0) return langDiff;
              }
              if (!isMovieSession) return 0;
              return (
                scoreDurationProximity(b.durationSeconds ?? 0, effectiveOfficialRuntimeMinutes) -
                scoreDurationProximity(a.durationSeconds ?? 0, effectiveOfficialRuntimeMinutes)
              );
            })
        : [];

    // Instant play if opened directly from a Global Category Tab with verified matches & runtime already known
    if (
      validInitialMatches.length > 0 &&
      channelPreset === 'auto' &&
      !selectedYtLongId &&
      (!isMovieSession || isRuntimeCheckReady)
    ) {
      const preferred =
        (isMovieSession && effectiveOfficialRuntimeMinutes
          ? validInitialMatches[0]
          : session.youtubeId
            ? validInitialMatches.find((v) => v.videoId === session.youtubeId)
            : undefined) ?? validInitialMatches[0];
      if (preferred) {
        setYtLongMatches(validInitialMatches);
        setSelectedYtLongId(preferred.videoId);
        setYtEmbedError(null);
        reportStreamSource('YouTube');
        return;
      }
    }
    if (validInitialMatches.length > 0 && channelPreset === 'auto' && selectedYtLongId) {
      return;
    }

    setYtEmbedError(null);
    setIsCopyrightLockedRelease(false);
    preResolvedArchiveRef.current = null;
    dmMatchesRef.current = [];
    vimeoMatchesRef.current = [];
    autoFallbackTriggeredRef.current = false;
    triedArchiveFallbackRef.current = false;
    triedDmFallbackRef.current = false;
    triedVimeoFallbackRef.current = false;
    setYtLongMatches([]);
    setYtLoading(true);
    setSelectedYtLongId(null);

    const controller = new AbortController();
    let winnerChosen = false;

    // 1. Fire TMDB + OMDb official runtime lookup SIMULTANEOUSLY with all 4 stream sources (no serial delay!)
    const runtimePromise: Promise<number | null> = runtimeLookupKey
      ? resolveOfficialMovieRuntime({
          title: cleanTitleForSearch || session.title,
          year: session.mediaItem?.year,
          tmdbId: session.mediaItem?.tmdbId,
          mediaType: session.mediaItem?.mediaType ?? 'movie',
          tmdbApiKey,
          omdbApiKey,
          signal: controller.signal,
        })
          .then((res) => {
            if (!controller.signal.aborted) {
              setOfficialRuntimeMinutes(res.runtimeMinutes);
              setRuntimeResolvedKey(runtimeLookupKey);
            }
            return res.runtimeMinutes;
          })
          .catch(() => {
            if (!controller.signal.aborted) {
              setRuntimeResolvedKey(runtimeLookupKey);
            }
            return null;
          })
      : Promise.resolve(effectiveOfficialRuntimeMinutes);

    // Soft-cap metadata runtime wait at 1800ms so slow TMDB/OMDb never stalls a ready 60m+ stream
    const fastRuntimePromise = Promise.race<number | null>([
      runtimePromise,
      new Promise<number | null>((resolve) => {
        window.setTimeout(() => resolve(effectiveOfficialRuntimeMinutes), 1800);
      }),
    ]);

    const initialFloorSeconds = isMovieSession ? 2700 : isDramaSession ? 900 : 0;

    const getStrictMinSeconds = (rt: number | null) =>
      isMovieSession ? computeMovieMinDurationSeconds(rt, 2700) : initialFloorSeconds;

    const applyWinner = (winner: CachedStreamWinner) => {
      if (winnerChosen || controller.signal.aborted) return;
      winnerChosen = true;
      if (winnerCacheKey && !(isMovieOrDramaFull && winner.source === 'vimeo')) {
        setCached(winnerCacheKey, winner, 30 * 60 * 1000);
      }
      setYtLoading(false);
      setYtEmbedError(null);
      setIsCopyrightLockedRelease(false);

      if (winner.source === 'youtube') {
        setSelectedYtLongId(winner.video.videoId);
        reportStreamSource('YouTube');
        return;
      }
      if (winner.source === 'archive') {
        setActiveArchiveId(winner.identifier);
        setActiveDirectUrl(winner.mp4Url);
        setActiveSubtitle(
          `${winner.year} · Internet Archive Direct MP4 (${selectedQuality.badge})`
        );
        setPlayMode('mp4');
        reportStreamSource('Archive.org MP4');
        setYtFallbackNotice(
          isPublicDomainOrClassic
            ? 'Playing full-length restored classic stream directly from Internet Archive (archive.org).'
            : 'Fastest verified full-length source ready: Archive.org Direct MP4.'
        );
        return;
      }
      if (winner.source === 'dailymotion') {
        setActiveDmId(winner.video.id);
        setActiveSubtitle(
          `${winner.video.durationLabel} · ${winner.video.ownerName} · Dailymotion`
        );
        setPlayMode('dailymotion');
        reportStreamSource('Dailymotion');
        setYtFallbackNotice(
          'Fastest verified full-length source ready: Dailymotion.'
        );
        return;
      }
      setActiveVimeoId(winner.video.id);
      setActiveSubtitle(
        `${winner.video.durationLabel} · ${winner.video.qualityLabel ?? 'HD'} · ${winner.video.ownerName} · Vimeo`
      );
      setPlayMode('vimeo');
      reportStreamSource('Vimeo HD');
      setYtFallbackNotice(
        'Fastest verified full-length source ready: Vimeo HD.'
      );
    };

    const arcKind: 'all' | 'movie' | 'cartoon' =
      session.mediaItem?.category === 'cartoon'
        ? 'cartoon'
        : isMovieOrDramaFull
          ? 'movie'
          : 'all';
    const arcTitle = requestedExactTitle || cleanRequestedTitle(session.title) || activeTitle;
    const primaryArcQuery =
      isHindiUrduAudioSelected && isMovieOrDramaFull
        ? `${arcTitle} Hindi dubbed full movie`
        : hindiUrduMovieContext && isMovieOrDramaFull
          ? `${arcTitle} Hindi full movie`
          : arcTitle;
    const arcSearchOpts = {
      expectedYear: session.mediaItem?.year,
      expectedTitle: expectedTitleForMatch,
      audioLanguage: selectedAudioLang,
      isSouthIndian: isSouthIndianContext,
      isDrama: isDramaSession,
    };
    const dmQuery = session.customSearchQuery?.trim() || buildDmQueryForTitle();
    const dmOptions = {
      expectedTitle: expectedTitleForMatch,
      minDurationSeconds: initialFloorSeconds,
      releaseYear: session.mediaItem?.year,
      audioLanguage: selectedAudioLang,
      isSouthIndian: isSouthIndianContext,
      isDrama: isDramaSession,
    };
    const ytSearchOpts = {
      isMusic: isMusicSearch,
      videoDuration: isMovieOrDramaFull ? ('long' as const) : undefined,
      minDurationSeconds: initialFloorSeconds,
      expectedTitle: expectedTitleForMatch,
      releaseYear: session.mediaItem?.year,
      audioLanguage: selectedAudioLang,
      isSouthIndian: isSouthIndianContext,
      isDrama: isDramaSession,
    };

    // 2. Internet Archive racer
    const archiveRace = (async (): Promise<CachedStreamWinner> => {
      let hits = await searchArchiveOrgSafe(
        primaryArcQuery,
        arcKind,
        controller.signal,
        arcSearchOpts
      );
      if (hits.length === 0 && primaryArcQuery !== arcTitle && !controller.signal.aborted) {
        hits = await searchArchiveOrgSafe(arcTitle, arcKind, controller.signal, arcSearchOpts);
      }
      if (controller.signal.aborted || hits.length === 0) throw new Error('no-archive');
      setArchiveMatches(hits);
      const rt = await fastRuntimePromise;
      if (controller.signal.aborted) throw new Error('aborted');
      const strictMin = getStrictMinSeconds(rt);
      for (const candidate of hits.slice(0, 4)) {
        if (controller.signal.aborted) throw new Error('aborted');
        const verified = await resolveArchiveMp4Verified(
          candidate.identifier,
          selectedQuality.tier,
          strictMin,
          rt
        );
        if (verified?.url) {
          preResolvedArchiveRef.current = {
            identifier: candidate.identifier,
            mp4Url: verified.url,
            title: candidate.title,
            year: candidate.year,
          };
          return {
            source: 'archive',
            identifier: candidate.identifier,
            mp4Url: verified.url,
            title: candidate.title,
            year: candidate.year,
            runtimeMinutes: rt,
          };
        }
      }
      throw new Error('no-archive-mp4');
    })();

    // 3. Dailymotion racer
    const dmRace = (async (): Promise<CachedStreamWinner> => {
      let dmRes = await searchDailymotionDirect(dmQuery, controller.signal, 10, dmOptions);
      if (controller.signal.aborted) throw new Error('aborted');
      if ((dmRes.error || dmRes.videos.length === 0) && requestedExactTitle) {
        dmRes = await searchDailymotionDirect(
          requestedExactTitle,
          controller.signal,
          10,
          dmOptions
        );
      }
      if (controller.signal.aborted || dmRes.error || dmRes.videos.length === 0) {
        throw new Error('no-dm');
      }
      const rt = await fastRuntimePromise;
      if (controller.signal.aborted) throw new Error('aborted');
      const strictMin = getStrictMinSeconds(rt);
      const valid = dmRes.videos
        .filter((v) => v.durationSeconds >= strictMin)
        .sort((a, b) =>
          isMovieSession
            ? scoreDurationProximity(b.durationSeconds, rt) -
              scoreDurationProximity(a.durationSeconds, rt)
            : 0
        );
      if (valid.length === 0) throw new Error('dm-too-short');
      dmMatchesRef.current = valid;
      setDmMatches(valid);
      return { source: 'dailymotion', video: valid[0], runtimeMinutes: rt };
    })();

    // 4. Vimeo HD racer
    const vimeoRace = (async (): Promise<CachedStreamWinner> => {
      if (getVimeoTokenPool(vimeoToken).length === 0 || !(requestedExactTitle || fullSearchQuery)) {
        throw new Error('no-vimeo-key');
      }
      const vRes = await searchVimeoSafeVideos(
        requestedExactTitle || fullSearchQuery,
        vimeoToken,
        controller.signal,
        10,
        is4KSelected,
        expectedTitleForMatch || undefined,
        {
          minDurationSeconds: initialFloorSeconds,
          releaseYear: session.mediaItem?.year,
          audioLanguage: selectedAudioLang,
          isSouthIndian: isSouthIndianContext,
          isDrama: isDramaSession,
        }
      );
      if (controller.signal.aborted || vRes.error || vRes.videos.length === 0) {
        throw new Error('no-vimeo');
      }
      const rt = await fastRuntimePromise;
      if (controller.signal.aborted) throw new Error('aborted');
      const strictMin = getStrictMinSeconds(rt);
      const valid = vRes.videos
        .filter((v) => v.durationSeconds >= strictMin)
        .sort((a, b) =>
          isMovieSession
            ? scoreDurationProximity(b.durationSeconds, rt) -
              scoreDurationProximity(a.durationSeconds, rt)
            : 0
        );
      if (valid.length === 0) throw new Error('vimeo-too-short');
      vimeoMatchesRef.current = valid;
      setVimeoMatches(valid);
      return { source: 'vimeo', video: valid[0], runtimeMinutes: rt };
    })();

    // 5. YouTube Data API racer (with multi-key rotation)
    const ytRace = (async (): Promise<CachedStreamWinner> => {
      if (getYoutubeKeyPool(youtubeApiKey).length === 0) {
        throw new Error('no-yt-key');
      }
      const res = await searchYouTubeLongVideos(
        fullSearchQuery,
        youtubeApiKey,
        controller.signal,
        20,
        ytSearchOpts
      );
      if (controller.signal.aborted) throw new Error('aborted');
      let usable = res.videos.filter(
        (v) => !failedYtIdsRef.current.has(v.videoId) && v.embeddable !== false
      );

      if (
        usable.length === 0 &&
        secondaryHindiYouTubeQuery &&
        secondaryHindiYouTubeQuery.toLowerCase() !== fullSearchQuery.toLowerCase() &&
        !controller.signal.aborted
      ) {
        const secondRes = await searchYouTubeLongVideos(
          secondaryHindiYouTubeQuery,
          youtubeApiKey,
          controller.signal,
          20,
          ytSearchOpts
        );
        if (controller.signal.aborted) throw new Error('aborted');
        usable = secondRes.videos.filter(
          (v) => !failedYtIdsRef.current.has(v.videoId) && v.embeddable !== false
        );
      }

      const rt = await fastRuntimePromise;
      if (controller.signal.aborted) throw new Error('aborted');
      const strictMin = getStrictMinSeconds(rt);
      const valid = usable
        .filter((v) => (v.durationSeconds ?? 0) >= strictMin)
        .sort((a, b) =>
          isMovieSession
            ? scoreDurationProximity(b.durationSeconds ?? 0, rt) -
              scoreDurationProximity(a.durationSeconds ?? 0, rt)
            : 0
        );
      if (valid.length === 0) throw new Error('no-yt-match');
      setYtLongMatches(valid);
      const preferredOfficial = officialHindiUrduOnly
        ? valid.find((v) => v.isOfficialVerified && (v.durationSeconds ?? 0) >= strictMin)
        : null;
      return { source: 'youtube', video: preferredOfficial ?? valid[0], runtimeMinutes: rt };
    })();

    // Keep background promise so manual fallback buttons reuse finished lookups instantaneously
    parallelLookupRef.current = Promise.allSettled([
      archiveRace,
      dmRace,
      vimeoRace,
      ytRace,
    ]).then(() => {});

    // When a user selects a specific channel preset (e.g. Goldmines / Shemaroo), prioritize YouTube first,
    // then fast embeddable sources (Archive.org / Dailymotion), and Vimeo only as last resort.
    if (channelPreset !== 'auto' && getYoutubeKeyPool(youtubeApiKey).length > 0) {
      void ytRace
        .then((ytWin) => applyWinner(ytWin))
        .catch(() =>
          Promise.any([archiveRace, dmRace])
            .then((altWin) => applyWinner(altWin))
            .catch(() =>
              vimeoRace
                .then((vimWin) => applyWinner(vimWin))
                .catch(() => {
                  if (!controller.signal.aborted && !winnerChosen) {
                    autoFallbackTriggeredRef.current = true;
                    void triggerSmartFallbackToDailymotionOrArchive(
                      'No verified full-length stream matched this preset.',
                      controller.signal
                    );
                  }
                })
            )
        )
        .finally(() => {
          if (!controller.signal.aborted) setYtLoading(false);
        });
      return () => controller.abort();
    }

    // FASTEST RELIABLE SOURCE WINS: race YouTube, Archive.org, and Dailymotion first!
    // Restricted Vimeo links are used strictly as a last-resort backup if all 3 primary sources fail.
    void Promise.any([ytRace, archiveRace, dmRace])
      .then((winner) => {
        applyWinner(winner);
      })
      .catch(() =>
        vimeoRace
          .then((vimWin) => {
            applyWinner(vimWin);
          })
          .catch(() => {
            if (controller.signal.aborted || winnerChosen) return;
            setYtLoading(false);
            autoFallbackTriggeredRef.current = true;
            void triggerSmartFallbackToDailymotionOrArchive(
              'No verified official full-length stream matched the title, year, and runtime across all sources.',
              controller.signal
            );
          })
      );

    return () => controller.abort();
  }, [
    playMode,
    fullSearchQuery,
    secondaryHindiYouTubeQuery,
    hindiUrduMovieContext,
    officialHindiUrduOnly,
    selectedAudioLang,
    isSouthIndianContext,
    isHindiUrduAudioSelected,
    activeAudioLangOption.dramaSuffix,
    activeAudioLangOption.querySuffix,
    youtubeApiKey,
    vimeoToken,
    tmdbApiKey,
    omdbApiKey,
    session.isCustomStream,
    session.initialYtMatches,
    session.youtubeId,
    session.mediaItem?.year,
    session.mediaItem?.tmdbId,
    session.mediaItem?.mediaType,
    channelPreset,
    isMusicSession,
    isMusicSearch,
    isMovieOrDramaFull,
    isPublicDomainOrClassic,
    isMovieSession,
    isDramaSession,
    isCollectionOrStarSearch,
    runtimeLookupKey,
    expectedTitleForMatch,
    cleanTitleForSearch,
  ]);

  const handleYouTubeEmbedError = (failedId: string, reason: string, errorCode = 0) => {
    failedYtIdsRef.current.add(failedId);

    // 1) Automatically play the next matching embeddable video in the list
    if (playMode === 'full') {
      const nextMatch = ytLongMatches.find(
        (v) => !failedYtIdsRef.current.has(v.videoId) && v.embeddable !== false
      );
      if (nextMatch) {
        setSelectedYtLongId(nextMatch.videoId);
        setYtEmbedError(null);
        setYtFallbackNotice(
          `Video unavailable${errorCode > 0 ? ` (${errorCode})` : ''} — automatically playing the next matching video.`
        );
        return;
      }
    }

    // 2) If no embeddable YouTube video remains, cascade automatically to Archive.org MP4 -> Dailymotion
    void triggerSmartFallbackToDailymotionOrArchive(reason);
  };

  // Auto-skip if a selected YouTube video has embeddable === false so users never stall on a blocked embed
  useEffect(() => {
    if (
      playMode === 'full' &&
      !ytLoading &&
      activeYtLongMatch &&
      activeYtLongMatch.embeddable === false
    ) {
      handleYouTubeEmbedError(
        activeYtLongMatch.videoId,
        'This YouTube upload restricts embedding.'
      );
    }
  }, [playMode, ytLoading, activeYtLongMatch?.videoId, activeYtLongMatch?.embeddable]);

  const switchToNextAvailableSource = async (
    failedSource: 'mp4' | 'dailymotion' | 'vimeo' | 'full',
    reason: string,
    toastMessage = 'Switching to faster server...'
  ) => {
    clearPlaybackTimeout();
    setStreamError(null);
    setYtEmbedError(null);

    if (failedSource === 'full' && selectedYtLongId) {
      failedYtIdsRef.current.add(selectedYtLongId);
    } else if (failedSource === 'mp4' && activeArchiveId) {
      failedArchiveIdsRef.current.add(activeArchiveId);
    } else if (failedSource === 'dailymotion' && activeDmId) {
      failedDmIdsRef.current.add(activeDmId);
    } else if (failedSource === 'vimeo' && activeVimeoId) {
      failedVimeoIdsRef.current.add(activeVimeoId);
    }

    showDownloadToast(toastMessage);

    // Priority 1: Next embeddable YouTube full-length match
    const nextYt = ytLongMatches.find(
      (v) => !failedYtIdsRef.current.has(v.videoId) && v.embeddable !== false
    );
    if (nextYt) {
      setSelectedYtLongId(nextYt.videoId);
      setPlayMode('full');
      reportStreamSource('YouTube');
      setYtFallbackNotice(`${toastMessage} Switched to YouTube.`);
      return;
    }

    // Priority 2: Next Internet Archive direct MP4 (pre-resolved or verified candidate)
    if (
      preResolvedArchiveRef.current &&
      !failedArchiveIdsRef.current.has(preResolvedArchiveRef.current.identifier)
    ) {
      const pre = preResolvedArchiveRef.current;
      setActiveArchiveId(pre.identifier);
      setActiveDirectUrl(pre.mp4Url);
      setActiveSubtitle(`${pre.year} · Internet Archive MP4 (${selectedQuality.badge})`);
      setIsCopyrightLockedRelease(false);
      setPlayMode('mp4');
      reportStreamSource('Archive.org MP4');
      setYtFallbackNotice(`${toastMessage} Switched to Archive.org MP4.`);
      return;
    }
    const nextArchive = archiveMatches.find(
      (item) => !failedArchiveIdsRef.current.has(item.identifier)
    );
    if (nextArchive) {
      const verified = await resolveArchiveMp4Verified(
        nextArchive.identifier,
        selectedQuality.tier,
        fullModeMinDurationSeconds,
        effectiveOfficialRuntimeMinutes
      );
      if (verified?.url) {
        setActiveArchiveId(nextArchive.identifier);
        setActiveDirectUrl(verified.url);
        setActiveSubtitle(
          `${nextArchive.year} · Internet Archive MP4 (${selectedQuality.badge})`
        );
        setIsCopyrightLockedRelease(false);
        setPlayMode('mp4');
        reportStreamSource('Archive.org MP4');
        setYtFallbackNotice(`${toastMessage} Switched to Archive.org MP4.`);
        return;
      }
      failedArchiveIdsRef.current.add(nextArchive.identifier);
    }

    // Priority 3: Next Dailymotion verified match
    const dmPool = dmMatchesRef.current.length > 0 ? dmMatchesRef.current : dmMatches;
    const nextDm = dmPool.find((d) => !failedDmIdsRef.current.has(d.id));
    if (nextDm) {
      setDmMatches(dmPool);
      setActiveDmId(nextDm.id);
      setActiveSubtitle(`${nextDm.durationLabel} · ${nextDm.ownerName} · Dailymotion`);
      setIsCopyrightLockedRelease(false);
      setPlayMode('dailymotion');
      reportStreamSource('Dailymotion');
      setYtFallbackNotice(`${toastMessage} Switched to Dailymotion.`);
      return;
    }

    // Last resort: search remaining sources via smart fallback (which respects failed sets & ends honestly if none exist)
    if (!triedArchiveFallbackRef.current || !triedDmFallbackRef.current) {
      setYtFallbackNotice(toastMessage);
      await triggerSmartFallbackToDailymotionOrArchive(reason);
      return;
    }

    // Priority 4: Next Vimeo HD match (only if primary 3 sources are exhausted)
    const vimeoPool =
      vimeoMatchesRef.current.length > 0 ? vimeoMatchesRef.current : vimeoMatches;
    const nextVimeo = vimeoPool.find((v) => !failedVimeoIdsRef.current.has(v.id));
    if (nextVimeo) {
      setVimeoMatches(vimeoPool);
      setActiveVimeoId(nextVimeo.id);
      setActiveSubtitle(
        `${nextVimeo.durationLabel} · ${nextVimeo.qualityLabel ?? 'HD'} · ${nextVimeo.ownerName} · Vimeo`
      );
      setIsCopyrightLockedRelease(false);
      setPlayMode('vimeo');
      reportStreamSource('Vimeo HD');
      setYtFallbackNotice(`${toastMessage} Switched to Vimeo HD.`);
      return;
    }

    // All known sources failed or timed out — show honest unavailability
    setYtFallbackNotice(null);
    setPlayMode('full');
    await triggerSmartFallbackToDailymotionOrArchive(reason);
  };

  handlePlaybackStalledRef.current = (failedSource, reason) => {
    void switchToNextAvailableSource(failedSource, reason, 'Switching to faster server...');
  };

  // Listen to Vimeo & Dailymotion postMessage API events for real playback readiness / error detection
  useEffect(() => {
    if (session.isCustomStream || (playMode !== 'vimeo' && playMode !== 'dailymotion')) {
      return;
    }
    const onMessage = (event: MessageEvent) => {
      const origin = String(event.origin || '');
      let payload: Record<string, unknown> | null = null;
      if (typeof event.data === 'string') {
        if (event.data.startsWith('{')) {
          try {
            payload = JSON.parse(event.data) as Record<string, unknown>;
          } catch {
            payload = null;
          }
        } else if (origin.includes('dailymotion.com')) {
          const parsed = new URLSearchParams(event.data);
          const ev = parsed.get('event');
          if (ev) payload = { event: ev };
        }
      } else if (event.data && typeof event.data === 'object') {
        payload = event.data as Record<string, unknown>;
      }
      if (!payload) return;

      const evName = String(payload.event || payload.method || '').toLowerCase();
      if (playMode === 'vimeo' && origin.includes('vimeo.com')) {
        if (evName === 'ready') {
          const frame = embedIframeRef.current;
          if (frame?.contentWindow) {
            ['play', 'playing', 'loaded', 'bufferend', 'error'].forEach((evt) => {
              try {
                frame.contentWindow?.postMessage(
                  JSON.stringify({ method: 'addEventListener', value: evt }),
                  'https://player.vimeo.com'
                );
              } catch {
                // ignore cross-origin postMessage errors
              }
            });
          }
        }
        if (
          evName === 'play' ||
          evName === 'playing' ||
          evName === 'loaded' ||
          evName === 'bufferend' ||
          evName === 'timeupdate'
        ) {
          markPlaybackReady();
        } else if (evName === 'error') {
          handlePlaybackStalledRef.current?.(
            'vimeo',
            'Vimeo embed is restricted or failed to play.'
          );
        }
      } else if (playMode === 'dailymotion' && origin.includes('dailymotion.com')) {
        if (
          evName === 'apiready' ||
          evName === 'playback_ready' ||
          evName === 'video_start' ||
          evName === 'play' ||
          evName === 'playing' ||
          evName === 'durationchange' ||
          evName === 'timeupdate'
        ) {
          markPlaybackReady();
        } else if (evName === 'error') {
          handlePlaybackStalledRef.current?.(
            'dailymotion',
            'Dailymotion video failed to play.'
          );
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [playMode, session.isCustomStream]);

  // Strict 5-second playback readiness timeout for Vimeo, Dailymotion & Archive.org/MP4
  useEffect(() => {
    clearPlaybackTimeout();
    playbackReadyRef.current = false;

    if (session.isCustomStream) return;
    const shouldWatchVimeo = playMode === 'vimeo' && Boolean(activeVimeoId) && !vimeoLoading;
    const shouldWatchDm = playMode === 'dailymotion' && Boolean(activeDmId) && !dmLoading;
    const shouldWatchMp4 = playMode === 'mp4' && Boolean(activeDirectUrl) && !archiveLoading;

    if (!shouldWatchVimeo && !shouldWatchDm && !shouldWatchMp4) return;

    const activeKind: 'vimeo' | 'dailymotion' | 'mp4' = shouldWatchVimeo
      ? 'vimeo'
      : shouldWatchDm
        ? 'dailymotion'
        : 'mp4';

    playbackTimeoutRef.current = window.setTimeout(() => {
      if (!playbackReadyRef.current) {
        handlePlaybackStalledRef.current?.(
          activeKind,
          `${activeKind === 'vimeo' ? 'Vimeo' : activeKind === 'dailymotion' ? 'Dailymotion' : 'Direct MP4'} did not start playing within 3 seconds.`
        );
      }
    }, 3000);

    return () => {
      clearPlaybackTimeout();
    };
  }, [
    playMode,
    activeVimeoId,
    vimeoLoading,
    activeDmId,
    dmLoading,
    activeDirectUrl,
    archiveLoading,
    session.isCustomStream,
  ]);

  const handleChangeAudioLanguage = (nextLang: AudioLanguagePreference) => {
    const meta = getAudioLanguageOption(nextLang);
    setSelectedAudioLang(nextLang);
    setOfficialHindiUrduOnly(nextLang === 'hi_ur' || nextLang === 'hi' || nextLang === 'ur');
    setYtEmbedError(null);
    setDmNotice(null);
    setArchiveNotice(null);
    setVimeoNotice(null);
    setYtLongMatches([]);
    setSelectedYtLongId(null);
    if (!session.isCustomStream) {
      setActiveDirectUrl(undefined);
      setActiveArchiveId(null);
      setActiveDmId(null);
      setActiveVimeoId(null);
      setPlayMode('full');
    }
    failedYtIdsRef.current.clear();
    failedDmIdsRef.current.clear();
    failedArchiveIdsRef.current.clear();
    failedVimeoIdsRef.current.clear();
    preResolvedArchiveRef.current = null;
    dmMatchesRef.current = [];
    vimeoMatchesRef.current = [];
    showDownloadToast(`Switching audio to ${meta.label}...`);
    setYtFallbackNotice(`Searching verified ${meta.label} full-length stream...`);
  };

  const handleManualSwitchServer = async () => {
    setYtEmbedError(null);
    if (playMode === 'full') {
      if (selectedYtLongId) failedYtIdsRef.current.add(selectedYtLongId);
      const nextMatch = ytLongMatches.find(
        (v) => !failedYtIdsRef.current.has(v.videoId) && v.embeddable !== false
      );
      if (nextMatch) {
        setSelectedYtLongId(nextMatch.videoId);
        showDownloadToast('Switching to faster server...');
        setYtFallbackNotice('Switched to the next matching YouTube full movie server.');
        return;
      }
      showDownloadToast('Switching to faster server...');
      await triggerSmartFallbackToDailymotionOrArchive(
        'Switching from YouTube to next available source.'
      );
      return;
    }
    if (playMode === 'trailer') {
      showDownloadToast('Switching to faster server...');
      await handleSwitchToDailymotionOrArchive();
      return;
    }
    if (playMode === 'mp4') {
      await switchToNextAvailableSource('mp4', 'Manual server switch from Archive.org MP4.');
      return;
    }
    if (playMode === 'dailymotion') {
      const dmPool = dmMatchesRef.current.length > 0 ? dmMatchesRef.current : dmMatches;
      if (activeDmId) failedDmIdsRef.current.add(activeDmId);
      const nextDm = dmPool.find((d) => !failedDmIdsRef.current.has(d.id));
      if (nextDm) {
        setActiveDmId(nextDm.id);
        setActiveSubtitle(`${nextDm.durationLabel} · ${nextDm.ownerName} · Dailymotion`);
        showDownloadToast('Switching to faster server...');
        setYtFallbackNotice('Switched to the next Dailymotion server.');
        return;
      }
      // Cycle cleanly back to Source 1 (YouTube) once Dailymotion servers are cycled
      failedYtIdsRef.current.clear();
      failedDmIdsRef.current.clear();
      failedArchiveIdsRef.current.clear();
      failedVimeoIdsRef.current.clear();
      setPlayMode('full');
      reportStreamSource('YouTube');
      showDownloadToast('Switching to faster server...');
      setYtFallbackNotice('Switched back to Source 1 (Official YouTube).');
      return;
    }
    if (playMode === 'vimeo') {
      await switchToNextAvailableSource('vimeo', 'Manual server switch from Vimeo.');
      return;
    }
    setPlayMode('full');
    reportStreamSource('YouTube');
  };

  // 1-click recovery action cycling through Archive.org / Dailymotion / Official Trailer
  const handleSwitchToDailymotionOrArchive = async () => {
    setYtEmbedError(null);
    setYtFallbackNotice(null);
    setDmLoading(true);
    setDmNotice(null);
    setPlayMode('dailymotion');

    if (activeDmId) {
      reportStreamSource('Dailymotion');
      setDmLoading(false);
      return;
    }

    const dmRes = await searchDailymotionDirect(
      session.customSearchQuery?.trim() || buildDmQueryForTitle(),
      undefined,
      10,
      {
        expectedTitle: expectedTitleForMatch,
        minDurationSeconds: fullModeMinDurationSeconds,
        releaseYear: session.mediaItem?.year,
        expectedRuntimeMinutes: effectiveOfficialRuntimeMinutes,
        audioLanguage: selectedAudioLang,
        isSouthIndian: isSouthIndianContext,
        isDrama: isDramaSession,
      }
    );
    setDmLoading(false);
    if (!dmRes.error && dmRes.videos.length > 0) {
      dmMatchesRef.current = dmRes.videos;
      setDmMatches(dmRes.videos);
      setActiveDmId(dmRes.videos[0].id);
      setActiveSubtitle(
        `${dmRes.videos[0].durationLabel} · ${dmRes.videos[0].ownerName} · Dailymotion`
      );
      reportStreamSource('Dailymotion');
      return;
    }

    setDmNotice(
      `No full-length (>45m) Dailymotion upload matched "${activeTitle}" yet. Switch to Official Trailer to play immediately.`
    );
  };

  // Switch immediately to the Official Trailer / Teaser / Movie Clips playlist (zero dead screens)
  const handleSwitchToTrailer = async () => {
    setYtEmbedError(null);
    setYtFallbackNotice(null);
    setDmNotice(null);
    setArchiveNotice(null);
    setVimeoNotice(null);

    const existingId = getValidOfficialTrailerId(officialTrailerSongs);
    if (existingId) {
      const picked = officialTrailerSongs.find((v) => v.videoId === existingId);
      setActiveYoutubeId(existingId);
      setActiveSubtitle(
        picked
          ? `${picked.durationLabel ? `${picked.durationLabel} · ` : ''}${picked.channelTitle} · Official Trailer & Clips`
          : `Official Trailer & Clips · ${activeAudioLangOption.label}`
      );
      setTrailerFallbackActive(true);
      setPlayMode('trailer');
      reportStreamSource('Official Trailer');
      return;
    }

    setPlayMode('trailer');
    if (getYoutubeKeyPool(youtubeApiKey).length === 0 || !cleanTitleForSearch) {
      return;
    }
    setTrailerLoading(true);
    try {
      const clips = await searchYouTubeOfficialTrailerOrSongs(
        cleanTitleForSearch,
        session.mediaItem?.year,
        youtubeApiKey,
        undefined,
        hindiUrduMovieContext || isHindiUrduAudioSelected,
        {
          audioLanguage: selectedAudioLang,
          isSouthIndian: isSouthIndianContext,
          isDrama: isDramaSession,
        }
      );
      const valid = clips.filter((v) => !failedYtIdsRef.current.has(v.videoId));
      if (valid.length > 0) {
        setOfficialTrailerSongs(valid);
        setActiveYoutubeId(valid[0].videoId);
        setActiveSubtitle(
          `${valid[0].durationLabel ? `${valid[0].durationLabel} · ` : ''}${valid[0].channelTitle} · Official Trailer & Clips`
        );
        setTrailerFallbackActive(true);
        setPlayMode('trailer');
        reportStreamSource('Official Trailer');
      } else {
        setYtEmbedError({
          videoId: 'no-trailer',
          reason: `No official trailer or clip was found for "${activeTitle}" in ${activeAudioLangOption.label}. Try switching audio language or checking Dailymotion / Archive.org.`,
        });
      }
    } finally {
      setTrailerLoading(false);
    }
  };

  // Search Internet Archive (no API key needed) for direct public-domain full MP4 copies of this title
  const handleFindArchiveMp4 = async () => {
    setYtEmbedError(null);
    setPlayMode('mp4');
    if (activeDirectUrl && activeArchiveId) {
      reportStreamSource('Archive.org MP4');
      return;
    }
    setArchiveLoading(true);
    setArchiveNotice(null);
    const kind =
      session.mediaItem?.category === 'cartoon'
        ? 'cartoon'
        : isMovieSession
          ? 'movie'
          : 'all';
    const matches = await searchArchiveOrgSafe(requestedExactTitle, kind, undefined, {
      expectedYear: session.mediaItem?.year,
      expectedTitle: expectedTitleForMatch,
      audioLanguage: selectedAudioLang,
      isSouthIndian: isSouthIndianContext,
      isDrama: isDramaSession,
    });
    setArchiveMatches(matches);
    if (matches.length === 0) {
      setArchiveNotice(
        `No public-domain Archive.org MP4 copy was found for "${activeTitle}". Switch to Official Trailer or Dailymotion to keep watching.`
      );
      setArchiveLoading(false);
      return;
    }
    for (const candidate of matches.slice(0, 4)) {
      const verified = await resolveArchiveMp4Verified(
        candidate.identifier,
        selectedQuality.tier,
        fullModeMinDurationSeconds,
        effectiveOfficialRuntimeMinutes
      );
      if (verified?.url) {
        setArchiveLoading(false);
        setActiveArchiveId(candidate.identifier);
        setActiveDirectUrl(verified.url);
        reportStreamSource('Archive.org MP4');
        setActiveSubtitle(
          `${candidate.year} · Internet Archive MP4 (${selectedQuality.badge})`
        );
        return;
      }
    }
    setArchiveLoading(false);
    setArchiveNotice(
      `No full-length playable Archive.org MP4 file was listed for "${activeTitle}". Switch to Official Trailer or Dailymotion to keep watching.`
    );
  };

  const handleSelectArchiveMatch = async (item: ArchiveItem) => {
    setArchiveLoading(true);
    setArchiveNotice(null);
    const verified = await resolveArchiveMp4Verified(
      item.identifier,
      selectedQuality.tier,
      fullModeMinDurationSeconds,
      effectiveOfficialRuntimeMinutes
    );
    setArchiveLoading(false);
    if (verified?.url) {
      setActiveArchiveId(item.identifier);
      setActiveDirectUrl(verified.url);
      reportStreamSource('Archive.org MP4');
      setActiveTitle(item.title);
      setActiveSubtitle(`${item.year} · Internet Archive MP4 (${selectedQuality.badge})`);
    } else {
      setArchiveNotice('No verified full-length playable MP4 file found for that Archive.org upload.');
    }
  };

  // Re-select Internet Archive MP4 resolution when switching quality tier
  useEffect(() => {
    if (playMode !== 'mp4' || !activeArchiveId) return;
    let cancelled = false;
    void resolveArchiveMp4Verified(
      activeArchiveId,
      selectedQuality.tier,
      fullModeMinDurationSeconds,
      effectiveOfficialRuntimeMinutes
    ).then((verified) => {
      if (cancelled || !verified?.url || verified.url === activeDirectUrl) return;
      setActiveDirectUrl(verified.url);
    });
    return () => {
      cancelled = true;
    };
  }, [playMode, activeArchiveId, selectedQuality.tier, fullModeMinDurationSeconds, effectiveOfficialRuntimeMinutes]);

  // Search Dailymotion public API (no key required) for verified full-length uploads of this title
  const handleWatchOnDailymotion = async () => {
    setYtEmbedError(null);
    setPlayMode('dailymotion');
    if (activeDmId) {
      reportStreamSource('Dailymotion');
      return;
    }
    setDmLoading(true);
    setDmNotice(null);
    const dmQuery = session.customSearchQuery?.trim() || buildDmQueryForTitle();
    const dmOptions = {
      expectedTitle: expectedTitleForMatch,
      minDurationSeconds: fullModeMinDurationSeconds,
      releaseYear: session.mediaItem?.year,
      expectedRuntimeMinutes: effectiveOfficialRuntimeMinutes,
      audioLanguage: selectedAudioLang,
      isSouthIndian: isSouthIndianContext,
      isDrama: isDramaSession,
    };
    let res = await searchDailymotionDirect(dmQuery, undefined, 10, dmOptions);
    if (!res.error && res.videos.length === 0 && requestedExactTitle) {
      res = await searchDailymotionDirect(requestedExactTitle, undefined, 10, dmOptions);
    }
    setDmLoading(false);
    if (res.error) {
      setDmNotice(res.error);
      return;
    }
    dmMatchesRef.current = res.videos;
    setDmMatches(res.videos);
    if (res.videos.length === 0) {
      setDmNotice(
        `No genuine verified full-length Dailymotion results found for "${activeTitle}". Try Source 1 (YouTube) or Source 2 (Archive.org MP4).`
      );
      return;
    }
    setActiveDmId(res.videos[0].id);
    reportStreamSource('Dailymotion');
    setActiveSubtitle(`${res.videos[0].durationLabel} · ${res.videos[0].ownerName} · Dailymotion`);
  };

  // Automatically trigger strict Dailymotion search when player opens directly in Dailymotion mode
  useEffect(() => {
    if (
      playMode !== 'dailymotion' ||
      session.isCustomStream ||
      isMusicSession ||
      activeDmId ||
      dmLoading ||
      dmMatches.length > 0 ||
      dmNotice
    ) {
      return;
    }
    void handleWatchOnDailymotion();
  }, [playMode, session.isCustomStream, isMusicSession, activeDmId, dmLoading, dmMatches.length, dmNotice]);

  const handleSelectDailymotionMatch = (vid: DailymotionVideo) => {
    setDmNotice(null);
    setActiveDmId(vid.id);
    reportStreamSource('Dailymotion');
    setActiveTitle(vid.title);
    setActiveSubtitle(`${vid.durationLabel} · ${vid.ownerName} · Dailymotion`);
  };

  // Search Vimeo API (optional Bearer token, content_rating=safe) for safe HD/4K matches
  const handleWatchOnVimeo = async (forceRefresh = false) => {
    setPlayMode('vimeo');
    if (activeVimeoId && !forceRefresh) {
      reportStreamSource('Vimeo HD');
      return;
    }
    if (getVimeoTokenPool(vimeoToken).length === 0) {
      setVimeoNotice(
        'Vimeo HD playback requires an optional VITE_VIMEO_TOKEN or access token in Settings. YouTube, Dailymotion, and Archive.org work immediately without a token.'
      );
      return;
    }
    setVimeoLoading(true);
    setVimeoNotice(null);
    const res = await searchVimeoSafeVideos(
      requestedExactTitle,
      vimeoToken,
      undefined,
      15,
      is4KSelected,
      requestedExactTitle,
      {
        minDurationSeconds: fullModeMinDurationSeconds,
        releaseYear: session.mediaItem?.year,
        expectedRuntimeMinutes: effectiveOfficialRuntimeMinutes,
        audioLanguage: selectedAudioLang,
        isSouthIndian: isSouthIndianContext,
        isDrama: isDramaSession,
      }
    );
    setVimeoLoading(false);
    if (res.error) {
      setVimeoNotice(res.error);
      return;
    }
    setVimeoMatches(res.videos);
    if (res.videos.length === 0) {
      setVimeoNotice(
        `No exact safe ${is4KSelected ? '4K/UHD' : 'HD'} Vimeo video matched "${requestedExactTitle}". Try YouTube Full-Length, Dailymotion, or Archive.org MP4.`
      );
      return;
    }
    setActiveVimeoId(res.videos[0].id);
    reportStreamSource('Vimeo HD');
    setActiveSubtitle(
      `${res.videos[0].durationLabel} · ${res.videos[0].qualityLabel ?? 'HD'} · ${res.videos[0].ownerName} · Vimeo`
    );
  };

  const handleSelectVimeoMatch = (vid: VimeoVideo) => {
    setVimeoNotice(null);
    setActiveVimeoId(vid.id);
    reportStreamSource('Vimeo HD');
    setActiveTitle(vid.title);
    setActiveSubtitle(
      `${vid.durationLabel} · ${vid.qualityLabel ?? 'HD'} · ${vid.ownerName} · Vimeo`
    );
  };

  // Re-prioritize Vimeo results if user switches to/from 4K while inside Vimeo mode
  useEffect(() => {
    if (playMode !== 'vimeo' || getVimeoTokenPool(vimeoToken).length === 0 || vimeoMatches.length === 0) return;
    let cancelled = false;
    void searchVimeoSafeVideos(
      requestedExactTitle,
      vimeoToken,
      undefined,
      15,
      is4KSelected,
      requestedExactTitle,
      {
        minDurationSeconds: fullModeMinDurationSeconds,
        releaseYear: session.mediaItem?.year,
        expectedRuntimeMinutes: effectiveOfficialRuntimeMinutes,
        audioLanguage: selectedAudioLang,
        isSouthIndian: isSouthIndianContext,
        isDrama: isDramaSession,
      }
    ).then(
      (res) => {
        if (cancelled || res.error || res.videos.length === 0) return;
        setVimeoMatches(res.videos);
        if (is4KSelected) {
          setActiveVimeoId(res.videos[0].id);
          setActiveSubtitle(
            `${res.videos[0].durationLabel} · ${res.videos[0].qualityLabel ?? 'HD'} · ${res.videos[0].ownerName} · Vimeo`
          );
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [is4KSelected]);

  const handleUniversalDownloadClick = async () => {
    if (downloadingDirect) return;
    setDownloadingDirect(true);
    try {
      const ytId = activeYtVideoId || session.youtubeId || undefined;
      const currentUrl =
        playMode === 'mp4' && activeDirectUrl
          ? activeDirectUrl
          : playMode === 'dailymotion' && activeDmId
            ? buildDailymotionWatchUrl(activeDmId)
            : playMode === 'vimeo' && activeVimeoId
              ? buildVimeoWatchUrl(activeVimeoId)
              : ytId
                ? `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`
                : activeDirectUrl || customInput.trim() || '';

      if (!currentUrl) {
        setDownloadModalTarget({
          title: activeTitle,
          youtubeId: ytId,
          isAudio: isMusicSearch || isMusicSession,
        });
        return;
      }

      await handleSmartDownload({
        title: activeTitle,
        url: currentUrl,
      });
    } finally {
      setDownloadingDirect(false);
    }
  };

  const showModeSwitcher = !session.isCustomStream && !isMusicSession;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing ${activeTitle}`}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#050507] text-white"
    >
      {/* Top Player Control Bar */}
      <div className="sticky top-0 z-30 flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#09090b]/95 px-3 py-2.5 backdrop-blur-md sm:px-5 sm:py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display truncate text-sm font-semibold text-white sm:text-base">
              {activeTitle}
            </h2>
            {omdbDetails?.imdbRating ? (
              <span
                title={[
                  omdbDetails.rottenTomatoes ? `Rotten Tomatoes: ${omdbDetails.rottenTomatoes}` : null,
                  omdbDetails.boxOffice ? `Box Office: ${omdbDetails.boxOffice}` : null,
                  omdbDetails.awards ? `Awards: ${omdbDetails.awards}` : null,
                ]
                  .filter(Boolean)
                  .join(' • ') || 'Official IMDb rating via OMDb'}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-400/60 bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wide text-amber-300"
              >
                <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" aria-hidden="true" />
                <span>IMDb ★ {omdbDetails.imdbRating}/10</span>
              </span>
            ) : null}
            {omdbDetails?.rottenTomatoes ? (
              <span className="hidden shrink-0 items-center rounded border border-red-400/40 bg-red-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-red-200 sm:inline-flex">
                RT {omdbDetails.rottenTomatoes}
              </span>
            ) : null}
            {isOfficialVerifiedActive ? (
              <span
                title={officialStudioName ? `Verified official channel: ${officialStudioName}` : 'Verified official studio HD upload'}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-emerald-200 uppercase"
              >
                <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Official Verified HD</span>
              </span>
            ) : null}
            <span
              className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase ${qualityBadgeClass}`}
            >
              {selectedQuality.badge}
            </span>
          </div>
          <p className="flex items-center gap-1.5 truncate text-xs text-zinc-400">
            <span className="truncate">{activeSubtitle}</span>
            {omdbDetails?.runtime || formatOfficialRuntimeLabel(effectiveOfficialRuntimeMinutes) ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="shrink-0 font-mono text-zinc-300">
                  {omdbDetails?.runtime || formatOfficialRuntimeLabel(effectiveOfficialRuntimeMinutes)}
                </span>
              </>
            ) : null}
            {omdbDetails?.boxOffice ? (
              <>
                <span aria-hidden="true" className="hidden md:inline">·</span>
                <span className="hidden shrink-0 font-mono text-emerald-300 md:inline">
                  {omdbDetails.boxOffice}
                </span>
              </>
            ) : null}
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{selectedQuality.res}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedLang.name}</span>
          </p>
          {(omdbDetails?.director || omdbDetails?.actors || omdbDetails?.awards) ? (
            <p className="hidden truncate text-[11px] text-zinc-400 sm:block">
              {omdbDetails.director ? (
                <span>
                  <span className="text-zinc-500">Dir:</span> {omdbDetails.director}
                </span>
              ) : null}
              {omdbDetails.director && omdbDetails.actors ? <span className="mx-1.5">·</span> : null}
              {omdbDetails.actors ? (
                <span>
                  <span className="text-zinc-500">Cast:</span> {omdbDetails.actors}
                </span>
              ) : null}
              {omdbDetails.awards ? (
                <>
                  <span className="mx-1.5">·</span>
                  <span className="text-amber-300/90">{omdbDetails.awards}</span>
                </>
              ) : null}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Manual Switch Server / Source button */}
          {!session.isCustomStream ? (
            <button
              type="button"
              onClick={() => void handleManualSwitchServer()}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-500/25 hover:text-white sm:px-3"
              title="Switch Server / Source"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Switch Server / Source</span>
            </button>
          ) : null}

          {/* Custom M3U toggle */}
          <button
            type="button"
            onClick={() => setShowCustomBar((v) => !v)}
            className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors sm:px-3 ${
              showCustomBar
                ? 'bg-[#e50914] text-white'
                : 'bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
            }`}
            title="Custom Stream / M3U Link"
          >
            <Link2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">M3U Link</span>
          </button>

          {playlist.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowPlaylist((v) => !v)}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 sm:px-3"
              title="Toggle Playlist Channels"
            >
              <ListMusic className="h-4 w-4" aria-hidden="true" />
              <span className="hidden tabular-nums sm:inline">{playlist.length}</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg bg-zinc-900 text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            {isFullscreen ? (
              <Minimize className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg bg-zinc-900 text-zinc-200 transition-colors hover:bg-zinc-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Watchmode Official Streaming Availability Bar */}
      {watchmodeAvailability && watchmodeAvailability.sources.length > 0 ? (
        <div className="shrink-0 border-b border-white/10 bg-[#0b0b10] px-3 py-1.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
              Where to Stream:
            </span>
            {watchmodeAvailability.sources.slice(0, 6).map((src) => (
              <a
                key={`${src.sourceId}-${src.type}`}
                href={src.webUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-85 ${
                  src.type === 'free'
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : src.type === 'sub'
                      ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                      : src.type === 'rent'
                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                        : 'border-white/15 bg-zinc-900 text-zinc-200'
                }`}
              >
                <span>{src.name}</span>
                <span className="opacity-75">· {src.typeLabel}</span>
                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      ) : null}

      {/* Mode Switcher Bar: Watch Full Movie / Full Episode vs Official Trailer vs Direct MP4 */}
      {showModeSwitcher ? (
        <div className="shrink-0 border-b border-white/10 bg-[#0e0e13] px-3 py-2 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-zinc-950 p-1">
              <button
                type="button"
                onClick={() => setPlayMode('full')}
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                  playMode === 'full'
                    ? 'bg-[#e50914] text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{fullModeLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleWatchOnDailymotion()}
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                  playMode === 'dailymotion'
                    ? 'bg-[#e50914] text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Watch on Dailymotion</span>
              </button>

              <button
                type="button"
                onClick={() => void handleFindArchiveMp4()}
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                  playMode === 'mp4'
                    ? 'bg-[#e50914] text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Film className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{hasDirectMp4 ? 'Classic Archive.org MP4' : 'Archive.org MP4'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleWatchOnVimeo()}
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                  playMode === 'vimeo'
                    ? 'bg-[#e50914] text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Film className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Vimeo HD</span>
              </button>

              <button
                type="button"
                onClick={() => setPlayMode('trailer')}
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                  playMode === 'trailer'
                    ? 'bg-[#e50914] text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>{trailerTabLabel}</span>
              </button>
            </div>

            {playMode === 'full' || playMode === 'trailer' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {ytLongMatches.length > 0 ? (
                  <div
                    role="group"
                    aria-label="Filter print versions"
                    className="inline-flex items-center rounded-lg border border-white/10 bg-zinc-950 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (officialYtMatches.length === 0) {
                          onNotify?.('No verified studio upload matched this title yet — showing all versions.');
                          setOfficialPrintOnly(false);
                          return;
                        }
                        setOfficialPrintOnly(true);
                        if (activeYtMatch && !activeYtMatch.isOfficialVerified) {
                          setYtEmbedError(null);
                          setYtFallbackNotice(null);
                          setSelectedYtLongId(officialYtMatches[0].videoId);
                        }
                      }}
                      className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                        officialPrintOnly && officialYtMatches.length > 0
                          ? 'bg-emerald-600 text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <BadgeCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Official Print
                        {officialYtMatches.length > 0 ? ` (${officialYtMatches.length})` : ''}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOfficialPrintOnly(false)}
                      className={`inline-flex min-h-[30px] cursor-pointer items-center rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                        !officialPrintOnly || officialYtMatches.length === 0
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      All Versions
                    </button>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => void handleSwitchToDailymotionOrArchive()}
                  className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-3 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 hover:text-amber-100"
                >
                  <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Switch to Dailymotion</span>
                </button>
              </div>
            ) : playMode === 'dailymotion' && activeDmId ? (
              <a
                href={buildDailymotionWatchUrl(activeDmId)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
              >
                <span>Open on Dailymotion</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : playMode === 'vimeo' && activeVimeoId ? (
              <a
                href={buildVimeoWatchUrl(activeVimeoId)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
              >
                <span>Open on Vimeo</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>

          {/* Official Full-Length Channel Selector + YouTube Data API v3 (>20 min) matches */}
          {playMode === 'full' ? (
            <div className="mt-2 space-y-2">
              <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <span className="mr-1 shrink-0 text-[11px] text-zinc-500">Official source:</span>
                {OFFICIAL_CHANNEL_PRESETS.map((preset) => {
                  const active = channelPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setChannelPreset(preset.id)}
                      className={`min-h-[28px] shrink-0 cursor-pointer whitespace-nowrap rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                        active
                          ? 'bg-zinc-200 text-zinc-950'
                          : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                {ytLoading ? (
                  <span className="ml-2 inline-flex shrink-0 items-center gap-1 text-[11px] text-zinc-400">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    <span>Loading top 20 matching videos...</span>
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Dailymotion full-length match switcher */}
          {playMode === 'dailymotion' && dmMatches.length > 1 ? (
            <div className="cinema-scroll mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="mr-1 shrink-0 text-[11px] text-sky-400">
                {dmMatches[0]?.durationSeconds >= 3600 ? 'Dailymotion 60+ min:' : 'Dailymotion 20+ min:'}
              </span>
              {dmMatches.slice(0, 8).map((vid) => {
                const isPicked = activeDmId === vid.id;
                return (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => handleSelectDailymotionMatch(vid)}
                    title={`${vid.title} — ${vid.durationLabel}`}
                    className={`min-h-[28px] max-w-[230px] shrink-0 cursor-pointer truncate rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                      isPicked
                        ? 'border-[#e50914] bg-[#e50914]/20 text-white'
                        : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                    }`}
                  >
                    {vid.durationLabel} · {vid.title}
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Vimeo HD match switcher */}
          {playMode === 'vimeo' && vimeoMatches.length > 1 ? (
            <div className="cinema-scroll mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="mr-1 shrink-0 text-[11px] text-teal-400">
                Vimeo HD:
              </span>
              {vimeoMatches.slice(0, 8).map((vid) => {
                const isPicked = activeVimeoId === vid.id;
                return (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => handleSelectVimeoMatch(vid)}
                    title={`${vid.title} — ${vid.durationLabel}`}
                    className={`min-h-[28px] max-w-[250px] shrink-0 cursor-pointer truncate rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                      isPicked
                        ? 'border-[#e50914] bg-[#e50914]/20 text-white'
                        : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                    }`}
                  >
                    {vid.qualityLabel ? `[${vid.qualityLabel}] ` : ''}
                    {vid.durationLabel} · {vid.title}
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Archive.org MP4 match switcher when in MP4 mode */}
          {playMode === 'mp4' && archiveMatches.length > 1 ? (
            <div className="cinema-scroll mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="mr-1 shrink-0 text-[11px] text-emerald-400">
                Archive.org MP4:
              </span>
              {archiveMatches.slice(0, 6).map((arc) => (
                <button
                  key={arc.id}
                  type="button"
                  onClick={() => void handleSelectArchiveMatch(arc)}
                  className="min-h-[28px] max-w-[220px] shrink-0 cursor-pointer truncate rounded-md border border-white/10 bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
                >
                  {arc.title} ({arc.year})
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Old top quality slot removed — full Video Quality, Audio & Aspect Ratio bar now sits cleanly below the video stage */}

      {/* Expandable Custom Stream / M3U URL Bar */}
      {showCustomBar ? (
        <div className="shrink-0 border-b border-white/10 bg-[#111115] px-3 py-3 sm:px-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleLoadCustomUrl(customInput);
            }}
            className="flex flex-col gap-2 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <input
                type="url"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Paste .m3u8, .m3u, .mp4, .webm, or YouTube URL (family-safe filtered)..."
                className="min-h-[40px] w-full rounded-lg border border-white/10 bg-zinc-950 px-3.5 text-sm text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Play Stream</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Load .M3U</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".m3u,.m3u8,text/plain"
                onChange={handleUploadM3U}
                className="hidden"
              />
            </div>
          </form>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
            <span>Try open demo stream:</span>
            {SAMPLE_STREAMS.map((s) => (
              <button
                key={s.url}
                type="button"
                onClick={() => {
                  setCustomInput(s.url);
                  void handleLoadCustomUrl(s.url);
                }}
                className="cursor-pointer font-medium text-zinc-200 underline decoration-white/25 underline-offset-4 transition-colors hover:text-white"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* 4-Source Smart Fallback & Switch Server bar directly above player */}
      {!session.isCustomStream ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0d0d11] px-3 py-1.5 sm:px-5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold text-zinc-400">
              Switch Server / Source:
            </span>
            <button
              type="button"
              onClick={() => {
                setYtEmbedError(null);
                if (ytLongMatches.length > 0 || ytLoading) {
                  setTrailerFallbackActive(false);
                  setPlayMode('full');
                  reportStreamSource('YouTube');
                } else if (getValidOfficialTrailerId(officialTrailerSongs)) {
                  void handleSwitchToTrailer();
                } else {
                  setTrailerFallbackActive(false);
                  setPlayMode('full');
                  reportStreamSource('YouTube');
                }
              }}
              className={`inline-flex min-h-[28px] cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                playMode === 'full'
                  ? 'border-[#e50914] bg-[#e50914]/20 text-white'
                  : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              <span>Source 1: Official YouTube</span>
            </button>
            <button
              type="button"
              onClick={() => void handleFindArchiveMp4()}
              className={`inline-flex min-h-[28px] cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                playMode === 'mp4'
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                  : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              <span>Source 2: Archive.org MP4</span>
            </button>
            <button
              type="button"
              onClick={() => void handleWatchOnDailymotion()}
              className={`inline-flex min-h-[28px] cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                playMode === 'dailymotion'
                  ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                  : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              <span>Source 3: Dailymotion</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSwitchToTrailer()}
              className={`inline-flex min-h-[28px] cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                playMode === 'trailer'
                  ? 'border-amber-400/70 bg-amber-500/25 text-amber-100'
                  : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Official Trailer</span>
            </button>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <span
              title="Active API orchestrator routing"
              className="hidden rounded border border-white/10 bg-zinc-950 px-2 py-1 font-mono text-[10px] text-zinc-400 sm:inline-flex"
            >
              {formatOrchestratorBadge(orchestratorStatus)}
            </span>
            <button
              type="button"
              onClick={() => void handleManualSwitchServer()}
              className="inline-flex min-h-[28px] cursor-pointer items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-500/15 px-2.5 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 hover:text-white"
            >
              <Tv className="h-3 w-3" aria-hidden="true" />
              <span>Next Server</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Clean top badge when auto-playing Official Trailer & Clips because full movie is not free on public APIs */}
      {!session.isCustomStream && playMode === 'trailer' && (trailerFallbackActive || isCopyrightLockedRelease) ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-100 sm:px-5">
          <div className="flex items-center gap-2">
            <Film className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span>Playing Official Trailer &amp; Clips (Full Movie Not Free on Public APIs)</span>
          </div>
          <span className="rounded border border-amber-300/30 bg-black/30 px-2 py-0.5 font-mono text-[10px] text-amber-200">
            Audio: {activeAudioLangOption.label}
          </span>
        </div>
      ) : null}

      {/* Main Landscape Stage (Guaranteed full 16:9 height, isolated stacking context) */}
      <div className="relative z-10 isolate flex w-full shrink-0 flex-col bg-black lg:flex-row">
        <div className="relative z-10 flex min-h-[380px] w-full flex-1 flex-col items-center justify-center bg-black md:min-h-[500px]">
          {playMode === 'vimeo' && vimeoLoading ? (
            <div className="flex flex-col items-center gap-3 px-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#e50914]" aria-hidden="true" />
              <p className="text-sm text-zinc-300">
                Searching Vimeo for safe HD films &amp; documentaries...
              </p>
            </div>
          ) : playMode === 'vimeo' && vimeoNotice && !activeVimeoId ? (
            <div className="max-w-md space-y-3 px-6 text-center">
              <p className="font-display text-base font-semibold text-white">
                Vimeo HD Films &amp; Docs
              </p>
              <p className="text-sm text-zinc-400">{vimeoNotice}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlayMode('full')}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white hover:bg-[#c80711]"
                >
                  <Tv className="h-4 w-4" aria-hidden="true" />
                  <span>YouTube Full-Length</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleWatchOnDailymotion()}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  <Tv className="h-4 w-4" aria-hidden="true" />
                  <span>Dailymotion</span>
                </button>
              </div>
            </div>
          ) : playMode === 'dailymotion' && dmLoading ? (
            <div className="flex flex-col items-center gap-3 px-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#e50914]" aria-hidden="true" />
              <p className="text-sm text-zinc-300">
                Searching Dailymotion for instant playable videos...
              </p>
            </div>
          ) : playMode === 'dailymotion' && dmNotice && !activeDmId ? (
            <div className="max-w-md space-y-3 px-6 text-center">
              <p className="font-display text-base font-semibold text-white">
                Dailymotion Search
              </p>
              <p className="text-sm text-zinc-400">{dmNotice}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSwitchToTrailer()}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white hover:bg-[#c80711]"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Play Official Trailer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlayMode('full')}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  <Tv className="h-4 w-4" aria-hidden="true" />
                  <span>Source 1: YouTube</span>
                </button>
              </div>
            </div>
          ) : playMode === 'mp4' && archiveLoading ? (
            <div className="flex flex-col items-center gap-3 px-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#e50914]" aria-hidden="true" />
              <p className="text-sm text-zinc-300">
                Searching Internet Archive (archive.org) for a full-length public-domain MP4...
              </p>
            </div>
          ) : playMode === 'mp4' && activeDirectUrl ? (
            <div className={stageFrameClass}>
              <video
                ref={videoRef}
                controls
                playsInline
                crossOrigin={isCorsEqSafe ? 'anonymous' : undefined}
                onLoadedData={markPlaybackReady}
                onCanPlay={markPlaybackReady}
                onPlaying={markPlaybackReady}
                onError={() => {
                  if (playMode === 'mp4' && activeDirectUrl) {
                    clearPlaybackTimeout();
                    if (!session.isCustomStream && handlePlaybackStalledRef.current) {
                      handlePlaybackStalledRef.current(
                        'mp4',
                        'Direct MP4 stream failed to load or hit a CORS error.'
                      );
                      return;
                    }
                    setStreamError(
                      'This direct MP4 stream could not be loaded by your browser. Try switching to Dailymotion or Official YouTube.'
                    );
                  }
                }}
                className={`h-full w-full bg-black transition-transform duration-300 ${
                  aspectMode === 'stretch'
                    ? 'object-fill'
                    : aspectMode === 'zoom'
                      ? 'object-cover'
                      : aspectMode === '21:9'
                        ? 'scale-[1.12] object-cover'
                        : aspectMode === '18:9'
                          ? 'scale-[1.06] object-cover'
                          : 'object-contain'
                }`}
              />
            </div>
          ) : playMode === 'mp4' && archiveNotice ? (
            <div className="max-w-md space-y-3 px-6 text-center">
              <p className="font-display text-base font-semibold text-white">
                Archive.org Public Domain Search
              </p>
              <p className="text-sm text-zinc-400">{archiveNotice}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSwitchToTrailer()}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white hover:bg-[#c80711]"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Play Official Trailer</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleWatchOnDailymotion()}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  <Tv className="h-4 w-4" aria-hidden="true" />
                  <span>Try Dailymotion</span>
                </button>
              </div>
            </div>
          ) : (playMode === 'full' || playMode === 'trailer') && (ytLoading || archiveLoading || dmLoading || trailerLoading) ? (
            <div className="flex flex-col items-center gap-3 px-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#e50914]" aria-hidden="true" />
              <p className="text-sm text-zinc-300">
                {trailerLoading
                  ? 'Loading official trailer & clips...'
                  : archiveLoading
                    ? 'Switching automatically to Archive.org Direct MP4 for uninterrupted playback...'
                    : dmLoading
                      ? 'Switching automatically to Dailymotion for instant playback...'
                      : 'Searching YouTube, Archive.org, Dailymotion & Vimeo in parallel...'}
              </p>
            </div>
          ) : (playMode === 'full' || playMode === 'trailer') && ytEmbedError ? (
            <div className="max-w-lg space-y-4 rounded-2xl border border-white/10 bg-[#111115]/95 px-6 py-7 text-center shadow-2xl">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <p className="font-display text-lg font-semibold text-white">
                  {playMode === 'full' || isCopyrightLockedRelease
                    ? 'Full Movie Currently Unavailable'
                    : 'Video Unavailable'}
                </p>
                <p className="text-sm leading-relaxed text-zinc-400">
                  {ytEmbedError.reason}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleSwitchToDailymotionOrArchive()}
                  className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                >
                  <Tv className="h-4 w-4" aria-hidden="true" />
                  <span>Switch to Dailymotion</span>
                </button>
                {getValidOfficialTrailerId() ? (
                  <button
                    type="button"
                    onClick={() => {
                      const tid = getValidOfficialTrailerId();
                      if (!tid) return;
                      setActiveYoutubeId(tid);
                      setYtEmbedError(null);
                      setPlayMode('trailer');
                    }}
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 text-xs font-semibold text-zinc-100 transition-colors hover:bg-zinc-800"
                  >
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Official Trailer</span>
                  </button>
                ) : null}
              </div>
            </div>
          ) : isSelectedYtEmbedDisabled && activeYtLongMatch ? (
            <div className={stageFrameClass}>
              <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black">
                <div className="relative z-10 mx-auto max-w-lg space-y-4 px-5 py-6 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
                    <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-display text-lg font-bold text-white sm:text-xl">
                      Switching to Next Playable Stream
                    </h3>
                    <p className="text-xs leading-relaxed text-zinc-400 sm:text-sm">
                      This upload cannot be embedded inside web players. Pick another matching video
                      below or switch instantly to Dailymotion inside SJ Movie Box.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleManualSwitchServer()}
                      className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                    >
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                      <span>Play Next Matching Video</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleWatchOnDailymotion()}
                      className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 text-xs font-semibold text-zinc-100 transition-colors hover:bg-zinc-800"
                    >
                      <Tv className="h-4 w-4" aria-hidden="true" />
                      <span>Try Dailymotion Inside Player</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : activeYtVideoId ? (
            <div className={stageFrameClass}>
              {mediaTransformClass ? (
                <div className={`h-full w-full ${mediaTransformClass}`}>
                  <YouTubeEmbedStage
                    key={`${playMode}-${activeYtVideoId}-${selectedQuality.tier}`}
                    videoId={activeYtVideoId}
                    title={activeTitle}
                    langCode={selectedLang.ytCode}
                    vq={ytVqParam}
                    onEmbedError={handleYouTubeEmbedError}
                  />
                </div>
              ) : (
                <YouTubeEmbedStage
                  key={`${playMode}-${activeYtVideoId}-${selectedQuality.tier}`}
                  videoId={activeYtVideoId}
                  title={activeTitle}
                  langCode={selectedLang.ytCode}
                  vq={ytVqParam}
                  onEmbedError={handleYouTubeEmbedError}
                />
              )}
            </div>
          ) : iframeSrc ? (
            <div className={stageFrameClass}>
              <iframe
                ref={embedIframeRef}
                key={`${playMode}-${channelPreset}-${selectedQuality.tier}-${activeVimeoId ?? 'novimeo'}-${activeDmId ?? 'nodm'}-${selectedLang.ytCode}`}
                src={iframeSrc}
                title={activeTitle}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                onLoad={() => {
                  if (playMode === 'vimeo') {
                    const frame = embedIframeRef.current;
                    if (frame?.contentWindow) {
                      ['play', 'playing', 'loaded', 'bufferend', 'error'].forEach((evt) => {
                        try {
                          frame.contentWindow?.postMessage(
                            JSON.stringify({ method: 'addEventListener', value: evt }),
                            'https://player.vimeo.com'
                          );
                        } catch {
                          // ignore cross-origin postMessage errors
                        }
                      });
                    }
                  }
                }}
                onError={() => {
                  if (!session.isCustomStream && (playMode === 'vimeo' || playMode === 'dailymotion')) {
                    handlePlaybackStalledRef.current?.(
                      playMode,
                      `${playMode === 'vimeo' ? 'Vimeo' : 'Dailymotion'} embed threw an error.`
                    );
                  }
                }}
                className={`relative z-20 block h-full w-full min-h-[380px] border-0 bg-black md:min-h-[480px] ${mediaTransformClass}`}
              />
            </div>
          ) : (
            <div className="max-w-md space-y-3 px-6 text-center">
              <p className="font-display text-lg font-semibold text-white">
                {session.isCustomStream
                  ? 'Paste any stream or M3U link above'
                  : 'Finding the best playable stream...'}
              </p>
              <p className="text-sm text-zinc-400">
                {session.isCustomStream
                  ? 'Supports HLS (.m3u8), M3U playlists, direct MP4/WebM links, and safe YouTube links in landscape fullscreen.'
                  : 'Searching YouTube first, then Archive.org MP4 or Dailymotion for a playable stream.'}
              </p>
              {!session.isCustomStream && !isMusicSession ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleFindArchiveMp4()}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white hover:bg-[#c80711]"
                  >
                    <Film className="h-4 w-4" aria-hidden="true" />
                    <span>Archive.org MP4</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleWatchOnDailymotion()}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800"
                  >
                    <Tv className="h-4 w-4" aria-hidden="true" />
                    <span>Switch to Dailymotion</span>
                  </button>
                </div>
              ) : null}
            </div>
          )}

          {/* Auto-fallback notice banner rendered below stage frame so it never covers video controls */}
          {ytFallbackNotice ? (
            <div className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-wrap items-center gap-2 border-t border-amber-400/25 bg-zinc-950/95 px-3 py-2 text-xs text-amber-100 sm:px-5">
              <span className="flex-1 leading-snug">{ytFallbackNotice}</span>
              {isCopyrightLockedRelease ? (
                <button
                  type="button"
                  onClick={() => setShowBackupSourcesModal(true)}
                  className="shrink-0 cursor-pointer rounded-md border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/30 hover:text-white"
                >
                  🔍 Search Backup Sources
                </button>
              ) : null}
              {getValidOfficialTrailerId() && playMode !== 'trailer' ? (
                <button
                  type="button"
                  onClick={() => {
                    const tid = getValidOfficialTrailerId();
                    if (!tid) return;
                    setActiveYoutubeId(tid);
                    setYtEmbedError(null);
                    setPlayMode('trailer');
                  }}
                  className="shrink-0 cursor-pointer font-semibold text-amber-300 underline decoration-amber-400/50 underline-offset-2 hover:text-amber-200"
                >
                  Play Official Trailer
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setYtFallbackNotice(null)}
                aria-label="Dismiss notice"
                className="cursor-pointer text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {/* Quality label removed from floating overlay over iframe so nothing obscures video rendering */}

          {streamError ? (
            <div className="relative z-10 mx-4 my-2 max-w-lg rounded-lg border border-red-500/30 bg-zinc-950/95 px-4 py-3 text-xs text-red-200">
              {streamError}
            </div>
          ) : null}
        </div>

        {/* M3U Playlist Drawer */}
        {showPlaylist && playlist.length > 0 ? (
          <aside className="relative z-10 flex max-h-[360px] w-full shrink-0 flex-col border-t border-white/10 bg-[#0d0d11] lg:max-h-[78vh] lg:w-80 lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <span className="text-sm font-semibold text-white">
                Playlist Channels ({playlist.length})
              </span>
              <button
                type="button"
                onClick={() => setShowPlaylist(false)}
                className="cursor-pointer text-xs text-zinc-400 hover:text-white"
              >
                Hide
              </button>
            </div>
            <div className="flex-1 divide-y divide-white/5 overflow-y-auto">
              {playlist.map((ch) => {
                const isActive = activeDirectUrl === ch.url;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => selectChannel(ch)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                      isActive ? 'bg-[#e50914]/15 text-white' : 'text-zinc-300 hover:bg-white/5'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{ch.name}</p>
                      <p className="truncate text-xs text-zinc-500">{ch.group}</p>
                    </div>
                    {isActive ? (
                      <Play className="h-3.5 w-3.5 shrink-0 fill-current text-[#e50914]" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </aside>
        ) : null}
      </div>

      {/* Unified Scrollable Row: Available Streams, Parts & Songs (YouTube, Archive.org, Dailymotion & Vimeo) */}
      {!session.isCustomStream &&
      (ytLongMatches.length > 0 ||
        officialTrailerSongs.length > 0 ||
        dmMatches.length > 0 ||
        archiveMatches.length > 0 ||
        vimeoMatches.length > 0) ? (() => {
        const seenYt = new Set<string>();
        const combinedCount =
          displayedYtMatches.length +
          officialTrailerSongs.filter((v) => !displayedYtMatches.some((m) => m.videoId === v.videoId)).length +
          dmMatches.length +
          archiveMatches.length +
          vimeoMatches.length;

        const classifyYtBadge = (vid: YouTubeLongVideo, isFullList: boolean): { label: string; cls: string } => {
          const t = vid.title.toLowerCase();
          if (/\bpart\s*(1|2|one|two)\b/.test(t)) {
            return { label: 'Part 1/2', cls: 'bg-indigo-600/90 text-white' };
          }
          if (/\b(trailer|teaser)\b/.test(t)) {
            return { label: 'Trailer / Teaser', cls: 'bg-amber-600/90 text-white' };
          }
          if (/\b(jukebox|song|songs|audio|lyrical|soundtrack|music\s*video)\b/.test(t)) {
            return { label: 'Song / Jukebox', cls: 'bg-fuchsia-600/90 text-white' };
          }
          if (isFullList || (vid.durationSeconds ?? 0) >= 2700) {
            return { label: 'YouTube Full', cls: 'bg-[#e50914]/90 text-white' };
          }
          return { label: 'YouTube Clip', cls: 'bg-zinc-700/95 text-zinc-100' };
        };

        return (
          <section
            aria-label="Available Streams, Parts & Songs"
            className="relative z-0 isolate mt-3 w-full shrink-0 border-t border-white/10 bg-[#0d0d12] px-3 py-3 sm:px-5"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Film className="h-4 w-4 shrink-0 text-[#e50914]" aria-hidden="true" />
                <span className="text-[11px] font-semibold tracking-wide text-zinc-200 uppercase">
                  Available Streams, Parts &amp; Songs ({combinedCount})
                </span>
                <span className="hidden text-[11px] text-zinc-500 md:inline">
                  Click any video to play immediately
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowBackupSourcesModal(true)}
                  className="hidden cursor-pointer rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 hover:text-white sm:inline-flex"
                >
                  Backup Sources
                </button>
                <button
                  type="button"
                  aria-label="Scroll available streams left"
                  title="Scroll left"
                  onClick={() =>
                    matchingRowRef.current?.scrollBy({ left: -440, behavior: 'smooth' })
                  }
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-zinc-900 text-zinc-200 transition-colors hover:border-white/35 hover:bg-zinc-800 hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Scroll available streams right"
                  title="Scroll right"
                  onClick={() =>
                    matchingRowRef.current?.scrollBy({ left: 440, behavior: 'smooth' })
                  }
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-zinc-900 text-zinc-200 transition-colors hover:border-white/35 hover:bg-zinc-800 hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div
              ref={matchingRowRef}
              className="cinema-scroll flex gap-2.5 overflow-x-auto scroll-smooth pb-1"
            >
              {/* 1. Full-Length YouTube Matches */}
              {displayedYtMatches.map((vid) => {
                seenYt.add(vid.videoId);
                const isPicked = playMode === 'full' && selectedYtLongId === vid.videoId;
                const badge = classifyYtBadge(vid, true);
                return (
                  <button
                    key={`yt-full-${vid.videoId}`}
                    type="button"
                    onClick={() => {
                      setYtEmbedError(null);
                      setYtFallbackNotice(null);
                      setTrailerFallbackActive(false);
                      setPlayMode('full');
                      setSelectedYtLongId(vid.videoId);
                      reportStreamSource('YouTube');
                    }}
                    title={`${vid.title} — ${vid.channelTitle}`}
                    className={`group flex w-[172px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-lg border text-left transition-all sm:w-[196px] ${
                      isPicked
                        ? 'border-[#e50914] bg-[#e50914]/15 ring-1 ring-[#e50914]/50'
                        : 'border-white/10 bg-[#141418] hover:border-white/30 hover:bg-zinc-900'
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-black">
                      <img
                        src={vid.thumbnailUrl}
                        alt={vid.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                      <span
                        className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${
                          isPicked ? 'bg-[#e50914] text-white' : badge.cls
                        }`}
                      >
                        {isPicked ? 'Playing' : badge.label}
                      </span>
                      {vid.durationLabel ? (
                        <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                          {vid.durationLabel}
                        </span>
                      ) : null}
                    </div>
                    <div className="space-y-0.5 p-1.5">
                      <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-white">
                        {vid.title}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[10px] text-zinc-400">
                        <span className="inline-flex min-w-0 items-center gap-0.5 truncate">
                          {vid.isOfficialVerified ? (
                            <BadgeCheck className="h-3 w-3 shrink-0 text-emerald-400" aria-hidden="true" />
                          ) : null}
                          <span className="truncate">{vid.channelTitle}</span>
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* 2. Official Trailers, Teasers, Parts & Songs/Jukebox */}
              {officialTrailerSongs
                .filter((vid) => !seenYt.has(vid.videoId))
                .map((vid) => {
                  const isPicked = playMode === 'trailer' && activeYoutubeId === vid.videoId;
                  const badge = classifyYtBadge(vid, false);
                  return (
                    <button
                      key={`yt-clip-${vid.videoId}`}
                      type="button"
                      onClick={() => {
                        setYtEmbedError(null);
                        setYtFallbackNotice(null);
                        setActiveYoutubeId(vid.videoId);
                        setTrailerFallbackActive(true);
                        setPlayMode('trailer');
                        setActiveSubtitle(
                          `${vid.durationLabel ? `${vid.durationLabel} · ` : ''}${vid.channelTitle} · ${badge.label}`
                        );
                        reportStreamSource('Official Trailer');
                      }}
                      title={`${vid.title} — ${vid.channelTitle}`}
                      className={`group flex w-[172px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-lg border text-left transition-all sm:w-[196px] ${
                        isPicked
                          ? 'border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/50'
                          : 'border-white/10 bg-[#141418] hover:border-white/30 hover:bg-zinc-900'
                      }`}
                    >
                      <div className="relative aspect-video w-full overflow-hidden bg-black">
                        <img
                          src={vid.thumbnailUrl}
                          alt={vid.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                        <span
                          className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${
                            isPicked ? 'bg-amber-500 text-black' : badge.cls
                          }`}
                        >
                          {isPicked ? 'Playing' : badge.label}
                        </span>
                        {vid.durationLabel ? (
                          <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                            {vid.durationLabel}
                          </span>
                        ) : null}
                      </div>
                      <div className="space-y-0.5 p-1.5">
                        <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-white">
                          {vid.title}
                        </p>
                        <span className="inline-flex min-w-0 items-center gap-0.5 truncate text-[10px] text-emerald-300">
                          {vid.isOfficialVerified ? (
                            <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                          ) : null}
                          <span className="truncate">{vid.channelTitle}</span>
                        </span>
                      </div>
                    </button>
                  );
                })}

              {/* 3. Dailymotion Matches */}
              {dmMatches.map((vid) => {
                const isPicked = playMode === 'dailymotion' && activeDmId === vid.id;
                return (
                  <button
                    key={`dm-${vid.id}`}
                    type="button"
                    onClick={() => {
                      setYtEmbedError(null);
                      setTrailerFallbackActive(false);
                      setPlayMode('dailymotion');
                      handleSelectDailymotionMatch(vid);
                    }}
                    title={`${vid.title} — Dailymotion`}
                    className={`group flex w-[172px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-lg border text-left transition-all sm:w-[196px] ${
                      isPicked
                        ? 'border-sky-400 bg-sky-500/15 ring-1 ring-sky-400/50'
                        : 'border-white/10 bg-[#141418] hover:border-white/30 hover:bg-zinc-900'
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-black">
                      {vid.thumbnailUrl ? (
                        <img
                          src={vid.thumbnailUrl}
                          alt={vid.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-zinc-900 text-sky-300">
                          <Tv className="h-6 w-6" aria-hidden="true" />
                        </div>
                      )}
                      <span
                        className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${
                          isPicked ? 'bg-sky-500 text-black' : 'bg-sky-600/90 text-white'
                        }`}
                      >
                        {isPicked ? 'Playing' : 'Dailymotion'}
                      </span>
                      {vid.durationLabel ? (
                        <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                          {vid.durationLabel}
                        </span>
                      ) : null}
                    </div>
                    <div className="space-y-0.5 p-1.5">
                      <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-white">
                        {vid.title}
                      </p>
                      <span className="block truncate text-[10px] text-sky-300">
                        {vid.ownerName}
                      </span>
                    </div>
                  </button>
                );
              })}

              {/* 4. Archive.org Direct MP4 Matches */}
              {archiveMatches.slice(0, 6).map((arc) => {
                const isPicked = playMode === 'mp4' && activeArchiveId === arc.identifier;
                return (
                  <button
                    key={`arc-${arc.id}`}
                    type="button"
                    onClick={() => {
                      setYtEmbedError(null);
                      setTrailerFallbackActive(false);
                      setPlayMode('mp4');
                      void handleSelectArchiveMatch(arc);
                    }}
                    title={`${arc.title} (${arc.year}) — Archive.org MP4`}
                    className={`group flex w-[172px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-lg border text-left transition-all sm:w-[196px] ${
                      isPicked
                        ? 'border-emerald-400 bg-emerald-500/15 ring-1 ring-emerald-400/50'
                        : 'border-white/10 bg-[#141418] hover:border-white/30 hover:bg-zinc-900'
                    }`}
                  >
                    <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-zinc-900">
                      <Film className="h-7 w-7 text-emerald-400/80" aria-hidden="true" />
                      <span
                        className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${
                          isPicked ? 'bg-emerald-500 text-black' : 'bg-emerald-600/90 text-white'
                        }`}
                      >
                        {isPicked ? 'Playing' : 'Archive.org MP4'}
                      </span>
                      <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {arc.year}
                      </span>
                    </div>
                    <div className="space-y-0.5 p-1.5">
                      <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-white">
                        {arc.title}
                      </p>
                      <span className="block truncate text-[10px] text-emerald-300">
                        Public Domain MP4
                      </span>
                    </div>
                  </button>
                );
              })}

              {/* 5. Vimeo HD Matches */}
              {vimeoMatches.slice(0, 6).map((vid) => {
                const isPicked = playMode === 'vimeo' && activeVimeoId === vid.id;
                return (
                  <button
                    key={`vim-${vid.id}`}
                    type="button"
                    onClick={() => {
                      setYtEmbedError(null);
                      setTrailerFallbackActive(false);
                      setPlayMode('vimeo');
                      handleSelectVimeoMatch(vid);
                    }}
                    title={`${vid.title} — Vimeo`}
                    className={`group flex w-[172px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-lg border text-left transition-all sm:w-[196px] ${
                      isPicked
                        ? 'border-teal-400 bg-teal-500/15 ring-1 ring-teal-400/50'
                        : 'border-white/10 bg-[#141418] hover:border-white/30 hover:bg-zinc-900'
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-black">
                      {vid.thumbnailUrl ? (
                        <img
                          src={vid.thumbnailUrl}
                          alt={vid.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-zinc-900 text-teal-300">
                          <Tv className="h-6 w-6" aria-hidden="true" />
                        </div>
                      )}
                      <span
                        className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${
                          isPicked ? 'bg-teal-500 text-black' : 'bg-teal-600/90 text-white'
                        }`}
                      >
                        {isPicked ? 'Playing' : 'Vimeo HD'}
                      </span>
                      {vid.durationLabel ? (
                        <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                          {vid.durationLabel}
                        </span>
                      ) : null}
                    </div>
                    <div className="space-y-0.5 p-1.5">
                      <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-white">
                        {vid.title}
                      </p>
                      <span className="block truncate text-[10px] text-teal-300">
                        {vid.ownerName}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })() : null}

      {/* Complete Video Quality, Audio Quality & Aspect Ratio Control Bar below the video */}
      <div className="shrink-0 space-y-2 border-t border-white/10 bg-[#0b0b10] px-3 py-2 sm:px-5">
        {/* Video Quality + Gear Tip */}
        <div className="cinema-scroll flex items-center justify-between gap-3 overflow-x-auto pb-0.5">
          <div className="flex items-center gap-1.5">
            <span className="mr-0.5 inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-zinc-400">
              <Settings2 className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
              Quality:
            </span>
            {QUALITY_OPTIONS.map((q) => {
              const active = q.id === selectedQuality.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onChangeQuality(q.id)}
                  aria-pressed={active}
                  title={`${q.label} — ${q.res} (${q.bitrate})`}
                  className={`min-h-[30px] shrink-0 cursor-pointer whitespace-nowrap rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? q.tier === '8k'
                        ? 'border-fuchsia-400/70 bg-fuchsia-500/20 text-fuchsia-100'
                        : q.tier === '4k'
                          ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                          : q.tier === '2k'
                            ? 'border-indigo-400/70 bg-indigo-500/20 text-indigo-100'
                            : 'border-[#e50914] bg-[#e50914]/20 text-white'
                      : 'border-white/10 bg-zinc-900/80 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                  }`}
                >
                  {q.shortLabel}
                </button>
              );
            })}

            {/* Toggle button: Official Hindi/Urdu Full Movies */}
            <button
              type="button"
              onClick={() => {
                const next = !officialHindiUrduOnly;
                handleChangeAudioLanguage(next ? 'hi_ur' : 'auto');
              }}
              className={`min-h-[30px] shrink-0 cursor-pointer whitespace-nowrap rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                officialHindiUrduOnly
                  ? 'border-emerald-500 bg-emerald-500/20 text-emerald-100 shadow-sm'
                  : 'border-white/10 bg-zinc-900/80 text-zinc-300 hover:bg-zinc-800 hover:text-white'
              }`}
              title="Toggle Official Hindi/Urdu Full Movies"
            >
              <span>{officialHindiUrduOnly ? '✅ Official Hindi/Urdu Full Movies' : 'Official Hindi/Urdu Full Movies'}</span>
            </button>

            {/* Strict Audio / Language Stream Switcher */}
            <label className="inline-flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-md border border-white/15 bg-zinc-900/90 px-2 text-[11px] font-semibold text-zinc-200">
              <Globe className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
              <span className="sr-only">Audio / Language</span>
              <select
                aria-label="Audio / Language stream selector"
                value={selectedAudioLang}
                onChange={(e) =>
                  handleChangeAudioLanguage(e.target.value as AudioLanguagePreference)
                }
                className="cursor-pointer bg-transparent text-[11px] font-semibold text-zinc-100 focus:outline-none"
              >
                {AUDIO_LANGUAGE_OPTIONS.map((opt) => (
                  <option
                    key={opt.id}
                    value={opt.id}
                    className="bg-zinc-900 text-zinc-100"
                  >
                    Audio: {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <span className="hidden shrink-0 items-center gap-1.5 text-[11px] text-zinc-400 2xl:inline-flex">
            Tip: Use the player&apos;s <span className="font-semibold text-zinc-200">Settings</span> gear for exact 144p–8K switching
          </span>
        </div>

        {/* Audio Quality / Mode + All Aspect Ratios Switcher */}
        <div className="cinema-scroll flex items-center justify-between gap-4 overflow-x-auto pb-0.5">
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="mr-0.5 inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-zinc-400">
              <Volume2 className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
              Audio:
            </span>
            {AUDIO_QUALITY_OPTIONS.map((opt) => {
              const active = audioMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAudioMode(opt.id)}
                  aria-pressed={active}
                  title={
                    isCorsEqSafe
                      ? `${opt.label} — ${opt.detail}`
                      : `${opt.label} (native studio audio active on embedded players; live EQ applies to direct MP4/HLS)`
                  }
                  className={`min-h-[30px] shrink-0 cursor-pointer whitespace-nowrap rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                      : 'border-white/10 bg-zinc-900/80 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="mr-0.5 inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-zinc-400">
              <Ratio className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
              Ratio:
            </span>
            {ASPECT_RATIO_OPTIONS.map((opt) => {
              const active = aspectMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAspectMode(opt.id)}
                  aria-pressed={active}
                  title={opt.label}
                  className={`min-h-[30px] shrink-0 cursor-pointer whitespace-nowrap rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                      : 'border-white/10 bg-zinc-900/80 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Controls Strip */}
      <div className="relative shrink-0 border-t border-white/10 bg-[#09090b]/95 px-3 py-2.5 backdrop-blur-md sm:px-5 sm:py-3">
        {showSettingsMenu === 'quality' ? (
          <div className="mb-3 rounded-xl border border-white/10 bg-[#141418] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-300">Playback Quality</span>
              <button
                type="button"
                onClick={() => setShowSettingsMenu('none')}
                className="cursor-pointer text-xs text-zinc-400 hover:text-white"
              >
                Done
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {QUALITY_OPTIONS.map((q) => {
                const active = q.id === selectedQuality.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      onChangeQuality(q.id);
                      setShowSettingsMenu('none');
                    }}
                    className={`flex min-h-[46px] cursor-pointer flex-col items-start justify-center rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? q.tier === '8k'
                          ? 'border-fuchsia-400/70 bg-fuchsia-500/20 text-fuchsia-100'
                          : q.tier === '4k'
                            ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                            : q.tier === '2k'
                              ? 'border-indigo-400/70 bg-indigo-500/20 text-indigo-100'
                              : 'border-[#e50914] bg-[#e50914]/15 text-white'
                        : 'border-white/10 bg-zinc-900/70 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <span className="text-xs font-semibold">{q.label}</span>
                    <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                      {q.res} · {q.bitrate}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {showSettingsMenu === 'aspect' ? (
          <div className="mb-3 rounded-xl border border-white/10 bg-[#141418] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-300">Aspect Ratio</span>
              <button
                type="button"
                onClick={() => setShowSettingsMenu('none')}
                className="cursor-pointer text-xs text-zinc-400 hover:text-white"
              >
                Done
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {ASPECT_RATIO_OPTIONS.map((opt) => {
                const active = aspectMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAspectMode(opt.id);
                      setShowSettingsMenu('none');
                    }}
                    className={`flex min-h-[42px] cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                        : 'border-white/10 bg-zinc-900/70 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <span className="text-xs font-semibold">{opt.shortLabel}</span>
                    <span className="text-[10px] text-zinc-400">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {showSettingsMenu === 'language' ? (
          <div className="mb-3 rounded-xl border border-white/10 bg-[#141418] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-300">
                Audio &amp; Subtitles (13 Languages)
              </span>
              <button
                type="button"
                onClick={() => setShowSettingsMenu('none')}
                className="cursor-pointer text-xs text-zinc-400 hover:text-white"
              >
                Done
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
              {LANGUAGES_13.map((lang) => {
                const active = lang.code === languageCode;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => {
                      onChangeLanguage(lang.code);
                      if (lang.code === 'ur') handleChangeAudioLanguage('ur');
                      else if (lang.code === 'hi') handleChangeAudioLanguage('hi');
                      else if (lang.code === 'pa') handleChangeAudioLanguage('hi_ur');
                      else if (lang.code === 'en') handleChangeAudioLanguage('en');
                      setShowSettingsMenu('none');
                    }}
                    className={`flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left transition-colors ${
                      active
                        ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                        : 'border-white/10 bg-zinc-900/70 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <span className="truncate text-xs font-medium">{lang.name}</span>
                    <span className="shrink-0 text-[11px] text-zinc-400">{lang.nativeName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setShowSettingsMenu((prev) => (prev === 'quality' ? 'none' : 'quality'))
              }
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
                showSettingsMenu === 'quality'
                  ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                  : 'border-white/10 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              <span>{selectedQuality.label}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setShowSettingsMenu((prev) => (prev === 'aspect' ? 'none' : 'aspect'))
              }
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
                showSettingsMenu === 'aspect'
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                  : 'border-white/10 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
              }`}
              title="Change Aspect Ratio"
            >
              <Ratio className="h-4 w-4" aria-hidden="true" />
              <span>
                Aspect: {ASPECT_RATIO_OPTIONS.find((a) => a.id === aspectMode)?.shortLabel ?? aspectMode}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setShowSettingsMenu((prev) => (prev === 'language' ? 'none' : 'language'))
              }
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
                showSettingsMenu === 'language'
                  ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                  : 'border-white/10 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
              <span>{selectedLang.name}</span>
            </button>

            {/* Quick Audio / Language Stream Switcher in bottom bar */}
            <label className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800">
              <Volume2 className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <select
                aria-label="Audio Language"
                value={selectedAudioLang}
                onChange={(e) =>
                  handleChangeAudioLanguage(e.target.value as AudioLanguagePreference)
                }
                className="cursor-pointer bg-transparent text-xs font-medium text-zinc-100 focus:outline-none"
              >
                {AUDIO_LANGUAGE_OPTIONS.map((opt) => (
                  <option
                    key={opt.id}
                    value={opt.id}
                    className="bg-zinc-900 text-zinc-100"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Toggle button: Official Hindi/Urdu Full Movies right next to language/quality bar */}
            <button
              type="button"
              onClick={() => {
                const next = !officialHindiUrduOnly;
                handleChangeAudioLanguage(next ? 'hi_ur' : 'auto');
              }}
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                officialHindiUrduOnly
                  ? 'border-emerald-500 bg-emerald-500/20 text-emerald-100 shadow-sm'
                  : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
              }`}
              title="Toggle Official Hindi/Urdu Full Movies"
            >
              <span>{officialHindiUrduOnly ? '✅ Official Hindi/Urdu Full Movies' : 'Official Hindi/Urdu Full Movies'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!session.isCustomStream && (hindiUrduMovieContext || isCopyrightLockedRelease) ? (
              <button
                type="button"
                onClick={() => setShowBackupSourcesModal(true)}
                className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors active:scale-[0.98] ${
                  isCopyrightLockedRelease
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                    : 'border-white/15 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                <span>🔍 Search Backup Sources</span>
              </button>
            ) : null}

            <button
              type="button"
              disabled={downloadingDirect}
              onClick={() => void handleUniversalDownloadClick()}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] active:scale-[0.98] disabled:opacity-60"
            >
              {downloadingDirect ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{downloadingDirect ? 'Preparing...' : '⬇ Download'}</span>
            </button>

            {!session.isCustomStream ? (
              <>
                <button
                  type="button"
                  onClick={onToggleSave}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
                >
                  {isSaved ? (
                    <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">{isSaved ? 'Saved' : 'Watchlist'}</span>
                </button>
                <button
                  type="button"
                  onClick={onSaveOffline}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
                >
                  {isDownloaded ? (
                    <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">{isDownloaded ? 'In Vault' : 'Vault'}</span>
                </button>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {/* Related Movies & Dramas Carousel (TMDB Recommendations + Trakt Related) */}
      {!session.isCustomStream && !isMusicSession && (relatedLoading || relatedItems.length > 0) ? (
        <section
          aria-label="Related Movies & Dramas"
          className="relative z-0 isolate shrink-0 border-t border-white/10 bg-[#0b0b10] px-3 py-3.5 sm:px-5"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span className="text-[11px] font-semibold tracking-wide text-zinc-200 uppercase">
                Related Movies &amp; Dramas
              </span>
              {relatedItems.length > 0 ? (
                <span className="font-mono text-[10px] text-zinc-500">
                  TMDB + Trakt ({relatedItems.length})
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Scroll related titles left"
                onClick={() => relatedRowRef.current?.scrollBy({ left: -400, behavior: 'smooth' })}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Scroll related titles right"
                onClick={() => relatedRowRef.current?.scrollBy({ left: 400, behavior: 'smooth' })}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            ref={relatedRowRef}
            className="cinema-scroll flex gap-2.5 overflow-x-auto scroll-smooth pb-1"
          >
            {relatedLoading && relatedItems.length === 0
              ? Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={`rel-skel-${idx}`}
                    className="h-[198px] w-[124px] shrink-0 animate-pulse rounded-lg border border-white/5 bg-zinc-900/90 sm:w-[136px]"
                  />
                ))
              : relatedItems.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onMouseEnter={() => prefetchMediaStream(rel)}
                    onTouchStart={() => prefetchMediaStream(rel)}
                    onClick={() => {
                      if (onSelectRelatedMedia) {
                        onSelectRelatedMedia(rel);
                      } else {
                        setActiveTitle(rel.title);
                        setActiveSubtitle(`${rel.year} · ${rel.genre}`);
                        setYtEmbedError(null);
                        setTrailerFallbackActive(false);
                        setPlayMode('full');
                      }
                    }}
                    className="group flex w-[124px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-lg border border-white/10 bg-[#141418] text-left transition-all hover:border-white/30 hover:bg-zinc-900 sm:w-[136px]"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden bg-zinc-900">
                      {rel.posterUrl ? (
                        <img
                          src={rel.posterUrl}
                          alt={rel.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-zinc-900 p-2 text-center text-[11px] font-semibold text-zinc-400">
                          {rel.title}
                        </div>
                      )}
                      {rel.rating > 0 ? (
                        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300 tabular-nums">
                          <Star className="h-2.5 w-2.5 fill-amber-300" aria-hidden="true" />
                          {rel.rating.toFixed(1)}
                        </span>
                      ) : null}
                    </div>
                    <div className="space-y-0.5 p-1.5">
                      <p className="line-clamp-1 text-[11px] font-semibold text-white">
                        {rel.title}
                      </p>
                      <p className="truncate text-[10px] text-zinc-400 tabular-nums">
                        {rel.year} · {rel.source === 'trakt' ? 'Trakt' : 'TMDB'}
                      </p>
                    </div>
                  </button>
                ))}
          </div>
        </section>
      ) : null}

      {downloadToast ? (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 left-1/2 z-[65] flex -translate-x-1/2 items-center gap-2 rounded-full border bg-[#121216]/95 px-4 py-2 text-xs font-medium shadow-2xl backdrop-blur-md ${
            downloadToast.toLowerCase().includes('switching')
              ? 'border-amber-400/40 text-amber-100'
              : 'border-emerald-400/35 text-emerald-200'
          }`}
        >
          {downloadToast.toLowerCase().includes('switching') ? (
            <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-300" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
          )}
          <span>{downloadToast}</span>
        </div>
      ) : null}

      {downloadModalTarget ? (
        <DownloadModal
          target={downloadModalTarget}
          sjDownloaderUrl={sjDownloaderUrl}
          onClose={() => setDownloadModalTarget(null)}
        />
      ) : null}

      {showBackupSourcesModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Search Hindi full print for ${activeTitle}`}
          onClick={() => setShowBackupSourcesModal(false)}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md overflow-hidden rounded-t-2xl border border-white/15 bg-[#121216] p-5 shadow-2xl sm:rounded-2xl sm:p-6"
          >
            <button
              type="button"
              onClick={() => setShowBackupSourcesModal(false)}
              aria-label="Close backup sources search"
              className="absolute right-3 top-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/5 text-zinc-300 transition-colors hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="pr-8">
              <h3 className="font-display text-base font-bold text-white sm:text-lg">
                🌐 Hindi Full Print — Backup Sources
              </h3>
              <p className="mt-1 truncate text-xs text-zinc-400">{cleanTitleForSearch}</p>
            </div>

            <p className="mt-3 rounded-xl border border-white/10 bg-zinc-900/70 p-3 text-xs leading-relaxed text-zinc-300">
              {isCopyrightLockedRelease
                ? 'New theatrical movies may be strictly copyright-locked on free embedded APIs. Open any safe multi-source search below to check official studio channels or public archives:'
                : 'Search verified Hindi/Urdu full movie sources across external archives and video platforms:'}
            </p>

            <div className="mt-4 space-y-2">
              {(() => {
                const searchBase = [
                  cleanTitleForSearch,
                  session.mediaItem?.year && session.mediaItem.year > 1920
                    ? String(session.mediaItem.year)
                    : '',
                  'Hindi full movie',
                ]
                  .filter(Boolean)
                  .join(' ');
                const encoded = encodeURIComponent(searchBase);
                const links = [
                  {
                    label: 'YouTube — Official Hindi Full Movie Search',
                    href: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${searchBase} official`)}`,
                    accent: true,
                  },
                  {
                    label: 'Dailymotion — Full Movie Search',
                    href: `https://www.dailymotion.com/search/${encoded}/videos`,
                  },
                  {
                    label: 'Internet Archive (Archive.org) Search',
                    href: `https://archive.org/search?query=${encoded}`,
                  },
                  {
                    label: 'Vimeo HD Search',
                    href: `https://vimeo.com/search?q=${encoded}`,
                  },
                ];
                return links.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowBackupSourcesModal(false)}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
                      link.accent
                        ? 'bg-[#e50914] text-white hover:bg-[#c80711]'
                        : 'border border-white/15 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white'
                    }`}
                  >
                    <span>{link.label}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                  </a>
                ));
              })()}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
