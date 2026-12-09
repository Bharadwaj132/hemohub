import { useMutation } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';
import {
  BLOOD_GROUPS,
  type BloodComponent,
  type BloodGroup,
  type BloodRequestDetail,
  type ResolvedLocation,
} from '../api/types';
import { AreaSearchInput } from '../components/AreaSearchInput';
import { PhoneMapArt } from '../components/Illustrations';
import { OtpPhoneField } from '../components/OtpPhoneField';
import { useAuth } from '../context/useAuth';

const REQUEST_TYPES: { value: BloodComponent; label: string }[] = [
  { value: 'PRBC', label: 'Red Blood Cells (RBC)' },
  { value: 'PLATELETS', label: 'Platelets' },
  { value: 'FFP', label: 'Plasma' },
];

const MONEY_HINT = /₹|\brs\.?\s*\d|\brupees?\b|\bmoney\b|\bcash\b|\bpay(ment|ing|ed)?\b|\bpaid\b|\bupi\b|\bpaytm\b|\bg\s?pay\b/i;
const PHONE_HINT = /(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/;

const todayIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function NewRequestPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [patientFirst, setPatientFirst] = useState('');
  const [patientLast, setPatientLast] = useState('');
  const [attendeeFirst, setAttendeeFirst] = useState('');
  const [attendeeLast, setAttendeeLast] = useState('');
  const [mobile, setMobile] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | ''>('');
  const [requestType, setRequestType] = useState<BloodComponent | ''>('');
  const [quantity, setQuantity] = useState('');
  const [requiredDate, setRequiredDate] = useState('');
  const [hospital, setHospital] = useState('');
  const [area, setArea] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>();
  const [notes, setNotes] = useState('');
  const [critical, setCritical] = useState(false);
  const [terms, setTerms] = useState(false);

  // Pre-fill the attendee with the signed-in person.
  useEffect(() => {
    if (user) {
      setMobile((m) => m || user.phone.replace(/^\+91/, ''));
      const [first, ...rest] = (user.fullName || '').split(' (')[0].split(' ');
      setAttendeeFirst((v) => v || first || '');
      setAttendeeLast((v) => v || rest.join(' '));
    }
  }, [user]);

  const verified = Boolean(user && user.phone === `+91${mobile}`);
  const qty = Number(quantity);
  const flagged = MONEY_HINT.test(notes) || PHONE_HINT.test(notes);
  const ready =
    patientFirst.trim() &&
    patientLast.trim() &&
    attendeeFirst.trim() &&
    attendeeLast.trim() &&
    verified &&
    bloodGroup &&
    requestType &&
    qty >= 1 &&
    qty <= 10 &&
    requiredDate &&
    hospital.trim().length >= 2 &&
    area.trim() &&
    terms;

  const create = useMutation({
    mutationFn: () =>
      apiFetch<BloodRequestDetail>('/blood-requests', {
        method: 'POST',
        body: JSON.stringify({
          patientFirstName: patientFirst,
          patientLastName: patientLast,
          attendeeFirstName: attendeeFirst,
          attendeeLastName: attendeeLast,
          attendeePhone: `+91${mobile}`,
          bloodGroup,
          component: requestType,
          unitsNeeded: qty,
          requiredDate,
          urgency: critical ? 'CRITICAL' : requiredDate === todayIso() ? 'URGENT' : 'NORMAL',
          hospitalName: hospital.trim(),
          areaLabel: area.trim(),
          lat: coords?.lat,
          lng: coords?.lng,
          notes,
          consentGiven: terms,
        }),
      }),
    onSuccess: (d) => navigate(`/requests/${d.request.id}`, { state: { justCreated: true } }),
  });

  return (
    <div className="hh-stack" style={{ gap: 0 }}>
      <section className="hh-split hh-split-compact">
        <div>
          <h1 className="hh-split-title">Find blood donors near you</h1>
          <p>Donors within 3 km are alerted first. If needed, we widen to 5, 10, 20 and 40 km.</p>
        </div>
        <PhoneMapArt />
      </section>

      <form
        className="hh-uform"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) create.mutate();
        }}
      >
        <h2>Request for blood</h2>

        <div className="hh-uform-grid">
          <UField id="pf" label="Patient First Name" value={patientFirst} onChange={setPatientFirst} />
          <UField id="pl" label="Patient Last Name" value={patientLast} onChange={setPatientLast} />
          <UField id="af" label="Attendee First Name" value={attendeeFirst} onChange={setAttendeeFirst} />
          <UField id="al" label="Attendee Last Name" value={attendeeLast} onChange={setAttendeeLast} />

          <OtpPhoneField
            id="am"
            label="Attendee Mobile"
            phone={mobile}
            onPhoneChange={setMobile}
            fullName={`${attendeeFirst} ${attendeeLast}`.trim()}
            roleChoice="SEEKER"
          />

          <div className="hh-ufield">
            <label htmlFor="bg">Blood Group <span className="req">*</span></label>
            <select id="bg" required value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}>
              <option value="" disabled>Select</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div className="hh-ufield">
            <label htmlFor="rt">Request Type <span className="req">*</span></label>
            <select id="rt" required value={requestType} onChange={(e) => setRequestType(e.target.value as BloodComponent)}>
              <option value="" disabled>Select</option>
              {REQUEST_TYPES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>

          <div className="hh-ufield">
            <label htmlFor="qty">Quantity (units) <span className="req">*</span></label>
            <input id="qty" type="number" min={1} max={10} required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            {quantity !== '' && (qty < 1 || qty > 10) && <small className="hh-field-error">Enter 1 to 10 units</small>}
          </div>

          <div className="hh-ufield">
            <label htmlFor="rd">Required Date <span className="req">*</span></label>
            <input id="rd" type="date" min={todayIso()} required value={requiredDate} onChange={(e) => setRequiredDate(e.target.value)} />
          </div>

          <UField id="hn" label="Hospital Name" value={hospital} onChange={setHospital} />

          <div className="hh-ufield hh-span-2">
            <label>Address / Hospital Area <span className="req">*</span></label>
            <div className="hh-uarea">
              <AreaSearchInput
                value={area}
                onChangeText={(v) => {
                  setArea(v);
                  setCoords(undefined);
                }}
                onSelectLocation={(loc: ResolvedLocation) => {
                  setArea(loc.label.split(',')[0].trim());
                  setCoords({ lat: loc.lat, lng: loc.lng });
                }}
                onUseGps={(c) => {
                  setCoords(c);
                  setArea('Current location');
                }}
                placeholder="Enter a location"
              />
            </div>
            <small>(To connect you with nearby donors)</small>
          </div>

          <div className="hh-ufield hh-span-2">
            <label htmlFor="nt">Additional note to potential donors</label>
            <textarea id="nt" maxLength={400} value={notes} onChange={(e) => setNotes(e.target.value)} />
            {flagged && (
              <small className="hh-field-warn">
                <AlertTriangle size={13} /> Please don't add money or phone numbers — such requests reach only the nearest donors until verified.
              </small>
            )}
          </div>
        </div>

        <label className="hh-check">
          <input type="checkbox" checked={critical} onChange={(e) => setCritical(e.target.checked)} />
          It is critical and an emergency
        </label>
        <label className="hh-check">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          <span>
            I have read and agree to the <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Service</a> and{' '}
            <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
          </span>
        </label>

        {!verified && mobile.length === 10 && (
          <small className="hh-muted" style={{ textAlign: 'center' }}>Verify the attendee mobile with OTP to submit.</small>
        )}
        {create.isError && (
          <div className="hh-alert hh-alert-danger">
            {create.error instanceof ApiError ? create.error.message : 'Could not submit the request.'}
          </div>
        )}

        <button type="submit" className="hh-btn hh-btn-primary hh-btn-caps hh-submit" disabled={!ready || create.isPending}>
          {create.isPending ? 'Submitting…' : 'Submit your request'}
        </button>
      </form>
    </div>
  );
}

export function UField({
  id,
  label,
  value,
  onChange,
  type = 'text',
  required = true,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <div className="hh-ufield">
      <label htmlFor={id}>
        {label} {required && <span className="req">*</span>}
      </label>
      <input id={id} type={type} required={required} maxLength={type === 'email' ? 120 : 60} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
