// Minimal stand-in for the design canvas runtime: renders the .dc.html screens
// (x-dc templates + DCLogic classes) as a single-page app on a phone.
'use strict';

const SCREENS = ['Home', 'Main', 'Quran', 'Tasbih', 'Settings'];
const PARTS = ['Nav', 'Scene'];
const defs = {};          // name -> { root, Component }
const store = (k, v) => v === undefined ? JSON.parse(localStorage.getItem('dc:' + k) || 'null') : localStorage.setItem('dc:' + k, JSON.stringify(v));
const today = () => new Date().toDateString();

// ---------- times (placeholder until GPS) ----------
const PRAYERS = [['fajr', '05:11'], ['shuruq', '06:41'], ['dhuhr', '11:53'], ['asr', '14:40'], ['maghrib', '17:00'], ['isha', '18:22']];
const NAMES_AR = { fajr: 'الفجر', shuruq: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const at = (t, addDay) => { const [h, m] = t.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); if (addDay) d.setDate(d.getDate() + 1); return d; };
function prayerNow() {
  const now = new Date();
  let cur = 'isha';
  for (const [k, t] of PRAYERS) if (at(t) <= now) cur = k;
  const i = PRAYERS.findIndex((p) => at(p[1]) > now);
  const next = i === -1 ? { k: 'fajr', d: at(PRAYERS[0][1], true) } : { k: PRAYERS[i][0], d: at(PRAYERS[i][1]) };
  return { cur, next };
}
const isMorningNow = () => ['fajr', 'shuruq', 'dhuhr'].includes(prayerNow().cur);
const pad = (n) => String(n).padStart(2, '0');

// ---------- per-screen hooks ----------
const DAILY = { Main: ['i', 'count', 'done'], Home: ['done'], Tasbih: ['counts'] };
const TRANSIENT = ['hold', 'pick', 'menu', 'confirmDel', 'editing', 'nav', 'scene', 'view', 'q', 'adding', 'draft', 'upto', 'vis', 'open', 't'];
const HOOKS = {
  Home: {
    props: () => ({ clock: (store('Settings') || {}).state?.h24 ? '24' : '12', friday: new Date().getDay() === 5 }),
  },
  Main: {
    init: (inst) => { const m = isMorningNow(); if (inst.state.morning !== m) Object.assign(inst.state, { morning: m, i: 0, count: 0, done: false }); }
  }
};

// ---------- DCLogic ----------
let renderQueued = false;
function queueRender() { if (!renderQueued) { renderQueued = true; queueMicrotask(() => { renderQueued = false; render(); }); } }
class DCLogic {
  constructor(props) { this.props = props || {}; this.state = {}; }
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
    if (saved && saved.state) {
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
    const props = {};
    for (const a of node.attributes) if (a.name !== 'name' && !a.name.startsWith('hint-')) props[a.name] = evalAttr(scope, a.value);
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
    const v = evalAttr(scope, a.value);
    if (v === false || v == null) continue;
    el.setAttribute(a.name, v === true ? '' : String(v));
  }
  const kids = [];
  node.childNodes.forEach((c) => build(c, scope, ctx, kids));
  kids.forEach((k) => el.appendChild(k));
  return out.push(el);
}

function renderInstance(inst, name) {
  let vals = inst.renderVals();
  if (HOOKS[name]?.vals) vals = HOOKS[name].vals(vals);
  const ctx = { inst, k: 0 };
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
  if (old.localName === 'input' && old.value !== (nu.getAttribute('value') || '')) old.value = nu.getAttribute('value') || '';
  old.__h = nu.__h;
  Object.keys(nu.__h || {}).forEach((t) => listen(old, t));
  const oc = old.childNodes, nc = [...nu.childNodes];
  nc.forEach((c, i) => { if (oc[i]) morph(oc[i], c); else { wire(c); old.appendChild(c); } });
  while (oc.length > nc.length) old.removeChild(old.lastChild);
}

// ---------- app shell ----------
const app = document.getElementById('app');
const screens = {};
let current = 'Home';

function render() {
  if (!screens[current]) screens[current] = Object.assign(instantiate(current, {}, true), { __name: current });
  const inst = screens[current];
  if (HOOKS[current]?.props) inst.props = HOOKS[current].props();
  const tree = renderInstance(inst, current);
  if (app.firstChild) morph(app.firstChild, tree); else { wire(tree); app.appendChild(tree); }
}

function go(name) {
  if (!defs[name]) return;
  current = name;
  if (screens[name]) { screens[name].__kids = []; HOOKS[name]?.init?.(screens[name]); }
  app.textContent = '';
  render();
  history.replaceState(null, '', '#' + name);
}

document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href$=".dc.html"]');
  if (!a || e.defaultPrevented) return;
  e.preventDefault();
  go(a.getAttribute('href').replace('.dc.html', ''));
});

function fit() {
  const z = window.innerWidth / 390;
  app.style.zoom = z;
  app.style.setProperty('--h', Math.round(window.innerHeight / z) + 'px');
}
window.addEventListener('resize', fit);

async function load(name) {
  const html = await (await fetch('screens/' + name + '.dc.html', { cache: 'no-cache' })).text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const xdc = doc.querySelector('x-dc');
  const helmet = xdc.querySelector('helmet');
  if (helmet) [...helmet.children].forEach((c) => {
    const key = c.outerHTML;
    if (![...document.head.children].some((h) => h.outerHTML === key)) document.head.appendChild(document.importNode(c, true));
  });
  const root = [...xdc.children].find((c) => c.localName !== 'helmet');
  const code = doc.querySelector('script[data-dc-script]').textContent;
  const Component = new Function('DCLogic', code + '\n;return Component;')(DCLogic);
  defs[name] = { root, Component };
}

(async () => {
  fit();
  await Promise.all([...SCREENS, ...PARTS].map(load));
  const start = location.hash.slice(1);
  go(SCREENS.includes(start) ? start : 'Home');
  setInterval(() => { if (current === 'Home') render(); }, 1000);
})();
