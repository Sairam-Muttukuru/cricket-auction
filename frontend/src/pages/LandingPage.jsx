import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const LEGENDS = [
  { rank: '01', name: 'Sachin', full: 'Sachin Tendulkar', title: 'Master Blaster', role: 'IND', photo: '/images/legends/sachin.jpg' },
  { rank: '02', name: 'Dhoni', full: 'MS Dhoni', title: 'Captain Cool', role: 'IND', photo: '/images/legends/dhoni.jpg' },
  { rank: '03', name: 'Kohli', full: 'Virat Kohli', title: 'The King', role: 'IND', photo: '/images/virat.jpg' },
  { rank: '04', name: 'Ponting', full: 'Ricky Ponting', title: 'Punter', role: 'AUS', photo: '/images/legends/ponting.jpg' },
  { rank: '05', name: 'Warne', full: 'Shane Warne', title: 'Spin King', role: 'AUS', photo: '/images/legends/warne.jpg' },
];

export function LandingPage() {
  const [activeIdx, setActiveIdx] = useState(2);
  const [paused, setPaused] = useState(false);

  // Gentle auto-glide across the 5 legends every 7 seconds (pauses when user hovers)
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % LEGENDS.length);
    }, 7000);
    return () => clearInterval(id);
  }, [paused]);

  return (
    <section className="relative flex min-h-screen flex-1 flex-col justify-center overflow-hidden pt-[70px]">
      {/* Main Split Editorial Hero */}
      <div className="relative mx-auto grid w-full max-w-7xl flex-1 items-center gap-10 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-10">
        {/* LEFT — Clean Typography & Electric Cyan CTA */}
        <div className="text-center lg:col-span-5 lg:text-left">
          <div className="anim-rise anim-delay-1 inline-flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.26em] text-sky-300">
            <span className="h-[1px] w-7 bg-gradient-to-r from-sky-400 to-cyan-200" />
            Live T20 Mega Auction
          </div>

          <h1 className="anim-rise anim-delay-2 mt-4 font-display text-5xl font-extrabold leading-[0.98] tracking-[0.01em] text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)] sm:text-6xl lg:text-[72px]">
            Bid. Build.
            <br />
            <span className="bg-gradient-to-r from-[#e0f2fe] via-[#38bdf8] to-[#0ea5e9] bg-clip-text text-transparent">
              Rule the Pitch.
            </span>
          </h1>

          <p className="anim-rise anim-delay-3 mx-auto mt-4 max-w-md text-sm font-normal leading-relaxed text-slate-200/95 sm:text-[15px] lg:mx-0">
            Host a private auction table with friends, draft cricket icons in real time, and crown the strongest T20 Playing XI.
          </p>

          <div className="anim-rise anim-delay-4 mt-7 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
            <div className="relative">
              <div className="pointer-events-none absolute -inset-1 rounded-2xl bg-sky-400/30 blur-lg" />
              <Link
                to="/dashboard"
                className="btn-sheen relative group inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#bae6fd] via-[#38bdf8] to-[#0284c7] px-7 py-3.5 text-sm font-extrabold text-[#04111f] shadow-[0_14px_34px_-10px_rgba(14,165,233,0.55)] transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_20px_46px_-10px_rgba(56,189,248,0.8)] active:scale-[0.98]"
              >
                Start Auction
                <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
              </Link>
            </div>
          </div>
        </div>

        {/* RIGHT — Staggered Animated 5-Legend Editorial Strip Gallery (lifted higher to reveal bat & ball!) */}
        <div
          className="lg:col-span-7 lg:-mt-24"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div className="overflow-hidden rounded-3xl border border-sky-200/[0.16] bg-[#060d1b]/78 p-1.5 shadow-[0_32px_90px_-20px_rgba(0,0,0,0.88)] backdrop-blur-md">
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
                    style={{ animationDelay: `${140 + idx * 120}ms` }}
                    className={`anim-card-deal group relative overflow-hidden rounded-xl bg-[#0c1424] text-left transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isActive ? 'flex-[2.2]' : 'flex-1 hover:flex-[1.2]'
                    }`}
                  >
                    <img
                      src={p.photo}
                      alt={p.full}
                      className={`h-full w-full object-cover object-[center_18%] transition-all duration-700 ease-out ${
                        isActive
                          ? 'scale-[1.02] grayscale-0 brightness-[0.95] contrast-[1.05] saturate-[1.06]'
                          : 'grayscale-[82%] brightness-[0.54] contrast-[1.12] group-hover:grayscale-[30%] group-hover:brightness-[0.72]'
                      }`}
                    />

                    {/* Unified dark vignette harmonizes every portrait background */}
                    <div
                      className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                        isActive
                          ? 'bg-gradient-to-t from-[#050b16]/95 via-[#050b16]/16 to-[#050b16]/35'
                          : 'bg-gradient-to-t from-[#050b16]/88 via-[#050b16]/42 to-[#050b16]/52'
                      }`}
                    />

                    {/* Rank number top-left */}
                    <span
                      className={`pointer-events-none absolute left-3 top-3 font-mono text-[10px] font-bold tracking-[0.18em] transition-colors ${
                        isActive ? 'text-sky-300' : 'text-white/45'
                      }`}
                    >
                      {p.rank}
                    </span>

                    {/* Active electric cyan top bar + bottom progress line */}
                    {isActive && (
                      <>
                        <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#bae6fd] via-[#38bdf8] to-[#0284c7]" />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-white/10">
                          <div
                            key={`prog-${activeIdx}-${paused}`}
                            className={`h-full w-full bg-sky-400 ${paused ? 'opacity-90' : 'anim-progress'}`}
                            style={{ animationDuration: '7000ms' }}
                          />
                        </div>
                      </>
                    )}

                    {/* Clean Editorial Label */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5 sm:p-4">
                      {isActive ? (
                        <div>
                          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-300">
                            <span>{p.role}</span>
                            <span className="h-1 w-1 rounded-full bg-sky-400/80" />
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
    </section>
  );
}
