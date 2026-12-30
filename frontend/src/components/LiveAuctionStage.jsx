import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { INR_CRORE, INR_LAKH, formatInr } from '@cricket-auction/shared';
import {
  playBidSound,
  playGavelSold,
  playUnsoldSound,
  playWarningTick,
} from '../utils/sound.js';

const DEMO_PLAYERS = [
  {
    id: 'virat',
    name: 'Virat Kohli',
    photo: '/images/virat.jpg',
    country: 'India',
    flag: '🇮🇳',
    role: 'Batter',
    style: 'Right-hand • Anchor',
    basePrice: 2 * INR_CRORE,
    tier: 'MARQUEE SET 1',
    accent: 'from-amber-500/30 to-orange-600/10',
    stats: { matches: 252, runs: '8,004', sr: '131.9', avg: '38.7' },
    maxAiValue: 18.5 * INR_CRORE,
  },
  {
    id: 'bumrah',
    name: 'Jasprit Bumrah',
    photo: '/images/bumrah.jpg',
    country: 'India',
    flag: '🇮🇳',
    role: 'Pace Bowler',
    style: 'Right-arm Fast • Death',
    basePrice: 2 * INR_CRORE,
    tier: 'MARQUEE SET 1',
    accent: 'from-sky-500/30 to-blue-700/10',
    stats: { matches: 133, wickets: '165', econ: '7.30', sr: '18.6' },
    maxAiValue: 19 * INR_CRORE,
  },
  {
    id: 'rashid',
    name: 'Rashid Khan',
    photo: '/images/rashid.jpg',
    country: 'Afghanistan',
    flag: '🇦🇫',
    role: 'Spin Bowler',
    style: 'Leg-break • Overseas',
    basePrice: 2 * INR_CRORE,
    tier: 'MARQUEE SET 1',
    accent: 'from-emerald-500/30 to-teal-700/10',
    stats: { matches: 121, wickets: '149', econ: '6.82', sr: '19.1' },
    maxAiValue: 16.5 * INR_CRORE,
    overseas: true,
  },
  {
    id: 'rohit',
    name: 'Rohit Sharma',
    photo: '/images/rohit.jpg',
    country: 'India',
    flag: '🇮🇳',
    role: 'Batter',
    style: 'Right-hand • Opener',
    basePrice: 2 * INR_CRORE,
    tier: 'MARQUEE SET 2',
    accent: 'from-sky-400/30 to-indigo-600/10',
    stats: { matches: 257, runs: '6,628', sr: '131.1', avg: '29.7' },
    maxAiValue: 16 * INR_CRORE,
  },
  {
    id: 'hardik',
    name: 'Hardik Pandya',
    photo: '/images/hardik.jpg',
    country: 'India',
    flag: '🇮🇳',
    role: 'All-Rounder',
    style: 'RHB • Medium-Fast',
    basePrice: 2 * INR_CRORE,
    tier: 'MARQUEE SET 2',
    accent: 'from-violet-500/30 to-indigo-700/10',
    stats: { matches: 137, runs: '2,525', sr: '145.6', wickets: '64' },
    maxAiValue: 15.5 * INR_CRORE,
  },
  {
    id: 'buttler',
    name: 'Jos Buttler',
    photo: '/images/buttler.jpg',
    country: 'England',
    flag: '🏴',
    role: 'Wicketkeeper',
    style: 'Right-hand • Opener',
    basePrice: 2 * INR_CRORE,
    tier: 'MARQUEE SET 2',
    accent: 'from-amber-400/30 to-red-600/10',
    stats: { matches: 107, runs: '3,582', sr: '147.5', avg: '38.1' },
    maxAiValue: 14.5 * INR_CRORE,
    overseas: true,
  },
];

