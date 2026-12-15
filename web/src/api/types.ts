import type { LanguageCode } from '../i18n';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const COMPONENTS = ['WB', 'PRBC', 'FFP', 'PLATELETS'] as const;
export type BloodComponent = (typeof COMPONENTS)[number];

export type UserRole = 'SUPER_ADMIN' | 'ORG_ADMIN' | 'DONOR' | 'SEEKER';

export interface UserOrganizationSummary {
  id: string;
  name: string;
  kind: string;
  locality: string;
  city: string;
  role: string;
}

export interface SessionUser {
  id: string;
  phone: string;
  fullName: string;
  roles: UserRole[];
  preferredLanguage: LanguageCode;
  organizations: UserOrganizationSummary[];
  unreadNotifications: number;
  hasDonorProfile: boolean;
  donorBloodGroup: BloodGroup | null;
  donorAvailable: boolean | null;
}

export interface ResolvedLocation {
  label: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  suggestedLang: LanguageCode;
  source: 'built_in' | 'nominatim';
}

export interface BloodBankResult {
  id: string;
  name: string;
  kind: string;
  licenseNo: string;
  address: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
  distanceKm: number;
  publicPhone: string;
  publicEmail: string;
  source: string;
  isVerified: boolean;
  matchingUnits: number;
  exactUnits: number;
  inventory: Array<{
    bloodGroup: BloodGroup;
    component: BloodComponent;
    unitsAvailable: number;
    updatedAt: string;
  }>;
  googleMapsUrl: string;
  directionsUrl: string;
}

export interface DonorSearchResult {
  id: string;
  alias: string;
  bloodGroup: BloodGroup;
  matchType: 'EXACT' | 'COMPATIBLE';
  locality: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  distanceKm: number;
  donationCount: number;
  starsCount: number;
  tier: string;
  contactStatus: 'PROTECTED' | 'HIDDEN' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED' | 'COMPLETED';
  contactRequestId: string | null;
  unlockedPhone: string | null;
  unlockedName: string | null;
  directRequestId?: string | null;
  directRequestStatus?: DonorResponseStatus | null;
}

export interface SearchResponse {
  origin: ResolvedLocation;
  bloodGroup: BloodGroup | null;
  component: BloodComponent | null;
  radiusKm: number;
  compatibleGroups: BloodGroup[];
  counts: {
    bloodBanks: number;
    donors: number;
    total: number;
  };
  bloodBanks: BloodBankResult[];
  donors: DonorSearchResult[];
  unified: Array<
    | { resultType: 'BLOOD_BANK'; distanceKm: number; item: BloodBankResult }
    | { resultType: 'DONOR'; distanceKm: number; item: DonorSearchResult }
  >;
}

export interface DonorProfile {
  userId: string;
  bloodGroup: BloodGroup;
  locality: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  isAvailable: boolean;
  supportsRecurring?: boolean;
  lastDonationDate: string | null;
  donationCount: number;
  starsCount: number;
  tier: string;
  livesImpacted: number;
  birthYear?: number | null;
  sex?: 'M' | 'F' | null;
  eligibility: {
    isEligible: boolean;
    daysSinceLastDonation: number | null;
    daysRemaining: number;
    nextEligibleDate: string | null;
  };
}

