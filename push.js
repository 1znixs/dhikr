// Reminders (Settings › التنبيهات): this phone subscribes to web push, and a small server
// (Supabase function dhikr-push) sends each reminder at the right time for the phone's location.
// Web apps can't schedule notifications on the phone itself, on iPhone or Android, so the server does it.
// iPhone: only works once the app is on the Home Screen (iOS 16.4 or later).
(() => {
  const FN = 'https://txazfclhcgtnwifrkfqy.supabase.co/functions/v1/dhikr-push';
  const VAPID = 'BI0CpL8V4RdQZXevPks0L-CSCi8HqW6vp0IZZsrsOeSurWuRH0bSTDtPfjs7bCnb0Nt1pVBX6grr7tViIbItwhs';
  const ON = 'dc:push';
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const key = () => { const s = (VAPID + '='.repeat((4 - VAPID.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
  const prefs = () => { const st = (read('dc:Settings') || {}).state || {}; const on = st.on || {}; return { adhan: on.adhan !== false, adhkar: on.adhkar !== false, kahf: on.kahf !== false, fri: on.fri !== false, khatmah: on.khatmah === true, khatmahTimes: Array.isArray(st.khatmahTimes) ? st.khatmahTimes.slice(0, 4) : ['20:00'] }; };
  const post = (body) => fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());

  // 'on' | 'off' | 'denied' | 'install' (iPhone in Safari) | 'unsupported'
  function state() {
    if (ios && !installed) return 'install';
    if (!supported) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    return Notification.permission === 'granted' && localStorage.getItem(ON) ? 'on' : 'off';
  }
  async function current() { const reg = await navigator.serviceWorker.ready; return reg.pushManager.getSubscription(); }
  async function save(sub) {
    const loc = read('dc:loc') || {};
    let tz = 'Asia/Riyadh'; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch (e) {}
    const r = await post({ action: 'save', sub: sub.toJSON(), lat: loc.lat, lng: loc.lng, tz, prefs: prefs(), khatmah: read('dc:khatmah') });
    if (!r.ok) throw new Error(r.error || 'save failed');
    localStorage.setItem('dc:pushSaved', new Date().toDateString());
  }
  // must run straight from a tap (iPhone asks for permission only then)
  async function enable() {
    if (state() === 'install' || !supported) return state();
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return state();
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key() });
    await save(sub);
    localStorage.setItem(ON, '1');
    return 'on';
  }
  async function disable() {
    const sub = await current().catch(() => null);
    if (sub) { await post({ action: 'remove', endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
    localStorage.removeItem(ON);
    return state();
  }
  // send the latest choices and place; quietly, a moment after the last change
  let t = null;
  function sync() {
    if (state() !== 'on') return;
    clearTimeout(t);
    t = setTimeout(async () => { try { const sub = await current(); if (sub) await save(sub); else localStorage.removeItem(ON); } catch (e) { console.error(e); } }, 800);
  }
  async function test() { const sub = await current(); if (!sub) return false; const r = await post({ action: 'test', endpoint: sub.endpoint }); return !!r.ok; }
  window.dcPush = { state, enable, disable, sync, test };
  // once a day, refresh the server's copy (the phone may have renewed its subscription)
  if (state() === 'on' && localStorage.getItem('dc:pushSaved') !== new Date().toDateString()) setTimeout(sync, 3000);
})();
