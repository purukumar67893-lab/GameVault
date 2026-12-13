import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const PORT = 3000;
const ROOT_DIR = process.cwd();
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'uploads');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const BOOTSTRAP_ADMIN_EMAIL = 'purusinha6567890@gmail.com';

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      return parsed.projectId;
    }
    return null;
  } catch {
    return null;
  }
}

const projectId = loadFirebaseProjectId();
const adminApp = projectId
  ? getApps().length > 0
    ? getApp()
    : initializeApp({ projectId })
  : null;

// In-memory TTL cache for Steam / SteamSpy API responses
interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}
const apiCache = new Map<string, CacheEntry<unknown>>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function getCached<T>(key: string): T | null {
  const entry = apiCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    apiCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T): void {
  apiCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data });
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&reg;/g, '')
    .replace(/&trade;/g, '');
}

function stripHtmlToText(html: string): string {
  if (!html) return '';
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n+/g, '\n\n')
      .trim()
  );
}

function parseSteamRequirements(html: string): {
  os: string;
  cpu: string;
  ram: string;
  gpu: string;
  storage: string;
} {
  const text = stripHtmlToText(html);
  const extract = (patterns: RegExp[], fallback: string): string => {
    for (const pattern of patterns) {
      const match = pattern.exec(text);
      if (match && match[1]) {
        return match[1].trim().replace(/\s+/g, ' ').slice(0, 150);
      }
    }
    return fallback;
  };

  return {
    os: extract([/OS\s*\*?:\s*([^\n]+)/i, /Operating System\s*:\s*([^\n]+)/i], 'Windows 10 / 11 64-bit'),
    cpu: extract([/Processor\s*:\s*([^\n]+)/i, /CPU\s*:\s*([^\n]+)/i], 'Intel Core i5 / AMD Ryzen 5'),
    ram: extract([/Memory\s*:\s*([^\n]+)/i, /RAM\s*:\s*([^\n]+)/i], '16 GB RAM'),
    gpu: extract([/Graphics\s*:\s*([^\n]+)/i, /Video Card\s*:\s*([^\n]+)/i], 'NVIDIA GTX 1660 / AMD RX 580'),
    storage: extract([/Storage\s*:\s*([^\n]+)/i, /Hard Drive\s*:\s*([^\n]+)/i, /Disk Space\s*:\s*([^\n]+)/i], '60 GB available space'),
  };
}

function extractStorageSize(storageLine: string): string {
  const match = /(\d+(?:\.\d+)?)\s*(GB|MB|TB)/i.exec(storageLine);
  if (match) {
    return `${match[1]} ${match[2].toUpperCase()}`;
  }
  return 'PC Digital';
}

function buildSteamPosterUrl(appid: number): string {
  return `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`;
}

function buildOfficialMirrors(appid: number, title: string) {
  const encoded = encodeURIComponent(title);
  return [
    {
      label: 'STEAM OFFICIAL',
      url: `https://store.steampowered.com/app/${appid}/`,
      region: 'Official Storefront',
      version: 'Latest Build',
    },
    {
      label: 'EPIC GAMES STORE',
      url: `https://store.epicgames.com/en-US/browse?q=${encoded}`,
      region: 'Official Storefront',
      version: 'Latest Build',
    },
    {
      label: 'GOG GALAXY',
      url: `https://www.gog.com/en/games?query=${encoded}`,
      region: 'DRM-Free Official',
      version: 'Latest Build',
    },
    {
      label: 'XBOX PC STORE',
      url: `https://www.xbox.com/en-US/Search/Results?q=${encoded}`,
      region: 'Official Windows PC',
      version: 'Latest Build',
    },
  ];
}

const VALID_GENRES = [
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
] as const;

type GenreName = (typeof VALID_GENRES)[number];

const STEAMSPY_TAG_GENRES = new Set(['Horror', 'Open World', 'Shooter', 'Survival', 'Multiplayer']);

const STEAM_GENRE_TAG_IDS: Record<GenreName, number> = {
  Action: 19,
  Adventure: 21,
  Horror: 1667,
  'Open World': 1695,
  Racing: 699,
  RPG: 122,
  Shooter: 1774,
  Simulation: 599,
  Sports: 701,
  Strategy: 9,
  Survival: 1662,
  Indie: 492,
  Multiplayer: 3859,
  'Free to Play': 113,
};

