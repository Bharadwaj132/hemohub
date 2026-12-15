import { closePool, getPool } from './pool';
import { roundPrivacyCoord } from '../services/geo';
import { computeStarTier } from '../services/cooldown';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export const COMPONENTS = ['WB', 'PRBC', 'FFP', 'PLATELETS'] as const;

interface OrgSeed {
  id: string;
  name: string;
  kind: 'BLOOD_BANK' | 'HOSPITAL_BLOOD_CENTRE';
  licenseNo: string;
  address: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
  publicPhone: string;
  publicEmail: string;
  stockBoost?: Partial<Record<(typeof BLOOD_GROUPS)[number], number>>;
}

const ORGANIZATIONS: OrgSeed[] = [
  {
    id: '11111111-1111-4111-8111-111111110001',
    name: 'KIMS Blood Centre & Transfusion Hub',
    kind: 'HOSPITAL_BLOOD_CENTRE',
    licenseNo: 'TS/HYD/BB/1042',
    address: 'Plot 1-8-31/1, Kondapur Main Road, near Botanical Garden',
    locality: 'Kondapur',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500084',
    lat: 17.4638,
    lng: 78.3592,
    publicPhone: '+914044885000',
    publicEmail: 'bloodbank.kondapur@kims-demo.org',
    stockBoost: { 'O+': 12, 'B+': 9, 'A+': 7, 'O-': 3 },
  },
  {
    id: '11111111-1111-4111-8111-111111110002',
    name: 'Apollo Hospitals Blood Bank',
    kind: 'HOSPITAL_BLOOD_CENTRE',
    licenseNo: 'TS/HYD/BB/1009',
    address: 'Road No. 72, Film Nagar, Jubilee Hills',
    locality: 'Jubilee Hills',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500033',
    lat: 17.4152,
    lng: 78.4126,
    publicPhone: '+914023607777',
    publicEmail: 'bloodcentre.jh@apollo-demo.org',
    stockBoost: { 'O+': 10, 'A+': 8, 'AB+': 5, 'B-': 2 },
  },
  {
    id: '11111111-1111-4111-8111-111111110003',
    name: 'Indian Red Cross Society Blood Bank',
    kind: 'BLOOD_BANK',
    licenseNo: 'TS/HYD/BB/1001',
    address: 'Beside Maitrivanam Complex, Ameerpet',
    locality: 'Ameerpet',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500038',
    lat: 17.4374,
    lng: 78.4455,
    publicPhone: '+914023731100',
    publicEmail: 'ameerpet@redcross-demo.org',
    stockBoost: { 'O+': 14, 'B+': 11, 'A+': 6, 'O-': 4 },
  },
  {
    id: '11111111-1111-4111-8111-111111110004',
    name: 'Medicover Blood Centre Madhapur',
    kind: 'HOSPITAL_BLOOD_CENTRE',
    licenseNo: 'TS/HYD/BB/1087',
    address: 'HUDA Techno Enclave, Sector 2, Madhapur',
    locality: 'Madhapur',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500081',
    lat: 17.4467,
    lng: 78.3821,
    publicPhone: '+914068334455',
    publicEmail: 'blood@medicover-demo.org',
    stockBoost: { 'A+': 9, 'B+': 8, 'O+': 7 },
  },
  {
    id: '11111111-1111-4111-8111-111111110005',
    name: 'Continental Blood Transfusion Centre',
    kind: 'HOSPITAL_BLOOD_CENTRE',
    licenseNo: 'TS/HYD/BB/1103',
    address: 'IT & Financial District, Nanakramguda, Gachibowli',
    locality: 'Gachibowli',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500032',
    lat: 17.4176,
    lng: 78.3396,
    publicPhone: '+914067000000',
    publicEmail: 'transfusion@continental-demo.org',
    stockBoost: { 'O+': 11, 'AB-': 2, 'B+': 6 },
  },
  {
    id: '11111111-1111-4111-8111-111111110006',
    name: 'NTR Memorial Trust Blood Centre',
    kind: 'BLOOD_BANK',
    licenseNo: 'TS/HYD/BB/1018',
    address: 'Road No. 2, Banjara Hills',
    locality: 'Banjara Hills',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500034',
    lat: 17.4227,
    lng: 78.4316,
    publicPhone: '+914030799999',
    publicEmail: 'bloodbank@ntrmemorial-demo.org',
    stockBoost: { 'O+': 15, 'A+': 10, 'B+': 10, 'A-': 3 },
  },
  {
    id: '11111111-1111-4111-8111-111111110007',
    name: 'Gandhi Hospital Central Blood Bank',
    kind: 'HOSPITAL_BLOOD_CENTRE',
    licenseNo: 'TS/HYD/BB/1003',
    address: 'Musheerabad Main Road, Secunderabad',
    locality: 'Secunderabad',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500003',
    lat: 17.4241,
    lng: 78.5042,
    publicPhone: '+914027505566',
    publicEmail: 'bloodbank@gandhi-demo.gov.in',
    stockBoost: { 'O+': 18, 'B+': 14, 'A+': 11 },
  },
  {
    id: '11111111-1111-4111-8111-111111110008',
    name: 'Pranaam Blood & Component Bank',
    kind: 'BLOOD_BANK',
    licenseNo: 'TS/HYD/BB/1144',
    address: 'KPHB Phase 1, Kukatpally Main Road',
    locality: 'Kukatpally',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500072',
    lat: 17.4926,
    lng: 78.3991,
    publicPhone: '+914023057890',
    publicEmail: 'info@pranaambb-demo.org',
    stockBoost: { 'B+': 9, 'O+': 8, 'AB+': 4 },
  },
  {
    id: '11111111-1111-4111-8111-111111110009',
    name: 'Kamineni Blood Centre LB Nagar',
    kind: 'HOSPITAL_BLOOD_CENTRE',
    licenseNo: 'TS/HYD/BB/1055',
    address: 'Inner Ring Road, LB Nagar',
    locality: 'LB Nagar',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500068',
    lat: 17.3496,
    lng: 78.5508,
    publicPhone: '+914039879999',
    publicEmail: 'blood@kamineni-demo.org',
    stockBoost: { 'O+': 10, 'B+': 7, 'A+': 5 },
  },
  {
    id: '11111111-1111-4111-8111-111111110010',
    name: 'Lifeline Regional Blood Bank',
    kind: 'BLOOD_BANK',
    licenseNo: 'TS/HYD/BB/1172',
    address: 'Chaitanyapuri Main Road, Dilsukhnagar',
    locality: 'Dilsukhnagar',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500060',
    lat: 17.3684,
    lng: 78.5269,
    publicPhone: '+914024045511',
    publicEmail: 'support@lifelinebb-demo.org',
  },
  {
    id: '11111111-1111-4111-8111-111111110011',
    name: 'Sankalp Voluntary Blood Bank',
    kind: 'BLOOD_BANK',
    licenseNo: 'TS/HYD/BB/1191',
    address: 'Ring Road, Mehdipatnam',
    locality: 'Mehdipatnam',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500028',
    lat: 17.3951,
    lng: 78.4317,
    publicPhone: '+914023514422',
    publicEmail: 'contact@sankalpbb-demo.org',
  },
  {
    id: '11111111-1111-4111-8111-111111110012',
    name: 'Matrix Blood Bank Uppal',
    kind: 'BLOOD_BANK',
    licenseNo: 'TS/HYD/BB/1208',
    address: 'Warangal Highway, Uppal X Roads',
    locality: 'Uppal',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500039',
    lat: 17.4051,
    lng: 78.5597,
    publicPhone: '+914027206633',
    publicEmail: 'uppal@matrixbb-demo.org',
  },
  // Bengaluru
  {
    id: '11111111-1111-4111-8111-111111110013',
    name: 'Chinmaya Mission Hospital Blood Bank',
    kind: 'HOSPITAL_BLOOD_CENTRE',
    licenseNo: 'KA/BLR/BB/2014',
    address: 'CMH Road, Indiranagar Stage 1',
    locality: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    lat: 12.9781,
    lng: 77.6435,
    publicPhone: '+918025280461',
    publicEmail: 'bloodbank@cmh-demo.org',
    stockBoost: { 'O+': 11, 'O-': 3, 'A+': 8 },
  },
  {
    id: '11111111-1111-4111-8111-111111110014',
    name: 'St. Johns Medical Centre Blood Bank',
    kind: 'HOSPITAL_BLOOD_CENTRE',
    licenseNo: 'KA/BLR/BB/2003',
    address: 'Sarjapur Road, Koramangala 3rd Block',
    locality: 'Koramangala',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560034',
    lat: 12.9296,
    lng: 77.6202,
    publicPhone: '+918022065000',
    publicEmail: 'bloodbank@stjohns-demo.org',
    stockBoost: { 'O+': 13, 'B+': 10, 'A+': 9 },
  },
  {
    id: '11111111-1111-4111-8111-111111110015',
    name: 'Manipal Hospital Blood Centre Whitefield',
    kind: 'HOSPITAL_BLOOD_CENTRE',
    licenseNo: 'KA/BLR/BB/2088',
    address: 'ITPL Main Road, Whitefield',
    locality: 'Whitefield',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560066',
    lat: 12.9852,
    lng: 77.7289,
    publicPhone: '+918025024444',
    publicEmail: 'blood@manipal-demo.org',
  },
  {
    id: '11111111-1111-4111-8111-111111110016',
    name: 'Rashtrotthana Blood Centre Jayanagar',
    kind: 'BLOOD_BANK',
    licenseNo: 'KA/BLR/BB/2041',
    address: '4th Block, Jayanagar',
    locality: 'Jayanagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560011',
    lat: 12.9287,
    lng: 77.5838,
    publicPhone: '+918026630422',
    publicEmail: 'care@rashtrotthana-demo.org',
  },
];

