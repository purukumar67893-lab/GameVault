import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, Search, Shield, X } from 'lucide-react';
import { GAME_GENRES, type CollectionFilter, type Game, type GameGenre } from '../types/game';
import { searchLiveCatalog } from '../lib/catalogService';

interface HeaderProps {
  games: Game[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  activeNav: string;
  onNavigateHome: (collection?: CollectionFilter, genre?: GameGenre | 'All') => void;
  onOpenGame: (game: Game) => void;
  onOpenAdmin: () => void;
  isAdminSignedIn: boolean;
}

export function Header({
  games,
  searchQuery,
  onSearchChange,
  activeNav,
  onNavigateHome,
  onOpenGame,
  onOpenAdmin,
  isAdminSignedIn,
}: HeaderProps) {
  const [genreMenuOpen, setGenreMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [liveResults, setLiveResults] = useState<Game[]>([]);
  const [searchingLive, setSearchingLive] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const genreMenuRef = useRef<HTMLDivElement>(null);

  const localResults =
    searchQuery.trim().length > 0
      ? games.filter((g) => {
          const q = searchQuery.trim().toLowerCase();
          return (
            g.title.toLowerCase().includes(q) ||
            g.genre.toLowerCase().includes(q) ||
            g.developer.toLowerCase().includes(q) ||
            g.tags.some((t) => t.toLowerCase().includes(q))
          );
        })
      : [];

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setLiveResults([]);
      setSearchingLive(false);
      return;
    }

    let cancelled = false;
    setSearchingLive(true);
    const timer = setTimeout(() => {
      void searchLiveCatalog(trimmed).then((res) => {
        if (!cancelled) {
          setLiveResults(res);
          setSearchingLive(false);
        }
      });
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  // Merge local + live global search results without duplicates
  const combinedResults: Game[] = [];
  const seenIds = new Set<string>();
  for (const item of [...localResults, ...liveResults]) {
    const key = item.steamAppId ? `steam-${item.steamAppId}` : item.id;
    if (seenIds.has(key)) continue;
    seenIds.add(key);
    combinedResults.push(item);
    if (combinedResults.length >= 8) break;
  }

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
      if (
        genreMenuRef.current &&
        !genreMenuRef.current.contains(e.target as Node)
      ) {
        setGenreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-[#0B0C10]/95 backdrop-blur-md border-b border-zinc-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            onSearchChange('');
            onNavigateHome('all', 'All');
            setMobileMenuOpen(false);
          }}
          className="font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-md px-1"
        >
          <span className="inline-block w-2.5 h-6 rounded-sm bg-gradient-to-b from-red-500 to-orange-500" aria-hidden="true" />
          <span>
            Game<span className="text-red-500">Vault</span>
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav
          aria-label="Primary"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-zinc-300"
        >
          <button
            type="button"
            onClick={() => onNavigateHome('all', 'All')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeNav === 'all'
                ? 'text-white border-red-500'
                : 'border-transparent hover:text-white hover:border-zinc-700'
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigateHome('top', 'All')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeNav === 'top'
                ? 'text-white border-red-500'
                : 'border-transparent hover:text-white hover:border-zinc-700'
            }`}
          >
            Top Games
          </button>
          <button
            type="button"
            onClick={() => onNavigateHome('latest', 'All')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeNav === 'latest'
                ? 'text-white border-red-500'
                : 'border-transparent hover:text-white hover:border-zinc-700'
            }`}
          >
            Latest Games
          </button>
          <button
            type="button"
            onClick={() => onNavigateHome('popular', 'All')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeNav === 'popular'
                ? 'text-white border-red-500'
                : 'border-transparent hover:text-white hover:border-zinc-700'
            }`}
          >
            Popular Games
          </button>

          <div className="relative" ref={genreMenuRef}>
            <button
              type="button"
              onClick={() => setGenreMenuOpen((v) => !v)}
              aria-expanded={genreMenuOpen}
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                GAME_GENRES.includes(activeNav as GameGenre)
                  ? 'text-white border-red-500'
                  : 'border-transparent hover:text-white hover:border-zinc-700'
              }`}
            >
              <span>All Genres</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {genreMenuOpen && (
              <div className="absolute left-0 mt-3 w-72 rounded-xl bg-[#13151B] border border-zinc-800 shadow-2xl p-2 grid grid-cols-2 gap-1 z-50">
                {GAME_GENRES.map((genre) => (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => {
                      onNavigateHome('all', genre);
                      setGenreMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800/80 transition-colors cursor-pointer truncate"
                  >
                    {genre}
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: Unlimited Live Global PC Search + Admin Action */}
        <div className="flex items-center gap-3 shrink-0 flex-1 lg:flex-initial justify-end">
          <div className="relative w-full max-w-xs sm:w-64" ref={searchContainerRef}>
            <label htmlFor="global-game-search" className="sr-only">
              Search any PC game worldwide
            </label>
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="global-game-search"
              type="search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search any PC game..."
              className="w-full h-10 pl-9 pr-8 rounded-lg bg-[#13151B] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-red-500 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {searchOpen && searchQuery.trim().length > 0 && (
              <div className="absolute right-0 left-0 sm:left-auto sm:w-96 mt-2 rounded-xl bg-[#13151B] border border-zinc-800 shadow-2xl overflow-hidden z-50 max-h-96 overflow-y-auto">
                {searchingLive && combinedResults.length === 0 ? (
                  <div className="p-4 text-sm text-zinc-400">
                    Searching worldwide PC catalog...
                  </div>
                ) : combinedResults.length === 0 ? (
                  <div className="p-4 text-sm text-zinc-400">
                    No titles matched &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-800/70">
                    {combinedResults.map((game) => (
                      <button
                        key={game.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          onOpenGame(game);
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-zinc-800/70 transition-colors flex items-center gap-3 cursor-pointer"
                      >
                        <img
                          src={game.coverImage}
                          alt={game.title}
                          referrerPolicy="no-referrer"
                          className="w-16 h-9 rounded object-cover bg-zinc-900 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white truncate">
                            {game.title}
                          </p>
                          <p className="text-xs text-zinc-400 mt-0.5 tabular-nums truncate">
                            {game.genre} · {game.platforms[0] || 'PC'}
                          </p>
                        </div>
                        <span className="text-xs font-mono font-semibold text-orange-400 tabular-nums shrink-0">
                          {game.rating.toFixed(1)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="hidden sm:inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>{isAdminSignedIn ? 'Admin Panel' : 'Admin'}</span>
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#13151B] border border-zinc-800 text-zinc-200 hover:text-white cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-zinc-800 bg-[#0F1116] px-4 py-4 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'Home', col: 'all' as CollectionFilter },
              { label: 'Top Games', col: 'top' as CollectionFilter },
              { label: 'Latest Games', col: 'latest' as CollectionFilter },
              { label: 'Popular Games', col: 'popular' as CollectionFilter },
            ].map((item) => (
              <button
                key={item.col}
                type="button"
                onClick={() => {
                  onNavigateHome(item.col, 'All');
                  setMobileMenuOpen(false);
                }}
                className="h-11 px-3 rounded-lg bg-[#13151B] border border-zinc-800 text-sm font-medium text-zinc-200 hover:text-white hover:border-red-500/60 text-left cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-400 mb-2">All Genres</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {GAME_GENRES.map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => {
                    onNavigateHome('all', genre);
                    setMobileMenuOpen(false);
                  }}
                  className="h-10 px-3 rounded-lg bg-[#13151B] border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:border-orange-500/50 text-left cursor-pointer truncate"
                >
                  {genre}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onOpenAdmin();
              setMobileMenuOpen(false);
            }}
            className="w-full h-11 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Shield className="w-4 h-4" />
            <span>{isAdminSignedIn ? 'Open Admin Dashboard' : 'Admin Sign In'}</span>
          </button>
        </div>
      )}
    </header>
  );
}