const WORLD_TOP_PC_GAMES: Array<{
  appid: number;
  name: string;
  genre: GenreName;
  genresList?: GenreName[];
  featured?: boolean;
  trending?: boolean;
  updated?: boolean;
}> = [
  { appid: 12210, name: 'Grand Theft Auto IV: The Complete Edition', genre: 'Open World', genresList: ['Open World', 'Action', 'Adventure'], featured: true, trending: true },
  { appid: 271590, name: 'Grand Theft Auto V', genre: 'Open World', genresList: ['Open World', 'Action', 'Multiplayer'], featured: true, trending: true, updated: true },
  { appid: 1174180, name: 'Red Dead Redemption 2', genre: 'Open World', genresList: ['Open World', 'Action', 'Adventure'], featured: true, trending: true },
  { appid: 1091500, name: 'Cyberpunk 2077', genre: 'RPG', genresList: ['RPG', 'Open World', 'Action'], featured: true, trending: true, updated: true },
  { appid: 1245620, name: 'ELDEN RING', genre: 'RPG', genresList: ['RPG', 'Action', 'Open World'], featured: true, trending: true, updated: true },
  { appid: 2358720, name: 'Black Myth: Wukong', genre: 'Action', genresList: ['Action', 'RPG', 'Adventure'], featured: true, trending: true, updated: true },
  { appid: 1593500, name: 'God of War', genre: 'Action', genresList: ['Action', 'Adventure'], featured: true, trending: true },
  { appid: 2322010, name: 'God of War Ragnarök', genre: 'Action', genresList: ['Action', 'Adventure'], trending: true, updated: true },
  { appid: 1817070, name: "Marvel's Spider-Man Remastered", genre: 'Open World', genresList: ['Open World', 'Action', 'Adventure'], trending: true },
  { appid: 1817190, name: "Marvel's Spider-Man: Miles Morales", genre: 'Open World', genresList: ['Open World', 'Action'] },
  { appid: 292030, name: 'The Witcher 3: Wild Hunt', genre: 'RPG', genresList: ['RPG', 'Open World', 'Adventure'], trending: true },
  { appid: 814380, name: 'Sekiro: Shadows Die Twice', genre: 'Action', genresList: ['Action', 'Adventure'], trending: true },
  { appid: 374320, name: 'DARK SOULS III', genre: 'RPG', genresList: ['RPG', 'Action'] },
  { appid: 990080, name: 'Hogwarts Legacy', genre: 'Open World', genresList: ['Open World', 'RPG', 'Adventure'], trending: true },
  { appid: 2215430, name: 'Ghost of Tsushima DIRECTOR’S CUT', genre: 'Open World', genresList: ['Open World', 'Action', 'Adventure'], trending: true, updated: true },
  { appid: 1888930, name: 'The Last of Us Part I', genre: 'Adventure', genresList: ['Adventure', 'Action', 'Survival'] },
  { appid: 1659420, name: 'UNCHARTED: Legacy of Thieves Collection', genre: 'Adventure', genresList: ['Adventure', 'Action'] },
  { appid: 1151640, name: 'Horizon Zero Dawn Complete Edition', genre: 'Open World', genresList: ['Open World', 'RPG', 'Action'] },
  { appid: 2420110, name: 'Horizon Forbidden West Complete Edition', genre: 'Open World', genresList: ['Open World', 'RPG', 'Adventure'], updated: true },
  { appid: 1259420, name: 'Days Gone', genre: 'Survival', genresList: ['Survival', 'Open World', 'Action'] },
  { appid: 534380, name: 'Dying Light 2 Stay Human: Reloaded Edition', genre: 'Horror', genresList: ['Horror', 'Survival', 'Open World'], updated: true },
  { appid: 1222140, name: 'Detroit: Become Human', genre: 'Adventure', genresList: ['Adventure'] },
  { appid: 2124490, name: 'SILENT HILL 2', genre: 'Horror', genresList: ['Horror', 'Adventure'], trending: true },
  { appid: 2050650, name: 'Resident Evil 4', genre: 'Horror', genresList: ['Horror', 'Action', 'Shooter'], trending: true },
  { appid: 1196590, name: 'Resident Evil Village', genre: 'Horror', genresList: ['Horror', 'Action'] },
  { appid: 418370, name: 'Resident Evil 7 Biohazard', genre: 'Horror', genresList: ['Horror', 'Survival'] },
  { appid: 739630, name: 'Phasmophobia', genre: 'Horror', genresList: ['Horror', 'Multiplayer'], updated: true },
  { appid: 1623730, name: 'Palworld', genre: 'Survival', genresList: ['Survival', 'Open World', 'Multiplayer'], trending: true, updated: true },
  { appid: 1086940, name: "Baldur's Gate 3", genre: 'RPG', genresList: ['RPG', 'Strategy', 'Adventure'], trending: true, updated: true },
  { appid: 1551360, name: 'Forza Horizon 5', genre: 'Racing', genresList: ['Racing', 'Open World', 'Simulation'], trending: true, updated: true },
  { appid: 1293830, name: 'Forza Horizon 4', genre: 'Racing', genresList: ['Racing', 'Open World'] },
  { appid: 284160, name: 'BeamNG.drive', genre: 'Racing', genresList: ['Racing', 'Simulation'], updated: true },
  { appid: 227300, name: 'Euro Truck Simulator 2', genre: 'Simulation', genresList: ['Simulation', 'Open World'], updated: true },
  { appid: 1778820, name: 'TEKKEN 8', genre: 'Action', genresList: ['Action', 'Multiplayer'] },
  { appid: 1364780, name: 'Street Fighter 6', genre: 'Action', genresList: ['Action', 'Multiplayer'] },
  { appid: 264710, name: 'Subnautica', genre: 'Survival', genresList: ['Survival', 'Open World', 'Adventure'] },
  { appid: 1326470, name: 'Sons Of The Forest', genre: 'Survival', genresList: ['Survival', 'Horror', 'Multiplayer'], updated: true },
  { appid: 367520, name: 'Hollow Knight', genre: 'Indie', genresList: ['Indie', 'Action', 'Adventure'] },
  { appid: 892970, name: 'Valheim', genre: 'Survival', genresList: ['Survival', 'Open World', 'Multiplayer'] },
  { appid: 252490, name: 'Rust', genre: 'Survival', genresList: ['Survival', 'Multiplayer', 'Open World'], updated: true },
  { appid: 730, name: 'Counter-Strike 2', genre: 'Shooter', genresList: ['Shooter', 'Multiplayer', 'Free to Play'], trending: true, updated: true },
  { appid: 550, name: 'Left 4 Dead 2', genre: 'Shooter', genresList: ['Shooter', 'Horror', 'Multiplayer'] },
  { appid: 782330, name: 'DOOM Eternal', genre: 'Shooter', genresList: ['Shooter', 'Action'] },
  { appid: 413150, name: 'Stardew Valley', genre: 'Indie', genresList: ['Indie', 'Simulation', 'RPG'] },
  { appid: 105600, name: 'Terraria', genre: 'Indie', genresList: ['Indie', 'Survival', 'Adventure'] },
  { appid: 2246340, name: 'Monster Hunter Wilds', genre: 'Action', genresList: ['Action', 'RPG', 'Multiplayer'], trending: true, updated: true },
  { appid: 1771300, name: 'Kingdom Come: Deliverance II', genre: 'RPG', genresList: ['RPG', 'Open World', 'Adventure'], trending: true, updated: true },
  { appid: 1627720, name: 'Lies of P', genre: 'Action', genresList: ['Action', 'RPG'] },
  { appid: 307690, name: 'Sleeping Dogs: Definitive Edition', genre: 'Open World', genresList: ['Open World', 'Action'] },
  { appid: 1030840, name: 'Mafia: Definitive Edition', genre: 'Action', genresList: ['Action', 'Open World', 'Adventure'] },
  { appid: 208650, name: 'Batman: Arkham Knight', genre: 'Action', genresList: ['Action', 'Open World', 'Adventure'] },
  { appid: 2669320, name: 'EA SPORTS FC 25', genre: 'Sports', genresList: ['Sports', 'Simulation', 'Multiplayer'], trending: true },
  { appid: 289070, name: "Sid Meier's Civilization VI", genre: 'Strategy', genresList: ['Strategy', 'Simulation'] },
];

function slugifyTitle(title: string, appid: number): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return clean ? `${clean}-${appid}` : `game-${appid}`;
}

async function fetchJsonSafe<T>(url: string, timeoutMs = 8000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'GameVaultPortal/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface SteamSpyEntry {
  appid: number;
  name: string;
  developer?: string;
  publisher?: string;
  positive?: number;
  negative?: number;
  ccu?: number;
  price?: string;
}

interface SteamFeaturedItem {
  id: number;
  name: string;
  header_image?: string;
  large_capsule_image?: string;
  windows_available?: boolean;
  mac_available?: boolean;
  linux_available?: boolean;
  discount_percent?: number;
  final_price?: number;
}

