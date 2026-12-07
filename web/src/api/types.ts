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
  contactStatus: 'HIDDEN' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED' | 'COMPLETED';
  contactRequestId: string | null;
  unlockedPhone: string | null;
  unlockedName: string | null;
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
  lastDonationDate: string | null;
  donationCount: number;
  starsCount: number;
  tier: string;
  livesImpacted: number;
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
  organization_id: string;
  organization_name: string;
  organization_phone: string;
  title: string;
  locality: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  starts_at: string;
  ends_at: string;
  description: string;
}
