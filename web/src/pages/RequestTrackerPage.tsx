import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Radar,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { BloodRequestDetail } from '../api/types';
import { ChatDrawer } from '../components/ChatDrawer';
import { UrgencyBadge } from '../components/DonorAlerts';
import { ReportBlock } from '../components/ReportBlock';
import {
  formatTimeAgo,
  getDateLocale,
  translateApiError,
  translateComponent,
  translateStatus,
} from '../i18n/format';

export function RequestTrackerPage() {
  const { t, i18n } = useTranslation();
  const locale = getDateLocale(i18n.language);
  const { id = '' } = useParams();
  const location = useLocation();
  const justCreated = Boolean((location.state as { justCreated?: boolean } | null)?.justCreated);
  const queryClient = useQueryClient();
  const [chat, setChat] = useState<{ id: string; title: string } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['blood-request', id],
    queryFn: () => apiFetch<BloodRequestDetail>(`/blood-requests/${id}`),
    refetchInterval: 6000,
  });

  const act = useMutation({
    mutationFn: (action: 'expand' | 'cancel' | 'fulfil') =>
      apiFetch<BloodRequestDetail>(`/blood-requests/${id}/${action}`, { method: 'POST' }),
    onSuccess: (d) => {
      queryClient.setQueryData(['blood-request', id], d);
      void queryClient.invalidateQueries({ queryKey: ['blood-requests'] });
      setConfirmCancel(false);
    },
  });

  if (detailQuery.isPending) return <div className="hh-card">{t('tracker.loading')}</div>;
  if (detailQuery.isError || !detailQuery.data) {
    return (
      <div className="hh-card hh-empty">
        <p>{translateApiError(detailQuery.error, t, 'errors.requestNotFound')}</p>
        <Link to="/requests" className="hh-btn hh-btn-secondary">{t('nav.requests')}</Link>
      </div>
    );
  }

  const { request: r, counts, acceptedDonors, nearbyStock, waveRadiiKm } = detailQuery.data;
  const pct = Math.min(100, Math.round((r.unitsFulfilled / r.unitsNeeded) * 100));
  const open = r.status === 'OPEN';
  const isEmergency = r.urgency === 'CRITICAL' || r.isSos || Boolean(r.isEmergency);

  return (
    <div className="hh-page-narrow hh-stack" style={{ gap: 18 }}>
      <div className="hh-row">
        <Link to="/requests" className="hh-icon-btn" aria-label={t('common.back')}>
          <ArrowLeft size={18} />
        </Link>
        <h1 className="hh-page-title" style={{ flex: 1 }}>{t('tracker.title')}</h1>
        <span className={`hh-badge ${open ? 'hh-badge-info' : r.status === 'FULFILLED' ? 'hh-badge-success' : 'hh-badge-neutral'}`}>
          {translateStatus(r.status, t)}
        </span>
      </div>

      {justCreated && open && (
        <div className="hh-alert hh-alert-success">
          <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
          <span>
            {t('tracker.postedPrefix')}{' '}
            {counts.alerted > 0
              ? t('tracker.donorsAlerted', { count: counts.alerted })
              : t('tracker.noDonorsInRange')}
          </span>
        </div>
      )}

      {/* Summary */}
      <section className={`hh-tracker-hero ${r.isSos ? 'is-sos' : ''}`}>
        <div className="hh-row" style={{ gap: 16, alignItems: 'flex-start' }}>
          <span className="hh-blood-drop hh-blood-drop-lg">{r.bloodGroup}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <UrgencyBadge urgency={r.urgency} isSos={r.isSos} />
              {r.isVerified ? (
                <span className="hh-badge hh-badge-success"><BadgeCheck size={13} /> {t('tracker.verifiedByCentre')}</span>
              ) : (
                <span className="hh-badge hh-badge-neutral"><Clock size={13} /> {t('tracker.awaitingVerification')}</span>
              )}
            </div>
            <h2 style={{ margin: '8px 0 2px', fontSize: '1.25rem' }}>
              {t('common.unitCount', { count: r.unitsNeeded })} · {translateComponent(r.component, t)}
            </h2>
            <div className="hh-meta">
              <span><Building2 size={13} /> {r.hospitalName}</span>
              {r.areaLabel && <span><MapPin size={13} /> {r.areaLabel}</span>}
              <span>{formatTimeAgo(r.createdAt, t)}</span>
            </div>
            {(r.patientFirstName || r.attendeeFirstName || r.attendeePhone || r.requiredDate) && (
              <div className="hh-meta">
                {r.patientFirstName && <span>{t('tracker.patientPrefix')} {r.patientFirstName} {r.patientLastName}</span>}
                {r.attendeeFirstName && (
                  <span>
                    {t('tracker.attendeePrefix')} {r.attendeeFirstName} {r.attendeeLastName}
                    {r.attendeePhone ? ` (${r.attendeePhone})` : ''}
                  </span>
                )}
                {r.requiredDate && (
                  <span>{t('tracker.neededByPrefix', { date: new Date(r.requiredDate).toLocaleDateString(locale) })}</span>
                )}
              </div>
            )}
          </div>
        </div>

        <div style={{ marginTop: 18 }}>
          <div className="hh-between" style={{ fontSize: '0.86rem', marginBottom: 6 }}>
            <strong>{t('tracker.unitsDonated', { fulfilled: r.unitsFulfilled, needed: r.unitsNeeded })}</strong>
            <span className="hh-muted">{t('tracker.donorsComing', { count: counts.accepted })}</span>
          </div>
          <div className="hh-progress"><span style={{ width: `${pct}%` }} /></div>
        </div>

        <div className="hh-tracker-stats">
          <div><strong>{counts.alerted}</strong><span>{t('tracker.statAlerted')}</span></div>
          <div><strong>{counts.accepted}</strong><span>{t('tracker.statAccepted')}</span></div>
          <div><strong>{counts.declined}</strong><span>{t('tracker.statDeclined')}</span></div>
          <div><strong>{t('common.kmValue', { km: r.radiusKm })}</strong><span>{t('tracker.statRadius')}</span></div>
        </div>
      </section>

      {r.flagged && !r.isVerified && (
        <div className="hh-alert hh-alert-warning">
          <AlertTriangle size={18} style={{ flexShrink: 0 }} />
          <span>{t('tracker.flaggedWarn')}</span>
        </div>
      )}

      {/* Waves */}
      <section className="hh-card hh-stack">
        <div className="hh-between">
          <div className="hh-row">
            <Radar size={18} color="var(--hh-primary)" />
            <strong>{t('tracker.wavesTitle')}</strong>
          </div>
          {open && (
            <button
              type="button"
              className="hh-btn hh-btn-sm hh-btn-soft"
              disabled={!r.canExpand || act.isPending}
              onClick={() => act.mutate('expand')}
              title={r.canExpand ? t('tracker.widenSearchTitle') : undefined}
            >
              <Radar size={14} /> {t('tracker.widenSearch')}
            </button>
          )}
        </div>
        <div className="hh-waves">
          {waveRadiiKm.map((km, i) => (
            <div
              key={km}
              className={`hh-wave ${i <= r.wave ? 'done' : ''} ${i === r.wave && open ? 'current' : ''} ${i > r.maxWave ? 'locked' : ''}`}
            >
              <span>{t('common.kmValue', { km })}</span>
            </div>
          ))}
        </div>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.82rem' }}>
          {!open
            ? t('tracker.waveClosed')
            : r.wave >= 4
              ? t('tracker.waveMax')
              : r.maxWave === 0
                ? t('tracker.waveHeld')
                : t('tracker.waveAuto')}
        </p>
      </section>

      {/* Accepted donors */}
      <section id="accepted-donors" className="hh-card hh-stack">
        <strong>{t('tracker.acceptedDonorsTitle')}</strong>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.82rem' }}>
          {t('tracker.requesterContactSharedRule')}
        </p>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.82rem' }}>
          {isEmergency ? t('tracker.emergencyPrivacyRule') : t('tracker.standardPrivacyRule')}
        </p>
        {acceptedDonors.length === 0 ? (
          <p className="hh-muted" style={{ margin: 0, fontSize: '0.9rem' }}>
            {open ? t('tracker.waitingDonors') : t('tracker.noDonorsAccepted')}
          </p>
        ) : (
          acceptedDonors.map((d) => {
            const canShowPhone = isEmergency && d.sharesPhone && Boolean(d.phone);
            const displayName = canShowPhone ? d.name : d.alias;
            return (
              <div key={d.responseId} className="hh-donor-row">
                <span className="hh-avatar">{displayName.charAt(0).toUpperCase()}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="hh-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <strong>{displayName}</strong>
                    <span className="hh-badge hh-badge-danger">{d.bloodGroup}</span>
                    {d.verifiedDonor && (
                      <span className="hh-badge hh-badge-success"><ShieldCheck size={12} /> {t('tracker.verifiedDonor')}</span>
                    )}
                    {canShowPhone && (
                      <span className="hh-badge hh-badge-info">{t('tracker.consentedEmergencyBadge')}</span>
                    )}
                  </div>
                  <div className="hh-meta">
                    <span><MapPin size={13} /> {d.locality} · {t('common.kmValue', { km: d.distanceKm })}</span>
                    <span>{canShowPhone ? d.phone : <><Lock size={12} /> {t('tracker.numberPrivate')}</>}</span>
                  </div>
                </div>
                <div className="hh-row hh-donor-actions">
                  {canShowPhone && d.phone && (
                    <a href={`tel:${d.phone}`} className="hh-btn hh-btn-sm hh-btn-success">
                      <Phone size={14} /> {t('common.call')}
                    </a>
                  )}
                  {d.contactRequestId && (
                    <button
                      type="button"
                      className="hh-btn hh-btn-sm hh-btn-secondary"
                      onClick={() => setChat({ id: d.contactRequestId!, title: `${displayName} · ${r.hospitalName}` })}
                    >
                      <MessageCircle size={14} /> {t('donor.chatBtn')}
                    </button>
                  )}
                  <ReportBlock userId={d.donorId} bloodRequestId={r.id} label={displayName} />
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Nearby stock */}
      <section className="hh-card hh-stack">
        <div className="hh-between">
          <strong>{t('tracker.nearbyStockTitle')}</strong>
          <span className="hh-muted" style={{ fontSize: '0.78rem' }}>{t('tracker.onlyAvailableCounted')}</span>
        </div>
        {nearbyStock.length === 0 ? (
          <p className="hh-muted" style={{ margin: 0, fontSize: '0.9rem' }}>{t('tracker.noNearbyStock')}</p>
        ) : (
          nearbyStock.map((s) => (
            <div key={s.organizationId} className="hh-donor-row">
              <span className="hh-icon-tile" style={{ width: 40, height: 40 }}>
                <Building2 size={18} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{s.name}</strong>
                <div className="hh-meta">
                  <span><MapPin size={13} /> {s.locality} · {t('common.kmValue', { km: s.distanceKm })}</span>
                  <span><Clock size={13} /> {t('tracker.updatedPrefix', { time: formatTimeAgo(s.lastUpdated, t) })}</span>
                </div>
                <div className="hh-chips" style={{ gap: 4, marginTop: 6 }}>
                  {s.groups.map((g) => (
                    <span key={g.bloodGroup} className="hh-badge hh-badge-neutral">{g.bloodGroup}: {g.units}</span>
                  ))}
                </div>
              </div>
              <a href={`tel:${s.publicPhone}`} className="hh-btn hh-btn-sm hh-btn-secondary">
                <Phone size={14} /> {t('common.call')}
              </a>
            </div>
          ))
        )}
      </section>

      {open && (
        <section className="hh-row" style={{ flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="hh-btn hh-btn-success"
            disabled={act.isPending}
            onClick={() => act.mutate('fulfil')}
          >
            <CheckCircle2 size={16} /> {t('tracker.closeFulfilledBtn')}
          </button>
          {confirmCancel ? (
            <>
              <button type="button" className="hh-btn hh-btn-danger-outline" onClick={() => act.mutate('cancel')} disabled={act.isPending}>
                <XCircle size={16} /> {t('tracker.yesCancelBtn')}
              </button>
              <button type="button" className="hh-btn hh-btn-secondary" onClick={() => setConfirmCancel(false)}>
                {t('common.keepOpen')}
              </button>
            </>
          ) : (
            <button type="button" className="hh-btn hh-btn-secondary" onClick={() => setConfirmCancel(true)}>
              <XCircle size={16} /> {t('tracker.cancelBtn')}
            </button>
          )}
        </section>
      )}
      {act.isError && (
        <div className="hh-alert hh-alert-danger">
          {translateApiError(act.error, t, 'errors.actionFailed')}
        </div>
      )}

      <ChatDrawer requestId={chat?.id ?? null} title={chat?.title ?? ''} onClose={() => setChat(null)} />
    </div>
  );
}
