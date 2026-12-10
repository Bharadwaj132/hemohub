import { Router } from 'express';
import { query } from '../db/pool';
import { optionalAuth } from '../middleware/auth';
import {
  BLOOD_GROUPS,
  COMPONENTS,
  getCompatibleGroups,
  type BloodComponent,
  type BloodGroup,
} from '../services/compatibility';
import { computeStarTier, evaluateDonorEligibility, restDaysFor } from '../services/cooldown';
import {
  haversineKm,
  resolveAreaQuery,
  reverseGeocode,
  type ResolvedLocation,
} from '../services/geo';
import { maskDonorAlias } from '../services/phones';

export const searchRouter = Router();

searchRouter.get('/locations/suggest', async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '');
    const results = await resolveAreaQuery(q);
    res.json({ results });
  } catch (err) {
    next(err);
  }
});

searchRouter.get('/locations/reverse', async (req, res, next) => {
  try {
    const latRaw = req.query.lat !== undefined ? String(req.query.lat).trim() : '';
    const lngRaw = req.query.lng !== undefined ? String(req.query.lng).trim() : '';
    const lat = latRaw ? Number(latRaw) : NaN;
    const lng = lngRaw ? Number(lngRaw) : NaN;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid lat and lng coordinates are required.' });
      return;
    }
    const location = await reverseGeocode(lat, lng);
    res.json({ location });
  } catch (err) {
    next(err);
  }
});

searchRouter.get('/camps', async (_req, res, next) => {
  try {
    const result = await query<{
      id: string;
      organization_id: string;
      organization_name: string;
      organization_phone: string;
      title: string;
      locality: string;
      city: string;
      address: string;
      lat: number;
      lng: number;
      starts_at: string;
      ends_at: string;
      description: string;
    }>(
      `SELECT
         c.id,
         c.organization_id,
         o.name AS organization_name,
         o.public_phone AS organization_phone,
         c.title,
         c.locality,
         c.city,
         c.address,
         c.lat,
         c.lng,
         c.starts_at,
         c.ends_at,
         c.description
       FROM blood_camps c
       JOIN organizations o ON o.id = c.organization_id
       WHERE o.is_active = TRUE AND c.ends_at >= NOW() - INTERVAL '1 day'
       ORDER BY c.starts_at ASC`,
    );
    res.json({ camps: result.rows });
  } catch (err) {
    next(err);
  }
});

