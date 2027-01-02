import {
  DEFAULT_AUCTION_CONFIG,
  INR_CRORE,
  INR_LAKH,
  IPL_TEAMS,
  PLAYER_SETS,
  T20_PLAYER_POOL,
  formatInr,
  getBattingPositionTag,
  getTeamNeeds,
  rankTeams,
  validateLineup,
} from '@cricket-auction/shared';

const MAX_CHAT_HISTORY = 100;
const MAX_LOT_BIDS = 40;

export function createInitialRoomState({
  code,
  name,
  adminId,
  adminName,
  config = {},
  nowMs = Date.now(),
}) {
  const maxSquadSize = config.maxSquadSize === 20 ? 20 : 15;
  const rawMin = Number(config.minSquadSize);
  const minSquadSize = Number.isFinite(rawMin)
    ? Math.min(maxSquadSize, Math.max(5, Math.trunc(rawMin)))
    : Math.min(maxSquadSize, 11);
  const maxOverseasInSquad =
    typeof config.maxOverseasInSquad === 'number'
      ? Math.min(10, Math.max(2, config.maxOverseasInSquad))
      : maxSquadSize === 20
      ? 8
      : 6;
  const maxSubstitutes =
    typeof config.maxSubstitutes === 'number'
      ? Math.min(4, Math.max(0, config.maxSubstitutes))
      : 4;

  const mergedConfig = {
    startingPurse: config.startingPurse ?? 100 * INR_CRORE,
    minSquadSize,
    maxSquadSize,
    maxOverseasInSquad,
    maxOverseasInXi: config.maxOverseasInXi ?? 4,
    minDomesticInXi: config.minDomesticInXi ?? 7,
    maxSubstitutes,
    bidIncrement: config.bidIncrement ?? 20 * INR_LAKH,
    bidTimerSeconds: config.bidTimerSeconds ?? 20,
    reserveMinSquadBudget: config.reserveMinSquadBudget ?? false,
  };

  return {
    code: code.toUpperCase(),
    name: name || 'T20 Mega Auction',
    format: 'T20',
    status: 'lobby', // 'lobby' | 'live' | 'paused' | 'unsold_ready' | 'lineup' | 'completed'
    adminId,
    config: mergedConfig,
    round: 1,
    createdAtMs: nowMs,
    // All 11 selectable IPL-style franchises
    teams: IPL_TEAMS.map((t) => ({
      ...t,
      ownerId: null,
      ownerName: null,
      initialPurse: mergedConfig.startingPurse,
      spentAmount: 0,
      squad: [],
      lineup: null,
    })),
    participants: [
      {
        id: adminId,
        name: adminName || 'Admin',
        teamId: null,
        online: true,
        joinedAtMs: nowMs,
      },
    ],
    sets: PLAYER_SETS.map((s) => ({ ...s, passed: false })),
    players: T20_PLAYER_POOL.map((p, idx) => ({
      ...p,
      order: idx + 1,
      status: 'upcoming', // 'upcoming' | 'live' | 'sold' | 'unsold' | 'passed'
      soldToTeamId: null,
      soldPrice: null,
    })),
    currentSetId: PLAYER_SETS[0].id,
    currentLot: null,
    // Strict FIFO monotonic sequence counter for bid priority fairness
    bidSeqCounter: 0,
    nextPlayerAtMs: null, // auto-opens next player after celebration delay
    countdownEndsAtMs: null, // 5-4-3-2-1-GO! resume countdown target timestamp
    pauseReason: null, // 'manual' | 'offline' | null
    resumeReadyIds: [], // participant IDs ready to resume after pause
    lastResult: null, // { type: 'sold'|'unsold'|'passed'|'set_passed', ... }
    unsoldRound: {
      active: false,
      minInterest: 7,
      selections: {}, // teamId -> { playerIds: [], ready: false, readyAtMs: null }
    },
    rankings: null,
    chat: [
      {
        id: `sys_${nowMs}`,
        type: 'system',
        text: `Room ${code.toUpperCase()} created by ${adminName || 'Admin'}. Pick your franchise team to begin!`,
        atMs: nowMs,
      },
    ],
  };
}

