import { useMutation } from '@tanstack/react-query';
import { Ban, Flag, X } from 'lucide-react';
import { useState } from 'react';
import { apiFetch, ApiError } from '../api/client';

const REASONS = [
  { value: 'ASKED_FOR_MONEY', label: 'Asked for money' },
  { value: 'FAKE_REQUEST', label: 'Fake request' },
  { value: 'ABUSIVE', label: 'Abusive' },
  { value: 'SPAM', label: 'Spam' },
  { value: 'OTHER', label: 'Other' },
] as const;

export function ReportBlock({
  userId,
  bloodRequestId,
  label = 'this person',
  onBlocked,
}: {
  userId: string;
  bloodRequestId?: string;
  label?: string;
  onBlocked?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]['value']>('ASKED_FOR_MONEY');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [done, setDone] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: async () => {
      await apiFetch('/reports', {
        method: 'POST',
        body: JSON.stringify({ reportedUserId: userId, bloodRequestId, reason, details }),
      });
      if (alsoBlock) {
        await apiFetch('/blocks', { method: 'POST', body: JSON.stringify({ userId }) });
      }
    },
    onSuccess: () => {
      setDone(alsoBlock ? 'Reported and blocked.' : 'Reported. Our team will review it.');
      if (alsoBlock) onBlocked?.();
    },
  });

  if (done) return <span className="hh-badge hh-badge-neutral">{done}</span>;

  return (
    <>
      <button type="button" className="hh-btn hh-btn-sm hh-btn-danger-outline" onClick={() => setOpen(true)}>
        <Flag size={14} /> Report
      </button>
      {open && (
        <div className="hh-backdrop" onClick={() => setOpen(false)}>
          <div className="hh-modal hh-stack" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Report">
            <div className="hh-between">
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Report {label}</h2>
              <button type="button" className="hh-icon-btn" onClick={() => setOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <p className="hh-muted" style={{ margin: 0, fontSize: '0.86rem' }}>
              Blood is never sold on Hemohub. Report anyone who asks for money.
            </p>
            <div className="hh-chips">
              {REASONS.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  className={`hh-chip ${reason === r.value ? 'selected' : ''}`}
                  onClick={() => setReason(r.value)}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <textarea
              className="hh-textarea"
              placeholder="What happened? (optional)"
              value={details}
              maxLength={400}
              onChange={(e) => setDetails(e.target.value)}
            />
            <label className="hh-row" style={{ fontSize: '0.9rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />
              <Ban size={15} /> Also block — they can't contact or alert me again
            </label>
            {submit.isError && (
              <div className="hh-alert hh-alert-danger">
                {submit.error instanceof ApiError ? submit.error.message : 'Could not send report.'}
              </div>
            )}
            <button
              type="button"
              className="hh-btn hh-btn-primary"
              disabled={submit.isPending}
              onClick={() => submit.mutate()}
            >
              {submit.isPending ? 'Sending…' : 'Send report'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
