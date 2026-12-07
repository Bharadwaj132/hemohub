/** Normalizes Indian mobile numbers to E.164 (+91XXXXXXXXXX). */
export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  let tenDigits = digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    tenDigits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    tenDigits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(tenDigits)) {
    throw new Error('Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.');
  }
  return `+91${tenDigits}`;
}

export function maskPhone(phone: string): string {
  if (phone.length < 6) return '******';
  return `${phone.slice(0, 4)}****${phone.slice(-2)}`;
}

export function maskDonorAlias(userId: string, fullName?: string | null): string {
  const shortId = userId.replace(/-/g, '').slice(0, 4).toUpperCase();
  if (!fullName || !fullName.trim()) {
    return `Donor #${shortId}`;
  }
  const parts = fullName.trim().split(/\s+/);
  const initials = parts.map((p) => `${p[0]?.toUpperCase() ?? ''}.`).join(' ');
  return `Verified Donor (${initials}) #${shortId}`;
}
