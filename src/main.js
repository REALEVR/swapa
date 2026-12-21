import './styles.css';
import * as api from './api.js';
import { state, uid, isTeam, profileDone, memberReady } from './state.js';
import { esc, iso, day, initials, toast, openDialog, closeDialog, loading, errorBox, carReady } from './ui.js';
import { PHOTOS } from './cars.js';
import { mountGoogle } from './google.js';
import { welcome, terms, garages, join, signin, newpass, setup, showSlide } from './views/public.js';
import { home, find, swaps, garage, membership, chatInner } from './views/member.js';
import { admin } from './views/admin.js';
import { requestDialog, checkDialog, carDialog, serviceDialog, photosDialog } from './dialogs.js';

const VIEWS = { welcome, terms, garages, join, signin, newpass, setup, find, home, swaps, garage, membership, admin };
const PUBLIC = ['welcome', 'terms', 'garages', 'join', 'signin'];
const NAV = [['home', 'Home'], ['find', 'Find a car'], ['swaps', 'Swaps'], ['garage', 'Garage'], ['membership', 'Membership'], ['admin', 'Admin']];
const $ = id => document.getElementById(id);

state.range = [iso(day(1)), iso(day(2))];

// ---- Loading what each screen needs
async function load(view) {
  const jobs = [];
  const need = (key, fn) => { if (state[key] == null) jobs.push(fn().then(d => { state[key] = d; })); };
  if (['home', 'find'].includes(view)) need('market', () => api.market(...state.range));
  if (state.session && ['home', 'find', 'garage'].includes(view)) need('cars', () => api.myCars(uid()));
  if (['home', 'swaps'].includes(view)) need('swaps', api.mySwaps);
  if (view === 'admin' && !state.admin.stats) {
    jobs.push(Promise.all([api.adminStats(), api.adminMembers(), api.adminCars(), api.adminSwaps(), api.adminSignups()])
      .then(([stats, members, cars, swaps, signups]) => { state.admin = { stats, members, cars, swaps, signups }; }));
  }
  await Promise.all(jobs);
}
function invalidate(...keys) {
  for (const k of keys) { if (k === 'admin') state.admin = {}; else state[k] = null; }
}

function currentView() {
  const v = location.hash.slice(1).split('?')[0] || 'welcome';
  return VIEWS[v] ? v : 'welcome';
}

let token = 0;
async function route() {
  let view = currentView();
  const signedIn = !!state.session;
  if (!signedIn && !PUBLIC.includes(view) && view !== 'find') {
    sessionStorage.setItem('swapa.after', view);
    return go('signin');
  }
  if (signedIn && view === 'signin') return go('home');
  if (signedIn && !profileDone(state.profile) && !PUBLIC.includes(view) && view !== 'newpass') view = 'setup';
  if (signedIn && view === 'setup' && profileDone(state.profile)) return go('home');
  if (view === 'admin' && !isTeam()) return go('home');

  const mine = ++token;
  chrome(view);
  const app = $('app');
  if (!PUBLIC.includes(view)) app.innerHTML = loading();
  try {
    await load(view);
  } catch (e) {
    if (mine === token) app.innerHTML = errorBox(e.message);
    return;
  }
  if (mine !== token) return;
  app.innerHTML = VIEWS[view]();
  if (state.google) mountGoogle();
  if ($('slides')) showSlide(0);
  if (view !== 'welcome') window.scrollTo(0, 0);
  for (const id of [...watchers.keys()]) if (!$('chat-' + id)) stopChat(id);
}
const go = v => { if (location.hash === '#' + v) route(); else location.hash = v; };
// Re-render the current screen without scrolling (after an action on it).
async function refresh(...keys) {
  invalidate(...keys);
  const y = window.scrollY;
  await route();
  window.scrollTo(0, y);
}

function chrome(view) {
  const pub = PUBLIC.includes(view) || !state.session || view === 'setup';
  const items = NAV.filter(([k]) => k !== 'admin' || isTeam());
  $('nav').innerHTML = pub ? '' : items.map(([k, t]) => `<a href="#${k}" class="${k === view ? 'on' : ''}">${t}</a>`).join('');
  const tb = $('tabbar');
  tb.innerHTML = pub ? '' : items.map(([k, t]) => `<a href="#${k}" class="${k === view ? 'on' : ''}">${t.replace('Find a car', 'Find').replace('Membership', 'Me')}</a>`).join('');
  tb.style.display = pub ? 'none' : '';
  const p = state.profile;
  $('who').innerHTML = state.session
    ? (profileDone(p) ? `<a href="#membership" style="display:flex;align-items:center;gap:8px;color:inherit;text-decoration:none"><span>${esc(p.full_name)}</span><b class="av" aria-hidden="true">${esc(initials(p.full_name))}</b></a>` : '<button class="btn sm ghost" data-signout>Sign out</button>')
    : (view === 'signin' ? '' : '<a class="btn sm out" href="#signin">Sign in</a>');
}

