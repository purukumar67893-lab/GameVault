import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Database,
  Edit3,
  FolderPlus,
  Gamepad2,
  LogIn,
  LogOut,
  Mail,
  Plus,
  Search,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { auth, BOOTSTRAP_ADMIN_EMAIL, googleProvider } from '../lib/firebase';
import {
  deleteCategoryFromFirestore,
  deleteContactMessage,
  deleteGameFromFirestore,
  deleteSubscriber,
  fetchAdminInbox,
  markContactMessageReviewed,
  sanitizeSlug,
  saveCategoryToFirestore,
  saveGameToFirestore,
  seedStarterCatalogToFirestore,
  toggleGameFlagsInFirestore,
  uploadAdminImage,
  type GameInputPayload,
} from '../lib/catalogService';
import {
  GAME_GENRES,
  type AuthorizedMirror,
  type CategoryRecord,
  type ContactMessageRecord,
  type Game,
  type GameGenre,
  type SubscriberRecord,
} from '../types/game';
import { GameCoverArt } from './GameCoverArt';

interface AdminDashboardProps {
  user: User | null;
  isAdmin: boolean;
  authReady: boolean;
  games: Game[];
  categories: CategoryRecord[];
  catalogSource: 'firestore' | 'starter';
  onRefreshCatalog: () => Promise<void>;
  onBack: () => void;
}

type AdminTab = 'games' | 'categories' | 'inbox';

function createEmptyGameForm(): GameInputPayload {
  return {
    slug: '',
    title: '',
    shortDescription: '',
    description: '',
    genre: 'Action',
    tags: ['Singleplayer', 'Controller Support'],
    releaseYear: 2026,
    releaseDate: 'Dec 2026',
    developer: '',
    publisher: '',
    rating: 9.0,
    popularityScore: 7500,
    fileSize: '45.0 GB',
    version: 'v1.0.0',
    updateNotes: 'Initial PC release build.',
    coverImage: '',
    artTheme: 'steam-live',
    screenshots: [],
    trailerUrl: '',
    platforms: ['Windows 11', 'Windows 10'],
    officialDownloadUrl: 'https://store.steampowered.com/',
    authorizedMirrors: [
      {
        label: 'Steam Official Storefront',
        url: 'https://store.steampowered.com/',
        region: 'Global CDN',
        version: 'v1.0.0',
      },
    ],
    sysReqMin: {
      os: 'Windows 10 64-bit',
      cpu: 'AMD Ryzen 5 3600 / Intel Core i5-10400',
      ram: '16 GB RAM',
      gpu: 'NVIDIA RTX 2060 / AMD RX 6600',
      storage: '50 GB SSD',
    },
    sysReqRec: {
      os: 'Windows 11 64-bit',
      cpu: 'AMD Ryzen 7 7700X / Intel Core i7-13700K',
      ram: '32 GB RAM',
      gpu: 'NVIDIA RTX 4070 / AMD RX 7800 XT',
      storage: '50 GB NVMe SSD',
    },
    installInstructions:
      '1. Download from the official storefront link.\n2. Verify required SSD space and install via the official client.',
    checksumSha256: '',
    isFeatured: false,
    isLatest: true,
    isPopular: false,
    isTrending: false,
    isRecentlyUpdated: false,
    isRecommended: false,
  };
}

