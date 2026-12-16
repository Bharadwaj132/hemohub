import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth, signAccessToken, type AuthPortal, type UserRole } from '../middleware/auth';
import { recordAudit } from '../services/audit';
import { requestOtpChallenge, verifyOtpChallenge } from '../services/otp';
import { normalizeIndianPhone } from '../services/phones';

export const authRouter = Router();

export const STANDARD_LOGIN_ROLES = ['ORG_ADMIN', 'SEEKER', 'DONOR'] as const;
export const LOGIN_ROLES = ['SUPER_ADMIN', ...STANDARD_LOGIN_ROLES] as const;
export type LoginRole = (typeof LOGIN_ROLES)[number];

const OtpRequestSchema = z.object({
  phone: z.string().min(10, 'Enter a valid 10-digit mobile number'),
  loginRole: z.enum(LOGIN_ROLES).optional(),
});

const SuperAdminOtpRequestSchema = z.object({
  phone: z.string().min(10, 'Enter a valid 10-digit mobile number'),
});

const AccountStatusSchema = z.object({
  phone: z.string().min(10, 'Enter a valid 10-digit mobile number'),
});

const OtpVerifySchema = z.object({
  phone: z.string().min(10),
  code: z.string().length(6, 'Enter the 6-digit verification code'),
  fullName: z.string().max(100).optional(),
  roleChoice: z.enum(['SEEKER', 'DONOR', 'BOTH']).optional(),
  loginRole: z.enum(LOGIN_ROLES).optional(),
  preferredLanguage: z.enum(['en', 'te', 'hi', 'kn']).optional(),
});

const SuperAdminOtpVerifySchema = z.object({
  phone: z.string().min(10),
  code: z.string().length(6, 'Enter the 6-digit verification code'),
  preferredLanguage: z.enum(['en', 'te', 'hi', 'kn']).optional(),
});

export function resolveRolesForLogin(
  existingRoles: UserRole[] | null,
  loginRole?: LoginRole,
  roleChoice?: 'SEEKER' | 'DONOR' | 'BOTH',
  activeOrgCount = 0,
): { ok: true; roles: UserRole[] } | { ok: false; status: 403; error: string } {
  if (loginRole === 'SUPER_ADMIN') {
    if (!existingRoles || !existingRoles.includes('SUPER_ADMIN')) {
      return {
        ok: false,
        status: 403,
        error: 'This mobile number is not authorized for Super Admin access.',
      };
    }
    return { ok: true, roles: existingRoles };
  }

  if (loginRole === 'ORG_ADMIN') {
    if (!existingRoles || !existingRoles.includes('ORG_ADMIN') || activeOrgCount < 1) {
      return {
        ok: false,
        status: 403,
        error: 'This mobile number is not assigned to any blood bank or hospital centre.',
      };
    }
    return { ok: true, roles: existingRoles };
  }

  if (!existingRoles) {
    if (roleChoice === 'BOTH') return { ok: true, roles: ['DONOR', 'SEEKER'] };
    if (roleChoice === 'DONOR' || loginRole === 'DONOR') return { ok: true, roles: ['DONOR'] };
    return { ok: true, roles: ['SEEKER'] };
  }

  const nextRoles = new Set<UserRole>(existingRoles);
  if (loginRole === 'DONOR') {
    nextRoles.add('DONOR');
    if (roleChoice === 'BOTH') nextRoles.add('SEEKER');
  } else if (loginRole === 'SEEKER') {
    nextRoles.add('SEEKER');
    if (roleChoice === 'BOTH') nextRoles.add('DONOR');
  }
  return { ok: true, roles: [...nextRoles] };
}

