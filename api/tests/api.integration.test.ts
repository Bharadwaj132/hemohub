import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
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
});