searchRouter.get('/search', optionalAuth, async (req, res, next) => {
  try {
    const bloodGroupRaw = req.query.bloodGroup ? String(req.query.bloodGroup).trim() : '';
    const componentRaw = req.query.component ? String(req.query.component).trim() : '';
    const areaQuery = req.query.area ? String(req.query.area).trim() : '';
    const latRaw = req.query.lat !== undefined ? String(req.query.lat).trim() : '';
    const lngRaw = req.query.lng !== undefined ? String(req.query.lng).trim() : '';
    const latParam = latRaw ? Number(latRaw) : null;
    const lngParam = lngRaw ? Number(lngRaw) : null;
    const radiusKm = Math.min(Math.max(Number(req.query.radiusKm ?? 25) || 25, 1), 150);
    const includeCompatible = req.query.includeCompatible !== 'false';

    let bloodGroup: BloodGroup | null = null;
    if (bloodGroupRaw) {
      if (!BLOOD_GROUPS.includes(bloodGroupRaw as BloodGroup)) {
        res.status(400).json({ error: `Unsupported blood group: ${bloodGroupRaw}` });
        return;
      }
      bloodGroup = bloodGroupRaw as BloodGroup;
    }

    let component: BloodComponent | null = null;
    if (componentRaw) {
      if (!COMPONENTS.includes(componentRaw as BloodComponent)) {
        res.status(400).json({ error: `Unsupported component: ${componentRaw}` });
        return;
      }
      component = componentRaw as BloodComponent;
    }

    // Determine search origin (either GPS lat/lng OR manual area entry)
    let origin: ResolvedLocation;
    if (latParam !== null && lngParam !== null && Number.isFinite(latParam) && Number.isFinite(lngParam)) {
      const resolved = await reverseGeocode(latParam, lngParam);
      origin = {
        ...resolved,
        label: areaQuery || resolved.label,
        lat: latParam,
        lng: lngParam,
      };
    } else if (areaQuery) {
      const resolved = await resolveAreaQuery(areaQuery);
      if (resolved.length === 0) {
        res.status(404).json({
          error: `Could not locate area "${areaQuery}". Try a Hyderabad/Bengaluru area like Kondapur, Ameerpet, or Indiranagar.`,
        });
        return;
      }
      origin = resolved[0];
    } else {
      origin = (await resolveAreaQuery('Kondapur'))[0];
    }

    const compatibleGroups = bloodGroup
      ? getCompatibleGroups(bloodGroup, component ?? 'WB', includeCompatible)
      : [...BLOOD_GROUPS];

    // 1. Fetch Blood Banks / Organizations + Inventory (PUBLIC contact details)
    const orgRows = await query<{
      id: string;
      name: string;
      kind: string;
      license_no: string;
      address: string;
      locality: string;
      city: string;
      state: string;
      pincode: string;
      lat: number;
      lng: number;
      public_phone: string;
      public_email: string;
      source: string;
      is_verified: boolean;
    }>(
      `SELECT id, name, kind, license_no, address, locality, city, state, pincode,
              lat, lng, public_phone, public_email, source, is_verified
       FROM organizations
       WHERE is_active = TRUE`,
    );

    const invRows = await query<{
      organization_id: string;
      blood_group: BloodGroup;
      component: BloodComponent;
      units_available: number;
      updated_at: string;
    }>(
      `SELECT organization_id, blood_group, component, units_available, updated_at
       FROM blood_inventory
       WHERE units_available > 0`,
    );

    const invByOrg = new Map<string, typeof invRows.rows>();
    for (const row of invRows.rows) {
      const list = invByOrg.get(row.organization_id) ?? [];
      list.push(row);
      invByOrg.set(row.organization_id, list);
    }

    const bloodBanks = orgRows.rows
      .map((org) => {
        const distanceKm = haversineKm(origin.lat, origin.lng, org.lat, org.lng);
        const orgInv = invByOrg.get(org.id) ?? [];
        const matchedInv = orgInv.filter((item) => {
          const groupOk = compatibleGroups.includes(item.blood_group);
          const compOk = !component || item.component === component;
          return groupOk && compOk;
        });
        const matchingUnits = matchedInv.reduce((sum, item) => sum + item.units_available, 0);
        const exactUnits = bloodGroup
          ? matchedInv
              .filter((i) => i.blood_group === bloodGroup)
              .reduce((sum, item) => sum + item.units_available, 0)
          : matchingUnits;

        return {
          id: org.id,
          name: org.name,
          kind: org.kind,
          licenseNo: org.license_no,
          address: org.address,
          locality: org.locality,
          city: org.city,
          state: org.state,
          pincode: org.pincode,
          lat: org.lat,
          lng: org.lng,
          distanceKm,
          publicPhone: org.public_phone,
          publicEmail: org.public_email,
          source: org.source,
          isVerified: org.is_verified,
          matchingUnits,
          exactUnits,
          inventory: matchedInv.map((i) => ({
            bloodGroup: i.blood_group,
            component: i.component,
            unitsAvailable: i.units_available,
            updatedAt: i.updated_at,
          })),
          googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${org.lat},${org.lng}`,
          directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${org.lat},${org.lng}`,
        };
      })
      .filter((org) => org.distanceKm <= radiusKm && (!bloodGroup || org.matchingUnits > 0))
      .sort((a, b) => a.distanceKm - b.distanceKm || b.exactUnits - a.exactUnits);

    // 2. Fetch Eligible Individual Donors (Strictly exclude last 90/120-day cooldown + hide phone numbers)
    const donorRows = await query<{
      user_id: string;
      full_name: string;
      phone: string;
      blood_group: BloodGroup;
      locality: string;
      city: string;
      state: string;
      lat: number;
      lng: number;
      is_available: boolean;
      last_donation_date: string | null;
      sex: 'M' | 'F' | null;
      donation_count: number;
      stars_count: number;
    }>(
      `SELECT
         dp.user_id,
         u.full_name,
         u.phone,
         dp.blood_group,
         dp.locality,
         dp.city,
         dp.state,
         dp.lat,
         dp.lng,
         dp.is_available,
         dp.last_donation_date,
         dp.sex,
         dp.donation_count,
         dp.stars_count
       FROM donor_profiles dp
       JOIN users u ON u.id = dp.user_id
       WHERE u.is_active = TRUE
         AND dp.is_available = TRUE
         AND dp.blood_group = ANY($1::text[])
         AND (dp.last_donation_date IS NULL OR dp.last_donation_date <= (CURRENT_DATE - INTERVAL '90 days'))`,
      [compatibleGroups],
    );

    // If seeker is logged in, fetch their specific contact requests so ONLY approved contacts unlock
    const requestByDonor = new Map<
      string,
      { id: string; status: string }
    >();
    if (req.user) {
      const reqRows = await query<{ id: string; donor_id: string; status: string }>(
        `SELECT id, donor_id, status
         FROM contact_requests
         WHERE seeker_id = $1
         ORDER BY created_at DESC`,
        [req.user.id],
      );
      for (const r of reqRows.rows) {
        if (!requestByDonor.has(r.donor_id)) {
          requestByDonor.set(r.donor_id, { id: r.id, status: r.status });
        }
      }
    }

    const donors = donorRows.rows
      .filter((d) => d.user_id !== req.user?.id)
      .filter((d) => evaluateDonorEligibility(d.last_donation_date, new Date(), restDaysFor(d.sex)).isEligible)
      .map((d) => {
        const distanceKm = haversineKm(origin.lat, origin.lng, d.lat, d.lng);
        const existingReq = requestByDonor.get(d.user_id);
        const isApproved = existingReq?.status === 'APPROVED' || existingReq?.status === 'COMPLETED';
        const tier = computeStarTier(d.donation_count);

        // PRIVACY ENFORCEMENT: Never leak phone or full name unless THIS seeker has an APPROVED consent
        return {
          id: d.user_id,
          alias: maskDonorAlias(d.user_id, d.full_name),
          bloodGroup: d.blood_group,
          matchType: !bloodGroup || d.blood_group === bloodGroup ? 'EXACT' : 'COMPATIBLE',
          locality: d.locality,
          city: d.city,
          state: d.state,
          lat: d.lat,
          lng: d.lng,
          distanceKm,
          donationCount: d.donation_count,
          starsCount: d.stars_count,
          tier: tier.tier,
          contactStatus: existingReq?.status ?? 'HIDDEN',
          contactRequestId: existingReq?.id ?? null,
          unlockedPhone: isApproved ? d.phone : null,
          unlockedName: isApproved ? d.full_name || 'Verified Donor' : null,
        };
      })
      .filter((d) => d.distanceKm <= radiusKm)
      .sort((a, b) => {
        if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
        if (a.matchType !== b.matchType) return a.matchType === 'EXACT' ? -1 : 1;
        return b.donationCount - a.donationCount;
      });

    // 3. Unified Distance-Ranked Feed
    const unified = [
      ...bloodBanks.map((bank) => ({
        resultType: 'BLOOD_BANK' as const,
        distanceKm: bank.distanceKm,
        item: bank,
      })),
      ...donors.map((donor) => ({
        resultType: 'DONOR' as const,
        distanceKm: donor.distanceKm,
        item: donor,
      })),
    ].sort((a, b) => a.distanceKm - b.distanceKm);

    res.json({
      origin,
      bloodGroup,
      component,
      radiusKm,
      compatibleGroups,
      counts: {
        bloodBanks: bloodBanks.length,
        donors: donors.length,
        total: unified.length,
      },
      bloodBanks,
      donors,
      unified,
    });
  } catch (err) {
    next(err);
  }
});