function normalizeSteamSpyGame(
  entry: SteamSpyEntry,
  genreHint: GenreName,
  flags: {
    isFeatured?: boolean;
  isLatest?: boolean;
  isPopular?: boolean;
  isTrending?: boolean;
  isRecentlyUpdated?: boolean;
  isRecommended?: boolean;
  releaseYear?: number;
  releaseDate?: string;
  releaseTimestamp?: number;
  coverImage?: string;
}) {
  const pos = Number(entry.positive || 0);
  const neg = Number(entry.negative || 0);
  const total = pos + neg;
  const ratio = total > 0 ? pos / total : 0.88;
  const rating = Number((6.4 + ratio * 3.4).toFixed(1));
  const ccu = Number(entry.ccu || 0);
  const popularityScore = Math.min(999999, Math.max(1000, ccu + Math.round(total / 20)));
  const slug = slugifyTitle(entry.name || `PC Game ${entry.appid}`, entry.appid);
  const currentYear = new Date().getFullYear();

  return {
    id: `steam-${entry.appid}`,
    steamAppId: entry.appid as number | undefined,
    slug,
    title: entry.name || `App ${entry.appid}`,
    shortDescription: `Explore ${entry.name} by ${entry.developer || 'Official PC Studio'} — verified PC release details, hardware specs, and official storefront access.`,
    description: `${entry.name} developed by ${entry.developer || 'Official Studio'} and published by ${entry.publisher || 'Official Publisher'}. View full PC system requirements, official screenshots, trailer, and authorized distribution mirrors.`,
    genre: genreHint,
    genresList: [genreHint],
    tags: [genreHint, entry.price === '0' ? 'Free to Play' : 'PC Official', 'Steam Verified'],
    releaseYear: flags.releaseYear || (flags.isLatest ? currentYear : 2025),
    releaseDate: flags.releaseDate || (flags.isLatest ? 'New Release' : 'PC Release'),
    releaseTimestamp: flags.releaseTimestamp || (flags.isLatest ? Date.now() - 3600_000 : 1700000000000),
    developer: entry.developer || 'PC Studio',
    publisher: entry.publisher || entry.developer || 'Official Publisher',
    rating: Math.min(9.9, Math.max(7.2, rating)),
    popularityScore,
    fileSize: 'View Specs',
    version: flags.isLatest ? 'New Release | Full Version' : 'Full Version',
    updateNotes: 'Live official storefront build with automatic daily sync.',
    coverImage: flags.coverImage || buildSteamPosterUrl(entry.appid),
    artTheme: 'steam-live',
    screenshots: [flags.coverImage || buildSteamPosterUrl(entry.appid)],
    trailerUrl: '',
    platforms: ['Windows PC'],
    officialDownloadUrl: `https://store.steampowered.com/app/${entry.appid}/`,
    authorizedMirrors: buildOfficialMirrors(entry.appid, entry.name),
    sysReqMin: {
      os: 'Windows 10 64-bit',
      cpu: 'Intel Core i5 / AMD Ryzen 5',
      ram: '16 GB RAM',
      gpu: 'NVIDIA GTX 1660 / AMD RX 580',
      storage: 'Check Game Info',
    },
    sysReqRec: {
      os: 'Windows 11 64-bit',
      cpu: 'Intel Core i7 / AMD Ryzen 7',
      ram: '16 GB RAM',
      gpu: 'NVIDIA RTX 3060 / AMD RX 6700 XT',
      storage: 'SSD Recommended',
    },
    installInstructions:
      '1. Click DOWNLOAD HERE on any official storefront below.\n2. Sign in to your Steam, Epic Games, GOG, or Xbox PC client.\n3. Verify free SSD space and start the encrypted official installation.',
    checksumSha256: '',
    isFeatured: Boolean(flags.isFeatured),
    isLatest: Boolean(flags.isLatest),
    isPopular: Boolean(flags.isPopular),
    isTrending: Boolean(flags.isTrending),
    isRecentlyUpdated: Boolean(flags.isRecentlyUpdated),
    isRecommended: Boolean(flags.isRecommended),
    isLiveApi: true,
    createdBy: 'steam-api',
  };
}

interface SteamReleasedSearchResponse {
  items?: Array<{
    name?: string;
    logo?: string;
  }>;
}

interface SteamBrowseStoreItem {
  appid?: number;
  success?: number;
  name?: string;
  is_free?: boolean;
  basic_info?: {
    short_description?: string;
    developers?: Array<{ name?: string }>;
    publishers?: Array<{ name?: string }>;
  };
  release?: {
    steam_release_date?: number;
  };
  reviews?: {
    summary_filtered?: {
      review_count?: number;
      percent_positive?: number;
    };
  };
  assets?: {
    asset_url_format?: string;
    header?: string;
    main_capsule?: string;
    small_capsule?: string;
  };
  screenshots?: {
    all_ages_screenshots?: Array<{ filename?: string }>;
  };
  platforms?: {
    windows?: boolean;
    mac?: boolean;
    linux?: boolean;
  };
}

function buildBrowseAssetUrl(format: string | undefined, filename: string | undefined): string {
  if (!format || !filename) return '';
  const resolved = format.replace('${FILENAME}', filename);
  return `https://shared.akamai.steamstatic.com/store_item_assets/${resolved}`;
}

async function fetchSteamStoreBrowseMap(
  appids: number[]
): Promise<Map<number, SteamBrowseStoreItem>> {
  const uniqueIds = Array.from(new Set(appids.filter((id) => Number.isFinite(id) && id > 0)));
  const resultMap = new Map<number, SteamBrowseStoreItem>();
  if (uniqueIds.length === 0) return resultMap;

  const chunks: number[][] = [];
  for (let i = 0; i < uniqueIds.length; i += 60) {
    chunks.push(uniqueIds.slice(i, i + 60));
  }

  await Promise.all(
    chunks.map(async (chunk) => {
      const inputJson = JSON.stringify({
        ids: chunk.map((appid) => ({ appid })),
        context: { language: 'english', country_code: 'US' },
        data_request: {
          include_assets: true,
          include_release: true,
          include_basic_info: true,
          include_screenshots: true,
          include_reviews: true,
        },
      });
      const url = `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(inputJson)}`;
      const data = await fetchJsonSafe<{
        response?: { store_items?: SteamBrowseStoreItem[] };
      }>(url, 9000);

      for (const item of data?.response?.store_items || []) {
        if (item.appid && item.success === 1) {
          resultMap.set(item.appid, item);
        }
      }
    })
  );

  return resultMap;
}

