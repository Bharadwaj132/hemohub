import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import {
  BLOOD_GROUPS,
  RECURRING_CONDITIONS,
  type BloodComponent,
  type BloodGroup,
  type RecurringCondition,
  type RecurringRegistration,
  type ResolvedLocation,
} from '../api/types';
import { AreaSearchInput } from '../components/AreaSearchInput';
import { PhoneMapArt } from '../components/Illustrations';
import { OtpPhoneField } from '../components/OtpPhoneField';
import { useAuth } from '../context/useAuth';
import { translateApiError, translateComponent, translateCondition } from '../i18n/format';
import { hasFlaggedText, todayIso } from '../utils/requestHelpers';
import { UField } from './NewRequestPage';

const COMPONENT_VALUES: BloodComponent[] = ['PRBC', 'WB', 'PLATELETS', 'FFP'];
const INTERVAL_PRESETS = [14, 21, 28] as const;
const REMINDER_DAY_OPTIONS = [1, 3, 5, 7] as const;

export function RecurringRegisterPage() {
  const { t } = useTranslation();
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [patientFirst, setPatientFirst] = useState('');
  const [patientLast, setPatientLast] = useState('');
  const [attendeeFirst, setAttendeeFirst] = useState('');
  const [attendeeLast, setAttendeeLast] = useState('');
  const [mobile, setMobile] = useState('');
  const [conditionType, setConditionType] = useState<RecurringCondition>('THALASSEMIA');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | ''>('');
  const [component, setComponent] = useState<BloodComponent>('PRBC');
  const [unitsPerCycle, setUnitsPerCycle] = useState('1');
  const [intervalDays, setIntervalDays] = useState('21');
  const [reminderDaysBefore, setReminderDaysBefore] = useState('3');
  const [nextDueDate, setNextDueDate] = useState('');
  const [hospital, setHospital] = useState('');
  const [area, setArea] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>();
  const [conditionNotes, setConditionNotes] = useState('');
  const [terms, setTerms] = useState(false);

  useEffect(() => {
    if (user) {
      setMobile((m) => m || user.phone.replace(/^\+91/, ''));
      const [first, ...rest] = (user.fullName || '').split(' (')[0].split(' ');
      setAttendeeFirst((v) => v || first || '');
      setAttendeeLast((v) => v || rest.join(' '));
    }
  }, [user]);

  const verified = Boolean(user && user.phone === `+91${mobile}`);
  const unitsNum = Number(unitsPerCycle);
  const intervalNum = Number(intervalDays);
  const flagged = hasFlaggedText(conditionNotes);

  const ready =
    patientFirst.trim() &&
    patientLast.trim() &&
    attendeeFirst.trim() &&
    attendeeLast.trim() &&
    verified &&
    bloodGroup &&
    unitsNum >= 1 &&
    unitsNum <= 10 &&
    intervalNum >= 7 &&
    intervalNum <= 90 &&
    nextDueDate &&
    hospital.trim().length >= 2 &&
    area.trim() &&
    terms &&
    !flagged;

  const register = useMutation({
    mutationFn: () =>
      apiFetch<{ registration: RecurringRegistration }>('/recurring-registrations', {
        method: 'POST',
        body: JSON.stringify({
          patientFirstName: patientFirst.trim(),
          patientLastName: patientLast.trim(),
          attendeeFirstName: attendeeFirst.trim(),
          attendeeLastName: attendeeLast.trim(),
          attendeePhone: `+91${mobile}`,
          conditionType,
          conditionNotes: conditionNotes.trim(),
          bloodGroup,
          component,
          unitsPerCycle: unitsNum,
          intervalDays: intervalNum,
          reminderDaysBefore: Number(reminderDaysBefore),
          nextDueDate,
          hospitalName: hospital.trim(),
          areaLabel: area.trim(),
          lat: coords?.lat,
          lng: coords?.lng,
        }),
      }),
    onSuccess: async () => {
      await refreshUser();
      navigate('/requests', { state: { recurringCreated: true } });
    },
  });

  return (
    <div className="hh-stack" style={{ gap: 0 }}>
      <section className="hh-split hh-split-compact">
        <div>
          <h1 className="hh-split-title">{t('recurring.heroTitle')}</h1>
          <p>{t('recurring.heroSubtitle')}</p>
        </div>
        <PhoneMapArt />
      </section>

      <form
        className="hh-uform"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) register.mutate();
        }}
      >
        <div className="hh-row" style={{ gap: 8, marginBottom: 4 }}>
          <CalendarClock size={20} color="var(--hh-primary)" />
          <h2 style={{ margin: 0 }}>{t('recurring.formTitle')}</h2>
        </div>
        <p className="hh-muted" style={{ marginTop: 0, marginBottom: 18, fontSize: '0.9rem' }}>
          {t('recurring.formSubtitle')}
        </p>

        <div className="hh-uform-grid">
          <UField id="rpf" label={t('requestForm.patientFirst')} value={patientFirst} onChange={setPatientFirst} />
          <UField id="rpl" label={t('requestForm.patientLast')} value={patientLast} onChange={setPatientLast} />
          <UField id="raf" label={t('requestForm.attendeeFirst')} value={attendeeFirst} onChange={setAttendeeFirst} />
          <UField id="ral" label={t('requestForm.attendeeLast')} value={attendeeLast} onChange={setAttendeeLast} />

          <OtpPhoneField
            id="ram"
            label={t('requestForm.attendeeMobile')}
            phone={mobile}
            onPhoneChange={setMobile}
            fullName={`${attendeeFirst} ${attendeeLast}`.trim()}
            roleChoice="SEEKER"
          />

          <div className="hh-ufield">
            <label htmlFor="rcond">{t('recurring.conditionLabel')} <span className="req">*</span></label>
            <select
              id="rcond"
              value={conditionType}
              onChange={(e) => setConditionType(e.target.value as RecurringCondition)}
            >
              {RECURRING_CONDITIONS.map((c) => (
                <option key={c} value={c}>{translateCondition(c, t)}</option>
              ))}
            </select>
          </div>

          <div className="hh-ufield">
            <label htmlFor="rbg">{t('requestForm.bloodGroup')} <span className="req">*</span></label>
            <select id="rbg" required value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}>
              <option value="" disabled>{t('common.select')}</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div className="hh-ufield">
            <label htmlFor="rcmp">{t('requestForm.requestType')} <span className="req">*</span></label>
            <select id="rcmp" value={component} onChange={(e) => setComponent(e.target.value as BloodComponent)}>
              {COMPONENT_VALUES.map((c) => (
                <option key={c} value={c}>{translateComponent(c, t, true)}</option>
              ))}
            </select>
          </div>

          <div className="hh-ufield">
            <label htmlFor="runits">{t('recurring.unitsPerCycle')} <span className="req">*</span></label>
            <input
              id="runits"
              type="number"
              min={1}
              max={10}
              required
              value={unitsPerCycle}
              onChange={(e) => setUnitsPerCycle(e.target.value)}
            />
          </div>

          <div className="hh-ufield">
            <label htmlFor="rint">{t('recurring.intervalLabel')} <span className="req">*</span></label>
            <input
              id="rint"
              type="number"
              min={7}
              max={90}
              required
              value={intervalDays}
              onChange={(e) => setIntervalDays(e.target.value)}
            />
            <div className="hh-chips" style={{ marginTop: 6 }}>
              {INTERVAL_PRESETS.map((days) => (
                <button
                  key={days}
                  type="button"
                  className={`hh-chip ${intervalDays === String(days) ? 'selected' : ''}`}
                  onClick={() => setIntervalDays(String(days))}
                >
                  {t('recurring.everyDays', { days })}
                </button>
              ))}
            </div>
          </div>

          <div className="hh-ufield">
            <label htmlFor="rdue">{t('recurring.nextDueDate')} <span className="req">*</span></label>
            <input
              id="rdue"
              type="date"
              min={todayIso()}
              required
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
            />
          </div>

          <div className="hh-ufield">
            <label htmlFor="rrem">{t('recurring.reminderLeadLabel')} <span className="req">*</span></label>
            <select
              id="rrem"
              value={reminderDaysBefore}
              onChange={(e) => setReminderDaysBefore(e.target.value)}
            >
              {REMINDER_DAY_OPTIONS.map((d) => (
                <option key={d} value={String(d)}>
                  {t('recurring.daysBeforeOption', { days: d })}
                </option>
              ))}
            </select>
          </div>

          <UField id="rhn" label={t('requestForm.hospitalName')} value={hospital} onChange={setHospital} />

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
            <label htmlFor="rnotes">{t('recurring.notesLabel')}</label>
            <textarea
              id="rnotes"
              maxLength={400}
              placeholder={t('recurring.notesPlaceholder')}
              value={conditionNotes}
              onChange={(e) => setConditionNotes(e.target.value)}
            />
            {flagged && (
              <small className="hh-field-warn">
                <AlertTriangle size={13} /> {t('requestForm.flagWarn')}
              </small>
            )}
          </div>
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
        {register.isError && (
          <div className="hh-alert hh-alert-danger">
            {translateApiError(register.error, t, 'errors.submitRequest')}
          </div>
        )}

        <button type="submit" className="hh-btn hh-btn-primary hh-btn-caps hh-submit" disabled={!ready || register.isPending}>
          {register.isPending ? t('common.submitting') : t('recurring.submitBtn')}
        </button>
      </form>
    </div>
  );
}
