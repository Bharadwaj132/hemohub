import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { SessionUser } from '../api/types';
import { useAuth } from '../context/useAuth';
import { getCurrentLanguage } from '../i18n';
import { translateApiError } from '../i18n/format';
import { getDefaultDashboardForUser, isSuperAdminUser } from '../utils/roles';

export function SuperAdminLoginPage() {
  const { t } = useTranslation();
  const { user, loading, setSession, signOut } = useAuth();
  const navigate = useNavigate();

  const [phone, setPhone] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) {
    return (
      <div className="hh-card" style={{ maxWidth: 520, margin: '24px auto', textAlign: 'center' }}>
        <p className="hh-muted" style={{ margin: 0 }}>{t('common.loading')}</p>
      </div>
    );
  }

  if (user && isSuperAdminUser(user)) {
    return <Navigate to="/admin" replace />;
  }

  if (user && !isSuperAdminUser(user)) {
    return (
      <div className="hh-card hh-stack" style={{ maxWidth: 520, margin: '24px auto', textAlign: 'center' }}>
        <div className="hh-row" style={{ justifyContent: 'center' }}>
          <ShieldCheck size={24} color="var(--hh-primary)" />
          <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('superAdminAuth.title')}</h1>
        </div>
        <p className="hh-muted" style={{ margin: 0 }}>
          {t('admin.accessDenied')}
        </p>
        <div className="hh-row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to={getDefaultDashboardForUser(user)} className="hh-btn hh-btn-primary">
            {t('common.backToDashboard')}
          </Link>
          <button type="button" className="hh-btn hh-btn-secondary" onClick={signOut}>
            {t('superAdminAuth.signOutToSwitch')}
          </button>
        </div>
      </div>
    );
  }

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ phone: string; devOtp?: string }>('/auth/superadmin/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setPhone(res.phone);
      setDevOtp(res.devOtp ?? null);
      setCode('');
      setStep('otp');
    } catch (err) {
      setError(translateApiError(err, t, 'errors.notSuperAdmin'));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{
        accessToken: string;
        user: SessionUser;
      }>('/auth/superadmin/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          phone,
          code,
          preferredLanguage: getCurrentLanguage(),
        }),
      });
      if (!isSuperAdminUser(res.user)) {
        setError(t('errors.notSuperAdmin'));
        return;
      }
      setSession(res.accessToken, res.user);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(translateApiError(err, t, 'errors.verifyOtp'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hh-login-shell" style={{ maxWidth: 520, margin: '24px auto' }}>
      <div className="hh-card hh-stack" style={{ padding: 24, gap: 14 }}>
        <div className="hh-row">
          <ShieldCheck size={22} color="var(--hh-primary)" />
          <h1 style={{ margin: 0, fontSize: '1.45rem' }}>{t('superAdminAuth.title')}</h1>
        </div>
        <p className="hh-muted" style={{ margin: 0 }}>
          {t('superAdminAuth.subtitle')}
        </p>

        <div className="hh-role-flow-note is-admin">
          <Lock size={15} style={{ flexShrink: 0 }} />
          <span>{t('superAdminAuth.restrictedNotice')}</span>
        </div>

        {error && (
          <div className="hh-alert hh-alert-danger" role="alert">
            {error}
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handleRequestSubmit} className="hh-stack">
            <div>
              <label className="hh-label" htmlFor="superadmin-phone">
                {t('auth.phoneLabel')}
              </label>
              <input
                id="superadmin-phone"
                type="tel"
                className="hh-input"
                placeholder={t('superAdminAuth.phonePlaceholder')}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
            <p className="hh-muted" style={{ margin: 0, fontSize: '0.8rem' }}>
              {t('auth.adminRestrictedNotice')}
            </p>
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
              <label className="hh-label" htmlFor="superadmin-otp">
                {t('auth.codeLabel')} ({t('auth.sentTo', { phone })})
              </label>
              <input
                id="superadmin-otp"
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

            <div className="hh-row">
              <button type="submit" className="hh-btn hh-btn-primary" style={{ flex: 1 }} disabled={busy}>
                <KeyRound size={17} /> {busy ? t('common.verifying') : t('auth.verifyBtn')}
              </button>
              <button
                type="button"
                className="hh-btn hh-btn-secondary"
                onClick={() => {
                  setStep('phone');
                  setCode('');
                  setDevOtp(null);
                  setError(null);
                }}
              >
                {t('common.change')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
