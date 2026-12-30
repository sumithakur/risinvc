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
        // Tabs with an address of their own can be linked to, such as /build-with-us#application.
        if (b.dataset.hash && !editing && started) history.replaceState(null, '', `#${b.dataset.hash}`);
      };
      let started = false;
      const linked = () => buttons.find((x) => x.dataset.hash && `#${x.dataset.hash}` === location.hash);
      if (linked()) pick(linked());
      started = true;
      if (buttons.some((x) => x.dataset.hash)) window.addEventListener('hashchange', () => { if (linked()) pick(linked()); });
      buttons.forEach((b) => all(`[data-open-tab="${b.id}"]`).forEach((x) => x.addEventListener('click', () => {
        if (editing) return; // there, a click edits the button
        pick(b, true);
        list.scrollIntoView({ block: 'start', behavior: calm.matches ? 'instant' : 'smooth' });
      })));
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
      const answers = () => all('input,select,textarea', form).filter((f) => !f.disabled && f.name && f.value.trim() && (!['checkbox', 'radio'].includes(f.type) || f.checked));
      const words = (el) => (el?.firstChild?.textContent || '').trim();
      /** The question an answer belongs to, in the words the visitor saw. */
      const question = (f) => words((f.id && form.querySelector(`label[for="${f.id}"]`)) || f.closest('fieldset')?.querySelector('legend')) || 'Type';
      /** A form with a PDF question is sent the way browsers send files; the others as JSON. */
      const packed = (data) => {
        const body = new FormData();
        Object.entries({ form: form.dataset.name, page: location.pathname, ...data }).forEach(([k, v]) => body.append(k, v));
        answers().filter((f) => f.type === 'file').forEach((f) => [...f.files].forEach((x) => body.append(f.name, x)));
        return body;
      };
      const opened = Date.now();
      const note = form.querySelector('[data-form-note]');
      const button = form.querySelector('[type="submit"]');
      const say = (text, bad) => { note.textContent = text; note.classList.toggle('text-brand-oxblood', !!bad); };

      // With a form address set, answers go to our server as JSON. Without one, the visitor's email app opens.
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        // The browser checks single questions; a group of boxes needs at least one tick.
        const empty = all('[data-need]', form).find((g) => !g.hidden && !g.querySelector(':checked'));
        if (empty) { say(`Please choose at least one: ${words(empty.querySelector('legend'))}`, true); empty.querySelector('input').focus(); return; }
        const files = answers().filter((f) => f.type === 'file').flatMap((f) => [...f.files].map((x) => [question(f), x]));
        if (files.some(([, x]) => !/\.pdf$/i.test(x.name))) { say('Please attach PDF files only.', true); return; }
        if (files.reduce((n, [, x]) => n + x.size, 0) > 4e6) { say('Your file is larger than 4 MB. Please attach a smaller one, or add a link to it instead.', true); return; }
        if (form.dataset.endpoint) {
          let told = '';
          const data = {};
          answers().filter((f) => f.type !== 'file').forEach((f) => { data[f.name] = data[f.name] ? `${data[f.name]}, ${f.value.trim()}` : f.value.trim(); });
          const own = 'own' in form.dataset;
          button.disabled = true;
          say('Sending…');
          try {
            const res = await fetch(form.dataset.endpoint, form.enctype === 'multipart/form-data' ? { method: 'POST', headers: { Accept: 'application/json' }, body: packed(data) } : {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({ form: form.dataset.name, page: location.pathname, ...data, ...('inbox' in form.dataset ? { elapsed: Date.now() - opened } : {}) }),
            });
            if (!res.ok) {
              // Our own form says what is wrong, for example that the article is too short.
              if ('inbox' in form.dataset) told = (await res.json().catch(() => ({}))).error || (res.status === 429 ? 'Too many tries in a short time. Please wait a minute and try again.' : '');
              throw new Error(String(res.status));
            }
            if (own) {
              const done = Object.assign(document.createElement('div'), { className: 'sm:col-span-2 flex flex-col gap-gutter-sm py-gutter-lg', tabIndex: -1 });
              done.append(Object.assign(document.createElement('p'), { className: 'font-headline text-headline-sm text-light-on-surface', textContent: form.dataset.thanks }));
              form.replaceChildren(done);
              done.focus({ preventScroll: true });
              form.scrollIntoView({ block: 'center', behavior: calm.matches ? 'instant' : 'smooth' });
              return;
            }
            form.reset();
            if (tabs) setRole(tabs.querySelector('[data-role]').dataset.role);
            say(form.dataset.thanks);
          } catch {
            say(told || ('own' in form.dataset ? 'We could not send this. Your answers are still here: please try again in a few minutes.' : '') || `We could not send this. Your answers are still here: please try again, or email ${form.dataset.email}.`, true);
          }
          button.disabled = false;
          return;
        }
        if ('own' in form.dataset) { say('This form is not connected yet, so nothing was sent.', true); return; }
        const lines = answers().filter((f) => f.type !== 'file').map((f) => `${question(f)}: ${f.value.trim()}`);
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
      bar.className = 'rail-bar pill';
      const back = round('Previous', svg('M15 6l-6 6 6 6')), next = round('Next', svg('M9 6l6 6-6 6'));
      const room = () => track.scrollWidth - track.clientWidth;
      const go = (n) => {
        const card = [...track.children].find((x) => !x.hidden);
        if (card) track.scrollBy({ left: n * (card.offsetWidth + parseFloat(getComputedStyle(track).columnGap || 0)), behavior: calm.matches ? 'instant' : 'smooth' });
      };
      const show = () => {
        const max = room();
        bar.hidden = max < 4;
        back.disabled = track.scrollLeft < 4; next.disabled = track.scrollLeft > max - 4;
      };
      back.addEventListener('click', () => go(-1)); next.addEventListener('click', () => go(1));
      if (box.hasAttribute('data-auto') && !calm.matches) {
        let busy = false;
        ['pointerenter', 'focusin', 'touchstart'].forEach((e) => box.addEventListener(e, () => { busy = true; }, { passive: true }));
        ['pointerleave', 'focusout'].forEach((e) => box.addEventListener(e, () => { busy = false; }));
        every(5000, () => {
          const r = box.getBoundingClientRect();
          if (busy || document.hidden || r.bottom < 0 || r.top > window.innerHeight) return;
          if (track.scrollLeft > room() - 4) track.scrollTo({ left: 0, behavior: 'smooth' }); else go(1);
        });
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

  /** Rows that glide past slowly and never end. They rest under the mouse, and can be dragged. */
  // In the editor the rows stand still until Play is pressed there, and stay in place while something is changed.
  let places = [];
  function loops() {
    if (calm.matches) return;
    const were = places.map((x) => x.at());
    places = [];
    all('[data-loops]').forEach((group, nth) => {
      const runs = [];
      let held = false, stopped = editing;
      const apply = () => runs.forEach((r) => (held || stopped ? r.move.pause() : r.move.play()));
      const hold = (v) => { held = v; apply(); };
      const build = (box) => {
        const run = box.querySelector('.run');
        const first = [...run.children].filter((x) => !x.hidden && !x.dataset.copy);
        if (!first.length) return;
        [...run.children].filter((x) => x.dataset.copy).forEach((x) => x.remove());
        box.classList.add('on');
        const gap = parseFloat(getComputedStyle(run).columnGap) || 0;
        const width = first.reduce((n, x) => n + x.getBoundingClientRect().width + gap, 0);
        const copies = Math.ceil(Math.max(box.clientWidth, 400) / width);
        for (let i = 0; i < copies; i++) first.forEach((x) => {
          const c = x.cloneNode(true);
          c.dataset.copy = '1';
          c.setAttribute('aria-hidden', 'true');
          [c, ...all('a,button', c)].forEach((a) => { if (a.matches('a,button')) a.tabIndex = -1; });
          all('img', c).forEach((m) => { m.loading = 'eager'; });
          run.append(c);
        });
        const back = box.hasAttribute('data-back'), speed = Number(box.dataset.loop) || 30;
        const ends = [{ transform: 'translateX(0)' }, { transform: `translateX(${-width}px)` }];
        const time = (width / speed) * 1000;
        const move = run.animate(back ? ends.reverse() : ends, { duration: time, iterations: Infinity });
        const shift = (px) => { const at = (move.currentTime || 0) + ((back ? -px : px) / speed) * 1000; move.currentTime = ((at % time) + time) % time; };
        const old = runs.find((r) => r.box === box);
        if (old) { old.move.cancel(); Object.assign(old, { move, shift, first }); } else runs.push({ box, move, shift, first });
        apply();
      };
      const rows = all('[data-loop]', group);
      rows.forEach(build);
      if (!runs.length) return;
      if (editing) {
        (were[nth] || []).forEach((t, i) => { if (runs[i]) runs[i].move.currentTime = t; });
        places[nth] = { at: () => runs.map((x) => x.move.currentTime), go: () => { stopped = false; apply(); } };
      }
      const area = group.closest('[data-hold]') || group;
      area.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hold(true); });
      area.addEventListener('pointerleave', () => hold(false));
      area.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) hold(true); });
      area.addEventListener('focusout', () => hold(false));

      rows.forEach((box) => {
        const find = () => runs.find((r) => r.box === box);
        let from = null, dragged = false;
        box.addEventListener('dragstart', (e) => e.preventDefault());
        box.addEventListener('pointerdown', (e) => { if (e.button === 0) { from = e.clientX; dragged = false; } });
        box.addEventListener('pointermove', (e) => {
          if (from === null) return;
          if (!dragged && Math.abs(e.clientX - from) < 6) return;
          if (!dragged) { dragged = true; box.setPointerCapture(e.pointerId); hold(true); }
          find().shift(from - e.clientX); from = e.clientX;
        });
        ['pointerup', 'pointercancel'].forEach((n) => box.addEventListener(n, (e) => { if (dragged && e.pointerType !== 'mouse') hold(false); from = null; }));
        box.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, true);
        // A card reached with the keyboard may have moved out of view, so bring it back.
        box.addEventListener('focusin', (e) => {
          const card = [...box.querySelector('.run').children].find((x) => x.contains(e.target));
          if (!card || !e.target.matches(':focus-visible')) return;
          box.scrollLeft = 0;
          find().shift(card.getBoundingClientRect().left - box.getBoundingClientRect().left - box.clientWidth * 0.08);
        });
        // Filter buttons hide cards, so the loop is made again without them.
        new MutationObserver((l) => { if (l.some((m) => !m.target.dataset.copy)) build(box); }).observe(box, { subtree: true, attributeFilter: ['hidden'] });
      });
    });
  }

  /** Cards with a second side. The side that faces away cannot be reached by keyboard or screen reader. */
  const turned = new Set(); // kept for the editor, which redraws the page after each change
  function turn(card, on) {
    card.classList.toggle('turned', on);
    const [front, back] = all('.side', card);
    front.inert = on; back.inert = !on;
    turned[on ? 'add' : 'delete'](card.dataset.flip);
  }
  const flips = () => all('[data-flip]').forEach((c) => turn(c, editing && turned.has(c.dataset.flip)));
  document.addEventListener('click', (e) => {
    const card = e.target.closest('[data-flip]'), button = e.target.closest('[data-turn]');
    if (!card || (!button && (editing || e.target.closest('a,button') || String(getSelection())))) return;
    const on = !card.classList.contains('turned');
    if (on) all('.turned').forEach((x) => turn(x, false)); // one open card at a time
    turn(card, on);
    if (button) all('[data-turn]', card)[on ? 1 : 0].focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (e) => {
    const card = e.key === 'Escape' && e.target.closest?.('.turned');
    if (card) { turn(card, false); card.querySelector('[data-turn]').focus({ preventScroll: true }); }
  });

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
        const list = [c, ...c.children, ...all(':scope > * > dl, :scope > * > ul', c)].find((x) => x.matches('.grid,ul,ol,dl') && !x.matches('.track,.run,[role="tabpanel"]') && x.children.length > 1);
        if (!list || c.matches('[role="tabpanel"],[data-loops],[data-tabs]')) { if (!c.hidden) out.push(c); return; }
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

  const start = () => { timers.forEach(clearInterval); timers = []; menu(); tabs(); filters(); forms(); flips(); carousels(); loops(); slides(); };
  start();
  parallax();
  stickyShadow();
  if (!editing) loader(() => motion(false));
  // Used by the editor preview.
  window.refreshSite = start;
  window.playMotion = (withLoader) => {
    places.forEach((x) => x.go());
    const root = document.documentElement;
    root.classList.remove('js', 'loading');
    void root.offsetWidth;
    root.classList.add('js');
    if (withLoader && !calm.matches) { root.classList.add('loading'); loader(() => motion(true)); } else motion(true);
  };
})();
