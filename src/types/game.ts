export type GameGenre =
  | 'Action'
  | 'Adventure'
  | 'Horror'
  | 'Open World'
  | 'Racing'
  | 'RPG'
  | 'Shooter'
  | 'Simulation'
  | 'Sports'
  | 'Strategy'
  | 'Survival'
  | 'Indie'
  | 'Multiplayer'
  | 'Free to Play';

export const GAME_GENRES: GameGenre[] = [
  'Action',
  'Adventure',
  'Horror',
  'Open World',
  'Racing',
  'RPG',
  'Shooter',
  'Simulation',
  'Sports',
  'Strategy',
  'Survival',
  'Indie',
  'Multiplayer',
  'Free to Play',
];

export interface SystemRequirements {
  os: string;
  cpu: string;
  ram: string;
  gpu: string;
  storage: string;
}

export interface AuthorizedMirror {
  label: string;
  url: string;
  region?: string;
  version?: string;
}

export interface Game {
  id: string;
  steamAppId?: number;
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  genre: GameGenre;
  genresList?: string[];
  tags: string[];
  releaseYear: number;
  releaseDate: string;
  developer: string;
  publisher: string;
  rating: number;
  popularityScore: number;
  fileSize: string;
  version: string;
  updateNotes: string;
  coverImage: string;
  artTheme: string;
  screenshots: string[];
  trailerUrl: string;
  trailerVideoUrl?: string;
  platforms: string[];
  officialDownloadUrl: string;
  authorizedMirrors: AuthorizedMirror[];
  sysReqMin: SystemRequirements;
  sysReqRec: SystemRequirements;
  installInstructions: string;
  checksumSha256: string;
  isFeatured: boolean;
  isLatest: boolean;
  isPopular: boolean;
  isTrending: boolean;
  isRecentlyUpdated: boolean;
  isRecommended: boolean;
  isLiveApi?: boolean;
  releaseTimestamp?: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface SubscriberRecord {
  id: string;
  email: string;
  createdAt?: unknown;
}

export interface ContactMessageRecord {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'reviewed';
  createdAt?: unknown;
}

export type CollectionFilter =
  | 'all'
  | 'featured'
  | 'top'
  | 'latest'
  | 'popular'
  | 'updated'
  | 'trending'
  | 'recommended';

export type SortOption = 'newest' | 'popularity' | 'releaseYear' | 'rating' | 'title';

export type AppPage =
  | 'home'
  | 'game'
  | 'admin'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms';
