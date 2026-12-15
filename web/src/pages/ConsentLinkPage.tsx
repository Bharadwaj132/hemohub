import { Lock, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function ConsentLinkPage() {
  const { t } = useTranslation();

  return (
    <div className="hh-card hh-stack hh-consent-card">
      <div className="hh-row">
        <ShieldCheck size={24} color="var(--hh-primary)" />
        <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('consentLink.retiredTitle')}</h1>
      </div>

      <div className="hh-alert hh-alert-info">
        <Lock size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>{t('consentLink.retiredDesc')}</span>
      </div>

      <div className="hh-row" style={{ flexWrap: 'wrap' }}>
        <Link to="/donor" className="hh-btn hh-btn-primary">
          {t('consentLink.openDonorHub')}
        </Link>
        <Link to="/" className="hh-btn hh-btn-secondary">
          {t('common.goHome')}
        </Link>
      </div>
    </div>
  );
}
