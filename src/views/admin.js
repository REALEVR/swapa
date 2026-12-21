// Team HQ: check permits, activate memberships, inspect cars, check insurance, record service checks.
import { state } from '../state.js';
import { esc, fmt, shortDate, carReady, serviceLine } from '../ui.js';
import { swapCard } from './member.js';

const sw = (on, attrs, label) => `<button class="sw ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="${esc(label)}" ${attrs}></button>`;

function members() {
  const list = state.admin.members || [];
  if (!list.length) return '<p class="note">No members yet.</p>';
  return `<div class="tbl">${list.map(m => {
    const active = m.membership_status === 'active';
    return `<div class="tr"><div><strong>${esc(m.full_name || '(no name yet)')}${m.is_team ? ' <span class="dot goldc">team</span>' : ''}</strong><small>${esc(m.email)} · ${esc(m.phone || 'no phone')} · ${esc(m.town || 'no town')} · ${m.cars} ${m.cars === 1 ? 'car' : 'cars'}${m.rules_accepted ? '' : ' · rules not accepted'}</small></div>
    <span class="inl">${sw(m.permit_checked, `data-permit="${m.id}"`, `Permit checked for ${m.full_name}`)}Permit checked</span>
    <span>${active ? 'Yearly membership paid' : m.membership_status === 'lapsed' ? 'Membership lapsed' : 'Membership not yet paid'}<small>${active && m.membership_until ? 'Runs to ' + shortDate(m.membership_until) : ''}</small></span>
    ${active ? `<button class="btn sm ghost" data-memb="lapsed" data-u="${m.id}">Mark lapsed</button>` : `<button class="btn sm hot" data-memb="active" data-u="${m.id}">Activate for a year</button>`}</div>`;
  }).join('')}</div>`;
}

function cars() {
  const list = state.admin.cars || [];
  if (!list.length) return '<p class="note">No cars yet.</p>';
  return `<div class="tbl">${list.map(c => {
    const r = carReady(c);
    return `<div class="tr"><div><strong>${c.year} ${esc(c.make)} ${esc(c.model)} <span class="plate">${esc(c.plate)}</span></strong><small>${esc(c.owner?.full_name || 'Member')} · ${esc(c.town)} · ${c.body} · ${fmt(c.km)} km · ${esc(c.insurance_cover || 'cover not given')}${c.insurance_until ? ' to ' + shortDate(c.insurance_until) : ''}</small><small>${esc(serviceLine(c))}</small></div>
    <span>${c.status === 'pending' ? `<button class="btn sm hot" data-carstatus="active" data-c="${c.id}">Approve</button> <button class="btn sm ghost" data-carstatus="rejected" data-c="${c.id}">Reject</button>` : `<span class="dot ${r.ok ? 'good' : 'warn'}">${r.ok ? 'Ready' : c.status === 'active' ? 'Listed, not ready' : c.status}</span>`}</span>
    <span style="display:grid;gap:8px"><span class="inl">${sw(c.insured, `data-insured="${c.id}"`, 'Insurance checked')}Insurance checked</span><span class="inl">${sw(c.premium, `data-premium="${c.id}"`, 'Premium class')}Premium</span></span>
    <button class="btn sm out" data-service="${c.id}">Service check</button></div>`;
  }).join('')}</div>`;
}

function signups() {
  const list = state.admin.signups || [];
  if (!list.length) return '<p class="note">No sign-ups yet.</p>';
  return `<div class="tbl">${list.map(s => `<div class="tr"><div><strong>${esc(s.name)} <span class="dot ${s.kind === 'garage' ? 'goldc' : 'quiet'}">${esc(s.kind)}</span></strong><small>${esc(s.phone)}${s.email ? ' · ' + esc(s.email) : ''} · ${esc(s.town)}</small></div><span><small>${esc(Object.values(s.details || {}).join(' · '))}</small></span><span><small>${shortDate(s.created_at)}</small></span></div>`).join('')}</div>`;
}

export function admin() {
  const st = state.admin.stats || {};
  const tiles = [['Members', st.members, 'y'], ['Members to activate', st.to_activate, 'c'], ['Cars ready', st.cars_ready, ''], ['Waiting inspection', st.to_inspect, ''], ['Fees due', st.fees_due, 'y'], ['On the road', st.on_the_road, 'v'], ['Flagged checks (30 days)', st.flagged_checks, ''], ['List sign-ups', st.signups, '']];
  const t = state.atab;
  const body = t === 'members' ? members() : t === 'cars' ? cars() : t === 'signups' ? signups()
    : `<div class="grid">${(state.admin.swaps || []).map(s => swapCard(s, true)).join('') || '<p class="note">No swaps yet.</p>'}</div>`;
  return `<div class="ph"><div><h1>Team HQ</h1><p>Check members' permits, activate memberships, inspect cars, check insurance and record service checks.</p></div></div>
 <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-bottom:20px">${tiles.map(([l, v, k]) => `<div class="stat ${k}"><span>${l}</span><b style="font-size:30px">${v ?? '–'}</b></div>`).join('')}</div>
 <div class="tabs">${[['members', 'Members'], ['cars', 'Cars'], ['swaps', 'Swaps'], ['signups', 'Sign-up list']].map(([k, n]) => `<button class="${t === k ? 'on' : ''}" data-atab="${k}">${n}</button>`).join('')}</div>${body}`;
}
