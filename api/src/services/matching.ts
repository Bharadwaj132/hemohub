import { query } from '../db/pool';
import { getCompatibleGroups, type BloodComponent, type BloodGroup } from './compatibility';
import { evaluateDonorEligibility, isAgeEligible, restDaysFor } from './cooldown';
import { haversineKm } from './geo';
import { dispatchNotification } from './notifications';

/** Alert radius per wave: nearest donors first, widening only if needed. */
export const WAVE_RADII_KM = [3, 5, 10, 20, 40] as const;
export const MAX_WAVE = WAVE_RADII_KM.length - 1;
/** A donor gets at most this many request alerts per 7 days. */
export const WEEKLY_ALERT_CAP = 3;
/** Donors alerted per wave at most, nearest first. */
const MAX_ALERTS_PER_WAVE = 100;

export interface BloodRequestRow {
  id: string;
  requester_id: string;
  patient_name: string;
  blood_group: BloodGroup;
  component: BloodComponent;
  units_needed: number;
  units_fulfilled: number;
  urgency: 'NORMAL' | 'URGENT' | 'CRITICAL';
  is_sos: boolean;
  hospital_name: string;
  area_label: string;
  lat: number;
  lng: number;
  notes: string;
  status: 'OPEN' | 'FULFILLED' | 'CANCELLED' | 'EXPIRED';
  wave: number;
  last_wave_at: string;
  is_verified: boolean;
  verified_by_org: string | null;
  verified_at: string | null;
  flagged: boolean;
  flag_reasons: string[];
  closed_at: string | null;
  patient_first_name: string;
  patient_last_name: string;
  attendee_first_name: string;
  attendee_last_name: string;
  attendee_phone: string;
  required_date: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

export async function loadRequest(id: string): Promise<BloodRequestRow | null> {
  const res = await query<BloodRequestRow>('SELECT * FROM blood_requests WHERE id = $1', [id]);
  return res.rows[0] ?? null;
}

/**
 * Requests widen 3 → 5 → 10 → 20 → 40 km (the requester's mobile is OTP-verified).
 * Requests flagged for money or phone numbers stay with the nearest donors until a blood centre verifies them.
 */
export function maxAllowedWave(r: Pick<BloodRequestRow, 'is_verified' | 'is_sos' | 'flagged'>): number {
  if (r.is_verified) return MAX_WAVE;
  return r.flagged ? 0 : MAX_WAVE;
}

export function canExpand(r: BloodRequestRow): boolean {
  return r.status === 'OPEN' && r.wave < maxAllowedWave(r);
}

interface Candidate {
  user_id: string;
  phone: string;
  blood_group: string;
  lat: number;
  lng: number;
  last_donation_date: string | null;
  birth_year: number | null;
  sex: 'M' | 'F' | null;
  alerts_this_week: number;
}

/** Eligible, compatible, available, unblocked donors not yet contacted for this request. */
async function findCandidates(r: BloodRequestRow, radiusKm: number): Promise<(Candidate & { distanceKm: number })[]> {
  const groups = getCompatibleGroups(r.blood_group, r.component, true);
  const res = await query<Candidate>(
    `SELECT dp.user_id, u.phone, dp.blood_group, dp.lat, dp.lng, dp.last_donation_date, dp.birth_year, dp.sex,
            (SELECT COUNT(*)::int FROM blood_request_responses x
              WHERE x.donor_id = dp.user_id AND x.self_initiated = FALSE
                AND x.created_at > NOW() - INTERVAL '7 days') AS alerts_this_week
     FROM donor_profiles dp
     JOIN users u ON u.id = dp.user_id
     WHERE u.is_active = TRUE
       AND dp.is_available = TRUE
       AND dp.blood_group = ANY($1::text[])
       AND dp.user_id <> $2
       AND NOT EXISTS (SELECT 1 FROM blood_request_responses brr WHERE brr.request_id = $3 AND brr.donor_id = dp.user_id)
       AND NOT EXISTS (
         SELECT 1 FROM user_blocks b
         WHERE (b.blocker_id = $2 AND b.blocked_id = dp.user_id) OR (b.blocker_id = dp.user_id AND b.blocked_id = $2)
       )`,
    [groups, r.requester_id, r.id],
  );

  return res.rows
    .map((c) => ({ ...c, distanceKm: haversineKm(r.lat, r.lng, c.lat, c.lng) }))
    .filter((c) => c.distanceKm <= radiusKm)
    .filter((c) => c.alerts_this_week < WEEKLY_ALERT_CAP)
    .filter((c) => isAgeEligible(c.birth_year))
    .filter((c) => evaluateDonorEligibility(c.last_donation_date, new Date(), restDaysFor(c.sex)).isEligible)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, MAX_ALERTS_PER_WAVE);
}

