import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  Loader2,
  Pause,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { AudiusTrack, QuranSurah, QuranSurahDetail } from '../types';
import {
  QURAN_QARIS,
  type QuranTranslationEdition,
  buildQuranSurahMp3Url,
  fetchAllSurahs,
  fetchSurahWithTranslation,
} from '../utils/quran';
import {
  sanitizeDownloadFilename,
  triggerNativeBrowserDownload,
} from '../utils/directDownload';
import { prefetchAudioStream } from '../utils/streamPrefetch';

interface QuranTilawatSectionProps {
  activeTrackId?: string;
  isPlaying: boolean;
  onPlayAudioTrack: (track: AudiusTrack, queue: AudiusTrack[]) => void;
  onNotify: (msg: string) => void;
}

export function QuranTilawatSection({
  activeTrackId,
  isPlaying,
  onPlayAudioTrack,
  onNotify,
}: QuranTilawatSectionProps) {
  const [surahs, setSurahs] = useState<QuranSurah[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedQariId, setSelectedQariId] = useState<string>(QURAN_QARIS[0].id);
  const [filterQuery, setFilterQuery] = useState('');
  const [downloadingSurah, setDownloadingSurah] = useState<number | null>(null);

  const [readerSurah, setReaderSurah] = useState<QuranSurah | null>(null);
  const [translationEdition, setTranslationEdition] =
    useState<QuranTranslationEdition>('ur.jalandhry');
  const [surahDetail, setSurahDetail] = useState<QuranSurahDetail | null>(null);
  const [loadingReader, setLoadingReader] = useState(false);

  const selectedQari = useMemo(
    () => QURAN_QARIS.find((q) => q.id === selectedQariId) ?? QURAN_QARIS[0],
    [selectedQariId]
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void fetchAllSurahs(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setSurahs(res.surahs);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!readerSurah) {
      setSurahDetail(null);
      return;
    }
    const controller = new AbortController();
    setLoadingReader(true);
    void fetchSurahWithTranslation(
      readerSurah.number,
      translationEdition,
      controller.signal
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setSurahDetail(res.detail);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingReader(false);
      });
    return () => controller.abort();
  }, [readerSurah, translationEdition]);

  useEffect(() => {
    if (!readerSurah) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReaderSurah(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readerSurah]);

  const toAudioTrack = (surah: QuranSurah): AudiusTrack => ({
    id: `quran-${selectedQari.id}-${surah.number}`,
    title: `${String(surah.number).padStart(3, '0')} · Surah ${surah.englishName} (${surah.name})`,
    artist: selectedQari.name,
    handle: 'quran',
    genre: 'Quran Tilawat',
    durationSeconds: 0,
    durationLabel: `${surah.numberOfAyahs} Ayahs`,
    playCount: 0,
    playCountLabel: '',
    artworkUrl: '',
    streamUrl: buildQuranSurahMp3Url(selectedQari.id, surah.number),
    permalink: `https://alquran.cloud/surah/${surah.number}`,
    sourceLabel: 'Quran Tilawat',
  });

  const filteredSurahs = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return surahs;
    return surahs.filter(
      (s) =>
        String(s.number).includes(q) ||
        s.englishName.toLowerCase().includes(q) ||
        s.englishNameTranslation.toLowerCase().includes(q) ||
        s.name.includes(filterQuery.trim()) ||
        s.revelationType.toLowerCase().includes(q)
    );
  }, [surahs, filterQuery]);

  const handlePlaySurah = (surah: QuranSurah) => {
    const queue = filteredSurahs.map(toAudioTrack);
    onPlayAudioTrack(toAudioTrack(surah), queue);
  };

  const handleDownloadSurah = async (surah: QuranSurah) => {
    setDownloadingSurah(surah.number);
    try {
      const url = buildQuranSurahMp3Url(selectedQari.id, surah.number);
      const filename = sanitizeDownloadFilename(
        `${selectedQari.name}_${String(surah.number).padStart(3, '0')}_Surah_${surah.englishName}`,
        'mp3'
      );
      await triggerNativeBrowserDownload(url, filename, onNotify);
    } finally {
      setDownloadingSurah(null);
    }
  };

  return (
    <section id="quran-tilawat-section" className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-10">
      {/* Header */}
      <div className="flex flex-col gap-5 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-950/35 via-[#101312] to-[#0c0c10] p-5 sm:p-7 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Al-Quran Cloud API · 100% Free &amp; Keyless · All 114 Surahs</span>
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Quran Tilawat &amp; Recitations
          </h1>
          <p className="max-w-2xl text-xs text-zinc-300 sm:text-sm">
            Listen to full Surah MP3 recitations by renowned Qaris, download for offline listening, or open any Surah to read Arabic verses with Urdu or English translation.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <label className="flex flex-col gap-1 text-[11px] font-medium text-emerald-200/90">
            <span>Select Qari (Reciter)</span>
            <select
              value={selectedQariId}
              onChange={(e) => setSelectedQariId(e.target.value)}
              className="min-h-[40px] cursor-pointer rounded-lg border border-emerald-400/30 bg-[#0d1412] px-3 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
            >
              {QURAN_QARIS.map((qari) => (
                <option key={qari.id} value={qari.id}>
                  {qari.name} ({qari.style})
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-medium text-zinc-400">
            <span>Find Surah</span>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Surah name or number..."
                className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#141418] pl-9 pr-8 text-xs text-white placeholder-zinc-500 focus:border-emerald-400 focus:outline-none sm:w-56"
              />
              {filterQuery ? (
                <button
                  type="button"
                  onClick={() => setFilterQuery('')}
                  aria-label="Clear Surah search"
                  className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-zinc-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </label>
        </div>
      </div>

      {/* Qari Quick Pills */}
      <div className="cinema-scroll flex items-center gap-2 overflow-x-auto pb-1">
        {QURAN_QARIS.map((qari) => {
          const active = qari.id === selectedQariId;
          return (
            <button
              key={qari.id}
              type="button"
              onClick={() => setSelectedQariId(qari.id)}
              aria-pressed={active}
              className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                active
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                  : 'border-white/10 bg-[#121216] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
              }`}
            >
              {qari.name}
            </button>
          );
        })}
      </div>

      {/* 114 Surahs Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-xl border border-white/5 bg-zinc-900/70"
            />
          ))}
        </div>
      ) : filteredSurahs.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredSurahs.map((surah) => {
            const trackId = `quran-${selectedQari.id}-${surah.number}`;
            const isActive = activeTrackId === trackId;
            const isDownloading = downloadingSurah === surah.number;
            return (
              <article
                key={surah.number}
                onMouseEnter={() => prefetchAudioStream(buildQuranSurahMp3Url(selectedQari.id, surah.number))}
                onTouchStart={() => prefetchAudioStream(buildQuranSurahMp3Url(selectedQari.id, surah.number))}
                className={`group flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
                  isActive
                    ? 'border-emerald-400/60 bg-emerald-950/25'
                    : 'border-white/10 bg-[#121216] hover:border-emerald-400/35 hover:bg-[#161a18]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setReaderSurah(surah)}
                    className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-400/25 bg-emerald-500/10 font-mono text-xs font-bold text-emerald-300 tabular-nums">
                      {surah.number}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <h2 className="truncate text-sm font-semibold text-white group-hover:text-emerald-100">
                        {surah.englishName}
                      </h2>
                      <p className="truncate text-xs text-zinc-400">
                        {surah.englishNameTranslation}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                        {surah.revelationType} · {surah.numberOfAyahs} Ayahs
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReaderSurah(surah)}
                    dir="rtl"
                    className="shrink-0 cursor-pointer pt-1 text-right text-lg font-semibold text-amber-200/95 transition-colors hover:text-amber-100"
                    aria-label={`Read Surah ${surah.englishName}`}
                  >
                    {surah.name}
                  </button>
                </div>

                <div className="flex items-center gap-2 border-t border-white/5 pt-2.5">
                  <button
                    type="button"
                    onClick={() => handlePlaySurah(surah)}
                    className={`inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                      isActive && isPlaying
                        ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                        : 'bg-emerald-600 text-white hover:bg-emerald-500'
                    }`}
                  >
                    {isActive && isPlaying ? (
                      <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    )}
                    <span>{isActive && isPlaying ? 'Pause' : 'Play'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReaderSurah(surah)}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <span>Read</span>
                  </button>

                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => void handleDownloadSurah(surah)}
                    aria-label={`Download Surah ${surah.englishName} MP3`}
                    title="Download Full Surah MP3"
                    className="inline-flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-950/40 text-emerald-200 transition-colors hover:bg-emerald-900/60 disabled:opacity-60"
                  >
                    {isDownloading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-[#121216] p-8 text-center text-xs text-zinc-400">
          No Surahs matched &ldquo;{filterQuery}&rdquo;. Try searching a Surah number (1–114) or name.
        </div>
      )}

      {/* Respectful Surah Reader Modal */}
      {readerSurah ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Surah ${readerSurah.englishName} reader`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
          onClick={() => setReaderSurah(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-emerald-500/25 bg-[#0c100f] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0a0f0d] px-5 py-4">
              <div className="min-w-0 space-y-0.5">
                <p className="font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
                  Surah {readerSurah.number} · {readerSurah.revelationType} · {readerSurah.numberOfAyahs} Ayahs
                </p>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <h2 className="font-display text-xl font-bold text-white">
                    {readerSurah.englishName}
                  </h2>
                  <span dir="rtl" className="text-xl font-semibold text-amber-200">
                    {readerSurah.name}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePlaySurah(readerSurah)}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Play</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadSurah(readerSurah)}
                  aria-label="Download Surah MP3"
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/60"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">MP3</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReaderSurah(null)}
                  aria-label="Close Surah reader"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Translation Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0d1311] px-5 py-2.5">
              <span className="text-xs text-zinc-400">
                Reciter: <strong className="text-zinc-200">{selectedQari.name}</strong>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTranslationEdition('ur.jalandhry')}
                  className={`min-h-[30px] cursor-pointer rounded-md border px-3 text-xs font-medium transition-colors ${
                    translationEdition === 'ur.jalandhry'
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                      : 'border-white/10 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Urdu (Jalandhry)
                </button>
                <button
                  type="button"
                  onClick={() => setTranslationEdition('en.sahih')}
                  className={`min-h-[30px] cursor-pointer rounded-md border px-3 text-xs font-medium transition-colors ${
                    translationEdition === 'en.sahih'
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                      : 'border-white/10 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  English (Sahih)
                </button>
              </div>
            </div>

            {/* Verses Body */}
            <div className="cinema-scroll flex-1 space-y-4 overflow-y-auto p-5">
              {loadingReader ? (
                <div className="flex flex-col items-center justify-center gap-2 py-16 text-zinc-400">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-400" aria-hidden="true" />
                  <p className="text-xs">Loading Surah verses &amp; translation...</p>
                </div>
              ) : surahDetail && surahDetail.ayahs.length > 0 ? (
                surahDetail.ayahs.map((ayah) => (
                  <div
                    key={ayah.numberInSurah}
                    className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/10 font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
                        {ayah.numberInSurah}
                      </span>
                      <p
                        dir="rtl"
                        className="flex-1 text-right text-2xl leading-[2.1] font-medium text-amber-100"
                      >
                        {ayah.arabicText}
                      </p>
                    </div>
                    {ayah.translationText ? (
                      <p
                        dir={translationEdition === 'ur.jalandhry' ? 'rtl' : 'ltr'}
                        className={`border-t border-white/5 pt-2.5 text-sm leading-relaxed text-zinc-300 ${
                          translationEdition === 'ur.jalandhry' ? 'text-right text-base leading-[1.9]' : ''
                        }`}
                      >
                        {ayah.translationText}
                      </p>
                    ) : null}
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-white/10 bg-[#121216] p-8 text-center text-xs text-zinc-400">
                  Could not load verse text right now. You can still stream or download the full Surah MP3 above.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
