import { useEffect, useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import type { GameGenre } from '../types/game';

interface GameCoverArtProps {
  src?: string;
  alt: string;
  title: string;
  genre: GameGenre;
  artTheme?: string;
  className?: string;
}

const THEME_PALETTES: Record<
  string,
  { bg: string; accent: string; secondary: string; motif: 'mountains' | 'pitch' | 'glacier' | 'foundry' | 'grid' }
> = {
  'verdant-odyssey': {
    bg: 'from-[#0d1f1d] via-[#122626] to-[#0b0d12]',
    accent: '#f97316',
    secondary: '#14b8a6',
    motif: 'mountains',
  },
  'apex-arena': {
    bg: 'from-[#141b12] via-[#151821] to-[#0b0c10]',
    accent: '#ef4444',
    secondary: '#f59e0b',
    motif: 'pitch',
  },
  frostline: {
    bg: 'from-[#0e1924] via-[#161a24] to-[#090b10]',
    accent: '#fb923c',
    secondary: '#38bdf8',
    motif: 'glacier',
  },
  'skyward-foundry': {
    bg: 'from-[#22130c] via-[#18161d] to-[#0b0c10]',
    accent: '#ea580c',
    secondary: '#dc2626',
    motif: 'foundry',
  },
};

export function GameCoverArt({
  src,
  alt,
  title,
  genre,
  artTheme = '',
  className = '',
}: GameCoverArtProps) {
  const [activeSrc, setActiveSrc] = useState(src || '');
  const [retryStep, setRetryStep] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setActiveSrc(src || '');
    setRetryStep(0);
    setImgFailed(false);
  }, [src]);

  const handleImageError = () => {
    const appMatch = /\/apps\/(\d+)\//.exec(activeSrc || src || '');
    if (appMatch) {
      const appid = appMatch[1];
      if (retryStep === 0) {
        setRetryStep(1);
        setActiveSrc(`https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`);
        return;
      }
      if (retryStep === 1) {
        setRetryStep(2);
        setActiveSrc(`https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appid}/capsule_616x353.jpg`);
        return;
      }
    }
    setImgFailed(true);
  };

  if (activeSrc && !imgFailed) {
    return (
      <img
        src={activeSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={handleImageError}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  const palette = THEME_PALETTES[artTheme] || {
    bg: 'from-[#1a1014] via-[#13151b] to-[#0b0c10]',
    accent: '#dc2626',
    secondary: '#f97316',
    motif: 'grid',
  };

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-gradient-to-br ${palette.bg} flex items-end p-5 select-none ${className}`}
      role="img"
      aria-label={alt}
    >
      {/* Bespoke geometric SVG artwork */}
      <svg
        viewBox="0 0 640 360"
        className="absolute inset-0 w-full h-full opacity-90"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`glow-${artTheme || genre}`} cx="65%" cy="30%" r="60%">
            <stop offset="0%" stopColor={palette.accent} stopOpacity="0.45" />
            <stop offset="55%" stopColor={palette.secondary} stopOpacity="0.12" />
            <stop offset="100%" stopColor="#0B0C10" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="640" height="360" fill={`url(#glow-${artTheme || genre})`} />
        {palette.motif === 'mountains' && (
          <>
            <circle cx="460" cy="110" r="54" fill="none" stroke={palette.accent} strokeWidth="2" strokeOpacity="0.7" />
            <polygon points="0,360 150,180 290,360" fill="#0f172a" fillOpacity="0.85" />
            <polygon points="180,360 360,125 540,360" fill="#18181b" fillOpacity="0.92" />
            <polygon points="390,360 530,195 640,360" fill="#09090b" fillOpacity="0.95" />
            <line x1="360" y1="125" x2="360" y2="360" stroke={palette.accent} strokeWidth="1.5" strokeOpacity="0.5" />
          </>
        )}
        {palette.motif === 'pitch' && (
          <>
            <rect x="60" y="60" width="520" height="240" fill="none" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="2" />
            <line x1="320" y1="60" x2="320" y2="300" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="2" />
            <circle cx="320" cy="180" r="58" fill="none" stroke={palette.accent} strokeOpacity="0.55" strokeWidth="2.5" />
            <circle cx="320" cy="180" r="8" fill={palette.secondary} />
            <path d="M 60 130 H 125 V 230 H 60" fill="none" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="2" />
            <path d="M 580 130 H 515 V 230 H 580" fill="none" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="2" />
          </>
        )}
        {palette.motif === 'glacier' && (
          <>
            <path d="M0,250 L110,175 L230,220 L370,130 L510,205 L640,160 L640,360 L0,360 Z" fill="#0f172a" fillOpacity="0.85" />
            <path d="M0,295 L180,235 L340,275 L480,210 L640,260 L640,360 L0,360 Z" fill="#09090b" fillOpacity="0.95" />
            <circle cx="490" cy="95" r="36" fill={palette.accent} fillOpacity="0.22" />
            <line x1="80" y1="70" x2="560" y2="70" stroke={palette.secondary} strokeOpacity="0.18" strokeDasharray="6 8" />
          </>
        )}
        {palette.motif === 'foundry' && (
          <>
            <rect x="90" y="130" width="120" height="230" fill="#18181b" fillOpacity="0.9" />
            <rect x="235" y="85" width="150" height="275" fill="#111217" fillOpacity="0.95" />
            <rect x="415" y="150" width="140" height="210" fill="#18181b" fillOpacity="0.9" />
            <path d="M40,240 L600,150" stroke={palette.accent} strokeWidth="2.5" strokeOpacity="0.7" />
            <circle cx="310" cy="175" r="34" fill="none" stroke={palette.secondary} strokeWidth="2" strokeOpacity="0.65" />
            <circle cx="310" cy="175" r="14" fill={palette.accent} fillOpacity="0.5" />
          </>
        )}
        {palette.motif === 'grid' && (
          <>
            <path d="M0 90 H640 M0 180 H640 M0 270 H640 M160 0 V360 M320 0 V360 M480 0 V360" stroke="#ffffff" strokeOpacity="0.06" />
            <polygon points="320,85 430,275 210,275" fill="none" stroke={palette.accent} strokeWidth="2" strokeOpacity="0.45" />
          </>
        )}
      </svg>

      <div className="relative z-10 flex items-center justify-between w-full">
        <div>
          <p className="text-xs font-medium text-orange-400 tracking-wide mb-1">{genre}</p>
          <p className="font-display text-lg font-bold text-white leading-tight line-clamp-1">
            {title}
          </p>
        </div>
        <div className="w-9 h-9 rounded-lg bg-black/50 border border-white/10 flex items-center justify-center text-zinc-300 shrink-0">
          <Gamepad2 className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
}
