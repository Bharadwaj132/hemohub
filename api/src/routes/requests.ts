import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { recordAudit } from '../services/audit';
import { BLOOD_GROUPS } from '../services/compatibility';
import { evaluateDonorEligibility, restDaysFor } from '../services/cooldown';
import { dispatchNotification } from '../services/notifications';
import { maskDonorAlias, maskPhone } from '../services/phones';
import { detectFlags } from '../services/safety';
import { pushToUser } from '../ws/hub';

export const requestsRouter = Router();

const CreateRequestSchema = z.object({
  donorId: z.string().uuid(),
  bloodGroup: z.enum(BLOOD_GROUPS),
  unitsNeeded: z.number().int().min(1).max(10).default(1),
  urgency: z.enum(['NORMAL', 'URGENT']).default('URGENT'),
  hospitalName: z.string().min(2).max(120),
  areaLabel: z.string().max(80).optional().default(''),
  notes: z.string().max(400).optional().default(''),
  seekerConsentGiven: z.literal(true, {
    errorMap: () => ({ message: 'Consent to share your contact with the approving donor is required.' }),
  }),
});

const RespondSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT', 'REVOKE']),
});

const ChatMessageSchema = z.object({
  body: z.string().trim().min(1).max(1000),
});

async function applyConsentDecision(
  requestId: string,
  donorId: string,
  action: 'APPROVE' | 'REJECT' | 'REVOKE',
): Promise<
  | { ok: false; error: string; status: 404 | 403 | 409 }
  | {
      ok: true;
      row: {
        id: string;
        seeker_id: string;
        donor_id: string;
        blood_group: string;
        hospital_name: string;
        status: string;
        expires_at: string;
      };
    }
> {
  return withTransaction(async (client) => {
    const res = await client.query<{
      id: string;
      seeker_id: string;
      donor_id: string;
      blood_group: string;
      hospital_name: string;
      status: string;
      expires_at: string;
    }>(
      `SELECT id, seeker_id, donor_id, blood_group, hospital_name, status, expires_at
       FROM contact_requests WHERE id = $1 FOR UPDATE`,
      [requestId],
    );
    const row = res.rows[0];
    if (!row) return { ok: false, error: 'Contact request not found.', status: 404 };
    if (row.donor_id !== donorId) {
      return { ok: false, error: 'Only the requested donor can respond.', status: 403 };
    }

    if (action === 'APPROVE' || action === 'REJECT') {
      if (row.status !== 'PENDING') {
        return { ok: false, error: `Request is already ${row.status}.`, status: 409 };
      }
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        await client.query(`UPDATE contact_requests SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1`, [row.id]);
        return { ok: false, error: 'This contact request has expired.', status: 409 };
      }
    }

    if (action === 'REVOKE' && row.status !== 'APPROVED') {
      return { ok: false, error: 'Only an approved contact share can be revoked.', status: 409 };
    }

    const nextStatus =
      action === 'APPROVE' ? 'APPROVED' : action === 'REJECT' ? 'REJECTED' : 'REVOKED';

    await client.query(
      `UPDATE contact_requests
       SET status = $1, responded_at = NOW(), updated_at = NOW()
       WHERE id = $2`,
      [nextStatus, row.id],
    );

    if (action === 'REVOKE') {
      await client.query(
        `UPDATE blood_request_responses
         SET status = 'WITHDRAWN', responded_at = NOW()
         WHERE contact_request_id = $1 AND status IN ('ACCEPTED_SHARE', 'ACCEPTED_PRIVATE')`,
        [row.id],
      );
    }

    return { ok: true, row: { ...row, status: nextStatus } };
  });
}

