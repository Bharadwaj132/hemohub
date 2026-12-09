import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { BLOOD_GROUPS, type BloodGroup, type DonorProfile, type ResolvedLocation } from '../api/types';
import { AreaSearchInput } from '../components/AreaSearchInput';
import { PhoneRegisterArt } from '../components/Illustrations';
import { OtpPhoneField } from '../components/OtpPhoneField';
import { useAuth } from '../context/useAuth';
import { translateApiError } from '../i18n/format';
import { UField } from './NewRequestPage';

function ageFrom(dob: string) {
  return (Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 3600 * 1000);
}

export function RegisterDonorPage() {
  const { t } = useTranslation();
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
          <h1 className="hh-split-title">{t('registerDonor.heroTitle')}</h1>
          <p>{t('registerDonor.heroSubtitle')}</p>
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
        <h2>{t('registerDonor.formTitle')}</h2>
        <div className="hh-uform-grid">
          <UField id="df" label={t('registerDonor.firstName')} value={first} onChange={setFirst} />
          <UField id="dl" label={t('registerDonor.lastName')} value={last} onChange={setLast} />
          <OtpPhoneField id="dm" label={t('registerDonor.mobile')} phone={mobile} onPhoneChange={setMobile} fullName={`${first} ${last}`.trim()} roleChoice="BOTH" />
          <div className="hh-ufield">
            <label htmlFor="de">{t('registerDonor.email')} <span className="req">*</span></label>
            <input id="de" type="email" required maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} />
            {email && !emailOk && <small className="hh-field-error">{t('registerDonor.emailError')}</small>}
          </div>
          <div className="hh-ufield">
            <label htmlFor="dbg">{t('registerDonor.bloodGroup')} <span className="req">*</span></label>
            <select id="dbg" required value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}>
              <option value="" disabled>{t('common.select')}</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
          <div className="hh-ufield">
            <label htmlFor="ddob">{t('registerDonor.dob')} <span className="req">*</span></label>
            <input id="ddob" type="date" required max={new Date().toISOString().slice(0, 10)} value={dob} onChange={(e) => setDob(e.target.value)} />
            {dob && !ageOk && <small className="hh-field-error">{t('registerDonor.ageError')}</small>}
          </div>
          <div className="hh-ufield">
            <label htmlFor="dsex">{t('registerDonor.sex')} <span className="req">*</span></label>
            <select id="dsex" required value={sex} onChange={(e) => setSex(e.target.value as 'M' | 'F')}>
              <option value="" disabled>{t('common.select')}</option>
              <option value="M">{t('enums.sex.M')}</option>
              <option value="F">{t('enums.sex.F')}</option>
            </select>
            <small>{t('registerDonor.sexHint')}</small>
          </div>
          <div className="hh-ufield hh-span-2">
            <label>{t('registerDonor.location')} <span className="req">*</span></label>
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
                placeholder={t('registerDonor.locationPlaceholder')}
              />
            </div>
            <small>{t('registerDonor.locationHint')}</small>
          </div>
        </div>

        <label className="hh-check">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          <span>
            {t('requestForm.termsPrefix')} <a href="/terms" target="_blank" rel="noopener noreferrer">{t('nav.terms')}</a> {t('common.and')}{' '}
            <a href="/privacy" target="_blank" rel="noopener noreferrer">{t('nav.privacy')}</a>
          </span>
        </label>

        {save.isError && (
          <div className="hh-alert hh-alert-danger">{translateApiError(save.error, t, 'errors.registerDonor')}</div>
        )}

        <button type="submit" className="hh-btn hh-btn-primary hh-btn-caps hh-submit" disabled={!ready || save.isPending}>
          {save.isPending ? t('common.saving') : t('registerDonor.submitBtn')}
        </button>
      </form>
    </div>
  );
}
