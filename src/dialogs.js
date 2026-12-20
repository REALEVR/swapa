// Forms that open in a dialog. Each calls `done()` after a successful save.
import * as api from './api.js';
import { FUEL_STD, HANDOVER_ITEMS, SERVICE_ITEMS } from './config.js';
import { state, uid } from './state.js';
import { esc, fmt, ugx, days, art, fuelBar, openDialog, closeDialog, toast, carReady, planFor, today } from './ui.js';
import { sv } from './views/member.js';

const busy = (form, on, label) => { const b = form.querySelector('button[type=submit]'); b.disabled = on; if (label) b.textContent = label; };

// ---- Request a swap
export function requestDialog(car, done) {
  const mine = (state.cars || []).filter(c => carReady(c).ok);
  const [from, to] = state.range;
  const d = openDialog(`<form class="dlg" id="reqf">${art(car, 'd' + car.id, 2)}<h2>Swap for ${esc(car.owner_first)}'s ${esc(car.make)} ${esc(car.model)}</h2><p class="sub">You both hand over serviced cars with at least ${FUEL_STD}% fuel, and check them in the app at pick-up and return.</p>
  <div><span class="lbl">Your car in return</span><div class="pick" style="margin-top:6px">${mine.map((m, i) => `<button type="button" data-mycar="${m.id}" class="${i ? '' : 'on'}">${esc(m.make)} ${esc(m.model)}<small>${m.year} · ${m.seats} seats</small></button>`).join('')}</div></div>
  <div class="grid g2"><label class="f">From<input type="date" name="from" min="${today()}" value="${from}" required></label><label class="f">To<input type="date" name="to" min="${from}" value="${to}" required></label></div>
  <div class="summary" id="reqsum"></div>
  <label class="f">Message<textarea name="msg" maxlength="500" placeholder="Heading to Jinja for the weekend, would love the extra space."></textarea></label>
  <p class="note">Keep phone numbers out: sort the meet-up in the swap chat.</p>
  <p class="note bad" id="reqerr" role="status"></p>
  <div class="acts" style="justify-content:flex-end"><button type="button" class="btn out" data-close>Cancel</button><button class="btn" type="submit">Send request</button></div></form>`);
  const f = d.querySelector('#reqf');
  const sum = () => {
    const n = f.from.value && f.to.value >= f.from.value ? days(f.from.value, f.to.value) : 0;
    d.querySelector('#reqsum').innerHTML = `<div class="srow"><span>${planFor(car).name} rate</span><span>${ugx(car.rate)} × ${n} ${n === 1 ? 'day' : 'days'}</span></div><div class="srow"><span>Service check and fuel standard</span><span>Included</span></div><div class="srow"><span>Insurance check</span><span>Included</span></div><div class="srow tot"><span>Total</span><span>${ugx(n * car.rate)}</span></div><p class="note">You pay the Swapa team once ${esc(car.owner_first)} accepts. Nothing is charged in the app.</p>`;
  };
  f.from.onchange = f.to.onchange = () => { f.to.min = f.from.value; sum(); };
  sum();
  f.onsubmit = async e => {
    e.preventDefault();
    const myCar = d.querySelector('.pick button.on')?.dataset.mycar;
    const err = d.querySelector('#reqerr');
    if (f.to.value < f.from.value) { err.textContent = 'The return date must be on or after the pick-up date.'; return; }
    busy(f, true, 'Sending…');
    try {
      await api.requestSwap(car.id, myCar, f.from.value, f.to.value, f.msg.value.trim());
      closeDialog(); toast(`Request sent to ${car.owner_first}`); done();
    } catch (x) { err.textContent = x.message; busy(f, false, 'Send request'); }
  };
}

