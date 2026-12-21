// The signed-in member and what has been loaded for them.
export const state = {
  session: null,
  google: false,    // Google sign-in switched on in Supabase
  profile: null,
  cars: null,       // the member's own cars
  swaps: null,      // the member's swaps, as my_swaps() returns them
  market: null,
  range: null,      // dates the market was loaded for
  admin: {},
  filters: { body: 'any', gear: 'any', seats: 'any', brand: 'any' },
  tab: 'now',
  atab: 'members',
  openChats: new Set(),
  chat: {},         // swap id -> messages
};

export const uid = () => state.session?.user?.id;
export const isTeam = () => !!state.profile?.is_team;
export const profileDone = p => !!(p && p.full_name && p.phone && p.town && p.rules_accepted_at);
export const memberReady = p => !!(p && p.permit_checked && p.membership_status === 'active'
  && (!p.membership_until || new Date(p.membership_until) >= new Date(new Date().toDateString()))
  && p.rules_accepted_at);
