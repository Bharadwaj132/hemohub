import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { recordAudit } from '../services/audit';
import { BLOOD_GROUPS, COMPONENTS, getCompatibleGroups, type BloodGroup } from '../services/compatibility';
import { evaluateDonorEligibility, formatUtcIsoDate, isAgeEligible, restDaysFor } from '../services/cooldown';
import { computeNextDueDate } from '../services/recurring';
import { haversineKm, resolveAreaQuery } from '../services/geo';
import {
  alertDonorsUpToWave,
  alertNearbyCentres,
  canExpand,
  expandWave,
  findNearbyStock,
  isEmergencyRequest,
  loadRequest,
  maxAllowedWave,
  MAX_WAVE,
  notifyDirectTargetDonor,
  notifyNearbyEligibleDonorsOnSubmit,
  WAVE_RADII_KM,
  type BloodRequestRow,
} from '../services/matching';
import { dispatchNotification } from '../services/notifications';
import { maskDonorAlias, normalizeIndianPhone } from '../services/phones';
import { detectFlags } from '../services/safety';
import { broadcastPublicEvent, pushToUser } from '../ws/hub';

export const bloodRequestsRouter = Router();

const NAME = z.string().trim().min(1, 'Enter first and last names').max(60);

const CreateSchema = z.object({
  patientFirstName: NAME,
  patientLastName: NAME,
  attendeeFirstName: NAME,
  attendeeLastName: NAME,
  attendeePhone: z.string().min(10, 'Enter the attendee mobile number'),
  requiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the required date'),
  bloodGroup: z.enum(BLOOD_GROUPS),
  component: z.enum(COMPONENTS).default('PRBC'),
  unitsNeeded: z.number().int().min(1).max(10).default(1),
  urgency: z.enum(['NORMAL', 'URGENT', 'CRITICAL']).default('URGENT'),
  hospitalName: z.string().trim().min(2, 'Enter the hospital name').max(120),
  areaLabel: z.string().trim().max(80).optional().default(''),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  notes: z.string().trim().max(400).optional().default(''),
  targetDonorId: z.string().uuid().optional(),
  consentGiven: z.literal(true, {
    errorMap: () => ({ message: 'Please agree to share your contact with donors who accept.' }),
  }),
});

const SosSchema = z.object({
  bloodGroup: z.enum(BLOOD_GROUPS),
  unitsNeeded: z.number().int().min(1).max(10).default(1),
  hospitalName: z.string().trim().min(2).max(120),
  areaLabel: z.string().trim().max(80).optional().default(''),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

const RespondSchema = z.object({
  action: z.enum(['SHARE', 'PRIVATE', 'DECLINE', 'WITHDRAW']),
  contactShareConsent: z.boolean().optional(),
});

const ReportSchema = z.object({
  reportedUserId: z.string().uuid(),
  bloodRequestId: z.string().uuid().optional(),
  reason: z.enum(['ASKED_FOR_MONEY', 'FAKE_REQUEST', 'ABUSIVE', 'SPAM', 'OTHER']),
  details: z.string().trim().max(400).optional().default(''),
});

export function zodError(res: import('express').Response, err: unknown, fallback: string): boolean {
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: err.errors[0]?.message ?? fallback });
    return true;
  }
  return false;
}

export async function resolveCoords(area: string, lat?: number, lng?: number) {
  if (lat !== undefined && lng !== undefined) return { lat, lng };
  const resolved = area ? await resolveAreaQuery(area) : [];
  if (resolved[0]) return { lat: resolved[0].lat, lng: resolved[0].lng };
  return { lat: 17.44, lng: 78.38 };
}

function serialize(r: BloodRequestRow) {
  return {
    id: r.id,
    requesterId: r.requester_id,
    patientName: r.patient_name,
    patientFirstName: r.patient_first_name,
    patientLastName: r.patient_last_name,
    attendeeFirstName: r.attendee_first_name,
    attendeeLastName: r.attendee_last_name,
    attendeePhone: r.attendee_phone,
    requiredDate: r.required_date ? String(r.required_date).slice(0, 10) : null,
    bloodGroup: r.blood_group,
    component: r.component,
    unitsNeeded: r.units_needed,
    unitsFulfilled: r.units_fulfilled,
    urgency: r.urgency,
    isSos: r.is_sos,
    isEmergency: isEmergencyRequest(r),
    hospitalName: r.hospital_name,
    areaLabel: r.area_label,
    notes: r.notes,
    status: r.status,
    wave: r.wave,
    radiusKm: WAVE_RADII_KM[Math.min(r.wave, MAX_WAVE)],
    maxWave: maxAllowedWave(r),
    canExpand: canExpand(r),
    lastWaveAt: r.last_wave_at,
    isVerified: r.is_verified,
    recurringRegistrationId: r.recurring_registration_id ?? null,
    targetDonorId: r.target_donor_id ?? null,
    flagged: r.flagged,
    flagReasons: r.flag_reasons,
    expiresAt: r.expires_at,
    closedAt: r.closed_at,
    createdAt: r.created_at,
  };
}

