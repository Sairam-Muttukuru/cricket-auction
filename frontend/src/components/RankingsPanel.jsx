import { useState } from 'react';
import { buildRankingPrompt, formatInr } from '@cricket-auction/shared';
import { TeamLogo } from './TeamLogo.jsx';

const CONFETTI_DOTS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${4 + ((i * 19) % 92)}%`,
  top: `${8 + ((i * 29) % 72)}%`,
  size: i % 3 === 0 ? 'h-2 w-2' : 'h-1.5 w-1.5',
  opacity: 0.14 + (i % 4) * 0.08,
}));

function ScoreMeter({ label, weight, score, barColor }) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#060a14]/65 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-300">
          {label} <span className="text-slate-500">({weight})</span>
        </span>
        <span className="font-display text-2xl font-extrabold leading-none tabular-nums text-white">
          {score}
          <span className="text-xs font-semibold text-slate-400">/100</span>
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className={`h-full rounded-full transition-all duration-700 ${barColor}`}
          style={{ width: `${Math.max(4, Math.min(100, score))}%` }}
        />
      </div>
    </div>
  );
}

function PlayerBadgeRow({ player, index, isSub = false }) {
  return (
    <div
      className={`flex items-center justify-between gap-2.5 rounded-xl border p-2.5 transition ${
        isSub
          ? 'border-sky-400/25 bg-sky-500/[0.07]'
          : 'border-white/[0.09] bg-[#060a14]/78 hover:border-amber-400/35'
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {!isSub && (
          <span className="w-5 shrink-0 text-center font-display text-lg font-extrabold text-amber-300/90 tabular-nums">
            {index + 1}
          </span>
        )}
        <div className="h-11 w-9 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-[#111b30]">
          {player.photo ? (
            <img
              src={player.photo}
              alt={player.name}
              loading="lazy"
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center font-display text-xs font-black text-amber-200">
              {player.name.slice(0, 2).toUpperCase()}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-sm font-bold text-white">{player.name}</span>
            {player.isCaptain && (
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-[#060a14]">
                C
              </span>
            )}
            {player.isViceCaptain && (
              <span className="rounded bg-sky-400 px-1.5 py-0.5 text-[9px] font-black text-[#060a14]">
                VC
              </span>
            )}
            {player.isWicketkeeper && (
              <span className="rounded bg-emerald-400 px-1.5 py-0.5 text-[9px] font-black text-[#060a14]">
                WK
              </span>
            )}
            <span
              className={`rounded px-1 py-0.5 text-[8px] font-bold uppercase ${
                player.overseas
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'bg-amber-400/15 text-amber-200'
              }`}
            >
              {player.overseas ? 'OS' : 'IN'}
            </span>
          </div>
          <div className="mt-0.5 truncate text-[11px] text-slate-400">
            {player.tags?.positionLabel}
            {player.tags?.handLabel ? ` • ${player.tags.handLabel}` : ''}
          </div>
        </div>
      </div>
      <div className="shrink-0 text-right font-mono text-[11px] font-semibold text-slate-300">
        {player.role === 'pace_bowler' || player.role === 'spin_bowler'
          ? `${player.stats?.wickets || 0}W`
          : player.role === 'all_rounder'
          ? `${player.stats?.runs || 0}R / ${player.stats?.wickets || 0}W`
          : `${player.stats?.runs || 0}R`}
      </div>
    </div>
  );
}

export function RankingsPanel({ room, rankings = [], onOpenSquads }) {
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const champion = rankings[0] || null;
  const runnerUp = rankings[1] || null;
  const leadMargin =
    champion && runnerUp ? champion.overallScore - runnerUp.overallScore : 0;

  const scrollToTeam = (teamId) => {
    const el = document.getElementById(`rank-card-${teamId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const copyPrompt = async () => {
    const prompt = buildRankingPrompt(rankings, room);
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      const el = document.createElement('textarea');
      el.value = prompt;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      el.remove();
    }
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2600);
  };

  if (!champion) return null;

  const champAccent = champion.color || '#dfb462';
  const gridColsClass =
    rankings.length <= 2
      ? 'sm:grid-cols-2'
      : rankings.length === 3
      ? 'sm:grid-cols-3'
      : 'sm:grid-cols-2 lg:grid-cols-4';

  return (
    <div className="space-y-6 pb-8">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.26em] text-amber-400">
              Official Final Results • Room {room.code}
            </span>
            {room.rankingMeta?.source === 'gemini-ai' ? (
              <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-200">
                ✦ Ranked by Gemini AI
              </span>
            ) : (
              <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                Stats Engine
              </span>
            )}
          </div>
          <h2 className="font-display text-4xl font-extrabold uppercase tracking-[0.02em] text-white sm:text-5xl">
            Tournament Power Rankings
          </h2>
          {room.rankingMeta?.summary && (
            <p className="mt-1 max-w-3xl text-sm text-slate-300">
              {room.rankingMeta.summary}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={copyPrompt}
            className="btn-sheen rounded-xl bg-gradient-to-r from-[#fde68a] via-[#fbbf24] to-[#f59e0b] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#070b12] shadow-lg transition hover:scale-[1.02]"
          >
            {copiedPrompt ? '✓ Prompt Copied!' : '📋 Copy AI Prompt'}
          </button>
          <button
            type="button"
            onClick={onOpenSquads}
            className="rounded-xl border border-white/20 bg-[#111b30] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:border-amber-400/50"
          >
            Full Rosters &amp; CSV
          </button>
        </div>
      </div>

      {/* CHAMPION SPOTLIGHT HERO CARD (Dynamic winning team color!) */}
      <div
        className="relative overflow-hidden rounded-3xl border shadow-[0_30px_90px_-20px_rgba(0,0,0,0.85)]"
        style={{
          borderColor: `${champAccent}88`,
          background: '#08101e',
        }}
      >
        {/* Subtle celebratory confetti dots */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {CONFETTI_DOTS.map((d) => (
            <span
              key={d.id}
              className={`absolute rounded-full ${d.size}`}
              style={{
                left: d.left,
                top: d.top,
                opacity: d.opacity,
                backgroundColor: d.id % 2 === 0 ? '#fde047' : '#ffffff',
              }}
            />
          ))}
        </div>

        {/* Vibrant Team-Colored Champion Banner Header */}
        <div
          className="relative px-6 py-7 sm:px-8 sm:py-8"
          style={{
            background: `linear-gradient(125deg, ${champAccent} 0%, ${champAccent}cc 48%, #0b1324 100%)`,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="flex flex-col items-center">
                <span className="font-display text-5xl font-black leading-none text-white drop-shadow sm:text-6xl">
                  1ST
                </span>
                <span className="mt-1 rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-amber-200 backdrop-blur-sm">
                  Champion
                </span>
              </div>
              <div className="rounded-2xl border-2 border-white/40 bg-white/15 p-2 shadow-2xl backdrop-blur-md">
                <TeamLogo code={champion.teamCode} color={champion.color} size="xl" />
              </div>
              <div>
                <h3 className="font-display text-3xl font-black uppercase leading-none tracking-[0.01em] text-white drop-shadow sm:text-5xl">
                  {champion.teamName}
                </h3>
                <p className="mt-1.5 text-sm font-semibold text-white/90 sm:text-base">
                  Manager: <span className="font-bold text-white">{champion.ownerName}</span>
                  {runnerUp && (
                    <span className="ml-2 rounded-full bg-black/30 px-2.5 py-0.5 text-xs font-bold text-amber-100">
                      {leadMargin > 0
                        ? `Won by +${leadMargin} pts over ${runnerUp.teamCode}`
                        : `Tied at top with ${runnerUp.teamCode}`}
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Huge Scoreboard Overall Rating */}
            <div className="rounded-2xl border border-white/30 bg-black/35 px-6 py-3 text-center backdrop-blur-md">
              <div className="font-display text-6xl font-black leading-none tabular-nums text-white sm:text-7xl">
                {champion.overallScore}
                <span className="text-xl font-bold text-white/75">/100</span>
              </div>
              <div className="mt-1 text-xs font-extrabold uppercase tracking-[0.22em] text-amber-200">
                Grade {champion.grade}
              </div>
            </div>
          </div>
        </div>

        {/* Champion 5-Stat Broadcast Bar */}
        <div className="relative grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-5">
          <ScoreMeter label="Batting" weight="32%" score={champion.scores.batting} barColor="bg-gradient-to-r from-[#fde68a] to-[#f59e0b]" />
          <ScoreMeter label="Bowling" weight="30%" score={champion.scores.bowling} barColor="bg-gradient-to-r from-sky-300 to-blue-500" />
          <ScoreMeter label="All-Round" weight="14%" score={champion.scores.allRound} barColor="bg-gradient-to-r from-emerald-300 to-emerald-500" />
          <ScoreMeter label="Balance" weight="12%" score={champion.scores.balance} barColor="bg-gradient-to-r from-violet-300 to-indigo-500" />
          <ScoreMeter label="Bench Subs" weight="12%" score={champion.scores.subs} barColor="bg-gradient-to-r from-orange-300 to-rose-400" />
        </div>
      </div>

      {/* BALANCED STANDINGS STRIP (No empty 3rd-column holes!) */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white">
            All Franchises ({rankings.length})
          </h3>
          <span className="text-xs text-slate-400">
            All teams, ranks &amp; full squads shown below — tap any card to jump
          </span>
        </div>
        <div className={`grid gap-3.5 ${gridColsClass}`}>
          {rankings.map((r) => {
            const rankLabel =
              r.rank === 1 ? '🥇 1ST' : r.rank === 2 ? '🥈 2ND' : r.rank === 3 ? '🥉 3RD' : `#${r.rank}`;
            return (
              <button
                key={r.teamId}
                type="button"
                onClick={() => scrollToTeam(r.teamId)}
                className="group relative overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0a1222]/90 p-4 text-left transition-all duration-300 hover:border-amber-400/65 hover:bg-[#0e182d]"
              >
                <div
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ backgroundColor: r.color || '#dfb462' }}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-lg bg-white/[0.06] px-2.5 py-0.5 font-display text-sm font-extrabold tracking-wide text-amber-300">
                    {rankLabel}
                  </span>
                  <span className="rounded-lg border border-white/15 bg-[#060a14] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                    Grade {r.grade}
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <TeamLogo code={r.teamCode} color={r.color} size="lg" />
                  <div className="min-w-0">
                    <div className="truncate font-display text-2xl font-black uppercase leading-none text-white">
                      {r.teamCode}
                    </div>
                    <div className="mt-1 truncate text-xs font-medium text-slate-400">
                      {r.ownerName}
                    </div>
                  </div>
                  <div className="ml-auto text-right">
                    <div className="font-display text-4xl font-black leading-none tabular-nums text-white">
                      {r.overallScore}
                    </div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">pts</div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-lg bg-[#060a14]/80 py-1.5">
                    <div className="text-[9px] font-bold uppercase text-slate-500">BAT</div>
                    <div className="font-display text-lg font-extrabold leading-none text-amber-200">{r.scores.batting}</div>
                  </div>
                  <div className="rounded-lg bg-[#060a14]/80 py-1.5">
                    <div className="text-[9px] font-bold uppercase text-slate-500">BOWL</div>
                    <div className="font-display text-lg font-extrabold leading-none text-sky-200">{r.scores.bowling}</div>
                  </div>
                  <div className="rounded-lg bg-[#060a14]/80 py-1.5">
                    <div className="text-[9px] font-bold uppercase text-slate-500">SUBS</div>
                    <div className="font-display text-lg font-extrabold leading-none text-emerald-200">{r.scores.subs}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ALL TEAMS — FULL RANKINGS, SCOUTING REPORTS, PLAYING XI & SUBSTITUTES */}
      <div className="space-y-6">
        {rankings.map((team) => {
          const rankTag =
            team.rank === 1
              ? '🥇 1ST'
              : team.rank === 2
              ? '🥈 2ND'
              : team.rank === 3
              ? '🥉 3RD'
              : `#${team.rank}`;
          return (
            <div
              key={team.teamId}
              id={`rank-card-${team.teamId}`}
              className="scroll-mt-20 overflow-hidden rounded-3xl border border-white/[0.14] bg-[#0a1222]/95 shadow-2xl"
              style={
                team.rank === 1
                  ? { borderColor: `${team.color || '#dfb462'}77` }
                  : undefined
              }
            >
              {/* Team Report Header */}
              <div
                className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.1] px-6 py-5"
                style={{
                  background: `linear-gradient(120deg, ${team.color || '#dfb462'}30 0%, rgba(10,18,34,0.96) 58%)`,
                }}
              >
                <div className="flex items-center gap-4">
                  <div className="rounded-xl border border-white/20 bg-black/30 px-3 py-1.5 text-center">
                    <div className="font-display text-2xl font-black leading-none text-amber-300">
                      {rankTag}
                    </div>
                  </div>
                  <TeamLogo code={team.teamCode} color={team.color} size="lg" />
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
                      Grade {team.grade} • {team.lineupSource === 'submitted' ? 'Submitted XI' : 'Auto XI'}
                    </div>
                    <h3 className="font-display text-3xl font-black uppercase leading-none text-white sm:text-4xl">
                      {team.teamName}
                    </h3>
                    <div className="mt-1 text-xs font-medium text-slate-300">
                      Manager: <strong className="text-white">{team.ownerName}</strong> • Purse remaining:{' '}
                      <strong className="font-mono text-amber-200">
                        {formatInr(team.metrics.purseRemaining)}
                      </strong>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  {[
                    ['XI RUNS', team.metrics.xiRuns.toLocaleString('en-IN')],
                    ['XI WKTS', team.metrics.xiWickets],
                    ['AVG SR', team.metrics.avgSr],
                    ['AVG ECON', team.metrics.avgEcon || '-'],
                  ].map(([lbl, val]) => (
                    <div
                      key={lbl}
                      className="hidden rounded-xl border border-white/10 bg-[#060a14]/75 px-3 py-2 text-center md:block"
                    >
                      <div className="text-[9px] font-bold uppercase text-slate-400">{lbl}</div>
                      <div className="font-display text-xl font-extrabold leading-none text-white">
                        {val}
                      </div>
                    </div>
                  ))}
                  <div className="rounded-2xl border border-white/25 bg-black/40 px-4 py-2 text-center">
                    <div className="font-display text-4xl font-black leading-none tabular-nums text-white">
                      {team.overallScore}
                      <span className="text-sm font-bold text-slate-400">/100</span>
                    </div>
                    <div className="text-[9px] font-bold uppercase tracking-wider text-amber-300">
                      Overall
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-5 p-6">
                {/* 5 Score Breakdown Bars */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <ScoreMeter label="Batting" weight="32%" score={team.scores.batting} barColor="bg-gradient-to-r from-[#fde68a] to-[#f59e0b]" />
                  <ScoreMeter label="Bowling" weight="30%" score={team.scores.bowling} barColor="bg-gradient-to-r from-sky-300 to-blue-500" />
                  <ScoreMeter label="All-Round" weight="14%" score={team.scores.allRound} barColor="bg-gradient-to-r from-emerald-300 to-emerald-500" />
                  <ScoreMeter label="Balance" weight="12%" score={team.scores.balance} barColor="bg-gradient-to-r from-violet-300 to-indigo-500" />
                  <ScoreMeter label="Bench Subs" weight="12%" score={team.scores.subs} barColor="bg-gradient-to-r from-orange-300 to-rose-400" />
                </div>

                {/* Gemini AI Verdict & MVP Row */}
                {(team.verdict || team.mvp) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/25 bg-sky-500/[0.07] px-4 py-3 text-sm">
                    {team.verdict && (
                      <p className="flex-1 text-slate-100">
                        <span className="mr-2 text-xs font-extrabold uppercase tracking-wider text-sky-300">
                          ✦ AI Verdict:
                        </span>
                        {team.verdict}
                      </p>
                    )}
                    {team.mvp && (
                      <span className="rounded-xl border border-amber-400/35 bg-amber-400/12 px-3 py-1 text-xs font-bold text-amber-200">
                        MVP: {team.mvp}
                      </span>
                    )}
                  </div>
                )}

                {/* Strengths & Improvements Side by Side */}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.08] p-4">
                    <div className="font-display text-lg font-extrabold uppercase tracking-wide text-emerald-300">
                      ✓ Why This Team Is Strong
                    </div>
                    <ul className="mt-2.5 space-y-2 text-sm text-slate-100">
                      {team.strengths.map((s, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-2xl border border-amber-400/30 bg-amber-500/[0.08] p-4">
                    <div className="font-display text-lg font-extrabold uppercase tracking-wide text-amber-300">
                      ⚡ Areas To Improve
                    </div>
                    <ul className="mt-2.5 space-y-2 text-sm text-slate-100">
                      {team.improvements.map((s, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Playing XI Grid with Real Player Portraits */}
                <div>
                  <h4 className="mb-3 font-display text-xl font-extrabold uppercase tracking-wide text-white">
                    Playing XI ({team.playingXi.length})
                  </h4>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {team.playingXi.map((p, idx) => (
                      <PlayerBadgeRow key={p.id} player={p} index={idx} />
                    ))}
                  </div>
                </div>

                {/* Substitutes Bench Grid with Real Portraits */}
                {team.substitutes.length > 0 && (
                  <div>
                    <h4 className="mb-3 font-display text-xl font-extrabold uppercase tracking-wide text-sky-300">
                      Substitutes Bench ({team.substitutes.length})
                    </h4>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                      {team.substitutes.map((p, idx) => (
                        <PlayerBadgeRow key={p.id} player={p} index={idx} isSub />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-center text-xs text-slate-500">
        Application-generated statistical analysis powered by Cricsheet IPL career data — not official league rankings.
      </p>
    </div>
  );
}
