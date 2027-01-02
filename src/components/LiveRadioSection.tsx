import { useEffect, useState } from 'react';
import { Globe, Loader2, Pause, Play, Radio, Search, X } from 'lucide-react';
import type { AudiusTrack, RadioStation } from '../types';
import {
  RADIO_COUNTRY_PRESETS,
  fetchGlobalTopRadioStations,
  fetchRadioStationsByCountry,
  searchRadioStations,
} from '../utils/radio';
import { prefetchAudioStream } from '../utils/streamPrefetch';

interface LiveRadioSectionProps {
  activeTrackId?: string;
  isPlaying: boolean;
  onPlayAudioTrack: (track: AudiusTrack, queue: AudiusTrack[]) => void;
  onNotify: (msg: string) => void;
}

export function LiveRadioSection({
  activeTrackId,
  isPlaying,
  onPlayAudioTrack,
  onNotify,
}: LiveRadioSectionProps) {
  const [preset, setPreset] = useState<string>('Pakistan');
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [searchResults, setSearchResults] = useState<RadioStation[] | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    const req =
      preset === 'global'
        ? fetchGlobalTopRadioStations(controller.signal, 30)
        : fetchRadioStationsByCountry(preset, controller.signal, 30);

    void req
      .then((res) => {
        if (!controller.signal.aborted) {
          setStations(res.stations);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [preset]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults(null);
      setBlockedMsg(null);
      return;
    }

    setSearching(true);
    setBlockedMsg(null);
    const res = await searchRadioStations(trimmed, undefined, 30);
    setSearching(false);

    if (res.blockedReason) {
      setBlockedMsg(res.blockedReason);
      setSearchResults([]);
      return;
    }
    setSearchResults(res.stations);
    if (res.stations.length === 0) {
      onNotify(`No live radio stations matched "${trimmed}".`);
    }
  };

  const displayed =
    searchResults !== null && query.trim() ? searchResults : stations;

  const toAudioTrack = (station: RadioStation): AudiusTrack => ({
    id: `radio-${station.stationuuid}`,
    title: station.name,
    artist: station.country,
    handle: 'radio',
    genre: station.tags[0] || 'Live FM Radio',
    durationSeconds: 0,
    durationLabel: 'LIVE',
    playCount: station.votes ?? 0,
    playCountLabel: '',
    artworkUrl: station.favicon && !brokenLogos[station.stationuuid] ? station.favicon : '',
    streamUrl: station.urlResolved,
    permalink: station.homepage || 'https://www.radio-browser.info/',
    sourceLabel: 'Live FM Radio',
    isLive: true,
  });

  const handlePlayStation = (station: RadioStation) => {
    const queue = displayed.map(toAudioTrack);
    onPlayAudioTrack(toAudioTrack(station), queue);
  };

  return (
    <section id="live-radio-section" className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-10">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-xs font-medium text-sky-400">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Radio Browser API · 100% Free &amp; Keyless · Live Broadcast</span>
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Live FM Radio
          </h1>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Tune into live Pakistani FM stations and top global radio broadcasts directly inside the persistent SJ Movie Box audio player bar.
          </p>
        </div>

        <form onSubmit={(e) => void handleSearchSubmit(e)} className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim()) {
                  setSearchResults(null);
                  setBlockedMsg(null);
                }
              }}
              placeholder="Search FM station or country..."
              className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#141418] pl-9 pr-8 text-xs text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSearchResults(null);
                  setBlockedMsg(null);
                }}
                aria-label="Clear radio search"
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
          >
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            <span>Search</span>
          </button>
        </form>
      </div>

      {/* Country / Global Filter Chips */}
      <div className="cinema-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
        {RADIO_COUNTRY_PRESETS.map((c) => {
          const active = preset === c.id && !(searchResults !== null && query.trim());
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setPreset(c.id);
                if (query.trim()) {
                  setQuery('');
                  setSearchResults(null);
                  setBlockedMsg(null);
                }
              }}
              aria-pressed={active}
              className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                active
                  ? 'border-[#e50914] bg-[#e50914]/20 text-white'
                  : 'border-white/10 bg-[#141418] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {blockedMsg ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-4 text-xs text-amber-200">
          {blockedMsg}
        </div>
      ) : null}

      {/* Station Cards */}
      {loading || searching ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-xl border border-white/5 bg-zinc-900/70"
            />
          ))}
        </div>
      ) : displayed.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {displayed.map((station) => {
            const trackId = `radio-${station.stationuuid}`;
            const isActive = activeTrackId === trackId;
            const showLogo = Boolean(station.favicon && !brokenLogos[station.stationuuid]);
            return (
              <button
                key={station.stationuuid}
                type="button"
                onClick={() => handlePlayStation(station)}
                onMouseEnter={() => prefetchAudioStream(station.urlResolved)}
                onTouchStart={() => prefetchAudioStream(station.urlResolved)}
                className={`group flex w-full cursor-pointer items-center gap-3.5 rounded-xl border p-3.5 text-left transition-colors ${
                  isActive
                    ? 'border-[#e50914]/70 bg-[#e50914]/10'
                    : 'border-white/10 bg-[#121216] hover:border-sky-400/50 hover:bg-[#17171d]'
                }`}
              >
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-zinc-900">
                  {showLogo ? (
                    <img
                      src={station.favicon}
                      alt={station.name}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setBrokenLogos((prev) => ({
                          ...prev,
                          [station.stationuuid]: true,
                        }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Radio className="h-6 w-6 text-sky-400" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <h2 className="truncate text-sm font-semibold text-white">
                      {station.name}
                    </h2>
                    {isActive && isPlaying ? (
                      <span className="shrink-0 rounded bg-[#e50914] px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-white uppercase">
                        Live
                      </span>
                    ) : null}
                  </div>
                  <p className="flex items-center gap-1 truncate text-xs text-zinc-400">
                    <Globe className="h-3 w-3 shrink-0 text-zinc-500" aria-hidden="true" />
                    <span className="truncate">{station.country}</span>
                    {station.bitrate ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] tabular-nums">
                          {station.bitrate}kbps
                        </span>
                      </>
                    ) : null}
                  </p>
                  {station.tags.length > 0 ? (
                    <p className="truncate text-[11px] text-zinc-500">
                      {station.tags.join(' · ')}
                    </p>
                  ) : null}
                </div>

                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                    isActive && isPlaying
                      ? 'bg-[#e50914] text-white'
                      : 'bg-zinc-800 text-zinc-200 group-hover:bg-[#e50914] group-hover:text-white'
                  }`}
                >
                  {isActive && isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-0.5 fill-current" aria-hidden="true" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      ) : !blockedMsg ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#121216] p-8 text-center">
          <Radio className="h-6 w-6 text-zinc-500" aria-hidden="true" />
          <p className="text-xs text-zinc-400">
            No live stations found right now. Try switching to Global Top 30 or searching another station name.
          </p>
        </div>
      ) : null}
    </section>
  );
}
