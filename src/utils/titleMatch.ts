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

  for (const ct of candTokens) {
    if (ct.length < 4) continue;
    if (ct[0] !== reqFirst) continue;
    const ctCollapsed = collapseRepeats(ct);
    if (ctCollapsed === reqCollapsed) return true;
    const maxDist = reqWord.length >= 9 ? 2 : 1;
    if (
      reqWord.length >= 5 &&
      Math.abs(ct.length - reqWord.length) <= maxDist &&
      levenshteinDistance(reqWord, ct) <= maxDist
    ) {
      return true;
    }
    if (
      reqCollapsed.length >= 5 &&
      Math.abs(ctCollapsed.length - reqCollapsed.length) <= 1 &&
      levenshteinDistance(reqCollapsed, ctCollapsed) <= 1
    ) {
      return true;
    }
  }
  return false;
}

const METADATA_TITLE_TAIL_WORDS = new Set<string>([
  ...NOISE_WORDS,
  'blockbuster',
  'superhit',
  'hit',
  'classic',
  'complete',
  'original',
  'restored',
  'remastered',
  'extended',
  'theatrical',
  'uncut',
  'director',
  'directors',
  'cut',
  'edition',
  'version',
  'special',
  'feature',
  'cinema',
  'bollywood',
  'hollywood',
  'tollywood',
  'kollywood',
  'punjabi',
  'south',
  'indian',
  'pakistani',
  'korean',
  'bengali',
  'marathi',
  'gujarati',
  'starring',
  'featuring',
  'ft',
  'feat',
  'presents',
  'present',
  'production',
  'productions',
  'pictures',
  'entertainment',
  'studios',
  'studio',
  'pen',
  'movies',
  'hdrip',
  'bluray',
  'webrip',
  'dvd',
  'vhs',
  'eng',
  'dual',
  'multi',
  'lang',
  'language',
  'cast',
  'comedy',
  'action',
  'romance',
  'romantic',
  'thriller',
  'horror',
  'family',
  'emotional',
  'super',
  'mega',
  'best',
  'all',
  'time',
  'salman',
  'shahrukh',
  'shah',
  'rukh',
  'aamir',
  'ajay',
  'akshay',
  'hrithik',
  'allu',
  'arjun',
  'prabhas',
  'yash',
  'mahesh',
  'babu',
  'vijay',
  'ajith',
  'suriya',
  'ram',
  'charan',
  'ntr',
  'ranbir',
  'ranveer',
  'kapoor',
  'khan',
  'kumar',
  'devgn',
  'singh',
  'bachchan',
  'amitabh',
]);

