import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { recordAudit } from '../services/audit';
import { BLOOD_GROUPS, type BloodGroup } from '../services/compatibility';
import { computeStarTier, evaluateDonorEligibility } from '../services/cooldown';
import { resolveAreaQuery, roundPrivacyCoord } from '../services/geo';

export const donorRouter = Router();

const DonorProfileSchema = z.object({
  bloodGroup: z.enum(BLOOD_GROUPS),
  locality: z.string().min(2).max(80),
  city: z.string().min(2).max(80).optional(),
  state: z.string().max(80).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  isAvailable: z.boolean().optional(),
  lastDonationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

donorRouter.get('/donor/profile', requireAuth, async (req, res, next) => {
  try {
    const profileRes = await query<{
      user_id: string;
      blood_group: BloodGroup;
      locality: string;
      city: string;
      state: string;
      lat: number;
      lng: number;
      is_available: boolean;
      last_donation_date: string | null;
      donation_count: number;
      stars_count: number;
      updated_at: string;
    }>(
      `SELECT user_id, blood_group, locality, city, state, lat, lng,
              is_available, last_donation_date, donation_count, stars_count, updated_at
       FROM donor_profiles WHERE user_id = $1`,
      [req.user!.id],
    );

    const row = profileRes.rows[0];
    if (!row) {
      res.json({ profile: null });
      return;
    }

    const eligibility = evaluateDonorEligibility(row.last_donation_date);
    const tier = computeStarTier(row.donation_count);
    res.json({
      profile: {
        userId: row.user_id,
        bloodGroup: row.blood_group,
        locality: row.locality,
        city: row.city,
        state: row.state,
        lat: row.lat,
        lng: row.lng,
        isAvailable: row.is_available,
        lastDonationDate: row.last_donation_date ? String(row.last_donation_date).slice(0, 10) : null,
        donationCount: row.donation_count,
        starsCount: row.stars_count,
        tier: tier.tier,
        livesImpacted: tier.livesImpacted,
        eligibility,
        updatedAt: row.updated_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

donorRouter.put('/donor/profile', requireAuth, async (req, res, next) => {
  try {
    const parsed = DonorProfileSchema.parse(req.body);
    let lat = parsed.lat;
    let lng = parsed.lng;
    let city = parsed.city ?? 'Hyderabad';
    let state = parsed.state ?? 'Telangana';

    if (lat === undefined || lng === undefined) {
      const resolved = await resolveAreaQuery(parsed.locality);
      if (resolved[0]) {
        lat = resolved[0].lat;
        lng = resolved[0].lng;
        city = parsed.city ?? resolved[0].city;
        state = parsed.state ?? resolved[0].state;
      } else {
        lat = 17.44;
        lng = 78.38;
      }
    }

    const roundedLat = roundPrivacyCoord(lat);
    const roundedLng = roundPrivacyCoord(lng);

    const saved = await withTransaction(async (client) => {
      await client.query(
        `UPDATE users
         SET roles = CASE WHEN NOT ('DONOR' = ANY(roles)) THEN array_append(roles, 'DONOR') ELSE roles END,
             updated_at = NOW()
         WHERE id = $1`,
        [req.user!.id],
      );

      const existing = await client.query<{ donation_count: number; stars_count: number }>(
        'SELECT donation_count, stars_count FROM donor_profiles WHERE user_id = $1',
        [req.user!.id],
      );

      const upsert = await client.query<{
        user_id: string;
        blood_group: BloodGroup;
        locality: string;
        city: string;
        state: string;
        lat: number;
        lng: number;
        is_available: boolean;
        last_donation_date: string | null;
        donation_count: number;
        stars_count: number;
      }>(
        `INSERT INTO donor_profiles (
          user_id, blood_group, locality, city, state, lat, lng,
          is_available, last_donation_date, donation_count, stars_count
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        ON CONFLICT (user_id) DO UPDATE SET
          blood_group = EXCLUDED.blood_group,
          locality = EXCLUDED.locality,
          city = EXCLUDED.city,
          state = EXCLUDED.state,
          lat = EXCLUDED.lat,
          lng = EXCLUDED.lng,
          is_available = COALESCE($8, donor_profiles.is_available),
          last_donation_date = CASE WHEN $12::boolean THEN $9::date ELSE donor_profiles.last_donation_date END,
          updated_at = NOW()
        RETURNING user_id, blood_group, locality, city, state, lat, lng,
                  is_available, last_donation_date, donation_count, stars_count`,
        [
          req.user!.id,
          parsed.bloodGroup,
          parsed.locality.trim(),
          city,
          state,
          roundedLat,
          roundedLng,
          parsed.isAvailable ?? true,
          parsed.lastDonationDate ?? null,
          existing.rows[0]?.donation_count ?? 0,
          existing.rows[0]?.stars_count ?? 0,
          parsed.lastDonationDate !== undefined,
        ],
      );
      return upsert.rows[0];
    });

    await recordAudit(req.user!.id, 'donor.profile_updated', 'donor', req.user!.id, {
      bloodGroup: saved.blood_group,
      locality: saved.locality,
    });

    const eligibility = evaluateDonorEligibility(saved.last_donation_date);
    const tier = computeStarTier(saved.donation_count);
    res.json({
      profile: {
        userId: saved.user_id,
        bloodGroup: saved.blood_group,
        locality: saved.locality,
        city: saved.city,
        state: saved.state,
        lat: saved.lat,
        lng: saved.lng,
        isAvailable: saved.is_available,
        lastDonationDate: saved.last_donation_date ? String(saved.last_donation_date).slice(0, 10) : null,
        donationCount: saved.donation_count,
        starsCount: saved.stars_count,
        tier: tier.tier,
        livesImpacted: tier.livesImpacted,
        eligibility,
      },
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid donor profile data' });
      return;
    }
    next(err);
  }
});

donorRouter.patch('/donor/availability', requireAuth, async (req, res, next) => {
  try {
    const body = z.object({ isAvailable: z.boolean() }).parse(req.body);
    const result = await query<{ is_available: boolean; last_donation_date: string | null }>(
      `UPDATE donor_profiles
       SET is_available = $1, updated_at = NOW()
       WHERE user_id = $2
       RETURNING is_available, last_donation_date`,
      [body.isAvailable, req.user!.id],
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: 'Complete your donor profile before toggling availability.' });
      return;
    }
    res.json({
      isAvailable: result.rows[0].is_available,
      eligibility: evaluateDonorEligibility(result.rows[0].last_donation_date),
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? 'Invalid request' });
      return;
    }
    next(err);
  }
});

donorRouter.get('/donor/history', requireAuth, async (req, res, next) => {
  try {
    const profileRes = await query<{
      donation_count: number;
      stars_count: number;
      last_donation_date: string | null;
    }>(
      `SELECT donation_count, stars_count, last_donation_date
       FROM donor_profiles WHERE user_id = $1`,
      [req.user!.id],
    );

    const recordsRes = await query<{
      id: string;
      organization_name: string | null;
      blood_group: string;
      component: string;
      units: number;
      donated_at: string;
      verified: boolean;
      notes: string;
    }>(
      `SELECT
         dr.id,
         o.name AS organization_name,
         dr.blood_group,
         dr.component,
         dr.units,
         dr.donated_at,
         dr.verified,
         dr.notes
       FROM donation_records dr
       LEFT JOIN organizations o ON o.id = dr.organization_id
       WHERE dr.donor_id = $1
       ORDER BY dr.donated_at DESC, dr.created_at DESC`,
      [req.user!.id],
    );

    const profile = profileRes.rows[0];
    const donationCount = profile?.donation_count ?? recordsRes.rows.length;
    const tier = computeStarTier(donationCount);
    const eligibility = evaluateDonorEligibility(profile?.last_donation_date ?? null);

    res.json({
      donationCount,
      starsCount: profile?.stars_count ?? tier.stars,
      tier: tier.tier,
      livesImpacted: tier.livesImpacted,
      eligibility,
      records: recordsRes.rows.map((r) => ({
        ...r,
        donatedAt: String(r.donated_at).slice(0, 10),
      })),
    });
  } catch (err) {
    next(err);
  }
});

donorRouter.post('/donor/pass', requireAuth, async (req, res, next) => {
  try {
    const profileRes = await query<{ blood_group: string; last_donation_date: string | null }>(
      'SELECT blood_group, last_donation_date FROM donor_profiles WHERE user_id = $1',
      [req.user!.id],
    );
    if (!profileRes.rows[0]) {
      res.status(400).json({ error: 'Create your donor profile first to generate a QR pass.' });
      return;
    }
    const eligibility = evaluateDonorEligibility(profileRes.rows[0].last_donation_date);
    if (!eligibility.isEligible) {
      res.status(409).json({
        error: `Donor is currently in the 90-day cooldown period (${eligibility.daysRemaining} days remaining until ${eligibility.nextEligibleDate}).`,
      });
      return;
    }

    const token = `HHPASS-${crypto.randomBytes(12).toString('hex')}`;
    const shortCode = String(crypto.randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const contactRequestId = typeof req.body?.contactRequestId === 'string' ? req.body.contactRequestId : null;

    const inserted = await query<{
      id: string;
      token: string;
      short_code: string;
      expires_at: string;
    }>(
      `INSERT INTO donation_passes (donor_id, contact_request_id, token, short_code, expires_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, token, short_code, expires_at`,
      [req.user!.id, contactRequestId, token, shortCode, expiresAt],
    );

    res.status(201).json({
      id: inserted.rows[0].id,
      token: inserted.rows[0].token,
      shortCode: inserted.rows[0].short_code,
      expiresAt: inserted.rows[0].expires_at,
    });
  } catch (err) {
    next(err);
  }
});
