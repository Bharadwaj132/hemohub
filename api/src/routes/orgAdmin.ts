import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth, requireOrgAdmin } from '../middleware/auth';
import { recordAudit } from '../services/audit';
import { BLOOD_GROUPS, COMPONENTS } from '../services/compatibility';
import { computeStarTier } from '../services/cooldown';
import { haversineKm } from '../services/geo';
import { dispatchNotification } from '../services/notifications';

export const orgAdminRouter = Router();

const InventoryUpdateSchema = z.object({
  updates: z
    .array(
      z.object({
        bloodGroup: z.enum(BLOOD_GROUPS),
        component: z.enum(COMPONENTS).default('WB'),
        unitsAvailable: z.number().int().min(0).max(5000),
        lowStockThreshold: z.number().int().min(0).max(500).optional(),
      }),
    )
    .min(1),
});

const CreateCampSchema = z.object({
  title: z.string().min(3).max(140),
  locality: z.string().min(2).max(80).optional(),
  address: z.string().min(3).max(240).optional(),
  startsAt: z.string().min(10),
  endsAt: z.string().min(10),
  description: z.string().max(400).optional().default(''),
});

const RecordDonationSchema = z.object({
  codeOrToken: z.string().min(6),
  component: z.enum(COMPONENTS).default('WB'),
  addToInventory: z.boolean().default(true),
  notes: z.string().max(300).optional().default(''),
});

orgAdminRouter.get('/org-admin/organizations', requireAuth, async (req, res, next) => {
  try {
    const isSuper = req.user!.roles.includes('SUPER_ADMIN');
    const result = isSuper
      ? await query(
          `SELECT id, name, kind, license_no, address, locality, city, state, public_phone, is_verified, source
           FROM organizations WHERE is_active = TRUE ORDER BY name ASC`,
        )
      : await query(
          `SELECT o.id, o.name, o.kind, o.license_no, o.address, o.locality, o.city, o.state,
                  o.public_phone, o.is_verified, o.source, oa.role
           FROM organization_admins oa
           JOIN organizations o ON o.id = oa.organization_id
           WHERE oa.user_id = $1 AND o.is_active = TRUE
           ORDER BY o.name ASC`,
          [req.user!.id],
        );

    res.json({ organizations: result.rows });
  } catch (err) {
    next(err);
  }
});

