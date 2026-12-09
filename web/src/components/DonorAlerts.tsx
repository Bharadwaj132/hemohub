import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Building2, Lock, MapPin, MessageCircle, Phone, QrCode, Undo2, X } from 'lucide-react';
import { useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import { COMPONENT_LABELS, timeAgo, type DonorAlert } from '../api/types';
import { ReportBlock } from './ReportBlock';

type Action = 'SHARE' | 'PRIVATE' | 'DECLINE' | 'WITHDRAW';

export function UrgencyBadge({ urgency, isSos }: { urgency: string; isSos?: boolean }) {
  if (isSos) return <span className="hh-badge hh-badge-sos">SOS</span>;
  if (urgency === 'CRITICAL') return <span className="hh-badge hh-badge-danger">Critical</span>;
  if (urgency === 'URGENT') return <span className="hh-badge hh-badge-warning">Urgent</span>;
  return <span className="hh-badge hh-badge-neutral">Planned</span>;
}

/** Donor's incoming request alerts: share number, keep private (chat), or can't donate. */
export function DonorAlerts({
  onShowPass,
  onChat,
}: {
  onShowPass: (contactRequestId: string) => void;
  onChat: (contactRequestId: string, title: string) => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const alertsQuery = useQuery({
    queryKey: ['donor', 'alerts'],
    queryFn: () => apiFetch<{ alerts: DonorAlert[] }>('/donor/alerts'),
    refetchInterval: 8000,
  });

  const respond = useMutation({
    mutationFn: ({ id, action }: { id: string; action: Action }) =>
      apiFetch(`/blood-requests/${id}/respond`, { method: 'POST', body: JSON.stringify({ action }) }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['donor'] });
      void queryClient.invalidateQueries({ queryKey: ['feed'] });
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Could not send your answer.'),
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
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Requests for you</h2>
            <span className="hh-muted" style={{ fontSize: '0.82rem' }}>
              Max 3 alerts a week · only when you're eligible and nearby
            </span>
          </div>
        </div>
        {open.length > 0 && <span className="hh-badge hh-badge-danger">{open.length} active</span>}
      </div>

      {error && <div className="hh-alert hh-alert-danger">{error}</div>}

      {open.length === 0 ? (
        <p className="hh-muted" style={{ margin: 0 }}>
          No active requests right now. We'll alert you when someone nearby needs your group.
        </p>
      ) : (
        open.map((a) => {
          const r = a.request;
          const accepted = a.responseStatus === 'ACCEPTED_SHARE' || a.responseStatus === 'ACCEPTED_PRIVATE';
          return (
            <div key={a.responseId} className={`hh-request-card ${r.isSos ? 'is-sos' : ''}`}>
              <div className="hh-row" style={{ alignItems: 'flex-start', gap: 14 }}>
                <span className="hh-blood-drop">{r.bloodGroup}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="hh-between" style={{ gap: 6 }}>
                    <strong>
                      {r.unitsNeeded - r.unitsFulfilled} unit{r.unitsNeeded - r.unitsFulfilled > 1 ? 's' : ''} ·{' '}
                      {COMPONENT_LABELS[r.component]}
                    </strong>
                    <UrgencyBadge urgency={r.urgency} isSos={r.isSos} />
                  </div>
                  <div className="hh-meta">
                    <span><Building2 size={13} /> {r.hospitalName}</span>
                    <span><MapPin size={13} /> {a.distanceKm} km</span>
                    <span>{timeAgo(a.alertedAt)}</span>
                  </div>
                  {r.notes && <p style={{ margin: '6px 0 0', fontSize: '0.86rem' }}>{r.notes}</p>}
                </div>
              </div>

              {accepted ? (
                <div className="hh-stack" style={{ gap: 8 }}>
                  <div className="hh-alert hh-alert-success" style={{ padding: '8px 12px' }}>
                    {a.responseStatus === 'ACCEPTED_SHARE' ? <Phone size={15} /> : <Lock size={15} />}
                    <span>
                      You accepted · {a.responseStatus === 'ACCEPTED_SHARE' ? 'number shared' : 'number private, chat only'}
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
                          <QrCode size={14} /> QR pass for this request
                        </button>
                        <button
                          type="button"
                          className="hh-btn hh-btn-sm hh-btn-secondary"
                          onClick={() => onChat(a.contactRequestId!, `${a.requesterName} · ${r.hospitalName}`)}
                        >
                          <MessageCircle size={14} /> Chat
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="hh-btn hh-btn-sm hh-btn-danger-outline"
                      disabled={respond.isPending}
                      onClick={() => respond.mutate({ id: r.id, action: 'WITHDRAW' })}
                    >
                      <Undo2 size={14} /> Withdraw
                    </button>
                    <ReportBlock userId={r.requesterId} bloodRequestId={r.id} label="requester" />
                  </div>
                </div>
              ) : (
                <div className="hh-answer-grid">
                  <button
                    type="button"
                    className="hh-btn hh-btn-primary"
                    disabled={respond.isPending}
                    onClick={() => respond.mutate({ id: r.id, action: 'SHARE' })}
                  >
                    <Phone size={15} /> Yes, share my number
                  </button>
                  <button
                    type="button"
                    className="hh-btn hh-btn-secondary"
                    disabled={respond.isPending}
                    onClick={() => respond.mutate({ id: r.id, action: 'PRIVATE' })}
                  >
                    <Lock size={15} /> Yes, keep it private
                  </button>
                  <button
                    type="button"
                    className="hh-btn hh-btn-secondary"
                    disabled={respond.isPending}
                    onClick={() => respond.mutate({ id: r.id, action: 'DECLINE' })}
                  >
                    <X size={15} /> Can't donate
                  </button>
                </div>
              )}
            </div>
          );
        })
      )}
    </section>
  );
}
