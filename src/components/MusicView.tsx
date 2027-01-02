import { useState } from 'react';
import {
  Bookmark,
  Check,
  Download,
  ExternalLink,
  Loader2,
  Play,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CURATED_MUSIC, MUSIC_CATEGORIES, MUSIC_STAGE_IMG } from '../constants';
import type { AudiusTrack, MusicCategory, MusicTrack } from '../types';
import {
  findJamendoDirectMp3ForTitle,
  triggerNativeBrowserDownload,
} from '../utils/directDownload';
import { sanitizeSearchQuery } from '../utils/safeFilter';
import { AudiusMusicSection } from './AudiusMusicSection';
import type { DownloadModalTarget } from './DownloadModal';
import { FreesoundSection } from './FreesoundSection';
import { JamendoMusicSection } from './JamendoMusicSection';
import { PosterArtwork } from './PosterArtwork';

interface MusicViewProps {
  jamendoClientId: string;
  freesoundApiKey?: string;
  savedIds: Set<string>;
  downloadedIds: Set<string>;
  activeAudiusTrackId?: string;
  isAudiusPlaying?: boolean;
  onPlayAudiusTrack?: (track: AudiusTrack, queue: AudiusTrack[]) => void;
  onPlayTrack: (track: MusicTrack) => void;
  onPlayYouTubeSearch: (query: string) => void;
  onToggleSaveTrack: (track: MusicTrack) => void;
  onDownloadTrack: (track: MusicTrack) => void;
  onRequestFallbackDownload?: (target: DownloadModalTarget) => void;
  onOpenSettings?: () => void;
  onNotify: (msg: string) => void;
}

