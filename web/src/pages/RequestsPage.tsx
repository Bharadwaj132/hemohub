import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  Droplets,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  Search,
  SkipForward,
  Users,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { BloodRequest, BloodRequestDetail, RecurringRegistration } from '../api/types';
import { UrgencyBadge } from '../components/DonorAlerts';
import { useAuth } from '../context/useAuth';
import {
  formatTimeAgo,
  translateApiError,
  translateComponent,
  translateCondition,
  translateStatus,
} from '../i18n/format';
import { isSeekerUser } from '../utils/roles';

function SectionHeader({
  title,
  description,
  count,
  action,
}: {
  title: string;
  description: string;
  count: number;
  action?: ReactNode;
}) {
  return (
    <div className="hh-section-head">
      <div className="hh-section-head-copy">
        <div className="hh-section-head-title">
          <h2 className="hh-section-title" style={{ margin: 0 }}>{title}</h2>
          {count > 0 && <span className="hh-badge hh-badge-neutral">{count}</span>}
        </div>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.88rem' }}>
          {description}
        </p>
      </div>
      {action}
    </div>
  );
}

function SectionEmptyState({
  icon,
  title,
  description,
  ctaTo,
  ctaLabel,
  ctaIcon,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  ctaTo: string;
  ctaLabel: string;
  ctaIcon: ReactNode;
}) {
  return (
    <div className="hh-card hh-section-empty">
      <span className="hh-icon-tile">{icon}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      <Link to={ctaTo} className="hh-btn hh-btn-primary hh-section-empty-cta">
        {ctaIcon} {ctaLabel}
      </Link>
    </div>
  );
}

