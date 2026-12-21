// Screens for signed-in members.
import { FUEL_STD, MEMBER_FEE, RULES } from '../config.js';
import { state, uid, memberReady } from '../state.js';
import { esc, fmt, ugx, dstr, days, today, art, fuelBar, readyList, carReady, serviceLine, planFor, firstName, shortDate } from '../ui.js';
import { plans } from './public.js';

const LABEL = { requested: ['warn', 'Waiting for a reply'], selected: ['goldc', 'Car picked · fees due'], accepted: ['goldc', 'Confirmed'], in_progress: ['good', 'On the road'], completed: ['quiet', 'Completed'], declined: ['bad', 'Declined'], cancelled: ['quiet', 'Cancelled'] };
const LIVE = ['accepted', 'in_progress'];
const OPEN = ['requested', 'selected', ...LIVE];
const bothPaid = s => s.requester_paid && s.owner_paid;
const iPaid = s => s.i_am_owner ? s.owner_paid : s.requester_paid;
const label = s => s.status === 'selected' && bothPaid(s) ? ['good', 'Fees paid · ready to approve'] : LABEL[s.status];
// Received today, in the member's own time zone.
const isToday = ts => { const d = new Date(ts); return d.toDateString() === new Date().toDateString(); };

// A swap as the viewer sees it: "mine" is the car the viewer hands over.
export function sv(s) {
  const mine = s.i_am_owner ? s.cars.owner : s.cars.requester;
  const theirs = s.i_am_owner ? s.cars.requester : s.cars.owner;
  const ck = (car, stage) => s.checks.find(x => x.car_id === car.id && x.stage === stage);
  return {
    s, mine, theirs, ck,
    other: s.i_am_owner ? s.requester_first : s.owner_first,
    myRate: s.i_am_owner ? s.owner_rate : s.requester_rate,
    started: s.start <= today(),
  };
}
export function needsMe(s) {
  const v = sv(s);
  if (s.status === 'requested' && s.i_am_owner) return true;
  if (s.status === 'selected' && (!iPaid(s) || (s.i_am_owner && bothPaid(s)))) return true;
  if (LIVE.includes(s.status) && v.started && !v.ck(v.theirs, 'pickup')) return true;
  if (s.status === 'in_progress' && v.ck(v.mine, 'pickup') && !v.ck(v.mine, 'return')) return true;
  return false;
}

function readinessItems(p) {
  return [
    [!!(p.full_name && p.phone && p.town), 'Profile complete', p.phone ? 'Name, phone and town saved' : 'Add your phone and town'],
    [!!p.rules_accepted_at, 'Rules accepted', p.rules_accepted_at ? `Accepted ${shortDate(p.rules_accepted_at)}` : 'Read and accept the Swapa rules'],
    [p.permit_checked, 'Driving permit checked', p.permit_checked ? "Checked by the Swapa team in person. Your permit number isn't stored." : 'Show your permit to the Swapa team in person'],
    [p.membership_status === 'active', 'Membership active', p.membership_status === 'active' ? `Yearly membership paid${p.membership_until ? ', runs to ' + shortDate(p.membership_until) : ''}` : `Pay the ${ugx(MEMBER_FEE)} yearly membership to the Swapa team`],
  ];
}

