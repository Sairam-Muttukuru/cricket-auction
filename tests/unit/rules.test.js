import { describe, it, expect } from 'vitest';
import {
  DEFAULT_AUCTION_CONFIG,
  INR_CRORE,
  INR_LAKH,
  formatInr,
  getMinimumNextBid,
  getMaxAffordableBid,
  validateBid,
  canTransitionLot,
  validateLineup,
  isOverseasPlayer,
  getPlayerProfileTags,
} from '@cricket-auction/shared';

describe('formatInr', () => {
  it('formats crores and lakhs cleanly', () => {
    expect(formatInr(100 * INR_CRORE)).toBe('₹100 Cr');
    expect(formatInr(12.5 * INR_CRORE)).toBe('₹12.5 Cr');
    expect(formatInr(20 * INR_LAKH)).toBe('₹20 L');
    expect(formatInr(50 * INR_LAKH)).toBe('₹50 L');
    expect(formatInr(0)).toBe('₹0');
  });
});

describe('bidding rules', () => {
  it('computes opening bid as base price when no highest bidder exists', () => {
    expect(
      getMinimumNextBid({
        basePrice: 20 * INR_LAKH,
        currentBid: null,
        highestTeamId: null,
        bidIncrement: 20 * INR_LAKH,
      })
    ).toBe(20 * INR_LAKH);
  });

  it('adds increment when a bid already exists', () => {
    expect(
      getMinimumNextBid({
        basePrice: 20 * INR_LAKH,
        currentBid: 2 * INR_CRORE,
        highestTeamId: 'tm_1',
        bidIncrement: 20 * INR_LAKH,
      })
    ).toBe(2 * INR_CRORE + 20 * INR_LAKH);
  });

  it('reserves minimum squad budget', () => {
    const max = getMaxAffordableBid({
      initialPurse: 100 * INR_CRORE,
      spentAmount: 90 * INR_CRORE,
      currentSquadSize: 10,
      minSquadSize: 15,
      defaultBasePrice: 20 * INR_LAKH,
      reserveMinSquadBudget: true,
    });
    // Remaining = 10 Cr; after buying this 11th player, 4 more slots * 20L = 80L reserved
    expect(max).toBe(92_000_000);
  });

  it('accepts valid bids and rejects invalid/late/self-outbid/over-budget bids', () => {
    const base = {
      lotStatus: 'open',
      basePrice: 20 * INR_LAKH,
      currentBid: 1 * INR_CRORE,
      highestTeamId: 'tm_1',
      teamId: 'tm_2',
      initialPurse: 100 * INR_CRORE,
      spentAmount: 0,
      currentSquadSize: 0,
      config: DEFAULT_AUCTION_CONFIG,
      nowMs: 1000,
      deadlineAtMs: 5000,
    };

    expect(validateBid({ ...base, bidAmount: 1.2 * INR_CRORE }).ok).toBe(true);
    expect(validateBid({ ...base, bidAmount: 1.1 * INR_CRORE }).reason).toBe('BID_TOO_LOW');
    expect(validateBid({ ...base, bidAmount: 1.2 * INR_CRORE, nowMs: 6000 }).reason).toBe('DEADLINE_PASSED');
    expect(validateBid({ ...base, bidAmount: 1.2 * INR_CRORE, teamId: 'tm_1' }).reason).toBe('ALREADY_HIGHEST');
    expect(validateBid({ ...base, bidAmount: 1.2 * INR_CRORE, lotStatus: 'sold' }).reason).toBe('LOT_NOT_OPEN');
    expect(
      validateBid({
        ...base,
        bidAmount: 1.2 * INR_CRORE,
        currentSquadSize: DEFAULT_AUCTION_CONFIG.maxSquadSize,
      }).reason
    ).toBe('SQUAD_FULL');
    expect(
      validateBid({
        ...base,
        bidAmount: 98 * INR_CRORE,
        spentAmount: 0,
      }).reason
    ).toBe('RESERVE_VIOLATION');
  });
});

describe('lot lifecycle transitions', () => {
  it('allows valid state transitions and blocks illegal jumps', () => {
    expect(canTransitionLot('queued', 'nominated')).toBe(true);
    expect(canTransitionLot('nominated', 'open')).toBe(true);
    expect(canTransitionLot('open', 'sold')).toBe(true);
    expect(canTransitionLot('open', 'unsold')).toBe(true);
    expect(canTransitionLot('sold', 'closed')).toBe(true);
    expect(canTransitionLot('sold', 'open')).toBe(false);
    expect(canTransitionLot('closed', 'open')).toBe(false);
  });
});

