import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { IPL_TEAMS } from '@cricket-auction/shared';
import { getParticipantId, getSavedDisplayName, saveDisplayName } from '../utils/identity.js';
import { Alert } from '../components/Alert.jsx';
import { TeamLogo } from '../components/TeamLogo.jsx';

export function DashboardPage() {
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(getSavedDisplayName());
  const [roomName, setRoomName] = useState('Friends T20 Mega Auction');
  const [purseCr, setPurseCr] = useState(100);
  const [timerSec, setTimerSec] = useState(20);
  const [incrementLakhs, setIncrementLakhs] = useState(20);
  const [minSquadSize, setMinSquadSize] = useState(11);
  const [maxSquadSize, setMaxSquadSize] = useState(15);
  const [maxOverseasInSquad, setMaxOverseasInSquad] = useState(6);
  const [maxSubstitutes, setMaxSubstitutes] = useState(4);

  const [joinCode, setJoinCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');
  const [apiStatus, setApiStatus] = useState('checking'); // 'checking' | 'online' | 'degraded' | 'offline'

  useEffect(() => {
    fetch('/api/health')
      .then(async (r) => {
        if (r.ok) {
          setApiStatus('online');
          return;
        }
        const data = await r.json().catch(() => null);
        if (data?.service === 'cricket-auction-arena') {
          setApiStatus('degraded');
        } else {
          setApiStatus('offline');
        }
      })
      .catch(() => setApiStatus('offline'));
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    const cleanName = displayName.trim();
    if (!cleanName) {
      setError('Enter your display name first.');
      return;
    }
    saveDisplayName(cleanName);
    setCreating(true);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: roomName.trim() || 'T20 Mega Auction',
          adminName: cleanName,
          adminId: getParticipantId(),
          purseCr: Number(purseCr),
          timerSec: Number(timerSec),
          incrementLakhs: Number(incrementLakhs),
          minSquadSize: Number(minSquadSize),
          maxSquadSize: Number(maxSquadSize),
          maxOverseasInSquad: Number(maxOverseasInSquad),
          maxOverseasInXi: 4,
          maxSubstitutes: Number(maxSubstitutes),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || 'Could not create room.');
        return;
      }
      navigate(`/room/${data.code}`);
    } catch {
      setError('Backend server is unreachable. Make sure the backend is running.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    setError('');
    const cleanName = displayName.trim();
    const code = joinCode.trim().toUpperCase();
    if (!cleanName) {
      setError('Enter your display name first.');
      return;
    }
    if (code.length < 4) {
      setError('Enter a valid room code.');
      return;
    }
    saveDisplayName(cleanName);
    setJoining(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`);
      if (!res.ok) {
        setError(`Room "${code}" was not found. Double-check the code.`);
        return;
      }
      navigate(`/room/${code}`);
    } catch {
      setError('Backend server is unreachable. Make sure the backend is running.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="arena-grid flex-1 px-4 py-10 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#94b3e0]/12 pb-6 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#38bdf8]/25 bg-[#38bdf8]/[0.07] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7dd3fc]">
              No Login Needed • Live WebSockets
            </span>
            <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#f8fafc] sm:text-4xl">
              Enter the <span className="text-champagne">Auction Hall</span>
            </h1>
            <p className="mt-1.5 text-sm text-[#9fb2cc]">
              Create a private T20 room as Admin, or join your friends with a 6-character code.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 self-start rounded-full border border-[#94b3e0]/15 bg-[#0b1221]/80 px-3.5 py-1.5 text-xs backdrop-blur sm:self-auto">
            <span
              className={`h-2 w-2 rounded-full ${
                apiStatus === 'online'
                  ? 'bg-emerald-400'
                  : apiStatus === 'degraded'
                  ? 'bg-amber-400'
                  : apiStatus === 'offline'
                  ? 'bg-rose-400'
                  : 'bg-slate-500 animate-pulse'
              }`}
            />
            <span className="text-[#cbd5e1]">
              {apiStatus === 'online'
                ? 'Live Server Ready'
                : apiStatus === 'degraded'
                ? 'Live Rooms Ready (D1 Pending)'
                : apiStatus === 'offline'
                ? 'Backend Offline (run backend)'
                : 'Connecting...'}
            </span>
          </div>
        </div>

        {/* Display Name Bar */}
        <div className="mt-6 rounded-2xl border border-[#38bdf8]/25 bg-[#0b1221]/80 p-5 backdrop-blur-md">
          <label
            htmlFor="displayName"
            className="block text-xs font-semibold uppercase tracking-[0.18em] text-[#7dd3fc]"
          >
            Your Display Name (Shown at the Auction Table)
          </label>
          <input
            id="displayName"
            type="text"
            maxLength={30}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="e.g. Arjun, Rohit, Karthik..."
            className="mt-2 w-full max-w-md rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-4 py-3 text-sm font-medium text-white placeholder-[#5c7291] focus:border-[#38bdf8] focus:outline-none focus:ring-1 focus:ring-[#38bdf8]"
          />
        </div>

        {error && (
          <div className="mt-4">
            <Alert type="error">{error}</Alert>
          </div>
        )}

        {/* Create vs Join Cards */}
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Create Room (Admin) */}
          <form
            onSubmit={handleCreate}
            className="rounded-3xl border border-[#94b3e0]/16 bg-[#0b1221]/75 p-6 backdrop-blur-md lg:col-span-7"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7dd3fc]">
                  Become Room Admin
                </span>
                <h2 className="mt-1 font-display text-xl font-bold text-white">
                  Create Private Auction Room
                </h2>
              </div>
              <span className="rounded-xl border border-[#38bdf8]/30 bg-[#38bdf8]/10 px-3 py-1 text-xs font-bold text-[#7dd3fc]">
                10 Teams • T20
              </span>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#b6c3d8]">Room Name</label>
                <input
                  type="text"
                  maxLength={50}
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-4 py-2.5 text-sm text-white focus:border-[#38bdf8] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#b6c3d8]">Purse (Cr)</label>
                  <select
                    value={purseCr}
                    onChange={(e) => setPurseCr(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-3 py-2.5 text-sm text-white focus:border-[#38bdf8] focus:outline-none"
                  >
                    <option value={80}>₹80 Cr</option>
                    <option value={100}>₹100 Cr</option>
                    <option value={120}>₹120 Cr</option>
                    <option value={150}>₹150 Cr</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#b6c3d8]">Timer (sec)</label>
                  <select
                    value={timerSec}
                    onChange={(e) => setTimerSec(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-3 py-2.5 text-sm text-white focus:border-[#38bdf8] focus:outline-none"
                  >
                    <option value={12}>12s (Fast)</option>
                    <option value={15}>15s</option>
                    <option value={20}>20s (Std)</option>
                    <option value={30}>30s</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#b6c3d8]">Increment</label>
                  <select
                    value={incrementLakhs}
                    onChange={(e) => setIncrementLakhs(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-3 py-2.5 text-sm text-white focus:border-[#38bdf8] focus:outline-none"
                  >
                    <option value={10}>₹10 L</option>
                    <option value={20}>₹20 L</option>
                    <option value={25}>₹25 L</option>
                    <option value={50}>₹50 L</option>
                  </select>
                </div>
              </div>

              {/* T20 Squad Rules: Min & Max Players, Overseas, Substitutes */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-[#b6c3d8]">Min Players</label>
                  <select
                    value={minSquadSize}
                    onChange={(e) => setMinSquadSize(Math.min(maxSquadSize, Number(e.target.value)))}
                    className="mt-1.5 w-full rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-3 py-2.5 text-sm text-white focus:border-[#38bdf8] focus:outline-none"
                  >
                    {[8, 10, 11, 12, 13, 14, 15]
                      .filter((n) => n <= maxSquadSize)
                      .map((n) => (
                        <option key={n} value={n}>
                          Min {n}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#b6c3d8]">Max Players</label>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {[15, 20].map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => {
                          setMaxSquadSize(size);
                          if (minSquadSize > size) setMinSquadSize(size);
                          setMaxOverseasInSquad(size === 20 ? 8 : 6);
                        }}
                        className={`rounded-xl border py-2 text-xs font-extrabold transition ${
                          maxSquadSize === size
                            ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-[#e0f2fe]'
                            : 'border-[#94b3e0]/20 bg-[#060a14] text-[#9fb2cc] hover:text-white'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#b6c3d8]">Max Foreign</label>
                  <select
                    value={maxOverseasInSquad}
                    onChange={(e) => setMaxOverseasInSquad(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-3 py-2.5 text-sm text-white focus:border-[#38bdf8] focus:outline-none"
                  >
                    <option value={4}>4 OS</option>
                    <option value={6}>6 OS</option>
                    <option value={8}>8 OS</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#b6c3d8]">Substitutes</label>
                  <select
                    value={maxSubstitutes}
                    onChange={(e) => setMaxSubstitutes(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-3 py-2.5 text-sm text-white focus:border-[#38bdf8] focus:outline-none"
                  >
                    <option value={0}>0 Subs</option>
                    <option value={2}>2 Subs</option>
                    <option value={3}>3 Subs</option>
                    <option value={4}>4 Subs</option>
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-[#8da3c4]">
                Min <strong className="text-[#7dd3fc]">2 teams</strong>, max <strong className="text-[#7dd3fc]">10 teams</strong> to start • Any team short of min players at the end is <strong className="text-emerald-300">smartly auto-filled</strong> from unsold players based on missing roles (Indian quota → WK → Opener/Middle Order → Bowlers).
              </p>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="btn-sheen mt-6 w-full rounded-xl bg-gradient-to-r from-[#e0f2fe] via-[#38bdf8] to-[#0284c7] px-6 py-3.5 text-sm font-extrabold uppercase tracking-[0.1em] text-[#04111f] shadow-[0_12px_32px_-10px_rgba(56,189,248,0.5)] transition hover:scale-[1.01] disabled:opacity-60"
            >
              {creating ? 'Creating Room...' : 'Create Room & Get Invite Code →'}
            </button>
          </form>

          {/* Join Existing Room */}
          <form
            onSubmit={handleJoin}
            className="flex flex-col justify-between rounded-3xl border border-[#94b3e0]/16 bg-[#0b1221]/75 p-6 backdrop-blur-md lg:col-span-5"
          >
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8da3c4]">
                Invited By A Friend?
              </span>
              <h2 className="mt-1 font-display text-xl font-bold text-white">
                Join With Room Code
              </h2>
              <p className="mt-2 text-sm text-[#9fb2cc]">
                Enter the 6-character code shared by your room admin, pick your franchise team, and jump into live voice + bidding.
              </p>

              <div className="mt-6">
                <label htmlFor="joinCode" className="block text-xs font-medium text-[#b6c3d8]">
                  Room Code
                </label>
                <input
                  id="joinCode"
                  type="text"
                  maxLength={10}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. K9X4P2"
                  className="mt-1.5 w-full rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-4 py-3 text-center font-mono text-xl font-extrabold tracking-[0.28em] text-[#7dd3fc] uppercase placeholder-[#465b78] focus:border-[#38bdf8] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-6 space-y-3">
              <button
                type="submit"
                disabled={joining}
                className="w-full rounded-xl border border-[#38bdf8]/40 bg-[#38bdf8]/12 px-6 py-3.5 text-sm font-extrabold uppercase tracking-[0.1em] text-[#7dd3fc] transition hover:bg-[#38bdf8]/20 disabled:opacity-60"
              >
                {joining ? 'Joining...' : 'Join Auction Room'}
              </button>

              <Link
                to="/arena"
                className="block text-center text-xs font-medium text-[#8da3c4] transition hover:text-[#7dd3fc]"
              >
                Or practice solo against AI tables →
              </Link>
            </div>
          </form>
        </div>

        {/* All 10 IPL Franchises Crest Showcase */}
        <div className="mt-8 rounded-3xl border border-[#94b3e0]/16 bg-[#0b1221]/75 p-6 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7dd3fc]">
                Official Franchise Lineup
              </span>
              <h3 className="mt-0.5 font-display text-lg font-bold text-white">
                All 10 Selectable T20 Teams Inside Every Room
              </h3>
            </div>
            <span className="rounded-full border border-[#38bdf8]/30 bg-[#38bdf8]/10 px-3 py-1 text-[11px] font-semibold text-[#7dd3fc]">
              1 Team Per Friend
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {IPL_TEAMS.map((t) => (
              <div
                key={t.id}
                className="group relative flex flex-col items-center overflow-hidden rounded-3xl border border-[#94b3e0]/16 bg-gradient-to-b from-[#0b1529]/90 to-[#060b16]/90 px-3 pb-4 pt-5 text-center transition-all duration-300 hover:-translate-y-1 hover:border-[#38bdf8]/45"
              >
                <div
                  className="absolute inset-x-0 top-0 h-1.5"
                  style={{ backgroundColor: t.color || '#38bdf8' }}
                />
                <TeamLogo
                  team={t}
                  size="2xl"
                  className="border-2 border-white/20 shadow-lg transition-transform duration-300 group-hover:scale-105"
                />
                <span className="mt-3 font-display text-xl font-black tracking-wide text-white">
                  {t.code}
                </span>
                <span className="mt-0.5 line-clamp-1 text-xs font-medium text-[#9fb2cc]">
                  {t.shortName}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
