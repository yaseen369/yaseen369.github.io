/* ==========================================================
   Studio: a 3D model of Yaseen's face, built from one photo.
   468 points found on the face are joined into 898 triangles and
   painted with the photo. It is drawn on a plain 2D canvas, so it
   works in every browser without WebGL or extra downloads.
   It turns toward the pointer, turns as the page scrolls, and can
   be dragged sideways.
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

function loadImage(url) {
  return new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = rej; im.src = url; });
}

async function start() {
  const ctx = canvas.getContext('2d');
  if (!ctx) { fail('no 2d canvas'); return; }
  const src = fig.dataset.face;
  const q = src.includes('?') ? src.slice(src.indexOf('?')) : '';
  const data = await (await fetch(src)).json();
  const img = await loadImage(data.tex + q);
  const TW = img.naturalWidth, TH = img.naturalHeight;

  const N = data.p.length / 3;
  const P = Float32Array.from(data.p);
  const UV = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { UV[i * 2] = data.uv[i * 2] * TW; UV[i * 2 + 1] = (1 - data.uv[i * 2 + 1]) * TH; }
  const I = data.i;
  const T = I.length / 3;
  // How far each point is from the outline of the face: used to fade the edge softly.
  const ring = new Uint8Array(N).fill(9);
  (data.edge || []).forEach((i) => { ring[i] = 0; });
  for (let pass = 0; pass < 3; pass++) for (let t = 0; t < T; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const m = Math.min(ring[a], ring[b], ring[c]) + 1;
    if (ring[a] > m) ring[a] = m;
    if (ring[b] > m) ring[b] = m;
    if (ring[c] > m) ring[c] = m;
  }
  const triAlpha = new Float32Array(T);
  for (let t = 0; t < T; t++) {
    const r = Math.min(ring[I[t * 3]], ring[I[t * 3 + 1]], ring[I[t * 3 + 2]]);
    triAlpha[t] = r === 0 ? 0.3 : r === 1 ? 0.75 : 1;
  }

  // Points start scattered and fly into place.
  const S = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = 2.4 + Math.random() * 1.2, s = Math.sqrt(1 - u * u);
    S[i * 3] = Math.cos(th) * s * r; S[i * 3 + 1] = u * r; S[i * 3 + 2] = Math.sin(th) * s * r;
  }
  const X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N);
  const order = Array.from({ length: T }, (_, t) => t);
  const depth = new Float32Array(T);

  let W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    wake();
  }
  new ResizeObserver(resize).observe(canvas);

  const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#E8452C';
  let accentColor = accent();
  new MutationObserver(() => { accentColor = accent(); wake(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // ---- motion ----
  let yaw = 0, pitch = 0, tYaw = 0, tPitch = 0, scrollP = 0, drag = 0, dragV = 0, dragging = null;
  const t0 = performance.now();
  let visible = true, raf = 0, last = 0;
  if (finePointer && !reduceMotion) addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - (r.left + r.width / 2)) / innerWidth, y = (e.clientY - (r.top + r.height / 2)) / innerHeight;
    tYaw = Math.max(-0.6, Math.min(0.6, x * 1.4)); tPitch = Math.max(-0.35, Math.min(0.35, y * 0.9));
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
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { dragV = -0.08; e.preventDefault(); wake(); }
    if (e.key === 'ArrowRight') { dragV = 0.08; e.preventDefault(); wake(); }
  });
  new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible) wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  function wake() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); }

  const ease = (k) => 1 - Math.pow(1 - k, 3);
  // light from the front, a little up and to the right
  const L = (() => { const v = [0.35, 0.45, 1]; const m = Math.hypot(...v); return v.map((x) => x / m); })();

  function shadeOf(a, b, c) {
    const ux = X[b] - X[a], uy = Y[a] - Y[b], uz = (Z[b] - Z[a]) * 200 * dpr;
    const vx = X[c] - X[a], vy = Y[a] - Y[c], vz = (Z[c] - Z[a]) * 200 * dpr;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const m = Math.hypot(nx, ny, nz) || 1;
    nx /= m; ny /= m; nz /= m;
    if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const d = nx * L[0] + ny * L[1] + nz * L[2];
    return Math.max(0, Math.min(0.32, (0.9 - d) * 0.45));
  }

  // Paint one triangle of the photo onto its triangle on screen.
  function drawTri(x0, y0, x1, y1, x2, y2, u0, v0, u1, v1, u2, v2, alpha, shade) {
    // grow the triangle by a hair so no seams show between neighbours
    const mx = (x0 + x1 + x2) / 3, my = (y0 + y1 + y2) / 3, g = 1.1 * dpr;
    const l0 = Math.hypot(x0 - mx, y0 - my) || 1, l1 = Math.hypot(x1 - mx, y1 - my) || 1, l2 = Math.hypot(x2 - mx, y2 - my) || 1;
    const du1 = u1 - u0, dv1 = v1 - v0, du2 = u2 - u0, dv2 = v2 - v0;
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-6) return;
    const dx1 = x1 - x0, dy1 = y1 - y0, dx2 = x2 - x0, dy2 = y2 - y0;
    const a = (dx1 * dv2 - dx2 * dv1) / det, b = (dy1 * dv2 - dy2 * dv1) / det;
    const c = (dx2 * du1 - dx1 * du2) / det, d = (dy2 * du1 - dy1 * du2) / det;
    const e = x0 - a * u0 - c * v0, f = y0 - b * u0 - d * v0;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x0 + (x0 - mx) / l0 * g, y0 + (y0 - my) / l0 * g);
    ctx.lineTo(x1 + (x1 - mx) / l1 * g, y1 + (y1 - my) / l1 * g);
    ctx.lineTo(x2 + (x2 - mx) / l2 * g, y2 + (y2 - my) / l2 * g);
    ctx.closePath();
    ctx.clip();
    ctx.globalAlpha = alpha;
    ctx.setTransform(a, b, c, d, e, f);
    const su = Math.max(0, Math.floor(Math.min(u0, u1, u2)) - 3), sv = Math.max(0, Math.floor(Math.min(v0, v1, v2)) - 3);
    const sw = Math.min(TW - su, Math.ceil(Math.max(u0, u1, u2)) - su + 6), sh = Math.min(TH - sv, Math.ceil(Math.max(v0, v1, v2)) - sv + 6);
    if (sw > 0 && sh > 0) ctx.drawImage(img, su, sv, sw, sh, su, sv, sw, sh);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (shade > 0.01) { ctx.globalAlpha = alpha * shade; ctx.fillStyle = '#140b06'; ctx.fill(); }
    ctx.restore();
  }

  function draw(k, skinIn, age) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!W || !H) return;
    const ry = yaw + Math.sin(scrollP * Math.PI) * 0.5 + drag + (reduceMotion ? 0 : Math.sin(age * 0.6) * 0.06);
    const rx = pitch * 0.8 + (reduceMotion ? 0 : Math.sin(age * 0.45) * 0.02);
    const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
    const size = Math.min(W * 1.0, H * 0.9) / 2.3;
    const f = 6, dist = 6;
    const ox = W / 2, oy = H / 2 + (reduceMotion ? 0 : Math.sin(age * 0.9) * 2);
    for (let i = 0; i < N; i++) {
      const x = S[i * 3] + (P[i * 3] - S[i * 3]) * k, y = S[i * 3 + 1] + (P[i * 3 + 1] - S[i * 3 + 1]) * k, z = S[i * 3 + 2] + (P[i * 3 + 2] - S[i * 3 + 2]) * k;
      const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      const y2 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
      const s = f / (dist - z2);
      X[i] = (ox + x1 * s * size) * dpr; Y[i] = (oy - y2 * s * size) * dpr; Z[i] = z2;
    }
    if (skinIn > 0) {
      for (let t = 0; t < T; t++) depth[t] = Z[I[t * 3]] + Z[I[t * 3 + 1]] + Z[I[t * 3 + 2]];
      order.sort((p, q2) => depth[p] - depth[q2]);
      for (let n = 0; n < T; n++) {
        const t = order[n];
        const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
        const area = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]);
        if (area >= 0) continue; // facing away
        drawTri(X[a], Y[a], X[b], Y[b], X[c], Y[c], UV[a * 2], UV[a * 2 + 1], UV[b * 2], UV[b * 2 + 1], UV[c * 2], UV[c * 2 + 1], skinIn * triAlpha[t], shadeOf(a, b, c));
      }
    }
    // the scan: points that fade as the skin comes in
    const dotA = 1 - skinIn * 0.85;
    if (dotA > 0.02) {
      ctx.globalAlpha = dotA;
      ctx.fillStyle = accentColor;
      const r = 1.3 * dpr;
      for (let i = 0; i < N; i++) ctx.fillRect(X[i] - r, Y[i] - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }
  }

  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const age = (now - t0) / 1000;
    const k = reduceMotion ? 1 : ease(Math.min(1, age / 1.8));
    const skinIn = reduceMotion ? 1 : Math.min(1, Math.max(0, (age - 1.3) / 1.1));
    if (!dragging) { drag += dragV; dragV *= Math.pow(0.04, dt); drag *= Math.pow(0.4, dt); }
    yaw += (tYaw - yaw) * Math.min(1, dt * 5);
    pitch += (tPitch - pitch) * Math.min(1, dt * 5);
    draw(k, skinIn, age);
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
