// Supabase project. The publishable key is meant to be public: what it can do is
// limited by the row-level security rules in supabase/migrations.
// Override either value with VITE_SUPABASE_URL / VITE_SUPABASE_KEY at build time.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://mlyajsahzfyvgwvlsxtc.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_u1T4cVOqNmd-xilNYAhlww_cQSHrOvq';
// Google OAuth web client ID, the public half of the pair (the secret stays in Supabase).
// With it, "Continue with Google" opens Google's account chooser over the page, as on
// REAL EVR Estates. Without it, the button sends members to Google and back instead.
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '663216325950-6lcolkipp3138oao9cqk43itd7guu4bf.apps.googleusercontent.com';

// Each early sign-up is also emailed to the Swapa team through FormSubmit (formsubmit.co).
// The first sign-up sends an activation email to SIGNUP_COPY_TO; copies start once it is confirmed.
export const SIGNUP_COPY_TO = 'realevrug@gmail.com';
export const SIGNUP_COPY_CC = 'eugenetukei127@gmail.com';

export const FUEL_STD = 75;
export const MEMBER_FEE = 1000000;
export const PROMO_END = '31 January 2027';
export const PLANS = [
  { id: 'city', name: 'City', rate: 75000, examples: 'Premio, Allion, Corolla, Vitz, Fielder', perks: ['Saloons, hatchbacks and wagons', 'Serviced and at least 75% fuel at pick-up', 'Insurance checked by the Swapa team'] },
  { id: 'family', name: 'Family & 4x4', rate: 150000, examples: 'RAV4, Forester, Harrier, Noah, Voxy, Hilux, Hiace', perks: ['SUVs, minivans, pickups and vans', 'Room for the family or the load', 'Same service and fuel standard'] },
  { id: 'premium', name: 'Premium', rate: 300000, examples: 'Prado, Land Cruiser V8, Alphard, Mercedes C200, Lexus RX', perks: ['The big and the fancy', 'For weddings, safaris and big days', 'Priority service-centre slots'] },
];
export const RULES = [
  'Hand over my car serviced, clean and with at least 75% fuel.',
  'Return the car I get with at least the fuel it had at pick-up.',
  'Record a check in the app at every pick-up and return.',
  "Arrange swaps only through Swapa and keep members' details private.",
  'Report any damage or problem in the app straight away.',
  'Bring my car to the Swapa service centre every 90 days or 5,000 km.',
];
export const HANDOVER_ITEMS = [
  'Body and glass as expected, no new damage',
  'Seats, dashboard and controls in order',
  'Clean inside and out',
  'Logbook copy and insurance sticker in the car',
  'Spare wheel, jack and warning triangle',
];
export const SERVICE_ITEMS = [
  'Engine oil and filter', 'Tyres and spare', 'Brakes', 'Lights and indicators',
  'Coolant, brake and washer fluids', 'Battery', 'Clean inside and out',
];