function formatReleaseDateFromEpoch(epochSeconds: number | undefined, fallback: string): {
  releaseYear: number;
  releaseDate: string;
  releaseTimestamp: number | undefined;
} {
  if (!epochSeconds || !Number.isFinite(epochSeconds) || epochSeconds <= 0) {
    return { releaseYear: new Date().getFullYear(), releaseDate: fallback, releaseTimestamp: undefined };
  }
  const ms = epochSeconds * 1000;
  const dt = new Date(ms);
  const year = dt.getUTCFullYear();
  const formatted = dt.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return { releaseYear: year, releaseDate: formatted, releaseTimestamp: ms };
}

async function enrichGamesWithSteamStore(
  games: ReturnType<typeof normalizeSteamSpyGame>[]
): Promise<ReturnType<typeof normalizeSteamSpyGame>[]> {
  const appids = games
    .map((g) => g.steamAppId)
    .filter((id): id is number => typeof id === 'number' && id > 0);
  if (appids.length === 0) return games;

  const storeMap = await fetchSteamStoreBrowseMap(appids);
  if (storeMap.size === 0) return games;

  return games.map((game) => {
    if (!game.steamAppId) return game;
    const info = storeMap.get(game.steamAppId);
    if (!info) return game;

    const headerUrl =
      buildBrowseAssetUrl(info.assets?.asset_url_format, info.assets?.header) ||
      buildBrowseAssetUrl(info.assets?.asset_url_format, info.assets?.main_capsule) ||
      buildBrowseAssetUrl(info.assets?.asset_url_format, info.assets?.small_capsule) ||
      game.coverImage;

    const screenshots = (info.screenshots?.all_ages_screenshots || [])
      .map((s) => buildBrowseAssetUrl(info.assets?.asset_url_format, s.filename))
      .filter(Boolean)
      .slice(0, 6);

    const devs = (info.basic_info?.developers || []).map((d) => d.name).filter(Boolean) as string[];
    const pubs = (info.basic_info?.publishers || []).map((p) => p.name).filter(Boolean) as string[];
    const shortDesc = info.basic_info?.short_description
      ? decodeHtmlEntities(info.basic_info.short_description).slice(0, 320)
      : game.shortDescription;

    const pct = info.reviews?.summary_filtered?.percent_positive;
    const reviewCount = info.reviews?.summary_filtered?.review_count || 0;
    const rating =
      pct && pct > 0 && reviewCount >= 5
        ? Number((6.4 + (pct / 100) * 3.4).toFixed(1))
        : game.rating;

    const rel = formatReleaseDateFromEpoch(info.release?.steam_release_date, game.releaseDate);
    const platforms = [
      info.platforms?.windows !== false ? 'Windows PC' : '',
      info.platforms?.mac ? 'macOS' : '',
      info.platforms?.linux ? 'SteamOS / Linux' : '',
    ].filter(Boolean);

    return {
      ...game,
      title: info.name || game.title,
      coverImage: headerUrl,
      screenshots: screenshots.length > 0 ? screenshots : [headerUrl],
      shortDescription: shortDesc,
      description: shortDesc ? `${shortDesc}\n\n${game.description}` : game.description,
      developer: devs.length > 0 ? devs.join(', ') : game.developer,
      publisher: pubs.length > 0 ? pubs.join(', ') : devs.length > 0 ? devs.join(', ') : game.publisher,
      rating,
      releaseYear: info.release?.steam_release_date ? rel.releaseYear : game.releaseYear,
      releaseDate: game.isLatest && (!info.release?.steam_release_date || Date.now() - (rel.releaseTimestamp || 0) < 14 * 86400_000)
        ? 'New Release Today'
        : rel.releaseDate,
      releaseTimestamp: rel.releaseTimestamp || game.releaseTimestamp,
      platforms: platforms.length > 0 ? platforms : game.platforms,
      tags: info.is_free ? Array.from(new Set([...game.tags, 'Free to Play'])) : game.tags,
    };
  });
}

interface FreeToGameEntry {
  id: number;
  title: string;
  thumbnail: string;
  short_description: string;
  game_url: string;
  genre: string;
  platform: string;
  publisher: string;
  developer: string;
  release_date: string;
}

