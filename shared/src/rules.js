import { DEFAULT_AUCTION_CONFIG } from './constants.js';

/**
 * Determine if a player counts as overseas under the room's home country rule.
 */
export function isOverseasPlayer(country, homeCountry = DEFAULT_AUCTION_CONFIG.homeCountry) {
  if (!country) return false;
  return country.trim().toLowerCase() !== homeCountry.trim().toLowerCase();
}

/**
 * Calculate the minimum valid next bid for an active lot.
 * If no bid has been accepted yet, the opening bid equals basePrice.
 */
export function getMinimumNextBid({ basePrice, currentBid, highestTeamId, bidIncrement }) {
  if (!highestTeamId || !currentBid || currentBid <= 0) {
    return basePrice;
  }
  return currentBid + bidIncrement;
}

/**
 * Compute remaining spendable budget for a team, accounting for optional
 * minimum-squad reserve (each remaining required slot beyond this player
 * must reserve defaultBasePrice).
 */
export function getMaxAffordableBid({
  initialPurse,
  spentAmount,
  currentSquadSize,
  minSquadSize,
  defaultBasePrice,
  reserveMinSquadBudget = true,
}) {
  const remainingPurse = Math.max(0, initialPurse - spentAmount);
  if (!reserveMinSquadBudget) return remainingPurse;

  const slotsStillNeededAfterThisBuy = Math.max(0, minSquadSize - (currentSquadSize + 1));
  const reserveNeeded = slotsStillNeededAfterThisBuy * defaultBasePrice;
  return Math.max(0, remainingPurse - reserveNeeded);
}

/**
 * Validate whether a team may submit a bid on an active lot.
 * Mirrors BR-04, BR-05, BR-06.
 */
export function validateBid({
  lotStatus,
  bidAmount,
  basePrice,
  currentBid,
  highestTeamId,
  teamId,
  initialPurse,
  spentAmount,
  currentSquadSize,
  config,
  nowMs,
  deadlineAtMs,
}) {
  if (lotStatus !== 'open') {
    return { ok: false, reason: 'LOT_NOT_OPEN', message: 'Bidding is not open for this lot.' };
  }

  if (typeof deadlineAtMs === 'number' && typeof nowMs === 'number' && nowMs > deadlineAtMs) {
    return { ok: false, reason: 'DEADLINE_PASSED', message: 'The bidding timer has expired.' };
  }

  if (!Number.isInteger(bidAmount) || bidAmount <= 0) {
    return { ok: false, reason: 'INVALID_AMOUNT', message: 'Bid amount must be a positive integer.' };
  }

  if (highestTeamId && highestTeamId === teamId) {
    return { ok: false, reason: 'ALREADY_HIGHEST', message: 'Your team already holds the highest bid.' };
  }

  if (currentSquadSize >= config.maxSquadSize) {
    return {
      ok: false,
      reason: 'SQUAD_FULL',
      message: `Squad limit of ${config.maxSquadSize} players has been reached.`,
    };
  }

  const minNextBid = getMinimumNextBid({
    basePrice,
    currentBid,
    highestTeamId,
    bidIncrement: config.bidIncrement,
  });

  if (bidAmount < minNextBid) {
    return {
      ok: false,
      reason: 'BID_TOO_LOW',
      message: 'Bid does not meet the minimum required amount.',
      minNextBid,
    };
  }

  const remainingPurse = initialPurse - spentAmount;
  if (bidAmount > remainingPurse) {
    return {
      ok: false,
      reason: 'INSUFFICIENT_PURSE',
      message: 'Insufficient remaining purse for this bid.',
      remainingPurse,
    };
  }

  const maxAffordableBid = getMaxAffordableBid({
    initialPurse,
    spentAmount,
    currentSquadSize,
    minSquadSize: config.minSquadSize,
    defaultBasePrice: config.defaultBasePrice,
    reserveMinSquadBudget: config.reserveMinSquadBudget,
  });

  if (bidAmount > maxAffordableBid) {
    return {
      ok: false,
      reason: 'RESERVE_VIOLATION',
      message: 'This bid would leave insufficient budget to meet minimum squad size.',
      maxAffordableBid,
    };
  }

  return { ok: true, minNextBid, maxAffordableBid };
}

