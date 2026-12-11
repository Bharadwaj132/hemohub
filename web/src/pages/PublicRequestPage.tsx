import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, CalendarDays, MapPin, Navigation, Share2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { BloodComponent, BloodGroup } from '../api/types';
import { UrgencyBadge } from '../components/DonorAlerts';
import { useAuth } from '../context/useAuth';
import { formatTimeAgo, getDateLocale, translateComponent } from '../i18n/format';
import { mapsUrl, shareRequest } from '../utils/share';

interface PublicRequest {
  id: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsNeeded: number;
  unitsFulfilled: number;
  urgency: string;
  isSos: boolean;
  hospitalName: string;
  areaLabel: string;
  requiredDate: string | null;
  isVerified: boolean;
  status: string;
  createdAt: string;
}

/** Shareable page for people not on Hemohub yet. Shows the need, never the requester. */
export function PublicRequestPage() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ['public-request', id],
    queryFn: () => apiFetch<{ request: PublicRequest }>(`/blood-requests/${id}/public`),
  });

  if (q.isPending) return <div className="hh-card hh-page-narrow">{t('common.loading')}</div>;
  if (q.isError || !q.data) {
    return (
      <div className="hh-card hh-empty">
        <p>{t('publicRequest.unavailable')}</p>
        <Link to="/" className="hh-btn hh-btn-secondary">{t('common.goHome')}</Link>
      </div>
    );
  }
  const r = q.data.request;
  const left = Math.max(1, r.unitsNeeded - r.unitsFulfilled);
  const open = r.status === 'OPEN';
  const locale = getDateLocale(i18n.language);

  return (
    <div className="hh-page-narrow hh-stack" style={{ gap: 16 }}>
      <section className={`hh-tracker-hero ${r.isSos ? 'is-sos' : ''}`} style={{ textAlign: 'center' }}>
        <span className="hh-blood-drop hh-blood-drop-lg" style={{ margin: '0 auto' }}>{r.bloodGroup}</span>
        <h1 style={{ margin: '12px 0 4px', fontSize: '1.5rem' }}>
          {open
            ? t(left === 1 ? 'publicRequest.neededHeadline' : 'publicRequest.neededHeadlinePlural', {
                count: left,
                component: translateComponent(r.component, t),
              })
            : t('publicRequest.closedHeadline')}
        </h1>
        <div className="hh-meta" style={{ justifyContent: 'center' }}>
          <span><MapPin size={13} /> {r.hospitalName}{r.areaLabel ? `, ${r.areaLabel}` : ''}</span>
          {r.requiredDate && <span><CalendarDays size={13} /> {new Date(r.requiredDate).toLocaleDateString(locale)}</span>}
          <span>{formatTimeAgo(r.createdAt, t)}</span>
        </div>
        <div className="hh-row" style={{ justifyContent: 'center', gap: 8, marginTop: 10 }}>
          <UrgencyBadge urgency={r.urgency} isSos={r.isSos} />
          {r.isVerified && <span className="hh-badge hh-badge-success"><BadgeCheck size={13} /> {t('common.verified')}</span>}
        </div>
      </section>

      {open && (
        <div className="hh-stack" style={{ gap: 10 }}>
          <Link to={user?.hasDonorProfile ? '/' : '/register-donor'} className="hh-btn hh-btn-lg hh-btn-primary">
            {t('publicRequest.iCanDonate')}
          </Link>
          <div className="hh-row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <a href={mapsUrl(r.hospitalName, r.areaLabel)} target="_blank" rel="noopener noreferrer" className="hh-btn hh-btn-secondary" style={{ flex: '1 1 140px' }}>
              <Navigation size={16} /> {t('common.directions')}
            </a>
            <button
              type="button"
              className="hh-btn hh-btn-secondary"
              style={{ flex: '1 1 140px' }}
              onClick={() =>
                void shareRequest(
                  r.id,
                  t('publicRequest.shareBody', { group: r.bloodGroup, hospital: r.hospitalName }),
                  t('publicRequest.shareTitle'),
                )
              }
            >
              <Share2 size={16} /> {t('common.share')}
            </button>
          </div>
          <p className="hh-muted" style={{ textAlign: 'center', fontSize: '0.82rem', margin: 0 }}>
            {t('publicRequest.neverPayNote')}
          </p>
        </div>
      )}
    </div>
  );
}
