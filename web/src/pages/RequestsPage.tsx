import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, Lock, MessageCircle, Phone, Search, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { SentContactRequest } from '../api/types';
import { ChatDrawer } from '../components/ChatDrawer';
import { useAuth } from '../context/useAuth';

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

                {approved && r.donorPhone ? (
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