export async function createRequest(
  requesterId: string,
  input: {
    patientName: string;
    patientFirstName?: string;
    patientLastName?: string;
    attendeeFirstName?: string;
    attendeeLastName?: string;
    attendeePhone?: string;
    requiredDate?: string | null;
    bloodGroup: BloodGroup;
    component: (typeof COMPONENTS)[number];
    unitsNeeded: number;
    urgency: 'NORMAL' | 'URGENT' | 'CRITICAL';
    isSos: boolean;
    hospitalName: string;
    areaLabel: string;
    lat: number;
    lng: number;
    notes: string;
    recurringRegistrationId?: string | null;
    targetDonorId?: string | null;
    isVerified?: boolean;
    verifiedByOrg?: string | null;
  },
): Promise<BloodRequestRow> {
  const flags = detectFlags(input.notes, input.patientName, input.hospitalName);
  const preVerified = Boolean(input.isVerified);
  const inserted = await query<BloodRequestRow>(
    `INSERT INTO blood_requests (
      requester_id, patient_name, blood_group, component, units_needed, urgency, is_sos,
      hospital_name, area_label, lat, lng, notes, flagged, flag_reasons,
      patient_first_name, patient_last_name, attendee_first_name, attendee_last_name, attendee_phone, required_date,
      recurring_registration_id, target_donor_id, is_verified, verified_by_org, verified_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,CASE WHEN $23::boolean THEN NOW() ELSE NULL END)
    RETURNING *`,
    [
      requesterId,
      input.patientName,
      input.bloodGroup,
      input.component,
      input.unitsNeeded,
      input.urgency,
      input.isSos,
      input.hospitalName,
      input.areaLabel,
      input.lat,
      input.lng,
      input.notes,
      flags.length > 0,
      flags,
      input.patientFirstName ?? '',
      input.patientLastName ?? '',
      input.attendeeFirstName ?? '',
      input.attendeeLastName ?? '',
      input.attendeePhone ?? '',
      input.requiredDate ?? null,
      input.recurringRegistrationId ?? null,
      input.targetDonorId ?? null,
      preVerified,
      input.verifiedByOrg ?? null,
    ],
  );
  return inserted.rows[0];
}

/** Requester view: tracker numbers, accepted donors (phone only if shared), nearby stock. */
export async function buildDetail(r: BloodRequestRow) {
  const responses = await query<{
    id: string;
    donor_id: string;
    donor_name: string;
    donor_phone: string;
    blood_group: string;
    locality: string;
    wave: number;
    distance_km: number;
    status: string;
    contact_share_consent: boolean;
    contact_request_id: string | null;
    responded_at: string | null;
    verified_donor: boolean;
  }>(
    `SELECT brr.id, brr.donor_id, u.full_name AS donor_name, u.phone AS donor_phone,
            dp.blood_group, dp.locality, brr.wave, brr.distance_km, brr.status,
            brr.contact_share_consent, brr.contact_request_id, brr.responded_at,
            EXISTS (SELECT 1 FROM donation_records d WHERE d.donor_id = brr.donor_id AND d.verified = TRUE) AS verified_donor
     FROM blood_request_responses brr
     JOIN users u ON u.id = brr.donor_id
     LEFT JOIN donor_profiles dp ON dp.user_id = brr.donor_id
     WHERE brr.request_id = $1
     ORDER BY brr.responded_at DESC NULLS LAST, brr.distance_km ASC`,
    [r.id],
  );

  const emergency = isEmergencyRequest(r);
  const counts = { alerted: 0, accepted: 0, declined: 0, withdrawn: 0 };
  const acceptedDonors = [];
  for (const row of responses.rows) {
    counts.alerted++;
    if (row.status === 'ACCEPTED_SHARE' || row.status === 'ACCEPTED_PRIVATE') {
      counts.accepted++;
      const shares = emergency && row.status === 'ACCEPTED_SHARE' && Boolean(row.contact_share_consent);
      const alias = maskDonorAlias(row.donor_id, row.donor_name);
      acceptedDonors.push({
        responseId: row.id,
        donorId: row.donor_id,
        alias,
        name: shares ? row.donor_name || alias : alias,
        phone: shares ? row.donor_phone : null,
        sharesPhone: shares,
        contactConsented: shares,
        bloodGroup: row.blood_group,
        locality: row.locality,
        distanceKm: row.distance_km,
        verifiedDonor: row.verified_donor,
        contactRequestId: row.contact_request_id,
        respondedAt: row.responded_at,
      });
    } else if (row.status === 'DECLINED') counts.declined++;
    else if (row.status === 'WITHDRAWN') counts.withdrawn++;
  }

  const nearbyStock = await findNearbyStock(r.lat, r.lng, r.blood_group, r.component);
  return { request: serialize(r), counts, acceptedDonors, nearbyStock, waveRadiiKm: WAVE_RADII_KM };
}

