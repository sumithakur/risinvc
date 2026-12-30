// Behaviour for the public pages: menu, tabs, filters, forms and a light parallax.
(function () {
  const all = (sel, root = document) => [...root.querySelectorAll(sel)];

  function menu() {
    const button = document.querySelector('[data-menu]');
    const panel = document.getElementById('mobile-menu');
    if (!button || !panel) return;
    const set = (open) => {
      panel.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      button.querySelector('[data-open]').hidden = open;
      button.querySelector('[data-close]').hidden = !open;
      document.documentElement.style.overflow = open ? 'hidden' : '';
    };
    button.addEventListener('click', () => set(panel.hidden));
    panel.addEventListener('click', (e) => e.target.closest('a') && set(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !panel.hidden) { set(false); button.focus(); }
    });
    window.matchMedia('(min-width: 1024px)').addEventListener('change', () => set(false));
  }

  function tabs() {
    all('[role="tablist"]').forEach((list) => {
      const buttons = all('[role="tab"]', list);
      const pick = (b, focus) => {
        buttons.forEach((x) => {
          const on = x === b;
          x.setAttribute('aria-selected', String(on));
          x.tabIndex = on ? 0 : -1;
          document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
        });
        if (focus) b.focus();
      };
      buttons.forEach((b, i) => {
        b.addEventListener('click', () => pick(b));
        b.addEventListener('keydown', (e) => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (step) pick(buttons[(i + step + buttons.length) % buttons.length], true);
        });
      });
    });
  }

  function filters() {
    all('[data-filters]').forEach((bar) => {
      const list = bar.parentElement.querySelector('[data-filterable]');
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-filter]');
        if (!b) return;
        all('[data-filter]', bar).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        all('[data-sector]', list).forEach((x) => { x.hidden = !!b.dataset.filter && x.dataset.sector !== b.dataset.filter; });
      });
    });
  }

  function forms() {
    all('[data-form]').forEach((form) => {
      const tabs = form.querySelector('[data-role-tabs]');
      const setRole = (role) => {
        all('[data-role]', tabs).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === role)));
        tabs.querySelector('input[name="role"]').value = role;
        all('[data-roles]', form).forEach((row) => {
          const show = row.dataset.roles.split('|').includes(role);
          row.hidden = !show;
          all('input,select,textarea', row).forEach((f) => { f.disabled = !show; });
        });
      };
      if (tabs) {
        tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-role]'); if (b) setRole(b.dataset.role); });
        setRole(tabs.querySelector('[data-role]').dataset.role);
      }
      const reason = new URLSearchParams(location.search).get('reason');
      const select = form.querySelector('select[name="reason"]');
      if (reason && select) {
        const match = [...select.options].find((o) => o.value.toLowerCase().includes(reason.toLowerCase()));
        if (match) { select.value = match.value; }
      }
      const answers = () => all('input,select,textarea', form).filter((f) => !f.disabled && f.name && f.value.trim() && (f.type !== 'checkbox' || f.checked));
      const opened = Date.now();
      const note = form.querySelector('[data-form-note]');
      const button = form.querySelector('[type="submit"]');
      const say = (text, bad) => { note.textContent = text; note.classList.toggle('text-brand-oxblood', !!bad); };

      // With a form address set, answers go to our server as JSON. Without one, the visitor's email app opens.
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (form.dataset.endpoint) {
          let told = '';
          const data = Object.fromEntries(answers().map((f) => [f.name, f.value.trim()]));
          button.disabled = true;
          say('Sending…');
          try {
            const res = await fetch(form.dataset.endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({ form: form.dataset.name, page: location.pathname, ...data, ...('inbox' in form.dataset ? { elapsed: Date.now() - opened } : {}) }),
            });
            if (!res.ok) {
              // Our own form says what is wrong, for example that the article is too short.
              if ('inbox' in form.dataset) told = (await res.json().catch(() => ({}))).error || (res.status === 429 ? 'Too many tries in a short time. Please wait a minute and try again.' : '');
              throw new Error(String(res.status));
            }
            form.reset();
            if (tabs) setRole(tabs.querySelector('[data-role]').dataset.role);
            say(form.dataset.thanks);
          } catch {
            say(told || `We could not send this. Your answers are still here: please try again, or email ${form.dataset.email}.`, true);
          }
          button.disabled = false;
          return;
        }
        const lines = answers().map((f) => {
          const label = f.id && form.querySelector(`label[for="${f.id}"]`);
          return `${label ? label.firstChild.textContent.trim() : 'Type'}: ${f.value.trim()}`;
        });
        const role = tabs ? ` (${tabs.querySelector('input[name="role"]').value})` : '';
        const subject = `Website: ${form.dataset.subject}${role}`;
        location.href = `mailto:${form.dataset.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n\n'))}`;
      });
    });
  }

  function parallax() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.innerWidth < 1024) return;
    const items = all('[data-parallax]');
    if (!items.length) return;
    let waiting = false;
    const draw = () => {
      waiting = false;
      items.forEach((el) => {
        const box = el.parentElement.getBoundingClientRect();
        if (box.bottom < 0 || box.top > window.innerHeight) return;
        const shift = Math.max(-1, Math.min(1, box.top / window.innerHeight)) * -24;
        el.style.transform = `translate3d(0, ${Math.round(shift)}px, 0) scale(1.08)`;
      });
    };
    window.addEventListener('scroll', () => { if (!waiting) { waiting = true; requestAnimationFrame(draw); } }, { passive: true });
    draw();
  }

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const editing = !!window.frameElement;
  const svg = (d) => `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const PAUSE = svg('M9 5v14M15 5v14'), PLAY = svg('M8 5l11 7-11 7z');
  const round = (label, picture) => Object.assign(document.createElement('button'), { type: 'button', className: 'round', innerHTML: `<span class="sr-only">${label}</span>${picture}` });
  /** A button that stops and restarts something that moves by itself. */
  const pauser = (what, set) => {
    const b = round(`Pause ${what}`, PAUSE);
    let stopped = false;
    b.addEventListener('click', () => { stopped = !stopped; b.innerHTML = `<span class="sr-only">${stopped ? 'Play' : 'Pause'} ${what}</span>${stopped ? PLAY : PAUSE}`; set(stopped); });
    return b;
  };
  let timers = [];
  const every = (ms, run) => timers.push(setInterval(run, ms));

  function carousels() {
    all('[data-carousel]').forEach((box) => {
      const track = box.querySelector('.track');
      const bar = document.createElement('div');
      bar.className = 'rail-bar';
      bar.innerHTML = '<div class="rail-line" aria-hidden="true"><span></span></div>';
      const fill = bar.querySelector('span');
      const back = round('Previous', svg('M19 12H5M11 6l-6 6 6 6')), next = round('Next', svg('M5 12h14M13 6l6 6-6 6'));
      const room = () => track.scrollWidth - track.clientWidth;
      const go = (n) => {
        const card = [...track.children].find((x) => !x.hidden);
        if (card) track.scrollBy({ left: n * (card.offsetWidth + parseFloat(getComputedStyle(track).columnGap || 0)), behavior: calm.matches ? 'instant' : 'smooth' });
      };
      const show = () => {
        const max = room();
        bar.hidden = max < 4;
        back.disabled = track.scrollLeft < 4; next.disabled = track.scrollLeft > max - 4;
        fill.style.transform = `scaleX(${Math.min(1, (track.scrollLeft + track.clientWidth) / track.scrollWidth)})`;
      };
      back.addEventListener('click', () => go(-1)); next.addEventListener('click', () => go(1));
      if (box.hasAttribute('data-auto') && !calm.matches) {
        let stopped = false, busy = false;
        ['pointerenter', 'focusin', 'touchstart'].forEach((e) => box.addEventListener(e, () => { busy = true; }, { passive: true }));
        ['pointerleave', 'focusout'].forEach((e) => box.addEventListener(e, () => { busy = false; }));
        every(5000, () => {
          const r = box.getBoundingClientRect();
          if (stopped || busy || document.hidden || r.bottom < 0 || r.top > window.innerHeight) return;
          if (track.scrollLeft > room() - 4) track.scrollTo({ left: 0, behavior: 'smooth' }); else go(1);
        });
        bar.append(pauser('the carousel', (v) => { stopped = v; }));
      }
      bar.append(back, next);
      box.append(bar);
      track.addEventListener('scroll', show, { passive: true });
      new ResizeObserver(show).observe(track);
      // Filter buttons hide cards, so start again from the first one.
      new MutationObserver(() => { track.scrollLeft = 0; show(); }).observe(track, { subtree: true, attributeFilter: ['hidden'] });
      show();
    });
  }

  function strips() {
    if (calm.matches) return;
    all('[data-strip]').forEach((box) => {
      const list = box.querySelector('ul');
      const first = [...list.children];
      if (!first.length) return;
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      const width = list.scrollWidth + gap;
      const copies = Math.ceil(2600 / width);
      for (let i = 0; i < copies; i++) first.forEach((x) => {
        const c = x.cloneNode(true);
        c.setAttribute('aria-hidden', 'true');
        all('a', c).forEach((a) => { a.tabIndex = -1; });
        all('img', c).forEach((m) => { m.loading = 'eager'; });
        list.append(c);
      });
      box.style.setProperty('--loop', `${width}px`);
      box.style.setProperty('--time', `${Math.round(width / 45)}s`);
      box.classList.add('moving');
      const bar = document.createElement('div');
      bar.className = 'rail-bar';
      bar.append(pauser('the moving logos', (v) => box.classList.toggle('stopped', v)));
      box.append(bar);
    });
  }

  function slides() {
    if (calm.matches) return;
    all('[data-slides]').forEach((box) => {
      const extra = all('.slide', box);
      if (!extra.length) return;
      let at = 0, stopped = false;
      every(6000, () => {
        if (stopped || document.hidden) return;
        const next = extra[at]; // after the last one, the first picture shows again
        if (next && !(next.complete && next.naturalWidth)) return;
        at = (at + 1) % (extra.length + 1);
        extra.forEach((x, i) => x.classList.toggle('on', i === at - 1));
      });
      const b = pauser('the pictures', (v) => { stopped = v; });
      b.classList.add('over-photo');
      b.style.cssText = 'position:absolute;right:16px;bottom:16px;z-index:20';
      box.append(b);
    });
  }

  // ------------------------------------------------ things that move once

  const main = () => document.getElementById('main');
  const pace = () => ({ slow: 1.6, fast: 0.6 }[main()?.dataset.speed] || 1);
  const FROM = { fade: 'none', rise: 'translateY(30px)', side: 'translateX(-40px)', zoom: 'scale(0.94)' };

  /** The parts of a section that appear one after another: its heading, then each card. */
  function parts(section) {
    const out = [];
    all('.shell', section).forEach((shell) => {
      [...shell.children].forEach((c) => {
        const list = [c, ...c.children, ...all(':scope > * > dl, :scope > * > ul', c)].find((x) => x.matches('.grid,ul,ol,dl') && !x.matches('.track,[role="tabpanel"]') && x.children.length > 1);
        if (!list || c.matches('[role="tabpanel"],[data-strip],[data-tabs]')) { if (!c.hidden) out.push(c); return; }
        if (list !== c) [...c.children].filter((x) => x !== list && !x.contains(list)).forEach((x) => out.push(x));
        out.push(...list.children);
      });
    });
    return out;
  }

  function show(el, kind, wait) {
    el.classList.remove('wait');
    el.animate([{ opacity: 0, transform: FROM[kind] || 'none' }, { opacity: 1, transform: 'none' }], { duration: 750 * pace(), delay: wait * pace(), easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'backwards' });
  }

  function count(el) {
    const text = el.textContent;
    const m = text.match(/^(\D*)(\d[\d,]*)(\D*)$/);
    if (!m) return; // years, ranges and words such as 24/7 stay as they are
    const goal = Number(m[2].replace(/,/g, ''));
    if (goal < 2 || (/^(19|20)\d\d$/.test(m[2]) && !m[1] && !m[3])) return;
    const comma = m[2].includes(','), time = 1500 * pace(), began = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - began) / time);
      const v = Math.round(goal * (1 - (1 - p) ** 4));
      el.textContent = p < 1 ? m[1] + (comma ? v.toLocaleString('en-US') : v) + m[3] : text;
      if (p < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  let watcher;
  /** everything: also animate what is already on screen, for the editor's Play button. */
  function motion(everything) {
    const root = main();
    if (!root || calm.matches || !('IntersectionObserver' in window) || !root.animate) return;
    watcher?.disconnect();
    all('.wait').forEach((x) => x.classList.remove('wait'));
    const kinds = new Map();
    const numbers = new Set('counting' in root.dataset ? all('[data-count]', root) : []);
    watcher = new IntersectionObserver((seen) => {
      let n = 0;
      seen.filter((e) => e.isIntersecting).forEach(({ target }) => {
        watcher.unobserve(target);
        if (kinds.has(target)) show(target, kinds.get(target), Math.min(n++, 6) * 90);
        if (numbers.has(target)) count(target);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    const base = root.dataset.scroll;
    [...root.children].forEach((section) => {
      const kind = section.dataset.motion || base;
      if (!(kind in FROM) || section.querySelector('.enter')) return; // the page opening has its own movement
      parts(section).forEach((el) => {
        const r = el.getBoundingClientRect();
        // What the visitor can see or has passed stays put, so nothing flashes.
        if (!everything && r.top < window.innerHeight) return;
        if (everything && (r.top > window.innerHeight * 0.93 || r.bottom < 0)) return;
        kinds.set(el, kind);
        el.classList.add('wait');
      });
    });
    new Set([...kinds.keys(), ...numbers]).forEach((x) => watcher.observe(x));
  }

  /** Waits for the page, but never keeps a visitor longer than two and a half seconds. */
  function loader(done) {
    const root = document.documentElement;
    const el = document.querySelector('[data-loader]');
    if (!el || !root.classList.contains('loading')) return done();
    const thin = el.classList.contains('line');
    if (thin) done(); // the line at the top does not cover the page
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    const ready = document.readyState === 'complete' ? Promise.resolve() : new Promise((r) => window.addEventListener('load', r, { once: true }));
    Promise.all([pause(950), Promise.race([ready, pause(2500)])]).then(() => {
      el.classList.add('leaving');
      if (!thin) done();
      setTimeout(() => { root.classList.remove('loading'); el.classList.remove('leaving'); }, 460);
    });
  }

  function stickyShadow() {
    const head = document.querySelector('[data-header]');
    if (!head) return;
    const set = () => head.classList.toggle('shadow-md', window.scrollY > 8);
    window.addEventListener('scroll', set, { passive: true });
    set();
  }

  const start = () => { timers.forEach(clearInterval); timers = []; menu(); tabs(); filters(); forms(); carousels(); strips(); slides(); };
  start();
  parallax();
  stickyShadow();
  if (!editing) loader(() => motion(false));
  // Used by the editor preview.
  window.refreshSite = start;
  window.playMotion = (withLoader) => {
    const root = document.documentElement;
    root.classList.remove('js', 'loading');
    void root.offsetWidth;
    root.classList.add('js');
    if (withLoader && !calm.matches) { root.classList.add('loading'); loader(() => motion(true)); } else motion(true);
  };
})();
