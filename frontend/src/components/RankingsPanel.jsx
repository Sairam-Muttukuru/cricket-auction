import { useMemo, useState } from 'react';
import { buildRankingPrompt, formatInr } from '@cricket-auction/shared';
import { TeamLogo } from './TeamLogo.jsx';

function ScoreBar({ label, score, weight, colorClass }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-[#cbd5e1]">
          {label} <span className="text-[#6f85a6]">({weight})</span>
        </span>
        <span className="font-mono font-extrabold text-white">{score}/100</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#111b30]">
        <div
          className={`h-full rounded-full transition-all duration-700 ${colorClass}`}
          style={{ width: `${Math.max(4, Math.min(100, score))}%` }}
        />
      </div>
    </div>
  );
}

export function RankingsPanel({ room, rankings = [], onOpenSquads }) {
  const [selectedTeamId, setSelectedTeamId] = useState(rankings[0]?.teamId || null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const selected = useMemo(
    () => rankings.find((r) => r.teamId === selectedTeamId) || rankings[0] || null,
    [rankings, selectedTeamId]
  );

  const copyPrompt = async () => {
    const prompt = buildRankingPrompt(rankings, room);
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2600);
    } catch {
      // Fallback textarea copy
      const el = document.createElement('textarea');
      el.value = prompt;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      el.remove();
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2600);
    }
  };

  if (!rankings || rankings.length === 0) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-3xl border border-[#dfb462]/40 bg-gradient-to-br from-[#121f3a]/95 via-[#09101f]/95 to-[#060a14]/95 p-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#dfb462]/35 bg-[#dfb462]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#f6e2b3]">
              🏆 Official Auction Power Rankings
            </span>
            <h2 className="mt-2 font-display text-3xl font-black text-white sm:text-4xl">
              Top Teams Ranked by Real IPL Stats
            </h2>
            <p className="mt-1 text-sm text-[#9fb2cc]">
              Evaluated on Batting (32%), Bowling (30%), All-Round &amp; WK (14%), Tactical Balance (12%), and Substitutes (12%).
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={copyPrompt}
              className="btn-sheen rounded-xl bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#0b1221] shadow-lg"
            >
              {copiedPrompt ? '✓ Ranking Prompt Copied!' : '📋 Copy AI Ranking Prompt'}
            </button>
            <button
              type="button"
              onClick={onOpenSquads}
              className="rounded-xl border border-[#94b3e0]/25 bg-[#111b30] px-4 py-2.5 text-xs font-bold text-white hover:border-[#dfb462]/45"
            >
              Full Rosters &amp; CSV
            </button>
          </div>
        </div>

        {/* Top 3 Podium */}
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {rankings.slice(0, 3).map((r) => {
            const medal = r.rank === 1 ? '🥇 #1' : r.rank === 2 ? '🥈 #2' : '🥉 #3';
            return (
              <button
                key={r.teamId}
                type="button"
                onClick={() => setSelectedTeamId(r.teamId)}
                className={`rounded-2xl border p-5 text-left transition ${
                  r.rank === 1
                    ? 'border-[#dfb462] bg-gradient-to-b from-[#dfb462]/20 to-[#060a14]/90 shadow-[0_0_40px_-14px_rgba(223,180,98,0.55)]'
                    : selectedTeamId === r.teamId
                    ? 'border-[#dfb462]/60 bg-[#111b30]/90'
                    : 'border-[#94b3e0]/18 bg-[#060a14]/80 hover:border-[#dfb462]/45'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-[#060a14]/90 px-2.5 py-1 text-xs font-black text-[#f6e2b3]">
                    {medal}
                  </span>
                  <span className="rounded-lg border border-[#dfb462]/40 bg-[#dfb462]/15 px-2.5 py-0.5 font-mono text-xs font-black text-[#f6e2b3]">
                    Grade {r.grade}
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <TeamLogo code={r.teamCode} color={r.color} size="lg" />
                  <div>
                    <div className="font-display text-xl font-black text-white">{r.teamCode}</div>
                    <div className="text-xs text-[#9fb2cc]">{r.ownerName}</div>
                  </div>
                  <div className="ml-auto text-right">
                    <div className="text-champagne font-display text-3xl font-black">{r.overallScore}</div>
                    <div className="text-[10px] font-bold uppercase text-[#6f85a6]">Overall</div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[10px]">
                  <div className="rounded-lg bg-[#0b1221] p-1.5">
                    <div className="text-[#7f97b8]">BAT</div>
                    <div className="font-mono font-extrabold text-white">{r.scores.batting}</div>
                  </div>
                  <div className="rounded-lg bg-[#0b1221] p-1.5">
                    <div className="text-[#7f97b8]">BOWL</div>
                    <div className="font-mono font-extrabold text-white">{r.scores.bowling}</div>
                  </div>
                  <div className="rounded-lg bg-[#0b1221] p-1.5">
                    <div className="text-[#7f97b8]">SUBS</div>
                    <div className="font-mono font-extrabold text-sky-200">{r.scores.subs}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Leaderboard + Detailed Scouting Report */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Full Leaderboard Table */}
        <div className="rounded-2xl border border-[#94b3e0]/15 bg-[#0b1221]/85 p-4 lg:col-span-5">
          <h3 className="mb-3 text-xs font-extrabold uppercase tracking-[0.2em] text-[#cbd5e1]">
            Complete Standings ({rankings.length} Teams)
          </h3>
          <div className="space-y-2">
            {rankings.map((r) => (
              <button
                key={r.teamId}
                type="button"
                onClick={() => setSelectedTeamId(r.teamId)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                  selected?.teamId === r.teamId
                    ? 'border-[#dfb462]/65 bg-[#dfb462]/14'
                    : 'border-[#94b3e0]/14 bg-[#060a14]/75 hover:border-[#dfb462]/40'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-6 font-mono text-sm font-black text-[#ebd094]">
                    #{r.rank}
                  </span>
                  <TeamLogo code={r.teamCode} color={r.color} size="sm" />
                  <div>
                    <div className="text-sm font-extrabold text-white">
                      {r.teamCode}{' '}
                      <span className="text-[11px] font-normal text-[#9fb2cc]">• {r.ownerName}</span>
                    </div>
                    <div className="text-[10px] text-[#7f97b8]">
                      BAT {r.scores.batting} • BOWL {r.scores.bowling} • SUB {r.scores.subs}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-lg font-black text-[#f6e2b3]">{r.overallScore}</div>
                  <div className="text-[9px] font-bold uppercase text-[#6f85a6]">
                    {r.grade} • {r.lineupSource === 'submitted' ? 'Submitted' : 'Auto XI'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Selected Team Deep Scouting Report */}
        {selected && (
          <div className="space-y-4 rounded-2xl border border-[#dfb462]/30 bg-[#0b1221]/90 p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#94b3e0]/12 pb-4">
              <div className="flex items-center gap-3">
                <TeamLogo code={selected.teamCode} color={selected.color} size="lg" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#ebd094]">
                    Rank #{selected.rank} • Scouting Report
                  </div>
                  <h3 className="font-display text-2xl font-black text-white">
                    {selected.teamName}
                  </h3>
                  <div className="text-xs text-[#9fb2cc]">
                    Manager: {selected.ownerName} • Purse left: {formatInr(selected.metrics.purseRemaining)}
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-[#dfb462]/45 bg-[#dfb462]/12 px-4 py-2 text-center">
                <div className="text-champagne font-display text-3xl font-black leading-none">
                  {selected.overallScore}
                </div>
                <div className="mt-0.5 text-[10px] font-bold uppercase text-[#ebd094]">
                  Grade {selected.grade}
                </div>
              </div>
            </div>

            {/* 5 Score Breakdown Bars */}
            <div className="grid gap-3 sm:grid-cols-2">
              <ScoreBar label="Batting Power" score={selected.scores.batting} weight="32%" colorClass="bg-gradient-to-r from-[#f6e2b3] to-[#c8963e]" />
              <ScoreBar label="Bowling Attack" score={selected.scores.bowling} weight="30%" colorClass="bg-gradient-to-r from-sky-300 to-blue-500" />
              <ScoreBar label="All-Rounders & WK" score={selected.scores.allRound} weight="14%" colorClass="bg-gradient-to-r from-emerald-300 to-emerald-500" />
              <ScoreBar label="Tactical Balance" score={selected.scores.balance} weight="12%" colorClass="bg-gradient-to-r from-indigo-300 to-indigo-500" />
              <div className="sm:col-span-2">
                <ScoreBar label="Bench & Substitutes" score={selected.scores.subs} weight="12%" colorClass="bg-gradient-to-r from-amber-300 to-orange-500" />
              </div>
            </div>

            {/* Key Metrics Strip */}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {[
                ['XI RUNS', selected.metrics.xiRuns.toLocaleString('en-IN')],
                ['XI WKTS', selected.metrics.xiWickets],
                ['AVG SR', selected.metrics.avgSr],
                ['AVG ECON', selected.metrics.avgEcon || '-'],
                ['LHB', selected.metrics.lhbCount],
                ['BOWL OPT', selected.metrics.bowlingOptions],
              ].map(([lbl, val]) => (
                <div key={lbl} className="rounded-xl border border-[#94b3e0]/12 bg-[#060a14]/80 p-2 text-center">
                  <div className="text-[9px] font-bold text-[#7f97b8]">{lbl}</div>
                  <div className="mt-0.5 font-mono text-xs font-extrabold text-white">{val}</div>
                </div>
              ))}
            </div>

            {/* Strengths & Improvements */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-3.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                  ✓ Why This Team Is Strong
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-[#e2e8f0]">
                  {selected.strengths.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-3.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  ⚡ What To Improve
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-[#e2e8f0]">
                  {selected.improvements.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Playing XI + Substitutes */}
            <div>
              <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-[#cbd5e1]">
                Playing XI ({selected.playingXi.length}) &amp; Substitutes ({selected.substitutes.length})
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {selected.playingXi.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#94b3e0]/12 bg-[#060a14]/80 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#8da3c4]">{idx + 1}.</span>
                      <span className="truncate font-bold text-white">{p.name}</span>
                      {p.isCaptain && <span className="rounded bg-[#dfb462] px-1 text-[8px] font-black text-[#060a14]">C</span>}
                      {p.isViceCaptain && <span className="rounded bg-sky-400 px-1 text-[8px] font-black text-[#060a14]">VC</span>}
                      {p.isWicketkeeper && <span className="rounded bg-emerald-400 px-1 text-[8px] font-black text-[#060a14]">WK</span>}
                    </div>
                    <span className="shrink-0 text-[9px] text-[#8da3c4]">{p.tags.positionLabel}</span>
                  </div>
                ))}
              </div>
              {selected.substitutes.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {selected.substitutes.map((p) => (
                    <span
                      key={p.id}
                      className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1 text-[10px] font-bold text-sky-200"
                    >
                      SUB: {p.name} ({p.tags.positionLabel})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-[#6f85a6]">
        Application-generated statistical analysis based on Cricsheet IPL career data — not official league rankings.
      </p>
    </div>
  );
}
