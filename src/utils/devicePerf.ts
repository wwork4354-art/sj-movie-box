interface NavigatorWithMemory extends Navigator {
  deviceMemory?: number;
}

/**
 * Returns true on low-memory devices (e.g., 2GB RAM phones/laptops where navigator.deviceMemory <= 2).
 */
export function isLowMemoryDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const mem = (navigator as NavigatorWithMemory).deviceMemory;
  return typeof mem === 'number' && mem > 0 && mem <= 2;
}

/**
 * Applies `.low-mem` on <html> so CSS disables expensive GPU backdrop-blur and heavy animations
 * immediately before the React tree renders.
 */
export function applyLowMemoryClass(): boolean {
  const lowMem = isLowMemoryDevice();
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('low-mem', lowMem);
  }
  return lowMem;
}

export const ROW_INITIAL_CARDS_LOW_MEM = 6;
export const ROW_INITIAL_CARDS_DEFAULT = 8;
export const ROW_PAGE_STEP = 6;
