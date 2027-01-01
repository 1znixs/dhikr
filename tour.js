// First-run setup and tips.
// Setup: a welcome, "how should it look" (light/dark, main color) and size (text, icons and buttons),
// each a card with a continue arrow and the step number, while the app shows the change behind it.
// Tips: the screen dims slightly except a circle around one part; the circle moves, grows or shrinks
// to the next part, with a speech bubble and a small "التالي".
// Shown once (localStorage dc:tourDone), and only in the installed app, never in the browser.
// Settings › "جولة التعريف" replays it through window.dcTour().
(() => {
  const KEY = 'dc:tourDone';
  const $ = (s) => document.querySelector('#app ' + s);
  const parent = (s) => () => { const el = $(s); return el && el.parentElement; };
  // tab to open, part to circle (none = setup card), title, text. start: circle the start (right) end of a wide part
  const STEPS = [
    { tab: 'Home', title: 'أهلًا بك في ذِكر', text: 'خطوات قصيرة نجهّز فيها التطبيق، ثم نريك أهم ما فيه.' },
    { tab: 'Home', look: 'look', title: 'كيف تحب أن يبدو التطبيق؟', text: 'سترى التغيير خلفك مباشرة.' },
    { tab: 'Home', look: 'size', title: 'حجم الخط والواجهة', text: 'كبّر أو صغّر حتى يريحك.' },
    { tab: 'Quran', at: '[data-tour="pins"]', title: 'علامات القراءة', text: 'اضغط مطوّلًا على أي آية لتضع علامة. ومن هنا تنتقل بين علاماتك.' },
    { tab: 'Dua', at: parent('[aria-label="ابحث في الأدعية"]'), start: true, title: 'البحث في الأدعية', text: 'اكتب كلمة مثل: سفر، نوم، مطر.' },
    { tab: 'Tasbih', at: '[aria-label="تعديل السبحة"]', title: 'تعديل السبحة', text: 'من القلم تغيّر الأعداد أو تضيف ذكرًا جديدًا.', last: true }
  ];
  const paint = (s) => (typeof recolor === 'function' ? recolor(s) : s);   // follows the main color and light mode
  // "continue" arrow: points left, the way the app reads
  const arrow = (n) => '<svg width="' + n + '" height="' + n + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  const RAW = `
#dcTour{position:fixed;inset:0;z-index:90;font-family:Changa,system-ui,sans-serif;color:#C08E58}
#dcTour .ring{position:fixed;border-radius:999px;box-shadow:0 0 0 200vmax rgba(0,0,0,.5);border:1.5px solid #C08E58;pointer-events:none;
  transition:top .45s ${EASE},left .45s ${EASE},width .45s ${EASE},height .45s ${EASE},box-shadow .3s ease,border-color .3s ease}
#dcTour .ring.off{border-color:transparent}
#dcTour.light .ring{box-shadow:0 0 0 200vmax rgba(43,30,18,.32)}
#dcTour .ring.clear,#dcTour.light .ring.clear{box-shadow:0 0 0 200vmax rgba(0,0,0,0)}
#dcTour .ring.dark,#dcTour.light .ring.dark{box-shadow:0 0 0 200vmax rgba(0,0,0,.62)}
#dcTour .card{position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));max-width:400px;margin:0 auto;box-sizing:border-box;background:#0B0704;border:1px solid #3D2612;border-radius:24px;padding:20px 18px 16px}
#dcTour .card.mid{bottom:auto;top:50%;transform:translateY(-50%)}
#dcTour .card h2{margin:0;font-size:20px;font-weight:600}
#dcTour .card p{margin:4px 0 0;font-size:14px;line-height:1.6;color:#A8743F}
#dcTour .foot{display:flex;align-items:center;justify-content:space-between;margin-top:18px}
#dcTour .foot .n{font-family:'Chakra Petch',sans-serif;font-size:14px;color:#8E6334}
#dcTour .foot .skip{background:none;border:none;color:#8E6334;font:inherit;font-size:14px;min-height:44px;padding:0 4px;cursor:pointer}
#dcTour .next{display:flex;align-items:center;gap:8px;background:#C08E58;color:#000;border:none;border-radius:999px;font:inherit;font-size:16px;font-weight:600;min-height:48px;padding:0 22px;cursor:pointer}
#dcTour .x{display:flex;flex-direction:column;gap:12px;margin-top:16px}
#dcTour .x:empty{display:none}
#dcTour .lab{font-size:12px;color:#8E6334;margin-bottom:-4px}
#dcTour .seg{display:flex;background:#000;border:1px solid #3D2612;border-radius:999px;padding:3px}
#dcTour .seg button{flex:1;border:none;background:none;color:#A8743F;font:inherit;font-size:14px;min-height:42px;border-radius:999px;cursor:pointer}
#dcTour .seg button[aria-pressed=true]{background:#C08E58;color:#000;font-weight:600}
#dcTour .sw{display:grid;grid-template-columns:repeat(7,1fr);justify-items:center}
#dcTour .sw button{width:44px;height:44px;padding:0;border:none;background:none;display:flex;align-items:center;justify-content:center;cursor:pointer}
#dcTour .sw span{width:30px;height:30px;border-radius:50%;transition:box-shadow .15s}
#dcTour .row{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:14px;color:#F2E6D8}
#dcTour .pm{display:flex;align-items:center;gap:8px}
#dcTour .pm button{width:44px;height:44px;border-radius:50%;border:1px solid #3D2612;background:none;color:#C08E58;font-size:20px;cursor:pointer}
#dcTour .pm button:disabled{opacity:.35}
#dcTour .pm b{font-family:'Chakra Petch',sans-serif;font-weight:400;font-size:17px;min-width:48px;text-align:center}
#dcTour .tip{position:fixed;width:min(280px,calc(100vw - 32px));box-sizing:border-box;background:#0B0704;border:1px solid #3D2612;border-radius:18px;padding:14px 16px 6px;opacity:0;transform:translateY(4px);transition:opacity .2s ease,transform .25s ${EASE};pointer-events:none}
#dcTour .tip.on{opacity:1;transform:none;pointer-events:auto}
#dcTour .tip .tail{position:absolute;width:12px;height:12px;background:#0B0704;border:1px solid #3D2612;transform:rotate(45deg);margin-left:-7px}
#dcTour .tip.below .tail{top:-7px;border-right:none;border-bottom:none}
#dcTour .tip.above .tail{bottom:-7px;border-left:none;border-top:none}
#dcTour .tip h3{margin:0;font-size:14px;font-weight:600;color:#C08E58}
#dcTour .tip p{margin:2px 0 0;font-size:14px;line-height:1.55;color:#F2E6D8}
#dcTour .tip .foot{margin-top:2px}
#dcTour .tip .n{font-size:12px}
#dcTour .tip .go{display:flex;align-items:center;gap:4px;background:none;border:none;color:#C08E58;font:inherit;font-size:14px;font-weight:600;min-height:40px;padding:0 0 0 2px;cursor:pointer}
#dcTour button:focus-visible{outline:2px solid #F2E6D8;outline-offset:2px}
@media (prefers-reduced-motion: reduce){#dcTour .ring,#dcTour .tip{transition:none}}`;

  let box = null, css = null, i = 0, timer = null;

  // the setup writes straight into the saved Settings, so the app behind changes at once
  function setLook(patch) {
    const inst = typeof screens !== 'undefined' && screens.Settings;
    if (inst) inst.setState(patch);
    else { const s = store('Settings') || { state: {} }; s.state = Object.assign(s.state || {}, patch); s.date = today(); store('Settings', s); }
    render();
    css.textContent = paint(RAW);
    controls();
  }
  // text size: Settings "size" 90–130; icons and buttons: "ui" 100–120
  const SIZES = [['size', 'حجم الخط', 90, 130], ['ui', 'حجم الأيقونات والأزرار', 100, 120]];
  function controls() {
    const x = box.querySelector('.x'), kind = STEPS[i].look;
    if (kind === 'size') {
      x.innerHTML = SIZES.map(([k, label, lo, hi]) => {
        const v = Number(setting(k, 100)) || 100;
        return '<div class="row"><span>' + label + '</span><span class="pm"><button data-k="' + k + '" data-d="-10" aria-label="تصغير ' + label + '"' + (v <= lo ? ' disabled' : '') + '>−</button>'
          + '<b dir="ltr">' + v + '%</b><button data-k="' + k + '" data-d="10" aria-label="تكبير ' + label + '"' + (v >= hi ? ' disabled' : '') + '>+</button></span></div>';
      }).join('');
      x.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => {
        const [k, , lo, hi] = SIZES.find((z) => z[0] === b.dataset.k);
        setLook({ [k]: Math.max(lo, Math.min(hi, (Number(setting(k, 100)) || 100) + Number(b.dataset.d))) });
      }));
    } else if (kind === 'look') {
      const mode = setting('light', false), light = window.dcIsLight ? window.dcIsLight() : !!mode, t = setting('theme', null) || { h: 31, s: 0.45, l: 0.55 };
      const P = (defs.Settings && defs.Settings.Component.PRESETS) || [['ذهبي', 31, 0.45, 0.55]];
      const hsl = (p) => 'hsl(' + p[1] + ', ' + Math.round(p[2] * 100) + '%, ' + Math.round(p[3] * 100) + '%)';
      const ring = light ? '#2B1E12' : '#F2E6D8', card = light ? '#F0E8DB' : '#0B0704';
      x.innerHTML = '<span class="lab">المظهر</span><div class="seg" role="group" aria-label="المظهر">'
        + '<button data-l="1" aria-label="فاتح" aria-pressed="' + (mode === true) + '"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><circle cx="12" cy="12" r="4.2"></circle><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"></path></svg></button><button data-l="a" aria-label="تلقائي حسب الوقت" aria-pressed="' + (mode === 'auto') + '"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><circle cx="12" cy="12" r="7.5"></circle><path d="M12 4.5a7.5 7.5 0 0 1 0 15z" fill="currentColor" stroke="none"></path></svg></button><button data-l="0" aria-label="داكن" aria-pressed="' + (mode !== true && mode !== 'auto') + '"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.3 6.3 0 0 0 10.5 10.5z"></path></svg></button></div>'
        + '<span class="lab">اللون الرئيسي</span><div class="sw" role="group" aria-label="اللون الرئيسي">'
        + P.map((p, k) => { const on = p[1] === t.h && p[2] === t.s; return '<button data-p="' + k + '" aria-label="' + p[0] + '" aria-pressed="' + on + '"><span style="background:' + hsl(p) + ';box-shadow:' + (on ? '0 0 0 2px ' + card + ', 0 0 0 4px ' + ring : 'none') + '"></span></button>'; }).join('') + '</div>';
      x.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => setLook({ light: b.dataset.l === 'a' ? 'auto' : b.dataset.l === '1' })));
      x.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { const p = P[+b.dataset.p]; setLook({ theme: { h: p[1], s: p[2], l: p[3] }, mapOpen: false }); }));
    } else x.innerHTML = '';
  }

  function start() {
    if (box) return;
    try { localStorage.setItem(KEY, '1'); } catch (e) {}
    css = document.createElement('style');
    css.textContent = paint(RAW);
    document.head.appendChild(css);
    box = document.createElement('div');
    box.id = 'dcTour'; box.setAttribute('dir', 'rtl'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'جولة التعريف');
    box.innerHTML = '<div class="ring off dark"></div>'
      + '<div class="card"><h2></h2><p></p><div class="x"></div><div class="foot"><button class="next"></button><span class="n" dir="ltr"></span><button class="skip">تخطي</button></div></div>'
      + '<div class="tip" role="status"><span class="tail"></span><h3></h3><p></p><div class="foot"><span class="n" dir="ltr"></span><button class="go"></button></div></div>';
    const next = () => (STEPS[i].last ? stop() : show(i + 1));
    box.querySelector('.next').addEventListener('click', next);
    box.querySelector('.go').addEventListener('click', next);
    box.querySelector('.skip').addEventListener('click', stop);
    document.body.appendChild(box);
    window.addEventListener('resize', place);
    show(0);
  }

  function stop() {
    clearTimeout(timer);
    window.removeEventListener('resize', place);
    if (box) box.remove(); if (css) css.remove();
    box = css = null;
    if (typeof go === 'function' && typeof current !== 'undefined' && current !== 'Home') go('Home');
  }

  // open the step's tab on its main view (Quran on the page, Dua and Tasbih on their list)
  function open(tab) {
    if (typeof go !== 'function') return;
    if (current !== tab) go(tab);
    const inst = typeof screens !== 'undefined' && screens[tab];
    if (!inst) return;
    if (tab === 'Quran' && inst.state.view !== 'read') inst.setState({ view: 'read', menu: false });
    if ((tab === 'Dua' || tab === 'Tasbih') && inst.back) inst.back();
  }

  function show(n) {
    const moving = STEPS[n].tab !== STEPS[i].tab;
    i = n;
    const st = STEPS[i], num = (i + 1) + ' / ' + STEPS.length;
    open(st.tab);
    const card = box.querySelector('.card'), tip = box.querySelector('.tip');
    if (st.at) {
      card.style.display = 'none';
      tip.classList.remove('on');
      tip.querySelector('h3').textContent = st.title;
      tip.querySelector('p').textContent = st.text;
      tip.querySelector('.n').textContent = num;
      tip.querySelector('.go').innerHTML = st.last ? 'تم' : 'التالي' + arrow(16);
    } else {
      card.style.display = '';
      card.classList.toggle('mid', !st.look);
      card.querySelector('h2').textContent = st.title;
      card.querySelector('p').textContent = st.text;
      card.querySelector('.n').textContent = num;
      card.querySelector('.next').innerHTML = 'متابعة' + arrow(20);
      controls();
    }
    clearTimeout(timer);
    // after a tab change, wait for its content to fade in before the circle moves there
    if (moving) timer = setTimeout(place, 240); else place();
  }

  function place() {
    if (!box) return;
    const st = STEPS[i], ring = box.querySelector('.ring'), tip = box.querySelector('.tip');
    const W = window.innerWidth, H = window.innerHeight;
    box.classList.toggle('light', window.dcIsLight ? window.dcIsLight() : !!setting('light', false));
    ring.classList.toggle('clear', !!st.look);
    ring.classList.toggle('dark', !st.at && !st.look);
    const el = typeof st.at === 'function' ? st.at() : st.at ? $(st.at) : null;
    const r = el && el.getBoundingClientRect();
    if (!r || !r.width) {
      ring.classList.add('off');
      Object.assign(ring.style, { top: H / 2 + 'px', left: W / 2 + 'px', width: '0px', height: '0px' });
      tip.classList.remove('on');
      return;
    }
    // a circle around the part (wide parts: around their start), a little larger than it
    const cy = r.top + r.height / 2, cx = st.start ? r.right - r.height / 2 : r.left + r.width / 2;
    const d = Math.min(st.start ? r.height : Math.max(r.width, r.height), 200) + 20;
    ring.classList.remove('off');
    Object.assign(ring.style, { top: (cy - d / 2) + 'px', left: (cx - d / 2) + 'px', width: d + 'px', height: d + 'px' });
    // the bubble sits under the circle (over it near the bottom), its tail pointing at the circle
    const below = cy < H * 0.6, tw = tip.offsetWidth, th = tip.offsetHeight;
    const left = Math.max(16, Math.min(W - 16 - tw, cx - tw / 2));
    tip.classList.toggle('below', below); tip.classList.toggle('above', !below);
    tip.style.left = left + 'px';
    tip.style.top = (below ? cy + d / 2 + 12 : cy - d / 2 - 12 - th) + 'px';
    tip.querySelector('.tail').style.left = Math.max(20, Math.min(tw - 20, cx - left)) + 'px';
    setTimeout(() => { if (box && STEPS[i] === st) tip.classList.add('on'); }, 300);
  }

  window.dcTour = () => { if (typeof go === 'function') go('Home'); setTimeout(start, 60); };

  // first launch: wait until the app has drawn, and never on top of the install sheet
  let done = false; try { done = !!localStorage.getItem(KEY); } catch (e) {}
  // only inside the installed app: Android and desktop report display-mode standalone, iPhone navigator.standalone
  const installed = !!window.DhikrApp || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  if (done || !installed) return;
  const wait = setInterval(() => {
    if (!document.querySelector('#app nav') || document.getElementById('dcMove')) return;
    clearInterval(wait);
    setTimeout(start, 600);
  }, 200);
})();
