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
const reverseGeocodeCache = new Map<string, ResolvedLocation>();
const NOMINATIM_HEADERS = { 'User-Agent': 'Hemohub-Hackathon-POC/1.0' };
const MAX_LOCALITY_FALLBACK_KM = 50;

interface NominatimAddress {
  neighbourhood?: string;
  quarter?: string;
  suburb?: string;
  town?: string;
  village?: string;
  hamlet?: string;
  city_district?: string;
  city?: string;
  state_district?: string;
  county?: string;
  state?: string;
}

interface NominatimRow {
  display_name?: string;
  lat?: string;
  lon?: string;
  error?: string;
  address?: NominatimAddress;
}

async function fetchNominatimJson<T>(
  endpoint: 'search' | 'reverse',
  params: Record<string, string>,
  timeoutMs = 3500,
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = new URL(`https://nominatim.openstreetmap.org/${endpoint}`);
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
    const res = await fetch(url.toString(), {
      headers: NOMINATIM_HEADERS,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isGenericWardOrZone(value?: string): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return /^(ward|zone)\b/i.test(trimmed) || /\bward$/i.test(trimmed);
}

/** Build a human-readable ResolvedLocation from a Nominatim reverse-geocode payload. */
export function formatNominatimReverseLocation(
  row: NominatimRow,
  lat: number,
  lng: number,
): ResolvedLocation | null {
  if (row.error || (!row.address && !row.display_name)) {
    return null;
  }
  const addr = row.address ?? {};
  const state = addr.state?.trim() ?? '';
  const cleanSuburb = !isGenericWardOrZone(addr.suburb) ? addr.suburb?.trim() : undefined;
  const area =
    cleanSuburb ??
    addr.neighbourhood?.trim() ??
    addr.quarter?.trim() ??
    addr.suburb?.trim() ??
    addr.village?.trim() ??
    addr.hamlet?.trim() ??
    addr.town?.trim() ??
    addr.city_district?.trim();

  const districtName = addr.state_district?.replace(/\s+District$/i, '').trim();
  const rawCity =
    addr.city?.trim() ??
    addr.town?.trim() ??
    (districtName && districtName !== area ? districtName : undefined) ??
    (addr.village?.trim() && addr.village.trim() !== area ? addr.village.trim() : undefined) ??
    addr.county?.trim() ??
    '';

  let label = '';
  if (area && rawCity && area.toLowerCase() !== rawCity.toLowerCase()) {
    label = `${area}, ${rawCity}`;
  } else if (rawCity && state && rawCity.toLowerCase() !== state.toLowerCase()) {
    label = `${rawCity}, ${state}`;
  } else {
    label = area || rawCity || state || row.display_name?.split(',').slice(0, 2).join(',').trim() || '';
  }

  if (!label) return null;

  return {
    label,
    city: rawCity || area || state,
    state,
    lat,
    lng,
    suggestedLang: suggestLanguageForState(state),
    source: 'nominatim',
  };
}

export function searchBuiltInLocalities(queryText: string): ResolvedLocation[] {
  const q = queryText.trim().toLowerCase();
  if (!q) {
    return LOCALITIES.slice(0, 12).map(toResolved('built_in'));
  }

  const matches = LOCALITIES.filter((loc) => {
    if (loc.label.toLowerCase().includes(q)) return true;
    if (`${loc.label}, ${loc.city}`.toLowerCase().includes(q)) return true;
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
 * Resolves GPS coordinates to a human-readable locality/city via Nominatim reverse geocoding,
 * falling back to the nearest curated locality when within 50 km or formatted coordinates otherwise.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<ResolvedLocation> {
  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const cached = reverseGeocodeCache.get(cacheKey);
  if (cached) {
    return { ...cached, lat, lng };
  }

  const row = await fetchNominatimJson<NominatimRow>('reverse', {
    lat: String(lat),
    lon: String(lng),
    format: 'json',
    addressdetails: '1',
    zoom: '16',
    'accept-language': 'en',
  });

  if (row) {
    const formatted = formatNominatimReverseLocation(row, lat, lng);
    if (formatted) {
      reverseGeocodeCache.set(cacheKey, formatted);
      return formatted;
    }
  }

  const nearest = findNearestLocality(lat, lng);
  if (haversineKm(lat, lng, nearest.lat, nearest.lng) <= MAX_LOCALITY_FALLBACK_KM) {
    return { ...nearest, lat, lng };
  }

  const coordLabel = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  return {
    label: coordLabel,
    city: coordLabel,
    state: '',
    lat,
    lng,
    suggestedLang: 'en',
    source: 'built_in',
  };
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

  const rows = await fetchNominatimJson<NominatimRow[]>('search', {
    q: `${queryText.trim()}, India`,
    format: 'json',
    addressdetails: '1',
    limit: '5',
    'accept-language': 'en',
  });

  if (!rows) return [];

  const resolved: ResolvedLocation[] = rows
    .filter((row) => row.lat !== undefined && row.lon !== undefined && row.display_name)
    .map((row) => {
      const city = row.address?.city ?? row.address?.town ?? '';
      const state = row.address?.state ?? '';
      const shortName = row.address?.suburb ?? row.display_name!.split(',')[0].trim();
      return {
        label: city ? `${shortName}, ${city}` : row.display_name!.split(',').slice(0, 2).join(',').trim(),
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
}
