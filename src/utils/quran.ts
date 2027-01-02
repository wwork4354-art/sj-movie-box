import type {
  QuranAyah,
  QuranQari,
  QuranSurah,
  QuranSurahDetail,
} from '../types';
import { getCached, getStaleCached, revalidateInBackground, setCached } from './cache';
import { resilientApiFetch } from './resilientFetch';

const QURAN_API_BASE = 'https://api.alquran.cloud/v1';
const QURAN_AUDIO_CDN = 'https://cdn.islamic.network/quran/audio-surah/128';
const QURAN_LIST_TTL = 24 * 60 * 60 * 1000; // 114 Surahs list rarely changes
const QURAN_DETAIL_TTL = 60 * 60 * 1000;

export const QURAN_QARIS: QuranQari[] = [
  { id: 'ar.alafasy', name: 'Mishary Rashid Alafasy', style: 'Murattal · Clear' },
  { id: 'ar.abdurrahmaansudais', name: 'Abdul Rahman Al-Sudais', style: 'Imam Haram · Makkah' },
  { id: 'ar.abdulbasitmurattal', name: 'Abdul Basit (Murattal)', style: 'Classic Egyptian' },
  { id: 'ar.husary', name: 'Mahmoud Khalil Al-Husary', style: 'Tajweed Study' },
  { id: 'ar.mahermuaiqly', name: 'Maher Al-Muaiqly', style: 'Imam Haram · Makkah' },
  { id: 'ar.saoodshuraym', name: 'Saud Al-Shuraim', style: 'Melodic Recitation' },
];

export type QuranTranslationEdition = 'ur.jalandhry' | 'en.sahih';

export function buildQuranSurahMp3Url(qariId: string, surahNumber: number): string {
  const safeNum = Math.min(114, Math.max(1, Math.floor(surahNumber)));
  return `${QURAN_AUDIO_CDN}/${encodeURIComponent(qariId)}/${safeNum}.mp3`;
}

/**
 * Fetches all 114 Surahs from Al-Quran Cloud API (free, keyless).
 */
export async function fetchAllSurahs(
  signal?: AbortSignal
): Promise<{ surahs: QuranSurah[]; error?: string }> {
  const cacheKey = 'quran:surahs:v1';
  const swr = getStaleCached<QuranSurah[]>(cacheKey);
  if (swr && swr.value.length === 114) {
    if (swr.isStale) {
      revalidateInBackground(
        cacheKey,
        async () => {
          const res = await resilientApiFetch('quran', `${QURAN_API_BASE}/surah`, {}, 4000);
          if (!res.ok) return null;
          const json = (await res.json()) as { data?: QuranSurah[] };
          const list = Array.isArray(json.data) ? json.data : [];
          return list.length === 114
            ? list.map((s) => ({
                number: s.number,
                name: s.name,
                englishName: s.englishName,
                englishNameTranslation: s.englishNameTranslation,
                numberOfAyahs: s.numberOfAyahs,
                revelationType: s.revelationType,
              }))
            : null;
        },
        QURAN_LIST_TTL
      );
    }
    return { surahs: swr.value };
  }

  try {
    const res = await resilientApiFetch('quran', `${QURAN_API_BASE}/surah`, {}, 4000, signal);
    if (!res.ok) {
      return { surahs: [] };
    }
    const json = (await res.json()) as { data?: QuranSurah[] };
    const list = Array.isArray(json.data) ? json.data : [];
    const surahs: QuranSurah[] = list.map((s) => ({
      number: s.number,
      name: s.name,
      englishName: s.englishName,
      englishNameTranslation: s.englishNameTranslation,
      numberOfAyahs: s.numberOfAyahs,
      revelationType: s.revelationType,
    }));

    if (surahs.length > 0) {
      setCached(cacheKey, surahs, QURAN_LIST_TTL);
    }
    return { surahs };
  } catch {
    return { surahs: [] };
  }
}

/**
 * Fetches Arabic Uthmani verses alongside Urdu (ur.jalandhry) or English (en.sahih) translation.
 */
export async function fetchSurahWithTranslation(
  surahNumber: number,
  translationEdition: QuranTranslationEdition,
  signal?: AbortSignal
): Promise<{ detail: QuranSurahDetail | null }> {
  const safeNum = Math.min(114, Math.max(1, Math.floor(surahNumber)));
  const cacheKey = `quran:surah:v1:${safeNum}:${translationEdition}`;
  const cached = getCached<QuranSurahDetail>(cacheKey);
  if (cached && cached.ayahs.length > 0) {
    return { detail: cached };
  }

  try {
    const url = `${QURAN_API_BASE}/surah/${safeNum}/editions/quran-uthmani,${translationEdition}`;
    const res = await resilientApiFetch('quran', url, {}, 4000, signal);
    if (!res.ok) return { detail: null };

    const json = (await res.json()) as {
      data?: Array<{
        number?: number;
        name?: string;
        englishName?: string;
        englishNameTranslation?: string;
        numberOfAyahs?: number;
        revelationType?: string;
        ayahs?: Array<{ numberInSurah?: number; text?: string }>;
      }>;
    };

    const editions = Array.isArray(json.data) ? json.data : [];
    const arabicEd = editions[0];
    const transEd = editions[1];
    if (!arabicEd || !Array.isArray(arabicEd.ayahs)) {
      return { detail: null };
    }

    const ayahs: QuranAyah[] = arabicEd.ayahs.map((a, idx) => ({
      numberInSurah: a.numberInSurah ?? idx + 1,
      arabicText: a.text?.trim() || '',
      translationText: transEd?.ayahs?.[idx]?.text?.trim() || '',
    }));

    const detail: QuranSurahDetail = {
      surah: {
        number: arabicEd.number ?? safeNum,
        name: arabicEd.name ?? '',
        englishName: arabicEd.englishName ?? `Surah ${safeNum}`,
        englishNameTranslation: arabicEd.englishNameTranslation ?? '',
        numberOfAyahs: arabicEd.numberOfAyahs ?? ayahs.length,
        revelationType: arabicEd.revelationType ?? 'Meccan',
      },
      translationEdition,
      ayahs,
    };

    setCached(cacheKey, detail, QURAN_DETAIL_TTL);
    return { detail };
  } catch {
    return { detail: null };
  }
}
