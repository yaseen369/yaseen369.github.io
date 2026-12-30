/* ==========================================================
   Look 3: Studio
   Letters you can grab and throw, a project index with a
   screenshot that follows the pointer, and a playground where
   a visitor designs their own website.
   ========================================================== */
(function () {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const smooth = reduceMotion ? 'auto' : 'smooth';

  /* ---------- the top bar hides on the way down ---------- */
  const top = $('.top');
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (Math.abs(y - lastY) > 6) { top.classList.toggle('is-hidden', y > lastY && y > 300); lastY = y; }
  }, { passive: true });
  top.addEventListener('focusin', () => top.classList.remove('is-hidden'));

  /* ---------- hero: letters you can throw ---------- */
  const hero = $('.hero-name');
  const letters = [];
  $$('.line', hero).forEach((line) => {
    const amp = $('.amp', line);
    const text = [...line.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('');
    [...line.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
    [...text].forEach((c) => {
      const s = document.createElement('span');
      s.className = 'L';
      s.textContent = c;
      line.insertBefore(s, amp || null);
    });
    if (amp) amp.classList.add('L');
  });
  $$('.L', hero).forEach((el) => letters.push({ el, x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0, held: false }));
  let px = -9999, py = -9999, raf = 0, held = null;
  function stepLetters() {
    raf = 0;
    let moving = false;
    for (const L of letters) {
      if (L.held) { moving = true; continue; }
      // Push away from the pointer a little.
      if (finePointer && !held) {
        const r = L.el.getBoundingClientRect();
        const cx = r.left + r.width / 2 - L.x, cy = r.top + r.height / 2 - L.y;
        const dx = cx + L.x - px, dy = cy + L.y - py, d = Math.hypot(dx, dy);
        if (d < 120 && d > 0) { const f = (1 - d / 120) * 1.6; L.vx += (dx / d) * f; L.vy += (dy / d) * f; }
      }
      // A spring pulls each letter home.
      L.vx += -L.x * 0.06; L.vy += -L.y * 0.06; L.vr += -L.r * 0.06;
      L.vx *= 0.86; L.vy *= 0.86; L.vr *= 0.86;
      L.x += L.vx; L.y += L.vy; L.r += L.vr;
      if (Math.abs(L.x) + Math.abs(L.y) + Math.abs(L.vx) + Math.abs(L.vy) + Math.abs(L.r) > 0.05) moving = true;
      else { L.x = L.y = L.vx = L.vy = L.r = L.vr = 0; }
      L.el.style.transform = L.x || L.y || L.r ? `translate(${L.x}px, ${L.y}px) rotate(${L.r}deg)` : '';
    }
    if (moving || px > -9999) raf = requestAnimationFrame(stepLetters);
  }
  const kick = () => { if (!raf && !reduceMotion) raf = requestAnimationFrame(stepLetters); };
  if (!reduceMotion) {
    const heroSec = $('.hero');
    heroSec.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { px = e.clientX; py = e.clientY; kick(); } }, { passive: true });
    heroSec.addEventListener('pointerleave', () => { px = py = -9999; });
    hero.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.L');
      if (!el) return;
      if (e.pointerType === 'mouse') e.preventDefault();
      const L = letters.find((l) => l.el === el);
      // On a touch screen a tap flicks the letter, so the page still scrolls under your finger.
      if (e.pointerType !== 'mouse') {
        L.vx = (Math.random() - 0.5) * 40; L.vy = -18 - Math.random() * 18; L.vr = (Math.random() - 0.5) * 60;
        el.classList.add('is-hit');
        setTimeout(() => el.classList.remove('is-hit'), 1200);
        kick();
        return;
      }
      held = { L, sx: e.clientX - L.x, sy: e.clientY - L.y, lx: e.clientX, ly: e.clientY, t: performance.now(), vx: 0, vy: 0 };
      L.held = true;
      el.classList.add('is-held', 'is-hit');
      try { hero.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      kick();
    });
    hero.addEventListener('pointermove', (e) => {
      if (!held) return;
      const now = performance.now(), dt = Math.max(1, now - held.t);
      held.vx = (e.clientX - held.lx) / dt * 16; held.vy = (e.clientY - held.ly) / dt * 16;
      held.lx = e.clientX; held.ly = e.clientY; held.t = now;
      const L = held.L;
      L.x = e.clientX - held.sx; L.y = e.clientY - held.sy;
      L.r = clamp(L.x * 0.08, -40, 40);
      L.el.style.transform = `translate(${L.x}px, ${L.y}px) rotate(${L.r}deg)`;
    });
    const release = () => {
      if (!held) return;
      const L = held.L;
      L.held = false;
      L.vx = clamp(held.vx, -60, 60); L.vy = clamp(held.vy, -60, 60); L.vr = L.vx * 0.6;
      L.el.classList.remove('is-held');
      setTimeout(() => L.el.classList.remove('is-hit'), 1200);
      held = null;
      kick();
    };
    hero.addEventListener('pointerup', release);
    hero.addEventListener('pointercancel', release);
  }

  /* ---------- intro: words come in as you scroll ---------- */
  const intro = $('.intro-text');
  if (intro) {
    const text = intro.textContent.trim();
    intro.setAttribute('aria-label', text);
    intro.innerHTML = text.split(/\s+/).map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(' ');
    const ws = $$('.w', intro);
    const update = () => {
      const r = intro.getBoundingClientRect();
      const p = reduceMotion ? 1 : clamp((innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35), 0, 1);
      const n = Math.round(p * ws.length);
      ws.forEach((w, i) => w.classList.toggle('is-on', i < n));
    };
    addEventListener('scroll', update, { passive: true });
    update();
  }

  /* ---------- work: an index that opens ---------- */
  const rowsEl = $('.rows');
  const rows = $$('.row');
  const peek = $('.peek');
  const peekImg = $('img', peek);
  let mx = 0, my = 0, ix = 0, iy = 0, peekRaf = 0;
  function followPeek() {
    ix += (mx - ix) * 0.18; iy += (my - iy) * 0.18;
    peek.style.left = ix + 'px'; peek.style.top = iy + 'px';
    peekRaf = peek.classList.contains('is-on') ? requestAnimationFrame(followPeek) : 0;
  }
  rows.forEach((row, i) => {
    const btn = $('.row-btn', row);
    if (finePointer) {
      btn.addEventListener('pointerenter', (e) => {
        if (row.classList.contains('is-open')) return;
        rowsEl.classList.add('is-hover');
        row.classList.add('is-hover');
        peekImg.src = row.dataset.img;
        if (!peek.classList.contains('is-on')) { ix = mx = e.clientX; iy = my = e.clientY; }
        peek.style.setProperty('--rot', (i % 2 ? 3 : -3) + 'deg');
        peek.classList.add('is-on');
        if (!peekRaf) peekRaf = requestAnimationFrame(followPeek);
      });
      btn.addEventListener('pointermove', (e) => { mx = e.clientX + 40; my = e.clientY; });
      btn.addEventListener('pointerleave', () => {
        row.classList.remove('is-hover');
        rowsEl.classList.remove('is-hover');
        peek.classList.remove('is-on');
      });
    }
    btn.addEventListener('click', () => toggle(row));
  });
  function setOpen(row, open, instant) {
    const btn = $('.row-btn', row);
    const panel = $('.row-case', row);
    if (open === (btn.getAttribute('aria-expanded') === 'true')) return;
    btn.setAttribute('aria-expanded', String(open));
    row.classList.toggle('is-open', open);
    const t = $('.row-tog-t', row);
    if (t) t.textContent = open ? 'Hide details' : 'Show details';
    if (open) {
      panel.hidden = false;
      $$('.rv', panel).forEach((el) => el.classList.add('is-in'));
      if (!instant && !reduceMotion) panel.animate([{ height: '0px', opacity: 0 }, { height: panel.scrollHeight + 'px', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.22,1,.36,1)' });
    } else if (instant || reduceMotion) {
      panel.hidden = true;
    } else {
      const a = panel.animate([{ height: panel.offsetHeight + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
      a.onfinish = () => { if (btn.getAttribute('aria-expanded') === 'false') panel.hidden = true; };
    }
    syncAll();
  }
  // Every project starts open. Visitors can hide one, or all of them at once.
  function toggle(row, forceOpen) {
    const open = forceOpen ?? !row.classList.contains('is-open');
    const wasOpen = row.classList.contains('is-open');
    peek.classList.remove('is-on');
    rowsEl.classList.remove('is-hover');
    // When a long project closes, keep its title in view instead of leaving the visitor further down the page.
    const before = row.getBoundingClientRect().top;
    setOpen(row, open);
    if (wasOpen && !open && before < 0) requestAnimationFrame(() => row.scrollIntoView({ behavior: 'auto', block: 'start' }));
  }
  const allTog = $('.all-tog');
  function syncAll() {
    if (!allTog) return;
    const anyOpen = rows.some((r) => r.classList.contains('is-open'));
    allTog.textContent = anyOpen ? 'Hide all details' : 'Show all details';
    allTog.setAttribute('aria-pressed', String(!anyOpen));
  }
  if (allTog) allTog.addEventListener('click', () => {
    const open = !rows.some((r) => r.classList.contains('is-open'));
    rows.forEach((r) => setOpen(r, open, true));
    if (!open) $('#work').scrollIntoView({ behavior: 'auto', block: 'start' });
  });
  document.addEventListener('portfolio:go', (e) => {
    const row = rows.find((r) => r.id === e.detail);
    if (!row) return;
    e.preventDefault();
    setOpen(row, true, true);
    requestAnimationFrame(() => row.scrollIntoView({ behavior: smooth, block: 'start' }));
  });

  /* ---------- playground: design a site ---------- */
  const site = $('.site');
  const bizIn = $('.biz'), tagIn = $('.tag');
  const sH = $('.s-h', site), sLogo = $('.s-logo', site), sP = $('.s-p', site), sUrl = $('.site-url', site);
  function pop() {
    if (reduceMotion) return;
    site.classList.remove('is-pop'); void site.offsetWidth; site.classList.add('is-pop');
  }
  function applyText() {
    const name = bizIn.value.trim() || 'Your business';
    sH.textContent = name;
    sLogo.textContent = name;
    sP.textContent = tagIn.value.trim() || '\u00a0';
    const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');
    sUrl.textContent = (slug || 'yourbusiness') + '.com';
  }
  bizIn.addEventListener('input', applyText);
  tagIn.addEventListener('input', applyText);
  function setChip(group, value) {
    $$('.chip', group).forEach((c) => { const on = c.dataset.v === value; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); });
    site.dataset[group.dataset.k] = value;
  }
  $$('.chips[data-k]').forEach((g) => $$('.chip', g).forEach((c) => c.addEventListener('click', () => { setChip(g, c.dataset.v); pop(); })));
  const sws = $$('.sw');
  function setColor(c) {
    sws.forEach((s) => { const on = s.dataset.c === c; s.classList.toggle('is-on', on); s.setAttribute('aria-pressed', String(on)); });
    site.style.setProperty('--a', c);
  }
  sws.forEach((s) => s.addEventListener('click', () => setColor(s.dataset.c)));
  const radius = $('.radius');
  radius.addEventListener('input', () => site.style.setProperty('--r', radius.value + 'px'));
  const rtl = $('.rtl');
  rtl.addEventListener('click', () => {
    const ar = rtl.getAttribute('aria-pressed') !== 'true';
    rtl.setAttribute('aria-pressed', String(ar));
    site.setAttribute('dir', ar ? 'rtl' : 'ltr');
    $$('[data-en]', site).forEach((el) => { el.textContent = ar ? el.dataset.ar : el.dataset.en; });
    pop();
  });
  const pick = (a) => a[(Math.random() * a.length) | 0];
  $('.shuffle').addEventListener('click', () => {
    $$('.chips[data-k]').forEach((g) => setChip(g, pick($$('.chip', g)).dataset.v));
    setColor(pick(sws).dataset.c);
    radius.value = pick([0, 6, 14, 22, 28]);
    site.style.setProperty('--r', radius.value + 'px');
    pop();
  });
  applyText();

  /* ---------- services tilt toward the pointer ---------- */
  if (finePointer && !reduceMotion) $$('.svc').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 14}deg)`;
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });

  /* ---------- steps underline themselves ---------- */
  const stepIO = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); stepIO.unobserve(e.target); }
  }), { threshold: 0.5 });
  $$('.step').forEach((s) => stepIO.observe(s));

  /* ---------- stack: the projects that use a skill light up ---------- */
  const names = $$('.used-names li');
  document.addEventListener('portfolio:skill', (e) => names.forEach((n) => n.classList.toggle('is-hot', e.detail.includes(n.dataset.id))));

  /* ---------- contact: letters near the pointer turn italic ---------- */
  const ch = $('.contact-h');
  if (ch) {
    const text = ch.textContent;
    ch.setAttribute('aria-label', text);
    ch.innerHTML = text.split(' ').map((word) => `<span style="white-space:nowrap" aria-hidden="true">${[...word].map((c) => `<span class="ch">${c}</span>`).join('')}</span>`).join(' ');
    if (finePointer && !reduceMotion) {
      const chars = $$('.ch', ch);
      let fx = 0, fy = 0, r2 = 0;
      const update = () => {
        r2 = 0;
        chars.forEach((c) => { const r = c.getBoundingClientRect(); c.classList.toggle('is-it', Math.hypot(fx - (r.left + r.width / 2), fy - (r.top + r.height / 2)) < 110); });
      };
      const contact = $('.contact');
      contact.addEventListener('pointermove', (e) => { fx = e.clientX; fy = e.clientY; if (!r2) r2 = requestAnimationFrame(update); });
      contact.addEventListener('pointerleave', () => chars.forEach((c) => c.classList.remove('is-it')));
    }
  }

  /* ==========================================================
     Scroll effects
     ========================================================== */
  const html = document.documentElement;
  const vh = () => innerHeight;

  /* section titles rise word by word */
  $$('.head h2').forEach((h) => {
    let i = 0;
    const walk = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(part); return; }
          const w = document.createElement('span'); w.className = 'wd';
          const inner = document.createElement('span'); inner.textContent = part; inner.style.setProperty('--i', i++);
          w.append(inner); frag.append(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) walk(n);
    });
    walk(h);
  });
  // Screens, demos and other blocks open like a curtain when they come in.
  $$('.case-demo, .site-wrap, .row-thumb').forEach((el) => el.classList.add('rv'));
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  $$('.head h2').forEach((el) => io.observe(el));
  // A block hidden by its own clip is never seen as on screen, and its pictures
  // would never load. So watch the block's parent, which is not clipped.
  const rvIO = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    $$(':scope > .rv', e.target).forEach((el) => el.classList.add('is-in'));
    rvIO.unobserve(e.target);
  }), { threshold: 0, rootMargin: '0px 0px -8% 0px' });
  $$('.rv').forEach((el) => rvIO.observe(el.parentElement));

  /* numbers count up */
  const numIO = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    numIO.unobserve(e.target);
    const dd = e.target, end = parseInt(dd.textContent, 10);
    if (reduceMotion || !end) return;
    const t0 = performance.now();
    const tick = (t) => { const k = clamp((t - t0) / 1400, 0, 1); dd.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
    dd.textContent = '0';
    requestAnimationFrame(tick);
  }), { threshold: 0.6 });
  $$('.nums dd').forEach((d) => numIO.observe(d));

  /* the hero is a short scene: the name splits, the face turns, a line appears */
  const scene = $('.hero-scene');
  const heroHead = $('.hero-head');
  const lines = $$('.hero-name .line');
  const hint = $('.hero-foot .hint');
  const nameEl = $('.hero-name');
  const faceEl = $('.face');
  const sceneLine = $('.scene-line');
  let sceneWords = [];
  if (sceneLine) {
    const walk = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(part); return; }
          const w = document.createElement('span'); w.className = 'sw2'; w.textContent = part; frag.append(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) walk(n);
    });
    walk(sceneLine);
    sceneWords = $$('.sw2', sceneLine);
  }
  const sceneFits = () => !reduceMotion && vh() >= 560;
  html.classList.toggle('scene-on', sceneFits());

  /* services slide sideways on big screens */
  const svc = $('.services'), svcGrid = $('.svc-grid');
  const hFits = () => !reduceMotion && innerWidth >= 1100 && vh() >= 620;
  function layoutServices() {
    const on = hFits();
    html.classList.toggle('h-on', on);
    if (!on) { svc.style.height = ''; svcGrid.style.removeProperty('--hx'); return; }
    const extra = Math.max(0, svcGrid.scrollWidth - innerWidth);
    svc.style.height = (vh() + extra + vh() * 0.25) + 'px';
    svc.dataset.extra = extra;
  }

  const bar = $('.progress span');
  const band = $('.band'), bandIn = $('.band-in');
  const stepsLine = $('.steps-line span'), steps = $('.steps');
  const contact = $('.contact');
  let lastScroll = scrollY, vel = 0, ticking = false;

  function frame() {
    ticking = false;
    const y = scrollY, H = vh();
    // progress bar
    const max = document.documentElement.scrollHeight - H;
    bar.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0);

    // hero scene
    if (scene && html.classList.contains('scene-on')) {
      const r = scene.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - H), 0, 1);
      heroHead.style.opacity = clamp(1 - p * 3.2, 0, 1);
      heroHead.style.transform = `translateY(${-p * 90}px)`;
      const spread = p * 30;
      if (lines[0]) lines[0].style.transform = `translateX(${-spread}vw)`;
      if (lines[1]) lines[1].style.transform = `translateX(${spread}vw)`;
      nameEl.style.opacity = clamp(1 - (p - 0.15) * 2.6, 0, 1);
      if (hint) hint.style.opacity = clamp(1 - p * 5, 0, 1);
      const lp = clamp((p - 0.3) / 0.15, 0, 1);
      sceneLine.style.opacity = lp;
      sceneLine.style.transform = `translateX(-50%) translateY(${(1 - lp) * 30}px)`;
      const wp = clamp((p - 0.35) / 0.45, 0, 1);
      const n = Math.round(wp * sceneWords.length);
      sceneWords.forEach((w, i) => w.classList.toggle('is-on', i < n));
      faceEl.style.setProperty('--halo', (1 + p * 0.6).toFixed(3));
      faceEl.style.transform = `translateY(${-p * 6}vh) scale(${1 + p * 0.12})`;
      window.dispatchEvent(new CustomEvent('face:scroll', { detail: p }));
    } else if (scene) {
      const r = scene.getBoundingClientRect();
      window.dispatchEvent(new CustomEvent('face:scroll', { detail: clamp(-r.top / Math.max(1, r.height), 0, 1) }));
    }

    // band leans with scroll speed
    vel = vel * 0.8 + (y - lastScroll) * 0.2;
    lastScroll = y;
    if (!reduceMotion && band) {
      bandIn.style.setProperty('--skew', clamp(-vel * 0.25, -14, 14).toFixed(2) + 'deg');
      band.style.setProperty('--bx', (-y * 0.08 % 400).toFixed(1) + 'px');
    }

    // services sideways
    if (html.classList.contains('h-on')) {
      const r = svc.getBoundingClientRect();
      const span = Math.max(1, r.height - H);
      const p = clamp(-r.top / span, 0, 1);
      svcGrid.style.setProperty('--hx', (-p * Number(svc.dataset.extra || 0)).toFixed(1) + 'px');
    }

    // process line
    if (stepsLine && steps) {
      const r = steps.getBoundingClientRect();
      stepsLine.parentElement.style.setProperty('--p', 0);
      stepsLine.style.setProperty('--p', clamp((H * 0.85 - r.top) / (r.height + H * 0.3), 0, 1).toFixed(3));
    }

    // contact grows open
    if (contact && !reduceMotion) {
      const r = contact.getBoundingClientRect();
      const q = clamp((H - r.top) / (H * 0.6), 0, 1);
      contact.style.setProperty('--cx', ((1 - q) * Math.min(innerWidth * 0.08, 110)).toFixed(1) + 'px');
    }
    if (Math.abs(vel) > 0.3) { ticking = true; requestAnimationFrame(frame); }
  }
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { html.classList.toggle('scene-on', sceneFits()); layoutServices(); onScroll(); });
  layoutServices();
  // Fonts change widths, so measure again once they are in.
  if (document.fonts) document.fonts.ready.then(() => { layoutServices(); onScroll(); });
  addEventListener('load', () => { layoutServices(); onScroll(); });
  frame();
})();
