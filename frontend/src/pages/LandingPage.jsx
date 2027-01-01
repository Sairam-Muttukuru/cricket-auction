import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const LEGENDS = [
  { rank: 'A', num: '1', name: 'Sachin', full: 'Sachin Tendulkar', title: 'Master Blaster', role: 'IND', suit: '♠', suitRed: false, photo: '/images/legends/sachin.jpg' },
  { rank: '2', num: '2', name: 'Dhoni', full: 'MS Dhoni', title: 'Captain Cool', role: 'IND', suit: '♦', suitRed: true, photo: '/images/legends/dhoni.jpg' },
  { rank: '3', num: '3', name: 'Kohli', full: 'Virat Kohli', title: 'The King', role: 'IND', suit: '♠', suitRed: false, photo: '/images/virat.jpg' },
  { rank: '4', num: '4', name: 'Ponting', full: 'Ricky Ponting', title: 'Punter', role: 'AUS', suit: '♥', suitRed: true, photo: '/images/legends/ponting.jpg' },
  { rank: '5', num: '5', name: 'Warne', full: 'Shane Warne', title: 'Spin King', role: 'AUS', suit: '♣', suitRed: false, photo: '/images/legends/warne.jpg' },
];

// Exact bottom-pivoted playing-card fan angles matching a hand-held deck (A -> 2 -> 3 -> 4 -> 5!)
const FAN_ANGLES = [-22, -11, 0, 11, 22];
const FAN_X = [-78, -38, 2, 42, 82];
const FAN_Y = [10, 4, 0, 4, 12];

