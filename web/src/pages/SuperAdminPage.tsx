import { SafetyPanel } from '../components/SafetyPanel';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle2, PlusCircle, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/useAuth';
import { getDateLocale, translateApiError, translateOrgKind } from '../i18n/format';
import { getDefaultDashboardForUser, isSuperAdminUser } from '../utils/roles';

interface AdminOrgRow {
  id: string;
  name: string;
  kind: string;
  locality: string;
  city: string;
  public_phone: string;
  is_verified: boolean;
  total_units: number;
  admins: Array<{ user_id: string; phone: string; full_name: string; role: string }>;
}

export function SuperAdminPage() {
  const { t, i18n } = useTranslation();
  const locale = getDateLocale(i18n.language);
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const isSuperAdmin = isSuperAdminUser(user);

  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () =>
      apiFetch<{
        metrics: {
          organizations: number;
          totalInventoryUnits: number;
          totalDonors: number;
          eligibleAvailableDonors: number;
          verifiedDonations: number;
          contactRequests: Record<string, number>;
        };
        auditLogs: Array<{
          id: string;
          action: string;
          target_type: string;
          actor_label: string;
          created_at: string;
        }>;
      }>('/admin/overview'),
    enabled: isSuperAdmin,
  });

  const orgsQuery = useQuery({
    queryKey: ['admin', 'orgs'],
    queryFn: () => apiFetch<{ organizations: AdminOrgRow[] }>('/admin/organizations'),
    enabled: isSuperAdmin,
  });

  // Create org form
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'BLOOD_BANK' | 'HOSPITAL_BLOOD_CENTRE'>('BLOOD_BANK');
  const [address, setAddress] = useState('');
  const [locality, setLocality] = useState('Kondapur');
  const [city, setCity] = useState('Hyderabad');
  const [publicPhone, setPublicPhone] = useState('');
  const [createdOrgName, setCreatedOrgName] = useState<string | null>(null);
  const [orgErr, setOrgErr] = useState<string | null>(null);

  const createOrg = useMutation({
    mutationFn: () =>
      apiFetch('/admin/organizations', {
        method: 'POST',
        body: JSON.stringify({ name, kind, address, locality, city, publicPhone }),
      }),
    onSuccess: () => {
      setOrgErr(null);
      setCreatedOrgName(name);
      setName('');
      setAddress('');
      setPublicPhone('');
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      void queryClient.invalidateQueries({ queryKey: ['search'] });
    },
    onError: (err) => {
      setCreatedOrgName(null);
      setOrgErr(translateApiError(err, t, 'errors.createOrg'));
    },
  });

  // Assign Org Admin
  const [assignOrgId, setAssignOrgId] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminName, setAdminName] = useState('');
  const [assignedPhone, setAssignedPhone] = useState<string | null>(null);
  const [assignErr, setAssignErr] = useState<string | null>(null);

  const assignAdmin = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/organizations/${assignOrgId}/admins`, {
        method: 'POST',
        body: JSON.stringify({ phone: adminPhone, fullName: adminName }),
      }),
    onSuccess: () => {
      setAssignErr(null);
      setAssignedPhone(adminPhone);
      setAdminPhone('');
      setAdminName('');
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err) => {
      setAssignedPhone(null);
      setAssignErr(translateApiError(err, t, 'errors.assignAdmin'));
    },
  });

  const removeAdmin = useMutation({
    mutationFn: ({ orgId, userId }: { orgId: string; userId: string }) =>
      apiFetch(`/admin/organizations/${orgId}/admins/${userId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
  });

  if (!user) {
    return (
      <div className="hh-card" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
        <h1 style={{ marginTop: 0 }}>{t('admin.title')}</h1>
        <p className="hh-muted">{t('admin.signInGate')}</p>
        <Link to="/login" state={{ from: '/admin', role: 'SUPER_ADMIN' }} className="hh-btn hh-btn-primary">
          {t('admin.signInBtn')}
        </Link>
      </div>
    );
  }

  if (!isSuperAdmin) {
    return (
      <div className="hh-card hh-stack" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
        <h1 style={{ margin: 0 }}>{t('admin.title')}</h1>
        <p className="hh-muted" style={{ margin: 0 }}>{t('admin.accessDenied')}</p>
        <div className="hh-row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to={getDefaultDashboardForUser(user)} className="hh-btn hh-btn-primary">
            {t('common.backToDashboard')}
          </Link>
          <Link to="/login" state={{ from: '/admin', role: 'SUPER_ADMIN' }} className="hh-btn hh-btn-secondary">
            {t('admin.signInBtn')}
          </Link>
        </div>
      </div>
    );
  }

  const m = overviewQuery.data?.metrics;

  return (
    <div className="hh-stack" style={{ gap: 20 }}>
      <div className="hh-row">
        <ShieldCheck size={24} color="var(--hh-primary)" />
        <h1 style={{ margin: 0, fontSize: '1.55rem' }}>{t('admin.title')}</h1>
      </div>

      {m && (
        <div className="hh-stats-grid">
          <div className="hh-card-tinted">
            <div className="hh-muted" style={{ fontSize: '0.84rem' }}>{t('admin.metricOrgs')}</div>
            <div style={{ fontSize: '1.7rem', fontWeight: 700 }}>{m.organizations}</div>
          </div>
          <div className="hh-card-tinted">
            <div className="hh-muted" style={{ fontSize: '0.84rem' }}>{t('admin.metricUnits')}</div>
            <div style={{ fontSize: '1.7rem', fontWeight: 700 }}>{m.totalInventoryUnits}</div>
          </div>
          <div className="hh-card-tinted">
            <div className="hh-muted" style={{ fontSize: '0.84rem' }}>{t('admin.metricDonors')}</div>
            <div style={{ fontSize: '1.7rem', fontWeight: 700 }}>
              {m.eligibleAvailableDonors} / {m.totalDonors}
            </div>
          </div>
        </div>
      )}

      <SafetyPanel />

      <div className="hh-grid-2" style={{ alignItems: 'start' }}>
        <section className="hh-card hh-stack">
          <h2 style={{ margin: 0, fontSize: '1.12rem' }}>{t('admin.createOrgTitle')}</h2>
          {createdOrgName && (
            <div className="hh-alert hh-alert-success">
              {t('admin.orgCreatedMsg', { name: createdOrgName })}
            </div>
          )}
          {orgErr && <div className="hh-alert hh-alert-danger">{orgErr}</div>}

          <form
            className="hh-stack"
            onSubmit={(e) => {
              e.preventDefault();
              createOrg.mutate();
            }}
          >
            <div>
              <label className="hh-label" htmlFor="org-name">
                {t('admin.orgNameLabel')}
              </label>
              <input
                id="org-name"
                type="text"
                className="hh-input"
                placeholder={t('admin.orgNamePlaceholder')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="hh-grid-2">
              <div>
                <label className="hh-label" htmlFor="org-kind">
                  {t('admin.typeLabel')}
                </label>
                <select
                  id="org-kind"
                  className="hh-select"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as 'BLOOD_BANK' | 'HOSPITAL_BLOOD_CENTRE')}
                >
                  <option value="BLOOD_BANK">{translateOrgKind('BLOOD_BANK', t)}</option>
                  <option value="HOSPITAL_BLOOD_CENTRE">{translateOrgKind('HOSPITAL_BLOOD_CENTRE', t)}</option>
                </select>
              </div>
              <div>
                <label className="hh-label" htmlFor="org-phone">
                  {t('admin.publicPhoneLabel')}
                </label>
                <input
                  id="org-phone"
                  type="tel"
                  className="hh-input"
                  placeholder="+914012345678"
                  value={publicPhone}
                  onChange={(e) => setPublicPhone(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="hh-grid-2">
              <div>
                <label className="hh-label" htmlFor="org-locality">
                  {t('admin.localityLabel')}
                </label>
                <input
                  id="org-locality"
                  type="text"
                  className="hh-input"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="hh-label" htmlFor="org-city">
                  {t('admin.cityLabel')}
                </label>
                <input
                  id="org-city"
                  type="text"
                  className="hh-input"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label className="hh-label" htmlFor="org-addr">
                {t('admin.addressLabel')}
              </label>
              <input
                id="org-addr"
                type="text"
                className="hh-input"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="hh-btn hh-btn-primary" disabled={createOrg.isPending}>
              <PlusCircle size={16} /> {t('admin.createOrgBtn')}
            </button>
          </form>
        </section>

        <section className="hh-card hh-stack">
          <h2 style={{ margin: 0, fontSize: '1.12rem' }}>{t('admin.assignAdminTitle')}</h2>
          {assignedPhone && (
            <div className="hh-alert hh-alert-success">
              {t('admin.adminAssignedMsg', { phone: assignedPhone })}
            </div>
          )}
          {assignErr && <div className="hh-alert hh-alert-danger">{assignErr}</div>}

          <form
            className="hh-stack"
            onSubmit={(e) => {
              e.preventDefault();
              assignAdmin.mutate();
            }}
          >
            <div>
              <label className="hh-label" htmlFor="assign-org">
                {t('admin.targetOrgLabel')}
              </label>
              <select
                id="assign-org"
                className="hh-select"
                value={assignOrgId}
                onChange={(e) => setAssignOrgId(e.target.value)}
                required
              >
                <option value="">{t('admin.selectOrgOption')}</option>
                {(orgsQuery.data?.organizations ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.locality})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="hh-label" htmlFor="assign-phone">
                {t('admin.adminPhoneLabel')}
              </label>
              <input
                id="assign-phone"
                type="tel"
                className="hh-input"
                placeholder="e.g. 9000000002"
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="hh-label" htmlFor="assign-name">
                {t('admin.adminNameLabel')}
              </label>
              <input
                id="assign-name"
                type="text"
                className="hh-input"
                placeholder={t('admin.adminNamePlaceholder')}
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
              />
            </div>

            <button type="submit" className="hh-btn hh-btn-primary" disabled={assignAdmin.isPending || !assignOrgId}>
              <UserPlus size={16} /> {t('admin.assignAdminBtn')}
            </button>
          </form>
        </section>
      </div>

      <section className="hh-card hh-stack">
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('admin.orgsTableTitle')}</h2>
        <div className="hh-table-wrap">
          <table className="hh-table">
            <thead>
              <tr>
                <th>{t('admin.colOrg')}</th>
                <th>{t('admin.colLocation')}</th>
                <th>{t('admin.colPublicPhone')}</th>
                <th>{t('admin.colStock')}</th>
                <th>{t('admin.colAdmins')}</th>
              </tr>
            </thead>
            <tbody>
              {(orgsQuery.data?.organizations ?? []).map((org) => (
                <tr key={org.id}>
                  <td>
                    <div className="hh-row" style={{ gap: 6 }}>
                      <Building2 size={15} color="var(--hh-primary)" />
                      <strong>{org.name}</strong>
                    </div>
                    {org.is_verified && (
                      <span className="hh-badge hh-badge-success" style={{ marginTop: 4 }}>
                        <CheckCircle2 size={12} /> {t('common.verified')}
                      </span>
                    )}
                  </td>
                  <td>{org.locality}, {org.city}</td>
                  <td>{org.public_phone}</td>
                  <td><strong>{t('common.unitCount', { count: org.total_units })}</strong></td>
                  <td>
                    {org.admins.length === 0 ? (
                      <span className="hh-muted">{t('admin.noneAssigned')}</span>
                    ) : (
                      <div className="hh-stack" style={{ gap: 4 }}>
                        {org.admins.map((a) => (
                          <div key={a.user_id} className="hh-row" style={{ fontSize: '0.84rem', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                            <span>
                              {a.full_name || t('admin.defaultAdminName')} ({a.phone})
                            </span>
                            <button
                              type="button"
                              className="hh-btn hh-btn-sm hh-btn-secondary"
                              aria-label={t('admin.removeAdminAria', { phone: a.phone })}
                              onClick={() => removeAdmin.mutate({ orgId: org.id, userId: a.user_id })}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="hh-card hh-stack">
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('admin.auditTitle')}</h2>
        <div className="hh-table-wrap">
          <table className="hh-table">
            <thead>
              <tr>
                <th>{t('admin.colTimestamp')}</th>
                <th>{t('admin.colActor')}</th>
                <th>{t('admin.colAction')}</th>
                <th>{t('admin.colTarget')}</th>
              </tr>
            </thead>
            <tbody>
              {(overviewQuery.data?.auditLogs ?? []).map((log) => (
                <tr key={log.id}>
                  <td>{new Date(log.created_at).toLocaleString(locale)}</td>
                  <td>{log.actor_label}</td>
                  <td><code>{log.action}</code></td>
                  <td>{log.target_type}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