function addSystemChat(state, text, nowMs = Date.now()) {
  state.chat.push({
    id: `sys_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    type: 'system',
    text,
    atMs: nowMs,
  });
  if (state.chat.length > MAX_CHAT_HISTORY) {
    state.chat = state.chat.slice(-MAX_CHAT_HISTORY);
  }
}

export function addUserChat(state, participantId, text, nowMs = Date.now()) {
  const clean = String(text || '').trim().slice(0, 320);
  if (!clean) return { ok: false, error: 'Message cannot be empty.' };

  const participant = state.participants.find((p) => p.id === participantId);
  if (!participant) return { ok: false, error: 'Not a room participant.' };

  const team = state.teams.find((t) => t.id === participant.teamId);
  const msg = {
    id: `msg_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    type: 'user',
    senderId: participant.id,
    senderName: participant.name,
    teamCode: team?.code || null,
    teamColor: team?.color || null,
    text: clean,
    atMs: nowMs,
  };
  state.chat.push(msg);
  if (state.chat.length > MAX_CHAT_HISTORY) {
    state.chat = state.chat.slice(-MAX_CHAT_HISTORY);
  }
  return { ok: true, message: msg };
}

export function upsertParticipant(state, { id, name }, nowMs = Date.now()) {
  const cleanName = String(name || 'Player').trim().slice(0, 30) || 'Player';
  let p = state.participants.find((x) => x.id === id);
  if (p) {
    p.name = cleanName;
    p.online = true;
    const team = state.teams.find((t) => t.ownerId === id);
    if (team) team.ownerName = cleanName;
    return { participant: p, isNew: false };
  }

  p = {
    id,
    name: cleanName,
    teamId: null,
    online: true,
    joinedAtMs: nowMs,
  };
  state.participants.push(p);
  addSystemChat(state, `${cleanName} joined the room.`, nowMs);
  return { participant: p, isNew: true };
}

export function setParticipantOnline(state, id, online) {
  const p = state.participants.find((x) => x.id === id);
  if (p) p.online = online;
}

export function renameParticipant(state, participantId, newName, nowMs = Date.now()) {
  const cleanName = String(newName || '').trim().slice(0, 30);
  if (!cleanName || cleanName.length < 2) {
    return { ok: false, code: 'INVALID_NAME', message: 'Name must be at least 2 characters.' };
  }
  const p = state.participants.find((x) => x.id === participantId);
  if (!p) return { ok: false, code: 'NOT_FOUND', message: 'Participant not found.' };
  const oldName = p.name;
  if (oldName === cleanName) return { ok: true, name: cleanName };

  p.name = cleanName;
  const team = state.teams.find((t) => t.ownerId === participantId);
  if (team) team.ownerName = cleanName;
  if (state.currentLot?.highestBidderId === participantId) {
    state.currentLot.highestBidderName = cleanName;
  }
  addSystemChat(state, `✏️ ${oldName} changed their name to ${cleanName}.`, nowMs);
  return { ok: true, name: cleanName };
}

export function claimTeam(state, participantId, teamId, nowMs = Date.now()) {
  const participant = state.participants.find((p) => p.id === participantId);
  if (!participant) return { ok: false, code: 'NOT_FOUND', message: 'Participant not found.' };

  const targetTeam = state.teams.find((t) => t.id === teamId);
  if (!targetTeam) return { ok: false, code: 'INVALID_TEAM', message: 'Invalid team selected.' };

  if (targetTeam.ownerId && targetTeam.ownerId !== participantId) {
    return {
      ok: false,
      code: 'TEAM_TAKEN',
      message: `${targetTeam.name} is already taken by ${targetTeam.ownerName}.`,
    };
  }

  // Release previously owned team (only allowed in lobby or if no players bought yet)
  const prevTeam = state.teams.find((t) => t.ownerId === participantId);
  if (prevTeam && prevTeam.id !== targetTeam.id) {
    if (state.status !== 'lobby' && prevTeam.squad.length > 0) {
      return {
        ok: false,
        code: 'CANNOT_SWITCH_LIVE',
        message: 'Cannot switch teams after acquiring players.',
      };
    }
    prevTeam.ownerId = null;
    prevTeam.ownerName = null;
  }

  targetTeam.ownerId = participantId;
  targetTeam.ownerName = participant.name;
  participant.teamId = targetTeam.id;

  addSystemChat(state, `${participant.name} claimed ${targetTeam.code} (${targetTeam.shortName}).`, nowMs);
  return { ok: true, team: targetTeam };
}

function assertAdmin(state, participantId) {
  if (participantId !== state.adminId) {
    return { ok: false, code: 'ADMIN_ONLY', message: 'Only the room admin can perform this action.' };
  }
  return null;
}

function openLotForPlayer(state, player, nowMs = Date.now()) {
  // Close any previously live player safely
  for (const pl of state.players) {
    if (pl.status === 'live') pl.status = 'upcoming';
  }

  player.status = 'live';
  state.currentSetId = player.setId;
  state.status = 'live';
  state.lastResult = null;
  state.nextPlayerAtMs = null;

  const deadlineAtMs = nowMs + state.config.bidTimerSeconds * 1000;
  state.currentLot = {
    lotId: `lot_${player.id}_r${state.round}_${nowMs}`,
    playerId: player.id,
    setId: player.setId,
    basePrice: player.basePrice,
    currentBid: null,
    highestTeamId: null,
    highestBidderId: null,
    highestBidderName: null,
    highestBidSeq: null,
    highestBidAtMs: null,
    highestClientClickMs: null,
    deadlineAtMs,
    pausedRemainingMs: null,
    bids: [], // strictly ordered FIFO (newest first for display, bidSeq ascending in logic)
  };

  addSystemChat(
    state,
    `🏏 On the block: ${player.name} (Base ${formatInr(player.basePrice)})`,
    nowMs
  );
  return { ok: true, lot: state.currentLot, player };
}

function findNextUpcomingPlayer(state, startSetId = null) {
  const setOrder = state.sets.map((s) => s.id);
  const startIdx = startSetId ? Math.max(0, setOrder.indexOf(startSetId)) : 0;

  // Search from current set onwards first — pick RANDOMLY from remaining upcoming players in that set
  for (let i = startIdx; i < setOrder.length; i++) {
    const sid = setOrder[i];
    const candidates = state.players.filter((p) => p.setId === sid && p.status === 'upcoming');
    if (candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
  }
  // Wrap around if needed — pick randomly from all remaining upcoming players
  const remaining = state.players.filter((p) => p.status === 'upcoming');
  if (remaining.length === 0) return null;
  return remaining[Math.floor(Math.random() * remaining.length)];
}

export function updateRoomRules(state, actorId, updates = {}, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  if (state.status !== 'lobby') {
    return {
      ok: false,
      code: 'RULES_LOCKED',
      message: 'Rules are locked once the auction has started.',
    };
  }

  if (updates.maxSquadSize === 15 || updates.maxSquadSize === 20) {
    state.config.maxSquadSize = updates.maxSquadSize;
    if (state.config.minSquadSize > state.config.maxSquadSize) {
      state.config.minSquadSize = state.config.maxSquadSize;
    }
  }
  if (typeof updates.minSquadSize === 'number') {
    state.config.minSquadSize = Math.min(
      state.config.maxSquadSize,
      Math.max(5, Math.trunc(updates.minSquadSize))
    );
  }
  if (typeof updates.maxOverseasInSquad === 'number') {
    state.config.maxOverseasInSquad = Math.min(10, Math.max(2, Math.trunc(updates.maxOverseasInSquad)));
  }
  if (typeof updates.maxOverseasInXi === 'number') {
    state.config.maxOverseasInXi = Math.min(6, Math.max(2, Math.trunc(updates.maxOverseasInXi)));
    state.config.minDomesticInXi = 11 - state.config.maxOverseasInXi;
  }
  if (typeof updates.maxSubstitutes === 'number') {
    state.config.maxSubstitutes = Math.min(4, Math.max(0, Math.trunc(updates.maxSubstitutes)));
  }
  if (typeof updates.startingPurse === 'number' && updates.startingPurse >= 20 * INR_CRORE && updates.startingPurse <= 200 * INR_CRORE) {
    state.config.startingPurse = Math.trunc(updates.startingPurse);
    for (const t of state.teams) {
      if (t.spentAmount === 0) t.initialPurse = state.config.startingPurse;
    }
  }
  if (typeof updates.bidTimerSeconds === 'number') {
    state.config.bidTimerSeconds = Math.min(60, Math.max(8, Math.trunc(updates.bidTimerSeconds)));
  }
  if (typeof updates.bidIncrement === 'number' && updates.bidIncrement >= 5 * INR_LAKH && updates.bidIncrement <= 100 * INR_LAKH) {
    state.config.bidIncrement = Math.trunc(updates.bidIncrement);
  }

  addSystemChat(
    state,
    `⚙ Admin updated T20 rules: Squad ${state.config.minSquadSize}–${state.config.maxSquadSize} players, Max ${state.config.maxOverseasInSquad} OS in squad (${state.config.maxOverseasInXi} in XI), ${state.config.maxSubstitutes} subs.`,
    nowMs
  );
  return { ok: true, config: state.config };
}

export function startAuction(state, actorId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  if (state.status !== 'lobby') {
    return { ok: false, code: 'ALREADY_STARTED', message: 'Auction has already started.' };
  }

  const claimedTeams = state.teams.filter((t) => Boolean(t.ownerId));
  if (claimedTeams.length < 2) {
    return {
      ok: false,
      code: 'MIN_TEAMS_REQUIRED',
      message: `At least 2 teams must join before starting (currently ${claimedTeams.length}/10).`,
    };
  }
  if (claimedTeams.length > 10) {
    return {
      ok: false,
      code: 'MAX_TEAMS_EXCEEDED',
      message: 'Maximum 10 teams allowed in a room.',
    };
  }

  const next = findNextUpcomingPlayer(state, state.sets[0].id);
  if (!next) {
    return { ok: false, code: 'NO_PLAYERS', message: 'No upcoming players left.' };
  }

  addSystemChat(
    state,
    `🔥 T20 Mega Auction is LIVE with ${claimedTeams.length} teams! (Squad max ${state.config.maxSquadSize}, Max ${state.config.maxOverseasInSquad} OS, ${state.config.maxSubstitutes} subs)`,
    nowMs
  );
  return openLotForPlayer(state, next, nowMs);
}

export function nominatePlayer(state, actorId, playerId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  if (state.currentLot) {
    return {
      ok: false,
      code: 'LOT_ACTIVE',
      message: 'Finish, sell, or pass the active player before nominating another.',
    };
  }

  const target = state.players.find((p) => p.id === playerId);
  if (!target) {
    return { ok: false, code: 'PLAYER_NOT_FOUND', message: 'Player not found.' };
  }
  if (target.status === 'sold') {
    return { ok: false, code: 'ALREADY_SOLD', message: `${target.name} is already sold.` };
  }

  return openLotForPlayer(state, target, nowMs);
}

export function nextPlayer(state, actorId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  if (state.currentLot) {
    return { ok: false, code: 'LOT_ACTIVE', message: 'Close, pass, or sell the active player first.' };
  }

  const next = findNextUpcomingPlayer(state, state.currentSetId);
  if (!next) {
    state.status = 'completed';
    addSystemChat(state, '🏁 All players complete! Auction is ready for final review.', nowMs);
    return { ok: true, completed: true };
  }

  return openLotForPlayer(state, next, nowMs);
}

/**
 * STRICT FIFO BID SUBMISSION
 * Executed inside the single-threaded Durable Object room:
 * the FIRST bidder processed for a given amount ALWAYS receives priority #1!
 */
export function submitBid(
  state,
  participantId,
  requestedAmount,
  nowMs = Date.now(),
  clientClickAtMs = null
) {
  if (state.status !== 'live' || !state.currentLot) {
    return { ok: false, code: 'LOT_NOT_OPEN', message: 'Bidding is not currently open.' };
  }

  const lot = state.currentLot;
  if (nowMs > lot.deadlineAtMs) {
    return { ok: false, code: 'DEADLINE_PASSED', message: 'Timer expired! Bidding is closed for this lot.' };
  }

  const participant = state.participants.find((p) => p.id === participantId);
  if (!participant) {
    return { ok: false, code: 'NOT_MEMBER', message: 'Join the room before bidding.' };
  }

  const team = state.teams.find((t) => t.id === participant.teamId);
  if (!team) {
    return { ok: false, code: 'NO_TEAM', message: 'Select an IPL team first to place a bid.' };
  }

  if (team.squad.length >= state.config.maxSquadSize) {
    return {
      ok: false,
      code: 'SQUAD_FULL',
      message: `${team.code} has reached the max squad size of ${state.config.maxSquadSize}.`,
    };
  }

  // Enforce T20 overseas player squad cap
  const activePlayer = state.players.find((p) => p.id === lot.playerId);
  if (activePlayer?.overseas) {
    const ownedOverseas = team.squad.filter((p) => p.overseas).length;
    const osCap = state.config.maxOverseasInSquad ?? 8;
    if (ownedOverseas >= osCap) {
      return {
        ok: false,
        code: 'OVERSEAS_LIMIT_REACHED',
        message: `${team.code} already has the maximum ${osCap} overseas players in the squad.`,
      };
    }
  }

  const minNextBid = lot.highestTeamId
    ? lot.currentBid + state.config.bidIncrement
    : lot.basePrice;

  const amount =
    typeof requestedAmount === 'number' && Number.isInteger(requestedAmount)
      ? requestedAmount
      : minNextBid;

  // Priority check: someone else already claimed this amount or higher first in the queue!
  if (lot.highestTeamId === team.id) {
    return {
      ok: false,
      code: 'ALREADY_HIGHEST',
      message: `Your team (${team.code}) already holds Priority #1 at ${formatInr(lot.currentBid)}.`,
    };
  }

  if (amount < minNextBid) {
    const leader = state.teams.find((t) => t.id === lot.highestTeamId);
    const prevMs = Number.isFinite(lot.highestBidAtMs) ? lot.highestBidAtMs : nowMs;
    const deltaMs = Math.max(1, Math.round(nowMs - prevMs));
    return {
      ok: false,
      code: 'OUTBID_FIRST_IN_QUEUE',
      message: leader
        ? `${leader.code} bid ${formatInr(lot.currentBid)} first (${deltaMs} ms earlier • #${lot.highestBidSeq})! Next valid bid is ${formatInr(minNextBid)}.`
        : `Minimum opening bid is ${formatInr(minNextBid)}.`,
      minNextBid,
      deltaMs,
    };
  }

  const remainingPurse = team.initialPurse - team.spentAmount;
  if (amount > remainingPurse) {
    return {
      ok: false,
      code: 'INSUFFICIENT_PURSE',
      message: `Insufficient purse (${formatInr(remainingPurse)} left).`,
    };
  }

  // Clamp clientClickAtMs within ±2500ms of server arrival to avoid skewed/spoofed clocks
  const safeClientClickMs =
    typeof clientClickAtMs === 'number' &&
    Number.isFinite(clientClickAtMs) &&
    Math.abs(nowMs - clientClickAtMs) <= 2500
      ? Math.round(clientClickAtMs)
      : nowMs;

  // Strictly increment FIFO sequence number & accept
  state.bidSeqCounter += 1;
  const seq = state.bidSeqCounter;
  const bidEntry = {
    seq,
    priority: lot.bids.length + 1,
    teamId: team.id,
    teamCode: team.code,
    teamName: team.shortName,
    teamColor: team.color,
    bidderId: participant.id,
    bidderName: participant.name,
    amount,
    atMs: nowMs,
    clientClickAtMs: safeClientClickMs,
  };

  lot.currentBid = amount;
  lot.highestTeamId = team.id;
  lot.highestBidderId = participant.id;
  lot.highestBidderName = participant.name;
  lot.highestBidSeq = seq;
  lot.highestBidAtMs = nowMs;
  lot.highestClientClickMs = safeClientClickMs;
  lot.deadlineAtMs = nowMs + state.config.bidTimerSeconds * 1000;
  lot.bids.unshift(bidEntry);
  if (lot.bids.length > MAX_LOT_BIDS) {
    lot.bids = lot.bids.slice(0, MAX_LOT_BIDS);
  }

  return { ok: true, bid: bidEntry, deadlineAtMs: lot.deadlineAtMs };
}

export function finalizeCurrentLot(
  state,
  { actorId = null, requireAdmin = false, nowMs = Date.now(), autoAdvanceMs = 3000 } = {}
) {
  if (requireAdmin) {
    const err = assertAdmin(state, actorId);
    if (err) return err;
  }

  if (!state.currentLot) {
    return { ok: false, code: 'NO_ACTIVE_LOT', message: 'No active player on the block.' };
  }

  const lot = state.currentLot;
  const player = state.players.find((p) => p.id === lot.playerId);

  if (lot.highestTeamId && lot.currentBid) {
    const team = state.teams.find((t) => t.id === lot.highestTeamId);
    if (team && player && player.status !== 'sold') {
      player.status = 'sold';
      player.soldToTeamId = team.id;
      player.soldPrice = lot.currentBid;

      team.spentAmount += lot.currentBid;
      team.squad.push({
        id: player.id,
        name: player.name,
        country: player.country,
        role: player.role,
        overseas: Boolean(player.overseas),
        price: lot.currentBid,
        bidSeq: lot.highestBidSeq,
        photo: player.photo || null,
        stats: player.stats || null,
      });

      state.lastResult = {
        type: 'sold',
        playerId: player.id,
        playerName: player.name,
        teamId: team.id,
        teamCode: team.code,
        teamName: team.name,
        teamColor: team.color,
        price: lot.currentBid,
        atMs: nowMs,
      };
      addSystemChat(
        state,
        `🔨 SOLD! ${player.name} → ${team.code} for ${formatInr(lot.currentBid)}!`,
        nowMs
      );
    }
  } else if (player) {
    player.status = 'unsold';
    state.lastResult = {
      type: 'unsold',
      playerId: player.id,
      playerName: player.name,
      atMs: nowMs,
    };
    addSystemChat(state, `❌ UNSOLD: ${player.name} received no bids.`, nowMs);
  }

  state.currentLot = null;
  const hasMore = Boolean(findNextUpcomingPlayer(state, state.currentSetId));
  state.nextPlayerAtMs = hasMore && state.status === 'live' ? nowMs + autoAdvanceMs : null;
  return { ok: true, result: state.lastResult };
}

/**
 * Admin: Pass / skip the current active player immediately (marks 'passed').
 */
export function passCurrentPlayer(state, actorId, nowMs = Date.now(), autoAdvanceMs = 2400) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  if (!state.currentLot) {
    return { ok: false, code: 'NO_ACTIVE_LOT', message: 'No active player to pass.' };
  }

  const player = state.players.find((p) => p.id === state.currentLot.playerId);
  if (player) {
    player.status = 'passed';
    state.lastResult = {
      type: 'passed',
      playerId: player.id,
      playerName: player.name,
      atMs: nowMs,
    };
    addSystemChat(state, `⏭ Admin passed ${player.name}.`, nowMs);
  }

  state.currentLot = null;
  const hasMore = Boolean(findNextUpcomingPlayer(state, state.currentSetId));
  state.nextPlayerAtMs = hasMore && state.status === 'live' ? nowMs + autoAdvanceMs : null;
  return { ok: true, result: state.lastResult };
}

/**
 * Admin: Pass an entire set of players and jump directly to the next set!
 */
export function passSet(state, actorId, setId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  const targetSetId = setId || state.currentSetId;
  const setInfo = state.sets.find((s) => s.id === targetSetId);
  if (!setInfo) {
    return { ok: false, code: 'INVALID_SET', message: 'Set not found.' };
  }

  let passedCount = 0;
  for (const p of state.players) {
    if (p.setId === targetSetId && (p.status === 'upcoming' || p.status === 'live')) {
      p.status = 'passed';
      passedCount += 1;
    }
  }
  setInfo.passed = true;

  if (state.currentLot && state.currentLot.setId === targetSetId) {
    state.currentLot = null;
  }

  const next = findNextUpcomingPlayer(state, targetSetId);
  state.lastResult = {
    type: 'set_passed',
    setId: targetSetId,
    setName: setInfo.name,
    passedCount,
    atMs: nowMs,
  };
  addSystemChat(
    state,
    `⏩ Admin passed ${setInfo.name} (${passedCount} player${passedCount === 1 ? '' : 's'} skipped).`,
    nowMs
  );

  if (next) {
    state.currentSetId = next.setId;
    state.nextPlayerAtMs = state.status === 'live' ? nowMs + 2400 : null;
  } else {
    state.nextPlayerAtMs = null;
  }
  return { ok: true, passedCount, nextSetId: next?.setId || null };
}

/**
 * Admin: Undo the top bid on the active lot (fixes accidental misclicks safely).
 */
export function undoLastBid(state, actorId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  if (!state.currentLot || state.currentLot.bids.length === 0) {
    return { ok: false, code: 'NO_BID_TO_UNDO', message: 'No bids to undo on this player.' };
  }

  const lot = state.currentLot;
  const removed = lot.bids.shift();
  const prev = lot.bids[0] || null;

  lot.currentBid = prev ? prev.amount : null;
  lot.highestTeamId = prev ? prev.teamId : null;
  lot.highestBidderId = prev ? prev.bidderId : null;
  lot.highestBidderName = prev ? prev.bidderName : null;
  lot.highestBidSeq = prev ? prev.seq : null;
  lot.deadlineAtMs = nowMs + state.config.bidTimerSeconds * 1000;

  addSystemChat(
    state,
    `↩ Admin undid ${removed.teamCode}'s bid of ${formatInr(removed.amount)}.`,
    nowMs
  );
  return { ok: true, removed };
}

export function pauseAuction(state, actorId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  if (state.status !== 'live' && state.status !== 'countdown') {
    return { ok: false, code: 'NOT_LIVE', message: 'Auction is not currently live.' };
  }

  state.status = 'paused';
  state.pauseReason = 'manual';
  state.resumeReadyIds = [];
  state.countdownEndsAtMs = null;
  state.nextPlayerAtMs = null;
  if (state.currentLot && !state.currentLot.pausedRemainingMs) {
    state.currentLot.pausedRemainingMs = Math.max(
      1000,
      state.currentLot.deadlineAtMs - nowMs
    );
  }
  addSystemChat(state, '⏸ Auction paused by admin.', nowMs);
  return { ok: true };
}

export function pauseForDisconnect(state, participantId, nowMs = Date.now()) {
  if (state.status !== 'live' && state.status !== 'countdown') return { ok: false };
  const participant = state.participants.find((p) => p.id === participantId);
  const ownedTeam = state.teams.find((t) => t.ownerId === participantId);
  // Pause bidding if any participating team owner drops offline!
  if (!participant || !ownedTeam) return { ok: false };

  state.status = 'paused';
  state.pauseReason = 'offline';
  state.resumeReadyIds = [];
  state.countdownEndsAtMs = null;
  state.nextPlayerAtMs = null;
  if (state.currentLot && !state.currentLot.pausedRemainingMs) {
    state.currentLot.pausedRemainingMs = Math.max(
      1000,
      state.currentLot.deadlineAtMs - nowMs
    );
  }
  addSystemChat(
    state,
    `⚠️ ${participant.name} (${ownedTeam.code}) went offline — bidding paused until everyone reconnects & clicks Ready!`,
    nowMs
  );
  return { ok: true, pausedFor: ownedTeam.code };
}

export function startResumeCountdown(state, nowMs = Date.now(), durationMs = 5500) {
  state.status = 'countdown';
  state.pauseReason = null;
  state.resumeReadyIds = [];
  state.countdownEndsAtMs = nowMs + durationMs;
  addSystemChat(state, '🚦 Starting in 5… 4… 3… 2… 1… GO!', nowMs);
  return { ok: true, countdownEndsAtMs: state.countdownEndsAtMs };
}

export function finishResumeCountdown(state, nowMs = Date.now()) {
  if (state.status !== 'countdown') return { ok: false };
  state.status = 'live';
  state.countdownEndsAtMs = null;
  if (state.currentLot) {
    const remaining =
      state.currentLot.pausedRemainingMs ?? state.config.bidTimerSeconds * 1000;
    state.currentLot.deadlineAtMs = nowMs + remaining;
    state.currentLot.pausedRemainingMs = null;
  } else if (findNextUpcomingPlayer(state, state.currentSetId)) {
    state.nextPlayerAtMs = nowMs + 1500;
  }
  addSystemChat(state, '🔥 GO! Bidding is LIVE!', nowMs);
  return { ok: true };
}

export function setResumeReady(state, participantId, ready = true, nowMs = Date.now()) {
  if (state.status !== 'paused') {
    return { ok: false, code: 'NOT_PAUSED', message: 'Auction is not paused.' };
  }
  const ownedTeam = state.teams.find((t) => t.ownerId === participantId);
  if (!ownedTeam) {
    return { ok: false, code: 'NO_TEAM', message: 'Claim a team first.' };
  }

  const readySet = new Set(state.resumeReadyIds || []);
  if (ready) readySet.add(participantId);
  else readySet.delete(participantId);
  state.resumeReadyIds = Array.from(readySet);

  const participatingTeams = state.teams.filter((t) => Boolean(t.ownerId));
  const allOnlineAndReady =
    participatingTeams.length > 0 &&
    participatingTeams.every((t) => {
      const p = state.participants.find((x) => x.id === t.ownerId);
      return Boolean(p?.online) && readySet.has(t.ownerId);
    });

  if (allOnlineAndReady) {
    const cd = startResumeCountdown(state, nowMs);
    return { ok: true, countdownStarted: true, countdownEndsAtMs: cd.countdownEndsAtMs };
  }

  return { ok: true, countdownStarted: false, readyCount: readySet.size };
}

export function resumeAuction(state, actorId, nowMs = Date.now(), { withCountdown = false } = {}) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  if (state.status !== 'paused') {
    return { ok: false, code: 'NOT_PAUSED', message: 'Auction is not paused.' };
  }

  if (withCountdown) {
    return startResumeCountdown(state, nowMs);
  }

  state.status = 'live';
  state.pauseReason = null;
  state.resumeReadyIds = [];
  state.countdownEndsAtMs = null;
  if (state.currentLot) {
    const remaining =
      state.currentLot.pausedRemainingMs ?? state.config.bidTimerSeconds * 1000;
    state.currentLot.deadlineAtMs = nowMs + remaining;
    state.currentLot.pausedRemainingMs = null;
  } else if (findNextUpcomingPlayer(state, state.currentSetId)) {
    state.nextPlayerAtMs = nowMs + 1500;
  }
  addSystemChat(state, '▶ Auction resumed by admin!', nowMs);
  return { ok: true };
}

