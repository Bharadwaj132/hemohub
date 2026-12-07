import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Building2,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Navigation,
  Phone,
  Search,
  Send,
  ShieldAlert,
  Star,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';
import {
  BLOOD_GROUPS,
  COMPONENTS,
  type BloodComponent,
  type BloodGroup,
  type DonorSearchResult,
  type ResolvedLocation,
  type SearchResponse,
} from '../api/types';
import { AreaSearchInput } from '../components/AreaSearchInput';
import { SearchMap } from '../components/SearchMap';
import { useAuth } from '../context/useAuth';
import { getLanguageNativeName, setAppLanguage, type LanguageCode } from '../i18n';

export function SearchPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [urlParams, setUrlParams] = useSearchParams();

  const [bloodGroup, setBloodGroup] = useState<BloodGroup | ''>(
    (urlParams.get('bloodGroup') as BloodGroup) || 'O+',
  );
  const [component, setComponent] = useState<BloodComponent | ''>('');
  const [includeCompatible, setIncludeCompatible] = useState(true);
  const [radiusKm, setRadiusKm] = useState(25);
  const [areaText, setAreaText] = useState(urlParams.get('area') || 'Kondapur');
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [submittedParams, setSubmittedParams] = useState<{
    bloodGroup: string;
    component: string;
    area: string;
    lat: number | null;
    lng: number | null;
    radiusKm: number;
    includeCompatible: boolean;
  }>({
    bloodGroup: urlParams.get('bloodGroup') || 'O+',
    component: '',
    area: urlParams.get('area') || 'Kondapur',
    lat: null,
    lng: null,
    radiusKm: 25,
    includeCompatible: true,
  });

  const [activeTab, setActiveTab] = useState<'unified' | 'banks' | 'donors' | 'map'>('unified');
  const [dismissedLangPrompt, setDismissedLangPrompt] = useState(false);

  // Request Contact Modal state
  const [requestTarget, setRequestTarget] = useState<DonorSearchResult | null>(null);
  const [hospitalName, setHospitalName] = useState('');
  const [unitsNeeded, setUnitsNeeded] = useState(1);
  const [urgency, setUrgency] = useState<'NORMAL' | 'URGENT'>('URGENT');
  const [notes, setNotes] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestSuccessMsg, setRequestSuccessMsg] = useState<string | null>(null);

  const searchQuery = useQuery({
    queryKey: ['search', submittedParams],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (submittedParams.bloodGroup) qs.set('bloodGroup', submittedParams.bloodGroup);
      if (submittedParams.component) qs.set('component', submittedParams.component);
      if (submittedParams.lat !== null && submittedParams.lng !== null) {
        qs.set('lat', String(submittedParams.lat));
        qs.set('lng', String(submittedParams.lng));
      } else if (submittedParams.area) {
        qs.set('area', submittedParams.area);
      }
      qs.set('radiusKm', String(submittedParams.radiusKm));
      qs.set('includeCompatible', String(submittedParams.includeCompatible));
      return apiFetch<SearchResponse>(`/search?${qs.toString()}`);
    },
  });

  useEffect(() => {
    setDismissedLangPrompt(false);
  }, [searchQuery.data?.origin.suggestedLang, searchQuery.data?.origin.city]);

  const sendContactRequest = useMutation({
    mutationFn: () =>
      apiFetch('/requests', {
        method: 'POST',
        body: JSON.stringify({
          donorId: requestTarget!.id,
          bloodGroup: bloodGroup || requestTarget!.bloodGroup,
          unitsNeeded,
          urgency,
          hospitalName,
          areaLabel: searchQuery.data?.origin.label ?? areaText,
          notes,
          seekerConsentGiven: consentChecked,
        }),
      }),
    onSuccess: () => {
      setRequestTarget(null);
      setConsentChecked(false);
      setNotes('');
      setRequestError(null);
      setRequestSuccessMsg(
        'Contact request sent! The donor received an in-app & simulated WhatsApp/SMS approval link.',
      );
      void queryClient.invalidateQueries({ queryKey: ['search'] });
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
    },
    onError: (err) => {
      setRequestError(err instanceof ApiError ? err.message : 'Could not send request.');
    },
  });

  const triggerSearch = (
    override?: Partial<typeof submittedParams>,
  ) => {
    const next = {
      bloodGroup,
      component,
      area: areaText,
      lat: gpsCoords?.lat ?? null,
      lng: gpsCoords?.lng ?? null,
      radiusKm,
      includeCompatible,
      ...override,
    };
    setSubmittedParams(next);
    const qs = new URLSearchParams();
    if (next.bloodGroup) qs.set('bloodGroup', next.bloodGroup);
    if (next.area) qs.set('area', next.area);
    setUrlParams(qs, { replace: true });
  };

  const handleSelectSuggestion = (loc: ResolvedLocation) => {
    setAreaText(loc.label);
    setGpsCoords({ lat: loc.lat, lng: loc.lng });
    triggerSearch({ area: loc.label, lat: loc.lat, lng: loc.lng });
  };

  const handleUseGps = (coords: { lat: number; lng: number }) => {
    setGpsCoords(coords);
    setAreaText('My Current GPS Location');
    triggerSearch({ area: '', lat: coords.lat, lng: coords.lng });
  };

  const openRequestModal = (donor: DonorSearchResult) => {
    if (!user) {
      navigate('/login', { state: { from: `/search?${urlParams.toString()}` } });
      return;
    }
    setRequestError(null);
    setRequestTarget(donor);
  };

  const data = searchQuery.data;
  const suggestedLang = data?.origin.suggestedLang;
  const showLangSuggestion =
    Boolean(data) &&
    !dismissedLangPrompt &&
    suggestedLang &&
    suggestedLang !== 'en' &&
    i18n.language !== suggestedLang;

  const renderBankCard = (bank: SearchResponse['bloodBanks'][number]) => (
    <article key={`bank-${bank.id}`} className="hh-card hh-stack" style={{ gap: 10 }}>
      <div className="hh-between">
        <div className="hh-row" style={{ flexWrap: 'wrap' }}>
          <span className="hh-badge hh-badge-danger">
            <Building2 size={14} /> Blood Bank
          </span>
          {bank.source === 'eraktkosh_mock' && (
            <span className="hh-badge hh-badge-info">e-RaktKosh Synced</span>
          )}
          {bank.isVerified && (
            <span className="hh-badge hh-badge-success">
              <CheckCircle2 size={13} /> Verified
            </span>
          )}
        </div>
        <strong style={{ color: 'var(--hh-primary)' }}>{bank.distanceKm} km</strong>
      </div>

      <div>
        <h3 style={{ margin: '0 0 4px', fontSize: '1.08rem' }}>{bank.name}</h3>
        <div className="hh-muted" style={{ fontSize: '0.88rem' }}>
          <MapPin size={14} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
          {bank.address}, {bank.locality}, {bank.city}
        </div>
      </div>

      <div className="hh-chips">
        {bank.inventory.slice(0, 8).map((inv) => (
          <span
            key={`${inv.bloodGroup}-${inv.component}`}
            className={`hh-badge ${inv.bloodGroup === bloodGroup ? 'hh-badge-danger' : 'hh-badge-neutral'}`}
          >
            {inv.bloodGroup} · {inv.component}: {inv.unitsAvailable}u
          </span>
        ))}
      </div>

      <div className="hh-between" style={{ paddingTop: 4, borderTop: '1px solid var(--hh-surface-high)' }}>
        <div className="hh-row" style={{ flexWrap: 'wrap' }}>
          <span className="hh-badge hh-badge-success">
            <Unlock size={13} /> {t('search.bankPublicBadge')}
          </span>
          <a href={`tel:${bank.publicPhone}`} className="hh-btn hh-btn-sm hh-btn-primary">
            <Phone size={14} /> {bank.publicPhone}
          </a>
        </div>
        <a
          href={bank.directionsUrl}
          target="_blank"
          rel="noreferrer"
          className="hh-btn hh-btn-sm hh-btn-secondary"
        >
          <Navigation size={14} /> Directions
        </a>
      </div>
    </article>
  );

  const renderDonorCard = (donor: DonorSearchResult) => (
    <article key={`donor-${donor.id}`} className="hh-card hh-stack" style={{ gap: 10 }}>
      <div className="hh-between">
        <div className="hh-row" style={{ flexWrap: 'wrap' }}>
          <span className="hh-blood-pill">{donor.bloodGroup}</span>
          <span className="hh-badge hh-badge-info">
            <UserCheck size={13} /> Eligible Donor
          </span>
          {donor.matchType === 'COMPATIBLE' && (
            <span className="hh-badge hh-badge-warning">Compatible Match</span>
          )}
        </div>
        <strong style={{ color: 'var(--hh-tertiary)' }}>~{donor.distanceKm} km</strong>
      </div>

      <div className="hh-between">
        <div>
          <h3 style={{ margin: '0 0 2px', fontSize: '1.05rem' }}>
            {donor.unlockedName ?? donor.alias}
          </h3>
          <div className="hh-muted" style={{ fontSize: '0.88rem' }}>
            Area: {donor.locality}, {donor.city} (~1 km privacy grid)
          </div>
        </div>
        <div className="hh-row" style={{ gap: 6 }}>
          <span className="hh-badge hh-badge-warning">
            <Star size={13} /> {donor.starsCount}
          </span>
          <span className="hh-badge hh-badge-neutral">
            <Award size={13} /> {donor.donationCount} donations
          </span>
        </div>
      </div>

      <div className="hh-between" style={{ paddingTop: 4, borderTop: '1px solid var(--hh-surface-high)' }}>
        {donor.contactStatus === 'APPROVED' && donor.unlockedPhone ? (
          <>
            <span className="hh-badge hh-badge-success">
              <Unlock size={13} /> {t('search.contactUnlocked')}
            </span>
            <div className="hh-row">
              <a href={`tel:${donor.unlockedPhone}`} className="hh-btn hh-btn-sm hh-btn-success">
                <Phone size={14} /> {donor.unlockedPhone}
              </a>
              <button
                type="button"
                className="hh-btn hh-btn-sm hh-btn-secondary"
                onClick={() => navigate('/requests')}
              >
                Open Chat
              </button>
            </div>
          </>
        ) : donor.contactStatus === 'PENDING' ? (
          <>
            <span className="hh-badge hh-badge-warning">
              <Clock size={13} /> {t('search.requestPending')}
            </span>
            <button
              type="button"
              className="hh-btn hh-btn-sm hh-btn-secondary"
              onClick={() => navigate('/requests')}
            >
              Track Request
            </button>
          </>
        ) : (
          <>
            <span className="hh-badge hh-badge-neutral">
              <Lock size={13} /> {t('search.donorProtectedBadge')}
            </span>
            <button
              type="button"
              className="hh-btn hh-btn-sm hh-btn-primary"
              onClick={() => openRequestModal(donor)}
            >
              <Send size={14} /> {t('search.requestContact')}
            </button>
          </>
        )}
      </div>
    </article>
  );

  return (
    <div className="hh-stack" style={{ gap: 18 }}>
      <div>
        <h1 style={{ margin: '0 0 4px', fontSize: '1.55rem' }}>{t('search.title')}</h1>
        <p className="hh-muted" style={{ margin: 0 }}>
          {t('search.subtitle')}
        </p>
      </div>

      {showLangSuggestion && suggestedLang && (
        <div className="hh-alert hh-alert-info hh-between">
          <span>
            {t('search.langDetectedBanner', {
              city: data.origin.city,
              lang: getLanguageNativeName(suggestedLang as LanguageCode),
            })}
          </span>
          <div className="hh-row">
            <button
              type="button"
              className="hh-btn hh-btn-sm hh-btn-primary"
              onClick={() => setAppLanguage(suggestedLang as LanguageCode)}
            >
              {t('search.switchLangBtn')}
            </button>
            <button
              type="button"
              className="hh-btn hh-btn-sm hh-btn-secondary"
              onClick={() => setDismissedLangPrompt(true)}
            >
              Keep English
            </button>
          </div>
        </div>
      )}

      {requestSuccessMsg && (
        <div className="hh-alert hh-alert-success hh-between" role="status">
          <span>{requestSuccessMsg}</span>
          <button
            type="button"
            className="hh-btn hh-btn-sm hh-btn-secondary"
            onClick={() => setRequestSuccessMsg(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="hh-card hh-stack" style={{ gap: 14 }}>
        <div>
          <span className="hh-label">{t('search.bloodGroup')}</span>
          <div className="hh-chips">
            <button
              type="button"
              className={`hh-chip ${bloodGroup === '' ? 'selected' : ''}`}
              onClick={() => {
                setBloodGroup('');
                triggerSearch({ bloodGroup: '' });
              }}
            >
              {t('search.allGroups')}
            </button>
            {BLOOD_GROUPS.map((bg) => (
              <button
                key={bg}
                type="button"
                className={`hh-chip ${bloodGroup === bg ? 'selected' : ''}`}
                onClick={() => {
                  setBloodGroup(bg);
                  triggerSearch({ bloodGroup: bg });
                }}
              >
                {bg}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="hh-label">Search Area (Manual Locality or GPS Nearby)</span>
          <AreaSearchInput
            value={areaText}
            onChangeText={(txt) => {
              setAreaText(txt);
              setGpsCoords(null);
            }}
            onSelectLocation={handleSelectSuggestion}
            onUseGps={handleUseGps}
          />
        </div>

        <div className="hh-row" style={{ flexWrap: 'wrap', gap: 14 }}>
          <div style={{ minWidth: 160 }}>
            <label className="hh-label" htmlFor="search-component">
              {t('search.component')}
            </label>
            <select
              id="search-component"
              className="hh-select"
              value={component}
              onChange={(e) => {
                const val = e.target.value as BloodComponent | '';
                setComponent(val);
                triggerSearch({ component: val });
              }}
            >
              <option value="">All Components</option>
              {COMPONENTS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div style={{ minWidth: 130 }}>
            <label className="hh-label" htmlFor="search-radius">
              {t('search.radius')}
            </label>
            <select
              id="search-radius"
              className="hh-select"
              value={radiusKm}
              onChange={(e) => {
                const val = Number(e.target.value);
                setRadiusKm(val);
                triggerSearch({ radiusKm: val });
              }}
            >
              {[5, 10, 25, 50, 100].map((r) => (
                <option key={r} value={r}>
                  Within {r} km
                </option>
              ))}
            </select>
          </div>

          <label className="hh-row" style={{ marginTop: 22, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeCompatible}
              onChange={(e) => {
                setIncludeCompatible(e.target.checked);
                triggerSearch({ includeCompatible: e.target.checked });
              }}
            />
            <span>{t('search.includeCompatible')}</span>
          </label>

          <button
            type="button"
            className="hh-btn hh-btn-primary"
            style={{ marginTop: 18, marginLeft: 'auto' }}
            onClick={() => triggerSearch()}
          >
            <Search size={17} /> {t('search.searchBtn')}
          </button>
        </div>
      </section>

      <div className="hh-alert hh-alert-warning" style={{ fontSize: '0.88rem' }}>
        <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>{t('search.cooldownNote')}</span>
      </div>

      {searchQuery.isPending ? (
        <div className="hh-card">Searching nearby blood banks and eligible donors…</div>
      ) : searchQuery.isError ? (
        <div className="hh-alert hh-alert-danger">
          {(searchQuery.error as Error).message || 'Could not load search results.'}
        </div>
      ) : data ? (
        <div className="hh-stack">
          <div className="hh-between">
            <div>
              <strong>Origin: {data.origin.label}</strong>
              <span className="hh-muted" style={{ marginLeft: 8, fontSize: '0.88rem' }}>
                {data.counts.bloodBanks} blood banks · {data.counts.donors} eligible donors
              </span>
            </div>

            <div className="hh-chips">
              <button
                type="button"
                className={`hh-chip ${activeTab === 'unified' ? 'selected' : ''}`}
                onClick={() => setActiveTab('unified')}
              >
                {t('search.tabUnified')} ({data.counts.total})
              </button>
              <button
                type="button"
                className={`hh-chip ${activeTab === 'banks' ? 'selected' : ''}`}
                onClick={() => setActiveTab('banks')}
              >
                {t('search.tabBanks')} ({data.counts.bloodBanks})
              </button>
              <button
                type="button"
                className={`hh-chip ${activeTab === 'donors' ? 'selected' : ''}`}
                onClick={() => setActiveTab('donors')}
              >
                {t('search.tabDonors')} ({data.counts.donors})
              </button>
              <button
                type="button"
                className={`hh-chip ${activeTab === 'map' ? 'selected' : ''}`}
                onClick={() => setActiveTab('map')}
              >
                {t('search.tabMap')}
              </button>
            </div>
          </div>

          {data.counts.total === 0 ? (
            <div className="hh-card">{t('search.noResults')}</div>
          ) : activeTab === 'map' ? (
            <SearchMap origin={data.origin} bloodBanks={data.bloodBanks} donors={data.donors} />
          ) : activeTab === 'banks' ? (
            <div className="hh-grid-2">{data.bloodBanks.map(renderBankCard)}</div>
          ) : activeTab === 'donors' ? (
            <div className="hh-grid-2">{data.donors.map(renderDonorCard)}</div>
          ) : (
            <div className="hh-grid-2">
              {data.unified.map((entry) =>
                entry.resultType === 'BLOOD_BANK'
                  ? renderBankCard(entry.item)
                  : renderDonorCard(entry.item),
              )}
            </div>
          )}
        </div>
      ) : null}

      {requestTarget && (
        <div className="hh-backdrop" onClick={() => setRequestTarget(null)}>
          <div
            className="hh-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Request Donor Contact"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="hh-between" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Request Contact Consent</h2>
              <button
                type="button"
                className="hh-icon-btn"
                onClick={() => setRequestTarget(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <p className="hh-muted" style={{ marginTop: 0, fontSize: '0.9rem' }}>
              Requesting <strong>{requestTarget.alias}</strong> ({requestTarget.bloodGroup}) near{' '}
              <strong>{requestTarget.locality}</strong>. Their phone number stays hidden until they approve.
            </p>

            {requestError && (
              <div className="hh-alert hh-alert-danger" style={{ marginBottom: 12 }}>
                {requestError}
              </div>
            )}

            <form
              className="hh-stack"
              onSubmit={(e) => {
                e.preventDefault();
                sendContactRequest.mutate();
              }}
            >
              <div>
                <label className="hh-label" htmlFor="req-hospital">
                  Hospital / Centre Name
                </label>
                <input
                  id="req-hospital"
                  type="text"
                  className="hh-input"
                  placeholder="e.g. KIMS Hospital, Kondapur"
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  required
                />
              </div>

              <div className="hh-grid-2">
                <div>
                  <label className="hh-label" htmlFor="req-units">
                    Units Needed
                  </label>
                  <input
                    id="req-units"
                    type="number"
                    min={1}
                    max={6}
                    className="hh-input"
                    value={unitsNeeded}
                    onChange={(e) => setUnitsNeeded(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="hh-label" htmlFor="req-urgency">
                    Urgency
                  </label>
                  <select
                    id="req-urgency"
                    className="hh-select"
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as 'NORMAL' | 'URGENT')}
                  >
                    <option value="URGENT">Urgent (Within 24h)</option>
                    <option value="NORMAL">Scheduled / Planned</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="hh-label" htmlFor="req-notes">
                  Notes for Donor (optional)
                </label>
                <textarea
                  id="req-notes"
                  className="hh-textarea"
                  placeholder="Ward / requirement details..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <label className="hh-row" style={{ alignItems: 'flex-start', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  required
                />
                <span style={{ fontSize: '0.88rem' }}>
                  I confirm this blood request is genuine and consent to sharing my name and phone number with this donor if they approve.
                </span>
              </label>

              <button
                type="submit"
                className="hh-btn hh-btn-primary"
                disabled={sendContactRequest.isPending || !consentChecked}
              >
                <Send size={16} />{' '}
                {sendContactRequest.isPending ? 'Sending Request…' : 'Send Contact Request'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