async function notifyRequester(r: BloodRequestRow, title: string, body: string, kind: string) {
  const phone = await query<{ phone: string }>('SELECT phone FROM users WHERE id = $1', [r.requester_id]);
  await dispatchNotification({
    userId: r.requester_id,
    recipientPhone: phone.rows[0]?.phone ?? '',
    channels: ['IN_APP', 'SMS_SIM'],
    kind,
    title,
    body,
    actionUrl: `/requests/${r.id}`,
    metadata: { bloodRequestId: r.id },
  });
  pushToUser(r.requester_id, { type: 'blood-request:updated', payload: { id: r.id } });
}

// ---------- Requester ----------

bloodRequestsRouter.post('/blood-requests', requireAuth, async (req, res, next) => {
  try {
    const parsed = CreateSchema.parse(req.body);
    // The attendee mobile must be the OTP-verified number of the signed-in requester.
    let attendeePhone: string;
    try {
      attendeePhone = normalizeIndianPhone(parsed.attendeePhone);
    } catch {
      res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
      return;
    }
    if (attendeePhone !== req.user!.phone) {
      res.status(400).json({ error: 'Verify the attendee mobile number with OTP first.' });
      return;
    }
    const minAllowedDate = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (parsed.requiredDate < minAllowedDate) {
      res.status(400).json({ error: 'Required date cannot be in the past.' });
      return;
    }

    if (parsed.targetDonorId) {
      if (parsed.targetDonorId === req.user!.id) {
        res.status(400).json({ error: 'You cannot send a blood request to yourself.' });
        return;
      }
      const targetRes = await query<{
        user_id: string;
        blood_group: BloodGroup;
        is_available: boolean;
        last_donation_date: string | null;
        birth_year: number | null;
        sex: 'M' | 'F' | null;
        is_active: boolean;
        is_blocked: boolean;
      }>(
        `SELECT dp.user_id, dp.blood_group, dp.is_available, dp.last_donation_date, dp.birth_year, dp.sex, u.is_active,
                EXISTS (
                  SELECT 1 FROM user_blocks b
                  WHERE (b.blocker_id = $2 AND b.blocked_id = dp.user_id)
                     OR (b.blocker_id = dp.user_id AND b.blocked_id = $2)
                ) AS is_blocked
         FROM donor_profiles dp
         JOIN users u ON u.id = dp.user_id
         WHERE dp.user_id = $1`,
        [parsed.targetDonorId, req.user!.id],
      );
      const target = targetRes.rows[0];
      if (!target || !target.is_active) {
        res.status(404).json({ error: 'Selected donor was not found.' });
        return;
      }
      if (target.is_blocked) {
        res.status(403).json({ error: 'You cannot send a request to this donor.' });
        return;
      }
      if (!target.is_available) {
        res.status(409).json({ error: 'This donor is currently unavailable.' });
        return;
      }
      const elig = evaluateDonorEligibility(target.last_donation_date, new Date(), restDaysFor(target.sex));
      if (!elig.isEligible) {
        res.status(409).json({
          error: `Selected donor is in their safety rest period until ${elig.nextEligibleDate}.`,
        });
        return;
      }
      if (!isAgeEligible(target.birth_year)) {
        res.status(409).json({ error: 'Selected donor is outside the eligible age range (18–65).' });
        return;
      }
      if (!getCompatibleGroups(parsed.bloodGroup, parsed.component, true).includes(target.blood_group)) {
        res.status(409).json({
          error: `Selected donor (${target.blood_group}) is not compatible with ${parsed.bloodGroup}.`,
        });
        return;
      }
      const existingDirect = await query<{ id: string }>(
        `SELECT br.id
         FROM blood_requests br
         JOIN blood_request_responses brr ON brr.request_id = br.id AND brr.donor_id = $2
         WHERE br.requester_id = $1
           AND br.target_donor_id = $2
           AND br.status = 'OPEN'
           AND br.expires_at > NOW()
           AND brr.status IN ('ALERTED', 'ACCEPTED_SHARE', 'ACCEPTED_PRIVATE')
         LIMIT 1`,
        [req.user!.id, parsed.targetDonorId],
      );
      if (existingDirect.rows[0]) {
        res.status(409).json({ error: 'You already have an active request sent to this donor.' });
        return;
      }
    }

    const coords = await resolveCoords(parsed.areaLabel || parsed.hospitalName, parsed.lat, parsed.lng);
    const r = await createRequest(req.user!.id, {
      ...parsed,
      patientName: `${parsed.patientFirstName} ${parsed.patientLastName}`.trim(),
      attendeePhone,
      isSos: false,
      ...coords,
    });
    const { alerted, centresAlerted } = parsed.targetDonorId
      ? { ...(await notifyDirectTargetDonor(r, parsed.targetDonorId)), centresAlerted: 0 }
      : await notifyNearbyEligibleDonorsOnSubmit(r);
    await recordAudit(req.user!.id, 'blood_request.created', 'blood_request', r.id, {
      bloodGroup: r.blood_group,
      urgency: r.urgency,
      alerted,
      targetDonorId: parsed.targetDonorId ?? null,
      flagged: r.flagged,
    });
    if (parsed.targetDonorId) {
      pushToUser(parsed.targetDonorId, { type: 'blood-request:updated', payload: { id: r.id } });
    } else if (!r.flagged || r.is_verified) {
      broadcastPublicEvent({ type: 'feed:updated', payload: { id: r.id, status: 'OPEN' } });
    }
    const detail = await buildDetail((await loadRequest(r.id))!);
    res.status(201).json({ ...detail, alerted, centresAlerted });
  } catch (err) {
    if (zodError(res, err, 'Invalid blood request')) return;
    next(err);
  }
});