// ---- Chat: live while open
const watchers = new Map();
async function openChat(id) {
  state.openChats.add(id);
  await refresh();
  try {
    state.chat[id] = await api.messages(id);
  } catch (e) { state.chat[id] = []; toast(e.message); }
  paintChat(id);
  if (!watchers.has(id)) {
    watchers.set(id, api.watchMessages(id, m => {
      const list = state.chat[id] || (state.chat[id] = []);
      if (!list.some(x => x.id === m.id)) { list.push(m); paintChat(id); }
    }));
  }
}
function stopChat(id) { watchers.get(id)?.(); watchers.delete(id); state.openChats.delete(id); }
function paintChat(id) {
  const box = $('chat-' + id);
  if (!box) return;
  const typed = box.querySelector('input')?.value || '';
  box.innerHTML = chatInner(id);
  const input = box.querySelector('input');
  if (input && typed) input.value = typed;
}

// ---- Clicks
const act = async (fn, ok, ...keys) => {
  try { await fn(); if (ok) toast(ok); await refresh(...keys); } catch (e) { toast(e.message); }
};
const findSwap = id => [...(state.swaps || []), ...(state.admin.swaps || [])].find(s => s.id === id);
const afterSwapChange = () => refresh('swaps', 'market', 'admin');

document.addEventListener('click', e => {
  const t = e.target.closest('button,a');
  if (!t) return;
  const d = t.dataset;
  if (d.authmode) { e.preventDefault(); state.authMode = d.authmode; route(); return; }
  if ('google' in d) { api.signInGoogle().catch(x => toast(x.message)); return; }
  if (d.go) { if (d.go === 'welcome') { history.replaceState(null, '', location.pathname); route(); } else go(d.go); return; }
  if ('close' in d) { closeDialog(); return; }
  if ('retry' in d) { route(); return; }
  if ('signout' in d) { api.signOut().catch(x => toast(x.message)); return; }
  if (d.slide !== undefined) { showSlide(+d.slide); return; }
  if (d.body) { state.filters.body = d.body; refresh(); return; }
  if (d.brand) { state.filters.brand = d.brand; refresh(); return; }
  if (d.tab) { state.tab = d.tab; if (t.tagName === 'BUTTON') refresh(); return; }
  if (d.atab) { state.atab = d.atab; refresh(); return; }
  if (t.closest('.pick') && d.mycar) { t.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === t)); return; }

  if (d.req) {
    const car = state.market.find(c => c.id === d.req);
    if (!state.session) { sessionStorage.setItem('swapa.after', 'find'); go('signin'); return; }
    if (!memberReady(state.profile)) { toast('Your membership must be active and your permit checked before you can swap.'); go('membership'); return; }
    if (!(state.cars || []).some(c => carReady(c).ok)) { toast('Add a car and have it checked by the Swapa team first. You offer it in return.'); go('garage'); return; }
    requestDialog(car, () => { state.tab = 'upcoming'; invalidate('swaps', 'market'); go('swaps'); });
    return;
  }
  if (d.pick) { act(() => api.selectSwap(d.pick), 'Car picked. Once they have paid their fee to the Swapa team, you can approve.', 'swaps'); return; }
  if (d.unpick) { act(() => api.unselectSwap(d.unpick), 'Pick removed. Choose another car.', 'swaps'); return; }
  if (d.act) { if (d.act === 'decline' && !confirm('Decline this request?')) return; act(() => api.respondSwap(d.s, d.act === 'accept'), d.act === 'accept' ? 'Swap approved' : 'Request declined', 'swaps', 'market'); return; }
  if (d.paid) { act(() => api.teamSetSwapPaid(d.s, d.paid, d.v === 'true'), d.v === 'true' ? 'Payment recorded' : 'Payment removed', 'admin'); return; }
  if (d.cancel) { if (confirm('Cancel this swap?')) act(() => api.cancelSwap(d.cancel), 'Swap cancelled', 'swaps', 'market'); return; }
  if (d.check) { checkDialog(findSwap(d.s), d.check, afterSwapChange); return; }
  if (d.chat) { if (state.openChats.has(d.chat)) { stopChat(d.chat); refresh(); } else openChat(d.chat); return; }
  if (d.photos) { photosDialog(JSON.parse(d.photos)); return; }
  if ('addcar' in d) { carDialog(null, () => refresh('cars', 'market')); return; }
  if (d.editcar) { carDialog(state.cars.find(c => c.id === d.editcar), () => refresh('cars', 'market')); return; }
  if (d.listed) { const c = state.cars.find(x => x.id === d.listed); act(() => api.setCarListed(c.id, c.status !== 'active'), c.status === 'active' ? "Car paused. Members can't request it." : 'Car back on the network', 'cars', 'market'); return; }

  // Team
  if (d.permit) { const m = state.admin.members.find(x => x.id === d.permit); act(() => api.teamSetPermit(m.id, !m.permit_checked), m.permit_checked ? 'Permit check removed' : 'Permit marked as checked', 'admin'); return; }
  if (d.memb) { act(() => api.teamSetMembership(d.u, d.memb), d.memb === 'active' ? 'Membership active for a year' : 'Membership marked as lapsed', 'admin'); return; }
  if (d.carstatus) { act(() => api.teamSetCar(d.c, { status: d.carstatus }), d.carstatus === 'active' ? 'Car approved' : 'Car rejected', 'admin'); return; }
  if (d.insured) { const c = state.admin.cars.find(x => x.id === d.insured); act(() => api.teamSetCar(c.id, { insured: !c.insured }), c.insured ? 'Insurance check removed' : 'Insurance checked', 'admin'); return; }
  if (d.premium) { const c = state.admin.cars.find(x => x.id === d.premium); act(() => api.teamSetCar(c.id, { premium: !c.premium }), c.premium ? 'Moved out of Premium' : 'Moved to Premium', 'admin'); return; }
  if (d.service) { serviceDialog(state.admin.cars.find(x => x.id === d.service), () => refresh('admin')); return; }
});

