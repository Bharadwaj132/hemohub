export type LanguageCode = 'en' | 'te' | 'hi' | 'kn';

export interface LocalitySeed {
  label: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  suggestedLang: LanguageCode;
  aliases?: string[];
}

export const LOCALITIES: LocalitySeed[] = [
  // Hyderabad (Telangana -> 'te')
  { label: 'Kondapur', city: 'Hyderabad', state: 'Telangana', lat: 17.4622, lng: 78.3568, suggestedLang: 'te', aliases: ['Kothaguda', 'Hitech City'] },
  { label: 'Ameerpet', city: 'Hyderabad', state: 'Telangana', lat: 17.4375, lng: 78.4482, suggestedLang: 'te', aliases: ['SR Nagar', 'Punjagutta'] },
  { label: 'Madhapur', city: 'Hyderabad', state: 'Telangana', lat: 17.4483, lng: 78.3915, suggestedLang: 'te', aliases: ['HITEC', 'Cyber Towers'] },
  { label: 'Gachibowli', city: 'Hyderabad', state: 'Telangana', lat: 17.4401, lng: 78.3489, suggestedLang: 'te', aliases: ['Financial District', 'Nanakramguda'] },
  { label: 'Banjara Hills', city: 'Hyderabad', state: 'Telangana', lat: 17.4156, lng: 78.4347, suggestedLang: 'te' },
  { label: 'Jubilee Hills', city: 'Hyderabad', state: 'Telangana', lat: 17.4311, lng: 78.4112, suggestedLang: 'te' },
  { label: 'Secunderabad', city: 'Hyderabad', state: 'Telangana', lat: 17.4399, lng: 78.4983, suggestedLang: 'te', aliases: ['Paradise', 'Begumpet'] },
  { label: 'Kukatpally', city: 'Hyderabad', state: 'Telangana', lat: 17.4948, lng: 78.3996, suggestedLang: 'te', aliases: ['KPHB', 'Miyapur'] },
  { label: 'LB Nagar', city: 'Hyderabad', state: 'Telangana', lat: 17.3457, lng: 78.5522, suggestedLang: 'te' },
  { label: 'Dilsukhnagar', city: 'Hyderabad', state: 'Telangana', lat: 17.3688, lng: 78.5247, suggestedLang: 'te' },
  { label: 'Mehdipatnam', city: 'Hyderabad', state: 'Telangana', lat: 17.3959, lng: 78.4310, suggestedLang: 'te' },
  { label: 'Uppal', city: 'Hyderabad', state: 'Telangana', lat: 17.4058, lng: 78.5591, suggestedLang: 'te' },
  { label: 'Himayatnagar', city: 'Hyderabad', state: 'Telangana', lat: 17.4022, lng: 78.4839, suggestedLang: 'te' },
  { label: 'Charminar', city: 'Hyderabad', state: 'Telangana', lat: 17.3616, lng: 78.4747, suggestedLang: 'te' },

  // Bengaluru (Karnataka -> 'kn')
  { label: 'Indiranagar', city: 'Bengaluru', state: 'Karnataka', lat: 12.9784, lng: 77.6408, suggestedLang: 'kn' },
  { label: 'Koramangala', city: 'Bengaluru', state: 'Karnataka', lat: 12.9352, lng: 77.6245, suggestedLang: 'kn' },
  { label: 'Whitefield', city: 'Bengaluru', state: 'Karnataka', lat: 12.9698, lng: 77.7500, suggestedLang: 'kn' },
  { label: 'Jayanagar', city: 'Bengaluru', state: 'Karnataka', lat: 12.9299, lng: 77.5824, suggestedLang: 'kn' },
  { label: 'Malleshwaram', city: 'Bengaluru', state: 'Karnataka', lat: 13.0055, lng: 77.5692, suggestedLang: 'kn' },
  { label: 'Hebbal', city: 'Bengaluru', state: 'Karnataka', lat: 13.0358, lng: 77.5970, suggestedLang: 'kn' },

  // Delhi NCR (Delhi -> 'hi')
  { label: 'Connaught Place', city: 'New Delhi', state: 'Delhi', lat: 28.6315, lng: 77.2167, suggestedLang: 'hi' },
  { label: 'AIIMS / Ansari Nagar', city: 'New Delhi', state: 'Delhi', lat: 28.5672, lng: 77.2100, suggestedLang: 'hi' },
];

export function suggestLanguageForState(state: string): LanguageCode {
  const s = state.toLowerCase();
  if (s.includes('telangana') || s.includes('andhra')) return 'te';
  if (s.includes('karnataka')) return 'kn';
  if (s.includes('delhi') || s.includes('uttar') || s.includes('madhya') || s.includes('rajasthan') || s.includes('bihar') || s.includes('haryana')) return 'hi';
  return 'en';
}
