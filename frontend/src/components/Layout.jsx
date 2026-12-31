import { Link, useLocation } from 'react-router-dom';

function ArenaCrestLogo() {
  return (
    <svg
      viewBox="0 0 44 44"
      className="h-11 w-11 shrink-0 drop-shadow-[0_6px_18px_rgba(223,180,98,0.38)] transition-transform duration-300 ease-out group-hover:scale-105"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="crestGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff2cf" />
          <stop offset="45%" stopColor="#dfb462" />
          <stop offset="100%" stopColor="#9f6e20" />
        </linearGradient>
        <linearGradient id="crestNavy" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#152546" />
          <stop offset="60%" stopColor="#0b1325" />
          <stop offset="100%" stopColor="#060a14" />
        </linearGradient>
        <linearGradient id="crestShine" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Outer metallic champagne shield */}
      <path
        d="M22 2.5L38 8.2V21.5C38 30.8 31.1 37.9 22 41.5C12.9 37.9 6 30.8 6 21.5V8.2L22 2.5Z"
        fill="url(#crestNavy)"
        stroke="url(#crestGold)"
        strokeWidth="2.2"
      />

      {/* Inner hairline border */}
      <path
        d="M22 6L34.5 10.4V21.2C34.5 28.6 29.1 34.4 22 37.6C14.9 34.4 9.5 28.6 9.5 21.2V10.4L22 6Z"
        fill="none"
        stroke="url(#crestGold)"
        strokeOpacity="0.32"
        strokeWidth="0.9"
      />

      {/* Subtle diagonal glass sheen */}
      <path
        d="M22 6L10 10.4V21.2C10 26 12.2 30.2 15.8 33.4L22 6Z"
        fill="url(#crestShine)"
      />

      {/* Tiny crown accent above stumps */}
      <path
        d="M17.2 13.8L18.4 10.6L22 12.7L25.6 10.6L26.8 13.8Z"
        fill="url(#crestGold)"
      />

      {/* Three sleek cricket stumps */}
      <rect x="16.4" y="16.6" width="2.1" height="14.2" rx="1" fill="url(#crestGold)" />
      <rect x="20.95" y="15.8" width="2.1" height="15" rx="1" fill="url(#crestGold)" />
      <rect x="25.5" y="16.6" width="2.1" height="14.2" rx="1" fill="url(#crestGold)" />

      {/* Bails */}
      <rect x="16.2" y="15.2" width="11.6" height="1.35" rx="0.65" fill="#fff2cf" />

      {/* Gleaming cricket ball / gavel strike dot */}
      <circle cx="22" cy="31.5" r="3.1" fill="url(#crestGold)" stroke="#060a14" strokeWidth="1" />
      <path d="M20.2 30.3C21.2 31.1 22.8 31.9 23.8 32.7" stroke="#060a14" strokeWidth="0.8" strokeLinecap="round" />
    </svg>
  );
}

export function Layout({ children }) {
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  const isInRoom = pathname.startsWith('/room/');
  const isDashboard = pathname.startsWith('/dashboard');

  return (
    <div className={`relative flex min-h-screen flex-col text-[#f1f5f9] ${isHome ? 'bg-[#070b12]' : 'bg-[#060a14]'}`}>
      {/* True edge-to-edge full-screen stadium backdrop on Home (behind header, hero & footer!) */}
      {isHome && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src="/images/stadium-bg.jpg"
            alt="Cricket Stadium"
            className="h-full w-full object-cover object-center brightness-[0.82] contrast-[1.04] saturate-[1.05]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070b12]/72 via-[#070b12]/34 to-[#070b12]/16" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070b12]/72 via-transparent to-[#070b12]/48" />
        </div>
      )}

      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md ${
          isHome
            ? 'border-white/[0.08] bg-[#070b12]/25'
            : 'border-[#94b3e0]/12 bg-[#060a14]/78 backdrop-blur-xl'
        }`}
      >
        <div className="mx-auto flex h-[70px] max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="group flex items-center gap-3 text-white">
            <ArenaCrestLogo />
            <div className="leading-none">
              <div className="font-display text-[15px] font-extrabold tracking-[0.07em] text-[#f8fafc] sm:text-[17px]">
                CRICKET <span className="text-champagne">AUCTION</span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.3em] text-[#9fb2cc] sm:text-[10px]">
                <span className="h-[1px] w-4 bg-gradient-to-r from-[#dfb462] to-transparent" />
                Arena • T20 Hall
              </div>
            </div>
          </Link>

          {isInRoom ? (
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl border border-[#94b3e0]/22 bg-[#111b30]/85 px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-[#cbd5e1] transition hover:border-[#dfb462]/45 hover:text-[#f6e2b3]"
            >
              <span>←</span>
              Leave Room
            </Link>
          ) : isDashboard ? (
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-xl border border-[#94b3e0]/20 bg-[#0b1221]/80 px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-[#9fb2cc] transition hover:border-[#dfb462]/40 hover:text-white"
            >
              <span>←</span>
              Home
            </Link>
          ) : null}
        </div>
      </header>

      <main className="relative z-10 flex flex-1 flex-col">{children}</main>

      <footer
        className={`relative z-10 border-t py-3.5 ${
          isHome
            ? 'border-white/[0.08] bg-[#070b12]/25 backdrop-blur-md'
            : 'border-[#94b3e0]/10 bg-[#050810]'
        }`}
      >
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-1 px-4 text-xs text-[#6f85a6] sm:flex-row sm:px-6">
          <span>Cricket Auction Arena — Private Multiplayer T20 Auctions</span>
          <span>479 Real IPL Players • 22 Sets • 11 Franchises</span>
        </div>
      </footer>
    </div>
  );
}