export function MusicView({
  jamendoClientId,
  freesoundApiKey = '',
  savedIds,
  downloadedIds,
  activeAudiusTrackId,
  isAudiusPlaying = false,
  onPlayAudiusTrack,
  onPlayTrack,
  onPlayYouTubeSearch,
  onToggleSaveTrack,
  onDownloadTrack,
  onRequestFallbackDownload,
  onOpenSettings,
  onNotify,
}: MusicViewProps) {
  const [category, setCategory] = useState<MusicCategory>('All');
  const [query, setQuery] = useState('');
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleDirectMp3Download = async (track: MusicTrack) => {
    setDownloadingId(track.id);
    onNotify('Searching Jamendo for direct MP3 download...');
    const match = await findJamendoDirectMp3ForTitle(track.title, jamendoClientId);
    setDownloadingId(null);
    onDownloadTrack(track);

    if (match) {
      await triggerNativeBrowserDownload(match.url, match.filename, onNotify);
      return;
    }

    if (onRequestFallbackDownload) {
      onRequestFallbackDownload({
        title: track.title,
        youtubeId: track.youtubeId,
        isAudio: true,
      });
    } else {
      onNotify(`Saved "${track.title}" to Offline Vault.`);
    }
  };

  const check = sanitizeSearchQuery(query);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    const res = sanitizeSearchQuery(val);
    setBlockedMsg(res.safe ? null : res.reason ?? 'Blocked by safe filter.');
  };

  const filteredTracks = check.safe
    ? CURATED_MUSIC.filter((t) => {
        if (category !== 'All' && t.category !== category) return false;
        if (!check.cleaned) return true;
        const q = check.cleaned.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
        );
      })
    : [];

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 pb-10 pt-26 md:pt-16">
      {/* Cinematic Music & Quran Recitations Header */}
      <section className="relative overflow-hidden border-b border-white/5 bg-[#09090b]">
        <img
          src={MUSIC_STAGE_IMG}
          alt="Songs, music, and Quran recitations stage"
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#09090b] via-[#09090b]/80 to-[#09090b]/40"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-transparent to-[#09090b]/50"
        />

        <div className="relative z-10 space-y-4 px-4 py-12 sm:px-6 sm:py-16 lg:px-10">
          <p className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
            <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Curated &amp; Family-Safe Audio · YouTube Safe Embed</span>
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Songs, Music &amp; Quran Recitations
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-zinc-300">
            Trending Punjabi, Hindi, Urdu, and English official videos alongside serene full Surah recitations — playable instantly in landscape fullscreen.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (check.safe && check.cleaned) {
                onPlayYouTubeSearch(check.cleaned);
              }
            }}
            className="flex max-w-xl flex-col gap-2 pt-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="Search any song, naat, qawwali, or Surah..."
                className="min-h-[46px] w-full rounded-xl border border-white/15 bg-zinc-950/90 pl-10 pr-10 text-sm text-white placeholder-zinc-500 backdrop-blur-sm focus:border-[#e50914] focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => handleQueryChange('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            {check.safe && check.cleaned ? (
              <button
                type="submit"
                className="inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#e50914] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711]"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Play Song</span>
              </button>
            ) : null}
          </form>
        </div>
      </section>

      <div className="space-y-6 px-4 sm:px-6 lg:px-10">
        {/* Category Filter Tabs */}
        <div className="cinema-scroll flex items-center gap-2 overflow-x-auto pb-1">
          {MUSIC_CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-4 text-xs font-medium transition-colors sm:text-sm ${
                  active
                    ? 'bg-[#e50914] text-white'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {blockedMsg ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-5 text-sm text-amber-200">
            {blockedMsg}
          </div>
        ) : null}

        {/* Grid of playable tracks */}
        {filteredTracks.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTracks.map((track) => {
              const isSaved = savedIds.has(track.id);
              const isDown = downloadedIds.has(track.id);
              return (
                <article
                  key={track.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] transition-colors hover:border-white/20"
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track)}
                    className="relative aspect-video w-full cursor-pointer overflow-hidden bg-zinc-950 text-left"
                  >
                    <PosterArtwork
                      src={`https://i.ytimg.com/vi/${track.youtubeId}/hqdefault.jpg`}
                      alt={`${track.title} by ${track.artist}`}
                      title={track.title}
                      subtitle={track.artist}
                      tone={track.thumbnailTone}
                      kind="music"
                      className="transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 transition-colors group-hover:bg-black/45">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg transition-transform duration-200 group-hover:scale-110">
                        <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
                      </span>
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                    <div className="space-y-1">
                      <p className="flex items-center gap-1.5 text-xs text-zinc-400">
                        <span>{track.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{track.duration}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{track.year}</span>
                      </p>
                      <h2 className="font-display text-base font-semibold text-white">
                        {track.title}
                      </h2>
                      <p className="text-xs text-zinc-400">{track.artist}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track)}
                        className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#e50914] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>Play Video</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSaveTrack(track)}
                        aria-label={isSaved ? 'Remove from watchlist' : 'Save to watchlist'}
                        className="inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-200 transition-colors hover:bg-zinc-800"
                      >
                        {isSaved ? (
                          <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Bookmark className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={downloadingId === track.id}
                        onClick={() => void handleDirectMp3Download(track)}
                        aria-label={`Download ${track.title} MP3`}
                        title="1-Click MP3 Download"
                        className="inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-950/40 text-emerald-200 transition-colors hover:bg-emerald-900/60 disabled:opacity-60"
                      >
                        {downloadingId === track.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : isDown ? (
                          <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Download className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : !blockedMsg ? (
          <div className="space-y-3 rounded-xl border border-white/10 bg-[#121216] p-8 text-center">
            <p className="text-sm font-medium text-white">
              No curated tracks match &ldquo;{query}&rdquo;
            </p>
            <p className="text-xs text-zinc-400">
              Play the official music video or audio directly inside SJ Movie Box (using YouTube Music category &amp; flexible duration).
            </p>
            {check.cleaned ? (
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onPlayYouTubeSearch(check.cleaned)}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Play &ldquo;{check.cleaned}&rdquo; Here</span>
                </button>
                <a
                  href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                    `${check.cleaned} official family friendly`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 text-xs font-medium text-white hover:bg-zinc-800"
                >
                  <span>Search YouTube</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : null}
          </div>
        ) : null}

        {onPlayAudiusTrack ? (
          <div className="border-t border-white/10 pt-8">
            <AudiusMusicSection
              activeTrackId={activeAudiusTrackId}
              isPlaying={isAudiusPlaying}
              onPlayTrack={onPlayAudiusTrack}
              onNotify={onNotify}
            />
          </div>
        ) : null}

        <div className="border-t border-white/10 pt-8">
          <JamendoMusicSection
            clientId={jamendoClientId}
            onNotify={onNotify}
          />
        </div>

        {onPlayAudiusTrack ? (
          <div className="border-t border-white/10 pt-8">
            <FreesoundSection
              apiKey={freesoundApiKey}
              activeTrackId={activeAudiusTrackId}
              isPlaying={isAudiusPlaying}
              onPlayAudioTrack={onPlayAudiusTrack}
              onOpenSettings={onOpenSettings ?? (() => {})}
              onNotify={onNotify}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
