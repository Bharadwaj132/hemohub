import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, CalendarDays, MapPin, Navigation, Share2 } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { COMPONENT_LABELS, timeAgo, type BloodComponent, type BloodGroup } from '../api/types';
import { UrgencyBadge } from '../components/DonorAlerts';
import { mapsUrl, shareRequest } from '../utils/share';
import { useAuth } from '../context/useAuth';

interface PublicRequest {
  id: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsNeeded: number;
  unitsFulfilled: number;
  urgency: string;
  isSos: boolean;
  hospitalName: string;
  areaLabel: string;
  requiredDate: string | null;
  isVerified: boolean;
  status: string;
  createdAt: string;
}

/** Shareable page for people not on Hemohub yet. Shows the need, never the requester. */
export function PublicRequestPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ['public-request', id],
    queryFn: () => apiFetch<{ request: PublicRequest }>(`/blood-requests/${id}/public`),
  });

  if (q.isPending) return <div className="hh-card hh-page-narrow">Loading…</div>;
  if (q.isError || !q.data) {
    return (
      <div className="hh-card hh-empty">
        <p>This request is not available.</p>
        <Link to="/" className="hh-btn hh-btn-secondary">Go home</Link>
      </div>
    );
  }
  const r = q.data.request;
  const left = r.unitsNeeded - r.unitsFulfilled;
  const open = r.status === 'OPEN';

  return (
    <div className="hh-page-narrow hh-stack" style={{ gap: 16 }}>
      <section className={`hh-tracker-hero ${r.isSos ? 'is-sos' : ''}`} style={{ textAlign: 'center' }}>
        <span className="hh-blood-drop hh-blood-drop-lg" style={{ margin: '0 auto' }}>{r.bloodGroup}</span>
        <h1 style={{ margin: '12px 0 4px', fontSize: '1.5rem' }}>
          {open ? `${left} unit${left > 1 ? 's' : ''} of ${COMPONENT_LABELS[r.component]} needed` : 'This request is closed'}
        </h1>
        <div className="hh-meta" style={{ justifyContent: 'center' }}>
          <span><MapPin size={13} /> {r.hospitalName}{r.areaLabel ? `, ${r.areaLabel}` : ''}</span>
          {r.requiredDate && <span><CalendarDays size={13} /> {new Date(r.requiredDate).toLocaleDateString()}</span>}
          <span>{timeAgo(r.createdAt)}</span>
        </div>
        <div className="hh-row" style={{ justifyContent: 'center', gap: 8, marginTop: 10 }}>
          <UrgencyBadge urgency={r.urgency} isSos={r.isSos} />
          {r.isVerified && <span className="hh-badge hh-badge-success"><BadgeCheck size={13} /> Verified</span>}
        </div>
      </section>

      {open && (
        <div className="hh-stack" style={{ gap: 10 }}>
          <Link to={user?.hasDonorProfile ? '/' : '/register-donor'} className="hh-btn hh-btn-lg hh-btn-primary">
            I can donate
          </Link>
          <div className="hh-row" style={{ gap: 10 }}>
            <a href={mapsUrl(r.hospitalName, r.areaLabel)} target="_blank" rel="noopener noreferrer" className="hh-btn hh-btn-secondary" style={{ flex: 1 }}>
              <Navigation size={16} /> Directions
            </a>
            <button
              type="button"
              className="hh-btn hh-btn-secondary"
              style={{ flex: 1 }}
              onClick={() => void shareRequest(r.id, `${r.bloodGroup} blood needed at ${r.hospitalName}. Can you help?`)}
            >
              <Share2 size={16} /> Share
            </button>
          </div>
          <p className="hh-muted" style={{ textAlign: 'center', fontSize: '0.82rem', margin: 0 }}>
            Never pay for blood. Contact details are shared only after a donor accepts.
          </p>
        </div>
      )}
    </div>
  );
}