// ---- Pick-up and return checks
export function checkDialog(swap, stage, done) {
  const v = sv(swap);
  const car = stage === 'pickup' ? v.theirs : v.mine;
  const pick = v.ck(car, 'pickup');
  const startFuel = stage === 'return' && pick ? pick.fuel : 100;
  const d = openDialog(`<form class="dlg" id="chkf"><h2>${stage === 'pickup' ? 'Pick-up check' : 'Return check'}: ${esc(car.name)}</h2><p class="sub">${stage === 'pickup' ? `Check the car before you drive off. It should have at least ${FUEL_STD}% fuel.` : `It should come back with at least the ${startFuel}% fuel it left with.`}</p>
  <label class="f">Fuel level · standard ${FUEL_STD}%<input type="range" name="fuel" min="0" max="100" step="5" value="${startFuel}"></label><div id="fuelv">${fuelBar(startFuel)}</div>
  <label class="f">Odometer (km)<input name="km" inputmode="numeric" class="mono" required ${pick ? `value="${pick.km}"` : 'placeholder="e.g. 96200"'}></label>
  <div class="checks">${HANDOVER_ITEMS.map((t, i) => `<label><input type="checkbox" name="i${i}" checked> ${t}</label>`).join('')}</div>
  <label class="f">Photos of the car (front, back, both sides, any damage)<input type="file" name="photos" accept="image/*" capture="environment" multiple></label>
  <label class="f">Notes<textarea name="notes" maxlength="500" placeholder="Anything the other member should know, and any item above you unticked"></textarea></label>
  <p class="note bad" id="chkerr" role="status"></p>
  <div class="acts" style="justify-content:flex-end"><button type="button" class="btn out" data-close>Cancel</button><button class="btn" type="submit">Record check</button></div></form>`);
  const f = d.querySelector('#chkf');
  f.fuel.oninput = () => { d.querySelector('#fuelv').innerHTML = fuelBar(+f.fuel.value); };
  f.onsubmit = async e => {
    e.preventDefault();
    const err = d.querySelector('#chkerr');
    const km = +f.km.value.replace(/\D/g, '');
    if (!km) { err.textContent = 'Enter the odometer reading.'; return; }
    if (pick && km < pick.km) { err.textContent = `The odometer read ${fmt(pick.km)} km at pick-up, so it can't be lower now.`; return; }
    const files = [...f.photos.files].slice(0, 8);
    const items = Object.fromEntries(HANDOVER_ITEMS.map((t, i) => [t, f['i' + i].checked]));
    busy(f, true, files.length ? 'Uploading photos…' : 'Saving…');
    try {
      const photos = [];
      for (const file of files) photos.push(await api.uploadHandoverPhoto(swap.id, file));
      const flags = await api.recordCheck(swap.id, car.id, stage, +f.fuel.value, km, items, f.notes.value.trim(), photos);
      closeDialog();
      toast(flags?.length ? `Check recorded: ${flags.join(', ')}` : 'Check recorded');
      done();
    } catch (x) { err.textContent = x.message; busy(f, false, 'Record check'); }
  };
}

export async function photosDialog(paths) {
  const d = openDialog('<div class="dlg"><h2>Handover photos</h2><p class="note">Loading…</p></div>');
  try {
    const urls = await api.handoverPhotoUrls(paths);
    d.innerHTML = `<div class="dlg"><h2>Handover photos</h2><div class="gallery">${urls.map(u => `<figure><a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Handover photo"></a></figure>`).join('')}</div><div class="acts" style="justify-content:flex-end"><button class="btn" data-close>Close</button></div></div>`;
  } catch (x) { d.innerHTML = `<div class="dlg"><h2>Handover photos</h2><p class="note bad">${esc(x.message)}</p><button class="btn" data-close>Close</button></div>`; }
}

