import { formatInr } from './constants.js';
import { getBattingPositionTag, getPlayerProfileTags } from './rules.js';

function clamp(n, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function getGrade(score) {
  if (score >= 90) return 'S+';
  if (score >= 84) return 'S';
  if (score >= 78) return 'A+';
  if (score >= 72) return 'A';
  if (score >= 66) return 'B+';
  if (score >= 58) return 'B';
  return 'C';
}

function isLeftHanded(player) {
  return String(player?.battingStyle || '').toLowerCase().includes('left');
}

function isSpinStyle(player) {
  if (player?.role === 'spin_bowler') return true;
  const b = String(player?.bowlingStyle || '').toLowerCase();
  return b.includes('break') || b.includes('orthodox') || b.includes('wrist') || b.includes('spin');
}

function isPaceStyle(player) {
  if (player?.role === 'pace_bowler') return true;
  const b = String(player?.bowlingStyle || '').toLowerCase();
  return b.includes('fast') || b.includes('medium') || b.includes('swing') || b.includes('sling');
}

function canBowl(player) {
  if (!player) return false;
  if (player.role === 'pace_bowler' || player.role === 'spin_bowler' || player.role === 'all_rounder') {
    return true;
  }
  return (player.stats?.wickets || 0) >= 8;
}

function playerBatImpact(p) {
  const s = p?.stats || {};
  const matches = s.matches || 0;
  if (matches === 0) return 35;
  const runsPerMatch = Math.min(42, (s.runs || 0) / Math.max(1, matches));
  const avg = Math.min(50, s.average || 0);
  const sr = Math.min(185, s.strikeRate || 0);
  const exp = Math.min(10, Math.log10(matches + 1) * 4.5);
  return clamp(runsPerMatch * 0.85 + avg * 0.65 + (sr - 95) * 0.35 + exp);
}

function playerBowlImpact(p) {
  const s = p?.stats || {};
  const matches = s.matches || 0;
  const wkts = s.wickets || 0;
  if (matches === 0 || wkts === 0) return 28;
  const wktsPerMatch = Math.min(1.6, wkts / Math.max(1, matches));
  const econ = s.economy > 0 ? s.economy : 9.2;
  const avg = s.bowlingAverage > 0 ? Math.min(45, s.bowlingAverage) : 36;
  const exp = Math.min(10, Math.log10(matches + 1) * 4.5);
  return clamp(wktsPerMatch * 36 + (10.2 - econ) * 10 + (38 - avg) * 0.7 + exp);
}

function playerOverallValue(p) {
  if (p.role === 'pace_bowler' || p.role === 'spin_bowler') return playerBowlImpact(p);
  if (p.role === 'all_rounder') return Math.round(playerBatImpact(p) * 0.5 + playerBowlImpact(p) * 0.58);
  return playerBatImpact(p);
}

/**
 * Assigns an authentic T20 batting order slot rank:
 * #1-2 Openers -> #3-4 Middle-Order -> #5-6 WK/Finishers -> #7 All-Rounders -> #8-9 Spinners -> #10-11 Fast Bowlers
 */
function battingOrderPriority(p) {
  const tag = getBattingPositionTag(p);
  if (tag === 'opener') return 1;
  if (p.role === 'batter' && tag === 'middle') return 2;
  if (p.role === 'wicketkeeper' && tag === 'middle') return 3;
  if (tag === 'finisher' && (p.role === 'batter' || p.role === 'wicketkeeper')) return 4;
  if (p.role === 'all_rounder') return 5;
  if (p.role === 'spin_bowler') return 6;
  return 7; // pace_bowler
}

/**
 * Picks a properly structured, authentic T20 Playing XI + 4 balanced Substitutes:
 * - 2 Openers, 2 Middle-Order, >=1 WK, 1-2 Finishers/All-Rounders, 2 Spinners, 2-3 Fast Bowlers
 * - Respects maxOverseasInXi (default 4)
 * - Orders the Playing XI into genuine T20 batting positions (#1-#11)!
 */
export function buildBalancedT20Lineup(squadPlayers = [], config = {}) {
  const maxOs = config?.maxOverseasInXi ?? 4;
  const maxSubs = config?.maxSubstitutes ?? 4;
  const sorted = [...squadPlayers].sort((a, b) => playerOverallValue(b) - playerOverallValue(a));

  const xi = [];
  const usedIds = new Set();
  let osCount = 0;

  const canPick = (p) => p && !usedIds.has(p.id) && (!p.overseas || osCount < maxOs);
  const addPlayer = (p) => {
    if (!canPick(p) || xi.length >= 11) return false;
    xi.push(p);
    usedIds.add(p.id);
    if (p.overseas) osCount += 1;
    return true;
  };
  const pickWhere = (predicate, count) => {
    let picked = 0;
    for (const p of sorted) {
      if (picked >= count || xi.length >= 11) break;
      if (canPick(p) && predicate(p)) {
        addPlayer(p);
        picked += 1;
      }
    }
    return picked;
  };

  // 1. Ensure 2 Openers (prefer Indian if tight on OS later)
  pickWhere((p) => getBattingPositionTag(p) === 'opener', 2);

  // 2. Ensure at least 1 Wicketkeeper
  if (!xi.some((p) => p.role === 'wicketkeeper')) {
    pickWhere((p) => p.role === 'wicketkeeper', 1);
  }

  // 3. Ensure 2 Middle-Order Batters
  pickWhere((p) => p.role === 'batter' && getBattingPositionTag(p) === 'middle', 2);

  // 4. Ensure 1–2 Finishers / Batting All-Rounders
  pickWhere((p) => getBattingPositionTag(p) === 'finisher' && p.role !== 'pace_bowler' && p.role !== 'spin_bowler', 2);

  // 5. Ensure 2 Fast Bowlers
  pickWhere((p) => p.role === 'pace_bowler', 2);

  // 6. Ensure 2 Spin Bowlers
  pickWhere((p) => p.role === 'spin_bowler', 2);

  // 7. Fill any remaining XI slots with best All-Rounders, then best available
  pickWhere((p) => p.role === 'all_rounder', 11 - xi.length);
  pickWhere(() => true, 11 - xi.length);

  // Sort the chosen XI into authentic T20 batting order (#1 Openers -> #11 Fast Bowlers!)
  xi.sort((a, b) => {
    const pa = battingOrderPriority(a);
    const pb = battingOrderPriority(b);
    if (pa !== pb) return pa - pb;
    return playerBatImpact(b) - playerBatImpact(a);
  });

  // Pick 4 balanced Substitutes: 1 Batter/WK, 1 All-Rounder, 1 Fast Bowler, 1 Spinner
  const subs = [];
  const subUsed = new Set(usedIds);
  const addSubWhere = (predicate) => {
    if (subs.length >= maxSubs) return;
    const match = sorted.find((p) => !subUsed.has(p.id) && predicate(p));
    if (match) {
      subs.push(match);
      subUsed.add(match.id);
    }
  };
  addSubWhere((p) => p.role === 'batter' || p.role === 'wicketkeeper');
  addSubWhere((p) => p.role === 'all_rounder');
  addSubWhere((p) => p.role === 'pace_bowler');
  addSubWhere((p) => p.role === 'spin_bowler');
  for (const p of sorted) {
    if (subs.length >= maxSubs) break;
    if (!subUsed.has(p.id)) {
      subs.push(p);
      subUsed.add(p.id);
    }
  }

  const bestWk = xi.find((p) => p.role === 'wicketkeeper') || xi[0] || null;
  const bestCaptain =
    [...xi].sort((a, b) => playerOverallValue(b) - playerOverallValue(a))[0] || null;
  const bestVc =
    [...xi]
      .filter((p) => p.id !== bestCaptain?.id)
      .sort((a, b) => playerOverallValue(b) - playerOverallValue(a))[0] || null;

  return {
    xi,
    subs,
    captainId: bestCaptain?.id || null,
    viceCaptainId: bestVc?.id || null,
    wicketkeeperId: bestWk?.id || null,
    source: 'auto',
  };
}

/**
 * Picks a fallback legal XI + up to 4 subs if a team has not submitted one yet.
 */
function pickFallbackLineup(squadPlayers, config) {
  return buildBalancedT20Lineup(squadPlayers, config);
}

/**
 * Scores a single participating team across Batting, Bowling, All-Rounders/WK,
 * Tactical Balance, and Bench/Substitutes using real Cricsheet IPL career stats.
 */
export function evaluateTeam(team, playersById, config = {}) {
  const squadFull = (team.squad || []).map((p) => {
    const ref = playersById[p.id];
    return ref ? { ...ref, price: p.price } : p;
  });

  let xi = [];
  let subs = [];
  let captainId = null;
  let viceCaptainId = null;
  let wicketkeeperId = null;
  let lineupSource = 'auto';

  if (team.lineup?.playingXiIds?.length === 11 && team.lineup.submittedAtMs) {
    xi = team.lineup.playingXiIds
      .map((id) => squadFull.find((p) => p.id === id))
      .filter(Boolean);
    subs = (team.lineup.substituteIds || [])
      .map((id) => squadFull.find((p) => p.id === id))
      .filter(Boolean);
    captainId = team.lineup.captainPlayerId || null;
    viceCaptainId = team.lineup.viceCaptainPlayerId || null;
    wicketkeeperId = team.lineup.wicketkeeperPlayerId || xi.find((p) => p.role === 'wicketkeeper')?.id || null;
    lineupSource = 'submitted';
  } else {
    const fb = pickFallbackLineup(squadFull, config);
    xi = fb.xi;
    subs = fb.subs;
    captainId = fb.captainId;
    viceCaptainId = fb.viceCaptainId;
    wicketkeeperId = xi.find((p) => p.role === 'wicketkeeper')?.id || null;
  }

  // ---- Role & attribute breakdown ----
  const xiBatters = xi.filter(
    (p) => p.role === 'batter' || p.role === 'wicketkeeper' || p.role === 'all_rounder'
  );
  const xiBowlers = xi.filter((p) => canBowl(p));
  const openers = xi.filter((p) => getBattingPositionTag(p) === 'opener');
  const middleOrder = xi.filter((p) => getBattingPositionTag(p) === 'middle');
  const finishers = xi.filter((p) => getBattingPositionTag(p) === 'finisher');
  const wks = xi.filter((p) => p.role === 'wicketkeeper');
  const allRounders = xi.filter((p) => p.role === 'all_rounder');
  const pacers = xiBowlers.filter((p) => isPaceStyle(p));
  const spinners = xiBowlers.filter((p) => isSpinStyle(p));
  const lhbCount = xiBatters.filter((p) => isLeftHanded(p)).length;
  const indianCount = xi.filter((p) => !p.overseas).length;
  const overseasCount = xi.filter((p) => p.overseas).length;

  // ---- 1. Batting Score (0–100) ----
  const topBatImpacts = xiBatters.map(playerBatImpact).sort((a, b) => b - a).slice(0, 7);
  const avgBatImpact = topBatImpacts.length
    ? topBatImpacts.reduce((a, b) => a + b, 0) / topBatImpacts.length
    : 20;
  let batBonus = 0;
  if (openers.length >= 2) batBonus += 8;
  else if (openers.length === 1) batBonus += 3;
  if (finishers.length >= 2) batBonus += 7;
  else if (finishers.length === 1) batBonus += 3;
  if (xiBatters.length >= 7) batBonus += 4;
  if (lhbCount >= 2 && lhbCount <= 5) batBonus += 4;
  const battingScore = clamp(avgBatImpact * 0.92 + batBonus);

  // ---- 2. Bowling Score (0–100) ----
  const topBowlImpacts = xiBowlers.map(playerBowlImpact).sort((a, b) => b - a).slice(0, 5);
  const avgBowlImpact = topBowlImpacts.length
    ? topBowlImpacts.reduce((a, b) => a + b, 0) / topBowlImpacts.length
    : 15;
  let bowlBonus = 0;
  if (xiBowlers.length >= 6) bowlBonus += 10;
  else if (xiBowlers.length === 5) bowlBonus += 5;
  else bowlBonus -= 10;
  if (pacers.length >= 2 && spinners.length >= 2) bowlBonus += 8;
  else if (pacers.length >= 2 && spinners.length >= 1) bowlBonus += 4;
  const bowlingScore = clamp(avgBowlImpact * 0.88 + bowlBonus);

  // ---- 3. All-Rounders & WK Score (0–100) ----
  const arAvg = allRounders.length
    ? allRounders.reduce((sum, p) => sum + playerOverallValue(p), 0) / allRounders.length
    : 25;
  const wkScore = wks.length > 0 ? Math.max(...wks.map(playerBatImpact)) : 0;
  const allRoundScore = clamp(
    (wks.length >= 1 ? 26 + wkScore * 0.28 : 5) +
      Math.min(3, allRounders.length) * 14 +
      arAvg * 0.16
  );

  // ---- 4. Tactical Balance Score (0–100) ----
  let balance = 42;
  if (xi.length === 11) balance += 16;
  if (overseasCount <= (config?.maxOverseasInXi ?? 4)) balance += 10;
  if (indianCount >= (config?.minDomesticInXi ?? 7)) balance += 6;
  if (wks.length >= 1) balance += 8;
  if (openers.length >= 2) balance += 6;
  if (finishers.length >= 1) balance += 5;
  if (lhbCount >= 1) balance += 4;
  if (pacers.length >= 2 && spinners.length >= 1) balance += 6;
  if (captainId && viceCaptainId && captainId !== viceCaptainId) balance += 3;
  if (xi.length < 11) balance -= (11 - xi.length) * 6;
  const balanceScore = clamp(balance);

  // ---- 5. Substitutes / Bench Score (0–100) ----
  let subsScore = 25;
  if (subs.length > 0) {
    const subValues = subs.map(playerOverallValue);
    const avgSub = subValues.reduce((a, b) => a + b, 0) / subValues.length;
    const uniqueSubRoles = new Set(subs.map((p) => p.role)).size;
    subsScore = clamp(avgSub * 0.72 + subs.length * 6 + uniqueSubRoles * 5);
  }

  // ---- Weighted Overall Rating ----
  const overallScore = clamp(
    battingScore * 0.32 +
      bowlingScore * 0.30 +
      allRoundScore * 0.14 +
      balanceScore * 0.12 +
      subsScore * 0.12
  );

  // ---- Key aggregate stats ----
  const xiRuns = xi.reduce((s, p) => s + (p.stats?.runs || 0), 0);
  const xiWickets = xi.reduce((s, p) => s + (p.stats?.wickets || 0), 0);
  const srPlayers = xiBatters.filter((p) => (p.stats?.strikeRate || 0) > 0);
  const avgSr = srPlayers.length
    ? Number((srPlayers.reduce((s, p) => s + p.stats.strikeRate, 0) / srPlayers.length).toFixed(1))
    : 0;
  const econPlayers = xiBowlers.filter((p) => (p.stats?.economy || 0) > 0);
  const avgEcon = econPlayers.length
    ? Number((econPlayers.reduce((s, p) => s + p.stats.economy, 0) / econPlayers.length).toFixed(2))
    : 0;

  // ---- Data-backed Strengths ----
  const strengths = [];
  const bestBat = [...xiBatters].sort((a, b) => playerBatImpact(b) - playerBatImpact(a))[0];
  const bestBowl = [...xiBowlers].sort((a, b) => playerBowlImpact(b) - playerBowlImpact(a))[0];
  const bestFin = [...finishers].sort((a, b) => (b.stats?.strikeRate || 0) - (a.stats?.strikeRate || 0))[0];
  const bestSub = [...subs].sort((a, b) => playerOverallValue(b) - playerOverallValue(a))[0];

  if (bestBat && (bestBat.stats?.runs || 0) > 0) {
    strengths.push(
      `Batting anchored by ${bestBat.name} (${Number(bestBat.stats.runs).toLocaleString('en-IN')} runs, SR ${bestBat.stats.strikeRate})`
    );
  }
  if (bestBowl && (bestBowl.stats?.wickets || 0) > 0) {
    const tags = getPlayerProfileTags(bestBowl);
    strengths.push(
      `Bowling spearhead ${bestBowl.name} (${bestBowl.stats.wickets} wkts, Econ ${bestBowl.stats.economy}${tags.bowlingLabel ? `, ${tags.bowlingLabel}` : ''})`
    );
  }
  if (xiBowlers.length >= 6) {
    strengths.push(`Deep bowling attack with ${xiBowlers.length} options (${pacers.length} pace, ${spinners.length} spin)`);
  } else if (pacers.length >= 2 && spinners.length >= 2) {
    strengths.push(`Balanced bowling mix (${pacers.length} pacers & ${spinners.length} spinners)`);
  }
  if (openers.length >= 2 && bestFin && bestFin.id !== bestBat?.id) {
    strengths.push(`Strong top-to-finish core: ${openers.length} openers & finisher ${bestFin.name} (SR ${bestFin.stats?.strikeRate || '-'})`);
  }
  if (lhbCount >= 2 && strengths.length < 4) {
    strengths.push(`Good left-right batting disruption (${lhbCount} left-handers in batting unit)`);
  }
  if (subs.length >= 3 && bestSub && strengths.length < 4) {
    strengths.push(`Quality bench depth with ${subs.length} subs led by ${bestSub.name}`);
  }
  if (strengths.length === 0) {
    strengths.push('Developing squad ready for tactical matchups');
  }

  // ---- Specific Areas To Improve ----
  const improvements = [];
  if (xi.length < 11) improvements.push(`Only ${xi.length}/11 players selected in the Playing XI`);
  if (wks.length === 0) improvements.push('Missing a specialist wicketkeeper in the Playing XI');
  if (openers.length < 2) improvements.push(`Only ${openers.length} specialist opener — add a reliable powerplay partner`);
  if (xiBowlers.length < 5) improvements.push(`Short on bowling: only ${xiBowlers.length} options (risk against high-scoring chases)`);
  else if (xiBowlers.length === 5) improvements.push('Only 5 bowling options — a 6th part-time/all-rounder adds insurance');
  if (spinners.length === 0) improvements.push('No specialist spinner in XI — vulnerable on turning tracks');
  if (pacers.length < 2) improvements.push('Light pace attack — needs more death-over fast bowlers');
  if (finishers.length === 0) improvements.push('Needs a proven death-overs finisher in the lower-middle order');
  if (lhbCount === 0) improvements.push('All right-handed batting lineup — lacks a left-hander to disrupt bowling lines');
  if (avgEcon > 8.6 && xiBowlers.length > 0) improvements.push(`High combined bowling economy (${avgEcon}) — target tighter control bowlers`);
  if (subs.length < (config?.maxSubstitutes ?? 4)) improvements.push(`Bench not full (${subs.length}/${config?.maxSubstitutes ?? 4} substitutes named)`);
  if (improvements.length === 0) {
    improvements.push('Well-rounded XI — minor edge possible via match-day bowling matchup tweaks');
  }

  return {
    teamId: team.id,
    teamCode: team.code,
    teamName: team.name,
    ownerName: team.ownerName || 'Owner',
    color: team.color || '#dfb462',
    lineupSource,
    overallScore,
    grade: getGrade(overallScore),
    scores: {
      batting: battingScore,
      bowling: bowlingScore,
      allRound: allRoundScore,
      balance: balanceScore,
      subs: subsScore,
    },
    metrics: {
      xiCount: xi.length,
      subCount: subs.length,
      squadCount: squadFull.length,
      indianCount,
      overseasCount,
      openerCount: openers.length,
      middleCount: middleOrder.length,
      finisherCount: finishers.length,
      wkCount: wks.length,
      allRounderCount: allRounders.length,
      paceCount: pacers.length,
      spinCount: spinners.length,
      lhbCount,
      bowlingOptions: xiBowlers.length,
      xiRuns,
      xiWickets,
      avgSr,
      avgEcon,
      purseSpent: team.spentAmount || 0,
      purseRemaining: Math.max(0, (team.initialPurse || 0) - (team.spentAmount || 0)),
    },
    playingXi: xi.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      overseas: Boolean(p.overseas),
      photo: p.photo || null,
      isCaptain: p.id === captainId,
      isViceCaptain: p.id === viceCaptainId,
      isWicketkeeper: p.id === wicketkeeperId,
      tags: getPlayerProfileTags(p),
      stats: p.stats || null,
    })),
    substitutes: subs.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      overseas: Boolean(p.overseas),
      photo: p.photo || null,
      tags: getPlayerProfileTags(p),
      stats: p.stats || null,
    })),
    strengths: strengths.slice(0, 4),
    improvements: improvements.slice(0, 3),
  };
}

