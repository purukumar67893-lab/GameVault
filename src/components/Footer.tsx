import type { AppPage, CollectionFilter } from '../types/game';

interface FooterProps {
  onNavigateHome: (collection?: CollectionFilter) => void;
  onNavigatePage: (page: AppPage) => void;
}

export function Footer({ onNavigateHome, onNavigatePage }: FooterProps) {
  return (
    <footer className="bg-[#08090C] border-t border-zinc-800/80 text-zinc-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="md:col-span-2 space-y-3">
          <p className="font-display text-xl font-extrabold text-white">
            Game<span className="text-red-500">Vault</span>
          </p>
          <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
            A modern PC gaming portal dedicated to curated game discovery, transparent hardware
            specifications, and verified official storefront distribution links.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-3">Catalog</h3>
          <ul className="space-y-2 text-sm">
            <li>
              <button
                type="button"
                onClick={() => onNavigateHome('all')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Home Library
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigateHome('top')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Top Games
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigateHome('latest')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Latest Games
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigateHome('popular')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Popular Games
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-3">Information</h3>
          <ul className="space-y-2 text-sm">
            <li>
              <button
                type="button"
                onClick={() => onNavigatePage('about')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                About GameVault
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigatePage('contact')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Contact Support
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigatePage('privacy')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Privacy Policy
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigatePage('terms')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Terms &amp; Conditions
              </button>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-zinc-800/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <p>&copy; {new Date().getFullYear()} GameVault PC Portal. All trademarks belong to their respective publishers.</p>
          <p>Official &amp; Authorized Storefront Distribution Only</p>
        </div>
      </div>
    </footer>
  );
}
