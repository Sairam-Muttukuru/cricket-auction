import { describe, it, expect } from 'vitest';
import { INR_CRORE, INR_LAKH, IPL_TEAMS, buildBalancedT20Lineup, buildRankingPrompt, getBattingPositionTag, getTeamNeeds } from '@cricket-auction/shared';
import { rankTeamsWithGemini } from '../../backend/src/services/geminiRanker.js';
import {
  addUserChat,
  autoAdvanceNextPlayer,
  autoAssignMissingPlayers,
  claimTeam,
  createInitialRoomState,
  createReaction,
  enterLineupPhase,
  finalizeCurrentLot,
  finishResumeCountdown,
  hydrateRoomPool,
  nextPlayer,
  nominatePlayer,
  openUnsoldInterestRound,
  passCurrentPlayer,
  passSet,
  pauseAuction,
  pauseForDisconnect,
  reauctionUnsold,
  renameParticipant,
  resumeAuction,
  saveTeamLineup,
  setParticipantOnline,
  setResumeReady,
  setUnsoldInterest,
  setUnsoldReady,
  startAuction,
  submitBid,
  undoLastBid,
  updateRoomRules,
  upsertParticipant,
} from '../../backend/src/services/roomEngine.js';

describe('Auction room engine — 11 teams, FIFO bid queue, admin controls', () => {
  function setupLiveRoom() {
    const state = createInitialRoomState({
      code: 'IPL999',
      name: 'Friends Mega Auction',
      adminId: 'p_admin',
      adminName: 'Arjun',
      nowMs: 1000,
    });
    expect(state.teams).toHaveLength(10);
    expect(IPL_TEAMS.map((t) => t.code)).toEqual(
      expect.arrayContaining(['CSK', 'MI', 'RCB', 'SRH', 'KKR', 'LSG', 'GT', 'RR', 'DC', 'PBKS'])
    );

    upsertParticipant(state, { id: 'p_b', name: 'Ravi' }, 1001);
    upsertParticipant(state, { id: 'p_c', name: 'Vikram' }, 1002);

    expect(claimTeam(state, 'p_admin', 'csk').ok).toBe(true);
    expect(claimTeam(state, 'p_b', 'srh').ok).toBe(true);
    // Duplicate claim must fail
    expect(claimTeam(state, 'p_c', 'csk').code).toBe('TEAM_TAKEN');
    expect(claimTeam(state, 'p_c', 'mi').ok).toBe(true);

    expect(startAuction(state, 'p_b', 2000).code).toBe('ADMIN_ONLY');
    expect(startAuction(state, 'p_admin', 2000).ok).toBe(true);
    return state;
  }

  it('enforces strict FIFO priority when two teams submit the exact same bid', () => {
    const state = setupLiveRoom();
    const opening = state.currentLot.basePrice; // 2 Cr

    // Both CSK and SRH try to bid 2 Cr at nearly the same millisecond
    const first = submitBid(state, 'p_admin', opening, 2500);
    const second = submitBid(state, 'p_b', opening, 2501);

    expect(first.ok).toBe(true);
    expect(first.bid.seq).toBe(1);
    expect(first.bid.teamCode).toBe('CSK');

    expect(second.ok).toBe(false);
    expect(second.code).toBe('OUTBID_FIRST_IN_QUEUE');
    expect(second.deltaMs).toBe(1);
    expect(second.message).toContain('1 ms earlier');
    expect(second.minNextBid).toBe(opening + 20 * INR_LAKH);

    // SRH bids the next valid increment -> gets seq #2
    const third = submitBid(state, 'p_b', opening + 20 * INR_LAKH, 2600);
    expect(third.ok).toBe(true);
    expect(third.bid.seq).toBe(2);
    expect(state.currentLot.highestTeamId).toBe('srh');
  });

  it('supports admin undo bid, force sold, and exact purse deduction', () => {
    const state = setupLiveRoom();
    submitBid(state, 'p_admin', 2 * INR_CRORE, 2100);
    submitBid(state, 'p_b', 3 * INR_CRORE, 2200);

    // Non-admin cannot undo or force sold
    expect(undoLastBid(state, 'p_b', 2300).code).toBe('ADMIN_ONLY');
    expect(finalizeCurrentLot(state, { actorId: 'p_b', requireAdmin: true }).code).toBe('ADMIN_ONLY');

    // Admin undoes SRH's 3 Cr bid -> CSK holds 2 Cr again
    expect(undoLastBid(state, 'p_admin', 2300).ok).toBe(true);
    expect(state.currentLot.highestTeamId).toBe('csk');
    expect(state.currentLot.currentBid).toBe(2 * INR_CRORE);

    // Admin forces sold
    const sold = finalizeCurrentLot(state, { actorId: 'p_admin', requireAdmin: true, nowMs: 2400 });
    expect(sold.ok).toBe(true);
    expect(sold.result.type).toBe('sold');
    expect(sold.result.teamCode).toBe('CSK');

    const csk = state.teams.find((t) => t.id === 'csk');
    expect(csk.spentAmount).toBe(2 * INR_CRORE);
    expect(csk.initialPurse - csk.spentAmount).toBe(98 * INR_CRORE);
    expect(csk.squad).toHaveLength(1);
  });

  it('supports admin pass player, pass entire set, and re-auction unsold/passed', () => {
    const state = setupLiveRoom();

    // Pass single player
    expect(passCurrentPlayer(state, 'p_b', 2100).code).toBe('ADMIN_ONLY');
    const p1 = passCurrentPlayer(state, 'p_admin', 2100);
    expect(p1.ok).toBe(true);
    expect(p1.result.type).toBe('passed');
    expect(state.currentLot).toBeNull();

    // Next player opens another Marquee player
    expect(nextPlayer(state, 'p_admin', 2200).ok).toBe(true);

    // Pass entire Marquee set -> skips all remaining marquee players & moves to Batters Set 1!
    const ps = passSet(state, 'p_admin', 'marquee', 2300);
    expect(ps.ok).toBe(true);
    expect(ps.passedCount).toBeGreaterThanOrEqual(5);
    expect(ps.nextSetId).toBe(state.sets[1].id);
    expect(state.sets.slice(0, 6).map((s) => s.id)).toEqual([
      'marquee',
      'batters_1',
      'pace_bowlers_1',
      'all_rounders_1',
      'spin_bowlers_1',
      'wicketkeepers_1',
    ]);

    // Re-auction brings passed players back into upcoming
    const re = reauctionUnsold(state, 'p_admin', 2400);
    expect(re.ok).toBe(true);
    expect(re.round).toBe(2);
    expect(re.count).toBeGreaterThanOrEqual(6);
  });

  it('pauses/resumes preserving remaining timer and broadcasts user chat', () => {
    const state = setupLiveRoom();
    const initialDeadline = state.currentLot.deadlineAtMs;
    expect(pauseAuction(state, 'p_admin', initialDeadline - 7000).ok).toBe(true);
    expect(state.status).toBe('paused');
    expect(state.currentLot.pausedRemainingMs).toBe(7000);

    expect(resumeAuction(state, 'p_admin', 50000).ok).toBe(true);
    expect(state.status).toBe('live');
    expect(state.currentLot.deadlineAtMs).toBe(57000);

    const chatRes = addUserChat(state, 'p_b', 'Nice bid CSK!', 50500);
    expect(chatRes.ok).toBe(true);
    expect(chatRes.message.teamCode).toBe('SRH');
  });

  it('requires at least 2 teams to start and lets admin configure 15/20 squad, overseas, and subs', () => {
    const state = createInitialRoomState({
      code: 'MIN2GO',
      name: 'Rule Test',
      adminId: 'p_admin',
      adminName: 'Arjun',
      nowMs: 1000,
    });
    claimTeam(state, 'p_admin', 'csk');

    // Only 1 team claimed -> must block start!
    expect(startAuction(state, 'p_admin', 1100).code).toBe('MIN_TEAMS_REQUIRED');

    // Admin updates rules to 20 squad, 4 overseas max, 3 subs
    expect(
      updateRoomRules(state, 'p_admin', {
        maxSquadSize: 20,
        maxOverseasInSquad: 4,
        maxSubstitutes: 3,
      }).ok
    ).toBe(true);
    expect(state.config.maxSquadSize).toBe(20);
    expect(state.config.maxOverseasInSquad).toBe(4);
    expect(state.config.maxSubstitutes).toBe(3);

    // Second team joins -> now auction can start
    upsertParticipant(state, { id: 'p_2', name: 'Karthik' }, 1200);
    claimTeam(state, 'p_2', 'mi');
    expect(startAuction(state, 'p_admin', 1300).ok).toBe(true);

    // Rules locked once live
    expect(updateRoomRules(state, 'p_admin', { maxSquadSize: 15 }).code).toBe('RULES_LOCKED');

    // Reaction works cleanly
    const rx = createReaction(state, 'p_2', '🔥', 1400);
    expect(rx.ok).toBe(true);
    expect(rx.reaction.teamCode).toBe('MI');
    expect(createReaction(state, 'p_2', 'invalid', 1401).ok).toBe(false);
  });

  it('blocks bidding on overseas players when team hits overseas squad cap', () => {
    const state = setupLiveRoom();
    state.config.maxOverseasInSquad = 2;

    const csk = state.teams.find((t) => t.id === 'csk');
    csk.squad.push(
      { id: 'os1', name: 'OS 1', overseas: true, price: 2 * INR_CRORE },
      { id: 'os2', name: 'OS 2', overseas: true, price: 2 * INR_CRORE }
    );

    const overseasPlayer = state.players.find((p) => p.overseas && p.status !== 'sold');
    // Cannot interrupt an active live lot!
    expect(nominatePlayer(state, 'p_admin', overseasPlayer.id, 3000).code).toBe('LOT_ACTIVE');

    // Pass current lot first, then nominating the overseas player succeeds
    passCurrentPlayer(state, 'p_admin', 3010);
    expect(nominatePlayer(state, 'p_admin', overseasPlayer.id, 3020).ok).toBe(true);

    const blocked = submitBid(state, 'p_admin', overseasPlayer.basePrice, 3100);
    expect(blocked.ok).toBe(false);
    expect(blocked.code).toBe('OVERSEAS_LIMIT_REACHED');
  });

  it('tracks Indian/Overseas/role needs and smartly auto-fills openers/middle-order from unsold pool', () => {
    const state = setupLiveRoom();
    state.config.minSquadSize = 6;
    state.config.minDomesticInXi = 4;

    // Pass marquee, batters, wicketkeepers & pace sets so plenty of unsold/passed openers, keepers & bowlers exist
    const setsToPass = state.sets.filter((s) =>
      s.id === 'marquee' ||
      s.id.startsWith('batters') ||
      s.id.startsWith('wicketkeepers') ||
      s.id.startsWith('pace_bowlers')
    );
    setsToPass.slice(0, 6).forEach((s, i) => passSet(state, 'p_admin', s.id, 2500 + i * 100));
    passSet(state, 'p_admin', state.sets.find((s) => s.id.startsWith('wicketkeepers')).id, 3200);
    passSet(state, 'p_admin', state.sets.find((s) => s.id.startsWith('pace_bowlers')).id, 3300);

    const csk = state.teams.find((t) => t.id === 'csk');
    const beforeNeeds = getTeamNeeds(csk, state.config);
    expect(beforeNeeds.totalNeeded).toBe(6);
    expect(beforeNeeds.indianNeeded).toBe(4);
    expect(beforeNeeds.openerCount).toBe(0);
    expect(beforeNeeds.wkCount).toBe(0);

    // Run smart auto-fill
    const fill = autoAssignMissingPlayers(state, 'p_admin', 3000);
    expect(fill.ok).toBe(true);
    expect(fill.assignedCount).toBe(18); // 3 teams * 6 players each

    const afterNeeds = getTeamNeeds(csk, state.config);
    expect(afterNeeds.totalNeeded).toBe(0);
    expect(afterNeeds.indianNeeded).toBe(0);
    expect(afterNeeds.wkCount).toBeGreaterThanOrEqual(1);
    expect(afterNeeds.openerCount).toBeGreaterThanOrEqual(1);
    expect(csk.spentAmount).toBe(csk.squad.reduce((sum, p) => sum + p.price, 0));
    expect(csk.squad.every((p) => p.autoAssigned)).toBe(true);
    expect(csk.squad[0].stats).toBeTruthy();
  });

  it('schedules and executes auto-advance to the next player after SOLD', () => {
    const state = setupLiveRoom();
    const firstPlayerId = state.currentLot.playerId;

    submitBid(state, 'p_admin', 2 * INR_CRORE, 2100);
    const sold = finalizeCurrentLot(state, { actorId: 'p_admin', requireAdmin: true, nowMs: 2500 });
    expect(sold.ok).toBe(true);
    expect(state.nextPlayerAtMs).toBe(2500 + 3000);
    expect(state.currentLot).toBeNull();

    // Purchased squad record preserves real stats for Participating Teams view
    const csk = state.teams.find((t) => t.id === 'csk');
    expect(csk.squad[0].stats).toBeTruthy();

    // Auto-advance alarm opens the next player automatically (no admin click needed!)
    const adv = autoAdvanceNextPlayer(state, 6400);
    expect(adv.ok).toBe(true);
    expect(state.currentLot).not.toBeNull();
    expect(state.currentLot.playerId).not.toBe(firstPlayerId);
    expect(state.nextPlayerAtMs).toBeNull();
  });

  it('requires >= 7 interested unsold players & all teams Ready, then re-auctions ONLY selected players', () => {
    const state = setupLiveRoom();
    passSet(state, 'p_admin', 'marquee', 2000);
    passSet(state, 'p_admin', state.sets[1].id, 2100);

    const openRes = openUnsoldInterestRound(state, 'p_admin', 2200);
    expect(openRes.ok).toBe(true);
    expect(state.status).toBe('unsold_ready');
    expect(state.unsoldRound.minInterest).toBe(7);

    const eligible = state.players.filter((p) => p.status === 'unsold' || p.status === 'passed');
    expect(eligible.length).toBeGreaterThanOrEqual(15);

    const teamASelection = eligible.slice(0, 7).map((p) => p.id);
    const teamBSelection = eligible.slice(3, 10).map((p) => p.id); // union = 10 players!

    // Rejects Ready with fewer than 7 players
    setUnsoldInterest(state, 'p_admin', teamASelection.slice(0, 4), 2300);
    expect(setUnsoldReady(state, 'p_admin', true, 2310).code).toBe('MIN_INTEREST_REQUIRED');

    // Valid selections for all 3 participating teams (p_admin, p_b, p_c)
    setUnsoldInterest(state, 'p_admin', teamASelection, 2320);
    expect(setUnsoldReady(state, 'p_admin', true, 2330).autoStarted).toBe(false);

    setUnsoldInterest(state, 'p_b', teamBSelection, 2340);
    expect(setUnsoldReady(state, 'p_b', true, 2350).autoStarted).toBe(false);

    setUnsoldInterest(state, 'p_c', teamASelection, 2360);
    const finalReady = setUnsoldReady(state, 'p_c', true, 2370);
    expect(finalReady.ok).toBe(true);
    expect(finalReady.autoStarted).toBe(true);
    expect(finalReady.includedCount).toBe(10); // ONLY union of selected players!
    expect(state.status).toBe('live');
    expect(state.round).toBe(2);
    expect(state.currentLot).not.toBeNull();
  });

  it('builds Playing XI + 4 Subs, auto-completes on all submissions, and ranks teams with prompt', () => {
    const state = setupLiveRoom();
    state.config.minSquadSize = 15;
    state.config.maxSquadSize = 15;
    state.config.minDomesticInXi = 7;
    state.config.maxOverseasInXi = 4;
    state.config.maxSubstitutes = 4;

    // Pass several sets so plenty of unsold players exist for auto-fill
    state.sets.slice(0, 10).forEach((s, i) => passSet(state, 'p_admin', s.id, 2000 + i * 50));

    expect(enterLineupPhase(state, 'p_admin', 3000).ok).toBe(true);
    expect(state.status).toBe('lineup');

    const participants = ['p_admin', 'p_b', 'p_c'];
    const pickValidLineup = (team) => {
      const playersById = Object.fromEntries(state.players.map((p) => [p.id, p]));
      const owned = team.squad.map((p) => playersById[p.id]).filter(Boolean);
      const xi = [];
      let os = 0;
      const wk =
        owned.find((p) => p.role === 'wicketkeeper' && !p.overseas) ||
        owned.find((p) => p.role === 'wicketkeeper');
      if (wk) {
        xi.push(wk.id);
        if (wk.overseas) os += 1;
      }
      for (const p of owned) {
        if (xi.length >= 11) break;
        if (xi.includes(p.id)) continue;
        if (p.overseas && os >= 4) continue;
        xi.push(p.id);
        if (p.overseas) os += 1;
      }
      const subs = owned.filter((p) => !xi.includes(p.id)).slice(0, 4).map((p) => p.id);
      return {
        playingXiIds: xi,
        substituteIds: subs,
        captainPlayerId: xi[0],
        viceCaptainPlayerId: xi[1],
        submit: true,
      };
    };

    // Rejects invalid lineup (< 11 players)
    expect(
      saveTeamLineup(state, 'p_admin', { playingXiIds: [], submit: true }, 3100).code
    ).toBe('INVALID_LINEUP');

    // Submit all 3 teams -> auto-completes and computes rankings!
    for (let i = 0; i < participants.length; i++) {
      const pid = participants[i];
      const pObj = state.participants.find((x) => x.id === pid);
      const team = state.teams.find((t) => t.id === pObj.teamId);
      const res = saveTeamLineup(state, pid, pickValidLineup(team), 3200 + i * 10);
      expect(res.ok).toBe(true);
    }

    expect(state.status).toBe('completed');
    expect(state.rankings.length).toBe(3);
    expect(state.rankings[0].rank).toBe(1);
    expect(state.rankings[0].overallScore).toBeGreaterThanOrEqual(state.rankings[1].overallScore);
    expect(state.rankings[0].scores.batting).toBeGreaterThan(0);
    expect(state.rankings[0].scores.bowling).toBeGreaterThan(0);
    expect(state.rankings[0].scores.subs).toBeGreaterThan(0);
    expect(state.rankings[0].strengths.length).toBeGreaterThan(0);
    expect(state.rankings[0].improvements.length).toBeGreaterThan(0);

    const prompt = buildRankingPrompt(state.rankings, state);
    expect(prompt).toContain('Playing XI:');
    expect(prompt).toContain('Substitutes:');
    expect(prompt).toContain('#1');
  });

  it('auto-fills teams to minSquadSize matching needs even when auction ends early with mostly upcoming players', () => {
    const state = setupLiveRoom();
    state.config.minSquadSize = 15;
    state.config.maxSquadSize = 15;
    state.config.minDomesticInXi = 7;

    // Only 1 team buys 1 player, then Admin clicks End Auction immediately!
    submitBid(state, 'p_admin', 2 * INR_CRORE, 2100);
    finalizeCurrentLot(state, { actorId: 'p_admin', requireAdmin: true, nowMs: 2200 });
    state.currentLot = null;

    // Almost all players are still 'upcoming', zero unsold/passed!
    expect(state.players.filter((p) => p.status === 'unsold' || p.status === 'passed').length).toBe(0);

    const fill = autoAssignMissingPlayers(state, 'p_admin', 2300, { includeUpcoming: true });
    expect(fill.ok).toBe(true);
    expect(fill.assignedCount).toBe(44); // (14 + 15 + 15) players across 3 teams!

    for (const tid of ['csk', 'srh', 'mi']) {
      const team = state.teams.find((t) => t.id === tid);
      const needs = getTeamNeeds(team, state.config);
      expect(team.squad.length).toBe(15);
      expect(needs.totalNeeded).toBe(0);
      expect(needs.indianNeeded).toBe(0);
      expect(needs.wkCount).toBeGreaterThanOrEqual(1);
      expect(needs.openerCount).toBeGreaterThanOrEqual(1);
      expect(needs.paceCount).toBeGreaterThanOrEqual(2);
      expect(needs.spinCount).toBeGreaterThanOrEqual(1);
    }
    // Also verify enterLineupPhase fills to 11 + 4 subs = 15 even when minSquadSize = 11!
    const state2 = setupLiveRoom();
    state2.config.minSquadSize = 11;
    state2.config.maxSquadSize = 15;
    state2.config.maxSubstitutes = 4;
    state2.currentLot = null;
    expect(enterLineupPhase(state2, 'p_admin', 3000).ok).toBe(true);
    for (const tid of ['csk', 'srh', 'mi']) {
      expect(state2.teams.find((t) => t.id === tid).squad.length).toBe(15);
    }
  });

  it('hydrateRoomPool upgrades old room snapshots to 479 players, 22 sets, styles, and photos safely', () => {
    const state = setupLiveRoom();
    const firstSoldId = state.currentLot.playerId;
    submitBid(state, 'p_admin', 2 * INR_CRORE, 2100);
    finalizeCurrentLot(state, { actorId: 'p_admin', requireAdmin: true, nowMs: 2500 });

    // Simulate an old room snapshot (only 120 players, old unsplit set, missing photo & style)
    state.players = state.players.slice(0, 120);
    const ashwinOrFirst = state.players.find((p) => p.id === 'pl_r_ashwin') || state.players[10];
    ashwinOrFirst.photo = null;
    ashwinOrFirst.bowlingStyle = 'Spin';
    state.sets = [{ id: 'marquee', name: 'Marquee Set', shortName: 'Marquee', passed: false }];

    const changed = hydrateRoomPool(state);
    expect(changed).toBe(true);
    expect(state.players.length).toBe(479);
    expect(state.sets.length).toBe(22);

    // Existing sold purchase is completely preserved!
    expect(state.players.find((p) => p.id === firstSoldId).status).toBe('sold');

    // Hydrated photos & exact bowling style restored
    const ashwinAfter = state.players.find((p) => p.id === 'pl_r_ashwin');
    expect(ashwinAfter.photo).toBe('/images/players/pl_r_ashwin.jpg');
    expect(ashwinAfter.bowlingStyle).toBe('Off-break');
  });

  it('buildBalancedT20Lineup creates authentic T20 batting order & balanced 4 subs, and Gemini ranker falls back cleanly', async () => {
    const state = setupLiveRoom();
    state.config.minSquadSize = 15;
    state.config.maxSquadSize = 15;
    state.currentLot = null;
    enterLineupPhase(state, 'p_admin', 3000);

    const csk = state.teams.find((t) => t.id === 'csk');
    const fullSquad = csk.squad.map((p) => state.players.find((rp) => rp.id === p.id));
    const built = buildBalancedT20Lineup(fullSquad, state.config);

    expect(built.xi.length).toBe(11);
    expect(built.subs.length).toBe(4);
    expect(built.xi.filter((p) => p.overseas).length).toBeLessThanOrEqual(4);
    // Openers sit ahead of bowlers in authentic T20 batting order!
    expect(['opener', 'middle']).toContain(getBattingPositionTag(built.xi[0]));
    expect(['pace_bowler', 'spin_bowler', 'all_rounder']).toContain(built.xi[10].role);

    // Without GEMINI_API_KEY, Gemini ranker falls back seamlessly to stats engine
    const fallbackRes = await rankTeamsWithGemini(state, {});
    expect(fallbackRes.rankingMeta.source).toBe('stats-engine');
    expect(fallbackRes.rankings.length).toBe(3);
    expect(fallbackRes.rankings[0].rank).toBe(1);
  });

  it('renames participants, auto-pauses when a team goes offline, and triggers 5-4-3-2-1-GO when all are Ready', () => {
    const state = setupLiveRoom();
    expect(renameParticipant(state, 'p_admin', 'Captain Sairam', 2050).ok).toBe(true);
    expect(state.teams.find((t) => t.id === 'csk').ownerName).toBe('Captain Sairam');

    const initialDeadline = state.currentLot.deadlineAtMs;
    setParticipantOnline(state, 'p_b', false);
    const paused = pauseForDisconnect(state, 'p_b', initialDeadline - 6000);
    expect(paused.ok).toBe(true);
    expect(state.status).toBe('paused');
    expect(state.pauseReason).toBe('offline');
    expect(state.currentLot.pausedRemainingMs).toBe(6000);

    // Ready click before offline player reconnects must NOT start countdown yet
    setResumeReady(state, 'p_admin', true, 5000);
    expect(setResumeReady(state, 'p_c', true, 5100).countdownStarted).toBe(false);

    // Player reconnects & clicks Ready -> automatically launches 5-4-3-2-1-GO countdown!
    setParticipantOnline(state, 'p_b', true);
    const cd = setResumeReady(state, 'p_b', true, 5200);
    expect(cd.countdownStarted).toBe(true);
    expect(state.status).toBe('countdown');
    expect(state.countdownEndsAtMs).toBe(5200 + 5500);

    // Countdown alarm fires -> resumes live bidding with exact preserved timer!
    expect(finishResumeCountdown(state, 10700).ok).toBe(true);
    expect(state.status).toBe('live');
    expect(state.currentLot.deadlineAtMs).toBe(16700);
  });
});
