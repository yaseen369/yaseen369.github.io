/* ==========================================================
   Look 1: Ember
   Sparks in the hero, a name that lights up, words that catch
   fire as you scroll, projects on a turning arc, a case panel
   for each project, and sparks that become a web page.
   ========================================================== */
(function () {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------- top bar, rail and section index ---------- */
  const top = $('.top');
  const rail = $('.rail');
  function onScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    rail.style.setProperty('--p', max > 0 ? clamp(scrollY / max, 0, 1) : 0);
    top.classList.toggle('is-scrolled', scrollY > 40);
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  const ixLinks = $$('.index a');
  const secs = ixLinks.map((a) => document.getElementById(a.dataset.sec)).filter(Boolean);
  function markSection() {
    const mid = innerHeight * 0.45;
    let cur = secs[0];
    for (const s of secs) if (s.getBoundingClientRect().top <= mid) cur = s;
    ixLinks.forEach((a) => a.classList.toggle('is-on', a.dataset.sec === cur.id));
  }
  addEventListener('scroll', markSection, { passive: true });
  markSection();

  /* ---------- hero: the name lights up letter by letter ---------- */
  const glow = $('.glow');
  if (glow) {
    const dot = $('.dot', glow);
    const text = glow.firstChild.textContent;
    glow.firstChild.remove();
    const frag = document.createDocumentFragment();
    text.split(' ').forEach((word, wi, all) => {
      const w = document.createElement('span');
      w.className = 'word';
      [...word].forEach((c) => {
        const s = document.createElement('span');
        s.className = 'ch';
        s.textContent = c;
        w.appendChild(s);
      });
      if (wi === all.length - 1) w.dataset.last = '1';
      frag.appendChild(w);
      if (wi < all.length - 1) frag.appendChild(document.createTextNode(' '));
    });
    glow.insertBefore(frag, dot);
    // Keep the full stop on the same line as the last word.
    $('.word[data-last]', glow).appendChild(dot);
    dot.classList.add('ch');
    const chars = $$('.ch', glow);
    if (reduceMotion) chars.forEach((c) => c.classList.add('is-lit'));
    else {
      const order = chars.map((c, i) => i).sort(() => Math.random() - 0.5);
      order.forEach((i, k) => setTimeout(() => chars[i].classList.add('is-lit'), 250 + k * 55 + Math.random() * 120));
    }
  }

  /* ---------- hero: what I build, word by word ---------- */
  const swap = $('.swap-word');
  if (swap && !reduceMotion) {
    const words = ['websites', 'web apps', 'AI tools', 'games'];
    let w = 0;
    setInterval(() => {
      if (document.hidden) return;
      swap.classList.add('is-out');
      setTimeout(() => {
        w = (w + 1) % words.length;
        swap.textContent = words[w];
        swap.classList.remove('is-out');
        swap.classList.add('is-in');
        requestAnimationFrame(() => requestAnimationFrame(() => swap.classList.remove('is-in')));
      }, 380);
    }, 2600);
  }

  /* ---------- hero: sparks that rise and scatter from the pointer ---------- */
  const hero = $('.hero');
  const heat = $('.heat');
  const sc = $('.sparks');
  if (sc) {
    const ctx = sc.getContext('2d');
    let W = 0, H = 0, dpr = 1, sparks = [], visible = true, raf = 0;
    let px = -9999, py = -9999, pActive = false;
    const make = (x, y, burst) => ({
      x: x ?? Math.random() * W,
      y: y ?? H + Math.random() * H * 0.3,
      vx: burst ? (Math.random() - 0.5) * 2.4 : (Math.random() - 0.5) * 0.3,
      vy: burst ? -Math.random() * 2.2 - 0.4 : -Math.random() * 0.7 - 0.25,
      r: Math.random() * 1.6 + 0.4,
      life: burst ? 1 : 0.4 + Math.random() * 0.6, decay: burst ? 0.012 + Math.random() * 0.02 : 0,
      hue: 18 + Math.random() * 22, tw: Math.random() * Math.PI * 2,
    });
    function size() {
      const r = sc.getBoundingClientRect();
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      sc.width = W * dpr; sc.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(clamp((W * H) / 14000, 40, 120));
      sparks = Array.from({ length: count }, () => { const s = make(); s.y = Math.random() * H; return s; });
      if (reduceMotion) draw();
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (const s of sparks) {
        // Ambient sparks fade out near the top; bursts fade as they burn.
        const a = clamp(s.life, 0, 1) * clamp(s.y / (H * 0.35), 0, 1) * (0.55 + 0.45 * Math.sin(s.tw));
        ctx.fillStyle = `hsla(${s.hue}, 100%, ${60 + s.r * 8}%, ${a})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        if (s.r > 1.3) {
          ctx.fillStyle = `hsla(${s.hue}, 100%, 60%, ${a * 0.12})`;
          ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 5, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    function step() {
      raf = 0;
      if (!visible || document.hidden) return;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        if (pActive) {
          const dx = s.x - px, dy = s.y - py, d2 = dx * dx + dy * dy;
          if (d2 < 22000) { const f = (1 - d2 / 22000) * 0.35; const d = Math.sqrt(d2) || 1; s.vx += (dx / d) * f; s.vy += (dy / d) * f; }
        }
        s.vx *= 0.985; s.vy = s.vy * 0.985 - 0.006;
        s.x += s.vx + Math.sin(s.tw * 0.5) * 0.15; s.y += s.vy;
        s.tw += 0.08; s.life -= s.decay;
        if (s.life <= 0 || s.y < -20 || s.x < -20 || s.x > W + 20) {
          if (s.burst || sparks.length > 160) sparks.splice(i, 1);
          else sparks[i] = make();
        }
      }
      draw();
      raf = requestAnimationFrame(step);
    }
    const kick = () => { if (!raf && !reduceMotion) raf = requestAnimationFrame(step); };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }).observe(hero);
    document.addEventListener('visibilitychange', kick);
    new ResizeObserver(size).observe(sc);
    size();
    kick();
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      px = e.clientX - r.left; py = e.clientY - r.top; pActive = true;
      heat.style.setProperty('--hx', px + 'px');
      heat.style.setProperty('--hy', py + 'px');
      if (!reduceMotion && Math.random() < 0.5 && sparks.length < 200) {
        const s = make(px, py, true); s.burst = true; sparks.push(s);
      }
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { pActive = false; });
  }

  /* ---------- intro: words catch fire as you scroll ---------- */
  const burn = $('.burn');
  if (burn) {
    const words = burn.textContent.trim().split(/\s+/);
    burn.setAttribute('aria-label', burn.textContent.trim());
    burn.innerHTML = words.map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(' ');
    const ws = $$('.w', burn);
    if (reduceMotion) burn.classList.add('is-static');
    else {
      let last = -1;
      const update = () => {
        const r = burn.getBoundingClientRect();
        const p = clamp((innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.45), 0, 1);
        const n = Math.round(p * ws.length);
        if (n === last) return;
        last = n;
        ws.forEach((w, i) => {
          w.classList.toggle('is-lit', i < n);
          w.classList.toggle('is-hot', i < n && i >= n - 3 && n < ws.length);
        });
      };
      addEventListener('scroll', update, { passive: true });
      addEventListener('resize', update);
      update();
    }
  }

  /* ---------- work: the arc of cards ---------- */
  const arc = $('.arc');
  const cards = $$('.arc-card');
  const N = cards.length;
  const metaKind = $('.arc-meta-kind');
  const metaShort = $('.arc-meta-short');
  const live = $('.arc-live');
  const PROJECT = $$('.case-item').map((el) => ({
    id: el.id,
    kind: $('.case-head .mono', el).textContent,
    short: $('.case-short', el).textContent,
    live: ($$('.case-links a', el).find((a) => /live app/i.test(a.textContent)) || {}).href || '',
  }));
  let pos = 0, target = 0, front = -1, arcRaf = 0;
  let enabled = cards.map(() => true);
  const wrap = (d) => { d %= N; if (d > N / 2) d -= N; if (d < -N / 2) d += N; return d; };
  function spacing() { return cards[0].offsetWidth * (innerWidth < 600 ? 0.62 : 0.8); }
  function layout() {
    const sp = spacing();
    cards.forEach((c, i) => {
      const d = wrap(i - pos);
      const ad = Math.abs(d);
      const x = d * sp;
      const z = -ad * (innerWidth < 600 ? 140 : 190);
      const ry = clamp(-d * 26, -60, 60);
      const y = ad * ad * 6;
      c.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateY(${ry}deg)`;
      c.style.zIndex = String(100 - Math.round(ad * 10));
      c.style.opacity = String(clamp(1.35 - Math.max(0, ad - 1.2) * 0.9, 0, 1));
    });
    const f = ((Math.round(pos) % N) + N) % N;
    if (f !== front) setFront(f);
  }
  function setFront(f) {
    front = f;
    cards.forEach((c, i) => {
      c.classList.toggle('is-front', i === f);
      if (i !== f) setFlip(c, false);
      $('.arc-hit', c).setAttribute('aria-label', i === f ? `${$('.arc-name', c).textContent}: turn the card over` : `${$('.arc-name', c).textContent}: bring to the front`);
    });
    const p = PROJECT[f];
    metaKind.textContent = p.kind;
    metaShort.textContent = p.short;
    live.hidden = !p.live;
    if (p.live) live.href = p.live;
  }
  function setFlip(c, on) {
    c.classList.toggle('is-flipped', on);
    $('.arc-back', c).setAttribute('aria-hidden', String(!on));
    $('.arc-front', c).setAttribute('aria-hidden', String(on));
  }
  function animate() {
    arcRaf = 0;
    const diff = target - pos;
    if (Math.abs(diff) < 0.001 || reduceMotion) pos = target;
    else pos += diff * 0.14;
    layout();
    if (pos !== target) arcRaf = requestAnimationFrame(animate);
  }
  const kickArc = () => { if (!arcRaf) arcRaf = requestAnimationFrame(animate); };
  function goToCard(i) {
    // Take the short way round.
    target = Math.round(pos) + wrap(i - Math.round(pos));
    kickArc();
  }
  function stepCard(dir) {
    // Count from where the arc is heading, so quick clicks add up.
    let i = ((Math.round(target) % N) + N) % N, n = 0;
    do { i = (i + dir + N) % N; n++; } while (!enabled[i] && n < N);
    target = Math.round(target) + dir * n;
    kickArc();
  }
  $('.arc-prev').addEventListener('click', () => stepCard(-1));
  $('.arc-next').addEventListener('click', () => stepCard(1));
  $('.arc-turn').addEventListener('click', () => setFlip(cards[front], !cards[front].classList.contains('is-flipped')));
  $('.arc-open').addEventListener('click', () => openCase(front));
  arc.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepCard(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepCard(1); }
    else if (e.key === 'Enter' && e.target === arc) { e.preventDefault(); openCase(front); }
  });

  // Drag or swipe to turn. A short tap is a click.
  let drag = null;
  arc.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    drag = { x: e.clientX, y: e.clientY, pos, moved: false, id: e.pointerId, t: performance.now(), lastX: e.clientX, v: 0 };
  });
  arc.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) < 6) return;
      if (Math.abs(e.clientY - drag.y) > Math.abs(dx)) { drag = null; return; }   // a vertical scroll on a phone
      drag.moved = true;
      arc.classList.add('is-drag');
      try { arc.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    const now = performance.now();
    drag.v = (e.clientX - drag.lastX) / Math.max(1, now - drag.t);
    drag.t = now; drag.lastX = e.clientX;
    pos = drag.pos - dx / spacing();
    target = pos;
    layout();
  });
  function endDrag(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    arc.classList.remove('is-drag');
    if (!d.moved) return;
    const fling = clamp(-d.v * 2.2, -1.5, 1.5);
    let t = Math.round(pos + fling);
    // Skip cards the filter dims.
    for (let k = 0; k < N && !enabled[((t % N) + N) % N]; k++) t += fling >= 0 ? 1 : -1;
    target = t;
    kickArc();
    // Stop the click that follows a drag.
    const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    arc.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => arc.removeEventListener('click', stop, { capture: true }), 50);
  }
  arc.addEventListener('pointerup', endDrag);
  arc.addEventListener('pointercancel', endDrag);
  arc.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 4) return;   // vertical scroll stays scroll
    e.preventDefault();
    target += e.deltaX / 400;
    clearTimeout(arc._snap);
    arc._snap = setTimeout(() => { target = Math.round(target); kickArc(); }, 140);
    kickArc();
  }, { passive: false });
  cards.forEach((c, i) => $('.arc-hit', c).addEventListener('click', () => {
    if (i === front) setFlip(c, !c.classList.contains('is-flipped'));
    else goToCard(i);
  }));
  addEventListener('resize', layout);

  // Filters: dim the cards that don't match and turn to the first that does.
  const filters = $$('.filter');
  const count = $('.filters-count');
  filters.forEach((b) => b.addEventListener('click', () => {
    filters.forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
    const cat = b.dataset.cat;
    enabled = cards.map((c) => cat === 'all' || c.dataset.cats.split(' ').includes(cat));
    cards.forEach((c, i) => c.classList.toggle('is-dim', !enabled[i]));
    const n = enabled.filter(Boolean).length;
    count.textContent = `${n} of ${N}`;
    if (!enabled[front]) {
      let best = 0, bd = 99;
      enabled.forEach((on, i) => { const d = Math.abs(wrap(i - front)); if (on && d < bd) { bd = d; best = i; } });
      goToCard(best);
    }
  }));
  layout();

  /* ---------- the case panel: one project, opened ---------- */
  const caseEl = $('.case');
  const panel = $('.case-panel');
  const items = $$('.case-item');
  const caseCount = $('.case-count');
  let caseIndex = -1, lastFocus = null;
  function showItem(i) {
    caseIndex = (i + N) % N;
    items.forEach((it, k) => { it.hidden = k !== caseIndex; });
    caseCount.textContent = `${caseIndex + 1} / ${N}`;
    caseEl.setAttribute('aria-label', $('.case-name', items[caseIndex]).textContent);
    panel.scrollTop = 0;
    goToCard(caseIndex);
  }
  function openCase(i) {
    lastFocus = document.activeElement;
    showItem(i);
    if (caseEl.hidden) {
      caseEl.hidden = false;
      document.documentElement.classList.add('modal-open');
      requestAnimationFrame(() => requestAnimationFrame(() => caseEl.classList.add('is-open')));
      try { history.pushState({ pfCase: true }, ''); } catch (e) { /* ignore */ }
    }
    panel.focus({ preventScroll: true });
  }
  function hideCase() {
    if (caseEl.hidden) return;
    caseEl.classList.remove('is-open');
    document.documentElement.classList.remove('modal-open');
    setTimeout(() => { if (!caseEl.classList.contains('is-open')) caseEl.hidden = true; }, reduceMotion ? 0 : 420);
    PF.hideTip && PF.hideTip();
    const back = lastFocus && document.contains(lastFocus) ? lastFocus : $('.arc-open');
    back.focus({ preventScroll: true });
  }
  function closeCase() {
    if (history.state && history.state.pfCase) history.back();   // popstate hides it
    else hideCase();
  }
  addEventListener('popstate', () => { if (!(history.state && history.state.pfCase)) hideCase(); });
  $$('[data-close]', caseEl).forEach((b) => b.addEventListener('click', closeCase));
  $('.case-prev').addEventListener('click', () => showItem(caseIndex - 1));
  $('.case-next').addEventListener('click', () => showItem(caseIndex + 1));
  caseEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeCase(); return; }
    if (e.key !== 'Tab') return;
    const f = $$('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])', caseEl).filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // "Try CleanCut", a skill's project links and the stack tiles open the project here.
  const ids = PROJECT.map((p) => p.id);
  document.addEventListener('portfolio:go', (e) => {
    const i = ids.indexOf(e.detail);
    if (i < 0) return;
    e.preventDefault();
    openCase(i);
  });

  /* ---------- numbers roll when they come into view ---------- */
  $$('.odo').forEach((el) => {
    const value = el.dataset.value;
    el.setAttribute('aria-label', value);
    el.innerHTML = [...value].map((d) =>
      `<span class="digit" aria-hidden="true"><span class="digit-strip" data-d="${d}">${'0123456789'.split('').map((n) => `<span>${n}</span>`).join('')}</span></span>`).join('');
    const strips = $$('.digit-strip', el);
    const roll = () => strips.forEach((s) => { s.style.transform = `translateY(-${s.dataset.d}em)`; });
    if (reduceMotion) { roll(); return; }
    new IntersectionObserver(([e], o) => { if (e.isIntersecting) { roll(); o.disconnect(); } }, { threshold: 0.6 }).observe(el);
  });

  /* ---------- services: a warm light under the pointer ---------- */
  $$('.svc').forEach((card) => card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', e.clientX - r.left + 'px');
    card.style.setProperty('--my', e.clientY - r.top + 'px');
  }));

  /* ---------- stack: projects light up for the skill you point at ---------- */
  const tiles = $$('.heat-tiles li');
  document.addEventListener('portfolio:skill', (e) => {
    tiles.forEach((t) => t.classList.toggle('is-hot', e.detail.includes(t.dataset.id)));
  });

  /* ---------- method: sparks become a web page ---------- */
  const forge = $('.forge');
  if (forge) {
    const ctx = forge.getContext('2d');
    const label = $('.forge-label');
    const steps = $$('.step');
    const LABELS = ['Step 01 · Listen', 'Step 02 · Build', 'Step 03 · Launch'];
    const COUNT = innerWidth < 700 ? 320 : 560;
    let W = 0, H = 0, dpr = 1, stage = 0, visible = false, raf = 0, t = 0;
    let shapes = [];
    const pts = Array.from({ length: COUNT }, () => ({ x: Math.random(), y: Math.random(), tx: 0, ty: 0, j: Math.random() * 6.28, s: Math.random() }));

    // Points along the outline of a rectangle, or filling it.
    function rectLine(out, x, y, w, h, n) {
      const per = 2 * (w + h);
      for (let k = 0; k < n; k++) {
        let d = (k / n) * per;
        if (d < w) out.push([x + d, y]);
        else if ((d -= w) < h) out.push([x + w, y + d]);
        else if ((d -= h) < w) out.push([x + w - d, y + h]);
        else out.push([x, y + h - (d - w)]);
      }
    }
    function rectFill(out, x, y, w, h, n) { for (let k = 0; k < n; k++) out.push([x + Math.random() * w, y + Math.random() * h]); }
    function hline(out, x, y, w, n) { for (let k = 0; k < n; k++) out.push([x + (k / Math.max(1, n - 1)) * w, y]); }
    function build() {
      // Shapes in a 0..1 square, scaled to the canvas later.
      const noise = Array.from({ length: COUNT }, () => [0.08 + Math.random() * 0.84, 0.08 + Math.random() * 0.84]);
      const wire = [];
      rectLine(wire, 0.06, 0.06, 0.88, 0.88, 120);           // the browser window
      hline(wire, 0.06, 0.15, 0.88, 40);                     // its address bar
      [0.1, 0.13, 0.16].forEach((x) => wire.push([x, 0.105], [x + 0.004, 0.105]));
      rectLine(wire, 0.12, 0.22, 0.76, 0.28, 90);             // the hero block
      hline(wire, 0.17, 0.31, 0.4, 24); hline(wire, 0.17, 0.36, 0.3, 18);
      rectLine(wire, 0.17, 0.41, 0.14, 0.05, 20);             // a button
      [0.12, 0.385, 0.65].forEach((x) => rectLine(wire, x, 0.56, 0.23, 0.3, 50));   // three cards
      const page = [];
      rectLine(page, 0.06, 0.06, 0.88, 0.88, 90);
      hline(page, 0.06, 0.15, 0.88, 30);
      rectFill(page, 0.12, 0.22, 0.76, 0.28, 130);
      hline(page, 0.17, 0.31, 0.4, 22); hline(page, 0.17, 0.36, 0.3, 16);
      rectFill(page, 0.17, 0.41, 0.14, 0.05, 26);
      [0.12, 0.385, 0.65].forEach((x) => { rectFill(page, x, 0.56, 0.23, 0.14, 40); hline(page, x + 0.02, 0.75, 0.16, 8); hline(page, x + 0.02, 0.79, 0.11, 6); });
      const fit = (arr) => Array.from({ length: COUNT }, (_, k) => arr[k % arr.length]);
      shapes = [fit(noise), fit(wire), fit(page)];
      shapes[1].sort(() => Math.random() - 0.5);
      setTargets();
    }
    function setTargets() {
      const sh = shapes[stage];
      pts.forEach((p, k) => { p.tx = sh[k][0]; p.ty = sh[k][1]; });
    }
    function size() {
      const r = forge.getBoundingClientRect();
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      forge.width = W * dpr; forge.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduceMotion || !visible) frame(true);
    }
    function frame(still) {
      t += 0.016;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      const hot = stage === 2;
      for (const p of pts) {
        if (still) { p.x = p.tx; p.y = p.ty; }
        else {
          const k = 0.05 + p.s * 0.05;
          p.x = lerp(p.x, p.tx, k); p.y = lerp(p.y, p.ty, k);
        }
        const drift = stage === 0 ? 0.012 : 0.0025;
        const x = (p.x + Math.sin(t * 1.3 + p.j) * drift) * W;
        const y = (p.y + Math.cos(t * 1.1 + p.j) * drift) * H;
        const a = (0.5 + 0.5 * Math.sin(t * 3 + p.j * 3)) * (hot ? 0.9 : 0.7) + 0.2;
        ctx.fillStyle = hot ? `rgba(255, ${170 + p.s * 60 | 0}, ${110 + p.s * 60 | 0}, ${a})` : `rgba(255, ${110 + p.s * 70 | 0}, 50, ${a})`;
        const r = hot ? 1.5 : 1.2;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      if (hot) {
        ctx.fillStyle = 'rgba(255, 140, 70, .08)';
        ctx.fillRect(0.06 * W, 0.06 * H, 0.88 * W, 0.88 * H);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    function loop() {
      raf = 0;
      if (!visible || document.hidden) return;
      frame(false);
      raf = requestAnimationFrame(loop);
    }
    const kick = () => { if (!raf && !reduceMotion && visible) raf = requestAnimationFrame(loop); };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }).observe($('.method'));
    document.addEventListener('visibilitychange', kick);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const k = steps.indexOf(e.target);
        steps.forEach((s, i) => s.classList.toggle('is-on', i === k));
        if (k !== stage) {
          stage = k;
          label.textContent = LABELS[k];
          setTargets();
          if (reduceMotion) frame(true);
        }
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach((s) => io.observe(s));
    steps[0].classList.add('is-on');
    build();
    new ResizeObserver(size).observe(forge);
  }

  /* ---------- contact: letters near the pointer glow ---------- */
  const flex = $('.flex-type');
  if (flex) {
    const text = flex.textContent;
    flex.setAttribute('aria-label', text);
    flex.innerHTML = text.split(' ').map((word) =>
      `<span style="white-space:nowrap" aria-hidden="true">${[...word].map((c) => `<span class="ch">${c}</span>`).join('')}</span>`).join(' ');
    if (finePointer && !reduceMotion) {
      const chars = $$('.ch', flex);
      let fx = 0, fy = 0, raf = 0;
      const update = () => {
        raf = 0;
        chars.forEach((ch) => {
          const r = ch.getBoundingClientRect();
          ch.classList.toggle('is-hot', Math.hypot(fx - (r.left + r.width / 2), fy - (r.top + r.height / 2)) < 140);
        });
      };
      const contact = $('.contact');
      contact.addEventListener('pointermove', (e) => { fx = e.clientX; fy = e.clientY; if (!raf) raf = requestAnimationFrame(update); });
      contact.addEventListener('pointerleave', () => chars.forEach((c) => c.classList.remove('is-hot')));
    }
  }
})();
