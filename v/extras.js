/* Voyage extras: Arabic for the whole page, quick view for recruiters,
   a loading bar that changes its mind, a cookie banner with a real (virtual) cookie,
   a hidden bug hunt and a secret keyboard code. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ui = (k) => document.dispatchEvent(new CustomEvent('voyage:ui', { detail: k }));
  const ss = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* storage blocked */ } },
  };

  /* ---------- small toast, used by the extras ---------- */
  function toast(html, ms = 2800, cls = '') {
    const t = document.createElement('div');
    t.className = 'x-toast ' + cls; t.setAttribute('role', 'status'); t.innerHTML = html;
    document.body.appendChild(t);
    if (window.VOYAGE_I18N) VOYAGE_I18N.apply(t);
    requestAnimationFrame(() => t.classList.add('is-on'));
    setTimeout(() => { t.classList.remove('is-on'); setTimeout(() => t.remove(), 500); }, ms);
    return t;
  }

  /* ================= Arabic, right to left ================= */
  const AR = window.VOYAGE_AR || {};
  const norm = (x) => x.replace(/\s+/g, ' ').trim();
  const PATTERNS = [
    [/^Stop (\d+) \/ (\d+)$/, (m) => `المحطة ${m[1]} / ${m[2]}`],
    [/^Seen in (.+)$/, (m) => 'تجده في ' + (AR[m[1]] || m[1])],
    [/^Welcome aboard, (.+)\.$/, (m) => `أهلًا بك على متن الرحلة، ${m[1]}.`],
    [/^Skip \((\d+)\/10\)$/, (m) => `تخطَّ (${m[1]}/10)`],
    [/^Stuck at (\d+)%$/, (m) => `عالق عند ${m[1]}%`],
    [/^Bug (\d) of 3 fixed\.(.*)$/, (m) => `<b>تم إصلاح الخلل ${m[1]} من 3.</b>` + (AR[norm(m[2])] ? ' ' + AR[norm(m[2])] : '')],
    [/^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/, (m) => m[1] + ' ' + { Jan: 'يناير', Feb: 'فبراير', Mar: 'مارس', Apr: 'أبريل', May: 'مايو', Jun: 'يونيو', Jul: 'يوليو', Aug: 'أغسطس', Sep: 'سبتمبر', Oct: 'أكتوبر', Nov: 'نوفمبر', Dec: 'ديسمبر' }[m[2]]],
    [/^I used$/, () => 'استخدمت'], [/^is in$/, () => 'موجودة في'], [/^and$/, () => 'و'],
  ];
  const lookup = (t) => {
    if (AR[t] !== undefined) return AR[t];
    for (const [re, fn] of PATTERNS) { const m = t.match(re); if (m) return fn(m); }
    return null;
  };
  const SKIP = 'script, style, svg, canvas, textarea, input, .ic-bar, .demo, .site, .hero-name, .stop-name, .pass-code, .tags, .skill, .used-names, .lang-btn, kbd';
  const SIMPLE = new Set(['B', 'STRONG', 'I', 'EM', 'BR']);
  const textOrig = new Map();   // text node -> English text
  const htmlOrig = new Map();   // element -> English inner HTML
  const attrOrig = new Map();   // element -> {attr: English}
  let lang = 'en', busy = false;

  function trNode(n) {
    const raw = n.nodeValue, t = norm(raw);
    if (!t || !/[A-Za-z]/.test(t)) return;
    const v = lookup(t);
    if (v == null) return;
    if (!textOrig.has(n)) textOrig.set(n, raw);
    const lead = raw.match(/^\s*/)[0], tail = raw.match(/\s*$/)[0];
    n.nodeValue = lead + v.replace(/<[^>]+>/g, '') + tail;
  }
  function trAttrs(el) {
    for (const a of ['aria-label', 'placeholder', 'title']) {
      const v0 = el.getAttribute(a);
      if (!v0 || !/[A-Za-z]/.test(v0)) continue;
      const v = lookup(norm(v0));
      if (v == null) continue;
      const o = attrOrig.get(el) || {}; if (!(a in o)) o[a] = v0; attrOrig.set(el, o);
      el.setAttribute(a, v.replace(/<[^>]+>/g, ''));
    }
  }
  function translate(node) {
    if (node.nodeType === 3) { if (!node.parentElement || !node.parentElement.closest(SKIP)) trNode(node); return; }
    if (node.nodeType === 1 && node.matches('input') && !node.closest('.site')) trAttrs(node);
    if (node.nodeType !== 1 || node.matches(SKIP) || node.closest(SKIP)) return;
    trAttrs(node);
    // the intro lights up word by word, so its Arabic gets the same word spans
    if (node.classList.contains('intro-text')) {
      const v = lookup(norm(node.textContent));
      if (v != null) {
        if (!htmlOrig.has(node)) htmlOrig.set(node, node.innerHTML);
        const lit = node.querySelectorAll('.w.is-on').length, all = node.querySelectorAll('.w').length;
        const words = v.split(/(\s+)/);
        const k = all ? Math.round(lit / all * words.filter((w) => /\S/.test(w)).length) : 0;
        let i = 0;
        node.innerHTML = all ? words.map((w) => /^\s+$/.test(w) ? w : `<span class="w${i++ < k ? ' is-on' : ''}">${w}</span>`).join('') : v;
        return;
      }
    }
    // a short block whose children are only bold or italic words: translate it whole
    const kids = [...node.children];
    if (kids.length && kids.every((k) => SIMPLE.has(k.tagName) || k.classList.contains('term'))) {
      const v = lookup(norm(node.textContent));
      if (v != null) { if (!htmlOrig.has(node)) htmlOrig.set(node, node.innerHTML); node.innerHTML = v; return; }
    }
    for (const c of [...node.childNodes]) translate(c);
  }
  function restore() {
    for (const [el, h] of htmlOrig) if (el.isConnected) el.innerHTML = h;
    for (const [n, t] of textOrig) if (n.isConnected) n.nodeValue = t;
    for (const [el, o] of attrOrig) if (el.isConnected) for (const a in o) el.setAttribute(a, o[a]);
    htmlOrig.clear(); textOrig.clear(); attrOrig.clear();
  }
  const mo = new MutationObserver((list) => {
    if (lang !== 'ar' || busy) return;
    busy = true;
    for (const m of list) {
      if (m.type === 'characterData') translate(m.target);
      else if (m.type === 'attributes') { if (m.target.nodeType === 1 && !m.target.closest(SKIP)) trAttrs(m.target); }
      else if (m.target === document.body || m.target.tagName === 'MAIN') m.addedNodes.forEach(translate);
      else translate(m.target);
    }
    mo.takeRecords();
    busy = false;
  });
  const TITLE_EN = document.title;
  const langBtn = $('.lang-btn');
  // the big hero name: written in Arabic in the Arabic version, one piece per word so the letters stay joined
  const heroName = $('.hero-name');
  let heroEN = null;
  function nameFor(l) {
    if (!heroName) return;
    if (heroEN === null) heroEN = { html: heroName.innerHTML, label: heroName.getAttribute('aria-label') };
    if (l === 'ar') {
      heroName.innerHTML = '<span class="hl" aria-hidden="true"><span class="wd"><span class="ch" style="--i:0">ياسين</span></span></span> '
        + '<span class="hl hl-2" aria-hidden="true"><span class="wd"><span class="ch" style="--i:3">عبدالرحمن</span></span></span>';
      heroName.setAttribute('aria-label', 'ياسين عبدالرحمن');
      heroName.classList.add('is-ar');
    } else {
      heroName.innerHTML = heroEN.html;
      if (heroEN.label) heroName.setAttribute('aria-label', heroEN.label);
      heroName.classList.remove('is-ar');
    }
  }
  function setLang(l, save) {
    lang = l;
    busy = true;
    nameFor(l);
    if (l === 'ar') {
      root.lang = 'ar'; root.dir = 'rtl';
      translate(document.body);
      document.title = 'ياسين عبدالرحمن، مهندس برمجيات';
      mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label'] });
    } else {
      mo.disconnect();
      restore();
      root.lang = 'en'; root.dir = 'ltr';
      document.title = TITLE_EN;
    }
    busy = false;
    if (langBtn) {
      $('.lang-t', langBtn).textContent = l === 'ar' ? 'EN' : 'ع';
      langBtn.setAttribute('aria-label', l === 'ar' ? 'English' : 'العربية');
      langBtn.setAttribute('lang', l === 'ar' ? 'en' : 'ar');
    }
    if (save) { try { localStorage.setItem('voyage-lang', l); } catch (e) { /* storage blocked */ } }
    dispatchEvent(new Event('resize'));
  }
  window.VOYAGE_I18N = { apply: (el) => { if (lang === 'ar') { busy = true; translate(el); busy = false; } }, get lang() { return lang; } };
  // Switching language: a panel sweeps across the screen in the direction the new language reads,
  // the words change behind it, the page keeps its place, and the 3D world glides to its new side.
  const docTop = (el) => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };
  function keepPlace(fn) {
    const mid = scrollY + innerHeight / 2;
    const worlds = $$('.world');
    const w = worlds.find((el) => { const t = docTop(el); return mid >= t && mid < t + el.offsetHeight; }) || worlds[0];
    const ratio = w ? (mid - docTop(w)) / Math.max(w.offsetHeight, 1) : 0;
    fn();
    if (w) window.scrollTo({ top: Math.max(0, docTop(w) + ratio * w.offsetHeight - innerHeight / 2), behavior: 'instant' });
  }
  let switching = false;
  function switchLang() {
    if (switching) return;
    const to = lang === 'ar' ? 'en' : 'ar';
    if (reduceMotion) { keepPlace(() => setLang(to, true)); return; }
    switching = true;
    const wipe = document.createElement('div');
    wipe.className = 'lang-wipe ' + (to === 'ar' ? 'to-ar' : 'to-en');
    wipe.setAttribute('aria-hidden', 'true');
    wipe.innerHTML = `<div class="lw-in"><span class="lw-ring"></span><span class="lw-k">${to === 'ar' ? 'Switching to' : 'التبديل إلى'}</span><span class="lw-w" lang="${to}">${to === 'ar' ? 'العربية' : 'English'}</span></div>`;
    document.body.appendChild(wipe);
    ui('lang');
    // wait for the panel to cover the screen (its own transition end), so slow devices never see the swap
    const once = (pseudo, ms, fn) => {
      let done = false;
      const go = () => { if (done) return; done = true; wipe.removeEventListener('transitionend', on); fn(); };
      const on = (e) => { if (e.pseudoElement === pseudo && e.propertyName === 'transform') go(); };
      wipe.addEventListener('transitionend', on);
      setTimeout(go, ms);
    };
    requestAnimationFrame(() => requestAnimationFrame(() => {
      wipe.classList.add('is-in');
      once('::after', 1400, () => setTimeout(() => {
        keepPlace(() => setLang(to, true));
        wipe.classList.add('is-out');
        once('::before', 1400, () => { wipe.remove(); switching = false; });
      }, 220));
    }));
  }
  if (langBtn) langBtn.addEventListener('click', switchLang);
  let startLang = 'en';
  try { startLang = localStorage.getItem('voyage-lang') || 'en'; } catch (e) { /* storage blocked */ }
  const qp = new URLSearchParams(location.search).get('lang');
  if (qp === 'ar' || qp === 'en') startLang = qp;
  if (startLang === 'ar') setLang('ar', false);

  /* ================= quick view ================= */
  const quick = $('.quick');
  let lastFocus = null;
  function openQuick() {
    if (!quick) return;
    lastFocus = document.activeElement;
    quick.hidden = false;
    root.classList.add('quick-on');
    requestAnimationFrame(() => quick.classList.add('is-on'));
    quick.scrollTop = 0;
    setTimeout(() => $('.q-close', quick).focus({ preventScroll: true }), 50);
    if (location.hash !== '#quick') history.replaceState(null, '', '#quick');
    ui('open');
  }
  function closeQuick() {
    if (!quick || quick.hidden) return;
    quick.classList.remove('is-on');
    root.classList.remove('quick-on');
    setTimeout(() => { quick.hidden = true; }, reduceMotion ? 0 : 350);
    if (location.hash === '#quick') history.replaceState(null, '', location.pathname + location.search);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    ui('close');
  }
  $$('.quick-open').forEach((b) => b.addEventListener('click', openQuick));
  if (quick) {
    $$('.q-close', quick).forEach((b) => b.addEventListener('click', closeQuick));
    quick.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeQuick(); } });
  }
  if (location.hash === '#quick') {
    // straight to the quick view: the boarding pass is skipped for it
    const pw = $('.pass-wrap'); const skip = $('.pass-skip');
    const go = () => { if (pw && !pw.hidden && skip) skip.click(); openQuick(); };
    setTimeout(go, 400);
  }

  /* ================= loading bar that changes its mind ================= */
  const loader = $('.loader');
  if (loader) {
    const fill = $('.loader-fill', loader), lt = $('.loader-t', loader);
    const T = (en) => (lang === 'ar' && AR[en]) || en;
    const steps = reduceMotion
      ? [[0, 100, T('There we go.')], [500, -1]]
      : [[60, 78, T('Loading the trip…')], [1000, 31, T('Wait, wrong way…')], [1700, 100, T('There we go.')], [2700, -1]];
    const run = () => {
    loader.classList.add('is-on');
    steps.forEach(([t, w, txt]) => setTimeout(() => {
      if (w < 0) { loader.classList.add('is-done'); setTimeout(() => loader.remove(), 700); return; }
      loader.classList.toggle('is-back', w < parseFloat(fill.style.width || 0));
      fill.style.width = w + '%';
      if (txt) lt.textContent = txt;
    }, t));
    };
    if (document.readyState === 'complete') run(); else addEventListener('load', run, { once: true });
  }

  /* ================= cookie banner ================= */
  const cookie = $('.cookie');
  if (cookie && !ss.get('voyage-cookie')) {
    const show = () => {
      // one pop-up at a time: wait for the boarding pass, the quick view and the sound tip
      if ($('.pass-wrap:not([hidden])') || root.classList.contains('quick-on') || $('.sound-hint.is-on')) return setTimeout(show, 1500);
      cookie.hidden = false;
      requestAnimationFrame(() => cookie.classList.add('is-on'));
      // ignored for 20 seconds? it eats the cookie itself and leaves
      setTimeout(() => {
        if (cookie.hidden || ss.get('voyage-cookie')) return;
        ss.set('voyage-cookie', '1');
        const t = $('.cookie-t', cookie);
        t.innerHTML = '<b>No cookie?</b> Fine, I’ll eat it myself.';
        if (window.VOYAGE_I18N) VOYAGE_I18N.apply(t);
        $('.cookie-ok', cookie).hidden = true;
        setTimeout(() => { cookie.classList.remove('is-on'); setTimeout(() => { cookie.hidden = true; }, 500); }, 2600);
      }, 20000);
    };
    setTimeout(show, 7000);
    $('.cookie-ok', cookie).addEventListener('click', (e) => {
      ss.set('voyage-cookie', '1');
      const r = e.currentTarget.getBoundingClientRect();
      if (!reduceMotion) {
        const c = document.createElement('span');
        c.className = 'cookie-fly'; c.textContent = '🍪'; c.setAttribute('aria-hidden', 'true');
        c.style.left = r.left + r.width / 2 + 'px'; c.style.top = r.top + 'px';
        document.body.appendChild(c);
        setTimeout(() => c.remove(), 1700);
      }
      ui('boing');
      const t = $('.cookie-t', cookie);
      t.innerHTML = '<b>Here’s your cookie.</b> It’s virtual, so zero calories.';
      if (window.VOYAGE_I18N) VOYAGE_I18N.apply(t);
      e.currentTarget.hidden = true;
      setTimeout(() => { cookie.classList.remove('is-on'); setTimeout(() => { cookie.hidden = true; }, 500); }, 2600);
    });
  }

  /* ================= bug hunt ================= */
  const bugs = $$('.bug');
  let found = new Set((ss.get('voyage-bugs') || '').split(',').filter(Boolean));
  const NOTES = { 1: 'Two to go.', 2: 'One left. It’s near the end.', 3: '' };
  bugs.forEach((b) => {
    if (found.has(b.dataset.bug)) b.classList.add('is-fixed');
    b.addEventListener('click', () => {
      if (b.classList.contains('is-fixed')) return;
      b.classList.add('is-squash');
      setTimeout(() => b.classList.add('is-fixed'), 450);
      found.add(b.dataset.bug);
      ss.set('voyage-bugs', [...found].join(','));
      ui('tick');
      const n = found.size;
      if (n < 3) toast(`<b>Bug ${n} of 3 fixed.</b> ${NOTES[n]}`);
      else setTimeout(showBadge, 500);
    });
  });
  const badge = $('.badge');
  function showBadge() {
    if (!badge) return;
    badge.hidden = false;
    requestAnimationFrame(() => badge.classList.add('is-on'));
    $('.badge-ok', badge).focus({ preventScroll: true });
    ui('open');
    if (!reduceMotion) for (let i = 0; i < 18; i++) {
      const c = document.createElement('i');
      c.className = 'confetti'; c.setAttribute('aria-hidden', 'true');
      c.style.left = 50 + (Math.random() - 0.5) * 40 + 'vw';
      c.style.setProperty('--dx', (Math.random() - 0.5) * 300 + 'px');
      c.style.setProperty('--r', Math.random() * 720 + 'deg');
      c.style.background = ['#8FA8FF', '#FF8A3D', '#7CF29A', '#FFD23F', '#FF5D73'][i % 5];
      c.style.animationDelay = Math.random() * 0.3 + 's';
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 2200);
    }
  }
  if (badge) {
    const closeBadge = () => { badge.classList.remove('is-on'); setTimeout(() => { badge.hidden = true; }, 400); };
    $('.badge-ok', badge).addEventListener('click', closeBadge);
    badge.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeBadge(); });
  }

  /* ================= secret codes: ↑ ↑ ↓ ↓ flips the site, ↓ ↓ ↑ ↑ flips it back =================
     Every layer of the page (the 3D world, the header, pop-ups, the page itself) turns 180° around
     the centre of the screen, so the whole view turns as one picture. */
  const FLIP = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown'];
  const BACK = ['arrowdown', 'arrowdown', 'arrowup', 'arrowup'];
  let keys = [];
  let flipped = false, raf = 0;
  const hint = document.createElement('div');
  hint.className = 'flip-hint'; hint.setAttribute('role', 'status'); hint.hidden = true;
  hint.innerHTML = '<p class="fh-t"><b>Whoa, upside down!</b> To flip it back, press</p>'
    + '<p class="fh-keys" aria-label="down, down, up, up"><kbd>↓</kbd><kbd>↓</kbd><kbd>↑</kbd><kbd>↑</kbd></p>'
    + '<button type="button" class="fh-btn">Or just press here</button>';
  document.body.appendChild(hint);
  const layers = () => [...document.body.children].filter((el) => !el.matches('script, .flip-hint, .skip'));
  function place() {
    raf = 0;
    if (!flipped) return;
    const cx = innerWidth / 2, cy = innerHeight / 2;
    for (const el of layers()) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none') continue;
      let x, y;
      if (cs.position === 'fixed') { x = el.offsetLeft; y = el.offsetTop; }
      else { x = el.offsetLeft - scrollX; y = el.offsetTop - scrollY; }
      el.style.transformOrigin = `${cx - x}px ${cy - y}px`;
    }
  }
  const queue = () => { if (!raf) raf = requestAnimationFrame(place); };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  new MutationObserver(() => { if (flipped) queue(); }).observe(document.body, { childList: true });
  function flip(on) {
    if (on === flipped) return;
    flipped = on;
    if (on) place();
    root.classList.toggle('is-flipped', on);
    ui(on ? 'boing' : 'open');
    if (on) {
      hint.hidden = false;
      if (window.VOYAGE_I18N) VOYAGE_I18N.apply(hint);
      requestAnimationFrame(() => hint.classList.add('is-on'));
    } else {
      hint.classList.remove('is-on');
      setTimeout(() => { if (!flipped) hint.hidden = true; }, 400);
      setTimeout(() => { if (!flipped) layers().forEach((el) => { el.style.transformOrigin = ''; }); }, reduceMotion ? 0 : 1100);
    }
  }
  $('.fh-btn', hint).addEventListener('click', () => flip(false));
  const same = (a, b) => a.length === b.length && a.every((k, i) => k === b[i]);
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'Escape' && flipped) { flip(false); return; }
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) { keys = []; return; }
    const k = (e.key || '').toLowerCase();
    if (!k.startsWith('arrow')) { keys = []; return; }
    const now = performance.now();
    keys.push([k, now]);
    keys = keys.slice(-5);
    const four = keys.slice(-4);
    if (four.length < 4 || now - four[0][1] > 1500) return;
    // ordinary scrolling with the arrows: the code only counts after a short pause
    if (keys.length === 5 && four[0][1] - keys[0][1] < 500) return;
    const seq4 = four;
    const seq = seq4.map((x) => x[0]);
    if (!flipped && same(seq, FLIP)) { keys = []; flip(true); }
    else if (flipped && same(seq, BACK)) { keys = []; flip(false); }
  });

  /* ================= a note for curious developers ================= */
  try {
    console.log('%cHi, developer 👋', 'font: 700 16px sans-serif; color: #8FA8FF');
    console.log('Reading the code? I\u2019m looking for a software engineering role: yassin.freelance.eng@gmail.com\nPsst: press \u2191 \u2191 \u2193 \u2193 on the page.');
  } catch (e) { /* no console */ }

  if (/[?&]debug=1/.test(location.search)) window.__extras = { setLang, openQuick, closeQuick, flip, get flipped() { return flipped; }, get found() { return found.size; } };
})();
