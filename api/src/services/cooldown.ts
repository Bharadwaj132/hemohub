export const COOLDOWN_DAYS = 90;
export const COOLDOWN_DAYS_FEMALE = 120;
export const MIN_DONOR_AGE = 18;
export const MAX_DONOR_AGE = 65;

/** Whole-blood rest period: 90 days for men, 120 days for women (90 when unknown). */
export function restDaysFor(sex: 'M' | 'F' | null | undefined): number {
  return sex === 'F' ? COOLDOWN_DAYS_FEMALE : COOLDOWN_DAYS;
}

/** Age gate 18–65. Unknown birth year is not blocked; the blood centre confirms at donation. */
export function isAgeEligible(birthYear: number | null | undefined, referenceDate: Date = new Date()): boolean {
  if (!birthYear) return true;
  const age = referenceDate.getUTCFullYear() - birthYear;
  return age >= MIN_DONOR_AGE && age <= MAX_DONOR_AGE;
}

export interface EligibilityStatus {
  isEligible: boolean;
  daysSinceLastDonation: number | null;
  daysRemaining: number;
  nextEligibleDate: string | null;
}

export interface StarTier {
  stars: number;
  tier: 'NEW_DONOR' | 'FIRST_DROP' | 'BRONZE_LIFESAVER' | 'SILVER_GUARDIAN' | 'GOLD_HERO';
  livesImpacted: number;
}

export function parseIsoDateUtc(value: string | Date): Date {
  if (value instanceof Date) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatUtcIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Computes whether a donor is past the mandatory 3-month (90-day) cooldown period.
 * Donors who donated within the last 90 days are excluded from search recommendations.
 */
export function evaluateDonorEligibility(
  lastDonationDate: string | Date | null | undefined,
  referenceDate: Date = new Date(),
  cooldownDays: number = COOLDOWN_DAYS,
): EligibilityStatus {
  if (!lastDonationDate) {
    return {
      isEligible: true,
      daysSinceLastDonation: null,
      daysRemaining: 0,
      nextEligibleDate: null,
    };
  }

  const last = parseIsoDateUtc(lastDonationDate);
  const today = parseIsoDateUtc(referenceDate);
  const diffDays = Math.floor((today.getTime() - last.getTime()) / (24 * 60 * 60 * 1000));
  const next = new Date(last.getTime() + cooldownDays * 24 * 60 * 60 * 1000);
  const remaining = Math.max(0, cooldownDays - diffDays);

  return {
    isEligible: diffDays >= cooldownDays,
    daysSinceLastDonation: diffDays,
    daysRemaining: remaining,
    nextEligibleDate: formatUtcIsoDate(next),
  };
}

export function computeStarTier(donationCount: number): StarTier {
  const count = Math.max(0, donationCount);
  let tier: StarTier['tier'] = 'NEW_DONOR';
  if (count >= 10) tier = 'GOLD_HERO';
  else if (count >= 5) tier = 'SILVER_GUARDIAN';
  else if (count >= 3) tier = 'BRONZE_LIFESAVER';
  else if (count >= 1) tier = 'FIRST_DROP';

  return {
    stars: count,
    tier,
    livesImpacted: count * 3,
  };
}
