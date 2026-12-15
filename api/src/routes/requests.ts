import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { recordAudit } from '../services/audit';
import { isEmergencyRequest } from '../services/matching';
import { dispatchNotification } from '../services/notifications';
import { maskDonorAlias } from '../services/phones';
import { detectFlags } from '../services/safety';
import { pushToUser } from '../ws/hub';

export const requestsRouter = Router();

const RespondSchema = z.object({
  action: z.enum(['REVOKE']),
});

const ChatMessageSchema = z.object({
  body: z.string().trim().min(1).max(1000),
});

function canRevealDonorContact(row: {
  status: string;
  blood_request_id: string | null;
  share_phone: boolean;
  contact_share_consent: boolean;
  br_urgency: string | null;
  br_is_sos: boolean | null;
}): boolean {
  if (!row.blood_request_id) return false;
  if (!['APPROVED', 'COMPLETED'].includes(row.status)) return false;
  if (!row.share_phone || !row.contact_share_consent) return false;
  return isEmergencyRequest({ urgency: row.br_urgency ?? 'NORMAL', is_sos: Boolean(row.br_is_sos) });
}

requestsRouter.post('/requests', requireAuth, (_req, res) => {
  res.status(410).json({
    error: 'Single-donor contact requests have been removed. Submit a blood request to notify nearby eligible donors.',
  });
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
      contact_share_consent: boolean;
      blood_request_id: string | null;
      br_urgency: string | null;
      br_is_sos: boolean | null;
    }>(
      `SELECT
         cr.id,
         cr.share_phone,
         cr.contact_share_consent,
         cr.blood_request_id,
         br.urgency AS br_urgency,
         br.is_sos AS br_is_sos,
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
       LEFT JOIN blood_requests br ON br.id = cr.blood_request_id
       WHERE cr.seeker_id = $1 AND cr.blood_request_id IS NOT NULL
       ORDER BY cr.created_at DESC`,
      [req.user!.id],
    );

    const requests = rows.rows.map((r) => {
      const unlocked = canRevealDonorContact(r);
      return {
        id: r.id,
        donorId: r.donor_id,
        donorAlias: maskDonorAlias(r.donor_id, r.donor_name),
        donorName: unlocked ? r.donor_name || 'Verified Donor' : null,
        donorPhone: unlocked ? r.donor_phone : null,
        sharesPhone: unlocked,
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

requestsRouter.get('/requests/received', requireAuth, (_req, res) => {
  res.json({ requests: [] });
});

requestsRouter.post('/requests/:id/respond', requireAuth, async (req, res, next) => {
  try {
    const parsed = RespondSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(410).json({
        error: 'Single-donor contact requests have been removed. Respond to blood requests in Donor Hub.',
      });
      return;
    }

    const outcome = await withTransaction(async (client) => {
      const resRow = await client.query<{
        id: string;
        seeker_id: string;
        donor_id: string;
        hospital_name: string;
        status: string;
        blood_request_id: string | null;
      }>(
        `SELECT id, seeker_id, donor_id, hospital_name, status, blood_request_id
         FROM contact_requests WHERE id = $1 FOR UPDATE`,
        [String(req.params.id)],
      );
      const row = resRow.rows[0];
      if (!row) return { ok: false as const, error: 'Contact request not found.', status: 404 as const };
      if (!row.blood_request_id) {
        return {
          ok: false as const,
          error: 'Single-donor contact requests have been removed.',
          status: 410 as const,
        };
      }
      if (row.donor_id !== req.user!.id) {
        return { ok: false as const, error: 'Only the donor can withdraw this share.', status: 403 as const };
      }
      if (row.status !== 'APPROVED') {
        return { ok: false as const, error: 'Only an approved contact share can be revoked.', status: 409 as const };
      }

      await client.query(
        `UPDATE contact_requests
         SET status = 'REVOKED', share_phone = FALSE, contact_share_consent = FALSE, responded_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [row.id],
      );
      await client.query(
        `UPDATE blood_request_responses
         SET status = 'WITHDRAWN', contact_share_consent = FALSE, responded_at = NOW()
         WHERE contact_request_id = $1 AND status IN ('ACCEPTED_SHARE', 'ACCEPTED_PRIVATE')`,
        [row.id],
      );
      return { ok: true as const, row };
    });

    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    await recordAudit(req.user!.id, 'contact_request.revoke', 'contact_request', outcome.row.id);
    await dispatchNotification({
      userId: outcome.row.seeker_id,
      channels: ['IN_APP'],
      kind: 'CONTACT_REVOKED',
      title: 'Donor withdrew response',
      body: `A donor withdrew their response for ${outcome.row.hospital_name}.`,
      actionUrl: `/requests/${outcome.row.blood_request_id}`,
      metadata: { requestId: outcome.row.id, bloodRequestId: outcome.row.blood_request_id },
    });
    pushToUser(outcome.row.seeker_id, { type: 'request:updated', payload: { id: outcome.row.id, status: 'REVOKED' } });
    pushToUser(outcome.row.donor_id, { type: 'request:updated', payload: { id: outcome.row.id, status: 'REVOKED' } });

    res.json({ id: outcome.row.id, status: 'REVOKED' });
  } catch (err) {
    next(err);
  }
});

requestsRouter.get('/consent/:token', (_req, res) => {
  res.status(410).json({
    error: 'Single-donor approval links have been retired. Please respond to broadcast blood requests in Donor Hub.',
  });
});

requestsRouter.post('/consent/:token/respond', (_req, res) => {
  res.status(410).json({
    error: 'Single-donor approval links have been retired. Please respond to broadcast blood requests in Donor Hub.',
  });
});

// ---- In-app Chat (Only after donor accepts a blood request) ----

requestsRouter.get('/requests/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const reqCheck = await query<{
      seeker_id: string;
      donor_id: string;
      status: string;
      blood_request_id: string | null;
      share_phone: boolean;
      contact_share_consent: boolean;
      br_urgency: string | null;
      br_is_sos: boolean | null;
    }>(
      `SELECT cr.seeker_id, cr.donor_id, cr.status, cr.blood_request_id,
              cr.share_phone, cr.contact_share_consent, br.urgency AS br_urgency, br.is_sos AS br_is_sos
       FROM contact_requests cr
       LEFT JOIN blood_requests br ON br.id = cr.blood_request_id
       WHERE cr.id = $1`,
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
      res.status(403).json({ error: 'Chat unlocks only after the donor accepts the blood request.' });
      return;
    }

    const revealDonorName = canRevealDonorContact(cr);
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
      messages: messages.rows.map((m) => {
        const isDonorMsg = m.sender_id === cr.donor_id;
        const senderName =
          isDonorMsg && !revealDonorName
            ? maskDonorAlias(cr.donor_id, m.sender_name)
            : m.sender_name || (isDonorMsg ? 'Donor' : 'Seeker');
        return {
          id: m.id,
          senderId: m.sender_id,
          senderName,
          isMine: m.sender_id === req.user!.id,
          body: m.body,
          flagged: m.flagged,
          createdAt: m.created_at,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

requestsRouter.post('/requests/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const parsed = ChatMessageSchema.parse(req.body);
    const reqCheck = await query<{
      seeker_id: string;
      donor_id: string;
      status: string;
      blood_request_id: string | null;
      share_phone: boolean;
      contact_share_consent: boolean;
      br_urgency: string | null;
      br_is_sos: boolean | null;
    }>(
      `SELECT cr.seeker_id, cr.donor_id, cr.status, cr.blood_request_id,
              cr.share_phone, cr.contact_share_consent, br.urgency AS br_urgency, br.is_sos AS br_is_sos
       FROM contact_requests cr
       LEFT JOIN blood_requests br ON br.id = cr.blood_request_id
       WHERE cr.id = $1`,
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
      res.status(403).json({ error: 'In-app chat is active only for open accepted requests.' });
      return;
    }

    const revealDonorName = canRevealDonorContact(cr);
    const isDonorSending = req.user!.id === cr.donor_id;
    const displaySenderName =
      isDonorSending && !revealDonorName
        ? maskDonorAlias(cr.donor_id, req.user!.fullName)
        : req.user!.fullName || 'Participant';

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
      senderName: displaySenderName,
      body: parsed.body,
      flagged,
      createdAt: inserted.rows[0].created_at,
    };

    const peerId = isDonorSending ? cr.seeker_id : cr.donor_id;
    pushToUser(peerId, { type: 'chat:message', payload });
    pushToUser(req.user!.id, { type: 'chat:message', payload });

    await dispatchNotification({
      userId: peerId,
      channels: ['IN_APP'],
      kind: 'CHAT_MESSAGE',
      title: `New message from ${displaySenderName}`,
      body: parsed.body.slice(0, 120),
      actionUrl: isDonorSending && cr.blood_request_id ? `/requests/${cr.blood_request_id}` : isDonorSending ? '/requests' : '/donor',
      metadata: { requestId: req.params.id, bloodRequestId: cr.blood_request_id },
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
