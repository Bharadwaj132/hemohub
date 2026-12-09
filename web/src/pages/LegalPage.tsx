import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const { t } = useTranslation();
  const items = t(kind === 'terms' ? 'legal.terms' : 'legal.privacy', { returnObjects: true }) as string[];
  return (
    <div className="hh-page-narrow hh-card hh-stack" style={{ gap: 12 }}>
      <h1 className="hh-page-title">
        {kind === 'terms' ? t('legal.termsTitle') : t('legal.privacyTitle')}
      </h1>
      <ul className="hh-legal">
        {Array.isArray(items) && items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <Link to={kind === 'terms' ? '/privacy' : '/terms'} className="hh-link-btn">
        {kind === 'terms' ? t('legal.readPrivacy') : t('legal.readTerms')}
      </Link>
    </div>
  );
}
