import { useMutation } from '@tanstack/react-query';
import { Siren, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { BLOOD_GROUPS, type BloodGroup, type BloodRequestDetail, type ResolvedLocation } from '../api/types';
import { useAuth } from '../context/useAuth';
import { translateApiError } from '../i18n/format';
import { AreaSearchInput } from './AreaSearchInput';

/** One tap starts the widest donor search (40 km), checks stock and alerts nearby blood centres. */
export function SosButton({ variant = 'tile' }: { variant?: 'tile' | 'compact' | 'bar' }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [units, setUnits] = useState(1);
  const [hospital, setHospital] = useState('');
  const [area, setArea] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>();

  const sos = useMutation({
    mutationFn: () =>
      apiFetch<BloodRequestDetail>('/blood-requests/sos', {
        method: 'POST',
        body: JSON.stringify({
          bloodGroup,
          unitsNeeded: units,
          hospitalName: hospital.trim(),
          areaLabel: area.trim(),
          lat: coords?.lat,
          lng: coords?.lng,
        }),
      }),
    onSuccess: (d) => navigate(`/requests/${d.request.id}`, { state: { justCreated: true } }),
  });

  const start = () => {
    if (!user) {
      navigate('/login', { state: { from: '/' } });
      return;
    }
    setOpen(true);
  };

  return (
    <>
      {variant === 'bar' ? (
        <button type="button" className="hh-sos-bar" onClick={start}>
          <Siren size={20} />
          <span><strong>{t('sos.barPrefix')}</strong> · {t('sos.barSuffix')}</span>
        </button>
      ) : variant === 'tile' ? (
        <button type="button" className="hh-sos-tile" onClick={start}>
          <span className="hh-sos-ring">
            <Siren size={26} />
          </span>
          <span>
            <strong>{t('sos.tileTitle')}</strong>
            <small>{t('sos.tileSubtitle')}</small>
          </span>
        </button>
      ) : (
        <button type="button" className="hh-btn hh-btn-sm hh-btn-primary" onClick={start}>
          <Siren size={15} /> {t('sos.buttonShort')}
        </button>
      )}

      {open && (
        <div className="hh-backdrop" onClick={() => setOpen(false)}>
          <form
            className="hh-modal hh-stack"
            role="dialog"
            aria-label={t('sos.modalAria')}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              sos.mutate();
            }}
          >
            <div className="hh-between">
              <div className="hh-row">
                <span className="hh-icon-tile hh-icon-tile-solid" style={{ width: 40, height: 40 }}>
                  <Siren size={20} />
                </span>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t('sos.modalTitle')}</h2>
                  <span className="hh-muted" style={{ fontSize: '0.82rem' }}>{t('sos.modalSubtitle')}</span>
                </div>
              </div>
              <button type="button" className="hh-icon-btn" onClick={() => setOpen(false)} aria-label={t('common.close')}>
                <X size={16} />
              </button>
            </div>

            <div>
              <span className="hh-label">{t('sos.bloodGroupLabel')}</span>
              <div className="hh-chips">
                {BLOOD_GROUPS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={`hh-chip ${bloodGroup === g ? 'selected' : ''}`}
                    style={{ minWidth: 52, justifyContent: 'center' }}
                    onClick={() => setBloodGroup(g)}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="hh-grid-2" style={{ gap: 12 }}>
              <div>
                <label className="hh-label" htmlFor="sos-hospital">{t('sos.hospitalLabel')}</label>
                <input
                  id="sos-hospital"
                  className="hh-input"
                  required
                  minLength={2}
                  value={hospital}
                  onChange={(e) => setHospital(e.target.value)}
                  placeholder={t('sos.hospitalPlaceholder')}
                />
              </div>
              <div>
                <label className="hh-label" htmlFor="sos-units">{t('sos.unitsLabel')}</label>
                <input
                  id="sos-units"
                  className="hh-input"
                  type="number"
                  min={1}
                  max={10}
                  value={units}
                  onChange={(e) => setUnits(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                />
              </div>
            </div>

            <div>
              <span className="hh-label">{t('sos.areaLabel')}</span>
              <AreaSearchInput
                value={area}
                onChangeText={(v) => {
                  setArea(v);
                  setCoords(undefined);
                }}
                onSelectLocation={(loc: ResolvedLocation) => {
                  setArea(loc.label.split(',')[0].trim());
                  setCoords({ lat: loc.lat, lng: loc.lng });
                }}
                onUseGps={(c) => {
                  setCoords({ lat: c.lat, lng: c.lng });
                  setArea(c.label);
                }}
                placeholder={t('sos.areaPlaceholder')}
              />
            </div>

            {sos.isError && (
              <div className="hh-alert hh-alert-danger">
                {translateApiError(sos.error, t, 'errors.sosFailed')}
              </div>
            )}

            <button type="submit" className="hh-btn hh-btn-lg hh-btn-primary" disabled={sos.isPending}>
              <Siren size={18} /> {sos.isPending ? t('sos.alertingBtn') : t('sos.sendBtn')}
            </button>
            <p className="hh-muted" style={{ margin: 0, fontSize: '0.78rem', textAlign: 'center' }}>
              {t('sos.privacyNote')}
            </p>
          </form>
        </div>
      )}
    </>
  );
}
