import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import {
  BLOOD_GROUPS,
  type BloodComponent,
  type BloodGroup,
  type BloodRequestDetail,
  type ResolvedLocation,
} from '../api/types';
import { AreaSearchInput } from '../components/AreaSearchInput';
import { PhoneMapArt } from '../components/Illustrations';
import { OtpPhoneField } from '../components/OtpPhoneField';
import { useAuth } from '../context/useAuth';
import { translateApiError, translateComponent } from '../i18n/format';
import { hasFlaggedText, todayIso } from '../utils/requestHelpers';

const REQUEST_TYPE_VALUES: BloodComponent[] = ['WB', 'PRBC', 'PLATELETS', 'FFP'];

export function NewRequestPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [urlParams] = useSearchParams();
  const initialGroupParam = urlParams.get('bloodGroup') as BloodGroup | null;
  const initialGroup = initialGroupParam && BLOOD_GROUPS.includes(initialGroupParam) ? initialGroupParam : '';
  const initialArea = urlParams.get('area') || '';

  const [patientFirst, setPatientFirst] = useState('');
  const [patientLast, setPatientLast] = useState('');
  const [attendeeFirst, setAttendeeFirst] = useState('');
  const [attendeeLast, setAttendeeLast] = useState('');
  const [mobile, setMobile] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | ''>(initialGroup);
  const [requestType, setRequestType] = useState<BloodComponent | ''>('');
  const [quantity, setQuantity] = useState('');
  const [requiredDate, setRequiredDate] = useState('');
  const [hospital, setHospital] = useState('');
  const [area, setArea] = useState(initialArea);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>();
  const [notes, setNotes] = useState('');
  const [critical, setCritical] = useState(false);
  const [terms, setTerms] = useState(false);

  // Pre-fill the attendee with the signed-in person.
  useEffect(() => {
    if (user) {
      setMobile((m) => m || user.phone.replace(/^\+91/, ''));
      const [first, ...rest] = (user.fullName || '').split(' (')[0].split(' ');
      setAttendeeFirst((v) => v || first || '');
      setAttendeeLast((v) => v || rest.join(' '));
    }
  }, [user]);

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

  const create = useMutation({
    mutationFn: () =>
      apiFetch<BloodRequestDetail>('/blood-requests', {
        method: 'POST',
        body: JSON.stringify({
          patientFirstName: patientFirst,
          patientLastName: patientLast,
          attendeeFirstName: attendeeFirst,
          attendeeLastName: attendeeLast,
          attendeePhone: `+91${mobile}`,
          bloodGroup,
          component: requestType,
          unitsNeeded: qty,
          requiredDate,
          urgency: critical ? 'CRITICAL' : requiredDate === todayIso() ? 'URGENT' : 'NORMAL',
          hospitalName: hospital.trim(),
          areaLabel: area.trim(),
          lat: coords?.lat,
          lng: coords?.lng,
          notes,
          consentGiven: terms,
        }),
      }),
    onSuccess: (d) => navigate(`/requests/${d.request.id}`, { state: { justCreated: true } }),
  });

  return (
    <div className="hh-stack" style={{ gap: 0 }}>
      <section className="hh-split hh-split-compact">
        <div>
          <h1 className="hh-split-title">{t('requestForm.heroTitle')}</h1>
          <p>{t('requestForm.heroSubtitle')}</p>
        </div>
        <PhoneMapArt />
      </section>

      <form
        className="hh-uform"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) create.mutate();
        }}
      >
        <h2>{t('requestForm.formTitle')}</h2>

        <div className="hh-alert hh-alert-info hh-between" style={{ marginBottom: 16 }}>
          <span>{t('recurring.fromRequestBanner')}</span>
          <Link to="/recurring/new" className="hh-btn hh-btn-sm hh-btn-primary">
            {t('recurring.registerCta')}
          </Link>
        </div>

        <div className="hh-uform-grid">
          <UField id="pf" label={t('requestForm.patientFirst')} value={patientFirst} onChange={setPatientFirst} />
          <UField id="pl" label={t('requestForm.patientLast')} value={patientLast} onChange={setPatientLast} />
          <UField id="af" label={t('requestForm.attendeeFirst')} value={attendeeFirst} onChange={setAttendeeFirst} />
          <UField id="al" label={t('requestForm.attendeeLast')} value={attendeeLast} onChange={setAttendeeLast} />

          <OtpPhoneField
            id="am"
            label={t('requestForm.attendeeMobile')}
            phone={mobile}
            onPhoneChange={setMobile}
            fullName={`${attendeeFirst} ${attendeeLast}`.trim()}
            roleChoice="SEEKER"
          />

          <div className="hh-ufield">
            <label htmlFor="bg">{t('requestForm.bloodGroup')} <span className="req">*</span></label>
            <select id="bg" required value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}>
              <option value="" disabled>{t('common.select')}</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div className="hh-ufield">
            <label htmlFor="rt">{t('requestForm.requestType')} <span className="req">*</span></label>
            <select id="rt" required value={requestType} onChange={(e) => setRequestType(e.target.value as BloodComponent)}>
              <option value="" disabled>{t('common.select')}</option>
              {REQUEST_TYPE_VALUES.map((val) => (
                <option key={val} value={val}>{translateComponent(val, t, true)}</option>
              ))}
            </select>
          </div>

          <div className="hh-ufield">
            <label htmlFor="qty">{t('requestForm.quantity')} <span className="req">*</span></label>
            <input id="qty" type="number" min={1} max={10} required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            {quantity !== '' && (qty < 1 || qty > 10) && <small className="hh-field-error">{t('requestForm.quantityError')}</small>}
          </div>

          <div className="hh-ufield">
            <label htmlFor="rd">{t('requestForm.requiredDate')} <span className="req">*</span></label>
            <input id="rd" type="date" min={todayIso()} required value={requiredDate} onChange={(e) => setRequiredDate(e.target.value)} />
          </div>

          <UField id="hn" label={t('requestForm.hospitalName')} value={hospital} onChange={setHospital} />

          <div className="hh-ufield hh-span-2">
            <label>{t('requestForm.hospitalArea')} <span className="req">*</span></label>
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
            <label htmlFor="nt">{t('requestForm.notesLabel')}</label>
            <textarea id="nt" maxLength={400} value={notes} onChange={(e) => setNotes(e.target.value)} />
            {flagged && (
              <small className="hh-field-warn">
                <AlertTriangle size={13} /> {t('requestForm.flagWarn')}
              </small>
            )}
          </div>
        </div>

        <div className="hh-stack" style={{ gap: 4 }}>
          <label className="hh-check">
            <input type="checkbox" checked={critical} onChange={(e) => setCritical(e.target.checked)} />
            {t('requestForm.criticalCheck')}
          </label>
          <small className="hh-muted" style={{ paddingLeft: 24 }}>
            {t('requestForm.criticalContactHint')}
          </small>
        </div>
        <div className="hh-alert hh-alert-info" style={{ fontSize: '0.86rem' }}>
          <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{t('requestForm.requesterShareNotice')}</span>
        </div>

        <label className="hh-check">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          <span>
            {t('requestForm.termsPrefix')} <a href="/terms" target="_blank" rel="noopener noreferrer">{t('nav.terms')}</a> {t('common.and')}{' '}
            <a href="/privacy" target="_blank" rel="noopener noreferrer">{t('nav.privacy')}</a>
          </span>
        </label>

        {!verified && mobile.length === 10 && (
          <small className="hh-muted" style={{ textAlign: 'center' }}>{t('requestForm.verifyAttendeeHint')}</small>
        )}
        {create.isError && (
          <div className="hh-alert hh-alert-danger">
            {translateApiError(create.error, t, 'errors.submitRequest')}
          </div>
        )}

        <button type="submit" className="hh-btn hh-btn-primary hh-btn-caps hh-submit" disabled={!ready || create.isPending}>
          {create.isPending ? t('common.submitting') : t('requestForm.submitBtn')}
        </button>
      </form>
    </div>
  );
}

export function UField({
  id,
  label,
  value,
  onChange,
  type = 'text',
  required = true,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <div className="hh-ufield">
      <label htmlFor={id}>
        {label} {required && <span className="req">*</span>}
      </label>
      <input id={id} type={type} required={required} maxLength={type === 'email' ? 120 : 60} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