orgAdminRouter.get(
  '/org-admin/organizations/:orgId/inventory',
  requireAuth,
  requireOrgAdmin,
  async (req, res, next) => {
    try {
      const orgRes = await query(
        `SELECT id, name, kind, locality, city, public_phone, is_verified FROM organizations WHERE id = $1`,
        [req.params.orgId],
      );
      if (!orgRes.rows[0]) {
        res.status(404).json({ error: 'Organization not found.' });
        return;
      }

      const invRes = await query<{
        id: string;
        blood_group: string;
        component: string;
        units_available: number;
        low_stock_threshold: number;
        updated_at: string;
      }>(
        `SELECT id, blood_group, component, units_available, low_stock_threshold, updated_at
         FROM blood_inventory
         WHERE organization_id = $1
         ORDER BY blood_group ASC, component ASC`,
        [req.params.orgId],
      );

      res.json({
        organization: orgRes.rows[0],
        inventory: invRes.rows.map((i) => ({
          id: i.id,
          bloodGroup: i.blood_group,
          component: i.component,
          unitsAvailable: i.units_available,
          lowStockThreshold: i.low_stock_threshold,
          isLow: i.units_available <= i.low_stock_threshold,
          updatedAt: i.updated_at,
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

orgAdminRouter.put(
  '/org-admin/organizations/:orgId/inventory',
  requireAuth,
  requireOrgAdmin,
  async (req, res, next) => {
    try {
      const parsed = InventoryUpdateSchema.parse(req.body);
      const orgId = String(req.params.orgId);

      await withTransaction(async (client) => {
        for (const item of parsed.updates) {
          await client.query(
            `INSERT INTO blood_inventory (
              organization_id, blood_group, component, units_available, low_stock_threshold, updated_by, updated_at
            ) VALUES ($1,$2,$3,$4,COALESCE($5, 3),$6,NOW())
            ON CONFLICT (organization_id, blood_group, component) DO UPDATE SET
              units_available = EXCLUDED.units_available,
              low_stock_threshold = COALESCE($5, blood_inventory.low_stock_threshold),
              updated_by = EXCLUDED.updated_by,
              updated_at = NOW()`,
            [
              orgId,
              item.bloodGroup,
              item.component,
              item.unitsAvailable,
              item.lowStockThreshold ?? null,
              req.user!.id,
            ],
          );
        }
      });

      await recordAudit(req.user!.id, 'inventory.updated', 'organization', orgId, {
        count: parsed.updates.length,
      });

      const refreshed = await query(
        `SELECT id, blood_group AS "bloodGroup", component, units_available AS "unitsAvailable",
                low_stock_threshold AS "lowStockThreshold", updated_at AS "updatedAt"
         FROM blood_inventory
         WHERE organization_id = $1
         ORDER BY blood_group ASC, component ASC`,
        [orgId],
      );
      res.json({ inventory: refreshed.rows });
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid inventory update' });
        return;
      }
      next(err);
    }
  },
);

orgAdminRouter.get(
  '/org-admin/organizations/:orgId/camps',
  requireAuth,
  requireOrgAdmin,
  async (req, res, next) => {
    try {
      const camps = await query(
        `SELECT id, title, locality, city, address, starts_at, ends_at, description, created_at
         FROM blood_camps WHERE organization_id = $1 ORDER BY starts_at DESC`,
        [req.params.orgId],
      );
      res.json({ camps: camps.rows });
    } catch (err) {
      next(err);
    }
  },
);

orgAdminRouter.post(
  '/org-admin/organizations/:orgId/camps',
  requireAuth,
  requireOrgAdmin,
  async (req, res, next) => {
    try {
      const parsed = CreateCampSchema.parse(req.body);
      const orgRes = await query<{
        id: string;
        name: string;
        locality: string;
        city: string;
        address: string;
        lat: number;
        lng: number;
      }>('SELECT id, name, locality, city, address, lat, lng FROM organizations WHERE id = $1', [
        req.params.orgId,
      ]);
      const org = orgRes.rows[0];
      if (!org) {
        res.status(404).json({ error: 'Organization not found.' });
        return;
      }

      const inserted = await query<{ id: string }>(
        `INSERT INTO blood_camps (
          organization_id, title, locality, city, address, lat, lng, starts_at, ends_at, description, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        RETURNING id`,
        [
          org.id,
          parsed.title,
          parsed.locality ?? org.locality,
          org.city,
          parsed.address ?? org.address,
          org.lat,
          org.lng,
          parsed.startsAt,
          parsed.endsAt,
          parsed.description,
          req.user!.id,
        ],
      );

      // Notify eligible nearby donors within 15 km
      const donors = await query<{ user_id: string; phone: string; lat: number; lng: number }>(
        `SELECT dp.user_id, u.phone, dp.lat, dp.lng
         FROM donor_profiles dp
         JOIN users u ON u.id = dp.user_id
         WHERE u.is_active = TRUE
           AND dp.is_available = TRUE
           AND (dp.last_donation_date IS NULL OR dp.last_donation_date <= CURRENT_DATE - INTERVAL '90 days')`,
      );
      let notifiedCount = 0;
      for (const d of donors.rows) {
        if (haversineKm(org.lat, org.lng, d.lat, d.lng) <= 15) {
          await dispatchNotification({
            userId: d.user_id,
            recipientPhone: d.phone,
            channels: ['IN_APP'],
            kind: 'BLOOD_CAMP',
            title: `Blood Camp Nearby: ${parsed.title}`,
            body: `${org.name} is hosting a camp in ${parsed.locality ?? org.locality}.`,
            actionUrl: '/donor',
            metadata: { campId: inserted.rows[0].id, orgId: org.id },
          });
          notifiedCount++;
        }
      }

      await recordAudit(req.user!.id, 'camp.created', 'blood_camp', inserted.rows[0].id, {
        notifiedCount,
      });

      res.status(201).json({ id: inserted.rows[0].id, notifiedCount });
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid camp payload' });
        return;
      }
      next(err);
    }
  },
);

orgAdminRouter.post(
  '/org-admin/organizations/:orgId/donations/record',
  requireAuth,
  requireOrgAdmin,
  async (req, res, next) => {
    try {
      const parsed = RecordDonationSchema.parse(req.body);
      const code = parsed.codeOrToken.trim();
      const orgId = String(req.params.orgId);

      const result:
        | { ok: false; error: string; status: 404 | 409 }
        | {
            ok: true;
            donationId: string;
            donorId: string;
            bloodGroup: string;
            newDonationCount: number;
            starsCount: number;
            donatedAt: string;
          } = await withTransaction(async (client) => {
        const passRes = await client.query<{
          id: string;
          donor_id: string;
          contact_request_id: string | null;
          expires_at: string;
          redeemed_at: string | null;
        }>(
          `SELECT id, donor_id, contact_request_id, expires_at, redeemed_at
           FROM donation_passes
           WHERE (token = $1 OR short_code = $1)
           ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
          [code],
        );
        const pass = passRes.rows[0];
        if (!pass) return { ok: false, error: 'Donation pass code or QR token not found.', status: 404 };
        if (pass.redeemed_at) return { ok: false, error: 'This donation pass has already been redeemed.', status: 409 };
        if (new Date(pass.expires_at).getTime() <= Date.now()) {
          return { ok: false, error: 'This donation pass has expired. Ask the donor to refresh their pass.', status: 409 };
        }

        const donorRes = await client.query<{
          blood_group: string;
          donation_count: number;
        }>('SELECT blood_group, donation_count FROM donor_profiles WHERE user_id = $1 FOR UPDATE', [
          pass.donor_id,
        ]);
        const donor = donorRes.rows[0];
        if (!donor) return { ok: false, error: 'Donor profile missing.', status: 404 };

        const todayIso = new Date().toISOString().slice(0, 10);
        const newCount = donor.donation_count + 1;
        const newTier = computeStarTier(newCount);

        await client.query(`UPDATE donation_passes SET redeemed_at = NOW() WHERE id = $1`, [pass.id]);

        const recordRes = await client.query<{ id: string }>(
          `INSERT INTO donation_records (
            donor_id, organization_id, contact_request_id, blood_group, component, units, donated_at, verified, recorded_by, notes
          ) VALUES ($1,$2,$3,$4,$5,1,$6,true,$7,$8)
          RETURNING id`,
          [
            pass.donor_id,
            orgId,
            pass.contact_request_id,
            donor.blood_group,
            parsed.component,
            todayIso,
            req.user!.id,
            parsed.notes || 'Verified via Hemohub QR pass',
          ],
        );

        await client.query(
          `UPDATE donor_profiles
           SET last_donation_date = $1,
               donation_count = $2,
               stars_count = $3,
               updated_at = NOW()
           WHERE user_id = $4`,
          [todayIso, newCount, newTier.stars, pass.donor_id],
        );

        if (pass.contact_request_id) {
          await client.query(
            `UPDATE contact_requests SET status = 'COMPLETED', updated_at = NOW()
             WHERE id = $1 AND status = 'APPROVED'`,
            [pass.contact_request_id],
          );
        }

        if (parsed.addToInventory) {
          await client.query(
            `INSERT INTO blood_inventory (organization_id, blood_group, component, units_available, updated_by, updated_at)
             VALUES ($1,$2,$3,1,$4,NOW())
             ON CONFLICT (organization_id, blood_group, component) DO UPDATE SET
               units_available = blood_inventory.units_available + 1,
               updated_by = EXCLUDED.updated_by,
               updated_at = NOW()`,
            [orgId, donor.blood_group, parsed.component, req.user!.id],
          );
        }

        return {
          ok: true,
          donationId: recordRes.rows[0].id,
          donorId: pass.donor_id,
          bloodGroup: donor.blood_group,
          newDonationCount: newCount,
          starsCount: newTier.stars,
          donatedAt: todayIso,
        };
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      await recordAudit(req.user!.id, 'donation.verified', 'donation', result.donationId, {
        organizationId: orgId,
        donorId: result.donorId,
        bloodGroup: result.bloodGroup,
      });

      await dispatchNotification({
        userId: result.donorId,
        channels: ['IN_APP'],
        kind: 'DONATION_RECORDED',
        title: `Donation recorded! You earned Star #${result.starsCount}`,
        body: `Thank you for donating ${result.bloodGroup}. A 90-day recovery cooldown is now active for your safety.`,
        actionUrl: '/donor',
        metadata: { donationId: result.donationId },
      });

      res.status(201).json(result);
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid pass input' });
        return;
      }
      next(err);
    }
  },
);
