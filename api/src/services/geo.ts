import { LOCALITIES, suggestLanguageForState, type LanguageCode, type LocalitySeed } from '../data/localities';

const EARTH_RADIUS_KM = 6371;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Haversine great-circle distance in kilometers, rounded to 1 decimal place. */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 10) / 10;
}

/** Snap coordinates to a ~1.1 km grid so exact donor home locations are never stored or leaked. */
export function roundPrivacyCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface ResolvedLocation {
  label: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  suggestedLang: LanguageCode;
  source: 'built_in' | 'nominatim';
}

const geocodeCache = new Map<string, ResolvedLocation[]>();

export function searchBuiltInLocalities(queryText: string): ResolvedLocation[] {
  const q = queryText.trim().toLowerCase();
  if (!q) {
    return LOCALITIES.slice(0, 12).map(toResolved('built_in'));
  }

  const matches = LOCALITIES.filter((loc) => {
    if (loc.label.toLowerCase().includes(q)) return true;
    if (loc.city.toLowerCase().includes(q)) return true;
    if (loc.state.toLowerCase().includes(q)) return true;
    return (loc.aliases ?? []).some((a) => a.toLowerCase().includes(q));
  });

  return matches.map(toResolved('built_in'));
}

function toResolved(source: 'built_in' | 'nominatim') {
  return (loc: LocalitySeed): ResolvedLocation => ({
    label: `${loc.label}, ${loc.city}`,
    city: loc.city,
    state: loc.state,
    lat: loc.lat,
    lng: loc.lng,
    suggestedLang: loc.suggestedLang,
    source,
  });
}

export function findNearestLocality(lat: number, lng: number): ResolvedLocation {
  let best = LOCALITIES[0];
  let bestDist = Infinity;
  for (const loc of LOCALITIES) {
    const d = haversineKm(lat, lng, loc.lat, loc.lng);
    if (d < bestDist) {
      bestDist = d;
      best = loc;
    }
  }
  return toResolved('built_in')(best);
}

/**
 * Resolves manual area queries (e.g. "Kondapur" from "Ameerpet").
 * Checks curated local directory first, then falls back to OpenStreetMap Nominatim with caching.
 */
export async function resolveAreaQuery(queryText: string): Promise<ResolvedLocation[]> {
  const builtIn = searchBuiltInLocalities(queryText);
  if (builtIn.length > 0 || !queryText.trim()) {
    return builtIn;
  }

  const cacheKey = queryText.trim().toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached) return cached;

  try {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', `${queryText.trim()}, India`);
    url.searchParams.set('format', 'json');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '5');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': 'Hemohub-Hackathon-POC/1.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{
      display_name: string;
      lat: string;
      lon: string;
      address?: { suburb?: string; city?: string; town?: string; state?: string };
    }>;

    const resolved: ResolvedLocation[] = rows.map((row) => {
      const city = row.address?.city ?? row.address?.town ?? '';
      const state = row.address?.state ?? '';
      const shortName = row.address?.suburb ?? row.display_name.split(',')[0].trim();
      return {
        label: city ? `${shortName}, ${city}` : row.display_name.split(',').slice(0, 2).join(',').trim(),
        city: city || shortName,
        state,
        lat: Number(row.lat),
        lng: Number(row.lon),
        suggestedLang: suggestLanguageForState(state),
        source: 'nominatim',
      };
    });
    geocodeCache.set(cacheKey, resolved);
    return resolved;
  } catch {
    return [];
  }
}
