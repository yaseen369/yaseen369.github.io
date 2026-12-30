/* ==========================================================
   Live project demos
   - Tabs shared by the demo cards
   - Recrify, CleanCut and the Performance Tester: real screenshots, one at a time
   - Hiring Tracker: screenshots of the real app, one at a time
   - CleanCut: a spoken clip with flagged words, beep or mute
   - Performance Tester: a simulated load test, plus a real report
   ========================================================== */
const reduceMotionDemos = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Colours for the canvas demos come from the page's CSS, so each look can set its own.
const demoColorCache = new Map();
function demoColor(name, fallback) {
  if (!demoColorCache.has(name)) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    demoColorCache.set(name, v || fallback);
  }
  return demoColorCache.get(name);
}
// A theme switch changes the colours, so read them again and redraw.
new MutationObserver(() => { demoColorCache.clear(); dispatchEvent(new Event('resize')); })
  .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

/* ---------- tabs ---------- */
document.querySelectorAll('.tabs').forEach((list) => {
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  function select(tab, focus) {
    tabs.forEach((t) => {
      const on = t === tab;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tab.focus();
    list.dispatchEvent(new CustomEvent('tabchange', { detail: tab.id }));
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (step) { e.preventDefault(); select(tabs[(i + step + tabs.length) % tabs.length], true); }
    });
  });
});