async function notifySeekerOfDecision(
  row: { id: string; seeker_id: string; donor_id: string; blood_group: string; hospital_name: string; status: string },
) {
  const seekerRes = await query<{ phone: string }>('SELECT phone FROM users WHERE id = $1', [row.seeker_id]);
  const seekerPhone = seekerRes.rows[0]?.phone ?? '';

  if (row.status === 'APPROVED') {
    await dispatchNotification({
      userId: row.seeker_id,
      recipientPhone: seekerPhone,
      channels: ['IN_APP', 'SMS_SIM', 'WHATSAPP_SIM'],
      kind: 'CONTACT_APPROVED',
      title: `Donor approved your ${row.blood_group} contact request!`,
      body: `Contact details are now unlocked for ${row.hospital_name}. Open My Requests to call or chat.`,
      actionUrl: '/requests',
      metadata: { requestId: row.id },
    });
  } else if (row.status === 'REJECTED') {
    await dispatchNotification({
      userId: row.seeker_id,
      recipientPhone: seekerPhone,
      channels: ['IN_APP'],
      kind: 'CONTACT_REJECTED',
      title: `Request declined for ${row.blood_group}`,
      body: `The donor is unable to donate for ${row.hospital_name} right now. Search nearby donors or blood banks.`,
      actionUrl: '/search',
      metadata: { requestId: row.id },
    });
  } else if (row.status === 'REVOKED') {
    await dispatchNotification({
      userId: row.seeker_id,
      recipientPhone: seekerPhone,
      channels: ['IN_APP'],
      kind: 'CONTACT_REVOKED',
      title: `Contact share withdrawn`,
      body: `The donor withdrew contact access for ${row.hospital_name}.`,
      actionUrl: '/requests',
      metadata: { requestId: row.id },
    });
  }

  pushToUser(row.seeker_id, {
    type: 'request:updated',
    payload: { id: row.id, status: row.status },
  });
  pushToUser(row.donor_id, {
    type: 'request:updated',
    payload: { id: row.id, status: row.status },
  });
}

