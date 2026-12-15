import { useQuery } from '@tanstack/react-query';
import {
  BadgeCheck,
  CalendarDays,
  Check,
  Copy,
  Lock,
  MapPin,
  MessageSquare,
  Navigation,
  Share2,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { BloodComponent, BloodGroup } from '../api/types';
import { UrgencyBadge } from '../components/DonorAlerts';
import { useAuth } from '../context/useAuth';
import { formatTimeAgo, getDateLocale, translateComponent } from '../i18n/format';
import {
  buildSmsShareUrl,
  buildWhatsappShareUrl,
  canUseNativeShare,
  copyRequestLink,
  mapsUrl,
  shareRequest,
} from '../utils/share';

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

/** Shareable page for people inside or outside Hemohub. Shows the need, never the patient or requester identity. */
export function PublicRequestPage() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);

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
  const shareText = t('publicRequest.shareBody', { group: r.bloodGroup, hospital: r.hospitalName });

  const handleCopy = async () => {
    const ok = await copyRequestLink(r.id);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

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

      <div className="hh-alert hh-alert-info" style={{ fontSize: '0.84rem' }}>
        <Lock size={15} style={{ flexShrink: 0 }} />
        <span>{t('publicRequest.privacyProtectedNote')}</span>
      </div>

      {open && (
        <div className="hh-stack" style={{ gap: 12 }}>
          <Link to={user?.hasDonorProfile ? '/donor' : '/register-donor'} className="hh-btn hh-btn-lg hh-btn-primary">
            {t('publicRequest.iCanDonate')}
          </Link>

          <a
            href={mapsUrl(r.hospitalName, r.areaLabel)}
            target="_blank"
            rel="noopener noreferrer"
            className="hh-btn hh-btn-secondary"
          >
            <Navigation size={16} /> {t('common.directions')}
          </a>

          <section className="hh-card hh-stack" style={{ gap: 10 }}>
            <div>
              <strong style={{ display: 'block', fontSize: '0.96rem' }}>{t('publicRequest.shareSectionTitle')}</strong>
              <span className="hh-muted" style={{ fontSize: '0.83rem' }}>
                {t('publicRequest.shareSectionHint')}
              </span>
            </div>

            <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <a
                href={buildWhatsappShareUrl(r.id, shareText)}
                target="_blank"
                rel="noopener noreferrer"
                className="hh-btn hh-btn-sm hh-btn-success"
              >
                <Share2 size={14} /> {t('publicRequest.shareWhatsapp')}
              </a>

              <a href={buildSmsShareUrl(r.id, shareText)} className="hh-btn hh-btn-sm hh-btn-secondary">
                <MessageSquare size={14} /> {t('publicRequest.shareSms')}
              </a>

              <button
                type="button"
                className="hh-btn hh-btn-sm hh-btn-secondary"
                onClick={() => void handleCopy()}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? t('publicRequest.linkCopied') : t('publicRequest.copyLinkBtn')}
              </button>

              {canUseNativeShare() && (
                <button
                  type="button"
                  className="hh-btn hh-btn-sm hh-btn-primary"
                  onClick={() => void shareRequest(r.id, shareText, t('publicRequest.shareTitle'))}
                >
                  <Share2 size={14} /> {t('publicRequest.shareNative')}
                </button>
              )}
            </div>
          </section>

          <p className="hh-muted" style={{ textAlign: 'center', fontSize: '0.82rem', margin: 0 }}>
            {t('publicRequest.neverPayNote')}
          </p>
        </div>
      )}
    </div>
  );
}
