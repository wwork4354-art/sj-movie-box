import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Bookmark,
  Check,
  Download,
  Globe,
  Link2,
  ListMusic,
  Maximize,
  Minimize,
  Play,
  Settings2,
  Upload,
  X,
} from 'lucide-react';
import {
  LANGUAGES_13,
  QUALITY_OPTIONS,
  SAMPLE_STREAMS,
} from '../constants';
import type {
  M3UChannel,
  PlayerSession,
  QualityOption,
} from '../types';
import { parseM3UPlaylist, validateStreamUrl } from '../utils/safeFilter';

interface VideoPlayerModalProps {
  session: PlayerSession;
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

  const selectedLang = LANGUAGES_13.find((l) => l.code === languageCode) ?? LANGUAGES_13[0];
  const selectedQuality = QUALITY_OPTIONS.find((q) => q.id === quality) ?? QUALITY_OPTIONS[0];

  // Sync asynchronously loaded TMDB trailer ID into the open player
  useEffect(() => {
    if (session.youtubeId && !activeYoutubeId && !activeDirectUrl) {
      setActiveYoutubeId(session.youtubeId);
    }
  }, [session.youtubeId, activeYoutubeId, activeDirectUrl]);

  // Escape key closes modal; F toggles fullscreen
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

  // Attach HLS.js / HTML5 video for direct streams
  useEffect(() => {
    const video = videoRef.current;
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (!activeDirectUrl || activeYoutubeId || !video) {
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
  }, [activeDirectUrl, activeYoutubeId]);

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
      setActiveTitle('Custom YouTube Stream');
      setActiveSubtitle(`Playing via safe embed · ${selectedLang.name}`);
      return;
    }

    // If user pasted an M3U playlist file (not single m3u8 manifest), attempt to parse channels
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
            setActiveTitle(channels[0].name);
            setActiveSubtitle(`M3U Playlist · ${channels.length} safe channels`);
            return;
          }
        }
      } catch {
        // Fall through to direct playback attempt
      }
    }

    setActiveYoutubeId(undefined);
    setActiveDirectUrl(check.url);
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
      setActiveTitle(channels[0].name);
      setActiveSubtitle(`${channels[0].group} · ${channels.length} channels loaded`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectChannel = (ch: M3UChannel) => {
    const ytCheck = validateStreamUrl(ch.url);
    if (!ytCheck.valid) {
      setStreamError(ytCheck.error ?? 'Blocked stream URL');
      return;
    }
    setStreamError(null);
    if (ytCheck.youtubeId) {
      setActiveDirectUrl(undefined);
      setActiveYoutubeId(ytCheck.youtubeId);
    } else {
      setActiveYoutubeId(undefined);
      setActiveDirectUrl(ytCheck.url);
    }
    setActiveTitle(ch.name);
    setActiveSubtitle(`${ch.group} · ${selectedLang.name}`);
  };

  const youtubeSrc = activeYoutubeId
    ? `https://www.youtube-nocookie.com/embed/${activeYoutubeId}?autoplay=1&rel=0&modestbranding=1&hl=${encodeURIComponent(
        selectedLang.ytCode
      )}&cc_lang_pref=${encodeURIComponent(selectedLang.ytCode)}`
    : null;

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

          {/* Playlist drawer toggle when loaded */}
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

          {/* Fullscreen toggle */}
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

          {/* Close player */}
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
          {youtubeSrc ? (
            <iframe
              key={`${activeYoutubeId}-${selectedLang.ytCode}`}
              src={youtubeSrc}
              title={activeTitle}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              className="h-full w-full border-0"
            />
          ) : activeDirectUrl ? (
            <video
              ref={videoRef}
              controls
              playsInline
              className="max-h-full w-full bg-black object-contain"
            />
          ) : (
            <div className="max-w-md space-y-3 px-6 text-center">
              <p className="font-display text-lg font-semibold text-white">
                Paste any stream or M3U link above
              </p>
              <p className="text-sm text-zinc-400">
                Supports HLS (.m3u8), M3U playlists, direct MP4/WebM links, and safe YouTube links in landscape fullscreen.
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

      {/* Bottom Controls Strip: Quality (4K IMAX–480p), 13 Languages, Watchlist, Offline Vault */}
      <div className="relative shrink-0 border-t border-white/10 bg-[#09090b]/95 px-3 py-2.5 backdrop-blur-md sm:px-5 sm:py-3">
        {/* Popover Menus */}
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

          <div className="flex items-center gap-2">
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
                  <span>{isSaved ? 'Saved' : 'Watchlist'}</span>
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
                  <span>{isDownloaded ? 'In Vault' : 'Offline Vault'}</span>
                </button>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
