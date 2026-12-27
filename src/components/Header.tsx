import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Film,
  Link2,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  Music2,
  Play,
  Search,
  ShieldCheck,
  Star,
  Tv,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, CURATED_MUSIC } from '../constants';
import type {
  AppTab,
  ArchiveItem,
  AudiusTrack,
  AuthUser,
  JamendoTrack,
  MediaItem,
  MusicTrack,
  TvmazeShow,
  YouTubeLongVideo,
} from '../types';
import {
  CURATED_ARCHIVE_ITEMS,
  resolveArchiveMp4Url,
  searchArchiveOrgSafe,
} from '../utils/archive';
import { searchAudiusTracks } from '../utils/audius';
import { searchJamendoTracks } from '../utils/jamendo';
import { searchOmdbFallback } from '../utils/omdb';
import { sanitizeSearchQuery } from '../utils/safeFilter';
import { searchTmdbSafe } from '../utils/tmdb';
import { searchTvmazeShows } from '../utils/tvmaze';
import { isMusicSearchQuery, searchYouTubeLongVideos } from '../utils/youtubeApi';
import { PosterArtwork } from './PosterArtwork';
import { PWAInstallButton } from './PWAInstallButton';
import { SJLogoMark } from './SJLogo';

interface SpeechRecognitionResultLike {
  [index: number]: { transcript: string };
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface HeaderProps {
  activeTab: AppTab;
  catalog: MediaItem[];
  tmdbApiKey: string;
  omdbApiKey?: string;
  youtubeApiKey?: string;
  jamendoClientId?: string;
  user: AuthUser;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onSelectTab: (tab: AppTab) => void;
  onOpenCustomStream: () => void;
  onSelectMedia: (item: MediaItem) => void;
  onPlayMedia: (item: MediaItem) => void;
  onPlayTrack: (track: MusicTrack) => void;
  onPlayAudiusTrack?: (track: AudiusTrack, queue: AudiusTrack[]) => void;
  onPlayArchive: (item: ArchiveItem, mp4Url: string) => void;
  onPlayYouTubeSearch: (query: string) => void;
  onPlayYouTubeVideo?: (
    video: YouTubeLongVideo,
    allMatches: YouTubeLongVideo[],
    query: string,
    isMusic: boolean
  ) => void;
  onPlayDailymotionSearch?: (query: string) => void;
  onSelectTvmazeShow?: (show: TvmazeShow) => void;
  onOpenProfile: () => void;
  onSecretOwnerTrigger: () => void;
  onLogout: () => void;
}

function buildSmartYouTubeQuery(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';
  if (isMusicSearchQuery(cleaned)) return cleaned;
  if (
    /\b(full\s*movie|full\s*episode|trailer|teaser|cartoon|rhymes?|nursery|poem|song|music|naat|qawwali|nasheed|surah|quran|lyrics?|documentary|highlights?)\b/i.test(
      cleaned
    )
  ) {
    return cleaned;
  }
  if (/\b(drama|season|episode|ep\s*\d+|serial|hum\s*tv|ary|geo\s*tv|green\s*tv|show)\b/i.test(cleaned)) {
    return `${cleaned} full episode`;
  }
  return `${cleaned} full movie`;
}

function mapJamendoToAudiusTrack(t: JamendoTrack): AudiusTrack {
  return {
    id: `jamendo-${t.id}`,
    title: t.title,
    artist: t.artist,
    handle: 'jamendo',
    genre: t.albumName || 'Jamendo MP3',
    durationSeconds: t.durationSeconds,
    durationLabel: t.durationLabel,
    playCount: 0,
    playCountLabel: 'MP3',
    artworkUrl: t.imageUrl || '',
    streamUrl: t.audioUrl,
    permalink: t.shareUrl,
  };
}

const NAV_ITEMS: { id: AppTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'explore', label: 'Explore' },
  { id: 'music', label: 'Music' },
  { id: 'vault', label: 'Vault' },
  { id: 'settings', label: 'Settings' },
];

