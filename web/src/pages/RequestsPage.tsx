import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, PlusCircle, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { BloodRequest } from '../api/types';
import { UrgencyBadge } from '../components/DonorAlerts';
import { useAuth } from '../context/useAuth';
import { formatTimeAgo, translateComponent, translateStatus } from '../i18n/format';
import { isSeekerUser } from '../utils/roles';

function MyBloodRequests() {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['blood-requests', 'mine'],
    queryFn: () => apiFetch<{ requests: BloodRequest[] }>('/blood-requests/mine'),
    refetchInterval: 8000,
  });
  const list = query.data?.requests ?? [];

  return (
    <section className="hh-stack" style={{ gap: 12 }}>
      <div className="hh-between">
        <h2 className="hh-section-title">{t('requests.bloodRequestsTitle')}</h2>
        <Link to="/request/new" className="hh-btn hh-btn-sm hh-btn-primary">
          <PlusCircle size={15} /> {t('nav.requestBlood')}
        </Link>
      </div>
      {query.isPending ? (
        <div className="hh-card hh-muted">{t('common.loading')}</div>
      ) : list.length === 0 ? (
        <div className="hh-card hh-muted">{t('requests.noBloodRequests')}</div>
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
    <div className="hh-stack" style={{ gap: 18 }}>
      <div className="hh-between">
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
    </div>
  );
}
