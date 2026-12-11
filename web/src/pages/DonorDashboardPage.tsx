import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  CheckCircle2,
  Clock,
  Heart,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Star,
  ToggleLeft,
  ToggleRight,
  XCircle,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import {
  BLOOD_GROUPS,
  type BloodGroup,
  type DonorProfile,
  type ReceivedContactRequest,
  type ResolvedLocation,
} from '../api/types';
import { AreaSearchInput } from '../components/AreaSearchInput';
import { ChatDrawer } from '../components/ChatDrawer';
import { DonorAlerts } from '../components/DonorAlerts';
import { useAuth } from '../context/useAuth';
import {
  getDateLocale,
  translateApiError,
  translateComponent,
  translateStatus,
  translateTier,
  translateUrgency,
} from '../i18n/format';
import { getDefaultDashboardForUser, isDonorUser } from '../utils/roles';

export function DonorDashboardPage() {
  const { t, i18n } = useTranslation();
  const locale = getDateLocale(i18n.language);
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const hasDonorAccess = isDonorUser(user);

  const profileQuery = useQuery({
    queryKey: ['donor', 'profile'],
    queryFn: () => apiFetch<{ profile: DonorProfile | null }>('/donor/profile'),
    enabled: hasDonorAccess,
  });

  const historyQuery = useQuery({
    queryKey: ['donor', 'history'],
    queryFn: () =>
      apiFetch<{
        donationCount: number;
        starsCount: number;
        tier: string;
        livesImpacted: number;
        eligibility: DonorProfile['eligibility'];
        records: Array<{
          id: string;
          organization_name: string | null;
          blood_group: string;
          component: string;
          units: number;
          donatedAt: string;
          verified: boolean;
          notes: string;
        }>;
      }>('/donor/history'),
    enabled: hasDonorAccess,
  });

  const receivedQuery = useQuery({
    queryKey: ['requests', 'received'],
    queryFn: () => apiFetch<{ requests: ReceivedContactRequest[] }>('/requests/received'),
    enabled: hasDonorAccess,
    refetchInterval: 8000,
  });

  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [locality, setLocality] = useState('Kondapur');
  const [city, setCity] = useState('Hyderabad');
  const [stateName, setStateName] = useState('Telangana');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>(undefined);
  const [lastDonationDate, setLastDonationDate] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [sex, setSex] = useState<'M' | 'F' | ''>('');
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [qrPass, setQrPass] = useState<{
    token: string;
    shortCode: string;
    expiresAt: string;
    dataUrl: string;
  } | null>(null);
  const [passError, setPassError] = useState<string | null>(null);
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

  const respondMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'APPROVE' | 'REJECT' | 'REVOKE' }) =>
      apiFetch(`/requests/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
      void queryClient.invalidateQueries({ queryKey: ['search'] });
    },
  });

  const createQrPass = async (contactRequestId?: string) => {
    setPassError(null);
    try {
      const res = await apiFetch<{ token: string; shortCode: string; expiresAt: string }>(
        '/donor/pass',
        { method: 'POST', body: JSON.stringify(contactRequestId ? { contactRequestId } : {}) },
      );
      const dataUrl = await QRCode.toDataURL(res.token, { width: 220, margin: 2 });
      setQrPass({ ...res, dataUrl });
      if (contactRequestId) {
        document.getElementById('qr-pass')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } catch (err) {
      setPassError(translateApiError(err, t, 'errors.createPass'));
    }
  };

  if (!user) {
    return (
      <div className="hh-card" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
        <h1 style={{ marginTop: 0 }}>{t('donor.title')}</h1>
        <p className="hh-muted">
          {t('donor.signInGate')}
        </p>
        <Link to="/login" state={{ from: '/donor', role: 'DONOR' }} className="hh-btn hh-btn-primary">
          {t('donor.signInBtn')}
        </Link>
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
  const eligibility = profile?.eligibility ?? historyQuery.data?.eligibility;
  const history = historyQuery.data;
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

      <div className="hh-stats-grid">
        <div className="hh-card-tinted">
          <div className="hh-row" style={{ marginBottom: 4 }}>
            <Award size={18} color="var(--hh-primary)" />
            <span className="hh-muted" style={{ fontSize: '0.86rem' }}>
              {t('donor.totalDonations')}
            </span>
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 700 }}>{history?.donationCount ?? 0}</div>
        </div>

        <div className="hh-card-tinted">
          <div className="hh-row" style={{ marginBottom: 4 }}>
            <Heart size={18} color="var(--hh-primary)" />
            <span className="hh-muted" style={{ fontSize: '0.86rem' }}>
              {t('donor.livesImpacted')}
            </span>
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 700 }}>{history?.livesImpacted ?? 0}</div>
        </div>

        <div className="hh-card-tinted">
          <div className="hh-row" style={{ marginBottom: 4 }}>
            <Star size={18} color="#B45309" />
            <span className="hh-muted" style={{ fontSize: '0.86rem' }}>
              {t('donor.starsEarned')}
            </span>
          </div>
          <div className="hh-row" style={{ alignItems: 'baseline' }}>
            <span style={{ fontSize: '1.8rem', fontWeight: 700 }}>{history?.starsCount ?? 0}</span>
            <span className="hh-badge hh-badge-warning">
              {translateTier(history?.tier ?? 'NEW_DONOR', t)}
            </span>
          </div>
        </div>
      </div>

      {profile && (
        <DonorAlerts
          onShowPass={(id) => void createQrPass(id)}
          onChat={(id, title) => setActiveChat({ id, title })}
        />
      )}

      <div className="hh-grid-2" style={{ alignItems: 'start' }}>
        <section className="hh-card hh-stack">
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('donor.pendingRequestsTitle')}</h2>
          {(receivedQuery.data?.requests?.length ?? 0) === 0 ? (
            <p className="hh-muted" style={{ margin: 0 }}>
              {t('donor.noIncomingRequests')}
            </p>
          ) : (
            receivedQuery.data!.requests.map((r) => (
              <div key={r.id} className="hh-card-tinted hh-stack" style={{ gap: 8 }}>
                <div className="hh-between">
                  <div className="hh-row">
                    <span className="hh-blood-pill">{r.bloodGroup}</span>
                    <div>
                      <strong>{r.seekerName}</strong>
                      <div className="hh-muted" style={{ fontSize: '0.84rem' }}>
                        {r.hospitalName} · {t('common.unitCount', { count: r.unitsNeeded })} ·{' '}
                        {translateUrgency(r.urgency, undefined, t)}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`hh-badge ${
                      r.status === 'APPROVED' || r.status === 'COMPLETED'
                        ? 'hh-badge-success'
                        : r.status === 'PENDING'
                          ? 'hh-badge-warning'
                          : 'hh-badge-neutral'
                    }`}
                  >
                    {translateStatus(r.status, t)}
                  </span>
                </div>

                {r.notes && <div style={{ fontSize: '0.88rem' }}>{r.notes}</div>}
                <div className="hh-muted" style={{ fontSize: '0.84rem' }}>
                  {t('donor.seekerContactPrefix')} <strong>{r.seekerPhone}</strong>
                </div>

                <div className="hh-row" style={{ flexWrap: 'wrap' }}>
                  {r.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        className="hh-btn hh-btn-sm hh-btn-success"
                        onClick={() => respondMutation.mutate({ id: r.id, action: 'APPROVE' })}
                      >
                        <CheckCircle2 size={14} /> {t('donor.approve')}
                      </button>
                      <button
                        type="button"
                        className="hh-btn hh-btn-sm hh-btn-danger-outline"
                        onClick={() => respondMutation.mutate({ id: r.id, action: 'REJECT' })}
                      >
                        <XCircle size={14} /> {t('donor.decline')}
                      </button>
                    </>
                  )}
                  {r.status === 'APPROVED' && (
                    <>
                      <button
                        type="button"
                        className="hh-btn hh-btn-sm hh-btn-primary"
                        onClick={() =>
                          setActiveChat({ id: r.id, title: `${r.seekerName} · ${r.hospitalName}` })
                        }
                      >
                        <MessageCircle size={14} /> {t('donor.chatBtn')}
                      </button>
                      <button
                        type="button"
                        className="hh-btn hh-btn-sm hh-btn-danger-outline"
                        onClick={() => respondMutation.mutate({ id: r.id, action: 'REVOKE' })}
                      >
                        {t('donor.revoke')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </section>

        <section className="hh-card hh-stack" id="qr-pass">
          <div className="hh-between">
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('donor.qrPassTitle')}</h2>
            <button
              type="button"
              className="hh-btn hh-btn-sm hh-btn-primary"
              onClick={() => void createQrPass()}
            >
              <QrCode size={15} /> {t('donor.generatePass')}
            </button>
          </div>
          <p className="hh-muted" style={{ margin: 0, fontSize: '0.88rem' }}>
            {t('donor.qrDescription')}
          </p>

          {passError && <div className="hh-alert hh-alert-danger">{passError}</div>}

          {qrPass && (
            <div className="hh-card-tinted hh-stack" style={{ alignItems: 'center', textAlign: 'center' }}>
              <img
                src={qrPass.dataUrl}
                alt={t('donor.qrAlt')}
                style={{ width: 'min(180px, 100%)', height: 'auto', aspectRatio: '1 / 1', borderRadius: 10, background: '#fff', padding: 6 }}
              />
              <div>
                <div className="hh-muted" style={{ fontSize: '0.82rem' }}>
                  {t('donor.staffCodeLabel')}
                </div>
                <strong style={{ fontSize: '1.5rem', letterSpacing: 4 }}>{qrPass.shortCode}</strong>
              </div>
              <div className="hh-muted" style={{ fontSize: '0.78rem' }}>
                {t('donor.tokenLabel')} <code>{qrPass.token}</code> ·{' '}
                {t('donor.validUntil', { time: new Date(qrPass.expiresAt).toLocaleTimeString(locale) })}
              </div>
            </div>
          )}
        </section>
      </div>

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

      <section className="hh-card hh-stack">
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('donor.historyTitle')}</h2>
        {(history?.records?.length ?? 0) === 0 ? (
          <p className="hh-muted" style={{ margin: 0 }}>
            {t('donor.noHistory')}
          </p>
        ) : (
          <div className="hh-table-wrap">
            <table className="hh-table">
              <thead>
                <tr>
                  <th>{t('donor.colDate')}</th>
                  <th>{t('donor.colBloodGroup')}</th>
                  <th>{t('donor.colCentre')}</th>
                  <th>{t('donor.colStatus')}</th>
                  <th>{t('donor.colNotes')}</th>
                </tr>
              </thead>
              <tbody>
                {history!.records.map((rec) => (
                  <tr key={rec.id}>
                    <td>{rec.donatedAt}</td>
                    <td>
                      <strong>{rec.blood_group}</strong> ({translateComponent(rec.component, t)})
                    </td>
                    <td>{rec.organization_name ?? t('donor.selfCommunity')}</td>
                    <td>
                      <span className={`hh-badge ${rec.verified ? 'hh-badge-success' : 'hh-badge-neutral'}`}>
                        {rec.verified ? t('common.verified') : translateStatus('RECORDED', t)}
                      </span>
                    </td>
                    <td className="hh-muted">{rec.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ChatDrawer
        requestId={activeChat?.id ?? null}
        title={activeChat?.title ?? ''}
        onClose={() => setActiveChat(null)}
      />
    </div>
  );
}