function RecurringSchedulesSection() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);

  const schedulesQuery = useQuery({
    queryKey: ['recurring-registrations', 'mine'],
    queryFn: () => apiFetch<{ registrations: RecurringRegistration[] }>('/recurring-registrations/mine'),
    refetchInterval: 10000,
  });

  const confirmCycle = useMutation({
    mutationFn: (id: string) =>
      apiFetch<BloodRequestDetail & { registration: RecurringRegistration }>(
        `/recurring-registrations/${id}/confirm-cycle`,
        { method: 'POST' },
      ),
    onSuccess: (d) => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['recurring-registrations'] });
      void queryClient.invalidateQueries({ queryKey: ['blood-requests'] });
      navigate(`/requests/${d.request.id}`, { state: { justCreated: true } });
    },
    onError: (err) => setActionError(translateApiError(err, t, 'errors.submitRequest')),
  });

  const skipCycle = useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ registration: RecurringRegistration }>(`/recurring-registrations/${id}/skip`, {
        method: 'POST',
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['recurring-registrations'] });
    },
    onError: (err) => setActionError(translateApiError(err, t, 'errors.generic')),
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'PAUSED' }) =>
      apiFetch<{ registration: RecurringRegistration }>(`/recurring-registrations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['recurring-registrations'] });
    },
    onError: (err) => setActionError(translateApiError(err, t, 'errors.generic')),
  });

  const list = schedulesQuery.data?.registrations ?? [];

  return (
    <section className="hh-stack" style={{ gap: 14 }}>
      <SectionHeader
        title={t('requests.recurringTitle')}
        description={t('requests.recurringDesc')}
        count={list.length}
        action={
          list.length > 0 ? (
            <Link to="/recurring/new" className="hh-btn hh-btn-sm hh-btn-secondary">
              <CalendarClock size={15} /> {t('recurring.registerCta')}
            </Link>
          ) : undefined
        }
      />

      {actionError && <div className="hh-alert hh-alert-danger">{actionError}</div>}

      {schedulesQuery.isPending ? (
        <div className="hh-card hh-muted">{t('common.loading')}</div>
      ) : list.length === 0 ? (
        <SectionEmptyState
          icon={<CalendarClock size={22} />}
          title={t('requests.emptyRecurringTitle')}
          description={t('requests.noRecurring')}
          ctaTo="/recurring/new"
          ctaLabel={t('recurring.registerCta')}
          ctaIcon={<CalendarClock size={16} />}
        />
      ) : (
        <div className="hh-grid-2">
          {list.map((reg) => {
            const totalStockUnits = reg.nearbyStock.reduce((sum, s) => sum + s.totalUnits, 0);
            const isActive = reg.status === 'ACTIVE';
            return (
              <div key={reg.id} className="hh-card hh-stack" style={{ gap: 10 }}>
                <div className="hh-row" style={{ alignItems: 'flex-start', gap: 14 }}>
                  <span className="hh-blood-drop">{reg.bloodGroup}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="hh-between" style={{ gap: 6 }}>
                      <strong>
                        {reg.patientFirstName} {reg.patientLastName}
                      </strong>
                      <div className="hh-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <span className="hh-badge hh-badge-neutral">{translateCondition(reg.conditionType, t)}</span>
                        {reg.isVerified ? (
                          <span className="hh-badge hh-badge-success">
                            <BadgeCheck size={12} /> {reg.verifiedOrgName || t('common.verified')}
                          </span>
                        ) : (
                          <span className="hh-badge hh-badge-warning">{t('recurring.awaitingVerification')}</span>
                        )}
                        {!isActive && (
                          <span className="hh-badge hh-badge-neutral">{t('recurring.pausedBadge')}</span>
                        )}
                      </div>
                    </div>
                    <div className="hh-meta" style={{ marginTop: 4 }}>
                      <span>
                        {t('common.unitCount', { count: reg.unitsPerCycle })} · {translateComponent(reg.component, t)}
                      </span>
                      <span>{t('recurring.everyDays', { days: reg.intervalDays })}</span>
                      <span><Building2 size={13} /> {reg.hospitalName}</span>
                    </div>
                  </div>
                </div>

                <div className="hh-card-tinted" style={{ padding: '10px 12px', fontSize: '0.84rem' }}>
                  <div className="hh-between" style={{ gap: 8 }}>
                    <strong>{t('recurring.nextDueSummary', { date: reg.nextDueDate })}</strong>
                    <span className="hh-muted">
                      {reg.daysUntilDue <= 0
                        ? t('recurring.dueNow')
                        : t('recurring.dueInDays', { days: reg.daysUntilDue })}
                    </span>
                  </div>
                  <div className="hh-row hh-muted" style={{ gap: 12, marginTop: 4, flexWrap: 'wrap' }}>
                    <span>
                      {totalStockUnits > 0
                        ? t('recurring.stockPreviewAvailable', { units: totalStockUnits, banks: reg.nearbyStock.length })
                        : t('recurring.stockPreviewNone')}
                    </span>
                    <span className="hh-row" style={{ gap: 4 }}>
                      <Users size={13} />
                      {t('recurring.poolCount', { optIn: reg.rotatingPoolCount, eligible: reg.totalEligibleDonors })}
                    </span>
                  </div>
                </div>

                <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  {reg.activeCycleRequestId ? (
                    <Link to={`/requests/${reg.activeCycleRequestId}`} className="hh-btn hh-btn-sm hh-btn-primary">
                      {t('recurring.trackActiveCycle')} <ArrowRight size={13} />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="hh-btn hh-btn-sm hh-btn-primary"
                      disabled={!isActive || confirmCycle.isPending}
                      onClick={() => confirmCycle.mutate(reg.id)}
                    >
                      {t('recurring.confirmCycleBtn')}
                    </button>
                  )}

                  {!reg.activeCycleRequestId && isActive && (
                    <button
                      type="button"
                      className="hh-btn hh-btn-sm hh-btn-secondary"
                      disabled={skipCycle.isPending}
                      onClick={() => skipCycle.mutate(reg.id)}
                    >
                      <SkipForward size={13} /> {t('recurring.skipBtn')}
                    </button>
                  )}

                  <button
                    type="button"
                    className="hh-btn hh-btn-sm hh-btn-secondary"
                    disabled={toggleStatus.isPending}
                    onClick={() => toggleStatus.mutate({ id: reg.id, status: isActive ? 'PAUSED' : 'ACTIVE' })}
                  >
                    {isActive ? (
                      <>
                        <PauseCircle size={13} /> {t('recurring.pauseBtn')}
                      </>
                    ) : (
                      <>
                        <PlayCircle size={13} /> {t('recurring.resumeBtn')}
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function MyBloodRequests() {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['blood-requests', 'mine'],
    queryFn: () => apiFetch<{ requests: BloodRequest[] }>('/blood-requests/mine'),
    refetchInterval: 8000,
  });
  const list = query.data?.requests ?? [];

  return (
    <section className="hh-stack" style={{ gap: 14 }}>
      <SectionHeader
        title={t('requests.bloodRequestsTitle')}
        description={t('requests.bloodRequestsDesc')}
        count={list.length}
        action={
          list.length > 0 ? (
            <Link to="/request/new" className="hh-btn hh-btn-sm hh-btn-primary">
              <PlusCircle size={15} /> {t('nav.requestBlood')}
            </Link>
          ) : undefined
        }
      />
      {query.isPending ? (
        <div className="hh-card hh-muted">{t('common.loading')}</div>
      ) : list.length === 0 ? (
        <SectionEmptyState
          icon={<Droplets size={22} />}
          title={t('requests.emptyBloodTitle')}
          description={t('requests.noBloodRequests')}
          ctaTo="/request/new"
          ctaLabel={t('nav.requestBlood')}
          ctaIcon={<PlusCircle size={16} />}
        />
      ) : (
        <div className="hh-grid-2">
          {list.map((r) => {
            const pct = Math.min(100, Math.round((r.unitsFulfilled / r.unitsNeeded) * 100));
            return (
              <Link key={r.id} to={`/requests/${r.id}`} className={`hh-request-card hh-card-hover ${r.isSos ? 'is-sos' : ''}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                <div className="hh-row" style={{ alignItems: 'flex-start', gap: 14 }}>
                  <span className="hh-blood-drop">{r.bloodGroup}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="hh-between" style={{ gap: 6 }}>
                      <strong>
                        {t('common.unitCount', { count: r.unitsNeeded })} · {translateComponent(r.component, t)}
                      </strong>
                      {r.status === 'OPEN' ? (
                        <UrgencyBadge urgency={r.urgency} isSos={r.isSos} />
                      ) : (
                        <span className={`hh-badge ${r.status === 'FULFILLED' ? 'hh-badge-success' : 'hh-badge-neutral'}`}>
                          {translateStatus(r.status, t)}
                        </span>
                      )}
                    </div>
                    <div className="hh-meta">
                      <span><Building2 size={13} /> {r.hospitalName}</span>
                      <span>{formatTimeAgo(r.createdAt, t)}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <div className="hh-between" style={{ fontSize: '0.8rem', marginBottom: 4 }}>
                    <span>
                      {t('requests.unitsOfUnits', {
                        fulfilled: r.unitsFulfilled,
                        needed: r.unitsNeeded,
                        accepted: r.acceptedCount ?? 0,
                      })}
                    </span>
                    <span className="hh-row" style={{ gap: 2, color: 'var(--hh-primary)', fontWeight: 600 }}>
                      {t('common.track')} <ArrowRight size={13} />
                    </span>
                  </div>
                  <div className="hh-progress"><span style={{ width: `${pct}%` }} /></div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function RequestsPage() {
  const { t } = useTranslation();
  const { user, refreshUser } = useAuth();
  const hasSeekerAccess = isSeekerUser(user);

  const enableSeeker = useMutation({
    mutationFn: () =>
      apiFetch('/me', {
        method: 'PATCH',
        body: JSON.stringify({ addRole: 'SEEKER' }),
      }),
    onSuccess: () => void refreshUser(),
  });

  if (!user) {
    return (
      <div className="hh-card" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
        <h1 style={{ marginTop: 0 }}>{t('requests.title')}</h1>
        <p className="hh-muted">{t('requests.signInGate')}</p>
        <Link to="/login" state={{ from: '/requests', role: 'SEEKER' }} className="hh-btn hh-btn-primary">
          {t('requests.signInBtn')}
        </Link>
      </div>
    );
  }

  if (!hasSeekerAccess) {
    return (
      <div className="hh-card hh-stack" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
        <h1 style={{ margin: 0 }}>{t('requests.donorOnlyTitle')}</h1>
        <p className="hh-muted" style={{ margin: 0 }}>{t('requests.donorOnlyDesc')}</p>
        <div className="hh-row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="hh-btn hh-btn-primary"
            disabled={enableSeeker.isPending}
            onClick={() => enableSeeker.mutate()}
          >
            {t('requests.enableSeekerBtn')}
          </button>
          <Link to="/donor" className="hh-btn hh-btn-secondary">
            {t('requests.goToDonorHub')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="hh-stack" style={{ gap: 28 }}>
      <div className="hh-between" style={{ gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '1.55rem' }}>{t('requests.title')}</h1>
          <p className="hh-muted" style={{ margin: 0 }}>
            {t('requests.subtitle')}
          </p>
        </div>
        <Link to="/search" className="hh-btn hh-btn-secondary">
          <Search size={17} /> {t('requests.findDonorsBtn')}
        </Link>
      </div>

      <MyBloodRequests />

      <RecurringSchedulesSection />
    </div>
  );
}
