import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../api/client';
import type { SessionUser } from '../api/types';
import { useAuth } from '../context/useAuth';
import { getCurrentLanguage } from '../i18n';
import { translateApiError } from '../i18n/format';

/** +91 mobile number with inline OTP verification. Verifying signs the person in. */
export function OtpPhoneField({
  id,
  label,
  phone,
  onPhoneChange,
  fullName,
  roleChoice = 'BOTH',
}: {
  id: string;
  label: string;
  phone: string;
  onPhoneChange: (digits: string) => void;
  fullName?: string;
  roleChoice?: 'SEEKER' | 'DONOR' | 'BOTH';
}) {
  const { t } = useTranslation();
  const { user, setSession } = useAuth();
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<{ devOtp?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verified = Boolean(user && user.phone === `+91${phone}`);

  const send = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ devOtp?: string }>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: `+91${phone}` }),
      });
      setSent(res);
      setCode('');
    } catch (err) {
      setError(translateApiError(err, t, 'errors.sendOtp'));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ accessToken: string; user: SessionUser }>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          phone: `+91${phone}`,
          code,
          fullName: fullName || undefined,
          roleChoice,
          preferredLanguage: getCurrentLanguage(),
        }),
      });
      setSession(res.accessToken, res.user);
      setSent(null);
    } catch (err) {
      setError(translateApiError(err, t, 'errors.otpWrongCode'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hh-ufield">
      <label htmlFor={id}>
        {label} <span className="req">*</span>
      </label>
      <div className="hh-phone-row">
        <span className="hh-prefix">+91</span>
        <input
          id={id}
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={10}
          required
          value={phone}
          onChange={(e) => {
            onPhoneChange(e.target.value.replace(/\D/g, '').slice(0, 10));
            setSent(null);
          }}
        />
        {verified ? (
          <span className="hh-verified">
            <CheckCircle2 size={15} /> {t('common.verified')}
          </span>
        ) : (
          <button type="button" className="hh-link-btn" disabled={phone.length !== 10 || busy} onClick={() => void send()}>
            {sent ? t('otpField.resend') : t('otpField.sendOtp')}
          </button>
        )}
      </div>
      <small>{t('otpField.hint')}</small>

      {sent && !verified && (
        <div className="hh-otp-row">
          <input
            aria-label={t('otpField.otpAria')}
            inputMode="numeric"
            maxLength={6}
            placeholder={t('otpField.otpPlaceholder')}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <button
            type="button"
            className="hh-btn hh-btn-sm hh-btn-primary"
            disabled={code.length !== 6 || busy}
            onClick={() => void verify()}
          >
            {t('otpField.verify')}
          </button>
          {sent.devOtp && (
            <button type="button" className="hh-link-btn" onClick={() => setCode(sent.devOtp!)}>
              {t('otpField.demoOtpPrefix', { code: sent.devOtp })}
            </button>
          )}
        </div>
      )}
      {error && <small className="hh-field-error">{error}</small>}
    </div>
  );
}
