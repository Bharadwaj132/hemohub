import { describe, expect, it } from 'vitest';
import { getCompatibleGroups } from '../src/services/compatibility';
import { COOLDOWN_DAYS, computeStarTier, evaluateDonorEligibility } from '../src/services/cooldown';
import { haversineKm, roundPrivacyCoord } from '../src/services/geo';
import { maskDonorAlias, normalizeIndianPhone } from '../src/services/phones';

describe('Hemohub domain rules', () => {
  it('enforces the 3-month (90-day) donation cooldown strictly', () => {
    const today = new Date('2026-12-06T00:00:00Z');

    // Never donated -> eligible
    expect(evaluateDonorEligibility(null, today).isEligible).toBe(true);

    // Donated 89 days ago -> ineligible (1 day remaining)
    const day89 = evaluateDonorEligibility('2026-09-08', today);
    expect(day89.isEligible).toBe(false);
    expect(day89.daysRemaining).toBe(1);
    expect(day89.nextEligibleDate).toBe('2026-12-07');

    // Donated exactly 90 days ago -> eligible
    const day90 = evaluateDonorEligibility('2026-09-07', today);
    expect(COOLDOWN_DAYS).toBe(90);
    expect(day90.isEligible).toBe(true);
    expect(day90.daysRemaining).toBe(0);
  });

  it('computes star tiers and lives impacted without certificates', () => {
    expect(computeStarTier(0)).toEqual({ stars: 0, tier: 'NEW_DONOR', livesImpacted: 0 });
    expect(computeStarTier(1)).toEqual({ stars: 1, tier: 'FIRST_DROP', livesImpacted: 3 });
    expect(computeStarTier(3)).toEqual({ stars: 3, tier: 'BRONZE_LIFESAVER', livesImpacted: 9 });
    expect(computeStarTier(5)).toEqual({ stars: 5, tier: 'SILVER_GUARDIAN', livesImpacted: 15 });
    expect(computeStarTier(10)).toEqual({ stars: 10, tier: 'GOLD_HERO', livesImpacted: 30 });
  });

  it('computes blood group compatibility accurately', () => {
    expect(getCompatibleGroups('O-', 'PRBC', true)).toEqual(['O-']);
    expect(getCompatibleGroups('A+', 'PRBC', true)).toEqual(['A+', 'A-', 'O+', 'O-']);
    expect(getCompatibleGroups('O+', 'WB', false)).toEqual(['O+']);
    expect(getCompatibleGroups('A+', 'FFP', true)).toEqual(['A+', 'A-', 'AB+', 'AB-']);
  });

  it('calculates Haversine distances and rounds donor coordinates to ~1 km grid', () => {
    // Kondapur to Ameerpet is ~10 km
    const dist = haversineKm(17.4622, 78.3568, 17.4375, 78.4482);
    expect(dist).toBeGreaterThan(8);
    expect(dist).toBeLessThan(12);

    expect(roundPrivacyCoord(17.462891)).toBe(17.46);
    expect(roundPrivacyCoord(78.356812)).toBe(78.36);
  });

  it('normalizes Indian mobile numbers and masks donor aliases', () => {
    expect(normalizeIndianPhone('9000000101')).toBe('+919000000101');
    expect(normalizeIndianPhone('+91 90000-00101')).toBe('+919000000101');
    expect(normalizeIndianPhone('09000000101')).toBe('+919000000101');
    expect(() => normalizeIndianPhone('12345')).toThrow();

    expect(maskDonorAlias('22222222-2222-4222-8222-222222220101', 'Ravi Teja')).toBe(
      'Verified Donor (R. T.) #2222',
    );
  });
});