export function reauctionUnsold(state, actorId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  if (state.currentLot) {
    return { ok: false, code: 'LOT_ACTIVE', message: 'Finish the active player first.' };
  }

  let count = 0;
  for (const p of state.players) {
    if (p.status === 'unsold' || p.status === 'passed') {
      p.status = 'upcoming';
      count += 1;
    }
  }
  if (count === 0) {
    return { ok: false, code: 'NONE_TO_REAUCTION', message: 'No unsold or passed players available.' };
  }

  for (const s of state.sets) s.passed = false;
  state.round += 1;
  state.status = 'live';
  const next = findNextUpcomingPlayer(state, state.sets[0].id);
  if (next) {
    state.currentSetId = next.setId;
    state.nextPlayerAtMs = nowMs + 2000;
  }

  addSystemChat(
    state,
    `🔁 Round ${state.round}: ${count} unsold/passed players returned to the pool!`,
    nowMs
  );
  return { ok: true, count, round: state.round };
}

/**
 * Smart Auto-Fill: Assigns unsold/passed players to participating teams that
 * have NOT met their minimum squad size yet.
 * Priority: Indian quota -> Wicketkeeper -> Opener (fallback middle-order!)
 *           -> Bowlers/All-rounders -> best IPL career stats.
 */
function scoreCandidateForTeam(player, needs, team = null) {
  let score = 0;
  const tag = getBattingPositionTag(player);
  const squad = team?.squad || [];

  // Count exact position depth so every auto-filled squad gets REAL T20 balance!
  let middleCount = 0;
  let finisherCount = 0;
  for (const sp of squad) {
    const t = getBattingPositionTag(sp);
    if (t === 'middle' && (sp.role === 'batter' || sp.role === 'wicketkeeper')) middleCount += 1;
    if (t === 'finisher') finisherCount += 1;
  }

  // 1. Indian minimum for valid T20 Playing XI
  if (!player.overseas && needs.indianNeeded > 0) {
    score += 1000;
  } else if (player.overseas && needs.overseasSlotsLeft <= 0) {
    return -Infinity; // illegal overseas assignment
  }

  // 2. Crucial wicketkeeper need (want at least 1, ideal 2 with backup)
  if (needs.wkCount < 1 && player.role === 'wicketkeeper') score += 620;
  else if (needs.wkCount < 2 && player.role === 'wicketkeeper') score += 160;

  // 3. Openers (need 2 specialist openers!)
  if (needs.openerCount < 2 && tag === 'opener') score += 560;
  // 4. Middle-order batters (need 2 anchors!)
  if (middleCount < 2 && player.role === 'batter' && tag === 'middle') score += 500;
  // 5. Finishers (need 2 death-over hitters!)
  if (finisherCount < 2 && tag === 'finisher') score += 460;

  // 6. Bowling & all-rounder balance (3 pacers, 2 spinners, 2 all-rounders!)
  if (needs.paceCount < 3 && player.role === 'pace_bowler') {
    score += needs.paceCount < 2 ? 520 : 280;
  }
  if (needs.spinCount < 2 && player.role === 'spin_bowler') {
    score += needs.spinCount < 1 ? 500 : 380;
  }
  if (needs.allRounderCount < 2 && player.role === 'all_rounder') {
    score += needs.allRounderCount < 1 ? 450 : 280;
  }

  // 7. Tie-breaker: prefer higher IPL career impact stats
  const runs = player.stats?.runs || 0;
  const wickets = player.stats?.wickets || 0;
  score += Math.min(120, Math.round(runs / 60 + wickets * 0.8));

  return score;
}

