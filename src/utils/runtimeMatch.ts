export const MOVIE_MIN_RUNTIME_SECONDS = 2700; // 45 minutes floor for full-length movies
export const MOVIE_RUNTIME_RATIO = 0.75; // Used to prioritize closest official TMDB/OMDb runtime

/**
 * Parses official runtime strings from OMDb/TMDB (e.g. "148 min", "2h 30m", "2 hr 25 min", or 150)
 * into a clean integer number of minutes.
 */
export function parseRuntimeMinutes(raw?: string | number | null): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 1 || raw > 600) return null;
    return Math.round(raw);
  }
  const str = String(raw).trim();
  if (!str || str.toUpperCase() === 'N/A') return null;

  const hmMatch = str.match(/(\d+)\s*h(?:r|rs|our|ours)?\s*(?:(\d+)\s*m(?:in|ins|inute|inutes)?)?/i);
  if (hmMatch) {
    const hours = Number(hmMatch[1] || 0);
    const mins = Number(hmMatch[2] || 0);
    const total = hours * 60 + mins;
    return total >= 1 && total <= 600 ? Math.round(total) : null;
  }

  const minMatch = str.match(/(\d+)\s*m(?:in|ins|inute|inutes)?/i);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    return mins >= 1 && mins <= 600 ? Math.round(mins) : null;
  }

  if (/^\d+(?:\.\d+)?$/.test(str)) {
    const num = Math.round(Number(str));
    return num >= 1 && num <= 600 ? num : null;
  }

  return null;
}

/**
 * Computes the minimum playable duration (in seconds) for a full-length movie.
 * Uses a 45-minute (2700s) floor so valid multi-source uploads are found reliably,
 * while scoreDurationProximity ranks full theatrical runtimes highest.
 */
export function computeMovieMinDurationSeconds(
  officialRuntimeMinutes?: number | null,
  fallbackMinSeconds = MOVIE_MIN_RUNTIME_SECONDS
): number {
  const floor = Math.max(MOVIE_MIN_RUNTIME_SECONDS, Math.max(0, Math.round(fallbackMinSeconds)));
  if (
    typeof officialRuntimeMinutes === 'number' &&
    Number.isFinite(officialRuntimeMinutes) &&
    officialRuntimeMinutes > 0
  ) {
    // Allow 45+ minute movies even for short classic films, never raising the floor above 45m
    // for long theatrical releases so valid full uploads aren't rejected into a dead screen.
    return Math.min(floor, Math.max(MOVIE_MIN_RUNTIME_SECONDS, Math.round(officialRuntimeMinutes * 60 * MOVIE_RUNTIME_RATIO)));
  }
  return floor;
}

/**
 * Strictly checks whether a candidate stream's duration meets the movie runtime requirement.
 */
export function isDurationValidForMovie(
  durationSeconds: number,
  officialRuntimeMinutes?: number | null,
  fallbackMinSeconds = MOVIE_MIN_RUNTIME_SECONDS
): boolean {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return false;
  }
  return (
    durationSeconds >=
    computeMovieMinDurationSeconds(officialRuntimeMinutes, fallbackMinSeconds)
  );
}

/**
 * Scores how closely a stream's duration matches the movie's official TMDB/OMDb runtime.
 * Example: for a 150-minute movie, ~140-160 minute streams receive the highest boost.
 */
export function scoreDurationProximity(
  durationSeconds: number,
  officialRuntimeMinutes?: number | null
): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return 0;
  }
  const actualMinutes = durationSeconds / 60;

  if (
    typeof officialRuntimeMinutes === 'number' &&
    Number.isFinite(officialRuntimeMinutes) &&
    officialRuntimeMinutes > 0
  ) {
    const diffMinutes = Math.abs(actualMinutes - officialRuntimeMinutes);
    if (diffMinutes <= 10) {
      return 1000 - Math.round(diffMinutes * 10);
    }
    if (diffMinutes <= 20) {
      return 650 - Math.round((diffMinutes - 10) * 15);
    }
    if (diffMinutes <= 35) {
      return 350 - Math.round((diffMinutes - 20) * 10);
    }
    if (actualMinutes > officialRuntimeMinutes + 45) {
      // Heavily penalize suspiciously long compilations or looped uploads
      return -350;
    }
    return Math.max(0, Math.round(120 - diffMinutes * 2));
  }

  // When official runtime is unavailable, gently prefer standard feature film lengths (85-190 min)
  if (actualMinutes >= 85 && actualMinutes <= 190) {
    return 150;
  }
  if (actualMinutes > 240) {
    return -120;
  }
  return 0;
}

export function formatOfficialRuntimeLabel(minutes?: number | null): string | null {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    return null;
  }
  const rounded = Math.round(minutes);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h > 0 && m > 0) return `${rounded} min (${h}h ${m}m)`;
  if (h > 0) return `${rounded} min (${h}h)`;
  return `${rounded} min`;
}