bloodRequestsRouter.post('/blood-requests/sos', requireAuth, async (req, res, next) => {
  try {
    const parsed = SosSchema.parse(req.body);
    const coords = await resolveCoords(parsed.areaLabel || parsed.hospitalName, parsed.lat, parsed.lng);
    const r = await createRequest(req.user!.id, {
      patientName: '',
      bloodGroup: parsed.bloodGroup,
      component: 'WB',
      unitsNeeded: parsed.unitsNeeded,
      urgency: 'CRITICAL',
      isSos: true,
      hospitalName: parsed.hospitalName,
      areaLabel: parsed.areaLabel,
      notes: '',
      ...coords,
    });
    // Widest search straight away: every wave up to 40 km.
    const { alerted } = await expandWave(r, MAX_WAVE);
    const centresAlerted = await alertNearbyCentres(r);
    await recordAudit(req.user!.id, 'blood_request.sos', 'blood_request', r.id, { bloodGroup: r.blood_group });
    broadcastPublicEvent({ type: 'feed:updated', payload: { id: r.id, status: 'OPEN' } });
    const detail = await buildDetail((await loadRequest(r.id))!);
    res.status(201).json({ ...detail, alerted, centresAlerted });
  } catch (err) {
    if (zodError(res, err, 'Invalid SOS request')) return;
    next(err);
  }
});

bloodRequestsRouter.get('/blood-requests/mine', requireAuth, async (req, res, next) => {
  try {
    const rows = await query<BloodRequestRow & { accepted: number; alerted: number }>(
      `SELECT br.*,
              (SELECT COUNT(*)::int FROM blood_request_responses x WHERE x.request_id = br.id) AS alerted,
              (SELECT COUNT(*)::int FROM blood_request_responses x
                WHERE x.request_id = br.id AND x.status IN ('ACCEPTED_SHARE','ACCEPTED_PRIVATE')) AS accepted
       FROM blood_requests br
       WHERE br.requester_id = $1
       ORDER BY (br.status = 'OPEN') DESC, br.created_at DESC`,
      [req.user!.id],
    );
    res.json({
      requests: rows.rows.map((r) => ({ ...serialize(r), alertedCount: r.alerted, acceptedCount: r.accepted })),
    });
  } catch (err) {
    next(err);
  }
});

/** Open requests near a donor (or a given point), for the home feed. Never exposes requester identity. */
bloodRequestsRouter.get('/blood-requests/feed', optionalAuth, async (req, res, next) => {
  try {
    let lat = req.query.lat ? Number(req.query.lat) : undefined;
    let lng = req.query.lng ? Number(req.query.lng) : undefined;
    let donorGroup: BloodGroup | null = null;
    if (req.user) {
      const p = await query<{ lat: number; lng: number; blood_group: BloodGroup }>(
        'SELECT lat, lng, blood_group FROM donor_profiles WHERE user_id = $1',
        [req.user.id],
      );
      if (p.rows[0]) {
        lat = lat ?? p.rows[0].lat;
        lng = lng ?? p.rows[0].lng;
        donorGroup = p.rows[0].blood_group;
      }
    }
    lat = Number.isFinite(lat) ? lat : 17.44;
    lng = Number.isFinite(lng) ? lng : 78.38;
    const radiusRaw = req.query.radiusKm !== undefined ? Number(req.query.radiusKm) : 40;
    const radiusKm = Number.isFinite(radiusRaw) ? Math.min(100, Math.max(1, radiusRaw)) : 40;

    const rows = await query<BloodRequestRow & { my_status: string | null }>(
      `SELECT br.*,
              (SELECT x.status FROM blood_request_responses x WHERE x.request_id = br.id AND x.donor_id = $1) AS my_status
       FROM blood_requests br
       WHERE br.status = 'OPEN' AND br.expires_at > NOW()
         AND br.target_donor_id IS NULL
         AND (br.is_verified = TRUE OR br.flagged = FALSE)
       ORDER BY br.is_sos DESC, br.created_at DESC
       LIMIT 60`,
      [req.user?.id ?? null],
    );

    const mapFeedRow = (r: BloodRequestRow & { my_status: string | null }) => {
      const distanceKm = haversineKm(lat!, lng!, r.lat, r.lng);
      const canHelp = donorGroup ? getCompatibleGroups(r.blood_group, r.component, true).includes(donorGroup) : null;
      return {
        id: r.id,
        bloodGroup: r.blood_group,
        component: r.component,
        unitsNeeded: r.units_needed,
        unitsFulfilled: r.units_fulfilled,
        unitsLeft: Math.max(1, r.units_needed - r.units_fulfilled),
        urgency: r.urgency,
        isSos: r.is_sos,
        hospitalName: r.hospital_name,
        areaLabel: r.area_label,
        isVerified: r.is_verified,
        requiredDate: r.required_date ? String(r.required_date).slice(0, 10) : null,
        distanceKm,
        createdAt: r.created_at,
        isMine: req.user?.id === r.requester_id,
        myStatus: r.my_status,
        canHelp,
      };
    };

    const uniqueById = new Map<string, ReturnType<typeof mapFeedRow>>();

    for (const r of rows.rows) {
      if (uniqueById.has(r.id)) continue;
      const mapped = mapFeedRow(r);
      if (mapped.distanceKm <= radiusKm) {
        uniqueById.set(r.id, mapped);
      }
    }

    const feed = [...uniqueById.values()]
      .sort((a, b) => Number(b.isSos) - Number(a.isSos) || a.distanceKm - b.distanceKm)
      .slice(0, 20);

    res.json({ feed });
  } catch (err) {
    next(err);
  }
});