async function authorizeLoginAttempt(
  phone: string,
  loginRole?: LoginRole,
  portal: AuthPortal = 'STANDARD',
) {
  const userRes = await query<{ id: string; roles: UserRole[]; is_active: boolean }>(
    'SELECT id, roles, is_active FROM users WHERE phone = $1',
    [phone],
  );
  const existing = userRes.rows[0] ?? null;
  if (existing && !existing.is_active) {
    return {
      ok: false as const,
      status: 403 as const,
      error: 'Your account is suspended. Please contact support.',
    };
  }

  if (portal === 'STANDARD') {
    if (loginRole === 'SUPER_ADMIN' || existing?.roles.includes('SUPER_ADMIN')) {
      return {
        ok: false as const,
        status: 403 as const,
        error: 'Super Admin authentication is only permitted through the restricted /superadmin portal.',
      };
    }
  }

  let activeOrgCount = 0;
  if (existing && loginRole === 'ORG_ADMIN') {
    const orgRes = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM organization_admins oa
       JOIN organizations o ON o.id = oa.organization_id
       WHERE oa.user_id = $1 AND o.is_active = TRUE`,
      [existing.id],
    );
    activeOrgCount = Number(orgRes.rows[0]?.count ?? 0);
  }

  return resolveRolesForLogin(existing?.roles ?? null, loginRole, undefined, activeOrgCount);
}

function handleAuthRouteError(
  res: Response,
  next: NextFunction,
  err: unknown,
  zodFallback: string,
): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: err.errors[0]?.message ?? zodFallback });
    return;
  }
  if (err instanceof Error && err.message.includes('mobile number')) {
    res.status(400).json({ error: err.message });
    return;
  }
  next(err);
}

const UpdateMeSchema = z.object({
  fullName: z.string().min(1).max(100).optional(),
  preferredLanguage: z.enum(['en', 'te', 'hi', 'kn']).optional(),
  addRole: z.enum(['DONOR', 'SEEKER']).optional(),
});

async function buildUserSessionPayload(userId: string, authPortal: AuthPortal = 'STANDARD') {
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

  const roles =
    authPortal === 'SUPER_ADMIN'
      ? user.roles
      : user.roles.filter((r) => r !== 'SUPER_ADMIN');

  return {
    id: user.id,
    phone: user.phone,
    fullName: user.full_name,
    roles,
    preferredLanguage: user.preferred_language,
    organizations: orgsRes.rows,
    unreadNotifications: Number(unreadRes.rows[0]?.count ?? 0),
    hasDonorProfile: donorRes.rows.length > 0,
    donorBloodGroup: donorRes.rows[0]?.blood_group ?? null,
    donorAvailable: donorRes.rows[0]?.is_available ?? null,
  };
}

authRouter.post('/auth/account-status', async (req, res, next) => {
  try {
    const parsed = AccountStatusSchema.parse(req.body);
    const phone = normalizeIndianPhone(parsed.phone);
    const userRes = await query<{
      id: string;
      is_active: boolean;
      roles: UserRole[];
      has_donor_profile: boolean;
    }>(
      `SELECT u.id, u.is_active, u.roles,
              EXISTS (SELECT 1 FROM donor_profiles dp WHERE dp.user_id = u.id) AS has_donor_profile
       FROM users u
       WHERE u.phone = $1`,
      [phone],
    );
    const existing = userRes.rows[0] ?? null;
    if (existing && !existing.is_active) {
      res.status(403).json({ error: 'Your account is suspended. Please contact support.' });
      return;
    }
    res.json({
      registered: Boolean(existing),
      hasDonorProfile: Boolean(existing?.has_donor_profile),
      isDonor: Boolean(existing && (existing.has_donor_profile || existing.roles.includes('DONOR'))),
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Enter a valid 10-digit mobile number' });
      return;
    }
    if (err instanceof Error && err.message.includes('mobile number')) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

authRouter.post('/auth/otp/request', async (req, res, next) => {
  try {
    const parsed = OtpRequestSchema.parse(req.body);
    const phone = normalizeIndianPhone(parsed.phone);
    const authz = await authorizeLoginAttempt(phone, parsed.loginRole, 'STANDARD');
    if (!authz.ok) {
      res.status(authz.status).json({ error: authz.error });
      return;
    }
    const challenge = await requestOtpChallenge(phone);
    res.status(202).json({
      phone,
      loginRole: parsed.loginRole ?? null,
      ...challenge,
    });
  } catch (err) {
    handleAuthRouteError(res, next, err, 'Invalid input');
  }
});

authRouter.post('/auth/otp/verify', async (req, res, next) => {
  try {
    const parsed = OtpVerifySchema.parse(req.body);
    const phone = normalizeIndianPhone(parsed.phone);
    const authz = await authorizeLoginAttempt(phone, parsed.loginRole, 'STANDARD');
    if (!authz.ok) {
      res.status(authz.status).json({ error: authz.error });
      return;
    }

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
        const resolved = resolveRolesForLogin(row.roles, parsed.loginRole, parsed.roleChoice, 1);
        const nextRoles = resolved.ok ? resolved.roles : row.roles;
        const rolesChanged =
          nextRoles.length !== row.roles.length || nextRoles.some((r) => !row.roles.includes(r));

        if (rolesChanged) {
          await client.query('UPDATE users SET roles = $1, updated_at = NOW() WHERE id = $2', [
            nextRoles,
            row.id,
          ]);
        }
        if (parsed.fullName && !row.full_name) {
          await client.query('UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2', [
            parsed.fullName.trim(),
            row.id,
          ]);
        }
        return { userId: row.id, isNew: false };
      }

      const resolved = resolveRolesForLogin(null, parsed.loginRole, parsed.roleChoice, 0);
      const roles = resolved.ok ? resolved.roles : (['SEEKER'] as UserRole[]);

      const inserted = await client.query<{ id: string }>(
        `INSERT INTO users (phone, full_name, roles, preferred_language)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [phone, parsed.fullName?.trim() ?? '', roles, parsed.preferredLanguage ?? 'en'],
      );
      return { userId: inserted.rows[0].id, isNew: true };
    });

    const user = await buildUserSessionPayload(userId, 'STANDARD');
    const accessToken = signAccessToken({ id: user.id, roles: user.roles }, 'STANDARD');

    await recordAudit(user.id, isNew ? 'auth.registered' : 'auth.login', 'user', user.id, {
      roles: user.roles,
      loginRole: parsed.loginRole ?? null,
    });

    res.json({
      accessToken,
      isNew,
      loginRole: parsed.loginRole ?? null,
      user,
    });
  } catch (err) {
    handleAuthRouteError(res, next, err, 'Invalid verification request');
  }
});

