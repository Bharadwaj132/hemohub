import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth, requireRole } from '../middleware/auth';
import { recordAudit } from '../services/audit';
import { BLOOD_GROUPS, COMPONENTS } from '../services/compatibility';
import { resolveAreaQuery } from '../services/geo';
import { normalizeIndianPhone } from '../services/phones';

export const adminRouter = Router();

const CreateOrgSchema = z.object({
  name: z.string().min(3).max(160),
  kind: z.enum(['BLOOD_BANK', 'HOSPITAL_BLOOD_CENTRE']),
  licenseNo: z.string().max(64).optional().default(''),
  address: z.string().min(4).max(240),
  locality: z.string().min(2).max(80),
  city: z.string().min(2).max(80).default('Hyderabad'),
  state: z.string().max(80).default('Telangana'),
  pincode: z.string().max(12).optional().default(''),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  publicPhone: z.string().min(8).max(32),
  publicEmail: z.string().email().or(z.literal('')).optional().default(''),
  isVerified: z.boolean().optional().default(true),
});

const AssignAdminSchema = z.object({
  phone: z.string().min(10),
  fullName: z.string().max(100).optional(),
  role: z.enum(['ADMIN', 'STAFF']).default('ADMIN'),
});

adminRouter.use('/admin', requireAuth, requireRole('SUPER_ADMIN'));

adminRouter.get('/admin/overview', async (_req, res, next) => {
  try {
    const [orgs, units, donors, eligibleDonors, requests, donations, logs] = await Promise.all([
      query<{ count: string }>('SELECT COUNT(*)::text AS count FROM organizations WHERE is_active = TRUE'),
      query<{ sum: string }>('SELECT COALESCE(SUM(units_available), 0)::text AS sum FROM blood_inventory'),
      query<{ count: string }>('SELECT COUNT(*)::text AS count FROM donor_profiles'),
      query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM donor_profiles
         WHERE is_available = TRUE
           AND (last_donation_date IS NULL OR last_donation_date <= CURRENT_DATE - CASE WHEN sex = 'F' THEN INTERVAL '120 days' ELSE INTERVAL '90 days' END)
           AND (birth_year IS NULL OR (EXTRACT(YEAR FROM CURRENT_DATE)::int - birth_year BETWEEN 18 AND 65))`,
      ),
      query<{ status: string; count: string }>(
        'SELECT status, COUNT(*)::text AS count FROM contact_requests GROUP BY status',
      ),
      query<{ count: string }>('SELECT COUNT(*)::text AS count FROM donation_records'),
      query(
        `SELECT a.id, a.action, a.target_type, a.target_id, a.metadata, a.created_at,
                COALESCE(u.full_name, u.phone, 'System') AS actor_label
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.actor_id
         ORDER BY a.created_at DESC
         LIMIT 25`,
      ),
    ]);

    const requestSummary: Record<string, number> = {};
    for (const r of requests.rows) {
      requestSummary[r.status] = Number(r.count);
    }

    res.json({
      metrics: {
        organizations: Number(orgs.rows[0]?.count ?? 0),
        totalInventoryUnits: Number(units.rows[0]?.sum ?? 0),
        totalDonors: Number(donors.rows[0]?.count ?? 0),
        eligibleAvailableDonors: Number(eligibleDonors.rows[0]?.count ?? 0),
        verifiedDonations: Number(donations.rows[0]?.count ?? 0),
        contactRequests: requestSummary,
      },
      auditLogs: logs.rows,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/admin/organizations', async (_req, res, next) => {
  try {
    const orgsRes = await query(
      `SELECT
         o.id, o.name, o.kind, o.license_no, o.address, o.locality, o.city, o.state, o.pincode,
         o.lat, o.lng, o.public_phone, o.public_email, o.source, o.is_verified, o.is_active, o.created_at,
         COALESCE(SUM(bi.units_available), 0)::int AS total_units
       FROM organizations o
       LEFT JOIN blood_inventory bi ON bi.organization_id = o.id
       GROUP BY o.id
       ORDER BY o.created_at DESC, o.name ASC`,
    );

    const adminsRes = await query<{
      organization_id: string;
      user_id: string;
      phone: string;
      full_name: string;
      role: string;
    }>(
      `SELECT oa.organization_id, oa.user_id, u.phone, u.full_name, oa.role
       FROM organization_admins oa
       JOIN users u ON u.id = oa.user_id`,
    );

    const adminsByOrg = new Map<string, typeof adminsRes.rows>();
    for (const row of adminsRes.rows) {
      const list = adminsByOrg.get(row.organization_id) ?? [];
      list.push(row);
      adminsByOrg.set(row.organization_id, list);
    }

    res.json({
      organizations: orgsRes.rows.map((o) => ({
        ...o,
        admins: adminsByOrg.get(o.id) ?? [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/admin/organizations', async (req, res, next) => {
  try {
    const parsed = CreateOrgSchema.parse(req.body);
    let lat = parsed.lat;
    let lng = parsed.lng;
    let city = parsed.city;
    let state = parsed.state;

    if (lat === undefined || lng === undefined) {
      const resolved = await resolveAreaQuery(`${parsed.locality} ${parsed.city}`);
      lat = resolved[0]?.lat ?? 17.44;
      lng = resolved[0]?.lng ?? 78.39;
      city = resolved[0]?.city ?? parsed.city;
      state = resolved[0]?.state ?? parsed.state;
    }

    const created = await withTransaction(async (client) => {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO organizations (
          name, kind, license_no, address, locality, city, state, pincode,
          lat, lng, public_phone, public_email, source, is_verified, is_active
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'manual',$13,true)
        RETURNING id`,
        [
          parsed.name.trim(),
          parsed.kind,
          parsed.licenseNo,
          parsed.address.trim(),
          parsed.locality.trim(),
          city,
          state,
          parsed.pincode,
          lat,
          lng,
          parsed.publicPhone.trim(),
          parsed.publicEmail,
          parsed.isVerified,
        ],
      );
      const orgId = inserted.rows[0].id;

      // Initialize zeroed inventory slots for clean admin management
      for (const bg of BLOOD_GROUPS) {
        for (const comp of COMPONENTS) {
          await client.query(
            `INSERT INTO blood_inventory (organization_id, blood_group, component, units_available, updated_by)
             VALUES ($1,$2,$3,0,$4) ON CONFLICT DO NOTHING`,
            [orgId, bg, comp, req.user!.id],
          );
        }
      }
      return orgId;
    });

    await recordAudit(req.user!.id, 'organization.created', 'organization', created, {
      name: parsed.name,
      locality: parsed.locality,
    });

    res.status(201).json({ id: created });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid organization fields' });
      return;
    }
    next(err);
  }
});

