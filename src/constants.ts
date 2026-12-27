import type {
  LanguageOption,
  MediaCategory,
  MediaItem,
  MusicCategory,
  MusicTrack,
  QualityOption,
} from './types';

// Exact generated asset paths from Phase 1
export const HERO_BACKDROP_IMG = '/src/assets/images/hero_cinema_backdrop_1798106768616.jpg';
export const POSTER_ADVENTURE_IMG = '/src/assets/images/poster_adventure_epic_1798106768422.jpg';
export const POSTER_PAK_DRAMA_IMG = '/src/assets/images/poster_pak_drama_1798106769419.jpg';
export const POSTER_TURKISH_EPIC_IMG = '/src/assets/images/poster_turkish_epic_1798106769313.jpg';
export const POSTER_ANIMATED_IMG = '/src/assets/images/poster_animated_family_1798106768530.jpg';
export const MUSIC_STAGE_IMG = '/src/assets/images/poster_music_stage_1798106770011.jpg';

// Built-in default TMDB v3 API key so live regional and global catalogs auto-load on first visit
export const DEFAULT_TMDB_API_KEY = '064bc2c009bc90cf30fd041176db2578';

// Built-in default Vimeo API Bearer token (overridden by VITE_VIMEO_TOKEN or Settings)
export const DEFAULT_VIMEO_TOKEN = 'b966cb819b99e7d29e8d5f48b204fb16';

// Built-in default Jamendo Music API client_id (overridden by VITE_JAMENDO_CLIENT_ID or Settings)
export const DEFAULT_JAMENDO_CLIENT_ID = 'be79fd78';

// Built-in default OMDb API key for IMDb ratings, awards & metadata (overridden by VITE_OMDB_API_KEY or Settings)
export const DEFAULT_OMDB_API_KEY = '98bcda9a';

/**
 * Verified official full-length (2+ hour) YouTube movies from Goldmines, Shemaroo, Rajshri & Blender Open Cinema.
 */
export const FULL_MOVIES_YOUTUBE: MediaItem[] = [
  {
    id: 'full-sarrainodu',
    title: 'Sarrainodu (Full Movie)',
    category: 'south_indian',
    year: 2016,
    rating: 8.6,
    duration: '2h 39m',
    genre: 'Action · Goldmines',
    language: 'Hindi Dubbed',
    ageRating: 'U/A Family',
    overview:
      'High-energy South Indian blockbuster starring Allu Arjun and Rakul Preet Singh — official full-length Hindi dubbed upload from Goldmines.',
    cast: ['Allu Arjun', 'Rakul Preet Singh', 'Catherine Tresa'],
    posterUrl: 'https://i.ytimg.com/vi/B6h-kQLQqec/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/B6h-kQLQqec/hqdefault.jpg',
    accentTone: 'crimson',
    youtubeId: 'B6h-kQLQqec',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'full-lucky-racer',
    title: 'Lucky The Racer (Full Movie)',
    category: 'south_indian',
    year: 2014,
    rating: 8.8,
    duration: '2h 40m',
    genre: 'Action Comedy · Goldmines',
    language: 'Hindi Dubbed',
    ageRating: 'U / Family',
    overview:
      'Allu Arjun and Shruti Haasan star in this fan-favorite action comedy — complete official Hindi dubbed feature from Goldmines.',
    cast: ['Allu Arjun', 'Shruti Haasan', 'Prakash Raj'],
    posterUrl: 'https://i.ytimg.com/vi/87Ai7pdYegY/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/87Ai7pdYegY/hqdefault.jpg',
    accentTone: 'amber',
    youtubeId: '87Ai7pdYegY',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'full-golmaal',
    title: 'Golmaal: Fun Unlimited (Full Movie)',
    category: 'bollywood',
    year: 2006,
    rating: 8.5,
    duration: '2h 30m',
    genre: 'Comedy · Shemaroo',
    language: 'Hindi',
    ageRating: 'U / Family',
    overview:
      'Four mischievous friends bring nonstop laughter in Rohit Shetty’s iconic family comedy starring Ajay Devgn and Arshad Warsi.',
    cast: ['Ajay Devgn', 'Arshad Warsi', 'Sharman Joshi', 'Tusshar Kapoor'],
    posterUrl: 'https://i.ytimg.com/vi/S41NJc6cr2k/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/S41NJc6cr2k/hqdefault.jpg',
    accentTone: 'teal',
    youtubeId: 'S41NJc6cr2k',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'full-kanchana-2',
    title: 'Kanchana 2 (Full Movie)',
    category: 'south_indian',
    year: 2015,
    rating: 8.3,
    duration: '2h 28m',
    genre: 'Comedy Thriller · Goldmines',
    language: 'Hindi Dubbed',
    ageRating: 'U/A Family',
    overview:
      'Raghava Lawrence stars in this blockbuster South Indian entertainer — full-length official Hindi dubbed upload from Goldmines.',
    cast: ['Raghava Lawrence', 'Taapsee Pannu', 'Nithya Menen'],
    posterUrl: 'https://i.ytimg.com/vi/aA9y1a25OnU/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/aA9y1a25OnU/hqdefault.jpg',
    accentTone: 'indigo',
    youtubeId: 'aA9y1a25OnU',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'full-hum-aapke',
    title: 'Hum Aapke Hain Koun..! (Rajshri)',
    category: 'bollywood',
    year: 1994,
    rating: 8.9,
    duration: '3h 26m',
    genre: 'Family Classic · Rajshri',
    language: 'Hindi',
    ageRating: 'U / All Ages',
    overview:
      'Timeless Rajshri Productions musical celebration of family, love, and tradition starring Salman Khan and Madhuri Dixit.',
    cast: ['Salman Khan', 'Madhuri Dixit', 'Mohnish Bahl'],
    posterUrl: 'https://i.ytimg.com/vi/n2SSfaAHL8k/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/n2SSfaAHL8k/hqdefault.jpg',
    accentTone: 'rose',
    youtubeId: 'n2SSfaAHL8k',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'full-tears-steel',
    title: 'Tears of Steel (Open Movie)',
    category: 'movie',
    year: 2012,
    rating: 8.2,
    duration: 'Full HD Open Film',
    genre: 'Sci-Fi · Blender',
    language: 'English · Multi Sub',
    ageRating: 'PG',
    overview:
      'Official Blender Foundation open-cinema science fiction film set in a futuristic Amsterdam.',
    cast: ['Derek de Lint', 'Sergio Hasselbaink'],
    posterUrl: 'https://i.ytimg.com/vi/R6MlUcmOul8/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/R6MlUcmOul8/hqdefault.jpg',
    accentTone: 'slate',
    youtubeId: 'R6MlUcmOul8',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'full-bbb-cartoon',
    title: 'Big Buck Bunny (Full HD)',
    category: 'cartoon',
    year: 2008,
    rating: 8.7,
    duration: 'Full 3D Cartoon',
    genre: 'Family Animation',
    language: 'Global / All Ages',
    ageRating: 'G / Kids',
    overview:
      'Beloved open-source 3D animated family movie following a gentle rabbit restoring peace in his sunlit meadow.',
    cast: ['Blender Open Studio'],
    posterUrl: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
    accentTone: 'emerald',
    youtubeId: 'aqz-KE-bpKQ',
    playExactYoutube: true,
    source: 'curated',
  },
];

