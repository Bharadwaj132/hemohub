import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Radar,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';
import { COMPONENT_LABELS, timeAgo, type BloodRequestDetail } from '../api/types';
import { ChatDrawer } from '../components/ChatDrawer';
import { UrgencyBadge } from '../components/DonorAlerts';
import { ReportBlock } from '../components/ReportBlock';

const STATUS_LABEL: Record<string, string> = {
  OPEN: 'Searching',
  FULFILLED: 'Fulfilled',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

export function RequestTrackerPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const justCreated = Boolean((location.state as { justCreated?: boolean } | null)?.justCreated);
  const queryClient = useQueryClient();
  const [chat, setChat] = useState<{ id: string; title: string } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['blood-request', id],
    queryFn: () => apiFetch<BloodRequestDetail>(`/blood-requests/${id}`),
    refetchInterval: 6000,
  });

  const act = useMutation({
    mutationFn: (action: 'expand' | 'cancel' | 'fulfil') =>
      apiFetch<BloodRequestDetail>(`/blood-requests/${id}/${action}`, { method: 'POST' }),
    onSuccess: (d) => {
      queryClient.setQueryData(['blood-request', id], d);
      void queryClient.invalidateQueries({ queryKey: ['blood-requests'] });
      setConfirmCancel(false);
    },
  });

  if (detailQuery.isPending) return <div className="hh-card">Loading request…</div>;
  if (detailQuery.isError || !detailQuery.data) {
    return (
      <div className="hh-card hh-empty">
        <p>{detailQuery.error instanceof ApiError ? detailQuery.error.message : 'Request not found.'}</p>
        <Link to="/requests" className="hh-btn hh-btn-secondary">Back to my requests</Link>
      </div>
    );
  }

  const { request: r, counts, acceptedDonors, nearbyStock, waveRadiiKm } = detailQuery.data;
  const pct = Math.min(100, Math.round((r.unitsFulfilled / r.unitsNeeded) * 100));
  const open = r.status === 'OPEN';

  return (
    <div className="hh-page-narrow hh-stack" style={{ gap: 18 }}>
      <div className="hh-row">
        <Link to="/requests" className="hh-icon-btn" aria-label="Back">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="hh-page-title" style={{ flex: 1 }}>Request tracker</h1>
        <span className={`hh-badge ${open ? 'hh-badge-info' : r.status === 'FULFILLED' ? 'hh-badge-success' : 'hh-badge-neutral'}`}>
          {STATUS_LABEL[r.status]}
        </span>
      </div>

      {justCreated && open && (
        <div className="hh-alert hh-alert-success">
          <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
          <span>
            Request posted. {counts.alerted > 0 ? `${counts.alerted} eligible donor(s) alerted.` : 'No donors in range yet — check nearby stock below.'}
          </span>
        </div>
      )}

      {/* Summary */}
      <section className={`hh-tracker-hero ${r.isSos ? 'is-sos' : ''}`}>
        <div className="hh-row" style={{ gap: 16, alignItems: 'flex-start' }}>
          <span className="hh-blood-drop hh-blood-drop-lg">{r.bloodGroup}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <UrgencyBadge urgency={r.urgency} isSos={r.isSos} />
              {r.isVerified ? (
                <span className="hh-badge hh-badge-success"><BadgeCheck size={13} /> Verified by blood centre</span>
              ) : (
                <span className="hh-badge hh-badge-neutral"><Clock size={13} /> Awaiting verification</span>
              )}
            </div>
            <h2 style={{ margin: '8px 0 2px', fontSize: '1.25rem' }}>
              {r.unitsNeeded} unit{r.unitsNeeded > 1 ? 's' : ''} · {COMPONENT_LABELS[r.component]}
            </h2>
            <div className="hh-meta">
              <span><Building2 size={13} /> {r.hospitalName}</span>
              {r.areaLabel && <span><MapPin size={13} /> {r.areaLabel}</span>}
              <span>{timeAgo(r.createdAt)}</span>
            </div>
            {(r.patientFirstName || r.requiredDate) && (
              <div className="hh-meta">
                {r.patientFirstName && <span>Patient: {r.patientFirstName} {r.patientLastName}</span>}
                {r.attendeeFirstName && <span>Attendee: {r.attendeeFirstName} {r.attendeeLastName}</span>}
                {r.requiredDate && <span>Needed by {new Date(r.requiredDate).toLocaleDateString()}</span>}
              </div>
            )}
          </div>
        </div>

        <div style={{ marginTop: 18 }}>
          <div className="hh-between" style={{ fontSize: '0.86rem', marginBottom: 6 }}>
            <strong>{r.unitsFulfilled} of {r.unitsNeeded} units donated</strong>
            <span className="hh-muted">{counts.accepted} donor{counts.accepted === 1 ? '' : 's'} coming</span>
          </div>
          <div className="hh-progress"><span style={{ width: `${pct}%` }} /></div>
        </div>

        <div className="hh-tracker-stats">
          <div><strong>{counts.alerted}</strong><span>Alerted</span></div>
          <div><strong>{counts.accepted}</strong><span>Accepted</span></div>
          <div><strong>{counts.declined}</strong><span>Can't donate</span></div>
          <div><strong>{r.radiusKm} km</strong><span>Search radius</span></div>
        </div>
      </section>

      {r.flagged && !r.isVerified && (
        <div className="hh-alert hh-alert-warning">
          <AlertTriangle size={18} style={{ flexShrink: 0 }} />
          <span>Your note mentions money or a phone number, so this request stays with the nearest donors until a blood centre verifies it.</span>
        </div>
      )}

      {/* Waves */}
      <section className="hh-card hh-stack">
        <div className="hh-between">
          <div className="hh-row">
            <Radar size={18} color="var(--hh-primary)" />
            <strong>Donor search waves</strong>
          </div>
          {open && (
            <button
              type="button"
              className="hh-btn hh-btn-sm hh-btn-soft"
              disabled={!r.canExpand || act.isPending}
              onClick={() => act.mutate('expand')}
              title={r.canExpand ? 'Alert donors further away' : undefined}
            >
              <Radar size={14} /> Widen search
            </button>
          )}
        </div>
        <div className="hh-waves">
          {waveRadiiKm.map((km, i) => (
            <div
              key={km}
              className={`hh-wave ${i <= r.wave ? 'done' : ''} ${i === r.wave && open ? 'current' : ''} ${i > r.maxWave ? 'locked' : ''}`}
            >
              <span>{km} km</span>
            </div>
          ))}
        </div>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.82rem' }}>
          {!open
            ? 'Search closed.'
            : r.wave >= 4
              ? 'Searching the widest area (40 km).'
              : r.maxWave === 0
                ? 'Held at 3 km until a blood centre verifies it.'
                : 'Widens automatically to the next circle if not enough donors accept.'}
        </p>
      </section>

      {/* Accepted donors */}
      <section className="hh-card hh-stack">
        <strong>Donors who said yes</strong>
        {acceptedDonors.length === 0 ? (
          <p className="hh-muted" style={{ margin: 0, fontSize: '0.9rem' }}>
            {open ? 'Waiting for donors to answer…' : 'No donors accepted.'}
          </p>
        ) : (
          acceptedDonors.map((d) => (
            <div key={d.responseId} className="hh-donor-row">
              <span className="hh-avatar">{d.name.charAt(0).toUpperCase()}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="hh-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <strong>{d.name}</strong>
                  <span className="hh-badge hh-badge-danger">{d.bloodGroup}</span>
                  {d.verifiedDonor && (
                    <span className="hh-badge hh-badge-success"><ShieldCheck size={12} /> Verified donor</span>
                  )}
                </div>
                <div className="hh-meta">
                  <span><MapPin size={13} /> {d.locality} · {d.distanceKm} km</span>
                  <span>{d.sharesPhone ? d.phone : <><Lock size={12} /> Number private</>}</span>
                </div>
              </div>
              <div className="hh-row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {d.phone && (
                  <a href={`tel:${d.phone}`} className="hh-btn hh-btn-sm hh-btn-success">
                    <Phone size={14} /> Call
                  </a>
                )}
                {d.contactRequestId && (
                  <button
                    type="button"
                    className="hh-btn hh-btn-sm hh-btn-secondary"
                    onClick={() => setChat({ id: d.contactRequestId!, title: `${d.name} · ${r.hospitalName}` })}
                  >
                    <MessageCircle size={14} /> Chat
                  </button>
                )}
                <ReportBlock userId={d.donorId} bloodRequestId={r.id} label={d.name} />
              </div>
            </div>
          ))
        )}
      </section>

      {/* Nearby stock */}
      <section className="hh-card hh-stack">
        <div className="hh-between">
          <strong>Nearby blood centre stock</strong>
          <span className="hh-muted" style={{ fontSize: '0.78rem' }}>Only available units counted</span>
        </div>
        {nearbyStock.length === 0 ? (
          <p className="hh-muted" style={{ margin: 0, fontSize: '0.9rem' }}>No compatible stock within 40 km right now.</p>
        ) : (
          nearbyStock.map((s) => (
            <div key={s.organizationId} className="hh-donor-row">
              <span className="hh-icon-tile" style={{ width: 40, height: 40 }}>
                <Building2 size={18} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{s.name}</strong>
                <div className="hh-meta">
                  <span><MapPin size={13} /> {s.locality} · {s.distanceKm} km</span>
                  <span><Clock size={13} /> Updated {timeAgo(s.lastUpdated)}</span>
                </div>
                <div className="hh-chips" style={{ gap: 4, marginTop: 6 }}>
                  {s.groups.map((g) => (
                    <span key={g.bloodGroup} className="hh-badge hh-badge-neutral">{g.bloodGroup}: {g.units}</span>
                  ))}
                </div>
              </div>
              <a href={`tel:${s.publicPhone}`} className="hh-btn hh-btn-sm hh-btn-secondary">
                <Phone size={14} /> Call
              </a>
            </div>
          ))
        )}
      </section>

      {open && (
        <section className="hh-row" style={{ flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="hh-btn hh-btn-success"
            disabled={act.isPending}
            onClick={() => act.mutate('fulfil')}
          >
            <CheckCircle2 size={16} /> Got the blood — close request
          </button>
          {confirmCancel ? (
            <>
              <button type="button" className="hh-btn hh-btn-danger-outline" onClick={() => act.mutate('cancel')} disabled={act.isPending}>
                <XCircle size={16} /> Yes, cancel request
              </button>
              <button type="button" className="hh-btn hh-btn-secondary" onClick={() => setConfirmCancel(false)}>
                Keep it open
              </button>
            </>
          ) : (
            <button type="button" className="hh-btn hh-btn-secondary" onClick={() => setConfirmCancel(true)}>
              <XCircle size={16} /> Cancel request
            </button>
          )}
        </section>
      )}
      {act.isError && (
        <div className="hh-alert hh-alert-danger">
          {act.error instanceof ApiError ? act.error.message : 'Action failed.'}
        </div>
      )}

      <ChatDrawer requestId={chat?.id ?? null} title={chat?.title ?? ''} onClose={() => setChat(null)} />
    </div>
  );
}