export function rankTeams({ teams = [], players = [], config = {} }) {
  const playersById = {};
  for (const p of players) playersById[p.id] = p;

  const participating = teams.filter((t) => Boolean(t.ownerId) || (t.squad?.length || 0) > 0);
  const evaluated = participating.map((t) => evaluateTeam(t, playersById, config));

  evaluated.sort((a, b) => {
    if (b.overallScore !== a.overallScore) return b.overallScore - a.overallScore;
    if (b.scores.batting + b.scores.bowling !== a.scores.batting + a.scores.bowling) {
      return b.scores.batting + b.scores.bowling - (a.scores.batting + a.scores.bowling);
    }
    return b.metrics.xiWickets + b.metrics.xiRuns / 200 - (a.metrics.xiWickets + a.metrics.xiRuns / 200);
  });

  return evaluated.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));
}

/**
 * Generates a rich, copyable scouting & ranking prompt containing real stats,
 * lineups, substitutes, category scores, strengths, and weaknesses.
 */
export function buildRankingPrompt(rankings = [], room = {}) {
  const lines = [
    `You are an expert T20 / IPL cricket analyst. Evaluate and provide a sharp, entertaining Power Ranking for the "${room.name || 'T20 Mega Auction'}" (Room ${room.code || ''}) using ONLY the real Cricsheet IPL career stats below.`,
    '',
    `Criteria: Batting depth & strike rate (32%), Bowling economy/wickets/variety (30%), All-Rounders & WK (14%), Tactical balance (LHB/RHB, Opener/Finisher, Pace/Spin, OS cap) (12%), and 4-player Bench/Substitutes quality (12%).`,
    '',
    `For each team: confirm #1, #2, #3... ranking, highlight why they are strong, pinpoint what to improve, name their MVP & hidden gem, and score Batting / Bowling / All-Round / Subs out of 100.`,
    '',
  ];

  for (const r of rankings) {
    lines.push(
      `--- #${r.rank} ${r.teamCode} (${r.teamName}) | Owner: ${r.ownerName} | Overall: ${r.overallScore}/100 (${r.grade}) ---`
    );
    lines.push(
      `Scores: Batting ${r.scores.batting} | Bowling ${r.scores.bowling} | All-Round ${r.scores.allRound} | Balance ${r.scores.balance} | Subs ${r.scores.subs}`
    );
    lines.push(
      `Purse Left: ${formatInr(r.metrics.purseRemaining)} | IN ${r.metrics.indianCount} / OS ${r.metrics.overseasCount} | Avg Bat SR: ${r.metrics.avgSr} | Avg Bowl Econ: ${r.metrics.avgEcon}`
    );
    lines.push('Playing XI:');
    r.playingXi.forEach((p, idx) => {
      const roleBadges = [];
      if (p.isCaptain) roleBadges.push('C');
      if (p.isViceCaptain) roleBadges.push('VC');
      if (p.isWicketkeeper) roleBadges.push('WK');
      const roleTag = roleBadges.length ? ` (${roleBadges.join('/')})` : '';
      const st = p.stats || {};
      lines.push(
        `  ${idx + 1}. ${p.name}${roleTag} [${p.overseas ? 'OS' : 'IN'} | ${p.tags.positionLabel} | ${p.tags.handLabel}${p.tags.bowlingLabel ? ` | ${p.tags.bowlingLabel}` : ''}] - ${st.matches || 0}M, ${st.runs || 0}R (SR ${st.strikeRate || 0}), ${st.wickets || 0}W (Econ ${st.economy || 0})`
      );
    });
    if (r.substitutes.length > 0) {
      lines.push(
        `Substitutes: ${r.substitutes.map((p) => `${p.name} [${p.overseas ? 'OS' : 'IN'} | ${p.tags.positionLabel}]`).join(', ')}`
      );
    }
    lines.push(`Strengths: ${r.strengths.join('; ')}`);
    lines.push(`Improvements: ${r.improvements.join('; ')}`);
    lines.push('');
  }

  return lines.join('\n');
}
