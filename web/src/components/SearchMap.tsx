import 'maplibre-gl/dist/maplibre-gl.css';
import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type StyleSpecification,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Building2, MapPin, UserCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BloodBankResult, DonorSearchResult, ResolvedLocation } from '../api/types';

let workerConfigured = false;

function ensureWorkerConfigured() {
  if (!workerConfigured && typeof window !== 'undefined' && typeof setWorkerUrl === 'function') {
    setWorkerUrl(maplibreWorkerUrl);
    workerConfigured = true;
  }
}

const OPENSTREETMAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      minzoom: 0,
      maxzoom: 20,
    },
  ],
};

const OPENFREEMAP_FALLBACK_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

function createPopupContent(title: string, lines: string[]): HTMLDivElement {
  const root = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = title;
  root.appendChild(heading);

  for (const line of lines) {
    const row = document.createElement('div');
    row.textContent = line;
    row.style.marginTop = '2px';
    root.appendChild(row);
  }
  return root;
}

interface SearchMapProps {
  origin: ResolvedLocation;
  bloodBanks: BloodBankResult[];
  donors: DonorSearchResult[];
}

export function SearchMap({ origin, bloodBanks, donors }: SearchMapProps) {
  const { t, i18n } = useTranslation();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapKey = `${origin.lat}:${origin.lng}:${bloodBanks.length}:${donors.length}`;
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const mapFailed = failedKey === mapKey;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapFailed) return;

    let active = true;
    let map: MapLibreMap | null = null;
    let observer: ResizeObserver | null = null;
    let usedFallback = false;
    let osmTileErrors = 0;
    let hasLoadedTile = false;

    try {
      ensureWorkerConfigured();
      map = new MapLibreMap({
        container: el,
        style: OPENSTREETMAP_STYLE,
        center: [origin.lng, origin.lat],
        zoom: 13,
      });

      map.addControl(new NavigationControl({ showCompass: true }), 'top-right');

      const bounds = new LngLatBounds([origin.lng, origin.lat], [origin.lng, origin.lat]);
      let hasNearbyPoint = false;

      // Origin marker
      new Marker({ color: '#0B57D0' })
        .setLngLat([origin.lng, origin.lat])
        .setPopup(
          new Popup({ offset: 18 }).setDOMContent(
            createPopupContent(t('map.popupOrigin', { label: origin.label }), []),
          ),
        )
        .addTo(map);

      for (const bank of bloodBanks) {
        if (bank.distanceKm <= 15) {
          bounds.extend([bank.lng, bank.lat]);
          hasNearbyPoint = true;
        }
        new Marker({ color: '#B91C1C' })
          .setLngLat([bank.lng, bank.lat])
          .setPopup(
            new Popup({ offset: 18 }).setDOMContent(
              createPopupContent(bank.name, [
                `${t('common.kmValue', { km: bank.distanceKm })} · ${t('map.popupBank', { units: bank.matchingUnits })}`,
                bank.publicPhone,
              ]),
            ),
          )
          .addTo(map);
      }

      for (const donor of donors) {
        if (donor.distanceKm <= 15) {
          bounds.extend([donor.lng, donor.lat]);
          hasNearbyPoint = true;
        }
        new Marker({ color: '#00696D' })
          .setLngLat([donor.lng, donor.lat])
          .setPopup(
            new Popup({ offset: 18 }).setDOMContent(
              createPopupContent(`${donor.alias} (${donor.bloodGroup})`, [
                `${t('common.approxKmValue', { km: donor.distanceKm })} · ${donor.locality}`,
                t('map.popupDonorHidden'),
              ]),
            ),
          )
          .addTo(map);
      }

      if (hasNearbyPoint) {
        map.fitBounds(bounds, { padding: 52, maxZoom: 13.5, duration: 0 });
      }

      map.on('sourcedata', (ev) => {
        if (ev.isSourceLoaded) {
          hasLoadedTile = true;
        }
      });

      map.on('error', (ev) => {
        if (!active) return;
        const sourceId = (ev as { sourceId?: string }).sourceId;
        const message = ev.error instanceof Error ? ev.error.message : '';

        if (!usedFallback && sourceId === 'osm') {
          osmTileErrors += 1;
          if (osmTileErrors >= 3 && !hasLoadedTile) {
            usedFallback = true;
            map?.setStyle(OPENFREEMAP_FALLBACK_STYLE);
          }
          return;
        }

        if (message.includes('Failed to initialize WebGL') || (usedFallback && !hasLoadedTile)) {
          setFailedKey(mapKey);
        }
      });

      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(() => {
          map?.resize();
        });
        observer.observe(el);
      }
    } catch {
      if (active) {
        setFailedKey(mapKey);
      }
    }

    return () => {
      active = false;
      observer?.disconnect();
      map?.remove();
      el.replaceChildren();
    };
  }, [origin.lat, origin.lng, origin.label, bloodBanks, donors, i18n.language, mapFailed, mapKey, t]);

  return (
    <div className="hh-map-shell">
      <div className="hh-row hh-between hh-map-legend">
        <span className="hh-row" style={{ gap: '8px 14px', flexWrap: 'wrap' }}>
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
        <div key="map-fallback" className="hh-card-tinted">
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
          key="map-canvas"
          ref={containerRef}
          className="hh-map-canvas"
          data-testid="search-map-canvas"
        />
      )}
    </div>
  );
}
