const NOISE_WORDS = new Set<string>([
  'the',
  'a',
  'an',
  'of',
  'in',
  'on',
  'at',
  'to',
  'for',
  'with',
  'by',
  'and',
  'or',
  'vs',
  'is',
  'full',
  'movie',
  'movies',
  'film',
  'films',
  'cinema',
  'episode',
  'episodes',
  'ep',
  'official',
  'video',
  'videos',
  'audio',
  'hd',
  'fhd',
  'uhd',
  '4k',
  '8k',
  '2160p',
  '1080p',
  '720p',
  '480p',
  '360p',
  '60fps',
  'hindi',
  'urdu',
  'punjabi',
  'tamil',
  'telugu',
  'malayalam',
  'kannada',
  'english',
  'turkish',
  'dubbed',
  'dub',
  'sub',
  'subs',
  'subtitle',
  'subtitles',
  'cartoon',
  'cartoons',
  'drama',
  'dramas',
  'series',
  'show',
  'song',
  'songs',
  'music',
  'lyric',
  'lyrics',
  'lyrical',
  'ost',
  'naat',
  'qawwali',
  'nasheed',
  'new',
  'latest',
  'free',
  'watch',
  'online',
  'ultra',
  'goldmines',
  'shemaroo',
  'rajshri',
  'tseries',
  'yrf',
  'hum',
  'tv',
  'ary',
  'digital',
  'geo',
  'har',
  'pal',
  'part',
  'chapter',
  'vol',
  'volume',
  'season',
]);

const ROMAN_TO_DIGIT: Record<string, string> = {
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10',
};

const DIGIT_WORDS = new Set<string>(['2', '3', '4', '5', '6', '7', '8', '9', '10']);

