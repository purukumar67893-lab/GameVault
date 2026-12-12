import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { STARTER_CATEGORIES, STARTER_GAMES } from '../data/starterGames';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type {
  CategoryRecord,
  CollectionFilter,
  ContactMessageRecord,
  Game,
  GameGenre,
  SubscriberRecord,
} from '../types/game';

export function isSafeHttpOrAssetUrl(url: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  );
}

export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

const LEGACY_FICTIONAL_IDS = new Set([
  'verdant-odyssey',
  'apex-pro-2026',
  'frostline-protocol',
  'skyward-foundry',
]);

export async function fetchGamesCatalog(): Promise<{
  games: Game[];
  source: 'firestore' | 'starter';
}> {
  const path = 'games';
  try {
    const q = query(
      collection(db, path),
      orderBy('popularityScore', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      return { games: STARTER_GAMES, source: 'starter' };
    }
    const games: Game[] = snap.docs
      .map((d) => ({
        ...(d.data() as Omit<Game, 'id'>),
        id: d.id,
      }))
      .filter((g) => !LEGACY_FICTIONAL_IDS.has(g.id) && !LEGACY_FICTIONAL_IDS.has(g.slug));

    if (games.length === 0) {
      return { games: STARTER_GAMES, source: 'starter' };
    }
    return { games, source: 'firestore' };
  } catch (error) {
    console.warn('Firestore catalog read fallback triggered:', error);
    return { games: STARTER_GAMES, source: 'starter' };
  }
}

export async function fetchLiveNewReleases(
  forceRefresh = false
): Promise<{ games: Game[]; syncedAt: string | null }> {
  try {
    const params = new URLSearchParams();
    if (forceRefresh) {
      params.set('refresh', '1');
    }
    const qs = params.toString();
    const res = await fetch(`/api/catalog/new-releases${qs ? `?${qs}` : ''}`);
    if (!res.ok) return { games: [], syncedAt: null };
    const data = (await res.json()) as { games?: Game[]; syncedAt?: string };
    return {
      games: Array.isArray(data.games) ? data.games : [],
      syncedAt: data.syncedAt || null,
    };
  } catch {
    return { games: [], syncedAt: null };
  }
}

export async function fetchLiveCatalogBrowse(
  collectionFilter: CollectionFilter,
  genre: GameGenre | 'All',
  forceRefresh = false,
  page = 1
): Promise<{ games: Game[]; syncedAt: string | null; hasMore: boolean }> {
  try {
    const params = new URLSearchParams({
      collection: collectionFilter,
      genre,
      page: String(page),
    });
    if (forceRefresh) {
      params.set('refresh', '1');
    }
    const res = await fetch(`/api/catalog/browse?${params.toString()}`);
    if (!res.ok) return { games: [], syncedAt: null, hasMore: false };
    const data = (await res.json()) as { games?: Game[]; syncedAt?: string; hasMore?: boolean };
    return {
      games: Array.isArray(data.games) ? data.games : [],
      syncedAt: data.syncedAt || null,
      hasMore: Boolean(data.hasMore),
    };
  } catch {
    return { games: [], syncedAt: null, hasMore: false };
  }
}

export async function searchLiveCatalog(term: string): Promise<Game[]> {
  const trimmed = term.trim();
  if (trimmed.length < 2) return [];
  try {
    const res = await fetch(
      `/api/catalog/search?q=${encodeURIComponent(trimmed)}`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { games?: Game[] };
    return Array.isArray(data.games) ? data.games : [];
  } catch {
    return [];
  }
}

export async function fetchLiveGameDetails(appid: number): Promise<Game | null> {
  try {
    const res = await fetch(`/api/catalog/game/${appid}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { game?: Game };
    return data.game || null;
  } catch {
    return null;
  }
}

export async function fetchCategoriesCatalog(): Promise<CategoryRecord[]> {
  const path = 'categories';
  try {
    const q = query(collection(db, path), orderBy('sortOrder', 'asc'), limit(30));
    const snap = await getDocs(q);
    if (snap.empty) {
      return STARTER_CATEGORIES;
    }
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<CategoryRecord, 'id'>),
      id: d.id,
    }));
  } catch {
    return STARTER_CATEGORIES;
  }
}

export async function checkIsUserAdmin(uid: string, email?: string | null): Promise<boolean> {
  if (!uid) return false;
  if (email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
    return true;
  }
  try {
    const adminDoc = await getDoc(doc(db, 'admins', uid));
    return adminDoc.exists();
  } catch {
    return false;
  }
}

export async function seedStarterCatalogToFirestore(uid: string): Promise<number> {
  const metaPath = 'meta';
  try {
    const sentinelRef = doc(db, metaPath, 'catalog_seed');
    const existingSeed = await getDoc(sentinelRef);
    if (existingSeed.exists()) {
      return 0;
    }

    const batch = writeBatch(db);
    for (const game of STARTER_GAMES.slice(0, 10)) {
      const ref = doc(db, 'games', game.id);
      const {
        id: _ignoreId,
        steamAppId: _ignoreAppId,
        genresList: _ignoreGenresList,
        trailerVideoUrl: _ignoreTrailerVideo,
        isLiveApi: _ignoreLiveApi,
        createdAt: _ca,
        updatedAt: _ua,
        ...payload
      } = game;
      batch.set(ref, {
        ...payload,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const cat of STARTER_CATEGORIES) {
      const ref = doc(db, 'categories', cat.id);
      const { id: _ignoreCatId, updatedAt: _ua, ...catPayload } = cat;
      batch.set(ref, {
        ...catPayload,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(sentinelRef, {
      seededBy: uid,
      seededCount: Math.min(10, STARTER_GAMES.length),
      seededAt: serverTimestamp(),
    });

    await batch.commit();
    return Math.min(10, STARTER_GAMES.length);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'games/batch-seed');
  }
}

export interface GameInputPayload {
  id?: string;
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  genre: Game['genre'];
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
  platforms: string[];
  officialDownloadUrl: string;
  authorizedMirrors: Game['authorizedMirrors'];
  sysReqMin: Game['sysReqMin'];
  sysReqRec: Game['sysReqRec'];
  installInstructions: string;
  checksumSha256: string;
  isFeatured: boolean;
  isLatest: boolean;
  isPopular: boolean;
  isTrending: boolean;
  isRecentlyUpdated: boolean;
  isRecommended: boolean;
}

export async function saveGameToFirestore(
  input: GameInputPayload,
  uid: string,
  isNew: boolean
): Promise<string> {
  const safeSlug = sanitizeSlug(input.slug || input.title);
  if (safeSlug.length < 2) {
    throw new Error('Slug must contain at least 2 alphanumeric characters.');
  }
  if (!isSafeHttpOrAssetUrl(input.officialDownloadUrl)) {
    throw new Error('Official download URL must begin with https://, http://, or /.');
  }
  if (input.coverImage && !isSafeHttpOrAssetUrl(input.coverImage)) {
    throw new Error('Cover image URL must begin with https://, http://, or /.');
  }

  const docId = isNew ? safeSlug : input.id || safeSlug;
  const gameRef = doc(db, 'games', docId);

  const sanitizedMirrors = input.authorizedMirrors
    .filter((m) => m.label.trim() && isSafeHttpOrAssetUrl(m.url))
    .slice(0, 6)
    .map((m) => ({
      label: m.label.trim().slice(0, 80),
      url: m.url.trim().slice(0, 600),
      region: (m.region || 'Global CDN').trim().slice(0, 60),
      version: (m.version || input.version).trim().slice(0, 40),
    }));

  const sanitizedScreenshots = input.screenshots
    .filter((u) => isSafeHttpOrAssetUrl(u))
    .slice(0, 8)
    .map((u) => u.trim().slice(0, 600));

  const cleanPayload = {
    slug: safeSlug,
    title: input.title.trim().slice(0, 140),
    shortDescription: input.shortDescription.trim().slice(0, 320),
    description: input.description.trim().slice(0, 5000),
    genre: input.genre,
    tags: input.tags
      .map((t) => t.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 8),
    releaseYear: Math.min(2035, Math.max(1990, Math.round(Number(input.releaseYear) || 2026))),
    releaseDate: input.releaseDate.trim().slice(0, 40) || '2026',
    developer: input.developer.trim().slice(0, 120),
    publisher: input.publisher.trim().slice(0, 120),
    rating: Math.min(10, Math.max(0, Number(input.rating) || 8.5)),
    popularityScore: Math.min(1000000, Math.max(0, Math.round(Number(input.popularityScore) || 5000))),
    fileSize: input.fileSize.trim().slice(0, 40),
    version: input.version.trim().slice(0, 40),
    updateNotes: input.updateNotes.trim().slice(0, 1200),
    coverImage: input.coverImage.trim().slice(0, 600),
    artTheme: (input.artTheme || safeSlug).trim().slice(0, 60),
    screenshots: sanitizedScreenshots,
    trailerUrl: input.trailerUrl.trim().slice(0, 500),
    platforms:
      input.platforms.length > 0
        ? input.platforms.map((p) => p.trim().slice(0, 50)).slice(0, 6)
        : ['Windows 11', 'Windows 10'],
    officialDownloadUrl: input.officialDownloadUrl.trim().slice(0, 500),
    authorizedMirrors: sanitizedMirrors,
    sysReqMin: {
      os: input.sysReqMin.os.trim().slice(0, 120),
      cpu: input.sysReqMin.cpu.trim().slice(0, 160),
      ram: input.sysReqMin.ram.trim().slice(0, 80),
      gpu: input.sysReqMin.gpu.trim().slice(0, 160),
      storage: input.sysReqMin.storage.trim().slice(0, 80),
    },
    sysReqRec: {
      os: input.sysReqRec.os.trim().slice(0, 120),
      cpu: input.sysReqRec.cpu.trim().slice(0, 160),
      ram: input.sysReqRec.ram.trim().slice(0, 80),
      gpu: input.sysReqRec.gpu.trim().slice(0, 160),
      storage: input.sysReqRec.storage.trim().slice(0, 80),
    },
    installInstructions: input.installInstructions.trim().slice(0, 2000),
    checksumSha256: input.checksumSha256.trim().slice(0, 128),
    isFeatured: Boolean(input.isFeatured),
    isLatest: Boolean(input.isLatest),
    isPopular: Boolean(input.isPopular),
    isTrending: Boolean(input.isTrending),
    isRecentlyUpdated: Boolean(input.isRecentlyUpdated),
    isRecommended: Boolean(input.isRecommended),
  };

  try {
    if (isNew) {
      await setDoc(gameRef, {
        ...cleanPayload,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingSnap = await getDoc(gameRef);
      if (!existingSnap.exists()) {
        await setDoc(gameRef, {
          ...cleanPayload,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(gameRef, {
          ...cleanPayload,
          updatedAt: serverTimestamp(),
        });
      }
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `games/${docId}`);
  }
}

export async function toggleGameFlagsInFirestore(
  gameId: string,
  flags: Partial<
    Pick<
      Game,
      | 'isFeatured'
      | 'isLatest'
      | 'isPopular'
      | 'isTrending'
      | 'isRecentlyUpdated'
      | 'isRecommended'
    >
  >
): Promise<void> {
  const path = `games/${gameId}`;
  try {
    await updateDoc(doc(db, 'games', gameId), {
      ...flags,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGameFromFirestore(gameId: string): Promise<void> {
  const path = `games/${gameId}`;
  try {
    await deleteDoc(doc(db, 'games', gameId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCategoryToFirestore(category: {
  id?: string;
  name: string;
  description: string;
  sortOrder: number;
}): Promise<void> {
  const slug = sanitizeSlug(category.id || category.name);
  const path = `categories/${slug}`;
  try {
    await setDoc(doc(db, 'categories', slug), {
      name: category.name.trim().slice(0, 60),
      slug,
      description: category.description.trim().slice(0, 300),
      sortOrder: Math.max(0, Math.min(100, Math.round(category.sortOrder))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategoryFromFirestore(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function subscribeToNewsletter(email: string): Promise<void> {
  const trimmed = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed)) {
    throw new Error('Please enter a valid email address.');
  }
  const id = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `subscribers/${id}`;
  try {
    await setDoc(doc(db, 'subscribers', id), {
      email: trimmed.slice(0, 180),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitContactInquiry(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<void> {
  const name = payload.name.trim();
  const email = payload.email.trim().toLowerCase();
  const subject = payload.subject.trim();
  const message = payload.message.trim();

  if (name.length < 2) throw new Error('Name must be at least 2 characters.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Valid email is required.');
  if (subject.length < 2) throw new Error('Subject must be at least 2 characters.');
  if (message.length < 10) throw new Error('Message must be at least 10 characters.');

  const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `contactMessages/${id}`;
  try {
    await setDoc(doc(db, 'contactMessages', id), {
      name: name.slice(0, 100),
      email: email.slice(0, 180),
      subject: subject.slice(0, 160),
      message: message.slice(0, 3000),
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAdminInbox(): Promise<{
  subscribers: SubscriberRecord[];
  messages: ContactMessageRecord[];
}> {
  try {
    const [subSnap, msgSnap] = await Promise.all([
      getDocs(query(collection(db, 'subscribers'), orderBy('createdAt', 'desc'), limit(50))),
      getDocs(query(collection(db, 'contactMessages'), orderBy('createdAt', 'desc'), limit(50))),
    ]);
    return {
      subscribers: subSnap.docs.map((d) => ({
        ...(d.data() as Omit<SubscriberRecord, 'id'>),
        id: d.id,
      })),
      messages: msgSnap.docs.map((d) => ({
        ...(d.data() as Omit<ContactMessageRecord, 'id'>),
        id: d.id,
      })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'subscribers|contactMessages');
  }
}

export async function markContactMessageReviewed(messageId: string): Promise<void> {
  const path = `contactMessages/${messageId}`;
  try {
    await updateDoc(doc(db, 'contactMessages', messageId), {
      status: 'reviewed',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteContactMessage(messageId: string): Promise<void> {
  const path = `contactMessages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'contactMessages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteSubscriber(subscriberId: string): Promise<void> {
  const path = `subscribers/${subscriberId}`;
  try {
    await deleteDoc(doc(db, 'subscribers', subscriberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadAdminImage(file: File): Promise<string> {
  const validTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    throw new Error('Please upload a PNG, JPEG, or WebP image.');
  }
  if (file.size > 2.5 * 1024 * 1024) {
    throw new Error('Image must be smaller than 2.5 MB.');
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must sign in as an administrator to upload images.');
  }
  const token = await user.getIdToken();

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const response = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ filename: file.name, dataUrl }),
  });

  const result = (await response.json()) as { url?: string; error?: string };
  if (!response.ok || !result.url) {
    throw new Error(result.error || 'Image upload failed.');
  }
  return result.url;
}
