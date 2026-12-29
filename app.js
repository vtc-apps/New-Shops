// New Shops: existing and new stores by beat, plus a GPS search. No build step.
const $ = (id) => document.getElementById(id);
const PAGE = 60;
const NONE = 'No seller yet';
const COLOR = {new: '#0b7a55', high: '#c2410c', existing: '#2f5fa8'};
let stores = [], limit = PAGE;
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
  for (const e of [$('views'), $('filters'), document.querySelector('main')]) e.hidden = !on;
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
  const pts = list.filter((s) => s.at).map((s) => s.at);
  if (me) pts.push(me.at);
  map.invalidateSize({animate: false});
  if (pts.length) map.fitBounds(pts, {padding: [30, 30], maxZoom: 16, animate: false});
}

// ---------- list ----------
function card(s) {
  const a = el('article'), d = el('div'), title = el('b', '', s.name);
  title.append(el('span', 'tag ' + s.kind, {new: 'New', high: 'New, High priority', existing: 'Existing'}[s.kind]));
  d.append(title);
  d.append(el('p', '', s.address || 'Address not on file'));
  d.append(el('p', '', [me && s.at ? far(s.km) + (me.store ? ' from ' + me.store.name : ' away') : '', s.seller, s.beat, s.visit_day ? `Day ${s.visit_day}, stop ${s.stop}` : ''].filter(Boolean).join(' · ')));
  d.append(el('p', '', s.kind === 'existing' ? [s.channel, 'Outlet ID ' + s.id].filter(Boolean).join(' · ') : `${s.type} · Good for ${s.good_for}`));
  if (s.near && !me) d.append(el('p', '', `${far(s.near.km)} from ${s.near.name}`));
  if (s.check_first) d.append(el('p', 'warn', s.check_first + '.'));
  const acts = el('div', 'acts');
  acts.append(link(navigate(s), s.at ? 'Navigate' : 'Search map', 'btn go'));
  if (s.kind === 'existing' && s.at) {
    const b = el('button', '', 'New shops nearby');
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
const tally = (list) => ({
  old: list.filter((s) => s.kind === 'existing').length,
  fresh: list.filter((s) => s.kind !== 'existing').length,
  high: list.filter((s) => s.kind === 'high').length,
});
function overview(box) {
  const only = $('seller').value, active = new Set(stores.filter((s) => s.kind !== 'existing').map((s) => s.seller));
  const rank = (n) => n === NONE ? 1 : active.has(n) ? 0 : 2; // sellers with new shops come first
  for (const name of [...new Set(stores.map((s) => s.seller))].sort((a, b) => rank(a) - rank(b) || natural(a, b))) {
    if (only && name !== only) continue;
    const mineOnly = stores.filter((s) => s.seller === name), t = tally(mineOnly);
    const beats = [...new Set(mineOnly.map((s) => s.beat))].sort(natural);
    const d = el('details', 'seller'), h = el('summary');
    d.open = !!only;
    h.append(el('b', '', name), el('span', 'sub', `${count(beats.length, 'beat')}, ${count(t.old, 'existing store')}, ${count(t.fresh, 'new shop')}, ${t.high.toLocaleString('en-IN')} High priority`));
    d.append(h);
    for (const beat of beats) {
      const c = tally(mineOnly.filter((s) => s.beat === beat)), b = el('button', 'beat');
      b.type = 'button';
      b.append(el('b', '', beat), el('span', 'hi', c.high ? c.high + ' High' : ''), el('span', 'sub', `${c.old} existing, ${c.fresh} new`));
      b.onclick = () => { $('seller').value = name; beatOptions(); $('beat').value = beat; limit = PAGE; render(true); $('count').scrollIntoView({block: 'start'}); };
      d.append(b);
    }
    box.append(d);
  }
}
function current() {
  const show = $('show').value, q = $('q').value.trim().toLowerCase(), max = +$('km').value;
  let list = stores.filter((s) => (!$('seller').value || s.seller === $('seller').value)
    && (!$('beat').value || s.beat === $('beat').value)
    && (!show || s.kind === show || (show === 'new' && s.kind === 'high')) && (!q || s.find.includes(q)));
  if (!me) {
    const day = (s) => s.kind === 'existing' ? -1 : +s.visit_day || 0;
    return list.sort((a, b) => natural(a.seller, b.seller) || natural(a.beat, b.beat) || day(a) - day(b) || (a.stop || 0) - (b.stop || 0) || natural(a.name, b.name));
  }
  list = list.filter((s) => s.at);
  for (const s of list) s.km = km(me.at, s.at);
  list.sort((a, b) => a.km - b.km);
  current.nearest = list[0];
  return list.filter((s) => s.km <= max);
}
function render(moveMap) {
  const list = current(), box = $('list');
  const chosen = me || $('beat').value || $('show').value || $('q').value.trim();
  const fresh = list.filter((s) => s.kind !== 'existing').length;
  box.replaceChildren();
  drawMap(list, chosen);
  if (moveMap) fit(list);
  document.querySelector('main').classList.toggle('home', !chosen);
  $('home').setAttribute('aria-pressed', !chosen);
  $('high').setAttribute('aria-pressed', !me && $('show').value === 'high');
  $('more').hidden = !chosen || list.length <= limit;
  $('count').textContent = `${count(fresh, 'new shop')}, ${count(list.length - fresh, 'existing store')}`;
  if (!chosen) { overview(box); return; }
  if (!list.length) {
    const n = me && current.nearest;
    box.append(el('p', 'sub', n ? `Nothing within ${$('km').value} km. The nearest match is ${n.name}, ${far(n.km)} away.${n.km <= 10 ? ' Choose a longer distance.' : ''}` : 'No shops match. Change the filters.'));
    return;
  }
  if (me) {
    const near = list.slice(0, 10), r = el('div', 'routes');
    if (near.length > 1) { r.append(link(route(near), `Route through the nearest ${near.length}`, 'btn')); box.append(r); }
  }
  let last = '';
  for (const s of list.slice(0, limit)) {
    if (!me) {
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
function locate() {
  if (!window.isSecureContext || !navigator.geolocation) return say('Location works only when this page is opened from an https link.', true);
  $('gps').disabled = true;
  say('Finding your location');
  navigator.geolocation.getCurrentPosition((p) => {
    if (me?.store) reset();
    me = {at: [p.coords.latitude, p.coords.longitude], accuracy: p.coords.accuracy};
    $('gps').disabled = false; $('gps').textContent = 'Update my location'; $('kmBox').hidden = false;
    say(`Showing the nearest shops first. Your location is accurate to about ${far(me.accuracy / 1000)}.`);
    limit = PAGE; render(true);
  }, (e) => {
    $('gps').disabled = false;
    say({1: 'Location is blocked. Allow location for this site in your browser settings, then try again.',
      2: 'Your phone could not find its location. Turn on GPS and try again.',
      3: 'Finding your location took too long. Move to an open area and try again.'}[e.code], true);
  }, {enableHighAccuracy: true, timeout: 20000, maximumAge: 15000});
}

// ---------- views ----------
function reset() {
  me = null; limit = PAGE;
  for (const id of ['seller', 'beat', 'show', 'q']) $(id).value = '';
  $('kmBox').hidden = true; $('gps').textContent = 'Find shops near me';
  beatOptions(); say('');
}
function around(store) {
  reset();
  me = {at: store.at, store};
  $('show').value = 'new'; $('kmBox').hidden = false;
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
$('home').onclick = () => { reset(); render(true); };
$('high').onclick = () => { reset(); $('show').value = 'high'; render(true); };
$('seller').onchange = () => { beatOptions(); limit = PAGE; render(true); };
for (const id of ['beat', 'show', 'km']) $(id).onchange = () => { limit = PAGE; render(true); };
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
