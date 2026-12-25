// Extras del tablero: caja de herramientas con favoritos, mobiliario, puntero propio, ajustes,
// vista de jugador y flechas para mover en el celular.
(function () {
  const { esc, form, toast } = window.BoardUI;
  const $ = (id) => document.getElementById(id);
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  // ─────────────── Mobiliario y formas (trazos sobre una caja de 24×24) ───────────────
  const DECOS = {
    silla: ['Silla', 'M7 3v18M7 13h10v8M7 7h7'], mesa: ['Mesa', 'M3 9h18M5 9v10M19 9v10M3 9l2-3h14l2 3'], cama: ['Cama', 'M3 6v14M3 16h18v4M3 12h18v4M7 9h4v3H7z'],
    barril: ['Barril', 'M7 3h10c3 6 3 12 0 18H7C4 15 4 9 7 3zM5 9h14M5 15h14'], fogata: ['Fogata', 'M12 3c5 5 4 11 0 12-4-1-5-7 0-12zM4 17l16 4M20 17L4 21'], estatua: ['Estatua', 'M12 3a3 3 0 100 6 3 3 0 000-6zM8 17l1-7h6l1 7zM6 21h12v-4H6z'],
    altar: ['Altar', 'M3 8h18v3H3zM6 11v10M18 11v10M4 21h16M12 3v3'], libro: ['Libro', 'M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14'], vela: ['Vela', 'M9 11h6v10H9zM12 3c2 2 2 4 0 5-2-1-2-3 0-5zM7 21h10'],
    trampilla: ['Trampilla', 'M4 4h16v16H4zM4 4l16 16M9 4v16'], fuente: ['Fuente', 'M12 4v9M8 7c0-3 4-3 4 0 0-3 4-3 4 0M3 13h18c-1 5-5 7-9 7s-8-2-9-7z'], planta: ['Planta', 'M8 14h8l-1 7H9zM12 14V8M12 10C8 10 6 8 6 5c4 0 6 2 6 5zM12 8c0-3 2-5 6-5 0 3-2 5-6 5z']
  };
  const TIPS = { punto: 'Punto', flecha: 'Flecha', mano: 'Mano', estrella: 'Estrella', rombo: 'Rombo' };
  const SHAPES = { line: 'Punto a punto', rect: 'Rectángulo', circle: 'Círculo', diamond: 'Rombo', triangle: 'Triángulo', hex: 'Hexágono', star: 'Estrella' };

  /** Puntos de una forma entre dos esquinas (rect, rombo, triángulo) o desde el centro (círculo, hexágono, estrella). */
  function shapePoints(shape, a, b) {
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (shape === 'rect') return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    if (shape === 'diamond') return [[cx, y0], [x1, cy], [cx, y1], [x0, cy]];
    if (shape === 'triangle') return [[cx, y0], [x1, y1], [x0, y1]];
    const r = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = shape === 'hex' ? 6 : shape === 'star' ? 10 : 24;
    return Array.from({ length: n }, (_, i) => {
      const k = shape === 'star' && i % 2 ? r * 0.45 : r, t = (i / n) * Math.PI * 2 - Math.PI / 2;
      return [a[0] + Math.cos(t) * k, a[1] + Math.sin(t) * k];
    });
  }

  // ─────────────── Puntero propio ───────────────
  const pointer = () => ({ color: '', tip: 'punto', ...read('boardPointer', {}) });
  function pointerDialog() {
    const p = pointer();
    form({ title: 'Tu puntero', help: 'Así te ve el resto de la mesa cuando señalás.', fields: [
      { name: 'tip', label: 'Forma', type: 'select', value: p.tip, options: Object.entries(TIPS) },
      { name: 'color', label: 'Color', type: 'color', value: p.color || '#c084fc' }] })
      .then((v) => { if (v) { save('boardPointer', { tip: v.tip, color: v.color }); toast('Puntero guardado.'); } });
  }

  // ─────────────── Ajustes de vista y rendimiento ───────────────
  const DEFAULTS = { quality: 'alta', motion: true, dpad: 'auto', roofDoors: true };
  const prefs = () => ({ ...DEFAULTS, ...read('boardPrefs', {}) });
  function settings(done) {
    const p = prefs();
    form({ title: 'Ajustes de este dispositivo', help: 'No cambian nada para los demás.', fields: [
      { name: 'quality', label: 'Calidad del dibujo', type: 'select', value: p.quality, options: [['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja (equipos lentos)']] },
      { name: 'motion', label: 'Animaciones (clima, auras, marcos)', type: 'checkbox', value: p.motion },
      { name: 'roofDoors', label: 'Puertas y ventanas sobre los techos', type: 'checkbox', value: p.roofDoors },
      { name: 'dpad', label: 'Flechas para mover', type: 'select', value: p.dpad, options: [['auto', 'Solo en pantallas táctiles'], ['si', 'Siempre'], ['no', 'Nunca']] }], extra: [['view', 'Elegir qué se ve'], ['pointer', 'Mi puntero']] })
      .then((v) => {
        if (!v) return;
        if (v.extra === 'view') return window.BoardView.menu();
        if (v.extra === 'pointer') return pointerDialog();
        save('boardPrefs', { quality: v.quality, motion: v.motion, dpad: v.dpad, roofDoors: v.roofDoors });
        done();
      });
  }

  // ─────────────── Caja de herramientas ───────────────
  const favorites = () => read('boardFavs', ['loot', 'note']);
  function toggleFavorite(id) {
    const list = favorites();
    save('boardFavs', list.includes(id) ? list.filter((x) => x !== id) : [...list, id].slice(0, 8));
  }

  /** groups: [[título, [{ id, name, help, icon, run }]]]. La estrella fija la herramienta en la barra de arriba. */
  function toolbox(groups, changed) {
    const modal = $('modal');
    const favs = favorites();
    const all = groups.flatMap(([, list]) => list);
    const card = (t) => `<li><button type="button" data-run="${t.id}"><b>${esc(t.name)}</b><span>${esc(t.help)}</span></button><button type="button" class="star" data-fav="${t.id}" aria-pressed="${favs.includes(t.id)}" title="Fijar en la barra" aria-label="Fijar ${esc(t.name)} en la barra"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg></button></li>`;
    modal.innerHTML = `<form method="dialog" class="tbx"><h2>Caja de herramientas</h2><p>Con la estrella dejás a mano tus favoritas.</p>
      ${groups.map(([title, list]) => `<h3>${esc(title)}</h3><ul class="toolbox toolbox--grid">${list.map(card).join('')}</ul>`).join('')}
      <div class="btns"><button class="btn btn--main">Cerrar</button></div></form>`;
    modal.onclose = null;
    if (!modal.open) modal.showModal();
    modal.querySelectorAll('[data-run]').forEach((b) => b.addEventListener('click', () => { modal.close(); all.find((t) => t.id === b.dataset.run).run(); }));
    modal.querySelectorAll('[data-fav]').forEach((b) => b.addEventListener('click', () => { toggleFavorite(b.dataset.fav); changed(); b.setAttribute('aria-pressed', favorites().includes(b.dataset.fav)); }));
  }

  // ─────────────── Flechas ───────────────
  function dpad(show, move) {
    let box = $('dpad');
    if (!box) {
      box = document.createElement('div'); box.id = 'dpad';
      box.innerHTML = [['up', 0, -1, 'M6 15l6-6 6 6'], ['left', -1, 0, 'M15 6l-6 6 6 6'], ['right', 1, 0, 'M9 6l6 6-6 6'], ['down', 0, 1, 'M6 9l6 6 6-6']]
        .map(([k, x, y, d]) => `<button type="button" class="dpad__${k}" data-x="${x}" data-y="${y}" aria-label="Mover ${{ up: 'arriba', down: 'abajo', left: 'a la izquierda', right: 'a la derecha' }[k]}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></button>`).join('');
      document.body.append(box);
      box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) box.move(Number(b.dataset.x), Number(b.dataset.y)); });
    }
    box.move = move;
    const p = prefs().dpad;
    box.hidden = !show || p === 'no' || (p === 'auto' && !window.matchMedia('(pointer: coarse)').matches);
  }

  window.BoardExtras = { DECOS, SHAPES, shapePoints, pointer, pointerDialog, prefs, settings, favorites, toolbox, dpad };
})();
