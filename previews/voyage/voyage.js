/* ==========================================================
   Look 4: Voyage
   - a boarding pass to start (name is optional, stays in the browser)
   - one canvas behind the page draws a different world per stop
   - the page colours shift as you travel, with a warp between stops
   - route map, a read-out of where you are, optional sound
   - every project starts open; visitors can hide them
   ========================================================== */
(function () {
  const SELF = document.currentScript && document.currentScript.src || '';
  // filled in by the sound section further down
  let sound = { on: false, world() {}, open() {}, close() {}, ui() {}, depart() {}, play() {}, game() {} };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const smooth = reduceMotion ? 'auto' : 'smooth';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const lerp = (a, b, t) => a + (b - a) * t;
  const root = document.documentElement;

  /* ---------- colour helpers ---------- */
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join(''); };
  const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };

  /* ---------- split big titles into letters ---------- */
  function split(el) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((w) => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(' ')); return; }
            const wd = document.createElement('span');
            wd.className = 'wd';
            [...w].forEach((c) => { const ch = document.createElement('span'); ch.className = 'ch'; ch.style.setProperty('--i', i++); ch.textContent = c; wd.appendChild(ch); });
            frag.appendChild(wd);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    [...el.children].forEach((c) => c.setAttribute('aria-hidden', 'true'));
    walk(el);
    [...el.childNodes].forEach((c) => { if (c.nodeType === 1) c.setAttribute('aria-hidden', 'true'); });
  }
  $$('.hero-name, .stop-name').forEach(split);

  // The intro paragraph lights up word by word as you scroll past it.
  const intro = $('.intro-text');
  let introWords = [];
  if (intro && !reduceMotion) {
    const walk = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((w) => {
          if (!w) return;
          if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
          const s = document.createElement('span'); s.className = 'w'; s.textContent = w; frag.appendChild(s);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) walk(n);
    });
    walk(intro);
    introWords = $$('.w', intro);
  }

  /* ---------- boarding pass ---------- */
  const passWrap = $('.pass-wrap');
  const welcome = $('.welcome');
  let savedName = '';
  try { savedName = localStorage.getItem('voyage-name') || ''; } catch (e) { /* storage blocked */ }
  function greet() {
    if (!welcome) return;
    welcome.textContent = savedName ? `Welcome aboard, ${savedName}.` : '';
  }
  function ready() { root.classList.add('is-ready'); document.body.classList.add('is-ready'); }
  let seen = false;
  try { seen = sessionStorage.getItem('voyage-pass') === '1'; } catch (e) { /* storage blocked */ }
  const fromLink = location.hash && location.hash.length > 1;
  if (passWrap && !seen && !fromLink) {
    const nameIn = $('.pass-name');
    const d = new Date();
    $('.pass-date').textContent = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    $('.pass-seat').textContent = (1 + Math.floor(Math.random() * 30)) + 'ABCDEF'[Math.floor(Math.random() * 6)];
    $('.pass-stub-t').textContent = 'YA 2026 · ' + $('.pass-seat').textContent;
    if (savedName) nameIn.value = savedName;
    passWrap.hidden = false;
    root.classList.add('modal-open');
    const lastFocus = document.activeElement;
    setTimeout(() => nameIn.focus({ preventScroll: true }), 400);
    const close = (board) => {
      if (board) {
        savedName = nameIn.value.trim().slice(0, 24);
        try { if (savedName) localStorage.setItem('voyage-name', savedName); else localStorage.removeItem('voyage-name'); } catch (e) { /* storage blocked */ }
        passWrap.classList.add('is-board');
        warp(1.2);
        sfx('board');
      }
      try { sessionStorage.setItem('voyage-pass', '1'); } catch (e) { /* storage blocked */ }
      passWrap.classList.add('is-gone');
      root.classList.remove('modal-open');
      greet();
      ready();
      setTimeout(() => { passWrap.hidden = true; }, 800);
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    };
    $('.pass-board').addEventListener('click', () => close(true));
    $('.pass-skip').addEventListener('click', () => close(false));
    nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') close(true); });
    passWrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close(false);
      if (e.key === 'Tab') {   // keep focus inside the pass
        const f = $$('input, button', passWrap);
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
  } else {
    greet();
    requestAnimationFrame(ready);
  }

  /* ---------- project stops: closed until you press the name ---------- */
  const stops = $$('.stop');
  const isOpen = (stop) => $('.stop-open', stop).getAttribute('aria-expanded') === 'true';
  function setOpen(stop, open, instant, at) {
    const btn = $('.stop-open', stop), body = $('.stop-body', stop);
    if (open === isOpen(stop)) return;
    const name = stop.dataset.label;
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', (open ? 'Close the ' : 'Open the ') + name + ' project');
    $('.cue-t', btn).textContent = open ? 'Press to close' : 'Press to open the project';
    stop.classList.toggle('is-open', open);
    const fast = instant || reduceMotion;
    if (open) {
      body.hidden = false;
      dispatchEvent(new Event('resize'));   // let the demos measure themselves again
      if (!fast) {
        // a portal opens from where you pressed, then the details arrive one by one
        const r = btn.getBoundingClientRect();
        const x = at ? at.x : r.left + 80, y = at ? at.y : r.top + r.height / 2;
        const portal = document.createElement('div');
        portal.className = 'portal';
        document.body.appendChild(portal);
        const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 40;
        const pa = portal.animate([
          { clipPath: `circle(0px at ${x}px ${y}px)`, opacity: 1 },
          { clipPath: `circle(${R}px at ${x}px ${y}px)`, opacity: 1, offset: 0.55 },
          { clipPath: `circle(${R}px at ${x}px ${y}px)`, opacity: 0 },
        ], { duration: 1500, easing: 'cubic-bezier(.65,0,.35,1)' });
        pa.onfinish = () => portal.parentNode && portal.parentNode.removeChild(portal);
        body.animate([
          { opacity: 0, transform: 'perspective(1200px) rotateX(14deg) translateY(60px) scale(.94)', filter: 'blur(10px)' },
          { opacity: 1, transform: 'none', filter: 'blur(0)' },
        ], { duration: 1100, delay: 650, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
        $$('.stop-desc, .pa > div, .meta > div, .stop-links, .like, .stop-demo', body).forEach((el, k) => el.animate([
          { opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'none' },
        ], { duration: 800, delay: 850 + k * 70, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }));
        warp(1.1);
        if (window.VOYAGE && VOYAGE.onOpen) VOYAGE.onOpen(worldIndex(stop), true);
        sound.open(stop.id);
        // bring the details into view once the portal has passed
        setTimeout(() => {
          const t = body.getBoundingClientRect().top;
          if (t > innerHeight * 0.55) scrollTo({ top: scrollY + t - innerHeight * 0.3, behavior: smooth });
        }, 700);
      }
    } else if (fast) {
      body.hidden = true;
    } else {
      if (window.VOYAGE && VOYAGE.onOpen) VOYAGE.onOpen(worldIndex(stop), false);
      sound.close(stop.id);
      const an = body.animate([
        { opacity: 1, transform: 'none', filter: 'blur(0)' },
        { opacity: 0, transform: 'translateY(30px) scale(.97)', filter: 'blur(8px)' },
      ], { duration: 420, easing: 'cubic-bezier(.5,0,.75,0)' });
      an.onfinish = () => { if (!isOpen(stop)) body.hidden = true; measure(); };
    }
    syncAll();
    setTimeout(measure, 1300);
  }
  const worldIndex = (el) => $$('.world').indexOf(el);
  stops.forEach((stop) => {
    $('.stop-open', stop).addEventListener('click', (e) => setOpen(stop, !isOpen(stop), false, e.detail ? { x: e.clientX, y: e.clientY } : null));
    $('.stop-close', stop).addEventListener('click', () => {
      setOpen(stop, false);
      const top = stop.getBoundingClientRect().top;
      if (top < 0) setTimeout(() => stop.scrollIntoView({ behavior: 'auto', block: 'start' }), 430);
    });
  });
  const allTog = $('.all-tog');
  function syncAll() {
    if (!allTog) return;
    const anyOpen = stops.some(isOpen);
    allTog.textContent = anyOpen ? 'Close all projects' : 'Open all projects';
    allTog.setAttribute('aria-pressed', String(anyOpen));
  }
  if (allTog) allTog.addEventListener('click', () => {
    const open = !stops.some(isOpen);
    stops.forEach((s) => setOpen(s, open, true));
    sound.ui(open ? 'open' : 'close');
    measure();
  });
  document.addEventListener('portfolio:go', (e) => {
    const stop = stops.find((s) => s.id === e.detail);
    if (!stop) return;
    e.preventDefault();
    setOpen(stop, true, true);
    requestAnimationFrame(() => stop.scrollIntoView({ behavior: smooth, block: 'start' }));
  });

  /* ---------- Start the trip: a slow, smooth departure ---------- */
  function glide(toY, ms) {
    const from = scrollY, d = toY - from, t0 = performance.now();
    const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    root.classList.add('is-gliding');
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      scrollTo(0, from + d * ease(t));
      if (t < 1) requestAnimationFrame(step); else root.classList.remove('is-gliding');
    };
    requestAnimationFrame(step);
  }
  $$('.hero-cta a[href="#recrify"]').forEach((a) => a.addEventListener('click', (e) => {
    if (reduceMotion) return;
    e.preventDefault();
    const y = $('#recrify').getBoundingClientRect().top + scrollY;
    sound.depart();
    warp(1.4);
    root.classList.add('is-departing');
    setTimeout(() => root.classList.remove('is-departing'), 1700);
    setTimeout(() => glide(y, 3400), 500);
    history.replaceState(null, '', '#recrify');
  }));

  /* ---------- workshop: design a website (same playground as Studio) ---------- */
  const site = $('.site');
  if (site) {
    const bizIn = $('.biz'), tagIn = $('.tag');
    const sH = $('.s-h', site), sLogo = $('.s-logo', site), sP = $('.s-p', site), sUrl = $('.site-url', site);
    const tell = (what) => {
      document.dispatchEvent(new CustomEvent('voyage:play', { detail: { what, color: getComputedStyle(site).getPropertyValue('--a').trim(), mood: site.dataset.mood, layout: site.dataset.layout, font: site.dataset.font, radius: parseFloat(radius.value) } }));
      sound.play(what);
    };
    const popSite = () => {
      if (reduceMotion) return;
      site.classList.remove('is-pop'); void site.offsetWidth; site.classList.add('is-pop');
    };
    const applyText = () => {
      const name = bizIn.value.trim() || 'Your business';
      sH.textContent = name;
      sLogo.textContent = name;
      sP.textContent = tagIn.value.trim() || '\u00a0';
      const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');
      sUrl.textContent = (slug || 'yourbusiness') + '.com';
    };
    bizIn.addEventListener('input', () => { applyText(); tell('type'); });
    tagIn.addEventListener('input', () => { applyText(); tell('type'); });
    const setChip = (group, value) => {
      $$('.chip', group).forEach((c) => { const on = c.dataset.v === value; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); });
      site.dataset[group.dataset.k] = value;
    };
    $$('.chips[data-k]', $('.play')).forEach((g) => $$('.chip', g).forEach((c) => c.addEventListener('click', () => { setChip(g, c.dataset.v); popSite(); tell(g.dataset.k); })));
    const sws = $$('.sw', $('.play'));
    const setColor = (c) => {
      sws.forEach((s) => { const on = s.dataset.c === c; s.classList.toggle('is-on', on); s.setAttribute('aria-pressed', String(on)); });
      site.style.setProperty('--a', c);
    };
    sws.forEach((s) => s.addEventListener('click', () => { setColor(s.dataset.c); tell('color'); }));
    const radius = $('.radius');
    radius.addEventListener('input', () => { site.style.setProperty('--r', radius.value + 'px'); tell('radius'); });
    const rtl = $('.rtl');
    rtl.addEventListener('click', () => {
      const ar = rtl.getAttribute('aria-pressed') !== 'true';
      rtl.setAttribute('aria-pressed', String(ar));
      site.setAttribute('dir', ar ? 'rtl' : 'ltr');
      $$('[data-en]', site).forEach((el) => { el.textContent = ar ? el.dataset.ar : el.dataset.en; });
      popSite(); tell('rtl');
    });
    const pick = (a) => a[(Math.random() * a.length) | 0];
    $('.shuffle').addEventListener('click', () => {
      $$('.chips[data-k]', $('.play')).forEach((g) => setChip(g, pick($$('.chip', g)).dataset.v));
      setColor(pick(sws).dataset.c);
      radius.value = pick([0, 6, 14, 22, 28]);
      site.style.setProperty('--r', radius.value + 'px');
      popSite(); tell('shuffle');
    });
    applyText();
  }

  /* ---------- pressing the name flies the camera back to the start ---------- */
  const veil = document.createElement('div');
  veil.className = 'home-veil';
  veil.setAttribute('aria-hidden', 'true');
  veil.innerHTML = '<span>Returning to departure</span>';
  document.body.appendChild(veil);
  $$('.brand[href="#top"]').forEach((a) => a.addEventListener('click', (e) => {
    if (reduceMotion || scrollY < 40) return;
    e.preventDefault();
    sound.home && sound.home();
    warp(1.5);
    root.classList.add('is-flying-home');
    const span = Math.max(1, current);
    const ms = Math.min(4200, 1600 + span * 260);
    if (window.VOYAGE && VOYAGE.flyHome) VOYAGE.flyHome(ms);
    setTimeout(() => { scrollTo(0, 0); }, 520);
    setTimeout(() => {
      root.classList.remove('is-flying-home');
      $$('.hero-name .ch').forEach((c) => c.animate([{ transform: 'translateY(110%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 900, delay: (+c.style.getPropertyValue('--i') || 0) * 30, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }));
    }, ms - 300);
    history.replaceState(null, '', '#top');
  }));

  // Titles slide in when a stop comes into view; steps fade in.
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }), { threshold: 0.15 });
    stops.forEach((s) => io.observe(s));
    $$('.steps').forEach((s) => io.observe(s));
  } else {
    stops.forEach((s) => s.classList.add('is-in'));
    $$('.steps').forEach((s) => s.classList.add('is-in'));
  }

  /* ---------- skills: highlight the projects that used one ---------- */
  const usedNames = $$('.used-names li');
  document.addEventListener('portfolio:skill', (e) => usedNames.forEach((n) => n.classList.toggle('is-hot', e.detail.includes(n.dataset.id))));

  /* ---------- worlds, route and read-out ---------- */
  const worlds = $$('.world');
  const routeLinks = $$('.route a');
  const hudN = $('.hud-n'), hudName = $('.hud-name'), hudDist = $('.hud-dist');
  const top = $('.top');
  let tops = [];
  function measure() {
    // layout positions, so a flipped page (rotated layers) still measures right
    const docTop = (el) => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };
    tops = worlds.map((w) => ({ top: docTop(w), h: w.offsetHeight }));
  }
  let current = -1;
  function setWorld(i, instant) {
    if (i === current) return;
    const prevIndex = current;
    current = i;
    const w = worlds[i].dataset;
    root.style.setProperty('--bg', w.bg);
    root.style.setProperty('--text', w.fg);
    root.style.setProperty('--accent', w.ac);
    root.style.setProperty('--accent-ink', w.bg);
    root.style.setProperty('--muted', mix(w.fg, w.bg, 0.34));
    root.style.setProperty('--dim', mix(w.fg, w.bg, 0.55));
    root.style.setProperty('--demo-bg', mix(w.bg, w.fg, 0.06));
    root.style.setProperty('--demo-bg-2', mix(w.bg, '#000000', 0.3));
    root.style.setProperty('--d-accent', w.ac);
    root.style.setProperty('--d-accent2', mix(w.ac, '#ffffff', 0.45));
    root.style.setProperty('--d-grid', mix(w.bg, w.fg, 0.1));
    root.style.setProperty('--game-board', mix(w.bg, '#000000', 0.3));
    root.dataset.theme = 'dark';   // tells the demos and the game to read the new colours
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = w.bg;
    scenes.set(w.scene, w);
    routeLinks.forEach((a, k) => {
      const on = a.dataset.k === worlds[i].id;
      a.classList.toggle('is-on', on);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    const ri = routeLinks.findIndex((a) => a.dataset.k === worlds[i].id);
    routeLinks.forEach((a, k) => a.classList.toggle('is-past', k < ri));
    const rl = $('.route ol');
    if (rl && ri >= 0) rl.style.setProperty('--rp', ri / (routeLinks.length - 1));
    if (hudN && ri >= 0) hudN.textContent = String(ri).padStart(2, '0');
    if (hudName) hudName.textContent = worlds[i].dataset.label || '';
    if (!instant && prevIndex !== -1) { warp(0.9); sfx('whoosh'); }
    sound.world(worlds[i].id);
  }

  let lastY = scrollY, dist = 0;
  function onScroll() {
    const y = scrollY, vh = innerHeight;
    dist += Math.abs(y - lastY) / 18;
    lastY = y;
    if (hudDist) hudDist.textContent = Math.round(dist).toLocaleString('en-US');
    top.classList.toggle('is-scrolled', y > 30);
    // The world that covers the middle of the screen is the current one.
    const mid = y + vh * 0.5;
    let i = 0;
    for (let k = 0; k < tops.length; k++) if (tops[k].top <= mid) i = k;
    setWorld(i);
    const t = tops[i];
    // the last world can't scroll all the way past the middle of the screen,
    // so its progress counts up to the bottom of the page instead (its drawing finishes there)
    const maxMid = Math.max(document.documentElement.scrollHeight - vh, 0) + vh * 0.5;
    if (t) scene.p = clamp((mid - t.top) / Math.max(Math.min(t.h, maxMid - t.top), 1), 0, 1);
    // at the very bottom the last world is always finished, whatever the browser's toolbars did to the height
    if (i === tops.length - 1 && mid >= maxMid - 6) scene.p = 1;
    scene.v = 0;
    if (introWords.length) {
      if (!introWords[0].isConnected) introWords = $$('.w', intro);   // the language switch rebuilt the words
      const r = intro.getBoundingClientRect();
      const p = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35), 0, 1);
      const n = Math.round(p * introWords.length);
      introWords.forEach((w, k) => w.classList.toggle('is-on', k < n));
    }
  }

  /* ---------- the canvas behind everything ---------- */
  const cv = $('.world-canvas');
  // in Arabic the text is on the right, so the drawings move to the left
  const side = (f) => (document.documentElement.dir === 'rtl' ? 1 - f : f);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  const scene = { p: 0, name: 'tunnel', prev: null, fade: 1, t: 0, warp: 0, mx: 0, my: 0, tmx: 0, tmy: 0 };
  const scenes = new Map();
  function resize() {
    DPR = Math.min(devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    build();
    measure();
    onScroll();
  }

  // Things each world draws, made once per size.
  let stars = [], cards = [], dice = [], nodes = [], consts = [];
  function rand(a, b) { return a + Math.random() * (b - a); }
  function build() {
    const n = W < 700 ? 260 : 520;
    stars = Array.from({ length: n }, () => ({ x: rand(-1, 1), y: rand(-1, 1), z: Math.random(), s: rand(0.4, 1.4) }));
    cards = Array.from({ length: W < 700 ? 10 : 18 }, (_, i) => ({ x: Math.random(), y: Math.random(), z: rand(0.3, 1), r: rand(-0.3, 0.3), hot: i % 5 === 0, sc: Math.round(rand(52, 98)) }));
    dice = Array.from({ length: W < 700 ? 6 : 11 }, () => ({ x: Math.random(), y: Math.random(), z: rand(0.4, 1), a: rand(0, 6), b: rand(0, 6), va: rand(-0.6, 0.6), vb: rand(-0.6, 0.6), face: 1 + Math.floor(Math.random() * 6) }));
    nodes = Array.from({ length: W < 700 ? 34 : 64 }, () => ({ x: Math.random(), y: Math.random(), vx: rand(-0.012, 0.012), vy: rand(-0.012, 0.012), hot: Math.random() < 0.18 }));
    consts = Array.from({ length: W < 700 ? 90 : 170 }, () => ({ x: Math.random(), y: Math.random(), s: rand(0.3, 1.6), tw: rand(0, 6) }));
  }

  /* each world: draw(w, alpha) */
  const DRAW = {
    tunnel(w, al, fast) {
      const cx = W / 2 + scene.mx * 40, cy = H / 2 + scene.my * 30;
      const speed = (fast ? 0.02 : 0.0025) + scene.warp * 0.05;
      for (const s of stars) {
        s.z -= speed;
        if (s.z <= 0.02) { s.z = 1; s.x = rand(-1, 1); s.y = rand(-1, 1); }
        const k = 1 / s.z;
        const x = cx + s.x * W * 0.5 * k * 0.6, y = cy + s.y * H * 0.5 * k * 0.6;
        if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
        const r = s.s * (1 - s.z) * 2.2;
        const a = al * (1 - s.z) * 0.95;
        if (scene.warp > 0.05) {
          const k2 = 1 / (s.z + speed * 6);
          const x2 = cx + s.x * W * 0.5 * k2 * 0.6, y2 = cy + s.y * H * 0.5 * k2 * 0.6;
          ctx.strokeStyle = rgba(w.ac, a); ctx.lineWidth = Math.max(r, 0.6);
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
        } else {
          ctx.fillStyle = rgba(s.s > 1.2 ? w.ac : w.fg, a);
          ctx.fillRect(x - r / 2, y - r / 2, r, r);
        }
      }
      // A faint ring in the middle, like the mouth of a tunnel.
      ctx.strokeStyle = rgba(w.ac, al * 0.12); ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const rr = ((scene.t * 30 + i * 90) % 540) * Math.max(W, H) / 900;
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
      }
    },
    papers(w, al) {
      const t = scene.t;
      for (const c of cards) {
        const x = c.x * W + Math.sin(t * 0.2 * c.z + c.y * 9) * 30 * c.z + scene.mx * 60 * c.z;
        const y = ((c.y * (H + 300) - scene.p * 500 * c.z - t * 10 * c.z) % (H + 300) + H + 300) % (H + 300) - 150 + scene.my * 40 * c.z;
        const cw = 150 * c.z + 40, ch = cw * 1.25;
        ctx.save(); ctx.translate(x, y); ctx.rotate(c.r + Math.sin(t * 0.3 + c.x * 7) * 0.05);
        ctx.globalAlpha = al * (0.18 + c.z * 0.32);
        ctx.fillStyle = mix(w.bg, w.fg, 0.07); ctx.strokeStyle = rgba(c.hot ? w.ac : w.fg, 0.4); ctx.lineWidth = 1;
        roundRect(-cw / 2, -ch / 2, cw, ch, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = rgba(w.fg, 0.35);
        for (let l = 0; l < 6; l++) ctx.fillRect(-cw / 2 + 12, -ch / 2 + 34 + l * 12 * c.z + l * 4, (cw - 24) * (l % 3 === 2 ? 0.6 : 1), 3);
        ctx.fillStyle = c.hot ? w.ac : rgba(w.fg, 0.5);
        ctx.font = `700 ${Math.round(12 + 8 * c.z)}px "IBM Plex Mono", monospace`;
        ctx.fillText(c.sc + '%', -cw / 2 + 12, -ch / 2 + 22);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
    dice(w, al) {
      const t = scene.t;
      for (const d of dice) {
        d.a += d.va * 0.016 * (1 + scene.warp * 6); d.b += d.vb * 0.016 * (1 + scene.warp * 6);
        const x = d.x * W + scene.mx * 50 * d.z;
        const y = ((d.y * (H + 200) - scene.p * 300 * d.z + Math.sin(t * 0.4 + d.x * 10) * 20) % (H + 200) + H + 200) % (H + 200) - 100;
        drawCube(x, y, 36 + d.z * 46, d.a, d.b, w, al * (0.35 + d.z * 0.5));
      }
    },
    globe(w, al) {
      const R = Math.min(W, H) * 0.42;
      const cx = W * (W < 860 ? 0.5 : side(0.72)) + scene.mx * 30, cy = H * 0.52 + scene.my * 20;
      const rot = scene.t * 0.12 + scene.p * 2;
      // a dotted globe, for the countries the job search covers
      ctx.fillStyle = rgba(w.fg, al * 0.5);
      for (let la = -80; la <= 80; la += 10) {
        const lr = Math.cos(la * Math.PI / 180), ly = Math.sin(la * Math.PI / 180);
        const steps = Math.max(6, Math.round(36 * lr));
        for (let k = 0; k < steps; k++) {
          const lo = k / steps * Math.PI * 2 + rot;
          const z = Math.cos(lo) * lr;
          if (z < -0.05) continue;
          ctx.globalAlpha = al * (0.2 + z * 0.6);
          ctx.fillRect(cx + Math.sin(lo) * lr * R - 1, cy - ly * R - 1, 2, 2);
        }
      }
      ctx.globalAlpha = 1;
      // links between job boards, moving across the screen
      for (const n of nodes) {
        n.x += n.vx * 0.016; n.y += n.vy * 0.016;
        if (n.x < 0 || n.x > 1) n.vx *= -1;
        if (n.y < 0 || n.y > 1) n.vy *= -1;
      }
      const L = W < 700 ? 110 : 150;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i]; const ax = a.x * W, ay = a.y * H;
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j]; const dx = ax - b.x * W, dy = ay - b.y * H;
          const d = Math.hypot(dx, dy);
          if (d < L) { ctx.strokeStyle = rgba(a.hot || b.hot ? w.ac : w.fg, al * (1 - d / L) * 0.3); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(b.x * W, b.y * H); ctx.stroke(); }
        }
        ctx.fillStyle = rgba(a.hot ? w.ac : w.fg, al * (a.hot ? 0.9 : 0.4));
        ctx.beginPath(); ctx.arc(ax, ay, a.hot ? 3 : 1.6, 0, Math.PI * 2); ctx.fill();
      }
    },
    wave(w, al) {
      const t = scene.t;
      const bars = W < 700 ? 60 : 120;
      const bw = W / bars;
      const cy = H * 0.5;
      for (let i = 0; i < bars; i++) {
        const u = i / bars;
        const amp = (Math.sin(u * 14 + t * 2.2) * 0.5 + Math.sin(u * 37 - t * 3.1) * 0.3 + Math.sin(u * 5 + t * 0.7) * 0.2) * 0.5 + 0.5;
        const h = (0.08 + amp * 0.5) * H * (0.6 + scene.p * 0.4);
        // every so often a word is bleeped: that bar turns yellow and flat
        const bleep = Math.floor((u * 10 + t * 0.35)) % 7 === 0;
        ctx.fillStyle = bleep ? rgba(w.ac, al * 0.5) : rgba(w.fg, al * 0.13);
        const hh = bleep ? H * 0.06 : h;
        ctx.fillRect(i * bw + bw * 0.2, cy - hh / 2, bw * 0.6, hh);
      }
      ctx.fillStyle = rgba(w.ac, al * 0.8);
      ctx.fillRect(((t * 0.08) % 1) * W, cy - H * 0.32, 2, H * 0.64);
    },
    graph(w, al) {
      const t = scene.t;
      const n = W < 700 ? 18 : 34;
      const gw = W / n;
      ctx.strokeStyle = rgba(w.fg, al * 0.07); ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(0, H * i / 8); ctx.lineTo(W, H * i / 8); ctx.stroke(); }
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const v = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(i * 0.7 + t * 0.9)) * (0.5 + 0.5 * Math.sin(i * 0.23 - t * 0.4));
        const grow = clamp(scene.p * 1.6 - i / n * 0.4, 0, 1);
        const bh = v * H * 0.7 * grow;
        ctx.fillStyle = rgba(w.ac, al * (0.08 + 0.22 * v));
        ctx.fillRect(i * gw + 3, H - bh, gw - 6, bh);
        const y = H - bh - 6;
        if (i === 0) ctx.moveTo(i * gw + gw / 2, y); else ctx.lineTo(i * gw + gw / 2, y);
      }
      ctx.strokeStyle = rgba(w.ac, al * 0.7); ctx.lineWidth = 2; ctx.stroke();
    },
    grid(w, al) {
      // a floor of lines running to the horizon
      const hz = H * 0.42 + scene.my * 20;
      const cx = W / 2 + scene.mx * 60;
      ctx.strokeStyle = rgba(w.ac, al * 0.28); ctx.lineWidth = 1;
      for (let i = -20; i <= 20; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 6, hz); ctx.lineTo(cx + i * W * 0.18, H + 40); ctx.stroke(); }
      const off = (scene.t * 0.35 + scene.p * 4) % 1;
      for (let i = 0; i < 18; i++) {
        const z = (i + 1 - off) / 18;
        const y = hz + (H - hz) * Math.pow(z, 2.2);
        ctx.strokeStyle = rgba(w.ac, al * 0.35 * z);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      const g = ctx.createLinearGradient(0, hz - 140, 0, hz + 10);
      g.addColorStop(0, rgba(w.ac, 0)); g.addColorStop(1, rgba(w.ac, al * 0.16));
      ctx.fillStyle = g; ctx.fillRect(0, hz - 140, W, 150);
    },
    rings(w, al) {
      // three orbits for the three steps; a planet moves along each
      const cx = W * (W < 860 ? 0.5 : side(0.75)) + scene.mx * 30, cy = H * 0.5 + scene.my * 20;
      const base = Math.min(W, H) * 0.14;
      for (let i = 0; i < 3; i++) {
        const R = base * (i + 1.2);
        ctx.strokeStyle = rgba(w.fg, al * 0.14); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.42, -0.35, 0, Math.PI * 2); ctx.stroke();
        const a = scene.t * (0.5 - i * 0.12) + i * 2 + scene.p * 3;
        const px = cx + Math.cos(a) * R * Math.cos(-0.35) - Math.sin(a) * R * 0.42 * Math.sin(-0.35);
        const py = cy + Math.cos(a) * R * Math.sin(-0.35) + Math.sin(a) * R * 0.42 * Math.cos(-0.35);
        ctx.fillStyle = rgba(w.ac, al * 0.9);
        ctx.beginPath(); ctx.arc(px, py, 5 + i * 2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(w.ac, al * 0.12);
        ctx.beginPath(); ctx.arc(px, py, 18 + i * 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = rgba(w.fg, al * 0.8);
      ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
      DRAW.tunnel.call(null, w, al * 0.4, false, true);
    },
    stars(w, al) {
      // a quiet star map; nearby stars join into constellations
      const t = scene.t;
      const pts = consts.map((s) => ({ x: s.x * W + scene.mx * 20 * s.s, y: ((s.y * H - scene.p * 120 * s.s) % H + H) % H, s }));
      ctx.strokeStyle = rgba(w.fg, al * 0.09); ctx.lineWidth = 1;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        if (d < 70) { ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke(); }
      }
      for (const p of pts) {
        const a = al * (0.3 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.4 + p.s.tw)));
        ctx.fillStyle = rgba(w.fg, a);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s.s, 0, Math.PI * 2); ctx.fill();
      }
    },
    arrive(w, al) {
      // the route draws the letters Y and A, then the trip is over
      const s = Math.min(W, H) * (W < 700 ? 0.5 : 0.62);
      const ox = W * (W < 860 ? 0.5 : side(0.7)) - s / 2, oy = H * 0.5 - s * 0.38;
      const Y = [[0, 0], [0.22, 0.38], [0.44, 0], [0.22, 0.38], [0.22, 0.76]];
      const A = [[0.56, 0.76], [0.78, 0], [1, 0.76], [0.89, 0.38], [0.67, 0.38]];
      const prog = clamp(scene.p * 1.5 + 0.15, 0, 1);
      [Y, A].forEach((path, pi) => {
        const pp = clamp(prog * 2 - pi * 0.7, 0, 1);
        const seg = path.length - 1;
        ctx.strokeStyle = rgba(w.ac, al * 0.4); ctx.lineWidth = Math.max(2, s * 0.012); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.setLineDash([2, 10]);
        ctx.beginPath();
        let end = null;
        for (let k = 0; k < seg; k++) {
          const f = clamp(pp * seg - k, 0, 1);
          if (f <= 0) break;
          const [x1, y1] = path[k], [x2, y2] = path[k + 1];
          const ex = lerp(x1, x2, f), ey = lerp(y1, y2, f);
          if (k === 0) ctx.moveTo(ox + x1 * s, oy + y1 * s);
          ctx.lineTo(ox + ex * s, oy + ey * s);
          end = [ox + ex * s, oy + ey * s];
        }
        ctx.stroke(); ctx.setLineDash([]);
        path.forEach(([x, y], k) => {
          if (pp * seg < k - 0.01) return;
          ctx.fillStyle = rgba(w.fg, al * 0.6);
          ctx.beginPath(); ctx.arc(ox + x * s, oy + y * s, 3, 0, Math.PI * 2); ctx.fill();
        });
        if (end && pp < 1) { ctx.fillStyle = w.ac; ctx.globalAlpha = al; ctx.beginPath(); ctx.arc(end[0], end[1], 6, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      });
      ctx.lineCap = 'butt';
      DRAW.stars(w, al * 0.6);
    },
  };

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  const CUBE = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
  const FACES = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 3, 7, 4]];
  const PIPS = { 1: [[0, 0]], 2: [[-0.5, -0.5], [0.5, 0.5]], 3: [[-0.5, -0.5], [0, 0], [0.5, 0.5]], 4: [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]], 5: [[-0.5, -0.5], [0.5, -0.5], [0, 0], [-0.5, 0.5], [0.5, 0.5]], 6: [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0], [0.5, 0], [-0.5, 0.5], [0.5, 0.5]] };
  function drawCube(x, y, size, a, b, w, al) {
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const P = CUBE.map(([px, py, pz]) => {
      let X = px * ca - pz * sa, Z = px * sa + pz * ca, Y = py * cb - Z * sb; Z = py * sb + Z * cb;
      return [x + X * size * 0.5, y + Y * size * 0.5, Z];
    });
    const faces = FACES.map((f, fi) => ({ f, fi, z: f.reduce((s, k) => s + P[k][2], 0) / 4 })).sort((m, n) => n.z - m.z);
    faces.forEach(({ f, fi, z }) => {
      // only faces turned toward the viewer
      const [p0, p1, p2] = [P[f[0]], P[f[1]], P[f[2]]];
      const cross = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
      if (Math.abs(cross) < 1) return;
      ctx.globalAlpha = al * (0.55 - z * 0.25);
      ctx.fillStyle = fi % 2 ? mix(w.bg, w.fg, 0.14) : mix(w.bg, w.fg, 0.2);
      ctx.strokeStyle = rgba(w.ac, 0.7); ctx.lineWidth = 1.2;
      ctx.beginPath(); f.forEach((k, j) => (j ? ctx.lineTo(P[k][0], P[k][1]) : ctx.moveTo(P[k][0], P[k][1]))); ctx.closePath(); ctx.fill(); ctx.stroke();
      // pips: interpolate inside the face
      const pips = PIPS[(fi % 6) + 1];
      ctx.fillStyle = w.ac;
      const A0 = P[f[0]], A1 = P[f[1]], A3 = P[f[3]];
      const r = Math.max(1.4, size * 0.055 * Math.min(1, Math.abs(cross) / (size * size * 0.6)));
      pips.forEach(([u, v]) => {
        const uu = (u + 1) / 2 * 0.7 + 0.15, vv = (v + 1) / 2 * 0.7 + 0.15;
        const px = A0[0] + (A1[0] - A0[0]) * uu + (A3[0] - A0[0]) * vv;
        const py = A0[1] + (A1[1] - A0[1]) * uu + (A3[1] - A0[1]) * vv;
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      });
    });
    ctx.globalAlpha = 1;
  }

  // warp: a burst of speed lines when you pass from one stop to the next
  const flash = $('.warp-flash');
  function warp(amount) {
    if (reduceMotion) return;
    scene.warp = Math.max(scene.warp, amount);
    if (flash) { flash.classList.add('is-on'); clearTimeout(warp.t); warp.t = setTimeout(() => flash.classList.remove('is-on'), 120); }
  }

  let fadeFrom = null, fadeT = 1, curName = null;
  function frame(now) {
    if (use3d) return;   // the 3D worlds have taken over
    if (document.hidden) { raf = requestAnimationFrame(frame); return; }
    scene.t = now / 1000;
    scene.mx = lerp(scene.mx, scene.tmx, 0.05);
    scene.my = lerp(scene.my, scene.tmy, 0.05);
    const w = current >= 0 ? worlds[current].dataset : null;
    if (!w) { raf = requestAnimationFrame(frame); return; }
    const name = w.scene;
    if (name !== curName) {
      if (curName) fadeFrom = { name: curName, w: lastW };
      fadeT = curName ? 0 : 1;
      curName = name;
    }
    lastW = { scene: w.scene, bg: w.bg, fg: w.fg, ac: w.ac };
    fadeT = Math.min(1, fadeT + 0.03);
    ctx.clearRect(0, 0, W, H);
    if (fadeFrom && fadeT < 1) DRAW[fadeFrom.name](fadeFrom.w, 1 - fadeT);
    DRAW[name](lastW, fadeT);
    // speed streaks while warping
    if (scene.warp > 0.02) {
      const cx = W / 2, cy = H / 2;
      ctx.strokeStyle = rgba(lastW.ac, Math.min(0.5, scene.warp * 0.45)); ctx.lineWidth = 1.4;
      for (let i = 0; i < 70; i++) {
        const a = i * 2.39996 + scene.t;
        const r1 = ((i * 53 + scene.t * 900) % Math.max(W, H)) * 0.8 + 40;
        const r2 = r1 + 60 + scene.warp * 160;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke();
      }
      scene.warp *= 0.93;
    }
    if (fadeT >= 1) fadeFrom = null;
    raf = requestAnimationFrame(frame);
  }
  let lastW = null, raf, use3d = false;

  /* ---------- real 3D worlds when the browser can draw them ---------- */
  // The 2D canvas above stays as the fallback (no WebGL 2, reduced motion, or a load error).
  window.VOYAGE = {
    scene, worlds,
    get current() { return Math.max(current, 0); },
    get mobile() { return innerWidth < 861; },
    take() { use3d = true; cancelAnimationFrame(raf); cv.style.display = 'none'; root.classList.add('gl-on'); },
    give() { if (!use3d) return; use3d = false; cv.style.display = ''; root.classList.remove('gl-on'); raf = requestAnimationFrame(frame); },
  };
  (function load3d() {
    if (reduceMotion || /[?&]flat=1/.test(location.search)) return;
    let ok = false;
    try { const t = document.createElement('canvas'); ok = !!(t.getContext('webgl2')); } catch (e) { ok = false; }
    if (!ok) return;
    const v = (SELF.match(/[?&]v=([^&]+)/) || [])[1] || '';
    const s = document.createElement('script');
    s.type = 'module';
    s.src = (SELF ? new URL('voyage3d.js', SELF).pathname : 'voyage3d.js') + (v ? '?v=' + v : '');
    s.onerror = () => window.VOYAGE.give();
    document.body.appendChild(s);
  })();

  addEventListener('pointermove', (e) => { scene.tmx = e.clientX / innerWidth - 0.5; scene.tmy = e.clientY / innerHeight - 0.5; }, { passive: true });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { clearTimeout(resize.t); resize.t = setTimeout(resize, 120); });
  addEventListener('load', () => { measure(); onScroll(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); onScroll(); });
  // anything that changes the page's height (fonts, pictures, an opened project, the language) measures again
  if ('ResizeObserver' in window) {
    let ro = 0;
    new ResizeObserver(() => { cancelAnimationFrame(ro); ro = requestAnimationFrame(() => { measure(); onScroll(); }); }).observe(document.body);
  }
  setInterval(measure, 2000);   // demos and images can change the page height
  resize();
  setWorld(Math.max(current, 0), true);
  if (reduceMotion) {
    // draw each world once, still
    const still = () => { ctx.clearRect(0, 0, W, H); const w = worlds[current].dataset; DRAW[w.scene]({ bg: w.bg, fg: w.fg, ac: w.ac }, 0.7); };
    addEventListener('scroll', () => requestAnimationFrame(still), { passive: true });
    setTimeout(still, 50);
  } else {
    raf = requestAnimationFrame(frame);
  }

  /* ---------- sound (off until the visitor turns it on) ----------
     Every world has its own music bed and its own small sounds that
     match what is on screen: paper and scanner beeps for Recrify, dice
     for Arhkaka, sonar for Hiring Tracker, bleeps for CleanCut, and so
     on. Buttons, the playground and the game have their own sounds too. */
  const soundBtn = $('.sound');
  sound = (() => {
    let ac = null, master = null, out = null, verbIn = null, analyser = null, on = false;
    let bed = null, bedWorld = null, loopT = 0;
    const log = {};
    const note = (n) => 440 * Math.pow(2, (n - 69) / 12);   // MIDI note to Hz
    const count = (k) => { log[k] = (log[k] || 0) + 1; };

    function init() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ac = new AC();
      out = ac.createDynamicsCompressor();
      out.threshold.value = -16; out.ratio.value = 4;
      master = ac.createGain(); master.gain.value = 0;
      analyser = ac.createAnalyser(); analyser.fftSize = 1024;
      master.connect(out); out.connect(analyser); analyser.connect(ac.destination);
      // a small room: noise that fades out, used as a reverb
      const len = ac.sampleRate * 2.6, ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      const verb = ac.createConvolver(); verb.buffer = ir;
      verbIn = ac.createGain(); verbIn.gain.value = 0.5;
      verbIn.connect(verb); verb.connect(master);
      return true;
    }
    function dest(v, wet) {
      const g = ac.createGain(); g.gain.value = v;
      g.connect(master);
      if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(verbIn); }
      return g;
    }
    // one note with an envelope
    function tone({ f = 440, type = 'sine', t = 0, dur = 0.3, vol = 0.2, a = 0.005, to = 0, wet = 0.3, cut = 0, pan = 0 } = {}) {
      if (!on || !ac) return;
      const t0 = ac.currentTime + t;
      const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      let node = o;
      if (cut) { const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut; o.connect(lp); node = lp; }
      node.connect(g);
      let end = g;
      if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); end = p; }
      end.connect(dest(1, wet));
      o.start(t0); o.stop(t0 + dur + 0.05);
    }
    // a burst of filtered noise (paper, clicks, whooshes)
    function noise({ t = 0, dur = 0.2, vol = 0.2, f = 2000, q = 1, type = 'bandpass', to = 0, wet = 0.2, a = 0.004 } = {}) {
      if (!on || !ac) return;
      const t0 = ac.currentTime + t;
      const buf = ac.createBuffer(1, Math.max(1, ac.sampleRate * dur), ac.sampleRate);
      const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(); src.buffer = buf;
      const bf = ac.createBiquadFilter(); bf.type = type; bf.Q.value = q; bf.frequency.setValueAtTime(f, t0);
      if (to) bf.frequency.exponentialRampToValueAtTime(to, t0 + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(bf); bf.connect(g); g.connect(dest(1, wet));
      src.start(t0);
    }
    const chord = (notes, o = {}) => notes.forEach((n, k) => tone(Object.assign({ f: note(n), t: (o.spread || 0) * k }, o)));

    /* each world: a bed (held notes) and a motif that plays now and then */
    const WORLD = {
      top: { notes: [33, 40, 45, 52], type: 'sine', cut: 700, every: 2600,
        motif() { const s = [81, 84, 86, 88, 91, 93]; tone({ f: note(s[(Math.random() * s.length) | 0]), dur: 1.6, vol: 0.05, wet: 0.9, pan: Math.random() - 0.5 }); } },
      recrify: { notes: [41, 48, 53, 57], type: 'triangle', cut: 900, every: 2300,
        motif(k) {
          if (k % 2) { noise({ f: 3200, q: 0.7, dur: 0.28, vol: 0.12 }); noise({ t: 0.12, f: 4200, q: 0.7, dur: 0.2, vol: 0.08 }); }
          else [76, 79, 83].forEach((n, i) => tone({ f: note(n), type: 'square', t: i * 0.11, dur: 0.09, vol: 0.035, cut: 2600, wet: 0.2 }));
        } },
      arhkaka: { notes: [36, 43, 48, 55], type: 'triangle', cut: 800, every: 2400,
        motif() { const n = 2 + ((Math.random() * 4) | 0); let t = 0; for (let i = 0; i < n; i++) { t += 0.05 + Math.random() * 0.12; noise({ t, f: 5200 + Math.random() * 2000, q: 3, dur: 0.05, vol: 0.18, wet: 0.15 }); tone({ t, f: 900 + Math.random() * 500, type: 'triangle', dur: 0.06, vol: 0.06, wet: 0.1 }); } } },
      hiringtracker: { notes: [38, 45, 50, 53], type: 'sine', cut: 650, every: 2800,
        motif() { tone({ f: note(88), dur: 1.8, vol: 0.09, wet: 1, a: 0.002 }); tone({ f: note(88), t: 0.42, dur: 1.2, vol: 0.03, wet: 1, pan: 0.6 }); } },
      cleancut: { notes: [35, 42], type: 'sawtooth', cut: 380, every: 2600,
        motif() {
          // a few syllables of speech, then the bleep
          for (let i = 0; i < 4; i++) tone({ f: 120 + Math.random() * 60, type: 'sawtooth', t: i * 0.13, dur: 0.12, vol: 0.05, cut: 900 + Math.random() * 1400, wet: 0.1 });
          tone({ f: 1000, type: 'sine', t: 0.58, dur: 0.32, vol: 0.09, a: 0.003, wet: 0.05 });
        } },
      perf: { notes: [40, 47], type: 'triangle', cut: 700, every: 2700,
        motif() { for (let i = 0; i < 9; i++) noise({ t: i * (0.16 - i * 0.012), f: 9000, type: 'highpass', dur: 0.03, vol: 0.09, wet: 0 }); tone({ f: 300, to: 1400, t: 0.1, dur: 1.1, vol: 0.03, type: 'sine', wet: 0.4 }); } },
      play: { notes: [43, 50, 55, 59], type: 'triangle', cut: 1100, every: 3000,
        motif() { [72, 76, 79].forEach((n, i) => tone({ f: note(n), t: i * 0.09, dur: 0.18, vol: 0.05, type: 'triangle', wet: 0.3 })); noise({ t: 0.3, f: 1800, q: 6, dur: 0.04, vol: 0.1 }); } },
      services: { notes: [40, 47, 52, 56], type: 'sine', cut: 900, every: 3200,
        motif() { [76, 79, 83, 86, 88, 91].forEach((n, i) => { tone({ f: note(n), t: i * 0.14, dur: 1.2, vol: 0.04, wet: 0.7 }); tone({ f: note(n) * 2.76, t: i * 0.14, dur: 0.5, vol: 0.012, wet: 0.7 }); }); } },
      process: { notes: [36, 43, 48, 52], type: 'sine', cut: 800, every: 3400,
        motif() { [72, 76, 79].forEach((n, i) => tone({ f: note(n), t: i * 0.5, dur: i === 2 ? 1.6 : 0.6, vol: 0.06, type: 'triangle', wet: 0.6 })); } },
      experience: { notes: [33, 40, 47], type: 'sine', cut: 500, every: 1900,
        motif() { const s = [84, 88, 91, 95, 96, 100]; for (let i = 0; i < 2; i++) tone({ f: note(s[(Math.random() * s.length) | 0]), t: i * 0.3, dur: 1.4, vol: 0.035, wet: 1, pan: Math.random() * 2 - 1 }); } },
      game: { notes: [38, 39, 45], type: 'sawtooth', cut: 320, every: 2100,
        motif() { for (let i = 0; i < 7; i++) noise({ t: i * 0.035 + Math.random() * 0.02, f: 6000, q: 8, dur: 0.02, vol: 0.06, wet: 0 }); } },
      contact: { notes: [34, 41, 46, 50, 53], type: 'triangle', cut: 1000, every: 3600,
        motif() { chord([70, 74, 77, 82], { dur: 2.2, vol: 0.03, spread: 0.08, wet: 0.8, type: 'sine' }); } },
    };

    function startBed(id) {
      if (!ac || !on) return;
      const w = WORLD[id] || WORLD.top;
      if (bed) { const old = bed; old.g.gain.cancelScheduledValues(ac.currentTime); old.g.gain.setTargetAtTime(0, ac.currentTime, 0.5); setTimeout(() => old.oscs.forEach((o) => { try { o.stop(); } catch (e) { /* already stopped */ } }), 2500); }
      const g = ac.createGain(); g.gain.value = 0;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = w.cut; lp.Q.value = 0.7;
      g.connect(lp); lp.connect(dest(0.9, 0.35));
      const oscs = [];
      w.notes.forEach((n, i) => {
        const o = ac.createOscillator(); o.type = w.type; o.frequency.value = note(n); o.detune.value = (i % 2 ? 6 : -6);
        const og = ac.createGain(); og.gain.value = 0.11 / (i + 1);
        const lfo = ac.createOscillator(); lfo.frequency.value = 0.06 + i * 0.04;
        const lg = ac.createGain(); lg.gain.value = 0.05 / (i + 1);
        lfo.connect(lg); lg.connect(og.gain);
        o.connect(og); og.connect(g); o.start(); lfo.start();
        oscs.push(o, lfo);
      });
      g.gain.setTargetAtTime(0.9, ac.currentTime + 0.3, 0.8);
      bed = { g, oscs };
      bedWorld = id;
      count('bed:' + id);
      clearInterval(loopT);
      let k = 0;
      const play = () => { if (!document.hidden && on && WORLD[bedWorld] === w) { w.motif(k++); count('motif:' + id); } };
      setTimeout(play, 700);
      loopT = setInterval(play, w.every);
    }

    const api = {
      log,
      get on() { return on; },
      level() { if (!analyser) return 0; const d = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; return Math.sqrt(s / d.length); },
      toggle() {
        if (!ac && !init()) return null;
        on = !on;
        if (ac.state === 'suspended') ac.resume();
        master.gain.cancelScheduledValues(ac.currentTime);
        master.gain.setTargetAtTime(on ? 0.85 : 0, ac.currentTime, 0.3);
        if (on) { startBed(worlds[Math.max(current, 0)].id); api.whoosh(); }
        else clearInterval(loopT);
        return on;
      },
      world(id) { if (on && id !== bedWorld) startBed(id); },
      whoosh(big) { noise({ f: 250, to: big ? 5000 : 2600, q: 1.2, dur: big ? 1.4 : 0.8, vol: big ? 0.28 : 0.2, a: 0.2, wet: 0.4 }); count('whoosh'); },
      board() { api.whoosh(true); chord([57, 64, 69, 73], { t: 0.3, dur: 1.6, vol: 0.05, spread: 0.07, wet: 0.7, type: 'triangle' }); count('board'); },
      home() {
        noise({ f: 5000, to: 200, q: 0.9, dur: 2.4, vol: 0.22, a: 0.3, wet: 0.6 });
        tone({ f: 600, to: 90, dur: 2.2, vol: 0.06, type: 'sawtooth', cut: 1200, a: 0.2, wet: 0.5 });
        chord([45, 52, 57, 64], { t: 2.2, dur: 2.4, vol: 0.05, spread: 0.1, wet: 0.9, type: 'sine' });
        count('home');
      },
      depart() {
        // engines start, then the jump
        tone({ f: 40, to: 160, dur: 3.4, vol: 0.18, type: 'sawtooth', cut: 500, a: 0.6, wet: 0.3 });
        tone({ f: 80, to: 320, dur: 3.4, vol: 0.06, type: 'square', cut: 700, a: 0.8, wet: 0.3 });
        noise({ f: 200, to: 6000, q: 0.8, dur: 3.6, vol: 0.2, a: 1.2, wet: 0.5 });
        chord([57, 64, 69, 76], { t: 3.2, dur: 2, vol: 0.05, spread: 0.06, wet: 0.8 });
        count('depart');
      },
      open(id) {
        api.whoosh(true);
        const w = WORLD[id];
        // the project's own sound, then a bright chord
        setTimeout(() => { if (w) w.motif(0); }, 450);
        chord([60, 64, 67, 72, 76], { t: 0.55, dur: 1.3, vol: 0.04, spread: 0.05, wet: 0.7, type: 'triangle' });
        count('open:' + id);
      },
      close(id) { noise({ f: 4000, to: 300, q: 1, dur: 0.6, vol: 0.16, wet: 0.3 }); tone({ f: note(64), to: note(52), dur: 0.5, vol: 0.05, type: 'triangle' }); count('close:' + id); },
      ui(kind) {
        if (kind === 'open') tone({ f: note(76), dur: 0.15, vol: 0.05, type: 'triangle' });
        else if (kind === 'close') tone({ f: note(64), dur: 0.15, vol: 0.05, type: 'triangle' });
        else if (kind === 'boing') { tone({ f: 180, to: 520, dur: 0.18, vol: 0.08, type: 'sine', wet: 0.1 }); tone({ f: 520, to: 160, t: 0.16, dur: 0.3, vol: 0.06, type: 'triangle', wet: 0.2 }); }
        else if (kind === 'lang') { api.whoosh(true); chord([62, 69, 74, 78], { t: 0.45, dur: 1.2, vol: 0.045, spread: 0.06, wet: 0.7, type: 'triangle' }); }
        else if (kind === 'tick') tone({ f: 2400, dur: 0.03, vol: 0.03, type: 'square', cut: 4000, wet: 0 });
        else tone({ f: note(84), dur: 0.08, vol: 0.04, type: 'sine', wet: 0.1 });
        count('ui:' + kind);
      },
      route(i) { tone({ f: note(60 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26][i % 12]), dur: 0.25, vol: 0.04, type: 'sine', wet: 0.5 }); count('route'); },
      skill(i) { tone({ f: note(79 + (i % 5) * 2), dur: 0.12, vol: 0.04, type: 'triangle', wet: 0.3 }); count('skill'); },
      play(what) {
        const SW = { '#E8452C': 72, '#1F6F54': 67, '#2B50D9': 64, '#8A3FFC': 69, '#D99A16': 76, '#111111': 60 };
        const st = site ? site.dataset : {};
        if (what === 'color') { const n = SW[(getComputedStyle(site).getPropertyValue('--a') || '').trim().toUpperCase()] || 72; chord([n, n + 7, n + 12], { dur: 0.9, vol: 0.05, spread: 0.05, wet: 0.6 }); }
        else if (what === 'mood') ({ fresh: () => chord([72, 76, 79], { dur: 0.8, vol: 0.05, spread: 0.05 }), warm: () => chord([65, 69, 72, 76], { dur: 1, vol: 0.05, spread: 0.08, type: 'triangle' }), luxe: () => chord([58, 65, 70, 74], { dur: 1.4, vol: 0.04, spread: 0.12, wet: 0.8 }), play: () => [72, 79, 76, 84].forEach((n, i) => tone({ f: note(n), t: i * 0.07, dur: 0.15, vol: 0.06, type: 'square', cut: 2500 })) }[st.mood] || (() => {}))();
        else if (what === 'font') { for (let i = 0; i < 4; i++) noise({ t: i * 0.07, f: 3000 + i * 300, q: 5, dur: 0.03, vol: 0.12, wet: 0 }); tone({ t: 0.3, f: 1800, dur: 0.25, vol: 0.03 }); }
        else if (what === 'layout') noise({ f: 400, to: 2200, q: 1.5, dur: 0.4, vol: 0.14, wet: 0.2 });
        else if (what === 'radius') { const r = parseFloat($('.radius').value) || 0; tone({ f: 300 + r * 30, dur: 0.07, vol: 0.03, type: 'sine', wet: 0 }); }
        else if (what === 'type') noise({ f: 2500 + Math.random() * 1500, q: 4, dur: 0.025, vol: 0.08, wet: 0 });
        else if (what === 'rtl') [62, 63, 66, 67, 69].forEach((n, i) => tone({ f: note(n), t: i * 0.12, dur: 0.4, vol: 0.05, type: 'sawtooth', cut: 1800, wet: 0.4 }));
        else if (what === 'shuffle') for (let i = 0; i < 6; i++) { noise({ t: i * 0.06, f: 5000, q: 3, dur: 0.04, vol: 0.12 }); tone({ t: i * 0.06, f: note(72 + ((Math.random() * 12) | 0)), dur: 0.1, vol: 0.03, type: 'triangle' }); }
        count('play:' + what);
      },
      game(d) {
        const n = d.name;
        if (n === 'ship-press') tone({ f: 220 + (d.p || 0) * 9, dur: 0.07, vol: 0.06, type: 'square', cut: 2200, wet: 0.05 });
        else if (n === 'ship-dodge') tone({ f: 500, to: 1800, dur: 0.16, vol: 0.06, type: 'sine', wet: 0.1 });
        else if (n === 'ship-pop') { tone({ f: note(88), dur: 0.25, vol: 0.07 }); tone({ f: note(84), t: 0.16, dur: 0.35, vol: 0.07 }); }
        else if (n === 'ship-swap') tone({ f: 1400, to: 500, dur: 0.35, vol: 0.06, type: 'sine', wet: 0.2 });
        else if (n === 'ship-fail') tone({ f: 140 - Math.min(60, (d.n || 1) * 8), dur: 0.35, vol: 0.12, type: 'square', cut: 900, wet: 0.1 });
        else if (n === 'ship-stuck') tone({ f: 200, to: 900, dur: 1.5, vol: 0.05, type: 'sawtooth', cut: 1500, a: 0.3, wet: 0.4 });
        else if (n === 'ship-win') [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => tone({ f: note(m), t: i * 0.07, dur: 0.5, vol: 0.06, type: 'triangle', wet: 0.4 }));
        else if (n === 'ship-live') chord([72, 76, 79, 84], { dur: 1.6, vol: 0.05, spread: 0.04, wet: 0.7 });
        else if (n === 'ship-lose') [67, 66, 65, 64].forEach((m, i) => tone({ f: note(m - 12), to: i === 3 ? note(m - 13) : 0, t: i * 0.38, dur: i === 3 ? 1.1 : 0.36, vol: 0.08, type: 'sawtooth', cut: 1100, wet: 0.3 }));
        count('game:' + n);
      },
    };
    return api;
  })();
  function sfx(kind) { if (kind === 'board') sound.board(); else sound.whoosh(); }
  if (soundBtn) soundBtn.addEventListener('click', () => {
    const state = sound.toggle();
    if (state === null) { PF.say && PF.say('Sound is not supported in this browser.'); return; }
    soundBtn.setAttribute('aria-pressed', String(state));
    $('.sound-t', soundBtn).textContent = state ? 'Sound on' : 'Sound off';
  });
  /* ---------- the sound tip: two choices, and a Skip that fights back ----------
     Skip: 1) you can't skip, 2) trust me, 3) press it 10 times, 4) at 10: kidding.
     Sound on: a fake 12 GB download that stalls at 99%, then praise.
     The tip never blocks the page: the site works while it is open. */
  const hint = $('.sound-hint');
  const hintSeen = false; // the tip shows on every page load, by design
  const remember = () => {};
  function hideHint() {
    if (!hint || hint.hidden || hint.classList.contains('is-leaving')) return;
    hint.classList.remove('is-on'); hint.classList.add('is-leaving');
    soundBtn && soundBtn.classList.remove('is-calling');
    setTimeout(() => { hint.hidden = true; hint.classList.remove('is-leaving'); }, 520);
    remember();
  }
  function sparks(from, n, words) {
    // little sound waves and notes that burst out of a button
    if (reduceMotion || !from) return;
    const r = from.getBoundingClientRect();
    const glyphs = words || ['♪', '♫', '))', '♪', '♬', ')))'];
    for (let k = 0; k < n; k++) {
      const s = document.createElement('span');
      s.className = 'sh-spark';
      s.textContent = glyphs[k % glyphs.length];
      s.style.left = (r.left + r.width / 2) + 'px'; s.style.top = (r.top + r.height / 2) + 'px';
      document.body.appendChild(s);
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.4, d = 60 + Math.random() * 70;
      s.animate([
        { transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d - 30}px)) scale(1.1) rotate(${(Math.random() - 0.5) * 60}deg)`, opacity: 0 },
      ], { duration: 900 + Math.random() * 400, easing: 'cubic-bezier(.16,1,.3,1)' }).onfinish = () => s.parentNode && s.parentNode.removeChild(s);
    }
  }
  function toast(html) {
    const t = document.createElement('div');
    t.className = 'sh-toast'; t.setAttribute('role', 'status'); t.innerHTML = html;
    document.body.appendChild(t);
    requestAnimationFrame(() => t.classList.add('is-on'));
    setTimeout(() => { t.classList.remove('is-on'); setTimeout(() => t.parentNode && t.parentNode.removeChild(t), 600); }, 2600);
  }
  if (hint && soundBtn) {
    const text = $('.sh-t', hint), body = $('.sh-body', hint), meter = $('.sh-meter', hint), fill = $('.sh-meter-fill', hint), mN = $('.sh-meter-n', hint);
    const onB = $('.sh-on', hint), skipB = $('.sh-skip', hint);
    let skips = 0, busy = false;
    // swap the words with a small slide, so every step feels like a reply
    function say(html) {
      text.innerHTML = html;
      if (!reduceMotion) body.animate([{ opacity: 0, transform: 'translateY(8px)', filter: 'blur(3px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' });
    }
    const shake = () => { if (!reduceMotion) hint.animate([{ transform: 'none' }, { transform: 'translateX(-7px) rotate(-1deg)' }, { transform: 'translateX(7px) rotate(1deg)' }, { transform: 'translateX(-4px)' }, { transform: 'none' }], { duration: 420 }); };
    const LINES = { 3: 'Your thumb doing okay?', 5: 'Halfway there. Still sure?', 7: 'The sound button is right there, you know.', 9: 'One more…' };
    hint.addEventListener('pointerdown', () => hint.classList.add('is-engaged'));
    hint.addEventListener('focusin', () => hint.classList.add('is-engaged'));
    skipB.addEventListener('click', () => {
      if (busy) return;
      if (skips >= 1000) { hideHint(); return; }
      skips++;
      sound.ui('tick');
      if (skips === 1) { say('<b>Nice try.</b> This trip can\u2019t be skipped.'); shake(); skipB.textContent = 'Skip'; }
      else if (skips === 2) { say('<b>Trust me</b> on this one. It sounds so much better.'); shake(); skipB.textContent = 'Skip anyway'; }
      else if (skips === 3) {
        say('<b>Fine.</b> You can skip if you press Skip <b>10 times</b>.');
        meter.hidden = false; hint.classList.add('is-counting');
        skipB.textContent = 'Skip (0/10)';
      } else {
        const n = skips - 3;
        fill.style.transform = `scaleX(${Math.min(n, 10) / 10})`;
        mN.textContent = `${Math.min(n, 10)} / 10`;
        skipB.textContent = `Skip (${Math.min(n, 10)}/10)`;
        if (!reduceMotion) skipB.animate([{ transform: 'scale(.9)' }, { transform: 'none' }], { duration: 180 });
        if (LINES[n]) say(LINES[n]);
        if (n === 4 || n === 8) { soundBtn.classList.remove('is-calling'); void soundBtn.offsetWidth; soundBtn.classList.add('is-calling'); }
        if (n >= 10) {
          busy = true;
          meter.classList.add('is-done');
          say('<b>Kidding!</b> You could skip all along. But the trip is best with sound on.');
          sparks(skipB, 10, ['10', '!', '\u2713', '10']);
          setTimeout(() => {
            busy = false;
            skipB.textContent = 'Continue without sound';
            skipB.classList.add('is-final');
            skips = 1000;
          }, 900);
        }
      }
    });
    onB.addEventListener('click', () => {
      if (busy) return;
      busy = true;
      if (!sound.on) soundBtn.click();
      // the twist: a huge download that is not real
      meter.hidden = false; hint.classList.add('is-counting', 'is-loading');
      fill.style.transition = 'transform 1.6s cubic-bezier(.2,.8,.2,1)';
      say('Downloading <b>12 GB</b> of sound…');
      skipB.disabled = true; onB.disabled = true;
      requestAnimationFrame(() => { fill.style.transform = 'scaleX(.99)'; });
      let pct = 0;
      const tick = setInterval(() => { pct = Math.min(99, pct + 7 + Math.random() * 9); mN.textContent = Math.floor(pct) + '%'; }, 110);
      setTimeout(() => { say('Stuck at 99%. Classic.'); shake(); }, 1800);
      setTimeout(() => {
        clearInterval(tick);
        fill.style.transform = 'scaleX(1)'; mN.textContent = '100%';
        say('<b>Kidding, it\u2019s instant.</b> Smart move. Your ears will thank you.');
        hint.classList.add('is-win');
        sparks(soundBtn, 12);
        setTimeout(hideHint, 2600);
      }, 3200);
    });
    // turning sound on with the main button: no tricks, just a thank-you
    soundBtn.addEventListener('click', () => {
      if (busy || !sound.on) return;
      if (hint.classList.contains('is-on')) {
        say('<b>Great decision.</b> Welcome aboard, with sound.');
        hint.classList.add('is-win');
        sparks(soundBtn, 12);
        setTimeout(hideHint, 1900);
      } else if (!hintSeen) { sparks(soundBtn, 8); }
    });
    if (!hintSeen) {
      const showHint = () => {
        if (sound.on) return;
        if ($('.pass-wrap:not([hidden])')) return setTimeout(showHint, 800);
        hint.hidden = false;
        requestAnimationFrame(() => requestAnimationFrame(() => hint.classList.add('is-on')));
        soundBtn.classList.add('is-calling');
      };
      setTimeout(showHint, 1600);
    } else {
      // seen before: no tip, but the first sound-on still gets a thank-you
      soundBtn.addEventListener('click', () => { if (sound.on && !toast.done) { toast.done = 1; toast('<b>Smart move.</b> Every stop sounds different.'); } });
    }
  }

  /* ---------- little jokes around the site ----------
     Each one happens once per visit and costs one extra press at most.
     Contact buttons, links out and the CV are never part of a joke. */
  const jokes = (() => {
    let done = {};
    try { done = JSON.parse(sessionStorage.getItem('voyage-jokes') || '{}'); } catch (e) { done = {}; }
    const save = () => { try { sessionStorage.setItem('voyage-jokes', JSON.stringify(done)); } catch (e) { /* storage blocked */ } };
    function bubble(el, html) {
      const r = el.getBoundingClientRect();
      const b = document.createElement('div');
      b.className = 'joke'; b.setAttribute('role', 'status'); b.innerHTML = html;
      document.body.appendChild(b);
      const w = b.offsetWidth;
      const x = Math.max(12, Math.min(innerWidth - w - 12, r.left + Math.min(r.width, 360) / 2 - w / 2));
      const below = r.top < 150;
      b.style.left = x + 'px';
      b.style.top = (below ? r.bottom + 14 : r.top - b.offsetHeight - 14) + 'px';
      b.style.setProperty('--ax', Math.max(18, Math.min(w - 18, r.left + Math.min(r.width, 360) / 2 - x)) + 'px');
      b.classList.toggle('is-below', below);
      requestAnimationFrame(() => b.classList.add('is-on'));
      setTimeout(() => { b.classList.remove('is-on'); setTimeout(() => b.parentNode && b.parentNode.removeChild(b), 500); }, 2600);
    }
    function squish(el) {
      if (reduceMotion) return;
      el.animate([{ transform: 'none' }, { transform: 'scale(1.06, .9)' }, { transform: 'scale(.96, 1.05)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 520, easing: 'ease-out' });
    }
    // block the first press on a matching element, say something, and let the next one through
    function once(key, selector, html) {
      document.addEventListener('click', (e) => {
        const el = e.target.closest(selector);
        if (!el || done[key]) return;
        if (e.detail === 0 && e.isTrusted && !e.pointerType) return;   // keyboard presses go straight through
        done[key] = 1; save();
        e.preventDefault(); e.stopPropagation();
        squish(el);
        bubble(el, html);
        sound.ui('boing');
      }, true);
    }
    once('name', '.stop-open[aria-expanded="false"]', '<b>Not hard enough.</b> Press again, a little firmer.');
    once('trip', '.hero-cta a[href="#recrify"]', '<b>Seatbelt first.</b> Okay, now press again.');
    once('all', '.all-tog', '<b>All five at once?</b> Bold. Press again if you\u2019re sure.');
    once('game', '.ship-again', '<b>Again?</b> The weekend can wait. Press once more.');
    // Shuffle: the sample site flashes in the worst font, then recovers
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.shuffle') || done.comic) return;
      done.comic = 1; save();
      const s = $('.site');
      if (!s) return;
      s.classList.add('is-comic');
      bubble(e.target.closest('.shuffle'), '<b>Comic Sans everywhere!</b> Kidding. That would be a crime.');
      sound.ui('boing');
      setTimeout(() => s.classList.remove('is-comic'), 1500);
    }, true);
    // ---- more jokes, each once per visit; none blocks reading, contact or the CV ----
    const at = (x, y) => ({ getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y, width: 0, height: 0 }) });
    const center = () => at(innerWidth / 2, innerHeight * 0.42);
    const first = (key) => { if (done[key]) return false; done[key] = 1; save(); return true; };
    const say2 = (el, html, s) => { bubble(el, html); if (s !== false) sound.ui(s || 'boing'); };
    const pageReady = () => !$('.pass-wrap:not([hidden])') && !document.documentElement.classList.contains('quick-on');

    // presses that cost one extra press
    once('route', '.route a', '<b>Skipping ahead?</b> The scenic route was nicer. Press again.');
    once('closep', '.stop-close', '<b>Leaving already?</b> That took me weeks. Press again to close.');
    once('skill', '.skill', '<b>Picky!</b> Press again and I\u2019ll show you where I used it.');
    once('deploy', '.ship-btn', '<b>Did you run the tests?</b> No? Classic. Press again.');

    // the hire button is shy the first time a mouse comes close
    const hire = $('.hero-cta a[href="#contact"]');
    if (hire && matchMedia('(hover: hover)').matches) {
      hire.addEventListener('pointerenter', () => {
        if (!first('shy') || reduceMotion) return;
        hire.animate([{ transform: 'none' }, { transform: 'translate(70px, -10px) rotate(4deg)' }, { transform: 'translate(70px, -10px) rotate(4deg)' }, { transform: 'none' }], { duration: 1300, easing: 'cubic-bezier(.34,1.56,.64,1)' });
        say2(hire, '<b>Whoa, not so fast.</b> Buy me dinner first. Okay, it stays now.');
      });
    }

    // services: the first card you point at gets jealous of the others
    $$('.svc').forEach((card) => card.addEventListener('pointerenter', () => {
      if (!pageReady() || !first('svc')) return;
      squish(card);
      say2(card, '<b>Good choice.</b> The other five are now jealous.', 'tick');
    }));

    // playground: first name typed, first colour, corners all the way
    const biz = $('.biz');
    if (biz) biz.addEventListener('input', () => { if (biz.value.length > 2 && first('biz')) say2(biz, '<b>Great name.</b> I\u2019d have gone with \u201CYaseen\u2019s\u201D, but okay.', 'tick'); });
    $$('.sw').forEach((b) => b.addEventListener('click', () => {
      if (!first('swatch')) return;
      const s = $('.site');
      if (s) { s.classList.add('is-neon'); setTimeout(() => s.classList.remove('is-neon'), 1100); }
      say2(b, '<b>Neon pink for everyone!</b> No? Fine, here\u2019s yours.');
    }));
    const radius = $('.radius');
    if (radius) radius.addEventListener('input', () => {
      const v = +radius.value;
      if (v >= +radius.max && first('round')) say2(radius, '<b>Very round.</b> A website shaped like a pill. Bold.', 'tick');
      if (v <= +radius.min && first('square')) say2(radius, '<b>Sharp corners.</b> Careful, someone could get hurt.', 'tick');
    });

    // contact: a little push, never in the way
    const cl = $('.contact-links');
    if (cl) cl.addEventListener('pointerenter', () => { if (first('contact')) say2(cl, '<b>Go on, press it.</b> I reply fast, I promise.', 'tick'); });

    // speed reader: reaching the end very fast
    const t0 = performance.now();
    const contact = $('#contact');
    if (contact && 'IntersectionObserver' in window) {
      new IntersectionObserver((en, ob) => {
        if (!en[0].isIntersecting) return;
        ob.disconnect();
        if (performance.now() - t0 < 25000 && pageReady() && first('speed')) say2($('.contact-h') || contact, '<b>Speed reader!</b> The projects were up there, you know. Five of them.');
      }, { threshold: 0.35 }).observe(contact);
    }

    // idle: nothing happens for 40 seconds
    let idleT;
    const idle = () => { clearTimeout(idleT); if (done.idle) return; idleT = setTimeout(() => { if (!document.hidden && pageReady() && first('idle')) say2(center(), '<b>Still there?</b> The 3D worlds are getting lonely. Scroll a little.'); }, 40000); };
    ['pointermove', 'scroll', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, idle, { passive: true }));
    idle();

    // clicking like crazy anywhere
    let clicks = [];
    addEventListener('pointerdown', (e) => {
      if (done.spam) return;
      const now = performance.now();
      clicks = clicks.filter((t) => now - t < 1400); clicks.push(now);
      if (clicks.length >= 7 && !e.target.closest('.ship, .sound-wrap') && first('spam')) say2(at(e.clientX, e.clientY), '<b>Easy there.</b> Save that energy for the deploy game further down.');
    }, { passive: true });

    // shaking the mouse
    let lastX = 0, dir = 0, flips = [];
    addEventListener('pointermove', (e) => {
      if (done.shake || e.pointerType !== 'mouse') return;
      const d = Math.sign(e.clientX - lastX); lastX = e.clientX;
      if (d && d !== dir) { dir = d; const now = performance.now(); flips = flips.filter((t) => now - t < 1200); flips.push(now); }
      if (flips.length >= 8 && pageReady() && first('shake')) say2(at(e.clientX, e.clientY), '<b>Calm down.</b> Nothing here is going to run away. Except one button.');
    }, { passive: true });

    // copying text, right-clicking, leaving the tab
    addEventListener('copy', () => { if (first('copy')) say2(center(), '<b>Copying my homework?</b> Just hire me, it\u2019s faster.'); });
    addEventListener('contextmenu', (e) => { if (first('ctx')) say2(at(e.clientX, e.clientY), '<b>Looking for the source?</b> Every line is handmade, no peeking.', 'tick'); });
    const title = document.title;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { document.title = 'Come back, the trip isn\u2019t over'; return; }
      document.title = title;
      if (pageReady() && first('back')) say2(center(), '<b>Welcome back.</b> I didn\u2019t touch anything. Probably.');
    });

    // scrolling back to the top after reaching the end
    let reachedEnd = false;
    addEventListener('scroll', () => {
      const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
      if (y > max - 40) reachedEnd = true;
      else if (reachedEnd && y < 300 && first('again')) say2(center(), '<b>Round two?</b> I knew you\u2019d be back.', 'tick');
    }, { passive: true });

    // losing the game
    document.addEventListener('voyage:sfx', (e) => {
      if (e.detail && e.detail.name === 'ship-lose' && first('lost')) setTimeout(() => say2($('.ship-board') || center(), '<b>Don\u2019t worry.</b> Real deploys fail on Fridays too. Mostly mine.'), 900);
    });
    return { done };
  })();

  document.addEventListener('voyage:sfx', (e) => sound.game(e.detail));
  document.addEventListener('voyage:ui', (e) => { if (sound.on) sound.ui(e.detail); });
  routeLinks.forEach((a, i) => a.addEventListener('pointerenter', () => sound.on && sound.route(i)));
  $$('.skill').forEach((b, i) => b.addEventListener('pointerenter', () => sound.on && sound.skill(i)));
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.pill, .chip, .tab, .demo button, .stop-links a');
    if (b && sound.on && !b.closest('.play')) sound.ui('tick');
  });

  // Debug read-out for testing: ?debug=1
  if (/[?&]debug=1/.test(location.search)) window.__voyage = { scene, worlds, tops, sound, get current() { return current; } };
})();
