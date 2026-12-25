import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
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
  buildYouTubeSearchEmbedUrl,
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

  // YouTube Data API v3 (>20 min) live lookup state
  const [ytLongMatches, setYtLongMatches] = useState<YouTubeLongVideo[]>([]);
  const [selectedYtLongId, setSelectedYtLongId] = useState<string | null>(null);
  const [ytLoading, setYtLoading] = useState(false);

  // Internet Archive (archive.org) direct MP4 live lookup state
  const [archiveMatches, setArchiveMatches] = useState<ArchiveItem[]>([]);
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
  const selectedQuality = QUALITY_OPTIONS.find((q) => q.id === quality) ?? QUALITY_OPTIONS[0];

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

  const fullSearchQuery = session.customSearchQuery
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

  const iframeSrc =
    playMode === 'vimeo'
      ? activeVimeoId
        ? buildVimeoEmbedUrl(activeVimeoId)
        : null
      : playMode === 'dailymotion'
        ? activeDmId
          ? buildDailymotionEmbedUrl(activeDmId)
          : null
        : playMode === 'full' && !session.isCustomStream && !isMusicSession
          ? selectedYtLongId
            ? `https://www.youtube-nocookie.com/embed/${selectedYtLongId}?autoplay=1&rel=0&modestbranding=1&hl=${encodeURIComponent(
                selectedLang.ytCode
              )}&cc_lang_pref=${encodeURIComponent(selectedLang.ytCode)}`
            : buildYouTubeSearchEmbedUrl(fullSearchQuery, selectedLang.ytCode)
          : playMode === 'trailer' && activeYoutubeId
            ? `https://www.youtube-nocookie.com/embed/${activeYoutubeId}?autoplay=1&rel=0&modestbranding=1&hl=${encodeURIComponent(
                selectedLang.ytCode
              )}&cc_lang_pref=${encodeURIComponent(selectedLang.ytCode)}`
            : null;

  // Automatically query YouTube Data API v3 (videoDuration=long, safeSearch=strict) when in Full mode
  useEffect(() => {
    if (
      playMode !== 'full' ||
      session.isCustomStream ||
      isMusicSession ||
      !youtubeApiKey.trim()
    ) {
      return;
    }

    const controller = new AbortController();
    setYtLoading(true);
    setSelectedYtLongId(null);

    void searchYouTubeLongVideos(fullSearchQuery, youtubeApiKey, controller.signal, 8)
      .then((res) => {
        if (controller.signal.aborted) return;
        setYtLongMatches(res.videos);
        if (res.videos.length > 0) {
          setSelectedYtLongId(res.videos[0].videoId);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setYtLoading(false);
      });

    return () => controller.abort();
  }, [playMode, fullSearchQuery, youtubeApiKey, session.isCustomStream, isMusicSession]);

  // Search Internet Archive (no API key needed) for direct public-domain full MP4 copies of this title
  const handleFindArchiveMp4 = async () => {
    setPlayMode('mp4');
    if (activeDirectUrl && session.archiveIdentifier) {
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
    const mp4 = await resolveArchiveMp4Url(matches[0].identifier);
    setArchiveLoading(false);
    if (mp4) {
      setActiveDirectUrl(mp4);
      setActiveSubtitle(`${matches[0].year} · Internet Archive Public Domain MP4`);
    } else {
      setArchiveNotice('Found an Archive.org item, but no direct playable MP4 file was listed.');
    }
  };

  const handleSelectArchiveMatch = async (item: ArchiveItem) => {
    setArchiveLoading(true);
    setArchiveNotice(null);
    const mp4 = await resolveArchiveMp4Url(item.identifier);
    setArchiveLoading(false);
    if (mp4) {
      setActiveDirectUrl(mp4);
      setActiveTitle(item.title);
      setActiveSubtitle(`${item.year} · Internet Archive Public Domain MP4`);
    } else {
      setArchiveNotice('No playable MP4 file found for that Archive.org upload.');
    }
  };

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

  // Search Vimeo API (optional Bearer token, content_rating=safe) for safe HD matches
  const handleWatchOnVimeo = async () => {
    setPlayMode('vimeo');
    if (activeVimeoId) {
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
    const res = await searchVimeoSafeVideos(session.title, vimeoToken, undefined, 15);
    setVimeoLoading(false);
    if (res.error) {
      setVimeoNotice(res.error);
      return;
    }
    setVimeoMatches(res.videos);
    if (res.videos.length === 0) {
      setVimeoNotice(
        `No safe HD Vimeo video matched "${session.title}". Try YouTube Full-Length, Dailymotion, or Archive.org MP4.`
      );
      return;
    }
    setActiveVimeoId(res.videos[0].id);
    setActiveSubtitle(`${res.videos[0].durationLabel} · ${res.videos[0].ownerName} · Vimeo HD`);
  };

  const handleSelectVimeoMatch = (vid: VimeoVideo) => {
    setVimeoNotice(null);
    setActiveVimeoId(vid.id);
    setActiveTitle(vid.title);
    setActiveSubtitle(`${vid.durationLabel} · ${vid.ownerName} · Vimeo HD`);
  };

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
          <h2 className="font-display truncate text-sm font-semibold text-white sm:text-base">
            {activeTitle}
          </h2>
          <p className="flex items-center gap-1.5 truncate text-xs text-zinc-400">
            <span className="truncate">{activeSubtitle}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{selectedQuality.label}</span>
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

            {playMode === 'full' ? (
              <a
                href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                  fullSearchQuery
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
              >
                <span>Open Full on YouTube</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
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
                        onClick={() => setSelectedYtLongId(vid.videoId)}
                        title={`${vid.title} — ${vid.channelTitle}`}
                        className={`min-h-[28px] max-w-[230px] shrink-0 cursor-pointer truncate rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                          isPicked
                            ? 'border-[#e50914] bg-[#e50914]/20 text-white'
                            : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                        }`}
                      >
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
          ) : iframeSrc ? (
            <iframe
              key={`${playMode}-${channelPreset}-${activeVimeoId ?? 'novimeo'}-${activeDmId ?? 'nodm'}-${selectedYtLongId ?? activeYoutubeId ?? 'search'}-${selectedLang.ytCode}`}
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
                  : 'Loading official video stream...'}
              </p>
              <p className="text-sm text-zinc-400">
                {session.isCustomStream
                  ? 'Supports HLS (.m3u8), M3U playlists, direct MP4/WebM links, and safe YouTube links in landscape fullscreen.'
                  : 'You can also switch between Watch Full Movie / Full Episode and Official Trailer using the buttons above.'}
              </p>
            </div>
          )}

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
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {QUALITY_OPTIONS.map((q) => {
                const active = q.id === quality;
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
                        ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                        : 'border-white/10 bg-zinc-900/70 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <span className="text-sm font-semibold">{q.label}</span>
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
