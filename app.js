// New Shops: existing and new stores by beat, plus a GPS search. No build step.
const $ = (id) => document.getElementById(id);
const PAGE = 60;
const NONE = 'No seller yet';
const COLOR = {new: '#0b7a55', high: '#c2410c', existing: '#2f5fa8'};
let stores = [], limit = PAGE;
let side = 'new', highOnly = false; // which side of the slide is showing
let me = null; // the point to search around: {at, accuracy} from GPS, or {at, store} from an existing store

// ---------- data ----------
function parseCsv(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  if (cell || rows.at(-1).length) rows.at(-1).push(cell);
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.replace(/^\ufeff/, ''), r[i] ?? ''])));
}
function toStores(csv, kind) {
  return parseCsv(csv).map((s) => ({
    ...s, kind: kind === 'new' && s.priority === 'High' ? 'high' : kind,
    at: s.lat && s.lon ? [+s.lat, +s.lon] : null,
    seller: s.seller || NONE, beat: s.beat || 'No beat',
    find: [s.name, s.address, s.id].join(' ').toLowerCase(),
  }));
}

// ---------- locked data ----------
// On a public host the lists come only as data/stores.enc: 16 bytes salt, 12 bytes iv, then AES-GCM data.
const SAVED = 'new-shops-key', b64 = (u) => btoa(String.fromCharCode(...u)), un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function unlock(file, bits) {
  const key = await crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: file.slice(16, 28)}, key, file.slice(28))));
}
async function toBits(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000}, base, 256));
}
const remember = (v) => { try { v ? localStorage.setItem(SAVED, v) : localStorage.removeItem(SAVED); } catch { /* storage is off */ } };
async function signIn() {
  const r = await fetch('data/stores.enc', {cache: 'no-cache'});
  if (!r.ok) throw new Error('stores.enc ' + r.status);
  const file = new Uint8Array(await r.arrayBuffer());
  let saved = null;
  try { saved = localStorage.getItem(SAVED); } catch { /* storage is off */ }
  if (saved) { try { return await unlock(file, un64(saved)); } catch { remember(null); } }
  showApp(false);
  return new Promise((done) => {
    $('lock').onsubmit = async (e) => {
      e.preventDefault();
      $('open').disabled = true; $('lockMsg').textContent = '';
      try {
        const bits = await toBits($('pass').value.trim(), file.slice(0, 16)), data = await unlock(file, bits);
        if ($('keep').checked) remember(b64(bits));
        $('pass').value = '';
        showApp(true); done(data);
      } catch { $('lockMsg').textContent = 'That password is not right. Check it and try again.'; }
      $('open').disabled = false;
    };
  });
}
function showApp(on) {
  $('lock').hidden = on;
  for (const e of [$('slide'), $('views'), $('filters'), document.querySelector('main')]) e.hidden = !on;
}
async function lists() {
  // A private host serves the plain lists; a public one has only the locked file.
  const r = await Promise.all(['data/existing-stores.csv', 'data/new-stores.csv'].map((f) => fetch(f)));
  if (r.every((x) => x.ok)) return {existing: await r[0].text(), fresh: await r[1].text()};
  return signIn();
}