export function AdminDashboard({
  user,
  isAdmin,
  authReady,
  games,
  categories,
  catalogSource,
  onRefreshCatalog,
  onBack,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('games');
  const [searchFilter, setSearchFilter] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Game Editor State
  const [editingGame, setEditingGame] = useState<GameInputPayload | null>(null);
  const [isNewGame, setIsNewGame] = useState(true);
  const [tagsText, setTagsText] = useState('');
  const [platformsText, setPlatformsText] = useState('');
  const [newScreenshotUrl, setNewScreenshotUrl] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Category Editor State
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState(9);

  // Inbox State
  const [subscribers, setSubscribers] = useState<SubscriberRecord[]>([]);
  const [messages, setMessages] = useState<ContactMessageRecord[]>([]);
  const [inboxLoaded, setInboxLoaded] = useState(false);

  useEffect(() => {
    if (isAdmin && activeTab === 'inbox' && !inboxLoaded) {
      void loadInbox();
    }
  }, [isAdmin, activeTab, inboxLoaded]);

  const loadInbox = async () => {
    setBusyAction('load-inbox');
    try {
      const data = await fetchAdminInbox();
      setSubscribers(data.subscribers);
      setMessages(data.messages);
      setInboxLoaded(true);
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to fetch inbox.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSignIn = async () => {
    setStatusNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Sign-in cancelled or failed.',
      });
    }
  };

  const handleSeedDatabase = async () => {
    if (!user) return;
    setBusyAction('seed');
    setStatusNotice(null);
    try {
      const count = await seedStarterCatalogToFirestore(user.uid);
      await onRefreshCatalog();
      setStatusNotice({
        type: 'success',
        text:
          count > 0
            ? `Published ${count} starter games and categories to Firestore.`
            : 'Database catalog is already initialized.',
      });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to initialize database.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const openNewGameModal = () => {
    const empty = createEmptyGameForm();
    setIsNewGame(true);
    setEditingGame(empty);
    setTagsText(empty.tags.join(', '));
    setPlatformsText(empty.platforms.join(', '));
  };

  const openEditGameModal = (game: Game) => {
    setIsNewGame(false);
    setEditingGame({
      id: game.id,
      slug: game.slug,
      title: game.title,
      shortDescription: game.shortDescription,
      description: game.description,
      genre: game.genre,
      tags: game.tags,
      releaseYear: game.releaseYear,
      releaseDate: game.releaseDate,
      developer: game.developer,
      publisher: game.publisher,
      rating: game.rating,
      popularityScore: game.popularityScore,
      fileSize: game.fileSize,
      version: game.version,
      updateNotes: game.updateNotes,
      coverImage: game.coverImage,
      artTheme: game.artTheme,
      screenshots: game.screenshots,
      trailerUrl: game.trailerUrl,
      platforms: game.platforms,
      officialDownloadUrl: game.officialDownloadUrl,
      authorizedMirrors: game.authorizedMirrors,
      sysReqMin: { ...game.sysReqMin },
      sysReqRec: { ...game.sysReqRec },
      installInstructions: game.installInstructions,
      checksumSha256: game.checksumSha256,
      isFeatured: game.isFeatured,
      isLatest: game.isLatest,
      isPopular: game.isPopular,
      isTrending: game.isTrending,
      isRecentlyUpdated: game.isRecentlyUpdated,
      isRecommended: game.isRecommended,
    });
    setTagsText(game.tags.join(', '));
    setPlatformsText(game.platforms.join(', '));
  };

  const handleSaveGame = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingGame || !user) return;
    setBusyAction('save-game');
    setStatusNotice(null);
    try {
      const payload: GameInputPayload = {
        ...editingGame,
        slug: sanitizeSlug(editingGame.slug || editingGame.title),
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        platforms: platformsText
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean),
      };

      await saveGameToFirestore(payload, user.uid, isNewGame);
      await onRefreshCatalog();
      setEditingGame(null);
      setStatusNotice({
        type: 'success',
        text: isNewGame
          ? `"${payload.title}" added to the live GameVault catalog.`
          : `"${payload.title}" updated in Firestore.`,
      });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save game.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleFlag = async (
    game: Game,
    field:
      | 'isFeatured'
      | 'isLatest'
      | 'isPopular'
      | 'isTrending'
      | 'isRecentlyUpdated'
      | 'isRecommended'
  ) => {
    if (!user) return;
    if (catalogSource === 'starter') {
      setStatusNotice({
        type: 'error',
        text: 'Click "Sync Starter Catalog to Database" first to manage starter titles in Firestore.',
      });
      return;
    }
    setBusyAction(`toggle-${game.id}-${field}`);
    try {
      await toggleGameFlagsInFirestore(game.id, { [field]: !game[field] });
      await onRefreshCatalog();
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update flag.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteGame = async (gameId: string) => {
    if (catalogSource === 'starter') {
      setStatusNotice({
        type: 'error',
        text: 'Sync Starter Catalog to Firestore before deleting starter titles.',
      });
      setConfirmDeleteId(null);
      return;
    }
    setBusyAction(`delete-${gameId}`);
    try {
      await deleteGameFromFirestore(gameId);
      setConfirmDeleteId(null);
      await onRefreshCatalog();
      setStatusNotice({ type: 'success', text: 'Game deleted from database.' });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete game.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleUploadCover = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingGame) return;
    setBusyAction('upload-cover');
    try {
      const url = await uploadAdminImage(file);
      setEditingGame({ ...editingGame, coverImage: url });
      setStatusNotice({ type: 'success', text: 'Cover poster uploaded.' });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Cover upload failed.',
      });
    } finally {
      setBusyAction(null);
      e.target.value = '';
    }
  };

  const handleUploadScreenshot = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingGame) return;
    setBusyAction('upload-shot');
    try {
      const url = await uploadAdminImage(file);
      setEditingGame({
        ...editingGame,
        screenshots: [...editingGame.screenshots, url].slice(0, 8),
      });
      setStatusNotice({ type: 'success', text: 'Screenshot uploaded.' });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Screenshot upload failed.',
      });
    } finally {
      setBusyAction(null);
      e.target.value = '';
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusyAction('save-cat');
    try {
      await saveCategoryToFirestore({
        name: catName,
        description: catDesc,
        sortOrder: catOrder,
      });
      setCatName('');
      setCatDesc('');
      await onRefreshCatalog();
      setStatusNotice({ type: 'success', text: 'Category saved to Firestore.' });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save category.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (catalogSource === 'starter') {
      setStatusNotice({
        type: 'error',
        text: 'Sync Starter Catalog to Firestore first.',
      });
      return;
    }
    setBusyAction(`del-cat-${id}`);
    try {
      await deleteCategoryFromFirestore(id);
      await onRefreshCatalog();
      setStatusNotice({ type: 'success', text: 'Category removed.' });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to remove category.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const filteredGames = games.filter((g) => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return (
      g.title.toLowerCase().includes(q) ||
      g.genre.toLowerCase().includes(q) ||
      g.developer.toLowerCase().includes(q)
    );
  });

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-zinc-400">
        Verifying administrator session...
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to GameVault</span>
        </button>

        <div className="bg-[#13151B] border border-zinc-800 rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-red-600/15 border border-red-500/30 text-red-500 flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-white">
              GameVault Admin Console
            </h1>
            <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
              {user && !isAdmin
                ? `Signed in as ${user.email}, which does not have administrator privileges.`
                : `Sign in with your verified administrator Google account (${BOOTSTRAP_ADMIN_EMAIL}) to manage games, categories, and official download mirrors.`}
            </p>
          </div>

          {statusNotice && (
            <p className="text-sm text-red-400 bg-red-950/30 border border-red-800/50 rounded-lg p-3">
              {statusNotice.text}
            </p>
          )}

          {user && !isAdmin ? (
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="w-full h-11 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="w-full h-11 rounded-lg bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In with Google</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Admin Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-zinc-800">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Storefront</span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Admin Dashboard
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Signed in as <span className="text-zinc-200 font-medium">{user.email}</span> ·
            Catalog Source:{' '}
            <span className="text-orange-400 font-medium">
              {catalogSource === 'firestore' ? 'Live Firestore Database' : 'Starter Preview'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {catalogSource === 'starter' && (
            <button
              type="button"
              disabled={busyAction === 'seed'}
              onClick={handleSeedDatabase}
              className="h-10 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Database className="w-4 h-4" />
              <span>
                {busyAction === 'seed'
                  ? 'Publishing...'
                  : 'Sync Starter Catalog to Database'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={openNewGameModal}
            className="h-10 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Game</span>
          </button>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="h-10 px-4 rounded-lg bg-[#13151B] border border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center justify-between gap-4 ${
            statusNotice.type === 'error'
              ? 'bg-red-950/30 border-red-800/60 text-red-200'
              : 'bg-emerald-950/30 border-emerald-800/60 text-emerald-200'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#13151B] border border-zinc-800 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('games')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
            activeTab === 'games' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Gamepad2 className="w-4 h-4" />
          <span>Games ({games.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
            activeTab === 'categories'
              ? 'bg-red-600 text-white'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <FolderPlus className="w-4 h-4" />
          <span>Categories ({categories.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('inbox')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
            activeTab === 'inbox' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Mail className="w-4 h-4" />
          <span>Subscribers &amp; Messages</span>
        </button>
      </div>

      {/* TAB 1: GAMES MANAGEMENT */}
      {activeTab === 'games' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter games in catalog..."
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#13151B] border border-zinc-800 text-sm text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <p className="text-xs text-zinc-400 tabular-nums">
              Toggle section flags directly or click Edit for full details
            </p>
          </div>

          <div className="bg-[#13151B] border border-zinc-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-800 text-xs text-zinc-400">
                  <th className="py-3.5 px-4 font-medium">Game</th>
                  <th className="py-3.5 px-3 font-medium">Genre</th>
                  <th className="py-3.5 px-3 font-medium">Build</th>
                  <th className="py-3.5 px-3 font-medium text-right">Rating</th>
                  <th className="py-3.5 px-3 font-medium">Collections (Featured / Latest / Popular)</th>
                  <th className="py-3.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {filteredGames.map((game) => (
                  <tr key={game.id} className="hover:bg-zinc-900/40">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-white">{game.title}</p>
                      <p className="text-xs text-zinc-400 tabular-nums">
                        {game.developer} · {game.releaseYear} · {game.fileSize}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-zinc-300">{game.genre}</td>
                    <td className="py-3 px-3 font-mono text-xs text-zinc-300 tabular-nums">
                      {game.version}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-orange-400 tabular-nums">
                      {game.rating.toFixed(1)}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['isFeatured', 'Featured'],
                            ['isLatest', 'Latest'],
                            ['isPopular', 'Popular'],
                            ['isTrending', 'Trending'],
                            ['isRecentlyUpdated', 'Updated'],
                            ['isRecommended', 'Rec'],
                          ] as const
                        ).map(([flag, label]) => (
                          <button
                            key={flag}
                            type="button"
                            disabled={busyAction === `toggle-${game.id}-${flag}`}
                            onClick={() => void handleToggleFlag(game, flag)}
                            className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                              game[flag]
                                ? 'bg-red-600/20 border border-red-500/60 text-red-300'
                                : 'bg-zinc-900 border border-zinc-800 text-zinc-500 hover:text-zinc-300'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {confirmDeleteId === game.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDeleteGame(game.id)}
                            className="px-2.5 py-1.5 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded bg-zinc-800 text-zinc-300 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditGameModal(game)}
                            className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-zinc-300 hover:text-white cursor-pointer"
                            aria-label={`Edit ${game.title}`}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(game.id)}
                            className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-red-600 text-zinc-400 hover:text-red-400 cursor-pointer"
                            aria-label={`Delete ${game.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: CATEGORIES */}
      {activeTab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddCategory}
            className="lg:col-span-4 bg-[#13151B] border border-zinc-800 rounded-xl p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-bold text-white">
              Add / Update Category
            </h2>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Category Name</label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g. Action"
                className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Description</label>
              <textarea
                rows={3}
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Genre overview..."
                className="w-full p-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Sort Order</label>
              <input
                type="number"
                min={0}
                max={100}
                value={catOrder}
                onChange={(e) => setCatOrder(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <button
              type="submit"
              disabled={busyAction === 'save-cat'}
              className="w-full h-10 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-semibold cursor-pointer"
            >
              Save Category
            </button>
          </form>

          <div className="lg:col-span-8 bg-[#13151B] border border-zinc-800 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-800 text-xs text-zinc-400">
                  <th className="py-3 px-4 font-medium">Order</th>
                  <th className="py-3 px-4 font-medium">Name</th>
                  <th className="py-3 px-4 font-medium">Description</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="py-3 px-4 font-mono text-xs text-zinc-400 tabular-nums">
                      {cat.sortOrder}
                    </td>
                    <td className="py-3 px-4 font-semibold text-white">{cat.name}</td>
                    <td className="py-3 px-4 text-zinc-400">{cat.description}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteCategory(cat.id)}
                        className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-red-600 text-zinc-400 hover:text-red-400 cursor-pointer"
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SUBSCRIBERS & CONTACT MESSAGES */}
      {activeTab === 'inbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-[#13151B] border border-zinc-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">
                Contact Inquiries ({messages.length})
              </h2>
              <button
                type="button"
                onClick={() => void loadInbox()}
                className="text-xs text-orange-400 hover:text-orange-300 cursor-pointer"
              >
                Refresh
              </button>
            </div>
            {messages.length === 0 ? (
              <p className="text-sm text-zinc-400">No contact inquiries received yet.</p>
            ) : (
              <div className="space-y-3">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className="p-4 rounded-xl bg-[#0B0C10] border border-zinc-800 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-white text-sm">{msg.subject}</p>
                        <p className="text-xs text-zinc-400">
                          {msg.name} · {msg.email} ·{' '}
                          <span
                            className={
                              msg.status === 'reviewed' ? 'text-emerald-400' : 'text-orange-400'
                            }
                          >
                            {msg.status}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {msg.status === 'new' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await markContactMessageReviewed(msg.id);
                              await loadInbox();
                            }}
                            className="p-1.5 rounded bg-zinc-800 hover:bg-emerald-700 text-zinc-200 cursor-pointer"
                            title="Mark reviewed"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteContactMessage(msg.id);
                            await loadInbox();
                          }}
                          className="p-1.5 rounded bg-zinc-800 hover:bg-red-700 text-zinc-200 cursor-pointer"
                          title="Delete message"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-sm text-zinc-300">{msg.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-[#13151B] border border-zinc-800 rounded-xl p-6 space-y-4 h-fit">
            <h2 className="font-display text-lg font-bold text-white">
              Newsletter Subscribers ({subscribers.length})
            </h2>
            {subscribers.length === 0 ? (
              <p className="text-sm text-zinc-400">No newsletter subscribers yet.</p>
            ) : (
              <ul className="divide-y divide-zinc-800 text-sm">
                {subscribers.map((sub) => (
                  <li key={sub.id} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-zinc-200 truncate">{sub.email}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteSubscriber(sub.id);
                        await loadInbox();
                      }}
                      className="p-1.5 rounded text-zinc-400 hover:text-red-400 cursor-pointer"
                      aria-label={`Remove ${sub.email}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* ADD / EDIT GAME MODAL */}
      {editingGame && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isNewGame ? 'Add New Game' : 'Edit Game'}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm overflow-y-auto p-4 sm:p-6 flex justify-center items-start"
        >
          <form
            onSubmit={handleSaveGame}
            className="w-full max-w-4xl bg-[#13151B] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6 my-6"
          >
            <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
              <h2 className="font-display text-2xl font-bold text-white">
                {isNewGame ? 'Add New PC Game' : `Edit ${editingGame.title}`}
              </h2>
              <button
                type="button"
                onClick={() => setEditingGame(null)}
                className="w-10 h-10 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Core Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Game Title *</label>
                <input
                  type="text"
                  required
                  value={editingGame.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    setEditingGame({
                      ...editingGame,
                      title,
                      slug: isNewGame ? sanitizeSlug(title) : editingGame.slug,
                    });
                  }}
                  className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">URL Slug *</label>
                <input
                  type="text"
                  required
                  value={editingGame.slug}
                  onChange={(e) =>
                    setEditingGame({ ...editingGame, slug: sanitizeSlug(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Genre *</label>
                <select
                  value={editingGame.genre}
                  onChange={(e) =>
                    setEditingGame({ ...editingGame, genre: e.target.value as GameGenre })
                  }
                  className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                >
                  {GAME_GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Release Year</label>
                  <input
                    type="number"
                    min={1990}
                    max={2035}
                    value={editingGame.releaseYear}
                    onChange={(e) =>
                      setEditingGame({ ...editingGame, releaseYear: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Release Date</label>
                  <input
                    type="text"
                    required
                    value={editingGame.releaseDate}
                    onChange={(e) =>
                      setEditingGame({ ...editingGame, releaseDate: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Developer *</label>
                <input
                  type="text"
                  required
                  value={editingGame.developer}
                  onChange={(e) => setEditingGame({ ...editingGame, developer: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Publisher *</label>
                <input
                  type="text"
                  required
                  value={editingGame.publisher}
                  onChange={(e) => setEditingGame({ ...editingGame, publisher: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-3 sm:col-span-2">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Rating (0-10)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={10}
                    value={editingGame.rating}
                    onChange={(e) =>
                      setEditingGame({ ...editingGame, rating: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">File Size</label>
                  <input
                    type="text"
                    required
                    value={editingGame.fileSize}
                    onChange={(e) => setEditingGame({ ...editingGame, fileSize: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Version</label>
                  <input
                    type="text"
                    required
                    value={editingGame.version}
                    onChange={(e) => setEditingGame({ ...editingGame, version: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                  />
                </div>
              </div>
            </div>

            {/* Descriptions */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Short Card Description * (10–320 chars)
                </label>
                <input
                  type="text"
                  required
                  minLength={10}
                  maxLength={320}
                  value={editingGame.shortDescription}
                  onChange={(e) =>
                    setEditingGame({ ...editingGame, shortDescription: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Full Description *</label>
                <textarea
                  rows={4}
                  required
                  minLength={20}
                  value={editingGame.description}
                  onChange={(e) =>
                    setEditingGame({ ...editingGame, description: e.target.value })
                  }
                  className="w-full p-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Tags (comma separated)
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Supported Platforms (comma separated)
                  </label>
                  <input
                    type="text"
                    value={platformsText}
                    onChange={(e) => setPlatformsText(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-sm text-white"
                  />
                </div>
              </div>
            </div>

            {/* Cover Poster & Screenshots */}
            <div className="p-4 rounded-xl bg-[#0B0C10] border border-zinc-800 space-y-4">
              <h3 className="font-display text-base font-bold text-white">
                Poster, Screenshots &amp; Trailer
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-4 aspect-[16/9] rounded-lg overflow-hidden border border-zinc-800">
                  <GameCoverArt
                    src={editingGame.coverImage}
                    alt="Cover preview"
                    title={editingGame.title || 'Preview'}
                    genre={editingGame.genre}
                    artTheme={editingGame.artTheme}
                  />
                </div>
                <div className="md:col-span-8 space-y-3">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      Cover Poster URL (or upload file)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={editingGame.coverImage}
                        onChange={(e) =>
                          setEditingGame({ ...editingGame, coverImage: e.target.value })
                        }
                        placeholder="https://... or /uploads/..."
                        className="flex-1 h-10 px-3 rounded-lg bg-[#13151B] border border-zinc-800 text-sm text-white"
                      />
                      <label className="h-10 px-4 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{busyAction === 'upload-cover' ? 'Uploading...' : 'Upload'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleUploadCover}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      Official Trailer Embed URL (optional)
                    </label>
                    <input
                      type="text"
                      value={editingGame.trailerUrl}
                      onChange={(e) =>
                        setEditingGame({ ...editingGame, trailerUrl: e.target.value })
                      }
                      placeholder="https://www.youtube-nocookie.com/embed/..."
                      className="w-full h-10 px-3 rounded-lg bg-[#13151B] border border-zinc-800 text-sm text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Screenshots list */}
              <div className="space-y-2 pt-2 border-t border-zinc-800">
                <label className="block text-xs text-zinc-400">
                  Screenshots ({editingGame.screenshots.length}/8)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newScreenshotUrl}
                    onChange={(e) => setNewScreenshotUrl(e.target.value)}
                    placeholder="Add screenshot URL (https://...)"
                    className="flex-1 h-10 px-3 rounded-lg bg-[#13151B] border border-zinc-800 text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newScreenshotUrl.trim()) return;
                      setEditingGame({
                        ...editingGame,
                        screenshots: [
                          ...editingGame.screenshots,
                          newScreenshotUrl.trim(),
                        ].slice(0, 8),
                      });
                      setNewScreenshotUrl('');
                    }}
                    className="h-10 px-4 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    Add URL
                  </button>
                  <label className="h-10 px-4 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{busyAction === 'upload-shot' ? '...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleUploadScreenshot}
                      className="hidden"
                    />
                  </label>
                </div>
                {editingGame.screenshots.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {editingGame.screenshots.map((shot, idx) => (
                      <div
                        key={`${shot}-${idx}`}
                        className="flex items-center gap-2 px-2.5 py-1 rounded bg-[#13151B] border border-zinc-800 text-xs text-zinc-300"
                      >
                        <span className="max-w-[180px] truncate">{shot}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingGame({
                              ...editingGame,
                              screenshots: editingGame.screenshots.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-zinc-500 hover:text-red-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Official Downloads & Mirrors */}
            <div className="p-4 rounded-xl bg-[#0B0C10] border border-zinc-800 space-y-4">
              <h3 className="font-display text-base font-bold text-white">
                Authorized Distribution &amp; Mirrors
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Primary Official Download URL *
                  </label>
                  <input
                    type="url"
                    required
                    value={editingGame.officialDownloadUrl}
                    onChange={(e) =>
                      setEditingGame({ ...editingGame, officialDownloadUrl: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg bg-[#13151B] border border-zinc-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    SHA-256 Checksum (optional)
                  </label>
                  <input
                    type="text"
                    value={editingGame.checksumSha256}
                    onChange={(e) =>
                      setEditingGame({ ...editingGame, checksumSha256: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg bg-[#13151B] border border-zinc-800 text-sm font-mono text-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-400">Authorized Mirrors</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingGame({
                        ...editingGame,
                        authorizedMirrors: [
                          ...editingGame.authorizedMirrors,
                          { label: 'GOG Official', url: 'https://www.gog.com/', region: 'Global' },
                        ].slice(0, 6),
                      })
                    }
                    className="text-xs text-orange-400 hover:text-orange-300 cursor-pointer"
                  >
                    + Add Mirror
                  </button>
                </div>
                {editingGame.authorizedMirrors.map((mirror, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      placeholder="Label"
                      value={mirror.label}
                      onChange={(e) => {
                        const next: AuthorizedMirror[] = [...editingGame.authorizedMirrors];
                        next[idx] = { ...mirror, label: e.target.value };
                        setEditingGame({ ...editingGame, authorizedMirrors: next });
                      }}
                      className="sm:col-span-4 h-9 px-3 rounded bg-[#13151B] border border-zinc-800 text-xs text-white"
                    />
                    <input
                      type="url"
                      placeholder="https://..."
                      value={mirror.url}
                      onChange={(e) => {
                        const next: AuthorizedMirror[] = [...editingGame.authorizedMirrors];
                        next[idx] = { ...mirror, url: e.target.value };
                        setEditingGame({ ...editingGame, authorizedMirrors: next });
                      }}
                      className="sm:col-span-5 h-9 px-3 rounded bg-[#13151B] border border-zinc-800 text-xs text-white"
                    />
                    <input
                      type="text"
                      placeholder="Region"
                      value={mirror.region || ''}
                      onChange={(e) => {
                        const next: AuthorizedMirror[] = [...editingGame.authorizedMirrors];
                        next[idx] = { ...mirror, region: e.target.value };
                        setEditingGame({ ...editingGame, authorizedMirrors: next });
                      }}
                      className="sm:col-span-2 h-9 px-3 rounded bg-[#13151B] border border-zinc-800 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditingGame({
                          ...editingGame,
                          authorizedMirrors: editingGame.authorizedMirrors.filter(
                            (_, i) => i !== idx
                          ),
                        })
                      }
                      className="sm:col-span-1 h-9 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-400 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* System Requirements */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#0B0C10] border border-zinc-800 space-y-2.5">
                <h3 className="text-sm font-bold text-white">Minimum Specs</h3>
                {(['os', 'cpu', 'ram', 'gpu', 'storage'] as const).map((field) => (
                  <input
                    key={field}
                    type="text"
                    required
                    placeholder={field.toUpperCase()}
                    value={editingGame.sysReqMin[field]}
                    onChange={(e) =>
                      setEditingGame({
                        ...editingGame,
                        sysReqMin: { ...editingGame.sysReqMin, [field]: e.target.value },
                      })
                    }
                    className="w-full h-9 px-3 rounded bg-[#13151B] border border-zinc-800 text-xs text-white"
                  />
                ))}
              </div>
              <div className="p-4 rounded-xl bg-[#0B0C10] border border-zinc-800 space-y-2.5">
                <h3 className="text-sm font-bold text-white">Recommended Specs</h3>
                {(['os', 'cpu', 'ram', 'gpu', 'storage'] as const).map((field) => (
                  <input
                    key={field}
                    type="text"
                    required
                    placeholder={field.toUpperCase()}
                    value={editingGame.sysReqRec[field]}
                    onChange={(e) =>
                      setEditingGame({
                        ...editingGame,
                        sysReqRec: { ...editingGame.sysReqRec, [field]: e.target.value },
                      })
                    }
                    className="w-full h-9 px-3 rounded bg-[#13151B] border border-zinc-800 text-xs text-white"
                  />
                ))}
              </div>
            </div>

            {/* Update Notes & Install Instructions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Update / Patch Notes</label>
                <textarea
                  rows={3}
                  value={editingGame.updateNotes}
                  onChange={(e) =>
                    setEditingGame({ ...editingGame, updateNotes: e.target.value })
                  }
                  className="w-full p-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Installation Instructions
                </label>
                <textarea
                  rows={3}
                  value={editingGame.installInstructions}
                  onChange={(e) =>
                    setEditingGame({ ...editingGame, installInstructions: e.target.value })
                  }
                  className="w-full p-3 rounded-lg bg-[#0B0C10] border border-zinc-800 text-xs text-white"
                />
              </div>
            </div>

            {/* Placement Flags */}
            <div className="flex flex-wrap gap-4 pt-2">
              {(
                [
                  ['isFeatured', 'Featured Spotlight'],
                  ['isLatest', 'Latest Games'],
                  ['isPopular', 'Most Popular'],
                  ['isTrending', 'Trending'],
                  ['isRecentlyUpdated', 'Recently Updated'],
                  ['isRecommended', 'Recommended'],
                ] as const
              ).map(([flag, label]) => (
                <label key={flag} className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingGame[flag]}
                    onChange={(e) =>
                      setEditingGame({ ...editingGame, [flag]: e.target.checked })
                    }
                    className="accent-red-600 w-4 h-4"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setEditingGame(null)}
                className="h-10 px-5 rounded-lg bg-zinc-800 text-zinc-200 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction === 'save-game'}
                className="h-10 px-6 rounded-lg bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {busyAction === 'save-game' ? 'Saving...' : 'Save Game'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
