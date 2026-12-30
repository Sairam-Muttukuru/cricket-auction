import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DEFAULT_AUCTION_CONFIG, formatInr } from '@cricket-auction/shared';

const LEGENDS = [
  {
    rank: '01',
    name: 'Sachin Tendulkar',
    short: 'Sachin',
    title: 'Master Blaster',
    country: 'India',
    stat: '100 Int’l Centuries',
    photo: '/images/legends/sachin.jpg',
    bid: '₹24.0 Cr',
    status: 'All-Time Icon',
  },
  {
    rank: '02',
    name: 'MS Dhoni',
    short: 'Dhoni',
    title: 'Captain Cool',
    country: 'India',
    stat: '3 ICC Trophies',
    photo: '/images/legends/dhoni.jpg',
    bid: '₹22.5 Cr',
    status: 'Iconic Finisher',
  },
  {
    rank: '03',
    name: 'Virat Kohli',
    short: 'Kohli',
    title: 'The King',
    country: 'India',
    stat: '9,346 IPL Runs',
    photo: '/images/virat.jpg',
    bid: '₹21.0 Cr',
    status: 'Run Machine',
  },
  {
    rank: '04',
    name: 'Ricky Ponting',
    short: 'Ponting',
    title: 'Punter',
    country: 'Australia',
    stat: '2× World Cup Capt.',
    photo: '/images/legends/ponting.jpg',
    bid: '₹19.5 Cr',
    status: 'Champion Leader',
  },
  {
    rank: '05',
    name: 'Shane Warne',
    short: 'Warne',
    title: 'Spin King',
    country: 'Australia',
    stat: '1,001 Int’l Wickets',
    photo: '/images/legends/warne.jpg',
    bid: '₹20.0 Cr',
    status: 'Spin Wizard',
  },
];

const CYCLE_MS = 4500;

