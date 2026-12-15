import { useQuery } from '@tanstack/react-query';
import { LocateFixed, MapPin } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../api/client';
import type { ResolvedLocation } from '../api/types';
import { saveViewerCoords } from '../utils/viewerLocation';

export interface GpsUseResult {
  lat: number;
  lng: number;
  label: string;
  location?: ResolvedLocation;
}

interface AreaSearchInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onSelectLocation: (loc: ResolvedLocation) => void;
  onUseGps?: (coords: GpsUseResult) => void;
  placeholder?: string;
  showGpsButton?: boolean;
}

export function AreaSearchInput({
  value,
  onChangeText,
  onSelectLocation,
  onUseGps,
  placeholder,
  showGpsButton = true,
}: AreaSearchInputProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [gpsErrorKey, setGpsErrorKey] = useState<'errors.gpsUnsupported' | 'errors.gpsDenied' | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const suggestions = useQuery({
    queryKey: ['locations', value],
    queryFn: () => apiFetch<{ results: ResolvedLocation[] }>(`/locations/suggest?q=${encodeURIComponent(value)}`),
    enabled: open,
    staleTime: 60_000,
  });

  const handleGps = () => {
    setGpsErrorKey(null);
    if (!navigator.geolocation) {
      setGpsErrorKey('errors.gpsUnsupported');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let location: ResolvedLocation | undefined;
        try {
          const res = await apiFetch<{ location?: ResolvedLocation }>(
            `/locations/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
          );
          location = res.location;
        } catch {
          // Fall back cleanly if reverse geocoding is unreachable
        } finally {
          setGpsLoading(false);
          setOpen(false);
        }
        const label = location?.label ?? `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        saveViewerCoords(lat, lng);
        onUseGps?.({ lat, lng, label, location });
      },
      () => {
        setGpsLoading(false);
        setGpsErrorKey('errors.gpsDenied');
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  return (
    <div style={{ position: 'relative' }}>
      <div className="hh-row hh-area-row">
        <div style={{ position: 'relative', flex: '1 1 min(220px, 100%)', minWidth: 0 }}>
          <input
            type="text"
            className="hh-input"
            aria-label={placeholder ?? t('search.areaPlaceholder')}
            placeholder={placeholder ?? t('search.areaPlaceholder')}
            value={value}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 180)}
            onChange={(e) => {
              onChangeText(e.target.value);
              setOpen(true);
            }}
          />
          {open && (suggestions.data?.results?.length ?? 0) > 0 && (
            <div
              role="listbox"
              aria-label={t('search.matchingAreasAria')}
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                zIndex: 40,
                marginTop: 4,
                background: 'var(--hh-surface)',
                border: '1px solid var(--hh-border)',
                borderRadius: 10,
                boxShadow: 'var(--hh-shadow-md)',
                maxHeight: 'min(240px, 40vh)',
                overflowY: 'auto',
              }}
            >
              {suggestions.data!.results.map((loc) => (
                <button
                  key={`${loc.label}-${loc.lat}-${loc.lng}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    saveViewerCoords(loc.lat, loc.lng);
                    onSelectLocation(loc);
                    setOpen(false);
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '10px 12px',
                    border: 'none',
                    borderBottom: '1px solid var(--hh-surface-high)',
                    background: 'transparent',
                    textAlign: 'left',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  <span className="hh-row" style={{ gap: 8, minWidth: 0 }}>
                    <MapPin size={16} color="var(--hh-primary)" style={{ flexShrink: 0 }} />
                    <span style={{ minWidth: 0 }}>
                      <strong>{loc.label}</strong>
                      <span className="hh-muted" style={{ display: 'block', fontSize: '0.78rem' }}>
                        {loc.state}
                      </span>
                    </span>
                  </span>
                  <span className="hh-badge hh-badge-neutral">{loc.suggestedLang.toUpperCase()}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {showGpsButton && onUseGps && (
          <button
            type="button"
            className="hh-btn hh-btn-secondary hh-gps-btn"
            onClick={handleGps}
            disabled={gpsLoading}
          >
            <LocateFixed size={18} />
            {gpsLoading ? t('common.locating') : t('search.useGps')}
          </button>
        )}
      </div>
      {gpsErrorKey && (
        <p className="hh-muted" style={{ margin: '6px 0 0', fontSize: '0.84rem', color: 'var(--hh-danger)' }}>
          {t(gpsErrorKey)}
        </p>
      )}
    </div>
  );
}
