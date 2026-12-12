import { ArrowRight, Star } from 'lucide-react';
import type { Game } from '../types/game';
import { GameCoverArt } from './GameCoverArt';

interface GameCardProps {
  game: Game;
  onSelect: (game: Game) => void;
}

export function GameCard({ game, onSelect }: GameCardProps) {
  return (
    <article className="group bg-[#13151B] border border-zinc-800/90 hover:border-red-500/60 rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 shadow-sm hover:shadow-lg hover:shadow-red-950/20">
      {/* Cover Artwork */}
      <button
        type="button"
        onClick={() => onSelect(game)}
        className="relative aspect-[16/9] w-full overflow-hidden bg-zinc-900 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
      >
        <GameCoverArt
          src={game.coverImage}
          alt={`${game.title} PC cover artwork`}
          title={game.title}
          genre={game.genre}
          artTheme={game.artTheme}
          className="transition-transform duration-300 group-hover:scale-105"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#13151B] via-black/25 to-transparent pointer-events-none"
          aria-hidden="true"
        />
        <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-zinc-200 pointer-events-none">
          <span className="font-medium text-orange-400">{game.genre}</span>
          <span className="inline-flex items-center gap-1 font-mono font-semibold text-white tabular-nums">
            <Star className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />
            {game.rating.toFixed(1)}
          </span>
        </div>
      </button>

      {/* Card Body — Zero-Pill Clean Metadata */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums mb-1.5 truncate">
            <span className={game.isLatest ? 'text-orange-400 font-medium' : ''}>
              {game.isLatest && game.releaseDate ? game.releaseDate : game.releaseYear}
            </span>
            <span aria-hidden="true">·</span>
            <span>{game.fileSize}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{game.version}</span>
          </div>

          <h3 className="font-display text-lg font-bold text-white group-hover:text-red-400 transition-colors line-clamp-1">
            <button
              type="button"
              onClick={() => onSelect(game)}
              className="text-left cursor-pointer focus-visible:outline-none"
            >
              {game.title}
            </button>
          </h3>

          <p className="mt-2 text-sm text-zinc-400 leading-relaxed line-clamp-2">
            {game.shortDescription}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSelect(game)}
          className="w-full h-10 px-4 rounded-lg bg-zinc-900 hover:bg-gradient-to-r hover:from-red-600 hover:to-orange-600 border border-zinc-800 hover:border-transparent text-zinc-100 hover:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer"
        >
          <span>View Details</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </article>
  );
}
