import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';
import { BLOOD_GROUPS, type BloodGroup, type DonorProfile, type ResolvedLocation } from '../api/types';
import { AreaSearchInput } from '../components/AreaSearchInput';
import { PhoneRegisterArt } from '../components/Illustrations';
import { OtpPhoneField } from '../components/OtpPhoneField';
import { useAuth } from '../context/useAuth';
import { UField } from './NewRequestPage';

function ageFrom(dob: string) {
  return (Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 3600 * 1000);
}

export function RegisterDonorPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | ''>('');
  const [dob, setDob] = useState('');
  const [sex, setSex] = useState<'M' | 'F' | ''>('');
  const [location, setLocation] = useState('');
  const [loc, setLoc] = useState<ResolvedLocation | null>(null);
  const [terms, setTerms] = useState(false);

  useEffect(() => {
    if (user) {
      setMobile((m) => m || user.phone.replace(/^\+91/, ''));
      const [f, ...rest] = (user.fullName || '').split(' (')[0].split(' ');
      setFirst((v) => v || f || '');
      setLast((v) => v || rest.join(' '));
      if (user.donorBloodGroup) setBloodGroup((b) => b || user.donorBloodGroup!);
    }
  }, [user]);

  const verified = Boolean(user && user.phone === `+91${mobile}`);
  const age = dob ? ageFrom(dob) : null;
  const ageOk = age !== null && age >= 18 && age <= 65;
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const ready = first.trim() && last.trim() && verified && emailOk && bloodGroup && ageOk && sex && location.trim() && terms;

  const save = useMutation({
    mutationFn: () =>
      apiFetch<{ profile: DonorProfile }>('/donor/profile', {
        method: 'PUT',
        body: JSON.stringify({
          firstName: first.trim(),
          lastName: last.trim(),
          email: email.trim(),
          bloodGroup,
          dateOfBirth: dob,
          sex,
          locality: loc ? loc.label.split(',')[0].trim() : location.trim(),
          city: loc?.city,
          state: loc?.state,
          lat: loc?.lat,
          lng: loc?.lng,
          isAvailable: true,
        }),
      }),
    onSuccess: async () => {
      await refreshUser();
      navigate('/donor', { state: { registered: true } });
    },
  });

  return (
    <div className="hh-stack" style={{ gap: 0 }}>
      <section className="hh-split hh-split-compact">
        <div>
          <h1 className="hh-split-title">Become a donor with Hemohub</h1>
          <p>We'll alert you for requests near you — only when you're eligible. Your number stays private.</p>
        </div>
        <PhoneRegisterArt />
      </section>

      <form
        className="hh-uform"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) save.mutate();
        }}
      >
        <h2>Register as a donor</h2>
        <div className="hh-uform-grid">
          <UField id="df" label="First Name" value={first} onChange={setFirst} />
          <UField id="dl" label="Last Name" value={last} onChange={setLast} />
          <OtpPhoneField id="dm" label="Mobile" phone={mobile} onPhoneChange={setMobile} fullName={`${first} ${last}`.trim()} roleChoice="BOTH" />
          <div className="hh-ufield">
            <label htmlFor="de">Email <span className="req">*</span></label>
            <input id="de" type="email" required maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} />
            {email && !emailOk && <small className="hh-field-error">Enter a valid email</small>}
          </div>
          <div className="hh-ufield">
            <label htmlFor="dbg">Blood Group <span className="req">*</span></label>
            <select id="dbg" required value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}>
              <option value="" disabled>Select</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
          <div className="hh-ufield">
            <label htmlFor="ddob">Date of birth <span className="req">*</span></label>
            <input id="ddob" type="date" required max={new Date().toISOString().slice(0, 10)} value={dob} onChange={(e) => setDob(e.target.value)} />
            {dob && !ageOk && <small className="hh-field-error">Donors must be 18–65 years old</small>}
          </div>
          <div className="hh-ufield">
            <label htmlFor="dsex">Sex <span className="req">*</span></label>
            <select id="dsex" required value={sex} onChange={(e) => setSex(e.target.value as 'M' | 'F')}>
              <option value="" disabled>Select</option>
              <option value="M">Male</option>
              <option value="F">Female</option>
            </select>
            <small>(Rest period: 90 days men, 120 days women)</small>
          </div>
          <div className="hh-ufield hh-span-2">
            <label>Location <span className="req">*</span></label>
            <div className="hh-uarea">
              <AreaSearchInput
                value={location}
                showGpsButton={false}
                onChangeText={(v) => {
                  setLocation(v);
                  setLoc(null);
                }}
                onSelectLocation={(l) => {
                  setLocation(l.label);
                  setLoc(l);
                }}
                placeholder="Enter your area"
              />
            </div>
            <small>(To connect you with nearby requests · rounded to ~1 km)</small>
          </div>
        </div>

        <label className="hh-check">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          <span>
            I have read and agree to the <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Service</a> and{' '}
            <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
          </span>
        </label>

        {save.isError && (
          <div className="hh-alert hh-alert-danger">{save.error instanceof ApiError ? save.error.message : 'Could not register.'}</div>
        )}

        <button type="submit" className="hh-btn hh-btn-primary hh-btn-caps hh-submit" disabled={!ready || save.isPending}>
          {save.isPending ? 'Saving…' : 'Register as donor'}
        </button>
      </form>
    </div>
  );
}
