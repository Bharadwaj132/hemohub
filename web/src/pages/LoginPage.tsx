import {
  Building2,
  HeartHandshake,
  KeyRound,
  Lock,
  Search,
  Shield,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { SessionUser } from '../api/types';
import { useAuth } from '../context/useAuth';
import { getCurrentLanguage } from '../i18n';
import { translateApiError } from '../i18n/format';
import {
  canAccessRoute,
  getDashboardPathForRole,
  inferLoginRoleFromPath,
  isDonorUser,
  sanitizeReturnPath,
  type StandardLoginRole,
} from '../utils/roles';

const ROLE_FLOWS: Array<{
  role: StandardLoginRole;
  icon: typeof Search;
  restricted: boolean;
}> = [
  { role: 'SEEKER', icon: Search, restricted: false },
  { role: 'DONOR', icon: HeartHandshake, restricted: false },
  { role: 'ORG_ADMIN', icon: Building2, restricted: true },
];

const DEMO_PERSONAS: Array<{
  key: 'multiOrgAdmin' | 'seeker' | 'eligibleDonor' | 'cooldownDonor';
  phone: string;
  loginRole: StandardLoginRole;
}> = [
  { key: 'multiOrgAdmin', phone: '9000000002', loginRole: 'ORG_ADMIN' },
  { key: 'seeker', phone: '9000000004', loginRole: 'SEEKER' },
  { key: 'eligibleDonor', phone: '9000000101', loginRole: 'DONOR' },
  { key: 'cooldownDonor', phone: '9000000102', loginRole: 'DONOR' },
];

function normalizeStandardRole(role: unknown, requestedFrom?: string): StandardLoginRole {
  if (role === 'SEEKER' || role === 'DONOR' || role === 'ORG_ADMIN') {
    return role;
  }
  return inferLoginRoleFromPath(requestedFrom);
}

export function LoginPage() {
  const { t } = useTranslation();
  const { user, setSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [urlParams] = useSearchParams();
  const routeState =
    (location.state as { from?: string; role?: StandardLoginRole | string; phone?: string } | null) ??
    null;
  const requestedFrom = routeState?.from ?? sanitizeReturnPath(urlParams.get('from')) ?? undefined;

  const [selectedRole, setSelectedRole] = useState<StandardLoginRole>(() =>
    normalizeStandardRole(routeState?.role, requestedFrom),
  );
  const [phone, setPhone] = useState(() => (routeState?.phone ?? '').replace(/\D/g, '').slice(-10));
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [alsoDualRole, setAlsoDualRole] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isAdminRole = selectedRole === 'ORG_ADMIN';

  const handleRoleSelect = (role: StandardLoginRole) => {
    setSelectedRole(role);
    setStep('phone');
    setCode('');
    setDevOtp(null);
    setAlsoDualRole(false);
    setError(null);
  };

  const requestOtp = async (targetPhone: string, roleOverride?: StandardLoginRole) => {
    const activeRole = roleOverride ?? selectedRole;
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ phone: string; devOtp?: string }>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: targetPhone, loginRole: activeRole }),
      });
      setPhone(res.phone);
      setDevOtp(res.devOtp ?? null);
      setCode('');
      setStep('otp');
    } catch (err) {
      setError(translateApiError(err, t, 'errors.sendOtp'));
    } finally {
      setBusy(false);
    }
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void requestOtp(phone);
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const roleChoice =
        !isAdminRole && alsoDualRole
          ? 'BOTH'
          : !isAdminRole
            ? (selectedRole as 'SEEKER' | 'DONOR')
            : undefined;

      const res = await apiFetch<{
        accessToken: string;
        isNew: boolean;
        user: SessionUser;
      }>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          phone,
          code,
          loginRole: selectedRole,
          ...(isAdminRole
            ? {}
            : {
                fullName: fullName.trim() || undefined,
                roleChoice,
              }),
          preferredLanguage: getCurrentLanguage(),
        }),
      });
      setSession(res.accessToken, res.user);
      if (requestedFrom && requestedFrom.includes('donate=1') && !res.user.hasDonorProfile) {
        navigate(`/register-donor?returnTo=${encodeURIComponent(requestedFrom)}`);
      } else if (requestedFrom && canAccessRoute(requestedFrom, res.user)) {
        navigate(requestedFrom);
      } else {
        navigate(getDashboardPathForRole(selectedRole));
      }
    } catch (err) {
      setError(translateApiError(err, t, 'errors.verifyOtp'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hh-grid-2 hh-login-shell">
      <div className="hh-card hh-stack" style={{ padding: 24, gap: 14 }}>
        <div className="hh-row">
          <Smartphone size={22} color="var(--hh-primary)" />
          <h1 style={{ margin: 0, fontSize: '1.45rem' }}>{t('auth.title')}</h1>
        </div>
        <p className="hh-muted" style={{ margin: 0 }}>
          {t('auth.subtitle')}
        </p>

        <div>
          <span className="hh-label">{t('auth.selectRoleLabel')}</span>
          <div className="hh-role-grid" role="radiogroup" aria-label={t('auth.selectRoleLabel')}>
            {ROLE_FLOWS.map(({ role, icon: Icon }) => {
              const selected = selectedRole === role;
              return (
                <button
                  key={role}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`hh-role-tab ${selected ? 'selected' : ''}`}
                  onClick={() => handleRoleSelect(role)}
                >
                  <span className="hh-role-tab-icon">
                    <Icon size={17} />
                  </span>
                  <span>
                    <span className="hh-role-tab-title">{t(`auth.roles.${role}.title`)}</span>
                    <span className="hh-role-tab-desc">{t(`auth.roles.${role}.desc`)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className={`hh-role-flow-note ${isAdminRole ? 'is-admin' : ''}`}>
          {isAdminRole && <Lock size={15} style={{ flexShrink: 0 }} />}
          <span>{t(`auth.roles.${selectedRole}.flowNote`)}</span>
        </div>

        {error && (
          <div className="hh-alert hh-alert-danger" role="alert">
            {error}
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handleRequestSubmit} className="hh-stack">
            <div>
              <label className="hh-label" htmlFor="login-phone">
                {t('auth.phoneLabel')}
              </label>
              <input
                id="login-phone"
                type="tel"
                className="hh-input"
                placeholder={t(`auth.roles.${selectedRole}.phonePlaceholder`)}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
            {isAdminRole && (
              <p className="hh-muted" style={{ margin: 0, fontSize: '0.8rem' }}>
                {t('auth.adminRestrictedNotice')}
              </p>
            )}
            <button type="submit" className="hh-btn hh-btn-primary" disabled={busy}>
              {busy ? t('common.sending') : t('auth.sendOtp')}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifySubmit} className="hh-stack">
            {devOtp && (
              <div className="hh-alert hh-alert-success hh-between" role="status">
                <div>
                  <strong>{t('auth.demoOtpLabel')}:</strong>{' '}
                  <span style={{ fontSize: '1.15rem', letterSpacing: 2, fontWeight: 700 }}>
                    {devOtp}
                  </span>
                </div>
                <button
                  type="button"
                  className="hh-btn hh-btn-sm hh-btn-success"
                  onClick={() => setCode(devOtp)}
                >
                  {t('auth.useOtp')}
                </button>
              </div>
            )}

            <div>
              <label className="hh-label" htmlFor="login-otp">
                {t('auth.codeLabel')} ({t('auth.sentTo', { phone })})
              </label>
              <input
                id="login-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="hh-input"
                placeholder={t('auth.codePlaceholder')}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
            </div>

            {!isAdminRole && !isDonorUser(user) && (
              <>
                <div>
                  <label className="hh-label" htmlFor="login-name">
                    {t('auth.nameLabel')}
                  </label>
                  <input
                    id="login-name"
                    type="text"
                    className="hh-input"
                    placeholder={t('auth.namePlaceholder')}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>

                <label className="hh-row" style={{ cursor: 'pointer', fontSize: '0.86rem' }}>
                  <input
                    type="checkbox"
                    checked={alsoDualRole}
                    onChange={(e) => setAlsoDualRole(e.target.checked)}
                    style={{ accentColor: 'var(--hh-primary)', width: 16, height: 16 }}
                  />
                  <span>
                    {selectedRole === 'DONOR' ? t('auth.alsoEnableSeeker') : t('auth.alsoEnableDonor')}
                  </span>
                </label>
              </>
            )}

            <div className="hh-row">
              <button type="submit" className="hh-btn hh-btn-primary" style={{ flex: 1 }} disabled={busy}>
                <KeyRound size={17} /> {busy ? t('common.verifying') : t('auth.verifyBtn')}
              </button>
              <button
                type="button"
                className="hh-btn hh-btn-secondary"
                onClick={() => setStep('phone')}
              >
                {t('common.change')}
              </button>
            </div>
          </form>
        )}

        {!isAdminRole && !isDonorUser(user) && (
          <div
            style={{
              borderTop: '1px solid #f0f0f2',
              paddingTop: 14,
              marginTop: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <span className="hh-muted" style={{ fontSize: '0.85rem' }}>
              {t('donor.notRegistered')}
            </span>
            <Link to="/register-donor" className="hh-btn hh-btn-sm hh-btn-secondary">
              <HeartHandshake size={15} /> {t('donor.registerBtn')}
            </Link>
          </div>
        )}
      </div>

      <div className="hh-card-tinted" style={{ padding: 24 }}>
        <div className="hh-row" style={{ marginBottom: 10 }}>
          <Sparkles size={20} color="var(--hh-primary)" />
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('auth.quickDemoTitle')}</h2>
        </div>
        <p className="hh-muted" style={{ marginTop: 0, fontSize: '0.9rem' }}>
          {t('auth.quickDemoSubtitle')}
        </p>

        <div className="hh-stack">
          {DEMO_PERSONAS.map((p) => (
            <button
              key={p.phone}
              type="button"
              className="hh-card"
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                padding: '12px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
              onClick={() => {
                setSelectedRole(p.loginRole);
                setAlsoDualRole(false);
                setPhone(p.phone);
                void requestOtp(p.phone, p.loginRole);
              }}
            >
              <div>
                <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700 }}>{t(`auth.personas.${p.key}.label`)}</span>
                  <span className="hh-badge hh-badge-neutral">{t(`auth.roles.${p.loginRole}.title`)}</span>
                </div>
                <div className="hh-muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>
                  +91 {p.phone} · {t(`auth.personas.${p.key}.hint`)}
                </div>
              </div>
              <Shield size={17} color="var(--hh-primary)" style={{ flexShrink: 0 }} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