function waveForDistance(km: number): number {
  const idx = WAVE_RADII_KM.findIndex((r) => km <= r);
  return idx === -1 ? MAX_WAVE : idx;
}

/** Sends alerts to new donors up to the radius of `wave`. Returns how many donors were alerted. */
export async function alertDonorsUpToWave(r: BloodRequestRow, wave: number): Promise<number> {
  const radius = WAVE_RADII_KM[Math.min(wave, MAX_WAVE)];
  const candidates = await findCandidates(r, radius);
  const unitsLeft = Math.max(1, r.units_needed - r.units_fulfilled);
  const label = r.is_sos ? 'SOS' : r.urgency;

  for (const c of candidates) {
    const inserted = await query<{ id: string }>(
      `INSERT INTO blood_request_responses (request_id, donor_id, wave, distance_km, status)
       VALUES ($1, $2, $3, $4, 'ALERTED')
       ON CONFLICT (request_id, donor_id) DO NOTHING
       RETURNING id`,
      [r.id, c.user_id, waveForDistance(c.distanceKm), c.distanceKm],
    );
    if (!inserted.rows[0]) continue;
    await dispatchNotification({
      userId: c.user_id,
      recipientPhone: c.phone,
      channels: ['IN_APP', 'SMS_SIM'],
      kind: 'BLOOD_REQUEST_ALERT',
      title: `${label}: ${r.blood_group} blood needed ${c.distanceKm} km away`,
      body: `${unitsLeft} unit(s) at ${r.hospital_name}. Open Hemohub to answer: share number, keep private, or can't donate.`,
      actionUrl: '/donor',
      metadata: { bloodRequestId: r.id, bloodGroup: r.blood_group },
    });
  }
  return candidates.length;
}

/** Moves the request to its next wave (or straight to `targetWave`) and alerts new donors. */
export async function expandWave(r: BloodRequestRow, targetWave?: number): Promise<{ wave: number; alerted: number }> {
  const next = Math.min(targetWave ?? r.wave + 1, maxAllowedWave(r));
  await query(`UPDATE blood_requests SET wave = $1, last_wave_at = NOW(), updated_at = NOW() WHERE id = $2`, [next, r.id]);
  const alerted = await alertDonorsUpToWave({ ...r, wave: next }, next);
  return { wave: next, alerted };
}

