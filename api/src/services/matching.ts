import { query } from '../db/pool';
import { getCompatibleGroups, type BloodComponent, type BloodGroup } from './compatibility';
import { evaluateDonorEligibility, isAgeEligible, restDaysFor } from './cooldown';
import { haversineKm } from './geo';
import { dispatchNotification } from './notifications';
import { broadcastPublicEvent } from '../ws/hub';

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
  recurring_registration_id: string | null;
  target_donor_id: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

export async function loadRequest(id: string): Promise<BloodRequestRow | null> {
  const res = await query<BloodRequestRow>('SELECT * FROM blood_requests WHERE id = $1', [id]);
  return res.rows[0] ?? null;
}

export function isEmergencyRequest(
  r: { urgency: string; is_sos?: boolean; isSos?: boolean },
): boolean {
  return r.urgency === 'CRITICAL' || Boolean(r.is_sos ?? r.isSos);
}

/**
 * Requests widen 3 → 5 → 10 → 20 → 40 km (the requester's mobile is OTP-verified).
 * Requests flagged for money or phone numbers stay with the nearest donors until a blood centre verifies them.
 */
export function maxAllowedWave(
  r: Pick<BloodRequestRow, 'is_verified' | 'is_sos' | 'flagged' | 'target_donor_id'>,
): number {
  if (r.target_donor_id) return 0;
  if (r.is_verified) return MAX_WAVE;
  return r.flagged ? 0 : MAX_WAVE;
}

export function canExpand(
  r: Pick<BloodRequestRow, 'status' | 'wave' | 'is_verified' | 'is_sos' | 'flagged' | 'target_donor_id'>,
): boolean {
  if (r.target_donor_id) return false;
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
  supports_recurring: boolean;
  alerts_this_week: number;
  last_schedule_alert_at: string | null;
}

