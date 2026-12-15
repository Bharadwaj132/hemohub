import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveRolesForLogin } from '../src/routes/auth';
import { getCompatibleGroups } from '../src/services/compatibility';
import { COOLDOWN_DAYS, computeStarTier, evaluateDonorEligibility } from '../src/services/cooldown';
import { computeDaysUntilDue, computeNextDueDate } from '../src/services/recurring';
import { fetchMockEraktkoshCamps } from '../src/services/eraktkoshCamps';
import {
  formatNominatimReverseLocation,
  haversineKm,
  reverseGeocode,
  roundPrivacyCoord,
  searchBuiltInLocalities,
} from '../src/services/geo';
import { maskDonorAlias, normalizeIndianPhone } from '../src/services/phones';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Hemohub domain rules', () => {
  it('enforces the 3-month (90-day) donation cooldown strictly', () => {
    const today = new Date('2026-12-06T00:00:00Z');

    // Never donated -> eligible
    expect(evaluateDonorEligibility(null, today).isEligible).toBe(true);

    // Donated 89 days ago -> ineligible (1 day remaining)
    const day89 = evaluateDonorEligibility('2026-09-08', today);
    expect(day89.isEligible).toBe(false);
    expect(day89.daysRemaining).toBe(1);
    expect(day89.nextEligibleDate).toBe('2026-12-07');

    // Donated exactly 90 days ago -> eligible
    const day90 = evaluateDonorEligibility('2026-09-07', today);
    expect(COOLDOWN_DAYS).toBe(90);
    expect(day90.isEligible).toBe(true);
    expect(day90.daysRemaining).toBe(0);
  });

  it('computes star tiers and lives impacted without certificates', () => {
    expect(computeStarTier(0)).toEqual({ stars: 0, tier: 'NEW_DONOR', livesImpacted: 0 });
    expect(computeStarTier(1)).toEqual({ stars: 1, tier: 'FIRST_DROP', livesImpacted: 3 });
    expect(computeStarTier(3)).toEqual({ stars: 3, tier: 'BRONZE_LIFESAVER', livesImpacted: 9 });
    expect(computeStarTier(5)).toEqual({ stars: 5, tier: 'SILVER_GUARDIAN', livesImpacted: 15 });
    expect(computeStarTier(10)).toEqual({ stars: 10, tier: 'GOLD_HERO', livesImpacted: 30 });
  });

  it('computes blood group compatibility accurately', () => {
    expect(getCompatibleGroups('O-', 'PRBC', true)).toEqual(['O-']);
    expect(getCompatibleGroups('A+', 'PRBC', true)).toEqual(['A+', 'A-', 'O+', 'O-']);
    expect(getCompatibleGroups('O+', 'WB', false)).toEqual(['O+']);
    expect(getCompatibleGroups('A+', 'FFP', true)).toEqual(['A+', 'A-', 'AB+', 'AB-']);
  });

  it('calculates Haversine distances and rounds donor coordinates to ~1 km grid', () => {
    // Kondapur to Ameerpet is ~10 km
    const dist = haversineKm(17.4622, 78.3568, 17.4375, 78.4482);
    expect(dist).toBeGreaterThan(8);
    expect(dist).toBeLessThan(12);

    expect(roundPrivacyCoord(17.462891)).toBe(17.46);
    expect(roundPrivacyCoord(78.356812)).toBe(78.36);
  });

  it('normalizes Indian mobile numbers and masks donor aliases', () => {
    expect(normalizeIndianPhone('9000000101')).toBe('+919000000101');
    expect(normalizeIndianPhone('+91 90000-00101')).toBe('+919000000101');
    expect(normalizeIndianPhone('09000000101')).toBe('+919000000101');
    expect(() => normalizeIndianPhone('12345')).toThrow();

    expect(maskDonorAlias('22222222-2222-4222-8222-222222220101', 'Ravi Teja')).toBe(
      'Verified Donor (R. T.) #2222',
    );
  });

  it('formats reverse-geocoded Nominatim addresses cleanly across ward, district, and city layouts', () => {
    expect(
      formatNominatimReverseLocation(
        { address: { suburb: 'Kurla West', city: 'Mumbai', state: 'Maharashtra' } },
        19.076,
        72.8777,
      ),
    ).toMatchObject({
      label: 'Kurla West, Mumbai',
      city: 'Mumbai',
      state: 'Maharashtra',
      suggestedLang: 'en',
      source: 'nominatim',
    });

    expect(
      formatNominatimReverseLocation(
        {
          address: {
            suburb: 'Zone 5 Royapuram',
            neighbourhood: 'Periamet',
            city: 'Chennai',
            state: 'Tamil Nadu',
          },
        },
        13.0827,
        80.2707,
      )?.label,
    ).toBe('Periamet, Chennai');

    expect(
      formatNominatimReverseLocation(
        {
          address: {
            suburb: 'Arundelpet',
            state_district: 'Guntur District',
            state: 'Andhra Pradesh',
          },
        },
        16.3067,
        80.4365,
      ),
    ).toMatchObject({
      label: 'Arundelpet, Guntur',
      suggestedLang: 'te',
    });

    expect(
      formatNominatimReverseLocation(
        { address: { city: 'Mountain View', state: 'California' } },
        37.422,
        -122.0841,
      )?.label,
    ).toBe('Mountain View, California');

    expect(formatNominatimReverseLocation({ error: 'Unable to geocode' }, 0, 0)).toBeNull();
  });

  it('resolves GPS coordinates via Nominatim and falls back cleanly when offline', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          address: { suburb: 'Madhapur', city: 'Hyderabad', state: 'Telangana' },
        }),
        { status: 200 },
      ),
    );
    const resolved = await reverseGeocode(17.4483, 78.3915);
    expect(resolved).toMatchObject({
      label: 'Madhapur, Hyderabad',
      city: 'Hyderabad',
      state: 'Telangana',
      suggestedLang: 'te',
      source: 'nominatim',
    });

    // Offline fallback near a curated locality uses that locality name
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'));
    const nearBuiltIn = await reverseGeocode(17.4622, 78.3568);
    expect(nearBuiltIn.label).toBe('Kondapur, Hyderabad');
    expect(nearBuiltIn.source).toBe('built_in');

    // Offline fallback far from curated localities returns formatted coordinates
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'));
    const farOffline = await reverseGeocode(19.076, 72.8777);
    expect(farOffline.label).toBe('19.0760, 72.8777');

    // Built-in locality search matches combined "Locality, City" strings
    expect(searchBuiltInLocalities('Kondapur, Hyderabad')[0]?.label).toBe('Kondapur, Hyderabad');
  });

  it('enforces role-based login authorization and distinct role assignments', () => {
    // Super Admin requires existing SUPER_ADMIN role
    expect(resolveRolesForLogin(null, 'SUPER_ADMIN')).toMatchObject({ ok: false, status: 403 });
    expect(resolveRolesForLogin(['SEEKER'], 'SUPER_ADMIN')).toMatchObject({ ok: false, status: 403 });
    expect(resolveRolesForLogin(['SUPER_ADMIN', 'SEEKER'], 'SUPER_ADMIN')).toEqual({
      ok: true,
      roles: ['SUPER_ADMIN', 'SEEKER'],
    });

    // Multi-Org Admin requires existing ORG_ADMIN role AND active org assignment
    expect(resolveRolesForLogin(null, 'ORG_ADMIN', undefined, 0)).toMatchObject({ ok: false, status: 403 });
    expect(resolveRolesForLogin(['ORG_ADMIN'], 'ORG_ADMIN', undefined, 0)).toMatchObject({
      ok: false,
      status: 403,
    });
    expect(resolveRolesForLogin(['ORG_ADMIN', 'SEEKER'], 'ORG_ADMIN', undefined, 2)).toEqual({
      ok: true,
      roles: ['ORG_ADMIN', 'SEEKER'],
    });

    // New Seeker and Donor signups keep roles scoped unless dual-role is requested
    expect(resolveRolesForLogin(null, 'SEEKER', 'SEEKER')).toEqual({ ok: true, roles: ['SEEKER'] });
    expect(resolveRolesForLogin(null, 'DONOR', 'DONOR')).toEqual({ ok: true, roles: ['DONOR'] });
    expect(resolveRolesForLogin(null, 'DONOR', 'BOTH')).toEqual({ ok: true, roles: ['DONOR', 'SEEKER'] });
  });

  it('computes recurring transfusion due dates across month, year, and leap boundaries', () => {
    expect(computeNextDueDate('2026-01-15', 21)).toBe('2026-02-05');
    expect(computeNextDueDate('2024-02-15', 21)).toBe('2024-03-07');
    expect(computeNextDueDate('2026-02-15', 21)).toBe('2026-03-08');
    expect(computeNextDueDate('2026-12-20', 14)).toBe('2027-01-03');

    expect(computeDaysUntilDue('2026-12-18', new Date('2026-12-15T10:00:00Z'))).toBe(3);
    expect(computeDaysUntilDue('2026-12-15', new Date('2026-12-15T18:00:00Z'))).toBe(0);
  });

  it('materializes realistic upcoming e-RaktKosh camp schedules across Telangana, Karnataka, and Delhi', () => {
    const ref = new Date('2026-12-15T06:00:00Z');
    const camps = fetchMockEraktkoshCamps(ref);
    expect(camps.length).toBeGreaterThanOrEqual(10);
    expect(new Set(camps.map((c) => c.state))).toEqual(new Set(['Telangana', 'Karnataka', 'Delhi']));

    for (const c of camps) {
      expect(new Date(c.starts_at).getTime()).toBeGreaterThan(ref.getTime());
      expect(new Date(c.ends_at).getTime()).toBeGreaterThan(new Date(c.starts_at).getTime());
      expect(c.time_window).toMatch(/AM.*PM|AM.*AM|PM.*PM/);
      expect(c.conducted_by.length).toBeGreaterThan(3);
      expect(c.organized_by.length).toBeGreaterThan(3);
      expect(c.contact_phone).toMatch(/^\+91\d{10}$/);
      expect(c.district.length).toBeGreaterThan(2);
      expect(c.source).toBe('eraktkosh_mock');
      expect(c.directions_url).toContain('google.com/maps/dir');
    }
  });
});