// ---- Home
export function home() {
  const p = state.profile, sw = state.swaps || [], cars = state.cars || [];
  const asks = sw.filter(s => s.i_am_owner && (s.status === 'requested' || (s.status === 'selected' && bothPaid(s))));
  const toPay = sw.filter(s => s.status === 'selected' && !iPaid(s));
  const live = sw.filter(s => LIVE.includes(s.status));
  const pickup = live.map(sv).find(v => v.started && !v.ck(v.theirs, 'pickup'));
  const month = today().slice(0, 7);
  const ready = cars.filter(c => carReady(c).ok).length;
  const hot = (state.market || []).filter(c => !c.mine && !c.busy).slice(0, 12);
  return `<div class="hello"><h1>Hey ${esc(firstName(p.full_name))}, <span>where to next?</span></h1><a class="btn" href="#find">Find a car</a></div>
 ${memberReady(p) ? '' : `<div class="alert"><span><b>Almost there</b><br><span class="note">${esc(readinessItems(p).filter(x => !x[0]).map(x => x[1]).join(' · '))} still to do before you can swap.</span></span><a class="btn sm" href="#membership">See what's left</a></div>`}
 ${toPay.filter(s => !s.i_am_owner).map(s => `<div class="alert"><span><b>${esc(s.owner_first)} picked your ${esc(s.cars.requester.name)}</b><br><span class="note">Pay your fee of ${ugx(s.requester_rate * days(s.start, s.end))} to the Swapa team so ${esc(s.owner_first)} can approve the swap for ${dstr(s.start)} → ${dstr(s.end)}.</span></span><a class="btn hot sm" href="#swaps" data-tab="now">See swap</a></div>`).join('')}
 ${myCars(cars, sw)}
 ${pickup ? `<div class="alert" style="background:linear-gradient(90deg,rgba(255,210,63,.18),rgba(94,224,143,.12));border-color:rgba(255,210,63,.45)"><span><b>Pick-up day with ${esc(pickup.other)}</b><br><span class="note">Do the pick-up check on the ${esc(pickup.theirs.name)} before you drive off.</span></span><a class="btn sm" href="#swaps">Open swap</a></div>` : ''}
 <div class="grid g4" style="margin-bottom:28px">
  <div class="stat y"><span>Swaps this month</span><b>${sw.filter(s => s.start.startsWith(month) && !['declined', 'cancelled'].includes(s.status)).length}</b></div>
  <div class="stat"><span>On the go</span><b>${live.length}</b></div>
  <div class="stat c"><span>Cars ready</span><b>${ready}/${cars.length}</b></div>
  <div class="stat v"><span>To answer</span><b>${asks.length + toPay.length}</b></div>
 </div>
 <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><h2 style="font-size:24px">Hot right now</h2><a href="#find">See all</a></div>
 ${hot.length ? `<div class="rail">${hot.map((c, i) => `<a href="#find" class="panel car card" style="text-decoration:none;color:inherit">${art(c, 'r' + i, i, c.tag)}<div class="inner"><h2 style="font-size:19px">${esc(c.make)} ${esc(c.model)}</h2><span class="note">${esc(c.owner_first)}, ${esc(c.town)} · ${c.seats} seats</span></div></a>`).join('')}</div>`
    : '<p class="note">No cars are ready to swap yet. They show up here once the Swapa team has checked them.</p>'}
 <div class="grid g2" style="margin-top:22px">
  <div class="panel"><div style="display:flex;justify-content:space-between;margin-bottom:6px"><h2 style="font-size:20px">Your swaps</h2><a href="#swaps">All</a></div>
   ${sw.filter(s => OPEN.includes(s.status)).map(s => { const v = sv(s); const [c, l] = s.status === 'requested' && s.i_am_owner ? ['goldc', 'Pick a car'] : label(s); return `<a class="row" href="#swaps"><span><strong>${esc(v.other)}'s ${esc(v.theirs.name)}</strong><small>${dstr(s.start)} → ${dstr(s.end)}</small></span><span class="dot ${c}">${l}</span></a>`; }).join('') || '<p class="note">No swaps on the go.</p>'}
  </div>
  <div class="panel"><div style="display:flex;justify-content:space-between;margin-bottom:6px"><h2 style="font-size:20px">Your garage</h2><a href="#garage">Open</a></div>
   ${cars.map(c => { const r = carReady(c); return `<a class="row" href="#garage"><span><strong>${c.year} ${esc(c.make)} ${esc(c.model)}</strong><small>${r.ok ? 'Ready to swap' : c.status === 'pending' ? 'Waiting for the Swapa team to inspect it' : c.status === 'paused' ? 'Paused' : 'Not ready yet'}</small></span><span class="dot ${r.ok ? 'good' : 'warn'}">${r.ok ? 'Ready' : 'Not yet'}</span></a>`; }).join('') || '<p class="note">Add your car so members can swap with you. <a href="#garage">Add a car</a></p>'}
  </div>
 </div>`;
}

// Each of the member's cars, with the requests for it received today and any car
// already picked. The owner picks one offered car, both pay, then the owner approves.
function myCars(cars, sw) {
  if (!cars.length) return '';
  const incoming = sw.filter(s => s.i_am_owner && ['requested', 'selected'].includes(s.status));
  const earlier = incoming.filter(s => s.status === 'requested' && !isToday(s.created_at)).length;
  return `<section class="mycars"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:12px"><h2 style="font-size:24px">${cars.length === 1 ? 'Your car' : 'Your cars'} and today's requests</h2>${earlier ? `<a href="#swaps" data-tab="now">${earlier} earlier ${earlier === 1 ? 'request' : 'requests'} still open</a>` : ''}</div>
  ${cars.map((c, i) => {
    const r = carReady(c);
    const offers = incoming.filter(s => s.cars.owner.id === c.id && (s.status === 'selected' || isToday(s.created_at)))
      .sort((a, b) => (b.status === 'selected') - (a.status === 'selected') || a.start.localeCompare(b.start));
    return `<div class="mycar">
    <article class="panel car card">${art(c, 'h' + c.id, i ? 1 : 3, r.ok ? 'Ready to swap' : 'Not ready yet')}<div class="inner"><h2 style="font-size:20px">${c.year} ${esc(c.make)} ${esc(c.model)}</h2><span><span class="plate">${esc(c.plate)}</span></span><ul class="chips"><li>${c.body}</li><li>${c.seats} seats</li><li>${planFor(c).name}</li></ul>${r.ok ? '' : '<a class="note" href="#garage">See what it needs</a>'}</div></article>
    <div class="offers">${offers.length ? `<p class="note" style="margin:0">${offers.some(s => s.status === 'selected') ? 'You picked a car. Both of you pay your fee to the Swapa team, then approve.' : `Pick one of the ${offers.length === 1 ? 'car' : 'cars'} offered for your ${esc(c.model)}. Then you both pay your fee, and you approve.`}</p>${offers.map(offerCard).join('')}`
      : `<p class="note">No requests for your ${esc(c.model)} today.${r.ok ? ' They show up here as members ask.' : ' Members can request it once the Swapa team has checked it.'}</p>`}</div>
    </div>`;
  }).join('')}</section>`;
}

function offerCard(s) {
  const car = s.cars.requester, n = days(s.start, s.end), picked = s.status === 'selected';
  return `<article class="panel offer${picked ? ' picked' : ''}">
   ${art(car, 'o' + s.id.slice(0, 8), 2, picked ? 'Your pick' : '')}
   <div class="inner">
    <div class="top"><span class="lbl">${esc(car.make || '')} · ${car.year} · ${car.body}</span><span class="dot ${label(s)[0]}">${picked ? label(s)[1] : 'Offered'}</span></div>
    <h3>${esc(car.name)}</h3>
    <span class="note">${esc(s.requester_first)} · ${s.requester_swaps || 0} ${s.requester_swaps === 1 ? 'swap' : 'swaps'} · ${esc(car.town || '')}</span>
    <ul class="chips">${car.seats ? `<li>${car.seats} seats</li>` : ''}${car.gear ? `<li>${car.gear}</li>` : ''}${car.fuel ? `<li>${car.fuel}</li>` : ''}<li class="mono">${dstr(s.start)} → ${dstr(s.end)} · ${n} ${n === 1 ? 'day' : 'days'}</li></ul>
    ${s.message ? `<p class="quote">${esc(s.message)}</p>` : ''}
    ${pickSteps(s)}
    ${picked ? feeBox(s) : `<p class="note">If picked: you pay ${ugx(s.owner_rate * n)}, ${esc(s.requester_first)} pays ${ugx(s.requester_rate * n)}.</p>`}
    <div class="acts">${ownerActs(s)}</div>
   </div>
  </article>`;
}

// ---- Find a car
export function find() {
  const F = state.filters, all = state.market || [];
  const cars = all.filter(c => (F.body === 'any' || (F.body === 'premium' ? c.premium : c.body === F.body)) && (F.brand === 'any' || c.make === F.brand) && (F.gear === 'any' || c.gear === F.gear) && (F.seats === 'any' || c.seats >= +F.seats));
  const sel = (id, label, opts) => `<label class="f">${label}<select id="${id}">${opts.map(([v, t]) => `<option value="${v}" ${F[id] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const [from, to] = state.range;
  return `<div class="ph"><div><h1>Pick your ride</h1><p>${all.length} ${all.length === 1 ? 'car' : 'cars'} on the network. Every car here passed its service check, is insured and leaves with at least ${FUEL_STD}% fuel.</p></div></div>
 <div class="chipsel" role="group" aria-label="Body type">${[['any', 'All'], ['Saloon', 'Saloon'], ['SUV', 'SUV'], ['Minivan', 'Minivan'], ['Hatchback', 'Hatchback'], ['Wagon', 'Wagon'], ['Pickup', 'Pickup'], ['Van', 'Van'], ['premium', 'Premium']].map(([v, t]) => `<button data-body="${v}" class="${F.body === v ? 'on' : ''}" aria-pressed="${F.body === v}">${t}</button>`).join('')}</div>
 ${all.length ? `<div class="chipsel" role="group" aria-label="Brand" style="margin-top:-12px">${[['any', 'All brands'], ...[...new Set(all.map(c => c.make))].sort().map(b => [b, b])].map(([v, t]) => `<button data-brand="${esc(v)}" class="${F.brand === v ? 'on' : ''}" aria-pressed="${F.brand === v}">${esc(t)}</button>`).join('')}</div>` : ''}
 <div class="filters">
  <label class="f">From<input type="date" id="from" min="${today()}" value="${from}"></label>
  <label class="f">To<input type="date" id="to" min="${from}" value="${to}"></label>
  ${sel('gear', 'Gearbox', [['any', 'Any gearbox'], ['Automatic', 'Automatic'], ['Manual', 'Manual']])}
  ${sel('seats', 'Seats', [['any', 'Any'], ['5', '5 or more'], ['7', '7 or more']])}
 </div>
 <div class="grid g3">${cars.length ? cars.map((c, i) => `<article class="panel car card" ${c.busy ? 'style="opacity:.55"' : ''}>
  ${art(c, 'f' + c.id, i, c.busy ? 'Booked these dates' : c.mine ? 'Your car' : c.tag)}
  <div class="inner">
   <div class="top"><span class="lbl">${esc(c.make)} · ${c.year} · ${c.body}</span><span class="dot ${c.busy ? 'quiet' : 'good'}">${c.busy ? 'Booked' : 'Available'}</span></div>
   <h2>${esc(c.model)}</h2>
   <ul class="status"><li class="ok">✓ Serviced ${shortDate(c.last_service_at)}</li><li class="ok">⛽ 75%+ fuel</li><li class="ok">🛡 ${c.cover === 'Comprehensive' ? 'Fully insured' : 'Insured'}</li></ul>
   <ul class="chips"><li>${c.seats} seats</li><li>${c.gear}</li><li>${c.fuel}</li><li class="mono">${fmt(c.km)} km</li></ul>
   ${c.description ? `<p class="note" style="font-size:15px">${esc(c.description)}</p>` : ''}
   ${c.owner_first ? `<div class="owner"><span class="oav">${esc(c.owner_first[0])}</span><span><b>${esc(c.owner_first)} <span class="ver" title="Permit checked by the Swapa team">✓ Verified</span></b><small>${esc(c.town)} · ${c.owner_swaps} ${c.owner_swaps === 1 ? 'swap' : 'swaps'}</small></span></div>` : `<div class="owner"><span class="oav">✓</span><span><b>Verified member</b><small>${esc(c.town)}</small></span></div>`}
   <div class="pricebar"><span><b>${ugx(c.rate)}</b><small>a day · ${planFor(c).name}</small></span>${c.mine ? '<a class="btn out" href="#garage">Your car</a>' : `<button class="btn" data-req="${c.id}" ${c.busy ? 'disabled' : ''}>Request swap</button>`}</div>
  </div>
 </article>`).join('') : `<p class="note">${all.length ? 'Nothing matches. Try another filter.' : 'No cars are ready to swap for these dates yet.'}</p>`}</div>`;
}

// ---- Swaps
export function chatInner(id) {
  const v = sv([...(state.swaps || []), ...(state.admin.swaps || [])].find(s => s.id === id));
  const msgs = state.chat[id];
  if (!msgs) return '<p class="note">Loading messages…</p>';
  const closed = !OPEN.includes(v.s.status);
  return `${msgs.length ? msgs.map(m => { const me = m.sender_id === uid(); const who = me ? 'You' : m.sender_id === v.s.requester_id ? v.s.requester_first : v.s.owner_first; return `<div class="msg ${me ? 'me' : ''}"><i>${esc(who)}</i>${esc(m.body)}</div>`; }).join('') : '<p class="note">No messages yet. Agree a meeting point and time here.</p>'}
  ${closed ? '<p class="note">This swap is closed, so the chat is read-only.</p>' : `<form class="send" data-send="${id}"><input name="t" placeholder="Message ${esc(v.other)}" aria-label="Message" autocomplete="off" maxlength="1000"><button class="btn sm">Send</button></form><p class="note bad" id="err-${id}"></p>`}`;
}

// The three steps before a swap is approved, and where this one is.
export function pickSteps(s) {
  const st = s.status === 'requested' ? 1 : s.status === 'selected' ? (bothPaid(s) ? 3 : 2) : 4;
  return `<ol class="flow">${['Pick a car', 'Both pay the fee', 'Approve'].map((t, i) => `<li class="${i + 1 < st ? 'done' : i + 1 === st ? 'now' : ''}">${i + 1 < st ? '✓' : i + 1}<span>${t}</span></li>`).join('')}</ol>`;
}

// Who pays what for this swap, and whether the Swapa team has it yet.
export function feeBox(s, adminView = false) {
  const n = days(s.start, s.end);
  const line = (who, rate, paid, side) => `<li><span>${who} <small class="mono">${ugx(rate)} × ${n} ${n === 1 ? 'day' : 'days'}</small></span><b>${ugx(rate * n)}</b>${s.status === 'selected' || paid ? `<span class="dot ${paid ? 'good' : 'warn'}">${paid ? 'Paid' : 'Waiting'}</span>` : ''}${adminView && s.status === 'selected' ? `<button class="btn sm ${paid ? 'ghost' : ''}" data-paid="${side}" data-s="${s.id}" data-v="${!paid}">${paid ? 'Undo' : 'Mark paid'}</button>` : ''}</li>`;
  const me = s.i_am_owner ? 'owner' : 'requester';
  const rows = adminView
    ? [[esc(s.requester_first), s.requester_rate, s.requester_paid, 'requester'], [esc(s.owner_first), s.owner_rate, s.owner_paid, 'owner']]
    : [['You', s[me + '_rate'], s[me + '_paid'], me], [esc(s.i_am_owner ? s.requester_first : s.owner_first), s[(me === 'owner' ? 'requester' : 'owner') + '_rate'], s[(me === 'owner' ? 'requester' : 'owner') + '_paid']]];
  return `<div class="fees"><span class="cap">Fees, paid to the Swapa team</span><ul>${rows.map(r => line(...r)).join('')}</ul>${!adminView && s.status === 'selected' && !iPaid(s) ? '<p class="note">Pay the Swapa team through the channels they give you. Nothing is charged in the app. The team marks it here once it arrives.</p>' : ''}</div>`;
}

// What the car's owner can do with a request: pick, then approve once both have paid.
function ownerActs(s) {
  if (s.status === 'requested') {
    const other = (state.swaps || []).find(x => x.id !== s.id && x.status === 'selected' && x.cars.owner.id === s.cars.owner.id && x.start <= s.end && x.end >= s.start);
    return other ? `<span class="note">You picked ${esc(other.requester_first)}'s ${esc(other.cars.requester.name)} for these dates.</span><button class="btn sm out" data-act="decline" data-s="${s.id}">Decline</button>`
      : `<button class="btn sm" data-pick="${s.id}">Pick this car</button><button class="btn sm out" data-act="decline" data-s="${s.id}">Decline</button>`;
  }
  if (s.status === 'selected') {
    const ok = bothPaid(s);
    return `<button class="btn sm ${ok ? 'hot' : ''}" data-act="accept" data-s="${s.id}" ${ok ? '' : 'disabled title="Both fees must be paid first"'}>Approve swap</button>${!s.requester_paid && !s.owner_paid ? `<button class="btn sm out" data-unpick="${s.id}">Change pick</button>` : ''}<button class="btn sm ghost" data-act="decline" data-s="${s.id}">Decline</button>`;
  }
  return '';
}

export function swapCard(s, adminView = false) {
  const v = sv(s), [c, l] = label(s);
  const tile = (car, cap) => {
    const p = v.ck(car, 'pickup'), r = v.ck(car, 'return');
    const photos = [...(p?.photos || []), ...(r?.photos || [])];
    return `<div class="side"><span class="cap">${cap}</span>${art(car, s.id.slice(0, 8) + car.id.slice(0, 8), car === v.mine ? 4 : 2)}<strong style="font-family:var(--disp);font-size:17px">${esc(car.name)}</strong><span><span class="plate">${car.plate ? esc(car.plate) : 'Plate shown once confirmed'}</span></span>
    ${p ? `<small class="note">Pick-up · <span class="mono">${fmt(p.km)} km</span></small>${fuelBar(p.fuel)}` : ''}
    ${r ? `<small class="note">Returned · ${fmt(r.km - p.km)} km driven</small>${fuelBar(r.fuel)}` : ''}
    ${[...(p?.flags || []), ...(r?.flags || [])].map(f => `<small class="note bad">⚠ ${esc(f)}</small>`).join('')}
    ${photos.length ? `<button class="btn sm ghost" data-photos="${esc(JSON.stringify(photos))}">${photos.length} handover ${photos.length === 1 ? 'photo' : 'photos'}</button>` : ''}
    ${!p && LIVE.includes(s.status) ? '<small class="note">Pick-up check not done yet</small>' : ''}</div>`;
  };
  let acts = '';
  if (!adminView) {
    if (s.i_am_owner) acts += ownerActs(s);
    if (LIVE.includes(s.status) && v.started && !v.ck(v.theirs, 'pickup')) acts += `<button class="btn sm hot" data-check="pickup" data-s="${s.id}">Pick-up check: ${esc(v.theirs.name)}</button>`;
    if (LIVE.includes(s.status) && !v.started && !v.ck(v.theirs, 'pickup')) acts += `<span class="note">Pick-up check opens on ${dstr(s.start)}</span>`;
    if (s.status === 'in_progress' && v.ck(v.mine, 'pickup') && !v.ck(v.mine, 'return')) acts += `<button class="btn sm hot" data-check="return" data-s="${s.id}">Return check: ${esc(v.mine.name)}</button>`;
    if (s.status === 'in_progress' && !v.ck(v.mine, 'pickup')) acts += `<span class="note">Waiting for ${esc(v.other)} to check your ${esc(v.mine.name)} at pick-up</span>`;
    if (['requested', 'selected'].includes(s.status) && !s.i_am_owner) acts += `<button class="btn sm out" data-cancel="${s.id}">Withdraw request</button>`;
    if (s.status === 'accepted' && !s.checks.length) acts += `<button class="btn sm ghost" data-cancel="${s.id}">Cancel swap</button>`;
  }
  const open = state.openChats.has(s.id);
  if (!adminView || s.messages) acts += `<button class="btn sm ghost" data-chat="${s.id}">${open ? 'Hide chat' : `Chat${s.messages ? ` (${s.messages})` : ''}`}</button>`;
  const n = days(s.start, s.end);
  return `<article class="panel card">
  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><span class="dot ${c}">${l}</span><span class="mono note">${dstr(s.start)} → ${dstr(s.end)} · ${n} ${n === 1 ? 'day' : 'days'}</span></div>
  <div class="swap">${adminView ? tile(v.mine, `${esc(s.requester_first)} hands over`) : tile(v.mine, 'You hand over')}<span class="arrow" aria-hidden="true">⇄</span>${adminView ? tile(v.theirs, `${esc(s.owner_first)} hands over`) : tile(v.theirs, `You get ${esc(v.other)}'s`)}</div>
  ${s.message ? `<p class="quote"><span class="cap" style="display:block">${adminView ? esc(s.requester_first) + ' wrote' : s.i_am_owner ? esc(v.other) + ' wrote' : 'You wrote'}</span>${esc(s.message)}</p>` : ''}
  ${['requested', 'selected'].includes(s.status) ? pickSteps(s) : ''}
  ${!adminView && s.status === 'selected' && !s.i_am_owner ? `<p class="note"><b>${esc(s.owner_first)} picked your ${esc(v.mine.name)}.</b> Pay your fee to the Swapa team, then ${esc(s.owner_first)} approves the swap once both fees are in.</p>` : ''}
  ${feeBox(s, adminView)}
  <div class="acts">${acts}</div>
  ${open ? `<div class="chat" id="chat-${s.id}">${chatInner(s.id)}</div>` : ''}
 </article>`;
}

export function swaps() {
  const all = state.swaps || [], tab = state.tab;
  const g = {
    now: all.filter(needsMe),
    upcoming: all.filter(s => !needsMe(s) && OPEN.includes(s.status)),
    history: all.filter(s => ['completed', 'declined', 'cancelled'].includes(s.status)),
  };
  return `<div class="ph"><div><h1>Your swaps</h1><p>Pick a car from your requests, pay your fee, approve, then check each car when it changes hands.</p></div><a class="btn out" href="#find">Find a car</a></div>
 <div class="tabs" role="tablist">${[['now', `Needs you${g.now.length ? ` · ${g.now.length}` : ''}`], ['upcoming', 'Upcoming and on the road'], ['history', 'History']].map(([k, t]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
 <div class="grid">${g[tab].length ? g[tab].map(s => swapCard(s)).join('') : '<p class="note">Nothing here right now.</p>'}</div>`;
}

// ---- Garage
export function garage() {
  const cars = state.cars || [];
  return `<div class="ph"><div><h1>Your garage</h1><p>A car can be swapped once the Swapa team has inspected it, checked its insurance and recorded a passing service check.</p></div><button class="btn" data-addcar>Add a car</button></div>
 <div class="grid g3">${cars.length ? cars.map((c, i) => {
    const r = carReady(c);
    const sticker = r.ok ? 'Ready to swap' : c.status === 'paused' ? 'Paused' : c.status === 'rejected' ? 'Not approved' : c.status === 'pending' ? 'In inspection' : 'Not ready';
    return `<article class="panel car card">
  ${art(c, 'g' + c.id, i ? 1 : 3, sticker)}
  <div class="inner">
   <div class="top"><h2>${c.year} ${esc(c.make)} ${esc(c.model)}</h2></div>
   <span><span class="plate">${esc(c.plate)}</span></span>
   <ul class="chips"><li>${c.body}</li><li>${c.gear}</li><li>${c.fuel}</li><li>${c.seats} seats</li><li class="mono">${fmt(c.km)} km</li></ul>
   ${readyList([
      [c.status === 'active' || c.status === 'paused', 'Inspected and approved', c.status === 'pending' ? 'Waiting for the Swapa team to inspect it' : c.status === 'rejected' ? 'Not approved. Ask the Swapa team why' : c.status === 'paused' ? "Paused, so members can't request it" : 'Listed on the network'],
      [r.ins, 'Insured', r.ins ? `${c.insurance_cover || 'Cover'} checked${c.insurance_until ? ', runs to ' + shortDate(c.insurance_until) : ''}` : c.insured ? 'Insurance has run out. Update the date and the team will check it' : 'Waiting for the Swapa team to check the insurance'],
      [r.svc, 'Serviced to standard', serviceLine(c)]])}
   <div class="acts"><button class="btn sm out" data-editcar="${c.id}">Edit details</button>${['active', 'paused'].includes(c.status) ? `<button class="btn sm ghost" data-listed="${c.id}">${c.status === 'active' ? 'Pause listing' : 'Relist car'}</button>` : ''}</div>
  </div>
 </article>`;
  }).join('') : '<p class="note">No cars yet. Add yours: the Swapa team inspects it, checks the insurance and services it, then members can request it.</p>'}</div>`;
}

// ---- Membership
export function membership() {
  const p = state.profile;
  return `<div class="ph"><div><h1>${esc(p.full_name)}</h1><p>Your profile, daily rates and what's left before you can swap.</p></div><button class="btn out" data-signout>Sign out</button></div>
 <div class="grid g2">
  <div class="panel card"><h2 style="font-size:20px">Ready to swap?</h2>${readyList(readinessItems(p))}
   ${memberReady(p) ? '<p class="note good">✓ You can swap.</p>' : '<p class="note">Visit the Swapa team at the National ICT Innovation Hub, Nakawa, with your driving permit, and pay the yearly membership there.</p>'}</div>
  <form class="panel card" id="profilef"><h2 style="font-size:20px">Your details</h2>
   <label class="f">Full name<input name="full_name" required maxlength="80" value="${esc(p.full_name)}"></label>
   <label class="f">Mobile number<input name="phone" type="tel" required maxlength="20" value="${esc(p.phone)}"></label>
   <label class="f">Town<input name="town" required maxlength="80" value="${esc(p.town)}"></label>
   <button class="btn sm" type="submit">Save</button><p class="note bad" id="profileMsg"></p></form>
 </div>
 <div class="panel card" style="margin-top:16px"><h2 style="font-size:20px">The rules</h2>
  <ul style="margin:0;padding-left:18px;color:var(--mute);display:grid;gap:5px;font-size:15px">${RULES.map(r => `<li>${r}</li>`).join('')}</ul>
  <p class="note good">✓ You accepted the rules on ${shortDate(p.rules_accepted_at)}. <a href="#terms">Member terms (draft)</a></p></div>
 <section style="margin-top:34px"><h2 style="font-size:28px;font-weight:900;margin-bottom:6px">Daily rates</h2>${plans(true)}</section>`;
}
