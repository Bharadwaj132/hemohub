import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BadgeCheck, CalendarDays, Lock, MapPin, Navigation, Phone, Share2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { FeedItem } from '../api/types';
import { formatTimeAgo, getDateLocale, translateApiError, translateComponent } from '../i18n/format';
import { mapsUrl, shareRequest } from '../utils/share';
import { UrgencyBadge } from './DonorAlerts';

export function FeedCard({ item, signedIn, isDonor }: { item: FeedItem; signedIn: boolean; isDonor: boolean }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [choosing, setChoosing] = useState(false);
  const [confirmingShare, setConfirmingShare] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const respond = useMutation({
    mutationFn: ({ action, contactShareConsent }: { action: 'SHARE' | 'PRIVATE'; contactShareConsent?: boolean }) =>
      apiFetch(`/blood-requests/${item.id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action, ...(contactShareConsent ? { contactShareConsent } : {}) }),
      }),
    onSuccess: () => {
      setChoosing(false);
      setConfirmingShare(false);
      setConsentChecked(false);
      void queryClient.invalidateQueries({ queryKey: ['feed'] });
      void queryClient.invalidateQueries({ queryKey: ['donor'] });
    },
  });
  const isEmergency = item.urgency === 'CRITICAL' || item.isSos;
  const left = Math.max(1, item.unitsNeeded - item.unitsFulfilled);
  const accepted = item.myStatus === 'ACCEPTED_SHARE' || item.myStatus === 'ACCEPTED_PRIVATE';
  const compLabel = translateComponent(item.component, t);
  const shareText = t('feedCard.shareText', {
    group: item.bloodGroup,
    component: compLabel,
    hospital: item.hospitalName,
  });

  return (
    <div className={`hh-request-card ${item.isSos ? 'is-sos' : ''}`}>
      <div className="hh-row" style={{ alignItems: 'flex-start', gap: 14 }}>
        <span className="hh-blood-drop">{item.bloodGroup}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="hh-between" style={{ gap: 6 }}>
            <strong>
              {t('common.unitCount', { count: left })} ({compLabel})
            </strong>
            <UrgencyBadge urgency={item.urgency} isSos={item.isSos} />
          </div>
          <div className="hh-meta">
            <span><MapPin size={13} /> {item.hospitalName} · {t('common.kmValue', { km: item.distanceKm })}</span>
            {item.requiredDate && (
              <span>
                <CalendarDays size={13} />{' '}
                {new Date(item.requiredDate).toLocaleDateString(getDateLocale(i18n.language), {
                  day: 'numeric',
                  month: 'short',
                })}
              </span>
            )}
            <span>{formatTimeAgo(item.createdAt, t)}</span>
            {item.isVerified && <span style={{ color: 'var(--hh-success)' }}><BadgeCheck size={13} /> {t('common.verified')}</span>}
          </div>
        </div>
      </div>

      <div className="hh-between" style={{ gap: 8 }}>
        <div className="hh-row" style={{ gap: 6 }}>
          <a
            className="hh-round-btn"
            href={mapsUrl(item.hospitalName, item.areaLabel)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('common.directions')}
          >
            <Navigation size={15} />
          </a>
          <button
            type="button"
            className="hh-round-btn"
            aria-label={t('common.share')}
            onClick={() => void shareRequest(item.id, shareText, t('publicRequest.shareTitle'))}
          >
            <Share2 size={15} />
          </button>
        </div>

        {item.isMine ? (
          <Link to={`/requests/${item.id}`} className="hh-btn hh-btn-sm hh-btn-secondary">
            {t('common.track')} <ArrowRight size={14} />
          </Link>
        ) : accepted ? (
          <span className="hh-status-ok">{t('tracker.statAccepted')}</span>
        ) : item.canHelp === false ? (
          <span className="hh-muted" style={{ fontSize: '0.78rem' }}>{t('feedCard.notYourGroup')}</span>
        ) : choosing ? (
          isEmergency ? (
            confirmingShare ? (
              <div className="hh-stack" style={{ gap: 8, width: '100%' }}>
                <label className="hh-row" style={{ alignItems: 'flex-start', cursor: 'pointer', fontSize: '0.82rem' }}>
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                  />
                  <span>{t('donorAlerts.explicitConsentCheckbox')}</span>
                </label>
                <div className="hh-row" style={{ flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="hh-btn hh-btn-sm hh-btn-primary"
                    disabled={!consentChecked || respond.isPending}
                    onClick={() => respond.mutate({ action: 'SHARE', contactShareConsent: true })}
                  >
                    <Phone size={14} /> {t('donorAlerts.confirmShareBtn')}
                  </button>
                  <button
                    type="button"
                    className="hh-btn hh-btn-sm hh-btn-secondary"
                    disabled={respond.isPending}
                    onClick={() => {
                      setConfirmingShare(false);
                      setConsentChecked(false);
                    }}
                  >
                    {t('common.back')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="hh-row" style={{ flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="hh-btn hh-btn-sm hh-btn-primary"
                  disabled={respond.isPending}
                  onClick={() => {
                    setConfirmingShare(true);
                    setConsentChecked(false);
                  }}
                >
                  <Phone size={14} /> {t('feedCard.shareNumber')}
                </button>
                <button
                  type="button"
                  className="hh-btn hh-btn-sm hh-btn-secondary"
                  disabled={respond.isPending}
                  onClick={() => respond.mutate({ action: 'PRIVATE' })}
                >
                  <Lock size={14} /> {t('feedCard.chatOnly')}
                </button>
              </div>
            )
          ) : (
            <div className="hh-row" style={{ flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}>
              <span className="hh-muted" style={{ fontSize: '0.78rem' }}>{t('feedCard.nonEmergencyPrivateOnly')}</span>
              <button
                type="button"
                className="hh-btn hh-btn-sm hh-btn-primary"
                disabled={respond.isPending}
                onClick={() => respond.mutate({ action: 'PRIVATE' })}
              >
                <Lock size={14} /> {t('feedCard.chatOnly')}
              </button>
            </div>
          )
        ) : (
          <button
            type="button"
            className="hh-btn hh-btn-sm hh-btn-accept"
            onClick={() => {
              if (!signedIn) navigate('/login', { state: { from: '/' } });
              else if (!isDonor) navigate('/register-donor');
              else setChoosing(true);
            }}
          >
            {t('feedCard.accept')}
          </button>
        )}
      </div>
      {respond.isError && (
        <span style={{ color: 'var(--hh-danger)', fontSize: '0.8rem' }}>
          {translateApiError(respond.error, t, 'errors.respondGeneric')}
        </span>
      )}
    </div>
  );
}
