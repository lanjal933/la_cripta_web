// Menú de la ficha elegida: controles alrededor (tamaño, giro, enganche, capa, sacar) y barra encima
// (luz, color, texto y encuadre de la imagen).
(function () {
  const { esc, icon, form } = window.BoardUI;
  const R = window.BoardRender;
  const LAYERS = [['map', 'Mapa'], ['attach', 'Adjuntos'], ['status', 'Estados'], ['token', 'Fichas'], ['note', 'Notas']];
  const SWATCHES = ['#8b5cf6', '#d9534f', '#4fbf9f', '#58b8e8', '#ffd35c', '#ff9f43', '#ffffff', '#3b3550'];
  let api = null, root = null, open = null, built = '', gesture = null;

  const layerName = (t) => t.layer || (t.prop ? 'attach' : 'token');
  /** El jugador gira y decora lo suyo; tamaño, capa, enganche y borrado solo en lo que sumó. */
  // El menú solo aparece sobre fichas que podés manejar; el DM puede recortar lo que cada jugador toca
  const full = () => api.can('edit');
  const update = (fields) => api.send({ t: 'token.update', id: api.selectedToken().id, ...fields });

  function button(act, name, label, extra = '') {
    return `<button type="button" class="tm__btn" data-tm="${act}" title="${label}" aria-label="${label}" ${extra}>${icon(name)}</button>`;
  }

  const row = (act, name, label) => `<button type="button" class="tm__item" data-tm="${act}">${icon(name)}<span>${label}</span></button>`;
  const title = (text) => `<div class="tm__title"><b>${text}</b><button type="button" class="tm__x" data-tm="back" aria-label="Volver">✕</button></div>`;

  function popover(t) {
    const g = api.grid();
    if (open === 'more') {
      return `<div class="tm__pop tm__pop--list">${[
        t.prop && row('vision', 'vision', 'Visión y luz'),
        full(t) && !t.prop && row('color', 'palette', 'Color del aro'),
        full(t) && !t.prop && t.img && row('crop', 'crop', 'Encuadrar imagen'),
        full(t) && row('flip', 'flip', 'Voltear'),
        full(t) && !t.prop && row('image', 'map', 'Cambiar imagen'),
        full(t) && row('size', 'resize', 'Tamaño y giro'),
        full(t) && row('attach', 'link', t.parent ? 'Soltar' : 'Enganchar a otra')
      ].filter(Boolean).join('')}</div>`;
    }
    if (open === 'size') {
      const size = R.dims(g, t);
      return `<div class="tm__pop">${title('Tamaño y giro')}<div class="tm__row"><label>${t.prop ? 'Ancho' : 'Diámetro'} (px)<input type="number" data-tmf="w" min="10" max="6000" value="${Math.round(size.w)}"></label>
        ${t.prop ? `<label>Alto (px)<input type="number" data-tmf="h" min="10" max="6000" value="${Math.round(size.h)}"></label>` : ''}</div>
        <div class="tm__row">${[0.5, 1, 2, 3].map((n) => `<button type="button" class="btn" data-tm="cells" data-n="${n}">${n === 0.5 ? '½' : n} casilla${n > 1 ? 's' : ''}</button>`).join('')}</div>
        <label>Giro (grados)<input type="number" data-tmf="rot" value="${t.rot || 0}" step="15"></label></div>`;
    }
    if (open === 'layer') return `<div class="tm__pop tm__pop--list">${LAYERS.map(([id, name]) => `<button type="button" class="btn${layerName(t) === id ? ' btn--main' : ''}" data-tm="layer" data-id="${id}">${name}</button>`).join('')}</div>`;
    if (open === 'vision') {
      const l = t.light, soft = t.soft ?? api.softDefault();
      const sight = t.prop ? '' : !api.can('vision') ? `<p>Tu visión: <b>${t.vision || 0} pies</b>. La define el DM.</p>` : `<label>Alcance de visión (pies)<input type="number" data-tmf="vision" min="0" max="1000" step="5" value="${t.vision || 0}"></label>
        <label class="check"><input type="checkbox" data-tmf="soft"${soft ? ' checked' : ''}> Visión degradada en los bordes</label><p>Con 0 pies no revela nada de la niebla.</p>`;
      return `<div class="tm__pop">${title('Visión y luz')}${sight}<label class="check"><input type="checkbox" data-tmf="lon"${l ? ' checked' : ''}> Lleva una antorcha o luz</label>
        ${l ? `<label>Alcance de la luz (pies)<input type="number" data-tmf="lfeet" min="5" step="5" value="${l.feet}"></label><label>Color<input type="color" data-tmf="lcolor" value="${l.color}"></label><label class="check"><input type="checkbox" data-tmf="lsoft"${l.soft ? ' checked' : ''}> Luz degradada</label>` : ''}</div>`;
    }
    if (open === 'color') return `<div class="tm__pop">${title('Color del aro')}<div class="swatches">${SWATCHES.map((c) => `<button type="button" class="swatch" data-tm="ring" data-id="${c}" style="background:${c}" aria-pressed="${t.color === c}" aria-label="Color ${c}"></button>`).join('')}<input type="color" data-tmf="color" value="${t.color}" aria-label="Otro color"></div></div>`;
    if (open === 'text') {
      return `<div class="tm__pop">${title('Nombre y texto')}${full(t) ? `<label>Nombre<input type="text" data-tmf="name" maxlength="60" value="${esc(t.name)}"></label>` : ''}
        <label>Color del texto<input type="color" data-tmf="tcolor" value="${t.label?.color || '#ffffff'}"></label>
        <label>Tamaño del texto<input type="range" data-tmf="tsize" min="8" max="32" value="${t.label?.size || 10}"></label></div>`;
    }
    return '';
  }

  /** Alrededor solo lo que se arrastra (girar y agrandar); el resto va en una barra debajo. */
  function build(t) {
    const note = t.layer === 'note';
    const handles = [full(t) && button('rotate', 'rotate', 'Girar (arrastrá)', 'data-pos="-90"'),
      full(t) && button('size', 'shrink', 'Agrandar o achicar (arrastrá)', 'data-pos="180"'),
      full(t) && button('size', 'grow', 'Agrandar o achicar (arrastrá)', 'data-pos="0"')].filter(Boolean).join('');
    const bar = [api.dm() && button('hide', t.hidden ? 'eyeoff' : 'eye', t.hidden ? 'Mostrar a los jugadores' : 'Ocultar a los jugadores', `aria-pressed="${!!t.hidden}"`),
      api.dm() && button('lock', t.locked ? 'locked' : 'unlocked', t.locked ? 'Desbloquear' : 'Fijar en su lugar', `aria-pressed="${!!t.locked}"`),
      !t.prop && button('vision', 'vision', 'Visión y luz'),
      
      full(t) && button('layermenu', 'layers', 'Capa'),
      api.can('add') && button('copy', 'copy', 'Duplicar'),
      full(t) && (note ? button('notetext', 'text', 'Editar la nota') : !t.prop && button('text', 'text', 'Nombre y texto')),
      api.can('add') && button('remove', 'trash', 'Sacar del tablero'),
      full(t) && button('more', 'more', 'Más opciones')].filter(Boolean).join('');
    root.innerHTML = `${handles}<div class="tm__bar">${bar}</div>${popover(t)}`;
  }

  /** Acomoda el menú sobre la ficha; se llama en cada redibujo. */
  function place() {
    if (!root) return;
    const t = api.selectedToken();
    if (!t || !api.canControl(t) || !api.ready()) { root.hidden = true; open = null; built = ''; return; }
    root.hidden = false;
    const key = JSON.stringify([t.id, open, t.parent, t.layer, t.light, t.color, t.label, t.name, t.img, t.w, t.h, t.rot, t.hidden, t.locked, t.vision, t.soft]);
    if (key !== built && !gesture && !root.contains(document.activeElement?.matches('input:not([type=checkbox])') ? document.activeElement : null)) { built = key; build(t); }
    const { x, y, zoom } = api.screen(t);
    const size = R.dims(api.grid(), t);
    const radius = Math.max(t.prop ? Math.max(size.w, size.h) / 2 : size.w / 2, 10) * zoom;
    const reach = Math.min(Math.max(radius + 6, 34), Math.min(innerWidth, innerHeight) * 0.35);
    for (const el of root.querySelectorAll('[data-pos]')) {
      const a = (Number(el.dataset.pos) * Math.PI) / 180;
      el.style.left = `${x + Math.cos(a) * reach}px`;
      el.style.top = `${y + Math.sin(a) * reach}px`;
    }
    const bar = root.querySelector('.tm__bar');
    const half = bar.offsetWidth / 2;
    const under = y + reach + 40;
    const barY = under + bar.offsetHeight < innerHeight - 80 ? under : Math.max(64, y - reach - 70);
    const barX = Math.min(innerWidth - half - 8, Math.max(half + 8, x));
    bar.style.left = `${barX}px`;
    bar.style.top = `${barY}px`;
    const pop = root.querySelector('.tm__pop');
    if (pop) {
      const width = pop.offsetWidth, height = pop.offsetHeight;
      const right = barX + half + 8;
      pop.style.left = `${right + width < innerWidth - 60 ? right : Math.max(8, barX - half - 8 - width)}px`;
      pop.style.top = `${Math.min(innerHeight - height - 70, Math.max(60, barY - height / 2))}px`;
    }
  }

  /** Arrastrar los botones de girar y de tamaño. */
  function startGesture(e, act) {
    const t = api.selectedToken();
    const c = api.screen(t);
    const size = R.dims(api.grid(), t);
    gesture = { act, id: t.id, cx: c.x, cy: c.y, w: size.w, h: size.h, dist: Math.hypot(e.clientX - c.x, e.clientY - c.y) || 1, angle: Math.atan2(e.clientY - c.y, e.clientX - c.x), rot: t.rot || 0, moved: false };
    const move = (ev) => {
      const token = api.selectedToken();
      if (!token || token.id !== gesture.id) return;
      if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 4) gesture.moved = true;
      if (!gesture.moved) return;
      if (act === 'rotate') {
        let rot = gesture.rot + ((Math.atan2(ev.clientY - gesture.cy, ev.clientX - gesture.cx) - gesture.angle) * 180) / Math.PI;
        if (!ev.ctrlKey && !ev.metaKey) rot = Math.round(rot / 15) * 15;
        token.rot = ((Math.round(rot) % 360) + 360) % 360;
      } else {
        const k = Math.hypot(ev.clientX - gesture.cx, ev.clientY - gesture.cy) / gesture.dist;
        token.w = Math.round(Math.min(6000, Math.max(10, gesture.w * k)));
        if (token.prop) token.h = Math.round(Math.min(6000, Math.max(10, gesture.h * k)));
      }
      api.redraw();
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      const done = gesture, token = api.selectedToken();
      gesture = null;
      if (!token) return;
      if (!done.moved) { if (act === 'size') { open = open === 'size' ? null : 'size'; api.redraw(); } else update({ rot: ((token.rot || 0) + 45) % 360 }); return; }
      built = '';
      update(act === 'rotate' ? { rot: token.rot } : { w: token.w, ...(token.prop ? { h: token.h } : {}) });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
  }

  /** Elegir qué parte de la imagen se ve dentro de la ficha (para enfocar la cabeza). */
  function cropDialog(t) {
    const src = api.image(t.img);
    if (!src) return;
    const modal = document.getElementById('modal');
    const crop = { x: 0, y: 0, z: 1, ...t.crop };
    modal.innerHTML = `<h3>Encuadrar la imagen</h3><p>Arrastrá para mover y usá el zoom para acercar la cabeza.</p>
      <canvas class="crop" width="260" height="260"></canvas>
      <label class="field">Zoom<input type="range" min="1" max="6" step="0.05" value="${crop.z}"></label>
      <div class="modal__actions"><button type="button" class="btn" data-c="reset">Restablecer</button><button type="button" class="btn" data-c="cancel">Cancelar</button><button type="button" class="btn btn--main" data-c="save">Guardar</button></div>`;
    const cv = modal.querySelector('canvas'), c = cv.getContext('2d'), zoom = modal.querySelector('input');
    const iw = src.naturalWidth || 260, ih = src.naturalHeight || 260;
    const scale = () => Math.max(260 / iw, 260 / ih) * crop.z;
    const paint = () => {
      const k = scale();
      c.clearRect(0, 0, 260, 260);
      c.fillStyle = t.color; c.fillRect(0, 0, 260, 260);
      c.drawImage(src, 130 - (0.5 + crop.x) * iw * k, 130 - (0.5 + crop.y) * ih * k, iw * k, ih * k);
      c.fillStyle = 'rgba(10,8,18,.65)';
      c.beginPath(); c.rect(0, 0, 260, 260); c.arc(130, 130, 124, 0, Math.PI * 2, true); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(130, 130, 124, 0, Math.PI * 2); c.stroke();
    };
    zoom.oninput = () => { crop.z = Number(zoom.value); paint(); };
    let from = null;
    cv.onpointerdown = (e) => { from = [e.clientX, e.clientY, crop.x, crop.y]; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = (e) => {
      if (!from) return;
      const k = scale(), clamp = (v) => Math.max(-0.5, Math.min(0.5, v));
      crop.x = clamp(from[2] - (e.clientX - from[0]) / (iw * k));
      crop.y = clamp(from[3] - (e.clientY - from[1]) / (ih * k));
      paint();
    };
    cv.onpointerup = () => { from = null; };
    modal.onclick = (e) => {
      const act = e.target.dataset?.c;
      if (!act) return;
      if (act === 'reset') { Object.assign(crop, { x: 0, y: 0, z: 1 }); zoom.value = 1; paint(); return; }
      modal.onclick = null;
      modal.close();
      if (act === 'save') api.send({ t: 'token.update', id: t.id, crop });
    };
    paint();
    modal.showModal();
  }

  async function click(act, el) {
    const t = api.selectedToken();
    if (!t) return;
    const toggle = (name) => { open = open === name ? null : name; api.redraw(); };
    if (act === 'back') return toggle(open);
    if (act === 'more') return toggle('more');
    if (act === 'hide') return void update({ hidden: !t.hidden });
    if (act === 'lock') return void update({ locked: !t.locked });
    if (act === 'flip') return void update({ flip: !t.flip });
    if (act === 'copy') { open = null; const res = await api.send({ t: 'token.copy', id: t.id }); if (res?.token) api.select(res.token); return; }
    if (act === 'image') { open = null; return void api.chooseImage((ref) => api.send({ t: 'token.update', id: t.id, img: ref, crop: null })); }
    if (act === 'layermenu') toggle('layer');
    else if (['vision', 'color', 'text', 'size'].includes(act)) toggle(act);
    else if (act === 'layer') { open = null; update({ layer: el.dataset.id }); }
    else if (act === 'ring') update({ color: el.dataset.id });
    else if (act === 'cells') { const px = Math.round(api.grid().size * Number(el.dataset.n)); update({ w: px, ...(t.prop ? { h: px } : {}) }); }
    else if (act === 'remove') { api.send({ t: 'token.remove', id: t.id }); api.select(null); }
    else if (act === 'attach') {
      if (t.parent) update({ parent: '' });
      else api.pick('Tocá la ficha a la que querés engancharla (Esc cancela).', (other) => { if (other && other.id !== t.id) api.send({ t: 'token.update', id: t.id, parent: other.id }); });
    } else if (act === 'crop') cropDialog(t);
    else if (act === 'notetext') {
      const out = await form({ title: 'Nota', fields: [{ name: 'text', label: 'Texto', type: 'textarea', value: t.text || '' }], ok: 'Guardar' });
      if (out) api.send({ t: 'token.update', id: t.id, text: out.text });
    }
  }

  function change(name, el) {
    const t = api.selectedToken();
    if (!t) return;
    const light = { feet: 20, color: '#ffc773', soft: true, ...t.light };
    const label = { color: '#ffffff', size: 10, ...t.label };
    const fields = {
      w: () => ({ w: Number(el.value) }), h: () => ({ h: Number(el.value) }), rot: () => ({ rot: Number(el.value) }),
      lon: () => ({ light: el.checked ? light : null }), lfeet: () => ({ light: { ...light, feet: Number(el.value) } }),
      lcolor: () => ({ light: { ...light, color: el.value } }), lsoft: () => ({ light: { ...light, soft: el.checked } }),
      vision: () => ({ vision: Number(el.value) }), soft: () => ({ soft: el.checked }),
      color: () => ({ color: el.value }), name: () => ({ name: el.value }),
      tcolor: () => ({ label: { ...label, color: el.value } }), tsize: () => ({ label: { ...label, size: Number(el.value) } })
    };
    el.blur();
    update(fields[name]());
  }

  function init(context) {
    api = context;
    root = document.getElementById('tokenmenu');
    root.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.tm__btn[data-tm]'), act = el?.dataset.tm;
      if ((act === 'rotate' || act === 'size') && e.button === 0) { e.preventDefault(); startGesture(e, act); }
    });
    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-tm]');
      const drags = el && el.classList.contains('tm__btn') && (el.dataset.tm === 'rotate' || el.dataset.tm === 'size');
      if (el && !drags) click(el.dataset.tm, el);
      // Con teclado no hay arrastre: estos dos abren el panel de tamaño y giro
      else if (el && e.detail === 0) { open = 'size'; api.redraw(); }
    });
    root.addEventListener('change', (e) => { if (e.target.dataset.tmf) change(e.target.dataset.tmf, e.target); });
  }

  window.BoardMenu = { init, place, close: () => { open = null; built = ''; } };
})();
