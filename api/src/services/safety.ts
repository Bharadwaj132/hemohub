/**
 * Anti-broker guardrails: flag text that mentions money or carries a phone number.
 * Blood is never sold on Hemohub; such requests are held to the nearest wave
 * until a blood centre verifies them, and chat messages show a warning.
 */

const MONEY_PATTERNS: RegExp[] = [
  /₹/,
  /\brs\.?\s*\d/i,
  /\binr\b/i,
  /\brupees?\b/i,
  /\bmoney\b/i,
  /\bcash\b/i,
  /\bpay(ment|ing|ed)?\b/i,
  /\bpaid\b/i,
  /\bfees?\b/i,
  /\bcharges?\b/i,
  /\bamount\b/i,
  /\breward\b/i,
  /\bupi\b/i,
  /\bg\s?pay\b/i,
  /\bphone\s?pe\b/i,
  /\bpaytm\b/i,
  /\d+\s?k\b/i,
];

const PHONE_PATTERN = /(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/;

export type FlagReason = 'MONEY_MENTION' | 'PHONE_NUMBER';

export function detectFlags(...texts: (string | null | undefined)[]): FlagReason[] {
  const joined = texts.filter(Boolean).join(' \n ');
  const reasons: FlagReason[] = [];
  if (MONEY_PATTERNS.some((re) => re.test(joined))) reasons.push('MONEY_MENTION');
  if (PHONE_PATTERN.test(joined)) reasons.push('PHONE_NUMBER');
  return reasons;
}
