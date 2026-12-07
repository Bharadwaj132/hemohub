import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { runMigrations } from '../src/db/migrate';
import { closePool, query } from '../src/db/pool';
import { seedDatabase } from '../src/db/seed';

const app = createApp();

async function loginWithDemoPhone(phone: string): Promise<{ token: string; userId: string }> {
  const reqRes = await request(app).post('/api/v1/auth/otp/request').send({ phone });
  expect(reqRes.status).toBe(202);
  expect(reqRes.body.devOtp).toMatch(/^\d{6}$/);

  const verifyRes = await request(app).post('/api/v1/auth/otp/verify').send({
    phone,
    code: reqRes.body.devOtp,
  });
  expect(verifyRes.status).toBe(200);
  return {
    token: verifyRes.body.accessToken,
    userId: verifyRes.body.user.id,
  };
}

const runDbTests = process.env.RUN_DB_TESTS === '1';

describe.skipIf(!runDbTests)('Hemohub API End-to-End Integration', () => {
  beforeAll(async () => {
    await runMigrations();
    await seedDatabase();
  });

  afterAll(async () => {
    await closePool();
  });

  it('ranks Kondapur blood banks/donors first and excludes 90-day cooldown donors', async () => {
    const res = await request(app).get('/api/v1/search?bloodGroup=O%2B&area=Kondapur&radiusKm=25');
    expect(res.status).toBe(200);
    expect(res.body.bloodBanks.length).toBeGreaterThan(0);
    // Public blood bank contact must be exposed
    expect(res.body.bloodBanks[0].publicPhone).toMatch(/^\+91/);
    expect(res.body.bloodBanks[0].locality).toBe('Kondapur');

    // Cooldown donor (+919000000102 donated 15 days ago) MUST be excluded
    const donorIds = res.body.donors.map((d: { id: string }) => d.id);
    expect(donorIds).toContain('22222222-2222-4222-8222-222222220101'); // Ravi Teja (140d ago)
    expect(donorIds).not.toContain('22222222-2222-4222-8222-222222220102'); // Sneha (15d ago)

    // Privacy canary: NO donor phone numbers leaked in search results
    for (const d of res.body.donors) {
      expect(d.unlockedPhone).toBeNull();
      expect(JSON.stringify(d)).not.toContain('+919000000101');
    }
  });

  it('enforces per-seeker consent unlock, revocation, and chat gating', async () => {
    const seekerA = await loginWithDemoPhone('9000000098');
    const seekerB = await loginWithDemoPhone('9000000099');
    const donor = await loginWithDemoPhone('9000000103'); // Kiran Kumar (B+, Ameerpet)

    // Seeker A requests Kiran Kumar's contact
    const createRes = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${seekerA.token}`)
      .send({
        donorId: donor.userId,
        bloodGroup: 'B+',
        unitsNeeded: 1,
        urgency: 'URGENT',
        hospitalName: 'NIMS Ameerpet',
        seekerConsentGiven: true,
      });
    expect(createRes.status).toBe(201);
    const reqId = createRes.body.id;

    // Before approval: Seeker A sees donorPhone === null, chat fails 403
    const sentBefore = await request(app)
      .get('/api/v1/requests/sent')
      .set('Authorization', `Bearer ${seekerA.token}`);
    expect(sentBefore.body.requests[0].donorPhone).toBeNull();

    const chatBefore = await request(app)
      .post(`/api/v1/requests/${reqId}/messages`)
      .set('Authorization', `Bearer ${seekerA.token}`)
      .send({ body: 'Hello?' });
    expect(chatBefore.status).toBe(403);

    // Donor approves
    const approveRes = await request(app)
      .post(`/api/v1/requests/${reqId}/respond`)
      .set('Authorization', `Bearer ${donor.token}`)
      .send({ action: 'APPROVE' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.status).toBe('APPROVED');

    // Seeker A now sees unlocked phone AND can chat
    const sentAfter = await request(app)
      .get('/api/v1/requests/sent')
      .set('Authorization', `Bearer ${seekerA.token}`);
    expect(sentAfter.body.requests[0].donorPhone).toBe('+919000000103');

    const chatAfter = await request(app)
      .post(`/api/v1/requests/${reqId}/messages`)
      .set('Authorization', `Bearer ${seekerA.token}`)
      .send({ body: 'On my way to NIMS.' });
    expect(chatAfter.status).toBe(201);

    // Seeker B MUST STILL NOT see donor phone
    const searchB = await request(app)
      .get('/api/v1/search?bloodGroup=B%2B&area=Ameerpet')
      .set('Authorization', `Bearer ${seekerB.token}`);
    const kiranForB = searchB.body.donors.find((d: { id: string }) => d.id === donor.userId);
    expect(kiranForB).toBeDefined();
    expect(kiranForB.unlockedPhone).toBeNull();

    // Donor revokes -> phone disappears from Seeker A
    const revokeRes = await request(app)
      .post(`/api/v1/requests/${reqId}/respond`)
      .set('Authorization', `Bearer ${donor.token}`)
      .send({ action: 'REVOKE' });
    expect(revokeRes.status).toBe(200);

    const sentRevoked = await request(app)
      .get('/api/v1/requests/sent')
      .set('Authorization', `Bearer ${seekerA.token}`);
    expect(sentRevoked.body.requests[0].donorPhone).toBeNull();

    // Cleanup synthetic test requests/users
    await query('DELETE FROM contact_requests WHERE id = $1', [reqId]);
  });

  it('supports multi-org admin RBAC and QR donation pass recording with immediate cooldown', async () => {
    const multiAdmin = await loginWithDemoPhone('9000000002');
    const orgsRes = await request(app)
      .get('/api/v1/org-admin/organizations')
      .set('Authorization', `Bearer ${multiAdmin.token}`);
    expect(orgsRes.status).toBe(200);
    expect(orgsRes.body.organizations.length).toBe(2);

    const kimsId = orgsRes.body.organizations[0].id;
    const redCrossAmeerpetId = '11111111-1111-4111-8111-111111110003';

    // Allowed on assigned org
    const allowedInv = await request(app)
      .put(`/api/v1/org-admin/organizations/${kimsId}/inventory`)
      .set('Authorization', `Bearer ${multiAdmin.token}`)
      .send({
        updates: [{ bloodGroup: 'O+', component: 'WB', unitsAvailable: 15 }],
      });
    expect(allowedInv.status).toBe(200);

    // Denied on unassigned org
    const deniedInv = await request(app)
      .put(`/api/v1/org-admin/organizations/${redCrossAmeerpetId}/inventory`)
      .set('Authorization', `Bearer ${multiAdmin.token}`)
      .send({
        updates: [{ bloodGroup: 'O+', component: 'WB', unitsAvailable: 99 }],
      });
    expect(deniedInv.status).toBe(403);

    // Donor creates QR pass and Org Admin redeems it -> donor enters 90-day cooldown
    const testDonor = await loginWithDemoPhone('9000000199');
    await request(app)
      .put('/api/v1/donor/profile')
      .set('Authorization', `Bearer ${testDonor.token}`)
      .send({
        bloodGroup: 'AB-',
        locality: 'Kondapur',
        isAvailable: true,
        lastDonationDate: null,
      });

    const passRes = await request(app)
      .post('/api/v1/donor/pass')
      .set('Authorization', `Bearer ${testDonor.token}`)
      .send({});
    expect(passRes.status).toBe(201);

    const recordRes = await request(app)
      .post(`/api/v1/org-admin/organizations/${kimsId}/donations/record`)
      .set('Authorization', `Bearer ${multiAdmin.token}`)
      .send({
        codeOrToken: passRes.body.shortCode,
        component: 'WB',
        addToInventory: false,
      });
    expect(recordRes.status).toBe(201);
    expect(recordRes.body.newDonationCount).toBe(1);

    // Immediately verify donor is now excluded from search due to 90-day cooldown
    const afterSearch = await request(app).get('/api/v1/search?bloodGroup=AB-&area=Kondapur&includeCompatible=false');
    const foundIds = afterSearch.body.donors.map((d: { id: string }) => d.id);
    expect(foundIds).not.toContain(testDonor.userId);

    // Cleanup test donor
    await query('DELETE FROM users WHERE id = $1', [testDonor.userId]);
  });
});
