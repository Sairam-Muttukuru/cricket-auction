import { Link } from 'react-router-dom';
import { IPL_TEAMS } from '@cricket-auction/shared';
import { TeamLogo } from '../components/TeamLogo.jsx';

const LEGENDS = [
  {
    name: 'Sachin Tendulkar',
    photo: '/images/legends/sachin.jpg',
    ring: 'hover:border-[#fb923c] hover:shadow-[0_20px_50px_-14px_rgba(251,146,60,0.6)]',
  },
  {
    name: 'MS Dhoni',
    photo: '/images/legends/dhoni.jpg',
    ring: 'hover:border-[#facc15] hover:shadow-[0_20px_50px_-14px_rgba(250,204,21,0.6)]',
  },
  {
    name: 'Virat Kohli',
    photo: '/images/virat.jpg',
    ring: 'hover:border-[#34d399] hover:shadow-[0_20px_50px_-14px_rgba(52,211,153,0.6)]',
  },
  {
    name: 'Ricky Ponting',
    photo: '/images/legends/ponting.jpg',
    ring: 'hover:border-[#38bdf8] hover:shadow-[0_20px_50px_-14px_rgba(56,189,248,0.6)]',
  },
  {
    name: 'Shane Warne',
    photo: '/images/legends/warne.jpg',
    ring: 'hover:border-[#a78bfa] hover:shadow-[0_20px_50px_-14px_rgba(167,139,250,0.6)]',
  },
];

export function LandingPage() {
  return (
    <section className="relative flex flex-1 flex-col justify-center overflow-hidden bg-[#041f1c]">
      {/* Real full-bleed Cricket Stadium Background (Narendra Modi Stadium) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src="/images/stadium-bg.jpg"
          alt="Cricket Stadium"
          className="anim-ken-burns h-full w-full object-cover object-center brightness-[0.68] saturate-[1.15]"
        />
        {/* Fresh Emerald + Sunset Teal Atmosphere Wash (keeps ground clearly visible!) */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#04241e]/82 via-[#052626]/48 to-[#031514]/88" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(251,146,60,0.18),transparent_58%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,rgba(16,185,129,0.22),transparent_62%)]" />
      </div>

      {/* Minimal, Image-First Content */}
      <div className="relative mx-auto flex w-full max-w-7xl flex-col items-center px-4 py-6 text-center sm:px-6">
        <h1 className="anim-rise anim-delay-1 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.025em] text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.55)] sm:text-5xl lg:text-6xl">
          Cricket{' '}
          <span className="bg-gradient-to-r from-[#fde047] via-[#fb923c] to-[#f97316] bg-clip-text text-transparent">
            Auction
          </span>{' '}
          Arena
        </h1>

        <p className="anim-rise anim-delay-2 mt-2.5 text-sm font-medium tracking-wide text-emerald-100/90 drop-shadow sm:text-base">
          Play live T20 auctions with friends.
        </p>

        <Link
          to="/dashboard"
          className="btn-sheen anim-rise anim-delay-3 group mt-5 inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#10b981] via-[#34d399] to-[#facc15] px-8 py-3.5 text-sm font-extrabold uppercase tracking-[0.1em] text-[#04221d] shadow-[0_14px_40px_-8px_rgba(16,185,129,0.65)] transition-all duration-300 hover:scale-[1.04] hover:shadow-[0_18px_48px_-8px_rgba(250,204,21,0.65)] active:scale-[0.98]"
        >
          Enter Arena
          <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
        </Link>

        {/* 5 Clean Image-Only Legend Portrait Cards */}
        <div className="mt-8 grid w-full grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
          {LEGENDS.map((p, idx) => (
            <div
              key={p.name}
              className="anim-rise"
              style={{ animationDelay: `${220 + idx * 80}ms` }}
            >
              <div
                className={`group relative overflow-hidden rounded-2xl border-2 border-white/20 bg-[#051a18]/75 shadow-[0_18px_42px_-12px_rgba(0,0,0,0.75)] backdrop-blur-sm transition-all duration-500 ease-out hover:-translate-y-2 ${p.ring}`}
              >
                <div className="relative h-[200px] w-full overflow-hidden sm:h-[225px] lg:h-[245px]">
                  <img
                    src={p.photo}
                    alt={p.name}
                    className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#031514]/95 via-[#031514]/50 to-transparent" />
                  <h2 className="absolute inset-x-0 bottom-3 px-3 text-center font-display text-sm font-bold tracking-tight text-white drop-shadow sm:text-[15px]">
                    {p.name}
                  </h2>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Clean 11 Franchise Logos Row */}
        <div className="anim-rise anim-delay-5 mt-6 flex flex-wrap items-center justify-center gap-2.5 rounded-full border border-white/15 bg-[#041d1b]/65 px-5 py-2 backdrop-blur-md">
          {IPL_TEAMS.map((t) => (
            <Link
              key={t.id}
              to="/dashboard"
              title={t.name}
              className="transition-transform duration-200 hover:scale-125"
            >
              <TeamLogo team={t} size="sm" />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
