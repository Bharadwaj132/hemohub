import { ERAKTKOSH_CAMP_SEEDS, type EraktkoshCampSeed } from '../data/eraktkoshCamps';
import { query } from '../db/pool';
import { haversineKm } from './geo';

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface UnifiedBloodCamp {
  id: string;
  organization_id: string | null;
  organization_name: string;
  organization_phone: string;
  title: string;
  locality: string;
  city: string;
  district: string;
  state: string;
  address: string;
  lat: number;
  lng: number;
  starts_at: string;
  ends_at: string;
  time_window: string;
  conducted_by: string;
  organized_by: string;
  contact_phone: string;
  camp_type: string;
  description: string;
  source: 'eraktkosh_mock' | 'hemohub_org';
  is_verified_org: boolean;
  distance_km: number | null;
  google_maps_url: string;
  directions_url: string;
}

export interface CampFilterInput {
  state?: string;
  district?: string;
  q?: string;
  lat?: number;
  lng?: number;
  source?: string;
  referenceDate?: Date;
}

function format12HourTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

function formatTimeWindowIst(startsIso: string | Date, endsIso: string | Date): string {
  const startIst = new Date(new Date(startsIso).getTime() + IST_OFFSET_MS);
  const endIst = new Date(new Date(endsIso).getTime() + IST_OFFSET_MS);
  const startMin = startIst.getUTCHours() * 60 + startIst.getUTCMinutes();
  const endMin = endIst.getUTCHours() * 60 + endIst.getUTCMinutes();
  return `${format12HourTime(startMin)} – ${format12HourTime(endMin)}`;
}

function materializeSeedCamp(seed: EraktkoshCampSeed, referenceDate: Date): UnifiedBloodCamp {
  // Align schedule days to IST midnight relative to referenceDate
  const refIst = new Date(referenceDate.getTime() + IST_OFFSET_MS);
  const midnightIstAsUtc = Date.UTC(refIst.getUTCFullYear(), refIst.getUTCMonth(), refIst.getUTCDate());
  const startTotalMinutes = seed.startHourIst * 60 + seed.startMinuteIst;
  const startMs =
    midnightIstAsUtc + seed.dayOffset * DAY_MS + startTotalMinutes * 60_000 - IST_OFFSET_MS;
  const endMs = startMs + seed.durationMinutes * 60_000;

  return {
    id: seed.id,
    organization_id: seed.organizationId,
    organization_name: seed.conductedBy,
    organization_phone: seed.contactPhone,
    title: seed.campName,
    locality: seed.locality,
    city: seed.district,
    district: seed.district,
    state: seed.state,
    address: seed.address,
    lat: seed.lat,
    lng: seed.lng,
    starts_at: new Date(startMs).toISOString(),
    ends_at: new Date(endMs).toISOString(),
    time_window: `${format12HourTime(startTotalMinutes)} – ${format12HourTime(startTotalMinutes + seed.durationMinutes)}`,
    conducted_by: seed.conductedBy,
    organized_by: seed.organizedBy,
    contact_phone: seed.contactPhone,
    camp_type: seed.campType,
    description: seed.description,
    source: 'eraktkosh_mock',
    is_verified_org: true,
    distance_km: null,
    google_maps_url: `https://www.google.com/maps/search/?api=1&query=${seed.lat},${seed.lng}`,
    directions_url: `https://www.google.com/maps/dir/?api=1&destination=${seed.lat},${seed.lng}`,
  };
}

/**
 * Adapter providing e-RaktKosh Camp Schedule mock entries.
 * Replace internals with a live HTTP client once an official e-RaktKosh API is available.
 */
export function fetchMockEraktkoshCamps(referenceDate: Date = new Date()): UnifiedBloodCamp[] {
  return ERAKTKOSH_CAMP_SEEDS.map((seed) => materializeSeedCamp(seed, referenceDate));
}