// ---------- helpers ----------
function km([a, b], [c, d]) {
  const r = Math.PI / 180;
  const h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const far = (d) => d < 1 ? Math.round(d * 1000) + ' m' : d.toFixed(1) + ' km';
const count = (n, one) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;
const natural = (a, b) => a.localeCompare(b, 'en', {numeric: true, sensitivity: 'base'});
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function link(href, text, cls) {
  const a = el('a', cls, text);
  a.href = href;
  if (href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; }
  return a;
}
const MAPS = 'https://www.google.com/maps/';
// Stores without a map point are searched by name, helped by the city their beat code stands for.
const CITY = {CHD: 'Chandigarh', DDN: 'Dehradun', GUJ: 'Gujarat', JPR: 'Jaipur', KNP: 'Kanpur', LKO: 'Lucknow'};
const place = (s) => encodeURIComponent(s.at ? s.at.join(',') : [s.name, s.address || CITY[s.beat.split('_')[0]]].filter(Boolean).join(', ').slice(0, 180));
// With no origin, Google Maps starts from the phone's own location.
const navigate = (s) => s.at ? `${MAPS}dir/?api=1&travelmode=driving&destination=${place(s)}&dir_action=navigate` : `${MAPS}search/?api=1&query=${place(s)}`;
const route = (list) => `${MAPS}dir/?api=1&travelmode=driving&destination=${place(list.at(-1))}`
  + (list.length > 1 ? '&waypoints=' + list.slice(0, -1).map(place).join('%7C') : '');

// ---------- map ----------
const map = L.map('map', {preferCanvas: true}).setView([28.58, 77.28], 10);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'}).addTo(map);
const dots = L.layerGroup().addTo(map), mine = L.layerGroup().addTo(map);
function drawMap(list, chosen) {
  dots.clearLayers(); mine.clearLayers();
  for (const s of list) {
    if (!s.at) continue;
    L.circleMarker(s.at, {radius: chosen ? 7 : 4, color: '#fff', weight: 1, fillColor: COLOR[s.kind], fillOpacity: .9})
      .bindPopup(() => {
        const p = el('div', 'pop');
        p.append(el('b', '', s.name), el('span', '', s.address), el('br'), el('span', '', `${s.seller}, ${s.beat}`), el('br'), link(navigate(s), 'Navigate', 'btn go'));
        return p;
      }).addTo(dots);
  }
  if (me?.store) L.circleMarker(me.at, {radius: 10, color: '#111', weight: 3, fillColor: COLOR.existing, fillOpacity: 1}).bindPopup(me.store.name).addTo(mine);
  else if (me) {
    L.circle(me.at, {radius: me.accuracy, color: '#111', weight: 1, fillOpacity: .06, interactive: false}).addTo(mine);
    L.circleMarker(me.at, {radius: 9, color: '#fff', weight: 3, fillColor: '#111', fillOpacity: 1}).bindPopup('You are here').addTo(mine);
  }
}
function fit(list) {
  if (!$('map').offsetParent) return; // hidden on phones until Map is tapped
  const pts = list.filter((s) => s.at).map((s) => s.at);
  if (me) pts.push(me.at);
  map.invalidateSize({animate: false});
  if (pts.length) map.fitBounds(pts, {padding: [30, 30], maxZoom: 16, animate: false});
}

// ---------- list ----------
function card(s) {
  const a = el('article'), d = el('div'), title = el('b', '', s.name);
  a.className = s.kind;
  if (s.kind === 'high') title.append(el('span', 'tag', 'High priority'));
  d.append(title);
  d.append(el('p', '', s.address || 'Address not on file'));
  if (me && s.at) d.append(el('p', 'dist', far(s.km) + (me.store ? ' from ' + me.store.name : ' away')));
  d.append(el('p', '', [s.seller, s.beat, s.visit_day ? `Day ${s.visit_day}, stop ${s.stop}` : ''].filter(Boolean).join(' · ')));
  d.append(el('p', '', s.kind === 'existing' ? [s.channel, 'Outlet ID ' + s.id].filter(Boolean).join(' · ') : `${s.type} · Good for ${s.good_for}`));
  if (s.near && !me) d.append(el('p', '', `${far(s.near.km)} from ${s.near.name}`));
  if (s.check_first) d.append(el('p', 'warn', s.check_first + '.'));
  const acts = el('div', 'acts');
  acts.append(link(navigate(s), s.at ? 'Navigate' : 'Search map', 'btn go'));
  if (s.kind === 'existing' && s.at) {
    const b = el('button', 'btn', 'New shops nearby');
    b.type = 'button'; b.onclick = () => around(s);
    acts.append(b);
  }
  if (s.phone) acts.append(link('tel:' + s.phone, 'Call', 'btn'));
  a.append(d, acts);
  return a;
}
function routes(list) {
  const box = el('div', 'routes');
  for (let i = 0; i < list.length; i += 10) {
    const part = list.slice(i, i + 10);
    box.append(link(route(part), `Route ${i / 10 + 1}: ${count(part.length, 'shop')}`, 'btn'));
  }
  return box;
}
// Sellers with their beats, shown until a beat, search or location is chosen.
const isOld = (s) => s.kind === 'existing';
const highs = (list) => list.filter((s) => s.kind === 'high').length;
const noun = () => side === 'old' ? 'existing store' : 'new shop';
function overview(box, list) {
  const only = $('seller').value, groups = new Map();
  for (const s of list) groups.set(s.seller, [...(groups.get(s.seller) || []), s]);
  for (const name of [...groups.keys()].sort((a, b) => (a === NONE) - (b === NONE) || natural(a, b))) {
    const own = groups.get(name), beats = [...new Set(own.map((s) => s.beat))].sort(natural), hot = highs(own);
    const d = el('details', 'seller'), h = el('summary');
    d.open = !!only;
    h.append(el('b', '', name), el('span', 'sub', [count(beats.length, 'beat'), count(own.length, noun()), hot ? hot.toLocaleString('en-IN') + ' High priority' : ''].filter(Boolean).join(', ')));
    d.append(h);
    for (const beat of beats) {
      const here = own.filter((s) => s.beat === beat), hi = highs(here), b = el('button', 'beat'), n = el('span', '', here.length + (hi ? ' new, ' : ''));
      b.type = 'button';
      if (hi) n.append(el('span', 'hi', hi + ' High'));
      b.append(el('b', '', beat), n);
      b.onclick = () => { $('seller').value = name; beatOptions(); $('beat').value = beat; limit = PAGE; render(true); scrollTo({top: 0}); };
      d.append(b);
    }
    box.append(d);
  }
}
// Everything that matches the filters, on both sides of the slide.
function matches() {
  const q = $('q').value.trim().toLowerCase(), max = +$('km').value;
  let list = stores.filter((s) => (!$('seller').value || s.seller === $('seller').value)
    && (!$('beat').value || s.beat === $('beat').value)
    && (!highOnly || s.kind !== 'new') && (!q || s.find.includes(q)));
  if (!me) return list.sort((a, b) => natural(a.seller, b.seller) || natural(a.beat, b.beat) || (a.visit_day || 0) - (b.visit_day || 0) || (a.stop || 0) - (b.stop || 0) || natural(a.name, b.name));
  list = list.filter((s) => s.at);
  for (const s of list) s.km = km(me.at, s.at);
  list.sort((a, b) => a.km - b.km);
  matches.byDistance = list;
  return list.filter((s) => s.km <= max);
}
function render(moveMap) {
  const all = matches(), old = all.filter(isOld), fresh = all.filter((s) => !isOld(s)), box = $('list');
  let list = side === 'old' ? old : fresh;
  // Nothing in range: show the closest ones anyway, so Near me always gives an answer.
  const wider = me && !list.length ? matches.byDistance.filter((s) => isOld(s) === (side === 'old')).slice(0, 20) : [];
  if (wider.length) list = wider;
  const chosen = me || $('beat').value || highOnly || $('q').value.trim();
  $('slide').classList.toggle('old', side === 'old');
  for (const [id, on, n] of [['showNew', side === 'new', fresh], ['showOld', side === 'old', old]]) {
    $(id).setAttribute('aria-pressed', on);
    $(id).querySelector('span').textContent = n.length.toLocaleString('en-IN');
  }
  $('gps').setAttribute('aria-pressed', !!me && !me.store);
  $('home').setAttribute('aria-pressed', !me && !highOnly);
  $('high').setAttribute('aria-pressed', highOnly);
  box.replaceChildren();
  drawMap(list, chosen);
  if (moveMap) fit(list);
  $('more').hidden = !chosen || list.length <= limit;
  $('count').textContent = (wider.length ? 'Nearest ' : '') + count(list.length, highOnly && side === 'new' ? 'High priority shop' : noun()) + ($('beat').value ? ` on ${$('beat').value}` : '');
  if (!chosen && list.length) { overview(box, list); return; }
  if (!list.length) {
    box.append(el('p', 'sub', `No ${noun()}s here. ${(side === 'old' ? fresh : old).length ? 'Slide to ' + (side === 'old' ? 'New' : 'Existing') + ' to see the others.' : 'Change the filters.'}`));
    return;
  }
  if (wider.length) box.append(el('p', 'sub', `Nothing within ${far(+$('km').value).replace('.0', '')} of ${me.store ? me.store.name : 'you'}, so these are the closest. The first is ${far(list[0].km)} away.${list[0].km > 50 ? ' Nearby search covers Delhi NCR only, because stores elsewhere have no map location yet.' : ''}`));
  if (me) {
    const near = list.slice(0, 10), r = el('div', 'routes');
    if (near.length > 1) { r.append(link(route(near), `Route through the nearest ${near.length}`, 'btn')); box.append(r); }
  }
  let last = '';
  const plain = side === 'old' && $('beat').value; // one beat, no visit days: the count above says it all
  for (const s of list.slice(0, limit)) {
    if (!me && !plain) {
      const key = [s.seller, s.beat, s.kind === 'existing' ? 'existing' : s.visit_day].join('|');
      if (key !== last) {
        last = key;
        const same = list.filter((x) => x.seller === s.seller && x.beat === s.beat && (x.kind === 'existing') === (s.kind === 'existing') && x.visit_day === s.visit_day);
        const g = el('div', 'group');
        g.append(el('h3', '', `${s.beat}: ${s.kind === 'existing' ? 'existing stores' : s.visit_day ? 'new shops, day ' + s.visit_day : 'new shops'} (${same.length})`), el('p', 'sub', s.seller));
        if (s.visit_day) g.append(routes(same));
        box.append(g);
      }
    }
    box.append(card(s));
  }
}

// ---------- GPS ----------
function say(text, bad) { $('msg').textContent = text; $('msg').classList.toggle('bad', !!bad); }
const HELP = {
  1: () => /iPhone|iPad/.test(navigator.userAgent)
    ? 'Location is blocked. On iPhone, open Settings, Privacy & Security, Location Services, turn it on, then choose Safari (or Chrome) and allow While Using. Come back and tap Near me again.'
    : 'Location is blocked. Tap the icon beside the web address, open Permissions, allow Location, then tap Near me again.',
  2: () => 'Your phone could not find its location. Turn on Location in your phone settings, then tap Near me again.',
  3: () => 'Finding your location took too long. Move near a window or outside, then tap Near me again.',
};
const position = (o) => new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, o));
async function locate() {
  scrollTo({top: 0});
  if (!window.isSecureContext || !navigator.geolocation) return say('Location does not work in this window. Open the link in Chrome or Safari.', true);
  $('gps').disabled = true;
  say('Finding your location. If your phone asks, tap Allow.');
  try {
    let p;
    try { p = await position({enableHighAccuracy: true, timeout: 12000, maximumAge: 30000}); }
    catch (e) { // indoors, GPS often fails where Wi-Fi and mobile masts still work
      if (e.code === 1) throw e;
      say('Still looking for your location.');
      p = await position({enableHighAccuracy: false, timeout: 20000, maximumAge: 300000});
    }
    if (!me || me.store) reset(); // start clean, so an old seller or beat does not hide nearby shops
    me = {at: [p.coords.latitude, p.coords.longitude], accuracy: p.coords.accuracy};
    $('kmBox').hidden = false; limit = PAGE;
    say(me.accuracy > 1000 ? `Your location is only accurate to about ${far(me.accuracy / 1000)}. Turn on precise location for better results.` : `Nearest first. Your location is accurate to about ${far(me.accuracy / 1000)}.`);
    render(true);
  } catch (e) { say((HELP[e.code] || HELP[2])() + (/FBAN|FBAV|Instagram|WhatsApp|; wv\)/.test(navigator.userAgent) ? ' If that does not help, open the link in Chrome or Safari instead of inside another app.' : ''), true); }
  $('gps').disabled = false;
}

