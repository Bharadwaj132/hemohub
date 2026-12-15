import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { recordAudit } from '../services/audit';
import { BLOOD_GROUPS, COMPONENTS } from '../services/compatibility';
import { formatUtcIsoDate } from '../services/cooldown';
import { findNearbyStock, loadRequest, notifyNearbyEligibleDonorsOnSubmit } from '../services/matching';
import { normalizeIndianPhone } from '../services/phones';
import {
  computeDaysUntilDue,
  computeNextDueDate,
  countRotatingPoolDonors,
  RECURRING_CONDITIONS,
  RECURRING_STATUSES,
  type RecurringRegistrationRow,
} from '../services/recurring';
import { detectFlags } from '../services/safety';
import { broadcastPublicEvent } from '../ws/hub';
import { buildDetail, createRequest, resolveCoords, zodError } from './bloodRequests';

export const recurringRouter = Router();

const NAME = z.string().trim().min(1, 'Enter first and last names').max(60);

const CreateRecurringSchema = z.object({
  patientFirstName: NAME,
  patientLastName: NAME,
  attendeeFirstName: NAME,
  attendeeLastName: NAME,
  attendeePhone: z.string().min(10, 'Enter the attendee mobile number'),
  conditionType: z.enum(RECURRING_CONDITIONS).default('THALASSEMIA'),
  conditionNotes: z.string().trim().max(400).optional().default(''),
  bloodGroup: z.enum(BLOOD_GROUPS),
  component: z.enum(COMPONENTS).default('PRBC'),
  unitsPerCycle: z.number().int().min(1).max(10).default(1),
  intervalDays: z.number().int().min(7).max(90).default(21),
  reminderDaysBefore: z.number().int().min(1).max(14).default(3),
  nextDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the next transfusion date'),
  lastTransfusionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  hospitalName: z.string().trim().min(2, 'Enter the hospital name').max(120),
  areaLabel: z.string().trim().max(80).optional().default(''),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

const PatchRecurringSchema = z.object({
  status: z.enum(RECURRING_STATUSES).optional(),
  intervalDays: z.number().int().min(7).max(90).optional(),
  unitsPerCycle: z.number().int().min(1).max(10).optional(),
  reminderDaysBefore: z.number().int().min(1).max(14).optional(),
  nextDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hospitalName: z.string().trim().min(2).max(120).optional(),
  areaLabel: z.string().trim().max(80).optional(),
  conditionNotes: z.string().trim().max(400).optional(),
});

type LoadedRecurringRow = RecurringRegistrationRow & {
  verified_org_name?: string | null;
  active_request_status?: string | null;
};

function serializeRecurring(r: LoadedRecurringRow) {
  const nextDue = String(r.next_due_date).slice(0, 10);
  const activeId =
    r.active_cycle_request_id && r.active_request_status === 'OPEN' ? r.active_cycle_request_id : null;

  return {
    id: r.id,
    userId: r.user_id,
    patientFirstName: r.patient_first_name,
    patientLastName: r.patient_last_name,
    attendeeFirstName: r.attendee_first_name,
    attendeeLastName: r.attendee_last_name,
    attendeePhone: r.attendee_phone,
    conditionType: r.condition_type,
    conditionNotes: r.condition_notes,
    bloodGroup: r.blood_group,
    component: r.component,
    unitsPerCycle: r.units_per_cycle,
    intervalDays: r.interval_days,
    reminderDaysBefore: r.reminder_days_before,
    hospitalName: r.hospital_name,
    areaLabel: r.area_label,
    lat: r.lat,
    lng: r.lng,
    nextDueDate: nextDue,
    lastTransfusionDate: r.last_transfusion_date ? String(r.last_transfusion_date).slice(0, 10) : null,
    status: r.status,
    isVerified: r.is_verified,
    verifiedByOrg: r.verified_by_org,
    verifiedOrgName: r.verified_org_name ?? null,
    verifiedAt: r.verified_at,
    activeCycleRequestId: activeId,
    daysUntilDue: computeDaysUntilDue(nextDue),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

async function loadRecurringById(id: string): Promise<LoadedRecurringRow | null> {
  const res = await query<LoadedRecurringRow>(
    `SELECT r.*, o.name AS verified_org_name, br.status AS active_request_status
     FROM recurring_patient_registrations r
     LEFT JOIN organizations o ON o.id = r.verified_by_org
     LEFT JOIN blood_requests br ON br.id = r.active_cycle_request_id
     WHERE r.id = $1`,
    [id],
  );
  return res.rows[0] ?? null;
}

async function enrichRecurring(r: LoadedRecurringRow) {
  const [nearbyStock, pool] = await Promise.all([
    findNearbyStock(r.lat, r.lng, r.blood_group, r.component),
    countRotatingPoolDonors(r.lat, r.lng, r.blood_group, r.component, 40, r.user_id),
  ]);
  return {
    ...serializeRecurring(r),
    nearbyStock,
    rotatingPoolCount: pool.recurringOptInDonors,
    totalEligibleDonors: pool.totalEligibleDonors,
  };
}

recurringRouter.get('/recurring-registrations/mine', requireAuth, async (req, res, next) => {
  try {
    const resRows = await query<LoadedRecurringRow>(
      `SELECT r.*, o.name AS verified_org_name, br.status AS active_request_status
       FROM recurring_patient_registrations r
       LEFT JOIN organizations o ON o.id = r.verified_by_org
       LEFT JOIN blood_requests br ON br.id = r.active_cycle_request_id
       WHERE r.user_id = $1
       ORDER BY (r.status = 'ACTIVE') DESC, r.next_due_date ASC, r.created_at DESC`,
      [req.user!.id],
    );
    const registrations = await Promise.all(resRows.rows.map(enrichRecurring));
    res.json({ registrations });
  } catch (err) {
    next(err);
  }
});

recurringRouter.post('/recurring-registrations', requireAuth, async (req, res, next) => {
  try {
    const parsed = CreateRecurringSchema.parse(req.body);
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
    if (parsed.nextDueDate < minAllowedDate) {
      res.status(400).json({ error: 'Next transfusion date cannot be in the past.' });
      return;
    }

    const flags = detectFlags(
      parsed.conditionNotes,
      parsed.patientFirstName,
      parsed.patientLastName,
      parsed.hospitalName,
    );
    if (flags.length > 0) {
      res.status(400).json({
        error: 'Please remove payment terms or phone numbers from the hospital or medical notes.',
      });
      return;
    }

    const coords = await resolveCoords(parsed.areaLabel || parsed.hospitalName, parsed.lat, parsed.lng);

    const insertedId = await withTransaction(async (client) => {
      await client.query(
        `UPDATE users
         SET roles = CASE WHEN NOT ('SEEKER' = ANY(roles)) THEN array_append(roles, 'SEEKER') ELSE roles END,
             updated_at = NOW()
         WHERE id = $1`,
        [req.user!.id],
      );

      const ins = await client.query<{ id: string }>(
        `INSERT INTO recurring_patient_registrations (
          user_id, patient_first_name, patient_last_name,
          attendee_first_name, attendee_last_name, attendee_phone,
          condition_type, condition_notes, blood_group, component,
          units_per_cycle, interval_days, reminder_days_before,
          hospital_name, area_label, lat, lng, next_due_date, last_transfusion_date
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
        RETURNING id`,
        [
          req.user!.id,
          parsed.patientFirstName,
          parsed.patientLastName,
          parsed.attendeeFirstName,
          parsed.attendeeLastName,
          attendeePhone,
          parsed.conditionType,
          parsed.conditionNotes,
          parsed.bloodGroup,
          parsed.component,
          parsed.unitsPerCycle,
          parsed.intervalDays,
          parsed.reminderDaysBefore,
          parsed.hospitalName,
          parsed.areaLabel,
          coords.lat,
          coords.lng,
          parsed.nextDueDate,
          parsed.lastTransfusionDate ?? null,
        ],
      );
      return ins.rows[0].id;
    });

    await recordAudit(req.user!.id, 'recurring_patient.registered', 'recurring_registration', insertedId, {
      conditionType: parsed.conditionType,
      bloodGroup: parsed.bloodGroup,
      intervalDays: parsed.intervalDays,
    });

    const loaded = await loadRecurringById(insertedId);
    res.status(201).json({ registration: await enrichRecurring(loaded!) });
  } catch (err) {
    if (zodError(res, err, 'Invalid recurring registration')) return;
    next(err);
  }
});

recurringRouter.patch('/recurring-registrations/:id', requireAuth, async (req, res, next) => {
  try {
    const existing = await loadRecurringById(String(req.params.id));
    if (!existing || existing.user_id !== req.user!.id) {
      res.status(404).json({ error: 'Recurring schedule not found.' });
      return;
    }

    const parsed = PatchRecurringSchema.parse(req.body);
    if (parsed.conditionNotes !== undefined || parsed.hospitalName !== undefined) {
      const flags = detectFlags(parsed.conditionNotes ?? '', parsed.hospitalName ?? '');
      if (flags.length > 0) {
        res.status(400).json({
          error: 'Please remove payment terms or phone numbers from the hospital or medical notes.',
        });
        return;
      }
    }

    let lat = existing.lat;
    let lng = existing.lng;
    if (parsed.areaLabel !== undefined && parsed.areaLabel !== existing.area_label) {
      const coords = await resolveCoords(parsed.areaLabel || parsed.hospitalName || existing.hospital_name);
      lat = coords.lat;
      lng = coords.lng;
    }

    await query(
      `UPDATE recurring_patient_registrations
       SET status = COALESCE($1, status),
           interval_days = COALESCE($2, interval_days),
           units_per_cycle = COALESCE($3, units_per_cycle),
           reminder_days_before = COALESCE($4, reminder_days_before),
           next_due_date = COALESCE($5::date, next_due_date),
           hospital_name = COALESCE($6, hospital_name),
           area_label = COALESCE($7, area_label),
           condition_notes = COALESCE($8, condition_notes),
           lat = $9,
           lng = $10,
           last_reminded_for_date = CASE WHEN $5::date IS NOT NULL THEN NULL ELSE last_reminded_for_date END,
           updated_at = NOW()
       WHERE id = $11`,
      [
        parsed.status ?? null,
        parsed.intervalDays ?? null,
        parsed.unitsPerCycle ?? null,
        parsed.reminderDaysBefore ?? null,
        parsed.nextDueDate ?? null,
        parsed.hospitalName ?? null,
        parsed.areaLabel ?? null,
        parsed.conditionNotes ?? null,
        lat,
        lng,
        existing.id,
      ],
    );

    await recordAudit(req.user!.id, 'recurring_patient.updated', 'recurring_registration', existing.id, parsed);
    const updated = await loadRecurringById(existing.id);
    res.json({ registration: await enrichRecurring(updated!) });
  } catch (err) {
    if (zodError(res, err, 'Invalid update')) return;
    next(err);
  }
});

recurringRouter.post('/recurring-registrations/:id/skip', requireAuth, async (req, res, next) => {
  try {
    const existing = await loadRecurringById(String(req.params.id));
    if (!existing || existing.user_id !== req.user!.id) {
      res.status(404).json({ error: 'Recurring schedule not found.' });
      return;
    }
    if (existing.active_cycle_request_id && existing.active_request_status === 'OPEN') {
      res.status(409).json({
        error: 'Cancel or fulfill the current open cycle request before skipping to the next date.',
      });
      return;
    }

    const baseDate = String(existing.next_due_date).slice(0, 10);
    const nextDue = computeNextDueDate(baseDate, existing.interval_days);
    await query(
      `UPDATE recurring_patient_registrations
       SET next_due_date = $1::date,
           last_reminded_for_date = NULL,
           active_cycle_request_id = NULL,
           updated_at = NOW()
       WHERE id = $2`,
      [nextDue, existing.id],
    );

    await recordAudit(req.user!.id, 'recurring_patient.cycle_skipped', 'recurring_registration', existing.id, {
      previousDueDate: baseDate,
      nextDueDate: nextDue,
    });
    const updated = await loadRecurringById(existing.id);
    res.json({ registration: await enrichRecurring(updated!) });
  } catch (err) {
    next(err);
  }
});

recurringRouter.post('/recurring-registrations/:id/confirm-cycle', requireAuth, async (req, res, next) => {
  try {
    const existing = await loadRecurringById(String(req.params.id));
    if (!existing || existing.user_id !== req.user!.id) {
      res.status(404).json({ error: 'Recurring schedule not found.' });
      return;
    }
    if (existing.status !== 'ACTIVE') {
      res.status(409).json({ error: 'Resume this recurring schedule before requesting a cycle.' });
      return;
    }
    if (existing.active_cycle_request_id && existing.active_request_status === 'OPEN') {
      res.status(409).json({ error: 'An open blood request is already active for this cycle.' });
      return;
    }

    const todayIso = formatUtcIsoDate(new Date());
    const dueIso = String(existing.next_due_date).slice(0, 10);
    const requiredDate = dueIso >= todayIso ? dueIso : todayIso;
    const noteTag = `[${existing.condition_type.replace('_', ' ')}]`;
    const notes = existing.condition_notes
      ? `${noteTag} ${existing.condition_notes}`
      : `${noteTag} Planned regular transfusion cycle`;

    const requestRow = await createRequest(req.user!.id, {
      patientName: `${existing.patient_first_name} ${existing.patient_last_name}`.trim(),
      patientFirstName: existing.patient_first_name,
      patientLastName: existing.patient_last_name,
      attendeeFirstName: existing.attendee_first_name,
      attendeeLastName: existing.attendee_last_name,
      attendeePhone: existing.attendee_phone,
      requiredDate,
      bloodGroup: existing.blood_group,
      component: existing.component,
      unitsNeeded: existing.units_per_cycle,
      urgency: 'NORMAL',
      isSos: false,
      hospitalName: existing.hospital_name,
      areaLabel: existing.area_label,
      lat: existing.lat,
      lng: existing.lng,
      notes,
      recurringRegistrationId: existing.id,
      isVerified: existing.is_verified,
      verifiedByOrg: existing.verified_by_org,
    });

    await query(
      `UPDATE recurring_patient_registrations
       SET active_cycle_request_id = $1,
           last_reminded_for_date = $2::date,
           updated_at = NOW()
       WHERE id = $3`,
      [requestRow.id, dueIso, existing.id],
    );

    const { alerted, centresAlerted } = await notifyNearbyEligibleDonorsOnSubmit(requestRow);
    if (!requestRow.flagged || requestRow.is_verified) {
      broadcastPublicEvent({ type: 'feed:updated', payload: { id: requestRow.id, status: 'OPEN' } });
    }
    await recordAudit(req.user!.id, 'recurring_patient.cycle_confirmed', 'recurring_registration', existing.id, {
      bloodRequestId: requestRow.id,
      alerted,
    });

    const [detail, updated] = await Promise.all([
      buildDetail((await loadRequest(requestRow.id))!),
      loadRecurringById(existing.id),
    ]);

    res.status(201).json({
      ...detail,
      registration: await enrichRecurring(updated!),
      alerted,
      centresAlerted,
    });
  } catch (err) {
    next(err);
  }
});
