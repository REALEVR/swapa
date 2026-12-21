// Every call to Supabase goes through here. Functions throw an Error with a
// message fit to show the member.
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});

function friendly(error) {
  const m = error?.message || String(error);
  if (/has_contact_details|check constraint "messages_body_check"/.test(m)) return 'Keep phone numbers and email addresses out of chat. Every swap runs through Swapa.';
  if (/cars_plate_key/.test(m)) return 'That number plate is already on Swapa.';
  if (/profiles_phone_check/.test(m)) return 'Please enter a Ugandan mobile number, like 0772 123 456.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Swapa can\'t be reached just now. Check your connection and try again.';
  if (/Invalid login credentials/i.test(m)) return 'That email and password don\'t match. Check them, or reset your password.';
  if (/Email not confirmed/i.test(m)) return 'Please open the confirmation link we emailed you, then sign in.';
  if (/already registered|already been registered/i.test(m)) return 'There\'s already an account with that email. Sign in instead.';
  if (/rate limit|too many/i.test(m)) return 'Too many tries. Please wait a few minutes and try again.';
  if (/JWT|not authenticated/i.test(m)) return 'Your session has ended. Please sign in again.';
  return m;
}
async function run(promise) {
  const { data, error } = await promise;
  if (error) throw new Error(friendly(error));
  return data;
}
const rpc = (fn, args) => run(sb.rpc(fn, args));

// ---- Sign-in
const back = () => location.origin + location.pathname;
export const getSession = async () => (await sb.auth.getSession()).data.session;
export const onAuth = cb => sb.auth.onAuthStateChange((event, session) => cb(event, session));
// Which sign-in methods are switched on in Supabase, so the app only offers those.
export async function signInMethods() {
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY }, signal: AbortSignal.timeout(3000) });
    return (await r.json()).external || {};
  } catch { return {}; }
}
export const signInGoogle = () => run(sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back() + '#home' } }));
// Email and password, the same way members sign in on REAL EVR Artworks.
export const signInPassword = (email, password) => run(sb.auth.signInWithPassword({ email, password }));
export async function signUp(email, password) {
  const data = await run(sb.auth.signUp({ email, password, options: { emailRedirectTo: back() + '#home' } }));
  // With email confirmation on, Supabase answers a repeat sign-up with a user that has no identities.
  if (data.user && !data.user.identities?.length) throw new Error('There\'s already an account with that email. Sign in instead.');
  return { confirm: !data.session };
}
export const resetPassword = email => run(sb.auth.resetPasswordForEmail(email, { redirectTo: back() + '#newpass' }));
export const setPassword = password => run(sb.auth.updateUser({ password }));
// Google's in-page sign-in hands back a signed ID token; Supabase checks it with Google.
export const signInGoogleToken = (token, nonce) => run(sb.auth.signInWithIdToken({ provider: 'google', token, nonce }));
export const signOut = () => run(sb.auth.signOut());

// ---- Profile
export const getProfile = async uid => run(sb.from('profiles').select('*').eq('id', uid).single());
export const saveProfile = (uid, fields) => run(sb.from('profiles').update(fields).eq('id', uid).select().single());

// ---- Cars
export const myCars = uid => run(sb.from('cars').select('*').eq('owner_id', uid).order('created_at'));
export const addCar = fields => run(sb.from('cars').insert(fields).select().single());
export const updateCar = (id, fields) => run(sb.from('cars').update(fields).eq('id', id).select().single());
export const setCarListed = (id, listed) => rpc('set_car_listed', { p_car: id, p_listed: listed });
export const market = (from, to) => rpc('market', { p_from: from, p_to: to });

export const carPhotoUrl = path => path ? sb.storage.from('car-photos').getPublicUrl(path).data.publicUrl : null;

// Shrinks a photo before upload: handover photos are taken on phones, often on mobile data.
async function shrink(file, max = 1280) {
  if (!file.type.startsWith('image/')) throw new Error('Please choose a photo.');
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.82));
}
const fileName = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;

export async function uploadCarPhoto(uid, file) {
  const path = `${uid}/${fileName()}`;
  await run(sb.storage.from('car-photos').upload(path, await shrink(file), { contentType: 'image/jpeg' }));
  return path;
}
export async function uploadHandoverPhoto(swapId, file) {
  const path = `${swapId}/${fileName()}`;
  await run(sb.storage.from('handover-photos').upload(path, await shrink(file), { contentType: 'image/jpeg' }));
  return path;
}
export async function handoverPhotoUrls(paths) {
  if (!paths.length) return [];
  const data = await run(sb.storage.from('handover-photos').createSignedUrls(paths, 3600));
  return data.map(d => d.signedUrl).filter(Boolean);
}

// ---- Swaps
export const mySwaps = () => rpc('my_swaps');
export const requestSwap = (car, myCar, from, to, message) =>
  rpc('request_swap', { p_car: car, p_my_car: myCar, p_from: from, p_to: to, p_message: message || null });
export const selectSwap = id => rpc('select_swap', { p_swap: id });
export const unselectSwap = id => rpc('unselect_swap', { p_swap: id });
export const teamSetSwapPaid = (id, side, paid) => rpc('team_set_swap_paid', { p_swap: id, p_side: side, p_paid: paid });
export const respondSwap = (id, accept) => rpc('respond_swap', { p_swap: id, p_accept: accept });
export const cancelSwap = id => rpc('cancel_swap', { p_swap: id });
export const recordCheck = (swap, car, stage, fuel, km, items, notes, photos) =>
  rpc('record_check', { p_swap: swap, p_car: car, p_stage: stage, p_fuel: fuel, p_km: km, p_items: items, p_notes: notes || null, p_photos: photos });

// ---- Chat
export const messages = swapId => run(sb.from('messages').select('*').eq('swap_id', swapId).order('created_at'));
export const sendMessage = (swapId, body) => run(sb.from('messages').insert({ swap_id: swapId, body }));
export function watchMessages(swapId, onInsert) {
  const ch = sb.channel('chat-' + swapId)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `swap_id=eq.${swapId}` }, p => onInsert(p.new))
    .subscribe();
  return () => sb.removeChannel(ch);
}

// ---- Team
export const adminStats = () => rpc('admin_stats');
export const adminMembers = () => rpc('admin_members');
export const adminSwaps = () => rpc('admin_swaps');
export const adminCars = () => run(sb.from('cars').select('*, owner:profiles(full_name)').order('created_at', { ascending: false }));
export const adminSignups = () => run(sb.from('swapa_signups').select('*').order('created_at', { ascending: false }).limit(300));
export const teamSetPermit = (user, checked) => rpc('team_set_permit', { p_user: user, p_checked: checked });
export const teamSetMembership = (user, status) => rpc('team_set_membership', { p_user: user, p_status: status, p_until: null });
export const teamSetCar = (car, { status = null, premium = null, insured = null }) =>
  rpc('team_set_car', { p_car: car, p_status: status, p_premium: premium, p_insured: insured });
export const teamRecordService = (car, km, items, notes) =>
  rpc('team_record_service', { p_car: car, p_km: km, p_items: items, p_notes: notes || null });

// ---- Early sign-up list (no sign-in needed)
export const joinList = row => run(sb.from('swapa_signups').insert(row));
