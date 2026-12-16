import http from 'http';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createApp } from '../src/app';
import { attachWebSocketHub } from '../src/ws/hub';
import { runMigrations } from '../src/db/migrate';
import { closePool, query } from '../src/db/pool';
import { seedDatabase } from '../src/db/seed';
import { computeNextDueDate, runRecurringReminderTick } from '../src/services/recurring';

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

  it('disables single-donor requests, notifies nearby eligible donors on submit, and unlocks contact only in emergencies with explicit consent', async () => {
    const seekerA = await loginWithDemoPhone('9000000098');
    const seekerB = await loginWithDemoPhone('9000000099');
    const donor = await loginWithDemoPhone('9000000103'); // Kiran Kumar (B+, Ameerpet)

    // Ensure donor is available & eligible
    await query(
      `UPDATE donor_profiles SET is_available = TRUE, last_donation_date = CURRENT_DATE - INTERVAL '200 days' WHERE user_id = $1`,
      [donor.userId],
    );

    // 1. Direct single-donor contact request creation and approval links MUST be disabled (410)
    const singleDonorRes = await request(app)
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
    expect(singleDonorRes.status).toBe(410);

    const consentLinkRes = await request(app).get('/api/v1/consent/retired-token');
    expect(consentLinkRes.status).toBe(410);

    const today = new Date().toISOString().slice(0, 10);

    // 2. Non-emergency blood request alerts nearby eligible donors, but FORBIDS contact sharing (403)
    const normalReqRes = await request(app)
      .post('/api/v1/blood-requests')
      .set('Authorization', `Bearer ${seekerA.token}`)
      .send({
        patientFirstName: 'Harish',
        patientLastName: 'Verma',
        attendeeFirstName: 'Asha',
        attendeeLastName: 'Verma',
        attendeePhone: '9000000098',
        bloodGroup: 'B+',
        component: 'WB',
        unitsNeeded: 1,
        requiredDate: today,
        urgency: 'URGENT',
        hospitalName: 'NIMS Ameerpet',
        areaLabel: 'Ameerpet',
        notes: 'Scheduled surgery support',
        consentGiven: true,
      });
    expect(normalReqRes.status).toBe(201);
    expect(normalReqRes.body.alerted).toBeGreaterThan(0);
    const normalReqId = normalReqRes.body.request.id;

    // Verify Kiran Kumar received a BLOOD_REQUEST_ALERT notification upon submission
    const kiranNotifs = await query<{ kind: string; title: string }>(
      `SELECT kind, title FROM notifications WHERE user_id = $1 AND metadata->>'bloodRequestId' = $2`,
      [donor.userId, normalReqId],
    );
    expect(kiranNotifs.rows.some((n) => n.kind === 'BLOOD_REQUEST_ALERT')).toBe(true);

    // Attempt to share contact on non-emergency request -> blocked with 403
    const nonEmergShare = await request(app)
      .post(`/api/v1/blood-requests/${normalReqId}/respond`)
      .set('Authorization', `Bearer ${donor.token}`)
      .send({ action: 'SHARE', contactShareConsent: true });
    expect(nonEmergShare.status).toBe(403);

    // Respond PRIVATE on non-emergency request -> tracker & chat mask donor identity and hide phone
    const nonEmergPriv = await request(app)
      .post(`/api/v1/blood-requests/${normalReqId}/respond`)
      .set('Authorization', `Bearer ${donor.token}`)
      .send({ action: 'PRIVATE' });
    expect(nonEmergPriv.status).toBe(200);
    const privChatId = nonEmergPriv.body.contactRequestId;

    const normalTracker = await request(app)
      .get(`/api/v1/blood-requests/${normalReqId}`)
      .set('Authorization', `Bearer ${seekerA.token}`);
    expect(normalTracker.status).toBe(200);
    const privEntry = normalTracker.body.acceptedDonors.find((d: { donorId: string }) => d.donorId === donor.userId);
    expect(privEntry).toBeDefined();
    expect(privEntry.phone).toBeNull();
    expect(privEntry.sharesPhone).toBe(false);
    expect(privEntry.name).not.toBe('Kiran Kumar');

    // In-app chat still works for private coordination without leaking donor's real name
    const donorMsgRes = await request(app)
      .post(`/api/v1/requests/${privChatId}/messages`)
      .set('Authorization', `Bearer ${donor.token}`)
      .send({ body: 'Happy to coordinate via chat.' });
    expect(donorMsgRes.status).toBe(201);
    const msgsRes = await request(app)
      .get(`/api/v1/requests/${privChatId}/messages`)
      .set('Authorization', `Bearer ${seekerA.token}`);
    expect(msgsRes.status).toBe(200);
    expect(msgsRes.body.messages[0].senderName).not.toBe('Kiran Kumar');

    // 3. Emergency (CRITICAL) blood request requires explicit consent to share contact
    const emergReqRes = await request(app)
      .post('/api/v1/blood-requests')
      .set('Authorization', `Bearer ${seekerA.token}`)
      .send({
        patientFirstName: 'Meena',
        patientLastName: 'Kumari',
        attendeeFirstName: 'Asha',
        attendeeLastName: 'Verma',
        attendeePhone: '9000000098',
        bloodGroup: 'B+',
        component: 'WB',
        unitsNeeded: 1,
        requiredDate: today,
        urgency: 'CRITICAL',
        hospitalName: 'NIMS Ameerpet Emergency',
        areaLabel: 'Ameerpet',
        notes: 'Critical emergency trauma',
        consentGiven: true,
      });
    expect(emergReqRes.status).toBe(201);
    expect(emergReqRes.body.alerted).toBeGreaterThan(0);
    const emergReqId = emergReqRes.body.request.id;

    // Without explicit contactShareConsent -> 400
    const missingConsentShare = await request(app)
      .post(`/api/v1/blood-requests/${emergReqId}/respond`)
      .set('Authorization', `Bearer ${donor.token}`)
      .send({ action: 'SHARE' });
    expect(missingConsentShare.status).toBe(400);

    // With explicit contactShareConsent: true in CRITICAL emergency -> contact unlocked for this requester
    const consentedShare = await request(app)
      .post(`/api/v1/blood-requests/${emergReqId}/respond`)
      .set('Authorization', `Bearer ${donor.token}`)
      .send({ action: 'SHARE', contactShareConsent: true });
    expect(consentedShare.status).toBe(200);
    expect(consentedShare.body.status).toBe('ACCEPTED_SHARE');

    const emergTracker = await request(app)
      .get(`/api/v1/blood-requests/${emergReqId}`)
      .set('Authorization', `Bearer ${seekerA.token}`);
    const sharedEntry = emergTracker.body.acceptedDonors.find((d: { donorId: string }) => d.donorId === donor.userId);
    expect(sharedEntry).toBeDefined();
    expect(sharedEntry.sharesPhone).toBe(true);
    expect(sharedEntry.contactConsented).toBe(true);
    expect(sharedEntry.phone).toBe('+919000000103');
    expect(sharedEntry.name).toBe('Kiran Kumar');

    // Seeker B MUST STILL NOT see donor phone in search results
    const searchB = await request(app)
      .get('/api/v1/search?bloodGroup=B%2B&area=Ameerpet')
      .set('Authorization', `Bearer ${seekerB.token}`);
    const kiranForB = searchB.body.donors.find((d: { id: string }) => d.id === donor.userId);
    expect(kiranForB).toBeDefined();
    expect(kiranForB.unlockedPhone).toBeNull();

    // Donor withdraws emergency share -> contact disappears immediately
    const withdrawRes = await request(app)
      .post(`/api/v1/blood-requests/${emergReqId}/respond`)
      .set('Authorization', `Bearer ${donor.token}`)
      .send({ action: 'WITHDRAW' });
    expect(withdrawRes.status).toBe(200);

    const trackerAfterWithdraw = await request(app)
      .get(`/api/v1/blood-requests/${emergReqId}`)
      .set('Authorization', `Bearer ${seekerA.token}`);
    expect(trackerAfterWithdraw.body.counts.accepted).toBe(0);

    await query('DELETE FROM blood_requests WHERE id IN ($1, $2)', [normalReqId, emergReqId]);
    await query('DELETE FROM users WHERE id IN ($1, $2)', [seekerA.userId, seekerB.userId]);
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

  it('enforces 120-day female cooldown in search and handles broadcast request + consent sync', async () => {
    const femaleDonor = await loginWithDemoPhone('9000000197');
    const seeker = await loginWithDemoPhone('9000000196');
    const hundredDaysAgo = new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    // Register female donor with donation 100 days ago (> 90 days male cap, < 120 days female cap)
    const putProf = await request(app)
      .put('/api/v1/donor/profile')
      .set('Authorization', `Bearer ${femaleDonor.token}`)
      .send({
        bloodGroup: 'AB-',
        locality: 'Kondapur',
        isAvailable: true,
        sex: 'F',
        birthYear: 1995,
        lastDonationDate: hundredDaysAgo,
      });
    expect(putProf.status).toBe(200);
    expect(putProf.body.profile.eligibility.isEligible).toBe(false);

    const searchFemale = await request(app).get('/api/v1/search?bloodGroup=AB-&area=Kondapur&includeCompatible=false');
    expect(searchFemale.status).toBe(200);
    expect(searchFemale.body.donors.map((d: { id: string }) => d.id)).not.toContain(femaleDonor.userId);

    // Eligible female donor (>= 125 days) appears and can answer a broadcast request + revoke cleanly
    const olderDate = new Date(Date.now() - 125 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await request(app)
      .put('/api/v1/donor/profile')
      .set('Authorization', `Bearer ${femaleDonor.token}`)
      .send({
        bloodGroup: 'AB-',
        locality: 'Kondapur',
        isAvailable: true,
        sex: 'F',
        birthYear: 1995,
        lastDonationDate: olderDate,
      });

    const today = new Date().toISOString().slice(0, 10);
    const brRes = await request(app)
      .post('/api/v1/blood-requests')
      .set('Authorization', `Bearer ${seeker.token}`)
      .send({
        patientFirstName: 'Ramesh',
        patientLastName: 'Rao',
        attendeeFirstName: 'Sita',
        attendeeLastName: 'Rao',
        attendeePhone: '9000000196',
        bloodGroup: 'AB-',
        component: 'WB',
        unitsNeeded: 1,
        requiredDate: today,
        urgency: 'URGENT',
        hospitalName: 'KIMS Kondapur',
        areaLabel: 'Kondapur',
        notes: 'Please confirm before evening',
        consentGiven: true,
      });
    expect(brRes.status).toBe(201);
    const brId = brRes.body.request.id;

    // Donor responds keeping phone private
    const respRes = await request(app)
      .post(`/api/v1/blood-requests/${brId}/respond`)
      .set('Authorization', `Bearer ${femaleDonor.token}`)
      .send({ action: 'PRIVATE' });
    expect(respRes.status).toBe(200);
    expect(respRes.body.status).toBe('ACCEPTED_PRIVATE');
    const crId = respRes.body.contactRequestId;

    // Revoking via /requests/:id/respond must also mark blood_request_responses WITHDRAWN
    const revRes = await request(app)
      .post(`/api/v1/requests/${crId}/respond`)
      .set('Authorization', `Bearer ${femaleDonor.token}`)
      .send({ action: 'REVOKE' });
    expect(revRes.status).toBe(200);

    const trackerAfterRevoke = await request(app)
      .get(`/api/v1/blood-requests/${brId}`)
      .set('Authorization', `Bearer ${seeker.token}`);
    expect(trackerAfterRevoke.body.counts.accepted).toBe(0);
    expect(trackerAfterRevoke.body.counts.withdrawn).toBe(1);

    await query('DELETE FROM blood_requests WHERE id = $1', [brId]);
    await query('DELETE FROM users WHERE id IN ($1, $2)', [femaleDonor.userId, seeker.userId]);
  });

  it('supports Thalassemia recurring registration, bank verification, due reminder tick, 1-tap cycle launch, and next due advancement', async () => {
    const seeker = await loginWithDemoPhone('9000000188');
    const optInDonor = await loginWithDemoPhone('9000000189');
    const standardDonor = await loginWithDemoPhone('9000000190');
    const orgAdmin = await loginWithDemoPhone('9000000002');

    // Configure an opt-in recurring supporter and a regular donor in Kondapur
    await request(app)
      .put('/api/v1/donor/profile')
      .set('Authorization', `Bearer ${optInDonor.token}`)
      .send({
        bloodGroup: 'O+',
        locality: 'Kondapur',
        isAvailable: true,
        supportsRecurring: true,
        birthYear: 1994,
        sex: 'M',
      });

    await request(app)
      .put('/api/v1/donor/profile')
      .set('Authorization', `Bearer ${standardDonor.token}`)
      .send({
        bloodGroup: 'O+',
        locality: 'Kondapur',
        isAvailable: true,
        supportsRecurring: false,
        birthYear: 1994,
        sex: 'M',
      });

    const todayIso = new Date().toISOString().slice(0, 10);
    const dueSoon = computeNextDueDate(todayIso, 2);
    await query('DELETE FROM recurring_patient_registrations WHERE user_id = $1', [seeker.userId]);

    const createRes = await request(app)
      .post('/api/v1/recurring-registrations')
      .set('Authorization', `Bearer ${seeker.token}`)
      .send({
        patientFirstName: 'Aarav',
        patientLastName: 'Mehta',
        attendeeFirstName: 'Priya',
        attendeeLastName: 'Mehta',
        attendeePhone: '9000000188',
        conditionType: 'THALASSEMIA',
        conditionNotes: 'Bi-monthly pediatric transfusion unit',
        bloodGroup: 'O+',
        component: 'PRBC',
        unitsPerCycle: 1,
        intervalDays: 21,
        reminderDaysBefore: 3,
        nextDueDate: dueSoon,
        hospitalName: 'KIMS Kondapur',
        areaLabel: 'Kondapur',
      });
    expect(createRes.status).toBe(201);
    const regId = createRes.body.registration.id;
    expect(createRes.body.registration.isVerified).toBe(false);
    expect(createRes.body.registration.rotatingPoolCount).toBeGreaterThanOrEqual(1);

    // Org Admin sees and verifies the recurring schedule
    const orgsRes = await request(app)
      .get('/api/v1/org-admin/organizations')
      .set('Authorization', `Bearer ${orgAdmin.token}`);
    expect(orgsRes.status).toBe(200);
    const orgId = orgsRes.body.organizations[0].id;

    const orgRecurringRes = await request(app)
      .get(`/api/v1/org-admin/organizations/${orgId}/recurring-registrations`)
      .set('Authorization', `Bearer ${orgAdmin.token}`);
    expect(orgRecurringRes.status).toBe(200);
    expect(orgRecurringRes.body.registrations.some((r: { id: string }) => r.id === regId)).toBe(true);

    const verifyRes = await request(app)
      .post(`/api/v1/org-admin/organizations/${orgId}/recurring-registrations/${regId}/verify`)
      .set('Authorization', `Bearer ${orgAdmin.token}`);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verified).toBe(true);

    // Reminder tick sends RECURRING_DUE_REMINDER (IN_APP + SMS_SIM) once for dueSoon
    const tick1 = await runRecurringReminderTick(new Date(`${todayIso}T08:00:00Z`));
    expect(tick1.reminded).toBeGreaterThanOrEqual(1);
    const notifs = await query<{ channel: string; kind: string }>(
      `SELECT channel, kind FROM notifications WHERE user_id = $1 AND metadata->>'recurringRegistrationId' = $2 AND kind = 'RECURRING_DUE_REMINDER' ORDER BY channel`,
      [seeker.userId, regId],
    );
    expect(notifs.rows.map((r) => r.channel)).toEqual(['IN_APP', 'SMS_SIM']);

    const tick2 = await runRecurringReminderTick(new Date(`${todayIso}T09:00:00Z`));
    expect(tick2.reminded).toBe(0);

    // 1-tap confirm cycle creates linked NORMAL verified blood request & prevents duplicate open cycle
    const confirmRes = await request(app)
      .post(`/api/v1/recurring-registrations/${regId}/confirm-cycle`)
      .set('Authorization', `Bearer ${seeker.token}`);
    expect(confirmRes.status).toBe(201);
    const cycleReqId = confirmRes.body.request.id;
    expect(confirmRes.body.request.urgency).toBe('NORMAL');
    expect(confirmRes.body.request.isSos).toBe(false);
    expect(confirmRes.body.request.isVerified).toBe(true);
    expect(confirmRes.body.request.recurringRegistrationId).toBe(regId);
    expect(confirmRes.body.alerted).toBeGreaterThanOrEqual(1);

    const dupRes = await request(app)
      .post(`/api/v1/recurring-registrations/${regId}/confirm-cycle`)
      .set('Authorization', `Bearer ${seeker.token}`);
    expect(dupRes.status).toBe(409);

    // Fulfilling advances next_due_date by 21 days from today and clears activeCycleRequestId
    const fulfilRes = await request(app)
      .post(`/api/v1/blood-requests/${cycleReqId}/fulfil`)
      .set('Authorization', `Bearer ${seeker.token}`);
    expect(fulfilRes.status).toBe(200);
    expect(fulfilRes.body.request.status).toBe('FULFILLED');

    const mineRes = await request(app)
      .get('/api/v1/recurring-registrations/mine')
      .set('Authorization', `Bearer ${seeker.token}`);
    expect(mineRes.status).toBe(200);
    const updated = mineRes.body.registrations.find((r: { id: string }) => r.id === regId);
    expect(updated.activeCycleRequestId).toBeNull();
    expect(updated.lastTransfusionDate).toBe(todayIso);
    expect(updated.nextDueDate).toBe(computeNextDueDate(todayIso, 21));

    await query('DELETE FROM blood_requests WHERE id = $1', [cycleReqId]);
    await query('DELETE FROM recurring_patient_registrations WHERE id = $1', [regId]);
    await query('DELETE FROM users WHERE id IN ($1, $2, $3)', [seeker.userId, optInDonor.userId, standardDonor.userId]);
  });

  it('lists merged e-RaktKosh mock and org-published blood donation camps with state, district, search, and GPS sorting', async () => {
    const allRes = await request(app).get('/api/v1/camps');
    expect(allRes.status).toBe(200);
    expect(allRes.body.syncMeta.source).toBe('eraktkosh_mock');
    expect(allRes.body.states).toEqual(['Delhi', 'Karnataka', 'Telangana']);
    expect(allRes.body.camps.some((c: { source: string }) => c.source === 'eraktkosh_mock')).toBe(true);

    // Filter by state & verify districts narrow cleanly
    const karnatakaRes = await request(app).get('/api/v1/camps?state=Karnataka');
    expect(karnatakaRes.status).toBe(200);
    expect(karnatakaRes.body.districts).toEqual(['Bengaluru Urban']);
    expect(karnatakaRes.body.camps.every((c: { state: string }) => c.state === 'Karnataka')).toBe(true);

    // GPS sorting near AIIMS Delhi places Delhi camps first with populated distance_km
    const gpsRes = await request(app).get('/api/v1/camps?lat=28.5672&lng=77.21');
    expect(gpsRes.status).toBe(200);
    expect(gpsRes.body.camps[0].state).toBe('Delhi');
    expect(gpsRes.body.camps[0].distance_km).toBeLessThan(5);

    // Org Admin publishes a new camp with organizer details and sees it merged in /camps
    const orgAdmin = await loginWithDemoPhone('9000000002');
    const orgsRes = await request(app)
      .get('/api/v1/org-admin/organizations')
      .set('Authorization', `Bearer ${orgAdmin.token}`);
    const orgId = orgsRes.body.organizations[0].id;

    const startsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const endsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 + 5 * 60 * 60 * 1000).toISOString();
    const createCampRes = await request(app)
      .post(`/api/v1/org-admin/organizations/${orgId}/camps`)
      .set('Authorization', `Bearer ${orgAdmin.token}`)
      .send({
        title: 'eRaktKosh Verified Integration Drive',
        locality: 'Kondapur',
        startsAt,
        endsAt,
        organizedBy: 'Kondapur Tech Volunteers',
        contactPhone: '+914044885099',
        description: 'Integration test camp entry',
      });
    expect(createCampRes.status).toBe(201);
    const createdCampId = createCampRes.body.id;

    const searchCampRes = await request(app).get('/api/v1/camps?q=Integration%20Drive');
    expect(searchCampRes.status).toBe(200);
    const matched = searchCampRes.body.camps.find((c: { id: string }) => c.id === createdCampId);
    expect(matched).toBeDefined();
    expect(matched.organized_by).toBe('Kondapur Tech Volunteers');
    expect(matched.contact_phone).toBe('+914044885099');
    expect(matched.source).toBe('hemohub_org');

    await query('DELETE FROM blood_camps WHERE id = $1', [createdCampId]);
  });

  it('returns active requests across all blood groups within 15 km without duplicates or patient PII, and broadcasts public updates', async () => {
    const donor = await loginWithDemoPhone('9000000101'); // O+ Kondapur donor
    const seeker = await loginWithDemoPhone('9000000192');
    const today = new Date().toISOString().slice(0, 10);

    // 1. Incompatible B- request inside 15 km of Kondapur
    const nearRes = await request(app)
      .post('/api/v1/blood-requests')
      .set('Authorization', `Bearer ${seeker.token}`)
      .send({
        patientFirstName: 'SecretPatientFirst',
        patientLastName: 'SecretPatientLast',
        attendeeFirstName: 'SecretAttendeeFirst',
        attendeeLastName: 'SecretAttendeeLast',
        attendeePhone: '9000000192',
        bloodGroup: 'B-',
        component: 'PRBC',
        unitsNeeded: 2,
        requiredDate: today,
        urgency: 'URGENT',
        hospitalName: 'KIMS Kondapur Ticker Wing',
        areaLabel: 'Kondapur',
        lat: 17.4638,
        lng: 78.3592,
        notes: 'Ticker 15km test',
        consentGiven: true,
      });
    expect(nearRes.status).toBe(201);
    const nearId = nearRes.body.request.id;

    // 2. Request far outside 15 km (Bengaluru)
    const farRes = await request(app)
      .post('/api/v1/blood-requests')
      .set('Authorization', `Bearer ${seeker.token}`)
      .send({
        patientFirstName: 'Far',
        patientLastName: 'Patient',
        attendeeFirstName: 'SecretAttendeeFirst',
        attendeeLastName: 'SecretAttendeeLast',
        attendeePhone: '9000000192',
        bloodGroup: 'O+',
        component: 'WB',
        unitsNeeded: 1,
        requiredDate: today,
        urgency: 'NORMAL',
        hospitalName: 'Whitefield Bengaluru Wing',
        areaLabel: 'Whitefield',
        lat: 12.9698,
        lng: 77.75,
        notes: 'Outside 15km',
        consentGiven: true,
      });
    expect(farRes.status).toBe(201);
    const farId = farRes.body.request.id;

    // O+ donor queries 15 km feed -> sees B- near request, NOT Bengaluru far request, with zero duplicates or PII
    const feedRes = await request(app)
      .get('/api/v1/blood-requests/feed?radiusKm=15')
      .set('Authorization', `Bearer ${donor.token}`);
    expect(feedRes.status).toBe(200);
    const feedIds = feedRes.body.feed.map((f: { id: string }) => f.id);
    expect(new Set(feedIds).size).toBe(feedIds.length);
    expect(feedIds).toContain(nearId);
    expect(feedIds).not.toContain(farId);

    const matchedNear = feedRes.body.feed.find((f: { id: string }) => f.id === nearId);
    expect(matchedNear.bloodGroup).toBe('B-');
    expect(matchedNear.canHelp).toBe(false);
    expect(matchedNear.unitsLeft).toBe(2);
    expect(matchedNear.distanceKm).toBeLessThanOrEqual(15);

    const serializedFeed = JSON.stringify(feedRes.body);
    expect(serializedFeed).not.toContain('SecretPatientFirst');
    expect(serializedFeed).not.toContain('SecretAttendeeFirst');
    expect(serializedFeed).not.toContain('9000000192');

    // Public anonymous /ws receives feed:updated in real time when cancelled
    const server = http.createServer(app);
    const wss = attachWebSocketHub(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const messages: Array<{ type: string; payload?: { id?: string; status?: string } }> = [];

    await new Promise<void>((resolve) => {
      ws.on('message', (data) => {
        const parsed = JSON.parse(String(data)) as { type: string; payload?: { id?: string; status?: string } };
        messages.push(parsed);
        if (parsed.type === 'connected') resolve();
      });
    });
    expect(messages[0]?.type).toBe('connected');

    const receivedUpdate = new Promise<void>((resolve) => {
      ws.on('message', (data) => {
        const parsed = JSON.parse(String(data)) as { type: string; payload?: { id?: string; status?: string } };
        if (parsed.type === 'feed:updated' && parsed.payload?.id === nearId) resolve();
      });
    });

    const cancelRes = await request(app)
      .post(`/api/v1/blood-requests/${nearId}/cancel`)
      .set('Authorization', `Bearer ${seeker.token}`);
    expect(cancelRes.status).toBe(200);
    await receivedUpdate;

    ws.close();
    wss.close();
    server.close();

    const feedAfterCancel = await request(app)
      .get('/api/v1/blood-requests/feed?radiusKm=15')
      .set('Authorization', `Bearer ${donor.token}`);
    expect(feedAfterCancel.body.feed.map((f: { id: string }) => f.id)).not.toContain(nearId);

    await query('DELETE FROM blood_requests WHERE id IN ($1, $2)', [nearId, farId]);
    await query('DELETE FROM users WHERE id = $1', [seeker.userId]);
  });

  it('supports targeted 1-donor blood requests from search with privacy isolation and consent rules', async () => {
    const seeker = await loginWithDemoPhone('9000000094');
    const targetDonor = await loginWithDemoPhone('9000000101'); // Ravi Teja (O+, Kondapur)
    const bystanderDonor = await loginWithDemoPhone('9000000103'); // Kiran Kumar (B+, Ameerpet)

    await query(
      `UPDATE donor_profiles SET is_available = TRUE, last_donation_date = CURRENT_DATE - INTERVAL '180 days' WHERE user_id = $1`,
      [targetDonor.userId],
    );

    const today = new Date().toISOString().slice(0, 10);
    const directRes = await request(app)
      .post('/api/v1/blood-requests')
      .set('Authorization', `Bearer ${seeker.token}`)
      .send({
        targetDonorId: targetDonor.userId,
        patientFirstName: 'DirectPatient',
        patientLastName: 'Rao',
        attendeeFirstName: 'Seeker',
        attendeeLastName: 'One',
        attendeePhone: '9000000094',
        bloodGroup: 'O+',
        component: 'PRBC',
        unitsNeeded: 1,
        requiredDate: today,
        urgency: 'URGENT',
        hospitalName: 'KIMS Kondapur Direct',
        areaLabel: 'Kondapur',
        notes: 'Targeted single-donor check',
        consentGiven: true,
      });
    expect(directRes.status).toBe(201);
    expect(directRes.body.alerted).toBe(1);
    expect(directRes.body.centresAlerted).toBe(0);
    expect(directRes.body.request.targetDonorId).toBe(targetDonor.userId);
    const directReqId = directRes.body.request.id;

    // Duplicate open direct request to the same donor is blocked
    const dupRes = await request(app)
      .post('/api/v1/blood-requests')
      .set('Authorization', `Bearer ${seeker.token}`)
      .send({
        targetDonorId: targetDonor.userId,
        patientFirstName: 'DirectPatient',
        patientLastName: 'Rao',
        attendeeFirstName: 'Seeker',
        attendeeLastName: 'One',
        attendeePhone: '9000000094',
        bloodGroup: 'O+',
        component: 'PRBC',
        unitsNeeded: 1,
        requiredDate: today,
        urgency: 'URGENT',
        hospitalName: 'KIMS Kondapur Direct',
        areaLabel: 'Kondapur',
        consentGiven: true,
      });
    expect(dupRes.status).toBe(409);

    // Direct 1-on-1 request must stay isolated from public feed, public preview, and broadcast expand
    const feedRes = await request(app).get('/api/v1/blood-requests/feed?radiusKm=25');
    expect(feedRes.status).toBe(200);
    expect(feedRes.body.feed.map((f: { id: string }) => f.id)).not.toContain(directReqId);

    const publicRes = await request(app).get(`/api/v1/blood-requests/${directReqId}/public`);
    expect(publicRes.status).toBe(404);

    const expandRes = await request(app)
      .post(`/api/v1/blood-requests/${directReqId}/expand`)
      .set('Authorization', `Bearer ${seeker.token}`);
    expect(expandRes.status).toBe(409);

    // Bystander donor cannot see it in alerts or respond to it
    const bystanderAlerts = await request(app)
      .get('/api/v1/donor/alerts')
      .set('Authorization', `Bearer ${bystanderDonor.token}`);
    expect(bystanderAlerts.status).toBe(200);
    expect(bystanderAlerts.body.alerts.map((a: { request: { id: string } }) => a.request.id)).not.toContain(
      directReqId,
    );

    const bystanderRespond = await request(app)
      .post(`/api/v1/blood-requests/${directReqId}/respond`)
      .set('Authorization', `Bearer ${bystanderDonor.token}`)
      .send({ action: 'PRIVATE' });
    expect(bystanderRespond.status).toBe(403);

    // Search endpoint reports pending direct status to the requester without leaking donor phone
    const searchBefore = await request(app)
      .get('/api/v1/search?area=Kondapur&bloodGroup=O%2B')
      .set('Authorization', `Bearer ${seeker.token}`);
    expect(searchBefore.status).toBe(200);
    const targetedEntry = searchBefore.body.donors.find((d: { id: string }) => d.id === targetDonor.userId);
    expect(targetedEntry).toBeDefined();
    expect(targetedEntry.directRequestId).toBe(directReqId);
    expect(targetedEntry.directRequestStatus).toBe('ALERTED');
    expect(targetedEntry.unlockedPhone).toBeNull();

    // Target donor sees alert tagged with targetDonorId, requester details stay hidden BEFORE accepting
    const targetAlerts = await request(app)
      .get('/api/v1/donor/alerts')
      .set('Authorization', `Bearer ${targetDonor.token}`);
    const matchAlert = targetAlerts.body.alerts.find((a: { request: { id: string } }) => a.request.id === directReqId);
    expect(matchAlert).toBeDefined();
    expect(matchAlert.request.targetDonorId).toBe(targetDonor.userId);
    expect(matchAlert.requesterPhone).toBeNull();
    expect(matchAlert.request.patientFirstName).toBe('');
    expect(matchAlert.request.attendeePhone).toBe('');

    const shareBlocked = await request(app)
      .post(`/api/v1/blood-requests/${directReqId}/respond`)
      .set('Authorization', `Bearer ${targetDonor.token}`)
      .send({ action: 'SHARE', contactShareConsent: true });
    expect(shareBlocked.status).toBe(403);

    const privAccept = await request(app)
      .post(`/api/v1/blood-requests/${directReqId}/respond`)
      .set('Authorization', `Bearer ${targetDonor.token}`)
      .send({ action: 'PRIVATE' });
    expect(privAccept.status).toBe(200);
    expect(privAccept.body.status).toBe('ACCEPTED_PRIVATE');
    expect(privAccept.body.contactRequestId).toBeTruthy();

    // Once donor accepts, /donor/alerts unlocks full requester & attendee contact details for that donor
    const alertsAfterAccept = await request(app)
      .get('/api/v1/donor/alerts')
      .set('Authorization', `Bearer ${targetDonor.token}`);
    const acceptedAlert = alertsAfterAccept.body.alerts.find(
      (a: { request: { id: string } }) => a.request.id === directReqId,
    );
    expect(acceptedAlert).toBeDefined();
    expect(acceptedAlert.requesterPhone).toBe('+919000000094');
    expect(acceptedAlert.attendeeName).toBe('Seeker One');
    expect(acceptedAlert.request.patientFirstName).toBe('DirectPatient');
    expect(acceptedAlert.request.patientLastName).toBe('Rao');
    expect(acceptedAlert.request.attendeePhone).toBe('+919000000094');

    const searchAfter = await request(app)
      .get('/api/v1/search?area=Kondapur&bloodGroup=O%2B')
      .set('Authorization', `Bearer ${seeker.token}`);
    const afterEntry = searchAfter.body.donors.find((d: { id: string }) => d.id === targetDonor.userId);
    expect(afterEntry.directRequestStatus).toBe('ACCEPTED_PRIVATE');
    expect(afterEntry.contactRequestId).toBe(privAccept.body.contactRequestId);
    expect(afterEntry.unlockedPhone).toBeNull();

    await query('DELETE FROM contact_requests WHERE blood_request_id = $1', [directReqId]);
    await query('DELETE FROM blood_requests WHERE id = $1', [directReqId]);
    await query('DELETE FROM users WHERE id = $1', [seeker.userId]);
  });

  it('checks account/donor registration status without leaking PII and prevents duplicate donor registration', async () => {
    const unknownRes = await request(app).post('/api/v1/auth/account-status').send({ phone: '9000009998' });
    expect(unknownRes.status).toBe(200);
    expect(unknownRes.body).toEqual({ registered: false, hasDonorProfile: false, isDonor: false });

    const seekerRes = await request(app).post('/api/v1/auth/account-status').send({ phone: '9000000004' });
    expect(seekerRes.status).toBe(200);
    expect(seekerRes.body).toEqual({ registered: true, hasDonorProfile: false, isDonor: false });
    expect(JSON.stringify(seekerRes.body)).not.toContain('9000000004');

    const donorRes = await request(app).post('/api/v1/auth/account-status').send({ phone: '9000000101' });
    expect(donorRes.status).toBe(200);
    expect(donorRes.body).toEqual({ registered: true, hasDonorProfile: true, isDonor: true });
    expect(JSON.stringify(donorRes.body)).not.toContain('Ravi');

    const donorAuth = await loginWithDemoPhone('9000000101');
    const dupDonorRes = await request(app)
      .put('/api/v1/donor/profile')
      .set('Authorization', `Bearer ${donorAuth.token}`)
      .send({
        bloodGroup: 'O+',
        locality: 'Kondapur',
        createOnly: true,
      });
    expect(dupDonorRes.status).toBe(409);
  });

  it('isolates Super Admin login to /auth/superadmin/otp/* and blocks regular roles from admin APIs', async () => {
    const { signAccessToken } = await import('../src/middleware/auth');

    // Regular /auth/otp/request must reject SUPER_ADMIN loginRole and Super Admin phone
    const stdRoleReq = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '9000000001', loginRole: 'SUPER_ADMIN' });
    expect(stdRoleReq.status).toBe(403);

    const stdSuperPhoneReq = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '9000000001', loginRole: 'SEEKER' });
    expect(stdSuperPhoneReq.status).toBe(403);

    const stdVerifyAttempt = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ phone: '9000000001', code: '123456', loginRole: 'SUPER_ADMIN' });
    expect(stdVerifyAttempt.status).toBe(403);

    // Restricted /auth/superadmin/otp/request must reject non-Super-Admin and unknown phones
    for (const phone of ['9000000004', '9000000101', '9000000002', '9000009997']) {
      const deniedReq = await request(app).post('/api/v1/auth/superadmin/otp/request').send({ phone });
      expect(deniedReq.status).toBe(403);
      const deniedVerify = await request(app)
        .post('/api/v1/auth/superadmin/otp/verify')
        .send({ phone, code: '123456' });
      expect(deniedVerify.status).toBe(403);
    }

    // Even a STANDARD-portal JWT minted for Super Admin ID cannot call /admin/*
    const standardScopedToken = signAccessToken(
      { id: '00000000-0000-4000-8000-000000000001', roles: ['SUPER_ADMIN', 'SEEKER'] },
      'STANDARD',
    );
    const stdAdminRes = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${standardScopedToken}`);
    expect(stdAdminRes.status).toBe(403);

    // Regular roles (Seeker & Multi-Org Admin) cannot access /admin/* endpoints
    const seeker = await loginWithDemoPhone('9000000004');
    const orgAdmin = await loginWithDemoPhone('9000000002');
    for (const token of [seeker.token, orgAdmin.token]) {
      const overviewRes = await request(app)
        .get('/api/v1/admin/overview')
        .set('Authorization', `Bearer ${token}`);
      expect(overviewRes.status).toBe(403);
      const orgsRes = await request(app)
        .get('/api/v1/admin/organizations')
        .set('Authorization', `Bearer ${token}`);
      expect(orgsRes.status).toBe(403);
    }

    // Authorized Super Admin authenticates exclusively via /auth/superadmin/otp/* and unlocks /admin/*
    const saReq = await request(app)
      .post('/api/v1/auth/superadmin/otp/request')
      .send({ phone: '9000000001' });
    expect(saReq.status).toBe(202);
    expect(saReq.body.devOtp).toBeTruthy();

    const saVerify = await request(app)
      .post('/api/v1/auth/superadmin/otp/verify')
      .send({ phone: '9000000001', code: saReq.body.devOtp });
    expect(saVerify.status).toBe(200);
    expect(saVerify.body.user.roles).toContain('SUPER_ADMIN');

    const okOverview = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${saVerify.body.accessToken}`);
    expect(okOverview.status).toBe(200);
  });
});