interface DonorSeed {
  id: string;
  phone: string;
  name: string;
  bloodGroup: (typeof BLOOD_GROUPS)[number];
  locality: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  isAvailable: boolean;
  daysAgoDonated: number | null;
  donationCount: number;
  lang: 'en' | 'te' | 'hi' | 'kn';
}

const FEATURED_DONORS: DonorSeed[] = [
  {
    id: '22222222-2222-4222-8222-222222220101',
    phone: '+919000000101',
    name: 'Ravi Teja',
    bloodGroup: 'O+',
    locality: 'Kondapur',
    city: 'Hyderabad',
    state: 'Telangana',
    lat: 17.4622,
    lng: 78.3568,
    isAvailable: true,
    daysAgoDonated: 140,
    donationCount: 4,
    lang: 'te',
  },
  {
    id: '22222222-2222-4222-8222-222222220102',
    phone: '+919000000102',
    name: 'Sneha Kulkarni',
    bloodGroup: 'O+',
    locality: 'Kondapur',
    city: 'Hyderabad',
    state: 'Telangana',
    lat: 17.464,
    lng: 78.358,
    isAvailable: true,
    daysAgoDonated: 15, // Inside 90-day cooldown -> MUST be excluded from search!
    donationCount: 3,
    lang: 'en',
  },
  {
    id: '22222222-2222-4222-8222-222222220103',
    phone: '+919000000103',
    name: 'Kiran Kumar',
    bloodGroup: 'B+',
    locality: 'Ameerpet',
    city: 'Hyderabad',
    state: 'Telangana',
    lat: 17.4375,
    lng: 78.4482,
    isAvailable: true,
    daysAgoDonated: 200,
    donationCount: 2,
    lang: 'te',
  },
  {
    id: '22222222-2222-4222-8222-222222220104',
    phone: '+919000000104',
    name: 'Divya Sharma',
    bloodGroup: 'A+',
    locality: 'Madhapur',
    city: 'Hyderabad',
    state: 'Telangana',
    lat: 17.4483,
    lng: 78.3915,
    isAvailable: true,
    daysAgoDonated: 45, // Inside 90-day cooldown -> excluded
    donationCount: 2,
    lang: 'hi',
  },
  {
    id: '22222222-2222-4222-8222-222222220105',
    phone: '+919000000105',
    name: 'Pranav Nair',
    bloodGroup: 'O-',
    locality: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    lat: 12.9784,
    lng: 77.6408,
    isAvailable: true,
    daysAgoDonated: 190,
    donationCount: 6,
    lang: 'kn',
  },
  {
    id: '22222222-2222-4222-8222-222222220106',
    phone: '+919000000106',
    name: 'Ananya Reddy',
    bloodGroup: 'A+',
    locality: 'Kondapur',
    city: 'Hyderabad',
    state: 'Telangana',
    lat: 17.4601,
    lng: 78.3612,
    isAvailable: true,
    daysAgoDonated: null,
    donationCount: 1,
    lang: 'te',
  },
  {
    id: '22222222-2222-4222-8222-222222220107',
    phone: '+919000000107',
    name: 'Mohammed Irfan',
    bloodGroup: 'B+',
    locality: 'Gachibowli',
    city: 'Hyderabad',
    state: 'Telangana',
    lat: 17.4401,
    lng: 78.3489,
    isAvailable: true,
    daysAgoDonated: 120,
    donationCount: 5,
    lang: 'en',
  },
  {
    id: '22222222-2222-4222-8222-222222220108',
    phone: '+919000000108',
    name: 'Lakshmi Narayana',
    bloodGroup: 'AB+',
    locality: 'Madhapur',
    city: 'Hyderabad',
    state: 'Telangana',
    lat: 17.4491,
    lng: 78.3932,
    isAvailable: true,
    daysAgoDonated: 300,
    donationCount: 10,
    lang: 'te',
  },
  {
    id: '22222222-2222-4222-8222-222222220109',
    phone: '+919000000109',
    name: 'Rohan Deshmukh',
    bloodGroup: 'O-',
    locality: 'Kondapur',
    city: 'Hyderabad',
    state: 'Telangana',
    lat: 17.4589,
    lng: 78.3522,
    isAvailable: true,
    daysAgoDonated: 110,
    donationCount: 3,
    lang: 'en',
  },
  {
    id: '22222222-2222-4222-8222-222222220110',
    phone: '+919000000110',
    name: 'Kavya Gowda',
    bloodGroup: 'A-',
    locality: 'Koramangala',
    city: 'Bengaluru',
    state: 'Karnataka',
    lat: 12.9352,
    lng: 77.6245,
    isAvailable: true,
    daysAgoDonated: 150,
    donationCount: 2,
    lang: 'kn',
  },
];