document.addEventListener('change', e => {
  const id = e.target.id;
  if (['gear', 'seats'].includes(id)) { state.filters[id] = e.target.value; refresh(); }
  if (['from', 'to'].includes(id)) {
    let [from, to] = [$('from').value, $('to').value];
    if (!from) return;
    if (!to || to < from) to = from;
    state.range = [from, to];
    refresh('market');
  }
});

// ---- Forms
document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.dataset.send) {
    e.preventDefault();
    const id = f.dataset.send, body = f.t.value.trim();
    if (!body) return;
    const err = $('err-' + id);
    if (/(\+?256|\b0)[\s-]?7\d{2}[\s-]?\d{3}[\s-]?\d{3}\b|[\w.+-]+@[\w-]+\.[\w.]+/.test(body)) { err.textContent = 'Keep phone numbers and email addresses out of chat. Every swap runs through Swapa.'; return; }
    f.t.value = '';
    try { await api.sendMessage(id, body); state.chat[id] = await api.messages(id); paintChat(id); }
    catch (x) { f.t.value = body; err.textContent = x.message; }
    return;
  }
  if (f.id === 'signup') { e.preventDefault(); saveSignup(f); return; }
  if (f.id === 'authf') {
    e.preventDefault();
    const msg = $('authMsg'), btn = f.querySelector('button'), mode = f.dataset.mode;
    const email = f.email.value.trim(), password = f.password?.value;
    btn.disabled = true; msg.textContent = mode === 'reset' ? 'Sending…' : 'One moment…';
    try {
      if (mode === 'in') await api.signInPassword(email, password);
      else if (mode === 'up') {
        const { confirm } = await api.signUp(email, password);
        if (confirm) { msg.textContent = 'Account created. Open the confirmation link we emailed you, then sign in.'; return; }
      } else { await api.resetPassword(email); msg.textContent = 'If that email has an account, a reset link is on its way.'; return; }
    } catch (x) { msg.textContent = x.message; btn.disabled = false; }
    return;
  }
  if (f.id === 'newpassf') {
    e.preventDefault();
    const msg = $('newpassMsg');
    if (f.password.value !== f.again.value) { msg.textContent = 'The two passwords don\'t match.'; return; }
    try { await api.setPassword(f.password.value); toast('Password saved.'); go('home'); }
    catch (x) { msg.textContent = x.message; }
    return;
  }
  if (f.id === 'setupf' || f.id === 'profilef') {
    e.preventDefault();
    const msg = $(f.id === 'setupf' ? 'setupMsg' : 'profileMsg');
    const phone = f.phone.value.replace(/[\s-]/g, '');
    if (!/^(\+?256|0)7\d{8}$/.test(phone)) { msg.textContent = 'Please enter a Ugandan mobile number, like 0772 123 456.'; return; }
    const fields = { full_name: f.full_name.value.trim(), phone, town: f.town.value.trim() };
    if (f.id === 'setupf' && !state.profile.rules_accepted_at) fields.rules_accepted_at = new Date().toISOString();
    try {
      state.profile = await api.saveProfile(uid(), fields);
      toast('Details saved');
      if (f.id === 'setupf') go(sessionStorage.getItem('swapa.after') || 'home'); else refresh();
      sessionStorage.removeItem('swapa.after');
    } catch (x) { msg.textContent = x.message; }
  }
});

