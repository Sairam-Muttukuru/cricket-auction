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
  'pl_s_dhawan',
  'pl_da_warner',
  'pl_f_du_plessis',
  'pl_ma_agarwal',
  'pl_pp_shaw',
  'pl_d_padikkal',
  'pl_wp_saha',
  'pl_rv_uthappa',
  'pl_jm_bairstow',
  'pl_ch_gayle',
  'pl_aj_finch',
  'pl_ca_lynn',
  'pl_pa_patel',
  'pl_p_simran_singh',
  'pl_prabhsimran_singh',
  'pl_abishek_porel',
  'pl_j_fraser_mcgurk',
  'pl_r_rickelton',
  'pl_e_lewis',
  'pl_jj_roy',
  'pl_w_jacks',
  'pl_rahmanullah_gurbaz',
  'pl_kr_mayers',
  'pl_b_mccullum',
  'pl_sr_watson',
  'pl_dr_smith',
  'pl_p_arya',
  'pl_v_suryavanshi',
  'pl_a_mhatre',
  'pl_f_allen',
  'pl_fh_allen',
  'pl_d_devon',
  'pl_t_seifert',
  'pl_n_jagadeesan',
  'pl_m_vohra',
  'pl_v_sehwag',
  'pl_sr_tendulkar',
  'pl_g_gambhir',
  'pl_sc_ganguly',
  'pl_ac_gilchrist',
  'pl_ml_hayden',
  'pl_mek_hussey',
  'pl_se_marsh',
  'pl_st_jayasuriya',
  'pl_lmp_simmons',
  'pl_gc_smith',
  'pl_hh_gibbs',
  'pl_m_vijay',
  'pl_tm_dilshan',
  'pl_hm_amla',
  'pl_r_dravid',
  'pl_mj_guptill',
  'pl_c_munro',
  'pl_p_nissanka',
  'pl_sa_asnodkar',
  'pl_pc_valthaty',
  'pl_ms_bisla',
  'pl_sp_fleming',
  'pl_sm_katich',
  'pl_nv_ojha',
]);

const KNOWN_FINISHER_IDS = new Set([
  'pl_ms_dhoni',
  'pl_rinku_singh',
  'pl_david_miller',
  'pl_heinrich_klaasen',
  'pl_andre_russell',
  'pl_hardik_pandya',
  'pl_ravindra_jadeja',
  'pl_shivam_dube',
  'pl_dhruv_jurel',
  'pl_jitesh_sharma',
  'pl_kd_karthik',
  'pl_t_david',
  'pl_r_powell',
  'pl_so_hetmyer',
  'pl_r_tewatia',
  'pl_m_shahrukh_khan',
  'pl_shahrukh_khan',
  'pl_ashutosh_sharma',
  'pl_shashank_singh',
  'pl_abdul_samad',
  'pl_a_samad',
  'pl_ka_pollard',
  'pl_r_shepherd',
  'pl_abhinav_manohar',
  'pl_a_manohar',
  'pl_ramandeep_singh',
  'pl_d_ferreira',
  'pl_sameer_rizvi',
  'pl_t_stubbs',
  'pl_n_pooran',
  'pl_nicholas_pooran',
  'pl_ls_livingstone',
  'pl_mp_stoinis',
  'pl_marcus_stoinis',
  'pl_glenn_maxwell',
  'pl_axar_patel',
  'pl_krunal_pandya',
  'pl_s_rutherford',
  'pl_d_brevis',
  'pl_ab_de_villiers',
  'pl_yk_pathan',
  'pl_ja_morkel',
  'pl_ch_morris',
  'pl_nltc_perera',
  'pl_cr_brathwaite',
  'pl_djg_sammy',
  'pl_bcj_cutting',
  'pl_cj_anderson',
  'pl_rn_ten_does',
  'pl_rn_ten_doeschate',
  'pl_dt_christian',
  'pl_shahid_afridi',
  'pl_a_symonds',
  'pl_ad_mathews',
  'pl_lrpl_taylor',
  'pl_p_negi',
]);

export function getBattingPositionTag(player) {
  if (!player) return 'middle';
  if (KNOWN_OPENER_IDS.has(player.id)) return 'opener';
  if (KNOWN_FINISHER_IDS.has(player.id)) return 'finisher';
  if (player.role === 'batter' || player.role === 'wicketkeeper') return 'middle';
  if (player.role === 'all_rounder') return 'finisher';
  return 'tail';
}

/**
 * Returns crisp human-readable cricket profile tags for every player:
 * - positionLabel: "Opener" | "Middle-Order" | "Finisher" | "Fast Bowler" | "Spinner" | "All-Rounder"
 * - handLabel: "Left-Hander" | "Right-Hander"
 * - bowlingLabel: "Right-Arm Fast" | "Leg-Break" | "Off-Break" | "Left-Arm Orthodox" | etc. (or null)
 */
export function getPlayerProfileTags(player) {
  if (!player) return { positionLabel: 'Batter', handLabel: 'Right-Hander', bowlingLabel: null };

  const pos = getBattingPositionTag(player);
  let positionLabel = 'Middle-Order';
  if (player.role === 'pace_bowler') positionLabel = 'Fast Bowler';
  else if (player.role === 'spin_bowler') positionLabel = 'Spinner';
  else if (player.role === 'all_rounder') {
    positionLabel = pos === 'opener' ? 'Opener • All-Rounder' : pos === 'finisher' ? 'Finisher • All-Rounder' : 'All-Rounder';
  } else if (player.role === 'wicketkeeper') {
    positionLabel = pos === 'opener' ? 'Opener • WK' : pos === 'finisher' ? 'Finisher • WK' : 'Middle-Order • WK';
  } else if (pos === 'opener') {
    positionLabel = 'Opener';
  } else if (pos === 'finisher') {
    positionLabel = 'Finisher';
  } else {
    positionLabel = 'Middle-Order';
  }

  const rawHand = String(player.battingStyle || '').toLowerCase();
  const handLabel = rawHand.includes('left') ? 'Left-Hander' : 'Right-Hander';

  let bowlingLabel = player.bowlingStyle ? String(player.bowlingStyle).trim() : null;
  if (bowlingLabel && bowlingLabel.toLowerCase() === 'pace') bowlingLabel = 'Right-Arm Fast';
  if (bowlingLabel && bowlingLabel.toLowerCase() === 'spin') bowlingLabel = 'Spin Bowler';
  if (bowlingLabel && bowlingLabel.toLowerCase() === 'all-round') bowlingLabel = 'Medium-Fast';
  if (bowlingLabel) {
    bowlingLabel = bowlingLabel.replace(/\b[a-z]/g, (c) => c.toUpperCase());
  }

  return { positionLabel, handLabel, bowlingLabel };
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