export function getFullRosterTarget(config = {}) {
  const minSquad = Number(config.minSquadSize) || 11;
  const maxSubs = Number.isFinite(Number(config.maxSubstitutes)) ? Number(config.maxSubstitutes) : 4;
  return Math.max(minSquad, 11 + maxSubs);
}

export function autoAssignMissingPlayers(
  state,
  actorId,
  nowMs = Date.now(),
  { includeUpcoming = false, targetMinSquad = null } = {}
) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  if (state.currentLot) {
    return {
      ok: false,
      code: 'LOT_ACTIVE',
      message: 'Close, pass, or sell the active player before auto-filling teams.',
    };
  }

  const effectiveConfig =
    typeof targetMinSquad === 'number' && targetMinSquad > (state.config.minSquadSize || 0)
      ? { ...state.config, minSquadSize: targetMinSquad }
      : state.config;

  const participating = state.teams.filter((t) => Boolean(t.ownerId));
  const assignments = [];
  let safetyCounter = 0;

  while (safetyCounter < 400) {
    safetyCounter += 1;

    // Pick the participating team furthest below effective minSquadSize (includes 11 + 4 subs!)
    const needyTeams = participating
      .map((team) => ({ team, needs: getTeamNeeds(team, effectiveConfig) }))
      .filter((x) => x.needs.totalNeeded > 0)
      .sort((a, b) => b.needs.totalNeeded - a.needs.totalNeeded);

    if (needyTeams.length === 0) break;

    // Always prefer unsold/passed/unselected_unsold players FIRST!
    const unsoldPool = state.players.filter(
      (p) =>
        p.status === 'unsold' ||
        p.status === 'passed' ||
        p.status === 'unselected_unsold'
    );
    const fallbackPool =
      includeUpcoming && unsoldPool.length === 0
        ? state.players.filter((p) => p.status === 'upcoming')
        : [];
    const activePool = unsoldPool.length > 0 ? unsoldPool : fallbackPool;
    if (activePool.length === 0) break;

    let assignedThisRound = false;

    for (const { team, needs } of needyTeams) {
      const remainingPurse = Math.max(0, team.initialPurse - team.spentAmount);

      // Prefer affordable unsold players first, then affordable upcoming if enabled,
      // and as a last resort cheapest eligible candidate capped at remainingPurse so
      // no team is ever left short of minSquadSize!
      const filterEligible = (list) =>
        list.filter((p) => scoreCandidateForTeam(p, needs, team) !== -Infinity);

      let poolNow = filterEligible(
        unsoldPool.filter((p) => p.basePrice <= remainingPurse)
      );
      if (poolNow.length === 0 && includeUpcoming) {
        poolNow = filterEligible(
          state.players.filter(
            (p) => p.status === 'upcoming' && p.basePrice <= remainingPurse
          )
        );
      }
      if (poolNow.length === 0) {
        const anyEligible = filterEligible(
          includeUpcoming ? [...unsoldPool, ...state.players.filter((p) => p.status === 'upcoming')] : unsoldPool
        );
        if (anyEligible.length > 0) {
          poolNow = anyEligible.sort((a, b) => a.basePrice - b.basePrice).slice(0, 15);
        }
      }
      if (poolNow.length === 0) continue;

      let best = null;
      let bestScore = -Infinity;
      for (const candidate of poolNow) {
        const sc = scoreCandidateForTeam(candidate, needs, team);
        if (sc > bestScore) {
          bestScore = sc;
          best = candidate;
        }
      }

      if (!best || bestScore === -Infinity) continue;

      const reasonTag =
        needs.wkCount < 1 && best.role === 'wicketkeeper'
          ? 'WK Needed'
          : needs.openerCount < 2 && getBattingPositionTag(best) === 'opener'
          ? 'Opener Needed'
          : needs.openerCount < 2 && getBattingPositionTag(best) === 'middle'
          ? 'Middle-Order Fill'
          : needs.paceCount < 2 && best.role === 'pace_bowler'
          ? 'Pace Needed'
          : needs.spinCount < 2 && best.role === 'spin_bowler'
          ? 'Spin Needed'
          : needs.indianNeeded > 0 && !best.overseas
          ? 'Indian Quota'
          : 'Squad Min Fill';

      const paidPrice = Math.min(best.basePrice, remainingPurse);

      best.status = 'sold';
      best.soldToTeamId = team.id;
      best.soldPrice = paidPrice;
      best.autoAssigned = true;

      team.spentAmount += paidPrice;
      team.squad.push({
        id: best.id,
        name: best.name,
        country: best.country,
        role: best.role,
        battingStyle: best.battingStyle || null,
        bowlingStyle: best.bowlingStyle || null,
        overseas: Boolean(best.overseas),
        price: paidPrice,
        autoAssigned: true,
        assignReason: reasonTag,
        photo: best.photo || null,
        stats: best.stats || null,
      });

      assignments.push({
        teamCode: team.code,
        playerName: best.name,
        price: paidPrice,
        reason: reasonTag,
        overseas: Boolean(best.overseas),
      });
      assignedThisRound = true;
      break; // Re-evaluate round-robin from fewest-player team
    }

    if (!assignedThisRound) break;
  }

  if (assignments.length > 0) {
    const preview = assignments
      .slice(0, 6)
      .map((a) => `${a.teamCode}: ${a.playerName} (${a.reason})`)
      .join(', ');
    const more = assignments.length > 6 ? ` +${assignments.length - 6} more` : '';
    addSystemChat(
      state,
      `🤖 Smart Auto-Fill assigned ${assignments.length} player${assignments.length === 1 ? '' : 's'} matching team needs → ${preview}${more}.`,
      nowMs
    );
  } else {
    addSystemChat(
      state,
      '🤖 Smart Auto-Fill checked: all teams already meet minimum squad size.',
      nowMs
    );
  }

  return { ok: true, assignedCount: assignments.length, assignments };
}