async function fetchDailyNewReleases(): Promise<ReturnType<typeof normalizeSteamSpyGame>[]> {
  const [featuredCat, releasedSearch, freeToGameNewest] = await Promise.all([
    fetchJsonSafe<{
      new_releases?: { items?: SteamFeaturedItem[] };
      coming_soon?: { items?: SteamFeaturedItem[] };
    }>('https://store.steampowered.com/api/featuredcategories?l=english&cc=US'),
    fetchJsonSafe<SteamReleasedSearchResponse>(
      'https://store.steampowered.com/search/results/?query=&start=0&count=35&sort_by=Released_DESC&category1=998&json=1'
    ),
    fetchJsonSafe<FreeToGameEntry[]>(
      'https://www.freetogame.com/api/games?platform=pc&sort-by=release-date'
    ),
  ]);

  const now = Date.now();
  const currentYear = new Date().getFullYear();
  const steamGames: ReturnType<typeof normalizeSteamSpyGame>[] = [];
  const otherGames: ReturnType<typeof normalizeSteamSpyGame>[] = [];
  const seenIds = new Set<number>();

  // 1. Steam Featured New Releases (Top priority new PC launches, preserving hashed header_image)
  (featuredCat?.new_releases?.items || []).forEach((item, idx) => {
    if (!item.id || seenIds.has(item.id)) return;
    seenIds.add(item.id);
    steamGames.push(
      normalizeSteamSpyGame(
        { appid: item.id, name: item.name, positive: 92, negative: 8, ccu: 25000 },
        'Action',
        {
          isLatest: true,
          isRecentlyUpdated: true,
          isTrending: idx < 8,
          isFeatured: idx < 3,
          releaseYear: currentYear,
          releaseDate: 'New Release Today',
          releaseTimestamp: now - idx * 60_000,
          coverImage: item.header_image || item.large_capsule_image || undefined,
        }
      )
    );
  });

  // 2. Steam Live Released_DESC (Brand-new PC games launched today/hours ago)
  (releasedSearch?.items || []).forEach((item, idx) => {
    const appMatch = /\/apps\/(\d+)\//.exec(item.logo || '');
    const appid = appMatch ? Number(appMatch[1]) : 0;
    const title = (item.name || '').trim();
    if (!appid || !title || seenIds.has(appid)) return;
    seenIds.add(appid);
    steamGames.push(
      normalizeSteamSpyGame(
        { appid, name: title, positive: 90, negative: 10, ccu: 12000 },
        'Indie',
        {
          isLatest: true,
          isRecentlyUpdated: true,
          isTrending: idx < 6,
          releaseYear: currentYear,
          releaseDate: 'Released Today',
          releaseTimestamp: now - (20 + idx) * 60_000,
          coverImage: item.logo || undefined,
        }
      )
    );
  });

  // Enrich all Steam new releases with 100% real hashed high-res Steam posters, devs & descriptions
  const enrichedSteam = await enrichGamesWithSteamStore(steamGames);

  // 3. FreeToGame newest PC releases by exact release_date
  (freeToGameNewest || []).slice(0, 12).forEach((ftg, idx) => {
    const parsedYear = Number(ftg.release_date?.slice(0, 4)) || currentYear;
    const parsedTime = Date.parse(ftg.release_date || '') || now - (60 + idx) * 3600_000;
    const slug = slugifyTitle(ftg.title, 900000 + ftg.id);
    const mappedGenre: GenreName = VALID_GENRES.includes(ftg.genre as GenreName)
      ? (ftg.genre as GenreName)
      : 'Free to Play';
    otherGames.push({
      id: `ftg-${ftg.id}`,
      steamAppId: undefined,
      slug,
      title: ftg.title,
      shortDescription: ftg.short_description,
      description: `${ftg.short_description}\n\nPublished by ${ftg.publisher} and developed by ${ftg.developer} for ${ftg.platform}.`,
      genre: mappedGenre,
      genresList: Array.from(new Set<GenreName>([mappedGenre, 'Free to Play'])),
      tags: [ftg.genre, 'Free to Play', 'PC Release'],
      releaseYear: parsedYear,
      releaseDate: ftg.release_date || 'New Release',
      releaseTimestamp: parsedTime,
      developer: ftg.developer || 'Official Studio',
      publisher: ftg.publisher || 'Official Publisher',
      rating: 8.6,
      popularityScore: 18000 - idx * 300,
      fileSize: 'PC Client',
      version: 'Live Official Free Build',
      updateNotes: `Released ${ftg.release_date} — synced via daily PC release feed.`,
      coverImage: ftg.thumbnail,
      artTheme: 'steam-live',
      screenshots: [ftg.thumbnail],
      trailerUrl: '',
      platforms: [ftg.platform || 'Windows PC'],
      officialDownloadUrl: ftg.game_url,
      authorizedMirrors: [
        {
          label: 'OFFICIAL PC LAUNCHER (FREE)',
          url: ftg.game_url,
          region: 'Global Official',
          version: 'Latest',
        },
        {
          label: 'STEAM STORE SEARCH',
          url: `https://store.steampowered.com/search/?term=${encodeURIComponent(ftg.title)}`,
          region: 'Official Storefront',
          version: 'Latest',
        },
      ],
      sysReqMin: {
        os: 'Windows 10 64-bit',
        cpu: 'Intel Core i5 / AMD Ryzen 5',
        ram: '8 GB RAM',
        gpu: 'NVIDIA GTX 1060 / AMD RX 580',
        storage: '40 GB SSD',
      },
      sysReqRec: {
        os: 'Windows 11 64-bit',
        cpu: 'Intel Core i7 / AMD Ryzen 7',
        ram: '16 GB RAM',
        gpu: 'NVIDIA RTX 3060 / AMD RX 6600 XT',
        storage: '40 GB SSD',
      },
      installInstructions:
        '1. Click DOWNLOAD HERE below to open the official PC game distribution page.\n2. Sign in or download the official publisher launcher.',
      checksumSha256: '',
      isFeatured: false,
      isLatest: true,
      isPopular: idx < 5,
      isTrending: idx < 6,
      isRecentlyUpdated: true,
      isRecommended: idx < 4,
      isLiveApi: false,
      createdBy: 'freetogame-api',
    });
  });

  return [...enrichedSteam, ...otherGames];
}

const POPULAR_SLUGS = [
  'grand-theft-auto-v-271590',
  'red-dead-redemption-2-1174180',
  'cyberpunk-2077-1091500',
  'elden-ring-1245620',
  'black-myth-wukong-2358720',
  'forza-horizon-5-1551360',
  'resident-evil-4-2050650',
  'baldurs-gate-3-1086940',
];