// ---- Add or edit a car
const opt = (list, cur) => list.map(x => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');
export function carDialog(car, done) {
  const c = car || { town: state.profile?.town || '' };
  const d = openDialog(`<form class="dlg" id="carf"><h2>${car ? 'Edit car details' : 'Add a car to your garage'}</h2><p class="sub">Members see the make, model and specs, never the plate or your contact details. ${car && c.status !== 'pending' ? 'Changing the make, model, year, plate, body or seats sends the car back to the Swapa team for inspection.' : 'The Swapa team inspects the car before it goes on the network.'}</p>
  <div class="grid g2">
   <label class="f">Make<input name="make" required maxlength="40" placeholder="Toyota" value="${esc(c.make)}"></label>
   <label class="f">Model<input name="model" required maxlength="40" placeholder="Harrier" value="${esc(c.model)}"></label>
   <label class="f">Year<input name="year" type="number" required min="1980" max="2035" value="${esc(c.year)}"></label>
   <label class="f">Number plate<input name="plate" required maxlength="12" placeholder="UBK 482T" value="${esc(c.plate)}" style="text-transform:uppercase"></label>
   <label class="f">Body<select name="body">${opt(['Saloon', 'Wagon', 'Hatchback', 'SUV', 'Pickup', 'Minivan', 'Van'], c.body)}</select></label>
   <label class="f">Colour<input name="paint" maxlength="30" placeholder="White" value="${esc(c.paint)}"></label>
   <label class="f">Gearbox<select name="gear">${opt(['Automatic', 'Manual'], c.gear)}</select></label>
   <label class="f">Fuel<select name="fuel">${opt(['Petrol', 'Diesel', 'Hybrid', 'Electric'], c.fuel)}</select></label>
   <label class="f">Seats<input name="seats" type="number" required min="2" max="30" value="${esc(c.seats ?? 5)}"></label>
   <label class="f">Odometer (km)<input name="km" inputmode="numeric" required value="${esc(c.km)}"></label>
   <label class="f">Town<input name="town" required maxlength="80" value="${esc(c.town)}"></label>
   <label class="f">Short tag<input name="tag" maxlength="24" placeholder="Road trip ready" value="${esc(c.tag)}"></label>
   <label class="f">Insurance<select name="insurance_cover">${opt(['Comprehensive', 'Third party'], c.insurance_cover)}</select></label>
   <label class="f">Insurance runs to<input name="insurance_until" type="date" required value="${esc(c.insurance_until)}"></label>
  </div>
  <label class="f">About the car<textarea name="description" maxlength="300" placeholder="Roof rack and tow bar. Built for upcountry.">${esc(c.description)}</textarea></label>
  <label class="f">Photo of your car${c.photo_path ? ' (choose one to replace it)' : ''}<input type="file" name="photo" accept="image/*"></label>
  <p class="note bad" id="carerr" role="status"></p>
  <div class="acts" style="justify-content:flex-end"><button type="button" class="btn out" data-close>Cancel</button><button class="btn" type="submit">${car ? 'Save changes' : 'Add car'}</button></div></form>`);
  const f = d.querySelector('#carf');
  f.onsubmit = async e => {
    e.preventDefault();
    const err = d.querySelector('#carerr');
    const g = n => f[n].value.trim();
    const row = {
      make: g('make'), model: g('model'), year: +g('year'), plate: g('plate').toUpperCase().replace(/\s+/g, ' '),
      body: g('body'), paint: g('paint') || 'White', gear: g('gear'), fuel: g('fuel'), seats: +g('seats'),
      km: +g('km').replace(/\D/g, ''), town: g('town'), tag: g('tag') || null, description: g('description') || null,
      insurance_cover: g('insurance_cover'), insurance_until: g('insurance_until') || null,
    };
    busy(f, true, 'Saving…');
    try {
      if (f.photo.files[0]) row.photo_path = await api.uploadCarPhoto(uid(), f.photo.files[0]);
      if (car) await api.updateCar(car.id, row); else await api.addCar(row);
      closeDialog();
      toast(car ? 'Car details saved' : 'Car added. The Swapa team will be in touch to inspect it.');
      done();
    } catch (x) { err.textContent = x.message; busy(f, false, car ? 'Save changes' : 'Add car'); }
  };
}

// ---- Team: service check
export function serviceDialog(car, done) {
  const d = openDialog(`<form class="dlg" id="svcf"><h2>Service check <span class="plate">${esc(car.plate)}</span></h2><p class="sub">${car.year} ${esc(car.make)} ${esc(car.model)}. Tick each item that meets the Swapa standard. The car passes only when every item is ticked.</p>
  <div class="checks">${SERVICE_ITEMS.map((x, i) => `<label><input type="checkbox" name="s${i}"> ${x}</label>`).join('')}</div>
  <label class="f">Odometer (km)<input name="km" inputmode="numeric" class="mono" required value="${car.km}"></label>
  <label class="f">Notes<textarea name="notes" maxlength="500"></textarea></label>
  <p class="note bad" id="svcerr" role="status"></p>
  <div class="acts" style="justify-content:flex-end"><button type="button" class="btn out" data-close>Cancel</button><button class="btn" type="submit">Record check</button></div></form>`);
  const f = d.querySelector('#svcf');
  f.onsubmit = async e => {
    e.preventDefault();
    const items = Object.fromEntries(SERVICE_ITEMS.map((x, i) => [x, f['s' + i].checked]));
    busy(f, true, 'Saving…');
    try {
      const passed = await api.teamRecordService(car.id, +f.km.value.replace(/\D/g, ''), items, f.notes.value);
      closeDialog(); toast(passed ? 'Service check passed' : 'Service check recorded as failed'); done();
    } catch (x) { d.querySelector('#svcerr').textContent = x.message; busy(f, false, 'Record check'); }
  };
}