export async function listUnifiedCamps(filters: CampFilterInput = {}): Promise<{
  camps: UnifiedBloodCamp[];
  states: string[];
  districts: string[];
  syncMeta: {
    source: 'eraktkosh_mock';
    label: string;
    lastSyncedAt: string;
    mockCount: number;
    orgCount: number;
  };
}> {
  const refDate = filters.referenceDate ?? new Date();
  const dbRows = await query<{
    id: string;
    organization_id: string;
    organization_name: string;
    organization_phone: string;
    org_state: string;
    org_verified: boolean;
    title: string;
    locality: string;
    city: string;
    address: string;
    lat: number;
    lng: number;
    starts_at: string;
    ends_at: string;
    description: string;
    state: string;
    district: string;
    conducted_by: string;
    organized_by: string;
    contact_phone: string;
    camp_type: string;
    source: string;
  }>(
    `SELECT
       c.id,
       c.organization_id,
       o.name AS organization_name,
       o.public_phone AS organization_phone,
       o.state AS org_state,
       o.is_verified AS org_verified,
       c.title,
       c.locality,
       c.city,
       c.address,
       c.lat,
       c.lng,
       c.starts_at,
       c.ends_at,
       c.description,
       c.state,
       c.district,
       c.conducted_by,
       c.organized_by,
       c.contact_phone,
       c.camp_type,
       c.source
     FROM blood_camps c
     JOIN organizations o ON o.id = c.organization_id
     WHERE o.is_active = TRUE AND c.ends_at >= NOW() - INTERVAL '1 day'
     ORDER BY c.starts_at ASC`,
  );

  const orgCamps: UnifiedBloodCamp[] = dbRows.rows.map((r) => ({
    id: r.id,
    organization_id: r.organization_id,
    organization_name: r.organization_name,
    organization_phone: r.contact_phone || r.organization_phone,
    title: r.title,
    locality: r.locality,
    city: r.city,
    district: r.district || r.city,
    state: r.state || r.org_state,
    address: r.address,
    lat: r.lat,
    lng: r.lng,
    starts_at: r.starts_at,
    ends_at: r.ends_at,
    time_window: formatTimeWindowIst(r.starts_at, r.ends_at),
    conducted_by: r.conducted_by || r.organization_name,
    organized_by: r.organized_by || r.organization_name,
    contact_phone: r.contact_phone || r.organization_phone,
    camp_type: r.camp_type || 'Voluntary Camp',
    description: r.description,
    source: r.source === 'eraktkosh_mock' ? 'eraktkosh_mock' : 'hemohub_org',
    is_verified_org: r.org_verified,
    distance_km: null,
    google_maps_url: `https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}`,
    directions_url: `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}`,
  }));

  const mockCamps = fetchMockEraktkoshCamps(refDate);
  const allCombined = [...orgCamps, ...mockCamps];

  const states = [...new Set(allCombined.map((c) => c.state).filter(Boolean))].sort();
  const stateFilter = filters.state?.trim().toLowerCase() ?? '';
  const districtFilter = filters.district?.trim().toLowerCase() ?? '';
  const queryFilter = filters.q?.trim().toLowerCase() ?? '';
  const sourceFilter = filters.source?.trim().toLowerCase() ?? '';
  const hasGps =
    filters.lat !== undefined &&
    filters.lng !== undefined &&
    Number.isFinite(filters.lat) &&
    Number.isFinite(filters.lng);

  const districtsSource = stateFilter
    ? allCombined.filter((c) => c.state.toLowerCase() === stateFilter)
    : allCombined;
  const districts = [...new Set(districtsSource.map((c) => c.district).filter(Boolean))].sort();

  const filtered = allCombined
    .filter((c) => {
      if (stateFilter && c.state.toLowerCase() !== stateFilter) return false;
      if (districtFilter && c.district.toLowerCase() !== districtFilter && c.city.toLowerCase() !== districtFilter) {
        return false;
      }
      if (sourceFilter && c.source.toLowerCase() !== sourceFilter) return false;
      if (queryFilter) {
        const haystack = [
          c.title,
          c.address,
          c.locality,
          c.district,
          c.city,
          c.state,
          c.conducted_by,
          c.organized_by,
          c.camp_type,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(queryFilter)) return false;
      }
      return true;
    })
    .map((c) => ({
      ...c,
      distance_km: hasGps ? haversineKm(filters.lat!, filters.lng!, c.lat, c.lng) : null,
    }))
    .sort((a, b) => {
      if (hasGps && a.distance_km !== null && b.distance_km !== null && a.distance_km !== b.distance_km) {
        return a.distance_km - b.distance_km;
      }
      return new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime();
    });

  return {
    camps: filtered,
    states,
    districts,
    syncMeta: {
      source: 'eraktkosh_mock',
      label: 'e-RaktKosh Portal Directory (Simulated Sync)',
      lastSyncedAt: refDate.toISOString(),
      mockCount: mockCamps.length,
      orgCount: orgCamps.length,
    },
  };
}
