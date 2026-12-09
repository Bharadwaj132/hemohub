import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Flag, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../api/client';
import { timeAgo } from '../api/types';

interface SafetyData {
  reports: {
    id: string;
    reason: string;
    details: string;
    status: string;
    createdAt: string;
    reporterName: string;
    reportedUserId: string;
    reportedName: string;
    reportedPhone: string;
    reportCount: number;
  }[];
  flaggedRequests: {
    id: string;
    bloodGroup: string;
    hospitalName: string;
    notes: string;
    flagReasons: string[];
    isVerified: boolean;
    status: string;
    createdAt: string;
  }[];
}

const pretty = (s: string) => s.replace(/_/g, ' ').toLowerCase();

/** Super admin: user reports (anti-broker) and requests flagged for money or phone numbers. */
export function SafetyPanel() {
  const queryClient = useQueryClient();
  const safetyQuery = useQuery({
    queryKey: ['admin', 'safety'],
    queryFn: () => apiFetch<SafetyData>('/admin/safety'),
    refetchInterval: 15000,
  });

  const resolve = useMutation({
    mutationFn: ({ id, suspendUser }: { id: string; suspendUser: boolean }) =>
      apiFetch(`/admin/reports/${id}/resolve`, { method: 'POST', body: JSON.stringify({ suspendUser }) }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin', 'safety'] }),
  });

  const reports = safetyQuery.data?.reports ?? [];
  const flagged = safetyQuery.data?.flaggedRequests ?? [];

  return (
    <div className="hh-grid-2" style={{ alignItems: 'start' }}>
      <section className="hh-card hh-stack">
        <div className="hh-row">
          <Flag size={20} color="var(--hh-primary)" />
          <h2 style={{ margin: 0, fontSize: '1.12rem' }}>User reports</h2>
        </div>
        {reports.length === 0 ? (
          <p className="hh-muted" style={{ margin: 0 }}>No reports.</p>
        ) : (
          reports.map((r) => (
            <div key={r.id} className="hh-card-tinted hh-stack" style={{ gap: 6, padding: 14 }}>
              <div className="hh-between">
                <strong>{r.reportedName}</strong>
                <span className={`hh-badge ${r.status === 'OPEN' ? 'hh-badge-warning' : 'hh-badge-neutral'}`}>{r.status}</span>
              </div>
              <div className="hh-meta">
                <span>{pretty(r.reason)}</span>
                <span>by {r.reporterName}</span>
                <span>{timeAgo(r.createdAt)}</span>
                {r.reportCount > 1 && <span style={{ color: 'var(--hh-danger)' }}>{r.reportCount} reports total</span>}
              </div>
              {r.details && <div style={{ fontSize: '0.86rem' }}>{r.details}</div>}
              {r.status === 'OPEN' && (
                <div className="hh-row" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className="hh-btn hh-btn-sm hh-btn-secondary"
                    disabled={resolve.isPending}
                    onClick={() => resolve.mutate({ id: r.id, suspendUser: false })}
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    className="hh-btn hh-btn-sm hh-btn-danger-outline"
                    disabled={resolve.isPending}
                    onClick={() => resolve.mutate({ id: r.id, suspendUser: true })}
                  >
                    <ShieldAlert size={14} /> Suspend user
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </section>

      <section className="hh-card hh-stack">
        <div className="hh-row">
          <AlertTriangle size={20} color="var(--hh-warning)" />
          <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Flagged requests</h2>
        </div>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
          Mentions money or phone numbers. Held to the nearest donors until a blood centre verifies.
        </p>
        {flagged.length === 0 ? (
          <p className="hh-muted" style={{ margin: 0 }}>Nothing flagged.</p>
        ) : (
          flagged.map((f) => (
            <div key={f.id} className="hh-card-tinted" style={{ padding: 14 }}>
              <div className="hh-between">
                <strong>{f.bloodGroup} · {f.hospitalName}</strong>
                <span className={`hh-badge ${f.isVerified ? 'hh-badge-success' : 'hh-badge-warning'}`}>
                  {f.isVerified ? 'Verified' : f.status}
                </span>
              </div>
              <div className="hh-meta">
                <span>{f.flagReasons.map(pretty).join(', ')}</span>
                <span>{timeAgo(f.createdAt)}</span>
              </div>
              {f.notes && <div style={{ fontSize: '0.86rem', marginTop: 4 }}>“{f.notes}”</div>}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
