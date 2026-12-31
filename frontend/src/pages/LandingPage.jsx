import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DEFAULT_AUCTION_CONFIG, formatInr } from '@cricket-auction/shared';

const LEGENDS = [
  {
    rank: '01',
    name: 'Sachin Tendulkar',
    short: 'Sachin',
    title: 'Master Blaster',
    country: 'IND',
    stat: '100 Int’l Centuries',
    role: 'Batter',
    photo: '/images/legends/sachin.jpg',
    bid: '₹24.0 Cr',
  },
  {
    rank: '02',
    name: 'MS Dhoni',
    short: 'Dhoni',
    title: 'Captain Cool',
    country: 'IND',
    stat: '3 ICC Trophies',
    role: 'WK-Batter',
    photo: '/images/legends/dhoni.jpg',
    bid: '₹22.5 Cr',
  },
  {
    rank: '03',
    name: 'Virat Kohli',
    short: 'Kohli',
    title: 'The King',
    country: 'IND',
    stat: '9,346 IPL Runs',
    role: 'Batter',
    photo: '/images/virat.jpg',
    bid: '₹21.0 Cr',
  },
  {
    rank: '04',
    name: 'Ricky Ponting',
    short: 'Ponting',
    title: 'Punter',
    country: 'AUS',
    stat: '2× WC Captain',
    role: 'Batter',
    photo: '/images/legends/ponting.jpg',
    bid: '₹19.5 Cr',
  },
  {
    rank: '05',
    name: 'Shane Warne',
    short: 'Warne',
    title: 'Spin King',
    country: 'AUS',
    stat: '1,001 Int’l Wkts',
    role: 'Leg-Spinner',
    photo: '/images/legends/warne.jpg',
    bid: '₹20.0 Cr',
  },
];

const AMBIENT_MOTES = [
  { top: '16%', left: '8%', size: 'h-1.5 w-1.5', x: '10px', y: '-26px', dur: '8s', delay: '0s' },
  { top: '72%', left: '14%', size: 'h-1 w-1', x: '-14px', y: '-22px', dur: '10s', delay: '1.2s' },
  { top: '28%', left: '46%', size: 'h-1.5 w-1.5', x: '16px', y: '-30px', dur: '11s', delay: '0.6s' },
  { top: '80%', left: '52%', size: 'h-1 w-1', x: '-10px', y: '-24px', dur: '9s', delay: '2.1s' },
  { top: '18%', left: '88%', size: 'h-2 w-2', x: '-16px', y: '-32px', dur: '12s', delay: '0.8s' },
  { top: '64%', left: '92%', size: 'h-1 w-1', x: '12px', y: '-20px', dur: '9.5s', delay: '1.7s' },
];

const CYCLE_MS = 4000;

// Wrap index offset into [-2, -1, 0, +1, +2] for circular 5-card fanned deck
function getRelativeOffset(index, activeIndex, total) {
  let diff = index - activeIndex;
  if (diff > total / 2) diff -= total;
  if (diff < -total / 2) diff += total;
  return diff;
}

