// Phone visits in the browser: offer to install the app, on every visit until it is installed.
// Android browsers with the install event: one button that opens the browser's own install dialog.
// Everywhere else (every iPhone browser, Firefox, pages opened inside Instagram and the like) the sheet
// shows the steps of this exact browser, with its own button icons and the button names in the phone's language.
// Never inside the installed app. "Not now" hides it for the rest of that visit.
(() => {
  const LATER = 'dc:installLater';
  const ua = navigator.userAgent, touchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const ios = /iPhone|iPad|iPod/.test(ua) || touchMac, android = !ios && /Android/.test(ua);
  const ipad = ios && !/iPhone|iPod/.test(ua);
  const num = (re) => parseFloat(((ua.match(re) || [])[1] || '0').replace('_', '.'));
  // apps that open links in a page of their own, where nothing can be installed
  const inApp = /Instagram|FBAN|FBAV|Snapchat|TikTok|musical_ly|BytedanceWebview|Twitter|Line\/|GSA\//.test(ua)
    || (ios ? !/Safari\//.test(ua) : /; wv\)/.test(ua));
  const browser = inApp ? 'inapp'
    : ios ? (/CriOS/.test(ua) ? 'chrome' : /FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo|YaBrowser/.test(ua) ? 'other' : 'safari')
    : /Firefox/.test(ua) ? 'firefox' : /SamsungBrowser/.test(ua) ? 'samsung' : /EdgA|OPR\//.test(ua) ? 'other' : 'chrome';
  // Safari hides the real iOS number since 26, but its own version is the same number. The other browsers give the real one.
  const iosVersion = browser === 'safari' ? num(/Version\/(\d+\.\d+)/) : touchMac ? 99 : num(/OS (\d+_\d+)/);
  // checked on every open: running as the installed app?
  const installed = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  let later = false; try { later = !!sessionStorage.getItem(LATER); } catch (e) {}
  if (installed || later || !(ios || android)) return;
  const remember = () => { try { sessionStorage.setItem(LATER, '1'); } catch (e) {} if (window.dcInstallClosed) window.dcInstallClosed(); };

  let deferred = null, shown = false;
  // Android: when the app is installed but opened in the browser, Chrome can say so; then no prompt
  const checked = android && navigator.getInstalledRelatedApps
    ? navigator.getInstalledRelatedApps().then((apps) => apps.length > 0).catch(() => false)
    : Promise.resolve(false);
  checked.then((has) => { if (has && window.dcInstallClosed) window.dcInstallClosed(); });
  window.addEventListener('beforeinstallprompt', (e) => { if (ios) return; e.preventDefault(); deferred = e; checked.then((has) => { if (!has) show(); }); });
  window.addEventListener('appinstalled', () => close());

  const svg = (d, w) => '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.6) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const dot = (x, y) => '<circle cx="' + x + '" cy="' + y + '" r="1.7" fill="currentColor" stroke="none"/>';
  const I = {
    share: svg('<path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M8 10H5v11h14V10h-3"/>'),
    plus: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>'),
    page: svg('<path d="M5 7h14M5 12h14M5 17h8"/>', 2),        // Safari 27: the page menu, inside the address bar
    more: svg(dot(5, 12) + dot(12, 12) + dot(19, 12)),         // Safari 26: the button beside the address bar
    menu: svg(dot(12, 5) + dot(12, 12) + dot(12, 19)),         // Android browsers
    lines: svg('<path d="M5 7h14M5 12h14M5 17h14"/>', 2),      // Samsung Internet
    book: svg('<path d="M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14"/>'),
    tabs: svg('<rect x="4" y="8" width="12" height="12" rx="3"/><path d="M8 4h9a3 3 0 0 1 3 3v9"/>'),
    back: svg('<path d="M15 5l-7 7 7 7"/>'),
    out: svg('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v6H4V6h6"/>'),
  };
  // the names on the phone's buttons follow the phone's language, not the app's
  const arabic = /^ar/i.test(navigator.language || '');
  const say = (ar, en) => '<b>' + (arabic ? ar : '<bdi dir="ltr">' + en + '</bdi>') + '</b>';
  const L = {
    share: say('مشاركة', 'Share'), home: say('إضافة إلى الشاشة الرئيسية', 'Add to Home Screen'), view: say('عرض المزيد', 'View More'),
    add: say('إضافة', 'Add'), more: say('المزيد', 'More'),
    install: say('تثبيت', 'Install'), homeA: say('الإضافة إلى الشاشة الرئيسية', 'Add to Home screen'),
  };
  // a small drawing of the browser's bar with the button to tap ringed; an Arabic phone mirrors its bars
  const bar = (before, inside, after, insideEnd) => '<div class="bar" aria-hidden="true" dir="' + (arabic ? 'rtl' : 'ltr') + '">' + before
    + '<span class="url">' + inside + '<span dir="ltr">1znixs.github.io</span>' + (insideEnd || '') + '</span>' + after + '</div>';
  const btn = (icon, hit) => '<span class="k' + (hit ? ' hit' : '') + '">' + icon + '</span>';
  const mirror = (icon) => arabic ? '<span style="display:flex;transform:scaleX(-1)">' + icon + '</span>' : icon;

  // Safari's tab layout setting (Compact, Bottom, Top) can't be read, but each one gives the page a different
  // room: between the large and the small viewport lie 40px in Compact, 100 in Bottom and 150 or more in Top
  // (iPhone 17 family, iOS 26 and 27). Bottom and Top both keep the share button in a toolbar at the bottom.
  function compact() {
    const px = (unit) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;visibility:hidden;height:100' + unit; document.body.appendChild(d); const h = d.offsetHeight; d.remove(); return h; };
    const zoom = innerWidth ? screen.width / innerWidth : 1;
    return innerWidth > innerHeight || (px('lvh') - px('svh')) * zoom < 70;
  }

  // what this browser needs: a drawing, steps of [icon, text], the help behind "I don't see this button", and maybe a button
  function guide() {
    const add = [I.plus, 'اختر ' + L.home + ' ثم ' + L.add];
    const help = 'لا تجد ' + L.home + '؟ اضغط ' + L.view + ' أو مرّر للأسفل.';
    if (inApp) return android
      ? { title: 'افتح ذِكر في كروم أولًا', sub: 'لا يمكن التثبيت من داخل هذا التطبيق.', go: 'chrome',
        help: 'لم يفتح كروم؟ اضغط قائمة هذه الصفحة ' + I.menu + ' واختر الفتح في المتصفح.' }
      : { title: 'افتح ذِكر في سفاري أولًا', sub: 'لا يمكن التثبيت من داخل هذا التطبيق.', go: 'copy',
        steps: [[I.more, 'اضغط القائمة في أعلى الصفحة'], [I.out, 'اختر الفتح في المتصفح الخارجي']],
        help: 'انسخ الرابط من الزر بالأسفل، ثم الصقه في سفاري.' };
    if (ios) {
      // before iOS 16.4 only Safari could add to the home screen
      if (browser !== 'safari' && iosVersion < 16.4) return { title: 'افتح ذِكر في سفاري', sub: 'هذا الإصدار من iOS يثبّت من سفاري فقط.', go: 'copy',
        steps: [['', 'انسخ الرابط من الزر بالأسفل'], ['', 'الصقه في سفاري']] };
      if (browser === 'chrome') return { pic: bar('', '', '', btn(I.share, true)), steps: [[I.share, 'اضغط زر المشاركة في شريط العنوان'], add], help };
      if (browser === 'other') return { steps: [[I.share, 'اضغط ' + L.share + ' من الشريط أو من قائمة المتصفح'], add], help };
      if (ipad) return { steps: [[I.share, 'اضغط زر المشاركة أعلى الشاشة'], add], help };
      const any = iosVersion >= 26 ? 'ابحث قرب شريط العنوان عن أحد هذه الأزرار: ' + mirror(I.page) + ' ' + I.more + ' ' + I.share + '<br>' : '';
      if (iosVersion < 26 || !compact()) return { pic: '<div class="bar" aria-hidden="true">' + btn(I.back) + btn('<span style="display:flex;transform:scaleX(-1)">' + I.back + '</span>') + btn(I.share, true) + btn(I.book) + btn(I.tabs) + '</div>',
        steps: [[I.share, 'اضغط زر المشاركة أسفل الشاشة'], add], help: any + help };
      return iosVersion >= 27
        ? { pic: bar(btn(mirror(I.back)), btn(mirror(I.page), true), btn(I.tabs)), steps: [[mirror(I.page), 'اضغط هذا الزر في شريط العنوان'], [I.share, 'اختر ' + L.share], add], help: any + help }
        : { pic: bar(btn(mirror(I.back)), '', btn(I.more, true)), steps: [[I.more, 'اضغط هذا الزر بجانب شريط العنوان'], [I.share, 'اختر ' + L.share], add], help: any + help };
    }
    if (deferred) return { go: 'install' };
    if (browser === 'firefox') return { steps: [[I.menu, 'افتح قائمة فايرفوكس'], ['', 'اضغط ' + L.more], [I.plus, 'اختر ' + L.homeA]] };
    if (browser === 'samsung') return { title: 'افتح ذِكر في كروم', sub: 'التثبيت من هناك أسهل.', go: 'chrome',
      help: 'ليس لديك كروم؟ افتح قائمة هذا المتصفح ' + I.lines + ' واختر الإضافة إلى الشاشة الرئيسية.' };
    return { pic: browser === 'chrome' ? bar('', '', btn(I.menu, true)) : '',
      steps: [[I.menu, 'افتح قائمة المتصفح'], [I.plus, 'اختر ' + L.homeA + ' أو ' + L.install]] };
  }
  const GO = { install: 'تثبيت', chrome: 'افتح في كروم', copy: 'نسخ الرابط' };

  function show() {
    // the install event can come late: the steps then give way to the button
    if (shown && !(deferred && document.querySelector('#dcInstall details, #dcInstall ol'))) return;
    close(); shown = true;
    const css = document.createElement('style');
    css.textContent = `
#dcInstall{position:fixed;inset:0;z-index:100;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.6);font-family:Changa,system-ui,sans-serif;animation:dciF .25s ease-out}
#dcInstall .s{width:100%;max-width:430px;box-sizing:border-box;background:#0B0704;border-top:1px solid #3D2612;border-radius:24px 24px 0 0;padding:24px 20px calc(20px + env(safe-area-inset-bottom));color:#C08E58;animation:dciS .32s cubic-bezier(.2,.8,.2,1)}
#dcInstall .h{display:flex;align-items:center;gap:14px}
#dcInstall img{width:56px;height:56px;border-radius:14px;border:1px solid #24170B}
#dcInstall h2{margin:0;font-size:20px;font-weight:600}
#dcInstall p{margin:2px 0 0;font-size:14px;color:#A8743F;line-height:1.5}
#dcInstall ol{list-style:none;margin:20px 0 0;padding:0}
#dcInstall li{display:flex;align-items:center;gap:12px;min-height:52px;padding:4px 0;box-sizing:border-box;border-bottom:1px solid #1A1008;font-size:15px;line-height:1.5}
#dcInstall li:last-child{border-bottom:none}
#dcInstall b{font-weight:600;color:#E9B27A}
#dcInstall .bar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:20px;padding:12px;border-radius:18px;background:#1A1008}
#dcInstall .url{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:8px;height:44px;border-radius:999px;background:#24170B;font-size:13px;color:#A8743F;position:relative}
#dcInstall .k{display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none;border-radius:50%;background:#24170B;color:#8E6334;box-sizing:border-box}
#dcInstall .url .k{position:absolute;inset-inline-start:0;top:0}
#dcInstall .url span + .k{inset-inline-start:auto;inset-inline-end:0}
#dcInstall .hit{color:#000;background:#C08E58;animation:dciP 1.6s ease-in-out infinite}
#dcInstall .n{font-family:'Chakra Petch',sans-serif;font-size:14px;color:#8E6334;width:14px}
#dcInstall .t{flex:1}
#dcInstall .i{display:flex;color:#A8743F}
#dcInstall details{margin-top:8px;font-size:14px;color:#A8743F;line-height:1.8}
#dcInstall summary{display:inline-flex;align-items:center;min-height:44px;list-style:none;text-decoration:underline;text-underline-offset:4px;cursor:pointer}
#dcInstall summary::-webkit-details-marker{display:none}
#dcInstall details svg{width:18px;height:18px;vertical-align:-4px}
#dcInstall details span{display:inline-flex !important}
#dcInstall .b{display:flex;gap:10px;margin-top:22px}
#dcInstall button{font:inherit;flex:1;min-height:48px;border-radius:999px;font-size:16px;cursor:pointer}
#dcInstall .go{background:#C08E58;color:#000;border:none;font-weight:600}
#dcInstall .no{background:none;color:#A8743F;border:1px solid #3D2612}
@keyframes dciP{50%{box-shadow:0 0 0 6px #5A3A1C}}@keyframes dciF{from{opacity:0}}@keyframes dciS{from{transform:translateY(100%)}}
@media (prefers-reduced-motion: reduce){#dcInstall,#dcInstall .s,#dcInstall .hit{animation:none}}`;
    document.head.appendChild(css);
    const box = document.createElement('div');
    box.id = 'dcInstall'; box.setAttribute('dir', 'rtl'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'تثبيت التطبيق');
    const g = guide();
    const head = '<div class="h"><img src="' + ((document.querySelector('link[rel=icon]') || {}).href || 'icon-192.png') + '" alt=""><div><h2>' + (g.title || 'ثبّت ذِكر على جهازك') + '</h2><p>' + (g.sub || 'يفتح من الشاشة الرئيسية بملء الشاشة، ويعمل بدون إنترنت.') + '</p></div></div>';
    const steps = g.steps ? '<ol>' + g.steps.map(([icon, text], i) => '<li><span class="n">' + (i + 1) + '</span><span class="t">' + text + '</span><span class="i">' + icon + '</span></li>').join('') + '</ol>' : '';
    const buttons = '<div class="b">' + (g.go ? '<button class="go">' + GO[g.go] + '</button>' : '') + '<button class="no">' + (g.go ? 'ليس الآن' : 'حسنًا') + '</button></div>';
    box.innerHTML = '<div class="s">' + head + (g.pic || '') + steps + (g.help ? '<details><summary>' + (g.steps ? 'لا أرى هذا الزر' : 'لم ينجح؟') + '</summary>' + g.help + '</details>' : '') + buttons + '</div>';
    box.addEventListener('click', (e) => { if (e.target === box) { remember(); close(); } });
    box.querySelector('.no').addEventListener('click', () => { remember(); close(); });
    const go = box.querySelector('.go');
    const link = location.origin + location.pathname;
    if (go) go.addEventListener('click', async () => {
      if (g.go === 'install') { const d = deferred; deferred = null; close(); if (d) { d.prompt(); try { await d.userChoice; } catch (e) {} } }
      else if (g.go === 'chrome') location.href = 'intent://' + link.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end';
      else { try { await navigator.clipboard.writeText(link); go.textContent = 'تم النسخ'; } catch (e) { go.textContent = link.replace(/^https?:\/\//, ''); } }
    });
    document.body.appendChild(box);
  }
  function close() { const b = document.getElementById('dcInstall'); if (b) b.remove(); }

  // Steps show once the app has drawn. Android browsers that may still send the install event get time for it first.
  const wait = ios || inApp || browser === 'firefox' ? 1500 : 8000;
  setTimeout(() => checked.then((has) => { if (!shown && !has) show(); }), wait);
})();
