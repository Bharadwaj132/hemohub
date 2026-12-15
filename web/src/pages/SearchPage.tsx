import { useQuery } from '@tanstack/react-query';
import {
  Award,
  Building2,
  CheckCircle2,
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
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import {
  BLOOD_GROUPS,
  COMPONENTS,
  type BloodComponent,
  type BloodGroup,
  type DonorSearchResult,
  type ResolvedLocation,
  type SearchResponse,
} from '../api/types';
import { AreaSearchInput, type GpsUseResult } from '../components/AreaSearchInput';
import { SearchMap } from '../components/SearchMap';
import { useAuth } from '../context/useAuth';
import { getLanguageNativeName, hasExplicitLanguageChoice, type LanguageCode } from '../i18n';
import { translateApiError, translateComponent } from '../i18n/format';

export function SearchPage() {
  const { t, i18n } = useTranslation();
  const { savePreferredLanguage } = useAuth();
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

  const [activeTab, setActiveTab] = useState<'unified' | 'banks' | 'donors' | 'map'>('banks');
  const [dismissedLangPrompt, setDismissedLangPrompt] = useState(() => hasExplicitLanguageChoice());

  const searchQuery = useQuery({
    queryKey: ['search', submittedParams],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (submittedParams.bloodGroup) qs.set('bloodGroup', submittedParams.bloodGroup);
      if (submittedParams.component) qs.set('component', submittedParams.component);
      if (submittedParams.lat !== null && submittedParams.lng !== null) {
        qs.set('lat', String(submittedParams.lat));
        qs.set('lng', String(submittedParams.lng));
        if (submittedParams.area) qs.set('area', submittedParams.area);
      } else if (submittedParams.area) {
        qs.set('area', submittedParams.area);
      }
      qs.set('radiusKm', String(submittedParams.radiusKm));
      qs.set('includeCompatible', String(submittedParams.includeCompatible));
      return apiFetch<SearchResponse>(`/search?${qs.toString()}`);
    },
  });

  useEffect(() => {
    if (
      submittedParams.lat !== null &&
      submittedParams.lng !== null &&
      !submittedParams.area &&
      searchQuery.data?.origin.label
    ) {
      setAreaText(searchQuery.data.origin.label);
    }
  }, [submittedParams.lat, submittedParams.lng, submittedParams.area, searchQuery.data?.origin.label]);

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

  const handleUseGps = (coords: GpsUseResult) => {
    setGpsCoords({ lat: coords.lat, lng: coords.lng });
    setAreaText(coords.label);
    triggerSearch({ area: coords.location?.label ?? '', lat: coords.lat, lng: coords.lng });
  };

  const data = searchQuery.data;
  const broadcastParams = new URLSearchParams();
  if (bloodGroup) broadcastParams.set('bloodGroup', bloodGroup);
  if (data?.origin.label || areaText) broadcastParams.set('area', data?.origin.label || areaText);
  const broadcastUrl = `/request/new${broadcastParams.toString() ? `?${broadcastParams.toString()}` : ''}`;
  const suggestedLang = data?.origin.suggestedLang;
  const activeLang = (i18n.language || 'en').split('-')[0] as LanguageCode;
  const showLangSuggestion =
    Boolean(data) &&
    !dismissedLangPrompt &&
    !hasExplicitLanguageChoice() &&
    suggestedLang &&
    suggestedLang !== 'en' &&
    activeLang !== suggestedLang;

  const renderBankCard = (bank: SearchResponse['bloodBanks'][number]) => (
    <article key={`bank-${bank.id}`} className="hh-card hh-result-card">
      <div className="hh-result-card-head">
        <div className="hh-result-badges">
          <span className="hh-badge hh-badge-danger">
            <Building2 size={14} /> {t('search.bloodBankBadge')}
          </span>
          {bank.source === 'eraktkosh_mock' && (
            <span className="hh-badge hh-badge-info">{t('search.syncedStock')}</span>
          )}
          {bank.isVerified && (
            <span className="hh-badge hh-badge-success">
              <CheckCircle2 size={13} /> {t('common.verified')}
            </span>
          )}
        </div>
        <span className="hh-distance-tag hh-distance-bank">{t('common.kmValue', { km: bank.distanceKm })}</span>
      </div>

      <div>
        <h3 className="hh-result-title">{bank.name}</h3>
        <div className="hh-muted hh-result-location">
          <MapPin size={14} />
          <span>{bank.address}, {bank.locality}, {bank.city}</span>
        </div>
      </div>

      <div className="hh-stock-chips">
        {bank.inventory.slice(0, 8).map((inv) => (
          <span
            key={`${inv.bloodGroup}-${inv.component}`}
            className={`hh-badge hh-stock-pill ${inv.bloodGroup === bloodGroup ? 'hh-badge-danger' : 'hh-badge-neutral'}`}
            style={inv.bloodGroup === bloodGroup ? { fontWeight: 700 } : undefined}
          >
            {inv.bloodGroup} · {translateComponent(inv.component, t)}: {t('common.unitsShort', { count: inv.unitsAvailable })}
          </span>
        ))}
      </div>

      <div className="hh-result-footer">
        <div className="hh-result-actions">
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
          <Navigation size={14} /> {t('common.directions')}
        </a>
      </div>
    </article>
  );

  const renderDonorCard = (donor: DonorSearchResult) => (
    <article key={`donor-${donor.id}`} className="hh-card hh-result-card">
      <div className="hh-result-card-head">
        <div className="hh-result-badges">
          <span className="hh-blood-pill">{donor.bloodGroup}</span>
          <span className="hh-badge hh-badge-info">
            <UserCheck size={13} /> {t('search.eligibleDonorBadge')}
          </span>
          {donor.matchType === 'COMPATIBLE' && (
            <span className="hh-badge hh-badge-warning">{t('search.compatibleMatch')}</span>
          )}
        </div>
        <span className="hh-distance-tag hh-distance-donor">{t('common.approxKmValue', { km: donor.distanceKm })}</span>
      </div>

      <div className="hh-stack" style={{ gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <h3 className="hh-result-title">{donor.alias}</h3>
          <div className="hh-muted hh-result-location">
            <MapPin size={14} />
            <span>{t('search.areaPrivacyGrid', { locality: donor.locality, city: donor.city })}</span>
          </div>
        </div>
        <div className="hh-donor-stats">
          <span className="hh-badge hh-badge-warning">
            <Star size={13} /> {donor.starsCount}
          </span>
          <span className="hh-badge hh-badge-neutral">
            <Award size={13} /> {t('search.donationsCount', { count: donor.donationCount })}
          </span>
        </div>
      </div>

      <div className="hh-result-footer">
        <span className="hh-badge hh-badge-neutral">
          <Lock size={13} /> {t('search.donorProtectedBadge')}
        </span>
      </div>
    </article>
  );

  return (
    <div className="hh-stack" style={{ gap: 18 }}>
      <div className="hh-search-header">
        <h1 className="hh-search-title">{t('search.title')}</h1>
        <p className="hh-muted hh-search-subtitle">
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
              onClick={() => {
                savePreferredLanguage(suggestedLang as LanguageCode);
                setDismissedLangPrompt(true);
              }}
            >
              {t('search.switchLangBtn')}
            </button>
            <button
              type="button"
              className="hh-btn hh-btn-sm hh-btn-secondary"
              onClick={() => {
                savePreferredLanguage(activeLang);
                setDismissedLangPrompt(true);
              }}
            >
              {t('search.keepEnglish')}
            </button>
          </div>
        </div>
      )}

      <section className="hh-card hh-stack hh-search-filters">
        <div>
          <span className="hh-label">{t('search.bloodGroup')}</span>
          <div className="hh-chips hh-search-blood-chips">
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
          <span className="hh-label">{t('search.areaLabel')}</span>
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

        <div className="hh-search-controls">
          <div className="hh-search-field">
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
              <option value="">{t('common.allComponents')}</option>
              {COMPONENTS.map((c) => (
                <option key={c} value={c}>
                  {translateComponent(c, t)}
                </option>
              ))}
            </select>
          </div>

          <div className="hh-search-field">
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
                  {t('common.withinKm', { km: r })}
                </option>
              ))}
            </select>
          </div>

          <label className="hh-search-checkbox">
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
            className="hh-btn hh-btn-primary hh-search-submit"
            onClick={() => triggerSearch()}
          >
            <Search size={17} /> {t('search.searchBtn')}
          </button>
        </div>
      </section>

      <div className="hh-alert hh-alert-warning" style={{ fontSize: '0.88rem', alignItems: 'center' }}>
        <ShieldAlert size={18} style={{ flexShrink: 0 }} />
        <span>{t('search.cooldownNote')}</span>
      </div>

      <div className="hh-alert hh-alert-info hh-between" style={{ fontSize: '0.88rem' }}>
        <span>{t('search.broadcastNotice')}</span>
        <Link to={broadcastUrl} className="hh-btn hh-btn-sm hh-btn-primary" style={{ flexShrink: 0 }}>
          <Send size={14} /> {t('search.broadcastRequestBtn')}
        </Link>
      </div>

      {searchQuery.isPending ? (
        <div className="hh-card">{t('search.searching')}</div>
      ) : searchQuery.isError ? (
        <div className="hh-alert hh-alert-danger">
          {translateApiError(searchQuery.error, t, 'errors.loadSearch')}
        </div>
      ) : data ? (
        <div className="hh-stack" style={{ gap: 16 }}>
          <div className="hh-between hh-search-results-bar">
            <div className="hh-search-origin">
              <strong>{t('search.originSummary', { label: data.origin.label })}</strong>
              <span className="hh-muted">
                {t('search.countsSummary', { banks: data.counts.bloodBanks, donors: data.counts.donors })}
              </span>
            </div>

            <div className="hh-chips">
              <button
                type="button"
                className={`hh-chip ${activeTab === 'banks' ? 'selected' : ''}`}
                onClick={() => setActiveTab('banks')}
              >
                {t('search.tabBanks')} ({data.counts.bloodBanks})
              </button>
              <button
                type="button"
                className={`hh-chip ${activeTab === 'unified' ? 'selected' : ''}`}
                onClick={() => setActiveTab('unified')}
              >
                {t('search.tabUnified')} ({data.counts.total})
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
            data.bloodBanks.length === 0 ? (
              <div className="hh-card">{t('search.noResults')}</div>
            ) : (
              <div className="hh-grid-2">{data.bloodBanks.map(renderBankCard)}</div>
            )
          ) : activeTab === 'donors' ? (
            data.donors.length === 0 ? (
              <div className="hh-card">{t('search.noResults')}</div>
            ) : (
              <div className="hh-grid-2">{data.donors.map(renderDonorCard)}</div>
            )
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
    </div>
  );
}
