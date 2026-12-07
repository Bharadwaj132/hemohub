import { Router } from 'express';
import { query } from '../db/pool';
import { env } from '../config/env';
import { requireAuth } from '../middleware/auth';

export const notificationsRouter = Router();

notificationsRouter.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    const rows = await query<{
      id: string;
      channel: string;
      kind: string;
      title: string;
      body: string;
      action_url: string;
      metadata: Record<string, unknown>;
      read_at: string | null;
      created_at: string;
    }>(
      `SELECT id, channel, kind, title, body, action_url, metadata, read_at, created_at
       FROM notifications
       WHERE user_id = $1 AND channel = 'IN_APP'
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user!.id],
    );
    res.json({
      notifications: rows.rows.map((n) => ({
        id: n.id,
        channel: n.channel,
        kind: n.kind,
        title: n.title,
        body: n.body,
        actionUrl: n.action_url,
        metadata: n.metadata,
        readAt: n.read_at,
        createdAt: n.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/notifications/:id/read', requireAuth, async (req, res, next) => {
  try {
    await query(
      `UPDATE notifications SET read_at = COALESCE(read_at, NOW())
       WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user!.id],
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/**
 * Demo/Evaluation Simulator Feed: shows simulated SMS & WhatsApp messages
 * so evaluators can inspect OTPs and click donor approval links without paid Twilio/Meta keys.
 */
notificationsRouter.get('/notifications/simulator-feed', async (req, res, next) => {
  try {
    if (env.NODE_ENV === 'production' && env.OTP_MODE !== 'demo') {
      res.status(404).json({ error: 'Simulator feed disabled in live production mode.' });
      return;
    }

    const phoneFilter = req.query.phone ? String(req.query.phone).trim() : '';
    const rows = phoneFilter
      ? await query(
          `SELECT id, recipient_phone, channel, kind, title, body, action_url, metadata, created_at
           FROM notifications
           WHERE channel IN ('SMS_SIM', 'WHATSAPP_SIM') AND recipient_phone LIKE $1
           ORDER BY created_at DESC LIMIT 30`,
          [`%${phoneFilter}%`],
        )
      : await query(
          `SELECT id, recipient_phone, channel, kind, title, body, action_url, metadata, created_at
           FROM notifications
           WHERE channel IN ('SMS_SIM', 'WHATSAPP_SIM')
           ORDER BY created_at DESC LIMIT 30`,
        );

    res.json({
      messages: rows.rows.map((m) => ({
        id: m.id,
        recipientPhone: m.recipient_phone,
        channel: m.channel,
        kind: m.kind,
        title: m.title,
        body: m.body,
        actionUrl: m.action_url,
        metadata: m.metadata,
        createdAt: m.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});