requestsRouter.post('/requests', requireAuth, async (req, res, next) => {
  try {
    const parsed = CreateRequestSchema.parse(req.body);
    const seekerId = req.user!.id;

    if (parsed.donorId === seekerId) {
      res.status(400).json({ error: 'You cannot request contact from yourself.' });
      return;
    }

    const donorRes = await query<{
      user_id: string;
      phone: string;
      full_name: string;
      is_available: boolean;
      last_donation_date: string | null;
      sex: 'M' | 'F' | null;
      is_active: boolean;
    }>(
      `SELECT dp.user_id, u.phone, u.full_name, dp.is_available, dp.last_donation_date, dp.sex, u.is_active
       FROM donor_profiles dp
       JOIN users u ON u.id = dp.user_id
       WHERE dp.user_id = $1`,
      [parsed.donorId],
    );
    const donor = donorRes.rows[0];
    if (!donor || !donor.is_active) {
      res.status(404).json({ error: 'Donor not found.' });
      return;
    }
    if (!donor.is_available) {
      res.status(409).json({ error: 'This donor is currently marked unavailable.' });
      return;
    }
    const eligibility = evaluateDonorEligibility(donor.last_donation_date, new Date(), restDaysFor(donor.sex));
    if (!eligibility.isEligible) {
      res.status(409).json({
        error: `Donor is in the 3-month cooldown period until ${eligibility.nextEligibleDate}.`,
      });
      return;
    }

    const existing = await query<{ id: string; status: string }>(
      `SELECT id, status FROM contact_requests
       WHERE seeker_id = $1 AND donor_id = $2 AND status IN ('PENDING', 'APPROVED')
       ORDER BY created_at DESC LIMIT 1`,
      [seekerId, parsed.donorId],
    );
    if (existing.rows[0]) {
      res.status(409).json({
        error: `You already have an ${existing.rows[0].status.toLowerCase()} request with this donor.`,
        existingRequestId: existing.rows[0].id,
      });
      return;
    }

    const approvalToken = crypto.randomBytes(16).toString('hex');
    const inserted = await query<{ id: string; status: string; created_at: string; expires_at: string }>(
      `INSERT INTO contact_requests (
        seeker_id, donor_id, blood_group, units_needed, urgency,
        hospital_name, area_label, notes, status, approval_token, seeker_consent_given, expires_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'PENDING',$9,true, NOW() + INTERVAL '24 hours')
      RETURNING id, status, created_at, expires_at`,
      [
        seekerId,
        parsed.donorId,
        parsed.bloodGroup,
        parsed.unitsNeeded,
        parsed.urgency,
        parsed.hospitalName.trim(),
        parsed.areaLabel.trim(),
        parsed.notes.trim(),
        approvalToken,
      ],
    );

    const requestRow = inserted.rows[0];
    const seekerLabel = req.user!.fullName || `Seeker (${maskPhone(req.user!.phone)})`;
    const approvalPath = `/consent/${approvalToken}`;

    await dispatchNotification({
      userId: donor.user_id,
      recipientPhone: donor.phone,
      channels: ['IN_APP', 'SMS_SIM', 'WHATSAPP_SIM'],
      kind: 'CONTACT_REQUEST',
      title: `New ${parsed.bloodGroup} Blood Contact Request (${parsed.urgency})`,
      body: `${seekerLabel} requested your contact for ${parsed.hospitalName}. Open approval link to unlock or decline.`,
      actionUrl: approvalPath,
      metadata: {
        requestId: requestRow.id,
        approvalToken,
        bloodGroup: parsed.bloodGroup,
        hospitalName: parsed.hospitalName,
      },
    });

    await recordAudit(seekerId, 'contact_request.created', 'contact_request', requestRow.id, {
      donorId: parsed.donorId,
      bloodGroup: parsed.bloodGroup,
    });

    res.status(201).json({
      id: requestRow.id,
      status: requestRow.status,
      createdAt: requestRow.created_at,
      expiresAt: requestRow.expires_at,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid request payload' });
      return;
    }
    next(err);
  }
});

requestsRouter.get('/requests/sent', requireAuth, async (req, res, next) => {
  try {
    const rows = await query<{
      id: string;
      donor_id: string;
      donor_name: string;
      donor_phone: string;
      donor_locality: string;
      donor_city: string;
      blood_group: string;
      units_needed: number;
      urgency: string;
      hospital_name: string;
      area_label: string;
      notes: string;
      status: string;
      responded_at: string | null;
      expires_at: string;
      created_at: string;
      share_phone: boolean;
      blood_request_id: string | null;
    }>(
      `SELECT
         cr.id,
         cr.share_phone,
         cr.blood_request_id,
         cr.donor_id,
         u.full_name AS donor_name,
         u.phone AS donor_phone,
         COALESCE(dp.locality, '') AS donor_locality,
         COALESCE(dp.city, '') AS donor_city,
         cr.blood_group,
         cr.units_needed,
         cr.urgency,
         cr.hospital_name,
         cr.area_label,
         cr.notes,
         cr.status,
         cr.responded_at,
         cr.expires_at,
         cr.created_at
       FROM contact_requests cr
       JOIN users u ON u.id = cr.donor_id
       LEFT JOIN donor_profiles dp ON dp.user_id = cr.donor_id
       WHERE cr.seeker_id = $1
       ORDER BY cr.created_at DESC`,
      [req.user!.id],
    );

    const requests = rows.rows.map((r) => {
      const unlocked = r.status === 'APPROVED' || r.status === 'COMPLETED';
      return {
        id: r.id,
        donorId: r.donor_id,
        donorAlias: maskDonorAlias(r.donor_id, r.donor_name),
        donorName: unlocked ? r.donor_name || 'Verified Donor' : null,
        donorPhone: unlocked && r.share_phone ? r.donor_phone : null,
        sharesPhone: r.share_phone,
        bloodRequestId: r.blood_request_id,
        donorLocality: r.donor_locality,
        donorCity: r.donor_city,
        bloodGroup: r.blood_group,
        unitsNeeded: r.units_needed,
        urgency: r.urgency,
        hospitalName: r.hospital_name,
        areaLabel: r.area_label,
        notes: r.notes,
        status: r.status,
        respondedAt: r.responded_at,
        expiresAt: r.expires_at,
        createdAt: r.created_at,
      };
    });

    res.json({ requests });
  } catch (err) {
    next(err);
  }
});

requestsRouter.get('/requests/received', requireAuth, async (req, res, next) => {
  try {
    const rows = await query<{
      id: string;
      seeker_id: string;
      seeker_name: string;
      seeker_phone: string;
      blood_group: string;
      units_needed: number;
      urgency: string;
      hospital_name: string;
      area_label: string;
      notes: string;
      status: string;
      approval_token: string;
      responded_at: string | null;
      expires_at: string;
      created_at: string;
    }>(
      `SELECT
         cr.id,
         cr.seeker_id,
         u.full_name AS seeker_name,
         u.phone AS seeker_phone,
         cr.blood_group,
         cr.units_needed,
         cr.urgency,
         cr.hospital_name,
         cr.area_label,
         cr.notes,
         cr.status,
         cr.approval_token,
         cr.responded_at,
         cr.expires_at,
         cr.created_at
       FROM contact_requests cr
       JOIN users u ON u.id = cr.seeker_id
       WHERE cr.donor_id = $1
       ORDER BY cr.created_at DESC`,
      [req.user!.id],
    );

    res.json({
      requests: rows.rows.map((r) => ({
        id: r.id,
        seekerId: r.seeker_id,
        seekerName: r.seeker_name || 'Blood Seeker',
        seekerPhone: r.status === 'APPROVED' || r.status === 'COMPLETED' ? r.seeker_phone : maskPhone(r.seeker_phone),
        bloodGroup: r.blood_group,
        unitsNeeded: r.units_needed,
        urgency: r.urgency,
        hospitalName: r.hospital_name,
        areaLabel: r.area_label,
        notes: r.notes,
        status: r.status,
        approvalToken: r.approval_token,
        respondedAt: r.responded_at,
        expiresAt: r.expires_at,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

requestsRouter.post('/requests/:id/respond', requireAuth, async (req, res, next) => {
  try {
    const parsed = RespondSchema.parse(req.body);
    const outcome = await applyConsentDecision(String(req.params.id), req.user!.id, parsed.action);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    await recordAudit(req.user!.id, `contact_request.${parsed.action.toLowerCase()}`, 'contact_request', outcome.row.id);
    await notifySeekerOfDecision(outcome.row);
    res.json({ id: outcome.row.id, status: outcome.row.status });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid response action' });
      return;
    }
    next(err);
  }
});

requestsRouter.get('/consent/:token', async (req, res, next) => {
  try {
    const rows = await query<{
      id: string;
      seeker_name: string;
      donor_alias_id: string;
      donor_locality: string;
      blood_group: string;
      units_needed: number;
      urgency: string;
      hospital_name: string;
      area_label: string;
      notes: string;
      status: string;
      expires_at: string;
      created_at: string;
    }>(
      `SELECT
         cr.id,
         u.full_name AS seeker_name,
         cr.donor_id AS donor_alias_id,
         COALESCE(dp.locality, '') AS donor_locality,
         cr.blood_group,
         cr.units_needed,
         cr.urgency,
         cr.hospital_name,
         cr.area_label,
         cr.notes,
         cr.status,
         cr.expires_at,
         cr.created_at
       FROM contact_requests cr
       JOIN users u ON u.id = cr.seeker_id
       LEFT JOIN donor_profiles dp ON dp.user_id = cr.donor_id
       WHERE cr.approval_token = $1`,
      [req.params.token],
    );
    const row = rows.rows[0];
    if (!row) {
      res.status(404).json({ error: 'Consent link is invalid or not found.' });
      return;
    }
    res.json({
      request: {
        id: row.id,
        seekerName: row.seeker_name || 'Blood Seeker',
        donorAlias: maskDonorAlias(row.donor_alias_id),
        donorLocality: row.donor_locality,
        bloodGroup: row.blood_group,
        unitsNeeded: row.units_needed,
        urgency: row.urgency,
        hospitalName: row.hospital_name,
        areaLabel: row.area_label,
        notes: row.notes,
        status: row.status,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

requestsRouter.post('/consent/:token/respond', async (req, res, next) => {
  try {
    const parsed = RespondSchema.parse(req.body);
    const lookup = await query<{ id: string; donor_id: string }>(
      'SELECT id, donor_id FROM contact_requests WHERE approval_token = $1',
      [req.params.token],
    );
    const target = lookup.rows[0];
    if (!target) {
      res.status(404).json({ error: 'Consent link is invalid.' });
      return;
    }

    const outcome = await applyConsentDecision(target.id, target.donor_id, parsed.action);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    await recordAudit(target.donor_id, `contact_request.link_${parsed.action.toLowerCase()}`, 'contact_request', outcome.row.id);
    await notifySeekerOfDecision(outcome.row);
    res.json({ id: outcome.row.id, status: outcome.row.status });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid consent action' });
      return;
    }
    next(err);
  }
});

// ---- In-app Chat (Only after donor approval) ----

requestsRouter.get('/requests/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const reqCheck = await query<{ seeker_id: string; donor_id: string; status: string }>(
      'SELECT seeker_id, donor_id, status FROM contact_requests WHERE id = $1',
      [req.params.id],
    );
    const cr = reqCheck.rows[0];
    if (!cr) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    if (cr.seeker_id !== req.user!.id && cr.donor_id !== req.user!.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    if (!['APPROVED', 'COMPLETED'].includes(cr.status)) {
      res.status(403).json({ error: 'Chat unlocks only after the donor approves the contact request.' });
      return;
    }

    const messages = await query<{
      id: string;
      sender_id: string;
      sender_name: string;
      body: string;
      flagged: boolean;
      created_at: string;
    }>(
      `SELECT m.id, m.sender_id, u.full_name AS sender_name, m.body, m.flagged, m.created_at
       FROM chat_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.contact_request_id = $1
       ORDER BY m.created_at ASC`,
      [req.params.id],
    );

    res.json({
      messages: messages.rows.map((m) => ({
        id: m.id,
        senderId: m.sender_id,
        senderName: m.sender_name || (m.sender_id === cr.donor_id ? 'Donor' : 'Seeker'),
        isMine: m.sender_id === req.user!.id,
        body: m.body,
        flagged: m.flagged,
        createdAt: m.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

requestsRouter.post('/requests/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const parsed = ChatMessageSchema.parse(req.body);
    const reqCheck = await query<{ seeker_id: string; donor_id: string; status: string }>(
      'SELECT seeker_id, donor_id, status FROM contact_requests WHERE id = $1',
      [req.params.id],
    );
    const cr = reqCheck.rows[0];
    if (!cr) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    if (cr.seeker_id !== req.user!.id && cr.donor_id !== req.user!.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    if (cr.status !== 'APPROVED') {
      res.status(403).json({ error: 'In-app chat is active only for approved contact requests.' });
      return;
    }

    const flagged = detectFlags(parsed.body).includes('MONEY_MENTION');
    const inserted = await query<{ id: string; created_at: string }>(
      `INSERT INTO chat_messages (contact_request_id, sender_id, body, flagged)
       VALUES ($1, $2, $3, $4)
       RETURNING id, created_at`,
      [req.params.id, req.user!.id, parsed.body, flagged],
    );

    const payload = {
      id: inserted.rows[0].id,
      contactRequestId: req.params.id,
      senderId: req.user!.id,
      senderName: req.user!.fullName || 'Participant',
      body: parsed.body,
      flagged,
      createdAt: inserted.rows[0].created_at,
    };

    const peerId = req.user!.id === cr.seeker_id ? cr.donor_id : cr.seeker_id;
    pushToUser(peerId, { type: 'chat:message', payload });
    pushToUser(req.user!.id, { type: 'chat:message', payload });

    await dispatchNotification({
      userId: peerId,
      channels: ['IN_APP'],
      kind: 'CHAT_MESSAGE',
      title: `New message from ${req.user!.fullName || 'Hemohub User'}`,
      body: parsed.body.slice(0, 120),
      actionUrl: req.user!.id === cr.seeker_id ? '/donor' : '/requests',
      metadata: { requestId: req.params.id },
    });

    res.status(201).json({ message: { ...payload, isMine: true } });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Message cannot be empty' });
      return;
    }
    next(err);
  }
});