export function completeAuction(state, actorId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  state.currentLot = null;
  state.nextPlayerAtMs = null;

  // Automatically fill any participating teams still below 11 + maxSubstitutes (15!)
  // (prefers unsold/passed players first, then falls back to remaining pool!)
  const fillResult = autoAssignMissingPlayers(state, actorId, nowMs, {
    includeUpcoming: true,
    targetMinSquad: getFullRosterTarget(state.config),
  });
  state.status = 'completed';
  state.rankings = rankTeams({
    teams: state.teams,
    players: state.players,
    config: state.config,
  });
  addSystemChat(state, '🏆 Auction officially ended by admin. View rankings, squads & export CSV!', nowMs);
  return { ok: true, autoAssigned: fillResult.assignments || [], rankings: state.rankings };
}

/* =========================================================================
 * UNSOLD INTEREST ROUND (≥ 7 players per team + "I'm Ready" gate!)
 * ========================================================================= */

export function openUnsoldInterestRound(state, actorId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  if (state.currentLot) {
    return {
      ok: false,
      code: 'LOT_ACTIVE',
      message: 'Finish or skip the active player before opening the unsold round.',
    };
  }

  const eligible = state.players.filter(
    (p) => p.status === 'unsold' || p.status === 'passed'
  );
  if (eligible.length === 0) {
    return {
      ok: false,
      code: 'NO_UNSOLD_PLAYERS',
      message: 'There are no unsold or skipped players left.',
    };
  }

  const minInterest = Math.min(7, eligible.length);
  const selections = {};
  for (const t of state.teams) {
    if (t.ownerId) {
      selections[t.id] = { playerIds: [], ready: false, readyAtMs: null };
    }
  }

  state.status = 'unsold_ready';
  state.nextPlayerAtMs = null;
  state.lastResult = null;
  state.unsoldRound = {
    active: true,
    minInterest,
    selections,
  };

  addSystemChat(
    state,
    `🔁 Unsold Round Setup OPEN! Every team must pick at least ${minInterest} interested player${minInterest === 1 ? '' : 's'} from ${eligible.length} unsold players and click "I'm Ready".`,
    nowMs
  );
  return { ok: true, eligibleCount: eligible.length, minInterest };
}

