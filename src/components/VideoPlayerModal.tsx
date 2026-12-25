import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  Bookmark,
  Check,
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
  Settings2,
  Tv,
  Upload,
  X,
} from 'lucide-react';
import {
  LANGUAGES_13,
  QUALITY_OPTIONS,
  SAMPLE_STREAMS,
  getQualityMeta,
} from '../constants';
import type {
  ArchiveItem,
  DailymotionVideo,
  M3UChannel,
  PlayerSession,
  QualityOption,
  VimeoVideo,
  YouTubeLongVideo,
} from '../types';
import {
  OFFICIAL_CHANNEL_PRESETS,
  buildFullYouTubeSearchQuery,
  resolveArchiveMp4Url,
  searchArchiveOrgSafe,
} from '../utils/archive';
import {
  buildDailymotionEmbedUrl,
  buildDailymotionWatchUrl,
  searchDailymotionLongVideos,
} from '../utils/dailymotion';
import { parseM3UPlaylist, validateStreamUrl } from '../utils/safeFilter';
import {
  buildVimeoEmbedUrl,
  buildVimeoWatchUrl,
  searchVimeoSafeVideos,
} from '../utils/vimeo';
import { searchYouTubeLongVideos } from '../utils/youtubeApi';
import { YouTubeEmbedStage } from './YouTubeEmbedStage';

interface VideoPlayerModalProps {
  session: PlayerSession;
  youtubeApiKey: string;
  vimeoToken: string;
  quality: QualityOption;
  languageCode: string;
  isSaved: boolean;
  isDownloaded: boolean;
  onChangeQuality: (q: QualityOption) => void;
  onChangeLanguage: (code: string) => void;
  onToggleSave: () => void;
  onSaveOffline: () => void;
  onClose: () => void;
}