const EXTRA_AREA_CENTRES = [
  { locality: 'Banjara Hills', city: 'Hyderabad', state: 'Telangana', lat: 17.4156, lng: 78.4347 },
  { locality: 'Jubilee Hills', city: 'Hyderabad', state: 'Telangana', lat: 17.4311, lng: 78.4112 },
  { locality: 'Secunderabad', city: 'Hyderabad', state: 'Telangana', lat: 17.4399, lng: 78.4983 },
  { locality: 'Kukatpally', city: 'Hyderabad', state: 'Telangana', lat: 17.4948, lng: 78.3996 },
  { locality: 'LB Nagar', city: 'Hyderabad', state: 'Telangana', lat: 17.3457, lng: 78.5522 },
  { locality: 'Dilsukhnagar', city: 'Hyderabad', state: 'Telangana', lat: 17.3688, lng: 78.5247 },
  { locality: 'Mehdipatnam', city: 'Hyderabad', state: 'Telangana', lat: 17.3959, lng: 78.4310 },
  { locality: 'Uppal', city: 'Hyderabad', state: 'Telangana', lat: 17.4058, lng: 78.5591 },
  { locality: 'Whitefield', city: 'Bengaluru', state: 'Karnataka', lat: 12.9698, lng: 77.7500 },
  { locality: 'Jayanagar', city: 'Bengaluru', state: 'Karnataka', lat: 12.9299, lng: 77.5824 },
];