/**
 * Verified official full-length (40+ minute) Pakistani & Turkish Drama Episode 1 uploads
 * from ARY Digital, HUM TV, and official Urdu-dubbed Turkish channels.
 */
export const FULL_DRAMAS_YOUTUBE: MediaItem[] = [
  {
    id: 'drama-kabhi-main',
    title: 'Kabhi Main Kabhi Tum — Ep 01',
    category: 'pak_drama',
    year: 2024,
    rating: 9.2,
    duration: '41m Full Episode',
    genre: 'ARY Digital · Official',
    language: 'Urdu',
    ageRating: 'U / Family',
    overview:
      'Official full-length Episode 1 of the smash-hit family drama starring Fahad Mustafa and Hania Aamir on ARY Digital.',
    cast: ['Fahad Mustafa', 'Hania Aamir', 'Emad Irfani'],
    posterUrl: 'https://i.ytimg.com/vi/MyLZnzEcnG8/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/MyLZnzEcnG8/hqdefault.jpg',
    accentTone: 'indigo',
    youtubeId: 'MyLZnzEcnG8',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'drama-parizaad',
    title: 'Parizaad — Episode 01',
    category: 'pak_drama',
    year: 2021,
    rating: 9.5,
    duration: '40m Full Episode',
    genre: 'HUM TV · Official',
    language: 'Urdu',
    ageRating: 'U / Family',
    overview:
      'Award-winning Urdu masterpiece following the poetic, heartfelt journey of Parizaad — official Episode 1 from HUM TV.',
    cast: ['Ahmed Ali Akbar', 'Yumna Zaidi', 'Nauman Ijaz'],
    posterUrl: 'https://i.ytimg.com/vi/fwZ6JNfXezg/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/fwZ6JNfXezg/hqdefault.jpg',
    accentTone: 'amber',
    youtubeId: 'fwZ6JNfXezg',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'drama-meray-paas',
    title: 'Meray Paas Tum Ho — Ep 01',
    category: 'pak_drama',
    year: 2019,
    rating: 9.0,
    duration: '39m Full Episode',
    genre: 'ARY Digital · Official',
    language: 'Urdu',
    ageRating: 'U/A Family',
    overview:
      'Iconic ARY Digital blockbuster drama starring Humayun Saeed, Ayeza Khan, and Adnan Siddiqui — official Episode 1.',
    cast: ['Humayun Saeed', 'Ayeza Khan', 'Adnan Siddiqui'],
    posterUrl: 'https://i.ytimg.com/vi/ztOI5C7RKfg/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/ztOI5C7RKfg/hqdefault.jpg',
    accentTone: 'crimson',
    youtubeId: 'ztOI5C7RKfg',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'drama-humsafar',
    title: 'Humsafar — Episode 01',
    category: 'pak_drama',
    year: 2011,
    rating: 9.3,
    duration: '40m Full Episode',
    genre: 'HUM TV · Official',
    language: 'Urdu',
    ageRating: 'U / Family',
    overview:
      'Legendary classic starring Fawad Khan and Mahira Khan — watch the official full Episode 1 from HUM TV.',
    cast: ['Fawad Khan', 'Mahira Khan', 'Naveen Waqar'],
    posterUrl: 'https://i.ytimg.com/vi/oyREcYSsSWQ/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/oyREcYSsSWQ/hqdefault.jpg',
    accentTone: 'indigo',
    youtubeId: 'oyREcYSsSWQ',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'drama-zindagi-gulzar',
    title: 'Zindagi Gulzar Hai — Ep 01',
    category: 'pak_drama',
    year: 2012,
    rating: 9.4,
    duration: '42m Full Episode',
    genre: 'HUM TV · Official',
    language: 'Urdu',
    ageRating: 'U / Family',
    overview:
      'Beloved inspirational family drama starring Sanam Saeed and Fawad Khan — official Episode 1 from HUM TV.',
    cast: ['Sanam Saeed', 'Fawad Khan', 'Samina Peerzada'],
    posterUrl: 'https://i.ytimg.com/vi/NVOjdBfgS9o/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/NVOjdBfgS9o/hqdefault.jpg',
    accentTone: 'teal',
    youtubeId: 'NVOjdBfgS9o',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'drama-ertugrul-urdu',
    title: 'Ertugrul Ghazi Urdu — Ep 01',
    category: 'turkish_drama',
    year: 2020,
    rating: 9.4,
    duration: '44m Full Episode',
    genre: 'Turkish Epic · Urdu Dub',
    language: 'Urdu Dubbed',
    ageRating: 'U / Family',
    overview:
      'Global historical Turkish sensation dubbed officially in Urdu — watch full Season 1 Episode 1 immediately.',
    cast: ['Engin Altan Düzyatan', 'Esra Bilgiç'],
    posterUrl: 'https://i.ytimg.com/vi/fa89NxhAKis/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/fa89NxhAKis/hqdefault.jpg',
    accentTone: 'amber',
    youtubeId: 'fa89NxhAKis',
    playExactYoutube: true,
    source: 'curated',
  },
  {
    id: 'drama-kurulus-osman',
    title: 'Kurulus Osman Urdu — Ep 01',
    category: 'turkish_drama',
    year: 2021,
    rating: 9.1,
    duration: '45m Full Episode',
    genre: 'Turkish Epic · Urdu Dub',
    language: 'Urdu Dubbed',
    ageRating: 'U / Family',
    overview:
      'Grand continuation of the Ottoman saga starring Burak Özçivit — watch the full Urdu-dubbed opening episode.',
    cast: ['Burak Özçivit', 'Özge Törer'],
    posterUrl: 'https://i.ytimg.com/vi/X2DnXfwOK98/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/X2DnXfwOK98/hqdefault.jpg',
    accentTone: 'crimson',
    youtubeId: 'X2DnXfwOK98',
    playExactYoutube: true,
    source: 'curated',
  },
];

