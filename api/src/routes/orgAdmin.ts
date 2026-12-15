import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth, requireOrgAdmin, requireRole } from '../middleware/auth';
import { recordAudit } from '../services/audit';
import { BLOOD_GROUPS, COMPONENTS } from '../services/compatibility';
import { computeStarTier } from '../services/cooldown';
import { haversineKm } from '../services/geo';
import { dispatchNotification } from '../services/notifications';
import { getCompatibleGroups, type BloodGroup } from '../services/compatibility';
import { evaluateDonorEligibility, isAgeEligible, restDaysFor } from '../services/cooldown';
import { loadRequest, WEEKLY_ALERT_CAP } from '../services/matching';
import { broadcastPublicEvent } from '../ws/hub';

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
  organizedBy: z.string().trim().max(140).optional(),
  contactPhone: z.string().trim().max(24).optional(),
  campType: z.string().trim().max(60).optional(),
});

const RecordDonationSchema = z.object({
  codeOrToken: z.string().min(6),
  component: z.enum(COMPONENTS).default('WB'),
  addToInventory: z.boolean().default(true),
  notes: z.string().max(300).optional().default(''),
});

orgAdminRouter.get(
  '/org-admin/organizations',
  requireAuth,
  requireRole('ORG_ADMIN', 'SUPER_ADMIN'),
  async (req, res, next) => {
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
        state: string;
        address: string;
        lat: number;
        lng: number;
        public_phone: string;
      }>('SELECT id, name, locality, city, state, address, lat, lng, public_phone FROM organizations WHERE id = $1', [
        req.params.orgId,
      ]);
      const org = orgRes.rows[0];
      if (!org) {
        res.status(404).json({ error: 'Organization not found.' });
        return;
      }

      const inserted = await query<{ id: string }>(
        `INSERT INTO blood_camps (
          organization_id, title, locality, city, state, district, address, lat, lng,
          starts_at, ends_at, conducted_by, organized_by, contact_phone, camp_type, source, description, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'hemohub_org',$16,$17)
        RETURNING id`,
        [
          org.id,
          parsed.title,
          parsed.locality ?? org.locality,
          org.city,
          org.state,
          org.city,
          parsed.address ?? org.address,
          org.lat,
          org.lng,
          parsed.startsAt,
          parsed.endsAt,
          org.name,
          parsed.organizedBy?.trim() || org.name,
          parsed.contactPhone?.trim() || org.public_phone,
          parsed.campType?.trim() || 'Voluntary Camp',
          parsed.description,
          req.user!.id,
        ],
      );

      // Notify eligible nearby donors within 15 km
      const donors = await query<{
        user_id: string;
        phone: string;
        lat: number;
        lng: number;
        last_donation_date: string | null;
        birth_year: number | null;
        sex: 'M' | 'F' | null;
      }>(
        `SELECT dp.user_id, u.phone, dp.lat, dp.lng, dp.last_donation_date, dp.birth_year, dp.sex
         FROM donor_profiles dp
         JOIN users u ON u.id = dp.user_id
         WHERE u.is_active = TRUE
           AND dp.is_available = TRUE
           AND (dp.last_donation_date IS NULL OR dp.last_donation_date <= CURRENT_DATE - INTERVAL '90 days')`,
      );
      let notifiedCount = 0;
      for (const d of donors.rows) {
        if (haversineKm(org.lat, org.lng, d.lat, d.lng) > 15) continue;
        if (!isAgeEligible(d.birth_year)) continue;
        if (!evaluateDonorEligibility(d.last_donation_date, new Date(), restDaysFor(d.sex)).isEligible) continue;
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
            linkedRequest: { id: string; requester_id: string; units_fulfilled: number; units_needed: number; blood_group: string } | null;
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

        let linkedRequest: { id: string; requester_id: string; units_fulfilled: number; units_needed: number; blood_group: string } | null = null;
        if (pass.contact_request_id) {
          await client.query(
            `UPDATE contact_requests SET status = 'COMPLETED', updated_at = NOW()
             WHERE id = $1 AND status = 'APPROVED'`,
            [pass.contact_request_id],
          );
          // Donation counts toward the blood request it came from ("1 of 2 units").
          const br = await client.query<{ id: string; requester_id: string; units_fulfilled: number; units_needed: number; blood_group: string }>(
            `UPDATE blood_requests br
             SET units_fulfilled = br.units_fulfilled + 1,
                 status = CASE WHEN br.units_fulfilled + 1 >= br.units_needed AND br.status = 'OPEN' THEN 'FULFILLED' ELSE br.status END,
                 closed_at = CASE WHEN br.units_fulfilled + 1 >= br.units_needed AND br.status = 'OPEN' THEN NOW() ELSE br.closed_at END,
                 updated_at = NOW()
             FROM contact_requests cr
             WHERE cr.id = $1 AND cr.blood_request_id = br.id
             RETURNING br.id, br.requester_id, br.units_fulfilled, br.units_needed, br.blood_group`,
            [pass.contact_request_id],
          );
          linkedRequest = br.rows[0] ?? null;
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
          linkedRequest,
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

      if (result.linkedRequest) {
        const lr = result.linkedRequest;
        await dispatchNotification({
          userId: lr.requester_id,
          channels: ['IN_APP', 'SMS_SIM'],
          kind: 'BLOOD_REQUEST_PROGRESS',
          title: `${lr.units_fulfilled} of ${lr.units_needed} units donated`,
          body:
            lr.units_fulfilled >= lr.units_needed
              ? `Your ${lr.blood_group} request is fulfilled. The blood centre has recorded every unit.`
              : `A donor just donated at the blood centre for your ${lr.blood_group} request.`,
          actionUrl: `/requests/${lr.id}`,
          metadata: { bloodRequestId: lr.id },
        });
      }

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

// ---------- Blood requests: verify, and low-stock donor appeals ----------

orgAdminRouter.get(
  '/org-admin/organizations/:orgId/blood-requests',
  requireAuth,
  requireOrgAdmin,
  async (req, res, next) => {
    try {
      const orgRes = await query<{ lat: number; lng: number }>('SELECT lat, lng FROM organizations WHERE id = $1', [
        req.params.orgId,
      ]);
      const org = orgRes.rows[0];
      if (!org) {
        res.status(404).json({ error: 'Organization not found.' });
        return;
      }
      const rows = await query<{
        id: string;
        blood_group: string;
        component: string;
        units_needed: number;
        units_fulfilled: number;
        urgency: string;
        is_sos: boolean;
        hospital_name: string;
        area_label: string;
        notes: string;
        patient_name: string;
        is_verified: boolean;
        flagged: boolean;
        flag_reasons: string[];
        wave: number;
        lat: number;
        lng: number;
        created_at: string;
        accepted: number;
      }>(
        `SELECT br.id, br.blood_group, br.component, br.units_needed, br.units_fulfilled, br.urgency, br.is_sos,
                br.hospital_name, br.area_label, br.notes, br.patient_name, br.is_verified, br.flagged, br.flag_reasons,
                br.wave, br.lat, br.lng, br.created_at,
                (SELECT COUNT(*)::int FROM blood_request_responses x
                  WHERE x.request_id = br.id AND x.status IN ('ACCEPTED_SHARE','ACCEPTED_PRIVATE')) AS accepted
         FROM blood_requests br
         WHERE br.status = 'OPEN'
         ORDER BY br.is_sos DESC, br.is_verified ASC, br.created_at DESC`,
      );
      res.json({
        requests: rows.rows
          .map((r) => ({
            id: r.id,
            bloodGroup: r.blood_group,
            component: r.component,
            unitsNeeded: r.units_needed,
            unitsFulfilled: r.units_fulfilled,
            urgency: r.urgency,
            isSos: r.is_sos,
            hospitalName: r.hospital_name,
            areaLabel: r.area_label,
            notes: r.notes,
            patientName: r.patient_name,
            isVerified: r.is_verified,
            flagged: r.flagged,
            flagReasons: r.flag_reasons,
            wave: r.wave,
            acceptedCount: r.accepted,
            distanceKm: haversineKm(org.lat, org.lng, r.lat, r.lng),
            createdAt: r.created_at,
          }))
          .filter((r) => r.distanceKm <= 40)
          .sort((a, b) => a.distanceKm - b.distanceKm),
      });
    } catch (err) {
      next(err);
    }
  },
);

orgAdminRouter.get(
  '/org-admin/organizations/:orgId/recurring-registrations',
  requireAuth,
  requireOrgAdmin,
  async (req, res, next) => {
    try {
      const orgRes = await query<{ lat: number; lng: number }>('SELECT lat, lng FROM organizations WHERE id = $1', [
        req.params.orgId,
      ]);
      const org = orgRes.rows[0];
      if (!org) {
        res.status(404).json({ error: 'Organization not found.' });
        return;
      }
      const rows = await query<{
        id: string;
        patient_first_name: string;
        patient_last_name: string;
        condition_type: string;
        condition_notes: string;
        blood_group: string;
        component: string;
        units_per_cycle: number;
        interval_days: number;
        next_due_date: string;
        hospital_name: string;
        area_label: string;
        lat: number;
        lng: number;
        is_verified: boolean;
        verified_by_org: string | null;
        created_at: string;
      }>(
        `SELECT id, patient_first_name, patient_last_name, condition_type, condition_notes,
                blood_group, component, units_per_cycle, interval_days, next_due_date,
                hospital_name, area_label, lat, lng, is_verified, verified_by_org, created_at
         FROM recurring_patient_registrations
         WHERE status = 'ACTIVE'
         ORDER BY is_verified ASC, next_due_date ASC, created_at DESC`,
      );
      res.json({
        registrations: rows.rows
          .map((r) => ({
            id: r.id,
            patientName: `${r.patient_first_name} ${r.patient_last_name}`.trim(),
            conditionType: r.condition_type,
            conditionNotes: r.condition_notes,
            bloodGroup: r.blood_group,
            component: r.component,
            unitsPerCycle: r.units_per_cycle,
            intervalDays: r.interval_days,
            nextDueDate: String(r.next_due_date).slice(0, 10),
            hospitalName: r.hospital_name,
            areaLabel: r.area_label,
            isVerified: r.is_verified,
            verifiedByOrg: r.verified_by_org,
            distanceKm: haversineKm(org.lat, org.lng, r.lat, r.lng),
            createdAt: r.created_at,
          }))
          .filter((r) => r.distanceKm <= 40)
          .sort((a, b) => Number(a.isVerified) - Number(b.isVerified) || a.distanceKm - b.distanceKm),
      });
    } catch (err) {
      next(err);
    }
  },
);

orgAdminRouter.post(
  '/org-admin/organizations/:orgId/recurring-registrations/:registrationId/verify',
  requireAuth,
  requireOrgAdmin,
  async (req, res, next) => {
    try {
      const regRes = await query<{
        id: string;
        user_id: string;
        patient_first_name: string;
        condition_type: string;
        active_cycle_request_id: string | null;
      }>(
        `SELECT id, user_id, patient_first_name, condition_type, active_cycle_request_id
         FROM recurring_patient_registrations WHERE id = $1`,
        [req.params.registrationId],
      );
      const reg = regRes.rows[0];
      if (!reg) {
        res.status(404).json({ error: 'Recurring schedule not found.' });
        return;
      }
      await withTransaction(async (client) => {
        await client.query(
          `UPDATE recurring_patient_registrations
           SET is_verified = TRUE, verified_by_org = $1, verified_at = NOW(), updated_at = NOW()
           WHERE id = $2`,
          [req.params.orgId, reg.id],
        );
        if (reg.active_cycle_request_id) {
          await client.query(
            `UPDATE blood_requests
             SET is_verified = TRUE, verified_by_org = $1, verified_at = NOW(), updated_at = NOW()
             WHERE id = $2 AND status = 'OPEN'`,
            [req.params.orgId, reg.active_cycle_request_id],
          );
        }
      });
      await recordAudit(
        req.user!.id,
        'recurring_patient.verified',
        'recurring_registration',
        reg.id,
        { organizationId: req.params.orgId },
      );
      await dispatchNotification({
        userId: reg.user_id,
        channels: ['IN_APP'],
        kind: 'RECURRING_VERIFIED',
        title: 'Regular transfusion schedule verified by a blood centre',
        body: `${reg.patient_first_name}'s recurring ${reg.condition_type.replace('_', ' ')} schedule now carries a blood bank verification badge.`,
        actionUrl: '/requests',
        metadata: { recurringRegistrationId: reg.id },
      });
      res.json({ verified: true });
    } catch (err) {
      next(err);
    }
  },
);

orgAdminRouter.post(
  '/org-admin/organizations/:orgId/blood-requests/:requestId/verify',
  requireAuth,
  requireOrgAdmin,
  async (req, res, next) => {
    try {
      const r = await loadRequest(String(req.params.requestId));
      if (!r || r.status !== 'OPEN') {
        res.status(404).json({ error: 'Open request not found.' });
        return;
      }
      await query(
        `UPDATE blood_requests SET is_verified = TRUE, verified_by_org = $1, verified_at = NOW(), updated_at = NOW() WHERE id = $2`,
        [req.params.orgId, r.id],
      );
      await recordAudit(req.user!.id, 'blood_request.verified', 'blood_request', r.id, { organizationId: req.params.orgId });
      broadcastPublicEvent({ type: 'feed:updated', payload: { id: r.id, status: 'OPEN', isVerified: true } });
      await dispatchNotification({
        userId: r.requester_id,
        channels: ['IN_APP'],
        kind: 'BLOOD_REQUEST_VERIFIED',
        title: 'Your request is verified by a blood centre',
        body: 'Hemohub can now widen the donor search up to 40 km if needed.',
        actionUrl: `/requests/${r.id}`,
        metadata: { bloodRequestId: r.id },
      });
      res.json({ verified: true });
    } catch (err) {
      next(err);
    }
  },
);

orgAdminRouter.post(
  '/org-admin/organizations/:orgId/appeal',
  requireAuth,
  requireOrgAdmin,
  async (req, res, next) => {
    try {
      const body = z
        .object({ bloodGroup: z.enum(BLOOD_GROUPS), radiusKm: z.number().min(1).max(40).default(10) })
        .parse(req.body);
      const orgRes = await query<{ id: string; name: string; locality: string; lat: number; lng: number }>(
        'SELECT id, name, locality, lat, lng FROM organizations WHERE id = $1',
        [req.params.orgId],
      );
      const org = orgRes.rows[0];
      if (!org) {
        res.status(404).json({ error: 'Organization not found.' });
        return;
      }
      // Donors whose blood can top up this group's stock.
      const donorGroups = getCompatibleGroups(body.bloodGroup as BloodGroup, 'WB', true);
      const donors = await query<{
        user_id: string;
        phone: string;
        lat: number;
        lng: number;
        last_donation_date: string | null;
        birth_year: number | null;
        sex: 'M' | 'F' | null;
        recent: number;
      }>(
        `SELECT dp.user_id, u.phone, dp.lat, dp.lng, dp.last_donation_date, dp.birth_year, dp.sex,
                (SELECT COUNT(*)::int FROM blood_request_responses x
                  WHERE x.donor_id = dp.user_id AND x.self_initiated = FALSE
                    AND x.created_at > NOW() - INTERVAL '7 days') AS recent
         FROM donor_profiles dp JOIN users u ON u.id = dp.user_id
         WHERE u.is_active = TRUE AND dp.is_available = TRUE AND dp.blood_group = ANY($1::text[])`,
        [donorGroups],
      );
      let notified = 0;
      for (const d of donors.rows) {
        if (haversineKm(org.lat, org.lng, d.lat, d.lng) > body.radiusKm) continue;
        if (d.recent >= WEEKLY_ALERT_CAP) continue;
        if (!isAgeEligible(d.birth_year)) continue;
        if (!evaluateDonorEligibility(d.last_donation_date, new Date(), restDaysFor(d.sex)).isEligible) continue;
        await dispatchNotification({
          userId: d.user_id,
          recipientPhone: d.phone,
          channels: ['IN_APP', 'SMS_SIM'],
          kind: 'STOCK_APPEAL',
          title: `${org.name} is low on ${body.bloodGroup}`,
          body: `You are eligible to donate. Visit ${org.locality} and show your QR pass at the centre.`,
          actionUrl: '/donor',
          metadata: { organizationId: org.id, bloodGroup: body.bloodGroup },
        });
        notified++;
      }
      await recordAudit(req.user!.id, 'stock.appeal', 'organization', org.id, { bloodGroup: body.bloodGroup, notified });
      res.json({ notified });
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid appeal' });
        return;
      }
      next(err);
    }
  },
);