const EXTRA_NAMES = [
  'Karthik Varma', 'Pooja Mehta', 'Siddharth Rao', 'Neha Gupta', 'Vikram Aditya',
  'Harika Devi', 'Arvind Krishnan', 'Meera Joshi', 'Suresh Babu', 'Tanvi Patel',
  'Nikhil Chowdary', 'Shruti Hegde', 'Deepak Verma', 'Swathi Reddy', 'Manoj Tiwari',
  'Aishwarya Iyer', 'Tarun Kumar', 'Bhavana Shetty', 'Varun Menon', 'Keerthi Prasad',
];

function daysAgoIso(days: number): string {
  const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

interface DemoRequestSeed {
  id: string;
  bloodGroup: (typeof BLOOD_GROUPS)[number];
  component: (typeof COMPONENTS)[number];
  unitsNeeded: number;
  urgency: 'NORMAL' | 'URGENT' | 'CRITICAL';
  isSos: boolean;
  hospitalName: string;
  areaLabel: string;
  lat: number;
  lng: number;
  patientFirst: string;
  patientLast: string;
  notes: string;
}

const DEMO_BLOOD_REQUESTS: DemoRequestSeed[] = [
  {
    id: '33333333-3333-4333-8333-333333330101',
    bloodGroup: 'O+',
    component: 'PRBC',
    unitsNeeded: 2,
    urgency: 'CRITICAL',
    isSos: false,
    hospitalName: 'KIMS Kondapur',
    areaLabel: 'Kondapur',
    lat: 17.4625,
    lng: 78.3575,
    patientFirst: 'Suresh',
    patientLast: 'Rao',
    notes: 'Emergency surgery requirement in ICU ward',
  },
  {
    id: '33333333-3333-4333-8333-333333330102',
    bloodGroup: 'AB-',
    component: 'PRBC',
    unitsNeeded: 1,
    urgency: 'URGENT',
    isSos: false,
    hospitalName: 'Medicover Hospital',
    areaLabel: 'Madhapur',
    lat: 17.4467,
    lng: 78.3821,
    patientFirst: 'Lakshmi',
    patientLast: 'Devi',
    notes: 'Scheduled orthopedic support unit',
  },
  {
    id: '33333333-3333-4333-8333-333333330103',
    bloodGroup: 'O-',
    component: 'WB',
    unitsNeeded: 2,
    urgency: 'CRITICAL',
    isSos: true,
    hospitalName: 'Apollo Hospitals',
    areaLabel: 'Jubilee Hills',
    lat: 17.4152,
    lng: 78.4126,
    patientFirst: 'Rohan',
    patientLast: 'Kulkarni',
    notes: 'Urgent trauma care requirement',
  },
  {
    id: '33333333-3333-4333-8333-333333330104',
    bloodGroup: 'B+',
    component: 'PLATELETS',
    unitsNeeded: 2,
    urgency: 'URGENT',
    isSos: false,
    hospitalName: 'Continental Hospitals',
    areaLabel: 'Gachibowli',
    lat: 17.4176,
    lng: 78.3396,
    patientFirst: 'Ananya',
    patientLast: 'Reddy',
    notes: 'Single donor / random donor platelet support',
  },
  {
    id: '33333333-3333-4333-8333-333333330105',
    bloodGroup: 'A+',
    component: 'FFP',
    unitsNeeded: 3,
    urgency: 'NORMAL',
    isSos: false,
    hospitalName: 'NIMS Specialty Block',
    areaLabel: 'Ameerpet',
    lat: 17.4375,
    lng: 78.4482,
    patientFirst: 'Karthik',
    patientLast: 'Nair',
    notes: 'Planned inpatient transfusion',
  },
  {
    id: '33333333-3333-4333-8333-333333330106',
    bloodGroup: 'O+',
    component: 'PRBC',
    unitsNeeded: 2,
    urgency: 'URGENT',
    isSos: false,
    hospitalName: 'Chinmaya Mission Hospital',
    areaLabel: 'Indiranagar',
    lat: 12.9784,
    lng: 77.6408,
    patientFirst: 'Meera',
    patientLast: 'Iyer',
    notes: 'Scheduled pediatric ward unit',
  },
  {
    id: '33333333-3333-4333-8333-333333330107',
    bloodGroup: 'A-',
    component: 'PRBC',
    unitsNeeded: 1,
    urgency: 'CRITICAL',
    isSos: false,
    hospitalName: 'AIIMS Trauma Centre',
    areaLabel: 'Ansari Nagar',
    lat: 28.5672,
    lng: 77.21,
    patientFirst: 'Vikram',
    patientLast: 'Singh',
    notes: 'Emergency trauma blood bank support',
  },
];

async function ensureDemoBloodRequests(
  db: Pick<ReturnType<typeof getPool>, 'query'>,
  fallbackSeekerId = '00000000-0000-4000-8000-000000000004',
): Promise<void> {
  const seekerRes = await db.query<{ id: string }>(
    `SELECT id FROM users WHERE phone = '+919000000004' LIMIT 1`,
  );
  const seekerId = seekerRes.rows[0]?.id ?? fallbackSeekerId;

  for (const r of DEMO_BLOOD_REQUESTS) {
    await db.query(
      `INSERT INTO blood_requests (
        id, requester_id, patient_name, patient_first_name, patient_last_name,
        attendee_first_name, attendee_last_name, attendee_phone, required_date,
        blood_group, component, units_needed, urgency, is_sos,
        hospital_name, area_label, lat, lng, notes, status, wave, is_verified,
        expires_at
      ) VALUES (
        $1, $2, $3, $4, $5,
        'Arjun', 'Verma', '+919000000004', CURRENT_DATE,
        $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, 'OPEN', 0, TRUE,
        NOW() + INTERVAL '72 hours'
      )
      ON CONFLICT (id) DO NOTHING`,
      [
        r.id,
        seekerId,
        `${r.patientFirst} ${r.patientLast}`,
        r.patientFirst,
        r.patientLast,
        r.bloodGroup,
        r.component,
        r.unitsNeeded,
        r.urgency,
        r.isSos,
        r.hospitalName,
        r.areaLabel,
        r.lat,
        r.lng,
        r.notes,
      ],
    );

    // Refresh expired demo ticker items on restart while keeping manually FULFILLED/CANCELLED requests closed
    await db.query(
      `UPDATE blood_requests
       SET status = 'OPEN',
           closed_at = NULL,
           required_date = CURRENT_DATE,
           expires_at = NOW() + INTERVAL '72 hours',
           updated_at = NOW()
       WHERE id = $1 AND status = 'EXPIRED'`,
      [r.id],
    );
  }
}

export async function seedDatabase(): Promise<void> {
  const pool = getPool();

  // Check if demo already seeded (idempotent guard)
  const existingOrgs = await pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM organizations');
  if (Number(existingOrgs.rows[0]?.count ?? 0) > 0) {
    await ensureDemoBloodRequests(pool);
    console.log('[seed] dataset already populated, skipping.');
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Core demo personas
    const superAdminId = '00000000-0000-4000-8000-000000000001';
    const multiOrgAdminId = '00000000-0000-4000-8000-000000000002';
    const singleOrgAdminId = '00000000-0000-4000-8000-000000000003';
    const seekerId = '00000000-0000-4000-8000-000000000004';

    const coreUsers = [
      { id: superAdminId, phone: '+919000000001', name: 'Bhanu Prakash (Super Admin)', roles: ['SUPER_ADMIN', 'SEEKER'] },
      { id: multiOrgAdminId, phone: '+919000000002', name: 'Sravani Reddy (Multi-Org Admin)', roles: ['ORG_ADMIN', 'SEEKER'] },
      { id: singleOrgAdminId, phone: '+919000000003', name: 'Nikita Rao (Centre Admin)', roles: ['ORG_ADMIN'] },
      { id: seekerId, phone: '+919000000004', name: 'Arjun Verma (Seeker)', roles: ['SEEKER'] },
    ];

    for (const u of coreUsers) {
      await client.query(
        `INSERT INTO users (id, phone, full_name, roles, preferred_language, is_synthetic)
         VALUES ($1, $2, $3, $4, 'en', true)
         ON CONFLICT (phone) DO NOTHING`,
        [u.id, u.phone, u.name, u.roles],
      );
    }

    // 2. Organizations + Inventory (mock synced stock)
    for (let idx = 0; idx < ORGANIZATIONS.length; idx++) {
      const org = ORGANIZATIONS[idx];
      await client.query(
        `INSERT INTO organizations (
          id, name, kind, license_no, address, locality, city, state, pincode,
          lat, lng, public_phone, public_email, source, is_verified, is_active
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'eraktkosh_mock',true,true)
        ON CONFLICT (id) DO NOTHING`,
        [
          org.id, org.name, org.kind, org.licenseNo, org.address, org.locality,
          org.city, org.state, org.pincode, org.lat, org.lng, org.publicPhone, org.publicEmail,
        ],
      );

      for (const bg of BLOOD_GROUPS) {
        for (const comp of COMPONENTS) {
          const base = comp === 'WB' ? 4 : comp === 'PRBC' ? 5 : 2;
          const boosted = org.stockBoost?.[bg];
          let units = boosted !== undefined && comp === 'WB' ? boosted : (idx + bg.length + comp.length) % 6 + base - 2;
          if (bg.endsWith('-') && comp !== 'WB') units = Math.max(0, units - 3);
          if (bg === 'AB-' && idx % 2 === 1) units = 0;

          await client.query(
            `INSERT INTO blood_inventory (organization_id, blood_group, component, units_available, low_stock_threshold)
             VALUES ($1, $2, $3, $4, 3)
             ON CONFLICT (organization_id, blood_group, component) DO NOTHING`,
            [org.id, bg, comp, Math.max(0, units)],
          );
        }
      }
    }

    // Assign 1 user (multiOrgAdminId) to TWO organizations simultaneously, plus singleOrgAdminId to Ameerpet
    await client.query(
      `INSERT INTO organization_admins (user_id, organization_id, role, assigned_by)
       VALUES
         ($1, $2, 'ADMIN', $4),
         ($1, $3, 'ADMIN', $4),
         ($5, $6, 'ADMIN', $4)
       ON CONFLICT (user_id, organization_id) DO NOTHING`,
      [
        multiOrgAdminId,
        ORGANIZATIONS[0].id, // KIMS Kondapur
        ORGANIZATIONS[1].id, // Apollo Jubilee Hills
        superAdminId,
        singleOrgAdminId,
        ORGANIZATIONS[2].id, // Red Cross Ameerpet
      ],
    );

    // 3. Upcoming Blood Camps
    const camps = [
      {
        orgId: ORGANIZATIONS[0].id,
        title: 'Kondapur Tech Corridor Voluntary Blood Drive',
        locality: 'Kondapur',
        city: 'Hyderabad',
        address: 'KIMS Campus Atrium, Kondapur Main Road',
        lat: 17.4638,
        lng: 78.3592,
        daysFromNow: 3,
        desc: 'Walk-in donors welcome. Refreshments and health screening provided.',
      },
      {
        orgId: ORGANIZATIONS[2].id,
        title: 'Ameerpet Community Mega Blood Camp',
        locality: 'Ameerpet',
        city: 'Hyderabad',
        address: 'Red Cross Hall, Maitrivanam, Ameerpet',
        lat: 17.4374,
        lng: 78.4455,
        daysFromNow: 6,
        desc: 'Urgent call for O+, B+, and Rh-negative blood groups.',
      },
      {
        orgId: ORGANIZATIONS[12].id,
        title: 'Indiranagar Weekend Lifesaver Camp',
        locality: 'Indiranagar',
        city: 'Bengaluru',
        address: 'CMH Auditorium, Indiranagar Stage 1',
        lat: 12.9781,
        lng: 77.6435,
        daysFromNow: 5,
        desc: 'Community drive organized with local tech parks.',
      },
    ];

    for (const c of camps) {
      const start = new Date(Date.now() + c.daysFromNow * 24 * 60 * 60 * 1000);
      start.setUTCHours(4, 0, 0, 0); // 09:30 IST
      const end = new Date(start.getTime() + 6 * 60 * 60 * 1000);
      await client.query(
        `INSERT INTO blood_camps (organization_id, title, locality, city, address, lat, lng, starts_at, ends_at, description, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [c.orgId, c.title, c.locality, c.city, c.address, c.lat, c.lng, start, end, c.desc, multiOrgAdminId],
      );
    }

    // 4. Donors (featured + extra synthetic spread across localities)
    const allDonors: DonorSeed[] = [...FEATURED_DONORS];
    for (let i = 0; i < EXTRA_NAMES.length; i++) {
      const area = EXTRA_AREA_CENTRES[i % EXTRA_AREA_CENTRES.length];
      const bg = BLOOD_GROUPS[i % BLOOD_GROUPS.length];
      const inCooldown = i % 5 === 4;
      const daysAgo = inCooldown ? 25 + (i % 40) : i % 3 === 0 ? null : 105 + i * 11;
      const donationCount = daysAgo === null ? 0 : (i % 4) + 1;
      allDonors.push({
        id: `22222222-2222-4222-8222-2222222202${String(i + 1).padStart(2, '0')}`,
        phone: `+9190000002${String(i + 1).padStart(2, '0')}`,
        name: EXTRA_NAMES[i],
        bloodGroup: bg,
        locality: area.locality,
        city: area.city,
        state: area.state,
        lat: area.lat + ((i % 3) - 1) * 0.005,
        lng: area.lng + (((i + 1) % 3) - 1) * 0.005,
        isAvailable: i % 9 !== 8,
        daysAgoDonated: daysAgo,
        donationCount,
        lang: area.state === 'Karnataka' ? 'kn' : 'te',
      });
    }

    for (const d of allDonors) {
      await client.query(
        `INSERT INTO users (id, phone, full_name, roles, preferred_language, is_synthetic)
         VALUES ($1, $2, $3, ARRAY['DONOR','SEEKER']::TEXT[], $4, true)
         ON CONFLICT (phone) DO NOTHING`,
        [d.id, d.phone, d.name, d.lang],
      );

      const lastDate = d.daysAgoDonated !== null ? daysAgoIso(d.daysAgoDonated) : null;
      const tier = computeStarTier(d.donationCount);
      await client.query(
        `INSERT INTO donor_profiles (
          user_id, blood_group, locality, city, state, lat, lng,
          is_available, last_donation_date, donation_count, stars_count
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        ON CONFLICT (user_id) DO NOTHING`,
        [
          d.id,
          d.bloodGroup,
          d.locality,
          d.city,
          d.state,
          roundPrivacyCoord(d.lat),
          roundPrivacyCoord(d.lng),
          d.isAvailable,
          lastDate,
          d.donationCount,
          tier.stars,
        ],
      );

      if (d.donationCount > 0 && lastDate) {
        await client.query(
          `INSERT INTO donation_records (donor_id, organization_id, blood_group, component, units, donated_at, verified, notes)
           VALUES ($1, $2, $3, 'WB', 1, $4, true, 'Seeded verified donation')`,
          [d.id, ORGANIZATIONS[0].id, d.bloodGroup, lastDate],
        );
      }
    }

    // 5. Realistic active demo blood requests across blood groups and hubs
    await ensureDemoBloodRequests(client, seekerId);
    const demoBloodRequestId = DEMO_BLOOD_REQUESTS[0].id;
    const demoResponseId = '33333333-3333-4333-8333-333333330201';

    await client.query(
      `INSERT INTO blood_request_responses (
        id, request_id, donor_id, wave, distance_km, status, contact_share_consent
      ) VALUES ($1, $2, $3, 0, 0.2, 'ALERTED', FALSE)
      ON CONFLICT (request_id, donor_id) DO NOTHING`,
      [demoResponseId, demoBloodRequestId, FEATURED_DONORS[0].id],
    );

    await client.query(
      `INSERT INTO notifications (user_id, recipient_phone, channel, kind, title, body, action_url, metadata)
       VALUES
         ($1, $2, 'IN_APP', 'BLOOD_REQUEST_ALERT', 'CRITICAL: O+ emergency blood needed 0.2 km away', '2 unit(s) at KIMS Kondapur. Open Hemohub to accept via private chat or optional consented contact share.', '/donor', $3),
         ($1, $2, 'SMS_SIM', 'BLOOD_REQUEST_ALERT', 'CRITICAL: O+ emergency blood needed 0.2 km away', '2 unit(s) at KIMS Kondapur. Open Hemohub (/donor) to respond — contact is shared only with explicit consent.', '/donor', $3)`,
      [
        FEATURED_DONORS[0].id,
        FEATURED_DONORS[0].phone,
        JSON.stringify({ bloodRequestId: demoBloodRequestId, bloodGroup: 'O+' }),
      ],
    );

    await client.query('COMMIT');
    console.log(`[seed] seeded ${ORGANIZATIONS.length} blood banks, ${allDonors.length} donors, and demo accounts.`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  seedDatabase()
    .then(() => closePool())
    .catch(async (err) => {
      console.error('[seed] failed:', err);
      await closePool();
      process.exit(1);
    });
}