// Restricted Super Admin OTP endpoints — only reachable for verified active SUPER_ADMIN accounts via /superadmin
authRouter.post('/auth/superadmin/otp/request', async (req, res, next) => {
  try {
    const parsed = SuperAdminOtpRequestSchema.parse(req.body);
    const phone = normalizeIndianPhone(parsed.phone);
    const authz = await authorizeLoginAttempt(phone, 'SUPER_ADMIN', 'SUPER_ADMIN');
    if (!authz.ok) {
      res.status(authz.status).json({ error: authz.error });
      return;
    }
    const challenge = await requestOtpChallenge(phone);
    res.status(202).json({
      phone,
      loginRole: 'SUPER_ADMIN',
      ...challenge,
    });
  } catch (err) {
    handleAuthRouteError(res, next, err, 'Invalid input');
  }
});

authRouter.post('/auth/superadmin/otp/verify', async (req, res, next) => {
  try {
    const parsed = SuperAdminOtpVerifySchema.parse(req.body);
    const phone = normalizeIndianPhone(parsed.phone);
    const authz = await authorizeLoginAttempt(phone, 'SUPER_ADMIN', 'SUPER_ADMIN');
    if (!authz.ok) {
      res.status(authz.status).json({ error: authz.error });
      return;
    }

    try {
      await verifyOtpChallenge(phone, parsed.code);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }

    const userRes = await query<{ id: string; roles: UserRole[]; is_active: boolean }>(
      'SELECT id, roles, is_active FROM users WHERE phone = $1',
      [phone],
    );
    const row = userRes.rows[0];
    if (!row || !row.is_active || !row.roles.includes('SUPER_ADMIN')) {
      res.status(403).json({ error: 'This mobile number is not authorized for Super Admin access.' });
      return;
    }

    const user = await buildUserSessionPayload(row.id, 'SUPER_ADMIN');
    const accessToken = signAccessToken({ id: user.id, roles: user.roles }, 'SUPER_ADMIN');

    await recordAudit(user.id, 'auth.superadmin_login', 'user', user.id, {
      roles: user.roles,
      loginRole: 'SUPER_ADMIN',
    });

    res.json({
      accessToken,
      isNew: false,
      loginRole: 'SUPER_ADMIN',
      user,
    });
  } catch (err) {
    handleAuthRouteError(res, next, err, 'Invalid verification request');
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const payload = await buildUserSessionPayload(req.user!.id, req.user!.authPortal);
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

    const payload = await buildUserSessionPayload(userId, req.user!.authPortal);
    res.json(payload);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid profile update' });
      return;
    }
    next(err);
  }
});