// ---------- views ----------
function reset() {
  me = null; limit = PAGE; highOnly = false;
  for (const id of ['seller', 'beat', 'q']) $(id).value = '';
  $('kmBox').hidden = true;
  beatOptions(); say('');
}
function around(store) {
  reset();
  me = {at: store.at, store};
  side = 'new'; $('kmBox').hidden = false;
  say(`New shops near ${store.name} (${store.beat}), nearest first.`);
  render(true); scrollTo({top: 0});
}

// ---------- start ----------
function options(id, all, names) { const s = $(id), v = s.value; s.replaceChildren(new Option(all, ''), ...names.map((n) => new Option(n))); if (names.includes(v)) s.value = v; }
function beatOptions() {
  const seller = $('seller').value;
  options('beat', 'All beats', [...new Set(stores.filter((s) => !seller || s.seller === seller).map((s) => s.beat))].sort(natural));
}
$('gps').onclick = locate;
$('home').onclick = () => { reset(); render(true); scrollTo({top: 0}); };
$('high').onclick = () => { reset(); side = 'new'; highOnly = true; render(true); scrollTo({top: 0}); };
function slideTo(to) {
  if (to === side) return;
  side = to; limit = PAGE;
  if (to === 'old') highOnly = false;
  render(true);
}
$('showNew').onclick = () => slideTo('new');
$('showOld').onclick = () => slideTo('old');
// Swipe the list left for Existing, right for New.
let from = null;
$('results').addEventListener('touchstart', (e) => { from = e.touches.length === 1 ? e.touches[0] : null; }, {passive: true});
$('results').addEventListener('touchend', (e) => {
  if (!from) return;
  const x = e.changedTouches[0].clientX - from.clientX, y = e.changedTouches[0].clientY - from.clientY;
  if (Math.abs(x) > 70 && Math.abs(x) > 2.5 * Math.abs(y)) slideTo(x < 0 ? 'old' : 'new');
}, {passive: true});
$('flip').onclick = () => {
  const on = document.body.classList.toggle('showmap');
  $('flip').setAttribute('aria-pressed', on);
  $('flip').lastChild.textContent = on ? 'List' : 'Map';
  if (on) { scrollTo({top: 0}); render(true); }
};
$('seller').onchange = () => { beatOptions(); limit = PAGE; render(true); };
for (const id of ['beat', 'km']) $(id).onchange = () => { limit = PAGE; render(true); };
let wait;
$('q').oninput = () => { clearTimeout(wait); wait = setTimeout(() => { limit = PAGE; render(true); }, 250); };
$('filters').onsubmit = (e) => e.preventDefault();
$('more').onclick = () => { limit += PAGE; render(false); };

lists().then((d) => {
  const a = toStores(d.existing, 'existing'), b = toStores(d.fresh, 'new');
  stores = [...a, ...b];
  options('seller', 'All sellers', [...new Set(stores.map((s) => s.seller))].sort(natural));
  // The existing store on the same beat that each new shop is closest to.
  const byBeat = {};
  for (const s of a) if (s.at) (byBeat[s.beat] ??= []).push(s);
  for (const s of b) for (const e of (s.beat !== 'No beat' && byBeat[s.beat]) || []) {
    const d = km(s.at, e.at);
    if (!s.near || d < s.near.km) s.near = {km: d, name: e.name};
  }
  beatOptions(); render(true);
}).catch((e) => { console.error(e); $('count').textContent = 'The store data could not load. Check your internet and reload the page.'; });
