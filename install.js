// First visit on a phone: offer to install the app.
// Android (Chrome and others with the install event): an install button that opens the browser's own install dialog.
// iPhone/iPad: Safari has no install dialog, so the sheet shows the Add to Home Screen steps.
// Shown once per visitor; never inside the installed app.
(() => {
  const KEY = 'dc:installAsked';
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let asked = false; try { asked = !!localStorage.getItem(KEY); } catch (e) {}
  if (installed || asked || !(ios || android)) return;

  let deferred = null, shown = false;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; show('android'); });
  window.addEventListener('appinstalled', () => { remember(); close(); });

  const remember = () => { try { localStorage.setItem(KEY, '1'); } catch (e) {} };
  const share = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>';
  const plus = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  // Safari 26 icons: the round ⋯ button, and the "Open as Web App" switch (on, mirrored for Arabic)
  const dots = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="7.5" cy="12" r=".9" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor"/><circle cx="16.5" cy="12" r=".9" fill="currentColor"/></svg>';
  const app = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="7" width="20" height="10" rx="5"/><circle cx="7" cy="12" r="3" fill="currentColor"/></svg>';
  const step = (n, icon, text) => '<li><span class="n">' + n + '</span><span class="t">' + text + '</span><span class="i">' + icon + '</span></li>';

  function show(kind) {
    if (shown) return; shown = true; remember();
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
    const head = '<div class="h"><img src="icon-192.png" alt=""><div><h2>ثبّت ذِكر على جهازك</h2><p>يفتح من الشاشة الرئيسية بملء الشاشة، ويعمل بدون إنترنت.</p></div></div>';
    let body;
    if (kind === 'android') body = '<div class="b"><button class="go">تثبيت</button><button class="no">ليس الآن</button></div>';
    else if (kind === 'ios') body = '<ol>' + step(1, dots, 'اضغط زر ⋯ بجانب شريط العنوان')
      + step(2, share, 'اختر «مشاركة»')
      + step(3, plus, 'مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية»')
      + step(4, app, 'أبقِ «فتح كتطبيق ويب» مفعّلًا، ثم اضغط «إضافة»') + '</ol>'
      + '<p class="note">إن ظهر زر المشاركة مباشرة في شريط سفاري، اضغطه وابدأ من الخطوة 3.</p><div class="b"><button class="no">حسنًا</button></div>';
    else body = '<ol>' + step(1, '<span style="font-size:20px;line-height:1">⋮</span>', 'افتح قائمة المتصفح') + step(2, plus, 'اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»') + '</ol><div class="b"><button class="no">حسنًا</button></div>';
    box.innerHTML = '<div class="s">' + head + body + '</div>';
    box.addEventListener('click', (e) => { if (e.target === box) close(); });
    box.querySelector('.no').addEventListener('click', close);
    const go = box.querySelector('.go');
    if (go) go.addEventListener('click', async () => { const d = deferred; deferred = null; close(); if (d) { d.prompt(); try { await d.userChoice; } catch (e) {} } });
    document.body.appendChild(box);
  }
  function close() { const b = document.getElementById('dcInstall'); if (b) b.remove(); }

  // iPhone: show after the app has drawn. Android: wait for the browser's install event, else show the menu steps.
  setTimeout(() => { if (ios) show('ios'); }, 1500);
  setTimeout(() => { if (android && !shown) show(deferred ? 'android' : 'menu'); }, 8000);
})();