async function saveSignup(form) {
  const f = new FormData(form), kind = form.dataset.kind, msg = $('signupMsg');
  const phone = String(f.get('phone') || '').replace(/[\s-]/g, '');
  if (!/^(\+?256|0)7\d{8}$/.test(phone)) { msg.textContent = 'Please enter a Ugandan mobile number, like 0772 123 456.'; return; }
  const details = {};
  for (const k of ['contact_person', 'car', 'services', 'heard']) { const v = String(f.get(k) || '').trim(); if (v) details[k] = v; }
  const row = { kind, name: String(f.get('name')).trim(), phone, email: String(f.get('email') || '').trim() || null, town: String(f.get('town')).trim(), details, consent: true, source: location.hostname || 'app' };
  const btn = form.querySelector('button'); btn.disabled = true; msg.textContent = 'Saving…';
  try {
    await api.joinList(row);
    form.reset();
    msg.textContent = kind === 'garage' ? 'Thank you. The Swapa team will call you about the partner contract.' : "You're on the list. We'll be in touch before Swapa opens.";
    toast('Sign-up saved');
  } catch { msg.textContent = "Your sign-up couldn't be saved just now. Please try again in a little while."; }
  finally { btn.disabled = false; }
}

$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) closeDialog(); });
$('credbtn').onclick = () => {
  openDialog(`<div class="dlg"><h2>Car photo credits</h2><p class="sub">Stock photos from Wikimedia Commons, cropped and resized for Swapa. Each one is free to use under the licence shown. Members' own photos show on their cars once uploaded.</p><ul style="margin:0;padding-left:18px;display:grid;gap:6px;font-size:14px">${Object.entries(PHOTOS).map(([k, p]) => `<li><b>${k}:</b> ${p.by}, ${p.lic}, <a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(p.file.replace(/ /g, '_'))}" target="_blank" rel="noopener">source</a></li>`).join('')}</ul><button class="btn" type="button" data-close>Close</button></div>`);
};
// Other members act too: fetch fresh data when moving between screens, on coming
// back to the tab, and every minute while it's open.
window.addEventListener('hashchange', () => { if (state.session) invalidate('swaps', 'market', 'cars', 'admin'); route(); });
const stale = () => state.session && !document.hidden && !document.querySelector('dialog[open]')
  && !document.activeElement?.matches('input,textarea,select');
document.addEventListener('visibilitychange', () => { if (stale()) refresh('swaps', 'market', 'cars', 'admin'); });
setInterval(() => { if (stale() && ['home', 'swaps', 'admin'].includes(currentView())) refresh('swaps', 'market', 'admin'); }, 60000);

// ---- Signing in and out
async function setSession(session) {
  state.session = session;
  state.profile = session ? await api.getProfile(session.user.id).catch(() => null) : null;
}
api.onAuth(async (event, session) => {
  if (event === 'SIGNED_IN' && session?.user?.id !== uid()) {
    await setSession(session);
    invalidate('cars', 'swaps', 'market', 'admin');
    const after = sessionStorage.getItem('swapa.after');
    if (profileDone(state.profile) && after) { sessionStorage.removeItem('swapa.after'); go(after); } else route();
  } else if (event === 'SIGNED_OUT') {
    for (const id of [...watchers.keys()]) stopChat(id);
    await setSession(null);
    invalidate('cars', 'swaps', 'market', 'admin');
    history.replaceState(null, '', location.pathname);
    route();
  } else if (event === 'PASSWORD_RECOVERY') {
    await setSession(session);
    go('newpass');
  } else if (event === 'TOKEN_REFRESHED') {
    state.session = session;
  }
});

(async () => {
  const methods = api.signInMethods().then(m => { state.google = !!m.google; });
  try { await setSession(await api.getSession()); } catch { /* signed out */ }
  await methods;
  route();
})();
