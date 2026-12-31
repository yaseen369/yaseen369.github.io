/* ==========================================================
   Shared by every look: tooltips on terms and tags, the skill
   read-out, "go to a project" buttons, the theme switch,
   a small toast and the keyboard shortcuts.
   Each look can take over going to a project by listening
   for the "portfolio:go" event and calling preventDefault().
   ========================================================== */
(function () {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const smooth = reduceMotion ? 'auto' : 'smooth';
  window.PF = window.PF || {};

  /* ---------- go to a project or a section ---------- */
  function goTo(id) {
    const ev = new CustomEvent('portfolio:go', { detail: id, cancelable: true });
    if (!document.dispatchEvent(ev)) return;          // the look handled it
    if (id === 'top') { scrollTo({ top: 0, behavior: smooth }); return; }
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: smooth, block: 'start' });
  }
  PF.goTo = goTo;
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-go]');
    if (btn) { e.preventDefault(); goTo(btn.dataset.go); }
  });

  /* ---------- toast ---------- */
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  document.body.appendChild(toast);
  let toastTimer;
  PF.say = function (text) {
    toast.textContent = text;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-on'), 2200);
  };

  /* ---------- preview bar ---------- */
  const pv = $('.pv-bar');
  if (pv) $('.pv-close', pv).addEventListener('click', () => pv.classList.add('is-hidden'));

  /* ---------- theme switch (only in looks that have one) ---------- */
  const themeBtn = $('.theme-toggle');
  if (themeBtn) {
    const label = () => {
      const dark = document.documentElement.dataset.theme === 'dark';
      themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      themeBtn.setAttribute('aria-pressed', String(dark));
    };
    label();
    themeBtn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem(themeBtn.dataset.key || 'theme', next); } catch (e) { /* private mode */ }
      label();
    });
  }

  /* ---------- tooltips for tech tags and terms ---------- */
  const tip = $('#tip');
  let tipFor = null;
  let tipShownAt = 0;
  function showTip(el) {
    if (!tip) return;
    tipFor = el;
    tipShownAt = performance.now();
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    el.setAttribute('aria-describedby', 'tip');
    const r = el.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    let x = r.left + r.width / 2 - t.width / 2;
    x = clamp(x, 10, innerWidth - t.width - 10);
    let y = r.top - t.height - 10;
    const below = y < 10;
    if (below) y = r.bottom + 10;
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
    tip.classList.toggle('is-below', below);
    requestAnimationFrame(() => tip.classList.add('is-on'));
  }
  function hideTip() {
    if (!tipFor) return;
    tipFor.removeAttribute('aria-describedby');
    tipFor = null;
    tip.classList.remove('is-on');
    tip.hidden = true;
  }
  PF.hideTip = hideTip;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target.closest('[data-tip]');
    if (el && el !== tipFor) showTip(el);
  });
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest('[data-tip]');
    if (el && el === tipFor && !el.contains(e.relatedTarget)) hideTip();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest('[data-tip]');
    if (el && el.matches(':focus-visible')) showTip(el);
  });
  document.addEventListener('focusout', (e) => { if (e.target === tipFor) hideTip(); });
  // On touch, a tap shows the tip and a second tap hides it.
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-tip]');
    if (!el) { if (tipFor && !e.target.closest('#tip')) hideTip(); return; }
    if (matchMedia('(hover: none)').matches) {
      if (el !== tipFor) showTip(el);
      else if (performance.now() - tipShownAt > 350) hideTip();
    }
  });
  addEventListener('scroll', () => { if (tipFor && !tipFor.matches(':focus-visible')) hideTip(); }, { passive: true, capture: true });

  /* ---------- skills: point at one to see where it was used ---------- */
  const NAMES = {
    recrify: 'Recrify', arhkaka: 'Arhkaka', hiringtracker: 'Hiring Tracker', cleancut: 'CleanCut', perf: 'the Performance Tester',
    itcenter: 'my IT Center training', top: 'this website',
  };
  const readout = $('.skill-used');
  if (readout) {
    const defaultText = readout.textContent;
    let pinned = null;
    const describe = (btn) => {
      document.dispatchEvent(new CustomEvent('portfolio:skill', { detail: btn.dataset.used ? btn.dataset.used.split(' ') : [] }));
      if (!btn.dataset.used) { readout.innerHTML = `I used <b>${btn.textContent}</b> ${btn.dataset.note || 'in my studies'}.`; return; }
      const ids = btn.dataset.used.split(' ');
      const links = ids.map((id) => `<button type="button" class="go" data-go="${id}">${NAMES[id]}</button>`);
      const list = links.length > 1 ? links.slice(0, -1).join(', ') + ' and ' + links[links.length - 1] : links[0];
      readout.innerHTML = `<b>${btn.textContent}</b> is in ${list}.`;
    };
    const reset = () => {
      document.dispatchEvent(new CustomEvent('portfolio:skill', { detail: [] }));
      readout.textContent = defaultText;
    };
    $$('.skill').forEach((btn) => {
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') describe(btn); });
      btn.addEventListener('focus', () => describe(btn));
      btn.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') return; if (pinned) describe(pinned); else reset(); });
      btn.addEventListener('click', () => {
        if (pinned) pinned.setAttribute('aria-pressed', 'false');
        pinned = pinned === btn ? null : btn;
        if (pinned) { pinned.setAttribute('aria-pressed', 'true'); describe(pinned); } else reset();
      });
    });
  }

  /* ---------- keyboard shortcuts ---------- */
  const panel = $('.shortcuts');
  function togglePanel(force) {
    if (!panel) return;
    const open = force ?? panel.hidden;
    panel.hidden = !open;
  }
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.target.closest('input, textarea, select, [contenteditable], .shell-input')) return;
    if (document.documentElement.classList.contains('modal-open')) return;
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') { togglePanel(false); hideTip(); return; }
    if (e.key === '?') { togglePanel(); return; }
    const go = { w: 'work', e: 'experience', g: 'game' }[k];
    if (go) { goTo(go); togglePanel(false); return; }
    if (k === 't') { goTo('top'); togglePanel(false); return; }
    if (k === 'd' && themeBtn) {
      themeBtn.click();
      PF.say(document.documentElement.dataset.theme === 'dark' ? 'Dark mode on' : 'Light mode on');
      togglePanel(false);
      return;
    }
    if (k === 'c') {
      const email = 'yassin.freelance.eng@gmail.com';
      navigator.clipboard.writeText(email).then(() => PF.say('Email copied: ' + email), () => PF.say(email));
      togglePanel(false);
    }
  });
})();