export function setUnsoldInterest(state, participantId, playerIds = [], nowMs = Date.now()) {
  if (state.status !== 'unsold_ready' || !state.unsoldRound?.active) {
    return { ok: false, code: 'NOT_UNSOLD_SETUP', message: 'Unsold player selection is not open.' };
  }

  const participant = state.participants.find((p) => p.id === participantId);
  const team = state.teams.find((t) => t.id === participant?.teamId);
  if (!team) {
    return { ok: false, code: 'NO_TEAM', message: 'Claim a team first.' };
  }

  const eligibleSet = new Set(
    state.players
      .filter((p) => p.status === 'unsold' || p.status === 'passed')
      .map((p) => p.id)
  );
  const uniqueValid = [...new Set((Array.isArray(playerIds) ? playerIds : []).filter((id) => eligibleSet.has(id)))];

  const prev = state.unsoldRound.selections[team.id] || { playerIds: [], ready: false, readyAtMs: null };
  const staysReady = prev.ready && uniqueValid.length >= state.unsoldRound.minInterest;
  state.unsoldRound.selections[team.id] = {
    playerIds: uniqueValid,
    ready: staysReady,
    readyAtMs: staysReady ? prev.readyAtMs : null,
  };

  return { ok: true, count: uniqueValid.length, teamId: team.id, ready: staysReady };
}

function startFilteredUnsoldAuction(state, nowMs = Date.now()) {
  const interestedIds = new Set();
  for (const sel of Object.values(state.unsoldRound?.selections || {})) {
    for (const id of sel.playerIds || []) interestedIds.add(id);
  }

  if (interestedIds.size === 0) {
    return {
      ok: false,
      code: 'NO_INTERESTED_PLAYERS',
      message: 'No players were selected by any team yet.',
    };
  }

  let included = 0;
  for (const p of state.players) {
    if (p.status === 'unsold' || p.status === 'passed') {
      if (interestedIds.has(p.id)) {
        p.status = 'upcoming';
        included += 1;
      } else {
        // Keep out of this re-auction queue (still preserved for smart auto-fill if needed later!)
        p.status = 'unselected_unsold';
      }
    }
  }

  for (const s of state.sets) s.passed = false;
  state.round += 1;
  state.unsoldRound.active = false;
  state.status = 'live';

  const first = findNextUpcomingPlayer(state, state.sets[0].id);
  if (!first) {
    return { ok: false, code: 'NO_PLAYERS', message: 'Failed to queue unsold players.' };
  }

  addSystemChat(
    state,
    `🔥 All teams ready! Unsold Round ${state.round} LIVE with ONLY the ${included} shortlisted player${included === 1 ? '' : 's'}!`,
    nowMs
  );
  return { ok: true, includedCount: included, ...openLotForPlayer(state, first, nowMs) };
}

