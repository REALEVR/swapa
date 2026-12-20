// Small shared helpers for building the page.
import { carSVG, photoFor, BGS } from './cars.js';
import { FUEL_STD, PLANS } from './config.js';
import { carPhotoUrl } from './api.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = n => Number(n || 0).toLocaleString('en-US');
export const ugx = n => 'UGX ' + fmt(n);

// Dates travel as 'YYYY-MM-DD' and are read as local days.
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const day = o => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + o); return d; };
export const today = () => iso(day(0));
export const parseDay = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
export const dstr = s => parseDay(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const shortDate = s => s ? parseDay(String(s).slice(0, 10)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
export const days = (from, to) => Math.round((parseDay(to) - parseDay(from)) / 864e5) + 1;
export const initials = name => (String(name || '').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2) || '?').toUpperCase();
export const firstName = name => String(name || '').trim().split(/\s+/)[0] || 'there';

export const planFor = car => PLANS.find(p => p.id === (car.premium ? 'premium' : ['Saloon', 'Hatchback', 'Wagon'].includes(car.body) ? 'city' : 'family'));

// Mirrors car_ready() in the database, for display only.
export function carReady(c) {
  const svc = c.last_service_at && parseDay(c.last_service_at) >= day(-90) && c.km - (c.last_service_km ?? c.km) <= 5000;
  const ins = c.insured && (!c.insurance_until || parseDay(c.insurance_until) >= day(0));
  return { listed: c.status === 'active', ins, svc, ok: c.status === 'active' && ins && svc };
}
export function serviceLine(c) {
  if (!c.last_service_at) return 'Needs a service check at the Swapa service centre';
  const left = 90 - Math.round((day(0) - parseDay(c.last_service_at)) / 864e5);
  const kmLeft = 5000 - (c.km - (c.last_service_km ?? c.km));
  if (left < 0 || kmLeft < 0) return `Service check due. Last one ${shortDate(c.last_service_at)}`;
  return `Serviced ${shortDate(c.last_service_at)}. Next due in ${left} days or ${fmt(kmLeft)} km`;
}

export function toast(t) {
  const el = document.getElementById('toast');
  el.textContent = t; el.classList.add('on');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 3200);
}

const dlg = () => document.getElementById('dlg');
export const openDialog = html => { const d = dlg(); d.innerHTML = html; if (!d.open) d.showModal(); return d; };
export const closeDialog = () => dlg().open && dlg().close();

export const fuelBar = p => `<div class="fuel"><div class="track" role="meter" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100" aria-label="Fuel ${p}%"><div class="fill ${p < FUEL_STD ? 'low' : ''}" style="width:${p}%"></div><div class="std" style="left:${FUEL_STD}%"></div></div><span class="mono ${p < FUEL_STD ? 'bad' : ''}">${p}%</span></div>`;
export const readyList = items => `<ul class="ready">${items.map(([ok, b, s]) => `<li><span class="tick ${ok ? 'ok' : ''}" aria-hidden="true">${ok ? '✓' : ''}</span><span><b>${esc(b)}</b><small>${esc(s)}</small></span></li>`).join('')}</ul>`;

// A car's picture: the owner's own photo, else a stock photo of the model, else a drawing.
export function art(car, key, i = 0, sticker = '') {
  const name = car.name || `${car.make} ${car.model}`;
  const own = carPhotoUrl(car.photo_path);
  const stock = !own && photoFor(name);
  const src = own || (stock && `${import.meta.env.BASE_URL}cars/${stock.f}`);
  return `<div class="carart${src ? ' photo' : ''}" style="background:${src ? '#f4f4f7' : BGS[i % 5]}">${src
    ? `<img src="${esc(src)}" alt="${esc(name)}" loading="lazy">`
    : '<div class="speed"></div>' + carSVG(car.body, car.paint, key)}${sticker ? `<span class="sticker">${esc(sticker)}</span>` : ''}${stock ? `<span class="credit">Stock photo: ${esc(stock.by)} · ${esc(stock.lic)}</span>` : ''}</div>`;
}

export const loading = (t = 'Loading…') => `<p class="note" style="padding:40px 0">${esc(t)}</p>`;
export const errorBox = msg => `<div class="alert"><span><b>Something went wrong</b><br><span class="note">${esc(msg)}</span></span><button class="btn sm" data-retry>Try again</button></div>`;
