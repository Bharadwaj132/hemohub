import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BadgeCheck, Building2, Megaphone, MapPin, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../api/client';
import { BLOOD_GROUPS, type BloodComponent, type BloodGroup, type OrgRecurringRegistration } from '../api/types';
import {
  formatTimeAgo,
  translateApiError,
  translateComponent,
  translateCondition,
  translateFlagReason,
} from '../i18n/format';
import { UrgencyBadge } from './DonorAlerts';

interface OrgRequest {
  id: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsNeeded: number;
  unitsFulfilled: number;
  urgency: string;
  isSos: boolean;
  hospitalName: string;
  areaLabel: string;
  notes: string;
  patientName: string;
  isVerified: boolean;
  flagged: boolean;
  flagReasons: string[];
  wave: number;
  acceptedCount: number;
  distanceKm: number;
  createdAt: string;
}

/** Staff view: verify nearby open requests (lets the search widen) and send low-stock donor appeals. */
export function OrgRequestsPanel({ orgId }: { orgId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [appealGroup, setAppealGroup] = useState<BloodGroup>('O-');
  const [appealState, setAppealState] = useState<{ type: 'sent'; count: number } | { type: 'err'; err: unknown } | null>(
    null,
  );

  const requestsQuery = useQuery({
    queryKey: ['org-admin', 'blood-requests', orgId],
    queryFn: () => apiFetch<{ requests: OrgRequest[] }>(`/org-admin/organizations/${orgId}/blood-requests`),
    enabled: Boolean(orgId),
    refetchInterval: 10000,
  });

  const verify = useMutation({
    mutationFn: (requestId: string) =>
      apiFetch(`/org-admin/organizations/${orgId}/blood-requests/${requestId}/verify`, { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['org-admin', 'blood-requests', orgId] }),
  });

  const recurringQuery = useQuery({
    queryKey: ['org-admin', 'recurring-registrations', orgId],
    queryFn: () =>
      apiFetch<{ registrations: OrgRecurringRegistration[] }>(
        `/org-admin/organizations/${orgId}/recurring-registrations`,
      ),
    enabled: Boolean(orgId),
    refetchInterval: 15000,
  });

  const verifyRecurring = useMutation({
    mutationFn: (registrationId: string) =>
      apiFetch(`/org-admin/organizations/${orgId}/recurring-registrations/${registrationId}/verify`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['org-admin', 'recurring-registrations', orgId] });
      void queryClient.invalidateQueries({ queryKey: ['org-admin', 'blood-requests', orgId] });
    },
  });

  const appeal = useMutation({
    mutationFn: () =>
      apiFetch<{ notified: number }>(`/org-admin/organizations/${orgId}/appeal`, {
        method: 'POST',
        body: JSON.stringify({ bloodGroup: appealGroup }),
      }),
    onSuccess: (d) => setAppealState({ type: 'sent', count: d.notified }),
    onError: (err) => setAppealState({ type: 'err', err }),
  });

  const list = requestsQuery.data?.requests ?? [];
  const recurringList = recurringQuery.data?.registrations ?? [];

  return (
    <div className="hh-stack" style={{ gap: 16 }}>
      <div className="hh-grid-2" style={{ alignItems: 'start' }}>
      <section className="hh-card hh-stack">
        <div className="hh-between">
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('orgRequests.title')}</h2>
          <span className="hh-badge hh-badge-neutral">{list.length}</span>
        </div>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
          {t('orgRequests.subtitle')}
        </p>
        {list.length === 0 ? (
          <p className="hh-muted" style={{ margin: 0 }}>{t('orgRequests.empty')}</p>
        ) : (
          list.map((r) => (
            <div key={r.id} className={`hh-request-card ${r.isSos ? 'is-sos' : ''}`}>
              <div className="hh-row" style={{ alignItems: 'flex-start', gap: 12 }}>
                <span className="hh-blood-drop">{r.bloodGroup}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="hh-between" style={{ gap: 6 }}>
                    <strong>
                      {r.unitsFulfilled}/{t('common.unitCount', { count: r.unitsNeeded })} · {translateComponent(r.component, t)}
                    </strong>
                    <UrgencyBadge urgency={r.urgency} isSos={r.isSos} />
                  </div>
                  <div className="hh-meta">
                    <span><Building2 size={13} /> {r.hospitalName}</span>
                    <span><MapPin size={13} /> {t('common.kmValue', { km: r.distanceKm })}</span>
                    <span><Users size={13} /> {t('common.acceptedCountLabel', { count: r.acceptedCount })}</span>
                    <span>{formatTimeAgo(r.createdAt, t)}</span>
                  </div>
                  {r.patientName && (
                    <div style={{ fontSize: '0.84rem', marginTop: 4 }}>
                      {t('orgRequests.patientPrefix')} {r.patientName}
                    </div>
                  )}
                  {r.notes && <div className="hh-muted" style={{ fontSize: '0.84rem' }}>{r.notes}</div>}
                </div>
              </div>
              {r.flagged && (
                <div className="hh-alert hh-alert-warning" style={{ padding: '6px 10px', fontSize: '0.8rem' }}>
                  <AlertTriangle size={14} /> {t('orgRequests.flaggedPrefix')}{' '}
                  {r.flagReasons.map((f) => translateFlagReason(f, t)).join(', ')}
                </div>
              )}
              {r.isVerified ? (
                <span className="hh-badge hh-badge-success" style={{ alignSelf: 'flex-start' }}>
                  <BadgeCheck size={13} /> {t('common.verified')}
                </span>
              ) : (
                <button
                  type="button"
                  className="hh-btn hh-btn-sm hh-btn-success"
                  style={{ alignSelf: 'flex-start' }}
                  disabled={verify.isPending}
                  onClick={() => verify.mutate(r.id)}
                >
                  <BadgeCheck size={14} /> {t('orgRequests.verifyBtn')}
                </button>
              )}
            </div>
          ))
        )}
      </section>

      <section className="hh-card hh-stack">
        <div className="hh-row">
          <Megaphone size={20} color="var(--hh-primary)" />
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('orgRequests.appealTitle')}</h2>
        </div>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
          {t('orgRequests.appealSubtitle')}
        </p>
        <div className="hh-group-grid">
          {BLOOD_GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              className={`hh-group-btn ${appealGroup === g ? 'selected' : ''}`}
              onClick={() => setAppealGroup(g)}
            >
              {g}
            </button>
          ))}
        </div>
        {appealState && (
          <div className="hh-alert hh-alert-info">
            {appealState.type === 'sent'
              ? t('orgRequests.appealSent', { count: appealState.count })
              : translateApiError(appealState.err, t, 'errors.sendAppeal')}
          </div>
        )}
        <button type="button" className="hh-btn hh-btn-primary" disabled={appeal.isPending} onClick={() => appeal.mutate()}>
          <Megaphone size={16} /> {t('orgRequests.sendAppealBtn', { group: appealGroup })}
        </button>
      </section>
      </div>

      <section className="hh-card hh-stack">
        <div className="hh-between">
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('orgRequests.recurringTitle')}</h2>
          <span className="hh-badge hh-badge-neutral">{recurringList.length}</span>
        </div>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
          {t('orgRequests.recurringSubtitle')}
        </p>
        {recurringList.length === 0 ? (
          <p className="hh-muted" style={{ margin: 0 }}>{t('orgRequests.recurringEmpty')}</p>
        ) : (
          <div className="hh-grid-2">
            {recurringList.map((r) => (
              <div key={r.id} className="hh-request-card">
                <div className="hh-row" style={{ alignItems: 'flex-start', gap: 12 }}>
                  <span className="hh-blood-drop">{r.bloodGroup}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="hh-between" style={{ gap: 6 }}>
                      <strong>{r.patientName}</strong>
                      <span className="hh-badge hh-badge-neutral">{translateCondition(r.conditionType, t)}</span>
                    </div>
                    <div className="hh-meta" style={{ marginTop: 4 }}>
                      <span>
                        {t('common.unitCount', { count: r.unitsPerCycle })} · {translateComponent(r.component, t)}
                      </span>
                      <span>{t('recurring.everyDays', { days: r.intervalDays })}</span>
                      <span><MapPin size={13} /> {t('common.kmValue', { km: r.distanceKm })}</span>
                    </div>
                    <div style={{ fontSize: '0.84rem', marginTop: 4 }}>
                      <Building2 size={13} /> {r.hospitalName} · {t('recurring.nextDueSummary', { date: r.nextDueDate })}
                    </div>
                    {r.conditionNotes && <div className="hh-muted" style={{ fontSize: '0.84rem' }}>{r.conditionNotes}</div>}
                  </div>
                </div>
                {r.isVerified ? (
                  <span className="hh-badge hh-badge-success" style={{ alignSelf: 'flex-start' }}>
                    <BadgeCheck size={13} /> {t('common.verified')}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="hh-btn hh-btn-sm hh-btn-success"
                    style={{ alignSelf: 'flex-start' }}
                    disabled={verifyRecurring.isPending}
                    onClick={() => verifyRecurring.mutate(r.id)}
                  >
                    <BadgeCheck size={14} /> {t('orgRequests.verifyRecurringBtn')}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
