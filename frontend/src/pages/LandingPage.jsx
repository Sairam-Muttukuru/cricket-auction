import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DEFAULT_AUCTION_CONFIG, formatInr } from '@cricket-auction/shared';

const LEGENDS = [
  {
    rank: '01',
    name: 'Sachin Tendulkar',
    title: 'Master Blaster',
    country: 'IND',
    role: 'Batter',
    stat: '100 Centuries',
    photo: '/images/legends/sachin.jpg',
    bid: '₹24.0 Cr',
  },
  {
    rank: '02',
    name: 'MS Dhoni',
    title: 'Captain Cool',
    country: 'IND',
    role: 'WK-Batter',
    stat: '3 ICC Trophies',
    photo: '/images/legends/dhoni.jpg',
    bid: '₹22.5 Cr',
  },
  {
    rank: '03',
    name: 'Virat Kohli',
    title: 'The King',
    country: 'IND',
    role: 'Batter',
    stat: '9,346 IPL Runs',
    photo: '/images/virat.jpg',
    bid: '₹21.0 Cr',
  },
  {
    rank: '04',
    name: 'Ricky Ponting',
    title: 'Punter',
    country: 'AUS',
    role: 'Batter',
    stat: '2× WC Captain',
    photo: '/images/legends/ponting.jpg',
    bid: '₹19.5 Cr',
  },
  {
    rank: '05',
    name: 'Shane Warne',
    title: 'Spin King',
    country: 'AUS',
    role: 'Leg-Spinner',
    stat: '1,001 Wickets',
    photo: '/images/legends/warne.jpg',
    bid: '₹20.0 Cr',
  },
];

const AMBIENT_MOTES = [
  { top: '12%', left: '6%', size: 'h-1.5 w-1.5', x: '10px', y: '-24px', dur: '8s', delay: '0s' },
  { top: '26%', left: '92%', size: 'h-2 w-2', x: '-14px', y: '-28px', dur: '11s', delay: '0.8s' },
  { top: '68%', left: '4%', size: 'h-1 w-1', x: '12px', y: '-20px', dur: '9s', delay: '1.4s' },
  { top: '82%', left: '48%', size: 'h-1.5 w-1.5', x: '-10px', y: '-22px', dur: '10s', delay: '0.4s' },
  { top: '18%', left: '52%', size: 'h-1 w-1', x: '14px', y: '-26px', dur: '12s', delay: '1.9s' },
  { top: '76%', left: '95%', size: 'h-1 w-1', x: '-12px', y: '-18px', dur: '9.5s', delay: '1.1s' },
];

