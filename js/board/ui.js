// Piezas de interfaz del tablero: iconos, botones y ventanas con formulario.
(function () {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PATHS = {
    multi: 'M4 7V4h3M10 4h4M17 4h3v3M20 10v4M20 17v3h-3M14 20h-4M7 20H4v-3M4 14v-4M9 9l7 3-3 1-1 3z',
    redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 00-6 6',
    shapes: 'M7 3l4 7H3zM17 3a4 4 0 110 8 4 4 0 010-8zM4 14h7v7H4zM17.500 13.500l4 4-4 4-4-4z',
    dice: 'M12 2.5l8.5 5v9l-8.5 5-8.5-5v-9zM12 7.5l4.5 8h-9zM12 2.5v5M3.5 7.5l4 8-4 1M20.5 7.5l-4 8 4 1M7.5 15.5L12 21.5l4.5-6', bag: 'M7 9a5 5 0 0110 0v11H7zM9 9V7a3 3 0 016 0v2M7 14h10M10 14v3h4v-3', shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
    tools: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18M10 13v2h4v-2',
    vision: 'M7 17a4 4 0 100-8 4 4 0 000 8zM17 17a4 4 0 100-8 4 4 0 000 8zM11 13c.500-.700 1.500-.700 2 0M3 13l2-7M21 13l-2-7',
    eye: 'M2 12s3.500-6 10-6 10 6 10 6-3.500 6-10 6S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z', eyeoff: 'M4 4l16 16M9.500 6.300A10 10 0 0112 6c6.500 0 10 6 10 6a17 17 0 01-3 3.600M6 8a16 16 0 00-4 4s3.500 6 10 6a10 10 0 003.500-.600',
    locked: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', unlocked: 'M6 11h12v9H6zM8 11V8a4 4 0 017.500-2', copy: 'M9 9h11v11H9zM5 15H4V4h11v1M14.500 12v5M12 14.500h5', more: 'M12 5v1M12 11.500v1M12 18v1',
    flip: 'M12 3v18M8 7l-5 10h5zM16 7l5 10h-5z', shrink: 'M5 5v14M20 12H9m4-5l-5 5 5 5', grow: 'M19 5v14M4 12h11m-4-5l5 5-5 5',
    rotate: 'M20 12a8 8 0 11-2.300-5.600M20 3v4h-4', resize: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7', link: 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1',
    layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', palette: 'M12 3a9 9 0 100 18c2 0 2-1.500 1.500-2.500S14 16 16 16h2a3 3 0 003-3c0-5.500-4-10-9-10zM7.500 11h.01M10 7.500h.01M15 7.500h.01',
    crop: 'M7 2v15h15M2 7h15v15', tree: 'M12 3l6 8h-3l4 6H5l4-6H6l6-8zM12 17v4', horse: 'M5 20l1-7-2-3 3-2 2-5 3 3c5 0 8 3 8 8v6h-3v-5l-4 1-4-1-1 5H5z', sword: 'M20 4v4L9 19l-4-4L16 4h4zM4 14l6 6M3 21l3-3', ring: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 17a5 5 0 100-10 5 5 0 000 10z', search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5',
    back: 'M15 5l-7 7 7 7', users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c.6-3.6 3.200-5.5 6.500-5.500s5.900 1.9 6.500 5.5M16 4.5a3.5 3.5 0 010 6.6M18 15c2 .7 3.200 2.4 3.600 5',
    move: 'M8 11V5.500a1.500 1.500 0 013 0V11m0-6.500a1.500 1.500 0 013 0V11m0-5a1.500 1.500 0 013 0v7c0 4.500-2.500 8-6.500 8-3 0-4.500-1.500-6.500-5l-1.500-3c-.8-1.600 1.300-2.700 2.400-1.300L8 14V11',
    play: 'M7 4.500v15l12-7.500z', light: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.500 10.900c.600.500 1 1.200 1 2.100h5c0-.900.400-1.600 1-2.100A6 6 0 0012 3z', ping: 'M12 21s7-6.200 7-11.500a7 7 0 10-14 0C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 100-5 2.500 2.500 0 000 5z', ruler: 'M4 20V5l15 15H4zM8 16v-3l3 3H8z',
    draw: 'M4 20l1-4L16.500 4.500a2.100 2.100 0 013 3L8 19l-4 1z', text: 'M5 6V4h14v2M12 4v16M9 20h6', fog: 'M7 18h10a4 4 0 00.500-8A6 6 0 006 8.500 4.800 4.800 0 007 18z',
    wall: 'M3 5h18v14H3zM3 12h18M9 5v7M15 12v7', door: 'M5 21V3h11v18M3 21h16M13 12h.01', window: 'M5 4h14v16H5zM12 4v16M5 12h14',
    zone: 'M2 20l7-12 4 7 3-4 6 9H2z', pad: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8z', loot: 'M3 10h18v10H3zM3 10l2-6h14l2 6M10 13h4',
    note: 'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5', lever: 'M5 21h14M12 21v-6M12 15L17 5M17 6.500a1.500 1.500 0 100-3 1.500 1.500 0 000 3z', erase: 'M4 15l9-10 7 6.500-8 8.500H8l-4-5zM9 20h11',
    undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 016 6', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 3', talk: 'M4 5h16v11H9l-5 4V5z', grid: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16',
    map: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', sync: 'M20 11a8 8 0 00-14-4L4 9M4 4v5h5M4 13a8 8 0 0014 4l2-2M20 20v-5h-5', plus: 'M12 5v14M5 12h14', gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM10.3 3h3.4l.5 2.6 1.6.9 2.5-.9 1.7 3-2 1.7v1.8l2 1.7-1.7 3-2.500-.9-1.600.9-.5 2.6h-3.4l-.5-2.600-1.600-.9-2.500.9-1.700-3 2-1.700v-1.800l-2-1.700 1.700-3 2.500.9 1.600-.9z', token: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 8v8M8 12h8'
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
  const tool = (action, name, title, { pressed, text, disabled, data = '' } = {}) => `<button type="button" class="tool${text ? ' tool--text' : ''}" data-do="${action}" ${data} title="${esc(title)}" aria-label="${esc(title)}"${pressed === undefined ? '' : ` aria-pressed="${!!pressed}"`}${disabled ? ' disabled' : ''}>${text ? esc(text) : icon(name)}</button>`;

  const field = (f) => {
    const id = `f_${f.name}`;
    const v = esc(f.value ?? '');
    if (f.type === 'checkbox') return `<label class="check"><input type="checkbox" name="${f.name}"${f.value ? ' checked' : ''}> ${esc(f.label)}</label>`;
    const input = f.type === 'select' ? `<select id="${id}" name="${f.name}">${f.options.map(([val, txt]) => `<option value="${esc(val)}"${String(val) === String(f.value) ? ' selected' : ''}>${esc(txt)}</option>`).join('')}</select>`
      : f.type === 'textarea' ? `<textarea id="${id}" name="${f.name}" rows="${f.rows || 4}" maxlength="${f.max || 2000}">${v}</textarea>`
        : `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${v}"${f.min !== undefined ? ` min="${f.min}"` : ''}${f.maxValue !== undefined ? ` max="${f.maxValue}"` : ''}${f.step ? ` step="${f.step}"` : ''}${f.required ? ' required' : ''}>`;
    return `<label class="field" for="${id}">${esc(f.label)}${input}</label>`;
  };

  /**
   * Ventana con formulario. Devuelve los valores al aceptar, `{ extra: id }` con un botón extra, o null.
   * check(values) puede devolver (o resolver a) un texto de error.
   */
  function form({ title, help, fields = [], ok = 'Guardar', extra = [], check }) {
    const modal = document.getElementById('modal');
    modal.innerHTML = `<form method="dialog" novalidate><h2>${esc(title)}</h2>${help ? `<p>${esc(help)}</p>` : ''}${fields.map(field).join('')}<p class="error" role="alert" hidden></p>
      <div class="btns">${ok ? `<button class="btn btn--main" value="ok">${esc(ok)}</button>` : ''}${extra.map(([id, text, danger]) => `<button type="button" class="btn${danger ? ' btn--danger' : ''}" data-extra="${id}">${esc(text)}</button>`).join('')}<button type="button" class="btn" data-extra="">Cerrar</button></div></form>`;
    modal.showModal();
    return new Promise((resolve) => {
      const formEl = modal.querySelector('form');
      const done = (value) => { modal.onclose = null; modal.close(); resolve(value); };
      modal.onclose = () => resolve(null);
      modal.querySelectorAll('[data-extra]').forEach((b) => { b.onclick = () => done(b.dataset.extra ? { extra: b.dataset.extra } : null); });
      formEl.onsubmit = async (e) => {
        e.preventDefault();
        const values = {};
        for (const f of fields) {
          const el = formEl.elements[f.name];
          values[f.name] = f.type === 'checkbox' ? el.checked : f.type === 'number' ? Number(el.value) : el.value.trim();
        }
        const error = check && await check(values);
        if (error) { const p = formEl.querySelector('.error'); p.textContent = error; p.hidden = false; return; }
        done(values);
      };
    });
  }

  let toastTimer;
  function toast(text) {
    const el = document.getElementById('toast');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 3200);
  }

  /** Menú de clic derecho: `items` = [[texto, acción, peligroso?]]. Se cierra al tocar afuera o con Escape. */
  let ctx = null;
  function closeMenu() { ctx?.remove(); ctx = null; }
  function menu(x, y, items) {
    closeMenu();
    ctx = document.createElement('div');
    ctx.className = 'ctx';
    ctx.setAttribute('role', 'menu');
    items.filter(Boolean).forEach(([label, run, danger]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = label;
      if (danger) b.className = 'ctx--danger';
      b.onclick = () => { closeMenu(); run(); };
      ctx.appendChild(b);
    });
    document.body.appendChild(ctx);
    ctx.style.left = Math.max(8, Math.min(x, window.innerWidth - ctx.offsetWidth - 8)) + 'px';
    ctx.style.top = Math.max(8, Math.min(y, window.innerHeight - ctx.offsetHeight - 8)) + 'px';
    ctx.querySelector('button')?.focus({ preventScroll: true });
  }
  document.addEventListener('pointerdown', (e) => { if (ctx && !ctx.contains(e.target)) closeMenu(); }, true);
  document.addEventListener('keydown', (e) => { if (ctx && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); } }, true);

  window.BoardUI = { esc, icon, tool, form, toast, menu };
})();
