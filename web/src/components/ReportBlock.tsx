import { useMutation } from '@tanstack/react-query';
import { Ban, Flag, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../api/client';
import { translateApiError, translateReportReason } from '../i18n/format';

const REASON_VALUES = ['ASKED_FOR_MONEY', 'FAKE_REQUEST', 'ABUSIVE', 'SPAM', 'OTHER'] as const;

export function ReportBlock({
  userId,
  bloodRequestId,
  label,
  onBlocked,
}: {
  userId: string;
  bloodRequestId?: string;
  label?: string;
  onBlocked?: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASON_VALUES)[number]>('ASKED_FOR_MONEY');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [doneMode, setDoneMode] = useState<'blocked' | 'reported' | null>(null);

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
      setDoneMode(alsoBlock ? 'blocked' : 'reported');
      if (alsoBlock) onBlocked?.();
    },
  });

  if (doneMode) {
    return (
      <span className="hh-badge hh-badge-neutral">
        {doneMode === 'blocked' ? t('report.doneBlocked') : t('report.doneReported')}
      </span>
    );
  }

  return (
    <>
      <button type="button" className="hh-btn hh-btn-sm hh-btn-danger-outline" onClick={() => setOpen(true)}>
        <Flag size={14} /> {t('report.button')}
      </button>
      {open && (
        <div className="hh-backdrop" onClick={() => setOpen(false)}>
          <div className="hh-modal hh-stack" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t('report.modalAria')}>
            <div className="hh-between">
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
                {t('report.modalTitle', { label: label ?? t('report.defaultTarget') })}
              </h2>
              <button type="button" className="hh-icon-btn" onClick={() => setOpen(false)} aria-label={t('common.close')}>
                <X size={16} />
              </button>
            </div>
            <p className="hh-muted" style={{ margin: 0, fontSize: '0.86rem' }}>
              {t('report.subtitle')}
            </p>
            <div className="hh-chips">
              {REASON_VALUES.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`hh-chip ${reason === r ? 'selected' : ''}`}
                  onClick={() => setReason(r)}
                >
                  {translateReportReason(r, t)}
                </button>
              ))}
            </div>
            <textarea
              className="hh-textarea"
              placeholder={t('report.detailsPlaceholder')}
              value={details}
              maxLength={400}
              onChange={(e) => setDetails(e.target.value)}
            />
            <label className="hh-row" style={{ fontSize: '0.9rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />
              <Ban size={15} /> {t('report.alsoBlock')}
            </label>
            {submit.isError && (
              <div className="hh-alert hh-alert-danger">
                {translateApiError(submit.error, t, 'errors.sendReport')}
              </div>
            )}
            <button
              type="button"
              className="hh-btn hh-btn-primary"
              disabled={submit.isPending}
              onClick={() => submit.mutate()}
            >
              {submit.isPending ? t('common.sending') : t('report.sendBtn')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
