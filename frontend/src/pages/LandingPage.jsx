import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DEFAULT_AUCTION_CONFIG, IPL_TEAMS, formatInr } from '@cricket-auction/shared';
import { TeamLogo } from '../components/TeamLogo.jsx';

const LEGENDS = [
  {
    rank: '01',
    name: 'Sachin Tendulkar',
    title: 'Master Blaster',
    country: 'IND',
    role: 'Opener',
    stat: '100 Centuries',
    photo: '/images/legends/sachin.jpg',
    bid: '₹24.0 Cr',
    accent: '#dfb462',
    bidTag: 'Right-Hander',
  },
  {
    rank: '02',
    name: 'MS Dhoni',
    title: 'Captain Cool',
    country: 'IND',
    role: 'Finisher • WK',
    stat: '3 ICC Trophies',
    photo: '/images/legends/dhoni.jpg',
    bid: '₹22.5 Cr',
    accent: '#facc15',
    bidTag: 'Right-Hander',
  },
  {
    rank: '03',
    name: 'Virat Kohli',
    title: 'The King',
    country: 'IND',
    role: 'Top-Order',
    stat: '9,346 IPL Runs',
    photo: '/images/virat.jpg',
    bid: '₹21.0 Cr',
    accent: '#ef4444',
    bidTag: 'Right-Hander',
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
    accent: '#38bdf8',
    bidTag: 'Right-Hander',
  },
  {
    rank: '05',
    name: 'Shane Warne',
    title: 'Spin King',
    country: 'AUS',
    role: 'Leg-Break',
    stat: '1,001 Wickets',
    photo: '/images/legends/warne.jpg',
    bid: '₹20.0 Cr',
    accent: '#34d399',
    bidTag: 'Right-Arm Spin',
  },
];

const TICKER_ITEMS = [
  '479 Real IPL Players',
  '22 Tiered Mega Sets',
  '11 Official Franchises',
  'FIFO Priority #1 Engine',
  'Unsold ≥7 Shortlist Round',
  'Drag & Drop Playing XI + 4 Subs',
  'Live P2P Voice & Chat',
  'AI Team Power Rankings',
  'Smart Squad Auto-Fill',
];

const AMBIENT_MOTES = [
  { top: '10%', left: '7%', size: 'h-1.5 w-1.5', color: 'bg-[#ebd094]', x: '10px', y: '-22px', dur: '8s', delay: '0s' },
  { top: '20%', left: '91%', size: 'h-2 w-2', color: 'bg-[#38bdf8]', x: '-14px', y: '-26px', dur: '11s', delay: '0.8s' },
  { top: '65%', left: '4%', size: 'h-1 w-1', color: 'bg-[#34d399]', x: '12px', y: '-20px', dur: '9s', delay: '1.4s' },
  { top: '80%', left: '50%', size: 'h-1.5 w-1.5', color: 'bg-[#ebd094]', x: '-10px', y: '-22px', dur: '10s', delay: '0.4s' },
  { top: '15%', left: '54%', size: 'h-1 w-1', color: 'bg-[#f6e2b3]', x: '14px', y: '-24px', dur: '12s', delay: '1.9s' },
  { top: '74%', left: '95%', size: 'h-1 w-1', color: 'bg-[#38bdf8]', x: '-12px', y: '-18px', dur: '9.5s', delay: '1.1s' },
];