const ALLOWED_LOT_TRANSITIONS = {
  queued: new Set(['nominated', 'withdrawn']),
  nominated: new Set(['open', 'withdrawn', 'queued']),
  open: new Set(['sold', 'unsold', 'withdrawn']),
  sold: new Set(['closed']),
  unsold: new Set(['closed', 'queued']),
  withdrawn: new Set(['closed']),
  closed: new Set([]),
};

const KNOWN_OPENER_IDS = new Set([
  'pl_rohit_sharma',
  'pl_yashasvi_jaiswal',
  'pl_shubman_gill',
  'pl_ruturaj_gaikwad',
  'pl_travis_head',
  'pl_devon_conway',
  'pl_abhishek_sharma',
  'pl_sai_sudharsan',
  'pl_jos_buttler',
  'pl_phil_salt',
  'pl_quinton_de_kock',
  'pl_kl_rahul',
  'pl_ishan_kishan',
  'pl_sunil_narine',
  'pl_rachin_ravindra',
]);

export function getBattingPositionTag(player) {
  if (!player) return 'middle';
  if (KNOWN_OPENER_IDS.has(player.id)) return 'opener';
  if (player.role === 'batter' || player.role === 'wicketkeeper') return 'middle';
  if (player.role === 'all_rounder') return 'finisher';
  return 'tail';
}

/**
 * Compute exactly how many more total, Indian, overseas, and role players
 * a team needs to satisfy minimum T20 squad rules after every buy.
 */
export function getTeamNeeds(team, config = DEFAULT_AUCTION_CONFIG) {
  const squad = team?.squad || [];
  const minSquadSize = config.minSquadSize ?? 11;
  const maxSquadSize = config.maxSquadSize ?? 15;
  const minDomesticTarget = config.minDomesticInXi ?? 7;
  const maxOverseasInSquad = config.maxOverseasInSquad ?? 6;
  const maxOverseasInXi = config.maxOverseasInXi ?? 4;

  let indianCount = 0;
  let overseasCount = 0;
  let wkCount = 0;
  let openerCount = 0;
  let batterCount = 0;
  let allRounderCount = 0;
  let paceCount = 0;
  let spinCount = 0;

  for (const p of squad) {
    if (p.overseas) overseasCount += 1;
    else indianCount += 1;

    if (getBattingPositionTag(p) === 'opener') openerCount += 1;
    if (p.role === 'wicketkeeper') wkCount += 1;
    if (p.role === 'batter') batterCount += 1;
    if (p.role === 'all_rounder') allRounderCount += 1;
    if (p.role === 'pace_bowler') paceCount += 1;
    if (p.role === 'spin_bowler') spinCount += 1;
  }

  const totalNeeded = Math.max(0, minSquadSize - squad.length);
  const indianNeeded = Math.max(0, minDomesticTarget - indianCount);
  // Minimum overseas is 0 (T20 allows all-Indian XI), max is maxOverseasInSquad
  const overseasSlotsLeft = Math.max(0, maxOverseasInSquad - overseasCount);
  const minForeignSuggested = Math.max(0, Math.min(maxOverseasInXi, totalNeeded - indianNeeded));

  const missingRoles = [];
  if (wkCount < 1) missingRoles.push({ role: 'wicketkeeper', label: 'WK', count: 1 - wkCount });
  if (openerCount < 2) missingRoles.push({ role: 'opener', label: 'Opener', count: 2 - openerCount });
  if (batterCount + openerCount < 4) {
    missingRoles.push({ role: 'middle', label: 'Batter', count: Math.max(1, 4 - (batterCount + openerCount)) });
  }
  if (allRounderCount < 2) missingRoles.push({ role: 'all_rounder', label: 'AR', count: 2 - allRounderCount });
  if (paceCount < 2) missingRoles.push({ role: 'pace_bowler', label: 'Pace', count: 2 - paceCount });
  if (spinCount < 2) missingRoles.push({ role: 'spin_bowler', label: 'Spin', count: 2 - spinCount });

  return {
    squadCount: squad.length,
    minSquadSize,
    maxSquadSize,
    totalNeeded,
    indianCount,
    indianNeeded,
    overseasCount,
    overseasSlotsLeft,
    maxOverseasInSquad,
    minForeignSuggested,
    wkCount,
    openerCount,
    batterCount,
    allRounderCount,
    paceCount,
    spinCount,
    missingRoles,
    isMinMet: totalNeeded === 0 && indianNeeded === 0,
  };
}

