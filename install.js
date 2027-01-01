// Phone visits in the browser: offer to install the app, on every visit until it is installed.
// Android (Chrome and others with the install event): an install button that opens the browser's own install dialog.
// iPhone/iPad: Safari has no install dialog, so the sheet shows the Add to Home Screen steps.
// Never inside the installed app. "Not now" hides it for the rest of that visit.
(() => {
  const DEV = 'dc:device', LATER = 'dc:installLater';
  // the device type never changes, so it is worked out once and kept
  let device = null; try { device = localStorage.getItem(DEV); } catch (e) {}
  if (!device) {
    const ua = navigator.userAgent;
    device = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'other';
    try { localStorage.setItem(DEV, device); } catch (e) {}
  }
  const ios = device === 'ios', android = device === 'android';
  // checked on every open: running as the installed app?
  const installed = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  let later = false; try { later = !!sessionStorage.getItem(LATER); } catch (e) {}
  if (window.DhikrApp || /[?&]move=1/.test(location.search)) return;   // the Android app, or moving data to it (android.js)
  if (installed || later || !(ios || android)) return;
  const remember = () => { try { sessionStorage.setItem(LATER, '1'); } catch (e) {} if (window.dcInstallClosed) window.dcInstallClosed(); };

  let deferred = null, shown = false;
  // Android: when the app is installed but opened in the browser, Chrome can say so; then no prompt
  const checked = android && navigator.getInstalledRelatedApps
    ? navigator.getInstalledRelatedApps().then((apps) => apps.length > 0).catch(() => false)
    : Promise.resolve(false);
  checked.then((has) => { if (has && window.dcInstallClosed) window.dcInstallClosed(); });
  window.addEventListener('beforeinstallprompt', (e) => { if (ios) return; e.preventDefault(); deferred = e; checked.then((has) => { if (!has) show('android'); }); });
  window.addEventListener('appinstalled', () => close());

  const share = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>';
  const plus = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  // Safari 26 icons: the menu button (three lines, the last one short), and the "Open as Web App" switch (on, mirrored for Arabic)
  const dots = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h8"/></svg>';
  const app = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="7" width="20" height="10" rx="5"/><circle cx="7" cy="12" r="3" fill="currentColor"/></svg>';
  const step = (n, icon, text) => '<li><span class="n">' + n + '</span><span class="t">' + text + '</span><span class="i">' + icon + '</span></li>';

  function show(kind) {
    if (shown) return; shown = true;
    const css = document.createElement('style');
    css.textContent = `
#dcInstall{position:fixed;inset:0;z-index:100;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.6);font-family:Changa,system-ui,sans-serif;animation:dciF .25s ease-out}
#dcInstall .s{width:100%;max-width:430px;box-sizing:border-box;background:#0B0704;border-top:1px solid #3D2612;border-radius:24px 24px 0 0;padding:24px 20px calc(20px + env(safe-area-inset-bottom));color:#C08E58;animation:dciS .32s cubic-bezier(.2,.8,.2,1)}
#dcInstall .h{display:flex;align-items:center;gap:14px}
#dcInstall img{width:56px;height:56px;border-radius:14px;border:1px solid #24170B}
#dcInstall h2{margin:0;font-size:20px;font-weight:600}
#dcInstall p{margin:2px 0 0;font-size:14px;color:#A8743F;line-height:1.5}
#dcInstall ol{list-style:none;margin:20px 0 0;padding:0}
#dcInstall li{display:flex;align-items:center;gap:12px;min-height:48px;border-bottom:1px solid #1A1008;font-size:15px}
#dcInstall li:last-child{border-bottom:none}
#dcInstall .n{font-family:'Chakra Petch',sans-serif;font-size:14px;color:#8E6334;width:14px}
#dcInstall .t{flex:1}
#dcInstall .i{display:flex;color:#A8743F}
#dcInstall .note{font-size:12px;color:#8E6334;margin-top:4px}
#dcInstall .b{display:flex;gap:10px;margin-top:22px}
#dcInstall button{font:inherit;flex:1;min-height:48px;border-radius:999px;font-size:16px;cursor:pointer}
#dcInstall .go{background:#C08E58;color:#000;border:none;font-weight:600}
#dcInstall .no{background:none;color:#A8743F;border:1px solid #3D2612}
@keyframes dciF{from{opacity:0}}@keyframes dciS{from{transform:translateY(100%)}}
@media (prefers-reduced-motion: reduce){#dcInstall,#dcInstall .s{animation:none}}`;
    document.head.appendChild(css);
    const box = document.createElement('div');
    box.id = 'dcInstall'; box.setAttribute('dir', 'rtl'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'تثبيت التطبيق');
    const head = '<div class="h"><img src="' + ((document.querySelector('link[rel=icon]') || {}).href || 'icon-192.png') + '" alt=""><div><h2>ثبّت ذِكر على جهازك</h2><p>يفتح من الشاشة الرئيسية بملء الشاشة، ويعمل بدون إنترنت.</p></div></div>';
    let body;
    if (kind === 'android') body = '<div class="b"><button class="go">تثبيت</button><button class="no">ليس الآن</button></div>';
    else if (kind === 'ios') body = '<ol>' + step(1, dots, 'اضغط زر القائمة بجانب شريط العنوان')
      + step(2, share, 'اختر «مشاركة»')
      + step(3, plus, 'مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية»')
      + step(4, app, 'أبقِ «فتح كتطبيق ويب» مفعّلًا، ثم اضغط «إضافة»') + '</ol>'
      + '<p class="note">إن ظهر زر المشاركة مباشرة في شريط سفاري، اضغطه وابدأ من الخطوة 3.</p><div class="b"><button class="no">حسنًا</button></div>';
    else body = '<ol>' + step(1, '<span style="font-size:20px;line-height:1">⋮</span>', 'افتح قائمة المتصفح') + step(2, plus, 'اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»') + '</ol><div class="b"><button class="no">حسنًا</button></div>';
    box.innerHTML = '<div class="s">' + head + body + '</div>';
    box.addEventListener('click', (e) => { if (e.target === box) { remember(); close(); } });
    box.querySelector('.no').addEventListener('click', () => { remember(); close(); });
    const go = box.querySelector('.go');
    if (go) go.addEventListener('click', async () => { const d = deferred; deferred = null; close(); if (d) { d.prompt(); try { await d.userChoice; } catch (e) {} } });
    document.body.appendChild(box);
  }
  function close() { const b = document.getElementById('dcInstall'); if (b) b.remove(); }

  // iPhone: show after the app has drawn. Android: wait for the browser's install event, else show the menu steps.
  setTimeout(() => { if (ios) show('ios'); }, 1500);
  setTimeout(() => checked.then((has) => { if (android && !shown && !has) show(deferred ? 'android' : 'menu'); }), 8000);
})();
