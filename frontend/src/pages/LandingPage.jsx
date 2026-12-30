import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DEFAULT_AUCTION_CONFIG, formatInr } from '@cricket-auction/shared';

const SPOTLIGHT_PLAYERS = [
  {
    lot: '01',
    name: 'Virat Kohli',
    meta: 'India • Batter',
    photo: '/images/virat.jpg',
    bid: '₹16.4 Cr',
    status: 'Going Once',
    team: 'Royal Titans',
  },
  {
    lot: '02',
    name: 'Jasprit Bumrah',
    meta: 'India • Pace Bowler',
    photo: '/images/bumrah.jpg',
    bid: '₹18.2 Cr',
    status: 'Bidding War',
    team: 'Metro Warriors',
  },
  {
    lot: '03',
    name: 'Rohit Sharma',
    meta: 'India • Opener',
    photo: '/images/rohit.jpg',
    bid: '₹14.8 Cr',
    status: 'Highest Bid',
    team: 'Coastal Kings',
  },
  {
    lot: '04',
    name: 'Hardik Pandya',
    meta: 'India • All-Rounder',
    photo: '/images/hardik.jpg',
    bid: '₹15.6 Cr',
    status: 'Going Twice',
    team: 'Deccan Strikers',
  },
];

const CYCLE_MS = 4600;

