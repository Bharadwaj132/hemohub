import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, CheckCircle2, Clock, Lock, MessageCircle, Phone, PlusCircle, Search, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { BloodRequest, SentContactRequest } from '../api/types';
import { UrgencyBadge } from '../components/DonorAlerts';
import { ChatDrawer } from '../components/ChatDrawer';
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
  const [activeChat, setActiveChat] = useState<{ id: string; title: string } | null>(null);
  const hasSeekerAccess = isSeekerUser(user);

  const enableSeeker = useMutation({
    mutationFn: () =>
      apiFetch('/me', {
        method: 'PATCH',
        body: JSON.stringify({ addRole: 'SEEKER' }),
      }),
    onSuccess: () => void refreshUser(),
  });

  const sentQuery = useQuery({
    queryKey: ['requests', 'sent'],
    queryFn: () => apiFetch<{ requests: SentContactRequest[] }>('/requests/sent'),
    enabled: hasSeekerAccess,
    refetchInterval: 8000,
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
        <Link to="/search" className="hh-btn hh-btn-primary">
          <Search size={17} /> {t('requests.findDonorsBtn')}
        </Link>
      </div>

      <MyBloodRequests />

      <h2 className="hh-section-title">{t('requests.directRequestsTitle')}</h2>

      {sentQuery.isPending ? (
        <div className="hh-card">{t('requests.loadingRequests')}</div>
      ) : (sentQuery.data?.requests?.length ?? 0) === 0 ? (
        <div className="hh-card">
          <p style={{ marginTop: 0 }}>{t('requests.empty')}</p>
          <Link to="/search" className="hh-btn hh-btn-secondary">
            {t('requests.searchNearbyBtn')}
          </Link>
        </div>
      ) : (
        <div className="hh-grid-2">
          {sentQuery.data!.requests.map((r) => {
            const approved = r.status === 'APPROVED' || r.status === 'COMPLETED';
            return (
              <div key={r.id} className="hh-card hh-stack">
                <div className="hh-between">
                  <div className="hh-row">
                    <span className="hh-blood-pill">{r.bloodGroup}</span>
                    <div>
                      <strong>{r.donorName ?? r.donorAlias}</strong>
                      <div className="hh-muted" style={{ fontSize: '0.84rem' }}>
                        {r.donorLocality}, {r.donorCity}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`hh-badge ${
                      approved
                        ? 'hh-badge-success'
                        : r.status === 'PENDING'
                          ? 'hh-badge-warning'
                          : 'hh-badge-danger'
                    }`}
                  >
                    {approved ? (
                      <CheckCircle2 size={13} />
                    ) : r.status === 'PENDING' ? (
                      <Clock size={13} />
                    ) : (
                      <XCircle size={13} />
                    )}
                    {translateStatus(r.status, t)}
                  </span>
                </div>

                <div style={{ fontSize: '0.9rem' }}>
                  <div>
                    <strong>{t('requests.hospitalPrefix')}</strong> {r.hospitalName} (
                    {t('common.unitCount', { count: r.unitsNeeded })})
                  </div>
                  {r.notes && (
                    <div className="hh-muted" style={{ marginTop: 2 }}>
                      {r.notes}
                    </div>
                  )}
                </div>

                {approved && !r.donorPhone && r.sharesPhone === false ? (
                  <div className="hh-alert hh-alert-success hh-between">
                    <div>
                      <div style={{ fontWeight: 700 }}>{t('requests.acceptedPrivateTitle')}</div>
                      <div style={{ fontSize: '0.86rem' }}>{t('requests.acceptedPrivateBody')}</div>
                    </div>
                    <button
                      type="button"
                      className="hh-btn hh-btn-sm hh-btn-primary"
                      onClick={() => setActiveChat({ id: r.id, title: `${r.donorName ?? r.donorAlias} · ${r.hospitalName}` })}
                    >
                      <MessageCircle size={14} /> {t('requests.openChat')}
                    </button>
                  </div>
                ) : approved && r.donorPhone ? (
                  <div className="hh-alert hh-alert-success hh-between">
                    <div>
                      <div style={{ fontWeight: 700 }}>{t('requests.contactUnlockedTitle')}</div>
                      <div style={{ fontSize: '0.92rem' }}>{r.donorPhone}</div>
                    </div>
                    <div className="hh-row" style={{ flexWrap: 'wrap' }}>
                      <a href={`tel:${r.donorPhone}`} className="hh-btn hh-btn-sm hh-btn-success">
                        <Phone size={14} /> {t('common.call')}
                      </a>
                      <button
                        type="button"
                        className="hh-btn hh-btn-sm hh-btn-primary"
                        onClick={() =>
                          setActiveChat({
                            id: r.id,
                            title: `${r.donorName ?? r.donorAlias} · ${r.hospitalName}`,
                          })
                        }
                      >
                        <MessageCircle size={14} /> {t('requests.openChat')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="hh-alert hh-alert-info">
                    <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      {r.status === 'PENDING'
                        ? t('requests.waitingApproval')
                        : t('requests.phoneNotAccessible')}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ChatDrawer
        requestId={activeChat?.id ?? null}
        title={activeChat?.title ?? ''}
        onClose={() => setActiveChat(null)}
      />
    </div>
  );
}
