/* ==========================================================
   Studio: Yaseen's face as a cloud of dots.
   About 6,500 points were laid over the shape of his face, found
   from one photo. Only the shape and how dark each spot is were
   kept, so the dots draw the face in the page's own colour.
   No photo is loaded. It turns toward the pointer, turns as the
   page scrolls, and can be dragged sideways.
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
  const data = await (await fetch(fig.dataset.face)).json();
  const D = data.d, K = data.n;
  const N = D.length / K;
  const P = new Float32Array(N * 3), DARK = new Float32Array(N), FADE = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    P[i * 3] = D[i * K]; P[i * 3 + 1] = D[i * K + 1]; P[i * 3 + 2] = D[i * K + 2];
    DARK[i] = D[i * K + 3]; FADE[i] = D[i * K + 4];
  }
  // Points start scattered on a sphere and fly into place.
  const S = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = 2.2 + Math.random() * 1.6, s = Math.sqrt(1 - u * u);
    S[i * 3] = Math.cos(th) * s * r; S[i * 3 + 1] = u * r; S[i * 3 + 2] = Math.sin(th) * s * r;
  }
  const delay = new Float32Array(N);
  for (let i = 0; i < N; i++) delay[i] = Math.random() * 0.6;
  const X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N);
  const order = new Uint32Array(N);
  for (let i = 0; i < N; i++) order[i] = i;

  let W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    wake();
  }
  new ResizeObserver(resize).observe(canvas);

  let accent = '#E8452C', ink = '#141210';
  const readColors = () => {
    const c = getComputedStyle(document.documentElement);
    accent = c.getPropertyValue('--accent').trim() || accent;
    ink = c.getPropertyValue('--text').trim() || ink;
    wake();
  };
  readColors();
  new MutationObserver(readColors).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // ---- motion ----
  let yaw = 0, pitch = 0, tYaw = 0, tPitch = 0, scrollP = 0, drag = 0, dragV = 0, dragging = null;
  let mx = -1e9, my = -1e9; // pointer over the canvas, for the ripple
  const t0 = performance.now();
  let visible = true, raf = 0, last = 0;
  if (finePointer && !reduceMotion) addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - (r.left + r.width / 2)) / innerWidth, y = (e.clientY - (r.top + r.height / 2)) / innerHeight;
    tYaw = Math.max(-0.6, Math.min(0.6, x * 1.4)); tPitch = Math.max(-0.35, Math.min(0.35, y * 0.9));
    mx = (e.clientX - r.left) * dpr; my = (e.clientY - r.top) * dpr;
    wake();
  }, { passive: true });
  addEventListener('face:scroll', (e) => { scrollP = e.detail; wake(); });
  // Drag sideways to turn it. Up and down still scrolls the page on a phone.
  canvas.addEventListener('pointerdown', (e) => { dragging = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }; });
  addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== dragging.id) return;
    const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y;
    if (!dragging.moved && Math.abs(dy) > Math.abs(dx) + 2) { dragging = null; return; }
    dragging.moved = true;
    dragV = dx * 0.01; drag += dragV; dragging.x = e.clientX; dragging.y = e.clientY;
    wake();
  }, { passive: true });
  const up = () => { dragging = null; wake(); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { mx = my = -1e9; });
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { dragV = -0.08; e.preventDefault(); wake(); }
    if (e.key === 'ArrowRight') { dragV = 0.08; e.preventDefault(); wake(); }
  });
  new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible) wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  function wake() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); }

  const ease = (k) => 1 - Math.pow(1 - k, 3);

  function draw(age) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!W || !H) return;
    const ry = yaw + Math.sin(scrollP * Math.PI) * 0.6 + drag + (reduceMotion ? 0 : Math.sin(age * 0.6) * 0.08);
    const rx = pitch * 0.8 + (reduceMotion ? 0 : Math.sin(age * 0.45) * 0.03);
    const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
    const size = Math.min(W * 1.0, H * 0.92) / 2.25;
    const f = 6, dist = 6;
    const ox = W / 2 * dpr, oy = (H / 2 + (reduceMotion ? 0 : Math.sin(age * 0.9) * 2)) * dpr;
    const sc = size * dpr;
    const R2 = (90 * dpr) ** 2;
    for (let i = 0; i < N; i++) {
      const k = reduceMotion ? 1 : ease(Math.min(1, Math.max(0, (age - delay[i]) / 1.6)));
      const x = S[i * 3] + (P[i * 3] - S[i * 3]) * k, y = S[i * 3 + 1] + (P[i * 3 + 1] - S[i * 3 + 1]) * k, z = S[i * 3 + 2] + (P[i * 3 + 2] - S[i * 3 + 2]) * k;
      const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      const y2 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
      const s = f / (dist - z2);
      let px = ox + x1 * s * sc, py = oy - y2 * s * sc;
      // dots near the pointer are pushed aside a little
      const dx = px - mx, dy = py - my, d2 = dx * dx + dy * dy;
      if (d2 < R2) { const push = (1 - d2 / R2) * 14 * dpr / (Math.sqrt(d2) + 1); px += dx * push; py += dy * push; }
      X[i] = px; Y[i] = py; Z[i] = z2;
    }
    order.sort((a, b) => Z[a] - Z[b]);
    // Two passes: faint ink dots for the shape, then accent dots that draw the features.
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass ? accent : ink;
      for (let n = 0; n < N; n++) {
        const i = order[n];
        const front = Math.max(0, Math.min(1, (Z[i] + 0.7) / 1.4)); // nearer is brighter
        const dark = DARK[i];
        let a, r;
        if (pass === 0) { a = (0.1 + front * 0.18) * FADE[i]; r = 0.9; }
        else { if (dark < 0.18) continue; a = Math.min(1, (dark - 0.1) * 1.25) * (0.35 + front * 0.65) * FADE[i]; r = 0.7 + dark * 1.5; }
        if (a < 0.02) continue;
        ctx.globalAlpha = a;
        const rr = r * dpr * (0.85 + front * 0.3);
        ctx.fillRect(X[i] - rr, Y[i] - rr, rr * 2, rr * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const age = (now - t0) / 1000;
    if (!dragging) { drag += dragV; dragV *= Math.pow(0.04, dt); drag *= Math.pow(0.4, dt); }
    yaw += (tYaw - yaw) * Math.min(1, dt * 5);
    pitch += (tPitch - pitch) * Math.min(1, dt * 5);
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
