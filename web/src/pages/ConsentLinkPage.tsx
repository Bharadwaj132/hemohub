import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, ShieldCheck, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams, Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { translateApiError, translateStatus, translateUrgency } from '../i18n/format';

export function ConsentLinkPage() {
  const { t } = useTranslation();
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
    return <div className="hh-card">{t('consentLink.loading')}</div>;
  }

  if (detailQuery.isError || !detailQuery.data?.request) {
    return (
      <div className="hh-card" style={{ maxWidth: 560, margin: '24px auto' }}>
        <h1 style={{ marginTop: 0 }}>{t('consentLink.invalidTitle')}</h1>
        <p className="hh-muted">
          {translateApiError(detailQuery.error, t, 'errors.consentInvalid')}
        </p>
        <Link to="/" className="hh-btn hh-btn-primary">
          {t('common.goHome')}
        </Link>
      </div>
    );
  }

  const req = detailQuery.data.request;

  return (
    <div className="hh-card hh-stack" style={{ maxWidth: 580, margin: '12px auto', padding: 24 }}>
      <div className="hh-row">
        <ShieldCheck size={24} color="var(--hh-primary)" />
        <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{t('consentLink.title')}</h1>
      </div>

      <div className="hh-alert hh-alert-info">
        <Lock size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>
          {t('consentLink.privacyNoteBefore')} <strong>{t('consentLink.privacyNoteOnlyWith', { name: req.seekerName })}</strong>{' '}
          {t('consentLink.privacyNoteAfter')}
        </span>
      </div>

      <div className="hh-card-tinted hh-stack" style={{ gap: 8 }}>
        <div className="hh-between">
          <span className="hh-blood-pill">{req.bloodGroup}</span>
          <span className="hh-badge hh-badge-warning">{translateUrgency(req.urgency, undefined, t)}</span>
        </div>
        <div>
          <strong>{t('consentLink.requester')}</strong> {req.seekerName}
        </div>
        <div>
          <strong>{t('consentLink.hospitalLocation')}</strong> {req.hospitalName} ({req.areaLabel || req.donorLocality})
        </div>
        <div>
          <strong>{t('consentLink.unitsNeeded')}</strong> {t('common.unitCount', { count: req.unitsNeeded })}
        </div>
        {req.notes && (
          <div>
            <strong>{t('consentLink.notes')}</strong> {req.notes}
          </div>
        )}
        <div>
          <strong>{t('consentLink.currentStatus')}</strong>{' '}
          <span className="hh-badge hh-badge-neutral">{translateStatus(req.status, t)}</span>
        </div>
      </div>

      {respondMutation.isError && (
        <div className="hh-alert hh-alert-danger">
          {translateApiError(respondMutation.error, t, 'errors.respondGeneric')}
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
            <CheckCircle2 size={18} /> {t('consentLink.approveBtn')}
          </button>
          <button
            type="button"
            className="hh-btn hh-btn-danger-outline"
            disabled={respondMutation.isPending}
            onClick={() => respondMutation.mutate('REJECT')}
          >
            <XCircle size={18} /> {t('consentLink.declineBtn')}
          </button>
        </div>
      ) : (
        <div className="hh-alert hh-alert-success hh-between">
          <span>
            {t('consentLink.decisionRecorded')} <strong>{translateStatus(req.status, t)}</strong>.
          </span>
          <Link to="/donor" className="hh-btn hh-btn-sm hh-btn-primary">
            {t('consentLink.openDonorHub')}
          </Link>
        </div>
      )}
    </div>
  );
}