function LegendsHeroShowcase() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [paused, setPaused] = useState(false);

  const legend = LEGENDS[activeIdx];

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % LEGENDS.length);
    }, CYCLE_MS);
    return () => clearInterval(id);
  }, [paused, activeIdx]);

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 4.5, y: px * 5.5 });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
    setPaused(false);
  };

  return (
    <div
      className="anim-rise anim-delay-3 relative mx-auto w-full max-w-xl lg:max-w-none"
      style={{ perspective: '1300px' }}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={handleMouseLeave}
    >
      {/* Royal blue + warm champagne ambient aura */}
      <div className="anim-drift-a pointer-events-none absolute -inset-8 rounded-[2.5rem] bg-gradient-to-tr from-[#1d3f7a]/35 via-[#dfb462]/12 to-[#163264]/30 blur-3xl" />

      <div
        className="relative overflow-hidden rounded-[2rem] border border-[#94b3e0]/20 bg-[#0b1221] shadow-[0_34px_95px_-24px_rgba(2,6,16,0.95)] transition-transform duration-500 ease-out"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
        }}
      >
        {/* Main cinematic spotlight stage */}
        <div className="relative h-[370px] w-full overflow-hidden sm:h-[405px]">
          <img
            src="/images/gavel.jpg"
            alt="Luxury black and gold auction gavel"
            className="anim-ken-burns h-full w-full object-cover object-center opacity-40 brightness-[0.8] contrast-[1.1] saturate-[0.72]"
          />
          <div className="absolute inset-0 bg-[#0b1a36]/45 mix-blend-color" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060a14] via-[#0b1221]/45 to-[#0b1221]/68" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#060a14]/82 via-transparent to-[#060a14]/55" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_28%_60%,rgba(223,180,98,0.18),transparent_52%)]" />

          {/* Top broadcast pills */}
          <div className="absolute left-5 right-5 top-5 flex items-center justify-between">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#dfb462]/35 bg-[#060a14]/65 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#f6e2b3] backdrop-blur-md">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#dfb462]" />
              Hall of Legends • Top 5
            </span>
            <span className="rounded-full border border-[#f43f5e]/30 bg-[#060a14]/65 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#fecdd3] backdrop-blur-md">
              #{legend.rank}
            </span>
          </div>

          {/* Active Legend Spotlight */}
          <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-4 sm:gap-6">
            {/* Large real portrait */}
            <div
              key={legend.name}
              className="anim-player-reveal relative w-40 shrink-0 overflow-hidden rounded-2xl border border-[#dfb462]/55 bg-[#0b1221] shadow-[0_24px_64px_-14px_rgba(0,0,0,0.95)] sm:w-52"
            >
              <div className="relative h-52 w-full sm:h-64">
                <img
                  src={legend.photo}
                  alt={legend.name}
                  className="h-full w-full object-cover object-top brightness-[0.95] contrast-[1.06] saturate-[0.88]"
                />
                <div className="pointer-events-none absolute inset-0 bg-[#0c1d3d]/15 mix-blend-multiply" />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060a14] via-[#060a14]/25 to-transparent" />
              </div>

              <div className="absolute inset-x-0 bottom-0 p-3.5">
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#ebd094]">
                  {legend.title}
                </div>
                <div className="mt-0.5 font-display text-base font-extrabold leading-tight tracking-tight text-[#f8fafc] sm:text-lg">
                  {legend.name}
                </div>
              </div>
            </div>

            {/* Right Legend Card Details */}
            <div
              key={`info-${legend.rank}`}
              className="anim-player-reveal flex flex-1 flex-col items-end gap-3 text-right"
            >
              <span className="rounded-full border border-[#94b3e0]/22 bg-[#060a14]/70 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#cbd5e1] backdrop-blur-md">
                {legend.country} • {legend.stat}
              </span>

              <div className="w-full max-w-[235px] overflow-hidden rounded-2xl border border-[#94b3e0]/18 bg-[#0b1221]/82 p-4 shadow-2xl backdrop-blur-xl">
                <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9fb2cc]">
                  {legend.status}
                </div>
                <div className="text-champagne mt-1 font-display text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">
                  {legend.bid}
                </div>
                <div className="mt-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[#8da3c4]">
                  Est. Legend Valuation
                </div>

                {/* Auto-cycle hairline progress */}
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

        {/* All 5 Cricket Legends Selector Strip (always visible together!) */}
        <div className="grid grid-cols-5 border-t border-[#94b3e0]/14 bg-[#070c17]/95 p-2.5 gap-2">
          {LEGENDS.map((p, idx) => {
            const isActive = idx === activeIdx;
            return (
              <button
                key={p.rank}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`group flex flex-col items-center rounded-xl border px-1.5 py-2 transition-all duration-300 ${
                  isActive
                    ? 'border-[#dfb462]/70 bg-[#dfb462]/14 shadow-[0_0_20px_-8px_rgba(223,180,98,0.5)]'
                    : 'border-transparent bg-transparent opacity-65 hover:border-[#94b3e0]/20 hover:bg-white/[0.03] hover:opacity-100'
                }`}
              >
                <div
                  className={`h-11 w-11 overflow-hidden rounded-full border-2 bg-[#0b1221] transition-transform duration-300 sm:h-12 sm:w-12 ${
                    isActive
                      ? 'scale-105 border-[#dfb462]'
                      : 'border-[#94b3e0]/30 group-hover:scale-105'
                  }`}
                >
                  <img
                    src={p.photo}
                    alt={p.name}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <span
                  className={`mt-1.5 text-[10px] font-bold tracking-wide ${
                    isActive ? 'text-[#f6e2b3]' : 'text-[#9fb2cc]'
                  }`}
                >
                  {p.short}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  return (
    <section className="arena-grid relative flex flex-1 items-center overflow-hidden">
      {/* Living diffused royal-navy & champagne spotlights */}
      <div className="anim-drift-a pointer-events-none absolute left-[12%] top-[6%] h-[28rem] w-[28rem] rounded-full bg-[#1e3a6d]/32 blur-[130px]" />
      <div className="anim-drift-b pointer-events-none absolute bottom-[4%] right-[8%] h-[26rem] w-[26rem] rounded-full bg-[#c8963e]/12 blur-[130px]" />

      <div className="relative mx-auto grid w-full max-w-7xl items-center gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-12 lg:gap-12">
        {/* Left: Crisp flagship intro */}
        <div className="lg:col-span-6">
          <div className="anim-rise anim-delay-1 inline-flex items-center gap-2 rounded-full border border-[#dfb462]/28 bg-[#dfb462]/[0.07] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ebd094] backdrop-blur-sm">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#dfb462]" />
            Online Multiplayer T20 Auction
          </div>

          <h1 className="anim-rise anim-delay-2 mt-5 font-display text-4xl font-extrabold leading-[1.06] tracking-[-0.025em] text-[#f8fafc] sm:text-5xl lg:text-[3.6rem]">
            Step up to the table.
            <br />
            <span className="text-champagne">Raise your paddle.</span>
          </h1>

          <p className="anim-rise anim-delay-3 mt-5 max-w-xl text-base leading-relaxed text-[#b6c3d8] sm:text-[1.06rem]">
            Host real-time private IPL &amp; T20 player auctions with your friends — featuring all 11 franchises, 240 real Cricsheet players, FIFO bid priority, live text &amp; voice chat, and smart squad auto-fill.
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

          {/* Unified frosted stat bar */}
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
                Player Pool
              </dt>
              <dd className="mt-1 font-display text-lg font-bold tracking-tight text-[#f8fafc] sm:text-xl">
                240 Real
              </dd>
            </div>
            <div className="px-4 py-3.5 sm:px-5">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8da3c4]">
                Franchises
              </dt>
              <dd className="mt-1 font-display text-lg font-bold tracking-tight text-[#f8fafc] sm:text-xl">
                2–11 Teams
              </dd>
            </div>
          </dl>
        </div>

        {/* Right: Top 5 Cricket Legends Hall of Fame Showcase */}
        <div className="lg:col-span-6">
          <LegendsHeroShowcase />
        </div>
      </div>
    </section>
  );
}
