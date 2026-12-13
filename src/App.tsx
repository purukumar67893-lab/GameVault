import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './lib/firebase';
import {
  checkIsUserAdmin,
  fetchCategoriesCatalog,
  fetchGamesCatalog,
  fetchLiveCatalogBrowse,
  fetchLiveNewReleases,
  searchLiveCatalog,
} from './lib/catalogService';
import { STARTER_CATEGORIES, STARTER_GAMES } from './data/starterGames';
import type {
  AppPage,
  CategoryRecord,
  CollectionFilter,
  Game,
  GameGenre,
  SortOption,
} from './types/game';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { GameDetailsView } from './components/GameDetailsView';
import { AdminDashboard } from './components/AdminDashboard';
import { InfoPages } from './components/InfoPages';
import { Footer } from './components/Footer';

const RECENTLY_VIEWED_STORAGE_KEY = 'gamevault_recently_viewed_ids';
const DAILY_REFRESH_INTERVAL_MS = 15 * 60 * 1000;

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function App() {
  const [firestoreGames, setFirestoreGames] = useState<Game[]>(STARTER_GAMES);
  const [dailyNewGames, setDailyNewGames] = useState<Game[]>([]);
  const [liveBrowseGames, setLiveBrowseGames] = useState<Game[]>([]);
  const [liveSearchGames, setLiveSearchGames] = useState<Game[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>(STARTER_CATEGORIES);
  const [catalogSource, setCatalogSource] = useState<'firestore' | 'starter'>('starter');
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadingLive, setLoadingLive] = useState(false);
  const [loadingMoreLive, setLoadingMoreLive] = useState(false);
  const [liveBrowsePage, setLiveBrowsePage] = useState(1);
  const [hasMoreLive, setHasMoreLive] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [activeDateKey, setActiveDateKey] = useState<string>(() => getUtcDateKey());
  const activeDateKeyRef = useRef(activeDateKey);
  activeDateKeyRef.current = activeDateKey;

  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  const [page, setPage] = useState<AppPage>('home');
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [openTrailerOnEnter, setOpenTrailerOnEnter] = useState(false);

  const [collection, setCollection] = useState<CollectionFilter>('all');
  const [selectedGenre, setSelectedGenre] = useState<GameGenre | 'All'>('All');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [recentlyViewedGames, setRecentlyViewedGames] = useState<Game[]>(() => {
    try {
      const raw = localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (x): x is Game => Boolean(x && typeof x === 'object' && 'id' in x && 'title' in x)
      );
    } catch {
      return [];
    }
  });

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [catalogRes, catRes] = await Promise.all([
        fetchGamesCatalog(),
        fetchCategoriesCatalog(),
      ]);
      setFirestoreGames(catalogRes.games);
      setCatalogSource(catalogRes.source);
      setCategories(catRes);
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const syncLiveFeed = useCallback(
    async (forceRefresh = false) => {
      setLoadingLive(true);
      try {
        const [newRes, browseRes] = await Promise.all([
          fetchLiveNewReleases(forceRefresh),
          fetchLiveCatalogBrowse(collection, selectedGenre, forceRefresh, 1),
        ]);
        if (newRes.games.length > 0) {
          setDailyNewGames(newRes.games);
        }
        setLiveBrowseGames(browseRes.games);
        setLiveBrowsePage(1);
        setHasMoreLive(browseRes.hasMore);
        setLastSyncedAt(newRes.syncedAt || browseRes.syncedAt || new Date().toISOString());
        setActiveDateKey(getUtcDateKey());
      } finally {
        setLoadingLive(false);
      }
    },
    [collection, selectedGenre]
  );

  const handleLoadMoreLive = useCallback(async () => {
    if (loadingMoreLive || !hasMoreLive) return;
    setLoadingMoreLive(true);
    try {
      const nextPage = liveBrowsePage + 1;
      const moreRes = await fetchLiveCatalogBrowse(collection, selectedGenre, false, nextPage);
      if (moreRes.games.length > 0) {
        setLiveBrowseGames((prev) => [...prev, ...moreRes.games]);
        setLiveBrowsePage(nextPage);
      }
      setHasMoreLive(moreRes.hasMore);
    } finally {
      setLoadingMoreLive(false);
    }
  }, [collection, hasMoreLive, liveBrowsePage, loadingMoreLive, selectedGenre]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Fetch daily new releases + live browse games on mount and whenever collection/genre changes
  useEffect(() => {
    void syncLiveFeed(false);
  }, [syncLiveFeed]);

  // Automatic daily & periodic background refresh (day rollover check on focus + 15-min interval)
  useEffect(() => {
    const handleFocusOrVisibility = () => {
      if (document.visibilityState === 'hidden') return;
      const todayKey = getUtcDateKey();
      if (todayKey !== activeDateKeyRef.current) {
        void loadCatalog();
        void syncLiveFeed(true);
      }
    };

    const intervalId = window.setInterval(() => {
      const todayKey = getUtcDateKey();
      const dayChanged = todayKey !== activeDateKeyRef.current;
      void syncLiveFeed(dayChanged);
      if (dayChanged) {
        void loadCatalog();
      }
    }, DAILY_REFRESH_INTERVAL_MS);

    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
    };
  }, [loadCatalog, syncLiveFeed]);

  // Fetch unlimited live Steam store search results when typing search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setLiveSearchGames([]);
      return;
    }
    let cancelled = false;
    setLoadingLive(true);
    const timer = setTimeout(() => {
      void searchLiveCatalog(trimmed).then((res) => {
        if (!cancelled) {
          setLiveSearchGames(res);
          setLoadingLive(false);
        }
      });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const adminFlag = await checkIsUserAdmin(firebaseUser.uid, firebaseUser.email);
        setIsAdmin(adminFlag);
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Automatically stream next batch of real PC games when user pages near the end (unlimited library)
  useEffect(() => {
    if (searchQuery.trim().length > 0 || loadingLive || loadingMoreLive || !hasMoreLive) {
      return;
    }
    const approxTotalPages = Math.max(1, Math.ceil(liveBrowseGames.length / 12));
    if (liveBrowseGames.length > 0 && currentPage >= Math.max(2, approxTotalPages - 1)) {
      void handleLoadMoreLive();
    }
  }, [
    currentPage,
    handleLoadMoreLive,
    hasMoreLive,
    liveBrowseGames.length,
    loadingLive,
    loadingMoreLive,
    searchQuery,
  ]);

  // Merge Daily New Releases first, followed by Firestore curated games, Live Browse, and Live Search without duplicates
  const allGames = useMemo(() => {
    const map = new Map<string, Game>();
    const firestoreByKey = new Map<string, Game>();

    for (const g of firestoreGames) {
      const key = g.steamAppId ? `steam-${g.steamAppId}` : g.id;
      firestoreByKey.set(key, g);
    }

    for (const g of dailyNewGames) {
      const key = g.steamAppId ? `steam-${g.steamAppId}` : g.id;
      const adminOverride = firestoreByKey.get(key);
      map.set(key, adminOverride || g);
    }

    for (const g of firestoreGames) {
      const key = g.steamAppId ? `steam-${g.steamAppId}` : g.id;
      if (!map.has(key)) {
        map.set(key, g);
      }
    }

    for (const g of liveBrowseGames) {
      const key = g.steamAppId ? `steam-${g.steamAppId}` : g.id;
      if (!map.has(key)) {
        map.set(key, g);
      }
    }

    for (const g of liveSearchGames) {
      const key = g.steamAppId ? `steam-${g.steamAppId}` : g.id;
      if (!map.has(key)) {
        map.set(key, g);
      }
    }

    return Array.from(map.values());
  }, [dailyNewGames, firestoreGames, liveBrowseGames, liveSearchGames]);

  // Sync URL query params (?game=slug, ?view=top, ?page=about, ?q=query)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gameParam = params.get('game');
    const viewParam = params.get('view');
    const pageParam = params.get('page');
    const qParam = params.get('q');

    if (qParam) setSearchQuery(qParam);
    if (viewParam && ['top', 'latest', 'popular', 'featured'].includes(viewParam)) {
      setCollection(viewParam as CollectionFilter);
    }
    if (pageParam && ['about', 'contact', 'privacy', 'terms', 'admin'].includes(pageParam)) {
      setPage(pageParam as AppPage);
    }
    if (gameParam) {
      const match = allGames.find((g) => g.slug === gameParam || g.id === gameParam);
      if (match) {
        setSelectedGame(match);
        setPage('game');
      }
    }
  }, [allGames]);

  const recordRecentlyViewed = (gameObj: Game) => {
    setRecentlyViewedGames((prev) => {
      const next = [gameObj, ...prev.filter((g) => g.id !== gameObj.id)].slice(0, 6);
      try {
        localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  };

  const handleOpenGame = (game: Game, openTrailer = false) => {
    setSelectedGame(game);
    setOpenTrailerOnEnter(openTrailer);
    setPage('game');
    recordRecentlyViewed(game);
    const url = new URL(window.location.href);
    url.searchParams.delete('page');
    url.searchParams.set('game', game.slug);
    window.history.replaceState({}, '', url.toString());
  };

  const handleNavigateHome = (
    nextCollection: CollectionFilter = 'all',
    nextGenre: GameGenre | 'All' = 'All'
  ) => {
    setPage('home');
    setSelectedGame(null);
    setCollection(nextCollection);
    setSelectedGenre(nextGenre);
    setCurrentPage(1);
    const url = new URL(window.location.href);
    url.searchParams.delete('game');
    url.searchParams.delete('page');
    window.history.replaceState({}, '', url.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigatePage = (nextPage: AppPage) => {
    setPage(nextPage);
    setSelectedGame(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('game');
    if (nextPage === 'home') {
      url.searchParams.delete('page');
    } else {
      url.searchParams.set('page', nextPage);
    }
    window.history.replaceState({}, '', url.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const relatedGames = selectedGame
    ? allGames
        .filter((g) => g.id !== selectedGame.id)
        .sort((a, b) => {
          const aSame = a.genre === selectedGame.genre ? 1 : 0;
          const bSame = b.genre === selectedGame.genre ? 1 : 0;
          return bSame - aSame || b.rating - a.rating;
        })
        .slice(0, 3)
    : [];

  const activeNavKey =
    page !== 'home'
      ? page
      : selectedGenre !== 'All'
        ? selectedGenre
        : collection;

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#0B0C10] text-zinc-100">
        <Header
          games={allGames}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            setCurrentPage(1);
            if (page !== 'home' && q.trim().length > 0) {
              setPage('home');
            }
          }}
          activeNav={activeNavKey}
          onNavigateHome={handleNavigateHome}
          onOpenGame={(g) => handleOpenGame(g, false)}
          onOpenAdmin={() => handleNavigatePage('admin')}
          isAdminSignedIn={isAdmin}
        />

        <main className="flex-1">
          {page === 'home' && (
            <HomeView
              games={allGames}
              loading={loadingCatalog}
              loadingLive={loadingLive}
              loadingMoreLive={loadingMoreLive}
              hasMoreLive={hasMoreLive}
              lastSyncedAt={lastSyncedAt}
              collection={collection}
              selectedGenre={selectedGenre}
              sortBy={sortBy}
              searchQuery={searchQuery}
              currentPage={currentPage}
              recentlyViewed={recentlyViewedGames}
              onRefreshFeed={() => {
                void loadCatalog();
                void syncLiveFeed(true);
              }}
              onLoadMoreLive={() => {
                void handleLoadMoreLive();
              }}
              onChangeCollection={(col) => {
                setCollection(col);
                setCurrentPage(1);
              }}
              onChangeGenre={(genre) => {
                setSelectedGenre(genre);
                setCurrentPage(1);
              }}
              onChangeSort={(sort) => {
                setSortBy(sort);
                setCurrentPage(1);
              }}
              onChangePage={setCurrentPage}
              onOpenGame={handleOpenGame}
              onClearRecentlyViewed={() => {
                setRecentlyViewedGames([]);
                try {
                  localStorage.removeItem(RECENTLY_VIEWED_STORAGE_KEY);
                } catch {
                  // Ignore
                }
              }}
            />
          )}

          {page === 'game' && selectedGame && (
            <GameDetailsView
              game={selectedGame}
              relatedGames={relatedGames}
              initialTrailerOpen={openTrailerOnEnter}
              onBack={() => handleNavigateHome(collection, selectedGenre)}
              onSelectGame={(g) => handleOpenGame(g, false)}
            />
          )}

          {page === 'admin' && (
            <AdminDashboard
              user={user}
              isAdmin={isAdmin}
              authReady={authReady}
              games={firestoreGames}
              categories={categories}
              catalogSource={catalogSource}
              onRefreshCatalog={loadCatalog}
              onBack={() => handleNavigateHome('all', 'All')}
            />
          )}

          {(page === 'about' || page === 'contact' || page === 'privacy' || page === 'terms') && (
            <InfoPages page={page} onBack={() => handleNavigateHome('all', 'All')} />
          )}
        </main>

        <Footer
          onNavigateHome={(col) => handleNavigateHome(col || 'all', 'All')}
          onNavigatePage={handleNavigatePage}
        />
      </div>
    </ErrorBoundary>
  );
}
