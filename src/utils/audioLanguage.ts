export type AudioLanguagePreference =
  | 'hi_ur'
  | 'hi'
  | 'ur'
  | 'ta'
  | 'te'
  | 'ml'
  | 'kn'
  | 'en'
  | 'auto';

export interface AudioLanguageOption {
  id: AudioLanguagePreference;
  label: string;
  shortLabel: string;
  querySuffix: string;
  dramaSuffix: string;
  badge: string;
}

export const AUDIO_LANGUAGE_OPTIONS: AudioLanguageOption[] = [
  {
    id: 'hi_ur',
    label: 'Hindi / Urdu Dubbed',
    shortLabel: 'Hindi / Urdu',
    querySuffix: 'Hindi dubbed official full movie',
    dramaSuffix: 'Urdu dubbed full episode',
    badge: 'HI / UR DUB',
  },
  {
    id: 'hi',
    label: 'Hindi Dubbed',
    shortLabel: 'Hindi',
    querySuffix: 'Hindi dubbed official full movie',
    dramaSuffix: 'Hindi full episode',
    badge: 'HINDI',
  },
  {
    id: 'ur',
    label: 'Urdu Dubbed',
    shortLabel: 'Urdu',
    querySuffix: 'Urdu dubbed official full movie',
    dramaSuffix: 'Urdu dubbed full episode',
    badge: 'URDU',
  },
  {
    id: 'ta',
    label: 'Original Tamil',
    shortLabel: 'Tamil',
    querySuffix: 'Tamil full movie official',
    dramaSuffix: 'Tamil full episode',
    badge: 'TAMIL',
  },
  {
    id: 'te',
    label: 'Original Telugu',
    shortLabel: 'Telugu',
    querySuffix: 'Telugu full movie official',
    dramaSuffix: 'Telugu full episode',
    badge: 'TELUGU',
  },
  {
    id: 'ml',
    label: 'Original Malayalam',
    shortLabel: 'Malayalam',
    querySuffix: 'Malayalam full movie official',
    dramaSuffix: 'Malayalam full episode',
    badge: 'MALAYALAM',
  },
  {
    id: 'kn',
    label: 'Original Kannada',
    shortLabel: 'Kannada',
    querySuffix: 'Kannada full movie official',
    dramaSuffix: 'Kannada full episode',
    badge: 'KANNADA',
  },
  {
    id: 'en',
    label: 'English',
    shortLabel: 'English',
    querySuffix: 'official full movie English',
    dramaSuffix: 'official full episode English',
    badge: 'ENGLISH',
  },
  {
    id: 'auto',
    label: 'All Languages (Auto)',
    shortLabel: 'Auto',
    querySuffix: 'official full movie',
    dramaSuffix: 'full drama episode',
    badge: 'AUTO',
  },
];

export function getAudioLanguageOption(id?: AudioLanguagePreference): AudioLanguageOption {
  return AUDIO_LANGUAGE_OPTIONS.find((opt) => opt.id === id) ?? AUDIO_LANGUAGE_OPTIONS[0];
}

const SOUTH_INDIAN_TITLES_REGEX =
  /\b(pushpa|kgf|k\.g\.f|rrr|baahubali|bahubali|salaar|kalki|devara|kantara|vikram|leo|jailer|sarrainodu|lucky\s*the\s*racer|ala\s*vaikunthapurramuloo|kanchana|ponniyin|kaithi|eega|magadheera|drishyam|jersey|arjun\s*reddy|kabali|enthiran|sivaji|saaho|radhe\s*shyam|adipurush|guntur\s*kaaram|duvvada|aravinda|srimanthudu|janatha\s*garage|bharat\s*ane\s*nenu|rangasthalam|mahanati|sita\s*ramam|hanu\s*man|hanuman|hi\s*nanna|amaran|lucky\s*baskhar|vettaiyan|viduthalai|master\b|varisu|beast\b|mersal|bigil|sarkar|darbar|petta|thunivu|mark\s*antony|skanda|bhagavanth|veera\s*simha|waltair|bimbisara|karthikeya|dasara|akhanda|bheemla|acharya|liger|maharshi|sarileru|fidaa|geetha\s*govindam|dear\s*comrade|uppena|vakeel\s*saab|rakshasudu|ratsasan|asuran|vada\s*chennai|soorarai|jai\s*bhim|thuppakki|ghilli|singam|si3|maari|thani\s*oruvan|anegan|mankatha|billa|viswasam|yennai|puli|theri|velaiilla|vip\b|dhanush|allu\s*arjun|prabhas|mahesh\s*babu|ram\s*charan|jr\.?\s*ntr|yash|rajinikanth|thalapathy|vijay|suriya|karthi|nani|ravi\s*teja|balakrishna|chiranjeevi|pawan\s*kalyan|vijay\s*deverakonda|fahadh|dulquer|mammootty|mohanlal|rishab\s*shetty|rakshit\s*shetty|sudeep)\b/i;

