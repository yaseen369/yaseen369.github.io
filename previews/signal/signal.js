/* ==========================================================
   Look 2: Signal
   A terminal you can type into, letters that decode, a network
   that follows the pointer, spec sheets for each project, and
   a website that builds itself.
   ========================================================== */
(function () {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const sleep = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));

  /* ---------- top bar ---------- */
  const top = $('.top');
  const navLinks = $$('.top-nav a');
  const navSecs = navLinks.map((a) => document.getElementById(a.hash.slice(1)));
  function onScroll() {
    top.classList.toggle('is-scrolled', scrollY > 20);
    let cur = null;
    navSecs.forEach((s) => { if (s && s.getBoundingClientRect().top < innerHeight * 0.4) cur = s; });
    navLinks.forEach((a, i) => a.classList.toggle('is-on', navSecs[i] === cur));
  }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- pointer coordinates in the corner ---------- */
  const cx = $('.cx'), cy = $('.cy');
  if (finePointer) addEventListener('pointermove', (e) => {
    cx.textContent = String(Math.round(e.clientX)).padStart(4, '0');
    cy.textContent = String(Math.round(e.clientY + scrollY)).padStart(4, '0');
  }, { passive: true });

  /* ---------- Cairo clock ---------- */
  const clock = $('.clock');
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' });
  const tickClock = () => { clock.textContent = fmt.format(new Date()); };
  tickClock();
  setInterval(tickClock, 15000);

  /* ---------- letters that decode ---------- */
  const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<>/{}[]#$%&*+=';
  function scramble(el) {
    if (reduceMotion || el._busy) return;
    const final = el.dataset.text || (el.dataset.text = el.textContent);
    el._busy = true;
    if (!el.getAttribute('aria-label') && el.matches('h2, h3')) el.setAttribute('aria-label', final);
    const start = performance.now();
    const dur = 450 + final.length * 22;
    (function frame(now) {
      const p = clamp((now - start) / dur, 0, 1);
      const fixed = Math.floor(p * final.length);
      let out = final.slice(0, fixed);
      for (let i = fixed; i < final.length; i++) out += final[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      el.textContent = out;
      if (p < 1) requestAnimationFrame(frame);
      else { el.textContent = final; el._busy = false; }
    })(start);
  }
  const scr = $$('.scramble');
  const scrIO = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { scramble(e.target); scrIO.unobserve(e.target); }
  }), { threshold: 0.6 });
  scr.forEach((el) => {
    el.dataset.text = el.textContent;
    if (el.hasAttribute('data-auto')) setTimeout(() => scramble(el), 150);
    else scrIO.observe(el);
    if (finePointer) el.addEventListener('pointerenter', () => scramble(el));
  });

  /* ---------- hero: a network that reaches for the pointer ---------- */
  const net = $('.net');
  const hero = $('.hero');
  if (net) {
    const ctx = net.getContext('2d');
    let W = 0, H = 0, dpr = 1, nodes = [], visible = true, raf = 0, px = -999, py = -999;
    function size() {
      const r = net.getBoundingClientRect();
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      net.width = W * dpr; net.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(clamp((W * H) / 15000, 30, 110));
      nodes = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25, r: Math.random() * 1.4 + 0.6 }));
      draw();
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      const LINK = 120;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
          if (d < LINK) { ctx.strokeStyle = `rgba(140, 175, 255, ${(1 - d / LINK) * 0.22})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        }
        const dp = Math.hypot(a.x - px, a.y - py);
        if (dp < 190) { ctx.strokeStyle = `rgba(198, 244, 50, ${(1 - dp / 190) * 0.55})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(px, py); ctx.stroke(); }
        ctx.fillStyle = dp < 190 ? 'rgba(198, 244, 50, .9)' : 'rgba(160, 190, 255, .55)';
        ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
      }
    }
    function step() {
      raf = 0;
      if (!visible || document.hidden) return;
      for (const n of nodes) {
        n.x += n.vx; n.y += n.vy;
        if (n.x < 0 || n.x > W) n.vx *= -1;
        if (n.y < 0 || n.y > H) n.vy *= -1;
      }
      draw();
      raf = requestAnimationFrame(step);
    }
    const kick = () => { if (!raf && !reduceMotion) raf = requestAnimationFrame(step); };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }).observe(hero);
    document.addEventListener('visibilitychange', kick);
    new ResizeObserver(size).observe(net);
    hero.addEventListener('pointermove', (e) => { const r = net.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; if (reduceMotion) draw(); });
    hero.addEventListener('pointerleave', () => { px = py = -999; });
    kick();
  }

  /* ---------- the terminal ---------- */
  const out = $('.shell-out');
  const form = $('.shell-form');
  const input = $('.shell-input');
  const PROJECTS = $$('.sheet').map((s) => ({ id: s.id, name: s.querySelector('h3').dataset.text || s.querySelector('h3').textContent, slug: s.querySelector('.path b').textContent, short: s.querySelector('.kicker').textContent.trim() }));
  const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function print(html, cls) {
    const p = document.createElement('p');
    if (cls) p.className = cls;
    p.innerHTML = html;
    out.appendChild(p);
    out.scrollTop = out.scrollHeight;
  }
  const go = (id) => `<button type="button" data-go="${id}">${id === 'contact' ? 'jump to contact' : id === 'game' ? 'jump to the game' : 'open'}</button>`;
  const COMMANDS = {
    help: () => print('Commands:\n  <span class="t-hi">whoami</span>     who I am\n  <span class="t-hi">projects</span>   what I built\n  <span class="t-hi">open</span> name  jump to a project, e.g. open recrify\n  <span class="t-hi">skills</span>     what I work with\n  <span class="t-hi">hire</span>       work with me\n  <span class="t-hi">cv</span>         download my CV\n  <span class="t-hi">game</span>       play a 15-second game\n  <span class="t-hi">time</span>       my local time\n  <span class="t-hi">clear</span>      clear the screen'),
    whoami: () => print('<span class="t-ok">Yaseen Abdelrhman</span>, software engineer in Cairo, Egypt.\nB.Sc. Software Engineering, Near East University, 2026.\nI build websites, web apps and AI features. Arabic, English, Turkish.'),
    projects: () => print(PROJECTS.map((p) => `<span class="t-hi">${esc(p.slug)}/</span>  ${esc(p.name)} <button type="button" data-go="${p.id}">open</button>`).join('\n')),
    skills: () => print($$('.skill-group').map((g) => `<span class="t-hi">${esc(g.querySelector('dt').textContent)}</span>  ${$$('.skill', g).map((b) => esc(b.textContent)).join(', ')}`).join('\n')),
    hire: () => print('<span class="t-ok">Available</span> for website projects and full-time roles.\nEmail: <a href="mailto:yassin.freelance.eng@gmail.com">yassin.freelance.eng@gmail.com</a>\nWhatsApp: <a href="https://wa.me/905488665458" target="_blank" rel="noopener noreferrer">+90 548 866 5458</a>\n' + go('contact')),
    cv: () => { print('Downloading <span class="t-hi">Yaseen_Abdelrhman_CV.pdf</span> ...'); const a = $('.top .btn-sm'); a.click(); },
    game: () => { print('Loading bugs.exe ... ' + go('game')); PF.goTo('game'); },
    time: () => print(`It's <span class="t-ok">${fmt.format(new Date())}</span> in Cairo.`),
    date: () => COMMANDS.time(),
    clear: () => { out.innerHTML = ''; },
    ls: () => COMMANDS.projects(),
    contact: () => COMMANDS.hire(),
    sudo: () => print('Permission granted. You can hire me without sudo. ' + go('contact')),
  };
  const history = [];
  let hIndex = 0;
  function run(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    history.push(cmd);
    hIndex = history.length;
    print(esc(cmd), 't-cmd');
    const [name, ...rest] = cmd.toLowerCase().split(/\s+/);
    if (name === 'open' || name === 'cd') {
      const q = rest.join(' ').replace(/\/$/, '');
      const p = PROJECTS.find((x) => x.slug === q || x.id === q || x.name.toLowerCase().startsWith(q));
      if (p && q) { print(`Opening ${esc(p.name)} ...`, 't-dim'); PF.goTo(p.id); }
      else print(`No project called "${esc(q)}". Try <span class="t-hi">projects</span>.`);
      return;
    }
    if (COMMANDS[name]) COMMANDS[name](rest);
    else print(`command not found: ${esc(name)}. Type <span class="t-hi">help</span>.`);
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); run(input.value); input.value = ''; });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' && history.length) { e.preventDefault(); hIndex = Math.max(0, hIndex - 1); input.value = history[hIndex]; }
    else if (e.key === 'ArrowDown' && history.length) { e.preventDefault(); hIndex = Math.min(history.length, hIndex + 1); input.value = history[hIndex] || ''; }
  });
  $$('.shell-chips button').forEach((b) => b.addEventListener('click', () => run(b.dataset.cmd)));
  // The terminal greets you by typing.
  (async function greet() {
    const lines = [['Hi, I\'m Yaseen. This terminal works.', ''], ['Type a command or tap one below. Try <span class="t-hi">hire</span>.', 't-dim']];
    for (const [l, c] of lines) { await sleep(350); print(l, c); }
  })();

  /* ---------- work: reveal, and the file tree follows you ---------- */
  const reveal = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); reveal.unobserve(e.target); }
  }), { threshold: 0.08 });
  $$('.reveal').forEach((el) => reduceMotion ? el.classList.add('is-in') : reveal.observe(el));
  const sheets = $$('.sheet');
  const treeLinks = $$('.tree a');
  function markSheet() {
    let cur = null;
    sheets.forEach((s) => { if (s.getBoundingClientRect().top < innerHeight * 0.45) cur = s; });
    sheets.forEach((s) => s.classList.toggle('is-on', s === cur));
    treeLinks.forEach((a) => a.classList.toggle('is-on', cur && a.dataset.id === cur.id));
  }
  addEventListener('scroll', markSheet, { passive: true });
  markSheet();

  /* ---------- numbers count up ---------- */
  $$('.count').forEach((el) => {
    const to = +el.dataset.to;
    if (reduceMotion) return;
    el.textContent = '0';
    new IntersectionObserver(([e], o) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      const t0 = performance.now();
      (function f(now) { const p = clamp((now - t0) / 1200, 0, 1); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0);
    }, { threshold: 0.6 }).observe(el);
  });

  /* ---------- build a site ---------- */
  const SITES = {
    cafe: { en: { name: 'Nile Beans', url: 'nilebeans.com', links: ['Menu', 'Visit', 'Order'], h: 'Coffee roasted here in Cairo', p: 'Fresh beans every morning, a quiet corner to work, and pastries until they run out.', cta: 'See the menu', cards: [['Espresso bar', 'Single origin, roasted weekly'], ['Breakfast', 'Every day from 8'], ['Order ahead', 'Pick up without the queue']], foot: 'Open 8 to 11 · Zamalek' },
      ar: { name: 'حبوب النيل', url: 'nilebeans.com', links: ['المنيو', 'الفرع', 'اطلب'], h: 'قهوة محمّصة هنا في القاهرة', p: 'بُن طازج كل صباح، ركن هادئ للشغل، ومخبوزات لحد ما تخلص.', cta: 'شوف المنيو', cards: [['بار الإسبريسو', 'محمّص كل أسبوع'], ['الفطار', 'كل يوم من ٨'], ['اطلب مسبقاً', 'استلم بدون طابور']], foot: 'مفتوح من ٨ إلى ١١ · الزمالك' }, art: '☕' },
    clinic: { en: { name: 'Shifa Clinic', url: 'shifaclinic.com', links: ['Doctors', 'Services', 'Book'], h: 'Book a visit in two taps', p: 'See every doctor\'s free times, book online, and get a reminder the day before.', cta: 'Book a visit', cards: [['Dentistry', 'Checkups and cleaning'], ['Eye care', 'Tests and glasses'], ['Children', 'Gentle, patient care']], foot: 'Open Saturday to Thursday' },
      ar: { name: 'عيادة شفاء', url: 'shifaclinic.com', links: ['الأطباء', 'الخدمات', 'احجز'], h: 'احجز موعدك بضغطتين', p: 'شوف مواعيد كل طبيب، احجز أونلاين، ويوصلك تذكير قبلها بيوم.', cta: 'احجز موعد', cards: [['الأسنان', 'كشف وتنظيف'], ['العيون', 'فحص ونظارات'], ['الأطفال', 'رعاية بهدوء وصبر']], foot: 'مفتوح من السبت إلى الخميس' }, art: '🩺' },
    store: { en: { name: 'Sahel Store', url: 'sahelstore.com', links: ['Shop', 'Gifts', 'Cart (0)'], h: 'Handmade bags, delivered', p: 'Leather and cotton bags made by local makers, with cash on delivery across Egypt.', cta: 'Shop now', cards: [['New in', 'This week\'s pieces'], ['Best sellers', 'What people love'], ['Gift cards', 'Let them choose']], foot: 'Free returns within 14 days' },
      ar: { name: 'متجر الساحل', url: 'sahelstore.com', links: ['تسوّق', 'هدايا', 'السلة (٠)'], h: 'شنط يدوية، توصيل لباب البيت', p: 'شنط جلد وقطن من صنّاع محليين، والدفع عند الاستلام في كل مصر.', cta: 'تسوّق الآن', cards: [['وصل حديثاً', 'قطع هذا الأسبوع'], ['الأكثر مبيعاً', 'اللي الناس بتحبه'], ['بطاقات هدايا', 'خليهم يختاروا']], foot: 'إرجاع مجاني خلال ١٤ يوم' }, art: '👜' },
    studio: { en: { name: 'Lens Studio', url: 'lensstudio.com', links: ['Work', 'Prices', 'Contact'], h: 'Photos that tell your story', p: 'Weddings, portraits and product shoots, with the full gallery online in a week.', cta: 'See the work', cards: [['Weddings', 'The whole day'], ['Portraits', 'Studio or outside'], ['Products', 'For your online shop']], foot: 'Based in Cairo, travels anywhere' },
      ar: { name: 'استوديو عدسة', url: 'lensstudio.com', links: ['الأعمال', 'الأسعار', 'تواصل'], h: 'صور تحكي قصتك', p: 'أفراح وبورتريه وتصوير منتجات، والمعرض كامل أونلاين خلال أسبوع.', cta: 'شوف الأعمال', cards: [['الأفراح', 'اليوم كله'], ['بورتريه', 'في الاستوديو أو برّه'], ['المنتجات', 'لمتجرك الأونلاين']], foot: 'من القاهرة، ونسافر لأي مكان' }, art: '📷' },
  };
  const choice = { biz: 'cafe', style: 'calm', lang: 'en' };
  const mini = $('.mini');
  const page = $('.mini-page');
  const url = $('.mini-url');
  const log = $('.spin-log');
  const goBtn = $('.spin-go');
  const after = $('.spin-after');
  let building = false, built = false;
  $$('.opts').forEach((group) => $$('.opt', group).forEach((b) => b.addEventListener('click', () => {
    $$('.opt', group).forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
    choice[group.dataset.opt] = b.dataset.v;
    // Style and language change the site you already built, live.
    if (built && !building && group.dataset.opt !== 'biz') render(true);
    else if (built && !building) build();
  })));
  function html(s, art) {
    return `<div class="mb m-nav"><span class="m-logo">${s.name}</span><span class="m-links">${s.links.map((l) => `<span>${l}</span>`).join('')}</span></div>
      <div class="mb m-hero"><div><h4>${s.h}</h4><p>${s.p}</p><span class="m-btn">${s.cta}</span></div><div class="m-art" aria-hidden="true">${art}</div></div>
      <div class="mb m-cards">${s.cards.map(([b, t]) => `<div class="m-card"><b>${b}</b><span>${t}</span></div>`).join('')}</div>
      <div class="mb m-foot"><span>${s.foot}</span><span>© 2027</span></div>`;
  }
  function render(instant) {
    const site = SITES[choice.biz];
    const s = site[choice.lang];
    mini.dataset.style = choice.style;
    mini.setAttribute('dir', choice.lang === 'ar' ? 'rtl' : 'ltr');
    url.textContent = s.url;
    page.innerHTML = html(s, site.art);
    const blocks = $$('.mb', page);
    if (instant) blocks.forEach((b) => b.classList.add('is-in'));
    return blocks;
  }
  async function build() {
    if (building) return;
    building = true;
    goBtn.disabled = true;
    goBtn.textContent = 'Building...';
    after.hidden = true;
    log.innerHTML = '';
    const line = (t, ok) => { log.innerHTML += (ok ? '<span class="ok">✓</span> ' : '') + t + '\n'; };
    line(`$ new-site --type ${choice.biz} --style ${choice.style} --lang ${choice.lang}`);
    const blocks = render(false);
    const steps = ['header and menu', 'main section and button', 'three sections', 'footer'];
    for (let i = 0; i < blocks.length; i++) {
      await sleep(420);
      blocks[i].classList.add('is-in');
      line(steps[i], true);
    }
    await sleep(300);
    line(choice.lang === 'ar' ? 'Arabic, right to left' : 'English', true);
    await sleep(250);
    line('fits phones and laptops', true);
    await sleep(250);
    line(`ready: ${SITES[choice.biz][choice.lang].url} (a sample)`, true);
    after.hidden = false;
    goBtn.disabled = false;
    goBtn.textContent = 'Build it again';
    building = false;
    built = true;
  }
  goBtn.addEventListener('click', build);
  // Build once by itself when the section first comes into view.
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); build(); } }, { threshold: 0.35 }).observe($('.spin-stage'));

  /* ---------- pipeline fills as you scroll ---------- */
  const pipe = $('.pipe');
  const stages = $$('.stage');
  function fill() {
    const r = pipe.getBoundingClientRect();
    const p = clamp((innerHeight * 0.75 - r.top) / (r.height + innerHeight * 0.25), 0, 1);
    pipe.style.setProperty('--p', p);
    stages.forEach((s, k) => {
      const done = p >= (k + 1) / 3 - 0.02;
      const run = !done && p > k / 3;
      s.classList.toggle('is-done', done);
      s.classList.toggle('is-run', run);
      $('.badge-text', s).textContent = done ? 'Passed' : run ? 'Running' : 'Waiting';
    });
  }
  addEventListener('scroll', fill, { passive: true });
  addEventListener('resize', fill);
  fill();

  /* ---------- stack: the file lights the projects that use a skill ---------- */
  const codeLines = $$('.code-line[data-id]');
  document.addEventListener('portfolio:skill', (e) => {
    const ids = e.detail;
    codeLines.forEach((l) => {
      l.classList.toggle('is-hot', ids.includes(l.dataset.id));
      l.classList.toggle('is-dim', ids.length > 0 && !ids.includes(l.dataset.id));
    });
  });
})();
