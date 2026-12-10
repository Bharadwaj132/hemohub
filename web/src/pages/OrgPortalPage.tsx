import { OrgRequestsPanel } from '../components/OrgRequestsPanel';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Calendar, Camera, Minus, Plus, QrCode, Save } from 'lucide-react';
import QrScanner from 'qr-scanner';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { BLOOD_GROUPS, COMPONENTS, type BloodComponent, type BloodGroup } from '../api/types';
import { useAuth } from '../context/useAuth';
import { translateApiError, translateComponent } from '../i18n/format';
import { getDefaultDashboardForUser, isOrgAdminUser } from '../utils/roles';

interface OrgSummary {
  id: string;
  name: string;
  kind: string;
  locality: string;
  city: string;
  public_phone: string;
}

interface InventoryRow {
  id: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsAvailable: number;
  lowStockThreshold: number;
  isLow: boolean;
  updatedAt: string;
}

export function OrgPortalPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const hasOrgAccess = isOrgAdminUser(user);

  const orgsQuery = useQuery({
    queryKey: ['org-admin', 'orgs'],
    queryFn: () => apiFetch<{ organizations: OrgSummary[] }>('/org-admin/organizations'),
    enabled: hasOrgAccess,
  });

  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  useEffect(() => {
    if (!selectedOrgId && (orgsQuery.data?.organizations?.length ?? 0) > 0) {
      setSelectedOrgId(orgsQuery.data!.organizations[0].id);
    }
  }, [orgsQuery.data, selectedOrgId]);

  const inventoryQuery = useQuery({
    queryKey: ['org-admin', 'inventory', selectedOrgId],
    queryFn: () =>
      apiFetch<{ organization: OrgSummary; inventory: InventoryRow[] }>(
        `/org-admin/organizations/${selectedOrgId}/inventory`,
      ),
    enabled: Boolean(selectedOrgId),
  });

  const [draftUnits, setDraftUnits] = useState<Record<string, number>>({});
  const [selectedComponent, setSelectedComponent] = useState<BloodComponent>('WB');
  const [invSaved, setInvSaved] = useState(false);

  useEffect(() => {
    if (inventoryQuery.data?.inventory) {
      const map: Record<string, number> = {};
      for (const row of inventoryQuery.data.inventory) {
        map[`${row.bloodGroup}|${row.component}`] = row.unitsAvailable;
      }
      setDraftUnits(map);
    }
  }, [inventoryQuery.data?.inventory]);

  const saveInventory = useMutation({
    mutationFn: () => {
      const updates = BLOOD_GROUPS.map((bg) => ({
        bloodGroup: bg,
        component: selectedComponent,
        unitsAvailable: draftUnits[`${bg}|${selectedComponent}`] ?? 0,
      }));
      return apiFetch(`/org-admin/organizations/${selectedOrgId}/inventory`, {
        method: 'PUT',
        body: JSON.stringify({ updates }),
      });
    },
    onSuccess: () => {
      setInvSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['org-admin', 'inventory', selectedOrgId] });
      void queryClient.invalidateQueries({ queryKey: ['search'] });
    },
  });

  // QR Donation Recording
  const [codeOrToken, setCodeOrToken] = useState('');
  const [addToInv, setAddToInv] = useState(true);
  const [donationSuccess, setDonationSuccess] = useState<{ bloodGroup: string; count: number } | null>(null);
  const [donationError, setDonationError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scannerRef = useRef<QrScanner | null>(null);

  const recordDonation = useMutation({
    mutationFn: (value: string) =>
      apiFetch<{ bloodGroup: string; newDonationCount: number; starsCount: number }>(
        `/org-admin/organizations/${selectedOrgId}/donations/record`,
        {
          method: 'POST',
          body: JSON.stringify({
            codeOrToken: value,
            component: selectedComponent,
            addToInventory: addToInv,
          }),
        },
      ),
    onSuccess: (res) => {
      setDonationError(null);
      setCodeOrToken('');
      setDonationSuccess({ bloodGroup: res.bloodGroup, count: res.newDonationCount });
      void queryClient.invalidateQueries({ queryKey: ['org-admin', 'inventory', selectedOrgId] });
      void queryClient.invalidateQueries({ queryKey: ['search'] });
    },
    onError: (err) => {
      setDonationSuccess(null);
      setDonationError(translateApiError(err, t, 'errors.verifyPass'));
    },
  });

  useEffect(() => {
    if (!scanning || !videoRef.current) return;
    const scanner = new QrScanner(
      videoRef.current,
      (result) => {
        setCodeOrToken(result.data);
        setScanning(false);
      },
      { highlightScanRegion: true },
    );
    scannerRef.current = scanner;
    scanner.start().catch(() => {
      setScanning(false);
      setDonationError(t('errors.cameraUnavailable'));
    });
    return () => {
      scanner.stop();
      scanner.destroy();
    };
  }, [scanning, t]);

  // Create Blood Camp
  const [campTitle, setCampTitle] = useState('');
  const [campDate, setCampDate] = useState('');
  const [campNotifiedCount, setCampNotifiedCount] = useState<number | null>(null);
  const createCamp = useMutation({
    mutationFn: () => {
      const start = new Date(`${campDate}T09:00:00+05:30`);
      const end = new Date(`${campDate}T15:00:00+05:30`);
      return apiFetch<{ notifiedCount: number }>(
        `/org-admin/organizations/${selectedOrgId}/camps`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: campTitle,
            startsAt: start.toISOString(),
            endsAt: end.toISOString(),
            description: t('org.campDefaultDesc'),
          }),
        },
      );
    },
    onSuccess: (res) => {
      setCampTitle('');
      setCampNotifiedCount(res.notifiedCount);
      void queryClient.invalidateQueries({ queryKey: ['camps'] });
    },
  });

  if (!user) {
    return (
      <div className="hh-card" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
        <h1 style={{ marginTop: 0 }}>{t('org.title')}</h1>
        <p className="hh-muted">{t('org.signInGate')}</p>
        <Link to="/login" state={{ from: '/org', role: 'ORG_ADMIN' }} className="hh-btn hh-btn-primary">
          {t('nav.signIn')}
        </Link>
      </div>
    );
  }

  if (!hasOrgAccess) {
    return (
      <div className="hh-card hh-stack" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
        <h1 style={{ margin: 0 }}>{t('org.title')}</h1>
        <p className="hh-muted" style={{ margin: 0 }}>{t('org.accessDenied')}</p>
        <div className="hh-row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to={getDefaultDashboardForUser(user)} className="hh-btn hh-btn-primary">
            {t('common.backToDashboard')}
          </Link>
          <Link to="/login" state={{ from: '/org', role: 'ORG_ADMIN' }} className="hh-btn hh-btn-secondary">
            {t('nav.signIn')}
          </Link>
        </div>
      </div>
    );
  }

  const orgs = orgsQuery.data?.organizations ?? [];
  if (!orgsQuery.isPending && orgs.length === 0) {
    return (
      <div className="hh-card" style={{ maxWidth: 580, margin: '24px auto' }}>
        <h1 style={{ marginTop: 0 }}>{t('org.title')}</h1>
        <p className="hh-muted">
          {t('org.noOrgAssigned', { phone: user.phone })}
        </p>
      </div>
    );
  }

  return (
    <div className="hh-stack" style={{ gap: 20 }}>
      <div className="hh-between">
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '1.55rem' }}>{t('org.title')}</h1>
          {orgs.length > 1 && (
            <p className="hh-muted" style={{ margin: 0 }}>
              {t('org.multiOrgHint', { count: orgs.length })}
            </p>
          )}
        </div>

        <div style={{ minWidth: 'min(290px, 100%)', width: '100%', maxWidth: 360 }}>
          <label className="hh-label" htmlFor="org-switcher">
            {t('org.selectOrg')}
          </label>
          <select
            id="org-switcher"
            className="hh-select"
            value={selectedOrgId}
            onChange={(e) => {
              setSelectedOrgId(e.target.value);
              setInvSaved(false);
              setDonationSuccess(null);
              setDonationError(null);
              setCampNotifiedCount(null);
            }}
          >
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.locality})
              </option>
            ))}
          </select>
        </div>
      </div>

      {orgs.length > 1 && (
        <div className="hh-chips">
          {orgs.map((o) => (
            <button
              key={o.id}
              type="button"
              className={`hh-chip ${selectedOrgId === o.id ? 'selected' : ''}`}
              onClick={() => {
                setSelectedOrgId(o.id);
                setInvSaved(false);
                setDonationSuccess(null);
                setDonationError(null);
                setCampNotifiedCount(null);
              }}
            >
              <Building2 size={14} /> {o.name}
            </button>
          ))}
        </div>
      )}

      {selectedOrgId && <OrgRequestsPanel orgId={selectedOrgId} />}

      <section className="hh-card hh-stack">
        <div className="hh-between">
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('org.inventoryTitle')}</h2>
          <div className="hh-chips">
            {COMPONENTS.map((comp) => (
              <button
                key={comp}
                type="button"
                className={`hh-chip ${selectedComponent === comp ? 'selected' : ''}`}
                onClick={() => setSelectedComponent(comp)}
              >
                {translateComponent(comp, t)}
              </button>
            ))}
          </div>
        </div>

        {invSaved && <div className="hh-alert hh-alert-success">{t('org.inventorySavedMsg')}</div>}

        <div className="hh-grid-2">
          {BLOOD_GROUPS.map((bg) => {
            const key = `${bg}|${selectedComponent}`;
            const val = draftUnits[key] ?? 0;
            const compLabel = translateComponent(selectedComponent, t);
            return (
              <div key={key} className="hh-card-tinted hh-between" style={{ padding: '12px 14px' }}>
                <div className="hh-row">
                  <span className="hh-blood-pill">{bg}</span>
                  <div>
                    <strong>{compLabel}</strong>
                    <div className="hh-muted" style={{ fontSize: '0.8rem' }}>
                      {val <= 3 ? t('org.lowStockAlert') : t('org.healthyStock')}
                    </div>
                  </div>
                </div>

                <div className="hh-row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="hh-icon-btn"
                    aria-label={t('org.decreaseAria', { group: bg })}
                    onClick={() =>
                      setDraftUnits((prev) => ({ ...prev, [key]: Math.max(0, (prev[key] ?? 0) - 1) }))
                    }
                  >
                    <Minus size={16} />
                  </button>
                  <input
                    type="number"
                    min={0}
                    aria-label={t('org.unitsAria', { group: bg, component: compLabel })}
                    className="hh-input"
                    style={{ width: 72, textAlign: 'center', fontWeight: 700 }}
                    value={val}
                    onChange={(e) =>
                      setDraftUnits((prev) => ({
                        ...prev,
                        [key]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                  />
                  <button
                    type="button"
                    className="hh-icon-btn"
                    aria-label={t('org.increaseAria', { group: bg })}
                    onClick={() =>
                      setDraftUnits((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }))
                    }
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div>
          <button
            type="button"
            className="hh-btn hh-btn-primary"
            onClick={() => saveInventory.mutate()}
            disabled={saveInventory.isPending || !selectedOrgId}
          >
            <Save size={16} /> {saveInventory.isPending ? t('common.saving') : t('org.saveInventory')}
          </button>
        </div>
      </section>

      <div className="hh-grid-2" style={{ alignItems: 'start' }}>
        <section className="hh-card hh-stack">
          <div className="hh-between">
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>{t('org.recordDonationTitle')}</h2>
            <button
              type="button"
              className="hh-btn hh-btn-sm hh-btn-secondary"
              onClick={() => setScanning((s) => !s)}
            >
              <Camera size={15} /> {scanning ? t('org.stopCamera') : t('org.scanCamera')}
            </button>
          </div>

          {scanning && (
            <video
              ref={videoRef}
              style={{ width: '100%', borderRadius: 10, maxHeight: 220, background: '#000' }}
            />
          )}

          {donationSuccess && (
            <div className="hh-alert hh-alert-success">
              {t('org.donationVerifiedMsg', {
                group: donationSuccess.bloodGroup,
                count: donationSuccess.count,
              })}
            </div>
          )}
          {donationError && <div className="hh-alert hh-alert-danger">{donationError}</div>}

          <form
            className="hh-stack"
            onSubmit={(e) => {
              e.preventDefault();
              recordDonation.mutate(codeOrToken);
            }}
          >
            <div>
              <label className="hh-label" htmlFor="pass-code-input">
                {t('org.passCodeLabel')}
              </label>
              <input
                id="pass-code-input"
                type="text"
                className="hh-input"
                placeholder={t('org.passCodePlaceholder')}
                value={codeOrToken}
                onChange={(e) => setCodeOrToken(e.target.value)}
                required
              />
            </div>

            <label className="hh-row" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={addToInv}
                onChange={(e) => setAddToInv(e.target.checked)}
              />
              <span>{t('org.addToInvLabel', { component: translateComponent(selectedComponent, t) })}</span>
            </label>

            <button
              type="submit"
              className="hh-btn hh-btn-primary"
              disabled={recordDonation.isPending || !codeOrToken.trim()}
            >
              <QrCode size={16} /> {t('org.verifyRecordBtn')}
            </button>
          </form>
        </section>

        <section className="hh-card hh-stack">
          <h2 style={{ margin: 0, fontSize: '1.12rem' }}>{t('org.createCampTitle')}</h2>
          {campNotifiedCount !== null && (
            <div className="hh-alert hh-alert-success">
              {t('org.campPublishedMsg', { count: campNotifiedCount })}
            </div>
          )}

          <form
            className="hh-stack"
            onSubmit={(e) => {
              e.preventDefault();
              createCamp.mutate();
            }}
          >
            <div>
              <label className="hh-label" htmlFor="camp-title">
                {t('org.campTitleLabel')}
              </label>
              <input
                id="camp-title"
                type="text"
                className="hh-input"
                placeholder={t('org.campTitlePlaceholder')}
                value={campTitle}
                onChange={(e) => setCampTitle(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="hh-label" htmlFor="camp-date">
                {t('org.campDateLabel')}
              </label>
              <input
                id="camp-date"
                type="date"
                className="hh-input"
                value={campDate}
                onChange={(e) => setCampDate(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="hh-btn hh-btn-secondary" disabled={createCamp.isPending}>
              <Calendar size={16} /> {t('org.publishCampBtn')}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
