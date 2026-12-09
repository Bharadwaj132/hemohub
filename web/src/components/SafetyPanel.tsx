import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Flag, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../api/client';
import {
  formatTimeAgo,
  translateFlagReason,
  translateReportReason,
  translateStatus,
} from '../i18n/format';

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

/** Super admin: user reports (anti-broker) and requests flagged for money or phone numbers. */
export function SafetyPanel() {
  const { t } = useTranslation();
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
          <h2 style={{ margin: 0, fontSize: '1.12rem' }}>{t('safety.userReportsTitle')}</h2>
        </div>
        {reports.length === 0 ? (
          <p className="hh-muted" style={{ margin: 0 }}>{t('safety.noReports')}</p>
        ) : (
          reports.map((r) => (
            <div key={r.id} className="hh-card-tinted hh-stack" style={{ gap: 6, padding: 14 }}>
              <div className="hh-between">
                <strong>{r.reportedName}</strong>
                <span className={`hh-badge ${r.status === 'OPEN' ? 'hh-badge-warning' : 'hh-badge-neutral'}`}>
                  {translateStatus(r.status, t)}
                </span>
              </div>
              <div className="hh-meta">
                <span>{translateReportReason(r.reason, t)}</span>
                <span>{t('safety.byPrefix', { name: r.reporterName })}</span>
                <span>{formatTimeAgo(r.createdAt, t)}</span>
                {r.reportCount > 1 && (
                  <span style={{ color: 'var(--hh-danger)' }}>
                    {t('safety.reportsTotal', { count: r.reportCount })}
                  </span>
                )}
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
                    {t('safety.dismissBtn')}
                  </button>
                  <button
                    type="button"
                    className="hh-btn hh-btn-sm hh-btn-danger-outline"
                    disabled={resolve.isPending}
                    onClick={() => resolve.mutate({ id: r.id, suspendUser: true })}
                  >
                    <ShieldAlert size={14} /> {t('safety.suspendBtn')}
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
          <h2 style={{ margin: 0, fontSize: '1.12rem' }}>{t('safety.flaggedTitle')}</h2>
        </div>
        <p className="hh-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
          {t('safety.flaggedSubtitle')}
        </p>
        {flagged.length === 0 ? (
          <p className="hh-muted" style={{ margin: 0 }}>{t('safety.nothingFlagged')}</p>
        ) : (
          flagged.map((f) => (
            <div key={f.id} className="hh-card-tinted" style={{ padding: 14 }}>
              <div className="hh-between">
                <strong>{f.bloodGroup} · {f.hospitalName}</strong>
                <span className={`hh-badge ${f.isVerified ? 'hh-badge-success' : 'hh-badge-warning'}`}>
                  {f.isVerified ? t('common.verified') : translateStatus(f.status, t)}
                </span>
              </div>
              <div className="hh-meta">
                <span>{f.flagReasons.map((reason) => translateFlagReason(reason, t)).join(', ')}</span>
                <span>{formatTimeAgo(f.createdAt, t)}</span>
              </div>
              {f.notes && <div style={{ fontSize: '0.86rem', marginTop: 4 }}>“{f.notes}”</div>}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