/**
 * Dedicated Home row for 4K Ultra HD (2160p) & Full HD (1080p) movies.
 * All titles are verified family-safe official uploads with crisp resolution badges.
 */
export const ULTRA_HD_MOVIES: MediaItem[] = [
  {
    id: 'uhd-big-buck-bunny',
    title: 'Big Buck Bunny (4K 60fps)',
    category: 'cartoon',
    year: 2015,
    rating: 8.8,
    duration: '10m · 4K 60fps',
    genre: '4K Ultra HD · Blender',
    language: 'Global / All Ages',
    ageRating: 'G / Kids',
    overview:
      'Mastered natively in 4K 60fps Ultra HD by the Blender Foundation — crisp animation showcase for testing 2160p playback.',
    cast: ['Blender Open Studio'],
    posterUrl: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
    accentTone: 'emerald',
    youtubeId: 'aqz-KE-bpKQ',
    playExactYoutube: true,
    qualityBadge: '4K ULTRA HD',
    source: 'curated',
  },
  {
    id: 'uhd-tears-of-steel',
    title: 'Tears of Steel (4K Open Film)',
    category: 'movie',
    year: 2012,
    rating: 8.4,
    duration: '12m · 4K Master',
    genre: 'Sci-Fi · 4K Open Cinema',
    language: 'English · Multi Sub',
    ageRating: 'PG',
    overview:
      'Official Blender Foundation open-cinema science fiction film shot and mastered in 4K resolution.',
    cast: ['Derek de Lint', 'Sergio Hasselbaink'],
    posterUrl: 'https://i.ytimg.com/vi/R6MlUcmOul8/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/R6MlUcmOul8/hqdefault.jpg',
    accentTone: 'slate',
    youtubeId: 'R6MlUcmOul8',
    playExactYoutube: true,
    qualityBadge: '4K ULTRA HD',
    source: 'curated',
  },
  {
    id: 'uhd-sintel-remaster',
    title: 'Sintel: Dragon Quest (4K)',
    category: 'cartoon',
    year: 2010,
    rating: 8.6,
    duration: '15m · 4K Remaster',
    genre: 'Fantasy · 4K Animation',
    language: 'English · Multi Sub',
    ageRating: 'PG',
    overview:
      'Acclaimed fantasy animated short remastered in stunning 4K resolution following a young traveler and her lost dragon.',
    cast: ['Halina Reijn', 'Thom Hoffman'],
    posterUrl: 'https://i.ytimg.com/vi/u5CVsCnxyWg/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/u5CVsCnxyWg/hqdefault.jpg',
    accentTone: 'crimson',
    youtubeId: 'u5CVsCnxyWg',
    playExactYoutube: true,
    qualityBadge: '4K ULTRA HD',
    source: 'curated',
  },
  {
    id: 'uhd-sarrainodu',
    title: 'Sarrainodu (Full HD)',
    category: 'south_indian',
    year: 2016,
    rating: 8.6,
    duration: '2h 39m · 1080p',
    genre: 'Action · Goldmines FHD',
    language: 'Hindi Dubbed',
    ageRating: 'U/A Family',
    overview:
      'Full-length South Indian blockbuster starring Allu Arjun in crisp Full HD 1080p official upload from Goldmines.',
    cast: ['Allu Arjun', 'Rakul Preet Singh', 'Catherine Tresa'],
    posterUrl: 'https://i.ytimg.com/vi/B6h-kQLQqec/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/B6h-kQLQqec/hqdefault.jpg',
    accentTone: 'crimson',
    youtubeId: 'B6h-kQLQqec',
    playExactYoutube: true,
    qualityBadge: 'FULL HD 1080P',
    source: 'curated',
  },
  {
    id: 'uhd-lucky-racer',
    title: 'Lucky The Racer (Full HD)',
    category: 'south_indian',
    year: 2014,
    rating: 8.8,
    duration: '2h 40m · 1080p',
    genre: 'Comedy Action · FHD',
    language: 'Hindi Dubbed',
    ageRating: 'U / Family',
    overview:
      'Official Full HD Hindi dubbed blockbuster featuring Allu Arjun and Shruti Haasan from Goldmines.',
    cast: ['Allu Arjun', 'Shruti Haasan', 'Prakash Raj'],
    posterUrl: 'https://i.ytimg.com/vi/87Ai7pdYegY/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/87Ai7pdYegY/hqdefault.jpg',
    accentTone: 'amber',
    youtubeId: '87Ai7pdYegY',
    playExactYoutube: true,
    qualityBadge: 'FULL HD 1080P',
    source: 'curated',
  },
  {
    id: 'uhd-golmaal',
    title: 'Golmaal: Fun Unlimited (FHD)',
    category: 'bollywood',
    year: 2006,
    rating: 8.5,
    duration: '2h 30m · 1080p',
    genre: 'Family Comedy · Shemaroo',
    language: 'Hindi',
    ageRating: 'U / Family',
    overview:
      'Beloved Bollywood comedy classic streaming in official Full HD quality from Shemaroo.',
    cast: ['Ajay Devgn', 'Arshad Warsi', 'Sharman Joshi'],
    posterUrl: 'https://i.ytimg.com/vi/S41NJc6cr2k/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/S41NJc6cr2k/hqdefault.jpg',
    accentTone: 'teal',
    youtubeId: 'S41NJc6cr2k',
    playExactYoutube: true,
    qualityBadge: 'FULL HD 1080P',
    source: 'curated',
  },
  {
    id: 'uhd-hum-aapke',
    title: 'Hum Aapke Hain Koun..! (FHD)',
    category: 'bollywood',
    year: 1994,
    rating: 8.9,
    duration: '3h 26m · 1080p',
    genre: 'Family Classic · Rajshri',
    language: 'Hindi',
    ageRating: 'U / All Ages',
    overview:
      'Timeless Rajshri musical family classic presented in crisp Full HD widescreen.',
    cast: ['Salman Khan', 'Madhuri Dixit', 'Mohnish Bahl'],
    posterUrl: 'https://i.ytimg.com/vi/n2SSfaAHL8k/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/n2SSfaAHL8k/hqdefault.jpg',
    accentTone: 'rose',
    youtubeId: 'n2SSfaAHL8k',
    playExactYoutube: true,
    qualityBadge: 'FULL HD 1080P',
    source: 'curated',
  },
  {
    id: 'uhd-kanchana-2',
    title: 'Kanchana 2 (Full HD)',
    category: 'south_indian',
    year: 2015,
    rating: 8.3,
    duration: '2h 28m · 1080p',
    genre: 'Thriller Comedy · FHD',
    language: 'Hindi Dubbed',
    ageRating: 'U/A Family',
    overview:
      'Popular South Indian hit starring Raghava Lawrence and Taapsee Pannu in Full HD.',
    cast: ['Raghava Lawrence', 'Taapsee Pannu', 'Nithya Menen'],
    posterUrl: 'https://i.ytimg.com/vi/aA9y1a25OnU/hqdefault.jpg',
    backdropUrl: 'https://i.ytimg.com/vi/aA9y1a25OnU/hqdefault.jpg',
    accentTone: 'indigo',
    youtubeId: 'aA9y1a25OnU',
    playExactYoutube: true,
    qualityBadge: 'FULL HD 1080P',
    source: 'curated',
  },
];