function detectImageExtension(buffer: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'png';
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      dotfiles: 'deny',
      index: false,
      maxAge: '7d',
    })
  );

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'GameVault' });
  });

  // Dedicated Daily New Releases Endpoint (Newest PC releases first, refreshed daily & on demand)
  app.get('/api/catalog/new-releases', async (req, res) => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const cacheKey = `new-releases:${todayKey}`;

    if (!forceRefresh) {
      const cached = getCached<{ games: unknown[]; syncedAt: string }>(cacheKey);
      if (cached) {
        res.json({ ...cached, cached: true });
        return;
      }
    }

    try {
      const games = await fetchDailyNewReleases();
      const payload = { games, syncedAt: new Date().toISOString() };
      setCached(cacheKey, payload);
      res.json({ ...payload, cached: false });
    } catch {
      res.json({ games: [], syncedAt: new Date().toISOString(), cached: false });
    }
  });

  // Live Real PC Games Browse API (Daily-keyed cache, Unlimited Paging, Real Posters)
  app.get('/api/catalog/browse', async (req, res) => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const rawGenre = String(req.query.genre || 'All');
    const rawCollection = String(req.query.collection || 'all');
    const pageNum = Math.max(1, Math.min(200, Math.floor(Number(req.query.page) || 1)));
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const cacheKey = `browse:${todayKey}:${rawCollection}:${rawGenre}:p${pageNum}`;

    if (!forceRefresh) {
      const cached = getCached<{ games: unknown[]; syncedAt: string; hasMore: boolean }>(cacheKey);
      if (cached) {
        res.json({ ...cached, cached: true });
        return;
      }
    }

    try {
      const results: ReturnType<typeof normalizeSteamSpyGame>[] = [];
      const seenIds = new Set<string>();

      if (pageNum >= 2) {
        // Unlimited worldwide catalog paging via Steam global tag/topsellers search
        const startOffset = (pageNum - 1) * 45;
        const genreHint: GenreName =
          rawGenre !== 'All' && VALID_GENRES.includes(rawGenre as GenreName)
            ? (rawGenre as GenreName)
            : 'Action';
        const tagId =
          rawGenre !== 'All' && VALID_GENRES.includes(rawGenre as GenreName)
            ? STEAM_GENRE_TAG_IDS[genreHint]
            : null;

        const searchParams = new URLSearchParams({
          start: String(startOffset),
          count: '45',
          category1: '998',
          json: '1',
        });
        if (tagId) {
          searchParams.set('tags', String(tagId));
        } else if (rawCollection === 'latest') {
          searchParams.set('sort_by', 'Released_DESC');
        } else {
          searchParams.set('filter', 'topsellers');
        }

        const steamPage = await fetchJsonSafe<SteamReleasedSearchResponse>(
          `https://store.steampowered.com/search/results/?${searchParams.toString()}`
        );

        const rawPageItems: ReturnType<typeof normalizeSteamSpyGame>[] = [];
        (steamPage?.items || []).forEach((item, idx) => {
          const appMatch = /\/apps\/(\d+)\//.exec(item.logo || '');
          const appid = appMatch ? Number(appMatch[1]) : 0;
          const title = (item.name || '').trim();
          if (!appid || !title || seenIds.has(`steam-${appid}`)) return;
          seenIds.add(`steam-${appid}`);
          rawPageItems.push(
            normalizeSteamSpyGame(
              { appid, name: title, positive: 90, negative: 10, ccu: 10000 - idx * 50 },
              genreHint,
              {
                isPopular: true,
                isTrending: true,
                isRecommended: true,
                isRecentlyUpdated: idx % 2 === 0,
                isLatest: rawCollection === 'latest',
                coverImage: item.logo || undefined,
              }
            )
          );
        });

        const enriched = await enrichGamesWithSteamStore(rawPageItems);
        const payload = {
          games: enriched,
          syncedAt: new Date().toISOString(),
          hasMore: enriched.length >= 15,
        };
        setCached(cacheKey, payload);
        res.json({ ...payload, cached: false });
        return;
      }

      if (rawGenre !== 'All' && VALID_GENRES.includes(rawGenre as GenreName)) {
        const genre = rawGenre as GenreName;
        const tagId = STEAM_GENRE_TAG_IDS[genre];
        const spyEndpoint = STEAMSPY_TAG_GENRES.has(genre)
          ? `https://steamspy.com/api.php?request=tag&tag=${encodeURIComponent(genre)}`
          : `https://steamspy.com/api.php?request=genre&genre=${encodeURIComponent(genre)}`;

        const [dailyNew, steamTagged, spyData] = await Promise.all([
          fetchDailyNewReleases(),
          fetchJsonSafe<SteamReleasedSearchResponse>(
            `https://store.steampowered.com/search/results/?tags=${tagId}&start=0&count=45&category1=998&json=1`
          ),
          fetchJsonSafe<Record<string, SteamSpyEntry>>(spyEndpoint),
        ]);

        for (const item of dailyNew) {
          if (item.genre === genre || item.genresList?.includes(genre)) {
            if (!seenIds.has(item.id)) {
              seenIds.add(item.id);
              results.push(item);
            }
          }
        }

        const genreBatch: ReturnType<typeof normalizeSteamSpyGame>[] = [];
        // Include matching SteamRIP-style top blockbusters in this genre first
        WORLD_TOP_PC_GAMES.forEach((topItem, idx) => {
          const matchesGenre = topItem.genre === genre || topItem.genresList?.includes(genre);
          if (!matchesGenre) return;
          const idKey = `steam-${topItem.appid}`;
          if (seenIds.has(idKey)) return;
          seenIds.add(idKey);
          genreBatch.push({
            ...normalizeSteamSpyGame(
              { appid: topItem.appid, name: topItem.name, positive: 96, negative: 4, ccu: 45000 - idx * 300 },
              genre,
              {
                isFeatured: Boolean(topItem.featured),
                isPopular: true,
                isTrending: Boolean(topItem.trending),
                isRecentlyUpdated: Boolean(topItem.updated),
                isRecommended: true,
              }
            ),
            genresList: topItem.genresList || [genre],
          });
        });

        // Add live Steam Store tag-filtered hits
        (steamTagged?.items || []).forEach((item, idx) => {
          const appMatch = /\/apps\/(\d+)\//.exec(item.logo || '');
          const appid = appMatch ? Number(appMatch[1]) : 0;
          const title = (item.name || '').trim();
          const idKey = `steam-${appid}`;
          if (!appid || !title || seenIds.has(idKey)) return;
          seenIds.add(idKey);
          genreBatch.push(
            normalizeSteamSpyGame(
              { appid, name: title, positive: 92, negative: 8, ccu: 20000 - idx * 200 },
              genre,
              {
                isPopular: true,
                isTrending: idx < 12,
                isRecentlyUpdated: idx % 2 === 0,
                isRecommended: idx < 15,
                coverImage: item.logo || undefined,
              }
            )
          );
        });

        if (spyData) {
          const entries = Object.values(spyData).slice(0, 60);
          entries.forEach((entry, idx) => {
            const idKey = `steam-${entry.appid}`;
            if (!entry.appid || seenIds.has(idKey)) return;
            seenIds.add(idKey);
            genreBatch.push(
              normalizeSteamSpyGame(entry, genre, {
                isFeatured: idx < 4,
                isPopular: idx < 25,
                isTrending: idx < 15,
                isLatest: idx < 10,
                isRecentlyUpdated: idx % 3 === 0,
                isRecommended: idx % 2 === 0,
                releaseTimestamp: 1730000000000 - idx * 86400_000,
              })
            );
          });
        }
        const enrichedGenreBatch = await enrichGamesWithSteamStore(genreBatch);
        results.push(...enrichedGenreBatch);
      } else {
        // Put today's live New Releases at the very top, followed by curated Worldwide Top PC Blockbusters (GTA IV, GTA V, RDR2, etc.) + Steam Topsellers + SteamSpy!
        const [dailyNew, steamTopSellers, featuredCat, spyTop2w, spyForever] = await Promise.all([
          fetchDailyNewReleases(),
          fetchJsonSafe<SteamReleasedSearchResponse>(
            'https://store.steampowered.com/search/results/?filter=topsellers&start=0&count=45&category1=998&json=1'
          ),
          fetchJsonSafe<{
            top_sellers?: { items?: SteamFeaturedItem[] };
          }>('https://store.steampowered.com/api/featuredcategories?l=english&cc=US'),
          fetchJsonSafe<Record<string, SteamSpyEntry>>(
            'https://steamspy.com/api.php?request=top100in2weeks'
          ),
          fetchJsonSafe<Record<string, SteamSpyEntry>>(
            'https://steamspy.com/api.php?request=top100forever'
          ),
        ]);

        for (const item of dailyNew) {
          if (seenIds.has(item.id)) continue;
          seenIds.add(item.id);
          results.push(item);
        }

        const globalBatch: ReturnType<typeof normalizeSteamSpyGame>[] = [];

        // Curated SteamRIP-style Top Games catalog (includes GTA IV 12210 & worldwide top PC hits)
        WORLD_TOP_PC_GAMES.forEach((topItem, idx) => {
          const idKey = `steam-${topItem.appid}`;
          if (seenIds.has(idKey)) return;
          seenIds.add(idKey);
          globalBatch.push({
            ...normalizeSteamSpyGame(
              { appid: topItem.appid, name: topItem.name, positive: 96, negative: 4, ccu: 60000 - idx * 400 },
              topItem.genre,
              {
                isPopular: true,
                isFeatured: Boolean(topItem.featured),
                isTrending: Boolean(topItem.trending),
                isRecentlyUpdated: Boolean(topItem.updated),
                isRecommended: true,
                releaseTimestamp: 1734000000000 - idx * 3600_000,
              }
            ),
            genresList: topItem.genresList || [topItem.genre],
          });
        });

        // Live Steam global top sellers
        (steamTopSellers?.items || []).forEach((item, idx) => {
          const appMatch = /\/apps\/(\d+)\//.exec(item.logo || '');
          const appid = appMatch ? Number(appMatch[1]) : 0;
          const title = (item.name || '').trim();
          const idKey = `steam-${appid}`;
          if (!appid || !title || seenIds.has(idKey)) return;
          seenIds.add(idKey);
          globalBatch.push(
            normalizeSteamSpyGame(
              { appid, name: title, positive: 93, negative: 7, ccu: 40000 - idx * 300 },
              'Action',
              {
                isPopular: true,
                isTrending: idx < 20,
                isRecommended: true,
                coverImage: item.logo || undefined,
              }
            )
          );
        });

        const topSellerIds = new Set<number>(
          (featuredCat?.top_sellers?.items || []).map((i) => i.id)
        );

        for (const item of featuredCat?.top_sellers?.items || []) {
          const idKey = `steam-${item.id}`;
          if (!item.id || seenIds.has(idKey)) continue;
          seenIds.add(idKey);
          globalBatch.push(
            normalizeSteamSpyGame(
              { appid: item.id, name: item.name, positive: 94, negative: 6, ccu: 45000 },
              'Action',
              {
                isPopular: true,
                isFeatured: results.length + globalBatch.length < 6,
                isRecommended: true,
                releaseTimestamp: 1735000000000,
                coverImage: item.header_image || item.large_capsule_image || undefined,
              }
            )
          );
        }

        const mergedSpy = [
          ...Object.values(spyTop2w || {}).slice(0, 45),
          ...Object.values(spyForever || {}).slice(0, 45),
        ];

        mergedSpy.forEach((entry, idx) => {
          const idKey = `steam-${entry.appid}`;
          if (!entry.appid || seenIds.has(idKey)) return;
          seenIds.add(idKey);
          globalBatch.push(
            normalizeSteamSpyGame(entry, 'Action', {
              isPopular: true,
              isTrending: topSellerIds.has(entry.appid) || (entry.ccu || 0) > 20000,
              isRecentlyUpdated: (entry.ccu || 0) > 10000,
              isRecommended: (entry.positive || 0) > (entry.negative || 1) * 5,
              releaseTimestamp: 1720000000000 - idx * 86400_000,
            })
          );
        });

        const enrichedGlobalBatch = await enrichGamesWithSteamStore(globalBatch);
        results.push(...enrichedGlobalBatch);
      }

      const payload = { games: results, syncedAt: new Date().toISOString(), hasMore: true };
      setCached(cacheKey, payload);
      res.json({ ...payload, cached: false });
    } catch {
      res.json({ games: [], syncedAt: new Date().toISOString(), hasMore: false, cached: false });
    }
  });

  // Live Unlimited Global PC Game Search via Steam Store Search + IStoreBrowseService Real Posters
  app.get('/api/catalog/search', async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (q.length < 2) {
      res.json({ games: [] });
      return;
    }

    const cacheKey = `search:${q.toLowerCase()}`;
    const cached = getCached<unknown[]>(cacheKey);
    if (cached) {
      res.json({ games: cached, cached: true });
      return;
    }

    const data = await fetchJsonSafe<{
      items?: Array<{
        id: number;
        name: string;
        type: string;
        tiny_image?: string;
        metascore?: string;
        platforms?: { windows?: boolean; mac?: boolean; linux?: boolean };
        price?: { final?: number; initial?: number };
      }>;
    }>(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(q)}&l=english&cc=US`
    );

    const rawGames = (data?.items || [])
      .filter((item) => item.type === 'app' && item.id)
      .slice(0, 36)
      .map((item, idx) => {
        const meta = Number(item.metascore);
        const rating = !Number.isNaN(meta) && meta > 0 ? Number((meta / 10).toFixed(1)) : 8.6;
        const platforms = [
          item.platforms?.windows !== false ? 'Windows PC' : '',
          item.platforms?.mac ? 'macOS' : '',
          item.platforms?.linux ? 'SteamOS / Linux' : '',
        ].filter(Boolean);

        return {
          ...normalizeSteamSpyGame(
            {
              appid: item.id,
              name: item.name,
              positive: 90,
              negative: 10,
              ccu: 10000 - idx * 200,
              price: item.price?.final === 0 ? '0' : '1999',
            },
            'Action',
            {
              isPopular: idx < 10,
              coverImage: item.tiny_image || undefined,
            }
          ),
          rating,
          platforms: platforms.length > 0 ? platforms : ['Windows PC'],
        };
      });

    const games = await enrichGamesWithSteamStore(rawGames);
    setCached(cacheKey, games);
    res.json({ games, cached: false });
  });

  // Live Full Game Details (Real Screenshots, Real Trailer Videos, Real PC Requirements, Real Size)
  app.get('/api/catalog/game/:appid', async (req, res) => {
    const appid = String(req.params.appid || '').trim();
    if (!/^\d{1,10}$/.test(appid)) {
      res.status(400).json({ error: 'Invalid Steam App ID.' });
      return;
    }

    const cacheKey = `detail:${appid}`;
    const cached = getCached<unknown>(cacheKey);
    if (cached) {
      res.json({ game: cached, cached: true });
      return;
    }

    const raw = await fetchJsonSafe<
      Record<
        string,
        {
          success: boolean;
          data?: {
            steam_appid: number;
            name: string;
            short_description?: string;
            detailed_description?: string;
            about_the_game?: string;
            header_image?: string;
            developers?: string[];
            publishers?: string[];
            genres?: Array<{ id: string; description: string }>;
            categories?: Array<{ id: number; description: string }>;
            release_date?: { date?: string; coming_soon?: boolean };
            metacritic?: { score?: number };
            platforms?: { windows?: boolean; mac?: boolean; linux?: boolean };
            pc_requirements?: { minimum?: string; recommended?: string };
            screenshots?: Array<{ id: number; path_full: string; path_thumbnail: string }>;
            movies?: Array<{
              id: number;
              name: string;
              mp4?: { '480'?: string; max?: string };
              webm?: { '480'?: string; max?: string };
            }>;
            is_free?: boolean;
          };
        }
      >
    >(`https://store.steampowered.com/api/appdetails?appids=${appid}&l=english&cc=US`);

    const entry = raw?.[appid];
    if (!entry?.success || !entry.data) {
      res.status(404).json({ error: 'Game details not found.' });
      return;
    }

    const d = entry.data;
    const sysReqMin = parseSteamRequirements(d.pc_requirements?.minimum || '');
    const sysReqRec = parseSteamRequirements(d.pc_requirements?.recommended || d.pc_requirements?.minimum || '');
    const fileSize = extractStorageSize(sysReqRec.storage || sysReqMin.storage);
    const releaseStr = d.release_date?.date || 'PC Release';
    const yearMatch = /\b(19\d{2}|20\d{2})\b/.exec(releaseStr);
    const releaseYear = yearMatch ? Number(yearMatch[1]) : 2025;

    const genresList = (d.genres || []).map((g) => g.description);
    const matchedGenre =
      (genresList.find((g) => VALID_GENRES.includes(g as GenreName)) as GenreName | undefined) ||
      'Action';

    const firstMovie = d.movies?.[0];
    const trailerVideoUrl =
      firstMovie?.mp4?.max ||
      firstMovie?.mp4?.['480'] ||
      firstMovie?.webm?.max ||
      firstMovie?.webm?.['480'] ||
      '';

    const screenshots = (d.screenshots || [])
      .map((s) => s.path_full)
      .filter(Boolean)
      .slice(0, 8);

    const platforms = [
      d.platforms?.windows !== false ? 'Windows PC' : '',
      d.platforms?.mac ? 'macOS' : '',
      d.platforms?.linux ? 'SteamOS / Linux' : '',
    ].filter(Boolean);

    const detail = {
      id: `steam-${d.steam_appid}`,
      steamAppId: d.steam_appid,
      slug: slugifyTitle(d.name, d.steam_appid),
      title: d.name,
      shortDescription: decodeHtmlEntities(d.short_description || '').slice(0, 320),
      description: stripHtmlToText(d.about_the_game || d.detailed_description || d.short_description || ''),
      genre: matchedGenre,
      genresList: genresList.length > 0 ? genresList : [matchedGenre],
      tags: (d.categories || []).map((c) => c.description).slice(0, 6),
      releaseYear,
      releaseDate: releaseStr,
      developer: (d.developers || ['Official Studio']).join(', '),
      publisher: (d.publishers || d.developers || ['Official Publisher']).join(', '),
      rating: d.metacritic?.score ? Number((d.metacritic.score / 10).toFixed(1)) : 8.9,
      popularityScore: 9000,
      fileSize,
      version: 'Latest Official Build | Full Version',
      updateNotes: 'Automatically maintained via official PC storefront distribution.',
      coverImage: d.header_image || buildSteamPosterUrl(d.steam_appid),
      artTheme: 'steam-live',
      screenshots,
      trailerUrl: '',
      trailerVideoUrl,
      platforms: platforms.length > 0 ? platforms : ['Windows PC'],
      officialDownloadUrl: `https://store.steampowered.com/app/${d.steam_appid}/`,
      authorizedMirrors: buildOfficialMirrors(d.steam_appid, d.name),
      sysReqMin,
      sysReqRec,
      installInstructions:
        '1. Choose an official storefront below and click DOWNLOAD HERE.\n2. Sign in to your Steam, Epic Games, GOG Galaxy, or Xbox PC client.\n3. Verify required disk space and install the official game build.',
      checksumSha256: '',
      isFeatured: true,
      isLatest: releaseYear >= 2025,
      isPopular: true,
      isTrending: true,
      isRecentlyUpdated: true,
      isRecommended: true,
      isLiveApi: true,
      createdBy: 'steam-api',
    };

    setCached(cacheKey, detail);
    res.json({ game: detail, cached: false });
  });

  // Robots.txt for Google indexing
  app.get('/robots.txt', (req, res) => {
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        `Sitemap: ${baseUrl.replace(/\/+$/, '')}/sitemap.xml`,
      ].join('\n')
    );
  });

  // Dynamic XML Sitemap for SEO
  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(
      /\/+$/,
      ''
    );
    const staticPaths = [
      '/',
      '/?view=top',
      '/?view=latest',
      '/?view=popular',
      '/?page=about',
      '/?page=contact',
      '/?page=privacy',
      '/?page=terms',
    ];
    const gamePaths = POPULAR_SLUGS.map((slug) => `/?game=${encodeURIComponent(slug)}`);
    const urls = [...staticPaths, ...gamePaths]
      .map(
        (p) => `  <url>
    <loc>${baseUrl}${p}</loc>
    <changefreq>weekly</changefreq>
    <priority>${p === '/' ? '1.0' : '0.8'}</priority>
  </url>`
      )
      .join('\n');

    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`
    );
  });

  // Authenticated Admin Image Upload
  app.post('/api/upload', async (req, res) => {
    try {
      if (!adminApp) {
        res.status(503).json({ error: 'Authentication service is not configured.' });
        return;
      }

      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing bearer authentication token.' });
        return;
      }

      const token = authHeader.slice('Bearer '.length).trim();
      const decoded = await getAuth(adminApp).verifyIdToken(token);
      if (
        !decoded.email_verified ||
        decoded.email?.toLowerCase() !== BOOTSTRAP_ADMIN_EMAIL
      ) {
        res.status(403).json({ error: 'Verified administrator privileges required.' });
        return;
      }

      const body = req.body as { dataUrl?: unknown; filename?: unknown };
      if (typeof body.dataUrl !== 'string') {
        res.status(400).json({ error: 'Invalid image payload.' });
        return;
      }

      const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(
        body.dataUrl
      );
      if (!match) {
        res.status(400).json({ error: 'Only PNG, JPEG, or WebP images are supported.' });
        return;
      }

      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > 2.5 * 1024 * 1024) {
        res.status(400).json({ error: 'Image size must be under 2.5 MB.' });
        return;
      }

      const ext = detectImageExtension(buffer);
      if (!ext) {
        res.status(400).json({ error: 'Image file signature could not be verified.' });
        return;
      }

      const safeFilename = `${crypto.randomUUID()}.${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, safeFilename);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file destination.' });
        return;
      }

      fs.writeFileSync(targetPath, buffer);
      res.status(201).json({ url: `/uploads/${safeFilename}` });
    } catch {
      res.status(401).json({ error: 'Authentication verification failed.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GameVault server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GameVault server:', err);
  process.exit(1);
});