export function Header({
  activeTab,
  catalog,
  tmdbApiKey,
  omdbApiKey,
  youtubeApiKey = '',
  jamendoClientId = '',
  user,
  searchInputRef,
  onSelectTab,
  onOpenCustomStream,
  onSelectMedia,
  onPlayMedia,
  onPlayTrack,
  onPlayAudiusTrack,
  onPlayArchive,
  onPlayYouTubeSearch,
  onPlayYouTubeVideo,
  onPlayDailymotionSearch,
  onSelectTvmazeShow,
  onOpenProfile,
  onSecretOwnerTrigger,
  onLogout,
}: HeaderProps) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [tmdbHits, setTmdbHits] = useState<MediaItem[]>([]);
  const [youtubeHits, setYoutubeHits] = useState<YouTubeLongVideo[]>([]);
  const [tvmazeHits, setTvmazeHits] = useState<TvmazeShow[]>([]);
  const [archiveHits, setArchiveHits] = useState<ArchiveItem[]>([]);
  const [audiusHits, setAudiusHits] = useState<AudiusTrack[]>([]);
  const [jamendoHits, setJamendoHits] = useState<JamendoTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [instantNonce, setInstantNonce] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const activeSearchAbortRef = useRef<AbortController | null>(null);

  const desktopContainerRef = useRef<HTMLDivElement>(null);
  const mobileContainerRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const desktopInputRef = useRef<HTMLInputElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const logoTapCountRef = useRef(0);
  const logoLastTapRef = useRef(0);

  const handleLogoClick = () => {
    const now = Date.now();
    if (now - logoLastTapRef.current > 1200) {
      logoTapCountRef.current = 1;
    } else {
      logoTapCountRef.current += 1;
    }
    logoLastTapRef.current = now;

    if (logoTapCountRef.current >= 5) {
      logoTapCountRef.current = 0;
      logoLastTapRef.current = 0;
      onSecretOwnerTrigger();
      return;
    }
    onSelectTab('home');
  };

  const setVariantInputRef = (variant: 'desktop' | 'mobile') => (node: HTMLInputElement | null) => {
    if (variant === 'desktop') {
      desktopInputRef.current = node;
    } else {
      mobileInputRef.current = node;
    }
    if (searchInputRef && 'current' in searchInputRef) {
      if (variant === 'desktop' && window.matchMedia('(min-width: 768px)').matches) {
        searchInputRef.current = node;
      } else if (variant === 'mobile' && !window.matchMedia('(min-width: 768px)').matches) {
        searchInputRef.current = node;
      }
    }
  };

  const safetyCheck = useMemo(() => sanitizeSearchQuery(query), [query]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = desktopContainerRef.current?.contains(target) ?? false;
      const inMobile = mobileContainerRef.current?.contains(target) ?? false;
      if (!inDesktop && !inMobile) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        desktopInputRef.current?.blur();
        mobileInputRef.current?.blur();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  // Auto-hide transient voice note
  useEffect(() => {
    if (!voiceNote) return;
    const t = window.setTimeout(() => setVoiceNote(null), 3200);
    return () => window.clearTimeout(t);
  }, [voiceNote]);

  // Live 6-source global search: TMDB (+ OMDb fallback), YouTube, TVmaze, Internet Archive, Audius, Jamendo
  useEffect(() => {
    if (!safetyCheck.safe || !safetyCheck.cleaned) {
      activeSearchAbortRef.current?.abort();
      setTmdbHits([]);
      setYoutubeHits([]);
      setTvmazeHits([]);
      setArchiveHits([]);
      setAudiusHits([]);
      setJamendoHits([]);
      setSearching(false);
      return;
    }

    const cleanedQuery = safetyCheck.cleaned;
    const isInstant = instantNonce > 0;
    const delayMs = isInstant ? 0 : 500;
    const controller = new AbortController();
    activeSearchAbortRef.current?.abort();
    activeSearchAbortRef.current = controller;

    const timer = window.setTimeout(() => {
      setSearching(true);
      const ytQuery = buildSmartYouTubeQuery(cleanedQuery);

      const tmdbPromise = (
        tmdbApiKey.trim()
          ? searchTmdbSafe(tmdbApiKey, cleanedQuery, controller.signal).then(async (res) => {
              if (res.length > 0) return res;
              return searchOmdbFallback(cleanedQuery, omdbApiKey, controller.signal);
            })
          : searchOmdbFallback(cleanedQuery, omdbApiKey, controller.signal)
      )
        .then((mediaRes) => {
          if (!controller.signal.aborted) setTmdbHits(mediaRes);
        })
        .catch(() => {
          if (!controller.signal.aborted) setTmdbHits([]);
        });

      const ytPromise = (
        youtubeApiKey.trim()
          ? searchYouTubeLongVideos(ytQuery, youtubeApiKey, controller.signal, 8).then(
              (res) => res.videos
            )
          : Promise.resolve<YouTubeLongVideo[]>([])
      )
        .then((ytRes) => {
          if (!controller.signal.aborted) setYoutubeHits(ytRes);
        })
        .catch(() => {
          if (!controller.signal.aborted) setYoutubeHits([]);
        });

      const tvmazePromise = searchTvmazeShows(cleanedQuery, controller.signal, 6)
        .then((res) => {
          if (!controller.signal.aborted) setTvmazeHits(res.shows);
        })
        .catch(() => {
          if (!controller.signal.aborted) setTvmazeHits([]);
        });

      const archivePromise = searchArchiveOrgSafe(cleanedQuery, 'all', controller.signal)
        .then((arcRes) => {
          if (!controller.signal.aborted) setArchiveHits(arcRes);
        })
        .catch(() => {
          if (!controller.signal.aborted) setArchiveHits([]);
        });

      const audiusPromise = searchAudiusTracks(cleanedQuery, controller.signal, 6)
        .then((res) => {
          if (!controller.signal.aborted) setAudiusHits(res.tracks);
        })
        .catch(() => {
          if (!controller.signal.aborted) setAudiusHits([]);
        });

      const jamendoPromise = searchJamendoTracks(
        cleanedQuery,
        jamendoClientId,
        controller.signal,
        6
      )
        .then((res) => {
          if (!controller.signal.aborted) setJamendoHits(res.tracks);
        })
        .catch(() => {
          if (!controller.signal.aborted) setJamendoHits([]);
        });

      void Promise.allSettled([
        tmdbPromise,
        ytPromise,
        tvmazePromise,
        archivePromise,
        audiusPromise,
        jamendoPromise,
      ]).finally(() => {
        if (!controller.signal.aborted) setSearching(false);
      });
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [safetyCheck, tmdbApiKey, omdbApiKey, youtubeApiKey, jamendoClientId, instantNonce]);

  const { mediaResults, archiveResults, musicResults } = useMemo(() => {
    if (!safetyCheck.safe || !safetyCheck.cleaned) {
      return {
        mediaResults: [] as MediaItem[],
        archiveResults: [] as ArchiveItem[],
        musicResults: [] as MusicTrack[],
      };
    }
    const q = safetyCheck.cleaned.toLowerCase();

    const localMedia = catalog.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.genre.toLowerCase().includes(q) ||
        CATEGORY_LABELS[item.category].toLowerCase().includes(q) ||
        item.overview.toLowerCase().includes(q) ||
        item.cast.some((c) => c.toLowerCase().includes(q))
    );

    const merged = new Map<string, MediaItem>();
    for (const item of tmdbHits) merged.set(item.id, item);
    for (const item of localMedia) merged.set(item.id, item);

    const localArchive = CURATED_ARCHIVE_ITEMS.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.creator.toLowerCase().includes(q) ||
        a.kind.toLowerCase().includes(q)
    );
    const mergedArchive = new Map<string, ArchiveItem>();
    for (const a of archiveHits) mergedArchive.set(a.identifier, a);
    for (const a of localArchive) mergedArchive.set(a.identifier, a);

    const music = CURATED_MUSIC.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );

    return {
      mediaResults: Array.from(merged.values()).slice(0, 7),
      archiveResults: Array.from(mergedArchive.values()).slice(0, 6),
      musicResults: music.slice(0, 4),
    };
  }, [safetyCheck, catalog, tmdbHits, archiveHits]);

  const handleToggleVoice = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!Recognition) {
      setVoiceNote('Voice search is not supported in this browser.');
      setIsOpen(true);
      return;
    }

    try {
      const rec = new Recognition();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript?.trim() ?? '';
        if (transcript) {
          setQuery(transcript);
          setIsOpen(true);
          setVoiceNote(null);
        }
      };
      rec.onerror = (e) => {
        setIsListening(false);
        if (e.error === 'not-allowed') {
          setVoiceNote('Microphone access was blocked. Allow mic permission to use voice search.');
        } else {
          setVoiceNote('Could not hear clearly. Please try again.');
        }
        setIsOpen(true);
      };
      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
      setVoiceNote(null);
      setIsListening(true);
      setIsOpen(true);
      rec.start();
    } catch {
      setIsListening(false);
      setVoiceNote('Unable to start microphone search.');
    }
  };

  const handleClear = () => {
    setQuery('');
    setTmdbHits([]);
    setYoutubeHits([]);
    setTvmazeHits([]);
    setArchiveHits([]);
    setAudiusHits([]);
    setJamendoHits([]);
    setInstantNonce(0);
    setVoiceNote(null);
    if (window.matchMedia('(min-width: 768px)').matches) {
      desktopInputRef.current?.focus();
    } else {
      mobileInputRef.current?.focus();
    }
  };

  const isMusicIntent = isMusicSearchQuery(safetyCheck.cleaned);
  const hasFullLengthIntent =
    isMusicIntent ||
    /\b(full movie|full episode|drama|full song|full video|episode|hindi dubbed|urdu dubbed|goldmines|shemaroo|rajshri|hum tv|ary digital|cartoon)\b/i.test(
      safetyCheck.cleaned
    );

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!safetyCheck.safe || !safetyCheck.cleaned) return;
    // Trigger immediate live search across all 6 APIs on Enter (skipping debounce wait)
    setIsOpen(true);
    setSearching(true);
    setInstantNonce((n) => n + 1);
  };

  const showDropdown =
    isOpen && (Boolean(query.trim()) || isListening || Boolean(voiceNote));

  const renderSearchBar = (variant: 'desktop' | 'mobile', className: string) => (
    <div
      ref={variant === 'desktop' ? desktopContainerRef : mobileContainerRef}
      className={`relative ${className}`}
    >
      <form
        onSubmit={handleSubmitSearch}
        className={`flex h-10 items-center gap-1.5 rounded-xl border bg-[#141418]/95 px-3 transition-colors ${
          isOpen
            ? 'border-[#e50914] bg-[#16161b]'
            : 'border-white/10 hover:border-white/20'
        }`}
      >
        <Search className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
        <input
          ref={setVariantInputRef(variant)}
          type="search"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setInstantNonce(0);
            setIsOpen(true);
          }}
          placeholder={
            isListening
              ? 'Listening... speak movie or song'
              : 'Search movies, dramas, songs, Quran...'
          }
          aria-label="Search movies, dramas, series, cartoons, songs, and Quran recitations"
          className="h-full min-w-0 flex-1 bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none sm:text-sm [&::-webkit-search-cancel-button]:hidden"
        />

        {searching ? (
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin text-zinc-400"
            aria-hidden="true"
          />
        ) : null}

        {query ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}

        <button
          type="button"
          onClick={handleToggleVoice}
          aria-label={isListening ? 'Stop voice search' : 'Start voice search'}
          title={isListening ? 'Stop voice search' : 'Voice search'}
          className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors ${
            isListening
              ? 'bg-[#e50914] text-white'
              : 'text-zinc-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          {isListening ? (
            <MicOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </form>

      {/* Live Dropdown Results */}
      {showDropdown ? (
        <div
          role="listbox"
          aria-label="Live search results"
          className="absolute inset-x-0 top-full z-50 mt-2 max-h-[72vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#111115]/98 p-3 shadow-2xl shadow-black/70 backdrop-blur-xl sm:min-w-[420px]"
        >
          {voiceNote ? (
            <p className="mb-2 rounded-lg bg-zinc-900 px-3 py-2 text-xs text-amber-300">
              {voiceNote}
            </p>
          ) : null}

          {isListening ? (
            <p className="flex items-center gap-2 rounded-lg bg-[#e50914]/15 px-3 py-2.5 text-xs font-medium text-red-200">
              <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Listening for your search... say a movie, drama, song, or Surah name.</span>
            </p>
          ) : null}

          {!safetyCheck.safe ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-950/30 p-3.5 text-xs text-amber-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span>{safetyCheck.reason}</span>
            </div>
          ) : query.trim() ? (
            <div className="space-y-3">
              {/* Instant Play Matching Videos Row (always shown at top for direct exact-title search) */}
              <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-zinc-200 uppercase">
                    <Play className="h-3 w-3 fill-current text-[#e50914]" aria-hidden="true" />
                    Instant Play Matching Videos
                  </span>
                  <span className="text-[10px] font-medium text-emerald-300">Exact title match</span>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onPlayYouTubeSearch(safetyCheck.cleaned);
                    }}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#e50914]/45 bg-[#e50914]/15 px-2.5 py-2 text-left transition-colors hover:bg-[#e50914]/25"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#e50914] text-white">
                      <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">YouTube</p>
                      <p className="truncate text-[10px] text-red-100/80">
                        {isMusicIntent ? 'Exact song (3–6m)' : 'Exact full match'}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      if (onPlayDailymotionSearch) {
                        onPlayDailymotionSearch(safetyCheck.cleaned);
                      } else {
                        onPlayYouTubeSearch(safetyCheck.cleaned);
                      }
                    }}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-sky-400/35 bg-sky-500/10 px-2.5 py-2 text-left transition-colors hover:bg-sky-500/20"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sky-500 text-white">
                      <Film className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">Dailymotion</p>
                      <p className="truncate text-[10px] text-sky-100/80">Exact fallback</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onSelectTab('music');
                    }}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-2 text-left transition-colors hover:bg-emerald-500/20"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white">
                      <Music2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">Jamendo</p>
                      <p className="truncate text-[10px] text-emerald-100/80">Free MP3 songs</p>
                    </div>
                  </button>
                </div>

                {hasFullLengthIntent ? (
                  <p className="px-0.5 text-[10px] text-zinc-400">
                    Strict filter active for &ldquo;{safetyCheck.cleaned}&rdquo; — wrong titles by the same actor are automatically rejected.
                  </p>
                ) : null}
              </div>

              {/* Live Search Status Banner */}
              {searching ? (
                <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-zinc-900/80 px-3 py-2 text-xs text-zinc-200">
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#e50914]" aria-hidden="true" />
                  <span>Searching TMDB, YouTube, TVmaze, Archive, Audius &amp; Jamendo...</span>
                </div>
              ) : null}

              {/* Live YouTube Video Results */}
              {youtubeHits.length > 0 ? (
                <div className="space-y-1.5 border-t border-white/5 pt-2.5">
                  <div className="flex items-center justify-between px-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e50914]">
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      YouTube Live Results ({youtubeHits.length})
                    </span>
                    <span className="text-[11px] text-zinc-500">1-click play</span>
                  </div>
                  <div className="space-y-1">
                    {youtubeHits.slice(0, 6).map((vid) => (
                      <button
                        key={`yt-live-${vid.videoId}`}
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          if (onPlayYouTubeVideo) {
                            onPlayYouTubeVideo(
                              vid,
                              youtubeHits,
                              buildSmartYouTubeQuery(safetyCheck.cleaned),
                              isMusicIntent
                            );
                          } else {
                            onPlayYouTubeSearch(vid.title);
                          }
                        }}
                        className="group flex w-full cursor-pointer items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-white/5"
                      >
                        <div className="relative h-10 w-16 shrink-0 overflow-hidden rounded-md bg-black">
                          <img
                            src={vid.thumbnailUrl}
                            alt={vid.title}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                          {vid.durationLabel ? (
                            <span className="absolute bottom-0.5 right-0.5 rounded bg-black/85 px-1 font-mono text-[9px] font-semibold text-white">
                              {vid.durationLabel}
                            </span>
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-1 text-xs font-semibold text-zinc-100 group-hover:text-white sm:text-sm">
                            {vid.title}
                          </p>
                          <p className="truncate text-[11px] text-zinc-400">
                            {vid.channelTitle}
                            {vid.viewCountLabel ? ` · ${vid.viewCountLabel}` : ''}
                            {vid.definitionLabel ? ` · ${vid.definitionLabel}` : ''}
                          </p>
                        </div>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e50914] text-white">
                          <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" aria-hidden="true" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Movies / Dramas / Series / Cartoons */}
              {mediaResults.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
                      <Film className="h-3.5 w-3.5" aria-hidden="true" />
                      Movies, Dramas &amp; Cartoons
                    </span>
                    <span className="text-[11px] text-zinc-500">Family-safe</span>
                  </div>
                  <div className="space-y-1">
                    {mediaResults.map((item) => (
                      <div
                        key={item.id}
                        className="group flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-white/5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setIsOpen(false);
                            onSelectMedia(item);
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                        >
                          <div className="h-12 w-9 shrink-0 overflow-hidden rounded-md bg-zinc-900">
                            <PosterArtwork
                              src={item.posterUrl}
                              alt={item.title}
                              title={item.title}
                              tone={item.accentTone}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-zinc-100 group-hover:text-white">
                              {item.title}
                            </p>
                            <p className="truncate text-xs text-zinc-400 tabular-nums">
                              {CATEGORY_LABELS[item.category]} · {item.year} ·{' '}
                              {item.rating.toFixed(1)}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsOpen(false);
                            onPlayMedia(item);
                          }}
                          aria-label={`Play ${item.title}`}
                          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#e50914] text-white transition-colors hover:bg-[#c80711]"
                        >
                          <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Music & Quran Recitations */}
              {musicResults.length > 0 ? (
                <div className="space-y-1.5 border-t border-white/5 pt-2.5">
                  <div className="px-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
                      <Music2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Songs, Music &amp; Quran Recitations
                    </span>
                  </div>
                  <div className="space-y-1">
                    {musicResults.map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          onPlayTrack(track);
                        }}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-white/5"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-[#e50914]">
                          <Play className="h-4 w-4 translate-x-0.5 fill-current" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-zinc-100">
                            {track.title}
                          </p>
                          <p className="truncate text-xs text-zinc-400">
                            {track.category} · {track.artist} · {track.duration}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Live Audius & Jamendo MP3 Tracks */}
              {audiusHits.length > 0 || jamendoHits.length > 0 ? (
                <div className="space-y-1.5 border-t border-white/5 pt-2.5">
                  <div className="flex items-center justify-between px-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                      <Music2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Live Songs &amp; Audio (Audius &amp; Jamendo)
                    </span>
                    <span className="text-[11px] text-zinc-500">Stream &amp; MP3</span>
                  </div>
                  <div className="space-y-1">
                    {audiusHits.slice(0, 4).map((track) => (
                      <button
                        key={`aud-live-${track.id}`}
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          if (onPlayAudiusTrack) {
                            onPlayAudiusTrack(track, audiusHits);
                          } else {
                            onSelectTab('music');
                          }
                        }}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-white/5"
                      >
                        <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md bg-zinc-900">
                          {track.artworkUrl ? (
                            <img
                              src={track.artworkUrl}
                              alt={track.title}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-emerald-400">
                              <Music2 className="h-4 w-4" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-zinc-100">
                            {track.title}
                          </p>
                          <p className="truncate text-xs text-zinc-400">
                            Audius · {track.artist} · {track.durationLabel}
                          </p>
                        </div>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                          <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" aria-hidden="true" />
                        </span>
                      </button>
                    ))}
                    {jamendoHits.slice(0, 4).map((jt) => (
                      <button
                        key={`jam-live-${jt.id}`}
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          if (onPlayAudiusTrack) {
                            const mapped = mapJamendoToAudiusTrack(jt);
                            onPlayAudiusTrack(
                              mapped,
                              jamendoHits.map(mapJamendoToAudiusTrack)
                            );
                          } else {
                            onSelectTab('music');
                          }
                        }}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-white/5"
                      >
                        <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md bg-zinc-900">
                          {jt.imageUrl ? (
                            <img
                              src={jt.imageUrl}
                              alt={jt.title}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-amber-400">
                              <Music2 className="h-4 w-4" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-zinc-100">
                            {jt.title}
                          </p>
                          <p className="truncate text-xs text-zinc-400">
                            Jamendo MP3 · {jt.artist} · {jt.durationLabel}
                          </p>
                        </div>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-600 text-white">
                          <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" aria-hidden="true" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Free Full MP4 (Internet Archive) */}
              {archiveResults.length > 0 ? (
                <div className="space-y-1.5 border-t border-white/5 pt-2.5">
                  <div className="px-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      Internet Archive (Public Domain MP4)
                    </span>
                  </div>
                  <div className="space-y-1">
                    {archiveResults.map((arc) => (
                      <button
                        key={arc.id}
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          void resolveArchiveMp4Url(arc.identifier).then((mp4) => {
                            if (mp4) onPlayArchive(arc, mp4);
                          });
                        }}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-white/5"
                      >
                        <div className="h-10 w-16 shrink-0 overflow-hidden rounded-md bg-zinc-900">
                          <PosterArtwork
                            src={arc.thumbnailUrl}
                            alt={arc.title}
                            title={arc.title}
                            tone={arc.accentTone}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-zinc-100">
                            {arc.title}
                          </p>
                          <p className="truncate text-xs text-zinc-400 tabular-nums">
                            {arc.kind === 'cartoon' ? 'Full Cartoon' : 'Full Movie'} · {arc.year} · MP4
                          </p>
                        </div>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e50914] text-white">
                          <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" aria-hidden="true" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* TV Shows & Dramas (TVmaze) */}
              {tvmazeHits.length > 0 && onSelectTvmazeShow ? (
                <div className="space-y-1.5 border-t border-white/5 pt-2.5">
                  <div className="flex items-center justify-between px-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-400">
                      <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                      TV Shows &amp; Dramas (TVmaze)
                    </span>
                    <span className="text-[11px] text-zinc-500">Episodes</span>
                  </div>
                  <div className="space-y-1">
                    {tvmazeHits.map((show) => (
                      <div
                        key={`tvmaze-hit-${show.id}`}
                        className="group flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-white/5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setIsOpen(false);
                            onSelectTvmazeShow(show);
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                        >
                          <div className="h-12 w-9 shrink-0 overflow-hidden rounded-md bg-zinc-900">
                            <PosterArtwork
                              src={show.posterUrl}
                              alt={show.name}
                              title={show.name}
                              tone="indigo"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-zinc-100 group-hover:text-white">
                              {show.name}
                            </p>
                            <p className="flex items-center gap-1 truncate text-xs text-zinc-400 tabular-nums">
                              {show.premiered ? <span>{show.premiered.slice(0, 4)}</span> : null}
                              {show.rating !== null && show.rating !== undefined ? (
                                <>
                                  {show.premiered ? <span aria-hidden="true">·</span> : null}
                                  <span className="inline-flex items-center gap-0.5 text-amber-300">
                                    <Star className="h-2.5 w-2.5 fill-amber-300" aria-hidden="true" />
                                    {show.rating.toFixed(1)}
                                  </span>
                                </>
                              ) : null}
                              {show.network || show.genres[0] ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{show.network || show.genres[0]}</span>
                                </>
                              ) : null}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsOpen(false);
                            onPlayYouTubeSearch(`${show.name} trailer full episode`);
                          }}
                          aria-label={`Play ${show.name}`}
                          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#e50914] text-white transition-colors hover:bg-[#c80711]"
                        >
                          <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {!searching &&
              youtubeHits.length === 0 &&
              mediaResults.length === 0 &&
              tvmazeHits.length === 0 &&
              archiveResults.length === 0 &&
              audiusHits.length === 0 &&
              jamendoHits.length === 0 &&
              musicResults.length === 0 ? (
                <p className="px-2 pb-1 text-center text-xs text-zinc-400">
                  No direct matches found — click above to play &ldquo;{safetyCheck.cleaned}&rdquo; on YouTube or Dailymotion.
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onPlayYouTubeSearch(buildSmartYouTubeQuery(safetyCheck.cleaned));
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
                >
                  <Play className="h-3.5 w-3.5 fill-current text-[#e50914]" aria-hidden="true" />
                  <span>Play &ldquo;{safetyCheck.cleaned}&rdquo; Full Length in Theater Player</span>
                </button>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-white/5 bg-[#09090b]/90 backdrop-blur-md">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex h-14 items-center justify-between gap-4 md:h-16 md:gap-6">
          {/* Brand wordmark + Desktop live search bar */}
          <div className="flex min-w-0 flex-1 items-center gap-4 lg:gap-6">
            <button
              type="button"
              onClick={handleLogoClick}
              className="group flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap text-left transition-opacity hover:opacity-95"
              aria-label="SJ Movie Box Home"
            >
              <SJLogoMark className="h-8 w-8 transition-transform duration-200 group-hover:scale-105 sm:h-9 sm:w-9" />
              <span className="font-display text-sm font-bold tracking-tight text-white sm:text-base lg:text-lg">
                <span className="text-[#e50914]">SJ</span>{' '}
                <span className="bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-300 bg-clip-text text-transparent">
                  Movie Box
                </span>
              </span>
            </button>

            {/* Always-visible live Search Bar on desktop right next to SJ Movie Box */}
            <div className="hidden min-w-0 flex-1 max-w-md md:block">
              {renderSearchBar('desktop', 'w-full')}
            </div>
          </div>

          {/* Nav links (desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-5 lg:flex xl:gap-6"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative shrink-0 cursor-pointer whitespace-nowrap py-1 text-sm font-medium transition-colors ${
                    isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[1px] h-[2px] rounded-full bg-[#e50914]"
                    />
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Primary actions: Install App (PWA) + Play Link + Profile Badge + Logout */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onOpenCustomStream}
              className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#e50914] px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] sm:min-h-[38px] sm:gap-2 sm:px-3.5 sm:text-sm"
            >
              <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Play Link</span>
            </button>

            {/* Clickable User profile badge (visible on mobile & desktop) */}
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Open user profile"
              title={user.isGuest ? 'Guest / Demo Mode' : user.name}
              className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-amber-400/25 bg-zinc-900/90 px-1.5 transition-colors hover:border-amber-400/55 hover:bg-zinc-800/90 sm:min-h-[38px] sm:px-2.5"
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-6 w-6 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e50914] to-amber-500 text-[11px] font-bold text-white">
                  {user.name.trim().charAt(0).toUpperCase() || 'S'}
                </span>
              )}
              <span className="hidden max-w-[96px] truncate text-xs font-medium text-zinc-100 sm:inline">
                {user.isGuest ? 'Guest' : user.name.split(' ')[0]}
              </span>
            </button>

            {/* Logout button */}
            <button
              type="button"
              onClick={onLogout}
              title="Log out"
              aria-label="Log out"
              className="inline-flex min-h-[36px] min-w-[36px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900/90 px-2 text-xs font-medium text-zinc-300 transition-colors hover:border-red-500/40 hover:bg-red-950/40 hover:text-red-200 sm:min-h-[38px] sm:px-2.5"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">Logout</span>
            </button>
          </div>
        </div>

        {/* Always-visible live Search Bar on mobile inside compact header */}
        <div className="pb-2.5 md:hidden">{renderSearchBar('mobile', 'w-full')}</div>
      </div>
    </header>
  );
}
