/* ==========================================================
   Studio: Yaseen's face as a cloud of dots.
   About 11,000 points sit on the shape of his face, found from one
   photo. Each surface dot knows which way it faces, so a light from
   the upper left shades the face as it turns. A second set of dots
   traces the eyes, brows and lips in the accent colour.
   No photo is loaded: only shape, never skin colours.
   It turns toward the pointer, turns as the page scrolls, and can
   be dragged sideways. Works on a plain 2D canvas, so every browser
   shows it.
   ========================================================== */
const fig = document.querySelector('.face');
const canvas = fig && fig.querySelector('.face-canvas');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

function fail(why) {
  if (!fig) return;
  // Add ?debug to the address to see why the model could not load.
  if (location.search.includes('debug')) { const c = fig.querySelector('.face-cap'); if (c) c.textContent = 'Face failed: ' + (why && (why.message || why)); return; }
  fig.classList.add('is-fail');
}

async function start() {
  const ctx = canvas.getContext('2d');
  if (!ctx) { fail('no 2d canvas'); return; }
  const res = await fetch(fig.dataset.face);
  if (!res.ok) throw new Error('model ' + res.status);
  const raw = new Int16Array(await res.arrayBuffer());
  const N = raw.length / 9;
  const P = new Float32Array(N * 3), NR = new Float32Array(N * 3);
  const KIND = new Uint8Array(N), TONE = new Float32Array(N), FADE = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const o = i * 9;
    P[i * 3] = raw[o] / 1e4; P[i * 3 + 1] = raw[o + 1] / 1e4; P[i * 3 + 2] = raw[o + 2] / 1e4;
    NR[i * 3] = raw[o + 3] / 1e4; NR[i * 3 + 1] = raw[o + 4] / 1e4; NR[i * 3 + 2] = raw[o + 5] / 1e4;
    KIND[i] = raw[o + 6]; TONE[i] = raw[o + 7] / 1e3; FADE[i] = raw[o + 8] / 1e3;
  }
  // Points start scattered round the face and drift into place.
  const S = new Float32Array(N * 3), delay = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = 1.8 + Math.random() * 1.8, s = Math.sqrt(1 - u * u);
    S[i * 3] = Math.cos(th) * s * r; S[i * 3 + 1] = u * r; S[i * 3 + 2] = Math.sin(th) * s * r;
    delay[i] = Math.random() * 0.7 + (KIND[i] ? 0.5 : 0);
  }

  let W = 0, H = 0, dpr = 1;
  let visible = true, raf = 0, last = 0;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    wake();
  }
  new ResizeObserver(resize).observe(canvas);

  let accent = '#E8452C', ink = '#141210', light = false;
  const readColors = () => {
    const c = getComputedStyle(document.documentElement);
    accent = c.getPropertyValue('--accent').trim() || accent;
    ink = c.getPropertyValue('--text').trim() || ink;
    light = document.documentElement.dataset.theme !== 'dark';
    wake();
  };
  readColors();
  new MutationObserver(readColors).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // ---- motion: springs, so every turn eases in and settles ----
  const spring = (k) => ({ v: 0, x: 0, t: 0, k, step(dt) { const c = 2 * Math.sqrt(this.k); this.v += ((this.t - this.x) * this.k - this.v * c) * dt; this.x += this.v * dt; } });
  const yawS = spring(26), pitchS = spring(26), scrollS = spring(40);
  let drag = 0, dragV = 0, dragging = null;
  let mx = -1e9, my = -1e9; // pointer over the canvas, for the ripple
  const t0 = performance.now();
  if (finePointer && !reduceMotion) addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - (r.left + r.width / 2)) / innerWidth, y = (e.clientY - (r.top + r.height / 2)) / innerHeight;
    yawS.t = Math.max(-0.65, Math.min(0.65, x * 1.5)); pitchS.t = Math.max(-0.35, Math.min(0.35, y * 0.9));
    mx = (e.clientX - r.left) * dpr; my = (e.clientY - r.top) * dpr;
    wake();
  }, { passive: true });
  addEventListener('face:scroll', (e) => { scrollS.t = e.detail; wake(); });
  // Drag sideways to turn it. Up and down still scrolls the page on a phone.
  canvas.addEventListener('pointerdown', (e) => { dragging = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }; });
  addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== dragging.id) return;
    const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y;
    if (!dragging.moved && Math.abs(dy) > Math.abs(dx) + 2) { dragging = null; return; }
    dragging.moved = true;
    dragV = dx * 0.012; drag += dragV; dragging.x = e.clientX; dragging.y = e.clientY;
    wake();
  }, { passive: true });
  const up = () => { dragging = null; wake(); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { mx = my = -1e9; });
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { dragV = -0.09; e.preventDefault(); wake(); }
    if (e.key === 'ArrowRight') { dragV = 0.09; e.preventDefault(); wake(); }
  });
  new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible) wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  function wake() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); }

  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  // Dots are drawn in a few brightness steps, one path each: fast even on phones.
  const STEPS = 10;
  const bx = Array.from({ length: STEPS }, () => []);
  const fx = [];
  const L = [-0.45, 0.5, 0.74]; const ln = Math.hypot(...L); L[0] /= ln; L[1] /= ln; L[2] /= ln;

  function draw(age) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!W || !H) return;
    const idle = reduceMotion ? 0 : Math.sin(age * 0.5) * 0.07;
    const ry = yawS.x + Math.sin(scrollS.x * Math.PI) * 0.7 + drag + idle;
    const rx = pitchS.x * 0.8 + (reduceMotion ? 0 : Math.sin(age * 0.37) * 0.03) - 0.04;
    const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
    const size = Math.min(W * 0.9, H * 0.86) / 1.9;
    const f = 7, dist = 7;
    const ox = W / 2 * dpr, oy = (H / 2 + 0.12 * size + (reduceMotion ? 0 : Math.sin(age * 0.9) * 2)) * dpr;
    const sc = size * dpr, R2 = (100 * dpr) ** 2;
    const dot = Math.max(0.7, Math.min(1.25, size / 170)) * dpr;
    for (const b of bx) b.length = 0;
    fx.length = 0;
    for (let i = 0; i < N; i++) {
      const k = reduceMotion ? 1 : ease(Math.min(1, Math.max(0, (age - delay[i]) / 1.9)));
      const x = S[i * 3] + (P[i * 3] - S[i * 3]) * k, y = S[i * 3 + 1] + (P[i * 3 + 1] - S[i * 3 + 1]) * k, z = S[i * 3 + 2] + (P[i * 3 + 2] - S[i * 3 + 2]) * k;
      const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      const y2 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
      // which way this dot faces now
      const nx0 = NR[i * 3], ny0 = NR[i * 3 + 1], nz0 = NR[i * 3 + 2];
      const nx1 = nx0 * cy + nz0 * sy, nz1 = -nx0 * sy + nz0 * cy;
      const ny2 = ny0 * cx - nz1 * sx, nz2 = ny0 * sx + nz1 * cx;
      if (k > 0.9 && nz2 < -0.2) continue; // the far side is hidden
      const s = f / (dist - z2);
      let px = ox + x1 * s * sc, py = oy - y2 * s * sc;
      const ddx = px - mx, ddy = py - my, d2 = ddx * ddx + ddy * ddy;
      if (d2 < R2) { const push = (1 - d2 / R2) * 16 * dpr / (Math.sqrt(d2) + 1); px += ddx * push; py += ddy * push; }
      if (KIND[i]) { fx.push(px, py, TONE[i] * (0.55 + 0.45 * Math.max(0, nz2))); continue; }
      let lit = Math.max(0, nx1 * L[0] + ny2 * L[1] + nz2 * L[2]);
      lit = Math.pow(lit, 1.25);
      const shade = light ? 1 - lit * 0.85 : lit;
      let a = (0.06 + 0.62 * shade + 0.14 * TONE[i]) * FADE[i] * (0.25 + 0.75 * k);
      a = Math.max(0, Math.min(0.999, a));
      bx[(a * STEPS) | 0].push(px, py, dot * (0.75 + 0.45 * lit));
    }
    ctx.fillStyle = ink;
    for (let b = 1; b < STEPS; b++) {
      const arr = bx[b]; if (!arr.length) continue;
      ctx.globalAlpha = (b + 0.5) / STEPS;
      ctx.beginPath();
      for (let j = 0; j < arr.length; j += 3) { const r = arr[j + 2]; ctx.rect(arr[j] - r, arr[j + 1] - r, r * 2, r * 2); }
      ctx.fill();
    }
    ctx.fillStyle = accent;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    const fr = dot * 0.95;
    for (let j = 0; j < fx.length; j += 3) if (fx[j + 2] > 0.3) ctx.rect(fx[j] - fr, fx[j + 1] - fr, fr * 2, fr * 2);
    ctx.fill();
  }

  function tick(now) {
    raf = 0;
    const dt = Math.min(0.04, (now - (last || now)) / 1000); last = now;
    const age = (now - t0) / 1000;
    if (!dragging) { drag += dragV; dragV *= Math.pow(0.05, dt); drag *= Math.pow(0.45, dt); }
    yawS.step(dt); pitchS.step(dt); scrollS.step(dt);
    draw(age);
    if (visible && !document.hidden && !reduceMotion) raf = requestAnimationFrame(tick);
  }
  resize();
  fig.classList.add('is-ready');
  wake();
}

if (fig && canvas) {
  // Start when the face is near the screen, so the rest of the page loads first.
  const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { io.disconnect(); start().catch((e) => fail(e && e.stack || e)); } }, { rootMargin: '200px' });
  io.observe(fig);
}
