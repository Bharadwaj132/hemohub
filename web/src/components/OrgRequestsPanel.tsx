import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BadgeCheck, Building2, Megaphone, MapPin, Users } from 'lucide-react';
import { useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import { BLOOD_GROUPS, COMPONENT_LABELS, timeAgo, type BloodComponent, type BloodGroup } from '../api/types';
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
  const queryClient = useQueryClient();
  const [appealGroup, setAppealGroup] = useState<BloodGroup>('O-');
  const [appealMsg, setAppealMsg] = useState<string | null>(null);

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

  const appeal = useMutation({
    mutationFn: () =>
      apiFetch<{ notified: number }>(`/org-admin/organizations/${orgId}/appeal`, {
        method: 'POST',
        body: JSON.stringify({ bloodGroup: appealGroup }),
      }),
    onSuccess: (d) => setAppealMsg(`Appeal sent to ${d.notified} eligible donor(s) within 10 km.`),
    onError: (err) => setAppealMsg(err instanceof ApiError ? err.message : 'Could not send appeal.'),
  });

  const list = requestsQuery.data?.requests ?? [];

  return (
    <div className="hh-grid-2" style={{ alignItems: 'start' }}>
      <section className="hh-card hh-stack">
        <div className="hh-between">
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Open requests near you</h2>
          <span className="hh-badge hh-badge-neutral">{list.length}</span>
        </div>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
          Verify a request after checking the hospital slip. Unverified requests reach only donors within 3 km.
        </p>
        {list.length === 0 ? (
          <p className="hh-muted" style={{ margin: 0 }}>No open requests within 40 km.</p>
        ) : (
          list.map((r) => (
            <div key={r.id} className={`hh-request-card ${r.isSos ? 'is-sos' : ''}`}>
              <div className="hh-row" style={{ alignItems: 'flex-start', gap: 12 }}>
                <span className="hh-blood-drop">{r.bloodGroup}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="hh-between" style={{ gap: 6 }}>
                    <strong>
                      {r.unitsFulfilled}/{r.unitsNeeded} units · {COMPONENT_LABELS[r.component]}
                    </strong>
                    <UrgencyBadge urgency={r.urgency} isSos={r.isSos} />
                  </div>
                  <div className="hh-meta">
                    <span><Building2 size={13} /> {r.hospitalName}</span>
                    <span><MapPin size={13} /> {r.distanceKm} km</span>
                    <span><Users size={13} /> {r.acceptedCount} accepted</span>
                    <span>{timeAgo(r.createdAt)}</span>
                  </div>
                  {r.patientName && <div style={{ fontSize: '0.84rem', marginTop: 4 }}>Patient: {r.patientName}</div>}
                  {r.notes && <div className="hh-muted" style={{ fontSize: '0.84rem' }}>{r.notes}</div>}
                </div>
              </div>
              {r.flagged && (
                <div className="hh-alert hh-alert-warning" style={{ padding: '6px 10px', fontSize: '0.8rem' }}>
                  <AlertTriangle size={14} /> Flagged: {r.flagReasons.map((f) => f.replace('_', ' ').toLowerCase()).join(', ')}
                </div>
              )}
              {r.isVerified ? (
                <span className="hh-badge hh-badge-success" style={{ alignSelf: 'flex-start' }}>
                  <BadgeCheck size={13} /> Verified
                </span>
              ) : (
                <button
                  type="button"
                  className="hh-btn hh-btn-sm hh-btn-success"
                  style={{ alignSelf: 'flex-start' }}
                  disabled={verify.isPending}
                  onClick={() => verify.mutate(r.id)}
                >
                  <BadgeCheck size={14} /> Verify request
                </button>
              )}
            </div>
          ))
        )}
      </section>

      <section className="hh-card hh-stack">
        <div className="hh-row">
          <Megaphone size={20} color="var(--hh-primary)" />
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Low stock? Send a donor appeal</h2>
        </div>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
          Alerts eligible, available donors within 10 km (weekly alert limit respected).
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
        {appealMsg && <div className="hh-alert hh-alert-info">{appealMsg}</div>}
        <button type="button" className="hh-btn hh-btn-primary" disabled={appeal.isPending} onClick={() => appeal.mutate()}>
          <Megaphone size={16} /> Send {appealGroup} appeal
        </button>
      </section>
    </div>
  );
}