/** Eligible, compatible, available, unblocked donors not yet contacted for this request. */
async function findCandidates(r: BloodRequestRow, radiusKm: number): Promise<(Candidate & { distanceKm: number })[]> {
  const groups = getCompatibleGroups(r.blood_group, r.component, true);
  const res = await query<Candidate>(
    `SELECT dp.user_id, u.phone, dp.blood_group, dp.lat, dp.lng, dp.last_donation_date, dp.birth_year, dp.sex,
            dp.supports_recurring,
            (SELECT COUNT(*)::int FROM blood_request_responses x
              JOIN blood_requests br ON br.id = x.request_id
              WHERE x.donor_id = dp.user_id AND x.self_initiated = FALSE
                AND br.status <> 'CANCELLED'
                AND x.created_at > NOW() - INTERVAL '7 days') AS alerts_this_week,
            (SELECT MAX(x.created_at)::text FROM blood_request_responses x
              JOIN blood_requests br ON br.id = x.request_id
              WHERE x.donor_id = dp.user_id
                AND $4::uuid IS NOT NULL
                AND br.recurring_registration_id = $4::uuid) AS last_schedule_alert_at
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
    [groups, r.requester_id, r.id, r.recurring_registration_id ?? null],
  );

  return res.rows
    .map((c) => ({ ...c, distanceKm: haversineKm(r.lat, r.lng, c.lat, c.lng) }))
    .filter((c) => c.distanceKm <= radiusKm)
    .filter((c) => isAgeEligible(c.birth_year))
    .filter((c) => evaluateDonorEligibility(c.last_donation_date, new Date(), restDaysFor(c.sex)).isEligible)
    .filter((c) => !r.recurring_registration_id || isEmergencyRequest(r) || c.alerts_this_week < WEEKLY_ALERT_CAP)
    .sort((a, b) => {
      if (r.recurring_registration_id) {
        if (a.supports_recurring !== b.supports_recurring) {
          return a.supports_recurring ? -1 : 1;
        }
        const aTime = a.last_schedule_alert_at ? Date.parse(a.last_schedule_alert_at) : 0;
        const bTime = b.last_schedule_alert_at ? Date.parse(b.last_schedule_alert_at) : 0;
        if (aTime !== bTime) return aTime - bTime;
      }
      return a.distanceKm - b.distanceKm;
    })
    .slice(0, MAX_ALERTS_PER_WAVE);
}

function waveForDistance(km: number): number {
  const idx = WAVE_RADII_KM.findIndex((r) => km <= r);
  return idx === -1 ? MAX_WAVE : idx;
}

async function sendDonorAlertNotification(
  r: BloodRequestRow,
  donorId: string,
  donorPhone: string,
  distanceKm: number,
  isDirect = false,
): Promise<void> {
  const unitsLeft = Math.max(1, r.units_needed - r.units_fulfilled);
  const emergency = isEmergencyRequest(r);
  const label = r.is_sos ? 'SOS' : r.urgency;
  const distText = Number.isFinite(distanceKm) ? `${Math.round(distanceKm * 10) / 10} km away` : 'nearby';

  await dispatchNotification({
    userId: donorId,
    recipientPhone: donorPhone,
    channels: ['IN_APP', 'SMS_SIM', 'WHATSAPP_SIM'],
    kind: 'BLOOD_REQUEST_ALERT',
    title: isDirect
      ? emergency
        ? `${label}: Direct ${r.blood_group} emergency request ${distText}`
        : `Direct request for ${r.blood_group} blood ${distText}`
      : emergency
        ? `${label}: ${r.blood_group} emergency blood needed ${distText}`
        : `${r.blood_group} blood needed ${distText}`,
    body: emergency
      ? `${unitsLeft} unit(s) at ${r.hospital_name}. Open Hemohub (/donor) to respond via private chat or optional consented contact share.`
      : `${unitsLeft} unit(s) at ${r.hospital_name}. Open Hemohub (/donor) to accept via private chat or decline (contact stays private).`,
    actionUrl: '/donor',
    metadata: { bloodRequestId: r.id, bloodGroup: r.blood_group, emergency, direct: isDirect },
  });
}

/** Sends alerts to new donors up to the radius of `wave`. Returns how many donors were alerted. */
export async function alertDonorsUpToWave(r: BloodRequestRow, wave: number): Promise<number> {
  const radius = WAVE_RADII_KM[Math.min(wave, MAX_WAVE)];
  const candidates = await findCandidates(r, radius);

  for (const c of candidates) {
    const inserted = await query<{ id: string }>(
      `INSERT INTO blood_request_responses (request_id, donor_id, wave, distance_km, status, contact_share_consent)
       VALUES ($1, $2, $3, $4, 'ALERTED', FALSE)
       ON CONFLICT (request_id, donor_id) DO NOTHING
       RETURNING id`,
      [r.id, c.user_id, waveForDistance(c.distanceKm), c.distanceKm],
    );
    if (!inserted.rows[0]) continue;
    await sendDonorAlertNotification(r, c.user_id, c.phone, c.distanceKm, false);
  }
  return candidates.length;
}

/** Alerts only the single donor selected by the requester from Find Blood. */
export async function notifyDirectTargetDonor(
  r: BloodRequestRow,
  targetDonorId: string,
): Promise<{ alerted: number }> {
  const donorRes = await query<{ phone: string; lat: number; lng: number }>(
    `SELECT u.phone, dp.lat, dp.lng
     FROM users u
     JOIN donor_profiles dp ON dp.user_id = u.id
     WHERE u.id = $1`,
    [targetDonorId],
  );
  const donor = donorRes.rows[0];
  if (!donor) return { alerted: 0 };

  const distanceKm = haversineKm(r.lat, r.lng, donor.lat, donor.lng);
  const inserted = await query<{ id: string }>(
    `INSERT INTO blood_request_responses (request_id, donor_id, wave, distance_km, status, contact_share_consent)
     VALUES ($1, $2, $3, $4, 'ALERTED', FALSE)
     ON CONFLICT (request_id, donor_id) DO NOTHING
     RETURNING id`,
    [r.id, targetDonorId, waveForDistance(distanceKm), distanceKm],
  );
  if (!inserted.rows[0]) return { alerted: 0 };

  await sendDonorAlertNotification(r, targetDonorId, donor.phone, distanceKm, true);
  return { alerted: 1 };
}

/** Moves the request to its next wave (or straight to `targetWave`) and alerts new donors. */
export async function expandWave(r: BloodRequestRow, targetWave?: number): Promise<{ wave: number; alerted: number }> {
  const next = Math.min(targetWave ?? r.wave + 1, maxAllowedWave(r));
  await query(`UPDATE blood_requests SET wave = $1, last_wave_at = NOW(), updated_at = NOW() WHERE id = $2`, [next, r.id]);
  const alerted = await alertDonorsUpToWave({ ...r, wave: next }, next);
  return { wave: next, alerted };
}

/**
 * Alerts nearby eligible donors as soon as a blood request is submitted.
 * Automatically expands waves when no donors exist within 3 km (or wider for critical emergencies),
 * while respecting the anti-broker hold when unverified and flagged.
 */
export async function notifyNearbyEligibleDonorsOnSubmit(
  r: BloodRequestRow,
): Promise<{ alerted: number; wave: number; centresAlerted: number }> {
  const emergency = isEmergencyRequest(r);
  let wave = r.wave;
  let alerted = await alertDonorsUpToWave(r, wave);
  const allowed = maxAllowedWave(r);

  if (emergency && allowed > wave) {
    // Critical/emergency requests alert at least a 10 km circle (wave 2) immediately and widen until needs can be met.
    const minEmergencyWave = Math.min(2, allowed);
    if (wave < minEmergencyWave) {
      const step = await expandWave({ ...r, wave }, minEmergencyWave);
      wave = step.wave;
      alerted += step.alerted;
    }
    while (alerted < r.units_needed && wave < allowed) {
      const step = await expandWave({ ...r, wave });
      if (step.wave === wave) break;
      wave = step.wave;
      alerted += step.alerted;
    }
  } else {
    // Non-emergency requests start at 3 km and immediately step wider if 0 eligible donors live inside 3 km.
    while (alerted === 0 && wave < allowed) {
      const step = await expandWave({ ...r, wave });
      if (step.wave === wave) break;
      wave = step.wave;
      alerted += step.alerted;
    }
  }

  const centresAlerted = emergency ? await alertNearbyCentres(r) : 0;
  return { alerted, wave, centresAlerted };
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
  const expired = await query<{ id: string }>(
    `UPDATE blood_requests SET status = 'EXPIRED', closed_at = NOW(), updated_at = NOW()
     WHERE status = 'OPEN' AND expires_at <= NOW()
     RETURNING id`,
  );
  for (const row of expired.rows) {
    broadcastPublicEvent({ type: 'feed:updated', payload: { id: row.id, status: 'EXPIRED' } });
  }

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