function normalizeRawText(input: string): string {
  return input
    .toLowerCase()
    .replace(/t[\s-]+series/g, 'tseries')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeToken(token: string): string {
  return ROMAN_TO_DIGIT[token] ?? token;
}

function collapseRepeats(word: string): string {
  return word.replace(/(.)\1+/g, '$1');
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

/**
 * Spelling-tolerant token matcher:
 * - Exact token match always passes.
 * - Prefix match for 4+ char words (e.g. "pushpa" matches "pushparaj").
 * - Duplicate-letter collapse (e.g. "baahubali" <-> "bahubali").
 * - Edit distance <= 1 for words len >= 4 with matching first letter (e.g. "pushpa" <-> "puspa", "kurlus" <-> "kurulus").
 * - Edit distance <= 2 for long words len >= 8 with matching first letter.
 * Short tokens (len <= 3) and sequel digits NEVER fuzzy-match so "DJ" or "2" vs "3" stay strict.
 */
function tokenMatchesFuzzy(reqWord: string, candTokens: string[], candTokenSet: Set<string>): boolean {
  if (candTokenSet.has(reqWord)) return true;
  if (DIGIT_WORDS.has(reqWord) || reqWord.length < 4) return false;

  const reqCollapsed = collapseRepeats(reqWord);
  const reqFirst = reqWord[0];
  const maxDist = reqWord.length >= 8 ? 2 : 1;

  for (const ct of candTokens) {
    if (ct.length < 3) continue;
    if (ct.startsWith(reqWord) || (reqWord.length >= 5 && ct.length >= 5 && reqWord.startsWith(ct))) {
      return true;
    }
    if (ct[0] !== reqFirst) continue;
    const ctCollapsed = collapseRepeats(ct);
    if (ctCollapsed === reqCollapsed) return true;
    if (Math.abs(ct.length - reqWord.length) <= maxDist && levenshteinDistance(reqWord, ct) <= maxDist) {
      return true;
    }
    if (
      reqCollapsed.length >= 4 &&
      Math.abs(ctCollapsed.length - reqCollapsed.length) <= 1 &&
      levenshteinDistance(reqCollapsed, ctCollapsed) <= 1
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Strips search enrichment phrases (like "full movie OR full episode official",
 * "intitle:", negative keywords "-cam -trailer", "4K Ultra HD") to recover the
 * real requested movie, drama, cartoon, or song title.
 */
export function cleanRequestedTitle(rawQuery: string): string {
  let cleaned = rawQuery.trim();
  cleaned = cleaned.replace(/intitle\s*:\s*"([^"]+)"/gi, '$1');
  cleaned = cleaned.replace(/intitle\s*:\s*(\S+)/gi, '$1');
  // Strip negative exclusion flags like "-cam -hdcam"
  cleaned = cleaned.replace(/\s+-[a-z0-9_]+/gi, ' ');
  cleaned = cleaned.replace(
    /\b(full\s+movie\s+or\s+full\s+episode\s+official|full\s+movie\s+hindi\s+dubbed\s+official\s+goldmines|full\s+movie\s+official\s+goldmines\s+or\s+shemaroo|full\s+movie\s+official|full\s+episode\s+official|goldmines\s+full\s+movie|shemaroo\s+full\s+movie|hum\s+tv\s+full\s+episode|ary\s+digital\s+full\s+episode|t-?series\s+full\s+video|official\s+full\s+episode\s+cartoon|4k\s+ultra\s+hd|4k\s+uhd|full\s+movie|full\s+episode|urdu\s+dubbed|hindi\s+dubbed|official)\b/gi,
    ' '
  );
  // Strip "Part 1", "Part 01", "Chapter 1", "Vol 1", "Part I" and the literal label word "Part" / "Chapter"
  // while preserving sequel digits (2, 3, etc.) so "Pushpa 2" never collapses into "Pushpa 1".
  cleaned = cleaned.replace(/\b(part|chapter|vol(?:ume)?)\s*[-:]?\s*(0?1|i)\b/gi, ' ');
  cleaned = cleaned.replace(/\b(part|chapter|vol(?:ume)?)\s*[-:]?\s*(\d+|ii|iii|iv|v)\b/gi, ' $2 ');
  // Strip title punctuation (colons, dashes, pipes, slashes, quotes) to keep main title words clean
  cleaned = cleaned.replace(/[:\-–—_|/\\()"'[\],.]+/g, ' ');
  return cleaned.replace(/\s+/g, ' ').trim();
}

function extractMainTitleBeforeSubtitle(rawQuery: string): string | null {
  const trimmed = rawQuery.trim();
  const hasSubtitleDelimiter = /[:–—]|\s+-\s+|\b(part|chapter|vol(?:ume)?)\s*[-:]?\s*(0?[1-9]|i{1,3}|iv|v)\b/i.test(
    trimmed
  );
  if (!hasSubtitleDelimiter) return null;
  const beforeDelim = trimmed.split(/[:–—]|\s+-\s+/)[0]?.trim() ?? '';
  const cleanedMain = cleanRequestedTitle(beforeDelim);
  if (!cleanedMain) return null;
  return cleanedMain;
}

export interface ParsedCoreTitle {
  normalizedFull: string;
  coreWords: string[];
  sequelNumbers: string[];
  phrase: string;
}

export function parseCoreTitle(rawTitle: string): ParsedCoreTitle {
  const cleaned = cleanRequestedTitle(rawTitle);
  const normalizedFull = normalizeRawText(cleaned);
  const rawTokens = normalizedFull ? normalizedFull.split(' ') : [];

  const sequelNumbers: string[] = [];
  const coreWords: string[] = [];

  for (const rawTok of rawTokens) {
    if (!rawTok) continue;
    // Skip resolution tags or 4-digit release years when checking sequel numbers
    if (/^(19|20)\d{2}$/.test(rawTok)) continue;
    if (/^\d{3,4}p$/.test(rawTok)) continue;

    const tok = normalizeToken(rawTok);
    if (DIGIT_WORDS.has(tok)) {
      if (!sequelNumbers.includes(tok)) sequelNumbers.push(tok);
      if (!coreWords.includes(tok)) coreWords.push(tok);
      continue;
    }
    if (NOISE_WORDS.has(rawTok)) continue;
    if (!coreWords.includes(tok)) {
      coreWords.push(tok);
    }
  }

  // Fallback: if everything was considered noise (e.g. a title like "The Show"), keep raw tokens
  const finalCore =
    coreWords.length > 0 ? coreWords : rawTokens.filter((t) => t.length > 0).slice(0, 4);

  return {
    normalizedFull,
    coreWords: finalCore,
    sequelNumbers,
    phrase: finalCore.join(' '),
  };
}

export interface TitleMatchResult {
  matched: boolean;
  score: number;
  exactPhrase: boolean;
  coverage: number;
}

/**
 * Strictly checks whether a returned video title matches the user's requested title.
 * - Sequel numbers (e.g. "2", "II", "3", "III") are mandatory when present in the request.
 * - Never accepts a different movie by the same actor (e.g. "DJ" for "Pushpa 2").
 * - Scores exact phrase matches highest so official channel boost is only a tie-breaker.
 */
export function scoreTitleMatch(
  requestedTitle: string,
  candidateTitle: string
): TitleMatchResult {
  const req = parseCoreTitle(requestedTitle);
  if (req.coreWords.length === 0) {
    return { matched: true, score: 100, exactPhrase: false, coverage: 1 };
  }

  const candNorm = normalizeRawText(candidateTitle);
  if (!candNorm) {
    return { matched: false, score: 0, exactPhrase: false, coverage: 0 };
  }

  const candTokens = candNorm.split(' ').map(normalizeToken);
  const candTokenSet = new Set(candTokens);

  // Extract sequel numbers present in the candidate title (ignoring years & resolutions)
  const candSequels = new Set<string>();
  for (const tok of candTokens) {
    if (DIGIT_WORDS.has(tok)) {
      candSequels.add(tok);
    }
  }

  // 1. STRICT sequel number verification (e.g., "Pushpa 2" MUST contain "2" or "II")
  for (const reqNum of req.sequelNumbers) {
    if (!candSequels.has(reqNum)) {
      return { matched: false, score: 0, exactPhrase: false, coverage: 0 };
    }
  }

  // 2. Match core words with spelling tolerance (e.g. "Pushpa" matches "Puspa")
  const nonNumberWords = req.coreWords.filter((w) => !DIGIT_WORDS.has(w));
  let matchedCount = 0;
  for (const word of req.coreWords) {
    if (tokenMatchesFuzzy(word, candTokens, candTokenSet)) {
      matchedCount += 1;
    }
  }

  const coverage = matchedCount / req.coreWords.length;

  // Primary non-number word (e.g. "pushpa" / "puspa", "maula") must match
  if (nonNumberWords.length > 0) {
    const primary = nonNumberWords[0];
    if (!tokenMatchesFuzzy(primary, candTokens, candTokenSet)) {
      return { matched: false, score: 0, exactPhrase: false, coverage };
    }
  }

  // 3. Enforce minimum word coverage; if the requested TMDB title has a colon/dash subtitle
  //    (e.g. "Pushpa: The Rise - Part 1" or "Pushpa 2: The Rule"), also accept YouTube uploads
  //    that match the full main title + exact sequel alignment (e.g. Goldmines' "Pushpa Full Movie"
  //    or "Puspa 2 full movie"), while still rejecting different movies or mismatched sequels.
  const requiredMatches =
    req.coreWords.length <= 2
      ? req.coreWords.length
      : Math.ceil(req.coreWords.length * 0.75);

  let matchedViaMainTitleOnly = false;
  if (matchedCount < requiredMatches) {
    const mainTitleRaw = extractMainTitleBeforeSubtitle(requestedTitle);
    if (!mainTitleRaw) {
      return { matched: false, score: 0, exactPhrase: false, coverage };
    }
    const mainParsed = parseCoreTitle(mainTitleRaw);
    const mainNonNumWords = mainParsed.coreWords.filter((w) => !DIGIT_WORDS.has(w));
    // Require a clear main title word (not empty) and ALL main title words present
    if (mainNonNumWords.length === 0) {
      return { matched: false, score: 0, exactPhrase: false, coverage };
    }
    const allMainWordsMatch = mainNonNumWords.every((w) =>
      tokenMatchesFuzzy(w, candTokens, candTokenSet)
    );
    // Non-sequel Part 1 titles must NOT accidentally match Part 2 / sequel uploads
    const hasConflictingSequel =
      req.sequelNumbers.length === 0 && candSequels.size > 0;
    if (!allMainWordsMatch || hasConflictingSequel) {
      return { matched: false, score: 0, exactPhrase: false, coverage };
    }
    matchedViaMainTitleOnly = true;
  }

  // 4. Score exact phrase match, coverage, sequel alignment, and extra sequel penalty
  const exactPhrase =
    !matchedViaMainTitleOnly &&
    req.phrase.length >= 2 &&
    (` ${candNorm} `.includes(` ${req.phrase} `) ||
      candNorm.includes(req.normalizedFull));

  const candNormalizedTokens = candTokens.join(' ');
  const exactNormalizedPhrase =
    !matchedViaMainTitleOnly &&
    req.phrase.length >= 2 &&
    ` ${candNormalizedTokens} `.includes(` ${req.phrase} `);

  // Penalize unwanted sequel numbers when user searched base movie without a sequel number
  let extraSequelPenalty = 0;
  if (req.sequelNumbers.length === 0 && candSequels.size > 0) {
    extraSequelPenalty = 180;
  }

  // Slight preference for titles that start with the requested movie title
  const startsWithTitle =
    req.phrase.length >= 2 && candNormalizedTokens.startsWith(req.phrase) ? 140 : 0;

  // Penalize bloated unrelated titles lightly
  const lengthPenalty = Math.min(40, Math.max(0, (candTokens.length - 10) * 4));

  const score = Math.max(
    1,
    (exactPhrase || exactNormalizedPhrase ? 1000 : 0) +
      Math.round(coverage * 500) +
      (req.sequelNumbers.length > 0 ? 250 : 0) +
      startsWithTitle -
      extraSequelPenalty -
      lengthPenalty
  );

  return {
    matched: true,
    score,
    exactPhrase: exactPhrase || exactNormalizedPhrase,
    coverage,
  };
}

export function matchesExactTitle(requestedTitle: string, candidateTitle: string): boolean {
  return scoreTitleMatch(requestedTitle, candidateTitle).matched;
}

const UNWANTED_CARTOON_REGEX =
  /\b(big\s*buck\s*bunny|elephants\s*dream|sintel|tears\s*of\s*steel|cartoon|cartoons|nursery\s*rhyme|nursery\s*rhymes|cocomelon|peppa\s*pig|tom\s*and\s*jerry|doraemon|motu\s*patlu)\b/i;

const CARTOON_INTENT_REGEX =
  /\b(cartoon|cartoons|animation|animated|anime|kids|bunny|doraemon|motu\s*patlu|tom\s*and\s*jerry|disney|pixar|ben\s*10|sintel|tears\s*of\s*steel|elephants\s*dream)\b/i;

/**
 * Blocks unrelated cartoon/animation/demo uploads when the user requested a real movie, drama, or song.
 */
export function isUnwantedCartoonResult(
  requestedTitle: string,
  candidateTitle: string
): boolean {
  if (!requestedTitle.trim() || CARTOON_INTENT_REGEX.test(requestedTitle)) {
    return false;
  }
  return UNWANTED_CARTOON_REGEX.test(candidateTitle);
}
