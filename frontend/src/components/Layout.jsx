import { Link } from 'react-router-dom';

export function Layout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#060a14] text-[#f1f5f9]">
      <header className="sticky top-0 z-40 border-b border-[#94b3e0]/12 bg-[#060a14]/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="group flex items-center gap-3 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#f6e2b3] via-[#dfb462] to-[#a87624] text-[#060a14] shadow-[0_8px_24px_-6px_rgba(223,180,98,0.45)] transition-transform duration-300 ease-out group-hover:scale-105 group-hover:-rotate-3">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 5l5 5" />
                <path d="M11 8l5 5" />
                <path d="M9.5 14.5L4 20" />
                <path d="M12.5 6.5l5 5-3 3-5-5 3-3z" fill="currentColor" />
                <path d="M3 21h9" />
              </svg>
            </span>
            <div className="leading-tight">
              <div className="font-display text-sm font-extrabold tracking-[0.06em] text-[#f8fafc] sm:text-[15px]">
                CRICKET AUCTION <span className="text-[#e6c27a]">ARENA</span>
              </div>
              <div className="hidden items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.22em] text-[#9fb2cc] sm:flex">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#e6c27a]" />
                T20 Auction Hall
              </div>
            </div>
          </Link>

          <Link
            to="/dashboard"
            className="btn-sheen group inline-flex items-center gap-2 rounded-xl border border-[#f6e2b3]/30 bg-gradient-to-r from-[#ebd094] via-[#dfb462] to-[#c8963e] px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-[#0b1221] shadow-[0_8px_24px_-8px_rgba(223,180,98,0.5)] transition-all duration-300 hover:scale-[1.03] hover:shadow-[0_12px_30px_-8px_rgba(223,180,98,0.65)] active:scale-[0.98] sm:text-[13px]"
          >
            Enter Arena
            <span className="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 flex-col">{children}</main>

      <footer className="border-t border-[#94b3e0]/10 bg-[#050810] py-4">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-1 px-4 text-xs text-[#6f85a6] sm:flex-row sm:px-6">
          <span>Cricket Auction Arena — Private Multiplayer T20 Auctions</span>
          <span>Real-time rooms • Server-verified bidding</span>
        </div>
      </footer>
    </div>
  );
}
