import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_AUCTION_CONFIG,
  getPlayerProfileTags,
  validateLineup,
} from '@cricket-auction/shared';
import { TeamLogo } from './TeamLogo.jsx';

function miniStat(p) {
  const s = p?.stats;
  if (!s || !s.matches) return p?.country || '';
  if (p.role === 'pace_bowler' || p.role === 'spin_bowler') {
    return `${s.wickets}W • ${s.economy} Econ`;
  }
  if (p.role === 'all_rounder') {
    return `${s.runs}R • ${s.wickets}W`;
  }
  return `${s.runs}R • SR ${s.strikeRate}`;
}

export function LineupBuilder({ room, myTeam, isAdmin, sendWs }) {
  const maxSubs = room.config?.maxSubstitutes ?? 4;
  const squadFull = useMemo(() => {
    if (!myTeam) return [];
    const byId = new Map(room.players.map((p) => [p.id, p]));
    return (myTeam.squad || []).map((p) => ({ ...(byId.get(p.id) || p), price: p.price }));
  }, [myTeam, room.players]);

  const playersById = useMemo(() => {
    const map = {};
    for (const p of squadFull) map[p.id] = { ...p, primaryRole: p.role };
    return map;
  }, [squadFull]);

  const [xiIds, setXiIds] = useState(() => myTeam?.lineup?.playingXiIds || []);
  const [subIds, setSubIds] = useState(() => myTeam?.lineup?.substituteIds || []);
  const [captainId, setCaptainId] = useState(() => myTeam?.lineup?.captainPlayerId || null);
  const [viceCaptainId, setViceCaptainId] = useState(() => myTeam?.lineup?.viceCaptainPlayerId || null);
  const [dragState, setDragState] = useState(null); // { id, from: 'pool'|'xi'|'sub', idx }
  const [submitNotice, setSubmitNotice] = useState('');

  // Sync only if server has a newer saved lineup and local is empty
  useEffect(() => {
    if (myTeam?.lineup?.playingXiIds?.length && xiIds.length === 0) {
      setXiIds(myTeam.lineup.playingXiIds);
      setSubIds(myTeam.lineup.substituteIds || []);
      setCaptainId(myTeam.lineup.captainPlayerId || null);
      setViceCaptainId(myTeam.lineup.viceCaptainPlayerId || null);
    }
  }, [myTeam?.id]);

  const xiSet = useMemo(() => new Set(xiIds), [xiIds]);
  const subSet = useMemo(() => new Set(subIds), [subIds]);
  const poolPlayers = useMemo(
    () => squadFull.filter((p) => !xiSet.has(p.id) && !subSet.has(p.id)),
    [squadFull, xiSet, subSet]
  );

  const validation = useMemo(
    () =>
      validateLineup({
        purchasedPlayerIds: squadFull.map((p) => p.id),
        playersById,
        playingXiIds: xiIds,
        substituteIds: subIds,
        captainPlayerId: captainId,
        viceCaptainPlayerId: viceCaptainId,
        config: { ...DEFAULT_AUCTION_CONFIG, ...room.config },
      }),
    [squadFull, playersById, xiIds, subIds, captainId, viceCaptainId, room.config]
  );

  const addToXi = (playerId, insertIdx = null) => {
    if (xiSet.has(playerId) && insertIdx === null) return;
    setSubIds((prev) => prev.filter((id) => id !== playerId));
    setXiIds((prev) => {
      const next = prev.filter((id) => id !== playerId);
      if (next.length >= 11 && insertIdx === null) return prev;
      if (insertIdx !== null) {
        next.splice(Math.min(insertIdx, next.length), 0, playerId);
        return next.slice(0, 11);
      }
      return [...next, playerId];
    });
  };

  const addToSub = (playerId) => {
    if (subSet.has(playerId)) return;
    if (subIds.length >= maxSubs) return;
    setXiIds((prev) => prev.filter((id) => id !== playerId));
    if (captainId === playerId) setCaptainId(null);
    if (viceCaptainId === playerId) setViceCaptainId(null);
    setSubIds((prev) => [...prev, playerId].slice(0, maxSubs));
  };

  const removeFromXi = (playerId) => {
    setXiIds((prev) => prev.filter((id) => id !== playerId));
    if (captainId === playerId) setCaptainId(null);
    if (viceCaptainId === playerId) setViceCaptainId(null);
  };

  const removeFromSub = (playerId) => {
    setSubIds((prev) => prev.filter((id) => id !== playerId));
  };

  const onDragStart = (e, id, from, idx = -1) => {
    setDragState({ id, from, idx });
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const onDropXi = (e, targetIdx = null) => {
    e.preventDefault();
    const id = dragState?.id || e.dataTransfer.getData('text/plain');
    if (!id || !playersById[id]) return;
    addToXi(id, targetIdx);
    setDragState(null);
  };

  const onDropSub = (e) => {
    e.preventDefault();
    const id = dragState?.id || e.dataTransfer.getData('text/plain');
    if (!id || !playersById[id]) return;
    addToSub(id);
    setDragState(null);
  };

  const onDropPool = (e) => {
    e.preventDefault();
    const id = dragState?.id || e.dataTransfer.getData('text/plain');
    if (!id) return;
    removeFromXi(id);
    removeFromSub(id);
    setDragState(null);
  };

  const autoPickBestXi = () => {
    const maxOs = room.config?.maxOverseasInXi ?? 4;
    const score = (p) => {
      const s = p.stats || {};
      return (s.runs || 0) / 40 + (s.wickets || 0) * 1.4 + (s.strikeRate || 0) * 0.1;
    };
    const sorted = [...squadFull].sort((a, b) => score(b) - score(a));
    const picked = [];
    let os = 0;

    const wk = sorted.find((p) => p.role === 'wicketkeeper' && (!p.overseas || os < maxOs));
    if (wk) {
      picked.push(wk.id);
      if (wk.overseas) os += 1;
    }
    for (const p of sorted) {
      if (picked.length >= 11) break;
      if (picked.includes(p.id)) continue;
      if (p.overseas && os >= maxOs) continue;
      picked.push(p.id);
      if (p.overseas) os += 1;
    }
    const pickedSet = new Set(picked);
    const bench = sorted
      .filter((p) => !pickedSet.has(p.id))
      .slice(0, maxSubs)
      .map((p) => p.id);

    setXiIds(picked);
    setSubIds(bench);
    setCaptainId(picked[0] || null);
    setViceCaptainId(picked[1] || null);
  };

  const handleSubmit = () => {
    sendWs({
      type: 'lineup:save',
      playingXiIds: xiIds,
      substituteIds: subIds,
      captainPlayerId: captainId,
      viceCaptainPlayerId: viceCaptainId,
      submit: true,
    });
    setSubmitNotice('Submitted! Waiting for remaining teams…');
    setTimeout(() => setSubmitNotice(''), 3500);
  };

  const participating = room.teams.filter((t) => Boolean(t.ownerId));
  const submittedCount = participating.filter((t) => Boolean(t.lineup?.submittedAtMs)).length;
  const isAlreadySubmitted = Boolean(myTeam?.lineup?.submittedAtMs);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-3xl border border-[#dfb462]/35 bg-gradient-to-br from-[#0e192f]/95 via-[#09101f]/95 to-[#060a14]/95 p-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#dfb462]/35 bg-[#dfb462]/12 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#f6e2b3]">
              Drag &amp; Drop Lineup Builder
            </span>
            <h2 className="mt-2 font-display text-2xl font-black text-white sm:text-3xl">
              {myTeam ? `Build ${myTeam.code}'s Playing XI & ${maxSubs} Substitutes` : 'Teams are building their Playing XI'}
            </h2>
            <p className="mt-1 text-sm text-[#9fb2cc]">
              Drag players from your squad into <strong className="text-white">Playing XI (1–11)</strong> to set batting order, and drag up to <strong className="text-white">{maxSubs} Substitutes</strong>. Tap <strong className="text-[#f6e2b3]">C</strong> / <strong className="text-sky-300">VC</strong> inside the XI!
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {myTeam && (
              <>
                <button
                  type="button"
                  onClick={autoPickBestXi}
                  className="rounded-xl border border-[#94b3e0]/25 bg-[#111b30] px-4 py-2.5 text-xs font-bold text-[#e2e8f0] hover:border-[#dfb462]/45"
                >
                  ⚡ Auto-Fill Best XI
                </button>
                <button
                  type="button"
                  disabled={!validation.ok}
                  onClick={handleSubmit}
                  className={`rounded-xl px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider shadow-lg transition ${
                    validation.ok
                      ? 'btn-sheen bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] text-[#0b1221]'
                      : 'cursor-not-allowed border border-[#94b3e0]/20 bg-[#111b30] text-[#6f85a6]'
                  }`}
                >
                  {isAlreadySubmitted ? 'Update Submitted XI ✓' : 'Submit Final XI & Subs'}
                </button>
              </>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => sendWs({ type: 'admin:reveal_rankings' })}
                className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/25"
              >
                Reveal Team Rankings →
              </button>
            )}
          </div>
        </div>

        {/* Submission Status Strip */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#94b3e0]/12 pt-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#8da3c4]">
            Submitted ({submittedCount}/{participating.length}):
          </span>
          {participating.map((t) => {
            const done = Boolean(t.lineup?.submittedAtMs);
            return (
              <div
                key={t.id}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-bold ${
                  done
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-[#94b3e0]/15 bg-[#060a14]/75 text-[#9fb2cc]'
                }`}
              >
                <TeamLogo team={t} size="xs" />
                <span>{t.code}</span>
                <span className="text-[10px]">{done ? '✓' : '…'}</span>
              </div>
            );
          })}
          {submitNotice && (
            <span className="ml-auto text-xs font-bold text-emerald-300">{submitNotice}</span>
          )}
        </div>
      </div>

      {/* Live Validation Rule Pills */}
      {myTeam && (
        <div className="flex flex-wrap items-center gap-2">
          {[
            [`XI: ${xiIds.length}/11`, xiIds.length === 11],
            [`IN: ${validation.summary.domesticCount}/${room.config?.minDomesticInXi ?? 7}+`, validation.summary.domesticCount >= (room.config?.minDomesticInXi ?? 7)],
            [`OS: ${validation.summary.overseasCount}/${room.config?.maxOverseasInXi ?? 4} max`, validation.summary.overseasCount <= (room.config?.maxOverseasInXi ?? 4)],
            [`WK: ${validation.summary.wicketkeeperCount}/1+`, validation.summary.wicketkeeperCount >= 1],
            [`C & VC set`, Boolean(captainId && viceCaptainId && captainId !== viceCaptainId)],
            [`Subs: ${subIds.length}/${maxSubs}`, subIds.length <= maxSubs],
          ].map(([label, ok]) => (
            <span
              key={label}
              className={`rounded-xl border px-3 py-1 text-xs font-bold ${
                ok
                  ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
                  : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
              }`}
            >
              {ok ? '✓' : '•'} {label}
            </span>
          ))}
        </div>
      )}

      {myTeam && !validation.ok && validation.errors.length > 0 && (
        <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.08] px-4 py-2.5 text-xs text-amber-200">
          {validation.errors[0]}
        </div>
      )}

      {/* 3-Column Drag-and-Drop Board */}
      {myTeam && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Column 1: Purchased Squad Pool */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDropPool}
            className="rounded-2xl border border-[#94b3e0]/15 bg-[#0b1221]/85 p-4 lg:col-span-4"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#cbd5e1]">
                Squad Pool ({poolPlayers.length})
              </h3>
              <span className="text-[10px] text-[#6f85a6]">Drag or tap +XI / +Sub</span>
            </div>
            <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
              {poolPlayers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#94b3e0]/15 py-10 text-center text-xs text-[#6f85a6]">
                  All squad players assigned!
                </div>
              ) : (
                poolPlayers.map((p) => {
                  const tags = getPlayerProfileTags(p);
                  return (
                    <div
                      key={p.id}
                      draggable
                      onDragStart={(e) => onDragStart(e, p.id, 'pool')}
                      className="cursor-grab rounded-xl border border-[#94b3e0]/15 bg-[#060a14]/85 p-2.5 transition hover:border-[#dfb462]/50 active:cursor-grabbing"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="h-10 w-9 shrink-0 overflow-hidden rounded-lg border border-[#94b3e0]/20 bg-[#111b30]">
                            {p.photo ? (
                              <img src={p.photo} alt={p.name} className="h-full w-full object-cover object-top" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[10px] font-black text-[#ebd094]">
                                {p.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="truncate text-xs font-extrabold text-white">{p.name}</span>
                              <span className={`rounded px-1 text-[8px] font-bold ${p.overseas ? 'bg-sky-500/20 text-sky-300' : 'bg-[#dfb462]/15 text-[#ebd094]'}`}>
                                {p.overseas ? 'OS' : 'IN'}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-[10px] text-[#9fb2cc]">
                              {tags.positionLabel} • {tags.handLabel}
                            </div>
                            <div className="text-[9px] text-[#6f85a6]">{miniStat(p)}</div>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col gap-1">
                          <button
                            type="button"
                            disabled={xiIds.length >= 11}
                            onClick={() => addToXi(p.id)}
                            className="rounded-md bg-[#dfb462]/20 px-2 py-0.5 text-[9px] font-bold text-[#f6e2b3] hover:bg-[#dfb462]/30 disabled:opacity-30"
                          >
                            + XI
                          </button>
                          <button
                            type="button"
                            disabled={subIds.length >= maxSubs}
                            onClick={() => addToSub(p.id)}
                            className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[9px] font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-30"
                          >
                            + Sub
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Column 2: Playing XI Drop Zone (1–11 Batting Order) */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => onDropXi(e, null)}
            className="rounded-2xl border border-[#dfb462]/35 bg-[#0b1221]/90 p-4 lg:col-span-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#f6e2b3]">
                Playing XI ({xiIds.length}/11)
              </h3>
              <span className="text-[10px] text-[#8da3c4]">Drop onto slot to reorder</span>
            </div>
            <div className="space-y-1.5">
              {Array.from({ length: 11 }, (_, idx) => {
                const pid = xiIds[idx];
                const p = pid ? playersById[pid] : null;
                const tags = p ? getPlayerProfileTags(p) : null;
                return (
                  <div
                    key={idx}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.stopPropagation();
                      onDropXi(e, idx);
                    }}
                    draggable={Boolean(p)}
                    onDragStart={(e) => p && onDragStart(e, p.id, 'xi', idx)}
                    className={`flex min-h-[46px] items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 transition ${
                      p
                        ? 'cursor-grab border-[#dfb462]/30 bg-[#060a14]/90 active:cursor-grabbing'
                        : 'border-dashed border-[#94b3e0]/20 bg-[#060a14]/45'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#111b30] font-mono text-[10px] font-black text-[#ebd094]">
                        {idx + 1}
                      </span>
                      {p ? (
                        <>
                          <div className="h-8 w-7 shrink-0 overflow-hidden rounded-md bg-[#111b30]">
                            {p.photo ? (
                              <img src={p.photo} alt={p.name} className="h-full w-full object-cover object-top" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[9px] font-black text-[#ebd094]">
                                {p.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="truncate text-xs font-extrabold text-white">{p.name}</span>
                              <span className={`rounded px-1 text-[8px] font-bold ${p.overseas ? 'bg-sky-500/20 text-sky-300' : 'bg-[#dfb462]/15 text-[#ebd094]'}`}>
                                {p.overseas ? 'OS' : 'IN'}
                              </span>
                            </div>
                            <div className="truncate text-[9px] text-[#8da3c4]">
                              {tags.positionLabel} • {miniStat(p)}
                            </div>
                          </div>
                        </>
                      ) : (
                        <span className="text-[11px] text-[#5c7291]">
                          Drop player for #{idx + 1}
                        </span>
                      )}
                    </div>
                    {p && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setCaptainId(p.id);
                            if (viceCaptainId === p.id) setViceCaptainId(null);
                          }}
                          title="Set Captain"
                          className={`rounded-md px-1.5 py-0.5 text-[9px] font-black ${
                            captainId === p.id
                              ? 'bg-[#dfb462] text-[#060a14]'
                              : 'border border-[#94b3e0]/20 bg-[#111b30] text-[#9fb2cc] hover:text-white'
                          }`}
                        >
                          C
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setViceCaptainId(p.id);
                            if (captainId === p.id) setCaptainId(null);
                          }}
                          title="Set Vice-Captain"
                          className={`rounded-md px-1.5 py-0.5 text-[9px] font-black ${
                            viceCaptainId === p.id
                              ? 'bg-sky-400 text-[#060a14]'
                              : 'border border-[#94b3e0]/20 bg-[#111b30] text-[#9fb2cc] hover:text-white'
                          }`}
                        >
                          VC
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromXi(p.id)}
                          className="rounded-md px-1.5 py-0.5 text-xs font-bold text-[#6f85a6] hover:text-rose-300"
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Column 3: Substitutes Drop Zone (1–4) */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDropSub}
            className="rounded-2xl border border-sky-400/30 bg-[#0b1221]/90 p-4 lg:col-span-3"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.2em] text-sky-200">
                Substitutes ({subIds.length}/{maxSubs})
              </h3>
            </div>
            <div className="space-y-2">
              {Array.from({ length: maxSubs }, (_, idx) => {
                const pid = subIds[idx];
                const p = pid ? playersById[pid] : null;
                const tags = p ? getPlayerProfileTags(p) : null;
                return (
                  <div
                    key={idx}
                    draggable={Boolean(p)}
                    onDragStart={(e) => p && onDragStart(e, p.id, 'sub', idx)}
                    className={`flex min-h-[54px] items-center justify-between gap-2 rounded-xl border p-2 transition ${
                      p
                        ? 'cursor-grab border-sky-400/35 bg-[#060a14]/90'
                        : 'border-dashed border-sky-400/20 bg-[#060a14]/45'
                    }`}
                  >
                    {p ? (
                      <>
                        <div className="flex min-w-0 items-center gap-2">
                          <div className="h-9 w-8 shrink-0 overflow-hidden rounded-md bg-[#111b30]">
                            {p.photo ? (
                              <img src={p.photo} alt={p.name} className="h-full w-full object-cover object-top" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[9px] font-black text-sky-200">
                                {p.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-white">{p.name}</div>
                            <div className="truncate text-[9px] text-[#8da3c4]">
                              {tags.positionLabel} • {p.overseas ? 'OS' : 'IN'}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromSub(p.id)}
                          className="text-xs font-bold text-[#6f85a6] hover:text-rose-300"
                        >
                          ×
                        </button>
                      </>
                    ) : (
                      <span className="w-full text-center text-[11px] text-[#5c7291]">
                        Drop Sub #{idx + 1}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-[10px] leading-relaxed text-[#6f85a6]">
              Your bench strength accounts for <strong className="text-sky-200">12%</strong> of the final team power ranking! Pick balanced backups for batting &amp; bowling.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