/* ---------- Recrify ranking and HR report ---------- */
(function rankingDemo() {
  const root = document.querySelector('.demo-rank');
  if (!root) return;
  const slider = root.querySelector('input[type="range"]');
  const list = root.querySelector('.rank-list');
  const wResume = root.querySelector('.w-resume');
  const wInterview = root.querySelector('.w-interview');
  const report = root.querySelector('.report');
  const tbody = report.querySelector('tbody');
  const conclusion = report.querySelector('.report-conclusion');

  function update(animate) {
    const w = slider.value / 100;
    const pr = Math.round(w * 100) + '%';
    const pi = Math.round((1 - w) * 100) + '%';
    wResume.textContent = pr;
    wInterview.textContent = pi;
    report.querySelector('.r-w').textContent = pr;
    report.querySelector('.r-wi').textContent = pi;

    const rows = [...list.children];
    // FLIP step 1: remember where each row is now.
    const before = new Map(rows.map((r) => [r, r.getBoundingClientRect().top]));

    rows.forEach((row) => {
      const score = Math.round(row.dataset.resume * w + row.dataset.interview * (1 - w));
      row.dataset.score = score;
      row.querySelector('.rank-score').textContent = score;
      row.querySelector('.rank-meter span').style.width = score + '%';
    });

    // Sort by final score and re-append in the new order.
    rows.sort((a, b) => b.dataset.score - a.dataset.score)
      .forEach((row, i) => {
        row.querySelector('.rank-pos').textContent = i + 1;
        list.appendChild(row);
      });

    renderReport(rows);

    if (!animate || list.offsetParent === null) return;
    // FLIP steps 2-4: jump back to the old spot, then slide to the new one.
    rows.forEach((row) => {
      const delta = before.get(row) - row.getBoundingClientRect().top;
      if (!delta) return;
      row.animate(
        [{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }],
        { duration: 500, easing: 'cubic-bezier(.16,1,.3,1)' }
      );
    });
  }

  // The same table Recrify writes into the report it sends to HR.
  function data(rows) {
    return rows.map((r, i) => ({
      rank: i + 1,
      name: r.querySelector('.rank-name').textContent,
      email: r.dataset.email,
      final: +r.dataset.score,
      resume: +r.dataset.resume,
      interview: +r.dataset.interview,
    }));
  }
  function renderReport(rows) {
    const d = data(rows);
    tbody.innerHTML = d.map((c) =>
      `<tr><td>${c.rank}</td><td>${c.name}</td><td>${c.email}</td><td><b>${c.final}/100</b></td><td>${c.resume}/100</td><td>${c.interview}/100</td></tr>`
    ).join('');
    const top = d[0];
    conclusion.textContent = `The #1 ranked applicant is ${top.name} with a final score of ${top.final}/100. ` +
      `Their resume score is ${top.resume}/100 and their interview score is ${top.interview}/100.`;
  }

  report.querySelector('.report-download').addEventListener('click', () => {
    const d = data([...list.children]);
    const lines = [['Rank', 'Candidate', 'Email', 'Final score', 'Resume score', 'Interview score'],
      ...d.map((c) => [c.rank, c.name, c.email, c.final, c.resume, c.interview])];
    const csv = lines.map((l) => l.join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'ranked_applicants_report.csv' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  slider.addEventListener('input', () => update(true));
  update(false);
})();

/* ---------- CleanCut censor ---------- */
(function censorDemo() {
  const root = document.querySelector('.demo-censor');
  if (!root) return;
  const canvas = root.querySelector('.wave');
  const ctx = canvas.getContext('2d');
  const transcriptEl = root.querySelector('.transcript');
  const playBtn = root.querySelector('.censor-play');
  const soundBtn = root.querySelector('.censor-sound');
  const modeBtns = root.querySelectorAll('.censor-controls .seg-btn');

  // A spoken clip (computer voice). Word times are in seconds, found by CleanCut's own speech model.
  // Flagged words are never shown as text, and they are cut out of the sound file itself.
  const clip = new Audio();
  clip.preload = 'none';
  clip.src = (document.documentElement.dataset.base || '') + 'assets/cleancut-demo.mp3';
  const DURATION = 6.06;
  const words = [
    ['The', 0.2], ['build', 0.36], ['failed', 0.78], ['again!', 1.24], ['This', 1.72],
    ['#', 1.95, 2.4], ['bug', 2.4], ['is', 2.78], ['back.', 3], ['What', 3.48],
    ['a', 3.66], ['#', 3.73, 4.13], ['morning.', 4.13], ['Time', 4.84], ['for', 5.16], ['coffee.', 5.32],
  ].map(([text, start, end]) => ({ text, start, end, bad: text === '#' }));

  transcriptEl.innerHTML = words
    .map((w) => `<span class="tw${w.bad ? ' bad' : ''}">${w.bad ? 'xxxx' : w.text}</span>`)
    .join(' ');
  const wordEls = transcriptEl.querySelectorAll('.tw');

  // Loudness of the original clip, one value per bar.
  const amps = [
    .04, .10, .55, .58, .36, .40, .90, .98, .99, .71, .48, .35, .33, .25, .50, .55, .57, .55, .49, .37,
    .41, .38, .22, .50, .64, .70, .53, .20, .10, .08, .04, .04, .04, .04, .28, .96, .82, .51, .20, .53,
    .83, .72, .76, .78, .67, .54, .37, .22, .71, .86, .69, .36, .40, .46, .40, .22, .26, .62, .63, .64,
    .39, .10, .04, .04, .06, .04, .04, .04, .04, .25, .81, .72, .63, .73, .57, .42, .39, 1.00, .64, .65,
    .56, .62, .63, .72, .74, .77, .60, .44, .29, .15, .15, .07, .04, .04, .04, .31, .63, .67, .79, .87,
    .85, .67, .32, .26, .59, .21, .29, .36, .77, .88, .80, .33, .27, .27, .42, .28, .17, .11, .04, .04,
  ];
  const BARS = amps.length;

  let mode = 'beep';
  let playing = false;
  let soundOn = true;
  let t = 0;
  let w = 0, h = 0;

  // Web Audio beep, created on the first Play, because browsers only allow sound after a click.
  let audio = null, osc = null, gain = null;
  function ensureAudio() {
    if (audio) return;
    audio = new (window.AudioContext || window.webkitAudioContext)();
    osc = audio.createOscillator();
    gain = audio.createGain();
    osc.frequency.value = 1000;
    gain.gain.value = 0;
    osc.connect(gain).connect(audio.destination);
    osc.start();
  }
  function setBeep(on) {
    if (!gain) return;
    const target = on && soundOn && mode === 'beep' && playing ? 0.12 : 0;
    gain.gain.setTargetAtTime(target, audio.currentTime, 0.01);
  }

  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  const isBad = (time) => words.some((wd) => wd.bad && time >= wd.start && time < wd.end);

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const barW = w / BARS;
    for (let i = 0; i < BARS; i++) {
      const time = (i / BARS) * DURATION;
      const bad = isBad(time);
      const amp = bad && mode === 'mute' ? 0.03 : amps[i];
      const bh = Math.max(2, amp * (h - 24));
      ctx.fillStyle = bad ? (mode === 'beep' ? demoColor('--d-bad', '#D9534A') : demoColor('--d-muted', '#5A6577')) : time < t ? demoColor('--d-accent', '#3CC9C0') : demoColor('--d-idle', '#33456E');
      ctx.fillRect(i * barW + 1, (h - bh) / 2, Math.max(1, barW - 2), bh);
    }
    // Playhead
    const x = Math.min(t / DURATION, 1) * w;
    ctx.fillStyle = demoColor('--d-head', '#F3F5F4');
    ctx.fillRect(x - 1, 6, 2, h - 12);
  }

  function update() {
    words.forEach((wd, i) => wordEls[i].classList.toggle('said', t > 0 && t >= wd.start));
    setBeep(isBad(t));
    draw();
  }

  function tick() {
    if (!playing) return;
    t = clip.currentTime;
    update();
    requestAnimationFrame(tick);
  }

  function setPlaying(on) {
    playing = on;
    playBtn.textContent = on ? 'Pause' : 'Play';
    playBtn.setAttribute('aria-pressed', on);
    if (on) requestAnimationFrame(tick);
    else { clip.pause(); setBeep(false); }
  }

  playBtn.addEventListener('click', () => {
    if (playing) { setPlaying(false); return; }
    ensureAudio();
    audio.resume();
    setPlaying(true);
    clip.play().catch((error) => {
      // Pausing before the clip has loaded also ends up here, and is fine.
      if (error.name !== 'AbortError') setPlaying(false);
    });
  });

  // Ready to be played again from the start.
  clip.addEventListener('ended', () => {
    setPlaying(false);
    clip.currentTime = 0;
    t = 0;
    draw();
  });

  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    clip.muted = !soundOn;
    soundBtn.textContent = soundOn ? 'Sound on' : 'Sound off';
    soundBtn.setAttribute('aria-pressed', soundOn);
    setBeep(isBad(t));
  });

  modeBtns.forEach((btn) => btn.addEventListener('click', () => {
    mode = btn.dataset.mode;
    modeBtns.forEach((b) => {
      b.classList.toggle('is-on', b === btn);
      b.setAttribute('aria-pressed', b === btn);
    });
    setBeep(isBad(t));
    draw();
  }));

  // Pause when scrolled away or in another tab, so it doesn't play unseen.
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting && playing) setPlaying(false);
  }).observe(root);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) setPlaying(false);
  });

  // With tabs: stop the clip on the real-app tab, and redraw the wave when it shows again.
  const tabList = root.querySelector('.tabs');
  if (tabList) tabList.addEventListener('tabchange', (e) => {
    if (e.detail === 'cc-try-tab') size();
    else if (playing) setPlaying(false);
  });

  window.addEventListener('resize', size);
  // The demo can sit in a panel that opens later (a drawer or an accordion), so redraw when its size changes.
  new ResizeObserver(() => size()).observe(canvas);
  size();
})();

