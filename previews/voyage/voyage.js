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

  /* ---------- project stops: open by default, can be hidden ---------- */
  const stops = $$('.stop');
  function setOpen(stop, open, instant) {
    const btn = $('.tog', stop), body = $('.stop-body', stop);
    if (open === (btn.getAttribute('aria-expanded') === 'true')) return;
    btn.setAttribute('aria-expanded', String(open));
    $('.tog-t', btn).textContent = open ? 'Hide details' : 'Show details';
    stop.classList.toggle('is-closed', !open);
    if (open) {
      body.hidden = false;
      if (!instant && !reduceMotion) body.animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.16,1,.3,1)' });
      dispatchEvent(new Event('resize'));   // let the demos measure themselves again
    } else if (instant || reduceMotion) {
      body.hidden = true;
    } else {
      const a = body.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(16px)' }], { duration: 300, easing: 'ease-in' });
      a.onfinish = () => { if (btn.getAttribute('aria-expanded') === 'false') body.hidden = true; measure(); };
    }
    syncAll();
    setTimeout(measure, 650);
  }
  stops.forEach((stop) => $('.tog', stop).addEventListener('click', () => {
    const open = stop.classList.contains('is-closed');
    const top = stop.getBoundingClientRect().top;
    setOpen(stop, open);
    if (!open && top < 0) setTimeout(() => stop.scrollIntoView({ behavior: 'auto', block: 'start' }), 320);
  }));
  const allTog = $('.all-tog');
  function syncAll() {
    if (!allTog) return;
    const anyOpen = stops.some((s) => !s.classList.contains('is-closed'));
    allTog.textContent = anyOpen ? 'Hide all details' : 'Show all details';
    allTog.setAttribute('aria-pressed', String(!anyOpen));
  }
  if (allTog) allTog.addEventListener('click', () => {
    const open = !stops.some((s) => !s.classList.contains('is-closed'));
    stops.forEach((s) => setOpen(s, open, true));
    measure();
  });
  document.addEventListener('portfolio:go', (e) => {
    const stop = stops.find((s) => s.id === e.detail);
    if (!stop) return;
    e.preventDefault();
    setOpen(stop, true, true);
    requestAnimationFrame(() => stop.scrollIntoView({ behavior: smooth, block: 'start' }));
  });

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
    tops = worlds.map((w) => { const r = w.getBoundingClientRect(); return { top: r.top + scrollY, h: r.height }; });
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
    if (t) scene.p = clamp((mid - t.top) / Math.max(t.h, 1), 0, 1);
    scene.v = 0;
    if (introWords.length) {
      const r = intro.getBoundingClientRect();
      const p = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35), 0, 1);
      const n = Math.round(p * introWords.length);
      introWords.forEach((w, k) => w.classList.toggle('is-on', k < n));
    }
  }

  /* ---------- the canvas behind everything ---------- */
  const cv = $('.world-canvas');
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
      const cx = W * (W < 860 ? 0.5 : 0.72) + scene.mx * 30, cy = H * 0.52 + scene.my * 20;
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
      const cx = W * (W < 860 ? 0.5 : 0.75) + scene.mx * 30, cy = H * 0.5 + scene.my * 20;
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
      const ox = W * (W < 860 ? 0.5 : 0.7) - s / 2, oy = H * 0.5 - s * 0.38;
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
    s.src = 'voyage3d.js' + (v ? '?v=' + v : '');
    s.onerror = () => window.VOYAGE.give();
    document.body.appendChild(s);
  })();

  addEventListener('pointermove', (e) => { scene.tmx = e.clientX / innerWidth - 0.5; scene.tmy = e.clientY / innerHeight - 0.5; }, { passive: true });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { clearTimeout(resize.t); resize.t = setTimeout(resize, 120); });
  addEventListener('load', () => { measure(); onScroll(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); onScroll(); });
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

  /* ---------- sound (off until the visitor turns it on) ---------- */
  const soundBtn = $('.sound');
  let ac = null, master = null, droneGain = null, on = false;
  function startAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.connect(master);
    droneGain = ac.createGain(); droneGain.gain.value = 0.5; droneGain.connect(lp);
    [55, 82.4, 110.2, 164.8].forEach((f, i) => {
      const o = ac.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f;
      const g = ac.createGain(); g.gain.value = 0.18 / (i + 1);
      const lfo = ac.createOscillator(); lfo.frequency.value = 0.07 + i * 0.03;
      const lg = ac.createGain(); lg.gain.value = 0.08 / (i + 1);
      lfo.connect(lg); lg.connect(g.gain);
      o.connect(g); g.connect(droneGain); o.start(); lfo.start();
    });
    return true;
  }
  function sfx(kind) {
    if (!on || !ac) return;
    const t = ac.currentTime;
    const len = kind === 'board' ? 1.2 : 0.7;
    const buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length);
    const src = ac.createBufferSource(); src.buffer = buf;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(2400, t + len);
    const g = ac.createGain(); g.gain.value = 0.22;
    src.connect(bp); bp.connect(g); g.connect(ac.destination); src.start(t);
  }
  if (soundBtn) soundBtn.addEventListener('click', () => {
    if (!ac && !startAudio()) { PF.say && PF.say('Sound is not supported in this browser.'); return; }
    on = !on;
    if (ac.state === 'suspended') ac.resume();
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setTargetAtTime(on ? 0.5 : 0, ac.currentTime, 0.4);
    soundBtn.setAttribute('aria-pressed', String(on));
    $('.sound-t', soundBtn).textContent = on ? 'Sound on' : 'Sound off';
    if (on) sfx('whoosh');
  });

  // Debug read-out for testing: ?debug=1
  if (/[?&]debug=1/.test(location.search)) window.__voyage = { scene, worlds, tops, get current() { return current; } };
})();
