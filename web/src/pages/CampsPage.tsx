import { useQuery } from '@tanstack/react-query';
import {
  BadgeCheck,
  Building2,
  Calendar,
  Clock,
  LayoutGrid,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Search,
  Table2,
  Tent,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { BloodCamp, CampsResponse } from '../api/types';
import { useAuth } from '../context/useAuth';
import { getDateLocale } from '../i18n/format';
import { isDonorUser } from '../utils/roles';
import { saveViewerCoords } from '../utils/viewerLocation';

export function CampsPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const showBecomeDonor = !isDonorUser(user);
  const locale = getDateLocale(i18n.language);

  const [stateFilter, setStateFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [queryText, setQueryText] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  const queryParams = new URLSearchParams();
  if (stateFilter) queryParams.set('state', stateFilter);
  if (districtFilter) queryParams.set('district', districtFilter);
  if (queryText.trim()) queryParams.set('q', queryText.trim());
  if (coords) {
    queryParams.set('lat', String(coords.lat));
    queryParams.set('lng', String(coords.lng));
  }

  const campsQuery = useQuery({
    queryKey: ['camps', 'directory', stateFilter, districtFilter, queryText.trim(), coords?.lat ?? '', coords?.lng ?? ''],
    queryFn: () => {
      const qs = queryParams.toString();
      return apiFetch<CampsResponse>(qs ? `/camps?${qs}` : '/camps');
    },
  });

  const camps: BloodCamp[] = campsQuery.data?.camps ?? [];
  const states = campsQuery.data?.states ?? [];
  const districts = campsQuery.data?.districts ?? [];
  const syncMeta = campsQuery.data?.syncMeta;

  const handleUseGps = () => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError(t('errors.gpsUnsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        };
        saveViewerCoords(next.lat, next.lng);
        setCoords(next);
      },
      () => {
        setGpsError(t('errors.gpsDenied'));
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  return (
    <div className="hh-stack" style={{ gap: 18 }}>
      <div className="hh-between" style={{ gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="hh-row" style={{ gap: 8, marginBottom: 4 }}>
            <Tent size={22} color="var(--hh-primary)" />
            <h1 style={{ margin: 0, fontSize: '1.55rem' }}>{t('camps.title')}</h1>
          </div>
          <p className="hh-muted" style={{ margin: 0 }}>
            {t('camps.subtitle')}
          </p>
        </div>

        <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="hh-badge hh-badge-info">
            <BadgeCheck size={13} /> {syncMeta?.label ?? t('camps.syncBadge')}
          </span>
          {showBecomeDonor && (
            <Link to="/register-donor" className="hh-btn hh-btn-sm hh-btn-secondary">
              {t('nav.becomeDonor')}
            </Link>
          )}
        </div>
      </div>

      <section className="hh-card hh-stack" style={{ gap: 14 }}>
        <div className="hh-camps-filters">
          <div>
            <label className="hh-label" htmlFor="camp-state">{t('camps.stateLabel')}</label>
            <select
              id="camp-state"
              className="hh-select"
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setDistrictFilter('');
              }}
            >
              <option value="">{t('camps.allStates')}</option>
              {states.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="hh-label" htmlFor="camp-district">{t('camps.districtLabel')}</label>
            <select
              id="camp-district"
              className="hh-select"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
            >
              <option value="">{t('camps.allDistricts')}</option>
              {districts.map((dist) => (
                <option key={dist} value={dist}>{dist}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="hh-label" htmlFor="camp-search">{t('camps.searchLabel')}</label>
            <div className="hh-row" style={{ gap: 8 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: 11,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--muted-foreground)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  id="camp-search"
                  type="search"
                  className="hh-input"
                  style={{ paddingLeft: 32 }}
                  placeholder={t('camps.searchPlaceholder')}
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="hh-between" style={{ gap: 10, flexWrap: 'wrap' }}>
          <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`hh-btn hh-btn-sm ${coords ? 'hh-btn-primary' : 'hh-btn-secondary'}`}
              onClick={handleUseGps}
            >
              <LocateFixed size={15} /> {coords ? t('camps.gpsSortedBtn') : t('camps.sortByGpsBtn')}
            </button>
            {coords && (
              <button
                type="button"
                className="hh-btn hh-btn-sm hh-btn-secondary"
                onClick={() => setCoords(null)}
              >
                {t('camps.clearGpsBtn')}
              </button>
            )}
            <span className="hh-muted" style={{ fontSize: '0.84rem' }}>
              {t('camps.resultCount', { count: camps.length })}
            </span>
          </div>

          <div className="hh-segment" role="group" aria-label={t('camps.viewToggleLabel')}>
            <button
              type="button"
              className={viewMode === 'cards' ? 'selected' : ''}
              onClick={() => setViewMode('cards')}
            >
              <LayoutGrid size={14} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
              {t('camps.cardsView')}
            </button>
            <button
              type="button"
              className={viewMode === 'table' ? 'selected' : ''}
              onClick={() => setViewMode('table')}
            >
              <Table2 size={14} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
              {t('camps.tableView')}
            </button>
          </div>
        </div>

        {gpsError && <div className="hh-alert hh-alert-warning">{gpsError}</div>}
      </section>

      {campsQuery.isPending ? (
        <div className="hh-card hh-muted">{t('common.loading')}</div>
      ) : camps.length === 0 ? (
        <div className="hh-card hh-muted" style={{ textAlign: 'center' }}>
          {t('camps.empty')}
        </div>
      ) : viewMode === 'cards' ? (
        <div className="hh-grid-2">
          {camps.map((camp) => {
            const startDate = new Date(camp.starts_at);
            const phone = camp.contact_phone || camp.organization_phone;
            const mapsUrl =
              camp.directions_url ||
              camp.google_maps_url ||
              `https://www.google.com/maps/dir/?api=1&destination=${camp.lat},${camp.lng}`;
            return (
              <article key={camp.id} className="hh-card hh-card-hover hh-stack" style={{ gap: 12 }}>
                <div className="hh-row" style={{ alignItems: 'flex-start', gap: 14 }}>
                  <div className="hh-date-badge">
                    <div>{startDate.toLocaleDateString(locale, { month: 'short' }).toUpperCase()}</div>
                    <strong>{startDate.getDate()}</strong>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="hh-between" style={{ gap: 8, alignItems: 'flex-start' }}>
                      <strong style={{ fontSize: '1rem', lineHeight: 1.3 }}>{camp.title}</strong>
                      <span
                        className={`hh-badge ${
                          camp.source === 'hemohub_org' ? 'hh-badge-success' : 'hh-badge-info'
                        }`}
                        style={{ flexShrink: 0 }}
                      >
                        {camp.source === 'hemohub_org' ? t('camps.sourceVerifiedOrg') : t('camps.sourceEraktkosh')}
                      </span>
                    </div>

                    <div className="hh-meta" style={{ marginTop: 6 }}>
                      {camp.camp_type && <span className="hh-badge hh-badge-neutral">{camp.camp_type}</span>}
                      <span>
                        <Calendar size={13} />{' '}
                        {startDate.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}
                      </span>
                      {camp.time_window && (
                        <span>
                          <Clock size={13} /> {camp.time_window}
                        </span>
                      )}
                      {camp.distance_km !== null && camp.distance_km !== undefined && (
                        <span>
                          <MapPin size={13} /> {t('common.kmValue', { km: camp.distance_km })}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="hh-card-tinted hh-stack" style={{ gap: 5, padding: '10px 12px', fontSize: '0.84rem' }}>
                  <div>
                    <Building2 size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                    <strong>{t('camps.conductedByLabel')}</strong> {camp.conducted_by || camp.organization_name}
                  </div>
                  <div>
                    <Users size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                    <strong>{t('camps.organizedByLabel')}</strong> {camp.organized_by || camp.organization_name}
                  </div>
                  <div>
                    <MapPin size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                    {camp.address} · {camp.district || camp.city}
                    {camp.state ? `, ${camp.state}` : ''}
                  </div>
                </div>

                {camp.description && (
                  <p className="hh-muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                    {camp.description}
                  </p>
                )}

                <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hh-btn hh-btn-sm hh-btn-primary"
                  >
                    <Navigation size={14} /> {t('camps.directionsBtn')}
                  </a>
                  {phone && (
                    <a href={`tel:${phone}`} className="hh-btn hh-btn-sm hh-btn-secondary">
                      <Phone size={14} /> {t('camps.callOrganizerBtn')} ({phone})
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="hh-card hh-camps-table-wrap">
          <table className="hh-camps-table">
            <thead>
              <tr>
                <th>{t('camps.colSerial')}</th>
                <th>{t('camps.colDateTime')}</th>
                <th>{t('camps.colCampName')}</th>
                <th>{t('camps.colAddress')}</th>
                <th>{t('camps.colState')}</th>
                <th>{t('camps.colDistrict')}</th>
                <th>{t('camps.colConductedBy')}</th>
                <th>{t('camps.colOrganizedBy')}</th>
                <th>{t('camps.colContact')}</th>
                <th>{t('camps.colDirections')}</th>
              </tr>
            </thead>
            <tbody>
              {camps.map((camp, index) => {
                const startDate = new Date(camp.starts_at);
                const phone = camp.contact_phone || camp.organization_phone;
                const mapsUrl =
                  camp.directions_url ||
                  camp.google_maps_url ||
                  `https://www.google.com/maps/dir/?api=1&destination=${camp.lat},${camp.lng}`;
                return (
                  <tr key={camp.id}>
                    <td>{index + 1}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div>{startDate.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' })}</div>
                      {camp.time_window && <small className="hh-muted">{camp.time_window}</small>}
                    </td>
                    <td>
                      <strong>{camp.title}</strong>
                      {camp.camp_type && (
                        <div>
                          <small className="hh-muted">{camp.camp_type}</small>
                        </div>
                      )}
                    </td>
                    <td>{camp.address}</td>
                    <td>{camp.state || '—'}</td>
                    <td>{camp.district || camp.city}</td>
                    <td>{camp.conducted_by || camp.organization_name}</td>
                    <td>{camp.organized_by || camp.organization_name}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {phone ? (
                        <a href={`tel:${phone}`} className="hh-link">
                          {phone}
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hh-btn hh-btn-sm hh-btn-secondary"
                      >
                        <Navigation size={13} /> {t('camps.directionsBtn')}
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
