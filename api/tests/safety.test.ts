import { describe, expect, it } from 'vitest';
import { evaluateDonorEligibility, isAgeEligible, restDaysFor } from '../src/services/cooldown';
import { isEmergencyRequest, maxAllowedWave, WAVE_RADII_KM } from '../src/services/matching';
import { detectFlags } from '../src/services/safety';

describe('Blood request rules', () => {
  it('uses 90-day rest for men and 120-day rest for women', () => {
    const ref = new Date('2026-12-01T00:00:00Z');
    expect(restDaysFor('M')).toBe(90);
    expect(restDaysFor('F')).toBe(120);
    expect(evaluateDonorEligibility('2026-08-20', ref, restDaysFor('M')).isEligible).toBe(true);
    expect(evaluateDonorEligibility('2026-08-20', ref, restDaysFor('F')).isEligible).toBe(false);
  });

  it('only lets 18–65 year olds donate (unknown age is left to the centre)', () => {
    const ref = new Date('2026-12-01T00:00:00Z');
    expect(isAgeEligible(2010, ref)).toBe(false);
    expect(isAgeEligible(2000, ref)).toBe(true);
    expect(isAgeEligible(1955, ref)).toBe(false);
    expect(isAgeEligible(null, ref)).toBe(true);
  });

  it('flags money mentions and phone numbers', () => {
    expect(detectFlags('Will pay ₹5000 for O+')).toContain('MONEY_MENTION');
    expect(detectFlags('call 9876543210 now')).toContain('PHONE_NUMBER');
    expect(detectFlags('Need 2 units for surgery at 9 am')).toEqual([]);
  });

  it('widens waves 3→40 km unless flagged and unverified', () => {
    expect(WAVE_RADII_KM).toEqual([3, 5, 10, 20, 40]);
    expect(maxAllowedWave({ is_verified: false, is_sos: false, flagged: false })).toBe(4);
    expect(maxAllowedWave({ is_verified: false, is_sos: false, flagged: true })).toBe(0);
    expect(maxAllowedWave({ is_verified: true, is_sos: false, flagged: true })).toBe(4);
    expect(maxAllowedWave({ is_verified: false, is_sos: true, flagged: false })).toBe(4);
    expect(maxAllowedWave({ is_verified: false, is_sos: true, flagged: true })).toBe(0);
  });

  it('classifies only CRITICAL or SOS requests as emergency situations', () => {
    expect(isEmergencyRequest({ urgency: 'NORMAL', is_sos: false })).toBe(false);
    expect(isEmergencyRequest({ urgency: 'URGENT', is_sos: false })).toBe(false);
    expect(isEmergencyRequest({ urgency: 'CRITICAL', is_sos: false })).toBe(true);
    expect(isEmergencyRequest({ urgency: 'URGENT', is_sos: true })).toBe(true);
    expect(isEmergencyRequest({ urgency: 'CRITICAL', isSos: false })).toBe(true);
  });
});
