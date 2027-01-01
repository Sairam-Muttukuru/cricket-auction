import { useState } from 'react';

const ROLE_PALETTE = {
  batter: { from: '#1f2d4f', via: '#13203d', to: '#070d1b', accent: '#f5c76b' },
  wicketkeeper: { from: '#183746', via: '#0f2734', to: '#07121b', accent: '#38bdf8' },
  all_rounder: { from: '#153b33', via: '#0e2823', to: '#061311', accent: '#34d399' },
  pace_bowler: { from: '#3e1e2b', via: '#28131d', to: '#11080d', accent: '#fb7185' },
  spin_bowler: { from: '#2f1f48', via: '#1f1433', to: '#0d0917', accent: '#a78bfa' },
};

function initialsOf(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Guaranteed profile picture for every IPL player.
 * Renders the verified real headshot when available; if a player has no public
 * CC photo (or if an image fails to load), renders a crisp role-accented
 * broadcast silhouette card so NO player ever appears blank or broken.
 */
export function PlayerPhoto({
  player,
  className = 'h-full w-full object-cover object-top',
  badgeSize = 'sm',
}) {
  const [failed, setFailed] = useState(false);
  const src = !failed ? player?.photo : null;

  if (src) {
    return (
      <img
        src={src}
        alt={player?.name || 'Player'}
        loading="lazy"
        onError={() => setFailed(true)}
        className={className}
      />
    );
  }

  const pal = ROLE_PALETTE[player?.role] || ROLE_PALETTE.batter;
  const initials = initialsOf(player?.name);
  const fontSize = badgeSize === 'lg' ? 18 : badgeSize === 'md' ? 14 : 11;

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
      style={{
        background: `linear-gradient(155deg, ${pal.from} 0%, ${pal.via} 52%, ${pal.to} 100%)`,
      }}
      title={player?.name}
      aria-label={player?.name || 'Player silhouette'}
    >
      {/* Subtle rim glow behind head */}
      <div
        className="pointer-events-none absolute -top-2 h-3/5 w-3/5 rounded-full opacity-25 blur-md"
        style={{ backgroundColor: pal.accent }}
      />
      {/* Stylized broadcast cricketer bust silhouette */}
      <svg
        viewBox="0 0 100 120"
        className="h-full w-full"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`jersey-${player?.id || 'def'}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pal.accent} stopOpacity="0.45" />
            <stop offset="100%" stopColor={pal.accent} stopOpacity="0.14" />
          </linearGradient>
        </defs>
        {/* Shoulders & jersey */}
        <path
          d="M6 122 C8 88, 28 74, 50 74 C72 74, 92 88, 94 122 Z"
          fill={`url(#jersey-${player?.id || 'def'})`}
        />
        {/* Collar V */}
        <path
          d="M36 76 L50 94 L64 76"
          fill="none"
          stroke={pal.accent}
          strokeOpacity="0.7"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        {/* Neck */}
        <rect x="42" y="59" width="16" height="17" rx="6" fill={pal.accent} fillOpacity="0.28" />
        {/* Head */}
        <ellipse cx="50" cy="42" rx="19" ry="22" fill={pal.accent} fillOpacity="0.34" />
        {/* Hair/cap rim */}
        <path
          d="M32 37 C32 21, 68 21, 68 37 C63 29, 37 29, 32 37 Z"
          fill={pal.accent}
          fillOpacity="0.5"
        />
      </svg>
      {/* Crisp initials plate at lower chest */}
      <span
        className="absolute bottom-[8%] rounded-md border px-1.5 py-0.5 font-display font-black tracking-wider text-white/95 shadow-sm backdrop-blur-[2px]"
        style={{
          fontSize: `${fontSize}px`,
          lineHeight: 1,
          borderColor: `${pal.accent}66`,
          backgroundColor: 'rgba(6, 10, 20, 0.72)',
        }}
      >
        {initials}
      </span>
    </div>
  );
}
