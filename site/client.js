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
      const answers = () => all('input,select,textarea', form).filter((f) => !f.disabled && f.name && f.value.trim());
      const note = form.querySelector('[data-form-note]');
      const button = form.querySelector('[type="submit"]');
      const say = (text, bad) => { note.textContent = text; note.classList.toggle('text-brand-oxblood', !!bad); };

      // With a form address set, answers go to our server as JSON. Without one, the visitor's email app opens.
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (form.dataset.endpoint) {
          const data = Object.fromEntries(answers().map((f) => [f.name, f.value.trim()]));
          button.disabled = true;
          say('Sending…');
          try {
            const res = await fetch(form.dataset.endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({ form: form.dataset.name, page: location.pathname, ...data }),
            });
            if (!res.ok) throw new Error(String(res.status));
            form.reset();
            if (tabs) setRole(tabs.querySelector('[data-role]').dataset.role);
            say(form.dataset.thanks);
          } catch {
            say(`We could not send this. Your answers are still here: please try again, or email ${form.dataset.email}.`, true);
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

  const start = () => { menu(); tabs(); filters(); forms(); };
  start();
  parallax();
  window.refreshSite = start; // used by the editor preview
})();