export function VideoPlayerModal({
  session,
  youtubeApiKey,
  vimeoToken,
  quality,
  languageCode,
  isSaved,
  isDownloaded,
  onChangeQuality,
  onChangeLanguage,
  onToggleSave,
  onSaveOffline,
  onClose,
}: VideoPlayerModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isMusicSession = Boolean(session.musicTrack);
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
  const [showSettingsMenu, setShowSettingsMenu] = useState<'none' | 'quality' | 'language'>('none');

  // YouTube Data API v3 (>20 min) live lookup & embed error fallback state
  const [ytLongMatches, setYtLongMatches] = useState<YouTubeLongVideo[]>([]);
  const [selectedYtLongId, setSelectedYtLongId] = useState<string | null>(null);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytEmbedError, setYtEmbedError] = useState<{ videoId: string; reason: string } | null>(
    null
  );
  const [ytFallbackNotice, setYtFallbackNotice] = useState<string | null>(null);
  const failedYtIdsRef = useRef<Set<string>>(new Set());
  const autoFallbackTriggeredRef = useRef(false);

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

  const selectedLang = LANGUAGES_13.find((l) => l.code === languageCode) ?? LANGUAGES_13[0];
  const selectedQuality = getQualityMeta(quality);
  const is4KSelected = selectedQuality.tier === '4k';
  const qualityBadgeClass =
    selectedQuality.tier === '4k'
      ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
      : selectedQuality.tier === '1080p'
        ? 'border-[#e50914]/50 bg-[#e50914]/20 text-red-100'
        : selectedQuality.tier === '720p'
          ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
          : selectedQuality.tier === '480p'
            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
            : 'border-white/20 bg-white/10 text-zinc-100';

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
        const cap =
          selectedQuality.tier === '480p'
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
        void video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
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
    };
  }, [activeDirectUrl, playMode]);

  // Dynamically apply HLS quality cap when the user switches quality during M3U8 playback
  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls || hls.levels.length === 0) return;
    const cap =
      selectedQuality.tier === '480p'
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
    : session.mediaItem?.category === 'pak_drama' ||
        session.mediaItem?.category === 'turkish_drama' ||
        session.mediaItem?.category === 'series' ||
        session.mediaItem?.category === 'cartoon'
      ? 'Watch Full Episode'
      : 'Watch Full Movie';

  const trailerTabLabel = isExactFullYoutube ? 'Play Official Full Upload' : 'Official Trailer';

  const baseFullSearchQuery = session.customSearchQuery
    ? channelPreset === 'auto'
      ? session.customSearchQuery
      : buildFullYouTubeSearchQuery(
          session.customSearchQuery,
          session.mediaItem?.category,
          channelPreset
        )
    : buildFullYouTubeSearchQuery(
        activeTitle,
        session.mediaItem?.category,
        channelPreset
      );

  const fullSearchQuery =
    is4KSelected && !/\b(4k|2160p|uhd|ultra\s*hd)\b/i.test(baseFullSearchQuery)
      ? `${baseFullSearchQuery} 4K Ultra HD`
      : baseFullSearchQuery;

  const ytVqParam = encodeURIComponent(selectedQuality.ytVq);

  const activeYtVideoId =
    playMode === 'full' && !session.isCustomStream && !isMusicSession
      ? selectedYtLongId
      : playMode === 'trailer'
        ? activeYoutubeId ?? null
        : null;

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

  const buildDmQueryForTitle = () =>
    session.mediaItem?.category === 'pak_drama'
      ? `${session.title} full episode`
      : session.mediaItem?.category === 'turkish_drama'
        ? `${session.title} urdu dubbed full episode`
        : session.mediaItem?.category === 'cartoon'
          ? `${session.title} cartoon full episode`
          : `${session.title} full movie`;

  const triggerSmartFallbackToDailymotionOrArchive = async (reason: string) => {
    setDmLoading(true);
    setDmNotice(null);
    setYtFallbackNotice(null);

    const dmRes = await searchDailymotionLongVideos(buildDmQueryForTitle(), undefined, 15);
    setDmLoading(false);

    if (!dmRes.error && dmRes.videos.length > 0) {
      setDmMatches(dmRes.videos);
      setActiveDmId(dmRes.videos[0].id);
      setActiveSubtitle(
        `${dmRes.videos[0].durationLabel} · ${dmRes.videos[0].ownerName} · Dailymotion`
      );
      setYtEmbedError(null);
      setPlayMode('dailymotion');
      setYtFallbackNotice(`${reason} Auto-switched to Dailymotion (20+ min full-length).`);
      return;
    }

    // No Dailymotion match: show crisp error/recovery screen with 1-click Dailymotion / Archive.org MP4 buttons
    setYtEmbedError({
      videoId: activeYtVideoId || 'unavailable',
      reason: `${reason} We couldn't find a 20+ minute Dailymotion copy yet — try Archive.org MP4 below.`,
    });
  };

  // Automatically query YouTube Data API v3 (videoEmbeddable=true, type=video, part=snippet, videoDuration=long, safeSearch=strict)
  // If VITE_YOUTUBE_API_KEY is missing (or returns 0 embeddable matches), auto-fallback to keyless Dailymotion search.
  useEffect(() => {
    if (playMode !== 'full' || session.isCustomStream || isMusicSession) {
      return;
    }

    setYtEmbedError(null);

    if (!youtubeApiKey.trim()) {
      setYtLongMatches([]);
      setSelectedYtLongId(null);
      setYtLoading(false);
      if (!autoFallbackTriggeredRef.current) {
        autoFallbackTriggeredRef.current = true;
        void triggerSmartFallbackToDailymotionOrArchive(
          'YouTube API key is not configured.'
        );
      } else {
        setYtEmbedError({
          videoId: 'no-api-key',
          reason:
            'Add VITE_YOUTUBE_API_KEY in Settings for direct YouTube search, or watch immediately on Dailymotion / Archive.org MP4.',
        });
      }
      return;
    }

    const controller = new AbortController();
    setYtLoading(true);
    setSelectedYtLongId(null);

    const videoDefinition: 'any' | 'high' | 'standard' =
      selectedQuality.tier === '4k' ||
      selectedQuality.tier === '1080p' ||
      selectedQuality.tier === '720p'
        ? 'high'
        : selectedQuality.tier === '480p'
          ? 'standard'
          : 'any';

    void searchYouTubeLongVideos(fullSearchQuery, youtubeApiKey, controller.signal, 8, {
      videoDefinition,
      prefer4K: is4KSelected,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        const usable = res.videos.filter((v) => !failedYtIdsRef.current.has(v.videoId));
        setYtLongMatches(usable);
        if (usable.length > 0) {
          setSelectedYtLongId(usable[0].videoId);
          setYtEmbedError(null);
        } else {
          if (!autoFallbackTriggeredRef.current) {
            autoFallbackTriggeredRef.current = true;
            void triggerSmartFallbackToDailymotionOrArchive(
              res.error || 'No embeddable full-length YouTube upload was found for this title.'
            );
          } else {
            setYtEmbedError({
              videoId: 'no-embeddable-match',
              reason:
                res.error ||
                'No embeddable full-length YouTube video matched this search.',
            });
          }
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setYtLoading(false);
      });

    return () => controller.abort();
  }, [
    playMode,
    fullSearchQuery,
    youtubeApiKey,
    session.isCustomStream,
    isMusicSession,
    selectedQuality.tier,
    is4KSelected,
  ]);

  const handleYouTubeEmbedError = (failedId: string, reason: string) => {
    failedYtIdsRef.current.add(failedId);

    // If we have another untested embeddable YouTube match in full mode, automatically try it first
    if (playMode === 'full') {
      const nextMatch = ytLongMatches.find((v) => !failedYtIdsRef.current.has(v.videoId));
      if (nextMatch) {
        setSelectedYtLongId(nextMatch.videoId);
        setYtFallbackNotice('Skipped an embed-restricted upload and switched to the next YouTube match.');
        return;
      }
    }

    setYtEmbedError({ videoId: failedId, reason });
  };

  // 1-click "Switch to Dailymotion / Archive.org MP4" recovery action
  const handleSwitchToDailymotionOrArchive = async () => {
    setYtEmbedError(null);
    setYtFallbackNotice(null);
    setDmLoading(true);
    setDmNotice(null);
    setPlayMode('dailymotion');

    if (activeDmId) {
      setDmLoading(false);
      return;
    }

    const dmRes = await searchDailymotionLongVideos(buildDmQueryForTitle(), undefined, 15);
    setDmLoading(false);
    if (!dmRes.error && dmRes.videos.length > 0) {
      setDmMatches(dmRes.videos);
      setActiveDmId(dmRes.videos[0].id);
      setActiveSubtitle(
        `${dmRes.videos[0].durationLabel} · ${dmRes.videos[0].ownerName} · Dailymotion`
      );
      return;
    }

    // Automatically chain to Archive.org MP4 when Dailymotion has no 20+ min match
    await handleFindArchiveMp4();
  };

  // Search Internet Archive (no API key needed) for direct public-domain full MP4 copies of this title
  const handleFindArchiveMp4 = async () => {
    setPlayMode('mp4');
    if (activeDirectUrl && activeArchiveId) {
      return;
    }
    setArchiveLoading(true);
    setArchiveNotice(null);
    const kind = session.mediaItem?.category === 'cartoon' ? 'cartoon' : 'all';
    const matches = await searchArchiveOrgSafe(activeTitle, kind);
    setArchiveMatches(matches);
    if (matches.length === 0) {
      setArchiveNotice(
        `No public-domain full MP4 copy of "${activeTitle}" was found on Archive.org. Switch back to Watch Full Movie / Episode or try a custom M3U/MP4 link.`
      );
      setArchiveLoading(false);
      return;
    }
    const mp4 = await resolveArchiveMp4Url(matches[0].identifier, selectedQuality.tier);
    setArchiveLoading(false);
    if (mp4) {
      setActiveArchiveId(matches[0].identifier);
      setActiveDirectUrl(mp4);
      setActiveSubtitle(
        `${matches[0].year} · Internet Archive MP4 (${selectedQuality.badge})`
      );
    } else {
      setArchiveNotice('Found an Archive.org item, but no direct playable MP4 file was listed.');
    }
  };

  const handleSelectArchiveMatch = async (item: ArchiveItem) => {
    setArchiveLoading(true);
    setArchiveNotice(null);
    const mp4 = await resolveArchiveMp4Url(item.identifier, selectedQuality.tier);
    setArchiveLoading(false);
    if (mp4) {
      setActiveArchiveId(item.identifier);
      setActiveDirectUrl(mp4);
      setActiveTitle(item.title);
      setActiveSubtitle(`${item.year} · Internet Archive MP4 (${selectedQuality.badge})`);
    } else {
      setArchiveNotice('No playable MP4 file found for that Archive.org upload.');
    }
  };

  // Re-select Internet Archive MP4 resolution when switching quality tier
  useEffect(() => {
    if (playMode !== 'mp4' || !activeArchiveId) return;
    let cancelled = false;
    void resolveArchiveMp4Url(activeArchiveId, selectedQuality.tier).then((mp4) => {
      if (cancelled || !mp4 || mp4 === activeDirectUrl) return;
      setActiveDirectUrl(mp4);
    });
    return () => {
      cancelled = true;
    };
  }, [playMode, activeArchiveId, selectedQuality.tier]);

  // Search Dailymotion public API (no key required) for 20+ min full-length uploads of this title
  const handleWatchOnDailymotion = async () => {
    setPlayMode('dailymotion');
    if (activeDmId) {
      return;
    }
    setDmLoading(true);
    setDmNotice(null);
    const dmQuery = session.mediaItem?.category === 'pak_drama'
      ? `${session.title} full episode`
      : session.mediaItem?.category === 'turkish_drama'
        ? `${session.title} urdu dubbed full episode`
        : session.mediaItem?.category === 'cartoon'
          ? `${session.title} cartoon full episode`
          : `${session.title} full movie`;
    const res = await searchDailymotionLongVideos(dmQuery, undefined, 15);
    setDmLoading(false);
    if (res.error) {
      setDmNotice(res.error);
      return;
    }
    setDmMatches(res.videos);
    if (res.videos.length === 0) {
      setDmNotice(
        `No 20+ minute family-safe copy of "${session.title}" was found on Dailymotion. Try switching back to YouTube Full-Length or Archive.org MP4.`
      );
      return;
    }
    setActiveDmId(res.videos[0].id);
    setActiveSubtitle(`${res.videos[0].durationLabel} · ${res.videos[0].ownerName} · Dailymotion`);
  };

  const handleSelectDailymotionMatch = (vid: DailymotionVideo) => {
    setDmNotice(null);
    setActiveDmId(vid.id);
    setActiveTitle(vid.title);
    setActiveSubtitle(`${vid.durationLabel} · ${vid.ownerName} · Dailymotion`);
  };

  // Search Vimeo API (optional Bearer token, content_rating=safe) for safe HD/4K matches
  const handleWatchOnVimeo = async (forceRefresh = false) => {
    setPlayMode('vimeo');
    if (activeVimeoId && !forceRefresh) {
      return;
    }
    if (!vimeoToken.trim()) {
      setVimeoNotice(
        'Vimeo HD playback requires an optional VITE_VIMEO_TOKEN or access token in Settings. YouTube, Dailymotion, and Archive.org work immediately without a token.'
      );
      return;
    }
    setVimeoLoading(true);
    setVimeoNotice(null);
    const res = await searchVimeoSafeVideos(
      session.title,
      vimeoToken,
      undefined,
      15,
      is4KSelected
    );
    setVimeoLoading(false);
    if (res.error) {
      setVimeoNotice(res.error);
      return;
    }
    setVimeoMatches(res.videos);
    if (res.videos.length === 0) {
      setVimeoNotice(
        `No safe ${is4KSelected ? '4K/UHD' : 'HD'} Vimeo video matched "${session.title}". Try YouTube Full-Length, Dailymotion, or Archive.org MP4.`
      );
      return;
    }
    setActiveVimeoId(res.videos[0].id);
    setActiveSubtitle(
      `${res.videos[0].durationLabel} · ${res.videos[0].qualityLabel ?? 'HD'} · ${res.videos[0].ownerName} · Vimeo`
    );
  };

  const handleSelectVimeoMatch = (vid: VimeoVideo) => {
    setVimeoNotice(null);
    setActiveVimeoId(vid.id);
    setActiveTitle(vid.title);
    setActiveSubtitle(
      `${vid.durationLabel} · ${vid.qualityLabel ?? 'HD'} · ${vid.ownerName} · Vimeo`
    );
  };

  // Re-prioritize Vimeo results if user switches to/from 4K while inside Vimeo mode
  useEffect(() => {
    if (playMode !== 'vimeo' || !vimeoToken.trim() || vimeoMatches.length === 0) return;
    let cancelled = false;
    void searchVimeoSafeVideos(session.title, vimeoToken, undefined, 15, is4KSelected).then(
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

  const isDirectMp4Downloadable =
    Boolean(activeDirectUrl) &&
    activeDirectUrl!.toLowerCase().includes('.mp4');

  const showModeSwitcher = !session.isCustomStream && !isMusicSession;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing ${activeTitle}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#050507] text-white"
    >
      {/* Top Player Control Bar */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#09090b]/95 px-3 py-2.5 backdrop-blur-md sm:px-5 sm:py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="font-display truncate text-sm font-semibold text-white sm:text-base">
              {activeTitle}
            </h2>
            <span
              className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase ${qualityBadgeClass}`}
            >
              {selectedQuality.badge}
            </span>
          </div>
          <p className="flex items-center gap-1.5 truncate text-xs text-zinc-400">
            <span className="truncate">{activeSubtitle}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{selectedQuality.res}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedLang.name}</span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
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
                <span>{hasDirectMp4 ? 'Full MP4 (Direct)' : 'Archive.org MP4'}</span>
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
                <button
                  type="button"
                  onClick={() => void handleSwitchToDailymotionOrArchive()}
                  className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-3 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 hover:text-amber-100"
                >
                  <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Switch to Dailymotion / Archive.org MP4</span>
                </button>
                <a
                  href={
                    playMode === 'trailer' && activeYoutubeId
                      ? `https://www.youtube.com/watch?v=${encodeURIComponent(activeYoutubeId)}`
                      : `https://www.youtube.com/results?search_query=${encodeURIComponent(
                          fullSearchQuery
                        )}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
                >
                  <span>Open on YouTube</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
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
                    Finding 20+ min uploads...
                  </span>
                ) : null}
              </div>

              {ytLongMatches.length > 0 ? (
                <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <span className="mr-1 shrink-0 text-[11px] text-emerald-400">
                    20+ min matches:
                  </span>
                  {ytLongMatches.map((vid) => {
                    const isPicked = selectedYtLongId === vid.videoId;
                    return (
                      <button
                        key={vid.videoId}
                        type="button"
                        onClick={() => {
                          setYtEmbedError(null);
                          setSelectedYtLongId(vid.videoId);
                        }}
                        title={`${vid.title} — ${vid.channelTitle}`}
                        className={`min-h-[28px] max-w-[250px] shrink-0 cursor-pointer truncate rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                          isPicked
                            ? 'border-[#e50914] bg-[#e50914]/20 text-white'
                            : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                        }`}
                      >
                        {vid.definitionLabel ? `[${vid.definitionLabel}] ` : ''}
                        {vid.channelTitle}: {vid.title}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Dailymotion 20+ min match switcher */}
          {playMode === 'dailymotion' && dmMatches.length > 1 ? (
            <div className="cinema-scroll mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="mr-1 shrink-0 text-[11px] text-sky-400">
                Dailymotion 20+ min:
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

      {/* Sleek Video Quality Selector Bar (Auto, 4K Ultra HD 2160p, 1080p Full HD, 720p HD, 480p Data Saver) */}
      <div className="shrink-0 border-b border-white/10 bg-[#0b0b0f] px-3 py-1.5 sm:px-5">
        <div className="cinema-scroll flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-1.5">
            <span className="mr-1 shrink-0 text-[11px] font-semibold tracking-wide text-zinc-400">
              Quality:
            </span>
            {QUALITY_OPTIONS.map((q) => {
              const active = q.id === selectedQuality.id;
              const is4k = q.tier === '4k';
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onChangeQuality(q.id)}
                  aria-pressed={active}
                  className={`inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? is4k
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                        : 'border-[#e50914] bg-[#e50914]/20 text-white'
                      : 'border-white/10 bg-zinc-900/80 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                  }`}
                >
                  <span>{q.label}</span>
                </button>
              );
            })}
          </div>

          <span
            className={`hidden shrink-0 items-center rounded border px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase sm:inline-flex ${qualityBadgeClass}`}
          >
            {selectedQuality.badge} · {selectedQuality.bitrate}
          </span>
        </div>
      </div>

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

      {/* Main Landscape Stage */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="relative flex flex-1 items-center justify-center bg-black">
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
                Searching Dailymotion for 20+ minute full-length family-safe videos...
              </p>
            </div>
          ) : playMode === 'dailymotion' && dmNotice && !activeDmId ? (
            <div className="max-w-md space-y-3 px-6 text-center">
              <p className="font-display text-base font-semibold text-white">
                Dailymotion Full-Length Search
              </p>
              <p className="text-sm text-zinc-400">{dmNotice}</p>
              <button
                type="button"
                onClick={() => setPlayMode('full')}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white hover:bg-[#c80711]"
              >
                <Tv className="h-4 w-4" aria-hidden="true" />
                <span>Switch to YouTube Full-Length</span>
              </button>
            </div>
          ) : playMode === 'mp4' && archiveLoading ? (
            <div className="flex flex-col items-center gap-3 px-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#e50914]" aria-hidden="true" />
              <p className="text-sm text-zinc-300">
                Searching Internet Archive (archive.org) for a full-length public-domain MP4...
              </p>
            </div>
          ) : playMode === 'mp4' && activeDirectUrl ? (
            <video
              ref={videoRef}
              controls
              playsInline
              className="max-h-full w-full bg-black object-contain"
            />
          ) : playMode === 'mp4' && archiveNotice ? (
            <div className="max-w-md space-y-3 px-6 text-center">
              <p className="font-display text-base font-semibold text-white">
                Archive.org Public Domain Search
              </p>
              <p className="text-sm text-zinc-400">{archiveNotice}</p>
              <button
                type="button"
                onClick={() => setPlayMode('full')}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white hover:bg-[#c80711]"
              >
                <Tv className="h-4 w-4" aria-hidden="true" />
                <span>Switch to YouTube Full-Length</span>
              </button>
            </div>
          ) : (playMode === 'full' || playMode === 'trailer') && (ytLoading || dmLoading) ? (
            <div className="flex flex-col items-center gap-3 px-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#e50914]" aria-hidden="true" />
              <p className="text-sm text-zinc-300">
                {dmLoading
                  ? 'YouTube unavailable — switching automatically to Dailymotion (20+ min)...'
                  : 'Finding embeddable full-length videos (videoEmbeddable=true)...'}
              </p>
            </div>
          ) : (playMode === 'full' || playMode === 'trailer') && ytEmbedError ? (
            <div className="max-w-lg space-y-4 rounded-2xl border border-white/10 bg-[#111115]/95 px-6 py-7 text-center shadow-2xl">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <p className="font-display text-lg font-semibold text-white">
                  YouTube Embed Unavailable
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
                  <span>Switch to Dailymotion / Archive.org MP4</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleFindArchiveMp4()}
                  className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 text-xs font-semibold text-zinc-100 transition-colors hover:bg-zinc-800"
                >
                  <Film className="h-4 w-4" aria-hidden="true" />
                  <span>Archive.org MP4</span>
                </button>
                <a
                  href={
                    playMode === 'trailer' && activeYoutubeId
                      ? `https://www.youtube.com/watch?v=${encodeURIComponent(activeYoutubeId)}`
                      : `https://www.youtube.com/results?search_query=${encodeURIComponent(
                          fullSearchQuery
                        )}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-950 px-3.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-white"
                >
                  <span>Open on YouTube</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          ) : activeYtVideoId ? (
            <YouTubeEmbedStage
              key={`${playMode}-${activeYtVideoId}-${selectedQuality.tier}-${selectedLang.ytCode}`}
              videoId={activeYtVideoId}
              title={activeTitle}
              langCode={selectedLang.ytCode}
              vq={ytVqParam}
              onEmbedError={handleYouTubeEmbedError}
            />
          ) : iframeSrc ? (
            <iframe
              key={`${playMode}-${channelPreset}-${selectedQuality.tier}-${activeVimeoId ?? 'novimeo'}-${activeDmId ?? 'nodm'}-${selectedLang.ytCode}`}
              src={iframeSrc}
              title={activeTitle}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen; web-share"
              allowFullScreen
              className="h-full w-full border-0"
            />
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
                  : 'You can switch immediately between Dailymotion, Archive.org MP4, Vimeo HD, or YouTube.'}
              </p>
              {!session.isCustomStream && !isMusicSession ? (
                <button
                  type="button"
                  onClick={() => void handleSwitchToDailymotionOrArchive()}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white hover:bg-[#c80711]"
                >
                  <Tv className="h-4 w-4" aria-hidden="true" />
                  <span>Switch to Dailymotion / Archive.org MP4</span>
                </button>
              ) : null}
            </div>
          )}

          {/* Auto-fallback notice banner when switching seamlessly from YouTube */}
          {ytFallbackNotice ? (
            <div className="absolute left-3 right-28 top-3 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/35 bg-zinc-950/90 px-3 py-2 text-xs text-amber-100 shadow-lg backdrop-blur-md">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
              <span className="flex-1 truncate">{ytFallbackNotice}</span>
              <button
                type="button"
                onClick={() => void handleFindArchiveMp4()}
                className="shrink-0 cursor-pointer font-semibold text-amber-300 underline decoration-amber-400/50 underline-offset-2 hover:text-amber-200"
              >
                Try Archive.org MP4
              </button>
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

          {/* Floating crisp quality badge on player stage */}
          <div className="pointer-events-none absolute right-3 top-3 z-10 hidden sm:inline-flex">
            <span
              className={`rounded border px-2 py-1 font-mono text-[10px] font-bold tracking-widest uppercase shadow-lg backdrop-blur-md ${qualityBadgeClass}`}
            >
              {selectedQuality.badge}
            </span>
          </div>

          {streamError ? (
            <div className="absolute inset-x-4 bottom-4 mx-auto max-w-lg rounded-lg border border-red-500/30 bg-zinc-950/95 px-4 py-3 text-xs text-red-200 backdrop-blur-md">
              {streamError}
            </div>
          ) : null}
        </div>

        {/* M3U Playlist Drawer */}
        {showPlaylist && playlist.length > 0 ? (
          <aside className="flex w-72 shrink-0 flex-col border-l border-white/10 bg-[#0d0d11] sm:w-80">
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
                    className={`flex min-h-[44px] cursor-pointer flex-col items-start justify-center rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? q.tier === '4k'
                          ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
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
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDirectMp4Downloadable ? (
              <a
                href={activeDirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={`${activeTitle.replace(/[^a-z0-9]+/gi, '_')}.mp4`}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/50 px-3 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-900/60"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download MP4</span>
              </a>
            ) : null}

            <a
              href="https://workers.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#e50914] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download via SJ Downloader</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>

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
    </div>
  );
}
