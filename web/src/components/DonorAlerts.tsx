import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Building2, Lock, MapPin, MessageCircle, Phone, QrCode, Undo2, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../api/client';
import type { DonorAlert } from '../api/types';
import { formatTimeAgo, translateApiError, translateComponent, translateUrgency } from '../i18n/format';
import { ReportBlock } from './ReportBlock';

type Action = 'SHARE' | 'PRIVATE' | 'DECLINE' | 'WITHDRAW';

export function UrgencyBadge({ urgency, isSos }: { urgency: string; isSos?: boolean }) {
  const { t } = useTranslation();
  const label = translateUrgency(urgency, isSos, t);
  if (isSos) return <span className="hh-badge hh-badge-sos">{label}</span>;
  if (urgency === 'CRITICAL') return <span className="hh-badge hh-badge-danger">{label}</span>;
  if (urgency === 'URGENT') return <span className="hh-badge hh-badge-warning">{label}</span>;
  return <span className="hh-badge hh-badge-neutral">{label}</span>;
}

/** Donor's incoming request alerts: share number, keep private (chat), or can't donate. */
export function DonorAlerts({
  onShowPass,
  onChat,
}: {
  onShowPass: (contactRequestId: string) => void;
  onChat: (contactRequestId: string, title: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [consentTargetId, setConsentTargetId] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);

  const alertsQuery = useQuery({
    queryKey: ['donor', 'alerts'],
    queryFn: () => apiFetch<{ alerts: DonorAlert[] }>('/donor/alerts'),
    refetchInterval: 8000,
  });

  const respond = useMutation({
    mutationFn: ({ id, action, contactShareConsent }: { id: string; action: Action; contactShareConsent?: boolean }) =>
      apiFetch(`/blood-requests/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action, ...(contactShareConsent ? { contactShareConsent } : {}) }),
      }),
    onSuccess: () => {
      setError(null);
      setConsentTargetId(null);
      setConsentChecked(false);
      void queryClient.invalidateQueries({ queryKey: ['donor'] });
      void queryClient.invalidateQueries({ queryKey: ['feed'] });
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
    },
    onError: (err) => setError(translateApiError(err, t, 'errors.respondAnswer')),
  });

  const alerts = alertsQuery.data?.alerts ?? [];
  const open = alerts.filter((a) => a.request.status === 'OPEN' && a.responseStatus !== 'DECLINED' && a.responseStatus !== 'WITHDRAWN');

  return (
    <section className="hh-card hh-stack">
      <div className="hh-between">
        <div className="hh-row">
          <span className="hh-icon-tile" style={{ width: 38, height: 38 }}>
            <BellRing size={18} />
          </span>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('donorAlerts.title')}</h2>
            <span className="hh-muted" style={{ fontSize: '0.82rem' }}>
              {t('donorAlerts.subtitle')}
            </span>
          </div>
        </div>
        {open.length > 0 && <span className="hh-badge hh-badge-danger">{t('donorAlerts.activeCount', { count: open.length })}</span>}
      </div>

      {error && <div className="hh-alert hh-alert-danger">{error}</div>}

      {open.length === 0 ? (
        <p className="hh-muted" style={{ margin: 0 }}>
          {t('donorAlerts.empty')}
        </p>
      ) : (
        open.map((a) => {
          const r = a.request;
          const isEmergency = r.urgency === 'CRITICAL' || r.isSos || Boolean(r.isEmergency);
          const accepted = a.responseStatus === 'ACCEPTED_SHARE' || a.responseStatus === 'ACCEPTED_PRIVATE';
          const shared = a.responseStatus === 'ACCEPTED_SHARE' && isEmergency;
          const remaining = Math.max(1, r.unitsNeeded - r.unitsFulfilled);
          const askingConsent = consentTargetId === r.id;
          return (
            <div key={a.responseId} className={`hh-request-card ${r.isSos ? 'is-sos' : ''}`}>
              <div className="hh-row" style={{ alignItems: 'flex-start', gap: 14 }}>
                <span className="hh-blood-drop">{r.bloodGroup}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="hh-between" style={{ gap: 6 }}>
                    <strong>
                      {t('common.unitCount', { count: remaining })} · {translateComponent(r.component, t)}
                    </strong>
                    <UrgencyBadge urgency={r.urgency} isSos={r.isSos} />
                  </div>
                  <div className="hh-meta">
                    <span><Building2 size={13} /> {r.hospitalName}</span>
                    <span><MapPin size={13} /> {t('common.kmValue', { km: a.distanceKm })}</span>
                    <span>{formatTimeAgo(a.alertedAt, t)}</span>
                  </div>
                  {r.notes && <p style={{ margin: '6px 0 0', fontSize: '0.86rem' }}>{r.notes}</p>}
                </div>
              </div>

              {accepted ? (
                <div className="hh-stack" style={{ gap: 8 }}>
                  <div className="hh-alert hh-alert-success" style={{ padding: '8px 12px' }}>
                    {shared ? <Phone size={15} /> : <Lock size={15} />}
                    <span>
                      {shared
                        ? t('donorAlerts.acceptedShare')
                        : t('donorAlerts.acceptedPrivate')}
                    </span>
                  </div>
                  <div className="hh-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                    {a.contactRequestId && (
                      <>
                        <button
                          type="button"
                          className="hh-btn hh-btn-sm hh-btn-primary"
                          onClick={() => onShowPass(a.contactRequestId!)}
                        >
                          <QrCode size={14} /> {t('donorAlerts.qrPassBtn')}
                        </button>
                        <button
                          type="button"
                          className="hh-btn hh-btn-sm hh-btn-secondary"
                          onClick={() => onChat(a.contactRequestId!, `${a.requesterName} · ${r.hospitalName}`)}
                        >
                          <MessageCircle size={14} /> {t('donor.chatBtn')}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="hh-btn hh-btn-sm hh-btn-danger-outline"
                      disabled={respond.isPending}
                      onClick={() => respond.mutate({ id: r.id, action: 'WITHDRAW' })}
                    >
                      <Undo2 size={14} /> {t('donorAlerts.withdrawBtn')}
                    </button>
                    <ReportBlock userId={r.requesterId} bloodRequestId={r.id} label={t('donorAlerts.requesterLabel')} />
                  </div>
                </div>
              ) : isEmergency ? (
                askingConsent ? (
                  <div className="hh-card-tinted hh-stack" style={{ gap: 10 }}>
                    <label className="hh-row" style={{ alignItems: 'flex-start', cursor: 'pointer', fontSize: '0.88rem' }}>
                      <input
                        type="checkbox"
                        checked={consentChecked}
                        onChange={(e) => setConsentChecked(e.target.checked)}
                      />
                      <span>{t('donorAlerts.explicitConsentCheckbox')}</span>
                    </label>
                    <div className="hh-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                      <button
                        type="button"
                        className="hh-btn hh-btn-sm hh-btn-primary"
                        disabled={!consentChecked || respond.isPending}
                        onClick={() => respond.mutate({ id: r.id, action: 'SHARE', contactShareConsent: true })}
                      >
                        <Phone size={14} /> {t('donorAlerts.confirmShareBtn')}
                      </button>
                      <button
                        type="button"
                        className="hh-btn hh-btn-sm hh-btn-secondary"
                        disabled={respond.isPending}
                        onClick={() => {
                          setConsentTargetId(null);
                          setConsentChecked(false);
                        }}
                      >
                        {t('common.back')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="hh-answer-grid">
                    <button
                      type="button"
                      className="hh-btn hh-btn-primary"
                      disabled={respond.isPending}
                      onClick={() => {
                        setConsentTargetId(r.id);
                        setConsentChecked(false);
                      }}
                    >
                      <Phone size={15} /> {t('donorAlerts.shareNumberBtn')}
                    </button>
                    <button
                      type="button"
                      className="hh-btn hh-btn-secondary"
                      disabled={respond.isPending}
                      onClick={() => respond.mutate({ id: r.id, action: 'PRIVATE' })}
                    >
                      <Lock size={15} /> {t('donorAlerts.keepPrivateBtn')}
                    </button>
                    <button
                      type="button"
                      className="hh-btn hh-btn-secondary"
                      disabled={respond.isPending}
                      onClick={() => respond.mutate({ id: r.id, action: 'DECLINE' })}
                    >
                      <X size={15} /> {t('donorAlerts.cantDonateBtn')}
                    </button>
                  </div>
                )
              ) : (
                <div className="hh-stack" style={{ gap: 8 }}>
                  <div className="hh-alert hh-alert-info" style={{ padding: '6px 10px', fontSize: '0.82rem' }}>
                    <Lock size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{t('donorAlerts.nonEmergencyPrivacyNote')}</span>
                  </div>
                  <div className="hh-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <button
                      type="button"
                      className="hh-btn hh-btn-primary"
                      style={{ flex: '1 1 180px' }}
                      disabled={respond.isPending}
                      onClick={() => respond.mutate({ id: r.id, action: 'PRIVATE' })}
                    >
                      <Lock size={15} /> {t('donorAlerts.keepPrivateBtn')}
                    </button>
                    <button
                      type="button"
                      className="hh-btn hh-btn-secondary"
                      style={{ flex: '1 1 130px' }}
                      disabled={respond.isPending}
                      onClick={() => respond.mutate({ id: r.id, action: 'DECLINE' })}
                    >
                      <X size={15} /> {t('donorAlerts.cantDonateBtn')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </section>
  );
}
