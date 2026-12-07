export const COOLDOWN_DAYS = 90;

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

function parseIsoDateUtc(value: string | Date): Date {
  if (value instanceof Date) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Computes whether a donor is past the mandatory 3-month (90-day) cooldown period.
 * Donors who donated within the last 90 days are excluded from search recommendations.
 */
export function evaluateDonorEligibility(
  lastDonationDate: string | Date | null | undefined,
  referenceDate: Date = new Date(),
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
  const next = new Date(last.getTime() + COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
  const remaining = Math.max(0, COOLDOWN_DAYS - diffDays);

  return {
    isEligible: diffDays >= COOLDOWN_DAYS,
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