export function LandingPage() {
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState(null);

  useEffect(() => {
    if (hoveredIdx !== null) return;
    const id = setInterval(() => {
      setSpotlightIdx((prev) => (prev + 1) % LEGENDS.length);
    }, 3000);
    return () => clearInterval(id);
  }, [hoveredIdx]);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : spotlightIdx;
  const activeLegend = LEGENDS[activeIdx];

  return (
    <section className="floodlight-hero relative flex flex-1 flex-col justify-center overflow-hidden">
      {/* Subtle Stadium Arcs SVG Overlay */}
      <svg
        viewBox="0 0 1440 720"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.18]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="arcGold" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#dfb462" stopOpacity="0" />
            <stop offset="50%" stopColor="#dfb462" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <ellipse cx="720" cy="760" rx="680" ry="260" fill="none" stroke="url(#arcGold)" strokeWidth="1" />
        <ellipse cx="720" cy="760" rx="510" ry="190" fill="none" stroke="#34d399" strokeOpacity="0.22" strokeWidth="1" strokeDasharray="6 10" />
        <circle cx="720" cy="40" r="380" fill="none" stroke="#38bdf8" strokeOpacity="0.08" strokeWidth="1" />
      </svg>

      {/* Soft gavel watermark atmosphere */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.1]">
        <img
          src="/images/gavel.jpg"
          alt=""
          aria-hidden="true"
          className="anim-ken-burns h-full w-full object-cover object-center brightness-75 saturate-50"
        />
        <div className="absolute inset-0 bg-[#071124]/60 mix-blend-color" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050912] via-[#050912]/45 to-[#050912]" />
      </div>

      {/* Dynamic floodlight drifting halos */}
      <div className="anim-drift-a pointer-events-none absolute left-[18%] top-0 h-[24rem] w-[24rem] -translate-x-1/2 rounded-full bg-[#dfb462]/14 blur-[130px]" />
      <div className="anim-drift-b pointer-events-none absolute right-[16%] top-4 h-[22rem] w-[22rem] translate-x-1/2 rounded-full bg-[#38bdf8]/12 blur-[130px]" />

      {/* Floating ambient stadium motes */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {AMBIENT_MOTES.map((m, i) => (
          <span
            key={i}
            className={`anim-mote absolute rounded-full ${m.color} ${m.size}`}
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

      <div className="relative mx-auto flex w-full max-w-7xl flex-col px-4 py-4 sm:px-6 sm:py-5">
        {/* Top Hero Header */}
        <div className="mx-auto max-w-3xl text-center">
          <div className="anim-rise anim-delay-1 inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/[0.08] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-300 backdrop-blur-md">
            <span className="anim-live-ring h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Live Multiplayer T20 Mega Auction
          </div>

          <h1 className="anim-rise anim-delay-2 mt-3 font-display text-3xl font-extrabold leading-[1.06] tracking-[-0.03em] text-[#f8fafc] sm:text-[42px] lg:text-[48px]">
            Step up to the table.{' '}
            <span className="text-champagne-animated">Raise your paddle.</span>
          </h1>

          <p className="anim-rise anim-delay-3 mx-auto mt-2.5 max-w-2xl text-xs leading-relaxed text-[#b6c3d8] sm:text-sm">
            Create a private room in seconds — draft from <strong className="text-white">479 real IPL players</strong> across <strong className="text-white">22 tiered sets</strong> with FIFO bid priority, live voice chat, drag &amp; drop Playing XI, and AI power rankings.
          </p>

          {/* CTA + Key Stats Cluster */}
          <div className="anim-rise anim-delay-4 mt-4 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/dashboard"
              className="btn-sheen group inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#fff0ca] via-[#dfb462] to-[#c8963e] px-6 py-2.5 text-xs font-extrabold uppercase tracking-[0.12em] text-[#071020] shadow-[0_12px_36px_-10px_rgba(223,180,98,0.6)] transition-all duration-300 hover:scale-[1.03] hover:shadow-[0_18px_42px_-10px_rgba(223,180,98,0.82)] active:scale-[0.98] sm:text-sm"
            >
              Enter Auction Arena
              <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
            </Link>

            <div className="hidden items-center divide-x divide-[#94b3e0]/20 rounded-xl border border-[#94b3e0]/18 bg-[#0b1221]/75 px-1 py-2 text-[11px] backdrop-blur-md sm:inline-flex">
              <span className="px-3 text-[#cbd5e1]">
                <strong className="text-[#f6e2b3]">
                  {formatInr(DEFAULT_AUCTION_CONFIG.startingPurse)}
                </strong>{' '}
                Purse
              </span>
              <span className="px-3 text-[#cbd5e1]">
                <strong className="text-sky-300">479</strong> Players
              </span>
              <span className="px-3 text-[#cbd5e1]">
                <strong className="text-emerald-300">2–11</strong> Teams
              </span>
            </div>
          </div>
        </div>

        {/* Sleek Broadcast Feature Marquee */}
        <div className="anim-rise anim-delay-4 relative mt-4 overflow-hidden rounded-full border border-[#94b3e0]/14 bg-[#080f1e]/80 py-1.5 backdrop-blur-sm">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-[#050912] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-[#050912] to-transparent" />
          <div className="anim-ticker flex items-center gap-6 text-[10px] font-bold uppercase tracking-[0.2em] text-[#9fb2cc]">
            {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => (
              <span key={idx} className="inline-flex shrink-0 items-center gap-2">
                <span className="h-1 w-1 rounded-full bg-[#dfb462]" />
                {item}
              </span>
            ))}
          </div>
        </div>

        {/* Spotlight label */}
        <div className="anim-rise anim-delay-4 mt-4 mb-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="h-[1px] w-6 bg-gradient-to-r from-[#dfb462] to-transparent" />
            <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#ebd094]">
              Hall of Legends • Top 5 Icons
            </span>
          </div>
          <div className="hidden items-center gap-2 rounded-full border border-[#dfb462]/30 bg-[#0b1221]/80 px-3 py-1 text-[10px] font-bold text-[#f6e2b3] backdrop-blur-md sm:inline-flex">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: activeLegend.accent }}
            />
            On Spotlight: <span className="text-white">{activeLegend.name}</span>
            <span className="font-mono text-[#ebd094]">{activeLegend.bid}</span>
          </div>
        </div>

        {/* All 5 Legends — Compact Uncropped Full-Fit Cards (Visible Above the Fold!) */}
        <div
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-3.5"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {LEGENDS.map((p, idx) => {
            const isActive = idx === activeIdx;
            const delayMs = 240 + idx * 75;
            return (
              <div
                key={p.rank}
                onMouseEnter={() => setHoveredIdx(idx)}
                className="anim-rise"
                style={{ animationDelay: `${delayMs}ms` }}
              >
                <div
                  className={`group relative overflow-hidden rounded-2xl border bg-gradient-to-b from-[#132240] via-[#0b1326] to-[#050912] transition-all duration-500 ease-out ${
                    isActive
                      ? 'card-foil -translate-y-1.5 shadow-[0_20px_50px_-14px_rgba(0,0,0,0.95)]'
                      : 'border-[#94b3e0]/18 shadow-[0_12px_30px_-14px_rgba(0,0,0,0.85)] hover:-translate-y-1.5 hover:border-[#dfb462]/60'
                  }`}
                  style={
                    isActive
                      ? {
                          borderColor: `${p.accent}aa`,
                          boxShadow: `0 22px 50px -16px rgba(0,0,0,0.95), 0 0 32px -12px ${p.accent}70`,
                        }
                      : undefined
                  }
                >
                  {/* Full crisp portrait sized so names & stats fit above the fold! */}
                  <div className="relative h-[180px] w-full overflow-hidden bg-[#0a1120] sm:h-[200px] lg:h-[220px]">
                    <img
                      src={p.photo}
                      alt={p.name}
                      className={`h-full w-full object-cover object-top transition-all duration-700 ease-out ${
                        isActive
                          ? 'scale-[1.05] brightness-105 saturate-105'
                          : 'brightness-[0.88] saturate-[0.9] group-hover:scale-[1.06] group-hover:brightness-105 group-hover:saturate-105'
                      }`}
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050912] via-[#050912]/25 to-transparent" />

                    {/* Rank + Country pills */}
                    <div className="absolute left-2 right-2 top-2 flex items-center justify-between">
                      <span
                        className="rounded-lg border px-2 py-0.5 font-mono text-[10px] font-black backdrop-blur-md"
                        style={
                          isActive
                            ? {
                                borderColor: `${p.accent}88`,
                                backgroundColor: 'rgba(5,9,18,0.85)',
                                color: '#fff4d6',
                              }
                            : {
                                borderColor: 'rgba(255,255,255,0.16)',
                                backgroundColor: 'rgba(5,9,18,0.65)',
                                color: '#cbd5e1',
                              }
                        }
                      >
                        #{p.rank}
                      </span>
                      <span className="rounded-lg border border-white/15 bg-[#050912]/70 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-[#e2e8f0] backdrop-blur-md">
                        {p.country}
                      </span>
                    </div>

                    {/* Live spotlight tag inside portrait */}
                    {isActive && (
                      <div className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#050912]/80 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white backdrop-blur-md">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                        Icon Bid
                      </div>
                    )}
                  </div>

                  {/* Crisp card footer — completely visible above the fold */}
                  <div className="relative p-3">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="truncate text-[9px] font-bold uppercase tracking-[0.16em]"
                        style={{ color: isActive ? p.accent : '#ebd094' }}
                      >
                        {p.title}
                      </span>
                      <span className="rounded bg-[#111b30] px-1.5 py-0.5 text-[8px] font-semibold text-[#9fb2cc]">
                        {p.role}
                      </span>
                    </div>

                    <h2 className="mt-0.5 truncate font-display text-sm font-extrabold tracking-tight text-white">
                      {p.name}
                    </h2>

                    <div className="mt-2 flex items-center justify-between border-t border-[#94b3e0]/12 pt-1.5">
                      <span className="truncate text-[10px] text-[#8da3c4]">
                        {p.stat}
                      </span>
                      <span className="text-champagne shrink-0 font-display text-xs font-extrabold tabular-nums">
                        {p.bid}
                      </span>
                    </div>

                    {/* Animated hairline progress */}
                    <div className="mt-1.5 h-[2px] w-full overflow-hidden rounded-full bg-[#94b3e0]/10">
                      {isActive && (
                        <div
                          key={`line-${activeIdx}-${hoveredIdx !== null}`}
                          className={`h-full w-full ${hoveredIdx !== null ? 'opacity-90' : 'anim-progress'}`}
                          style={{
                            animationDuration: '3000ms',
                            background: `linear-gradient(90deg, #fff3d6, ${p.accent})`,
                          }}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* All 11 Official Franchises Showcase Strip */}
        <div className="anim-rise anim-delay-5 mt-4 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-[#94b3e0]/12 bg-[#070e1d]/75 px-4 py-2.5 backdrop-blur-md">
          <span className="mr-1 text-[9px] font-bold uppercase tracking-[0.22em] text-[#7f97b8]">
            11 Franchises
          </span>
          {IPL_TEAMS.map((t) => (
            <Link
              key={t.id}
              to="/dashboard"
              title={t.name}
              className="group flex items-center gap-1.5 rounded-lg border border-transparent px-1.5 py-1 transition hover:border-[#dfb462]/35 hover:bg-[#111b30]"
            >
              <TeamLogo team={t} size="xs" />
              <span className="hidden text-[10px] font-extrabold tracking-wide text-[#9fb2cc] transition group-hover:text-white xl:inline">
                {t.code}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
