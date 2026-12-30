// Currency unit: whole Indian Rupees (INTEGER).
// Example: ₹20 lakh = 2_000_000, ₹100 crore = 1_000_000_000.
// Avoids floating-point rounding and remains well within Number.MAX_SAFE_INTEGER.

export const INR_LAKH = 100_000;
export const INR_CRORE = 10_000_000;

export const PLAYER_ROLES = [
  'batter',
  'wicketkeeper',
  'all_rounder',
  'pace_bowler',
  'spin_bowler',
];

export const PLAYER_ROLE_LABELS = {
  batter: 'Batter',
  wicketkeeper: 'Wicketkeeper-Batter',
  all_rounder: 'All-Rounder',
  pace_bowler: 'Pace Bowler',
  spin_bowler: 'Spin Bowler',
};

export const BATTING_STYLES = ['right_hand', 'left_hand'];

export const ROOM_STATUSES = [
  'lobby',
  'live',
  'paused',
  'completed',
  'cancelled',
];

export const LOT_STATUSES = [
  'queued',
  'nominated',
  'open',
  'sold',
  'unsold',
  'withdrawn',
  'closed',
];

export const AUCTION_PLAYER_STATUSES = [
  'available',
  'nominated',
  'sold',
  'unsold',
  'withdrawn',
];

export const ROOM_ROLES = ['host', 'auctioneer', 'owner'];

export const DEFAULT_AUCTION_CONFIG = {
  format: 'T20',
  homeCountry: 'India',
  startingPurse: 100 * INR_CRORE,     // ₹100 Cr
  minSquadSize: 15,
  maxSquadSize: 18,
  playingXiSize: 11,                  // Fixed for T20
  maxSubstitutes: 4,
  maxOverseasInXi: 4,
  minDomesticInXi: 7,
  minWicketkeepersInXi: 1,
  defaultBasePrice: 20 * INR_LAKH,    // ₹20 L
  bidIncrement: 20 * INR_LAKH,        // ₹20 L
  bidTimerSeconds: 20,
  reserveMinSquadBudget: true,
  unsoldReauctionEnabled: true,
  maxTeams: 10,
  retentionEnabled: false,
  rtmEnabled: false,
};

export const BASE_PRICE_TIERS = [
  20 * INR_LAKH,
  30 * INR_LAKH,
  50 * INR_LAKH,
  1 * INR_CRORE,
  1.5 * INR_CRORE,
  2 * INR_CRORE,
];

/**
 * Format an integer INR amount cleanly for cricket auction display.
 * e.g. 2_000_000 -> "₹20 L", 125_000_000 -> "₹12.5 Cr", 1_000_000_000 -> "₹100 Cr"
 */
export function formatInr(amount) {
  if (!Number.isFinite(amount)) return '₹0';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(amount));

  if (abs >= INR_CRORE) {
    const crores = abs / INR_CRORE;
    const formatted = Number.isInteger(crores)
      ? crores.toString()
      : crores.toFixed(2).replace(/\.?0+$/, '');
    return `${sign}₹${formatted} Cr`;
  }

  if (abs >= INR_LAKH) {
    const lakhs = abs / INR_LAKH;
    const formatted = Number.isInteger(lakhs)
      ? lakhs.toString()
      : lakhs.toFixed(2).replace(/\.?0+$/, '');
    return `${sign}₹${formatted} L`;
  }

  return `${sign}₹${abs.toLocaleString('en-IN')}`;
}
