-- Blood request form: patient & attendee details, OTP-verified attendee mobile, required date.
ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS patient_first_name TEXT NOT NULL DEFAULT '';
ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS patient_last_name TEXT NOT NULL DEFAULT '';
ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS attendee_first_name TEXT NOT NULL DEFAULT '';
ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS attendee_last_name TEXT NOT NULL DEFAULT '';
ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS attendee_phone TEXT NOT NULL DEFAULT '';
ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS required_date DATE;

-- Donor registration form: email and date of birth.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '';
ALTER TABLE donor_profiles ADD COLUMN IF NOT EXISTS date_of_birth DATE;
