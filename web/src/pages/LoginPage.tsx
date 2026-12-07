import { KeyRound, Shield, Smartphone, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';
import type { SessionUser } from '../api/types';
import { useAuth } from '../context/useAuth';

const DEMO_PERSONAS = [
  { label: 'Super Admin', phone: '9000000001', hint: 'Creates orgs & assigns admins' },
  { label: 'Multi-Org Admin', phone: '9000000002', hint: 'Manages KIMS Kondapur + Apollo' },
  { label: 'Seeker', phone: '9000000004', hint: 'Searches blood & requests contact' },
  { label: 'Eligible Donor (O+)', phone: '9000000101', hint: 'Kondapur · has pending request' },
  { label: 'Cooldown Donor', phone: '9000000102', hint: 'Donated 15d ago (excluded)' },
];

export function LoginPage() {
  const { t } = useTranslation();
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/search';

  const [phone, setPhone] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [roleChoice, setRoleChoice] = useState<'SEEKER' | 'DONOR' | 'BOTH'>('BOTH');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const requestOtp = async (targetPhone: string) => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ phone: string; devOtp?: string }>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: targetPhone }),
      });
      setPhone(res.phone);
      setDevOtp(res.devOtp ?? null);
      setCode('');
      setStep('otp');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send OTP.');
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
      const res = await apiFetch<{
        accessToken: string;
        isNew: boolean;
        user: SessionUser;
      }>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          phone,
          code,
          fullName: fullName.trim() || undefined,
          roleChoice,
        }),
      });
      setSession(res.accessToken, res.user);
      if (res.user.roles.includes('SUPER_ADMIN') && redirectTo === '/search') {
        navigate('/admin');
      } else if (res.user.roles.includes('ORG_ADMIN') && redirectTo === '/search') {
        navigate('/org');
      } else if (res.isNew && roleChoice === 'DONOR') {
        navigate('/donor');
      } else {
        navigate(redirectTo);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'OTP verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hh-grid-2" style={{ alignItems: 'start', maxWidth: 960, margin: '0 auto' }}>
      <div className="hh-card" style={{ padding: 24 }}>
        <div className="hh-row" style={{ marginBottom: 10 }}>
          <Smartphone size={22} color="var(--hh-primary)" />
          <h1 style={{ margin: 0, fontSize: '1.45rem' }}>{t('auth.title')}</h1>
        </div>
        <p className="hh-muted" style={{ marginTop: 0 }}>
          {t('auth.subtitle')}
        </p>

        {error && (
          <div className="hh-alert hh-alert-danger" role="alert" style={{ marginBottom: 14 }}>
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
                placeholder="e.g. 9000000004 or +919000000004"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="hh-btn hh-btn-primary" disabled={busy}>
              {busy ? 'Sending…' : t('auth.sendOtp')}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifySubmit} className="hh-stack">
            {devOtp && (
              <div className="hh-alert hh-alert-success hh-between" role="status">
                <div>
                  <strong>{t('auth.demoOtpLabel')}:</strong>{' '}
                  <span style={{ fontSize: '1.15rem', letterSpacing: 2, fontWeight: 800 }}>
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
                {t('auth.codeLabel')} (sent to {phone})
              </label>
              <input
                id="login-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="hh-input"
                placeholder="6-digit OTP"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="hh-label" htmlFor="login-name">
                {t('auth.nameLabel')}
              </label>
              <input
                id="login-name"
                type="text"
                className="hh-input"
                placeholder="Optional for existing users"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div>
              <span className="hh-label">{t('auth.roleLabel')}</span>
              <div className="hh-chips">
                {[
                  { id: 'BOTH', label: t('auth.roleBoth') },
                  { id: 'SEEKER', label: t('auth.roleSeeker') },
                  { id: 'DONOR', label: t('auth.roleDonor') },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`hh-chip ${roleChoice === opt.id ? 'selected' : ''}`}
                    onClick={() => setRoleChoice(opt.id as 'SEEKER' | 'DONOR' | 'BOTH')}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="hh-row">
              <button type="submit" className="hh-btn hh-btn-primary" style={{ flex: 1 }} disabled={busy}>
                <KeyRound size={17} /> {busy ? 'Verifying…' : t('auth.verifyBtn')}
              </button>
              <button
                type="button"
                className="hh-btn hh-btn-secondary"
                onClick={() => setStep('phone')}
              >
                Change
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="hh-card-tinted" style={{ padding: 24 }}>
        <div className="hh-row" style={{ marginBottom: 10 }}>
          <Sparkles size={20} color="var(--hh-primary)" />
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('auth.quickDemoTitle')}</h2>
        </div>
        <p className="hh-muted" style={{ marginTop: 0, fontSize: '0.9rem' }}>
          Select any pre-seeded persona below to generate an instant on-screen OTP:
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
                setPhone(p.phone);
                void requestOtp(p.phone);
              }}
            >
              <div>
                <div style={{ fontWeight: 700 }}>{p.label}</div>
                <div className="hh-muted" style={{ fontSize: '0.82rem' }}>
                  +91 {p.phone} · {p.hint}
                </div>
              </div>
              <Shield size={17} color="var(--hh-primary)" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
