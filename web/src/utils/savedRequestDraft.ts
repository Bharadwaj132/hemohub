import type { BloodComponent } from '../api/types';

const STORAGE_PREFIX = 'hemohub_direct_request_draft:';
const ANON_KEY = `${STORAGE_PREFIX}anon`;

export interface SavedRequestDraft {
  patientFirstName: string;
  patientLastName: string;
  attendeeFirstName: string;
  attendeeLastName: string;
  attendeePhone: string;
  component: BloodComponent | '';
  unitsNeeded: string;
  requiredDate: string;
  hospitalName: string;
  areaLabel: string;
  lat?: number;
  lng?: number;
  notes: string;
  critical: boolean;
  savedAt: string;
}

function keyForUser(userId?: string): string {
  return userId ? `${STORAGE_PREFIX}${userId}` : ANON_KEY;
}

function readDraftKey(key: string): SavedRequestDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedRequestDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      patientFirstName: typeof parsed.patientFirstName === 'string' ? parsed.patientFirstName : '',
      patientLastName: typeof parsed.patientLastName === 'string' ? parsed.patientLastName : '',
      attendeeFirstName: typeof parsed.attendeeFirstName === 'string' ? parsed.attendeeFirstName : '',
      attendeeLastName: typeof parsed.attendeeLastName === 'string' ? parsed.attendeeLastName : '',
      attendeePhone: typeof parsed.attendeePhone === 'string' ? parsed.attendeePhone : '',
      component:
        parsed.component === 'WB' ||
        parsed.component === 'PRBC' ||
        parsed.component === 'FFP' ||
        parsed.component === 'PLATELETS'
          ? parsed.component
          : '',
      unitsNeeded: typeof parsed.unitsNeeded === 'string' && parsed.unitsNeeded ? parsed.unitsNeeded : '1',
      requiredDate: typeof parsed.requiredDate === 'string' ? parsed.requiredDate : '',
      hospitalName: typeof parsed.hospitalName === 'string' ? parsed.hospitalName : '',
      areaLabel: typeof parsed.areaLabel === 'string' ? parsed.areaLabel : '',
      lat: typeof parsed.lat === 'number' ? parsed.lat : undefined,
      lng: typeof parsed.lng === 'number' ? parsed.lng : undefined,
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      critical: Boolean(parsed.critical),
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    return null;
  }
}

export function loadSavedRequestDraft(userId?: string): SavedRequestDraft | null {
  if (userId) {
    const userDraft = readDraftKey(keyForUser(userId));
    if (userDraft) return userDraft;
  }
  return readDraftKey(ANON_KEY);
}

export function saveRequestDraft(draft: Omit<SavedRequestDraft, 'savedAt'>, userId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: SavedRequestDraft = { ...draft, savedAt: new Date().toISOString() };
    window.localStorage.setItem(keyForUser(userId), JSON.stringify(payload));
    if (userId) {
      window.localStorage.removeItem(ANON_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function clearSavedRequestDraft(userId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      window.localStorage.removeItem(keyForUser(userId));
    }
    window.localStorage.removeItem(ANON_KEY);
  } catch {
    // Ignore storage restrictions.
  }
}