export function setUnsoldReady(state, participantId, ready = true, nowMs = Date.now()) {
  if (state.status !== 'unsold_ready' || !state.unsoldRound?.active) {
    return { ok: false, code: 'NOT_UNSOLD_SETUP', message: 'Unsold player selection is not open.' };
  }

  const participant = state.participants.find((p) => p.id === participantId);
  const team = state.teams.find((t) => t.id === participant?.teamId);
  if (!team) {
    return { ok: false, code: 'NO_TEAM', message: 'Claim a team first.' };
  }

  const minReq = state.unsoldRound.minInterest ?? 7;
  const sel = state.unsoldRound.selections[team.id] || { playerIds: [], ready: false, readyAtMs: null };
  if (ready && sel.playerIds.length < minReq) {
    return {
      ok: false,
      code: 'MIN_INTEREST_REQUIRED',
      message: `Select at least ${minReq} interested player${minReq === 1 ? '' : 's'} before clicking Ready (currently ${sel.playerIds.length}/${minReq}).`,
    };
  }

  sel.ready = Boolean(ready);
  sel.readyAtMs = ready ? nowMs : null;
  state.unsoldRound.selections[team.id] = sel;

  if (ready) {
    addSystemChat(
      state,
      `✅ ${team.code} is Ready for the Unsold Round (${sel.playerIds.length} interested players selected).`,
      nowMs
    );
  }

  const participatingTeams = state.teams.filter((t) => Boolean(t.ownerId));
  const allReady =
    participatingTeams.length > 0 &&
    participatingTeams.every((t) => Boolean(state.unsoldRound.selections[t.id]?.ready));

  if (allReady) {
    const startRes = startFilteredUnsoldAuction(state, nowMs);
    return { ...startRes, autoStarted: true };
  }

  return { ok: true, ready: sel.ready, autoStarted: false };
}

export function forceStartUnsoldAuction(state, actorId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;
  if (state.status !== 'unsold_ready') {
    return { ok: false, code: 'NOT_UNSOLD_SETUP', message: 'Open the unsold selection round first.' };
  }
  return startFilteredUnsoldAuction(state, nowMs);
}

/* =========================================================================
 * PLAYING XI (11) & SUBSTITUTES (4) LINEUP BUILDER + TEAM RANKINGS
 * ========================================================================= */

export function enterLineupPhase(state, actorId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  state.currentLot = null;
  state.nextPlayerAtMs = null;

  // Restore any unselected_unsold back to passed before running smart auto-fill
  for (const p of state.players) {
    if (p.status === 'unselected_unsold') p.status = 'passed';
  }

  // Ensure every participating team has at least 11 + maxSubstitutes (15!) players
  // so every team can pick a full Playing XI AND 4 Substitutes!
  autoAssignMissingPlayers(state, actorId, nowMs, {
    includeUpcoming: true,
    targetMinSquad: getFullRosterTarget(state.config),
  });

  state.status = 'lineup';
  state.unsoldRound.active = false;
  addSystemChat(
    state,
    '📋 Squads locked! Every franchise must now pick their Playing XI (11), 4 Substitutes, Captain (C), Vice-Captain (VC) & Wicketkeeper (WK)!',
    nowMs
  );
  return { ok: true };
}

export function saveTeamLineup(
  state,
  participantId,
  {
    playingXiIds = [],
    substituteIds = [],
    captainPlayerId = null,
    viceCaptainPlayerId = null,
    wicketkeeperPlayerId = null,
    submit = false,
  } = {},
  nowMs = Date.now()
) {
  if (state.status !== 'lineup' && state.status !== 'completed') {
    return { ok: false, code: 'LINEUP_NOT_OPEN', message: 'Lineup selection is not open yet.' };
  }

  const participant = state.participants.find((p) => p.id === participantId);
  const team = state.teams.find((t) => t.id === participant?.teamId);
  if (!team) {
    return { ok: false, code: 'NO_TEAM', message: 'Only team owners can submit a lineup.' };
  }

  const ownedIds = team.squad.map((p) => p.id);
  const ownedSet = new Set(ownedIds);
  const cleanXi = [...new Set((Array.isArray(playingXiIds) ? playingXiIds : []).filter((id) => ownedSet.has(id)))].slice(0, 11);
  const xiSet = new Set(cleanXi);
  const cleanSubs = [...new Set((Array.isArray(substituteIds) ? substituteIds : []).filter((id) => ownedSet.has(id) && !xiSet.has(id)))].slice(
    0,
    state.config.maxSubstitutes ?? 4
  );

  if (submit) {
    const playersById = {};
    for (const p of state.players) {
      playersById[p.id] = { ...p, primaryRole: p.role };
    }
    const validation = validateLineup({
      purchasedPlayerIds: ownedIds,
      playersById,
      playingXiIds: cleanXi,
      substituteIds: cleanSubs,
      captainPlayerId,
      viceCaptainPlayerId,
      config: { ...DEFAULT_AUCTION_CONFIG, ...state.config },
    });
    if (!validation.ok) {
      return {
        ok: false,
        code: 'INVALID_LINEUP',
        message: validation.errors[0] || 'Playing XI does not satisfy T20 rules.',
        errors: validation.errors,
      };
    }
  }

  team.lineup = {
    playingXiIds: cleanXi,
    substituteIds: cleanSubs,
    captainPlayerId: cleanXi.includes(captainPlayerId) ? captainPlayerId : null,
    viceCaptainPlayerId: cleanXi.includes(viceCaptainPlayerId) ? viceCaptainPlayerId : null,
    wicketkeeperPlayerId: cleanXi.includes(wicketkeeperPlayerId) ? wicketkeeperPlayerId : null,
    submittedAtMs: submit ? nowMs : team.lineup?.submittedAtMs || null,
    updatedAtMs: nowMs,
  };

  if (submit) {
    addSystemChat(
      state,
      `✅ ${team.code} submitted their Final Playing XI (${cleanXi.length}) & Substitutes (${cleanSubs.length})!`,
      nowMs
    );
  }

  // Recompute rankings immediately if already completed
  if (state.status === 'completed') {
    state.rankings = rankTeams({
      teams: state.teams,
      players: state.players,
      config: state.config,
    });
    return { ok: true, submitted: Boolean(submit), allSubmitted: true };
  }

  // Auto-advance to Rankings when ALL participating teams submit!
  const participating = state.teams.filter((t) => Boolean(t.ownerId));
  const allSubmitted =
    participating.length > 0 &&
    participating.every((t) => Boolean(t.lineup?.submittedAtMs));

  if (allSubmitted) {
    state.status = 'completed';
    state.rankings = rankTeams({
      teams: state.teams,
      players: state.players,
      config: state.config,
    });
    addSystemChat(
      state,
      `🏆 All ${participating.length} teams submitted their Playing XI! Official Team Rankings are LIVE!`,
      nowMs
    );
  }

  return { ok: true, submitted: Boolean(submit), allSubmitted };
}

export function revealRankings(state, actorId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  state.currentLot = null;
  state.nextPlayerAtMs = null;
  state.status = 'completed';
  state.rankings = rankTeams({
    teams: state.teams,
    players: state.players,
    config: state.config,
  });
  addSystemChat(
    state,
    `🏆 Final Team Power Rankings revealed! #1: ${state.rankings[0]?.teamCode || '-'} (${state.rankings[0]?.overallScore || 0}/100)!`,
    nowMs
  );
  return { ok: true, rankings: state.rankings };
}

export function transferAdmin(state, actorId, targetId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;

  const target = state.participants.find((p) => p.id === targetId);
  if (!target) return { ok: false, code: 'NOT_FOUND', message: 'Participant not found.' };

  state.adminId = target.id;
  addSystemChat(state, `👑 Admin role transferred to ${target.name}.`, nowMs);
  return { ok: true };
}

