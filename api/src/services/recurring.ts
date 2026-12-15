import { query } from '../db/pool';
import { getCompatibleGroups, type BloodComponent, type BloodGroup } from './compatibility';
import {
  evaluateDonorEligibility,
  formatUtcIsoDate,
  isAgeEligible,
  parseIsoDateUtc,
  restDaysFor,
} from './cooldown';
import { haversineKm } from './geo';
import { findNearbyStock, WEEKLY_ALERT_CAP } from './matching';
import { dispatchNotification } from './notifications';

export const RECURRING_CONDITIONS = [
  'THALASSEMIA',
  'SICKLE_CELL',
  'APLASTIC_ANEMIA',
  'DIALYSIS',
  'OTHER',
] as const;
export type RecurringCondition = (typeof RECURRING_CONDITIONS)[number];

export const RECURRING_STATUSES = ['ACTIVE', 'PAUSED', 'COMPLETED'] as const;
export type RecurringStatus = (typeof RECURRING_STATUSES)[number];

export interface RecurringRegistrationRow {
  id: string;
  user_id: string;
  patient_first_name: string;
  patient_last_name: string;
  attendee_first_name: string;
  attendee_last_name: string;
  attendee_phone: string;
  condition_type: RecurringCondition;
  condition_notes: string;
  blood_group: BloodGroup;
  component: BloodComponent;
  units_per_cycle: number;
  interval_days: number;
  reminder_days_before: number;
  hospital_name: string;
  area_label: string;
  lat: number;
  lng: number;
  next_due_date: string;
  last_transfusion_date: string | null;
  status: RecurringStatus;
  is_verified: boolean;
  verified_by_org: string | null;
  verified_at: string | null;
  last_reminded_for_date: string | null;
  active_cycle_request_id: string | null;
  created_at: string;
  updated_at: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Computes the next scheduled transfusion ISO date (YYYY-MM-DD) in UTC. */
export function computeNextDueDate(fromDate: string | Date, intervalDays: number): string {
  const base = parseIsoDateUtc(fromDate);
  const next = new Date(base.getTime() + intervalDays * MS_PER_DAY);
  return formatUtcIsoDate(next);
}

/** Returns signed calendar days remaining until `nextDueDate` from `referenceDate` in UTC. */
export function computeDaysUntilDue(nextDueDate: string, referenceDate: Date = new Date()): number {
  const due = parseIsoDateUtc(nextDueDate);
  const today = parseIsoDateUtc(referenceDate);
  return Math.floor((due.getTime() - today.getTime()) / MS_PER_DAY);
}

/**
 * Counts active, age-eligible, off-cooldown compatible donors near the transfusion hospital,
 * separating donors who explicitly opted into Regular Transfusion Support (`supports_recurring`).
 */
export async function countRotatingPoolDonors(
  lat: number,
  lng: number,
  bloodGroup: BloodGroup,
  component: BloodComponent,
  radiusKm = 40,
  excludeUserId?: string,
): Promise<{ recurringOptInDonors: number; totalEligibleDonors: number }> {
  const groups = getCompatibleGroups(bloodGroup, component, true);
  const res = await query<{
    user_id: string;
    lat: number;
    lng: number;
    last_donation_date: string | null;
    birth_year: number | null;
    sex: 'M' | 'F' | null;
    supports_recurring: boolean;
    alerts_this_week: number;
  }>(
    `SELECT dp.user_id, dp.lat, dp.lng, dp.last_donation_date, dp.birth_year, dp.sex,
            dp.supports_recurring,
            (SELECT COUNT(*)::int FROM blood_request_responses x
              JOIN blood_requests br ON br.id = x.request_id
              WHERE x.donor_id = dp.user_id AND x.self_initiated = FALSE
                AND br.status <> 'CANCELLED'
                AND x.created_at > NOW() - INTERVAL '7 days') AS alerts_this_week
     FROM donor_profiles dp
     JOIN users u ON u.id = dp.user_id
     WHERE u.is_active = TRUE
       AND dp.is_available = TRUE
       AND dp.blood_group = ANY($1::text[])
       AND ($2::uuid IS NULL OR dp.user_id <> $2::uuid)`,
    [groups, excludeUserId ?? null],
  );

  let recurringOptInDonors = 0;
  let totalEligibleDonors = 0;
  const now = new Date();
  for (const row of res.rows) {
    if (haversineKm(lat, lng, row.lat, row.lng) > radiusKm) continue;
    if (!isAgeEligible(row.birth_year, now)) continue;
    if (!evaluateDonorEligibility(row.last_donation_date, now, restDaysFor(row.sex)).isEligible) continue;
    if (row.alerts_this_week >= WEEKLY_ALERT_CAP) continue;
    totalEligibleDonors += 1;
    if (row.supports_recurring) {
      recurringOptInDonors += 1;
    }
  }
  return { recurringOptInDonors, totalEligibleDonors };
}

/**
 * Checks ACTIVE recurring schedules whose due date falls within `reminder_days_before`
 * and sends a single reminder per cycle with a nearby blood bank stock & rotating pool preview.
 */
export async function runRecurringReminderTick(
  referenceDate: Date = new Date(),
): Promise<{ reminded: number }> {
  const res = await query<RecurringRegistrationRow & { user_phone: string }>(
    `SELECT r.*, u.phone AS user_phone
     FROM recurring_patient_registrations r
     JOIN users u ON u.id = r.user_id
     WHERE r.status = 'ACTIVE'
       AND u.is_active = TRUE
       AND (r.active_cycle_request_id IS NULL
            OR NOT EXISTS (
              SELECT 1 FROM blood_requests br
              WHERE br.id = r.active_cycle_request_id AND br.status = 'OPEN'
            ))
       AND (r.last_reminded_for_date IS NULL OR r.last_reminded_for_date < r.next_due_date)`,
  );

  let reminded = 0;
  for (const reg of res.rows) {
    const daysUntil = computeDaysUntilDue(reg.next_due_date, referenceDate);
    if (daysUntil > reg.reminder_days_before) continue;

    const [stock, pool] = await Promise.all([
      findNearbyStock(reg.lat, reg.lng, reg.blood_group, reg.component),
      countRotatingPoolDonors(reg.lat, reg.lng, reg.blood_group, reg.component, 40, reg.user_id),
    ]);

    const totalStockUnits = stock.reduce((sum, bank) => sum + bank.totalUnits, 0);
    const duePhrase =
      daysUntil <= 0 ? `due on ${reg.next_due_date}` : `due in ${daysUntil} day(s) (${reg.next_due_date})`;
    const stockSummary =
      totalStockUnits > 0
        ? `${totalStockUnits} compatible unit(s) available across ${stock.length} nearby blood bank(s).`
        : 'No nearby bank stock listed yet — opt-in rotating donors are ready to be alerted.';

    await dispatchNotification({
      userId: reg.user_id,
      recipientPhone: reg.attendee_phone || reg.user_phone,
      channels: ['IN_APP', 'SMS_SIM'],
      kind: 'RECURRING_DUE_REMINDER',
      title: `Transfusion reminder (${reg.blood_group} ${reg.component}) ${duePhrase}`,
      body: `Patient ${reg.patient_first_name} at ${reg.hospital_name}. ${stockSummary} ${pool.recurringOptInDonors} opt-in recurring donor(s) eligible nearby. Tap to confirm this cycle in 1 click.`,
      actionUrl: '/requests',
      metadata: {
        recurringRegistrationId: reg.id,
        nextDueDate: reg.next_due_date,
        bloodGroup: reg.blood_group,
        component: reg.component,
        stockUnits: totalStockUnits,
        stockBanks: stock.length,
        rotatingOptInDonors: pool.recurringOptInDonors,
        totalEligibleDonors: pool.totalEligibleDonors,
      },
    });

    await query(
      `UPDATE recurring_patient_registrations
       SET last_reminded_for_date = $1, updated_at = NOW()
       WHERE id = $2`,
      [reg.next_due_date, reg.id],
    );
    reminded += 1;
  }

  return { reminded };
}
