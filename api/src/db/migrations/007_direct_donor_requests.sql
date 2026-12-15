-- Targeted single-donor blood requests (1 eligible donor at a time from Find Blood).
-- Reuses blood_requests, blood_request_responses, emergency/consent rules, and in-app chat
-- without leaking private 1-on-1 requests into the public announcement ticker or broadcast waves.

ALTER TABLE blood_requests
  ADD COLUMN IF NOT EXISTS target_donor_id UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_blood_requests_target_donor
  ON blood_requests(target_donor_id, status, created_at DESC)
  WHERE target_donor_id IS NOT NULL;
