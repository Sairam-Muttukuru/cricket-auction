import { useMemo, useState } from 'react';
import { formatInr, getPlayerProfileTags } from '@cricket-auction/shared';
import { TeamLogo } from './TeamLogo.jsx';

function formatStat(player) {
  const s = player?.stats;
  if (!s || !s.matches) return 'No IPL stats';
  if (player.role === 'pace_bowler' || player.role === 'spin_bowler') {
    return `${s.matches}M • ${s.wickets}W • ${s.economy} Econ`;
  }
  if (player.role === 'all_rounder') {
    return `${s.matches}M • ${Number(s.runs).toLocaleString('en-IN')}R • ${s.wickets}W`;
  }
  return `${s.matches}M • ${Number(s.runs).toLocaleString('en-IN')}R • SR ${s.strikeRate}`;
}

export function UnsoldInterestPanel({ room, myTeam, isAdmin, sendWs }) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const eligiblePlayers = useMemo(
    () => room.players.filter((p) => p.status === 'unsold' || p.status === 'passed'),
    [room.players]
  );

  const unsoldRound = room.unsoldRound || { minInterest: 7, selections: {} };
  const minReq = unsoldRound.minInterest ?? Math.min(7, eligiblePlayers.length);
  const mySelection = myTeam ? unsoldRound.selections?.[myTeam.id] : null;
  const selectedIds = useMemo(() => new Set(mySelection?.playerIds || []), [mySelection?.playerIds]);
  const isReady = Boolean(mySelection?.ready);

  const interestCounts = useMemo(() => {
    const map = {};
    for (const sel of Object.values(unsoldRound.selections || {})) {
      for (const id of sel.playerIds || []) {
        map[id] = (map[id] || 0) + 1;
      }
    }
    return map;
  }, [unsoldRound.selections]);

  const totalUniqueShortlisted = Object.keys(interestCounts).length;
  const participatingTeams = room.teams.filter((t) => Boolean(t.ownerId));
  const readyCount = participatingTeams.filter(
    (t) => Boolean(unsoldRound.selections?.[t.id]?.ready)
  ).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return eligiblePlayers.filter((p) => {
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.country.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [eligiblePlayers, roleFilter, search]);

  const togglePlayer = (playerId) => {
    if (!myTeam) return;
    const next = new Set(selectedIds);
    if (next.has(playerId)) next.delete(playerId);
    else next.add(playerId);
    sendWs({ type: 'unsold:select', playerIds: Array.from(next) });
  };

  const canReady = selectedIds.size >= minReq;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-3xl border border-[#dfb462]/35 bg-gradient-to-br from-[#0e192f]/95 via-[#09101f]/95 to-[#060a14]/95 p-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#dfb462]/35 bg-[#dfb462]/12 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#f6e2b3]">
              Unsold Re-Auction Interest Round
            </span>
            <h2 className="mt-2 font-display text-2xl font-black text-white sm:text-3xl">
              Shortlist at least {minReq} unsold players you want
            </h2>
            <p className="mt-1 text-sm text-[#9fb2cc]">
              Only players selected by interested teams will enter the Unsold Re-Auction queue ({totalUniqueShortlisted} shortlisted so far out of {eligiblePlayers.length}).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {myTeam && (
              <button
                type="button"
                disabled={!canReady && !isReady}
                onClick={() => sendWs({ type: 'unsold:ready', ready: !isReady })}
                className={`rounded-xl px-5 py-3 text-sm font-extrabold uppercase tracking-wider shadow-lg transition ${
                  isReady
                    ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                    : canReady
                    ? 'btn-sheen bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] text-[#0b1221] hover:scale-[1.02]'
                    : 'cursor-not-allowed border border-[#94b3e0]/20 bg-[#111b30] text-[#6f85a6]'
                }`}
              >
                {isReady
                  ? '✓ Ready! (Click to Edit)'
                  : canReady
                  ? `I'm Ready (${selectedIds.size} picked)`
                  : `Pick ${minReq - selectedIds.size} more`}
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                disabled={totalUniqueShortlisted === 0}
                onClick={() => sendWs({ type: 'admin:start_unsold_round' })}
                className="rounded-xl border border-[#dfb462]/40 bg-[#dfb462]/15 px-4 py-3 text-xs font-bold uppercase tracking-wider text-[#f6e2b3] hover:bg-[#dfb462]/25 disabled:cursor-not-allowed disabled:opacity-35"
              >
                Force Start ({totalUniqueShortlisted})
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => sendWs({ type: 'admin:start_lineup' })}
                className="rounded-xl border border-sky-400/35 bg-sky-500/15 px-4 py-3 text-xs font-bold uppercase tracking-wider text-sky-200 hover:bg-sky-500/25"
              >
                Skip to XI Builder →
              </button>
            )}
          </div>
        </div>

        {/* Team Ready Status Strip */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#94b3e0]/12 pt-4">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-[#8da3c4]">
            Teams Ready ({readyCount}/{participatingTeams.length}):
          </span>
          {participatingTeams.map((t) => {
            const sel = unsoldRound.selections?.[t.id];
            const cnt = sel?.playerIds?.length || 0;
            const rdy = Boolean(sel?.ready);
            return (
              <div
                key={t.id}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  rdy
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-[#94b3e0]/18 bg-[#060a14]/75 text-[#cbd5e1]'
                }`}
              >
                <TeamLogo team={t} size="xs" />
                <span>{t.code}</span>
                <span className="font-mono text-[10px] opacity-85">
                  {rdy ? 'READY ✓' : `${cnt}/${minReq}`}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            ['all', 'All'],
            ['batter', 'Batters'],
            ['wicketkeeper', 'WK'],
            ['all_rounder', 'All-Rounders'],
            ['pace_bowler', 'Pacers'],
            ['spin_bowler', 'Spinners'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRoleFilter(key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                roleFilter === key
                  ? 'bg-[#dfb462] text-[#060a14]'
                  : 'border border-[#94b3e0]/20 bg-[#0b1221] text-[#b6c3d8] hover:border-[#dfb462]/40'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search unsold player..."
          className="w-full max-w-xs rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-3.5 py-2 text-xs text-white placeholder-[#6f85a6] focus:border-[#dfb462] focus:outline-none"
        />
      </div>

      {/* Unsold Player Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((p) => {
          const picked = selectedIds.has(p.id);
          const count = interestCounts[p.id] || 0;
          const tags = getPlayerProfileTags(p);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => togglePlayer(p.id)}
              disabled={!myTeam}
              className={`group flex flex-col rounded-2xl border p-3 text-left transition ${
                picked
                  ? 'border-[#dfb462] bg-[#dfb462]/14 shadow-[0_0_24px_-10px_rgba(223,180,98,0.5)]'
                  : 'border-[#94b3e0]/14 bg-[#0b1221]/85 hover:border-[#dfb462]/45'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="relative h-14 w-12 shrink-0 overflow-hidden rounded-xl border border-[#94b3e0]/20 bg-[#060a14]">
                  {p.photo ? (
                    <img src={p.photo} alt={p.name} loading="lazy" className="h-full w-full object-cover object-top" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs font-black text-[#ebd094]">
                      {p.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-sm font-extrabold text-white">{p.name}</span>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-black ${
                        picked
                          ? 'bg-[#dfb462] text-[#060a14]'
                          : 'border border-[#94b3e0]/25 bg-[#060a14] text-transparent'
                      }`}
                    >
                      ✓
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <span className="rounded bg-[#dfb462]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#f6e2b3]">
                      {tags.positionLabel}
                    </span>
                    <span className="rounded bg-[#111b30] px-1.5 py-0.5 text-[9px] font-semibold text-[#dce7f7]">
                      {tags.handLabel}
                    </span>
                    {tags.bowlingLabel && (
                      <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-sky-200">
                        {tags.bowlingLabel}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#8da3c4]">
                    <span>{formatStat(p)}</span>
                  </div>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-[#94b3e0]/10 pt-2 text-[10px]">
                <span className="font-mono font-bold text-[#ebd094]">Base {formatInr(p.basePrice)}</span>
                <span className={p.overseas ? 'font-bold text-sky-300' : 'font-bold text-[#ebd094]'}>
                  {p.overseas ? 'OS' : 'IN'}
                  {count > 0 ? ` • ${count} interested` : ''}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