export function LandingPage() {
  // Default front card is #5 (rightmost card completely visible on top — exact hand-fan layout!)
  const [activeIdx, setActiveIdx] = useState(4);
  const [paused, setPaused] = useState(false);

  // Smoothly cycle which card pops to the front every 7 seconds (pauses on hover)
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
      <div className="relative mx-auto grid w-full max-w-7xl flex-1 items-center gap-10 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:py-10">
        {/* LEFT — Sunset Ember & Cherry Crimson Headline matched to the sunset sky & red leather ball */}
        <div className="text-center lg:col-span-5 lg:text-left">
          <div className="anim-rise anim-delay-1 inline-flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.26em] text-orange-300">
            <span className="h-[1px] w-7 bg-gradient-to-r from-orange-400 to-rose-300" />
            Live T20 Mega Auction
          </div>

          <h1 className="anim-rise anim-delay-2 mt-4 font-display text-5xl font-extrabold leading-[0.98] tracking-[0.01em] text-[#fff7ed] drop-shadow-[0_6px_26px_rgba(0,0,0,0.55)] sm:text-6xl lg:text-[74px]">
            Bid. Build.
            <br />
            <span className="bg-gradient-to-r from-[#ffedd5] via-[#fb923c] to-[#dc2626] bg-clip-text text-transparent">
              Rule the Pitch.
            </span>
          </h1>

          <p className="anim-rise anim-delay-3 mx-auto mt-4 max-w-md text-sm font-normal leading-relaxed text-orange-50/88 sm:text-[15px] lg:mx-0">
            Host a private auction table with friends, draft cricket icons in real time, and crown the strongest T20 Playing XI.
          </p>

          <div className="anim-rise anim-delay-4 mt-7 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
            <div className="relative">
              <div className="pointer-events-none absolute -inset-1.5 rounded-2xl bg-gradient-to-r from-orange-500/40 to-red-600/35 blur-lg" />
              <Link
                to="/dashboard"
                className="btn-sheen relative group inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#fb923c] via-[#f97316] to-[#dc2626] px-8 py-3.5 text-sm font-extrabold uppercase tracking-[0.08em] text-[#fff7ed] shadow-[0_14px_34px_-10px_rgba(234,88,12,0.7)] transition-all duration-300 hover:scale-[1.03] hover:shadow-[0_20px_48px_-10px_rgba(220,38,38,0.85)] active:scale-[0.98]"
              >
                Start Auction
                <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
              </Link>
            </div>
          </div>
        </div>

        {/* RIGHT — Authentic Hand-Held Pivoted Playing-Card Fan (bottom-center pivot, crisp white borders, peeking corner indices!) */}
        <div
          className="relative flex h-[380px] items-end justify-center pb-8 sm:h-[430px] lg:col-span-7 lg:-mt-16 lg:h-[470px]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div className="relative h-[310px] w-[220px] sm:h-[355px] sm:w-[250px] lg:h-[385px] lg:w-[272px]">
            {LEGENDS.map((p, idx) => {
              const isActive = idx === activeIdx;
              const angle = FAN_ANGLES[idx];
              const tx = FAN_X[idx];
              const ty = FAN_Y[idx];

              // Natural left-to-right hand stacking (1..5), lifting the selected card cleanly forward!
              const zIndex = isActive ? 40 : 10 + idx;
              const liftY = isActive ? ty - 28 : ty;
              const scale = isActive ? 1.06 : 1;

              return (
                <div
                  key={p.full}
                  className="anim-card-deal absolute inset-0"
                  style={{
                    zIndex,
                    transformOrigin: '50% 108%',
                    animationDelay: `${100 + idx * 120}ms`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onFocus={() => setActiveIdx(idx)}
                    className="group relative h-full w-full overflow-hidden rounded-[18px] border-[3px] bg-[#161015] text-left transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      transformOrigin: '50% 108%',
                      transform: `translate3d(${tx}px, ${liftY}px, 0) rotate(${angle}deg) scale(${scale})`,
                      borderColor: isActive ? '#fff7ed' : '#f1e7dc',
                      boxShadow: isActive
                        ? '-8px 24px 48px -10px rgba(0, 0, 0, 0.92), 0 0 32px -4px rgba(249, 115, 22, 0.55)'
                        : '-6px 14px 30px -8px rgba(0, 0, 0, 0.82)',
                    }}
                  >
                    {/* Inner playing-card photo frame */}
                    <img
                      src={p.photo}
                      alt={p.full}
                      className={`h-full w-full object-cover object-[center_18%] transition-all duration-500 ${
                        isActive
                          ? 'brightness-[1] contrast-[1.05] saturate-[1.08]'
                          : 'brightness-[0.82] contrast-[1.06] saturate-[0.9] group-hover:brightness-[0.98]'
                      }`}
                    />

                    {/* Soft warm bottom scrim so name pops */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#12090d]/95 via-[#12090d]/45 to-transparent" />

                    {/* Classic Playing-Card Top-Left Index Badge (peeks out along every fanned card edge!) */}
                    <div
                      className="pointer-events-none absolute left-2 top-2 flex flex-col items-center rounded-lg bg-[#fff7ed] px-1.5 py-1 leading-none shadow-md"
                      style={{ color: p.suitRed ? '#dc2626' : '#111827' }}
                    >
                      <span className="font-display text-base font-black leading-none">
                        {p.rank}
                      </span>
                      <span className="mt-0.5 text-[11px] leading-none">{p.suit}</span>
                    </div>

                    {/* Classic Playing-Card Bottom-Right Mini Index */}
                    <div
                      className="pointer-events-none absolute right-2 top-2 flex flex-col items-center rounded-lg bg-[#fff7ed]/90 px-1.5 py-0.5 leading-none opacity-85 shadow"
                      style={{ color: p.suitRed ? '#dc2626' : '#111827' }}
                    >
                      <span className="font-display text-xs font-black leading-none">
                        {p.rank}
                      </span>
                      <span className="text-[9px] leading-none">{p.suit}</span>
                    </div>

                    {/* Player Caption */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-orange-300">
                        <span>{p.role}</span>
                        <span className="h-1 w-1 rounded-full bg-orange-400" />
                        <span className="truncate">{p.title}</span>
                      </div>
                      <div className="mt-0.5 truncate font-display text-xl font-black text-[#fff7ed] drop-shadow sm:text-2xl">
                        {p.full}
                      </div>
                      {isActive && (
                        <div className="mt-2 h-[2px] w-full overflow-hidden rounded-full bg-white/20">
                          <div
                            key={`prog-${activeIdx}-${paused}`}
                            className={`h-full w-full bg-gradient-to-r from-orange-300 to-red-500 ${
                              paused ? 'opacity-90' : 'anim-progress'
                            }`}
                            style={{ animationDuration: '7000ms' }}
                          />
                        </div>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