function HeroShowcase() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [paused, setPaused] = useState(false);

  const player = SPOTLIGHT_PLAYERS[activeIdx];

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % SPOTLIGHT_PLAYERS.length);
    }, CYCLE_MS);
    return () => clearInterval(id);
  }, [paused, activeIdx]);

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 5, y: px * 6 });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
    setPaused(false);
  };

  return (
    <div
      className="anim-rise anim-delay-3 relative mx-auto w-full max-w-lg lg:max-w-none"
      style={{ perspective: '1200px' }}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={handleMouseLeave}
    >
      {/* Cohesive royal blue + subtle champagne rim glow */}
      <div className="anim-drift-a pointer-events-none absolute -inset-7 rounded-[2.5rem] bg-gradient-to-tr from-[#1d3f7a]/35 via-[#dfb462]/10 to-[#163264]/30 blur-3xl" />

      {/* Glassmorphic navy stage shell */}
      <div
        className="relative overflow-hidden rounded-[2rem] border border-[#94b3e0]/20 bg-[#0b1221] shadow-[0_32px_90px_-24px_rgba(2,6,16,0.95)] transition-transform duration-500 ease-out"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
        }}
      >
        <div className="relative h-[400px] w-full overflow-hidden sm:h-[440px]">
          {/* Gavel backdrop tinted cleanly into midnight royal navy */}
          <img
            src="/images/gavel.jpg"
            alt="Black and gold auction gavel"
            className="anim-ken-burns h-full w-full object-cover object-center opacity-45 brightness-[0.82] contrast-[1.08] saturate-[0.75]"
          />

          {/* Layered royal-navy vignettes for unified studio lighting */}
          <div className="absolute inset-0 bg-[#0b1a36]/45 mix-blend-color" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060a14] via-[#0b1221]/45 to-[#0b1221]/65" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#060a14]/82 via-transparent to-[#060a14]/55" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_26%_65%,rgba(223,180,98,0.16),transparent_52%)]" />

          {/* Top broadcast pills */}
          <div className="absolute left-5 right-5 top-5 flex items-center justify-between">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#f43f5e]/30 bg-[#060a14]/65 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#fecdd3] backdrop-blur-md">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#f43f5e]" />
              Live on the Block
            </span>
            <span className="rounded-full border border-[#dfb462]/30 bg-[#060a14]/65 px-3 py-1 font-mono text-[11px] font-semibold text-[#ebd094] backdrop-blur-md">
              LOT #{player.lot}
            </span>
          </div>

          {/* Spotlight content */}
          <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-4">
            {/* Featured real player portrait */}
            <div
              key={player.name}
              className="anim-player-reveal relative w-40 shrink-0 overflow-hidden rounded-2xl border border-[#dfb462]/45 bg-[#0b1221] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.95)] sm:w-52"
            >
              <div className="relative h-52 w-full sm:h-64">
                <img
                  src={player.photo}
                  alt={player.name}
                  className="h-full w-full object-cover object-top brightness-[0.93] contrast-[1.06] saturate-[0.86]"
                />
                {/* Soft midnight-blue tint so jerseys harmonize with the hall */}
                <div className="pointer-events-none absolute inset-0 bg-[#0c1d3d]/18 mix-blend-multiply" />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060a14] via-[#060a14]/30 to-transparent" />
              </div>

              <div className="absolute inset-x-0 bottom-0 p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#ebd094]">
                  {player.meta}
                </div>
                <div className="mt-0.5 font-display text-base font-extrabold leading-tight tracking-tight text-[#f8fafc] sm:text-lg">
                  {player.name}
                </div>
              </div>
            </div>

            {/* Right column: cohesive player selector + champagne glass bid readout */}
            <div className="flex flex-1 flex-col items-end gap-3.5">
              <div className="flex items-center gap-2">
                {SPOTLIGHT_PLAYERS.map((p, idx) => {
                  const isActive = idx === activeIdx;
                  return (
                    <button
                      key={p.lot}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      aria-label={`Preview ${p.name}`}
                      className={`relative h-11 w-11 overflow-hidden rounded-full border-2 bg-[#0b1221] transition-all duration-300 ease-out sm:h-12 sm:w-12 ${
                        isActive
                          ? 'scale-110 border-[#dfb462] shadow-[0_0_0_3px_rgba(223,180,98,0.18)]'
                          : 'border-[#94b3e0]/25 opacity-60 grayscale-[25%] hover:scale-105 hover:border-[#ebd094]/60 hover:opacity-100 hover:grayscale-0'
                      }`}
                    >
                      <img
                        src={p.photo}
                        alt={p.name}
                        className="h-full w-full object-cover object-top brightness-95 saturate-[0.82]"
                      />
                    </button>
                  );
                })}
              </div>

              {/* Frosted navy & champagne bid card */}
              <div
                key={`bid-${player.lot}`}
                className="anim-player-reveal w-full max-w-[235px] overflow-hidden rounded-2xl border border-[#94b3e0]/18 bg-[#0b1221]/78 p-4 text-right shadow-2xl backdrop-blur-xl"
              >
                <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#b6c3d8]">
                  {player.status}
                </div>
                <div className="text-champagne mt-1 font-display text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">
                  {player.bid}
                </div>
                <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[11px] font-medium text-[#cbd5e1]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#dfb462]" />
                  {player.team} leading
                </div>

                {/* Single-accent champagne cycle progress bar */}
                <div className="mt-3 h-[2px] w-full overflow-hidden rounded-full bg-[#94b3e0]/15">
                  <div
                    key={`bar-${activeIdx}-${paused}`}
                    className={`h-full w-full bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] ${
                      paused ? 'opacity-30' : 'anim-progress'
                    }`}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  return (
    <section className="arena-grid relative flex flex-1 items-center overflow-hidden">
      {/* Subtle royal-blue & champagne ambient lights */}
      <div className="anim-drift-a pointer-events-none absolute left-[12%] top-[6%] h-[28rem] w-[28rem] rounded-full bg-[#1e3a6d]/30 blur-[130px]" />
      <div className="anim-drift-b pointer-events-none absolute bottom-[4%] right-[8%] h-[26rem] w-[26rem] rounded-full bg-[#c8963e]/12 blur-[130px]" />

      <div className="relative mx-auto grid w-full max-w-7xl items-center gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-12 lg:gap-14">
        {/* Left: Crisp editorial introduction */}
        <div className="lg:col-span-6">
          <div className="anim-rise anim-delay-1 inline-flex items-center gap-2 rounded-full border border-[#dfb462]/28 bg-[#dfb462]/[0.07] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ebd094] backdrop-blur-sm">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#dfb462]" />
            Online Multiplayer T20 Auction
          </div>

          <h1 className="anim-rise anim-delay-2 mt-5 font-display text-4xl font-extrabold leading-[1.07] tracking-[-0.02em] text-[#f8fafc] sm:text-5xl lg:text-[3.55rem]">
            Step up to the table.
            <br />
            <span className="text-champagne">Raise your paddle.</span>
          </h1>

          <p className="anim-rise anim-delay-3 mt-5 max-w-xl text-base leading-relaxed text-[#b6c3d8] sm:text-[1.06rem]">
            Host real-time private T20 player auctions with your friends — complete with synchronized bidding, automatic purse tracking, live countdown timers, and Playing XI validation.
          </p>

          <div className="anim-rise anim-delay-4 mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              to="/dashboard"
              className="btn-sheen group inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] px-7 py-3.5 text-sm font-extrabold uppercase tracking-[0.1em] text-[#0b1221] shadow-[0_14px_40px_-10px_rgba(223,180,98,0.5)] transition-all duration-300 ease-out hover:scale-[1.03] hover:shadow-[0_18px_46px_-10px_rgba(223,180,98,0.68)] active:scale-[0.98]"
            >
              Enter Auction Arena
              <span className="transition-transform duration-300 ease-out group-hover:translate-x-1">
                →
              </span>
            </Link>
          </div>

          {/* Harmonized unified glass stat bar */}
          <dl className="anim-rise anim-delay-5 mt-9 grid max-w-lg grid-cols-3 divide-x divide-[#94b3e0]/14 overflow-hidden rounded-2xl border border-[#94b3e0]/16 bg-[#0b1221]/65 backdrop-blur-md">
            <div className="px-4 py-3.5 sm:px-5">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8da3c4]">
                Starting Purse
              </dt>
              <dd className="mt-1 font-display text-lg font-bold tracking-tight text-[#ebd094] sm:text-xl">
                {formatInr(DEFAULT_AUCTION_CONFIG.startingPurse)}
              </dd>
            </div>
            <div className="px-4 py-3.5 sm:px-5">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8da3c4]">
                Squad Size
              </dt>
              <dd className="mt-1 font-display text-lg font-bold tracking-tight text-[#f8fafc] sm:text-xl">
                {DEFAULT_AUCTION_CONFIG.minSquadSize}–{DEFAULT_AUCTION_CONFIG.maxSquadSize}
              </dd>
            </div>
            <div className="px-4 py-3.5 sm:px-5">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8da3c4]">
                Overseas XI
              </dt>
              <dd className="mt-1 font-display text-lg font-bold tracking-tight text-[#f8fafc] sm:text-xl">
                Max {DEFAULT_AUCTION_CONFIG.maxOverseasInXi}
              </dd>
            </div>
          </dl>
        </div>

        {/* Right: Cohesive midnight-navy & champagne showcase */}
        <div className="lg:col-span-6">
          <HeroShowcase />
        </div>
      </div>
    </section>
  );
}