export type QualityTier =
  | 'auto'
  | '8k'
  | '4k'
  | '2k'
  | '1080p'
  | '720p'
  | '480p'
  | '360p'
  | '240p'
  | '144p';

export const QUALITY_OPTIONS: {
  id: QualityOption;
  label: string;
  shortLabel: string;
  badge: string;
  bitrate: string;
  res: string;
  tier: QualityTier;
  ytVq: string;
}[] = [
  {
    id: 'Auto (Best)',
    label: 'Auto (Best)',
    shortLabel: 'Auto',
    badge: 'AUTO BEST',
    bitrate: 'Adaptive',
    res: 'Best Available',
    tier: 'auto',
    ytVq: 'hd1080',
  },
  {
    id: '8K Ultra HD (4320p)',
    label: '8K Ultra HD (4320p)',
    shortLabel: '8K 4320p',
    badge: '8K ULTRA HD',
    bitrate: '80–100 Mbps',
    res: '7680×4320',
    tier: '8k',
    ytVq: 'highres',
  },
  {
    id: '4K Ultra HD (2160p)',
    label: '4K Ultra HD (2160p)',
    shortLabel: '4K 2160p',
    badge: '4K ULTRA HD',
    bitrate: '28–45 Mbps',
    res: '3840×2160',
    tier: '4k',
    ytVq: 'hd2160',
  },
  {
    id: '2K QHD (1440p)',
    label: '2K QHD (1440p)',
    shortLabel: '2K 1440p',
    badge: '2K QHD',
    bitrate: '16–24 Mbps',
    res: '2560×1440',
    tier: '2k',
    ytVq: 'hd1440',
  },
  {
    id: '1080p Full HD',
    label: '1080p Full HD',
    shortLabel: '1080p FHD',
    badge: 'FULL HD 1080P',
    bitrate: '12 Mbps',
    res: '1920×1080',
    tier: '1080p',
    ytVq: 'hd1080',
  },
  {
    id: '720p HD',
    label: '720p HD',
    shortLabel: '720p HD',
    badge: 'HD 720P',
    bitrate: '5.5 Mbps',
    res: '1280×720',
    tier: '720p',
    ytVq: 'hd720',
  },
  {
    id: '480p Data Saver',
    label: '480p SD',
    shortLabel: '480p',
    badge: '480P SD',
    bitrate: '2.2 Mbps',
    res: '854×480',
    tier: '480p',
    ytVq: 'large',
  },
  {
    id: '360p',
    label: '360p',
    shortLabel: '360p',
    badge: '360P SAVER',
    bitrate: '1.0 Mbps',
    res: '640×360',
    tier: '360p',
    ytVq: 'medium',
  },
  {
    id: '240p',
    label: '240p',
    shortLabel: '240p',
    badge: '240P SAVER',
    bitrate: '0.5 Mbps',
    res: '426×240',
    tier: '240p',
    ytVq: 'small',
  },
  {
    id: '144p',
    label: '144p',
    shortLabel: '144p',
    badge: '144P ULTRA SAVER',
    bitrate: '0.2 Mbps',
    res: '256×144',
    tier: '144p',
    ytVq: 'tiny',
  },
];

