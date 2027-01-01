// Minimal stand-in for the design canvas runtime: renders the .dc.html screens
// (x-dc templates + DCLogic classes) as a single-page app on a phone.
'use strict';

const SCREENS = ['Home', 'Main', 'Quran', 'Tasbih', 'Dua', 'Settings'];
const PARTS = ['Nav', 'Scene'];
const defs = {};          // name -> { root, Component }
// a corrupted or unreadable entry is dropped instead of breaking every launch
function store(k, v) {
  try {
    if (v !== undefined) return localStorage.setItem('dc:' + k, JSON.stringify(v));
    const val = JSON.parse(localStorage.getItem('dc:' + k) || 'null');
    return val && typeof val === 'object' ? val : null;
  } catch (e) {
    try { localStorage.removeItem('dc:' + k); } catch (e2) {}
    return null;
  }
}
const setting = (k, dflt) => { const st = (store('Settings') || {}).state || {}; return st[k] === undefined ? dflt : st[k]; };
const today = () => new Date().toDateString();

// ---------- prayer times from the phone's location (Umm al-Qura method) ----------
// used until the location is known
const FALLBACK = { fajr: '05:11', shuruq: '06:41', dhuhr: '11:53', asr: '14:40', maghrib: '17:00', isha: '18:22' };
const ORDER = ['fajr', 'shuruq', 'dhuhr', 'asr', 'maghrib', 'isha'];
const rad = (d) => d * Math.PI / 180, deg = (r) => r * 180 / Math.PI;
const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
function sunAt(jd) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360), q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * Math.sin(rad(g)) + 0.020 * Math.sin(rad(2 * g)), 360);
  const e = 23.439 - 0.00000036 * D;
  const RA = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15, 24);
  return { decl: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L)))), eqt: q / 15 - RA };
}
function calcTimes(date, lat, lng) {
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
  const Y = m <= 2 ? y - 1 : y, M = m <= 2 ? m + 12 : m, A = Math.floor(Y / 100), B = 2 - A + Math.floor(A / 4);
  const jd = Math.floor(365.25 * (Y + 4716)) + Math.floor(30.6001 * (M + 1)) + d + B - 1524.5 - lng / (15 * 24);
  const noon = (t) => fix(12 - sunAt(jd + t).eqt, 24);
  const angleTime = (angle, t, before) => {
    const { decl } = sunAt(jd + t);
    const T = deg(Math.acos((-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(lat))) / (Math.cos(rad(decl)) * Math.cos(rad(lat))))) / 15;
    return noon(t) + (before ? -T : T);
  };
  const asrTime = (t) => { const { decl } = sunAt(jd + t); return angleTime(-deg(Math.atan(1 / (1 + Math.tan(rad(Math.abs(lat - decl)))))), t); };
  // two passes: the second uses the first pass's times for the sun's position
  let h = { fajr: 5, shuruq: 6, dhuhr: 12, asr: 13, maghrib: 18 };
  for (let pass = 0; pass < 2; pass++) {
    const t = (k) => h[k] / 24;
    h = { fajr: angleTime(18.5, t('fajr'), true), shuruq: angleTime(0.833, t('shuruq'), true), dhuhr: noon(t('dhuhr')), asr: asrTime(t('asr')), maghrib: angleTime(0.833, t('maghrib')) };
  }
  let ramadan = false;
  try { ramadan = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric' }).format(date) === '9'; } catch (e) {}
  const tz = -date.getTimezoneOffset() / 60, out = {};
  ORDER.slice(0, 5).forEach((k) => { out[k] = h[k] + tz - lng / 15; });
  out.isha = out.maghrib + (ramadan ? 2 : 1.5);          // Umm al-Qura: Isha 90 min after Maghrib, 120 in Ramadan
  ORDER.forEach((k) => { if (!isFinite(out[k])) { out[k] = null; return; } const mins = Math.round(fix(out[k], 24) * 60) % 1440; out[k] = pad(Math.floor(mins / 60)) + ':' + pad(mins % 60); });
  return out;
}
let timesCache = null;
function todayTimes() {
  const loc = store('loc'), key = today() + (loc ? loc.lat + ',' + loc.lng : '');
  if (timesCache && timesCache.key === key) return timesCache.t;
  let t = Object.assign({}, FALLBACK);
  if (loc) { try { const c = calcTimes(new Date(), loc.lat, loc.lng); ORDER.forEach((k) => { if (c[k]) t[k] = c[k]; }); } catch (e) { console.error(e); } }
  timesCache = { key, t };
  return t;
}
// Night parts (Maghrib to Fajr, as Ibn Baz and Dar al-Ifta count it): midnight = Maghrib + 1/2, last third = Maghrib + 2/3.
// Before Fajr the night is yesterday's Maghrib to today's Fajr; after it, today's Maghrib to tomorrow's Fajr.
function timesOn(date) {
  const loc = store('loc');
  if (loc) { try { const c = calcTimes(date, loc.lat, loc.lng); if (c.fajr && c.maghrib) return c; } catch (e) {} }
  return FALLBACK;
}
function nightTimes() {
  const now = new Date(), day = (off) => { const d = new Date(now); d.setDate(d.getDate() + off); d.setHours(12, 0, 0, 0); return d; };
  const at = (d, hm) => { const [h, m] = hm.split(':').map(Number); const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
  const fajrToday = at(day(0), todayTimes().fajr);
  const [a, b] = now < fajrToday ? [day(-1), day(0)] : [day(0), day(1)];
  const start = at(a, timesOn(a).maghrib).getTime(), end = at(b, timesOn(b).fajr).getTime(), len = end - start;
  return { start, end, mid: start + len / 2, third: start + len * 2 / 3 };
}
// On a phone in the browser the install sheet comes first: the location is asked in the
// installed app, or once the sheet is closed with "not now".
let FIRST_PHONE_VISIT = (() => {
  const ua = navigator.userAgent;
  const phone = /iPhone|iPad|iPod|Android/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = !!window.DhikrApp || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  let later = false; try { later = !!sessionStorage.getItem('dc:installLater'); } catch (e) {}
  return phone && !installed && !later;
})();
window.dcInstallClosed = () => { if (FIRST_PHONE_VISIT) { FIRST_PHONE_VISIT = false; locate(); } };
// ask for the location once per launch; the last known place is kept for offline use
function locate() {
  if (!navigator.geolocation || FIRST_PHONE_VISIT) return;
  navigator.geolocation.getCurrentPosition((p) => {
    const lat = Math.round(p.coords.latitude * 100) / 100, lng = Math.round(p.coords.longitude * 100) / 100, old = store('loc');
    if (old && old.lat === lat && old.lng === lng) return;
    store('loc', { lat, lng }); timesCache = null; lastMorning = isMorningNow(); if (screens.Main) HOOKS.Main.init(screens.Main); render();
  }, () => {}, { timeout: 20000, maximumAge: 6 * 3600 * 1000 });
}
const NAMES_AR = { fajr: 'الفجر', shuruq: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const at = (t, addDay) => { const [h, m] = t.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); if (addDay) d.setDate(d.getDate() + 1); return d; };
function prayerNow() {
  const now = new Date();
  let cur = 'isha';
  const T = todayTimes(), PRAYERS = ORDER.map((k) => [k, T[k]]);
  for (const [k, t] of PRAYERS) if (at(t) <= now) cur = k;
  const i = PRAYERS.findIndex((p) => at(p[1]) > now);
  const next = i === -1 ? { k: 'fajr', d: at(PRAYERS[0][1], true) } : { k: PRAYERS[i][0], d: at(PRAYERS[i][1]) };
  return { cur, next };
}
const isMorningNow = () => ['fajr', 'shuruq', 'dhuhr'].includes(prayerNow().cur);
const pad = (n) => String(n).padStart(2, '0');

// ---------- per-screen hooks ----------
const DAILY = { Main: ['i', 'count', 'done'], Home: ['done'], Tasbih: ['counts'] };
const TRANSIENT = ['hold', 'pick', 'menu', 'confirmDel', 'editing', 'nav', 'scene', 'view', 'q', 'adding', 'draft', 'upto', 'vis', 'open', 't', 'undo', 'confirmReset', 'resetDone', 'moving', 'visA', 'mapOpen', 'prog', 'goalFor', 'goalDays', 'find', 'ordering', 'drag', 'form', 'undoText', 'failed'];
const HOOKS = {
  Home: {
    props: () => ({ clock: setting('h24', false) ? '24' : '12', friday: new Date().getDay() === 5, times: todayTimes(), night: nightTimes(),
      ui: Math.max(1, Math.min(1.2, (Number(setting('ui', 100)) || 100) / 100)), text: fontScale }),
  },
  Dua: { init: (inst) => { Object.assign(inst.state, { open: null, q: '', find: false, ordering: false, drag: null, form: null, undo: null }); } },   // the tab always opens on the grid, search cleared
  Main: {
    init: (inst) => { const m = isMorningNow(); if (inst.state.morning !== m) Object.assign(inst.state, { morning: m, i: 0, count: 0, done: false }); }
  }
};

// ---------- DCLogic ----------
let renderQueued = false;
function queueRender() { if (!renderQueued) { renderQueued = true; queueMicrotask(() => { renderQueued = false; render(); }); } }
class DCLogic {
  constructor(props) { this.props = props || {}; this.state = {}; }
  // vibration respects the "vibrate when counting" setting
  vibrate(p) { if (setting('on', {}).vib !== false && navigator.vibrate) navigator.vibrate(p); }
  setState(patch) {
    Object.assign(this.state, typeof patch === 'function' ? patch(this.state) : patch);
    if (this.__save) this.__save();
    queueRender();
  }
}

function instantiate(name, props, persist) {
  const inst = new defs[name].Component(props);
  if (persist) {
    const saved = store(name);
    if (saved && saved.state && typeof saved.state === 'object') {
      const st = Object.assign({}, saved.state);
      TRANSIENT.forEach((k) => delete st[k]);
      if (saved.date !== today()) (DAILY[name] || []).forEach((k) => delete st[k]);
      Object.assign(inst.state, st);
    }
    inst.__save = () => store(name, { date: today(), state: inst.state });
  }
  HOOKS[name]?.init?.(inst);
  inst.__kids = [];
  return inst;
}

// ---------- template rendering ----------
const ONE = /^\s*\{\{([^}]+)\}\}\s*$/;
const HTML_NS = 'http://www.w3.org/1999/xhtml';
let fontScale = 1;
// ---------- main color (Settings › اللون الرئيسي) ----------
// The app's warm gold family is rewritten to the chosen color. Each shade keeps its place
// relative to the gold (#C08E58): same hue offset, scaled saturation, and lightness that
// follows the chosen darkness for the bright shades while the near-black shades stay dark.
// Prayer-scene skies and Quran pin colors are not in the list, so they keep their own colors.
const BASE = { h: 31, s: 0.45, l: 0.55 };
const THEMED = ['C08E58', 'A8743F', '3D2612', '24170B', '8E6334', '0B0704', 'F0A55A', '6B4A2A', '1A1008', '140C05', 'E9B27A', '5A3A1C', 'B98A57', '0F0904', '070604', 'F2E6D8', 'FFE8CC'];
const toHsl = (hex) => {
  const n = parseInt(hex, 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
};
const toHex = (h, s, l) => {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return '#' + [0, 8, 4].map((n) => f(n).toString(16).padStart(2, '0')).join('').toUpperCase();
};
const clamp01 = (x) => Math.max(0, Math.min(1, x));
function shade(hex, t) {
  const p = toHsl(hex), h = (t.h + p.h - BASE.h + 360) % 360, s = clamp01(BASE.s ? p.s * t.s / BASE.s : t.s);
  let l;
  if (p.l <= BASE.l) { const w = p.l / BASE.l; l = p.l * (1 - w) + p.l * (t.l / BASE.l) * w; }
  else l = t.l + (p.l - BASE.l) * (1 - t.l) / (1 - BASE.l);
  return toHex(h, s, clamp01(l));
}
// light mode (Settings › المظهر): the same names, drawn as warm paper with brown ink
const LIGHT = {
  '000000': 'F6F1E8', '070604': 'EFE7DA', '070402': 'EFE7DA', '0B0704': 'F0E8DB', '0B0907': 'EFE8DD', '0F0904': 'ECE2D2',
  '140C05': 'E9DDCB', '1A1008': 'E3D6C3', '1A150D': 'E3D6C3', '24170B': 'DCCCB5', '3D2612': 'CDB698', '5A3A1C': 'B89B78',
  '6B4A2A': 'A88A68', '8E6334': '9A7A58', 'A8743F': '85623C', 'B98A57': '7E5630', 'C08E58': '7A5226', 'E9B27A': '6A4218',
  'F0A55A': '8A5A22', 'F2E6D8': '2B1E12', 'FFE8CC': '3A2818', '000': 'F6F1E8'
};
// light mode: the paper shades keep their lightness and only follow the hue and saturation;
// the ink shades (text, icons, buttons) also follow the darkness slider, kept readable on paper
function tint(hex, t) {
  const p = toHsl(hex), h = (t.h + p.h - BASE.h + 360) % 360, s = clamp01(BASE.s ? p.s * t.s / BASE.s : t.s);
  const l = p.l < 0.6 ? Math.max(0.05, Math.min(0.62, p.l + (t.l - BASE.l) * 0.5)) : p.l;
  return toHex(h, s, l);
}
const isPlain = (t) => !t || (Math.abs(t.h - BASE.h) < 0.5 && Math.abs(t.s - BASE.s) < 0.005 && Math.abs(t.l - BASE.l) < 0.005);
let themeMap = null, themeKey = '';
const RGBA_GOLD = /rgba\(\s*192\s*,\s*142\s*,\s*88\s*,/g;
function setTheme(t, light) {
  const key = (t ? [t.h, t.s, t.l].join() : '') + (light ? ':light' : '');
  if (key === themeKey) return false;
  themeKey = key;
  const plain = isPlain(t);
  if (plain && !light) { themeMap = null; }
  else if (light) {
    themeMap = {};
    Object.keys(LIGHT).forEach((c) => { themeMap[c] = plain ? '#' + LIGHT[c] : tint(LIGHT[c].length === 3 ? 'F6F1E8' : LIGHT[c], t); });
  } else {
    themeMap = {};
    THEMED.forEach((c) => { themeMap[c] = shade(c, t); });
  }
  if (themeMap) { const n = parseInt(themeMap.C08E58.slice(1), 16); themeMap.rgba = 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ','; }
  const page = light ? themeMap['000000'] : '#000000';
  window.dcPage = page;
  document.documentElement.style.background = document.body.style.background = page;
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = page;
  // CSS rules from the screens' <helmet> (link hover, placeholders) follow the theme too
  document.querySelectorAll('style[data-dc-css]').forEach((st) => { st.textContent = recolor(st.dataset.dcCss); });
  return true;
}
// ---------- app icon (follows the main color and the light/dark background) ----------
// The icon is drawn here in the exact color: icon-shape.png is the moon in 16 steps from background
// to shape, and only its color table is rewritten. sw.js puts the result into manifest.json as a
// data: URL, because phones fetch manifest icons past the service worker. Keep it small: Android
// stores the address inside the installed app, where a text holds at most 32767 characters.
// The gold dark theme keeps icon-192/512.png. 'auto' counts as dark: a flip twice a day would keep
// asking Android for a new icon. An installed icon changes only when the phone allows it: Android
// updates it in the background, iPhone reads it once, when the app is added.
const ICON_CACHE = 'dhikr-icon';
function iconColors() {
  const t = setting('theme', null), light = setting('light', false) === true;
  if (isPlain(t) && !light) return null;
  if (light) return [isPlain(t) ? '#' + LIGHT.C08E58 : tint(LIGHT.C08E58, t), '#FFFFFF'];
  return [shade('C08E58', Object.assign({}, t, { l: Math.max(0.3, t.l) })), '#000000'];   // the darkest colors would vanish on black
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function crc32(bytes) {
  let c = -1;
  for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0); }
  return (c ^ -1) >>> 0;
}
async function drawIcon(fg, bg) {
  const res = await fetch('icon-shape.png');
  if (!res.ok) throw new Error('icon-shape.png: ' + res.status);
  const png = new Uint8Array(await res.arrayBuffer()), view = new DataView(png.buffer), F = rgb(fg), B = rgb(bg);
  let at = 8;                                             // walk the PNG chunks to the color table
  while (String.fromCharCode(...png.subarray(at + 4, at + 8)) !== 'PLTE') at += 12 + view.getUint32(at);
  const len = view.getUint32(at), steps = len / 3 - 1;
  for (let i = 0; i < len; i++) { const j = i % 3, k = (i - j) / 3 / steps; png[at + 8 + i] = Math.round(B[j] + (F[j] - B[j]) * k); }
  view.setUint32(at + 8 + len, crc32(png.subarray(at + 4, at + 8 + len)));
  return 'data:image/png;base64,' + btoa(String.fromCharCode(...png));
}
let iconKey = null, iconTimer = 0;
function queueIcon() {
  const colors = iconColors(), key = (colors ? colors.join() : '') + (window.DhikrApp ? window.dcPage : '');   // the Android app also paints its bars like the page
  if (key === iconKey) return;
  iconKey = key;
  clearTimeout(iconTimer);
  iconTimer = setTimeout(() => setIcon(colors, key).catch((e) => console.error(e)), 600);   // once the slider rests
}
async function setIcon(colors, key) {
  // the Android app (android/) switches its own icon
  if (window.DhikrApp) { const [moon, back] = colors || ['#C08E58', '#000000']; window.DhikrApp.look(moon, back, window.dcPage || '#000000'); return; }
  const src = colors ? await drawIcon(colors[0], colors[1]) : '';
  if (key !== iconKey) return;                            // a newer color was picked meanwhile
  document.querySelectorAll('link[rel=icon], link[rel=apple-touch-icon], #dcInstall img').forEach((el) => {
    el[el.localName === 'img' ? 'src' : 'href'] = src || 'icon-192.png';
  });
  // iPhone copies only cookies from Safari into the added app, so the look travels in one
  document.cookie = 'dcLook=' + encodeURIComponent(JSON.stringify({ theme: setting('theme', null), light: setting('light', false) })) + ';path=' + location.pathname + ';max-age=31536000;SameSite=Lax';
  if (!window.caches) return;
  const cache = await caches.open(ICON_CACHE), had = await cache.match('icon.txt');
  await cache.delete('icons.json');                       // the too long icons of v48 and v49
  if ((had ? await had.text() : '') === src) return;      // nothing new since the last launch
  if (src) await cache.put('icon.txt', new Response(src)); else await cache.delete('icon.txt');
  const link = document.querySelector('link[rel=manifest]');
  if (link) link.replaceWith(link.cloneNode());           // the browser reads the manifest again
}
// first open of the app added on iPhone: start with the look picked in Safari
function lookFromSafari() {
  if (navigator.standalone !== true || store('Settings')) return;
  try {
    const look = JSON.parse(decodeURIComponent((document.cookie.match(/(?:^|; )dcLook=([^;]*)/) || [])[1] || 'null'));
    if (!look) return;
    const state = { light: look.light === 'auto' ? 'auto' : look.light === true };
    if (look.theme && ['h', 's', 'l'].every((k) => isFinite(look.theme[k]))) state.theme = look.theme;
    store('Settings', { date: today(), state });
  } catch (e) {}
}
const recolor = (str) => !themeMap ? str : str
  .replace(/#([0-9A-Fa-f]{6}|000)\b/g, (m, c) => themeMap[c.toUpperCase()] || m)
  .replace(RGBA_GOLD, () => themeMap.rgba);
function look(scope, expr) {
  expr = expr.trim();
  if (expr === 'true') return true; if (expr === 'false') return false; if (expr === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
  return expr.split('.').reduce((o, k) => (o == null ? undefined : o[k]), scope);
}
const interp = (scope, str) => str.replace(/\{\{([^}]+)\}\}/g, (_, e) => { const v = look(scope, e); return v == null ? '' : String(v); });
const evalAttr = (scope, str) => { const m = str.match(ONE); return m ? look(scope, m[1]) : interp(scope, str); };

function build(node, scope, ctx, out) {
  if (node.nodeType === 3) { out.push(document.createTextNode(interp(scope, node.data))); return; }
  if (node.nodeType !== 1) return;
  const tag = node.localName;
  if (tag === 'helmet' || tag === 'script') return;
  if (tag === 'sc-for') {
    const list = evalAttr(scope, node.getAttribute('list')) || [];
    const as = node.getAttribute('as');
    list.forEach((item) => { const s = Object.create(scope); s[as] = item; node.childNodes.forEach((c) => build(c, s, ctx, out)); });
    return;
  }
  if (tag === 'sc-if') {
    if (evalAttr(scope, node.getAttribute('value'))) node.childNodes.forEach((c) => build(c, scope, ctx, out));
    return;
  }
  if (tag === 'dc-import') {
    const name = node.getAttribute('name');
    if (!defs[name]) return;
    const props = {};
    for (const a of node.attributes) if (a.name !== 'name' && !a.name.startsWith('hint-')) props[a.name] = evalAttr(scope, a.value);
    if (name === 'Nav' && !node.hasAttribute('morning')) props.morning = isMorningNow();
    const idx = ctx.k++;
    let kid = ctx.inst.__kids[idx];
    if (!kid || kid.__name !== name) { kid = ctx.inst.__kids[idx] = instantiate(name, props, false); kid.__name = name; }
    kid.props = props;
    out.push(renderInstance(kid, name));
    return;
  }
  const el = document.createElementNS(node.namespaceURI, tag);
  el.__h = {};
  for (const a of node.attributes) {
    if (a.name.startsWith('on')) { const fn = evalAttr(scope, a.value); if (typeof fn === 'function') el.__h[a.name.slice(2)] = fn; continue; }
    if (a.name.startsWith('hint-')) continue;
    let v = evalAttr(scope, a.value);
    if (v === false || v == null) continue;
    if (themeMap && !ctx.raw && typeof v === 'string' && /#|rgba/.test(v)) v = recolor(v);
    if (a.name === 'style' && fontScale !== 1 && node.namespaceURI === HTML_NS) v = String(v).replace(/font-size:\s*([\d.]+)px/g, (_, n) => 'font-size: ' + (Math.round(n * fontScale * 10) / 10) + 'px');
    el.setAttribute(a.name, v === true ? '' : String(v));
  }
  if (tag === 'textarea') el.value = el.getAttribute('value') || '';
  const kids = [];
  node.childNodes.forEach((c) => build(c, scope, ctx, kids));
  kids.forEach((k) => el.appendChild(k));
  return out.push(el);
}

function renderInstance(inst, name) {
  let vals = inst.renderVals();
  if (HOOKS[name]?.vals) vals = HOOKS[name].vals(vals);
  const ctx = { inst, k: 0, raw: name === 'Scene' };   // the sky keeps its own colors
  const out = [];
  build(defs[name].root, Object.assign(Object.create(null), vals), ctx, out);
  return out[0];
}

// ---------- DOM morph (keeps transitions and focus) ----------
function listen(el, type) {
  el.__l = el.__l || {};
  if (!el.__l[type]) { el.__l[type] = true; el.addEventListener(type, (e) => el.__h && el.__h[type] && el.__h[type](e)); }
}
function wire(el) {
  if (el.nodeType !== 1) return;
  Object.keys(el.__h || {}).forEach((t) => listen(el, t));
  el.childNodes.forEach(wire);
}
function morph(old, nu) {
  if (old.nodeType !== nu.nodeType || old.nodeName !== nu.nodeName) { wire(nu); old.replaceWith(nu); return; }
  if (old.nodeType === 3) { if (old.data !== nu.data) old.data = nu.data; return; }
  for (const a of [...old.attributes]) if (!nu.hasAttribute(a.name)) old.removeAttribute(a.name);
  for (const a of nu.attributes) if (old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value);
  if ((old.localName === 'input' || old.localName === 'textarea') && old.value !== (nu.getAttribute('value') || '')) old.value = nu.getAttribute('value') || '';
  old.__h = nu.__h;
  Object.keys(nu.__h || {}).forEach((t) => listen(old, t));
  const oc = old.childNodes, nc = [...nu.childNodes];
  nc.forEach((c, i) => { if (oc[i]) morph(oc[i], c); else { wire(c); old.appendChild(c); } });
  while (oc.length > nc.length) old.removeChild(old.lastChild);
}

// ---------- app shell ----------
const app = document.getElementById('app');
let screens = {};
let current = 'Home';
let failed = false;

function showError() {
  failed = true;
  app.innerHTML = '<div dir="rtl" style="height:var(--h,844px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;color:#C08E58;font-family:Changa,system-ui,sans-serif;text-align:center;padding:0 32px">'
    + '<p style="margin:0;font-size:17px">تعذّر فتح التطبيق</p>'
    + '<button onclick="location.reload()" style="font:inherit;font-size:14px;background:none;border:1px solid #3D2612;border-radius:999px;color:#C08E58;padding:12px 22px;min-height:44px">إعادة المحاولة</button></div>';
}

function paint() {
  fontScale = (Number(setting('size', 100)) || 100) / 100;
  fit();
  setTheme(setting('theme', null), isLight());
  queueIcon();
  if (!screens[current]) screens[current] = Object.assign(instantiate(current, {}, true), { __name: current });
  const inst = screens[current];
  if (HOOKS[current]?.props) inst.props = HOOKS[current].props();
  const tree = renderInstance(inst, current);
  if (app.firstChild && !failed) morph(app.firstChild, tree); else { failed = false; app.textContent = ''; wire(tree); app.appendChild(tree); }
}

// if a screen can't render (usually bad saved data), forget its saved data and try once more
function render() {
  // a page change inside the same tab (Dua category, Quran surah list) slides like a tab switch
  const k = pageOf(current), turn = lastPage.name === current && lastPage.k !== k ? (k > lastPage.k ? 1 : -1) : 0;
  const g = turn ? ghost() : null;
  try { paint(); } catch (e) {
    console.error(e);
    try { localStorage.removeItem('dc:' + current); delete screens[current]; app.textContent = ''; paint(); } catch (e2) { console.error(e2); showError(); }
  }
  lastPage = { name: current, k: pageOf(current) };
  if (g) slide(turn, g);
}

// which bottom-bar tab is lit now (-1 when the bar shows none, like Settings)
function navIndex() {
  return [...app.querySelectorAll('nav a')].findIndex((a) => a.dataset.on === '1');
}

const REDUCED = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- page slides ----------
// A copy of the screen being left (without the bottom bar) slides out while the new one slides in
// beside it, like turning a page. The new screen is already there and usable from the first frame,
// and only transform moves, so the phone's GPU does the work and it stays at full frame rate.
// In the right-to-left bar a tab further left (or a deeper page) comes in from the left.
const SLIDE_MS = 340, SLIDE_EASE = 'cubic-bezier(0.22, 0.9, 0.24, 1)';
let slideGhost = null;
function dropGhost() { if (slideGhost) { slideGhost.remove(); slideGhost = null; app.classList.remove('sliding'); } }
function ghost() {
  dropGhost();
  const root = app.firstChild;
  if (!root || root.nodeType !== 1 || !root.animate || REDUCED()) return null;
  const g = root.cloneNode(true);
  [...g.children].forEach((el) => { if (el.querySelector('nav')) el.remove(); });
  // keep where lists were scrolled to
  const from = root.querySelectorAll('*'), to = g.querySelectorAll('*'), scrolled = [];
  if (from.length === to.length) from.forEach((el, i) => { if (el.scrollTop) scrolled.push([to[i], el.scrollTop]); });
  g.removeAttribute('id');
  g.setAttribute('aria-hidden', 'true');
  g.style.cssText += ';position:absolute;top:0;left:0;right:0;z-index:10;pointer-events:none';
  g.__scrolled = scrolled;
  return g;
}
// dir 1: forward (comes in from the left in this right-to-left app), -1: back
function slide(dir, g) {
  const root = app.firstChild;
  if (!g || !dir || !root || root.nodeType !== 1) return;
  const w = app.offsetWidth || 390;
  slideGhost = g;
  app.classList.add('sliding');
  app.appendChild(g);
  g.__scrolled.forEach(([el, top]) => { el.scrollTop = top; });
  const out = g.animate([{ transform: 'none' }, { transform: `translateX(${dir * w}px)` }], { duration: SLIDE_MS, easing: SLIDE_EASE });
  out.onfinish = out.oncancel = () => { if (slideGhost === g) dropGhost(); else g.remove(); };
  [...root.children].forEach((el) => {
    if (el.querySelector('nav')) return;
    el.animate([{ transform: `translateX(${-dir * w}px)` }, { transform: 'none' }], { duration: SLIDE_MS, easing: SLIDE_EASE });
  });
}
// which way a tab switch slides: by the order in the bar; Settings sits one step past Home
function slideDir(from, to, navFrom, navTo) {
  if (to === 'Settings') return 1;
  if (from === 'Settings') return to === 'Home' ? -1 : (navTo > 0 ? 1 : -1);
  if (navFrom < 0 || navTo < 0 || navFrom === navTo) return 1;
  return navTo > navFrom ? 1 : -1;
}
// pages inside a tab that also slide: a Dua category, the Quran surah list
const PAGE = { Dua: (s) => (s.open ? 1 : 0), Quran: (s) => (s.view === 'list' ? 1 : 0) };
let lastPage = { name: null, k: 0 };
const pageOf = (name) => { const inst = screens[name]; return inst && PAGE[name] ? PAGE[name](inst.state) : 0; };

// new tab: it opens at once, slides in, and the gold circle travels over from the old tab
function enter(navFrom, from, g) {
  const root = app.firstChild;
  if (!root || !root.animate || REDUCED()) return;
  const navTo = navIndex();
  slide(slideDir(from, current, navFrom, navTo), g);
  const pill = root.querySelector('[data-pill]');
  if (!pill || navFrom < 0 || navTo < 0 || navFrom === navTo) return;
  const dx = (navTo - navFrom) * pill.parentNode.offsetWidth / 5; // right-to-left bar: a higher tab sits further left
  const icon = app.querySelectorAll('nav a')[navTo].firstElementChild;
  const black = icon.style.color;
  icon.style.color = recolor('#C08E58'); // main color until the circle arrives, then black on it
  // the original motion: shrink to a dot, drop below the labels, slide across, rise, grow back
  const x = `translateX(${dx}px)`, dot = 'translateY(42px) scale(0.22)';
  const run = pill.animate([
    { transform: `${x}`, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' },
    { transform: `${x} ${dot}`, offset: 0.28, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
    { transform: `translateX(0px) ${dot}`, offset: 0.68, easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)' },
    { transform: 'translateX(0px)' }
  ], { duration: 560 });
  run.onfinish = run.oncancel = () => { icon.style.color = black; };
}

function go(name, fromHistory) {
  if (!defs[name]) name = 'Home';
  if (!defs[name]) return showError();
  const from = current;
  const navFrom = navIndex();
  const g = from !== name ? ghost() : null;
  current = name;
  if (screens[name]) { screens[name].__kids = []; HOOKS[name]?.init?.(screens[name]); }
  app.textContent = '';
  render();
  if (from !== name) enter(navFrom, from, g);
  if (fromHistory) return;
  // Android back button: other tabs sit one step above Home, so back returns to Home
  if (name === 'Home') { if (history.state && history.state.dc) history.back(); else history.replaceState(null, '', '#Home'); }
  else if (history.state && history.state.dc) history.replaceState({ dc: 1 }, '', '#' + name);
  else if (from !== name) history.pushState({ dc: 1 }, '', '#' + name);
}
window.addEventListener('popstate', () => {
  // a screen can handle back itself first (Dua: an open situation goes back to the grid)
  const inst = screens[current];
  if (inst && inst.back && inst.back()) { history.pushState({ dc: 1 }, '', '#' + current); return; }
  const name = history.state && history.state.dc ? location.hash.slice(1) : 'Home';
  if (name !== current) go(SCREENS.includes(name) ? name : 'Home', true);
});

document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href$=".dc.html"]');
  if (!a || e.defaultPrevented) return;
  e.preventDefault();
  go(a.getAttribute('href').replace('.dc.html', ''));
});

// tapping the active tab again: Settings goes back to Home, Home scrolls to the top,
// Dua and Tasbih return to their list, and the circle gives a small pulse
const RETAP = ['Dua', 'Tasbih'];
window.dcRetap = () => {
  if (current === 'Settings') return go('Home');
  if (current === 'Home') {
    const box = [...app.querySelectorAll('div')].find((d) => d.scrollHeight > d.clientHeight + 1 && getComputedStyle(d).overflowY === 'auto');
    if (box) box.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } else if (!RETAP.includes(current)) return;
  const inst = screens[current];
  if (inst && inst.back) inst.back();
  const pill = app.firstChild && app.firstChild.querySelector('[data-pill]');
  if (pill && pill.animate && !REDUCED()) {
    pill.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  }
};

// ---------- press feedback ----------
// Buttons sink a little under the finger and spring back with a small bounce when let go.
// Small buttons sink more than wide rows, so every press moves about the same few pixels.
// The bottom bar keeps its own animation and is left out. Transform only (GPU).
const PRESSABLE = 'button, a[href], [role=button], [role=tab]';
let pressed = null;
function pressIn(e) {
  if (e.button > 0 || REDUCED()) return;
  const el = e.target.closest && e.target.closest(PRESSABLE);
  if (!el || el.disabled || el.closest('nav') || el.getAttribute('aria-label') === 'عدّ' || !el.animate) return;
  const big = Math.max(el.offsetWidth, el.offsetHeight) || 44;
  const s = 1 - Math.min(0.1, Math.max(0.02, 8 / big));
  pressed = { el, s };
  el.__press && el.__press.cancel();
  el.__press = el.animate([{ transform: 'scale(1)' }, { transform: `scale(${s})` }], { duration: 110, easing: 'cubic-bezier(0.3, 0, 0.5, 1)', fill: 'forwards' });
}
function pressOut() {
  if (!pressed) return;
  const { el, s } = pressed;
  pressed = null;
  const from = el.__press ? getComputedStyle(el).transform : `scale(${s})`;
  el.__press && el.__press.cancel();
  const over = 1 + (1 - s) * 0.35;
  el.__press = el.animate([{ transform: from === 'none' ? `scale(${s})` : from }, { transform: `scale(${over})`, offset: 0.45 }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' });
  el.__press.onfinish = () => { el.__press = null; };
}
document.addEventListener('pointerdown', pressIn, true);
['pointerup', 'pointercancel', 'dragstart'].forEach((t) => document.addEventListener(t, pressOut, true));
document.addEventListener('scroll', pressOut, true);

// ---------- counter rewards (Adhkar, Tasbih) ----------
// each tap the number ticks up; reaching the target sends one thin gold ring out from the counter
// and lifts the number, a quiet "done" you can see without looking at the count. Transform and opacity only.
window.dcReward = (kind) => {
  if (REDUCED()) return;
  requestAnimationFrame(() => {
    const ring = app.querySelector('button[aria-label="عدّ"] .ring');
    if (!ring || !ring.animate) return;
    const num = ring.querySelector('.num'), rip = ring.querySelector('.ripple');
    if (kind === 'full') {
      if (rip) rip.animate([{ opacity: 0.75, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.32)' }], { duration: 700, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' });
      if (num) num.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' });
    } else if (num) {
      num.animate([{ transform: 'translateY(5px)', opacity: 0.55 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    }
  });
};

// Settings › "reset today's progress"
window.dcResetToday = () => {
  Object.keys(DAILY).forEach((name) => {
    const saved = store(name);
    if (saved && saved.state) { DAILY[name].forEach((k) => delete saved.state[k]); store(name, saved); }
    if (name !== current) delete screens[name];
  });
};

// new day or new half of the day while the app stays open
let lastDay = today();
let lastMorning = isMorningNow();
// Settings › الوضع: light, dark, or automatic (light from sunrise to maghrib)
function isLight() {
  const v = setting('light', false);
  if (v !== 'auto') return !!v;
  const T = todayTimes(), now = new Date();
  return at(T.shuruq) <= now && now < at(T.maghrib);
}
window.dcIsLight = isLight;

// ---------- khatmah goals (Quran pins with a number of days) ----------
// pin.done = mushaf pages finished (0..604), pin.goal = { days, start: 'YYYY-MM-DD' },
// pin.day = { d: 'YYYY-MM-DD', done } = where the pin stood when today began
const isoDay = (d) => { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
function khatmah(p) {
  if (!p || !p.goal || !p.goal.days) return null;
  const t = isoDay(), done = Math.max(0, Math.min(604, p.done || 0));
  const elapsed = Math.max(0, Math.round((new Date(t) - new Date(p.goal.start || t)) / 864e5));
  const daysLeft = Math.max(1, p.goal.days - elapsed);
  const base = p.day && p.day.d === t ? Math.min(p.day.done, done) : done;
  const perDay = Math.ceil((604 - base) / daysLeft), readToday = done - base;
  return { name: (p.name || '').trim(), color: p.color, done, pct: Math.floor(done / 604 * 100), daysLeft, perDay, readToday,
    todayLeft: Math.max(0, Math.min(604 - done, perDay - readToday)), finished: done >= 604, late: elapsed >= p.goal.days };
}
window.dcIsoDay = isoDay;
window.dcKhatmah = khatmah;
// every pin with a goal, for Home and the khatmah reminders
window.dcKhatmahs = () => (((store('Quran') || {}).state || {}).pins || []).filter((p) => p && p.goal).map(khatmah);
// summary for the push server's khatmah reminder (first unfinished goal); sent with the next dcPush sync
window.dcKhatmahSync = () => {
  const k = window.dcKhatmahs().find((x) => !x.finished);
  store('khatmah', k ? { name: k.name, pagesToday: k.todayLeft, perDay: k.perDay, pct: k.pct, daysLeft: k.daysLeft, day: isoDay() } : { pagesToday: 0, day: isoDay() });
  if (window.dcPush && window.dcPush.sync) try { window.dcPush.sync(); } catch (e) {}
};
let lastLight = null;
function checkClock() {
  if (setting('light', false) === 'auto') { const l = isLight(); if (lastLight !== null && l !== lastLight) render(); lastLight = l; }
  const d = today(), m = isMorningNow();
  if (d !== lastDay) {
    lastDay = d; lastMorning = m;
    screens = {};            // reload every screen; yesterday's daily progress is dropped on load
    go(current, true);
    return;
  }
  if (m !== lastMorning) {
    lastMorning = m;
    if (screens.Main) HOOKS.Main.init(screens.Main);
    render();               // nav icon and adhkar set follow the time of day
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkClock(); });

// phone: fill the width. Landscape and desktop: fit the height and centre the app.
// Settings › حجم الواجهة zooms the whole app (icons, buttons, text); the layout gets narrower to fit the screen.
function fit() {
  const w = window.innerWidth, h = window.innerHeight;
  const ui = Math.max(1, Math.min(1.2, (Number(setting('ui', 100)) || 100) / 100));
  let z = w / 390;
  if (w > h) z = Math.min(z, h / 740);
  z *= ui;
  app.style.zoom = z;
  app.style.width = Math.round(390 / ui) + 'px';
  app.style.setProperty('--h', Math.round(h / z) + 'px');
}
window.addEventListener('resize', fit);

async function load(name) {
  const res = await fetch('screens/' + name + '.dc.html', { cache: 'no-cache' });
  if (!res.ok) throw new Error(name + ': ' + res.status);
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const xdc = doc.querySelector('x-dc');
  const helmet = xdc.querySelector('helmet');
  if (helmet) [...helmet.children].forEach((c) => {
    const key = c.outerHTML;
    if ([...document.head.children].some((h) => h.outerHTML === key || h.dataset.dcKey === key)) return;
    const el = document.importNode(c, true);
    if (el.localName === 'style') { el.dataset.dcKey = key; el.dataset.dcCss = el.textContent; el.textContent = recolor(el.textContent); }
    document.head.appendChild(el);
  });
  const root = [...xdc.children].find((c) => c.localName !== 'helmet');
  const code = doc.querySelector('script[data-dc-script]').textContent;
  const Component = new Function('DCLogic', code + '\n;return Component;')(DCLogic);
  defs[name] = { root, Component };
}

(async () => {
  lookFromSafari();
  fit();
  // one broken screen file no longer stops the others from loading
  const results = await Promise.allSettled([...SCREENS, ...PARTS].map(load));
  results.forEach((r) => { if (r.status === 'rejected') console.error(r.reason); });
  if (!SCREENS.some((n) => defs[n])) return showError();
  const start = location.hash.slice(1);
  history.replaceState(null, '', '#Home');
  current = 'Home';
  render();
  if (start !== 'Home' && SCREENS.includes(start)) go(start);
  locate();
  setInterval(() => { checkClock(); if (current === 'Home') render(); }, 1000);
})().catch((e) => { console.error(e); showError(); });