adminRouter.patch('/admin/organizations/:id', async (req, res, next) => {
  try {
    const body = z
      .object({
        isVerified: z.boolean().optional(),
        isActive: z.boolean().optional(),
        publicPhone: z.string().min(8).max(32).optional(),
      })
      .parse(req.body);

    const updated = await query(
      `UPDATE organizations
       SET is_verified = COALESCE($1, is_verified),
           is_active = COALESCE($2, is_active),
           public_phone = COALESCE($3, public_phone),
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, is_verified, is_active, public_phone`,
      [body.isVerified ?? null, body.isActive ?? null, body.publicPhone ?? null, req.params.id],
    );
    if (!updated.rows[0]) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }
    await recordAudit(req.user!.id, 'organization.updated', 'organization', req.params.id, body);
    res.json({ organization: updated.rows[0] });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid update' });
      return;
    }
    next(err);
  }
});

adminRouter.post('/admin/organizations/:id/admins', async (req, res, next) => {
  try {
    const parsed = AssignAdminSchema.parse(req.body);
    const phone = normalizeIndianPhone(parsed.phone);
    const orgId = req.params.id;

    const orgCheck = await query('SELECT id, name FROM organizations WHERE id = $1', [orgId]);
    if (!orgCheck.rows[0]) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }

    const assignedUser = await withTransaction(async (client) => {
      const existing = await client.query<{ id: string; roles: string[]; full_name: string }>(
        'SELECT id, roles, full_name FROM users WHERE phone = $1',
        [phone],
      );

      let userId: string;
      if (existing.rows[0]) {
        userId = existing.rows[0].id;
        await client.query(
          `UPDATE users
           SET roles = CASE WHEN NOT ('ORG_ADMIN' = ANY(roles)) THEN array_append(roles, 'ORG_ADMIN') ELSE roles END,
               full_name = CASE WHEN full_name = '' AND $2 <> '' THEN $2 ELSE full_name END,
               updated_at = NOW()
           WHERE id = $1`,
          [userId, parsed.fullName?.trim() ?? ''],
        );
      } else {
        const created = await client.query<{ id: string }>(
          `INSERT INTO users (phone, full_name, roles)
           VALUES ($1, $2, ARRAY['ORG_ADMIN']::TEXT[])
           RETURNING id`,
          [phone, parsed.fullName?.trim() ?? ''],
        );
        userId = created.rows[0].id;
      }

      await client.query(
        `INSERT INTO organization_admins (user_id, organization_id, role, assigned_by)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, organization_id) DO UPDATE SET role = EXCLUDED.role`,
        [userId, orgId, parsed.role, req.user!.id],
      );

      return { userId, phone };
    });

    await recordAudit(req.user!.id, 'organization.admin_assigned', 'organization', orgId, {
      userId: assignedUser.userId,
      phone: assignedUser.phone,
      role: parsed.role,
    });

    res.status(201).json({
      userId: assignedUser.userId,
      organizationId: orgId,
      phone: assignedUser.phone,
      role: parsed.role,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid admin assignment' });
      return;
    }
    if (err instanceof Error && err.message.includes('mobile number')) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

adminRouter.delete('/admin/organizations/:id/admins/:userId', async (req, res, next) => {
  try {
    await query(
      'DELETE FROM organization_admins WHERE organization_id = $1 AND user_id = $2',
      [req.params.id, req.params.userId],
    );
    await recordAudit(req.user!.id, 'organization.admin_removed', 'organization', req.params.id, {
      userId: req.params.userId,
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ---------- Trust & safety: reports and flagged requests ----------

adminRouter.get('/admin/safety', async (_req, res, next) => {
  try {
    const [reports, flagged] = await Promise.all([
      query<{
        id: string;
        reason: string;
        details: string;
        status: string;
        created_at: string;
        reporter_name: string;
        reported_name: string;
        reported_phone: string;
        reported_user_id: string;
        report_count: number;
      }>(
        `SELECT r.id, r.reason, r.details, r.status, r.created_at, r.reported_user_id,
                a.full_name AS reporter_name, b.full_name AS reported_name, b.phone AS reported_phone,
                (SELECT COUNT(*)::int FROM user_reports x WHERE x.reported_user_id = r.reported_user_id) AS report_count
         FROM user_reports r
         JOIN users a ON a.id = r.reporter_id
         JOIN users b ON b.id = r.reported_user_id
         ORDER BY (r.status = 'OPEN') DESC, r.created_at DESC
         LIMIT 100`,
      ),
      query<{
        id: string;
        blood_group: string;
        hospital_name: string;
        notes: string;
        flag_reasons: string[];
        is_verified: boolean;
        status: string;
        created_at: string;
      }>(
        `SELECT id, blood_group, hospital_name, notes, flag_reasons, is_verified, status, created_at
         FROM blood_requests WHERE flagged = TRUE ORDER BY created_at DESC LIMIT 50`,
      ),
    ]);
    res.json({
      reports: reports.rows.map((r) => ({
        id: r.id,
        reason: r.reason,
        details: r.details,
        status: r.status,
        createdAt: r.created_at,
        reporterName: r.reporter_name || 'User',
        reportedUserId: r.reported_user_id,
        reportedName: r.reported_name || 'User',
        reportedPhone: r.reported_phone,
        reportCount: r.report_count,
      })),
      flaggedRequests: flagged.rows.map((f) => ({
        id: f.id,
        bloodGroup: f.blood_group,
        hospitalName: f.hospital_name,
        notes: f.notes,
        flagReasons: f.flag_reasons,
        isVerified: f.is_verified,
        status: f.status,
        createdAt: f.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/admin/reports/:id/resolve', async (req, res, next) => {
  try {
    const body = z.object({ suspendUser: z.boolean().default(false) }).parse(req.body ?? {});
    const r = await query<{ reported_user_id: string }>(
      `UPDATE user_reports SET status = 'RESOLVED' WHERE id = $1 RETURNING reported_user_id`,
      [req.params.id],
    );
    if (!r.rows[0]) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    if (body.suspendUser) {
      await query(`UPDATE users SET is_active = FALSE, updated_at = NOW() WHERE id = $1`, [r.rows[0].reported_user_id]);
    }
    await recordAudit(req.user!.id, body.suspendUser ? 'user.suspended' : 'report.resolved', 'user_report', String(req.params.id));
    res.json({ resolved: true, suspended: body.suspendUser });
  } catch (err) {
    next(err);
  }
});
