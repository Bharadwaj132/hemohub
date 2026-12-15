export const MONEY_HINT =
  /₹|\brs\.?\s*\d|\brupees?\b|\bmoney\b|\bcash\b|\bpay(ment|ing|ed)?\b|\bpaid\b|\bupi\b|\bpaytm\b|\bg\s?pay\b/i;

export const PHONE_HINT = /(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/;

export function hasFlaggedText(text: string): boolean {
  return MONEY_HINT.test(text) || PHONE_HINT.test(text);
}

export function todayIso(): string {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
