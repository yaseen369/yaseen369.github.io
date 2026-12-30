/* ==========================================================
   Studio: a 3D model of Yaseen's face, built from one photo.
   468 points from a face-landmark model, joined into a mesh and
   painted with the photo. It turns toward the pointer, turns as
   the page scrolls, and can be dragged sideways.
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
  let THREE;
  try {
    THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js');
  } catch (e) { fail('three: ' + e); return; }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch (e) { fail('webgl: ' + e); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const src = fig.dataset.face;
  let data;
  try { data = await (await fetch(src, { cache: 'force-cache' })).json(); } catch (e) { fail('data: ' + e); return; }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, 5.2);

  const N = data.p.length / 3;
  const geo = new THREE.BufferGeometry();
  const target = new Float32Array(data.p);
  const pos = new Float32Array(target.length);
  // Points start scattered on a sphere and fly into place.
  const start = new Float32Array(target.length);
  for (let i = 0; i < N; i++) {
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = 2.6 + Math.random() * 1.4;
    const s = Math.sqrt(1 - u * u);
    start[i * 3] = Math.cos(t) * s * r; start[i * 3 + 1] = u * r; start[i * 3 + 2] = Math.sin(t) * s * r;
  }
  pos.set(reduceMotion ? target : start);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(data.i);
  if (data.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(data.uv), 2));
  // 0 on the outline of the face, 1 inside, so the edge fades out softly.
  const edge = new Float32Array(N).fill(1);
  (data.edge || []).forEach((i) => { edge[i] = 0; });
  geo.setAttribute('edge', new THREE.BufferAttribute(edge, 1));

  const css = getComputedStyle(document.documentElement);
  const accent = () => new THREE.Color(css.getPropertyValue('--accent').trim() || '#E8452C');

  const group = new THREE.Group();
  scene.add(group);

  // The skin: the photo on the mesh, lit softly from the front.
  let tex = null;
  if (data.tex) {
    const base = src.replace(/[^/]*$/, '');
    tex = await new Promise((res) => new THREE.TextureLoader().load(base + data.tex, res, undefined, () => res(null)));
    if (tex) { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; }
  }
  const skinMat = new THREE.MeshStandardMaterial({
    map: tex, color: tex ? 0xffffff : 0xd9cfc2, roughness: 0.62, metalness: 0, transparent: true, opacity: 0, side: THREE.FrontSide,
  });
  skinMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float edge;\nvarying float vEdge;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= smoothstep(0.0, 0.55, vEdge);');
  };
  geo.computeVertexNormals();
  const skin = new THREE.Mesh(geo, skinMat);
  group.add(skin);

  // The scan: points and a fine wire, in the page's accent colour.
  const wire = new THREE.LineSegments(new THREE.WireframeGeometry(geo), new THREE.LineBasicMaterial({ color: accent(), transparent: true, opacity: 0.0 }));
  group.add(wire);
  const dots = new THREE.Points(geo, new THREE.PointsMaterial({ color: accent(), size: 0.022, transparent: true, opacity: 0.9, sizeAttenuation: true }));
  group.add(dots);

  const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(1.5, 1.2, 4);
  const rim = new THREE.DirectionalLight(0xffe2d2, 1.2); rim.position.set(-3, 1, -1);
  scene.add(key, rim, new THREE.AmbientLight(0xffffff, 1.15));

  function theme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    const a = accent();
    wire.material.color = a; dots.material.color = a;
    rim.color.set(dark ? 0xff9a7a : 0xffe2d2);
  }
  new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // ---- size ----
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the whole face in view whatever the box shape.
    const fit = 1.35;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    let dist = fit / Math.tan(vFov / 2);
    if (camera.aspect < 0.95) dist /= Math.max(camera.aspect / 0.95, 0.55);
    camera.position.z = dist;
    camera.updateProjectionMatrix();
    wake();
  }
  new ResizeObserver(resize).observe(canvas);

  // ---- motion ----
  let yaw = 0, pitch = 0, tYaw = 0, tPitch = 0, scrollP = 0, drag = 0, dragV = 0, dragging = null;
  const t0 = performance.now();
  let visible = true, raf = 0, last = 0;
  if (finePointer && !reduceMotion) addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - (r.left + r.width / 2)) / innerWidth, y = (e.clientY - (r.top + r.height / 2)) / innerHeight;
    tYaw = Math.max(-0.55, Math.min(0.55, x * 1.3)); tPitch = Math.max(-0.35, Math.min(0.35, y * 0.9));
    wake();
  }, { passive: true });
  addEventListener('face:scroll', (e) => { scrollP = e.detail; wake(); });
  // Drag sideways to spin it. Up and down still scrolls the page on a phone.
  canvas.addEventListener('pointerdown', (e) => {
    dragging = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
  });
  addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== dragging.id) return;
    const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y;
    if (!dragging.moved && Math.abs(dy) > Math.abs(dx)) { dragging = null; return; }
    dragging.moved = true;
    dragV = dx * 0.012; drag += dragV; dragging.x = e.clientX; dragging.y = e.clientY;
    wake();
  }, { passive: true });
  const up = () => { dragging = null; };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { dragV = -0.12; wake(); }
    if (e.key === 'ArrowRight') { dragV = 0.12; wake(); }
  });
  canvas.tabIndex = 0;

  new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible) wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  function wake() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); }

  const ease = (k) => 1 - Math.pow(1 - k, 3);
  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const age = (now - t0) / 1000;
    // 1. points fly in, 2. the wire shows, 3. the photo fades in.
    const k = reduceMotion ? 1 : ease(Math.min(1, age / 1.8));
    if (k < 1 || pos[0] !== target[0]) {
      for (let i = 0; i < pos.length; i++) pos[i] = start[i] + (target[i] - start[i]) * k;
      geo.attributes.position.needsUpdate = true;
      if (k === 1) geo.computeVertexNormals();
    }
    const skinIn = reduceMotion ? 1 : Math.min(1, Math.max(0, (age - 1.4) / 1.2));
    skinMat.opacity = skinIn;
    wire.material.opacity = Math.max(0, (Math.min(1, age / 1.2) * 0.35) * (1 - skinIn * 0.85));
    dots.material.opacity = 0.9 * (1 - skinIn * 0.75);
    if (!dragging) { drag += dragV; dragV *= Math.pow(0.04, dt); drag *= Math.pow(0.35, dt); }
    yaw += (tYaw - yaw) * Math.min(1, dt * 5);
    pitch += (tPitch - pitch) * Math.min(1, dt * 5);
    const idle = reduceMotion ? 0 : Math.sin(age * 0.6) * 0.06;
    // Scroll turns the face from a little left to a little right.
    const scrollYaw = (scrollP - 0.35) * 0.9;
    group.rotation.y = yaw + scrollYaw + drag + idle;
    group.rotation.x = pitch * 0.8 + Math.sin(age * 0.45) * 0.02;
    group.position.y = Math.sin(age * 0.9) * 0.015;
    renderer.render(scene, camera);
    const settling = k < 1 || skinIn < 1 || Math.abs(dragV) > 0.0005 || Math.abs(drag) > 0.001 || Math.abs(tYaw - yaw) > 0.001 || Math.abs(tPitch - pitch) > 0.001;
    if (visible && !document.hidden && (settling || !reduceMotion)) raf = requestAnimationFrame(tick);
  }
  theme();
  resize();
  fig.classList.add('is-ready');
  wake();
}

if (fig && canvas) {
  // Start when the face is near the screen, so the rest of the page loads first.
  const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { io.disconnect(); start().catch((e) => fail('start: ' + (e && e.stack || e))); } }, { rootMargin: '200px' });
  io.observe(fig);
}
