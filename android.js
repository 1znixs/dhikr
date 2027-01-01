// The Android app (android/) shows this site and hands it window.DhikrApp. This file also carries a
// person's own data over: the old app lives in Chrome, which keeps its storage to itself, so the new
// app opens this page there with ?move=1 and one tap sends the data back through a dhikrapp: link.
(() => {
  const native = window.DhikrApp, MOVED = 'dc:moved';
  const moving = !native && /[?&]move=1/.test(location.search);
  if (!native && !moving) return;

  const bytesTo64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const pack = (o) => bytesTo64(new TextEncoder().encode(JSON.stringify(o)));
  const unpack = (d) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(d.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
  const count = (o) => {
    const read = (k) => { try { return JSON.parse(o[k]) || {}; } catch (e) { return {}; } };
    return { duas: (read('dc:myDuas').duas || []).length, pins: ((read('dc:Quran').state || {}).pins || []).filter(Boolean).length };
  };
  const list = (o) => { const n = count(o); return 'الأدعية الخاصة: ' + n.duas + '، علامات المصحف: ' + n.pins + '، مع الإعدادات والعدّادات.'; };

  function sheet(title, text, yes, no) {
    const old = document.getElementById('dcMove'); if (old) old.remove();
    const c = (hex) => typeof recolor === 'function' ? recolor(hex) : hex;
    const box = document.createElement('div');
    box.id = 'dcMove'; box.dir = 'rtl'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title);
    box.style.cssText = 'position:fixed;inset:0;z-index:120;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.6);font-family:Changa,system-ui,sans-serif';
    const s = document.createElement('div');
    s.style.cssText = 'width:100%;max-width:430px;box-sizing:border-box;border-radius:24px 24px 0 0;padding:24px 20px calc(20px + env(safe-area-inset-bottom));background:' + c('#0B0704') + ';border-top:1px solid ' + c('#3D2612') + ';color:' + c('#C08E58');
    const h = document.createElement('h2'); h.textContent = title; h.style.cssText = 'margin:0;font-size:20px;font-weight:600';
    const p = document.createElement('p'); p.textContent = text; p.style.cssText = 'margin:8px 0 0;font-size:15px;line-height:1.7;color:' + c('#A8743F');
    const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:10px;margin-top:22px';
    [[yes, true], [no, false]].forEach(([b, main]) => {
      if (!b) return;
      const el = document.createElement('button'); el.textContent = b[0];
      el.style.cssText = 'font:inherit;flex:1;min-height:48px;border-radius:999px;font-size:16px;cursor:pointer;' + (main ? 'border:none;font-weight:600;background:' + c('#C08E58') + ';color:' + c('#000000') : 'background:none;border:1px solid ' + c('#3D2612') + ';color:' + c('#A8743F'));
      el.addEventListener('click', () => { if (b[1]() !== false) box.remove(); });
      row.appendChild(el);
    });
    s.append(h, p, row); box.appendChild(s); document.body.appendChild(box);
  }
  const drawn = (fn) => { const t = setInterval(() => { if (document.querySelector('#app nav')) { clearInterval(t); fn(); } }, 150); };

  if (moving) {                                           // the old app's side, in Chrome
    const data = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^dc:/.test(k) && k !== MOVED && k !== 'dc:device') data[k] = localStorage.getItem(k); }
    drawn(() => {
      if (!data['dc:Settings'] && !data['dc:Quran'] && !data['dc:myDuas']) return sheet('لا توجد بيانات هنا', 'لم نجد بيانات محفوظة في هذا المتصفح. افتح الرابط في المتصفح الذي ثبّتّ منه التطبيق.', ['حسنًا', () => {}]);
      sheet('نقل بياناتك إلى التطبيق الجديد', list(data) + ' تبقى نسختك هنا كما هي.', ['نقل', () => { location.href = 'intent://import?d=' + pack(data) + '#Intent;scheme=dhikrapp;package=app.znix.dhikr;end'; return false; }], ['إلغاء', () => {}]);
    });
    return;
  }

  // the new app's side
  const keepSeen = () => { try { localStorage.setItem(MOVED, '1'); } catch (e) {} };
  window.dcImport = () => {
    const d = native.takeImport();
    if (!d) return false;
    let data = null; try { data = unpack(d); } catch (e) {}
    const keys = data && typeof data === 'object' ? Object.keys(data).filter((k) => /^dc:/.test(k) && typeof data[k] === 'string') : [];
    // any link can claim to be the old app, so nothing is replaced without a yes
    drawn(() => keys.length ? sheet('استيراد هذه البيانات؟', list(data) + ' ستحل محل البيانات الموجودة في هذا التطبيق.', ['استيراد', () => {
      const before = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); before[k] = localStorage.getItem(k); }
      try { keys.forEach((k) => localStorage.setItem(k, data[k])); localStorage.setItem(MOVED, '1'); } catch (e) { Object.keys(before).forEach((k) => { try { localStorage.setItem(k, before[k]); } catch (e2) {} }); }
      location.reload();
    }], ['إلغاء', () => {}]) : sheet('تعذّر نقل البيانات', 'جرّب النقل مرة أخرى.', ['حسنًا', () => {}]));
    return true;
  };
  if (window.dcImport()) return;
  let seen = false; try { seen = !!localStorage.getItem(MOVED); } catch (e) {}
  if (!seen) drawn(() => sheet('هل كنت تستخدم ذِكر من قبل؟', 'انقل أدعيتك الخاصة وعلامات المصحف والإعدادات من التطبيق القديم.', ['نقل بياناتي', () => { native.openOld(); return false; }], ['ابدأ من جديد', keepSeen]));
})();