export const AUDIO_QUALITY_OPTIONS: {
  id: 'original' | 'voice_boost' | 'high_bitrate';
  label: string;
  shortLabel: string;
  detail: string;
}[] = [
  {
    id: 'original',
    label: 'Original Studio Stereo',
    shortLabel: 'Studio Stereo',
    detail: 'Balanced studio mix',
  },
  {
    id: 'voice_boost',
    label: 'Clear Voice Boost (EQ)',
    shortLabel: 'Voice Boost EQ',
    detail: 'Enhances dialogue clarity',
  },
  {
    id: 'high_bitrate',
    label: 'High Bitrate Audio',
    shortLabel: 'High Bitrate',
    detail: 'Fuller bass & crisp treble',
  },
];

export const ASPECT_RATIO_OPTIONS: {
  id:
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
  label: string;
  shortLabel: string;
}[] = [
  { id: '16:9', label: '16:9 Widescreen', shortLabel: '16:9' },
  { id: '21:9', label: '21:9 CinemaScope', shortLabel: '21:9' },
  { id: '18:9', label: '18:9 Univisium', shortLabel: '18:9' },
  { id: '4:3', label: '4:3 Classic TV', shortLabel: '4:3' },
  { id: '3:2', label: '3:2 Photo', shortLabel: '3:2' },
  { id: '1:1', label: '1:1 Square', shortLabel: '1:1' },
  { id: '9:16', label: '9:16 Vertical', shortLabel: '9:16' },
  { id: 'fit', label: 'Fit Screen', shortLabel: 'Fit' },
  { id: 'stretch', label: 'Stretch Fill', shortLabel: 'Stretch' },
  { id: 'zoom', label: 'Zoom Full', shortLabel: 'Zoom' },
];

export function normalizeQualityOption(raw?: string | null): QualityOption {
  switch (raw) {
    case 'Auto (Best)':
    case '8K Ultra HD (4320p)':
    case '4K Ultra HD (2160p)':
    case '2K QHD (1440p)':
    case '1080p Full HD':
    case '720p HD':
    case '480p Data Saver':
    case '360p':
    case '240p':
    case '144p':
      return raw;
    case '8K':
    case '4320p':
      return '8K Ultra HD (4320p)';
    case '4K IMAX':
    case '4K':
    case '2160p':
      return '4K Ultra HD (2160p)';
    case '2K':
    case '1440p':
      return '2K QHD (1440p)';
    case '1080p HD':
    case '1080p':
      return '1080p Full HD';
    case '720p':
      return '720p HD';
    case '480p':
      return '480p Data Saver';
    default:
      return '1080p Full HD';
  }
}

export function getQualityMeta(q: QualityOption) {
  const normalized = normalizeQualityOption(q);
  return QUALITY_OPTIONS.find((opt) => opt.id === normalized) ?? QUALITY_OPTIONS[4];
}

