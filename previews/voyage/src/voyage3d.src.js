/* ==========================================================
   Voyage, the 3D journey.
   One camera flies along a route through eleven worlds, one per
   section of the page. It holds near a world while you read, then
   jumps to the next with a burst of speed. Every model here is
   made in code for this portfolio.
   Built into ../voyage3d.js with esbuild (see build note at the end).
   ========================================================== */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const V = window.VOYAGE;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const TAU = Math.PI * 2;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a, b) => a + rnd() * (b - a);

function start() {
  const mobile = V.mobile;
  const canvas = document.createElement('canvas');
  canvas.className = 'world-gl';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance', alpha: false });
  } catch (e) { return; }
  const old = document.querySelector('.world-canvas');
  old.parentNode.insertBefore(canvas, old);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const fogCol = new THREE.Color();
  scene.fog = new THREE.Fog(0x000000, 26, 78);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 260);
  scene.add(camera);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x222233, 1.1);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(6, 9, 8);
  camera.add(key);
  key.target.position.set(0, 0, -20); camera.add(key.target);

  /* ---------- shared bits ---------- */
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)');
    gr.addColorStop(0.6, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const dotTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  function glow(color, size, opacity = 0.9, at) {
    const m = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Sprite(m); s.scale.setScalar(size);
    if (at) s.position.copy(at);
    return s;
  }
  function pointsMat(color, size, opacity = 1, add = true) {
    return new THREE.PointsMaterial({ color, size, map: dotTex, transparent: true, opacity, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true });
  }
  function textTex(draw, w = 512, h = 512) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const hexToCss = (c) => '#' + c.getHexString();
  const FONT = '"Archivo", "Arial Narrow", system-ui, sans-serif';
  const MONO = '"IBM Plex Mono", ui-monospace, monospace';

  /* ---------- the worlds ---------- */
  const sections = V.worlds;
  const N = sections.length;
  const POS = sections.map((_, i) => new THREE.Vector3(Math.sin(i * 1.7) * 16, Math.cos(i * 1.15) * 7, -i * 95));
  const W = [];
  const c3 = (x) => x.clone();
  const BUILD = {
    top: gate, recrify: papers, arhkaka: dice, hiringtracker: globe, cleancut: wave, perf: city,
    play: workshop, services: monoliths, process: orbits, experience: constellation, game: swarm, contact: arrival,
  };
  sections.forEach((el, i) => {
    const d = el.dataset;
    const col = { bg: new THREE.Color(d.bg), fg: new THREE.Color(d.fg), ac: new THREE.Color(d.ac) };
    const group = new THREE.Group();
    group.position.copy(POS[i]);
    scene.add(group);
    const make = BUILD[el.id] || gate;
    const api = make(group, col, i) || {};
    const neb = new THREE.Group();
    [[c3(col.ac), 34, 0.22, -14, -6, -26], [c3(col.fg), 26, 0.07, 16, 8, -30], [c3(col.ac), 22, 0.12, -6, 10, -20]].forEach(([cc, s2, o, x, y, z]) => {
      const sp = glow(cc, s2, o, new THREE.Vector3(x, y, z)); sp.material.fog = false; neb.add(sp);
    });
    group.add(neb);
    W.push({ el, col, group, update: api.update || (() => {}), i, intro: 0, pulse: 0, neb });
  });

  // dust along the whole route, so you feel the speed between worlds
  const dustN = mobile ? 1600 : 3600;
  const dustPos = new Float32Array(dustN * 3);
  for (let k = 0; k < dustN; k++) {
    const t = rnd() * (N - 1 + 0.6) - 0.3;
    const i0 = clamp(Math.floor(t), 0, N - 2), f = t - i0;
    const a = POS[i0], b = POS[i0 + 1];
    const r = rr(6, 46), ang = rnd() * TAU;
    dustPos[k * 3] = lerp(a.x, b.x, f) + Math.cos(ang) * r;
    dustPos[k * 3 + 1] = lerp(a.y, b.y, f) + Math.sin(ang) * r * 0.7;
    dustPos[k * 3 + 2] = lerp(a.z, b.z, f) + rr(-8, 8);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = pointsMat(0xffffff, 0.16, 0.55);
  scene.add(new THREE.Points(dustGeo, dustMat));

  const skyN = mobile ? 1200 : 2600;
  const skyP = new Float32Array(skyN * 3);
  for (let k = 0; k < skyN; k++) {
    const u = rnd() * 2 - 1, a = rnd() * TAU, r = Math.sqrt(1 - u * u);
    skyP[k * 3] = Math.cos(a) * r * 180; skyP[k * 3 + 1] = u * 180; skyP[k * 3 + 2] = Math.sin(a) * r * 180;
  }
  const skyG = new THREE.BufferGeometry(); skyG.setAttribute('position', new THREE.BufferAttribute(skyP, 3));
  const skyM = pointsMat(0xffffff, 0.9, 0.7); skyM.fog = false;
  const sky = new THREE.Points(skyG, skyM); sky.frustumCulled = false;
  scene.add(sky);

  // speed lines that streak past during a jump (they live with the camera)
  const lineN = mobile ? 90 : 180;
  const lp = new Float32Array(lineN * 6);
  const lines = [];
  for (let k = 0; k < lineN; k++) {
    const ang = rnd() * TAU, r = rr(2.2, 9);
    lines.push({ x: Math.cos(ang) * r, y: Math.sin(ang) * r * 0.75, z: rr(-60, -2), sp: rr(0.7, 1.3) });
  }
  const lgeo = new THREE.BufferGeometry();
  lgeo.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  const lmat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const speedLines = new THREE.LineSegments(lgeo, lmat);
  speedLines.frustumCulled = false;
  camera.add(speedLines);

  // the route the camera flies along
  const camPts = POS.map((p) => p.clone().add(new THREE.Vector3(0, 1.2, mobile ? 33 : 24)));
  const route = new THREE.CatmullRomCurve3(camPts, false, 'centripetal', 0.5);

  /* ---------- world builders ---------- */

  // 0 Departure: a gate of three spinning rings and a tunnel behind it
  function gate(g, c) {
    g.scale.setScalar(0.66);
    const rings = [];
    const box = new THREE.BoxGeometry(0.42, 0.42, 1.1);
    [6, 7.6, 9.2].forEach((R, k) => {
      const n = 36 + k * 10;
      const m = new THREE.MeshStandardMaterial({ color: c.fg, metalness: 0.4, roughness: 0.35, emissive: c.ac, emissiveIntensity: 0.05 });
      const mesh = new THREE.InstancedMesh(box, m, n);
      const o = new THREE.Object3D();
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU;
        o.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
        o.rotation.set(0, 0, a);
        o.scale.set(1, j % 6 === 0 ? 2.4 : 1, 1);
        o.updateMatrix(); mesh.setMatrixAt(j, o.matrix);
        mesh.setColorAt(j, j % 6 === 0 ? c.ac : c.fg);
      }
      const holder = new THREE.Group(); holder.add(mesh); g.add(holder);
      rings.push({ holder, sp: (k % 2 ? -1 : 1) * (0.12 + k * 0.05) });
    });
    const tun = [];
    for (let k = 0; k < 9; k++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.035, 6, 90), new THREE.MeshBasicMaterial({ color: c.ac, transparent: true, opacity: 0.55 - k * 0.05 }));
      t.position.z = -6 - k * 7; g.add(t); tun.push(t);
    }
    const core = glow(c.ac, 9, 0.75); g.add(core);
    const coreIn = glow(0xffffff, 2.6, 0.9); g.add(coreIn);
    // particles flowing through the gate toward you
    const pn = mobile ? 300 : 700;
    const pp = new Float32Array(pn * 3);
    for (let k = 0; k < pn; k++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 5.5; pp[k * 3] = Math.cos(a) * r; pp[k * 3 + 1] = Math.sin(a) * r; pp[k * 3 + 2] = rr(-60, 10); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    const pts = new THREE.Points(pg, pointsMat(c.ac, 0.18, 0.9)); g.add(pts);
    return {
      update(t, p, dt) {
        rings.forEach((r, k) => { r.holder.rotation.z += r.sp * dt * (1 + p * 2); r.holder.rotation.x = Math.sin(t * 0.3 + k) * 0.12 + (p - 0.5) * 0.3; });
        core.material.opacity = 0.55 + Math.sin(t * 2) * 0.15;
        tun.forEach((r, k) => { r.position.z = -6 - ((k * 7 + t * 6) % 63); r.material.opacity = 0.5 * (1 - Math.abs(r.position.z + 30) / 34); });
        const a = pg.attributes.position.array;
        for (let k = 0; k < pn; k++) { a[k * 3 + 2] += dt * 14; if (a[k * 3 + 2] > 10) a[k * 3 + 2] = -60; }
        pg.attributes.position.needsUpdate = true;
      },
    };
  }

  // 1 Recrify: CVs orbit a glowing core, then line up ranked by score
  function papers(g, c) {
    const n = mobile ? 12 : 18;
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 2), new THREE.MeshStandardMaterial({ color: c.ac, emissive: c.ac, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.2, flatShading: true }));
    const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3, 1), new THREE.MeshBasicMaterial({ color: c.ac, wireframe: true, transparent: true, opacity: 0.35 }));
    g.add(core, wire, glow(c.ac, 10, 0.55));
    const geo = new THREE.PlaneGeometry(2.1, 2.8);
    const cards = [];
    const scores = Array.from({ length: n }, () => Math.round(rr(48, 97))).sort((a, b) => b - a);
    for (let k = 0; k < n; k++) {
      const sc = scores[k];
      const top = k < 3;
      const tex = textTex((x, w, h) => {
        x.fillStyle = hexToCss(c.fg); x.fillRect(0, 0, w, h);
        x.fillStyle = top ? hexToCss(c.ac) : 'rgba(0,0,0,.08)'; x.fillRect(0, 0, w, 14);
        x.fillStyle = 'rgba(0,0,0,.14)'; x.beginPath(); x.arc(70, 80, 38, 0, TAU); x.fill();
        x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(126, 56, 220, 22);
        x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(126, 90, 150, 14);
        for (let l = 0; l < 7; l++) { x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(32, 160 + l * 34, l % 3 === 2 ? 260 : 400, 12); }
        x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(32, 420, w - 64, 18);
        x.fillStyle = hexToCss(c.ac); x.fillRect(32, 420, (w - 64) * sc / 100, 18);
        x.fillStyle = '#111'; x.font = `800 92px ${FONT}`; x.textAlign = 'right'; x.fillText(sc + '%', w - 30, 600);
        x.font = `500 26px ${MONO}`; x.fillStyle = 'rgba(0,0,0,.55)'; x.textAlign = 'left'; x.fillText('SCORE', 34, 600);
        x.fillText('#' + String(k + 1).padStart(2, '0'), 34, 560);
      }, 384, 512 * 1.33 | 0);
      const m = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.6, emissive: top ? c.ac : 0x000000, emissiveIntensity: top ? 0.08 : 0 });
      const mesh = new THREE.Mesh(geo, m);
      g.add(mesh);
      cards.push({ mesh, k, r: rr(4.2, 7.2), a0: rnd() * TAU, tilt: rr(-0.6, 0.6), sp: rr(0.18, 0.32) * (rnd() < 0.5 ? -1 : 1), y: rr(-2.5, 2.5) });
    }
    const A = new THREE.Vector3(), B = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), e = new THREE.Euler();
    return {
      update(t, p) {
        const m = smooth(0.32, 0.72, p);
        core.rotation.y = t * 0.4; core.rotation.x = t * 0.2;
        wire.rotation.y = -t * 0.25;
        core.scale.setScalar(1 - m * 0.55); wire.scale.setScalar(1 - m * 0.4);
        cards.forEach((cd) => {
          const a = cd.a0 + t * cd.sp;
          A.set(Math.cos(a) * cd.r, cd.y + Math.sin(a * 2) * 0.4 + Math.sin(a) * cd.r * cd.tilt * 0.5, Math.sin(a) * cd.r);
          e.set(0, -a + Math.PI / 2, cd.tilt * 0.4); qa.setFromEuler(e);
          // ranked stack: best at the top and front, like a staircase
          const k = cd.k;
          const col = mobile ? 0 : (k % 3) - 1;
          const row = mobile ? k : Math.floor(k / 3);
          B.set(col * 2.5 + row * 0.22, 4.2 - row * (mobile ? 0.7 : 1.45), -row * 0.9);
          qb.identity();
          cd.mesh.position.lerpVectors(A, B, m);
          cd.mesh.quaternion.slerpQuaternions(qa, qb, m);
          const s = lerp(1, k < 3 ? 1.12 : 0.92, m);
          cd.mesh.scale.setScalar(s);
        });
      },
    };
  }

  // 2 Arhkaka: dice tumble in the air, then land on a game board
  function dice(g, c) {
    const pipTex = [1, 2, 3, 4, 5, 6].map((n) => textTex((x, w) => {
      x.fillStyle = hexToCss(c.fg); x.fillRect(0, 0, w, w);
      const P = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]], 6: [[.27, .22], [.73, .22], [.27, .5], [.73, .5], [.27, .78], [.73, .78]] }[n];
      x.fillStyle = n === 1 || n === 6 ? hexToCss(c.ac) : '#1a120c';
      P.forEach(([u, v]) => { x.beginPath(); x.arc(u * w, v * w, w * 0.09, 0, TAU); x.fill(); });
    }, 128, 128));
    // box face order: +x, -x, +y, -y, +z, -z
    const mats = [pipTex[2], pipTex[3], pipTex[0], pipTex[5], pipTex[1], pipTex[4]].map((map) => new THREE.MeshStandardMaterial({ map, roughness: 0.35, metalness: 0.05 }));
    const geo = new RoundedBoxGeometry(1.5, 1.5, 1.5, 3, 0.22);
    const n = mobile ? 6 : 9;
    const list = [];
    // the face that ends up on top: rotate so +y shows
    const ups = [new THREE.Euler(0, 0, 0), new THREE.Euler(0, 0, Math.PI / 2), new THREE.Euler(Math.PI / 2, 0, 0)];
    for (let k = 0; k < n; k++) {
      const d = new THREE.Mesh(geo, mats); g.add(d);
      const tx = ((k % 3) - 1) * 2.7 + rr(-0.3, 0.3), tz = (Math.floor(k / 3) - 1) * 2.7 + rr(-0.3, 0.3);
      const end = new THREE.Quaternion().setFromEuler(ups[k % 3]).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr(-0.5, 0.5)));
      list.push({ d, air: new THREE.Vector3(rr(-6, 6), rr(-1, 5.5), rr(-4, 3)), land: new THREE.Vector3(tx, -2.45, tz), spin: new THREE.Vector3(rr(-2, 2), rr(-2, 2), rr(-2, 2)), end, delay: k * 0.035 });
    }
    // the board: tiles in two tones with a glowing rim
    const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(1.25, 0.25, 1.25), new THREE.MeshStandardMaterial({ roughness: 0.7 }), 81);
    const o = new THREE.Object3D(); let ti = 0;
    for (let a = 0; a < 9; a++) for (let b = 0; b < 9; b++) {
      o.position.set((a - 4) * 1.32, -3.35, (b - 4) * 1.32); o.updateMatrix(); tiles.setMatrixAt(ti, o.matrix);
      tiles.setColorAt(ti++, (a + b) % 2 ? c.bg.clone().lerp(c.fg, 0.12) : c.bg.clone().lerp(c.ac, 0.35));
    }
    g.add(tiles);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(8.4, 0.05, 6, 4), new THREE.MeshBasicMaterial({ color: c.ac }));
    rim.rotation.x = Math.PI / 2; rim.rotation.z = Math.PI / 4; rim.position.y = -3.2; g.add(rim);
    g.add(glow(c.ac, 18, 0.25, new THREE.Vector3(0, -3, 0)));
    const q = new THREE.Quaternion(), P = new THREE.Vector3();
    return {
      update(t, p) {
        g.rotation.y = t * 0.08 + (p - 0.5) * 0.6;
        list.forEach((it) => {
          const m = clamp((p - 0.3 - it.delay) / 0.35, 0, 1);
          // fall with a small bounce
          const fall = m < 0.75 ? easeOut(m / 0.75) : 1 - Math.sin((m - 0.75) / 0.25 * Math.PI) * 0.12;
          P.lerpVectors(it.air, it.land, fall);
          P.y += Math.sin(t * 1.3 + it.delay * 40) * 0.35 * (1 - m);
          it.d.position.copy(P);
          q.setFromEuler(new THREE.Euler(t * it.spin.x, t * it.spin.y, t * it.spin.z));
          it.d.quaternion.slerpQuaternions(q, it.end, smooth(0.35, 1, m));
        });
      },
    };
  }

  // 3 Hiring Tracker: a globe of points with job routes arcing over it
  function globe(g, c) {
    const R = 5;
    const n = mobile ? 1400 : 2600;
    const pos = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const y = 1 - (k / (n - 1)) * 2, r = Math.sqrt(1 - y * y), a = k * 2.399963;
      pos[k * 3] = Math.cos(a) * r * R; pos[k * 3 + 1] = y * R; pos[k * 3 + 2] = Math.sin(a) * r * R;
    }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const spin = new THREE.Group(); g.add(spin);
    spin.add(new THREE.Points(gg, pointsMat(c.fg, 0.11, 0.75)));
    spin.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 48, 32), new THREE.MeshBasicMaterial({ color: c.bg.clone().lerp(c.ac, 0.12), transparent: true, opacity: 0.85 })));
    g.add(glow(c.ac, 17, 0.3));
    const arcs = [];
    const v = (la, lo) => new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)).multiplyScalar(R);
    const hub = v(0.52, 0.55);   // one place every route leads to
    const hubDot = glow(c.ac, 1.6, 1); hubDot.position.copy(hub.clone().multiplyScalar(1.02)); spin.add(hubDot);
    for (let k = 0; k < 14; k++) {
      const from = v(rr(-0.9, 1.1), rr(0, TAU));
      const mid = from.clone().add(hub).multiplyScalar(0.5);
      mid.setLength(R + 1.2 + from.distanceTo(hub) * 0.35);
      const curve = new THREE.QuadraticBezierCurve3(from, mid, hub);
      const tg = new THREE.TubeGeometry(curve, 48, 0.035, 5, false);
      const mesh = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: c.ac, transparent: true, opacity: 0.9 }));
      spin.add(mesh);
      const dot = glow(c.ac, 0.9, 1); dot.position.copy(from); spin.add(dot);
      arcs.push({ mesh, total: tg.index.count, off: rnd(), curve });
    }
    const sats = [0, 1, 2].map((k) => {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshStandardMaterial({ color: c.fg, emissive: c.ac, emissiveIntensity: 0.6 }));
      const orb = new THREE.Group(); orb.rotation.set(rr(-1, 1), 0, rr(-0.8, 0.8)); orb.add(s); g.add(orb);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 1.6 + k * 0.7, 0.012, 4, 120), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: 0.25 }));
      ring.rotation.x = Math.PI / 2; orb.add(ring);
      return { s, orb, r: R + 1.6 + k * 0.7, sp: 0.4 + k * 0.15 };
    });
    return {
      update(t, p) {
        spin.rotation.y = t * 0.12 + p * 1.6;
        spin.rotation.x = 0.25;
        arcs.forEach((a) => {
          const f = ((t * 0.25 + a.off) % 1.3) / 1.0;
          const grow = clamp(f, 0, 1);
          a.mesh.geometry.setDrawRange(0, Math.floor(a.total * grow / 3) * 3);
          a.mesh.material.opacity = f > 1 ? 1 - (f - 1) / 0.3 : 0.9;
        });
        sats.forEach((s) => { const a = t * s.sp; s.s.position.set(Math.cos(a) * s.r, 0, Math.sin(a) * s.r); s.s.rotation.y = t; });
      },
    };
  }

  // 4 CleanCut: a 3D sound wave; swear words become flat bleep blocks
  function wave(g, c) {
    const n = mobile ? 56 : 96, rows = 3;
    const geo = new THREE.BoxGeometry(0.13, 1, 0.13);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1, emissive: 0x000000 });
    const bars = new THREE.InstancedMesh(geo, mat, n * rows);
    g.add(bars);
    const bleeps = [[0.22, 0.3], [0.55, 0.62], [0.8, 0.86]];
    const isBleep = (u) => bleeps.some(([a, b]) => u >= a && u <= b);
    const dim = c.fg.clone().multiplyScalar(0.75);
    for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) bars.setColorAt(r * n + k, isBleep(k / n) ? c.ac : (r ? dim : c.fg));
    const blocks = bleeps.map(([a, b]) => {
      const w = (b - a) * 18;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, 0.5), new THREE.MeshStandardMaterial({ color: c.ac, emissive: c.ac, emissiveIntensity: 0.5, transparent: true, opacity: 0.25 }));
      m.position.set((a + b) / 2 * 18 - 9, 0, 0); g.add(m); return m;
    });
    const head = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 8), new THREE.MeshBasicMaterial({ color: c.ac, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    g.add(head);
    const headGlow = glow(c.ac, 3, 0.8); g.add(headGlow);
    const floor = new THREE.GridHelper(24, 24, c.ac, c.fg); floor.material.transparent = true; floor.material.opacity = 0.12; floor.position.y = -4; g.add(floor);
    const o = new THREE.Object3D();
    return {
      update(t, p) {
        g.rotation.y = -0.35 + (p - 0.5) * 0.8;
        g.rotation.x = 0.12;
        const hx = ((t * 0.12 + p * 0.6) % 1);
        head.position.x = hx * 18 - 9; headGlow.position.x = head.position.x;
        for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) {
          const u = k / n;
          let h = 0.3 + Math.abs(Math.sin(u * 23 + t * 3 + r) * Math.sin(u * 7 - t * 1.7)) * 4.6 * (1 - r * 0.25);
          const near = Math.exp(-Math.pow((u - hx) * 14, 2));
          h *= 1 + near * 0.8;
          if (isBleep(u)) h = 1.05;
          o.position.set(u * 18 - 9, 0, -r * 1.3);
          o.scale.set(1, h, 1); o.updateMatrix(); bars.setMatrixAt(r * n + k, o.matrix);
        }
        bars.instanceMatrix.needsUpdate = true;
        blocks.forEach((b, k) => { const [a, e] = bleeps[k]; const on = hx >= a && hx <= e; b.material.opacity = on ? 0.75 : 0.22; b.scale.y = on ? 1.4 : 1; });
      },
    };
  }

  // 5 Performance Tester: a city of response times rising, with a live graph
  function city(g, c) {
    const S = mobile ? 9 : 12;
    const geo = new THREE.BoxGeometry(0.8, 1, 0.8); geo.translate(0, 0.5, 0);
    const towers = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2 }), S * S);
    g.add(towers);
    const H = [];
    const col = new THREE.Color();
    for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) {
      const d = Math.hypot(a - S / 2, b - S / 2) / (S / 2);
      const h = 0.4 + Math.pow(rnd(), 2) * 5 * (1.2 - d * 0.6) + (rnd() < 0.06 ? 3 : 0);
      H.push({ a, b, h, delay: rnd() * 0.25 });
      col.copy(c.bg).lerp(c.fg, 0.25).lerp(c.ac, clamp(h / 6, 0, 1));
      towers.setColorAt(H.length - 1, col);
    }
    const graphPts = [];
    for (let k = 0; k <= 60; k++) { const u = k / 60; graphPts.push(new THREE.Vector3(u * 14 - 7, 6.5 + Math.sin(u * 9) * 0.6 + Math.pow(u, 3) * 3.2, -2)); }
    const gcurve = new THREE.CatmullRomCurve3(graphPts);
    const gtube = new THREE.Mesh(new THREE.TubeGeometry(gcurve, 160, 0.06, 6, false), new THREE.MeshBasicMaterial({ color: c.ac }));
    g.add(gtube);
    const gtotal = gtube.geometry.index.count;
    const tip = glow(c.ac, 1.8, 1); g.add(tip);
    const grid = new THREE.GridHelper(14, 14, c.ac, c.fg); grid.material.transparent = true; grid.material.opacity = 0.18; grid.position.y = -0.01; g.add(grid);
    g.position.y -= 3;
    const o = new THREE.Object3D();
    return {
      update(t, p) {
        g.rotation.y = 0.6 + t * 0.05 + (p - 0.5) * 0.5;
        H.forEach((it, k) => {
          const m = easeOut(clamp((p * 1.4 - 0.1 - it.delay) / 0.6, 0, 1));
          const pulse = 1 + Math.sin(t * 2 + it.a + it.b * 0.7) * 0.05;
          o.position.set((it.a - S / 2 + 0.5) * 1.1, 0, (it.b - S / 2 + 0.5) * 1.1);
          o.scale.set(1, Math.max(0.02, it.h * m * pulse), 1); o.updateMatrix(); towers.setMatrixAt(k, o.matrix);
        });
        towers.instanceMatrix.needsUpdate = true;
        const gp = clamp(p * 1.3, 0.05, 1);
        gtube.geometry.setDrawRange(0, Math.floor(gtotal * gp / 3) * 3);
        tip.position.copy(gcurve.getPoint(gp));
      },
    };
  }

  // 6b Workshop: a website being built in 3D, following the playground's choices
  function workshop(g, c) {
    const accent = new THREE.MeshStandardMaterial({ color: new THREE.Color('#E8452C'), emissive: new THREE.Color('#E8452C'), emissiveIntensity: 0.35, roughness: 0.35 });
    const paper = new THREE.MeshStandardMaterial({ color: new THREE.Color('#FFFFFF'), roughness: 0.6 });
    const card = new THREE.MeshStandardMaterial({ color: new THREE.Color('#F5F3F0'), roughness: 0.6 });
    const ink = new THREE.MeshStandardMaterial({ color: new THREE.Color('#151515'), roughness: 0.5 });
    const site = new THREE.Group(); g.add(site);
    const frame = new THREE.Mesh(new RoundedBoxGeometry(11, 7.2, 0.3, 4, 0.35), paper); site.add(frame);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(11, 0.55, 0.32), ink); bar.position.set(0, 3.32, 0.01); site.add(bar);
    [-5, -4.5, -4].forEach((x) => { const d = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), new THREE.MeshBasicMaterial({ color: 0x777777 })); d.position.set(x, 3.32, 0.18); site.add(d); });
    // parts of the sample page, each with a place for both layouts
    const parts = [];
    const add = (mesh, split, center) => { site.add(mesh); parts.push({ mesh, split: new THREE.Vector3(...split), center: new THREE.Vector3(...center), off: new THREE.Vector3(rr(-6, 6), rr(-4, 4), rr(2, 9)), spin: rr(-3, 3) }); return mesh; };
    add(new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.7, 0.2), ink), [-2.6, 1.6, 0.25], [0, 0.3, 0.25]);            // headline
    add(new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 0.15), ink), [-3, 0.8, 0.25], [0, -0.45, 0.25]);           // line
    add(new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.55, 0.25, 3, 0.2), accent), [-3.6, -0.1, 0.3], [0, -1.15, 0.3]);  // button
    const art = add(new THREE.Group(), [2.4, 0.9, 0.25], [0, 2.0, 0.25]);
    const artBg = new THREE.Mesh(new RoundedBoxGeometry(4.2, 3.2, 0.2, 3, 0.3), card); art.add(artBg);
    const blobs = [[-0.5, 0.2, 0.9], [1.1, 0.7, 0.5], [0.8, -0.9, 0.65]].map(([x, y, r]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 18), accent); b.position.set(x, y, 0.4); art.add(b); return b; });
    for (let k = 0; k < 3; k++) add(new THREE.Mesh(new RoundedBoxGeometry(3.2, 1.4, 0.2, 3, 0.25), card), [-3.6 + k * 3.6, -2.4, 0.25], [-3.6 + k * 3.6, -2.6, 0.25]);
    g.add(glow(c.ac, 16, 0.25, new THREE.Vector3(0, 0, -3)));
    // floating tools around it
    const tools = [];
    for (let k = 0; k < 10; k++) {
      const m = new THREE.Mesh(k % 3 === 0 ? new THREE.TorusGeometry(0.35, 0.09, 8, 24) : k % 3 === 1 ? new THREE.OctahedronGeometry(0.35) : new THREE.BoxGeometry(0.5, 0.5, 0.5), k % 2 ? accent : paper);
      g.add(m); tools.push({ m, a: rnd() * TAU, r: rr(7.5, 9.5), y: rr(-3.5, 3.5), sp: rr(0.15, 0.35) });
    }
    let layout = 'split', target = new THREE.Color('#E8452C'), boom = 0, flip = 1, bg = new THREE.Color('#FFFFFF').multiplyScalar(0.72), cardC = new THREE.Color('#F5F3F0').multiplyScalar(0.72);
    const MOOD = { fresh: ['#FFFFFF', '#F5F3F0'], warm: ['#FFF4E6', '#FBE6CF'], luxe: ['#1B1B20', '#2A2A31'], play: ['#F2F0FF', '#FFFFFF'] };
    document.addEventListener('voyage:play', (e) => {
      const d = e.detail;
      if (d.color) target.set(d.color);
      if (d.layout) layout = d.layout;
      if (d.mood && MOOD[d.mood]) { bg.set(MOOD[d.mood][0]).multiplyScalar(0.72); cardC.set(MOOD[d.mood][1]).multiplyScalar(0.72); }
      if (d.what === 'shuffle' || d.what === 'mood' || d.what === 'layout') boom = 1;
      if (d.what === 'rtl') flip = -flip;
    });
    const P = new THREE.Vector3();
    return {
      update(t, p, dt) {
        accent.color.lerp(target, 0.08); accent.emissive.lerp(target, 0.08);
        paper.color.lerp(bg, 0.08); card.color.lerp(cardC, 0.08);
        boom = Math.max(0, boom - dt * 0.9);
        const build = smooth(0.0, 0.45, p);        // the page assembles as you arrive
        const burst = Math.sin(boom * Math.PI);    // pieces fly out and come back on a change
        parts.forEach((q, k) => {
          P.copy(layout === 'center' ? q.center : q.split);
          P.x *= flip;
          P.addScaledVector(q.off, (1 - build) + burst * 0.6);
          q.mesh.position.lerp(P, 0.12);
          q.mesh.rotation.z = q.spin * ((1 - build) + burst * 0.5);
        });
        blobs.forEach((b, k) => { b.position.y += Math.sin(t * 1.4 + k) * 0.003; });
        site.rotation.y = Math.sin(t * 0.25) * 0.18 + (p - 0.5) * 0.5;
        site.rotation.x = -0.08 + Math.sin(t * 0.3) * 0.04;
        tools.forEach((o) => { const a = o.a + t * o.sp; o.m.position.set(Math.cos(a) * o.r, o.y + Math.sin(t + o.a) * 0.4, Math.sin(a) * o.r * 0.5 - 1); o.m.rotation.set(t * 0.7, t * 0.5, 0); });
      },
    };
  }

  // 6 Services: four standing stones, one per service, that turn to face you
  function monoliths(g, c) {
    const items = [...document.querySelectorAll('#services .svc')].map((li) => ({ n: li.querySelector('.svc-n')?.textContent || '', h: li.querySelector('h3')?.textContent || '' }));
    const stones = items.map((it, k) => {
      const face = textTex((x, w, h) => {
        x.fillStyle = hexToCss(c.bg.clone().lerp(c.fg, 0.08)); x.fillRect(0, 0, w, h);
        x.strokeStyle = hexToCss(c.ac); x.lineWidth = 6; x.strokeRect(14, 14, w - 28, h - 28);
        x.fillStyle = hexToCss(c.ac); x.font = `800 150px ${FONT}`; x.fillText(it.n, 40, 190);
        x.fillStyle = hexToCss(c.fg); x.font = `700 46px ${FONT}`;
        const words = it.h.split(' '); let line = '', y = h - 230;
        const out = [];
        words.forEach((wd) => { const tst = line ? line + ' ' + wd : wd; if (x.measureText(tst).width > w - 80) { out.push(line); line = wd; } else line = tst; });
        out.push(line); y = h - 60 - (out.length - 1) * 54;
        out.forEach((l) => { x.fillText(l, 40, y); y += 54; });
      }, 400, 1000);
      const side = new THREE.MeshStandardMaterial({ color: c.bg.clone().lerp(c.fg, 0.15), roughness: 0.4, metalness: 0.5 });
      const front = new THREE.MeshStandardMaterial({ map: face, roughness: 0.5, emissive: c.ac, emissiveIntensity: 0.04 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 5, 0.4), [side, side, side, side, front, side]);
      g.add(mesh);
      return { mesh, k };
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(6.6, 6.75, 96), new THREE.MeshBasicMaterial({ color: c.ac, side: THREE.DoubleSide, transparent: true, opacity: 0.6 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = -2.8; g.add(ring);
    g.add(glow(c.ac, 14, 0.35, new THREE.Vector3(0, -2, -2)));
    return {
      update(t, p) {
        const n = stones.length;
        const spread = lerp(0.35, 1.05, smooth(0.1, 0.6, p));
        stones.forEach((s, k) => {
          const a = ((k - (n - 1) / 2) * spread);
          s.mesh.position.set(Math.sin(a) * 5.5, Math.sin(t * 0.9 + k) * 0.25, -Math.cos(a) * 5.5 + 5.5);
          s.mesh.rotation.y = -a * 0.9 + Math.sin(t * 0.5 + k) * 0.06;
        });
        ring.rotation.z = t * 0.1;
      },
    };
  }

  // 7 Process: three orbits, one per step, with a planet that lights up in turn
  function orbits(g, c) {
    const star = new THREE.Mesh(new THREE.SphereGeometry(1.1, 32, 20), new THREE.MeshBasicMaterial({ color: c.ac }));
    g.add(star, glow(c.ac, 8, 0.8));
    const planets = [0, 1, 2].map((k) => {
      const R = 3.2 + k * 2;
      const holder = new THREE.Group(); holder.rotation.set(0.9 + k * 0.18, 0, k * 0.35); g.add(holder);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.03, 6, 160), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: 0.35 }));
      holder.add(ring);
      const pl = new THREE.Mesh(new THREE.SphereGeometry(0.42 + k * 0.1, 24, 16), new THREE.MeshStandardMaterial({ color: c.fg, emissive: c.ac, emissiveIntensity: 0, roughness: 0.4 }));
      holder.add(pl);
      const halo = glow(c.ac, 2.4, 0); pl.add(halo);
      return { holder, ring, pl, halo, R, k };
    });
    return {
      update(t, p) {
        const step = clamp(Math.floor(p * 3.2), 0, 2);
        planets.forEach((pl) => {
          const a = t * (0.5 - pl.k * 0.12) + pl.k * 2.1 + p * 2;
          pl.pl.position.set(Math.cos(a) * pl.R, Math.sin(a) * pl.R, 0);
          const on = pl.k <= step;
          pl.pl.material.emissiveIntensity = lerp(pl.pl.material.emissiveIntensity, on ? 1.1 : 0, 0.08);
          pl.halo.material.opacity = lerp(pl.halo.material.opacity, on ? 0.9 : 0, 0.08);
          pl.ring.material.opacity = lerp(pl.ring.material.opacity, on ? 0.75 : 0.2, 0.08);
          pl.ring.material.color.copy(on ? c.ac : c.fg);
        });
        g.rotation.y = t * 0.06;
      },
    };
  }

  // 8 Logbook: a constellation that draws its lines as you read
  function constellation(g, c) {
    const n = mobile ? 70 : 120;
    const pts = [];
    for (let k = 0; k < n; k++) { const a = rnd() * TAU, r = Math.pow(rnd(), 0.6) * 8; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.62, rr(-3, 3))); }
    const pa = new Float32Array(n * 3); pts.forEach((v, k) => v.toArray(pa, k * 3));
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pa, 3));
    g.add(new THREE.Points(pg, pointsMat(c.fg, 0.28, 1)));
    const seg = [];
    pts.forEach((v, k) => {
      const near = pts.map((w, j) => ({ j, d: v.distanceTo(w) })).filter((o) => o.j > k).sort((a, b) => a.d - b.d).slice(0, 2);
      near.forEach((o) => { if (o.d < 3.4) seg.push(v, pts[o.j]); });
    });
    seg.sort((a, b) => a.length() - b.length());
    const lg = new THREE.BufferGeometry().setFromPoints(seg);
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: c.fg, transparent: true, opacity: 0.4 }));
    g.add(lines);
    const bright = [0, 1, 2, 3, 4].map((k) => { const s = glow(c.ac, 1.6 + k * 0.2, 0.9); s.position.copy(pts[Math.floor(k * n / 5)]); g.add(s); return s; });
    const far = new Float32Array(900 * 3);
    for (let k = 0; k < 900; k++) { far[k * 3] = rr(-40, 40); far[k * 3 + 1] = rr(-25, 25); far[k * 3 + 2] = rr(-30, -10); }
    const fg2 = new THREE.BufferGeometry(); fg2.setAttribute('position', new THREE.BufferAttribute(far, 3));
    g.add(new THREE.Points(fg2, pointsMat(c.fg, 0.12, 0.6)));
    const total = seg.length;
    return {
      update(t, p) {
        lg.setDrawRange(0, Math.floor(total * clamp(p * 1.4, 0.05, 1) / 2) * 2);
        g.rotation.z = Math.sin(t * 0.1) * 0.1; g.rotation.y = (p - 0.5) * 0.5;
        bright.forEach((b, k) => { b.material.opacity = 0.6 + Math.sin(t * 2 + k) * 0.3; });
      },
    };
  }

  // 9 Stopover (the game): a swarm of bugs scurrying over a code grid
  function swarm(g, c) {
    const n = mobile ? 40 : 70;
    const bodyGeo = new THREE.SphereGeometry(0.22, 12, 8); bodyGeo.scale(1, 0.6, 1.5);
    const bugs = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ color: c.ac, emissive: c.ac, emissiveIntensity: 0.35, roughness: 0.4 }), n);
    g.add(bugs);
    const B = Array.from({ length: n }, () => ({ x: rr(-7, 7), z: rr(-5, 5), a: rr(0, TAU), sp: rr(0.8, 2), ph: rnd() * TAU }));
    const lines = new THREE.Group(); g.add(lines);
    for (let k = 0; k < 14; k++) {
      const w = rr(2, 9);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.28), new THREE.MeshBasicMaterial({ color: k % 4 === 0 ? c.ac : c.fg, transparent: true, opacity: k % 4 === 0 ? 0.5 : 0.18 }));
      m.position.set(-7.5 + w / 2 + (k % 3) * 0.8, -1.48, -5.5 + k * 0.8); lines.add(m);
    }
    const floor = new THREE.GridHelper(18, 18, c.ac, c.fg); floor.material.transparent = true; floor.material.opacity = 0.15; floor.position.y = -1.5; g.add(floor);
    const o = new THREE.Object3D();
    return {
      update(t, p, dt) {
        g.rotation.x = 0.55; g.rotation.y = (p - 0.5) * 0.6;
        B.forEach((b, k) => {
          b.a += Math.sin(t * 1.3 + b.ph) * dt * 2.2;
          // keep them on the board
          const d = Math.hypot(b.x, b.z * 1.4);
          if (d > 7) b.a = Math.atan2(-b.z, -b.x) + Math.sin(t + k) * 0.6;
          b.x += Math.cos(b.a) * b.sp * dt; b.z += Math.sin(b.a) * b.sp * dt;
          o.position.set(b.x, -1.3 + Math.abs(Math.sin(t * 9 + b.ph)) * 0.06, b.z);
          o.rotation.set(0, -b.a + Math.PI / 2, 0); o.updateMatrix(); bugs.setMatrixAt(k, o.matrix);
        });
        bugs.instanceMatrix.needsUpdate = true;
      },
    };
  }

  // 10 Arrival: a landing pad, and the route of the trip drawn as my initials
  function arrival(g, c) {
    const pad = new THREE.Group(); g.add(pad);
    [3, 4.6, 6.2, 7.8].forEach((r, k) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(r, r + (k === 0 ? 0.5 : 0.06), 96), new THREE.MeshBasicMaterial({ color: k === 0 ? c.ac : c.fg, transparent: true, opacity: k === 0 ? 0.85 : 0.3, side: THREE.DoubleSide }));
      pad.add(m);
    });
    pad.rotation.x = -Math.PI / 2; pad.position.y = -3.4;
    g.add(glow(c.ac, 12, 0.35, new THREE.Vector3(0, -3, 0)));
    // "YA" as one line, with a small hop between the letters
    const P = [[-4.6, 3.2], [-3.4, 1.0], [-2.2, 3.2], [-3.4, 1.0], [-3.4, -1.6], [-1.2, -1.6], [0.6, 3.2], [2.4, -1.6], [1.6, 0.6], [-0.4, 0.6]]
      .map(([x, y]) => new THREE.Vector3(x + 0.6, y, 0));
    const path = new THREE.CurvePath();
    for (let k = 0; k < P.length - 1; k++) path.add(new THREE.LineCurve3(P[k], P[k + 1]));
    const tg = new THREE.TubeGeometry(path, 400, 0.13, 8, false);
    const tube = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ color: c.ac, emissive: c.ac, emissiveIntensity: 0.8, roughness: 0.3 }));
    g.add(tube);
    const total = tg.index.count;
    const pen = glow(0xffffff, 1.4, 1); g.add(pen);
    const ship = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1, 4), new THREE.MeshStandardMaterial({ color: c.fg, emissive: c.ac, emissiveIntensity: 0.3 }));
    g.add(ship);
    const up = new THREE.Vector3(0, 1, 0), tan = new THREE.Vector3();
    return {
      update(t, p) {
        const d = clamp(smooth(0.05, 0.75, p), 0.02, 1);
        tg.setDrawRange(0, Math.floor(total * d / 3) * 3);
        pen.position.copy(path.getPointAt(d));
        ship.position.copy(pen.position);
        tan.copy(path.getTangentAt(d));
        ship.quaternion.setFromUnitVectors(up, tan);
        pad.rotation.z = t * 0.15;
        g.rotation.y = Math.sin(t * 0.3) * 0.15 + (p - 0.5) * 0.4;
      },
    };
  }

  /* ---------- frame loop ---------- */
  let cPos = Math.max(V.current, 0), cVel = 0, warp = 0, last = performance.now();
  let fly = null;
  let fov = 48, mx = 0, my = 0, tmx = 0, tmy = 0;
  const camPos = new THREE.Vector3(), look = new THREE.Vector3(), ahead = new THREE.Vector3(), tmp = new THREE.Vector3();
  const bgA = new THREE.Color(), bgB = new THREE.Color(), acNow = new THREE.Color();
  let W_ = 0, H_ = 0;
  function resize() {
    W_ = innerWidth; H_ = innerHeight;
    renderer.setSize(W_, H_, false);
    if (composer) { composer.setSize(W_, H_); composer.setPixelRatio(renderer.getPixelRatio()); }
    camera.aspect = W_ / H_;
    // On wide screens the world sits to the right of the text.
    // In Arabic the text sits on the right, so the world moves to the left.
    // the side changes glide (see frame), so a language switch slides the world across
    offTarget = W_ >= 861 ? (document.documentElement.dir === 'rtl' ? 1 : -1) * W_ * 0.2 : 0;
    if (offNow === null || W_ < 861) offNow = offTarget;
    applyOffset();
  }
  let offNow = null, offTarget = 0;
  function applyOffset() {
    if (W_ >= 861) camera.setViewOffset(W_, H_, offNow, 0, W_, H_);
    else camera.setViewOffset(W_, H_, 0, -H_ * 0.12, W_, H_);   // phones: a little lower, under the title
    camera.updateProjectionMatrix();
  }
  new MutationObserver(() => { if (W_) resize(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] });
  let composer = null, bloom = null;
  if (!mobile) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.6, 0.5, 0.8);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  resize();
  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => { tmx = e.clientX / innerWidth - 0.5; tmy = e.clientY / innerHeight - 0.5; }, { passive: true });

  let frames = 0, slow = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (offNow !== null && Math.abs(offTarget - offNow) > 0.5) { offNow += (offTarget - offNow) * 0.06; applyOffset(); }
    if (document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000;
    const i = V.current, p = V.scene.p;
    // hold near a world while reading, jump in the last part of its section
    const target = i + smooth(0.8, 1, p);
    // a critically damped spring, so a jump starts fast and lands softly
    if (fly) {
      // flying home: an eased path back through every world
      const u = clamp((now - fly.t0) / fly.ms, 0, 1);
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const prev = cPos;
      cPos = fly.from * (1 - e);
      cVel = (cPos - prev) / Math.max(dt, 1e-3);
      if (u >= 1) fly = null;
    } else {
      const k = 9;
      const acc = k * k * (target - cPos) - 2 * k * cVel;
      cVel += acc * dt; cPos += cVel * dt;
    }
    cPos = clamp(cPos, 0, N - 1);
    const speed = Math.abs(cVel);
    warp = lerp(warp, clamp(speed * 1.1, 0, 1), 0.15);

    const u = cPos / (N - 1);
    route.getPoint(u, camPos);
    const near = Math.round(cPos), dist = Math.abs(cPos - near);
    const hold = 1 - smooth(0.04, 0.3, dist);
    const center = POS[near];
    route.getPoint(clamp(u + 0.02, 0, 1), ahead).add(tmp.set(0, -1.2, mobile ? -33 : -24));
    look.lerpVectors(ahead, center, hold);
    // orbit a little around the world while you read it
    const lp = near === i ? p : (near < i ? 1 : 0);
    const orbit = ((lp - 0.5) * 0.5 + mx * 0.25) * hold;
    tmp.copy(camPos).sub(center);
    tmp.applyAxisAngle(THREE.Object3D.DEFAULT_UP, orbit);
    tmp.y += (0.5 - lp) * 3 * hold - my * 2 * hold;
    camPos.copy(center).add(tmp);
    mx = lerp(mx, tmx, 0.04); my = lerp(my, tmy, 0.04);
    camera.position.copy(camPos);
    camera.lookAt(look);
    camera.rotateZ(-cVel * 0.04);
    fov = lerp(fov, 48 + warp * 26, 0.12);
    camera.fov = fov; camera.updateProjectionMatrix();

    // colours follow the route
    const a = Math.floor(cPos), b = Math.min(a + 1, N - 1), f = cPos - a;
    bgA.copy(W[a].col.bg); bgB.copy(W[b].col.bg); bgA.lerp(bgB, f);
    renderer.setClearColor(bgA); fogCol.copy(bgA); scene.fog.color.copy(fogCol);
    acNow.copy(W[a].col.ac).lerp(W[b].col.ac, f);
    hemi.color.copy(W[a].col.fg).lerp(W[b].col.fg, f); hemi.groundColor.copy(bgA);
    dustMat.color.copy(W[a].col.fg).lerp(W[b].col.fg, f);

    // only the worlds near the camera are drawn and moved
    W.forEach((w) => {
      const on = Math.abs(w.i - cPos) < 1.35;
      w.group.visible = on;
      const here = Math.abs(w.i - cPos) < 0.5;
      w.intro = here ? Math.min(1, w.intro + dt * 0.8) : Math.max(0, w.intro - dt * 1.5);
      w.pulse = Math.max(0, w.pulse - dt * 0.9);
      if (on) {
        const e = 1 - Math.pow(1 - w.intro, 3);
        const s = (0.55 + 0.45 * e) * (1 + Math.sin(w.pulse * Math.PI) * 0.22);
        w.group.scale.setScalar(s * (w.base || 1));
        w.group.rotation.z = (1 - e) * 0.5;
        w.neb.children.forEach((n, k) => { n.material.opacity = (k ? 0.08 : 0.2) * (0.4 + 0.6 * e) + w.pulse * 0.25; n.position.x += Math.sin(t * 0.2 + k) * 0.01; });
        w.update(t, w.i === i ? p : (w.i < i ? 1 : 0), dt);
      }
    });

    // speed lines
    lmat.opacity = smooth(0.12, 0.6, warp) * 0.8; lmat.color.copy(acNow);
    if (warp > 0.02) {
      const arr = lgeo.attributes.position.array;
      const len = 0.6 + warp * 9;
      lines.forEach((L, k) => {
        L.z += dt * (30 + warp * 160) * L.sp;
        if (L.z > -1) L.z = -60;
        arr.set([L.x, L.y, L.z, L.x, L.y, L.z - len], k * 6);
      });
      lgeo.attributes.position.needsUpdate = true;
    }
    sky.position.copy(camera.position);
    if (composer) { bloom.strength = 0.55 + warp * 0.8; composer.render(); } else renderer.render(scene, camera);

    // if this device is too slow, fall back to the flat version
    frames++;
    if (frames > 20 && frames < 110 && dt > 0.045) slow++;
    if (frames === 110 && slow > 60) { renderer.setPixelRatio(1); composer = null; }
  }

  W.forEach((w) => { w.base = w.group.scale.x; });
  V.onOpen = (i, open) => { const w = W[i]; if (!w) return; w.pulse = open ? 1 : 0.5; warp = Math.max(warp, open ? 0.7 : 0.3); };
  V.flyHome = (ms) => { fly = { t0: performance.now(), ms, from: cPos }; };
  V.take();
  requestAnimationFrame(frame);
  window.__voyage3d = { get cPos() { return cPos; }, get warp() { return warp; }, renderer };
}

const go = () => { try { start(); } catch (e) { console.error(e); V && V.give(); } };
if (document.fonts && document.fonts.ready) Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]).then(go);
else go();

/* build: npx esbuild src/voyage3d.src.js --bundle --minify --format=esm --outfile=voyage3d.js
   (three is resolved from node_modules) */
