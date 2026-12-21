// Pages anyone can open: welcome, terms, partner garages, the sign-up list, sign-in.
import { SLIDES, PHOTOS } from '../cars.js';
import { TERMS_DRAFT_NOTE, MEMBER_TERMS, GARAGE_TERMS } from '../terms.js';
import { MEMBER_FEE, PLANS, PROMO_END, RULES } from '../config.js';
import { esc, ugx } from '../ui.js';
import { state } from '../state.js';

const BASE = import.meta.env.BASE_URL;
export const GOOGLE_LOGO = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>`;

// ---- Welcome slides: a full-screen car photo whose colour sets the theme
let SI = 0;
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function applyTheme(c) {
  const [r, g, b] = hexRGB(c);
  const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const R = document.documentElement.style;
  R.setProperty('--theme', c);
  R.setProperty('--themeInk', L > 0.6 ? '#0c0c11' : '#ffffff');
  R.setProperty('--themeSoft', `rgba(${r},${g},${b},.10)`);
  R.setProperty('--themeLine', `rgba(${r},${g},${b},.35)`);
}
const SLIDE_RATE = { RAV4: 150000, Demio: 75000, 'X-Trail': 150000, Voxy: 150000, 'CX-5': 150000, Tucson: 150000, Pajero: 150000, Prado: 300000 };
export function showSlide(i) {
  SI = (i + SLIDES.length) % SLIDES.length;
  const s = SLIDES[SI];
  applyTheme(s.c);
  const box = document.getElementById('slides');
  if (!box) return;
  box.querySelectorAll('img').forEach((im, j) => im.classList.toggle('on', j === SI));
  document.querySelectorAll('.hdots button').forEach((d, j) => { d.classList.toggle('on', j === SI); d.setAttribute('aria-current', j === SI); });
  const ph = PHOTOS[s.cred];
  document.getElementById('slName').textContent = s.name;
  document.getElementById('slCred').textContent = ph ? `Photo: ${ph.by} · ${ph.lic}` : '';
  document.getElementById('slRate').textContent = SLIDE_RATE[s.cred] ? `${ugx(SLIDE_RATE[s.cred])} a day` : '';
}
setInterval(() => { if (document.getElementById('slides') && !document.hidden) showSlide(SI + 1); }, 5200);

export function plans(choose) {
  return `<div class="panel memb"><div><span class="lbl">Yearly membership</span><p class="big">${ugx(MEMBER_FEE)} <span style="font-size:14px;font-weight:600;color:var(--mute)">a year</span></p></div><p class="note" style="margin:0">Paid once a year. It opens the whole network to you, with your car inspected and your insurance and permit checked by the Swapa team.</p></div>
 <div class="grid g3" style="padding-top:14px">${PLANS.map((p, i) => `<div class="panel plan ${i === 1 ? 'feat' : ''}">
  ${i === 1 ? '<span class="badge">Most swapped</span>' : ''}
  <h3>${p.name}</h3>
  <p class="big">${ugx(p.rate)} <span style="font-size:14px;font-weight:600;color:var(--mute)">a day</span></p>
  <p class="price">${p.examples}</p>
  <ul>${p.perks.map(x => `<li>${x}</li>`).join('')}</ul>
 </div>`).join('')}</div>
 <p class="note" style="margin-top:12px">Membership is ${ugx(MEMBER_FEE)} a year, paid once a year. On top of that, when you ask for a swap, you pay for each day you drive the other car, by the class of that car. The member you swap with pays nothing for that swap.${choose ? ' You pay the Swapa team through the channels they give you. Nothing is charged in the app.' : ''}</p>`;
}

export function welcome() {
  const s = SLIDES[SI], ph = PHOTOS[s.cred];
  const signedIn = !!state.session;
  return `<section class="hero full">
  <div class="slides" id="slides" aria-hidden="true">${SLIDES.map((x, i) => `<img class="${i === SI ? 'on' : ''}" src="${BASE}hero/${x.k}.jpg" alt="">`).join('')}</div>
  <div class="shade"></div>
  <div class="hcontent">
   <p class="tag">Full tank. Fresh service. Your next ride.</p>
   <h1>Swap cars.<br><em>Not stress.</em></h1>
   <p class="lead">Offer yours, drive theirs. Every car on Swapa is serviced, fuelled and insured before it moves.</p>
   <div class="ctarow">
    ${signedIn ? '<a class="btn" href="#home">Open Swapa</a>' : state.google ? `<button class="google" data-google="start">${GOOGLE_LOGO}Start with Google</button>` : '<a class="btn" href="#signin">Sign in or join</a>'}
    <a class="btn out" href="#find">Browse cars</a>
   </div>
   ${signedIn || !state.google ? '' : '<p class="hnote">No Google account? <a href="#signin">Sign in with your email and password</a>.</p>'}
  </div>
  <div class="hfoot">
   <div class="nowcar"><span class="swatch"></span><span><b id="slName">${s.name}</b><small id="slRate"></small></span></div>
   <div class="hdots" role="group" aria-label="Choose a car">${SLIDES.map((x, i) => `<button data-slide="${i}" class="${i === SI ? 'on' : ''}" aria-label="${x.name}"></button>`).join('')}</div>
   <span class="hcredit" id="slCred">${ph ? `Photo: ${ph.by} · ${ph.lic}` : ''}</span>
  </div>
 </section>
 <section class="s" style="padding-bottom:0"><h2>Cars like these</h2><div class="gallery">${['xtrail.jpg', 'fit.jpg', 'cx5.jpg', 'pajero.jpg', 'premio.jpg', 'dmax.jpg', 'golf.jpg', 'alphard.jpg'].map(f => { const k = Object.keys(PHOTOS).find(k => PHOTOS[k].f === f); return `<figure><img src="${BASE}cars/${f}" alt="${k}" loading="lazy"><figcaption>${k}</figcaption></figure>`; }).join('')}</div></section>
 <div class="trust"><span>✓ Every car serviced</span><span>⛽ 75% fuel at every handover</span><span>🛡 Insurance checked</span><span>🔒 Numbers stay private</span></div>
 <section class="s"><h2>The Swapa standard</h2><div class="std4">
  ${[['75%', 'Fuelled', 'Every car changes hands with at least 75% fuel, and comes back with what it left with.'], ['90d', 'Serviced', 'A Swapa service check at least every 90 days or 5,000 km. No check, no swap.'], ['100%', 'Insured', 'No car goes on the network until the Swapa team has checked its insurance.'], ['0', 'Numbers shared', 'Requests, handovers and chat all happen in Swapa. Phone numbers stay private.']].map(([n, t, b]) => `<div class="panel"><span class="big">${n}</span><h3>${t}</h3><p>${b}</p></div>`).join('')}
 </div></section>
 <section class="s"><h2>How it works</h2><ol class="steps">
  ${[['Join', 'Sign in, pay the yearly membership and get your driving permit checked by the Swapa team.'], ['Add your ride', 'List your car. The team inspects it, checks the insurance and services it.'], ['Find a match', 'Pick a car that fits the trip and offer yours for the same dates.'], ['Swap and drive', 'Check each car in the app at pick-up and return. Fuel, km and condition on record.']].map(([t, b], i) => `<li><b>${i + 1}</b><h3>${t}</h3><p>${b}</p></li>`).join('')}
 </ol></section>
 <section class="s"><h2>Daily rates</h2>${plans(false)}</section>
 <section class="s"><div class="grid g2 promo"><a class="panel card" href="#join"><span class="lbl">Early sign-ups open until ${PROMO_END}</span><h2>Join the Swapa list</h2><p class="note">Be first in line when Swapa opens in your town.</p><span class="btn">Join the list</span></a><a class="panel card" href="#garages"><span class="lbl">For garages</span><h2>Become a partner garage</h2><p class="note">UGX 500,000 a month, up to 2 Swapa cars a month for repair.</p><span class="btn out">See the partner deal</span></a></div></section>`;
}

export function signin() {
  const mode = state.authMode || 'in';
  const pw = (name, auto) => `<label class="f">Password<input name="${name}" type="password" required minlength="8" maxlength="72" autocomplete="${auto}"></label>`;
  const email = '<label class="f">Email<input name="email" type="email" required autocomplete="email" maxlength="120"></label>';
  const forms = {
    in: `<form class="panel card" id="authf" data-mode="in"><h2 style="font-size:20px">${state.google ? 'Or use your email' : 'Sign in'}</h2>
   ${email}${pw('password', 'current-password')}
   <button class="btn" type="submit">Sign in</button><p class="note" id="authMsg" role="status"></p>
   <p class="note"><a href="#signin" data-authmode="reset">Forgot your password?</a></p>
   <p class="note">New to Swapa? <a href="#signin" data-authmode="up">Create an account</a></p></form>`,
    up: `<form class="panel card" id="authf" data-mode="up"><h2 style="font-size:20px">Create your account</h2>
   ${email}${pw('password', 'new-password')}<p class="note">At least 8 characters.</p>
   <button class="btn" type="submit">Create account</button><p class="note" id="authMsg" role="status"></p>
   <p class="note">Already a member? <a href="#signin" data-authmode="in">Sign in</a></p></form>`,
    reset: `<form class="panel card" id="authf" data-mode="reset"><h2 style="font-size:20px">Reset your password</h2><p class="note">We'll email you a link to choose a new password.</p>
   ${email}
   <button class="btn" type="submit">Email me a reset link</button><p class="note" id="authMsg" role="status"></p>
   <p class="note"><a href="#signin" data-authmode="in">Back to sign in</a></p></form>`,
  };
  return `<div class="ph"><div><h1>${mode === 'up' ? 'Join Swapa' : 'Sign in to Swapa'}</h1><p>Sign in with your email and password. New members add their details next, and the Swapa team checks their permit and membership.</p></div></div>
 <div class="grid g2">
  ${state.google && mode !== 'reset' ? `<section class="panel card"><h2 style="font-size:20px">Fastest</h2><button class="google" data-google style="margin-top:12px">${GOOGLE_LOGO}Continue with Google</button></section>` : ''}
  ${forms[mode] || forms.in}
 </div>
 <p class="note" style="margin-top:14px">By signing in you agree to the <a href="#terms">member terms (draft)</a>.</p>`;
}

export function newpass() {
  return `<div class="ph"><div><h1>Choose a new password</h1></div></div>
 <form class="panel card" id="newpassf" style="max-width:480px">
  <label class="f">New password<input name="password" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></label>
  <label class="f">Type it again<input name="again" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></label>
  <button class="btn" type="submit">Save password</button><p class="note" id="newpassMsg" role="status"></p></form>`;
}

export function setup() {
  const p = state.profile || {};
  return `<div class="ph"><div><h1>Welcome to Swapa</h1><p>A few details first. Other members only ever see your first name.</p></div></div>
 <form class="panel card signup" id="setupf">
  <div class="two">
   <label class="f">Full name<input name="full_name" required maxlength="80" autocomplete="name" value="${esc(p.full_name)}"></label>
   <label class="f">Mobile number<input name="phone" type="tel" required maxlength="20" placeholder="07XX XXX XXX" autocomplete="tel" value="${esc(p.phone)}"></label>
   <label class="f">Town<input name="town" required maxlength="80" placeholder="e.g. Kampala" value="${esc(p.town)}"></label>
  </div>
  <div><span class="lbl">The Swapa rules</span><ul style="margin:6px 0 0;padding-left:18px;color:var(--mute);display:grid;gap:5px;font-size:15px">${RULES.map(r => `<li>${r}</li>`).join('')}</ul></div>
  <label class="agree"><input type="checkbox" name="rules" required ${p.rules_accepted_at ? 'checked' : ''}> I agree to the Swapa rules and the <a href="#terms" target="_blank">member terms</a>.</label>
  <button class="btn" type="submit">Save and continue</button>
  <p class="note bad" id="setupMsg" role="status"></p>
 </form>`;
}

function termsList(list) { return `<ol class="terms">${list.map(([h, b]) => `<li><h3>${h}</h3><p>${b}</p></li>`).join('')}</ol>`; }
export function terms() {
  return `<div class="ph"><div><h1>Terms and conditions</h1><p class="draft">${TERMS_DRAFT_NOTE}</p></div></div>
 <section class="panel card"><h2>Member terms</h2>${termsList(MEMBER_TERMS)}</section>
 <section class="panel card" id="garage-terms" style="margin-top:16px"><h2>Partner garage contract</h2>${termsList(GARAGE_TERMS)}</section>
 <p class="note" style="margin-top:14px"><a href="#welcome">Back to Swapa</a></p>`;
}

export function garages() {
  return `<section class="gh"><p class="tag">Swapa partner garages</p><h1>Get Swapa cars<br><em>through your gate.</em></h1>
  <p class="lead">Partner with Swapa for UGX 500,000 a month and we send you up to 2 Swapa cars a month for repair, with members sent your way for the rest.</p>
  <div class="ctarow"><a class="btn" href="#join?garage">Sign up your garage</a><a class="btn out" href="#terms">Read the partner contract</a></div></section>
 <section class="s"><div class="grid g3">
  ${[['UGX 500,000', 'a month', 'Paid in advance by the 5th. First term 3 months, then month to month with 30 days\' notice.'], ['Up to 2 cars', 'a month', 'Swapa sends you up to 2 member cars a month for repair. Each job is paid at your approved quote.'], ['Partner badge', 'on Swapa', 'Listed in the app as a Swapa partner garage and recommended to members at every service check.']].map(([a, b, c]) => `<div class="panel plan"><p class="big">${a} <span style="font-size:14px;font-weight:600;color:var(--mute)">${b}</span></p><p class="price">${c}</p></div>`).join('')}
 </div></section>
 <section class="s"><h2>What partners agree to</h2><ul class="ticks">${['A registered business with a trading licence and a fixed workshop', 'Written quotes before any work, genuine or good-quality parts', 'At least 30 days or 1,000 km guarantee on workmanship', 'Insurance for members\' cars while they are in your care', 'Members\' details kept private, no swaps arranged outside Swapa'].map(x => `<li>${x}</li>`).join('')}</ul>
 <p class="note">Draft terms, to be reviewed by a lawyer before launch. <a href="#terms">Full partner contract</a>.</p></section>`;
}

export function join() {
  const g = location.hash.includes('garage');
  return `<div class="ph"><div><h1>${g ? 'Sign up your garage' : 'Join the Swapa list'}</h1><p>${g ? 'Partner garages pay UGX 500,000 a month and get up to 2 Swapa cars a month for repair.' : 'Be first in line when Swapa opens. Membership is UGX 1,000,000 a year, plus the daily rate of the car you drive when you ask for a swap.'} Early sign-ups are open until ${PROMO_END}.</p></div></div>
 <div class="tabs" role="tablist"><a role="tab" class="${g ? '' : 'on'}" href="#join">I want to swap my car</a><a role="tab" class="${g ? 'on' : ''}" href="#join?garage">I run a garage</a></div>
 <form class="panel card signup" id="signup" data-kind="${g ? 'garage' : 'member'}">
  <div class="two">
   <label class="f">${g ? 'Garage name' : 'Your name'}<input name="name" required maxlength="80" autocomplete="${g ? 'organization' : 'name'}"></label>
   ${g ? '<label class="f">Contact person<input name="contact_person" required maxlength="80" autocomplete="name"></label>' : '<label class="f">Your car<input name="car" maxlength="80" placeholder="e.g. Toyota RAV4, 2016"></label>'}
   <label class="f">Phone<input name="phone" type="tel" required maxlength="20" placeholder="07XX XXX XXX" autocomplete="tel"></label>
   <label class="f">Email<input name="email" type="email" maxlength="120" autocomplete="email"></label>
   <label class="f">${g ? 'Workshop location' : 'Town'}<input name="town" required maxlength="80" placeholder="${g ? 'e.g. Ntinda, Kampala' : 'e.g. Kampala'}"></label>
   ${g ? '<label class="f">What you repair<input name="services" maxlength="200" placeholder="e.g. Toyota, Nissan, bodywork, electrics"></label>' : '<label class="f">How did you hear about Swapa?<input name="heard" maxlength="80" placeholder="e.g. Instagram, a friend"></label>'}
  </div>
  <label class="agree"><input type="checkbox" name="consent" required> I agree that RealEVR may contact me about Swapa and keep these details for that purpose.</label>
  <button class="btn" type="submit">${g ? 'Sign up my garage' : 'Join the list'}</button>
  <p class="note" id="signupMsg" role="status"></p>
 </form>`;
}
