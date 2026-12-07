import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth, signAccessToken, type UserRole } from '../middleware/auth';
import { recordAudit } from '../services/audit';
import { requestOtpChallenge, verifyOtpChallenge } from '../services/otp';
import { normalizeIndianPhone } from '../services/phones';

export const authRouter = Router();

const OtpRequestSchema = z.object({
  phone: z.string().min(10, 'Enter a valid 10-digit mobile number'),
});

const OtpVerifySchema = z.object({
  phone: z.string().min(10),
  code: z.string().length(6, 'Enter the 6-digit verification code'),
  fullName: z.string().max(100).optional(),
  roleChoice: z.enum(['SEEKER', 'DONOR', 'BOTH']).optional(),
  preferredLanguage: z.enum(['en', 'te', 'hi', 'kn']).optional(),
});

const UpdateMeSchema = z.object({
  fullName: z.string().min(1).max(100).optional(),
  preferredLanguage: z.enum(['en', 'te', 'hi', 'kn']).optional(),
  addRole: z.enum(['DONOR', 'SEEKER']).optional(),
});

async function buildUserSessionPayload(userId: string) {
  const userRes = await query<{
    id: string;
    phone: string;
    full_name: string;
    roles: UserRole[];
    preferred_language: string;
  }>(
    `SELECT id, phone, full_name, roles, preferred_language FROM users WHERE id = $1`,
    [userId],
  );
  const user = userRes.rows[0];
  const orgsRes = await query<{
    id: string;
    name: string;
    kind: string;
    locality: string;
    city: string;
    role: string;
  }>(
    `SELECT o.id, o.name, o.kind, o.locality, o.city, oa.role
     FROM organization_admins oa
     JOIN organizations o ON o.id = oa.organization_id
     WHERE oa.user_id = $1 AND o.is_active = TRUE
     ORDER BY o.name ASC`,
    [userId],
  );
  const unreadRes = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM notifications WHERE user_id = $1 AND channel = 'IN_APP' AND read_at IS NULL`,
    [userId],
  );
  const donorRes = await query<{ blood_group: string; is_available: boolean }>(
    `SELECT blood_group, is_available FROM donor_profiles WHERE user_id = $1`,
    [userId],
  );

  return {
    id: user.id,
    phone: user.phone,
    fullName: user.full_name,
    roles: user.roles,
    preferredLanguage: user.preferred_language,
    organizations: orgsRes.rows,
    unreadNotifications: Number(unreadRes.rows[0]?.count ?? 0),
    hasDonorProfile: donorRes.rows.length > 0,
    donorBloodGroup: donorRes.rows[0]?.blood_group ?? null,
    donorAvailable: donorRes.rows[0]?.is_available ?? null,
  };
}

authRouter.post('/auth/otp/request', async (req, res, next) => {
  try {
    const parsed = OtpRequestSchema.parse(req.body);
    const phone = normalizeIndianPhone(parsed.phone);
    const challenge = await requestOtpChallenge(phone);
    res.status(202).json({
      phone,
      ...challenge,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid input' });
      return;
    }
    if (err instanceof Error && err.message.includes('mobile number')) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

authRouter.post('/auth/otp/verify', async (req, res, next) => {
  try {
    const parsed = OtpVerifySchema.parse(req.body);
    const phone = normalizeIndianPhone(parsed.phone);

    try {
      await verifyOtpChallenge(phone, parsed.code);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }

    const { userId, isNew } = await withTransaction(async (client) => {
      const existing = await client.query<{ id: string; roles: UserRole[]; full_name: string }>(
        'SELECT id, roles, full_name FROM users WHERE phone = $1',
        [phone],
      );

      if (existing.rows[0]) {
        const row = existing.rows[0];
        if (parsed.fullName && !row.full_name) {
          await client.query('UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2', [
            parsed.fullName.trim(),
            row.id,
          ]);
        }
        return { userId: row.id, isNew: false };
      }

      const roles: UserRole[] =
        parsed.roleChoice === 'DONOR'
          ? ['DONOR']
          : parsed.roleChoice === 'BOTH'
            ? ['DONOR', 'SEEKER']
            : ['SEEKER'];

      const inserted = await client.query<{ id: string }>(
        `INSERT INTO users (phone, full_name, roles, preferred_language)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [phone, parsed.fullName?.trim() ?? '', roles, parsed.preferredLanguage ?? 'en'],
      );
      return { userId: inserted.rows[0].id, isNew: true };
    });

    const user = await buildUserSessionPayload(userId);
    const accessToken = signAccessToken({ id: user.id, roles: user.roles });

    await recordAudit(user.id, isNew ? 'auth.registered' : 'auth.login', 'user', user.id, {
      roles: user.roles,
    });

    res.json({
      accessToken,
      isNew,
      user,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid verification request' });
      return;
    }
    if (err instanceof Error && err.message.includes('mobile number')) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const payload = await buildUserSessionPayload(req.user!.id);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const parsed = UpdateMeSchema.parse(req.body);
    const userId = req.user!.id;

    if (parsed.fullName !== undefined) {
      await query('UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2', [
        parsed.fullName.trim(),
        userId,
      ]);
    }
    if (parsed.preferredLanguage !== undefined) {
      await query('UPDATE users SET preferred_language = $1, updated_at = NOW() WHERE id = $2', [
        parsed.preferredLanguage,
        userId,
      ]);
    }
    if (parsed.addRole && !req.user!.roles.includes(parsed.addRole)) {
      await query(
        `UPDATE users SET roles = array_append(roles, $1::text), updated_at = NOW()
         WHERE id = $2 AND NOT ($1 = ANY(roles))`,
        [parsed.addRole, userId],
      );
    }

    const payload = await buildUserSessionPayload(userId);
    res.json(payload);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid profile update' });
      return;
    }
    next(err);
  }
});
