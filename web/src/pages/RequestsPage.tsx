import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, CheckCircle2, Clock, Lock, MessageCircle, Phone, PlusCircle, Search, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { COMPONENT_LABELS, timeAgo, type BloodRequest, type SentContactRequest } from '../api/types';
import { UrgencyBadge } from '../components/DonorAlerts';
import { ChatDrawer } from '../components/ChatDrawer';
import { useAuth } from '../context/useAuth';

function MyBloodRequests() {
  const query = useQuery({
    queryKey: ['blood-requests', 'mine'],
    queryFn: () => apiFetch<{ requests: BloodRequest[] }>('/blood-requests/mine'),
    refetchInterval: 8000,
  });
  const list = query.data?.requests ?? [];

  return (
    <section className="hh-stack" style={{ gap: 12 }}>
      <div className="hh-between">
        <h2 className="hh-section-title">Blood requests</h2>
        <Link to="/request/new" className="hh-btn hh-btn-sm hh-btn-primary">
          <PlusCircle size={15} /> Request blood
        </Link>
      </div>
      {query.isPending ? (
        <div className="hh-card hh-muted">Loading…</div>
      ) : list.length === 0 ? (
        <div className="hh-card hh-muted">No blood requests yet. Post one and we'll alert eligible donors nearby.</div>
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
                      <strong>{r.unitsNeeded} unit{r.unitsNeeded > 1 ? 's' : ''} · {COMPONENT_LABELS[r.component]}</strong>
                      {r.status === 'OPEN' ? (
                        <UrgencyBadge urgency={r.urgency} isSos={r.isSos} />
                      ) : (
                        <span className={`hh-badge ${r.status === 'FULFILLED' ? 'hh-badge-success' : 'hh-badge-neutral'}`}>{r.status}</span>
                      )}
                    </div>
                    <div className="hh-meta">
                      <span><Building2 size={13} /> {r.hospitalName}</span>
                      <span>{timeAgo(r.createdAt)}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <div className="hh-between" style={{ fontSize: '0.8rem', marginBottom: 4 }}>
                    <span>{r.unitsFulfilled} of {r.unitsNeeded} units · {r.acceptedCount ?? 0} donor(s) coming</span>
                    <span className="hh-row" style={{ gap: 2, color: 'var(--hh-primary)', fontWeight: 600 }}>Track <ArrowRight size={13} /></span>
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
  const { user } = useAuth();
  const [activeChat, setActiveChat] = useState<{ id: string; title: string } | null>(null);

  const sentQuery = useQuery({
    queryKey: ['requests', 'sent'],
    queryFn: () => apiFetch<{ requests: SentContactRequest[] }>('/requests/sent'),
    enabled: Boolean(user),
    refetchInterval: 8000,
  });

  if (!user) {
    return (
      <div className="hh-card" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
        <h1 style={{ marginTop: 0 }}>{t('requests.title')}</h1>
        <p className="hh-muted">Sign in with OTP to send contact requests and view donor approvals.</p>
        <Link to="/login" state={{ from: '/requests' }} className="hh-btn hh-btn-primary">
          Sign In with OTP
        </Link>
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
          <Search size={17} /> Find Donors
        </Link>
      </div>

      <MyBloodRequests />

      <h2 className="hh-section-title">Direct donor contact requests</h2>

      {sentQuery.isPending ? (
        <div className="hh-card">Loading your requests…</div>
      ) : (sentQuery.data?.requests?.length ?? 0) === 0 ? (
        <div className="hh-card">
          <p style={{ marginTop: 0 }}>{t('requests.empty')}</p>
          <Link to="/search" className="hh-btn hh-btn-secondary">
            Search Nearby Blood &amp; Donors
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
                    {r.status}
                  </span>
                </div>

                <div style={{ fontSize: '0.9rem' }}>
                  <div>
                    <strong>Hospital:</strong> {r.hospitalName} ({r.unitsNeeded} unit{r.unitsNeeded > 1 ? 's' : ''})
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
                      <div style={{ fontWeight: 700 }}>Donor accepted · number private</div>
                      <div style={{ fontSize: '0.86rem' }}>Coordinate safely in chat.</div>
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
                      <div style={{ fontWeight: 700 }}>Contact Unlocked</div>
                      <div style={{ fontSize: '0.92rem' }}>{r.donorPhone}</div>
                    </div>
                    <div className="hh-row">
                      <a href={`tel:${r.donorPhone}`} className="hh-btn hh-btn-sm hh-btn-success">
                        <Phone size={14} /> Call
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
                        ? 'Waiting for donor approval. Contact number stays hidden until approved.'
                        : 'Donor phone number is not accessible for this request.'}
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
