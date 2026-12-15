const VIEWER_COORDS_KEY = 'hemohub_viewer_coords';
export const VIEWER_COORDS_EVENT = 'hemohub:viewer-location';

export interface ViewerCoords {
  lat: number;
  lng: number;
}

export function getStoredViewerCoords(): ViewerCoords | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(VIEWER_COORDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ViewerCoords>;
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lng === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng)
    ) {
      return { lat: parsed.lat, lng: parsed.lng };
    }
  } catch {
    // Ignore storage restriction errors
  }
  return null;
}

export function saveViewerCoords(lat: number, lng: number): void {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
  const rounded = { lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) };
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(VIEWER_COORDS_KEY, JSON.stringify(rounded));
    window.dispatchEvent(new CustomEvent<ViewerCoords>(VIEWER_COORDS_EVENT, { detail: rounded }));
  } catch {
    // Ignore storage restriction errors
  }
}

/**
 * Checks geolocation only when permission has already been granted so visiting pages
 * never triggers an unsolicited browser location prompt.
 */
export async function readGrantedGpsCoords(): Promise<ViewerCoords | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation || !navigator.permissions?.query) {
    return null;
  }
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' });
    if (status.state !== 'granted') return null;
    return await new Promise<ViewerCoords | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: Number(pos.coords.latitude.toFixed(4)),
            lng: Number(pos.coords.longitude.toFixed(4)),
          };
          saveViewerCoords(coords.lat, coords.lng);
          resolve(coords);
        },
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 6000 },
      );
    });
  } catch {
    return null;
  }
}
