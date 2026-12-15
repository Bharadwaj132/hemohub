import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, Info, Lock, MapPin, RotateCcw, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../api/client';
import {
  BLOOD_GROUPS,
  type BloodComponent,
  type BloodGroup,
  type BloodRequestDetail,
  type DonorSearchResult,
  type ResolvedLocation,
} from '../api/types';
import { AreaSearchInput } from './AreaSearchInput';
import { OtpPhoneField } from './OtpPhoneField';
import { useAuth } from '../context/useAuth';
import { translateApiError, translateComponent } from '../i18n/format';
import { hasFlaggedText, todayIso } from '../utils/requestHelpers';
import {
  clearSavedRequestDraft,
  loadSavedRequestDraft,
  saveRequestDraft,
} from '../utils/savedRequestDraft';

const REQUEST_TYPE_VALUES: BloodComponent[] = ['WB', 'PRBC', 'PLATELETS', 'FFP'];

export function DirectDonorRequestModal({
  donor,
  defaultBloodGroup,
  defaultArea,
  defaultCoords,
  onClose,
  onSent,
}: {
  donor: DonorSearchResult;
  defaultBloodGroup?: BloodGroup | '';
  defaultArea?: string;
  defaultCoords?: { lat: number; lng: number };
  onClose: () => void;
  onSent: (result: { detail: BloodRequestDetail; donor: DonorSearchResult }) => void;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();

  const existingDraft = loadSavedRequestDraft(user?.id);
  const today = todayIso();

  const initialUserPhone = user?.phone ? user.phone.replace(/^\+91/, '') : '';
  const initialUserNames = (user?.fullName || '').split(' (')[0].trim().split(/\s+/).filter(Boolean);
  const defaultFirst = initialUserNames[0] ?? '';
  const defaultLast = initialUserNames.slice(1).join(' ');

  const [prefilledFromDraft, setPrefilledFromDraft] = useState(Boolean(existingDraft));
  const [patientFirst, setPatientFirst] = useState(existingDraft?.patientFirstName ?? '');
  const [patientLast, setPatientLast] = useState(existingDraft?.patientLastName ?? '');
  const [attendeeFirst, setAttendeeFirst] = useState(existingDraft?.attendeeFirstName || defaultFirst);
  const [attendeeLast, setAttendeeLast] = useState(existingDraft?.attendeeLastName || defaultLast);
  const [mobile, setMobile] = useState(existingDraft?.attendeePhone || initialUserPhone);
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(
    defaultBloodGroup && BLOOD_GROUPS.includes(defaultBloodGroup) ? defaultBloodGroup : donor.bloodGroup,
  );
  const [requestType, setRequestType] = useState<BloodComponent | ''>(existingDraft?.component ?? '');
  const [quantity, setQuantity] = useState(existingDraft?.unitsNeeded || '1');
  const [requiredDate, setRequiredDate] = useState(
    existingDraft?.requiredDate && existingDraft.requiredDate >= today ? existingDraft.requiredDate : today,
  );
  const [hospital, setHospital] = useState(existingDraft?.hospitalName ?? '');
  const [area, setArea] = useState(existingDraft?.areaLabel || defaultArea || `${donor.locality}, ${donor.city}`);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>(
    existingDraft?.lat !== undefined && existingDraft?.lng !== undefined
      ? { lat: existingDraft.lat, lng: existingDraft.lng }
      : defaultCoords,
  );
  const [notes, setNotes] = useState(existingDraft?.notes ?? '');
  const [critical, setCritical] = useState(Boolean(existingDraft?.critical));
  const [terms, setTerms] = useState(false);

  // Sync verified phone / name if user authenticates via inline OtpPhoneField inside the modal.
  useEffect(() => {
    if (user) {
      setMobile((m) => m || user.phone.replace(/^\+91/, ''));
      const parts = (user.fullName || '').split(' (')[0].trim().split(/\s+/).filter(Boolean);
      setAttendeeFirst((v) => v || parts[0] || '');
      setAttendeeLast((v) => v || parts.slice(1).join(' '));
    }
  }, [user]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleClearSaved = () => {
    clearSavedRequestDraft(user?.id);
    setPrefilledFromDraft(false);
    setPatientFirst('');
    setPatientLast('');
    setAttendeeFirst(defaultFirst);
    setAttendeeLast(defaultLast);
    setMobile(initialUserPhone);
    setRequestType('');
    setQuantity('1');
    setRequiredDate(today);
    setHospital('');
    setArea(defaultArea || `${donor.locality}, ${donor.city}`);
    setCoords(defaultCoords);
    setNotes('');
    setCritical(false);
    setTerms(false);
  };

  const verified = Boolean(user && user.phone === `+91${mobile}`);
  const qty = Number(quantity);
  const flagged = hasFlaggedText(notes);
  const ready =
    patientFirst.trim() &&
    patientLast.trim() &&
    attendeeFirst.trim() &&
    attendeeLast.trim() &&
    verified &&
    bloodGroup &&
    requestType &&
    qty >= 1 &&
    qty <= 10 &&
    requiredDate &&
    hospital.trim().length >= 2 &&
    area.trim() &&
    terms;

  const submitDirect = useMutation({
    mutationFn: () =>
      apiFetch<BloodRequestDetail>('/blood-requests', {
        method: 'POST',
        body: JSON.stringify({
          targetDonorId: donor.id,
          patientFirstName: patientFirst,
          patientLastName: patientLast,
          attendeeFirstName: attendeeFirst,
          attendeeLastName: attendeeLast,
          attendeePhone: `+91${mobile}`,
          bloodGroup,
          component: requestType,
          unitsNeeded: qty,
          requiredDate,
          urgency: critical ? 'CRITICAL' : requiredDate === today ? 'URGENT' : 'NORMAL',
          hospitalName: hospital.trim(),
          areaLabel: area.trim(),
          lat: coords?.lat,
          lng: coords?.lng,
          notes,
          consentGiven: terms,
        }),
      }),
    onSuccess: (detail) => {
      saveRequestDraft(
        {
          patientFirstName: patientFirst.trim(),
          patientLastName: patientLast.trim(),
          attendeeFirstName: attendeeFirst.trim(),
          attendeeLastName: attendeeLast.trim(),
          attendeePhone: mobile,
          component: requestType,
          unitsNeeded: quantity,
          requiredDate,
          hospitalName: hospital.trim(),
          areaLabel: area.trim(),
          lat: coords?.lat,
          lng: coords?.lng,
          notes: notes.trim(),
          critical,
        },
        user?.id,
      );
      onSent({ detail, donor });
    },
  });

  return (
    <div
      className="hh-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="direct-donor-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hh-modal hh-stack" style={{ maxWidth: 640, gap: 14 }}>
        <div className="hh-between" style={{ alignItems: 'flex-start', gap: 12 }}>
          <div>
            <h2 id="direct-donor-modal-title" style={{ margin: '0 0 4px', fontSize: '1.22rem' }}>
              {t('search.directModalTitle')}
            </h2>
            <p className="hh-muted" style={{ margin: 0, fontSize: '0.86rem' }}>
              {t('search.directModalSubtitle', { alias: donor.alias })}
            </p>
          </div>
          <button
            type="button"
            className="hh-icon-btn"
            onClick={onClose}
            aria-label={t('common.close')}
          >
            <X size={18} />
          </button>
        </div>

        <div className="hh-card-tinted hh-between" style={{ padding: '10px 14px', gap: 10 }}>
          <div className="hh-row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <span className="hh-blood-pill">{donor.bloodGroup}</span>
            <strong style={{ fontSize: '0.94rem' }}>{donor.alias}</strong>
            <span className="hh-muted" style={{ fontSize: '0.82rem' }}>
              <MapPin size={12} style={{ verticalAlign: 'text-top' }} /> {donor.locality}, {donor.city} ·{' '}
              {t('common.approxKmValue', { km: donor.distanceKm })}
            </span>
          </div>
          <span className="hh-contact-status hh-contact-status-private" style={{ fontSize: '0.78rem' }}>
            <Lock size={12} /> {t('search.donorProtectedBadge')}
          </span>
        </div>

        {prefilledFromDraft && (
          <div className="hh-alert hh-alert-info hh-between" style={{ gap: 10, padding: '10px 12px' }}>
            <div className="hh-row" style={{ gap: 8, fontSize: '0.84rem' }}>
              <Sparkles size={15} style={{ flexShrink: 0 }} />
              <span>{t('search.directPrefilledNotice')}</span>
            </div>
            <button
              type="button"
              className="hh-btn hh-btn-sm hh-btn-secondary"
              onClick={handleClearSaved}
              style={{ flexShrink: 0 }}
            >
              <RotateCcw size={13} /> {t('search.clearSavedDetailsBtn')}
            </button>
          </div>
        )}

        <form
          className="hh-stack"
          style={{ gap: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) submitDirect.mutate();
          }}
        >
          <div className="hh-uform-grid">
            <div className="hh-ufield">
              <label htmlFor="dr-pf">
                {t('requestForm.patientFirst')} <span className="req">*</span>
              </label>
              <input
                id="dr-pf"
                type="text"
                required
                maxLength={60}
                value={patientFirst}
                onChange={(e) => setPatientFirst(e.target.value)}
              />
            </div>
            <div className="hh-ufield">
              <label htmlFor="dr-pl">
                {t('requestForm.patientLast')} <span className="req">*</span>
              </label>
              <input
                id="dr-pl"
                type="text"
                required
                maxLength={60}
                value={patientLast}
                onChange={(e) => setPatientLast(e.target.value)}
              />
            </div>

            <div className="hh-ufield">
              <label htmlFor="dr-af">
                {t('requestForm.attendeeFirst')} <span className="req">*</span>
              </label>
              <input
                id="dr-af"
                type="text"
                required
                maxLength={60}
                value={attendeeFirst}
                onChange={(e) => setAttendeeFirst(e.target.value)}
              />
            </div>
            <div className="hh-ufield">
              <label htmlFor="dr-al">
                {t('requestForm.attendeeLast')} <span className="req">*</span>
              </label>
              <input
                id="dr-al"
                type="text"
                required
                maxLength={60}
                value={attendeeLast}
                onChange={(e) => setAttendeeLast(e.target.value)}
              />
            </div>

            <OtpPhoneField
              id="dr-am"
              label={t('requestForm.attendeeMobile')}
              phone={mobile}
              onPhoneChange={setMobile}
              fullName={`${attendeeFirst} ${attendeeLast}`.trim()}
              roleChoice="SEEKER"
            />

            <div className="hh-ufield">
              <label htmlFor="dr-bg">
                {t('requestForm.bloodGroup')} <span className="req">*</span>
              </label>
              <select
                id="dr-bg"
                required
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
              >
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="hh-ufield">
              <label htmlFor="dr-rt">
                {t('requestForm.requestType')} <span className="req">*</span>
              </label>
              <select
                id="dr-rt"
                required
                value={requestType}
                onChange={(e) => setRequestType(e.target.value as BloodComponent)}
              >
                <option value="" disabled>
                  {t('common.select')}
                </option>
                {REQUEST_TYPE_VALUES.map((val) => (
                  <option key={val} value={val}>
                    {translateComponent(val, t, true)}
                  </option>
                ))}
              </select>
            </div>

            <div className="hh-ufield">
              <label htmlFor="dr-qty">
                {t('requestForm.quantity')} <span className="req">*</span>
              </label>
              <input
                id="dr-qty"
                type="number"
                min={1}
                max={10}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
              {quantity !== '' && (qty < 1 || qty > 10) && (
                <small className="hh-field-error">{t('requestForm.quantityError')}</small>
              )}
            </div>

            <div className="hh-ufield">
              <label htmlFor="dr-rd">
                {t('requestForm.requiredDate')} <span className="req">*</span>
              </label>
              <input
                id="dr-rd"
                type="date"
                min={today}
                required
                value={requiredDate}
                onChange={(e) => setRequiredDate(e.target.value)}
              />
            </div>

            <div className="hh-ufield">
              <label htmlFor="dr-hn">
                {t('requestForm.hospitalName')} <span className="req">*</span>
              </label>
              <input
                id="dr-hn"
                type="text"
                required
                maxLength={120}
                value={hospital}
                onChange={(e) => setHospital(e.target.value)}
              />
            </div>

            <div className="hh-ufield hh-span-2">
              <label>
                {t('requestForm.hospitalArea')} <span className="req">*</span>
              </label>
              <div className="hh-uarea">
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
                  placeholder={t('requestForm.areaPlaceholder')}
                />
              </div>
              <small>{t('requestForm.areaHint')}</small>
            </div>

            <div className="hh-ufield hh-span-2">
              <label htmlFor="dr-nt">{t('requestForm.notesLabel')}</label>
              <textarea
                id="dr-nt"
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              {flagged && (
                <small className="hh-field-warn">
                  <AlertTriangle size={13} /> {t('requestForm.flagWarn')}
                </small>
              )}
            </div>
          </div>

          <div className="hh-stack" style={{ gap: 4 }}>
            <label className="hh-check">
              <input
                type="checkbox"
                checked={critical}
                onChange={(e) => setCritical(e.target.checked)}
              />
              {t('requestForm.criticalCheck')}
            </label>
            <small className="hh-muted" style={{ paddingLeft: 24 }}>
              {t('requestForm.criticalContactHint')}
            </small>
          </div>

          <div className="hh-alert hh-alert-info" style={{ fontSize: '0.84rem', padding: '8px 12px' }}>
            <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{t('requestForm.requesterShareNotice')}</span>
          </div>

          <label className="hh-check">
            <input
              type="checkbox"
              checked={terms}
              onChange={(e) => setTerms(e.target.checked)}
            />
            <span>
              {t('requestForm.termsPrefix')}{' '}
              <a href="/terms" target="_blank" rel="noopener noreferrer">
                {t('nav.terms')}
              </a>{' '}
              {t('common.and')}{' '}
              <a href="/privacy" target="_blank" rel="noopener noreferrer">
                {t('nav.privacy')}
              </a>
            </span>
          </label>

          {!verified && mobile.length === 10 && (
            <small className="hh-muted" style={{ textAlign: 'center' }}>
              {t('requestForm.verifyAttendeeHint')}
            </small>
          )}

          {submitDirect.isError && (
            <div className="hh-alert hh-alert-danger">
              {translateApiError(submitDirect.error, t, 'errors.submitRequest')}
            </div>
          )}

          <div className="hh-row" style={{ justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="hh-btn hh-btn-secondary" onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="hh-btn hh-btn-primary"
              disabled={!ready || submitDirect.isPending}
            >
              {submitDirect.isPending ? t('common.submitting') : t('search.sendDirectRequestBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
