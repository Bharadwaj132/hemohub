import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, ShieldCheck, XCircle } from 'lucide-react';
import { useParams, Link } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';

export function ConsentLinkPage() {
  const { token } = useParams<{ token: string }>();
  const queryClient = useQueryClient();

  const detailQuery = useQuery({
    queryKey: ['consent-link', token],
    queryFn: () =>
      apiFetch<{
        request: {
          id: string;
          seekerName: string;
          donorAlias: string;
          donorLocality: string;
          bloodGroup: string;
          unitsNeeded: number;
          urgency: string;
          hospitalName: string;
          areaLabel: string;
          notes: string;
          status: string;
          expiresAt: string;
        };
      }>(`/consent/${token}`),
    enabled: Boolean(token),
  });

  const respondMutation = useMutation({
    mutationFn: (action: 'APPROVE' | 'REJECT') =>
      apiFetch<{ id: string; status: string }>(`/consent/${token}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['consent-link', token] });
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
      void queryClient.invalidateQueries({ queryKey: ['search'] });
    },
  });

  if (detailQuery.isPending) {
    return <div className="hh-card">Loading consent request…</div>;
  }

  if (detailQuery.isError || !detailQuery.data?.request) {
    return (
      <div className="hh-card" style={{ maxWidth: 560, margin: '24px auto' }}>
        <h1 style={{ marginTop: 0 }}>Consent Link Invalid</h1>
        <p className="hh-muted">
          {(detailQuery.error as ApiError)?.message ?? 'This approval link could not be found.'}
        </p>
        <Link to="/" className="hh-btn hh-btn-primary">
          Go Home
        </Link>
      </div>
    );
  }

  const req = detailQuery.data.request;

  return (
    <div className="hh-card hh-stack" style={{ maxWidth: 580, margin: '12px auto', padding: 24 }}>
      <div className="hh-row">
        <ShieldCheck size={24} color="var(--hh-primary)" />
        <h1 style={{ margin: 0, fontSize: '1.4rem' }}>Contact Sharing Consent</h1>
      </div>

      <div className="hh-alert hh-alert-info">
        <Lock size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>
          Your phone number is shared <strong>only with {req.seekerName}</strong> if you approve below. You can revoke access anytime from Donor Hub.
        </span>
      </div>

      <div className="hh-card-tinted hh-stack" style={{ gap: 8 }}>
        <div className="hh-between">
          <span className="hh-blood-pill">{req.bloodGroup}</span>
          <span className="hh-badge hh-badge-warning">{req.urgency}</span>
        </div>
        <div>
          <strong>Requester:</strong> {req.seekerName}
        </div>
        <div>
          <strong>Hospital / Location:</strong> {req.hospitalName} ({req.areaLabel || req.donorLocality})
        </div>
        <div>
          <strong>Units Needed:</strong> {req.unitsNeeded}
        </div>
        {req.notes && (
          <div>
            <strong>Notes:</strong> {req.notes}
          </div>
        )}
        <div>
          <strong>Current Status:</strong>{' '}
          <span className="hh-badge hh-badge-neutral">{req.status}</span>
        </div>
      </div>

      {respondMutation.isError && (
        <div className="hh-alert hh-alert-danger">
          {(respondMutation.error as ApiError).message}
        </div>
      )}

      {req.status === 'PENDING' ? (
        <div className="hh-row" style={{ flexWrap: 'wrap' }}>
          <button
            type="button"
            className="hh-btn hh-btn-success"
            style={{ flex: 1 }}
            disabled={respondMutation.isPending}
            onClick={() => respondMutation.mutate('APPROVE')}
          >
            <CheckCircle2 size={18} /> Approve &amp; Unlock Contact
          </button>
          <button
            type="button"
            className="hh-btn hh-btn-danger-outline"
            disabled={respondMutation.isPending}
            onClick={() => respondMutation.mutate('REJECT')}
          >
            <XCircle size={18} /> Decline
          </button>
        </div>
      ) : (
        <div className="hh-alert hh-alert-success hh-between">
          <span>
            Decision recorded: <strong>{req.status}</strong>.
          </span>
          <Link to="/donor" className="hh-btn hh-btn-sm hh-btn-primary">
            Open Donor Hub
          </Link>
        </div>
      )}
    </div>
  );
}
