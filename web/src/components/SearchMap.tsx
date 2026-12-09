import 'maplibre-gl/dist/maplibre-gl.css';
import { Map as MapLibreMap, Marker, NavigationControl, Popup } from 'maplibre-gl';
import { Building2, MapPin, UserCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BloodBankResult, DonorSearchResult, ResolvedLocation } from '../api/types';

interface SearchMapProps {
  origin: ResolvedLocation;
  bloodBanks: BloodBankResult[];
  donors: DonorSearchResult[];
}

export function SearchMap({ origin, bloodBanks, donors }: SearchMapProps) {
  const { t, i18n } = useTranslation();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mapFailed, setMapFailed] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let map: MapLibreMap | null = null;
    try {
      map = new MapLibreMap({
        container: el,
        style: 'https://tiles.openfreemap.org/styles/liberty',
        center: [origin.lng, origin.lat],
        zoom: 11.5,
      });

      map.addControl(new NavigationControl(), 'top-right');

      // Origin marker
      new Marker({ color: '#0B57D0' })
        .setLngLat([origin.lng, origin.lat])
        .setPopup(new Popup().setText(t('map.popupOrigin', { label: origin.label })))
        .addTo(map);

      for (const bank of bloodBanks) {
        new Marker({ color: '#B91C1C' })
          .setLngLat([bank.lng, bank.lat])
          .setPopup(
            new Popup().setHTML(
              `<strong>${bank.name}</strong><br/>${t('common.kmValue', { km: bank.distanceKm })} · ${t('map.popupBank', { units: bank.matchingUnits })}<br/>${bank.publicPhone}`,
            ),
          )
          .addTo(map);
      }

      for (const donor of donors) {
        new Marker({ color: '#00696D' })
          .setLngLat([donor.lng, donor.lat])
          .setPopup(
            new Popup().setHTML(
              `<strong>${donor.alias} (${donor.bloodGroup})</strong><br/>${t('common.approxKmValue', { km: donor.distanceKm })} · ${donor.locality}<br/>${t('map.popupDonorHidden')}`,
            ),
          )
          .addTo(map);
      }

      map.on('error', () => {
        setMapFailed(true);
      });
    } catch {
      setMapFailed(true);
    }

    return () => {
      map?.remove();
    };
  }, [origin.lat, origin.lng, origin.label, bloodBanks, donors, i18n.language, t]);

  return (
    <div className="hh-stack">
      <div className="hh-row hh-between" style={{ fontSize: '0.86rem' }}>
        <span className="hh-row" style={{ gap: 14, flexWrap: 'wrap' }}>
          <span className="hh-row" style={{ gap: 6 }}>
            <MapPin size={16} color="#0B57D0" /> {t('map.originLabel', { label: origin.label })}
          </span>
          <span className="hh-row" style={{ gap: 6 }}>
            <Building2 size={16} color="#B91C1C" /> {t('map.bloodBanksLabel', { count: bloodBanks.length })}
          </span>
          <span className="hh-row" style={{ gap: 6 }}>
            <UserCheck size={16} color="#00696D" /> {t('map.donorsLabel', { count: donors.length })}
          </span>
        </span>
      </div>

      {mapFailed ? (
        <div className="hh-card-tinted">
          <p style={{ margin: '0 0 12px', fontWeight: 600 }}>
            {t('map.radarFallbackTitle')}
          </p>
          <div className="hh-grid-2">
            {bloodBanks.slice(0, 6).map((b) => (
              <div key={b.id} className="hh-card">
                <div className="hh-between">
                  <strong>{b.name}</strong>
                  <span className="hh-badge hh-badge-danger">{t('common.kmValue', { km: b.distanceKm })}</span>
                </div>
                <div className="hh-muted" style={{ fontSize: '0.84rem' }}>
                  {b.locality} · {b.publicPhone}
                </div>
              </div>
            ))}
            {donors.slice(0, 6).map((d) => (
              <div key={d.id} className="hh-card">
                <div className="hh-between">
                  <strong>
                    {d.alias} ({d.bloodGroup})
                  </strong>
                  <span className="hh-badge hh-badge-info">{t('common.approxKmValue', { km: d.distanceKm })}</span>
                </div>
                <div className="hh-muted" style={{ fontSize: '0.84rem' }}>
                  {t('map.areaPrivacyNote', { locality: d.locality })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div
          ref={containerRef}
          style={{
            width: '100%',
            height: 430,
            borderRadius: 12,
            border: '1px solid var(--hh-border)',
            overflow: 'hidden',
          }}
        />
      )}
    </div>
  );
}
