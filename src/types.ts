export type MediaCategory =
  | 'movie'
  | 'bollywood'
  | 'punjabi'
  | 'south_indian'
  | 'series'
  | 'pak_drama'
  | 'turkish_drama'
  | 'cartoon';

export type QualityOption =
  | 'Auto (Best)'
  | '8K Ultra HD (4320p)'
  | '4K Ultra HD (2160p)'
  | '2K QHD (1440p)'
  | '1080p Full HD'
  | '720p HD'
  | '480p Data Saver'
  | '360p'
  | '240p'
  | '144p';

export type AudioQualityMode =
  | 'original'
  | 'voice_boost'
  | 'high_bitrate';

export type AspectRatioMode =
  | '16:9'
  | '21:9'
  | '18:9'
  | '4:3'
  | '3:2'
  | '1:1'
  | '9:16'
  | 'fit'
  | 'stretch'
  | 'zoom';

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
  dailymotionId?: string;
  vimeoId?: string;
  playExactYoutube?: boolean;
  isFeatured?: boolean;
  isTrending?: boolean;
  qualityBadge?: '4K ULTRA HD' | 'FULL HD 1080P';
  source: 'curated' | 'tmdb' | 'trakt' | 'tvmaze' | 'archive' | 'dailymotion' | 'vimeo';
}