export function kickParticipant(state, actorId, targetId, nowMs = Date.now()) {
  const err = assertAdmin(state, actorId);
  if (err) return err;
  if (targetId === actorId) {
    return { ok: false, code: 'CANNOT_KICK_SELF', message: 'Admin cannot kick themselves.' };
  }

  const idx = state.participants.findIndex((p) => p.id === targetId);
  if (idx === -1) return { ok: false, code: 'NOT_FOUND', message: 'Participant not found.' };

  const [removed] = state.participants.splice(idx, 1);
  const team = state.teams.find((t) => t.ownerId === targetId);
  if (team && team.squad.length === 0) {
    team.ownerId = null;
    team.ownerName = null;
  }
  addSystemChat(state, `${removed.name} was removed by admin.`, nowMs);
  return { ok: true, removed };
}

const ALLOWED_REACTIONS = new Set(['🔥', '🔨', '💰', '😱', '👏', '🏏', '😂', '💎']);

export function autoAdvanceNextPlayer(state, nowMs = Date.now()) {
  if (state.status !== 'live' || state.currentLot) {
    state.nextPlayerAtMs = null;
    return { ok: false };
  }
  const next = findNextUpcomingPlayer(state, state.currentSetId);
  if (!next) {
    state.nextPlayerAtMs = null;
    return { ok: false, done: true };
  }
  return openLotForPlayer(state, next, nowMs);
}

export function createReaction(state, participantId, emoji, nowMs = Date.now()) {
  if (!ALLOWED_REACTIONS.has(emoji)) {
    return { ok: false, error: 'Unsupported reaction.' };
  }
  const participant = state.participants.find((p) => p.id === participantId);
  if (!participant) return { ok: false, error: 'Not a room participant.' };
  const team = state.teams.find((t) => t.id === participant.teamId);

  return {
    ok: true,
    reaction: {
      id: `rx_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      emoji,
      senderId: participant.id,
      senderName: participant.name,
      teamId: team?.id || null,
      teamCode: team?.code || null,
      teamColor: team?.color || '#dfb462',
      atMs: nowMs,
    },
  };
}

/**
 * Non-destructively upgrades older persisted Durable Object room snapshots
 * to the latest T20_PLAYER_POOL (photos, batting/bowling styles, 22 sets,
 * and newly added 10+ match IPL players) without touching bids or purchases.
 */
export function hydrateRoomPool(state) {
  if (!state || !Array.isArray(state.players)) return false;

  const latestById = new Map(T20_PLAYER_POOL.map((p) => [p.id, p]));
  let changed = false;

  // 1. Refresh metadata (photo, battingStyle, bowlingStyle, setId, stats) on existing players
  const existingIds = new Set();
  for (const p of state.players) {
    existingIds.add(p.id);
    const ref = latestById.get(p.id);
    if (!ref) continue;
    if (ref.name && p.name !== ref.name) {
      p.name = ref.name;
      changed = true;
    }
    if (ref.country && p.country !== ref.country) {
      p.country = ref.country;
      changed = true;
    }
    if (typeof ref.overseas === 'boolean' && p.overseas !== ref.overseas) {
      p.overseas = ref.overseas;
      changed = true;
    }
    const desiredPhoto = ref.photo || null;
    if ((p.photo || null) !== desiredPhoto) {
      p.photo = desiredPhoto;
      changed = true;
    }
    if (ref.battingStyle && p.battingStyle !== ref.battingStyle) {
      p.battingStyle = ref.battingStyle;
      changed = true;
    }
    if (ref.bowlingStyle !== undefined && p.bowlingStyle !== ref.bowlingStyle) {
      p.bowlingStyle = ref.bowlingStyle;
      changed = true;
    }
    if (ref.setId && p.setId !== ref.setId) {
      p.setId = ref.setId;
      changed = true;
    }
    if (ref.stats && (!p.stats || !p.stats.matches)) {
      p.stats = ref.stats;
      changed = true;
    }
  }

  // 2. Append any missing players from the expanded 479-player pool
  let nextOrder = state.players.length + 1;
  for (const ref of T20_PLAYER_POOL) {
    if (existingIds.has(ref.id)) continue;
    state.players.push({
      ...ref,
      order: nextOrder++,
      status: 'upcoming',
      soldToTeamId: null,
      soldPrice: null,
    });
    changed = true;
  }

  // 3. Upgrade old unsplit sets list to latest 22 numbered sets
  if (
    !Array.isArray(state.sets) ||
    state.sets.length !== PLAYER_SETS.length ||
    state.sets.some((s, i) => s.id !== PLAYER_SETS[i].id)
  ) {
    const oldPassed = new Set(
      (state.sets || []).filter((s) => s.passed).map((s) => s.id)
    );
    state.sets = PLAYER_SETS.map((s) => ({
      ...s,
      passed: oldPassed.has(s.id),
    }));
    changed = true;
  }

  // Keep currentSetId valid
  if (
    state.currentSetId &&
    !state.sets.some((s) => s.id === state.currentSetId)
  ) {
    const activeSet = state.currentLot?.playerId
      ? latestById.get(state.currentLot.playerId)?.setId
      : null;
    state.currentSetId = activeSet || state.sets[0].id;
    changed = true;
  }

  // Ensure unsoldRound & rankings fields exist on older rooms
  if (!state.unsoldRound) {
    state.unsoldRound = { active: false, minInterest: 7, selections: {} };
    changed = true;
  }
    if (state.rankings === undefined) {
      state.rankings = null;
      changed = true;
    }
    if (state.rankingMeta === undefined) {
      state.rankingMeta = null;
      changed = true;
    }
    if (!Array.isArray(state.resumeReadyIds)) {
      state.resumeReadyIds = [];
      changed = true;
    }
    if (state.countdownEndsAtMs === undefined) {
      state.countdownEndsAtMs = null;
      changed = true;
    }
    if (state.pauseReason === undefined) {
      state.pauseReason = null;
      changed = true;
    }

  // Remove deprecated Deccan Chargers (dec) slot if unclaimed so rooms have 10 official IPL teams
  if (Array.isArray(state.teams)) {
    const beforeLen = state.teams.length;
    state.teams = state.teams.filter(
      (t) => !(t.id === 'dec' && !t.ownerId && (t.squad?.length || 0) === 0)
    );
    if (state.teams.length !== beforeLen) changed = true;
  }

  // Keep purchased squad entries hydrated with latest photo/styles
  for (const t of state.teams || []) {
    if (t.lineup === undefined) {
      t.lineup = null;
      changed = true;
    }
    for (const sp of t.squad || []) {
      const ref = latestById.get(sp.id);
      if (ref && ref.name && sp.name !== ref.name) {
        sp.name = ref.name;
        changed = true;
      }
      const desiredPhoto = ref?.photo || null;
      if (ref && (sp.photo || null) !== desiredPhoto) {
        sp.photo = desiredPhoto;
        changed = true;
      }
    }
  }

  // If a completed or lineup room still has teams below 11 + maxSubstitutes (e.g. room 3BPQD4!),
  // smartly auto-fill the missing players (including subs!) & recompute rankings right away!
  if (
    (state.status === 'completed' || state.status === 'lineup') &&
    !state.currentLot
  ) {
    const fullTarget = getFullRosterTarget(state.config);
    const hasUnderfilled = (state.teams || []).some(
      (t) =>
        Boolean(t.ownerId) &&
        (t.squad?.length || 0) < fullTarget
    );
    if (hasUnderfilled) {
      const fill = autoAssignMissingPlayers(state, state.adminId, Date.now(), {
        includeUpcoming: true,
        targetMinSquad: fullTarget,
      });
      if (fill.assignedCount > 0) {
        changed = true;
        if (state.status === 'completed') {
          state.rankings = rankTeams({
            teams: state.teams,
            players: state.players,
            config: state.config,
          });
        }
      }
    }
  }

  return changed;
}

export function buildClientSnapshot(state, voicePeers = [], nowMs = Date.now()) {
  return {
    ...state,
    serverTimeMs: nowMs,
    voicePeers,
  };
}