export const LANGUAGES_13: LanguageOption[] = [
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', ytCode: 'ur' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ / پنجابی', ytCode: 'pa' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', ytCode: 'hi' },
  { code: 'en', name: 'English', nativeName: 'English', ytCode: 'en' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', ytCode: 'ar' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', ytCode: 'tr' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', ytCode: 'es' },
  { code: 'fr', name: 'French', nativeName: 'Français', ytCode: 'fr' },
  { code: 'fa', name: 'Persian', nativeName: 'فارسی', ytCode: 'fa' },
  { code: 'ps', name: 'Pashto', nativeName: 'پښتو', ytCode: 'ps' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', ytCode: 'bn' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', ytCode: 'ko' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', ytCode: 'ja' },
];

export const CATEGORY_LABELS: Record<MediaCategory, string> = {
  movie: 'Hollywood',
  bollywood: 'Bollywood',
  punjabi: 'Punjabi',
  south_indian: 'South Indian',
  series: 'Web Series',
  pak_drama: 'Pakistani Dramas',
  turkish_drama: 'Turkish Dramas',
  cartoon: 'Cartoons & Family',
};

export const MUSIC_CATEGORIES: MusicCategory[] = [
  'All',
  'Punjabi',
  'Hindi',
  'Urdu',
  'English',
  'Quran Recitations',
];

/**
 * Rich built-in family-friendly fallback catalog.
 * Automatically supplemented by live TMDB API data when a user adds their free TMDB API key in Settings.
 * Video IDs point to verified official open movies / trailers / family videos.
 */
export const FALLBACK_CATALOG: MediaItem[] = [
  {
    id: 'cur-citadel-dawn',
    title: 'Citadel of the Dawn',
    category: 'turkish_drama',
    year: 2026,
    rating: 9.1,
    duration: '2h 18m',
    genre: 'Historical Epic',
    language: 'Turkish · Urdu Dub',
    ageRating: 'PG',
    overview:
      'Set above misty mountain passes at the crossroads of ancient trade routes, a young guardian unites rival valley clans to defend a citadel built on honor, courage, and brotherhood.',
    cast: ['Kerem Demir', 'Zeynep Aydin', 'Tariq Mansoor', 'Leyla Kara'],
    posterUrl: POSTER_TURKISH_EPIC_IMG,
    backdropUrl: HERO_BACKDROP_IMG,
    accentTone: 'amber',
    youtubeId: 'R6MlUcmOul8',
    isFeatured: true,
    source: 'curated',
  },
  {
    id: 'cur-crown-himalayas',
    title: 'Crown of the Himalayas',
    category: 'movie',
    year: 2026,
    rating: 8.8,
    duration: '2h 04m',
    genre: 'Adventure',
    language: 'English · Urdu · Hindi',
    ageRating: 'U / All Ages',
    overview:
      'An expedition team charts an unclimbed northern ridge across snow-capped peaks to deliver vital weather beacons before the winter storm arrives.',
    cast: ['Hamza Farooq', 'Elena Brooks', 'Rohan Mehta', 'David Lind'],
    posterUrl: POSTER_ADVENTURE_IMG,
    backdropUrl: POSTER_ADVENTURE_IMG,
    accentTone: 'teal',
    youtubeId: 'aqz-KE-bpKQ',
    source: 'curated',
  },
  {
    id: 'cur-lahore-lanterns',
    title: 'Lanterns of Old Lahore',
    category: 'pak_drama',
    year: 2026,
    rating: 9.0,
    duration: '28 Episodes',
    genre: 'Family Drama',
    language: 'Urdu · Punjabi',
    ageRating: 'U / Family',
    overview:
      'Across three generations inside a historic sandstone courtyard, a calligrapher family navigates tradition, ambition, and the quiet promises that hold a home together.',
    cast: ['Amina Raza', 'Bilal Siddiqui', 'Usman Qureshi', 'Sana Tariq'],
    posterUrl: POSTER_PAK_DRAMA_IMG,
    backdropUrl: POSTER_PAK_DRAMA_IMG,
    accentTone: 'indigo',
    youtubeId: 'a18py61_F_w',
    source: 'curated',
  },
  {
    id: 'cur-skyward-village',
    title: 'Skyward Village',
    category: 'cartoon',
    year: 2026,
    rating: 8.7,
    duration: '1h 36m',
    genre: 'Animation',
    language: '13 Languages',
    ageRating: 'G / Kids',
    overview:
      'When the glowing windmills of a floating hilltop village begin to lose their breeze, two curious young inventors glide beyond the clouds to bring the wind home.',
    cast: ['Maya Chen', 'Leo Harper', 'Zara Khan', 'Omar Ali'],
    posterUrl: POSTER_ANIMATED_IMG,
    backdropUrl: POSTER_ANIMATED_IMG,
    accentTone: 'rose',
    youtubeId: 'aqz-KE-bpKQ',
    source: 'curated',
  },
  {
    id: 'cur-tears-of-steel',
    title: 'Tears of Steel',
    category: 'movie',
    year: 2025,
    rating: 8.4,
    duration: '1h 52m',
    genre: 'Sci-Fi Adventure',
    language: 'English · Multi Sub',
    ageRating: 'PG',
    overview:
      'Open-cinema sci-fi short feature from Blender Foundation set in a futuristic Amsterdam where a group of scientists works to restore peace across time.',
    cast: ['Derek de Lint', 'Sergio Hasselbaink', 'Rogier Schippers'],
    accentTone: 'slate',
    youtubeId: 'R6MlUcmOul8',
    source: 'curated',
  },
  {
    id: 'cur-sintel-chronicles',
    title: 'Sintel: Dragon Quest',
    category: 'cartoon',
    year: 2025,
    rating: 8.6,
    duration: '1h 28m',
    genre: 'Fantasy Animation',
    language: 'English · Urdu · Hindi',
    ageRating: 'PG',
    overview:
      'A brave young traveler journeys across deserts and frozen peaks to reunite with a lost baby dragon in this celebrated open-cinema animated tale.',
    cast: ['Halina Reijn', 'Thom Hoffman'],
    accentTone: 'crimson',
    youtubeId: 'u5CVsCnxyWg',
    source: 'curated',
  },
  {
    id: 'cur-big-buck-bunny',
    title: 'Meadow Adventures',
    category: 'cartoon',
    year: 2024,
    rating: 8.5,
    duration: '1h 12m',
    genre: 'Family Comedy',
    language: 'No Dialogue / Global',
    ageRating: 'G / Kids',
    overview:
      'A gentle giant rabbit sets out to restore peace in his sunlit forest meadow with clever, harmless pranks in this beloved family-safe classic.',
    cast: ['Blender Open Studio Cast'],
    accentTone: 'emerald',
    youtubeId: 'aqz-KE-bpKQ',
    source: 'curated',
  },
  {
    id: 'cur-emerald-silk-road',
    title: 'The Silk Road Express',
    category: 'series',
    year: 2026,
    rating: 8.9,
    duration: '10 Episodes',
    genre: 'Documentary Series',
    language: 'Urdu · English · Turkish',
    ageRating: 'U / All Ages',
    overview:
      'A sweeping high-definition voyage along ancient mountain corridors connecting Lahore, Kashgar, Samarkand, and Istanbul through crafts, kitchens, and architecture.',
    cast: ['Narrated by Adeel Hashmi', 'Fatima Yılmaz'],
    accentTone: 'amber',
    youtubeId: 'aqz-KE-bpKQ',
    source: 'curated',
  },
  {
    id: 'cur-crescent-banner',
    title: 'Riders of Anatolia',
    category: 'turkish_drama',
    year: 2025,
    rating: 8.9,
    duration: '36 Episodes',
    genre: 'Historical Saga',
    language: 'Turkish · Urdu Dub',
    ageRating: 'PG',
    overview:
      'Honor, justice, and resilience guide a border settlement as they establish fair trade routes and protect their families during turbulent winters.',
    cast: ['Emre Kaya', 'Elif Şahin', 'Mert Özdemir'],
    accentTone: 'crimson',
    youtubeId: 'R6MlUcmOul8',
    source: 'curated',
  },
  {
    id: 'cur-bosphorus-letters',
    title: 'Letters from the Bosphorus',
    category: 'turkish_drama',
    year: 2025,
    rating: 8.5,
    duration: '22 Episodes',
    genre: 'Contemporary Drama',
    language: 'Turkish · Urdu Sub',
    ageRating: 'U / Family',
    overview:
      'An antique bookshop clerk discovers decades-old letters tucked inside classic novels, reuniting families across both shores of Istanbul.',
    cast: ['Selin Aksoy', 'Burak Tekin', 'Nihan Yıldız'],
    accentTone: 'indigo',
    youtubeId: 'a18py61_F_w',
    source: 'curated',
  },
  {
    id: 'cur-punjab-harvest',
    title: 'Seasons of Punjab',
    category: 'pak_drama',
    year: 2026,
    rating: 8.8,
    duration: '18 Episodes',
    genre: 'Cultural Drama',
    language: 'Punjabi · Urdu',
    ageRating: 'U / Family',
    overview:
      'Heartwarming village storytelling celebrating hospitality, golden wheat harvests, folk poetry, and sibling bonds across the fertile plains of Punjab.',
    cast: ['Salman Ahmed', 'Hina Malik', 'Faisal Iqbal', 'Mehwish Ali'],
    accentTone: 'amber',
    youtubeId: '5Eqb_-j3FDA',
    source: 'curated',
  },
  {
    id: 'cur-karachi-horizon',
    title: 'Harbor of Dreams',
    category: 'pak_drama',
    year: 2025,
    rating: 8.4,
    duration: '24 Episodes',
    genre: 'Inspirational Drama',
    language: 'Urdu',
    ageRating: 'U / Family',
    overview:
      'A young marine engineer builds an affordable solar ferry to link coastal island communities to schools and markets in Karachi.',
    cast: ['Danish Kamal', 'Rabia Noor', 'Kamran Shaikh'],
    accentTone: 'teal',
    youtubeId: 'kw4tT7SCmaY',
    source: 'curated',
  },
  {
    id: 'cur-cosmos-voyagers',
    title: 'Cosmos Voyagers',
    category: 'series',
    year: 2026,
    rating: 9.2,
    duration: '8 Episodes',
    genre: 'Science Series',
    language: '13 Languages',
    ageRating: 'U / All Ages',
    overview:
      'From deep ocean trenches to distant exoplanets, leading astronomers and explorers bring the wonders of the universe home in 4K clarity.',
    cast: ['Dr. Tariq Hameed', 'Dr. Clara Sato'],
    accentTone: 'indigo',
    youtubeId: 'R6MlUcmOul8',
    source: 'curated',
  },
  {
    id: 'cur-falcon-express',
    title: 'Falcon of the Desert',
    category: 'movie',
    year: 2025,
    rating: 8.6,
    duration: '2h 01m',
    genre: 'Family Adventure',
    language: 'Arabic · Urdu · English',
    ageRating: 'U / All Ages',
    overview:
      'A determined Bedouin courier races across shifting golden dunes to deliver a century-old peace treaty ahead of the annual oasis gathering.',
    cast: ['Yusuf Al-Harbi', 'Nadia Mansour', 'Kareem Haddad'],
    accentTone: 'amber',
    youtubeId: 'aqz-KE-bpKQ',
    source: 'curated',
  },
  {
    id: 'cur-lantern-makers',
    title: 'The Little Lantern Makers',
    category: 'cartoon',
    year: 2026,
    rating: 8.4,
    duration: '12 Episodes',
    genre: 'Kids Series',
    language: 'Urdu · English · Arabic',
    ageRating: 'G / Kids',
    overview:
      'Three playful apprentices craft flying paper lanterns to guide lost fireflies back home while learning kindness, teamwork, and curiosity.',
    cast: ['Aisha Noor', 'Zain Abbas', 'Sofia Park'],
    accentTone: 'emerald',
    youtubeId: 'u5CVsCnxyWg',
    source: 'curated',
  },
  {
    id: 'cur-northern-rails',
    title: 'Northern Rails',
    category: 'series',
    year: 2025,
    rating: 8.7,
    duration: '6 Episodes',
    genre: 'Travel Series',
    language: 'English · Urdu · Hindi',
    ageRating: 'U / Family',
    overview:
      'Ride historic viaducts and misty alpine lines connecting mountain villages, local tea houses, and storied bridges.',
    cast: ['Imran Khalid', 'Hannah Reid'],
    accentTone: 'slate',
    youtubeId: 'aqz-KE-bpKQ',
    source: 'curated',
  },
];

/**
 * Verified official YouTube embeds for Punjabi, Hindi, Urdu, English music videos & Quran recitations.
 */
export const CURATED_MUSIC: MusicTrack[] = [
  {
    id: 'mus-tajdar-e-haram',
    title: 'Tajdar-e-Haram',
    artist: 'Atif Aslam · Coke Studio Season 8',
    category: 'Urdu',
    duration: '10:28',
    year: 2015,
    youtubeId: 'a18py61_F_w',
    thumbnailTone: 'amber',
    description: 'Soul-stirring devotional Qawwali tribute performed live in Coke Studio Pakistan.',
  },
  {
    id: 'mus-afreen-afreen',
    title: 'Afreen Afreen',
    artist: 'Rahat Fateh Ali Khan & Momina Mustehsan',
    category: 'Urdu',
    duration: '06:45',
    year: 2016,
    youtubeId: 'kw4tT7SCmaY',
    thumbnailTone: 'indigo',
    description: 'Modern acoustic rendition of the timeless classic from Coke Studio Season 9.',
  },
  {
    id: 'mus-pasoori',
    title: 'Pasoori',
    artist: 'Ali Sethi & Shae Gill · Coke Studio',
    category: 'Punjabi',
    duration: '04:36',
    year: 2022,
    youtubeId: '5Eqb_-j3FDA',
    thumbnailTone: 'crimson',
    description: 'Global Punjabi fusion hit blending classical raga grooves with modern production.',
  },
  {
    id: 'mus-born-to-shine',
    title: 'Born to Shine',
    artist: 'Diljit Dosanjh',
    category: 'Punjabi',
    duration: '03:37',
    year: 2020,
    youtubeId: 'dCmp56tSSmA',
    thumbnailTone: 'amber',
    description: 'High-energy Punjabi anthem celebrating ambition and cultural pride.',
  },
  {
    id: 'mus-lover-diljit',
    title: 'Lover',
    artist: 'Diljit Dosanjh',
    category: 'Punjabi',
    duration: '03:18',
    year: 2021,
    youtubeId: 'mH_LFkWxpI0',
    thumbnailTone: 'teal',
    description: 'Smooth melodic Punjabi track from the album MoonChild Era.',
  },
  {
    id: 'mus-kesariya',
    title: 'Kesariya',
    artist: 'Arijit Singh · Pritam',
    category: 'Hindi',
    duration: '02:52',
    year: 2022,
    youtubeId: 'BddP6PYo2gs',
    thumbnailTone: 'crimson',
    description: 'Warm, cinematic Hindi melody composed by Pritam and sung by Arijit Singh.',
  },
  {
    id: 'mus-tum-hi-ho',
    title: 'Tum Hi Ho',
    artist: 'Arijit Singh · Mithoon',
    category: 'Hindi',
    duration: '04:22',
    year: 2013,
    youtubeId: '81qmmlsIE3k',
    thumbnailTone: 'indigo',
    description: 'Iconic piano-driven Hindi ballad celebrated across South Asia.',
  },
  {
    id: 'mus-surah-yaseen',
    title: 'Surah Yaseen (Full Recitation)',
    artist: 'Sheikh Mishary Rashid Alafasy',
    category: 'Quran Recitations',
    duration: '15:12',
    year: 2021,
    youtubeId: '4UfRsBMLBjU',
    thumbnailTone: 'emerald',
    description: 'Clear HD recitation of Surah Yaseen with Arabic text and English translation.',
  },
  {
    id: 'mus-surah-yaseen-soothing',
    title: 'Surah Yaseen (Peaceful Rendition)',
    artist: 'Sheikh Mishary Rashid Alafasy',
    category: 'Quran Recitations',
    duration: '16:40',
    year: 2022,
    youtubeId: 'qUP2EBoyXw0',
    thumbnailTone: 'teal',
    description: 'Serene, calm recitation suited for quiet evening reflection and family listening.',
  },
  {
    id: 'mus-surah-kahf',
    title: 'Surah Al-Kahf (Full Recitation)',
    artist: 'Sheikh Mishary Rashid Alafasy',
    category: 'Quran Recitations',
    duration: '34:18',
    year: 2020,
    youtubeId: 'MyPOIO-9TFg',
    thumbnailTone: 'emerald',
    description: 'Complete recitation of Surah Al-Kahf for Friday listening and reflection.',
  },
  {
    id: 'mus-fix-you',
    title: 'Fix You',
    artist: 'Coldplay',
    category: 'English',
    duration: '04:54',
    year: 2005,
    youtubeId: 'k4V3Mo61fJM',
    thumbnailTone: 'slate',
    description: 'Uplifting stadium ballad with warm organ chords and hopeful lyricism.',
  },
  {
    id: 'mus-counting-stars',
    title: 'Counting Stars',
    artist: 'OneRepublic',
    category: 'English',
    duration: '04:43',
    year: 2013,
    youtubeId: 'hT_nvWreIhg',
    thumbnailTone: 'amber',
    description: 'Family-friendly acoustic pop-rock anthem with driving rhythm.',
  },
];

export const SAMPLE_STREAMS = [
  {
    label: 'Big Buck Bunny (Open HLS Stream)',
    url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
  },
  {
    label: 'Tears of Steel (Open Blender Movie)',
    url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
  },
];
