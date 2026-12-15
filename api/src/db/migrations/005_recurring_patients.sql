ALTER TABLE donor_profiles
  ADD COLUMN IF NOT EXISTS supports_recurring BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS recurring_patient_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_first_name TEXT NOT NULL,
  patient_last_name TEXT NOT NULL,
  attendee_first_name TEXT NOT NULL,
  attendee_last_name TEXT NOT NULL,
  attendee_phone TEXT NOT NULL,
  condition_type TEXT NOT NULL CHECK (
    condition_type IN ('THALASSEMIA', 'SICKLE_CELL', 'APLASTIC_ANEMIA', 'DIALYSIS', 'OTHER')
  ),
  condition_notes TEXT NOT NULL DEFAULT '',
  blood_group TEXT NOT NULL CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  component TEXT NOT NULL DEFAULT 'PRBC' CHECK (component IN ('WB', 'PRBC', 'FFP', 'PLATELETS')),
  units_per_cycle INTEGER NOT NULL DEFAULT 1 CHECK (units_per_cycle BETWEEN 1 AND 10),
  interval_days INTEGER NOT NULL DEFAULT 21 CHECK (interval_days BETWEEN 7 AND 90),
  reminder_days_before INTEGER NOT NULL DEFAULT 3 CHECK (reminder_days_before BETWEEN 1 AND 14),
  hospital_name TEXT NOT NULL,
  area_label TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  next_due_date DATE NOT NULL,
  last_transfusion_date DATE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED')),
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by_org UUID REFERENCES organizations(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  last_reminded_for_date DATE,
  active_cycle_request_id UUID REFERENCES blood_requests(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recurring_user
  ON recurring_patient_registrations(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_recurring_due
  ON recurring_patient_registrations(status, next_due_date);

ALTER TABLE blood_requests
  ADD COLUMN IF NOT EXISTS recurring_registration_id UUID
    REFERENCES recurring_patient_registrations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_blood_requests_recurring
  ON blood_requests(recurring_registration_id)
  WHERE recurring_registration_id IS NOT NULL;
