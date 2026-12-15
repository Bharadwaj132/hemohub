-- Enforce explicit donor consent for emergency-only contact sharing
-- and retire legacy seeded single-donor contact requests.

ALTER TABLE blood_request_responses
  ADD COLUMN IF NOT EXISTS contact_share_consent BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE contact_requests
  ADD COLUMN IF NOT EXISTS contact_share_consent BOOLEAN NOT NULL DEFAULT FALSE;

-- Any historical ACCEPTED_SHARE on an actual emergency (CRITICAL/SOS) retains share consent;
-- any non-emergency ACCEPTED_SHARE is downgraded to ACCEPTED_PRIVATE so contact never leaks.
UPDATE blood_request_responses brr
SET contact_share_consent = CASE
      WHEN br.urgency = 'CRITICAL' OR br.is_sos = TRUE THEN TRUE
      ELSE FALSE
    END,
    status = CASE
      WHEN br.urgency = 'CRITICAL' OR br.is_sos = TRUE THEN brr.status
      ELSE 'ACCEPTED_PRIVATE'
    END
FROM blood_requests br
WHERE brr.request_id = br.id
  AND brr.status = 'ACCEPTED_SHARE';

UPDATE contact_requests cr
SET contact_share_consent = CASE
      WHEN cr.blood_request_id IS NOT NULL
       AND cr.share_phone = TRUE
       AND EXISTS (
         SELECT 1 FROM blood_requests br
         WHERE br.id = cr.blood_request_id
           AND (br.urgency = 'CRITICAL' OR br.is_sos = TRUE)
       ) THEN TRUE
      ELSE FALSE
    END,
    share_phone = CASE
      WHEN cr.blood_request_id IS NOT NULL
       AND cr.share_phone = TRUE
       AND EXISTS (
         SELECT 1 FROM blood_requests br
         WHERE br.id = cr.blood_request_id
           AND (br.urgency = 'CRITICAL' OR br.is_sos = TRUE)
       ) THEN TRUE
      ELSE FALSE
    END;

-- Clean up retired single-donor seeded demo rows & notifications if present.
DELETE FROM notifications
WHERE kind = 'CONTACT_REQUEST'
  AND metadata->>'requestId' = '33333333-3333-4333-8333-333333330001';

DELETE FROM contact_requests
WHERE id = '33333333-3333-4333-8333-333333330001'
  AND blood_request_id IS NULL;