export interface SentContactRequest {
  id: string;
  donorId: string;
  donorAlias: string;
  donorName: string | null;
  donorPhone: string | null;
  sharesPhone?: boolean;
  bloodRequestId?: string | null;
  donorLocality: string;
  donorCity: string;
  bloodGroup: BloodGroup;
  unitsNeeded: number;
  urgency: 'NORMAL' | 'URGENT';
  hospitalName: string;
  areaLabel: string;
  notes: string;
  status: string;
  respondedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface ReceivedContactRequest {
  id: string;
  seekerId: string;
  seekerName: string;
  seekerPhone: string;
  bloodGroup: BloodGroup;
  unitsNeeded: number;
  urgency: 'NORMAL' | 'URGENT';
  hospitalName: string;
  areaLabel: string;
  notes: string;
  status: string;
  approvalToken: string;
  respondedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  isMine: boolean;
  body: string;
  flagged?: boolean;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  recipientPhone?: string;
  channel: 'IN_APP' | 'SMS_SIM' | 'WHATSAPP_SIM';
  kind: string;
  title: string;
  body: string;
  actionUrl: string;
  metadata: Record<string, unknown>;
  readAt?: string | null;
  createdAt: string;
}

export interface BloodCamp {
  id: string;
  organization_id: string | null;
  organization_name: string;
  organization_phone: string;
  title: string;
  locality: string;
  city: string;
  district?: string;
  state?: string;
  address: string;
  lat: number;
  lng: number;
  starts_at: string;
  ends_at: string;
  time_window?: string;
  conducted_by?: string;
  organized_by?: string;
  contact_phone?: string;
  camp_type?: string;
  source?: 'eraktkosh_mock' | 'hemohub_org';
  is_verified_org?: boolean;
  distance_km?: number | null;
  google_maps_url?: string;
  directions_url?: string;
  description: string;
}

export interface CampsResponse {
  camps: BloodCamp[];
  states?: string[];
  districts?: string[];
  syncMeta?: {
    source: string;
    label: string;
    lastSyncedAt: string;
    mockCount: number;
    orgCount: number;
  };
}

// ---------- Broadcast blood requests ----------

export type RequestUrgency = 'NORMAL' | 'URGENT' | 'CRITICAL';
export type BloodRequestStatus = 'OPEN' | 'FULFILLED' | 'CANCELLED' | 'EXPIRED';
export type DonorResponseStatus = 'ALERTED' | 'ACCEPTED_SHARE' | 'ACCEPTED_PRIVATE' | 'DECLINED' | 'WITHDRAWN';

export interface BloodRequest {
  id: string;
  requesterId: string;
  patientName: string;
  patientFirstName?: string;
  patientLastName?: string;
  attendeeFirstName?: string;
  attendeeLastName?: string;
  attendeePhone?: string;
  requiredDate?: string | null;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsNeeded: number;
  unitsFulfilled: number;
  urgency: RequestUrgency;
  isSos: boolean;
  isEmergency?: boolean;
  hospitalName: string;
  areaLabel: string;
  notes: string;
  status: BloodRequestStatus;
  wave: number;
  radiusKm: number;
  maxWave: number;
  canExpand: boolean;
  lastWaveAt: string;
  isVerified: boolean;
  recurringRegistrationId?: string | null;
  targetDonorId?: string | null;
  flagged: boolean;
  flagReasons: string[];
  expiresAt: string;
  closedAt: string | null;
  createdAt: string;
  alertedCount?: number;
  acceptedCount?: number;
}

export interface AcceptedDonor {
  responseId: string;
  donorId: string;
  alias: string;
  name: string;
  phone: string | null;
  sharesPhone: boolean;
  contactConsented?: boolean;
  bloodGroup: BloodGroup;
  locality: string;
  distanceKm: number;
  verifiedDonor: boolean;
  contactRequestId: string | null;
  respondedAt: string | null;
}

export interface NearbyStock {
  organizationId: string;
  name: string;
  locality: string;
  city: string;
  publicPhone: string;
  distanceKm: number;
  totalUnits: number;
  lastUpdated: string;
  groups: { bloodGroup: string; units: number }[];
}

export interface BloodRequestDetail {
  request: BloodRequest;
  counts: { alerted: number; accepted: number; declined: number; withdrawn: number };
  acceptedDonors: AcceptedDonor[];
  nearbyStock: NearbyStock[];
  waveRadiiKm: number[];
  alerted?: number;
  centresAlerted?: number;
}

export interface FeedItem {
  id: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsNeeded: number;
  unitsFulfilled: number;
  unitsLeft?: number;
  urgency: RequestUrgency;
  isSos: boolean;
  isEmergency?: boolean;
  hospitalName: string;
  areaLabel: string;
  isVerified: boolean;
  requiredDate: string | null;
  distanceKm: number;
  createdAt: string;
  isMine: boolean;
  myStatus: DonorResponseStatus | null;
  canHelp: boolean | null;
}

export interface DonorAlert {
  responseId: string;
  responseStatus: DonorResponseStatus;
  distanceKm: number;
  contactRequestId: string | null;
  alertedAt: string;
  requesterName: string;
  requesterPhone?: string | null;
  attendeeName?: string | null;
  request: BloodRequest;
}

export const RECURRING_CONDITIONS = [
  'THALASSEMIA',
  'SICKLE_CELL',
  'APLASTIC_ANEMIA',
  'DIALYSIS',
  'OTHER',
] as const;
export type RecurringCondition = (typeof RECURRING_CONDITIONS)[number];
export type RecurringStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED';

export interface RecurringRegistration {
  id: string;
  userId: string;
  patientFirstName: string;
  patientLastName: string;
  attendeeFirstName: string;
  attendeeLastName: string;
  attendeePhone: string;
  conditionType: RecurringCondition;
  conditionNotes: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsPerCycle: number;
  intervalDays: number;
  reminderDaysBefore: number;
  hospitalName: string;
  areaLabel: string;
  lat: number;
  lng: number;
  nextDueDate: string;
  lastTransfusionDate: string | null;
  status: RecurringStatus;
  isVerified: boolean;
  verifiedByOrg: string | null;
  verifiedOrgName: string | null;
  verifiedAt: string | null;
  activeCycleRequestId: string | null;
  daysUntilDue: number;
  nearbyStock: NearbyStock[];
  rotatingPoolCount: number;
  totalEligibleDonors: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrgRecurringRegistration {
  id: string;
  patientName: string;
  conditionType: RecurringCondition;
  conditionNotes: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsPerCycle: number;
  intervalDays: number;
  nextDueDate: string;
  hospitalName: string;
  areaLabel: string;
  isVerified: boolean;
  verifiedByOrg: string | null;
  distanceKm: number;
  createdAt: string;
}

export const COMPONENT_LABELS: Record<BloodComponent, string> = {
  WB: 'Whole blood',
  PRBC: 'RBC',
  FFP: 'Plasma',
  PLATELETS: 'Platelets',
};

export function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  return `${Math.round(hrs / 24)} d ago`;
}
