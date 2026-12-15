import { useQuery } from '@tanstack/react-query';
import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { FeedItem } from '../api/types';
import { useAuth } from '../context/useAuth';
import { translateComponent } from '../i18n/format';
import {
  getStoredViewerCoords,
  readGrantedGpsCoords,
  VIEWER_COORDS_EVENT,
  type ViewerCoords,
} from '../utils/viewerLocation';

const TICKER_RADIUS_KM = 15;

export function AnnouncementTicker() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [coords, setCoords] = useState<ViewerCoords | null>(() => getStoredViewerCoords());

  useEffect(() => {
    function onCoordsUpdate(event: Event) {
      const detail = (event as CustomEvent<ViewerCoords>).detail;
      if (detail && Number.isFinite(detail.lat) && Number.isFinite(detail.lng)) {
        setCoords(detail);
      }
    }
    window.addEventListener(VIEWER_COORDS_EVENT, onCoordsUpdate);

    if (!getStoredViewerCoords()) {
      void readGrantedGpsCoords().then((granted) => {
        if (granted) setCoords(granted);
      });
    }

    return () => {
      window.removeEventListener(VIEWER_COORDS_EVENT, onCoordsUpdate);
    };
  }, []);

  const feedQuery = useQuery({
    queryKey: ['feed', 'ticker', user?.id ?? 'anon', coords?.lat ?? 'auto', coords?.lng ?? 'auto'],
    queryFn: () => {
      const params = new URLSearchParams({ radiusKm: String(TICKER_RADIUS_KM) });
      if (coords) {
        params.set('lat', String(coords.lat));
        params.set('lng', String(coords.lng));
      }
      return apiFetch<{ feed: FeedItem[] }>(`/blood-requests/feed?${params.toString()}`);
    },
    refetchInterval: 15_000,
  });

  const rawItems = Array.isArray(feedQuery.data?.feed) ? feedQuery.data.feed : [];
  const dedupedById = new Map<string, FeedItem>();
  for (const item of rawItems) {
    if (!item?.id || dedupedById.has(item.id)) continue;
    if (typeof item.distanceKm === 'number' && item.distanceKm > TICKER_RADIUS_KM) continue;
    dedupedById.set(item.id, item);
  }
  const activeRequests = [...dedupedById.values()];
  const durationSeconds = Math.max(38, 28 + activeRequests.length * 10);

  const renderSegment = (isClone: boolean) => (
    <div className="hh-ticker-segment" aria-hidden={isClone || undefined}>
      <span className="hh-ticker-caution">
        {t('app.cautionTicker')} &nbsp;•&nbsp;
      </span>
      {activeRequests.map((item) => {
        const left = item.unitsLeft ?? Math.max(1, item.unitsNeeded - item.unitsFulfilled);
        const location = item.areaLabel ? `${item.hospitalName}, ${item.areaLabel}` : item.hospitalName;
        return (
          <span key={`${isClone ? 'dup' : 'main'}-${item.id}`} className="hh-ticker-item">
            {(item.isSos || item.urgency === 'CRITICAL') && (
              <strong className="hh-ticker-urgent">
                {item.isSos ? t('enums.urgencies.SOS') : t('enums.urgencies.CRITICAL')}
              </strong>
            )}
            <span className="hh-ticker-group">{item.bloodGroup}</span>
            <span>
              {t('app.tickerNeedSummary', {
                units: t('common.unitCount', { count: left }),
                component: translateComponent(item.component, t),
                location,
                km: item.distanceKm,
              })}
            </span>
            <Link
              to={`/r/${item.id}`}
              className="hh-ticker-action"
              tabIndex={isClone ? -1 : undefined}
            >
              {t('app.tickerViewShare')}
            </Link>
            <span aria-hidden="true">&nbsp;•&nbsp;</span>
          </span>
        );
      })}
    </div>
  );

  return (
    <div
      className="hh-ticker"
      role="region"
      aria-label={t('app.tickerAriaLabel')}
      style={{ '--hh-ticker-duration': `${durationSeconds}s` } as CSSProperties}
    >
      <span className="hh-ticker-label">{t('app.cautionLabel')}</span>
      <div className="hh-ticker-track">
        {renderSegment(false)}
        {renderSegment(true)}
      </div>
    </div>
  );
}
