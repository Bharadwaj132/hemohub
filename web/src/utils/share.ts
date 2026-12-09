export function mapsUrl(hospital: string, area: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${hospital} ${area}`.trim())}`;
}

/** Shares the public request page (native share sheet, else WhatsApp). */
export async function shareRequest(id: string, text: string) {
  const url = `${window.location.origin}/r/${id}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Hemohub blood request', text, url });
      return;
    } catch {
      /* user closed the share sheet */
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, '_blank', 'noopener');
}