function extractPrimaryTitleSegment(rawCandidateTitle: string): string {
  const firstSegment = rawCandidateTitle
    .split(/[|•·\n]|\s[-–—]\s|\(|\[/)[0]
    ?.trim();
  return firstSegment || rawCandidateTitle.trim();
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
    /\b(full\s+movie\s+or\s+full\s+episode\s+official|official\s+full\s+movie\s+hindi\s+dubbed|full\s+movie\s+hindi\s+dubbed\s+official\s+goldmines|full\s+movie\s+official\s+goldmines\s+or\s+shemaroo|official\s+full\s+movie|full\s+drama\s+episode|full\s+movie\s+official|full\s+episode\s+official|goldmines\s+full\s+movie|shemaroo\s+full\s+movie|hum\s+tv\s+full\s+episode|ary\s+digital\s+full\s+episode|t-?series\s+full\s+video|official\s+full\s+episode\s+cartoon|4k\s+ultra\s+hd|4k\s+uhd|full\s+movie|full\s+episode|urdu\s+dubbed|hindi\s+dubbed|official)\b/gi,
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

/**
 * Extracts explicit 4-digit release years (1920..currentYear+1) from a title or label.
 */
export function extractYearsFromText(text?: string | null): number[] {
  if (!text) return [];
  const maxYear = new Date().getFullYear() + 1;
  const matches = text.match(/\b(19[2-9]\d|20\d{2})\b/g) ?? [];
  const years: number[] = [];
  for (const m of matches) {
    const n = Number(m);
    if (n >= 1920 && n <= maxYear && !years.includes(n)) {
      years.push(n);
    }
  }
  return years;
}

/**
 * Verifies that a candidate video/item's release year matches the requested movie's year.
 * - Rejects explicit year mismatches > 1 year (prevents remakes/knockoffs/wrong-era movies).
 * - When `publishedAt` is supplied (YouTube), rejects videos uploaded > 1 year BEFORE release.
 */
export function verifyReleaseYear(
  expectedYear: number | null | undefined,
  candidateTitle: string,
  options?: {
    candidateYear?: number | string | null;
    publishedAt?: string | null;
    tolerance?: number;
  }
): { ok: boolean; matchedYear?: number; reason?: string } {
  const maxYear = new Date().getFullYear() + 1;
  if (typeof expectedYear !== 'number' || !Number.isFinite(expectedYear) || expectedYear < 1920 || expectedYear > maxYear) {
    return { ok: true };
  }
  const tolerance = options?.tolerance ?? 1;

  // 1) Check structured candidate year (e.g. Archive.org metadata.year)
  if (options?.candidateYear !== undefined && options?.candidateYear !== null) {
    const parsedCandYear = Number(String(options.candidateYear).slice(0, 4));
    if (Number.isFinite(parsedCandYear) && parsedCandYear >= 1920 && parsedCandYear <= maxYear) {
      if (Math.abs(parsedCandYear - expectedYear) > tolerance) {
        return {
          ok: false,
          reason: `Release year mismatch: expected ${expectedYear}, got ${parsedCandYear}.`,
        };
      }
      return { ok: true, matchedYear: parsedCandYear };
    }
  }

  // 2) Check explicit 4-digit years embedded in the candidate title
  const titleYears = extractYearsFromText(candidateTitle);
  if (titleYears.length > 0) {
    const closeMatch = titleYears.find((y) => Math.abs(y - expectedYear) <= tolerance);
    if (closeMatch === undefined) {
      return {
        ok: false,
        reason: `Title year mismatch: expected ${expectedYear}, found ${titleYears.join(', ')}.`,
      };
    }
    return { ok: true, matchedYear: closeMatch };
  }

  // 3) For YouTube uploads without an explicit title year, ensure it wasn't uploaded BEFORE the movie existed
  if (options?.publishedAt) {
    const pubYear = Number(String(options.publishedAt).slice(0, 4));
    if (Number.isFinite(pubYear) && pubYear >= 2005 && pubYear < expectedYear - 1) {
      return {
        ok: false,
        reason: `Upload predates movie release (${pubYear} < ${expectedYear}).`,
      };
    }
  }

  return { ok: true };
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
 * - Sequel numbers (e.g. "2", "II", "3", "III") MUST match exactly in both directions
 *   ("Avatar" rejects "Avatar 2", and "Pushpa 2" rejects "Pushpa").
 * - Rejects knockoff / different movies containing the requested word (e.g. "Planet Dune"
 *   or "Dune World" when searching for "Dune").
 * - Never accepts a different movie by the same actor.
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

  // Extract sequel numbers present in the candidate's primary title segment (ignoring years, resolutions & episode numbers)
  const primarySegment = extractPrimaryTitleSegment(candidateTitle);
  const primaryNorm = normalizeRawText(
    primarySegment
      .replace(/\b(episode|ep|season|s\d{1,2})\s*\d+\b/gi, ' ')
      .replace(/\b(part|chapter)\s*0?1\b/gi, ' ')
  );
  const primaryTokens = primaryNorm
    ? primaryNorm.split(' ').map(normalizeToken).filter((t) => !/^(19|20)\d{2}$/.test(t) && !/^\d{3,4}p$/.test(t))
    : [];

  const candSequels = new Set<string>();
  for (const tok of primaryTokens) {
    if (DIGIT_WORDS.has(tok)) {
      candSequels.add(tok);
    }
  }
  // Also check full candidate for explicit sequel patterns ("Movie 2", "Part 2", "II")
  for (const tok of candTokens) {
    if (DIGIT_WORDS.has(tok)) {
      const idx = candTokens.indexOf(tok);
      const prev = idx > 0 ? candTokens[idx - 1] : '';
      if (prev !== 'episode' && prev !== 'ep' && prev !== 'season' && prev !== 'top' && prev !== 'hour' && prev !== 'hours' && prev !== 'min') {
        candSequels.add(tok);
      }
    }
  }

  // 1. STRICT bidirectional sequel number verification
  //    - "Pushpa 2" MUST contain "2"
  for (const reqNum of req.sequelNumbers) {
    if (!candSequels.has(reqNum)) {
      return { matched: false, score: 0, exactPhrase: false, coverage: 0 };
    }
  }
  //    - "Dune" or "Avatar" (no sequel requested) MUST NOT match "Dune 2" or "Avatar 2"
  if (req.sequelNumbers.length === 0 && candSequels.size > 0) {
    // Allow "Movie Name 2" only if the digit appears strictly after the primary delimiter (e.g. "Season 2" or "Episode 2")
    const primaryHasSequel = primaryTokens.some((t) => DIGIT_WORDS.has(t));
    if (primaryHasSequel) {
      return { matched: false, score: 0, exactPhrase: false, coverage: 0 };
    }
  }

  // 2. Match core words with conservative spelling tolerance
  const nonNumberWords = req.coreWords.filter((w) => !DIGIT_WORDS.has(w));
  let matchedCount = 0;
  for (const word of req.coreWords) {
    if (tokenMatchesFuzzy(word, candTokens, candTokenSet)) {
      matchedCount += 1;
    }
  }

  const coverage = matchedCount / req.coreWords.length;

  // ALL core words of short titles (1-3 words) must match; 4+ word titles need >= 85% coverage
  const requiredMatches =
    req.coreWords.length <= 3
      ? req.coreWords.length
      : Math.ceil(req.coreWords.length * 0.85);

  // Primary non-number word must match
  if (nonNumberWords.length > 0) {
    const primary = nonNumberWords[0];
    if (!tokenMatchesFuzzy(primary, candTokens, candTokenSet)) {
      return { matched: false, score: 0, exactPhrase: false, coverage };
    }
  }

  let matchedViaMainTitleOnly = false;
  if (matchedCount < requiredMatches) {
    const mainTitleRaw = extractMainTitleBeforeSubtitle(requestedTitle);
    if (!mainTitleRaw) {
      return { matched: false, score: 0, exactPhrase: false, coverage };
    }
    const mainParsed = parseCoreTitle(mainTitleRaw);
    const mainNonNumWords = mainParsed.coreWords.filter((w) => !DIGIT_WORDS.has(w));
    if (mainNonNumWords.length === 0) {
      return { matched: false, score: 0, exactPhrase: false, coverage };
    }
    const allMainWordsMatch = mainNonNumWords.every((w) =>
      tokenMatchesFuzzy(w, candTokens, candTokenSet)
    );
    const hasConflictingSequel =
      req.sequelNumbers.length === 0 && primaryTokens.some((t) => DIGIT_WORDS.has(t));
    if (!allMainWordsMatch || hasConflictingSequel) {
      return { matched: false, score: 0, exactPhrase: false, coverage };
    }
    matchedViaMainTitleOnly = true;
  }

  // 3. Reject knockoff / different movies that wrap the requested title in extra title words
  //    (e.g. "Planet Dune (2021)" or "Dune World 2021" when searching for "Dune")
  const primaryTitleNonMetaTokens = primaryTokens.filter(
    (t) =>
      t.length > 0 &&
      !METADATA_TITLE_TAIL_WORDS.has(t) &&
      !DIGIT_WORDS.has(t)
  );
  if (primaryTitleNonMetaTokens.length > 0 && nonNumberWords.length > 0) {
    // Allow Hindi/Urdu alternate phrasing only when all requested non-number words are matched
    // Check if the candidate's primary title starts with a completely unrelated title word
    const firstNonMeta = primaryTitleNonMetaTokens[0];
    const isFirstWordRequested = nonNumberWords.some((w) =>
      tokenMatchesFuzzy(w, [firstNonMeta], new Set([firstNonMeta]))
    );
    const allowedHindiPrefix = /^(main|hoon|hum|the|new|mr|mrs|dr)$/.test(firstNonMeta);
    if (!isFirstWordRequested && !allowedHindiPrefix) {
      return { matched: false, score: 0, exactPhrase: false, coverage };
    }

    // For short 1-2 word movie titles (e.g. "Dune", "Avatar", "Up", "Animal", "Jawan"),
    // reject extra unexpected non-metadata words in the primary title segment (e.g. "Dune World", "Animal Kingdom").
    if (nonNumberWords.length <= 2) {
      const unexpectedExtras = primaryTitleNonMetaTokens.filter(
        (pt) => !nonNumberWords.some((rw) => tokenMatchesFuzzy(rw, [pt], new Set([pt])))
      );
      // Allow up to 0 extra title words if the segment is strictly the movie title (excluding Hindi prefix like "Main Hoon")
      const filteredExtras = unexpectedExtras.filter(
        (pt) => !/^(main|hoon|race|gurram)$/.test(pt) || !/lucky/.test(req.phrase)
      );
      if (filteredExtras.length > 0) {
        return { matched: false, score: 0, exactPhrase: false, coverage };
      }
    }
  }

  // 4. Score exact phrase match, coverage, sequel alignment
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

  const startsWithTitle =
    req.phrase.length >= 2 && candNormalizedTokens.startsWith(req.phrase) ? 140 : 0;

  const lengthPenalty = Math.min(40, Math.max(0, (candTokens.length - 10) * 4));

  const score = Math.max(
    1,
    (exactPhrase || exactNormalizedPhrase ? 1000 : 0) +
      Math.round(coverage * 500) +
      (req.sequelNumbers.length > 0 ? 250 : 0) +
      startsWithTitle -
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
