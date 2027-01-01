import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const LEGENDS = [
  { rank: '01', name: 'Sachin', full: 'Sachin Tendulkar', title: 'Master Blaster', role: 'IND', photo: '/images/legends/sachin.jpg' },
  { rank: '02', name: 'Dhoni', full: 'MS Dhoni', title: 'Captain Cool', role: 'IND', photo: '/images/legends/dhoni.jpg' },
  { rank: '03', name: 'Kohli', full: 'Virat Kohli', title: 'The King', role: 'IND', photo: '/images/virat.jpg' },
  { rank: '04', name: 'Ponting', full: 'Ricky Ponting', title: 'Punter', role: 'AUS', photo: '/images/legends/ponting.jpg' },
  { rank: '05', name: 'Warne', full: 'Shane Warne', title: 'Spin King', role: 'AUS', photo: '/images/legends/warne.jpg' },
];

/**
 * Returns the circular signed offset from `activeIdx` (-2, -1, 0, +1, +2)
 * so the 5 legends always form a balanced, symmetric fanned deck of cards!
 */
function getDeckOffset(idx, activeIdx, total) {
  let diff = idx - activeIdx;
  if (diff > total / 2) diff -= total;
  if (diff < -total / 2) diff += total;
  return diff;
}

export function LandingPage() {
  const [activeIdx, setActiveIdx] = useState(2);
  const [paused, setPaused] = useState(false);

  // Smooth auto-shuffle across the 5-card deck every 7 seconds (pauses on hover)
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
        {/* LEFT — Warm Sunset Ember & Crimson Palette matched directly to the stadium sky & red ball! */}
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

        {/* RIGHT — Individual Fanned 3D Deck of 5 Legend Cards (NO outer container box!) */}
        <div
          className="relative flex h-[360px] items-center justify-center sm:h-[420px] lg:col-span-7 lg:-mt-20 lg:h-[450px]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          {LEGENDS.map((p, idx) => {
            const offset = getDeckOffset(idx, activeIdx, LEGENDS.length);
            const abs = Math.abs(offset);
            const isActive = offset === 0;

            // True hand-held fanned deck geometry
            const translateX = offset * 102; // fanned horizontal spread
            const translateY = abs === 0 ? -12 : abs === 1 ? 16 : 44; // subtle arc
            const rotateDeg = offset * 7.5; // natural fan angle
            const scale = isActive ? 1.05 : abs === 1 ? 0.9 : 0.78;
            const zIndex = 30 - abs * 10;

            return (
              <div
                key={p.full}
                className="anim-card-deal absolute"
                style={{
                  zIndex,
                  animationDelay: `${120 + idx * 110}ms`,
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  onFocus={() => setActiveIdx(idx)}
                  className="group relative h-[285px] w-[198px] overflow-hidden rounded-[22px] border text-left transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:h-[340px] sm:w-[235px] lg:h-[372px] lg:w-[258px]"
                  style={{
                    transform: `translate3d(${translateX}px, ${translateY}px, 0) rotate(${rotateDeg}deg) scale(${scale})`,
                    borderColor: isActive ? 'rgba(251, 146, 60, 0.85)' : 'rgba(255, 237, 213, 0.22)',
                    boxShadow: isActive
                      ? '0 34px 72px -16px rgba(0, 0, 0, 0.9), 0 0 38px -8px rgba(249, 115, 22, 0.55)'
                      : '0 24px 48px -18px rgba(0, 0, 0, 0.85)',
                    backgroundColor: '#120d14',
                  }}
                >
                  <img
                    src={p.photo}
                    alt={p.full}
                    className={`h-full w-full object-cover object-[center_18%] transition-all duration-700 ease-out ${
                      isActive
                        ? 'grayscale-0 brightness-[0.98] contrast-[1.06] saturate-[1.08]'
                        : 'grayscale-[45%] brightness-[0.68] contrast-[1.08] group-hover:grayscale-0 group-hover:brightness-[0.88]'
                    }`}
                  />

                  {/* Warm twilight bottom vignette blending straight into the sunset stadium */}
                  <div
                    className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                      isActive
                        ? 'bg-gradient-to-t from-[#12090d]/95 via-[#12090d]/18 to-transparent'
                        : 'bg-gradient-to-t from-[#0e0a10]/92 via-[#0e0a10]/38 to-[#0e0a10]/20'
                    }`}
                  />

                  {/* Subtle top ember rim on the front active card */}
                  {isActive && (
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#ffedd5] via-[#fb923c] to-[#dc2626]" />
                  )}

                  {/* Trading-card corner rank pill */}
                  <span
                    className={`pointer-events-none absolute left-3 top-3 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-black tracking-[0.16em] backdrop-blur-md transition-colors ${
                      isActive
                        ? 'border-orange-300/60 bg-orange-500/25 text-orange-100'
                        : 'border-white/15 bg-black/45 text-white/65'
                    }`}
                  >
                    #{p.rank}
                  </span>

                  {/* Card footer label */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-orange-300">
                      <span>{p.role}</span>
                      <span className="h-1 w-1 rounded-full bg-orange-400" />
                      <span className="truncate">{p.title}</span>
                    </div>
                    <div className="mt-0.5 truncate font-display text-xl font-black text-[#fff7ed] drop-shadow sm:text-2xl">
                      {isActive ? p.full : p.name}
                    </div>

                    {/* Auto-cycle hairline progress on active card */}
                    {isActive && (
                      <div className="mt-2 h-[2px] w-full overflow-hidden rounded-full bg-white/15">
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
    </section>
  );
}
