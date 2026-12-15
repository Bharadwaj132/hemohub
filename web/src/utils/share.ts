export function mapsUrl(hospital: string, area: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${hospital} ${area}`.trim())}`;
}

export function buildPublicRequestUrl(id: string): string {
  if (typeof window === 'undefined') return `/r/${id}`;
  return `${window.location.origin}/r/${id}`;
}

export function buildWhatsappShareUrl(id: string, text: string): string {
  const url = buildPublicRequestUrl(id);
  return `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
}

export function buildSmsShareUrl(id: string, text: string): string {
  const url = buildPublicRequestUrl(id);
  return `sms:?body=${encodeURIComponent(`${text} ${url}`)}`;
}

export function canUseNativeShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function copyRequestLink(id: string): Promise<boolean> {
  const url = buildPublicRequestUrl(id);
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    /* ignore clipboard permission denial */
  }
  return false;
}

/** Shares the public request page (native share sheet, else WhatsApp). */
export async function shareRequest(id: string, text: string, title = 'Hemohub') {
  const url = buildPublicRequestUrl(id);
  if (canUseNativeShare()) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch {
      /* user closed the share sheet */
    }
  }
  window.open(buildWhatsappShareUrl(id, text), '_blank', 'noopener');
}
