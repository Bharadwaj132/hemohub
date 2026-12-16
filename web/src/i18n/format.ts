import type { TFunction } from 'i18next';
import type { LanguageCode } from './index';

const DATE_LOCALES: Record<LanguageCode | string, string> = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
  kn: 'kn-IN',
};

/**
 * Returns the BCP 47 locale tag corresponding to the active app language.
 */
export function getDateLocale(lang?: string): string {
  const base = (lang ?? 'en').split('-')[0];
  return DATE_LOCALES[base] ?? 'en-IN';
}

/**
 * Formats an ISO timestamp into a localized relative time string.
 */
export function formatTimeAgo(iso: string, t: TFunction): string {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 2) return t('common.justNow');
  if (mins < 60) return t('common.minAgo', { count: mins });
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return t('common.hoursAgo', { count: hrs });
  return t('common.daysAgo', { count: Math.round(hrs / 24) });
}

const COMPONENT_KEY_MAP: Record<string, string> = {
  WB: 'enums.components.WB',
  PRBC: 'enums.components.PRBC',
  FFP: 'enums.components.FFP',
  PLATELETS: 'enums.components.PLATELETS',
};

/**
 * Translates a blood component enum (`WB`, `PRBC`, `FFP`, `PLATELETS`).
 */
export function translateComponent(component: string, t: TFunction, full = false): string {
  if (full && component === 'PRBC') {
    return t('enums.components.PRBC_FULL');
  }
  const key = COMPONENT_KEY_MAP[component];
  return key ? t(key) : component;
}

const STATUS_KEY_MAP: Record<string, string> = {
  OPEN: 'enums.statuses.OPEN',
  FULFILLED: 'enums.statuses.FULFILLED',
  CANCELLED: 'enums.statuses.CANCELLED',
  EXPIRED: 'enums.statuses.EXPIRED',
  PENDING: 'enums.statuses.PENDING',
  APPROVED: 'enums.statuses.APPROVED',
  REJECTED: 'enums.statuses.REJECTED',
  REVOKED: 'enums.statuses.REVOKED',
  COMPLETED: 'enums.statuses.COMPLETED',
  ALERTED: 'enums.statuses.ALERTED',
  ACCEPTED_SHARE: 'enums.statuses.ACCEPTED_SHARE',
  ACCEPTED_PRIVATE: 'enums.statuses.ACCEPTED_PRIVATE',
  DECLINED: 'enums.statuses.DECLINED',
  WITHDRAWN: 'enums.statuses.WITHDRAWN',
  RECORDED: 'enums.statuses.RECORDED',
};

/**
 * Translates any request, consent, dispatch, or verification status code.
 */
export function translateStatus(status: string, t: TFunction): string {
  const key = STATUS_KEY_MAP[status];
  return key ? t(key) : status;
}

const URGENCY_KEY_MAP: Record<string, string> = {
  SOS: 'enums.urgencies.SOS',
  CRITICAL: 'enums.urgencies.CRITICAL',
  URGENT: 'enums.urgencies.URGENT',
  NORMAL: 'enums.urgencies.NORMAL',
};

/**
 * Translates a request urgency level (`SOS`, `CRITICAL`, `URGENT`, `NORMAL`).
 */
export function translateUrgency(urgency: string, isSos: boolean | undefined, t: TFunction): string {
  if (isSos) return t('enums.urgencies.SOS');
  const key = URGENCY_KEY_MAP[urgency];
  return key ? t(key) : urgency;
}

const TIER_KEY_MAP: Record<string, string> = {
  NEW_DONOR: 'enums.tiers.NEW_DONOR',
  FIRST_DROP: 'enums.tiers.FIRST_DROP',
  BRONZE_LIFESAVER: 'enums.tiers.BRONZE_LIFESAVER',
  SILVER_GUARDIAN: 'enums.tiers.SILVER_GUARDIAN',
  GOLD_HERO: 'enums.tiers.GOLD_HERO',
};

/**
 * Translates a donor milestone tier code.
 */
