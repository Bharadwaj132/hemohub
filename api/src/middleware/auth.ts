import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { query } from '../db/pool';

export type UserRole = 'SUPER_ADMIN' | 'ORG_ADMIN' | 'DONOR' | 'SEEKER';
export type AuthPortal = 'STANDARD' | 'SUPER_ADMIN';

export interface AuthUser {
  id: string;
  phone: string;
  fullName: string;
  roles: UserRole[];
  preferredLanguage: string;
  isActive: boolean;
  authPortal: AuthPortal;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signAccessToken(
  user: { id: string; roles: string[] },
  authPortal: AuthPortal = 'STANDARD',
): string {
  return jwt.sign({ sub: user.id, roles: user.roles, authPortal }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

async function loadUserFromToken(token: string): Promise<AuthUser | null> {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as { sub: string; authPortal?: AuthPortal };
    const res = await query<{
      id: string;
      phone: string;
      full_name: string;
      roles: UserRole[];
      preferred_language: string;
      is_active: boolean;
    }>(
      `SELECT id, phone, full_name, roles, preferred_language, is_active
       FROM users WHERE id = $1`,
      [decoded.sub],
    );
    const row = res.rows[0];
    if (!row || !row.is_active) return null;

    if (decoded.authPortal === 'SUPER_ADMIN' && !row.roles.includes('SUPER_ADMIN')) {
      return null;
    }

    const authPortal: AuthPortal =
      decoded.authPortal === 'SUPER_ADMIN' && row.roles.includes('SUPER_ADMIN')
        ? 'SUPER_ADMIN'
        : 'STANDARD';

    // Strip SUPER_ADMIN privileges from standard-portal sessions so normal /login tokens cannot reach admin APIs.
    const roles =
      authPortal === 'SUPER_ADMIN' ? row.roles : row.roles.filter((r) => r !== 'SUPER_ADMIN');

    return {
      id: row.id,
      phone: row.phone,
      fullName: row.full_name,
      roles,
      preferredLanguage: row.preferred_language,
      isActive: row.is_active,
      authPortal,
    };
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = extractBearer(req);
  if (token) {
    const user = await loadUserFromToken(token);
    if (user) req.user = user;
  }
  next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in with OTP.' });
    return;
  }
  const user = await loadUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const hasRole = allowedRoles.some((role) => req.user!.roles.includes(role));
    if (!hasRole) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

export async function requireOrgAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const orgId = typeof req.params.orgId === 'string' ? req.params.orgId : String(req.params.orgId ?? '');
  if (!orgId) {
    res.status(400).json({ error: 'Organization ID is required.' });
    return;
  }
  if (req.user.roles.includes('SUPER_ADMIN')) {
    next();
    return;
  }
  const membership = await query<{ role: string }>(
    `SELECT role FROM organization_admins WHERE user_id = $1 AND organization_id = $2`,
    [req.user.id, orgId],
  );
  if (membership.rows.length === 0) {
    res.status(403).json({ error: 'You are not assigned as an admin for this organization.' });
    return;
  }
  next();
}