const INITIAL_TEAMS = [
  { id: 'you', name: 'YOUR TEAM', code: 'YOU', color: '#f59e0b', badgeBg: 'bg-amber-500', purse: 100 * INR_CRORE, squad: [], isUser: true },
  { id: 'rt', name: 'Royal Titans', code: 'RTN', color: '#ef4444', badgeBg: 'bg-rose-500', purse: 100 * INR_CRORE, squad: [] },
  { id: 'ck', name: 'Coastal Kings', code: 'CSK', color: '#eab308', badgeBg: 'bg-yellow-400', purse: 100 * INR_CRORE, squad: [] },
  { id: 'mw', name: 'Metro Warriors', code: 'MWR', color: '#38bdf8', badgeBg: 'bg-sky-400', purse: 100 * INR_CRORE, squad: [] },
  { id: 'ds', name: 'Deccan Strikers', code: 'DST', color: '#10b981', badgeBg: 'bg-emerald-500', purse: 100 * INR_CRORE, squad: [] },
];

const BID_TIMER_SECONDS = 12;

export function LiveAuctionStage() {
  const [lotIndex, setLotIndex] = useState(0);
  const [teams, setTeams] = useState(INITIAL_TEAMS);
  const [currentBid, setCurrentBid] = useState(DEMO_PLAYERS[0].basePrice);
  const [highestTeamId, setHighestTeamId] = useState(null);
  const [timeLeft, setTimeLeft] = useState(BID_TIMER_SECONDS);
  const [lotStatus, setLotStatus] = useState('open'); // 'open' | 'sold' | 'unsold'
  const [bidFeed, setBidFeed] = useState([]);
  const [flashKey, setFlashKey] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const [completedAll, setCompletedAll] = useState(false);

  const aiTimeoutRef = useRef(null);
  const prevTimeRef = useRef(BID_TIMER_SECONDS);

  const player = DEMO_PLAYERS[lotIndex];
  const userTeam = teams[0];
  const highestTeam = useMemo(
    () => teams.find((t) => t.id === highestTeamId) || null,
    [teams, highestTeamId]
  );

  const nextMinBid = highestTeamId ? currentBid + 20 * INR_LAKH : player.basePrice;
  const userCanBid = (amount) =>
    lotStatus === 'open' && highestTeamId !== 'you' && userTeam.purse >= amount;

  const placeBid = useCallback(
    (teamId, amount) => {
      if (lotStatus !== 'open') return false;
      const team = teams.find((t) => t.id === teamId);
      if (!team || team.purse < amount || teamId === highestTeamId) return false;

      const requiredMin = highestTeamId ? currentBid + 20 * INR_LAKH : player.basePrice;
      if (amount < requiredMin) return false;

      setCurrentBid(amount);
      setHighestTeamId(teamId);
      setTimeLeft(BID_TIMER_SECONDS);
      setFlashKey((k) => k + 1);
      setBidFeed((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          teamId: team.id,
          teamName: team.name,
          teamCode: team.code,
          color: team.color,
          isUser: Boolean(team.isUser),
          amount,
          playerName: player.name,
          time: new Date().toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' }),
        },
        ...prev.slice(0, 9),
      ]);

      if (soundOn) playBidSound(Boolean(team.isUser));
      return true;
    },
    [lotStatus, teams, highestTeamId, currentBid, player, soundOn]
  );

  // Finalize current lot when countdown hits zero
  const finalizeLot = useCallback(() => {
    if (aiTimeoutRef.current) {
      clearTimeout(aiTimeoutRef.current);
      aiTimeoutRef.current = null;
    }

    if (highestTeamId) {
      setLotStatus('sold');
      setTeams((prev) =>
        prev.map((t) =>
          t.id === highestTeamId
            ? {
                ...t,
                purse: t.purse - currentBid,
                squad: [...t.squad, { name: player.name, role: player.role, price: currentBid, overseas: Boolean(player.overseas) }],
              }
            : t
        )
      );
      if (soundOn) playGavelSold();
    } else {
      setLotStatus('unsold');
      if (soundOn) playUnsoldSound();
    }
  }, [highestTeamId, currentBid, player, soundOn]);

  // Countdown tick
  useEffect(() => {
    if (lotStatus !== 'open' || completedAll) return;

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [lotStatus, completedAll, lotIndex, flashKey]);

  // Sound tick under 4s and trigger hammer on 0
  useEffect(() => {
    if (lotStatus !== 'open') return;
    if (timeLeft === 0) {
      finalizeLot();
    } else if (timeLeft <= 3 && timeLeft < prevTimeRef.current && soundOn) {
      playWarningTick();
    }
    prevTimeRef.current = timeLeft;
  }, [timeLeft, lotStatus, finalizeLot, soundOn]);

  // Simulated AI rival bidders — gives genuine auction floor energy!
  useEffect(() => {
    if (lotStatus !== 'open' || completedAll) return;
    if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);

    const eligibleAi = teams.filter(
      (t) =>
        !t.isUser &&
        t.id !== highestTeamId &&
        t.purse >= nextMinBid &&
        nextMinBid <= player.maxAiValue
    );

    if (eligibleAi.length === 0) return;

    // Opening bid happens quickly; follow-up bids feel tense & human
    const isOpening = !highestTeamId;
    const delayMs = isOpening ? 1600 + Math.random() * 1400 : 1900 + Math.random() * 2600;

    // Higher chance to stay in early, tapering near player ceiling
    const priceRatio = nextMinBid / player.maxAiValue;
    const bidChance = isOpening ? 0.92 : Math.max(0.32, 0.95 - priceRatio * 0.65);

    if (Math.random() > bidChance && !isOpening) return;

    aiTimeoutRef.current = setTimeout(() => {
      const bidder = eligibleAi[Math.floor(Math.random() * eligibleAi.length)];
      const jump = nextMinBid < 8 * INR_CRORE && Math.random() < 0.22 ? 50 * INR_LAKH : 20 * INR_LAKH;
      const amount = highestTeamId ? currentBid + jump : player.basePrice;
      if (amount <= bidder.purse && amount <= player.maxAiValue) {
        placeBid(bidder.id, amount);
      }
    }, delayMs);

    return () => {
      if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
    };
  }, [lotStatus, completedAll, highestTeamId, nextMinBid, teams, player, currentBid, placeBid]);

  const handleNextPlayer = () => {
    if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
    if (lotIndex + 1 >= DEMO_PLAYERS.length) {
      setCompletedAll(true);
      return;
    }
    const nextIdx = lotIndex + 1;
    setLotIndex(nextIdx);
    setCurrentBid(DEMO_PLAYERS[nextIdx].basePrice);
    setHighestTeamId(null);
    setTimeLeft(BID_TIMER_SECONDS);
    setLotStatus('open');
    setBidFeed([]);
    prevTimeRef.current = BID_TIMER_SECONDS;
  };

  const handleResetDemo = () => {
    if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
    setLotIndex(0);
    setTeams(INITIAL_TEAMS.map((t) => ({ ...t, squad: [] })));
    setCurrentBid(DEMO_PLAYERS[0].basePrice);
    setHighestTeamId(null);
    setTimeLeft(BID_TIMER_SECONDS);
    setLotStatus('open');
    setBidFeed([]);
    setCompletedAll(false);
    prevTimeRef.current = BID_TIMER_SECONDS;
  };

  const timerPct = (timeLeft / BID_TIMER_SECONDS) * 100;
  const isUrgent = lotStatus === 'open' && timeLeft <= 4;

  const auctioneerCall =
    lotStatus === 'sold'
      ? `SOLD TO ${highestTeam?.name?.toUpperCase()}!`
      : lotStatus === 'unsold'
      ? 'PASSED — UNSOLD'
      : timeLeft <= 2
      ? 'GOING TWICE...'
      : timeLeft <= 4
      ? 'GOING ONCE...'
      : highestTeamId === 'you'
      ? 'YOU HOLD THE HAMMER!'
      : highestTeamId
      ? `LEADING BID: ${highestTeam?.name?.toUpperCase()}`
      : 'OPENING BID ON THE FLOOR';

  return (
    <div id="live-stage" className="scroll-mt-20">
      {/* Stage Header Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-rose-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
            Interactive Floor
          </span>
          <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
            Lot {lotIndex + 1} of {DEMO_PLAYERS.length} • {player.tier}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10"
          >
            {soundOn ? '🔊 Sound On' : '🔇 Sound Off'}
          </button>
          <button
            type="button"
            onClick={handleResetDemo}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10"
          >
            ↺ Reset Floor
          </button>
        </div>
      </div>

      {/* Main Split Stage */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Player Card + Active Hammer + Bidder Controls */}
        <div className="relative overflow-hidden rounded-2xl border border-amber-500/25 bg-gradient-to-br from-[#0e1525] via-[#0a0f1c] to-[#070b14] shadow-2xl shadow-black/50 lg:col-span-8">
          {/* Spotlight glow */}
          <div
            className={`pointer-events-none absolute -top-28 right-0 h-72 w-72 rounded-full bg-gradient-to-br ${player.accent} blur-3xl`}
          />

          {completedAll ? (
            <div className="flex min-h-[420px] flex-col items-center justify-center p-8 text-center">
              <div className="rounded-full border border-amber-400/40 bg-amber-500/15 px-4 py-1 text-xs font-bold uppercase tracking-widest text-amber-300">
                Session Complete
              </div>
              <h3 className="mt-4 text-3xl font-extrabold text-white">
                Hammer Down — All 6 Marquee Lots Closed!
              </h3>
              <p className="mt-2 max-w-md text-sm text-slate-400">
                You signed <span className="font-bold text-amber-300">{userTeam.squad.length}</span> marquee player
                {userTeam.squad.length === 1 ? '' : 's'} with{' '}
                <span className="font-bold text-emerald-400">{formatInr(userTeam.purse)}</span> remaining in your purse.
              </p>
              <button
                type="button"
                onClick={handleResetDemo}
                className="mt-6 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-6 py-3 text-sm font-extrabold uppercase tracking-wider text-slate-950 transition hover:from-amber-300 hover:to-amber-400"
              >
                Run Another Auction Round
              </button>
            </div>
          ) : (
            <div className="relative p-5 sm:p-7">
              {/* Auctioneer status strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div
                  className={`text-xs font-extrabold uppercase tracking-widest sm:text-sm ${
                    lotStatus === 'sold'
                      ? 'text-emerald-400'
                      : lotStatus === 'unsold'
                      ? 'text-slate-400'
                      : isUrgent
                      ? 'text-rose-400 animate-pulse'
                      : highestTeamId === 'you'
                      ? 'text-amber-300'
                      : 'text-sky-300'
                  }`}
                >
                  {auctioneerCall}
                </div>

                {/* Countdown */}
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Timer
                  </span>
                  <div
                    className={`flex h-10 min-w-[3.2rem] items-center justify-center rounded-xl border px-3 font-mono text-xl font-extrabold tabular-nums transition ${
                      lotStatus !== 'open'
                        ? 'border-white/10 bg-white/5 text-slate-500'
                        : isUrgent
                        ? 'border-rose-500/60 bg-rose-500/20 text-rose-300 shadow-lg shadow-rose-500/20'
                        : 'border-amber-400/40 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    {lotStatus === 'open' ? `${timeLeft}s` : '0s'}
                  </div>
                </div>
              </div>

              {/* Countdown progress bar */}
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                <div
                  className={`h-full transition-all duration-700 ${
                    isUrgent ? 'bg-rose-500' : 'bg-gradient-to-r from-emerald-400 to-amber-400'
                  }`}
                  style={{ width: `${lotStatus === 'open' ? timerPct : 0}%` }}
                />
              </div>

              {/* Player Showcase */}
              <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-center">
                {/* Real player portrait card */}
                <div className="relative mx-auto h-44 w-36 shrink-0 overflow-hidden rounded-2xl border-2 border-amber-400/45 bg-slate-900 shadow-2xl sm:mx-0">
                  <img
                    src={player.photo}
                    alt={player.name}
                    className="h-full w-full object-cover object-top"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/75 to-transparent" />
                  <span className="absolute bottom-2 right-2 rounded-md border border-white/15 bg-black/70 px-1.5 py-0.5 text-sm">
                    {player.flag}
                  </span>
                  {player.overseas && (
                    <span className="absolute left-2 top-2 rounded bg-sky-500/85 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      OS
                    </span>
                  )}
                </div>

                {/* Details */}
                <div className="flex-1 text-center sm:text-left">
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    {player.role} • {player.country}
                  </div>
                  <h3 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                    {player.name}
                  </h3>
                  <p className="mt-1 text-sm text-slate-400">{player.style}</p>

                  <div className="mt-4 grid grid-cols-3 gap-2 sm:max-w-md">
                    {Object.entries(player.stats).slice(0, 3).map(([label, val]) => (
                      <div
                        key={label}
                        className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-center"
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          {label}
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-white">{val}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Current Bid Readout */}
              <div
                key={flashKey}
                className={`mt-6 flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/10 bg-black/40 p-5 sm:flex-row ${
                  flashKey > 0 && lotStatus === 'open' ? 'animate-bid-flash' : ''
                }`}
              >
                <div className="text-center sm:text-left">
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                    {highestTeam ? 'Current Highest Bid' : 'Base Price'}
                  </div>
                  <div className="mt-1 text-4xl font-black tracking-tight text-amber-400 tabular-nums sm:text-5xl">
                    {formatInr(currentBid)}
                  </div>
                </div>

                <div className="text-center sm:text-right">
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                    Holding Paddle
                  </div>
                  {highestTeam ? (
                    <div className="mt-1.5 inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: highestTeam.color }}
                      />
                      <span className="text-base font-extrabold text-white">
                        {highestTeam.name}
                      </span>
                    </div>
                  ) : (
                    <div className="mt-1.5 text-sm font-semibold text-slate-500">
                      Waiting for opening bid…
                    </div>
                  )}
                </div>
              </div>

              {/* Interactive Bidder Controls */}
              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                {lotStatus === 'open' ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={!userCanBid(nextMinBid)}
                        onClick={() => placeBid('you', nextMinBid)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-slate-950 shadow-lg shadow-amber-500/25 transition hover:from-amber-300 hover:to-amber-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 sm:flex-initial"
                      >
                        <span className="text-base">✋</span>
                        {highestTeamId === 'you'
                          ? 'Highest Bidder'
                          : `Raise Paddle • ${formatInr(nextMinBid)}`}
                      </button>

                      <button
                        type="button"
                        disabled={!userCanBid((highestTeamId ? currentBid : player.basePrice - 50 * INR_LAKH) + 50 * INR_LAKH)}
                        onClick={() =>
                          placeBid('you', highestTeamId ? currentBid + 50 * INR_LAKH : player.basePrice + 50 * INR_LAKH)
                        }
                        className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-amber-300 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        +₹50 L
                      </button>

                      <button
                        type="button"
                        disabled={!userCanBid((highestTeamId ? currentBid : player.basePrice) + 1 * INR_CRORE)}
                        onClick={() =>
                          placeBid('you', highestTeamId ? currentBid + 1 * INR_CRORE : player.basePrice + 1 * INR_CRORE)
                        }
                        className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-emerald-300 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        +₹1 Cr
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <div className="text-right">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Your Purse
                        </div>
                        <div className="text-sm font-extrabold text-emerald-400 tabular-nums">
                          {formatInr(userTeam.purse)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleNextPlayer}
                        className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10"
                      >
                        Skip →
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex w-full flex-wrap items-center justify-between gap-3">
                    <div className="text-sm text-slate-300">
                      {lotStatus === 'sold' ? (
                        <>
                          <span className="font-bold text-emerald-400">{player.name}</span> sold to{' '}
                          <span className="font-bold text-white">{highestTeam?.name}</span> for{' '}
                          <span className="font-bold text-amber-400">{formatInr(currentBid)}</span>.
                        </>
                      ) : (
                        <>
                          No bids received for <span className="font-bold text-white">{player.name}</span>.
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleNextPlayer}
                      className="rounded-xl bg-emerald-500 px-5 py-3 text-sm font-extrabold uppercase tracking-wider text-slate-950 transition hover:bg-emerald-400"
                    >
                      {lotIndex + 1 >= DEMO_PLAYERS.length ? 'Finish Round' : 'Next Player →'}
                    </button>
                  </div>
                )}
              </div>

              {/* Cinematic SOLD / UNSOLD gavel stamp overlay */}
              {lotStatus !== 'open' && (
                <div className="pointer-events-none absolute right-6 top-20 z-10 animate-gavel-stamp">
                  <div
                    className={`rounded-xl border-4 px-5 py-2 text-2xl font-black uppercase tracking-widest shadow-2xl sm:text-3xl ${
                      lotStatus === 'sold'
                        ? 'border-emerald-400 bg-emerald-950/90 text-emerald-300'
                        : 'border-slate-500 bg-slate-900/90 text-slate-300'
                    }`}
                  >
                    {lotStatus === 'sold' ? 'SOLD!' : 'UNSOLD'}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Live Bid Feed + Franchise Purses */}
        <div className="flex flex-col gap-5 lg:col-span-4">
          {/* Live Bid History */}
          <div className="rounded-2xl border border-white/10 bg-[#0b101d] p-5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-300">
                Live Bid Feed
              </h4>
              <span className="text-[11px] text-slate-500">{bidFeed.length} bids</span>
            </div>

            <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
              {bidFeed.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-slate-500">
                  Raise your paddle to open bidding!
                </div>
              ) : (
                bidFeed.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                      idx === 0
                        ? 'border-amber-400/40 bg-amber-500/10'
                        : 'border-white/5 bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: entry.color }}
                      />
                      <span className={`font-bold ${entry.isUser ? 'text-amber-300' : 'text-white'}`}>
                        {entry.teamName}
                      </span>
                    </div>
                    <span className="font-mono font-extrabold text-emerald-300 tabular-nums">
                      {formatInr(entry.amount)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Franchise Table Purses */}
          <div className="flex-1 rounded-2xl border border-white/10 bg-[#0b101d] p-5">
            <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-300">
              Franchise Purses
            </h4>
            <div className="mt-3 space-y-2.5">
              {teams.map((t) => {
                const isLead = t.id === highestTeamId && lotStatus === 'open';
                return (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 transition ${
                      isLead
                        ? 'border-amber-400/50 bg-amber-500/10'
                        : t.isUser
                        ? 'border-amber-500/25 bg-white/[0.04]'
                        : 'border-white/5 bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[10px] font-black text-slate-950"
                        style={{ backgroundColor: t.color }}
                      >
                        {t.code}
                      </span>
                      <div>
                        <div className={`text-xs font-bold ${t.isUser ? 'text-amber-300' : 'text-white'}`}>
                          {t.name}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {t.squad.length} bought
                        </div>
                      </div>
                    </div>
                    <div className="font-mono text-xs font-bold text-emerald-400 tabular-nums">
                      {formatInr(t.purse)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Your Acquired Squad Strip */}
      {userTeam.squad.length > 0 && (
        <div className="mt-5 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
              Your Signed Players ({userTeam.squad.length})
            </span>
            <span className="text-xs text-slate-400">
              Spent {formatInr(100 * INR_CRORE - userTeam.purse)} • Remaining{' '}
              <span className="font-bold text-emerald-400">{formatInr(userTeam.purse)}</span>
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {userTeam.squad.map((p) => (
              <span
                key={p.name}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-400/30 bg-black/40 px-3 py-1.5 text-xs font-semibold text-white"
              >
                {p.name}
                <span className="font-mono text-amber-300">{formatInr(p.price)}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