export function translateTier(tier: string, t: TFunction): string {
  const key = TIER_KEY_MAP[tier];
  return key ? t(key) : tier;
}

const ORG_KIND_KEY_MAP: Record<string, string> = {
  BLOOD_BANK: 'enums.orgKinds.BLOOD_BANK',
  HOSPITAL_BLOOD_CENTRE: 'enums.orgKinds.HOSPITAL_BLOOD_CENTRE',
};

/**
 * Translates an organization kind enum (`BLOOD_BANK`, `HOSPITAL_BLOOD_CENTRE`).
 */
export function translateOrgKind(kind: string, t: TFunction): string {
  const key = ORG_KIND_KEY_MAP[kind];
  return key ? t(key) : kind;
}

const REPORT_REASON_KEY_MAP: Record<string, string> = {
  ASKED_FOR_MONEY: 'enums.reportReasons.ASKED_FOR_MONEY',
  FAKE_REQUEST: 'enums.reportReasons.FAKE_REQUEST',
  ABUSIVE: 'enums.reportReasons.ABUSIVE',
  SPAM: 'enums.reportReasons.SPAM',
  OTHER: 'enums.reportReasons.OTHER',
};

/**
 * Translates a moderation report reason enum.
 */
export function translateReportReason(reason: string, t: TFunction): string {
  const key = REPORT_REASON_KEY_MAP[reason];
  return key ? t(key) : reason;
}

const FLAG_REASON_KEY_MAP: Record<string, string> = {
  MONEY: 'enums.flagReasons.MONEY',
  PHONE: 'enums.flagReasons.PHONE',
};

/**
 * Translates an automatic safety flag reason (`MONEY`, `PHONE`).
 */
export function translateFlagReason(reason: string, t: TFunction): string {
  const key = FLAG_REASON_KEY_MAP[reason];
  return key ? t(key) : reason;
}

const CONDITION_KEY_MAP: Record<string, string> = {
  THALASSEMIA: 'enums.conditions.THALASSEMIA',
  SICKLE_CELL: 'enums.conditions.SICKLE_CELL',
  APLASTIC_ANEMIA: 'enums.conditions.APLASTIC_ANEMIA',
  DIALYSIS: 'enums.conditions.DIALYSIS',
  OTHER: 'enums.conditions.OTHER',
};

/**
 * Translates a recurring transfusion condition enum.
 */
export function translateCondition(condition: string, t: TFunction): string {
  const key = CONDITION_KEY_MAP[condition];
  return key ? t(key) : condition;
}

const API_ERROR_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  [/invalid otp/i, 'errors.invalidOtp'],
  [/otp has expired/i, 'errors.expiredOtp'],
  [/no active otp/i, 'errors.noActiveOtp'],
  [/too many failed otp/i, 'errors.tooManyOtp'],
  [/not authorized for super admin/i, 'errors.notSuperAdmin'],
  [/super admin.*(?:restricted|portal)/i, 'errors.superAdminRestrictedPortal'],
  [/not assigned to any blood bank/i, 'errors.notOrgAdmin'],
  [/account is suspended/i, 'errors.accountSuspended'],
  [/10-digit indian mobile/i, 'errors.invalidPhone'],
  [/currently marked unavailable/i, 'errors.donorUnavailable'],
  [/90-day|cooldown/i, 'errors.inCooldown'],
  [/register as a donor first/i, 'errors.notRegisteredDonor'],
  [/not found/i, 'errors.requestNotFound'],
  [/single-donor.*removed|retired/i, 'errors.singleDonorRemoved'],
  [/critical or sos emergency/i, 'errors.emergencyOnlyShare'],
  [/explicit consent is required/i, 'errors.consentRequired'],
];

/**
 * Maps known English API error messages to localized error keys with a fallback.
 */
export function translateApiError(
  err: unknown,
  t: TFunction,
  fallbackKey = 'errors.generic',
): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return t(fallbackKey);
  for (const [pattern, key] of API_ERROR_PATTERNS) {
    if (pattern.test(raw)) return t(key);
  }
  return fallbackKey !== 'errors.generic' ? t(fallbackKey) : raw;
}
