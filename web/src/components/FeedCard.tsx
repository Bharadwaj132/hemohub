import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BadgeCheck, CalendarDays, Lock, MapPin, Navigation, Phone, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';
import { COMPONENT_LABELS, timeAgo, type FeedItem } from '../api/types';
import { mapsUrl, shareRequest } from '../utils/share';
import { UrgencyBadge } from './DonorAlerts';

export function FeedCard({ item, signedIn, isDonor }: { item: FeedItem; signedIn: boolean; isDonor: boolean }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [choosing, setChoosing] = useState(false);
  const respond = useMutation({
    mutationFn: (action: 'SHARE' | 'PRIVATE') =>
      apiFetch(`/blood-requests/${item.id}/respond`, { method: 'POST', body: JSON.stringify({ action }) }),
    onSuccess: () => {
      setChoosing(false);
      void queryClient.invalidateQueries({ queryKey: ['feed'] });
      void queryClient.invalidateQueries({ queryKey: ['donor'] });
    },
  });
  const left = item.unitsNeeded - item.unitsFulfilled;
  const accepted = item.myStatus === 'ACCEPTED_SHARE' || item.myStatus === 'ACCEPTED_PRIVATE';
  const shareText = `${item.bloodGroup} ${COMPONENT_LABELS[item.component]} needed at ${item.hospitalName}. Can you help?`;

  return (
    <div className={`hh-request-card ${item.isSos ? 'is-sos' : ''}`}>
      <div className="hh-row" style={{ alignItems: 'flex-start', gap: 14 }}>
        <span className="hh-blood-drop">{item.bloodGroup}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="hh-between" style={{ gap: 6 }}>
            <strong>
              {left} unit{left > 1 ? 's' : ''} ({COMPONENT_LABELS[item.component]})
            </strong>
            <UrgencyBadge urgency={item.urgency} isSos={item.isSos} />
          </div>
          <div className="hh-meta">
            <span><MapPin size={13} /> {item.hospitalName} · {item.distanceKm} km</span>
            {item.requiredDate && (
              <span><CalendarDays size={13} /> {new Date(item.requiredDate).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
            )}
            <span>{timeAgo(item.createdAt)}</span>
            {item.isVerified && <span style={{ color: 'var(--hh-success)' }}><BadgeCheck size={13} /> Verified</span>}
          </div>
        </div>
      </div>

      <div className="hh-between" style={{ gap: 8 }}>
        <div className="hh-row" style={{ gap: 6 }}>
          <a className="hh-round-btn" href={mapsUrl(item.hospitalName, item.areaLabel)} target="_blank" rel="noopener noreferrer" aria-label="Directions">
            <Navigation size={15} />
          </a>
          <button type="button" className="hh-round-btn" aria-label="Share request" onClick={() => void shareRequest(item.id, shareText)}>
            <Share2 size={15} />
          </button>
        </div>

        {item.isMine ? (
          <Link to={`/requests/${item.id}`} className="hh-btn hh-btn-sm hh-btn-secondary">
            Track <ArrowRight size={14} />
          </Link>
        ) : accepted ? (
          <span className="hh-status-ok">Accepted</span>
        ) : item.canHelp === false ? (
          <span className="hh-muted" style={{ fontSize: '0.78rem' }}>Not your group</span>
        ) : choosing ? (
          <div className="hh-row" style={{ flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}>
            <button type="button" className="hh-btn hh-btn-sm hh-btn-primary" disabled={respond.isPending} onClick={() => respond.mutate('SHARE')}>
              <Phone size={14} /> Share number
            </button>
            <button type="button" className="hh-btn hh-btn-sm hh-btn-secondary" disabled={respond.isPending} onClick={() => respond.mutate('PRIVATE')}>
              <Lock size={14} /> Chat only
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="hh-btn hh-btn-sm hh-btn-accept"
            onClick={() => {
              if (!signedIn) navigate('/login', { state: { from: '/' } });
              else if (!isDonor) navigate('/register-donor');
              else setChoosing(true);
            }}
          >
            Accept
          </button>
        )}
      </div>
      {respond.isError && (
        <span style={{ color: 'var(--hh-danger)', fontSize: '0.8rem' }}>
          {respond.error instanceof ApiError ? respond.error.message : 'Could not respond.'}
        </span>
      )}
    </div>
  );
}
