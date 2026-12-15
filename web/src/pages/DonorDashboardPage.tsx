import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  HeartHandshake,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import {
  BLOOD_GROUPS,
  type BloodGroup,
  type DonorProfile,
  type ResolvedLocation,
} from '../api/types';
import { AreaSearchInput } from '../components/AreaSearchInput';
import { ChatDrawer } from '../components/ChatDrawer';
import { DonorAlerts } from '../components/DonorAlerts';
import { useAuth } from '../context/useAuth';
import { translateApiError } from '../i18n/format';
import { getDefaultDashboardForUser, isDonorUser } from '../utils/roles';

export function DonorDashboardPage() {
  const { t } = useTranslation();
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const hasDonorAccess = isDonorUser(user);

  const profileQuery = useQuery({
    queryKey: ['donor', 'profile'],
    queryFn: () => apiFetch<{ profile: DonorProfile | null }>('/donor/profile'),
    enabled: hasDonorAccess,
  });

  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [locality, setLocality] = useState('Kondapur');
  const [city, setCity] = useState('Hyderabad');
  const [stateName, setStateName] = useState('Telangana');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>(undefined);
  const [lastDonationDate, setLastDonationDate] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [sex, setSex] = useState<'M' | 'F' | ''>('');
  const [supportsRecurring, setSupportsRecurring] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [activeChat, setActiveChat] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => {
    const p = profileQuery.data?.profile;
    if (p) {
      setBloodGroup(p.bloodGroup);
      setLocality(p.locality);
      setCity(p.city);
      setStateName(p.state);
      setCoords({ lat: p.lat, lng: p.lng });
      setLastDonationDate(p.lastDonationDate ?? '');
      setBirthYear(p.birthYear ? String(p.birthYear) : '');
      setSex(p.sex ?? '');
      setSupportsRecurring(Boolean(p.supportsRecurring));
    }
  }, [profileQuery.data?.profile]);

  const saveProfile = useMutation({
    mutationFn: () =>
      apiFetch<{ profile: DonorProfile }>('/donor/profile', {
        method: 'PUT',
        body: JSON.stringify({
          bloodGroup,
          locality,
          city,
          state: stateName,
          lat: coords?.lat,
          lng: coords?.lng,
          lastDonationDate: lastDonationDate ? lastDonationDate : null,
          birthYear: birthYear ? Number(birthYear) : null,
          sex: sex || null,
          supportsRecurring,
        }),
      }),
    onSuccess: () => {
      setProfileError(null);
      setProfileSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['donor'] });
      void queryClient.invalidateQueries({ queryKey: ['search'] });
      void refreshUser();
    },
    onError: (err) => {
      setProfileSaved(false);
      setProfileError(translateApiError(err, t, 'errors.saveProfile'));
    },
  });

  const toggleAvailability = useMutation({
    mutationFn: (isAvailable: boolean) =>
      apiFetch('/donor/availability', {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['donor'] });
      void queryClient.invalidateQueries({ queryKey: ['search'] });
      void refreshUser();
    },
  });

  if (!user) {
    return (
      <div className="hh-card hh-stack" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
        <h1 style={{ margin: 0 }}>{t('donor.title')}</h1>
        <p className="hh-muted" style={{ margin: 0 }}>
          {t('donor.signInGate')}
        </p>
        <div className="hh-row" style={{ justifyContent: 'center', flexWrap: 'wrap', gap: 10 }}>
          <Link to="/login" state={{ from: '/donor', role: 'DONOR' }} className="hh-btn hh-btn-primary">
            {t('donor.signInBtn')}
          </Link>
          <Link to="/register-donor" className="hh-btn hh-btn-secondary">
            <HeartHandshake size={16} /> {t('donor.registerBtn')}
          </Link>
        </div>
      </div>
    );
  }

  if (!hasDonorAccess) {
    return (
      <div className="hh-card hh-stack" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
        <h1 style={{ margin: 0 }}>{t('donor.title')}</h1>
        <p className="hh-muted" style={{ margin: 0 }}>{t('donor.roleRestrictedDesc')}</p>
        <div className="hh-row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/register-donor" className="hh-btn hh-btn-primary">
            {t('donor.registerBtn')}
          </Link>
          <Link to={getDefaultDashboardForUser(user)} className="hh-btn hh-btn-secondary">
            {t('common.backToDashboard')}
          </Link>
        </div>
      </div>
    );
  }

  const profile = profileQuery.data?.profile;
  const eligibility = profile?.eligibility;
  const birthYearNum = Number(birthYear);
  const birthYearInvalid =
    birthYear !== '' &&
    (!Number.isFinite(birthYearNum) ||
      new Date().getFullYear() - birthYearNum < 18 ||
      new Date().getFullYear() - birthYearNum > 65);

  return (
    <div className="hh-stack" style={{ gap: 20 }}>
      <div className="hh-between">
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '1.55rem' }}>{t('donor.title')}</h1>
          <p className="hh-muted" style={{ margin: 0 }}>
            {t('donor.welcomePrefix')} <strong>{user.fullName || user.phone}</strong> · {t('donor.phoneHiddenNote')}
          </p>
        </div>
        {profile && (
          <button
            type="button"
            className={`hh-btn ${profile.isAvailable ? 'hh-btn-success' : 'hh-btn-secondary'}`}
            onClick={() => toggleAvailability.mutate(!profile.isAvailable)}
            disabled={toggleAvailability.isPending}
          >
            {profile.isAvailable ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
            {profile.isAvailable ? t('donor.availableBtnOn') : t('donor.availableBtnOff')}
          </button>
        )}
      </div>

      {!profile && !profileQuery.isPending && (
        <div className="hh-alert hh-alert-info hh-between">
          <span>{t('donor.notRegistered')}</span>
          <Link to="/register-donor" className="hh-btn hh-btn-sm hh-btn-primary">{t('donor.registerBtn')}</Link>
        </div>
      )}

      {eligibility && (
        <div
          className={`hh-alert ${eligibility.isEligible ? 'hh-alert-success' : 'hh-alert-warning'} hh-between`}
        >
          <div className="hh-row">
            {eligibility.isEligible ? <CheckCircle2 size={20} /> : <Clock size={20} />}
            <div>
              <strong>
                {eligibility.isEligible ? t('donor.cooldownReady') : t('donor.cooldownActive')}
              </strong>
              <div style={{ fontSize: '0.9rem' }}>
                {eligibility.isEligible
                  ? t('donor.cooldownReadyDesc')
                  : `${t('donor.cooldownDaysLeft', {
                      days: eligibility.daysRemaining,
                      date: eligibility.nextEligibleDate,
                    })} — ${t('donor.cooldownExcludedSuffix')}`}
              </div>
            </div>
          </div>
        </div>
      )}

      {profile && (
        <DonorAlerts
          onChat={(id, title) => setActiveChat({ id, title })}
        />
      )}

      <section className="hh-card hh-stack">
        <div className="hh-row">
          <ShieldCheck size={20} color="var(--hh-primary)" />
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('donor.profileTitle')}</h2>
        </div>

        {profileSaved && <div className="hh-alert hh-alert-success">{t('donor.profileSaved')}</div>}
        {profileError && <div className="hh-alert hh-alert-danger">{profileError}</div>}

        <form
          className="hh-stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (birthYearInvalid) {
              setProfileError(t('registerDonor.ageError'));
              return;
            }
            saveProfile.mutate();
          }}
        >
          <div>
            <span className="hh-label">{t('donor.bloodGroupLabel')}</span>
            <div className="hh-chips">
              {BLOOD_GROUPS.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  className={`hh-chip ${bloodGroup === bg ? 'selected' : ''}`}
                  onClick={() => setBloodGroup(bg)}
                >
                  {bg}
                </button>
              ))}
            </div>
          </div>

          <div className="hh-grid-2">
            <div>
              <span className="hh-label">{t('donor.homeAreaLabel')}</span>
              <AreaSearchInput
                value={locality}
                showGpsButton={false}
                onChangeText={(txt) => {
                  setLocality(txt);
                  setCoords(undefined);
                }}
                onSelectLocation={(loc: ResolvedLocation) => {
                  setLocality(loc.label.split(',')[0].trim());
                  setCity(loc.city);
                  setStateName(loc.state);
                  setCoords({ lat: loc.lat, lng: loc.lng });
                }}
              />
            </div>

            <div>
              <label className="hh-label" htmlFor="last-donation-input">
                {t('donor.lastDonationLabel')}
              </label>
              <input
                id="last-donation-input"
                type="date"
                className="hh-input"
                value={lastDonationDate}
                onChange={(e) => setLastDonationDate(e.target.value)}
              />
            </div>
          </div>

          <div className="hh-grid-2">
            <div>
              <label className="hh-label" htmlFor="birth-year-input">
                {t('donor.birthYearLabel')}
              </label>
              <input
                id="birth-year-input"
                type="number"
                className="hh-input"
                min={new Date().getFullYear() - 65}
                max={new Date().getFullYear() - 18}
                placeholder={t('donor.birthYearPlaceholder')}
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
              />
              {birthYearInvalid && (
                  <small className="hh-field-error" style={{ display: 'block', marginTop: 4 }}>
                    {t('registerDonor.ageError')}
                  </small>
                )}
            </div>
            <div>
              <span className="hh-label">{t('donor.sexLabel')}</span>
              <div className="hh-segment">
                {([
                  ['M', t('enums.sex.M')],
                  ['F', t('enums.sex.F')],
                  ['', t('enums.sex.NONE')],
                ] as const).map(([v, label]) => (
                  <button key={v || 'NONE'} type="button" className={sex === v ? 'selected' : ''} onClick={() => setSex(v)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="hh-stack" style={{ gap: 4 }}>
            <label className="hh-check">
              <input
                type="checkbox"
                checked={supportsRecurring}
                onChange={(e) => setSupportsRecurring(e.target.checked)}
              />
              <span>{t('donor.supportsRecurringLabel')}</span>
            </label>
            <small className="hh-muted" style={{ paddingLeft: 24 }}>
              {t('donor.supportsRecurringHint')}
            </small>
          </div>

          <div>
            <button
              type="submit"
              className="hh-btn hh-btn-primary"
              disabled={saveProfile.isPending || birthYearInvalid}
            >
              {saveProfile.isPending ? t('common.saving') : t('donor.saveProfile')}
            </button>
          </div>
        </form>
      </section>

      <ChatDrawer
        requestId={activeChat?.id ?? null}
        title={activeChat?.title ?? ''}
        onClose={() => setActiveChat(null)}
      />
    </div>
  );
}
