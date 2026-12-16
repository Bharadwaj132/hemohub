import type { SessionUser, UserRole } from '../api/types';

export type StandardLoginRole = 'ORG_ADMIN' | 'DONOR' | 'SEEKER';
export type LoginRole = UserRole;

export function isSuperAdminUser(user: SessionUser | null): boolean {
  return Boolean(user?.roles.includes('SUPER_ADMIN'));
}

export function isOrgAdminUser(user: SessionUser | null): boolean {
  return Boolean(
    user &&
      (user.roles.includes('ORG_ADMIN') ||
        user.roles.includes('SUPER_ADMIN') ||
        (user.organizations?.length ?? 0) > 0),
  );
}

export function isDonorUser(user: SessionUser | null): boolean {
  return Boolean(user && (user.roles.includes('DONOR') || user.hasDonorProfile));
}

export function isSeekerUser(user: SessionUser | null): boolean {
  return Boolean(
    user &&
      (user.roles.includes('SEEKER') ||
        user.roles.includes('SUPER_ADMIN') ||
        user.roles.includes('ORG_ADMIN')),
  );
}

export function getDashboardPathForRole(role: LoginRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return '/admin';
    case 'ORG_ADMIN':
      return '/org';
    case 'DONOR':
      return '/donor';
    case 'SEEKER':
    default:
      return '/search';
  }
}

export function getDefaultDashboardForUser(user: SessionUser | null): string {
  if (isSuperAdminUser(user)) return '/admin';
  if (isOrgAdminUser(user)) return '/org';
  if (isSeekerUser(user)) return '/search';
  if (isDonorUser(user)) return '/donor';
  return '/';
}

export function canAccessRoute(path: string, user: SessionUser): boolean {
  if (path.startsWith('/admin') || path.startsWith('/superadmin')) return isSuperAdminUser(user);
  if (path.startsWith('/org')) return isOrgAdminUser(user);
  if (path.startsWith('/donor')) return isDonorUser(user);
  if (path.startsWith('/requests')) return isSeekerUser(user);
  return true;
}

export function inferLoginRoleFromPath(path?: string): StandardLoginRole {
  if (path?.startsWith('/org')) return 'ORG_ADMIN';
  if (path?.startsWith('/donor')) return 'DONOR';
  return 'SEEKER';
}

export function sanitizeReturnPath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  if (!raw.startsWith('/') || raw.startsWith('//')) return null;
  return raw;
}
