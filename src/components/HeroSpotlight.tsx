import { useState } from 'react';
import { ArrowRight, Play, Star } from 'lucide-react';
import type { Game } from '../types/game';
import { GameCoverArt } from './GameCoverArt';

interface HeroSpotlightProps {
  featuredGames: Game[];
  onOpenGame: (game: Game, openTrailer?: boolean) => void;
}

export function HeroSpotlight({ featuredGames, onOpenGame }: HeroSpotlightProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const safeList = featuredGames.length > 0 ? featuredGames.slice(0, 4) : [];
  const activeGame = safeList[selectedIndex] || safeList[0];

  if (!activeGame) return null;

  return (
    <section aria-label="Featured Spotlight" className="relative border-b border-zinc-800/80 bg-[#0B0C10]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 lg:py-10">
        <div className="relative rounded-2xl overflow-hidden border border-zinc-800 bg-[#13151B] min-h-[420px] lg:min-h-[480px] flex items-end">
          {/* Background Cover Artwork */}
          <div className="absolute inset-0">
            <GameCoverArt
              src={activeGame.coverImage}
              alt={`${activeGame.title} featured banner`}
              title={activeGame.title}
              genre={activeGame.genre}
              artTheme={activeGame.artTheme}
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#0B0C10] via-[#0B0C10]/80 to-black/25"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#0B0C10] via-transparent to-black/30"
              aria-hidden="true"
            />
          </div>

          {/* Foreground Content */}
          <div className="relative z-10 w-full p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-8 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2.5 text-sm text-zinc-300 mb-3 tabular-nums">
                <span className="font-semibold text-orange-400">
                  {activeGame.isLatest ? 'New PC Release' : 'Featured Release'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeGame.genre}</span>
                <span aria-hidden="true">·</span>
                <span>{activeGame.releaseYear}</span>
                <span aria-hidden="true">·</span>
                <span>{activeGame.fileSize}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-white font-semibold">
                  <Star className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />
                  {activeGame.rating.toFixed(1)}
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight leading-tight text-balance">
                {activeGame.title}
              </h1>

              <p className="mt-4 text-base text-zinc-300 leading-relaxed max-w-xl">
                {activeGame.shortDescription}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenGame(activeGame, false)}
                  className="h-11 px-6 rounded-lg bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>View Details &amp; Download</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenGame(activeGame, true)}
                  className="h-11 px-5 rounded-lg bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 text-orange-400" />
                  <span>Watch Trailer</span>
                </button>
              </div>
            </div>

            {/* Featured Switcher */}
            {safeList.length > 1 && (
              <div className="lg:col-span-4 flex flex-col gap-2">
                {safeList.map((item, idx) => {
                  const isActive = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      className={`w-full text-left px-4 py-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isActive
                          ? 'bg-zinc-900/95 border-red-500/80 text-white'
                          : 'bg-black/45 border-zinc-800/80 text-zinc-300 hover:bg-zinc-900/70 hover:text-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{item.title}</p>
                        <p className="text-xs text-zinc-400 tabular-nums">
                          {item.genre} · {item.releaseYear}
                        </p>
                      </div>
                      <span className="text-xs font-mono text-orange-400 tabular-nums shrink-0">
                        {item.rating.toFixed(1)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
