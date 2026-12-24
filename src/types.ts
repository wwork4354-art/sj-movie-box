export type MediaCategory =
  | 'movie'
  | 'bollywood'
  | 'punjabi'
  | 'south_indian'
  | 'series'
  | 'pak_drama'
  | 'turkish_drama'
  | 'cartoon';

export type QualityOption = '4K IMAX' | '1080p HD' | '720p' | '480p';

export type MusicCategory =
  | 'All'
  | 'Punjabi'
  | 'Hindi'
  | 'Urdu'
  | 'English'
  | 'Quran Recitations';

export type AppTab =
  | 'home'
  | 'explore'
  | 'music'
  | 'vault'
  | 'settings';

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  ytCode: string;
}

export interface MediaItem {
  id: string;
  tmdbId?: number;
  mediaType?: 'movie' | 'tv';
  title: string;
  category: MediaCategory;
  year: number;
  rating: number;
  duration: string;
  genre: string;
  language: string;
  ageRating: string;
  overview: string;
  cast: string[];
  posterUrl?: string;
  backdropUrl?: string;
  accentTone?: 'amber' | 'crimson' | 'emerald' | 'indigo' | 'teal' | 'slate' | 'rose';
  youtubeId?: string;
  directVideoUrl?: string;
  archiveIdentifier?: string;
  playExactYoutube?: boolean;
  isFeatured?: boolean;
  source: 'curated' | 'tmdb' | 'archive';
}

export interface ArchiveItem {
  id: string;
  identifier: string;
  title: string;
  kind: 'movie' | 'cartoon';
  year: number;
  duration: string;
  description: string;
  creator: string;
  thumbnailUrl: string;
  directMp4Url?: string;
  accentTone: 'amber' | 'crimson' | 'emerald' | 'indigo' | 'teal' | 'rose' | 'slate';
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  category: Exclude<MusicCategory, 'All'>;
  duration: string;
  year: number;
  youtubeId: string;
  thumbnailTone: 'amber' | 'crimson' | 'emerald' | 'indigo' | 'teal' | 'slate';
  description: string;
}

export interface M3UChannel {
  id: string;
  name: string;
  group: string;
  url: string;
  logo?: string;
}

export interface VaultEntry {
  id: string;
  kind: 'media' | 'music';
  title: string;
  subtitle: string;
  posterUrl?: string;
  accentTone?: string;
  quality: QualityOption;
  language: string;
  sizeMB: number;
  status: 'saved' | 'downloading' | 'downloaded';
  progress: number;
  addedAt: number;
  youtubeId?: string;
  directVideoUrl?: string;
  mediaCategory?: MediaCategory;
  musicCategory?: Exclude<MusicCategory, 'All'>;
}

export interface PlayerSession {
  title: string;
  subtitle: string;
  overview?: string;
  youtubeId?: string;
  directVideoUrl?: string;
  archiveIdentifier?: string;
  customSearchQuery?: string;
  initialMode?: 'full' | 'trailer' | 'mp4';
  isCustomStream?: boolean;
  mediaItem?: MediaItem;
  musicTrack?: MusicTrack;
  initialPlaylist?: M3UChannel[];
}

export interface UserPreferences {
  tmdbApiKey: string;
  defaultQuality: QualityOption;
  defaultLanguage: string;
  autoplayNext: boolean;
}