export function isSouthIndianMovie(input: {
  category?: string;
  title?: string | null;
  description?: string | null;
  language?: string | null;
}): boolean {
  if (input.category === 'south_indian') return true;
  const lang = (input.language ?? '').toLowerCase();
  if (/^(ta|te|ml|kn|tamil|telugu|malayalam|kannada)$/.test(lang.trim())) {
    return true;
  }
  const combined = `${input.title ?? ''} ${input.description ?? ''}`;
  if (/\b(tollywood|kollywood|mollywood|sandalwood|south\s*indian)\b/i.test(combined)) {
    return true;
  }
  return SOUTH_INDIAN_TITLES_REGEX.test(input.title ?? '');
}

const OTHER_SOUTH_LANG_REGEX =
  /\b(tamil|telugu|malayalam|kannada|tollywood|kollywood|mollywood|sandalwood|original\s+audio|orig\.?\s*audio|tamil\s+audio|telugu\s+audio|malayalam\s+audio|kannada\s+audio|tamil\s+dubbed|telugu\s+dubbed|malayalam\s+dubbed|kannada\s+dubbed|in\s+tamil|in\s+telugu|in\s+malayalam|in\s+kannada)\b/i;

const SOUTH_SCRIPT_REGEX = /[\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/;

const EXPLICIT_HINDI_DUB_REGEX =
  /\b(hindi\s*dubbed|dubbed\s*in\s*hindi|in\s*hindi|hindi\s*full\s*movie|hindi\s*version|hindi\s*audio|dual\s*audio\s*hindi|hindi\s*hd|hindi\s*movie|hindi\s*film|hindi\s*me|hindi\s*mein|hindi\s*dub|bollywood\s*dubbed)\b|\(\s*hindi\s*\)|\[\s*hindi\s*\]|\|\s*hindi\b/i;

const EXPLICIT_URDU_DUB_REGEX =
  /\b(urdu\s*dubbed|dubbed\s*in\s*urdu|in\s*urdu|urdu\s*full\s*movie|urdu\s*full\s*episode|urdu\s*version|urdu\s*audio|urdu\s*dub|urdu\s*mein|urdu\s*me|urdu\s*drama|pakistani\s*drama)\b|\(\s*urdu\s*\)|\[\s*urdu\s*\]|\|\s*urdu\b/i;

const ANY_HINDI_URDU_WORD_REGEX = /\b(hindi|urdu)\b|[\u0900-\u097F\u0600-\u06FF]/i;

const EXPLICIT_LANG_REGEX: Record<'ta' | 'te' | 'ml' | 'kn' | 'en', RegExp> = {
  ta: /\b(tamil|kollywood)\b|[\u0B80-\u0BFF]/i,
  te: /\b(telugu|tollywood)\b|[\u0C00-\u0C7F]/i,
  ml: /\b(malayalam|mollywood)\b|[\u0D00-\u0D7F]/i,
  kn: /\b(kannada|sandalwood)\b|[\u0C80-\u0CFF]/i,
  en: /\b(english|hollywood|eng\s*audio|english\s*dubbed|in\s*english)\b/i,
};

const MISMATCHED_FOR_SINGLE_LANG: Record<'ta' | 'te' | 'ml' | 'kn' | 'en', RegExp> = {
  ta: /\b(hindi\s*dubbed|urdu\s*dubbed|in\s*hindi|in\s*urdu|telugu\s*dubbed|malayalam\s*dubbed|kannada\s*dubbed)\b/i,
  te: /\b(hindi\s*dubbed|urdu\s*dubbed|in\s*hindi|in\s*urdu|tamil\s*dubbed|malayalam\s*dubbed|kannada\s*dubbed)\b/i,
  ml: /\b(hindi\s*dubbed|urdu\s*dubbed|in\s*hindi|in\s*urdu|tamil\s*dubbed|telugu\s*dubbed|kannada\s*dubbed)\b/i,
  kn: /\b(hindi\s*dubbed|urdu\s*dubbed|in\s*hindi|in\s*urdu|tamil\s*dubbed|telugu\s*dubbed|malayalam\s*dubbed)\b/i,
  en: /\b(hindi\s*dubbed|urdu\s*dubbed|tamil\s*dubbed|telugu\s*dubbed|malayalam\s*dubbed|kannada\s*dubbed|in\s*hindi|in\s*urdu|in\s*tamil|in\s*telugu)\b/i,
};

export interface AudioVerificationInput {
  title?: string | null;
  description?: string | null;
  tags?: string[] | string | null;
  channelTitle?: string | null;
}

export interface AudioVerificationResult {
  ok: boolean;
  scoreDelta: number;
  hasExplicitDubbed: boolean;
  reason?: string;
}

function normalizeTags(tags?: string[] | string | null): string {
  if (!tags) return '';
  return Array.isArray(tags) ? tags.join(' ') : String(tags);
}

/**
 * Strict Audio Language Verification across YouTube, Vimeo, Dailymotion & Internet Archive.
 * Blocks Tamil/Telugu/Malayalam/Kannada/Original Audio mismatches when Hindi or Urdu is selected,
 * and prioritizes explicit "Hindi Dubbed" / "Urdu Dubbed" / "In Hindi" streams for South Indian films.
 */
export function verifyAudioLanguage(
  input: AudioVerificationInput,
  preference?: AudioLanguagePreference,
  options?: { isSouthIndian?: boolean; requireDubbedForSouth?: boolean; isDrama?: boolean }
): AudioVerificationResult {
  if (!preference || preference === 'auto') {
    return { ok: true, scoreDelta: 0, hasExplicitDubbed: false };
  }

  const title = (input.title ?? '').trim();
  const description = (input.description ?? '').trim();
  const tagsStr = normalizeTags(input.tags).trim();
  const channel = (input.channelTitle ?? '').trim();
  const combined = `${title} ${description} ${tagsStr} ${channel}`.trim();

  if (!combined) {
    return { ok: true, scoreDelta: 0, hasExplicitDubbed: false };
  }

  const isHindiUrduMode = preference === 'hi_ur' || preference === 'hi' || preference === 'ur';

  if (isHindiUrduMode) {
    const titleHasExplicitHindi = EXPLICIT_HINDI_DUB_REGEX.test(title);
    const titleHasExplicitUrdu = EXPLICIT_URDU_DUB_REGEX.test(title);
    const titleHasHindiUrdu =
      titleHasExplicitHindi || titleHasExplicitUrdu || ANY_HINDI_URDU_WORD_REGEX.test(title);

    const anyHasExplicitHindi = EXPLICIT_HINDI_DUB_REGEX.test(combined);
    const anyHasExplicitUrdu = EXPLICIT_URDU_DUB_REGEX.test(combined);
    const anyHasExplicitDub = anyHasExplicitHindi || anyHasExplicitUrdu;
    const anyHasHindiUrdu =
      anyHasExplicitDub || ANY_HINDI_URDU_WORD_REGEX.test(combined);

    const titleHasOtherSouth =
      OTHER_SOUTH_LANG_REGEX.test(title) || SOUTH_SCRIPT_REGEX.test(title);
    const metaHasOtherSouth =
      OTHER_SOUTH_LANG_REGEX.test(`${description} ${tagsStr}`) ||
      SOUTH_SCRIPT_REGEX.test(`${description} ${tagsStr}`);

    const titleIsPureOriginalSouth =
      titleHasOtherSouth && !titleHasExplicitHindi && !titleHasExplicitUrdu;

    // 1. Always reject if title explicitly indicates Tamil/Telugu/Malayalam/Kannada/Original Audio
    //    without explicit Hindi/Urdu dubbing in the title itself.
    if (titleIsPureOriginalSouth) {
      return {
        ok: false,
        scoreDelta: -2000,
        hasExplicitDubbed: false,
        reason: 'Title indicates Tamil/Telugu/Malayalam/Kannada or Original Audio.',
      };
    }

    // 2. Reject if title explicitly says "Hindi" only when user specifically asked for Urdu dubbed?
    //    No — Hindi & Urdu are mutually intelligible in South Asian cinema; just score preferred higher.

    // 3. Reject if description/tags mention Tamil/Telugu/Malayalam/Kannada/Original Audio
    //    and there is NO explicit Hindi/Urdu dubbing claim in the title or metadata.
    if (metaHasOtherSouth && !titleHasHindiUrdu && !anyHasExplicitDub) {
      return {
        ok: false,
        scoreDelta: -1500,
        hasExplicitDubbed: false,
        reason: 'Metadata/description indicates non-Hindi/Urdu South Indian audio.',
      };
    }

    // 4. Reject explicit "Original Audio" anywhere in metadata unless explicitly paired with Hindi/Urdu dubbed
    if (/\boriginal\s+audio\b/i.test(combined) && !titleHasExplicitHindi && !titleHasExplicitUrdu) {
      return {
        ok: false,
        scoreDelta: -1500,
        hasExplicitDubbed: false,
        reason: 'Marked as Original Audio instead of Hindi/Urdu dubbed.',
      };
    }

    // 5. Reject foreign-language mismatches for South Indian films when requireDubbedForSouth is set
    const isSouth =
      options?.isSouthIndian ||
      isSouthIndianMovie({ title, description: `${description} ${tagsStr}` });

    if (isSouth && !options?.isDrama) {
      if (titleHasExplicitHindi || titleHasExplicitUrdu) {
        return {
          ok: true,
          scoreDelta:
            preference === 'ur' && titleHasExplicitUrdu
              ? 1200
              : preference === 'hi' && titleHasExplicitHindi
                ? 1200
                : 950,
          hasExplicitDubbed: true,
        };
      }
      if (anyHasExplicitDub) {
        return {
          ok: true,
          scoreDelta: 700,
          hasExplicitDubbed: true,
        };
      }
      // Strictly reject South Indian uploads with NO explicit Hindi/Urdu dubbed label when Hindi/Urdu is active
      if (options?.requireDubbedForSouth !== false && !anyHasHindiUrdu) {
        return {
          ok: false,
          scoreDelta: -1200,
          hasExplicitDubbed: false,
          reason: 'Missing explicit Hindi/Urdu Dubbed label for South Indian film.',
        };
      }
      // Deprioritize ambiguous entries that lack explicit "Hindi Dubbed" / "Urdu Dubbed" / "In Hindi"
      return {
        ok: true,
        scoreDelta: anyHasHindiUrdu ? 120 : -350,
        hasExplicitDubbed: false,
      };
    }

    // General Hindi/Urdu scoring boost
    let bonus = 0;
    if (preference === 'ur' && anyHasExplicitUrdu) bonus += 900;
    else if (preference === 'hi' && anyHasExplicitHindi) bonus += 900;
    else if (anyHasExplicitDub) bonus += 750;
    else if (titleHasHindiUrdu) bonus += 400;
    else if (anyHasHindiUrdu) bonus += 200;
    else if (metaHasOtherSouth) bonus -= 600;

    return { ok: true, scoreDelta: bonus, hasExplicitDubbed: anyHasExplicitDub };
  }

  // Specific non-Hindi/Urdu language requested (Tamil, Telugu, Malayalam, Kannada, English)
  const targetRx = EXPLICIT_LANG_REGEX[preference];
  const mismatchRx = MISMATCHED_FOR_SINGLE_LANG[preference];
  const matchesTargetTitle = targetRx.test(title);
  const matchesTargetAny = targetRx.test(combined);
  const hasMismatchTitle = mismatchRx.test(title) && !matchesTargetTitle;

  if (hasMismatchTitle) {
    return {
      ok: false,
      scoreDelta: -1500,
      hasExplicitDubbed: false,
      reason: `Dubbed track does not match requested ${preference.toUpperCase()} audio.`,
    };
  }

  return {
    ok: true,
    scoreDelta: matchesTargetTitle ? 850 : matchesTargetAny ? 450 : 0,
    hasExplicitDubbed: matchesTargetAny,
  };
}

export function deriveInitialAudioLanguage(input: {
  appLanguageCode?: string;
  officialHindiUrduOnly?: boolean;
  category?: string;
  mediaLanguage?: string;
}): AudioLanguagePreference {
  if (input.officialHindiUrduOnly) return 'hi_ur';
  const appLang = (input.appLanguageCode ?? '').trim().toLowerCase();
  if (appLang === 'ur') return 'ur';
  if (appLang === 'hi') return 'hi';
  if (appLang === 'pa') return 'hi_ur';
  const mediaLang = (input.mediaLanguage ?? '').trim().toLowerCase();
  if (mediaLang === 'ta' || mediaLang === 'tamil') return 'ta';
  if (mediaLang === 'te' || mediaLang === 'telugu') return 'te';
  if (mediaLang === 'ml' || mediaLang === 'malayalam') return 'ml';
  if (mediaLang === 'kn' || mediaLang === 'kannada') return 'kn';
  if (
    input.category === 'bollywood' ||
    input.category === 'pak_drama' ||
    input.category === 'turkish_drama' ||
    input.category === 'south_indian'
  ) {
    return 'hi_ur';
  }
  return 'auto';
}
