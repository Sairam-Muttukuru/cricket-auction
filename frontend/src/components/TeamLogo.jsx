import { useState } from 'react';

const SIZE_CLASSES = {
  xs: 'h-6 w-6 rounded-md p-0.5',
  sm: 'h-8 w-8 rounded-lg p-1',
  md: 'h-10 w-10 rounded-xl p-1',
  lg: 'h-14 w-14 rounded-2xl p-1.5',
  xl: 'h-16 w-16 rounded-2xl p-2',
  '2xl': 'h-24 w-24 rounded-2xl p-2.5 sm:h-28 sm:w-28',
  '3xl': 'h-28 w-28 rounded-3xl p-3 sm:h-32 sm:w-32',
};

/**
 * Displays an authentic IPL franchise logo inside a clean soft-lit crest badge
 * so both dark and light emblem colors stay crisp against the royal navy UI.
 */
export function TeamLogo({ team, teamId, code, color, logo, size = 'md', className = '' }) {
  const [imgFailed, setImgFailed] = useState(false);

  const resolvedId = team?.id || teamId || (team?.code || code || '').toLowerCase();
  const resolvedCode = team?.code || code || resolvedId.toUpperCase();
  const resolvedColor = team?.color || color || '#dfb462';
  const resolvedSrc = logo || team?.logo || (resolvedId ? `/logos/${resolvedId}.png` : '');
  const sizeCls = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-white/15 bg-gradient-to-br from-white/95 to-slate-100/90 shadow-md ${sizeCls} ${className}`}
      style={{
        boxShadow: `0 6px 18px -6px ${resolvedColor}55`,
      }}
      title={team?.name || resolvedCode}
    >
      {resolvedSrc && !imgFailed ? (
        <img
          src={resolvedSrc}
          alt={team?.name || resolvedCode}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
        />
      ) : (
        <span
          className="text-[10px] font-black leading-none text-slate-900"
          style={{ color: resolvedColor }}
        >
          {resolvedCode}
        </span>
      )}
    </div>
  );
}