describe('playing XI and substitutes validation', () => {
  const playersById = {};
  for (let i = 1; i <= 10; i++) {
    playersById[`in_${i}`] = {
      id: `in_${i}`,
      country: 'India',
      primaryRole: i === 1 ? 'wicketkeeper' : 'batter',
    };
  }
  for (let i = 1; i <= 5; i++) {
    playersById[`os_${i}`] = {
      id: `os_${i}`,
      country: 'Australia',
      primaryRole: 'all_rounder',
    };
  }
  const owned = Object.keys(playersById);

  it('detects overseas eligibility accurately', () => {
    expect(isOverseasPlayer('India')).toBe(false);
    expect(isOverseasPlayer('Australia')).toBe(true);
  });

  it('passes a valid XI with 7 domestic, 4 overseas, 1 WK, and distinct C/VC + subs', () => {
    const result = validateLineup({
      purchasedPlayerIds: owned,
      playersById,
      playingXiIds: ['in_1', 'in_2', 'in_3', 'in_4', 'in_5', 'in_6', 'in_7', 'os_1', 'os_2', 'os_3', 'os_4'],
      substituteIds: ['in_8', 'in_9', 'in_10', 'os_5'],
      captainPlayerId: 'in_1',
      viceCaptainPlayerId: 'in_2',
    });
    expect(result.ok).toBe(true);
    expect(result.summary.overseasCount).toBe(4);
    expect(result.summary.domesticCount).toBe(7);
  });

  it('rejects more than 4 overseas or overlapping XI/subs or same C/VC', () => {
    const result = validateLineup({
      purchasedPlayerIds: owned,
      playersById,
      playingXiIds: ['in_2', 'in_3', 'in_4', 'in_5', 'in_6', 'in_7', 'os_1', 'os_2', 'os_3', 'os_4', 'os_5'],
      substituteIds: ['in_2'],
      captainPlayerId: 'in_2',
      viceCaptainPlayerId: 'in_2',
    });
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(3);
  });
});

describe('getPlayerProfileTags', () => {
  it('returns accurate position, batting hand, and bowling style labels', () => {
    expect(
      getPlayerProfileTags({
        id: 'pl_da_warner',
        role: 'batter',
        battingStyle: 'Left-hand',
        bowlingStyle: null,
      })
    ).toEqual({
      positionLabel: 'Opener',
      handLabel: 'Left-Hander',
      bowlingLabel: null,
    });

    expect(
      getPlayerProfileTags({
        id: 'pl_shreyas_iyer',
        role: 'batter',
        battingStyle: 'Right-hand',
        bowlingStyle: null,
      })
    ).toEqual({
      positionLabel: 'Middle-Order',
      handLabel: 'Right-Hander',
      bowlingLabel: null,
    });

    expect(
      getPlayerProfileTags({
        id: 'pl_ms_dhoni',
        role: 'wicketkeeper',
        battingStyle: 'Right-hand',
        bowlingStyle: null,
      })
    ).toEqual({
      positionLabel: 'Finisher • WK',
      handLabel: 'Right-Hander',
      bowlingLabel: null,
    });

    expect(
      getPlayerProfileTags({
        id: 'pl_a_mishra',
        role: 'spin_bowler',
        battingStyle: 'Right-hand',
        bowlingStyle: 'Leg-break',
      })
    ).toEqual({
      positionLabel: 'Spinner',
      handLabel: 'Right-Hander',
      bowlingLabel: 'Leg-Break',
    });

    expect(
      getPlayerProfileTags({
        id: 'pl_kk_ahmed',
        role: 'pace_bowler',
        battingStyle: 'Right-hand',
        bowlingStyle: 'Left-arm fast-medium',
      })
    ).toEqual({
      positionLabel: 'Fast Bowler',
      handLabel: 'Right-Hander',
      bowlingLabel: 'Left-Arm Fast-Medium',
    });

    expect(
      getPlayerProfileTags({
        id: 'pl_ravindra_jadeja',
        role: 'all_rounder',
        battingStyle: 'Left-hand',
        bowlingStyle: 'Left-arm orthodox',
      })
    ).toEqual({
      positionLabel: 'Finisher • All-Rounder',
      handLabel: 'Left-Hander',
      bowlingLabel: 'Left-Arm Orthodox',
    });
  });
});
