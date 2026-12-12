import { useState, type FormEvent } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Mail, RefreshCw, Trash2 } from 'lucide-react';
import {
  GAME_GENRES,
  type CollectionFilter,
  type Game,
  type GameGenre,
  type SortOption,
} from '../types/game';
import { subscribeToNewsletter } from '../lib/catalogService';
import { HeroSpotlight } from './HeroSpotlight';
import { GameCard } from './GameCard';

interface HomeViewProps {
  games: Game[];
  loading: boolean;
  loadingLive: boolean;
  loadingMoreLive: boolean;
  hasMoreLive: boolean;
  lastSyncedAt: string | null;
  collection: CollectionFilter;
  selectedGenre: GameGenre | 'All';
  sortBy: SortOption;
  searchQuery: string;
  currentPage: number;
  recentlyViewed: Game[];
  onRefreshFeed: () => void;
  onLoadMoreLive: () => void;
  onChangeCollection: (col: CollectionFilter) => void;
  onChangeGenre: (genre: GameGenre | 'All') => void;
  onChangeSort: (sort: SortOption) => void;
  onChangePage: (page: number) => void;
  onOpenGame: (game: Game, openTrailer?: boolean) => void;
  onClearRecentlyViewed: () => void;
}

function getEffectiveReleaseMs(game: Game): number {
  if (typeof game.releaseTimestamp === 'number' && Number.isFinite(game.releaseTimestamp)) {
    return game.releaseTimestamp;
  }
  const parsed = game.releaseDate ? Date.parse(game.releaseDate) : NaN;
  if (!Number.isNaN(parsed)) {
    return parsed;
  }
  const year = game.releaseYear || 2020;
  return Date.UTC(year, game.isLatest ? 11 : 0, 1);
}

const ITEMS_PER_PAGE = 12;

const COLLECTION_TABS: { id: CollectionFilter; label: string }[] = [
  { id: 'all', label: 'All Games' },
  { id: 'featured', label: 'Featured' },
  { id: 'top', label: 'Top Rated' },
  { id: 'latest', label: 'Latest' },
  { id: 'popular', label: 'Most Popular' },
  { id: 'updated', label: 'Recently Updated' },
  { id: 'trending', label: 'Trending' },
  { id: 'recommended', label: 'Recommended' },
];

