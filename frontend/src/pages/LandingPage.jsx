import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IPL_TEAMS } from '@cricket-auction/shared';
import { TeamLogo } from '../components/TeamLogo.jsx';

const LEGENDS = [
  { rank: '01', name: 'Sachin', full: 'Sachin Tendulkar', title: 'Master Blaster', role: 'IND', photo: '/images/legends/sachin.jpg' },
  { rank: '02', name: 'Dhoni', full: 'MS Dhoni', title: 'Captain Cool', role: 'IND', photo: '/images/legends/dhoni.jpg' },
  { rank: '03', name: 'Kohli', full: 'Virat Kohli', title: 'The King', role: 'IND', photo: '/images/virat.jpg' },
  { rank: '04', name: 'Ponting', full: 'Ricky Ponting', title: 'Punter', role: 'AUS', photo: '/images/legends/ponting.jpg' },
  { rank: '05', name: 'Warne', full: 'Shane Warne', title: 'Spin King', role: 'AUS', photo: '/images/legends/warne.jpg' },
];

const STEPS = [
  { num: '01', label: 'Create Room' },
  { num: '02', label: 'Bid Live' },
  { num: '03', label: 'Rank Your XI' },
];

export function LandingPage() {
  const [activeIdx, setActiveIdx] = useState(2);
  const [paused, setPaused] = useState(false);

  // Gentle auto-glide across the 5 legends (pauses when user hovers)
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % LEGENDS.length);
    }, 3800);
    return () => clearInterval(id);
  }, [paused]);

  return (
    <section className="relative flex flex-1 flex-col justify-between overflow-hidden bg-[#070b12]">
      {/* Crisp Uploaded Stadium, Bat, Ball & Analytics HUD Background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src="/images/stadium-bg.jpg"
          alt="Cricket Stadium"
          className="anim-ken-burns h-full w-full object-cover object-bottom brightness-[0.74] contrast-[1.06] saturate-[1.06]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070b12]/90 via-[#070b12]/52 to-[#070b12]/28" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070b12]/90 via-transparent to-[#070b12]/58" />
      </div>

      {/* Main Split Editorial Hero */}
      <div className="relative mx-auto grid w-full max-w-7xl flex-1 items-center gap-10 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-10">
        {/* LEFT — Clean Typography, Soft-Glow CTA & 3-Step Flow */}
        <div className="text-center lg:col-span-5 lg:text-left">
          <div className="anim-rise anim-delay-1 inline-flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.26em] text-amber-400">
            <span className="h-[1px] w-7 bg-gradient-to-r from-amber-400 to-amber-200" />
            Live T20 Mega Auction
          </div>

          <h1 className="anim-rise anim-delay-2 mt-4 font-display text-4xl font-extrabold leading-[1.06] tracking-[-0.03em] text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)] sm:text-5xl lg:text-[56px]">
            Bid. Build.
            <br />
            <span className="bg-gradient-to-r from-[#fef08a] via-[#fbbf24] to-[#f59e0b] bg-clip-text text-transparent">
              Rule the Pitch.
            </span>
          </h1>

          <p className="anim-rise anim-delay-3 mx-auto mt-4 max-w-md text-sm font-normal leading-relaxed text-slate-300/95 sm:text-[15px] lg:mx-0">
            Host a private auction table with friends, draft cricket icons in real time, and crown the strongest T20 Playing XI.
          </p>

          <div className="anim-rise anim-delay-4 mt-7 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
            <div className="relative">
              <div className="pointer-events-none absolute -inset-1 rounded-2xl bg-amber-400/25 blur-lg" />
              <Link
                to="/dashboard"
                className="btn-sheen relative group inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#fde047] via-[#fbbf24] to-[#f59e0b] px-7 py-3.5 text-sm font-bold text-[#070b12] shadow-[0_14px_34px_-10px_rgba(251,191,36,0.55)] transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_20px_46px_-10px_rgba(251,191,36,0.8)] active:scale-[0.98]"
              >
                Start Auction
                <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
              </Link>
            </div>
          </div>

          {/* 3-Step Horizontal Journey with Subtle Hover Polish */}
          <div className="anim-rise anim-delay-5 mx-auto mt-9 flex max-w-md items-center justify-between border-t border-white/12 pt-5 lg:mx-0">
            {STEPS.map((s, i) => (
              <div key={s.num} className="flex items-center gap-4">
                <div className="group text-center lg:text-left">
                  <div className="text-[11px] font-bold tracking-[0.18em] text-amber-400 transition group-hover:text-amber-200">
                    {s.num}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-white/95">
                    {s.label}
                  </div>
                </div>
                {i < STEPS.length - 1 && (
                  <span className="hidden text-xs text-white/25 sm:inline">→</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT — Cohesive, Auto-Gliding 5-Legend Editorial Strip Gallery */}
        <div
          className="anim-rise anim-delay-3 lg:col-span-7"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div className="overflow-hidden rounded-3xl border border-white/[0.14] bg-[#0b1019]/78 p-1.5 shadow-[0_32px_90px_-20px_rgba(0,0,0,0.88)] backdrop-blur-md">
            <div className="flex h-[320px] gap-1.5 overflow-hidden rounded-[20px] sm:h-[370px] lg:h-[405px]">
              {LEGENDS.map((p, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={p.full}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onFocus={() => setActiveIdx(idx)}
                    onClick={() => setActiveIdx(idx)}
                    className={`group relative overflow-hidden rounded-xl bg-[#0e1420] text-left transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isActive ? 'flex-[2.2]' : 'flex-1 hover:flex-[1.2]'
                    }`}
                  >
                    <img
                      src={p.photo}
                      alt={p.full}
                      className={`h-full w-full object-cover object-[center_18%] transition-all duration-700 ease-out ${
                        isActive
                          ? 'scale-[1.02] grayscale-0 brightness-[0.94] contrast-[1.05] saturate-[1.06]'
                          : 'grayscale-[82%] brightness-[0.54] contrast-[1.12] group-hover:grayscale-[30%] group-hover:brightness-[0.72]'
                      }`}
                    />

                    {/* Unified dark vignette harmonizes every portrait background */}
                    <div
                      className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                        isActive
                          ? 'bg-gradient-to-t from-[#070b12]/95 via-[#070b12]/16 to-[#070b12]/38'
                          : 'bg-gradient-to-t from-[#070b12]/88 via-[#070b12]/42 to-[#070b12]/52'
                      }`}
                    />

                    {/* Rank number top-left */}
                    <span
                      className={`pointer-events-none absolute left-3 top-3 font-mono text-[10px] font-bold tracking-[0.18em] transition-colors ${
                        isActive ? 'text-amber-300' : 'text-white/45'
                      }`}
                    >
                      {p.rank}
                    </span>

                    {/* Active subtle top amber bar + bottom timer line */}
                    {isActive && (
                      <>
                        <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#fef08a] via-[#fbbf24] to-[#f59e0b]" />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-white/10">
                          <div
                            key={`prog-${activeIdx}-${paused}`}
                            className={`h-full w-full bg-amber-400 ${paused ? 'opacity-90' : 'anim-progress'}`}
                            style={{ animationDuration: '3800ms' }}
                          />
                        </div>
                      </>
                    )}

                    {/* Clean Editorial Label */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5 sm:p-4">
                      {isActive ? (
                        <div>
                          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-400">
                            <span>{p.role}</span>
                            <span className="h-1 w-1 rounded-full bg-amber-400/70" />
                            <span>{p.title}</span>
                          </div>
                          <div className="mt-0.5 truncate font-display text-base font-bold text-white drop-shadow sm:text-xl">
                            {p.full}
                          </div>
                        </div>
                      ) : (
                        <div className="truncate text-center text-[11px] font-semibold tracking-wide text-slate-200/80">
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

      {/* Seamless Bottom 11 Franchises Strip */}
      <div className="relative border-t border-white/[0.07] bg-[#070b12]/72 py-3.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 sm:px-6">
          <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-slate-400">
            11 Franchises
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {IPL_TEAMS.map((t) => (
              <Link
                key={t.id}
                to="/dashboard"
                title={t.name}
                className="rounded-lg border border-white/[0.08] bg-white/[0.04] p-1 opacity-85 transition duration-200 hover:scale-110 hover:border-amber-400/45 hover:bg-white/[0.09] hover:opacity-100"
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
