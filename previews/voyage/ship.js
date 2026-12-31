/* ==========================================================
   Voyage stopover game: "Ship it before Friday".
   One button fills a deploy bar. On the way the button starts to
   dodge, an update pop-up swaps its buttons, and at 99% every press
   runs the tests again and makes it worse. The way to win is the
   last thing anyone tries: stop pressing.
   ========================================================== */
(function () {
  const game = document.querySelector('.ship');
  if (!game) return;
  const $ = (s) => game.querySelector(s);
  const board = $('.ship-board'), btn = $('.ship-btn'), fill = $('.ship-fill'), pct = $('.ship-pct'), bar = $('.ship-bar');
  const log = $('.ship-log'), timeEl = $('.ship-time'), bestEl = $('.ship-best');
  const pop = $('.ship-pop'), popA = $('.ship-a'), popB = $('.ship-b'), popRow = $('.ship-pop-b');
  const end = $('.ship-end');
  const LIMIT = 20;
  const sfx = (name, extra) => document.dispatchEvent(new CustomEvent('voyage:sfx', { detail: Object.assign({ name }, extra || {}) }));

  let p = 0, state = 'idle', t0 = 0, left = LIMIT, raf = 0, popDone = false, stuckPresses = 0, lastPress = 0, dodgeAt = 0, swapT = 0;
  let best = 0;
  try { best = parseFloat(localStorage.getItem('voyage-ship-best')) || 0; } catch (e) { /* storage blocked */ }
  const showBest = () => { bestEl.textContent = best ? `Best ${best.toFixed(1)}s` : ''; };
  showBest();

  function say(t) { log.textContent = t; }
  function setP(v) {
    p = Math.max(0, Math.min(100, v));
    fill.style.transform = `scaleX(${p / 100})`;
    const shown = Math.floor(p);
    pct.textContent = shown + '%';
    bar.setAttribute('aria-valuenow', String(shown));
    game.style.setProperty('--p', p / 100);
  }
  function place(x, y) {
    btn.style.setProperty('--bx', x + 'px');
    btn.style.setProperty('--by', y + 'px');
  }
  function home() { btn.classList.remove('is-loose'); place(0, 0); }
  function dodge() {
    const b = board.getBoundingClientRect(), r = btn.getBoundingClientRect();
    const maxX = Math.max(0, (b.width - r.width) / 2 - 16), maxY = Math.max(0, (b.height - r.height) / 2 - 70);
    let x, y, n = 0;
    const cx = parseFloat(btn.style.getPropertyValue('--bx')) || 0, cy = parseFloat(btn.style.getPropertyValue('--by')) || 0;
    do { x = (Math.random() * 2 - 1) * maxX; y = (Math.random() * 2 - 1) * maxY; n++; } while (Math.hypot(x - cx, y - cy) < Math.min(maxX, 160) && n < 12);
    btn.classList.add('is-loose');
    place(Math.round(x), Math.round(y));
    sfx('ship-dodge');
  }

  function start() {
    state = 'play'; t0 = performance.now(); left = LIMIT; popDone = false; stuckPresses = 0;
    game.dataset.state = 'play';
    end.hidden = true; pop.hidden = true;
    btn.textContent = 'Deploy';
    setP(0); home();
    tick();
  }
  function tick() {
    raf = requestAnimationFrame(tick);
    const now = performance.now();
    left = Math.max(0, LIMIT - (now - t0) / 1000);
    timeEl.textContent = '0:' + String(Math.ceil(left)).padStart(2, '0');
    game.classList.toggle('is-late', left < 6);
    if (state === 'stuck' && now - lastPress > 3000) return win();
    if (left <= 0) lose();
  }

  function press() {
    if (state === 'idle' || state === 'over') { start(); }
    if (state === 'popup') return;
    lastPress = performance.now();
    if (state === 'stuck') {
      // every press runs the tests again, and it only gets worse
      stuckPresses++;
      const lines = ['Running the tests again…', '1 test failed: it_works()', 'Rolling back…', '2 tests failed now.', 'The build server is on fire.', 'Every press runs the tests again.', 'Have you tried turning it off and on again?'];
      say(lines[Math.min(stuckPresses - 1, lines.length - 1)]);
      setP(Math.max(90, p - 2.5));
      btn.classList.remove('is-shake'); void btn.offsetWidth; btn.classList.add('is-shake');
      sfx('ship-fail', { n: stuckPresses });
      return;
    }
    const step = p < 40 ? 6 : p < 70 ? 4.5 : 3.5;
    setP(p + step);
    sfx('ship-press', { p });
    if (p < 40) say(['Building…', 'Installing 1,204 packages…', 'Compiling…'][Math.floor(p / 14) % 3]);
    else if (p < 70) say('Why is the button moving? That is a feature.');
    else say('Almost there. Keep going.');
    if (p >= 40 && p < 99 && matchMedia('(hover: none)').matches) dodge();
    if (p >= 70 && !popDone) return popup();
    if (p >= 99) {
      setP(99);
      state = 'stuck';
      game.dataset.state = 'stuck';
      home();
      btn.textContent = 'Deploy (99%)';
      say('Running the final tests…');
      sfx('ship-stuck');
    }
  }

  function popup() {
    state = 'popup';
    popDone = true;
    pop.hidden = false;
    popRow.classList.remove('is-swapped');
    sfx('ship-pop');
    // the buttons trade places just as you reach for "Later"
    clearTimeout(swapT);
    swapT = setTimeout(() => { if (state === 'popup') { popRow.classList.add('is-swapped'); sfx('ship-swap'); } }, 900);
  }
  function closePop(restart) {
    pop.hidden = true;
    state = 'play';
    if (restart) { setP(42); say('Restarting… Welcome back to 42%.'); sfx('ship-fail', { n: 1 }); }
    else say('Good choice. Keep going.');
    btn.focus({ preventScroll: true });
  }

  function finish() { cancelAnimationFrame(raf); state = 'over'; game.dataset.state = 'over'; game.classList.remove('is-late'); home(); }
  function win() {
    const took = (performance.now() - t0) / 1000;
    finish();
    setP(100);
    let first = false;
    if (!best || took < best) { best = took; first = true; try { localStorage.setItem('voyage-ship-best', best.toFixed(2)); } catch (e) { /* storage blocked */ } }
    showBest();
    end.hidden = false;
    end.dataset.kind = 'win';
    $('.ship-end-k').textContent = `Deployed in ${took.toFixed(1)}s` + (first ? ', your best' : '');
    $('.ship-end-h').textContent = 'Deployed… to staging.';
    $('.ship-end-t').textContent = 'Production still runs last week\u2019s version.';
    sfx('ship-win');
    setTimeout(() => {
      if (state !== 'over') return;
      $('.ship-end-h').textContent = 'Just kidding. It\u2019s live.';
      $('.ship-end-t').textContent = 'The fix was to stop touching it. Most bugs work the same way.';
      sfx('ship-live');
    }, 1800);
  }
  function lose() {
    finish();
    end.hidden = false;
    end.dataset.kind = 'lose';
    $('.ship-end-k').textContent = p >= 99 ? 'So close. 99%.' : `Stuck at ${Math.floor(p)}%`;
    $('.ship-end-h').textContent = 'Deploy failed. It\u2019s Friday, 4:59 PM.';
    $('.ship-end-t').textContent = p >= 99 ? 'Hint: the tests only run when you press.' : 'Try again. It\u2019s a short game, and a long weekend.';
    sfx('ship-lose');
  }

  btn.addEventListener('click', press);
  // the buttons keep their words; only their places swap, right when you reach for "Later"
  popA.addEventListener('click', () => closePop(true));
  popB.addEventListener('click', () => closePop(false));
  $('.ship-again').addEventListener('click', () => { start(); btn.focus({ preventScroll: true }); });
  // on a mouse, the button slips away when you get close (but not every time)
  board.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || state !== 'play' || p < 40 || p >= 99) return;
    const r = btn.getBoundingClientRect();
    const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    const now = performance.now();
    if (d < Math.max(r.width, r.height) * 0.75 && now - dodgeAt > 650 && Math.random() < 0.6) { dodgeAt = now; dodge(); }
  });
  setP(0);
})();