/* ---------- Performance Tester ---------- */
(function perfDemo() {
  const root = document.querySelector('.demo-perf');
  if (!root) return;
  const canvas = root.querySelector('.perf-chart');
  const ctx = canvas.getContext('2d');
  const log = root.querySelector('.perf-log');
  const startBtn = root.querySelector('.perf-start');
  const LEVELS = [1, 5, 10, 20];
  const MAX_LINES = 7;
  let results = [];           // { users, avg, p95, passed, total }
  let grow = 1;               // 0..1 for the bar being drawn right now
  let running = false;
  let w = 0, h = 0;

  function size() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  new ResizeObserver(size).observe(canvas);

  function niceMax(v) {
    const steps = [200, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000];
    return steps.find((s) => s >= v) || Math.ceil(v / 500) * 500;
  }

  function draw() {
    if (!w) return;
    ctx.clearRect(0, 0, w, h);
    const L = 48, R = 10, T = 28, B = 24;
    const cw = w - L - R, ch = h - T - B;
    const top = niceMax(Math.max(400, ...results.map((r) => r.p95)));
    ctx.font = '600 11px ' + demoColor('--d-font', 'system-ui, sans-serif') + '';
    ctx.textBaseline = 'middle';
    // grid
    for (let i = 0; i <= 4; i++) {
      const y = T + ch - (ch * i) / 4;
      ctx.fillStyle = demoColor('--d-grid', '#1E2B4D');
      ctx.fillRect(L, Math.round(y), cw, 1);
      ctx.fillStyle = demoColor('--d-axis', '#6B7A93');
      ctx.textAlign = 'right';
      ctx.fillText(Math.round((top * i) / 4) + (i === 4 ? ' ms' : ''), L - 8, y);
    }
    // legend
    ctx.textAlign = 'left';
    [['Average', demoColor('--d-accent', '#3CC9C0')], ['95th percentile', demoColor('--d-accent2', '#E4C988')]].forEach(([label, c], i) => {
      const x = L + i * 96;
      ctx.fillStyle = c; ctx.fillRect(x, 8, 10, 10);
      ctx.fillStyle = demoColor('--d-label', '#C4CDDB'); ctx.fillText(label, x + 15, 13);
    });
    // bars
    const gw = cw / LEVELS.length;
    const bw = Math.min(26, gw * 0.26);
    LEVELS.forEach((u, i) => {
      const cx = L + gw * i + gw / 2;
      ctx.fillStyle = demoColor('--d-label2', '#93A0B5');
      ctx.textAlign = 'center';
      ctx.fillText(u === 1 ? '1 user' : u + ' users', cx, h - 10);
      const r = results[i];
      if (!r) return;
      const k = i === results.length - 1 ? grow : 1;
      [[r.avg, demoColor('--d-accent', '#3CC9C0'), -bw - 2], [r.p95, demoColor('--d-accent2', '#E4C988'), 2]].forEach(([v, c, dx]) => {
        const bh = (v / top) * ch * k;
        ctx.fillStyle = c;
        ctx.fillRect(cx + dx, T + ch - bh, bw, bh);
      });
    });
    if (!results.length) {
      ctx.fillStyle = demoColor('--d-axis', '#6B7A93');
      ctx.textAlign = 'center';
      ctx.font = '600 13px ' + demoColor('--d-font', 'system-ui, sans-serif') + '';
      ctx.fillText('Press "Run load test" to start', L + cw / 2, T + ch / 2);
    }
  }

  function line(html, cls) {
    const el = document.createElement('span');
    el.className = 'pl' + (cls ? ' ' + cls : '');
    el.innerHTML = html;
    log.appendChild(el);
    while (log.children.length > MAX_LINES) log.firstChild.remove();
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotionDemos ? 0 : ms));
  function tween(ms) {
    return new Promise((resolve) => {
      if (reduceMotionDemos) { grow = 1; draw(); resolve(); return; }
      const t0 = performance.now();
      (function step(now) {
        const p = Math.min(1, (now - t0) / ms);
        grow = 1 - Math.pow(1 - p, 3);
        draw();
        if (p < 1) requestAnimationFrame(step); else resolve();
      })(t0);
    });
  }

  async function run() {
    if (running) return;
    running = true;
    startBtn.disabled = true;
    startBtn.textContent = 'Running...';
    results = [];
    log.textContent = '';
    draw();
    line('$ python web-tester.py --url https://demo-api.example --test load', 'dim');
    // Response time grows with the number of users, like a real server under load.
    const base = 95 + Math.random() * 40;
    for (const u of LEVELS) {
      const total = u * 6;
      line(`[load] ${u} ${u === 1 ? 'user ' : 'users'} sending ${total} requests...`);
      await wait(250);
      const avg = Math.round(base * (1 + 0.04 * u + 0.0022 * u * u) + Math.random() * 18);
      const p95 = Math.round(avg * (1.3 + Math.random() * 0.3));
      const failed = u >= 20 ? Math.floor(Math.random() * 4) : 0;
      results.push({ users: u, avg, p95, passed: total - failed, total });
      grow = 0;
      await tween(650);
      const pct = Math.round(((total - failed) / total) * 100);
      line(`       avg ${avg} ms, p95 ${p95} ms, <span class="${failed ? 'bad' : 'ok'}">${total - failed}/${total} passed (${pct}%)</span>`);
    }
    await wait(250);
    line('[failure] 15 broken endpoints injected, <span class="ok">15 flagged</span>');
    await wait(350);
    line('[report] saved results.db, enhanced_summary.csv and report.pdf', 'dim');
    running = false;
    startBtn.disabled = false;
    startBtn.textContent = 'Run again';
  }
  startBtn.addEventListener('click', run);
  line('Ready. This tab simulates a target so you can see the steps.', 'dim');
})();