function LegendsCardDeck() {
  const [activeIdx, setActiveIdx] = useState(2); // Start with Kohli center or Dhoni/Sachin
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % LEGENDS.length);
    }, CYCLE_MS);
    return () => clearInterval(id);
  }, [paused, activeIdx]);

  const goPrev = () => setActiveIdx((prev) => (prev - 1 + LEGENDS.length) % LEGENDS.length);
  const goNext = () => setActiveIdx((prev) => (prev + 1) % LEGENDS.length);

  return (
    <div
      className="anim-rise anim-delay-3 relative mx-auto w-full max-w-xl select-none lg:max-w-none"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Subtle auction gavel glow behind the fanned cards */}
      <div className="pointer-events-none absolute inset-x-6 top-6 bottom-12 overflow-hidden rounded-[2.5rem] opacity-30">
        <img
          src="/images/gavel.jpg"
          alt=""
          aria-hidden="true"
          className="anim-ken-burns h-full w-full object-cover object-center brightness-75 saturate-50"
        />
        <div className="absolute inset-0 bg-[#0b1a36]/60 mix-blend-color" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_18%,#060a14_78%)]" />
      </div>

      {/* Diffused warm champagne + royal blue halo */}
      <div className="anim-drift-a pointer-events-none absolute left-1/2 top-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#dfb462]/14 blur-[95px]" />

      {/* Top deck header */}
      <div className="relative z-20 mb-4 flex items-center justify-center gap-3">
        <span className="h-[1px] w-10 bg-gradient-to-r from-transparent to-[#dfb462]/60" />
        <span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.26em] text-[#ebd094]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#dfb462]" />
          Hall of Legends • Collectible Cards
        </span>
        <span className="h-[1px] w-10 bg-gradient-to-l from-transparent to-[#dfb462]/60" />
      </div>

      {/* 3D Fanned Trading Card Stage */}
      <div
        className="relative mx-auto h-[375px] w-full sm:h-[415px]"
        style={{ perspective: '1400px' }}
      >
        {LEGENDS.map((p, idx) => {
          const offset = getRelativeOffset(idx, activeIdx, LEGENDS.length);
          const abs = Math.abs(offset);
          const isActive = offset === 0;

          // Responsive horizontal fan spread & graceful depth stacking
          const translateX = offset * 102;
          const translateY = abs === 0 ? 0 : abs === 1 ? 18 : 40;
          const rotateZ = offset * 7;
          const rotateY = offset * -14;
          const scale = abs === 0 ? 1 : abs === 1 ? 0.86 : 0.72;
          const opacity = abs === 0 ? 1 : abs === 1 ? 0.86 : 0.56;
          const zIndex = 30 - abs * 10;

          return (
            <button
              key={p.rank}
              type="button"
              onClick={() => setActiveIdx(idx)}
              aria-label={`Focus ${p.name} card`}
              className="group absolute left-1/2 top-2 -ml-[112px] h-[340px] w-[224px] rounded-[1.5rem] text-left focus:outline-none sm:-ml-[128px] sm:h-[380px] sm:w-[256px]"
              style={{
                zIndex,
                opacity,
                transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale}) rotateY(${rotateY}deg) rotateZ(${rotateZ}deg)`,
                transition: 'transform 750ms cubic-bezier(0.22, 1, 0.36, 1), opacity 600ms ease, box-shadow 600ms ease, filter 600ms ease',
                filter: isActive ? 'brightness(1)' : `brightness(${abs === 1 ? 0.78 : 0.6}) saturate(0.8)`,
              }}
            >
              {/* Metallic Gold Trading Card Frame */}
              <div
                className={`relative h-full w-full overflow-hidden rounded-[1.5rem] border bg-gradient-to-b from-[#172747] via-[#0b1221] to-[#060a14] ${
                  isActive
                    ? 'card-foil border-[#ebd094]/80 shadow-[0_28px_70px_-14px_rgba(0,0,0,0.95),0_0_40px_-12px_rgba(223,180,98,0.48)]'
                    : 'border-[#94b3e0]/28 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.9)] group-hover:border-[#dfb462]/55'
                }`}
              >
                {/* Full-bleed player portrait */}
                <img
                  src={p.photo}
                  alt={p.name}
                  className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                />

                {/* Royal stadium rim & bottom caption gradient */}
                <div className="pointer-events-none absolute inset-0 bg-[#0b1a36]/14 mix-blend-multiply" />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050811] via-[#050811]/38 to-transparent" />
                <div className="pointer-events-none absolute inset-0 rounded-[1.5rem] ring-1 ring-inset ring-white/10" />

                {/* Top corner pills: Rank & Country */}
                <div className="absolute left-3 right-3 top-3 flex items-center justify-between">
                  <span
                    className={`rounded-lg border px-2 py-0.5 font-mono text-[10px] font-black tracking-wider backdrop-blur-md ${
                      isActive
                        ? 'border-[#f6e2b3]/50 bg-[#060a14]/75 text-[#f6e2b3]'
                        : 'border-white/15 bg-[#060a14]/65 text-[#cbd5e1]'
                    }`}
                  >
                    #{p.rank}
                  </span>
                  <span className="rounded-lg border border-white/15 bg-[#060a14]/68 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#e2e8f0] backdrop-blur-md">
                    {p.country}
                  </span>
                </div>

                {/* Bottom Card Identity + Valuation */}
                <div className="absolute inset-x-0 bottom-0 p-4">
                  <div className="flex items-center gap-1.5">
                    <span className="h-[1px] w-3 bg-[#dfb462]" />
                    <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#ebd094]">
                      {p.title}
                    </span>
                  </div>

                  <div className="mt-1 font-display text-lg font-extrabold leading-tight tracking-tight text-white sm:text-xl">
                    {p.name}
                  </div>

                  <div className="mt-0.5 text-[11px] font-medium text-[#b6c3d8]">
                    {p.role} • {p.stat}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-white/12 pt-2.5">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#9fb2cc]">
                      Icon Value
                    </span>
                    <span className="text-champagne font-display text-base font-extrabold tabular-nums sm:text-lg">
                      {p.bid}
                    </span>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Sleek Controls + Card Pips */}
      <div className="relative z-30 mt-2 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous legend card"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#94b3e0]/22 bg-[#0b1221]/80 text-[#cbd5e1] backdrop-blur-md transition hover:scale-105 hover:border-[#dfb462]/60 hover:text-[#f6e2b3]"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <div className="flex items-center gap-2">
          {LEGENDS.map((p, idx) => {
            const isActive = idx === activeIdx;
            return (
              <button
                key={p.rank}
                type="button"
                onClick={() => setActiveIdx(idx)}
                aria-label={`Select ${p.short}`}
                className={`relative h-1.5 overflow-hidden rounded-full transition-all duration-300 ${
                  isActive ? 'w-10 bg-[#94b3e0]/25' : 'w-2 bg-[#94b3e0]/30 hover:bg-[#dfb462]/60'
                }`}
              >
                {isActive && (
                  <span
                    key={`pip-${activeIdx}-${paused}`}
                    className={`block h-full w-full bg-gradient-to-r from-[#f6e2b3] to-[#c8963e] ${
                      paused ? 'opacity-60' : 'anim-progress'
                    }`}
                    style={{ animationDuration: `${CYCLE_MS}ms` }}
                  />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={goNext}
          aria-label="Next legend card"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#94b3e0]/22 bg-[#0b1221]/80 text-[#cbd5e1] backdrop-blur-md transition hover:scale-105 hover:border-[#dfb462]/60 hover:text-[#f6e2b3]"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function LandingPage() {
  return (
    <section className="arena-grid relative flex flex-1 items-center overflow-hidden">
      {/* Living diffused royal-navy & champagne spotlights */}
      <div className="anim-drift-a pointer-events-none absolute left-[10%] top-[6%] h-[28rem] w-[28rem] rounded-full bg-[#1e3a6d]/34 blur-[130px]" />
      <div className="anim-drift-b pointer-events-none absolute bottom-[4%] right-[6%] h-[26rem] w-[26rem] rounded-full bg-[#c8963e]/14 blur-[130px]" />

      {/* Ultra-subtle floating golden stadium motes */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {AMBIENT_MOTES.map((m, i) => (
          <span
            key={i}
            className={`anim-mote absolute rounded-full bg-[#ebd094] ${m.size}`}
            style={{
              top: m.top,
              left: m.left,
              '--m-x': m.x,
              '--m-y': m.y,
              '--m-dur': m.dur,
              '--m-delay': m.delay,
            }}
          />
        ))}
      </div>

      <div className="relative mx-auto grid w-full max-w-7xl items-center gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-12 lg:gap-8">
        {/* Left: Crisp flagship intro */}
        <div className="lg:col-span-5">
          <div className="anim-rise anim-delay-1 inline-flex items-center gap-2 rounded-full border border-[#dfb462]/28 bg-[#dfb462]/[0.07] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ebd094] backdrop-blur-sm">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#dfb462]" />
            Online Multiplayer T20 Auction
          </div>

          <h1 className="anim-rise anim-delay-2 mt-5 font-display text-4xl font-extrabold leading-[1.06] tracking-[-0.025em] text-[#f8fafc] sm:text-5xl lg:text-[3.4rem]">
            Step up to the table.
            <br />
            <span className="text-champagne-animated">Raise your paddle.</span>
          </h1>

          <p className="anim-rise anim-delay-3 mt-5 max-w-lg text-base leading-relaxed text-[#b6c3d8] sm:text-[1.05rem]">
            Host real-time private IPL &amp; T20 player auctions with your friends — featuring all 11 franchises, 240 real Cricsheet players, FIFO bid priority, live text &amp; voice chat, and smart squad auto-fill.
          </p>

          <div className="anim-rise anim-delay-4 mt-7 flex flex-wrap items-center gap-3.5">
            <Link
              to="/dashboard"
              className="btn-sheen group inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] px-7 py-3.5 text-sm font-extrabold uppercase tracking-[0.1em] text-[#0b1221] shadow-[0_14px_40px_-10px_rgba(223,180,98,0.52)] transition-all duration-300 ease-out hover:scale-[1.03] hover:shadow-[0_18px_46px_-10px_rgba(223,180,98,0.72)] active:scale-[0.98]"
            >
              Enter Auction Arena
              <span className="transition-transform duration-300 ease-out group-hover:translate-x-1">
                →
              </span>
            </Link>
          </div>

          {/* Unified frosted stat bar */}
          <dl className="anim-rise anim-delay-5 mt-8 grid max-w-md grid-cols-3 divide-x divide-[#94b3e0]/14 overflow-hidden rounded-2xl border border-[#94b3e0]/16 bg-[#0b1221]/65 backdrop-blur-md">
            <div className="px-4 py-3.5">
              <dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#8da3c4]">
                Starting Purse
              </dt>
              <dd className="mt-1 font-display text-lg font-bold tracking-tight text-[#ebd094]">
                {formatInr(DEFAULT_AUCTION_CONFIG.startingPurse)}
              </dd>
            </div>
            <div className="px-4 py-3.5">
              <dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#8da3c4]">
                Player Pool
              </dt>
              <dd className="mt-1 font-display text-lg font-bold tracking-tight text-[#f8fafc]">
                240 Real
              </dd>
            </div>
            <div className="px-4 py-3.5">
              <dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#8da3c4]">
                Franchises
              </dt>
              <dd className="mt-1 font-display text-lg font-bold tracking-tight text-[#f8fafc]">
                2–11 Teams
              </dd>
            </div>
          </dl>
        </div>

        {/* Right: Animated 3D Fanned Collectible Legends Deck */}
        <div className="lg:col-span-7">
          <LegendsCardDeck />
        </div>
      </div>
    </section>
  );
}