export function LandingPage() {
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState(null);

  useEffect(() => {
    if (hoveredIdx !== null) return;
    const id = setInterval(() => {
      setSpotlightIdx((prev) => (prev + 1) % LEGENDS.length);
    }, 3200);
    return () => clearInterval(id);
  }, [hoveredIdx]);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : spotlightIdx;

  return (
    <section className="arena-grid relative flex flex-1 flex-col justify-center overflow-hidden">
      {/* Soft gavel watermark atmosphere */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.14]">
        <img
          src="/images/gavel.jpg"
          alt=""
          aria-hidden="true"
          className="anim-ken-burns h-full w-full object-cover object-center brightness-75 saturate-50"
        />
        <div className="absolute inset-0 bg-[#0b1a36]/55 mix-blend-color" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#060a14] via-[#060a14]/50 to-[#060a14]" />
      </div>

      {/* Living royal-blue & champagne spotlights */}
      <div className="anim-drift-a pointer-events-none absolute left-1/4 top-0 h-[26rem] w-[26rem] -translate-x-1/2 rounded-full bg-[#1e3a6d]/32 blur-[130px]" />
      <div className="anim-drift-b pointer-events-none absolute bottom-0 right-1/4 h-[24rem] w-[24rem] translate-x-1/2 rounded-full bg-[#c8963e]/14 blur-[130px]" />

      {/* Delicate floating gold stadium motes */}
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

      <div className="relative mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Centered Flagship Headline + CTA Row */}
        <div className="mx-auto max-w-3xl text-center">
          <div className="anim-rise anim-delay-1 inline-flex items-center gap-2 rounded-full border border-[#dfb462]/30 bg-[#dfb462]/[0.08] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-[#ebd094] backdrop-blur-sm">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#dfb462]" />
            Online Multiplayer T20 Auction
          </div>

          <h1 className="anim-rise anim-delay-2 mt-4 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.025em] text-[#f8fafc] sm:text-5xl">
            Step up to the table.{' '}
            <span className="text-champagne-animated">Raise your paddle.</span>
          </h1>

          <p className="anim-rise anim-delay-3 mx-auto mt-3.5 max-w-2xl text-sm leading-relaxed text-[#b6c3d8] sm:text-base">
            Host live private IPL &amp; T20 auctions with friends — all 11 franchises, 479 real Cricsheet players across 22 sets, FIFO bid priority, live text &amp; voice chat, and smart squad auto-fill.
          </p>

          <div className="anim-rise anim-delay-4 mt-5 flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/dashboard"
              className="btn-sheen group inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] px-7 py-3 text-sm font-extrabold uppercase tracking-[0.1em] text-[#0b1221] shadow-[0_14px_40px_-10px_rgba(223,180,98,0.52)] transition-all duration-300 hover:scale-[1.03] hover:shadow-[0_18px_46px_-10px_rgba(223,180,98,0.72)] active:scale-[0.98]"
            >
              Enter Auction Arena
              <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
            </Link>

            {/* Sleek inline metadata bar */}
            <div className="hidden items-center divide-x divide-[#94b3e0]/20 rounded-xl border border-[#94b3e0]/15 bg-[#0b1221]/65 px-1 py-2 text-xs backdrop-blur-md sm:inline-flex">
              <span className="px-3.5 text-[#cbd5e1]">
                <strong className="text-[#ebd094]">
                  {formatInr(DEFAULT_AUCTION_CONFIG.startingPurse)}
                </strong>{' '}
                Purse
              </span>
              <span className="px-3.5 text-[#cbd5e1]">
                <strong className="text-white">479</strong> Real Players
              </span>
              <span className="px-3.5 text-[#cbd5e1]">
                <strong className="text-white">2–11</strong> Franchises
              </span>
            </div>
          </div>
        </div>

        {/* Section divider label for the 5 Cricket Legends */}
        <div className="anim-rise anim-delay-4 mt-8 mb-4 flex items-center justify-center gap-3">
          <span className="h-[1px] w-12 bg-gradient-to-r from-transparent to-[#dfb462]/50" />
          <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-[#ebd094]">
            Hall of Legends • Top 5 Icons of Cricket
          </span>
          <span className="h-[1px] w-12 bg-gradient-to-l from-transparent to-[#dfb462]/50" />
        </div>

        {/* All 5 Legendary Players — Full Uncropped Side-by-Side Collectible Cards */}
        <div
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {LEGENDS.map((p, idx) => {
            const isActive = idx === activeIdx;
            const delayMs = 280 + idx * 85;
            return (
              <div
                key={p.rank}
                onMouseEnter={() => setHoveredIdx(idx)}
                className="anim-rise"
                style={{ animationDelay: `${delayMs}ms` }}
              >
                <div
                  className={`group relative overflow-hidden rounded-2xl border bg-gradient-to-b from-[#152442] via-[#0b1221] to-[#060a14] transition-all duration-500 ease-out ${
                    isActive
                      ? 'card-foil -translate-y-2 border-[#ebd094]/80 shadow-[0_24px_55px_-16px_rgba(0,0,0,0.95),0_0_32px_-12px_rgba(223,180,98,0.5)]'
                      : 'border-[#94b3e0]/20 shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)] hover:-translate-y-2 hover:border-[#dfb462]/65'
                  }`}
                >
                  {/* Full crisp portrait — NEVER cropped or overlapped */}
                  <div className="relative aspect-[3/3.65] w-full overflow-hidden bg-[#0a1120]">
                    <img
                      src={p.photo}
                      alt={p.name}
                      className={`h-full w-full object-cover object-top transition-all duration-700 ease-out ${
                        isActive
                          ? 'scale-[1.04] brightness-100 saturate-100'
                          : 'brightness-[0.9] saturate-[0.9] group-hover:scale-[1.05] group-hover:brightness-100 group-hover:saturate-100'
                      }`}
                    />
                    {/* Soft royal-blue harmony glaze + clean bottom fade */}
                    <div className="pointer-events-none absolute inset-0 bg-[#0b1a36]/12 mix-blend-multiply" />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060a14] via-[#060a14]/35 to-transparent" />

                    {/* Top rank + country pills */}
                    <div className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between">
                      <span
                        className={`rounded-lg border px-2 py-0.5 font-mono text-[10px] font-black backdrop-blur-md transition-colors ${
                          isActive
                            ? 'border-[#f6e2b3]/55 bg-[#060a14]/80 text-[#f6e2b3]'
                            : 'border-white/15 bg-[#060a14]/65 text-[#cbd5e1]'
                        }`}
                      >
                        #{p.rank}
                      </span>
                      <span className="rounded-lg border border-white/15 bg-[#060a14]/65 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-[#e2e8f0] backdrop-blur-md">
                        {p.country}
                      </span>
                    </div>

                    {/* Active spotlight dot */}
                    {isActive && (
                      <span className="absolute bottom-2.5 right-2.5 h-2 w-2 rounded-full bg-[#dfb462] shadow-[0_0_12px_2px_rgba(223,180,98,0.85)]" />
                    )}
                  </div>

                  {/* Crisp card footer — full name, title, legacy stat & icon value */}
                  <div className="relative p-3.5">
                    <div className="flex items-center gap-1.5">
                      <span className="h-[1px] w-2.5 bg-[#dfb462]" />
                      <span className="truncate text-[9px] font-bold uppercase tracking-[0.18em] text-[#ebd094]">
                        {p.title}
                      </span>
                    </div>

                    <h2 className="mt-1 truncate font-display text-sm font-extrabold tracking-tight text-white sm:text-[15px]">
                      {p.name}
                    </h2>

                    <p className="mt-0.5 truncate text-[10px] font-medium text-[#9fb2cc]">
                      {p.role} • {p.stat}
                    </p>

                    <div className="mt-2.5 flex items-center justify-between border-t border-[#94b3e0]/12 pt-2">
                      <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#7f97b8]">
                        Icon Value
                      </span>
                      <span className="text-champagne font-display text-sm font-extrabold tabular-nums">
                        {p.bid}
                      </span>
                    </div>

                    {/* Subtle animated gold accent underline on active card */}
                    <div className="mt-2 h-[2px] w-full overflow-hidden rounded-full bg-[#94b3e0]/10">
                      {isActive && (
                        <div
                          key={`line-${activeIdx}-${hoveredIdx !== null}`}
                          className={`h-full w-full bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] ${
                            hoveredIdx !== null ? 'opacity-90' : 'anim-progress'
                          }`}
                          style={{ animationDuration: '3200ms' }}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
