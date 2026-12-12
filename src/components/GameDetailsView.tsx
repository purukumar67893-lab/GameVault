import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  Monitor,
  Play,
  Plus,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import type { Game } from '../types/game';
import { fetchLiveGameDetails, isSafeHttpOrAssetUrl } from '../lib/catalogService';
import { GameCoverArt } from './GameCoverArt';
import { GameCard } from './GameCard';

interface GameDetailsViewProps {
  game: Game;
  relatedGames: Game[];
  initialTrailerOpen?: boolean;
  onBack: () => void;
  onSelectGame: (game: Game) => void;
}

const PROVIDER_COLORS = [
  'text-orange-400',
  'text-sky-400',
  'text-violet-400',
  'text-emerald-400',
  'text-rose-400',
];

export function GameDetailsView({
  game: initialGame,
  relatedGames,
  initialTrailerOpen = false,
  onBack,
  onSelectGame,
}: GameDetailsViewProps) {
  const [liveDetail, setLiveDetail] = useState<Game | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [trailerSlideIndex, setTrailerSlideIndex] = useState(0);
  const [copiedHash, setCopiedHash] = useState(false);

  // Merge live Steam appdetails when available (preserving custom Firestore edits if non-live)
  useEffect(() => {
    let active = true;
    setLiveDetail(null);
    setLightboxIndex(null);
    setTrailerSlideIndex(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (initialGame.steamAppId && initialGame.isLiveApi !== false) {
      setLoadingDetail(true);
      void fetchLiveGameDetails(initialGame.steamAppId).then((detail) => {
        if (!active) return;
        if (detail) {
          setLiveDetail({
            ...detail,
            // Preserve starter/firestore curated rating/version if higher detail
            popularityScore: initialGame.popularityScore || detail.popularityScore,
          });
        }
        setLoadingDetail(false);
      });
    }

    return () => {
      active = false;
    };
  }, [initialGame.id, initialGame.steamAppId, initialGame.isLiveApi, initialGame.popularityScore]);

  const game = liveDetail || initialGame;

  const gallerySlides =
    game.screenshots.length > 0
      ? game.screenshots
      : game.coverImage
        ? [game.coverImage]
        : [];

  // Dynamic SEO title, meta description & VideoGame JSON-LD
  useEffect(() => {
    const prevTitle = document.title;
    document.title = `${game.title} — GameVault PC`;

    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') || '';
    if (metaDesc) {
      metaDesc.setAttribute('content', game.shortDescription);
    }

    const scriptId = 'gamevault-videogame-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'VideoGame',
      name: game.title,
      description: game.shortDescription,
      genre: game.genresList?.join(', ') || game.genre,
      gamePlatform: game.platforms,
      datePublished: game.releaseDate,
      author: { '@type': 'Organization', name: game.developer },
      publisher: { '@type': 'Organization', name: game.publisher },
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: game.rating,
        bestRating: 10,
        worstRating: 0,
        ratingCount: Math.max(250, Math.round(game.popularityScore / 10)),
      },
    });

    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc) metaDesc.setAttribute('content', prevDesc);
      scriptEl?.remove();
    };
  }, [game]);

  useEffect(() => {
    if (initialTrailerOpen) {
      const el = document.getElementById('gameplay-trailer');
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [initialTrailerOpen, game.id]);

  const handleCopyChecksum = async () => {
    if (!game.checksumSha256) return;
    try {
      await navigator.clipboard.writeText(game.checksumSha256);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const safeEmbedUrl =
    game.trailerUrl &&
    isSafeHttpOrAssetUrl(game.trailerUrl) &&
    (game.trailerUrl.startsWith('https://www.youtube.com/embed/') ||
      game.trailerUrl.startsWith('https://www.youtube-nocookie.com/embed/'))
      ? game.trailerUrl
      : '';

  const safeDirectVideoUrl =
    game.trailerVideoUrl && isSafeHttpOrAssetUrl(game.trailerVideoUrl)
      ? game.trailerVideoUrl
      : '';

  const downloadProviders =
    game.authorizedMirrors.length > 0
      ? game.authorizedMirrors
      : [
          {
            label: 'STEAM OFFICIAL',
            url: game.officialDownloadUrl,
            region: 'Official PC Client',
            version: game.version,
          },
        ];

  return (
    <div className="bg-[#0B0C10] min-h-screen">
      {/* Top Breadcrumb & Hero Cover */}
      <div className="border-b border-zinc-800/80 bg-[#0E1015]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-zinc-400 hover:text-white transition-colors mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Game Library</span>
          </button>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Large Real Game Cover */}
            <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-zinc-800 bg-[#13151B] aspect-[16/9] lg:aspect-auto lg:min-h-[380px]">
              <GameCoverArt
                src={game.coverImage}
                alt={`${game.title} official PC poster`}
                title={game.title}
                genre={game.genre}
                artTheme={game.artTheme}
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#0B0C10]/75 via-transparent to-transparent pointer-events-none"
                aria-hidden="true"
              />
            </div>

            {/* Game Overview Summary */}
            <div className="lg:col-span-5 bg-[#13151B] border border-zinc-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 tabular-nums mb-2">
                  <span className="font-semibold text-orange-400">
                    {game.genresList?.slice(0, 3).join(', ') || game.genre}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{game.releaseDate}</span>
                  {loadingDetail && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-zinc-500">Syncing live specs...</span>
                    </>
                  )}
                </div>

                <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight text-balance">
                  {game.title}
                </h1>

                <p className="mt-3 text-sm sm:text-base text-zinc-300 leading-relaxed">
                  {game.shortDescription}
                </p>

                <dl className="mt-6 grid grid-cols-2 gap-4 pt-5 border-t border-zinc-800 text-sm">
                  <div>
                    <dt className="text-xs text-zinc-500">Developer</dt>
                    <dd className="font-medium text-zinc-200 mt-0.5 truncate">{game.developer}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500">Publisher</dt>
                    <dd className="font-medium text-zinc-200 mt-0.5 truncate">{game.publisher}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500">Rating</dt>
                    <dd className="font-mono font-semibold text-orange-400 mt-0.5 tabular-nums inline-flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-orange-400" />
                      {game.rating.toFixed(1)} / 10
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500">Game Size</dt>
                    <dd className="font-mono font-semibold text-zinc-200 mt-0.5 tabular-nums">
                      {game.fileSize}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <a
                  href="#official-downloads"
                  className="flex-1 h-11 px-5 rounded-lg bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Go to Download</span>
                </a>
                <a
                  href="#gameplay-trailer"
                  className="h-11 px-5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 text-orange-400" />
                  <span>Trailer</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
        {/* Description */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-4">
            <h2 className="font-display text-2xl font-bold text-white">About This Game</h2>
            <p className="text-zinc-300 leading-relaxed whitespace-pre-line">
              {game.description}
            </p>
            {game.tags.length > 0 && (
              <p className="text-xs text-zinc-400 pt-2">
                <span className="text-zinc-500 mr-2">Features:</span>
                {game.tags.join(' · ')}
              </p>
            )}
          </div>

          <aside className="lg:col-span-4 bg-[#13151B] border border-zinc-800 rounded-xl p-6 space-y-4 h-fit">
            <h3 className="font-display text-lg font-bold text-white">
              Build &amp; Update Notes
            </h3>
            <div className="text-xs text-zinc-400 tabular-nums">
              Current Build:{' '}
              <span className="font-mono text-orange-400 font-semibold">{game.version}</span>
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed">
              {game.updateNotes || 'Latest verified official PC release build.'}
            </p>
          </aside>
        </section>

        {/* Screenshots Gallery */}
        {gallerySlides.length > 0 && (
          <section aria-labelledby="gallery-heading" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="gallery-heading" className="font-display text-2xl font-bold text-white">
                Screenshots Gallery
              </h2>
              <span className="text-xs text-zinc-400 tabular-nums">
                {gallerySlides.length} Official Captures
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {gallerySlides.map((src, idx) => (
                <button
                  key={`${src}-${idx}`}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className="group relative aspect-[16/9] rounded-xl overflow-hidden border border-zinc-800 hover:border-red-500/70 bg-[#13151B] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  <GameCoverArt
                    src={src}
                    alt={`${game.title} screenshot ${idx + 1}`}
                    title={`${game.title} — Capture 0${idx + 1}`}
                    genre={game.genre}
                    artTheme={game.artTheme}
                    className="transition-transform duration-300 group-hover:scale-105"
                  />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Gameplay Trailer */}
        <section id="gameplay-trailer" className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">
            Official Gameplay Trailer
          </h2>

          <div className="relative rounded-2xl overflow-hidden border border-zinc-800 bg-[#13151B] aspect-[16/9] max-h-[520px] w-full">
            {safeDirectVideoUrl ? (
              <video
                src={safeDirectVideoUrl}
                poster={game.coverImage}
                controls
                playsInline
                preload="metadata"
                className="w-full h-full object-cover bg-black"
              />
            ) : safeEmbedUrl ? (
              <iframe
                src={safeEmbedUrl}
                title={`${game.title} gameplay trailer`}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <div className="relative w-full h-full flex items-end p-6 sm:p-8">
                <div className="absolute inset-0">
                  <GameCoverArt
                    src={gallerySlides[trailerSlideIndex] || game.coverImage}
                    alt={`${game.title} gameplay showcase`}
                    title={game.title}
                    genre={game.genre}
                    artTheme={game.artTheme}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0C10] via-black/35 to-black/20" />
                </div>
                <div className="relative z-10 w-full flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-orange-400 mb-1">
                      Visual Showcase · {game.platforms[0] || 'PC'}
                    </p>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                      {game.title} — Official Media Preview
                    </h3>
                  </div>
                  {gallerySlides.length > 1 && (
                    <div className="flex items-center gap-2">
                      {gallerySlides.slice(0, 5).map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setTrailerSlideIndex(idx)}
                          className={`h-9 px-3 rounded-lg text-xs font-mono cursor-pointer border transition-colors ${
                            trailerSlideIndex === idx
                              ? 'bg-red-600 border-red-500 text-white'
                              : 'bg-black/60 border-zinc-700 text-zinc-300 hover:text-white'
                          }`}
                        >
                          Scene {idx + 1}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* System Requirements */}
        <section aria-labelledby="sysreq-heading" className="space-y-4">
          <h2 id="sysreq-heading" className="font-display text-2xl font-bold text-white">
            PC System Requirements
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#13151B] border border-zinc-800 rounded-xl p-6">
              <div className="flex items-center gap-2.5 mb-5 pb-3 border-b border-zinc-800">
                <Monitor className="w-4 h-4 text-zinc-400" />
                <h3 className="font-display text-lg font-bold text-white">
                  Minimum Requirements
                </h3>
              </div>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500 shrink-0">OS</dt>
                  <dd className="text-zinc-200 text-right">{game.sysReqMin.os}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500 shrink-0">Processor</dt>
                  <dd className="text-zinc-200 text-right">{game.sysReqMin.cpu}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500 shrink-0">Memory</dt>
                  <dd className="text-zinc-200 text-right">{game.sysReqMin.ram}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500 shrink-0">Graphics</dt>
                  <dd className="text-zinc-200 text-right">{game.sysReqMin.gpu}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500 shrink-0">Storage</dt>
                  <dd className="text-zinc-200 text-right">{game.sysReqMin.storage}</dd>
                </div>
              </dl>
            </div>

            <div className="bg-[#13151B] border border-zinc-800 rounded-xl p-6">
              <div className="flex items-center gap-2.5 mb-5 pb-3 border-b border-zinc-800">
                <HardDrive className="w-4 h-4 text-orange-400" />
                <h3 className="font-display text-lg font-bold text-white">
                  Recommended Requirements
                </h3>
              </div>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500 shrink-0">OS</dt>
                  <dd className="text-zinc-200 text-right">{game.sysReqRec.os}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500 shrink-0">Processor</dt>
                  <dd className="text-zinc-200 text-right">{game.sysReqRec.cpu}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500 shrink-0">Memory</dt>
                  <dd className="text-zinc-200 text-right">{game.sysReqRec.ram}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500 shrink-0">Graphics</dt>
                  <dd className="text-zinc-200 text-right">{game.sysReqRec.gpu}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500 shrink-0">Storage</dt>
                  <dd className="text-zinc-200 text-right">{game.sysReqRec.storage}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* SteamRIP-Inspired GAME INFO + Stacked Glowing DOWNLOAD HERE Section (Image 1 Match) */}
        <section
          id="official-downloads"
          className="bg-gradient-to-b from-[#1B102E] via-[#130C21] to-[#0E0B18] border border-violet-500/25 rounded-2xl p-6 sm:p-10 space-y-10 shadow-[0_0_50px_rgba(91,33,182,0.18)]"
        >
          {/* GAME INFO Spec Block */}
          <div className="max-w-2xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/20 pb-3">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white uppercase">
                GAME INFO
              </h2>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                <span>Authorized Official Sources</span>
              </span>
            </div>

            <ul className="space-y-3.5 text-sm sm:text-base">
              <li className="flex items-start gap-3">
                <Plus className="w-4 h-4 text-fuchsia-400 shrink-0 mt-1 stroke-[3]" />
                <span className="text-zinc-200">
                  <strong className="text-white">Genre:</strong>{' '}
                  {game.genresList?.join(', ') || game.genre}
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Plus className="w-4 h-4 text-fuchsia-400 shrink-0 mt-1 stroke-[3]" />
                <span className="text-zinc-200">
                  <strong className="text-white">Developer:</strong> {game.developer}
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Plus className="w-4 h-4 text-fuchsia-400 shrink-0 mt-1 stroke-[3]" />
                <span className="text-zinc-200">
                  <strong className="text-white">Platform:</strong> {game.platforms.join(', ')}
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Plus className="w-4 h-4 text-fuchsia-400 shrink-0 mt-1 stroke-[3]" />
                <span className="text-zinc-200">
                  <strong className="text-white">Publisher:</strong> {game.publisher}
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Plus className="w-4 h-4 text-fuchsia-400 shrink-0 mt-1 stroke-[3]" />
                <span className="text-zinc-200 tabular-nums">
                  <strong className="text-white">Game Size:</strong> {game.fileSize}
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Plus className="w-4 h-4 text-fuchsia-400 shrink-0 mt-1 stroke-[3]" />
                <span className="text-zinc-200 tabular-nums">
                  <strong className="text-white">Version:</strong> {game.version}
                </span>
              </li>
            </ul>
          </div>

          {/* Stacked Provider DOWNLOAD HERE Blocks (Matching Image 1 Layout) */}
          <div className="max-w-md mx-auto space-y-9 pt-2">
            {downloadProviders.map((mirror, idx) =>
              isSafeHttpOrAssetUrl(mirror.url) ? (
                <div key={`${mirror.label}-${idx}`} className="text-center space-y-3.5">
                  <p
                    className={`font-display text-lg font-extrabold tracking-wide ${
                      PROVIDER_COLORS[idx % PROVIDER_COLORS.length]
                    }`}
                  >
                    {mirror.label}
                  </p>
                  <a
                    href={mirror.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full max-w-[270px] mx-auto h-14 px-8 rounded-lg bg-[#160D29] hover:bg-gradient-to-r hover:from-red-600 hover:to-orange-600 border border-violet-500/75 hover:border-orange-400 text-white font-display text-sm font-bold tracking-wider uppercase inline-flex items-center justify-center gap-2.5 shadow-[0_0_30px_rgba(139,92,246,0.52)] hover:shadow-[0_0_36px_rgba(249,115,22,0.55)] transition-all duration-200"
                  >
                    <span>DOWNLOAD HERE</span>
                    <ExternalLink className="w-4 h-4 opacity-80" />
                  </a>
                  <p className="text-xs text-zinc-400 tabular-nums">
                    {mirror.region || 'Official Storefront'} · {mirror.version || game.version}
                  </p>
                </div>
              ) : null
            )}
          </div>

          {/* Installation Instructions & Safety Verification */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 border-t border-zinc-800/80">
            <div className="lg:col-span-7 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">
                Installation Instructions
              </h3>
              <div className="p-5 rounded-xl bg-[#0B0C10]/90 border border-zinc-800 text-sm text-zinc-300 leading-relaxed whitespace-pre-line">
                {game.installInstructions}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">
                Download Safety &amp; Verification
              </h3>
              <div className="p-5 rounded-xl bg-[#0B0C10]/90 border border-zinc-800 space-y-4">
                <p className="text-sm text-zinc-300 leading-relaxed">
                  All download links on GameVault route strictly to legitimate official storefronts
                  and authorized publisher distribution channels. Zero cracked or modified files.
                </p>
                {game.checksumSha256 && (
                  <div>
                    <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
                      <span>SHA-256 Digest</span>
                      <button
                        type="button"
                        onClick={handleCopyChecksum}
                        className="inline-flex items-center gap-1 text-orange-400 hover:text-orange-300 cursor-pointer"
                      >
                        {copiedHash ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <code className="block p-2.5 rounded-lg bg-[#13151B] border border-zinc-800 text-[11px] font-mono text-zinc-300 break-all">
                      {game.checksumSha256}
                    </code>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Related Games */}
        {relatedGames.length > 0 && (
          <section className="space-y-5 pt-4">
            <h2 className="font-display text-2xl font-bold text-white">
              Related Games
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {relatedGames.slice(0, 3).map((rel) => (
                <GameCard key={rel.id} game={rel} onSelect={onSelectGame} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Screenshot Lightbox Modal */}
      {lightboxIndex !== null && gallerySlides.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Screenshot viewer"
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="Close gallery"
            onClick={() => setLightboxIndex(null)}
            className="absolute top-4 right-4 w-11 h-11 rounded-lg bg-zinc-900 border border-zinc-700 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {gallerySlides.length > 1 && (
            <button
              type="button"
              aria-label="Previous screenshot"
              onClick={() =>
                setLightboxIndex((prev) =>
                  prev === null ? 0 : (prev - 1 + gallerySlides.length) % gallerySlides.length
                )
              }
              className="absolute left-4 w-11 h-11 rounded-lg bg-zinc-900/90 border border-zinc-700 text-white flex items-center justify-center hover:bg-zinc-800 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          <div className="max-w-5xl w-full aspect-[16/9] rounded-xl overflow-hidden border border-zinc-700 bg-[#13151B]">
            <GameCoverArt
              src={gallerySlides[lightboxIndex]}
              alt={`${game.title} screenshot ${lightboxIndex + 1}`}
              title={game.title}
              genre={game.genre}
              artTheme={game.artTheme}
            />
          </div>

          {gallerySlides.length > 1 && (
            <button
              type="button"
              aria-label="Next screenshot"
              onClick={() =>
                setLightboxIndex((prev) =>
                  prev === null ? 0 : (prev + 1) % gallerySlides.length
                )
              }
              className="absolute right-4 w-11 h-11 rounded-lg bg-zinc-900/90 border border-zinc-700 text-white flex items-center justify-center hover:bg-zinc-800 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>
      )}

      {/* Floating Scroll to Top Button (Image 1 Match) */}
      <button
        type="button"
        aria-label="Scroll to top"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className="fixed bottom-6 right-6 z-40 w-11 h-11 rounded-full bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-950/60 flex items-center justify-center transition-colors cursor-pointer"
      >
        <ArrowUp className="w-5 h-5" />
      </button>
    </div>
  );
}
