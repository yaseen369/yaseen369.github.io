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
    if (open) {
      panel.hidden = false;
      if (!instant && !reduceMotion) panel.animate([{ height: '0px', opacity: 0 }, { height: panel.scrollHeight + 'px', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.22,1,.36,1)' });
    } else if (instant || reduceMotion) {
      panel.hidden = true;
    } else {
      const a = panel.animate([{ height: panel.offsetHeight + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
      a.onfinish = () => { if (btn.getAttribute('aria-expanded') === 'false') panel.hidden = true; };
    }
  }
  function toggle(row, forceOpen) {
    const open = forceOpen ?? !row.classList.contains('is-open');
    // One project at a time, so the page stays short. Close the others at once so this one doesn't jump.
    rows.forEach((r) => { if (r !== row) setOpen(r, false, true); });
    setOpen(row, open);
    peek.classList.remove('is-on');
    rowsEl.classList.remove('is-hover');
    if (open) requestAnimationFrame(() => row.scrollIntoView({ behavior: smooth, block: 'start' }));
  }
  document.addEventListener('portfolio:go', (e) => {
    const row = rows.find((r) => r.id === e.detail);
    if (!row) return;
    e.preventDefault();
    toggle(row, true);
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
})();