export function canTransitionLot(fromStatus, toStatus) {
  return ALLOWED_LOT_TRANSITIONS[fromStatus]?.has(toStatus) ?? false;
}

/**
 * Validate a team's T20 playing XI and substitutes against saved room config.
 * Mirrors BR-11 and BR-12.
 */
export function validateLineup({
  purchasedPlayerIds,
  playersById,
  playingXiIds,
  substituteIds = [],
  captainPlayerId,
  viceCaptainPlayerId,
  config = DEFAULT_AUCTION_CONFIG,
}) {
  const errors = [];
  const owned = new Set(purchasedPlayerIds);
  const xiSet = new Set(playingXiIds);
  const subSet = new Set(substituteIds);

  if (playingXiIds.length !== config.playingXiSize) {
    errors.push(`Playing XI must contain exactly ${config.playingXiSize} players.`);
  }

  if (xiSet.size !== playingXiIds.length) {
    errors.push('Playing XI cannot contain duplicate players.');
  }

  if (subSet.size !== substituteIds.length) {
    errors.push('Substitutes cannot contain duplicate players.');
  }

  if (substituteIds.length > config.maxSubstitutes) {
    errors.push(`Substitutes cannot exceed ${config.maxSubstitutes} players.`);
  }

  for (const id of playingXiIds) {
    if (!owned.has(id)) {
      errors.push('Playing XI contains a player not owned by this team.');
      break;
    }
  }

  for (const id of substituteIds) {
    if (!owned.has(id)) {
      errors.push('Substitutes contain a player not owned by this team.');
      break;
    }
    if (xiSet.has(id)) {
      errors.push('A player cannot appear in both the Playing XI and Substitutes.');
      break;
    }
  }

  if (!captainPlayerId || !xiSet.has(captainPlayerId)) {
    errors.push('Captain must be selected from the Playing XI.');
  }

  if (!viceCaptainPlayerId || !xiSet.has(viceCaptainPlayerId)) {
    errors.push('Vice-captain must be selected from the Playing XI.');
  } else if (captainPlayerId && viceCaptainPlayerId === captainPlayerId) {
    errors.push('Captain and vice-captain must be different players.');
  }

  let overseasCount = 0;
  let domesticCount = 0;
  let wicketkeeperCount = 0;

  for (const id of xiSet) {
    const player = playersById[id];
    if (!player) continue;
    if (isOverseasPlayer(player.country, config.homeCountry)) {
      overseasCount += 1;
    } else {
      domesticCount += 1;
    }
    if (player.primaryRole === 'wicketkeeper') {
      wicketkeeperCount += 1;
    }
  }

  if (overseasCount > config.maxOverseasInXi) {
    errors.push(
      `Playing XI allows at most ${config.maxOverseasInXi} overseas players (found ${overseasCount}).`
    );
  }

  if (playingXiIds.length === config.playingXiSize && domesticCount < config.minDomesticInXi) {
    errors.push(
      `Playing XI requires at least ${config.minDomesticInXi} domestic players (found ${domesticCount}).`
    );
  }

  if (wicketkeeperCount < (config.minWicketkeepersInXi ?? 1)) {
    errors.push(
      `Playing XI requires at least ${config.minWicketkeepersInXi ?? 1} wicketkeeper.`
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    summary: {
      xiCount: xiSet.size,
      substituteCount: subSet.size,
      overseasCount,
      domesticCount,
      wicketkeeperCount,
    },
  };
}
