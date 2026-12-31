import { useState } from 'react';
import { Link } from 'react-router-dom';
import { IPL_TEAMS } from '@cricket-auction/shared';
import { TeamLogo } from '../components/TeamLogo.jsx';

const LEGENDS = [
  { name: 'Sachin', full: 'Sachin Tendulkar', role: 'IND', photo: '/images/legends/sachin.jpg' },
  { name: 'Dhoni', full: 'MS Dhoni', role: 'IND', photo: '/images/legends/dhoni.jpg' },
  { name: 'Kohli', full: 'Virat Kohli', role: 'IND', photo: '/images/virat.jpg' },
  { name: 'Ponting', full: 'Ricky Ponting', role: 'AUS', photo: '/images/legends/ponting.jpg' },
  { name: 'Warne', full: 'Shane Warne', role: 'AUS', photo: '/images/legends/warne.jpg' },
];

const STEPS = [
  { num: '01', label: 'Create Room' },
  { num: '02', label: 'Bid Live' },
  { num: '03', label: 'Rank Your XI' },
];

export function LandingPage() {
  const [activeIdx, setActiveIdx] = useState(2); // Virat centered by default

  return (
    <section className="relative flex flex-1 flex-col justify-between overflow-hidden bg-[#070b12]">
      {/* Clean Stadium Background — Dark Neutral Slate Wash (no muddy green!) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src="/images/stadium-bg.jpg"
          alt="Cricket Stadium"
          className="h-full w-full scale-[1.03] object-cover object-center brightness-[0.38] contrast-[1.08] saturate-[0.72]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070b12]/95 via-[#070b12]/78 to-[#070b12]/55" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070b12] via-transparent to-[#070b12]/70" />
        <div className="absolute -left-24 top-1/3 h-96 w-96 rounded-full bg-amber-500/[0.08] blur-[120px]" />
      </div>

      {/* Main Split Editorial Hero */}
      <div className="relative mx-auto grid w-full max-w-7xl flex-1 items-center gap-10 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-10">
        {/* LEFT — Clean, Meaningful Typography & 3-Step Story */}
        <div className="text-center lg:col-span-5 lg:text-left">
          <div className="anim-rise anim-delay-1 inline-flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.26em] text-amber-400">
            <span className="h-[1px] w-7 bg-amber-400" />
            Live T20 Mega Auction
          </div>

          <h1 className="anim-rise anim-delay-2 mt-4 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-white sm:text-5xl lg:text-[54px]">
            Bid. Build.
            <br />
            <span className="text-amber-400">Rule the Pitch.</span>
          </h1>

          <p className="anim-rise anim-delay-3 mx-auto mt-4 max-w-md text-sm font-normal leading-relaxed text-slate-300/90 sm:text-[15px] lg:mx-0">
            Host a private auction table with friends, draft cricket icons in real time, and crown the strongest T20 Playing XI.
          </p>

          <div className="anim-rise anim-delay-4 mt-7 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
            <Link
              to="/dashboard"
              className="btn-sheen group inline-flex items-center gap-2.5 rounded-xl bg-amber-400 px-7 py-3.5 text-sm font-bold text-[#070b12] shadow-[0_14px_34px_-10px_rgba(251,191,36,0.55)] transition-all duration-300 hover:bg-amber-300 hover:shadow-[0_18px_42px_-10px_rgba(251,191,36,0.75)] active:scale-[0.98]"
            >
              Start Auction
              <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
            </Link>
          </div>

          {/* Meaningful 3-Step Horizontal Flow */}
          <div className="anim-rise anim-delay-5 mt-9 grid max-w-md grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-5 mx-auto lg:mx-0">
            {STEPS.map((s) => (
              <div key={s.num} className="px-3 first:pl-0 last:pr-0 text-center lg:text-left">
                <div className="text-[11px] font-bold tracking-[0.16em] text-amber-400/90">
                  {s.num}
                </div>
                <div className="mt-1 text-xs font-semibold text-white">
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT — Cohesive, Color-Graded 5-Legend Editorial Strip Gallery */}
        <div className="anim-rise anim-delay-3 lg:col-span-7">
          <div className="overflow-hidden rounded-3xl border border-white/12 bg-[#0b1019]/80 p-1.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)] backdrop-blur-md">
            <div className="flex h-[320px] gap-1.5 overflow-hidden rounded-[20px] sm:h-[370px] lg:h-[400px]">
              {LEGENDS.map((p, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={p.full}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onFocus={() => setActiveIdx(idx)}
                    onClick={() => setActiveIdx(idx)}
                    className={`group relative overflow-hidden rounded-xl bg-[#0e1420] text-left transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isActive ? 'flex-[2.6]' : 'flex-1 hover:flex-[1.25]'
                    }`}
                  >
                    <img
                      src={p.photo}
                      alt={p.full}
                      className={`h-full w-full object-cover object-top transition-all duration-700 ease-out ${
                        isActive
                          ? 'scale-[1.02] grayscale-0 brightness-[0.9] contrast-[1.06] saturate-[1.05]'
                          : 'grayscale-[85%] brightness-[0.55] contrast-[1.12] group-hover:grayscale-[35%] group-hover:brightness-[0.72]'
                      }`}
                    />

                    {/* Unified Dark Vignette — blends mismatched photo backgrounds seamlessly */}
                    <div
                      className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                        isActive
                          ? 'bg-gradient-to-t from-[#070b12]/95 via-[#070b12]/20 to-[#070b12]/35'
                          : 'bg-[#070b12]/45'
                      }`}
                    />

                    {/* Active subtle top amber bar */}
                    {isActive && (
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500" />
                    )}

                    {/* Clean Typography Label */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5 sm:p-4">
                      {isActive ? (
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-400">
                            {p.role}
                          </div>
                          <div className="mt-0.5 truncate font-display text-base font-bold text-white sm:text-xl">
                            {p.full}
                          </div>
                        </div>
                      ) : (
                        <div className="truncate text-center text-[11px] font-semibold tracking-wide text-slate-200/85">
                          {p.name}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Unified Bottom Franchise Strip */}
      <div className="relative border-t border-white/[0.07] bg-[#070b12]/70 py-3.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 sm:px-6">
          <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-slate-400">
            11 Franchises
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {IPL_TEAMS.map((t) => (
              <Link
                key={t.id}
                to="/dashboard"
                title={t.name}
                className="opacity-80 transition duration-200 hover:scale-115 hover:opacity-100"
              >
                <TeamLogo team={t} size="xs" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
