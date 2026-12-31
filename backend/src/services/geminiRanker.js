import { formatInr, rankTeams } from '@cricket-auction/shared';

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

function clampScore(n, fallback = 60) {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function gradeForScore(score) {
  if (score >= 90) return 'S+';
  if (score >= 84) return 'S';
  if (score >= 78) return 'A+';
  if (score >= 72) return 'A';
  if (score >= 66) return 'B+';
  if (score >= 58) return 'B';
  return 'C';
}

function buildGeminiPayload(baselineRankings, state) {
  const teamSummaries = baselineRankings.map((r) => ({
    teamId: r.teamId,
    teamCode: r.teamCode,
    teamName: r.teamName,
    manager: r.ownerName,
    purseRemaining: formatInr(r.metrics.purseRemaining),
    indianCount: r.metrics.indianCount,
    overseasCount: r.metrics.overseasCount,
    composition: {
      openers: r.metrics.openerCount,
      middleOrder: r.metrics.middleCount,
      finishers: r.metrics.finisherCount,
      wicketkeepers: r.metrics.wkCount,
      allRounders: r.metrics.allRounderCount,
      paceBowlers: r.metrics.paceCount,
      spinBowlers: r.metrics.spinCount,
      leftHandedBatters: r.metrics.lhbCount,
      bowlingOptions: r.metrics.bowlingOptions,
    },
    playingXi: r.playingXi.map((p, idx) => ({
      order: idx + 1,
      name: p.name,
      origin: p.overseas ? 'OS' : 'IN',
      role: p.tags?.positionLabel || p.role,
      battingHand: p.tags?.handLabel || null,
      bowlingStyle: p.tags?.bowlingLabel || null,
      isCaptain: Boolean(p.isCaptain),
      isViceCaptain: Boolean(p.isViceCaptain),
      isWicketkeeper: Boolean(p.isWicketkeeper),
      iplStats: p.stats
        ? {
            matches: p.stats.matches,
            runs: p.stats.runs,
            avg: p.stats.average,
            sr: p.stats.strikeRate,
            wkts: p.stats.wickets,
            econ: p.stats.economy,
          }
        : null,
    })),
    substitutes: r.substitutes.map((p) => ({
      name: p.name,
      origin: p.overseas ? 'OS' : 'IN',
      role: p.tags?.positionLabel || p.role,
      iplStats: p.stats
        ? {
            matches: p.stats.matches,
            runs: p.stats.runs,
            sr: p.stats.strikeRate,
            wkts: p.stats.wickets,
            econ: p.stats.economy,
          }
        : null,
    })),
  }));

  const promptText = `You are a world-class T20 / IPL cricket strategist and chief selector.
Analyze and RANK these ${teamSummaries.length} auction-built T20 squads from the "${state.name || 'T20 Mega Auction'}" (Room ${state.code}) using ONLY their real IPL career stats and squad composition below.

Evaluate every team rigorously on:
1. Batting (32%): openers, middle-order anchors, death-over finishers, strike rate, left-right combinations.
2. Bowling (30%): wickets, economy, powerplay + death pace, quality spin variety (leg-break/off-break/orthodox), having 5-6+ bowling options.
3. All-Rounders & WK (14%): genuine two-way impact players and wicketkeeping quality.
4. Tactical Balance (12%): proper T20 batting order, domestic/overseas mix (max 4 OS in XI), C/VC/WK picks.
5. Bench / Substitutes (12%): quality and role coverage of the 4 substitutes.

IMPORTANT:
- Penalize teams missing specialist openers, finishers, spinners, pacers, or a wicketkeeper.
- Give sharp, honest, cricket-specific remarks citing real player names & numbers.
- Return STRICT JSON matching this exact structure (no markdown fences):
{
  "summary": "1-2 punchy sentences announcing who won and the key margin/edge.",
  "rankings": [
    {
      "teamId": "exact teamId from input",
      "overallScore": 0-100 integer,
      "scores": {
        "batting": 0-100 integer,
        "bowling": 0-100 integer,
        "allRound": 0-100 integer,
        "balance": 0-100 integer,
        "subs": 0-100 integer
      },
      "mvp": "Player Name (1 short reason)",
      "verdict": "1 concise broadcast verdict sentence.",
      "strengths": ["3 specific strengths citing player names/stats"],
      "improvements": ["2-3 specific gaps to improve"]
    }
  ]
}

Teams JSON:
${JSON.stringify(teamSummaries)}`;

  return {
    contents: [{ parts: [{ text: promptText }] }],
    generationConfig: {
      temperature: 0.35,
      responseMimeType: 'application/json',
    },
  };
}

/**
 * Ranks teams using Gemini AI (`gemini-2.5-flash`) when `env.GEMINI_API_KEY` is configured.
 * Seamlessly falls back to the deterministic Cricsheet stats engine on missing key,
 * quota errors, network issues, or invalid JSON — never blocks or crashes the auction room.
 */
export async function rankTeamsWithGemini(state, env) {
  const baseline = rankTeams({
    teams: state.teams,
    players: state.players,
    config: state.config,
  });

  const apiKey = env?.GEMINI_API_KEY;
  if (!apiKey || baseline.length === 0) {
    return {
      rankings: baseline,
      rankingMeta: {
        source: 'stats-engine',
        model: null,
        summary: baseline[0]
          ? `${baseline[0].teamName} tops the standings with ${baseline[0].overallScore}/100 based on real Cricsheet IPL career stats.`
          : '',
      },
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildGeminiPayload(baseline, state)),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`Gemini HTTP ${res.status}`);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(cleanJson);

    if (!Array.isArray(parsed?.rankings) || parsed.rankings.length === 0) {
      throw new Error('Invalid Gemini rankings structure');
    }

    const aiById = new Map(parsed.rankings.map((r) => [r.teamId, r]));
    const merged = baseline.map((b) => {
      const ai = aiById.get(b.teamId);
      if (!ai) return b;

      const scores = {
        batting: clampScore(ai.scores?.batting, b.scores.batting),
        bowling: clampScore(ai.scores?.bowling, b.scores.bowling),
        allRound: clampScore(ai.scores?.allRound, b.scores.allRound),
        balance: clampScore(ai.scores?.balance, b.scores.balance),
        subs: clampScore(ai.scores?.subs, b.scores.subs),
      };
      const overallScore = clampScore(
        ai.overallScore ??
          scores.batting * 0.32 +
            scores.bowling * 0.3 +
            scores.allRound * 0.14 +
            scores.balance * 0.12 +
            scores.subs * 0.12,
        b.overallScore
      );

      return {
        ...b,
        overallScore,
        grade: gradeForScore(overallScore),
        scores,
        mvp: typeof ai.mvp === 'string' && ai.mvp.trim() ? ai.mvp.trim() : null,
        verdict: typeof ai.verdict === 'string' && ai.verdict.trim() ? ai.verdict.trim() : null,
        strengths:
          Array.isArray(ai.strengths) && ai.strengths.length > 0
            ? ai.strengths.slice(0, 4).map(String)
            : b.strengths,
        improvements:
          Array.isArray(ai.improvements) && ai.improvements.length > 0
            ? ai.improvements.slice(0, 3).map(String)
            : b.improvements,
      };
    });

    merged.sort((a, b) => b.overallScore - a.overallScore);
    const ranked = merged.map((entry, idx) => ({ ...entry, rank: idx + 1 }));

    return {
      rankings: ranked,
      rankingMeta: {
        source: 'gemini-ai',
        model: GEMINI_MODEL,
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : `${ranked[0]?.teamName} takes #1 with ${ranked[0]?.overallScore}/100!`,
      },
    };
  } catch (err) {
    clearTimeout(timeout);
    console.warn('Gemini ranking fallback triggered:', err?.message || err);
    return {
      rankings: baseline,
      rankingMeta: {
        source: 'stats-engine',
        model: null,
        summary: baseline[0]
          ? `${baseline[0].teamName} tops the standings with ${baseline[0].overallScore}/100 based on real Cricsheet IPL career stats.`
          : '',
      },
    };
  }
}