export interface YouTubeLongVideo {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string;
  definitionLabel?: string;
  durationSeconds?: number;
  durationLabel?: string;
  viewCount?: number;
  viewCountLabel?: string;
  isOfficialVerified?: boolean;
  officialStudio?: string;
  embeddable?: boolean;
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

export interface DailymotionVideo {
  id: string;
  title: string;
  thumbnailUrl: string;
  durationSeconds: number;
  durationLabel: string;
  ownerName: string;
  embedUrl: string;
  watchUrl: string;
}

export interface VimeoVideo {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  durationSeconds: number;
  durationLabel: string;
  ownerName: string;
  embedUrl: string;
  watchUrl: string;
  width?: number;
  height?: number;
  qualityLabel?: string;
}

export interface JamendoTrack {
  id: string;
  title: string;
  artist: string;
  albumName: string;
  durationSeconds: number;
  durationLabel: string;
  imageUrl: string;
  audioUrl: string;
  downloadUrl: string;
  shareUrl: string;
  releaseDate: string;
}

export interface AudiusTrack {
  id: string;
  title: string;
  artist: string;
  handle: string;
  genre: string;
  mood?: string;
  durationSeconds: number;
  durationLabel: string;
  playCount: number;
  playCountLabel: string;
  artworkUrl: string;
  streamUrl: string;
  permalink: string;
  sourceLabel?: string;
  isLive?: boolean;
}

export interface TvmazeEpisode {
  id: number;
  name: string;
  season: number;
  number: number | null;
  airdate?: string;
  runtime?: number | null;
  rating?: number | null;
  summary: string;
  imageUrl?: string;
  url?: string;
}

export interface TvmazeShow {
  id: number;
  name: string;
  type: string;
  language: string;
  genres: string[];
  status: string;
  runtime?: number | null;
  premiered?: string;
  ended?: string | null;
  rating?: number | null;
  weight?: number;
  network?: string;
  scheduleLabel?: string;
  posterUrl?: string;
  originalPosterUrl?: string;
  summary: string;
  officialSite?: string | null;
  url: string;
  episodes?: TvmazeEpisode[];
}

export interface JikanAnime {
  malId: number;
  title: string;
  englishTitle?: string;
  type: string;
  episodes: number | null;
  score: number | null;
  year: number | null;
  status: string;
  duration?: string;
  ratingLabel?: string;
  synopsis: string;
  posterUrl?: string;
  largePosterUrl?: string;
  genres: string[];
  studios: string[];
  trailerYoutubeId?: string;
  url: string;
}

export interface QuranQari {
  id: string;
  name: string;
  style: string;
}

export interface QuranSurah {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: string;
}

export interface QuranAyah {
  numberInSurah: number;
  arabicText: string;
  translationText: string;
}

export interface QuranSurahDetail {
  surah: QuranSurah;
  translationEdition: 'ur.jalandhry' | 'en.sahih';
  ayahs: QuranAyah[];
}

export interface RadioStation {
  stationuuid: string;
  name: string;
  urlResolved: string;
  homepage?: string;
  favicon?: string;
  country: string;
  countryCode?: string;
  tags: string[];
  codec?: string;
  bitrate?: number;
  votes?: number;
}

export interface GutendexBook {
  id: number;
  title: string;
  authors: string[];
  subjects: string[];
  languages: string[];
  downloadCount: number;
  coverUrl?: string;
  htmlUrl?: string;
  epubUrl?: string;
  textUrl?: string;
  pdfUrl?: string;
  readUrl: string;
  source?: 'gutendex' | 'openlibrary' | 'archive';
  openLibraryKey?: string;
  archiveId?: string;
  description?: string;
  firstPublishYear?: number;
  editionCount?: number;
}

export interface NasaVideoItem {
  nasaId: string;
  title: string;
  description: string;
  dateCreated?: string;
  center?: string;
  thumbnailUrl?: string;
  manifestUrl: string;
  keywords: string[];
}

export interface PixabayVideo {
  id: number;
  tags: string;
  durationSeconds: number;
  durationLabel: string;
  thumbnailUrl: string;
  mp4Url: string;
  qualityLabel: string;
  width: number;
  height: number;
  views: number;
  likes: number;
  user: string;
  pageUrl: string;
}

export interface PixabayImage {
  id: number;
  tags: string;
  previewUrl: string;
  largeUrl: string;
  width: number;
  height: number;
  views: number;
  likes: number;
  user: string;
  pageUrl: string;
}

export interface WikimediaVideo {
  pageId: number;
  title: string;
  description: string;
  videoUrl: string;
  thumbUrl: string;
  mime: string;
  width: number;
  height: number;
  durationSeconds?: number;
  durationLabel: string;
  pageUrl: string;
}

export interface LibriVoxChapter {
  title: string;
  mp3Url: string;
  durationLabel?: string;
}

export interface LibriVoxBook {
  id: string;
  title: string;
  author: string;
  description: string;
  language: string;
  totalTime: string;
  numSections: number;
  zipUrl?: string;
  archiveId?: string;
  librivoxUrl: string;
  coverUrl?: string;
}

export interface FreesoundClip {
  id: number;
  name: string;
  username: string;
  durationSeconds: number;
  durationLabel: string;
  previewUrl: string;
  tags: string[];
  pageUrl: string;
}

export interface TraktItem {
  id: number;
  kind: 'movie' | 'show';
  title: string;
  year: number | null;
  slug: string;
  imdbId?: string;
  tmdbId?: number;
  rating: number;
  votes: number;
  watchers?: number;
  overview: string;
  genres: string[];
  runtime?: number | null;
  certification?: string;
  tagline?: string;
  trailerUrl?: string;
  posterUrl?: string;
  accentTone?: 'amber' | 'crimson' | 'emerald' | 'indigo' | 'teal' | 'slate' | 'rose';
}

export interface WatchmodeSource {
  sourceId: number;
  name: string;
  type: 'sub' | 'free' | 'buy' | 'rent' | 'tve' | 'other';
  typeLabel: string;
  region: string;
  webUrl: string;
  format?: string;
  price?: number | null;
}

export interface NewsArticle {
  id: string;
  title: string;
  source: string;
  region: 'pakistan' | 'world';
  category: string;
  link: string;
  pubDate: string;
  timestampMs: number;
  thumbnailUrl?: string;
  summary: string;
  contentText: string;
  author?: string;
  accentTone?: 'amber' | 'crimson' | 'emerald' | 'indigo' | 'teal' | 'slate' | 'rose';
}

export interface LiveNewsChannel {
  id: string;
  name: string;
  shortName: string;
  region: 'Pakistan' | 'World';
  language: string;
  tagline: string;
  youtubeQuery: string;
  accentClass: string;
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
  dailymotionId?: string;
  vimeoId?: string;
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
  dailymotionId?: string;
  vimeoId?: string;
  customSearchQuery?: string;
  isMusicSearch?: boolean;
  initialMode?: 'full' | 'trailer' | 'mp4' | 'dailymotion' | 'vimeo';
  isCustomStream?: boolean;
  mediaItem?: MediaItem;
  musicTrack?: MusicTrack;
  initialPlaylist?: M3UChannel[];
  initialYtMatches?: YouTubeLongVideo[];
  initialOfficialHindiUrdu?: boolean;
}

export interface UserPreferences {
  tmdbApiKey: string;
  youtubeApiKey: string;
  vimeoToken: string;
  jamendoClientId: string;
  omdbApiKey?: string;
  pixabayApiKey?: string;
  freesoundApiKey?: string;
  traktClientId?: string;
  watchmodeApiKey?: string;
  sjDownloaderUrl?: string;
  defaultQuality: QualityOption;
  defaultLanguage: string;
  autoplayNext: boolean;
}

export type LoginMethod = 'google' | 'email' | 'phone' | 'guest';

export interface AuthUser {
  id: string;
  name: string;
  contact: string;
  isGuest: boolean;
  loginMethod: LoginMethod;
  avatarUrl?: string;
  signedInAt: number;
}

export interface RegisteredUserRecord {
  id: string;
  name: string;
  contact: string;
  method: LoginMethod;
  avatarUrl?: string;
  firstJoinedAt: number;
  lastLoginAt: number;
  loginCount: number;
}

export interface SupabaseSyncConfig {
  url: string;
  anonKey: string;
  tableName: string;
  lastSyncedAt?: number;
}

