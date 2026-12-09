-- Broadcast blood requests with wave matching, donor responses, SOS,
-- anti-broker flags, report & block, and donor eligibility fields.

ALTER TABLE donor_profiles ADD COLUMN IF NOT EXISTS birth_year INTEGER CHECK (birth_year IS NULL OR (birth_year BETWEEN 1900 AND 2100));
ALTER TABLE donor_profiles ADD COLUMN IF NOT EXISTS sex TEXT CHECK (sex IS NULL OR sex IN ('M', 'F'));

CREATE TABLE IF NOT EXISTS blood_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_name TEXT NOT NULL DEFAULT '',
  blood_group TEXT NOT NULL CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  component TEXT NOT NULL DEFAULT 'WB' CHECK (component IN ('WB', 'PRBC', 'FFP', 'PLATELETS')),
  units_needed INTEGER NOT NULL DEFAULT 1 CHECK (units_needed BETWEEN 1 AND 10),
  units_fulfilled INTEGER NOT NULL DEFAULT 0 CHECK (units_fulfilled >= 0),
  urgency TEXT NOT NULL DEFAULT 'URGENT' CHECK (urgency IN ('NORMAL', 'URGENT', 'CRITICAL')),
  is_sos BOOLEAN NOT NULL DEFAULT FALSE,
  hospital_name TEXT NOT NULL,
  area_label TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'FULFILLED', 'CANCELLED', 'EXPIRED')),
  wave INTEGER NOT NULL DEFAULT 0,
  last_wave_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by_org UUID REFERENCES organizations(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  flagged BOOLEAN NOT NULL DEFAULT FALSE,
  flag_reasons TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  closed_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '72 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_blood_requests_status ON blood_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_blood_requests_requester ON blood_requests(requester_id, created_at DESC);

CREATE TABLE IF NOT EXISTS blood_request_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES blood_requests(id) ON DELETE CASCADE,
  donor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wave INTEGER NOT NULL DEFAULT 0,
  distance_km DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ALERTED' CHECK (status IN ('ALERTED', 'ACCEPTED_SHARE', 'ACCEPTED_PRIVATE', 'DECLINED', 'WITHDRAWN')),
  self_initiated BOOLEAN NOT NULL DEFAULT FALSE,
  contact_request_id UUID REFERENCES contact_requests(id) ON DELETE SET NULL,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (request_id, donor_id)
);
CREATE INDEX IF NOT EXISTS idx_brr_donor ON blood_request_responses(donor_id, created_at DESC);

-- Link per-donor contact shares to the broadcast request they came from.
ALTER TABLE contact_requests ADD COLUMN IF NOT EXISTS blood_request_id UUID REFERENCES blood_requests(id) ON DELETE SET NULL;
ALTER TABLE contact_requests ADD COLUMN IF NOT EXISTS share_phone BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS flagged BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS user_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blood_request_id UUID REFERENCES blood_requests(id) ON DELETE SET NULL,
  reason TEXT NOT NULL CHECK (reason IN ('ASKED_FOR_MONEY', 'FAKE_REQUEST', 'ABUSIVE', 'SPAM', 'OTHER')),
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESOLVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_reports_status ON user_reports(status, created_at DESC);

CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id)
);