export function HomeView({
  games,
  loading,
  loadingLive,
  loadingMoreLive,
  hasMoreLive,
  lastSyncedAt,
  collection,
  selectedGenre,
  sortBy,
  searchQuery,
  currentPage,
  recentlyViewed,
  onRefreshFeed,
  onLoadMoreLive,
  onChangeCollection,
  onChangeGenre,
  onChangeSort,
  onChangePage,
  onOpenGame,
  onClearRecentlyViewed,
}: HomeViewProps) {
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [newsletterMsg, setNewsletterMsg] = useState('');

  const featuredGames = [...games]
    .filter((g) => g.isFeatured || g.isLatest)
    .sort((a, b) => {
      const aScore = (a.isLatest ? 1 : 0) * 1e14 + getEffectiveReleaseMs(a);
      const bScore = (b.isLatest ? 1 : 0) * 1e14 + getEffectiveReleaseMs(b);
      return bScore - aScore;
    });
  const heroGames = featuredGames.length > 0 ? featuredGames : games.slice(0, 4);

  const filteredGames = games
    .filter((game) => {
      if (selectedGenre !== 'All' && !searchQuery.trim()) {
        const matchesPrimary = game.genre === selectedGenre;
        const matchesList = game.genresList?.includes(selectedGenre);
        const matchesTag = game.tags.some(
          (t) => t.toLowerCase() === selectedGenre.toLowerCase()
        );
        if (!matchesPrimary && !matchesList && !matchesTag) {
          return false;
        }
      }
      if (!searchQuery.trim()) {
        if (collection === 'featured' && !game.isFeatured) return false;
        if (collection === 'top' && game.rating < 8.4) return false;
        if (collection === 'latest' && !game.isLatest) return false;
        if (collection === 'popular' && !game.isPopular) return false;
        if (collection === 'updated' && !game.isRecentlyUpdated) return false;
        if (collection === 'trending' && !game.isTrending) return false;
        if (collection === 'recommended' && !game.isRecommended) return false;
      }

      if (searchQuery.trim().length > 0) {
        const q = searchQuery.trim().toLowerCase();
        return (
          game.title.toLowerCase().includes(q) ||
          game.genre.toLowerCase().includes(q) ||
          game.developer.toLowerCase().includes(q) ||
          game.shortDescription.toLowerCase().includes(q) ||
          game.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'newest') {
        const timeDiff = getEffectiveReleaseMs(b) - getEffectiveReleaseMs(a);
        if (timeDiff !== 0) return timeDiff;
        const latestDiff = (b.isLatest ? 1 : 0) - (a.isLatest ? 1 : 0);
        if (latestDiff !== 0) return latestDiff;
        return b.popularityScore - a.popularityScore;
      }
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'releaseYear') return b.releaseYear - a.releaseYear || b.rating - a.rating;
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return b.popularityScore - a.popularityScore;
    });

  const totalPages = Math.max(1, Math.ceil(filteredGames.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedGames = filteredGames.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const trendingList = games.filter((g) => g.isTrending).slice(0, 4);
  const updatedList = games.filter((g) => g.isRecentlyUpdated).slice(0, 4);
  const recommendedList = games.filter((g) => g.isRecommended).slice(0, 4);

  const handleNewsletterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setNewsletterStatus('submitting');
    setNewsletterMsg('');
    try {
      await subscribeToNewsletter(newsletterEmail);
      setNewsletterStatus('success');
      setNewsletterMsg('Subscribed! Weekly PC game updates and patch alerts are enabled.');
      setNewsletterEmail('');
    } catch (err) {
      setNewsletterStatus('error');
      setNewsletterMsg(err instanceof Error ? err.message : 'Subscription failed.');
    }
  };

  // Pagination page window for unlimited catalogs (up to 7 visible page buttons)
  const pageNumbers: number[] = [];
  const startPage = Math.max(1, safePage - 2);
  const endPage = Math.min(totalPages, safePage + 2);
  for (let p = startPage; p <= endPage; p++) {
    pageNumbers.push(p);
  }

  return (
    <div className="bg-[#0B0C10]">
      {/* Section 1: Featured Hero Spotlight */}
      <HeroSpotlight featuredGames={heroGames} onOpenGame={onOpenGame} />

      {/* Non-sticky All-Genres Quick Navigation Bar */}
      <div className="border-b border-zinc-800/70 bg-[#0E1015]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-2 overflow-x-auto">
          <span className="text-xs font-medium text-zinc-500 whitespace-nowrap shrink-0 mr-2">
            All Genres:
          </span>
          <button
            type="button"
            onClick={() => onChangeGenre('All')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedGenre === 'All'
                ? 'bg-red-600 text-white'
                : 'bg-[#13151B] text-zinc-300 hover:text-white border border-zinc-800'
            }`}
          >
            All PC Games
          </button>
          {GAME_GENRES.map((genre) => (
            <button
              key={genre}
              type="button"
              onClick={() => onChangeGenre(genre)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedGenre === genre
                  ? 'bg-red-600 text-white'
                  : 'bg-[#13151B] text-zinc-300 hover:text-white border border-zinc-800'
              }`}
            >
              {genre}
            </button>
          ))}
        </div>
      </div>

      {/* Section 2: Main Catalog Explorer */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {searchQuery.trim()
                ? `Search Results for "${searchQuery.trim()}"`
                : selectedGenre !== 'All'
                  ? `${selectedGenre} PC Games`
                  : COLLECTION_TABS.find((t) => t.id === collection)?.label || 'PC Game Library'}
            </h2>
            <p className="text-sm text-zinc-400 mt-1 tabular-nums">
              {loadingLive
                ? 'Syncing latest daily PC releases...'
                : `Showing ${filteredGames.length} real PC ${filteredGames.length === 1 ? 'title' : 'titles'} · Auto-updated daily${
                    lastSyncedAt
                      ? ` (${new Date(lastSyncedAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })})`
                      : ''
                  }`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRefreshFeed}
              disabled={loadingLive}
              className="h-10 px-3.5 rounded-lg bg-[#13151B] border border-zinc-800 hover:border-orange-500/70 text-xs font-semibold text-zinc-200 hover:text-white inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-orange-400 ${loadingLive ? 'animate-spin' : ''}`} />
              <span>Refresh Latest</span>
            </button>

            <label htmlFor="catalog-sort" className="text-xs text-zinc-400 inline-flex items-center gap-1.5">
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>Sort by</span>
            </label>
            <select
              id="catalog-sort"
              value={sortBy}
              onChange={(e) => onChangeSort(e.target.value as SortOption)}
              className="h-10 px-3 rounded-lg bg-[#13151B] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-red-500 cursor-pointer"
            >
              <option value="newest">Newest Releases First</option>
              <option value="popularity">Popularity</option>
              <option value="rating">Top Rated</option>
              <option value="releaseYear">Release Date</option>
              <option value="title">Alphabetical</option>
            </select>
          </div>
        </div>

        {/* Collection Filter Segmented Tabs */}
        <div className="flex items-center gap-1.5 p-1.5 rounded-xl bg-[#13151B] border border-zinc-800 overflow-x-auto">
          {COLLECTION_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeCollection(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                collection === tab.id
                  ? 'bg-gradient-to-r from-red-600 to-orange-600 text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Poster Grid */}
        {loading || (loadingLive && filteredGames.length === 0) ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-80 rounded-xl bg-[#13151B] border border-zinc-800 animate-pulse"
              />
            ))}
          </div>
        ) : paginatedGames.length === 0 ? (
          <div className="bg-[#13151B] border border-zinc-800 rounded-xl p-12 text-center space-y-3">
            <h3 className="font-display text-xl font-bold text-white">No games found</h3>
            <p className="text-sm text-zinc-400">
              Try a different search term or reset your genre and collection filters.
            </p>
            <button
              type="button"
              onClick={() => {
                onChangeCollection('all');
                onChangeGenre('All');
              }}
              className="mt-2 h-10 px-5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-semibold cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {paginatedGames.map((game) => (
              <GameCard key={game.id} game={game} onSelect={(g) => onOpenGame(g, false)} />
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <nav
            aria-label="Pagination"
            className="pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/70"
          >
            <p className="text-xs text-zinc-400 tabular-nums">
              Page {safePage} of {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => {
                  onChangePage(safePage - 1);
                  window.scrollTo({ top: 460, behavior: 'smooth' });
                }}
                className="h-10 px-3.5 rounded-lg bg-[#13151B] border border-zinc-800 text-sm text-zinc-200 hover:border-zinc-600 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>
              {pageNumbers.map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => {
                    onChangePage(page);
                    window.scrollTo({ top: 460, behavior: 'smooth' });
                  }}
                  className={`w-10 h-10 rounded-lg text-sm font-mono font-semibold tabular-nums cursor-pointer transition-colors ${
                    safePage === page
                      ? 'bg-red-600 text-white'
                      : 'bg-[#13151B] border border-zinc-800 text-zinc-300 hover:text-white'
                  }`}
                >
                  {page}
                </button>
              ))}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => {
                  onChangePage(safePage + 1);
                  window.scrollTo({ top: 460, behavior: 'smooth' });
                }}
                className="h-10 px-3.5 rounded-lg bg-[#13151B] border border-zinc-800 text-sm text-zinc-200 hover:border-zinc-600 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
              {hasMoreLive && !searchQuery.trim() && (
                <button
                  type="button"
                  disabled={loadingMoreLive}
                  onClick={onLoadMoreLive}
                  className="h-10 px-4 rounded-lg bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-sm font-semibold disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingMoreLive ? 'animate-spin' : ''}`} />
                  <span>{loadingMoreLive ? 'Loading More...' : 'Load More PC Games'}</span>
                </button>
              )}
            </div>
          </nav>
        )}
      </section>

      {/* Section 3: Curated Discovery Shelves */}
      <section className="border-t border-zinc-800/70 bg-[#0E1015]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-3 gap-8">
          {[
            { title: 'Trending Games', items: trendingList, filter: 'trending' as CollectionFilter },
            {
              title: 'Recently Updated',
              items: updatedList,
              filter: 'updated' as CollectionFilter,
            },
            {
              title: 'Recommended Picks',
              items: recommendedList,
              filter: 'recommended' as CollectionFilter,
            },
          ].map((col) => (
            <div key={col.title} className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                <h2 className="font-display text-lg font-bold text-white">{col.title}</h2>
                <button
                  type="button"
                  onClick={() => {
                    onChangeCollection(col.filter);
                    window.scrollTo({ top: 460, behavior: 'smooth' });
                  }}
                  className="text-xs font-medium text-orange-400 hover:text-orange-300 cursor-pointer"
                >
                  View all
                </button>
              </div>
              <div className="divide-y divide-zinc-800/60">
                {col.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenGame(item, false)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left group cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-100 group-hover:text-red-400 transition-colors truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                        {item.genre} · {item.version}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-orange-400 tabular-nums shrink-0">
                      {item.rating.toFixed(1)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Recently Viewed Games */}
      {recentlyViewed.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-5 border-t border-zinc-800/70">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-white">Recently Viewed Games</h2>
            <button
              type="button"
              onClick={onClearRecentlyViewed}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-red-400 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear history</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {recentlyViewed.slice(0, 3).map((game) => (
              <GameCard key={game.id} game={game} onSelect={(g) => onOpenGame(g, false)} />
            ))}
          </div>
        </section>
      )}

      {/* Section 5: Newsletter Subscription */}
      <section className="border-t border-zinc-800/80 bg-[#0E1015]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="bg-[#13151B] border border-zinc-800 rounded-2xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-orange-400 mb-2">
                <Mail className="w-4 h-4" />
                <span>GameVault Dispatch</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-white text-balance">
                Get weekly PC release highlights and official patch notes
              </h2>
              <p className="text-sm text-zinc-400 mt-1.5">
                Zero spam. Curated alerts for top-rated launches, system benchmark updates, and verified build mirrors.
              </p>
            </div>

            <form onSubmit={handleNewsletterSubmit} className="w-full lg:w-auto flex flex-col sm:flex-row gap-3">
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="newsletter-email"
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="player@domain.com"
                className="h-11 px-4 sm:w-72 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
              />
              <button
                type="submit"
                disabled={newsletterStatus === 'submitting'}
                className="h-11 px-6 rounded-lg bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-sm font-semibold transition-all disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {newsletterStatus === 'submitting' ? 'Subscribing...' : 'Subscribe'}
              </button>
            </form>
          </div>
          {newsletterMsg && (
            <p
              className={`mt-3 text-sm ${
                newsletterStatus === 'error' ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {newsletterMsg}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