/** Blood centres with compatible stock, nearest first, showing when each figure last changed. */
export async function findNearbyStock(
  lat: number,
  lng: number,
  bloodGroup: BloodGroup,
  component: BloodComponent,
  radiusKm = 40,
) {
  const groups = getCompatibleGroups(bloodGroup, component, true);
  const res = await query<{
    organization_id: string;
    name: string;
    locality: string;
    city: string;
    public_phone: string;
    lat: number;
    lng: number;
    blood_group: string;
    component: string;
    units_available: number;
    updated_at: string;
  }>(
    `SELECT o.id AS organization_id, o.name, o.locality, o.city, o.public_phone, o.lat, o.lng,
            bi.blood_group, bi.component, bi.units_available, bi.updated_at
     FROM blood_inventory bi
     JOIN organizations o ON o.id = bi.organization_id
     WHERE o.is_active = TRUE AND bi.units_available > 0
       AND bi.blood_group = ANY($1::text[]) AND bi.component = $2`,
    [groups, component],
  );

  const byOrg = new Map<
    string,
    {
      organizationId: string;
      name: string;
      locality: string;
      city: string;
      publicPhone: string;
      distanceKm: number;
      totalUnits: number;
      lastUpdated: string;
      groups: { bloodGroup: string; units: number }[];
    }
  >();
  for (const row of res.rows) {
    const distanceKm = haversineKm(lat, lng, row.lat, row.lng);
    if (distanceKm > radiusKm) continue;
    let entry = byOrg.get(row.organization_id);
    if (!entry) {
      entry = {
        organizationId: row.organization_id,
        name: row.name,
        locality: row.locality,
        city: row.city,
        publicPhone: row.public_phone,
        distanceKm,
        totalUnits: 0,
        lastUpdated: row.updated_at,
        groups: [],
      };
      byOrg.set(row.organization_id, entry);
    }
    entry.totalUnits += row.units_available;
    entry.groups.push({ bloodGroup: row.blood_group, units: row.units_available });
    if (new Date(row.updated_at) > new Date(entry.lastUpdated)) entry.lastUpdated = row.updated_at;
  }
  return [...byOrg.values()].sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 8);
}

/** Tells blood-centre admins within `radiusKm` about an SOS. */
export async function alertNearbyCentres(r: BloodRequestRow, radiusKm = 40): Promise<number> {
  const res = await query<{ user_id: string; phone: string; lat: number; lng: number; name: string }>(
    `SELECT DISTINCT oa.user_id, u.phone, o.lat, o.lng, o.name
     FROM organization_admins oa
     JOIN organizations o ON o.id = oa.organization_id
     JOIN users u ON u.id = oa.user_id
     WHERE o.is_active = TRUE AND u.is_active = TRUE`,
  );
  const notified = new Set<string>();
  for (const row of res.rows) {
    if (notified.has(row.user_id)) continue;
    if (haversineKm(r.lat, r.lng, row.lat, row.lng) > radiusKm) continue;
    notified.add(row.user_id);
    await dispatchNotification({
      userId: row.user_id,
      recipientPhone: row.phone,
      channels: ['IN_APP', 'SMS_SIM'],
      kind: 'SOS_CENTRE_ALERT',
      title: `SOS: ${r.blood_group} needed at ${r.hospital_name}`,
      body: `${r.units_needed} unit(s), critical. Check your stock and verify the request in the Blood Bank Portal.`,
      actionUrl: '/org',
      metadata: { bloodRequestId: r.id },
    });
  }
  return notified.size;
}

/** Auto-widen open requests whose current wave has gone quiet, and expire old requests. */
export async function runWaveTick(intervalSeconds: number): Promise<void> {
  await query(
    `UPDATE blood_requests SET status = 'EXPIRED', closed_at = NOW(), updated_at = NOW()
     WHERE status = 'OPEN' AND expires_at <= NOW()`,
  );

  const res = await query<BloodRequestRow & { accepted: number }>(
    `SELECT br.*,
            (SELECT COUNT(*)::int FROM blood_request_responses x
              WHERE x.request_id = br.id AND x.status IN ('ACCEPTED_SHARE', 'ACCEPTED_PRIVATE')) AS accepted
     FROM blood_requests br
     WHERE br.status = 'OPEN'
       AND br.last_wave_at <= NOW() - make_interval(secs => CASE WHEN br.urgency = 'NORMAL' THEN $1 * 2 ELSE $1 END)`,
    [intervalSeconds],
  );
  for (const r of res.rows) {
    if (r.accepted >= r.units_needed - r.units_fulfilled) continue;
    if (!canExpand(r)) continue;
    await expandWave(r);
  }
}