/** Shareable public page: what is needed and where, never who. */
bloodRequestsRouter.get('/blood-requests/:id/public', async (req, res, next) => {
  try {
    const r = await loadRequest(String(req.params.id));
    if (!r || r.target_donor_id || (r.flagged && !r.is_verified)) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    res.json({
      request: {
        id: r.id,
        bloodGroup: r.blood_group,
        component: r.component,
        unitsNeeded: r.units_needed,
        unitsFulfilled: r.units_fulfilled,
        urgency: r.urgency,
        isSos: r.is_sos,
        hospitalName: r.hospital_name,
        areaLabel: r.area_label,
        requiredDate: r.required_date ? String(r.required_date).slice(0, 10) : null,
        isVerified: r.is_verified,
        status: r.status,
        createdAt: r.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

bloodRequestsRouter.get('/blood-requests/:id', requireAuth, async (req, res, next) => {
  try {
    const r = await loadRequest(String(req.params.id));
    if (!r) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    if (r.requester_id !== req.user!.id && !req.user!.roles.includes('SUPER_ADMIN')) {
      res.status(403).json({ error: 'Only the requester can view this tracker.' });
      return;
    }
    res.json(await buildDetail(r));
  } catch (err) {
    next(err);
  }
});

bloodRequestsRouter.post('/blood-requests/:id/expand', requireAuth, async (req, res, next) => {
  try {
    const r = await loadRequest(String(req.params.id));
    if (!r || r.requester_id !== req.user!.id) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    if (!canExpand(r)) {
      res.status(409).json({
        error:
          r.target_donor_id
            ? 'Direct donor requests notify only the selected donor. Submit a broadcast request to alert more donors.'
            : r.status !== 'OPEN'
              ? 'This request is closed.'
              : r.wave >= MAX_WAVE
                ? 'Already searching the widest area (40 km).'
                : 'Unverified requests reach only the nearest donors until a blood centre verifies them.',
      });
      return;
    }
    const result = await expandWave(r);
    res.json({ ...(await buildDetail((await loadRequest(r.id))!)), alerted: result.alerted });
  } catch (err) {
    next(err);
  }
});

async function closeRequest(id: string, userId: string, status: 'CANCELLED' | 'FULFILLED') {
  const r = await loadRequest(id);
  if (!r || r.requester_id !== userId) return { error: 'Request not found.', code: 404 as const };
  if (r.status !== 'OPEN') return { error: 'This request is already closed.', code: 409 as const };

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE blood_requests SET status = $1, closed_at = NOW(), updated_at = NOW() WHERE id = $2`,
      [status, id],
    );
    // Contact stays open 24 h after close, then expires (privacy promise).
    await client.query(
      `UPDATE contact_requests SET expires_at = LEAST(expires_at, NOW() + INTERVAL '24 hours'), updated_at = NOW()
       WHERE blood_request_id = $1 AND status = 'APPROVED'`,
      [id],
    );
    if (r.recurring_registration_id) {
      if (status === 'FULFILLED') {
        const regRes = await client.query<{ interval_days: number }>(
          `SELECT interval_days FROM recurring_patient_registrations WHERE id = $1`,
          [r.recurring_registration_id],
        );
        const intervalDays = regRes.rows[0]?.interval_days;
        if (intervalDays) {
          const todayIso = formatUtcIsoDate(new Date());
          const nextDue = computeNextDueDate(todayIso, intervalDays);
          await client.query(
            `UPDATE recurring_patient_registrations
             SET last_transfusion_date = $1::date,
                 next_due_date = $2::date,
                 active_cycle_request_id = NULL,
                 updated_at = NOW()
             WHERE id = $3`,
            [todayIso, nextDue, r.recurring_registration_id],
          );
        }
      } else {
        await client.query(
          `UPDATE recurring_patient_registrations
           SET active_cycle_request_id = NULL, updated_at = NOW()
           WHERE id = $1 AND active_cycle_request_id = $2`,
          [r.recurring_registration_id, id],
        );
      }
    }
  });

  const donors = await query<{ donor_id: string }>(
    `SELECT donor_id FROM blood_request_responses WHERE request_id = $1 AND status IN ('ALERTED','ACCEPTED_SHARE','ACCEPTED_PRIVATE')`,
    [id],
  );
  for (const d of donors.rows) {
    await dispatchNotification({
      userId: d.donor_id,
      channels: ['IN_APP'],
      kind: 'BLOOD_REQUEST_CLOSED',
      title: status === 'FULFILLED' ? `${r.blood_group} request fulfilled — thank you!` : `${r.blood_group} request cancelled`,
      body:
        status === 'FULFILLED'
          ? `The request at ${r.hospital_name} no longer needs donors.`
          : `The requester cancelled the request at ${r.hospital_name}. No action needed.`,
      actionUrl: '/donor',
      metadata: { bloodRequestId: id },
    });
    pushToUser(d.donor_id, { type: 'blood-request:updated', payload: { id } });
  }
  await recordAudit(userId, `blood_request.${status.toLowerCase()}`, 'blood_request', id);
  broadcastPublicEvent({ type: 'feed:updated', payload: { id, status } });
  return { ok: true as const };
}

bloodRequestsRouter.post('/blood-requests/:id/cancel', requireAuth, async (req, res, next) => {
  try {
    const out = await closeRequest(String(req.params.id), req.user!.id, 'CANCELLED');
    if (!('ok' in out)) {
      res.status(out.code).json({ error: out.error });
      return;
    }
    res.json(await buildDetail((await loadRequest(String(req.params.id)))!));
  } catch (err) {
    next(err);
  }
});

bloodRequestsRouter.post('/blood-requests/:id/fulfil', requireAuth, async (req, res, next) => {
  try {
    const out = await closeRequest(String(req.params.id), req.user!.id, 'FULFILLED');
    if (!('ok' in out)) {
      res.status(out.code).json({ error: out.error });
      return;
    }
    res.json(await buildDetail((await loadRequest(String(req.params.id)))!));
  } catch (err) {
    next(err);
  }
});

// ---------- Donor ----------

bloodRequestsRouter.get('/donor/alerts', requireAuth, async (req, res, next) => {
  try {
    const rows = await query<
      BloodRequestRow & {
        response_id: string;
        response_status: string;
        distance_km: number;
        self_initiated: boolean;
        contact_request_id: string | null;
        alerted_at: string;
        requester_name: string;
        requester_phone: string;
      }
    >(
      `SELECT br.*, brr.id AS response_id, brr.status AS response_status, brr.distance_km,
              brr.self_initiated, brr.contact_request_id, brr.created_at AS alerted_at,
              u.full_name AS requester_name, u.phone AS requester_phone
       FROM blood_request_responses brr
       JOIN blood_requests br ON br.id = brr.request_id
       JOIN users u ON u.id = br.requester_id
       WHERE brr.donor_id = $1
       ORDER BY (br.status = 'OPEN') DESC, brr.created_at DESC
       LIMIT 50`,
      [req.user!.id],
    );
    res.json({
      alerts: rows.rows.map((r) => {
        const showRequester =
          (r.response_status === 'ACCEPTED_SHARE' || r.response_status === 'ACCEPTED_PRIVATE') &&
          r.status === 'OPEN';
        const attendeeName = `${r.attendee_first_name} ${r.attendee_last_name}`.trim();
        const serialized = serialize(r);
        return {
          responseId: r.response_id,
          responseStatus: r.response_status,
          distanceKm: r.distance_km,
          contactRequestId: r.contact_request_id,
          alertedAt: r.alerted_at,
          requesterName: showRequester ? r.requester_name || attendeeName || 'Requester' : 'Requester',
          requesterPhone: showRequester ? r.attendee_phone || r.requester_phone || null : null,
          attendeeName: showRequester ? attendeeName || r.requester_name || null : null,
          request: showRequester
            ? serialized
            : {
                ...serialized,
                patientName: '',
                patientFirstName: '',
                patientLastName: '',
                attendeeFirstName: '',
                attendeeLastName: '',
                attendeePhone: '',
              },
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

bloodRequestsRouter.post('/blood-requests/:id/respond', requireAuth, async (req, res, next) => {
  try {
    const { action, contactShareConsent } = RespondSchema.parse(req.body);
    const donorId = req.user!.id;
    const r = await loadRequest(String(req.params.id));
    if (!r) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    if (r.requester_id === donorId) {
      res.status(400).json({ error: 'You cannot respond to your own request.' });
      return;
    }
    if (r.target_donor_id && r.target_donor_id !== donorId) {
      res.status(403).json({ error: 'This direct blood request is addressed to another donor.' });
      return;
    }
    if (r.status !== 'OPEN' && action !== 'WITHDRAW') {
      res.status(409).json({ error: 'This request is closed.' });
      return;
    }

    const emergency = isEmergencyRequest(r);
    if (action === 'SHARE') {
      if (!emergency) {
        res.status(403).json({
          error: 'Donor contact details can only be shared for critical or SOS emergency requests. Use private chat instead.',
        });
        return;
      }
      if (contactShareConsent !== true) {
        res.status(400).json({
          error: 'Explicit consent is required to share your contact details with the requester.',
        });
        return;
      }
    }

    const profileRes = await query<{
      blood_group: BloodGroup;
      lat: number;
      lng: number;
      last_donation_date: string | null;
      birth_year: number | null;
      sex: 'M' | 'F' | null;
      is_available: boolean;
    }>(
      'SELECT blood_group, lat, lng, last_donation_date, birth_year, sex, is_available FROM donor_profiles WHERE user_id = $1',
      [donorId],
    );
    const profile = profileRes.rows[0];

    const existingRes = await query<{ id: string; status: string; contact_request_id: string | null }>(
      'SELECT id, status, contact_request_id FROM blood_request_responses WHERE request_id = $1 AND donor_id = $2',
      [r.id, donorId],
    );
    let existing = existingRes.rows[0];

    if (action === 'SHARE' || action === 'PRIVATE') {
      if (!profile) {
        res.status(400).json({ error: 'Complete your donor profile first.' });
        return;
      }
      if (!getCompatibleGroups(r.blood_group, r.component, true).includes(profile.blood_group)) {
        res.status(409).json({ error: `Your group (${profile.blood_group}) is not compatible with this request.` });
        return;
      }
      const elig = evaluateDonorEligibility(profile.last_donation_date, new Date(), restDaysFor(profile.sex));
      if (!elig.isEligible) {
        res.status(409).json({ error: `You are in your rest period until ${elig.nextEligibleDate}. Thank you for wanting to help!` });
        return;
      }
      if (!isAgeEligible(profile.birth_year)) {
        res.status(409).json({ error: 'Donors must be 18–65 years old.' });
        return;
      }
      if (existing && (existing.status === 'ACCEPTED_SHARE' || existing.status === 'ACCEPTED_PRIVATE')) {
        res.status(409).json({ error: 'You already accepted this request.' });
        return;
      }
      if (!existing) {
        const ins = await query<{ id: string; status: string; contact_request_id: string | null }>(
          `INSERT INTO blood_request_responses (request_id, donor_id, wave, distance_km, status, self_initiated, contact_share_consent)
           VALUES ($1,$2,$3,$4,'ALERTED',TRUE,FALSE) RETURNING id, status, contact_request_id`,
          [r.id, donorId, r.wave, haversineKm(r.lat, r.lng, profile.lat, profile.lng)],
        );
        existing = ins.rows[0];
      }

      const share = action === 'SHARE' && emergency && contactShareConsent === true;
      const contactRequestId = await withTransaction(async (client) => {
        const cr = await client.query<{ id: string }>(
          `INSERT INTO contact_requests (
            seeker_id, donor_id, blood_group, units_needed, urgency, hospital_name, area_label, notes,
            status, approval_token, seeker_consent_given, responded_at, expires_at, blood_request_id, share_phone, contact_share_consent
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'APPROVED',$9,true,NOW(),$10::timestamptz + INTERVAL '24 hours',$11,$12,$12)
          RETURNING id`,
          [
            r.requester_id,
            donorId,
            r.blood_group,
            r.units_needed,
            r.urgency === 'NORMAL' ? 'NORMAL' : 'URGENT',
            r.hospital_name,
            r.area_label,
            r.notes,
            crypto.randomBytes(16).toString('hex'),
            r.expires_at,
            r.id,
            share,
          ],
        );
        await client.query(
          `UPDATE blood_request_responses
           SET status = $1, contact_share_consent = $2, responded_at = NOW(), contact_request_id = $3
           WHERE id = $4`,
          [share ? 'ACCEPTED_SHARE' : 'ACCEPTED_PRIVATE', share, cr.rows[0].id, existing!.id],
        );
        return cr.rows[0].id;
      });

      const donorLabel = share
        ? req.user!.fullName || maskDonorAlias(donorId, req.user!.fullName)
        : maskDonorAlias(donorId, req.user!.fullName);
      await notifyRequester(
        r,
        share
          ? `${donorLabel} can donate ${profile.blood_group} for your emergency request`
          : `${donorLabel} can donate ${profile.blood_group} for you`,
        share
          ? 'They explicitly consented to share their contact details. Open your request to call or chat.'
          : 'Contact details stay hidden — coordinate safely via in-app chat.',
        'BLOOD_REQUEST_ACCEPTED',
      );
      await recordAudit(donorId, `blood_request.accept_${share ? 'share' : 'private'}`, 'blood_request', r.id, {
        emergency,
        contactShareConsent: share,
      });
      res.json({ status: share ? 'ACCEPTED_SHARE' : 'ACCEPTED_PRIVATE', contactRequestId });
      return;
    }

    if (action === 'DECLINE') {
      if (!existing) {
        await query(
          `INSERT INTO blood_request_responses (request_id, donor_id, wave, status, self_initiated, responded_at, contact_share_consent)
           VALUES ($1,$2,$3,'DECLINED',TRUE,NOW(),FALSE)`,
          [r.id, donorId, r.wave],
        );
      } else if (existing.status === 'ALERTED') {
        await query(`UPDATE blood_request_responses SET status = 'DECLINED', responded_at = NOW() WHERE id = $1`, [existing.id]);
      } else {
        res.status(409).json({ error: 'Use withdraw to step back from an accepted request.' });
        return;
      }
      res.json({ status: 'DECLINED' });
      return;
    }

    // WITHDRAW: step back after accepting; revoke contact and find a replacement.
    if (!existing || (existing.status !== 'ACCEPTED_SHARE' && existing.status !== 'ACCEPTED_PRIVATE')) {
      res.status(409).json({ error: 'You have not accepted this request.' });
      return;
    }
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE blood_request_responses
         SET status = 'WITHDRAWN', contact_share_consent = FALSE, responded_at = NOW()
         WHERE id = $1`,
        [existing!.id],
      );
      if (existing!.contact_request_id) {
        await client.query(
          `UPDATE contact_requests
           SET status = 'REVOKED', share_phone = FALSE, contact_share_consent = FALSE, updated_at = NOW()
           WHERE id = $1 AND status = 'APPROVED'`,
          [existing!.contact_request_id],
        );
      }
    });

    let replacements = 0;
    if (r.status === 'OPEN' && !r.target_donor_id) {
      replacements = await alertDonorsUpToWave(r, r.wave);
      if (replacements === 0 && canExpand(r)) {
        replacements = (await expandWave(r)).alerted;
      }
    }
    await notifyRequester(
      r,
      'A donor withdrew',
      r.target_donor_id
        ? 'The selected donor withdrew their response. You can request another eligible donor or submit a broadcast request.'
        : replacements > 0
          ? `We alerted ${replacements} more donor(s) automatically.`
          : 'We are still looking. You can widen the search from your request.',
      'BLOOD_REQUEST_WITHDRAWN',
    );
    await recordAudit(donorId, 'blood_request.withdraw', 'blood_request', r.id, { replacements });
    res.json({ status: 'WITHDRAWN', replacements });
  } catch (err) {
    if (zodError(res, err, 'Invalid response')) return;
    next(err);
  }
});

// ---------- Report & block ----------

bloodRequestsRouter.post('/reports', requireAuth, async (req, res, next) => {
  try {
    const parsed = ReportSchema.parse(req.body);
    if (parsed.reportedUserId === req.user!.id) {
      res.status(400).json({ error: 'You cannot report yourself.' });
      return;
    }
    const ins = await query<{ id: string }>(
      `INSERT INTO user_reports (reporter_id, reported_user_id, blood_request_id, reason, details)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [req.user!.id, parsed.reportedUserId, parsed.bloodRequestId ?? null, parsed.reason, parsed.details],
    );
    await recordAudit(req.user!.id, 'user.reported', 'user', parsed.reportedUserId, { reason: parsed.reason });
    res.status(201).json({ id: ins.rows[0].id });
  } catch (err) {
    if (zodError(res, err, 'Invalid report')) return;
    next(err);
  }
});

bloodRequestsRouter.get('/blocks', requireAuth, async (req, res, next) => {
  try {
    const rows = await query<{ blocked_id: string; full_name: string; created_at: string }>(
      `SELECT b.blocked_id, u.full_name, b.created_at FROM user_blocks b JOIN users u ON u.id = b.blocked_id
       WHERE b.blocker_id = $1 ORDER BY b.created_at DESC`,
      [req.user!.id],
    );
    res.json({
      blocks: rows.rows.map((b) => ({ userId: b.blocked_id, alias: maskDonorAlias(b.blocked_id, b.full_name), createdAt: b.created_at })),
    });
  } catch (err) {
    next(err);
  }
});

bloodRequestsRouter.post('/blocks', requireAuth, async (req, res, next) => {
  try {
    const { userId } = z.object({ userId: z.string().uuid() }).parse(req.body);
    if (userId === req.user!.id) {
      res.status(400).json({ error: 'You cannot block yourself.' });
      return;
    }
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
        [req.user!.id, userId],
      );
      // Blocking ends any shared contact between the two people.
      await client.query(
        `UPDATE contact_requests SET status = 'REVOKED', updated_at = NOW()
         WHERE status IN ('PENDING','APPROVED')
           AND ((seeker_id = $1 AND donor_id = $2) OR (seeker_id = $2 AND donor_id = $1))`,
        [req.user!.id, userId],
      );
    });
    await recordAudit(req.user!.id, 'user.blocked', 'user', userId);
    res.status(201).json({ blocked: true });
  } catch (err) {
    if (zodError(res, err, 'Invalid block')) return;
    next(err);
  }
});

bloodRequestsRouter.delete('/blocks/:userId', requireAuth, async (req, res, next) => {
  try {
    await query('DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2', [req.user!.id, req.params.userId]);
    res.json({ blocked: false });
  } catch (err) {
    next(err);
  }
});