/* ---------- Real screenshots, one at a time (Recrify, Hiring Tracker, CleanCut, Performance Tester) ---------- */
document.querySelectorAll('.shots').forEach((root) => {
  const btns = [...root.querySelectorAll('.shot-seg .seg-btn')];
  const shots = [...root.querySelectorAll('.shot > a, .shot > .shot-item')];
  const cap = root.querySelector('.shot-cap');
  const CAPS = [
    'The home page: one button to start, in English or Arabic.',
    '533 real jobs for "Backend Developer", best match first.',
    'A job opened: the match with the CV, the skills it found, and Apply.',
    'A cover letter written in Arabic, plus CV points, an email and interview prep.',
  ];
  btns.forEach((btn) => btn.addEventListener('click', () => {
    const n = Number(btn.dataset.shot);
    btns.forEach((b) => { const on = b === btn; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
    shots.forEach((a, i) => { a.hidden = i !== n; });
    if (cap) cap.textContent = btn.dataset.cap || CAPS[n];
  }));
});


/* ---------- Screenshot viewer with a Back button ----------
   A screenshot opens over the page instead of as a bare image, so there is always a way back:
   the Back button, Esc, a tap outside the picture, or the browser's and phone's back button. */
(() => {
  const viewer = document.querySelector('.viewer');
  if (!viewer) return;
  const img = viewer.querySelector('img');
  const cap = viewer.querySelector('figcaption');
  const backBtn = viewer.querySelector('.viewer-back');
  let opener = null;
  let savedY = 0;
  const restore = () => window.scrollTo({ top: savedY, left: 0, behavior: 'instant' });
  function open(a) {
    savedY = window.scrollY;
    const thumb = a.querySelector('img');
    img.src = a.getAttribute('href');
    img.alt = thumb ? thumb.alt : '';
    const shotCap = a.closest('.shots') && a.closest('.shots').querySelector('.shot-cap');
    cap.textContent = shotCap ? shotCap.textContent : '';
    opener = a;
    viewer.hidden = false;
    document.documentElement.classList.add('viewer-open');
    try { history.pushState({ viewer: true }, ''); } catch (e) { /* ignore */ }
    backBtn.focus();
  }
  function hide() {
    if (viewer.hidden) return;
    viewer.hidden = true;
    document.documentElement.classList.remove('viewer-open');
    restore(); // the page stays where it was, on the same project
    requestAnimationFrame(restore);
    if (opener) opener.focus({ preventScroll: true });
  }
  function close() {
    if (history.state && history.state.viewer) history.back(); // popstate hides it
    else hide();
  }
  document.querySelectorAll('.shot > a').forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return; // new tab still works
    e.preventDefault();
    open(a);
  }));
  backBtn.addEventListener('click', close);
  viewer.addEventListener('click', (e) => { if (e.target === viewer || e.target.classList.contains('viewer-fig')) close(); });
  document.addEventListener('keydown', (e) => {
    if (viewer.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') { e.preventDefault(); backBtn.focus(); }
    if (e.key !== 'Enter' && e.key !== ' ') e.stopImmediatePropagation(); // page shortcuts wait until it closes
  }, true);
  window.addEventListener('popstate', hide);
})();
