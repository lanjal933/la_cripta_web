// Mesa de juego dentro del tablero: dados (mismas tiradas que la Mesa), mochila de campaña y permisos.
(function () {
  const { esc, toast } = window.BoardUI;
  const $ = (id) => document.getElementById(id);
  const SIDES = [4, 6, 8, 10, 12, 20, 100];
  let api, panel = null, rolls = [], dice = { count: 1, mod: 0, mode: '', vis: 'PUBLICA', linkId: '' }, loading3d = null;

  const rollsUrl = () => `/campaigns/${encodeURIComponent(api.code)}/rolls`;
  const num = (n) => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 1 });

  // ─────────────── Dados ───────────────

  /** Los dados 3D se descargan la primera vez que se abre el panel. */
  const load3d = () => (loading3d ||= new Promise((done) => {
    const s = document.createElement('script');
    s.src = '../js/campaigns/mesa-dados.js';
    s.onload = done;
    s.onerror = () => done(); // sin animación igual se puede tirar
    document.head.appendChild(s);
  }));

  function build() {
    panel = document.createElement('aside');
    panel.className = 'panel dice';
    panel.setAttribute('aria-label', 'Tiradas de dados');
    panel.hidden = true;
    panel.innerHTML = `<div class="panel__head"><h3>Dados</h3><a class="btn" data-mesa target="_blank" rel="noopener">Mesa completa</a><button type="button" class="btn" data-close aria-label="Cerrar">✕</button></div>
      <div class="dice__tray"><canvas id="mesaCanvas" aria-hidden="true"></canvas><p class="dice__result" aria-live="polite"></p></div>
      <div class="dice__grid">${SIDES.map((n) => `<button type="button" class="btn" data-die="${n}">d${n}</button>`).join('')}</div>
      <div class="dice__opts">
        <label>Cantidad<input type="number" data-o="count" min="1" max="20" value="1" inputmode="numeric"></label>
        <label>Modificador<input type="number" data-o="mod" min="-99" max="99" value="0"></label>
        <label>d20<select data-o="mode"><option value="">Normal</option><option value="ventaja">Ventaja</option><option value="desventaja">Desventaja</option></select></label>
        <label>La ven<select data-o="vis"><option value="PUBLICA">Todos</option><option value="DM">Solo el DM y yo</option></select></label>
        <label class="dice__who">Personaje<select data-o="linkId"></select></label>
      </div>
      <ol class="dice__log" aria-label="Últimas tiradas"></ol>`;
    document.body.appendChild(panel);
    panel.querySelector('[data-mesa]').href = `mesa.html?c=${encodeURIComponent(api.code)}`;
    panel.querySelector('[data-close]').addEventListener('click', () => { closedByHand = true; toggleDice(false); });
    panel.addEventListener('change', (e) => { const k = e.target.dataset.o; if (k) dice[k] = e.target.value; });
    panel.addEventListener('click', (e) => { if (e.target.closest('[data-share]')) return window.MesaAvisos.share(toast); const b = e.target.closest('[data-die]'); if (b) roll(Number(b.dataset.die)); });
  }

  const line = (r) => `<li><span>${esc(r.character?.name || r.user || '')}${r.label ? ` · ${esc(r.label)}` : ''}<small>${esc(r.formula)}${r.visibility !== 'PUBLICA' ? ' · privada' : ''}</small></span><b>${r.context?.voided ? '<s>' : ''}${num(r.total)}${r.context?.voided ? '</s>' : ''}</b></li>`;
  const paintLog = () => { if (panel) panel.querySelector('.dice__log').innerHTML = (rolls.length ? window.MesaAvisos.html(rolls, line, styles) : '<li><span><small>Todavía no hay tiradas.</small></span></li>'); };

  function paintWho() {
    const select = panel.querySelector('[data-o="linkId"]');
    const bags = api.view().bags || [];
    if (dice.linkId && !bags.some((b) => b.linkId === dice.linkId)) dice.linkId = '';
    if (!dice.linkId && !api.dm()) dice.linkId = bags[0]?.linkId || '';
    const html = `<option value="">Sin personaje</option>${bags.map((b) => `<option value="${esc(b.linkId)}">${esc(b.name)}</option>`).join('')}`;
    // Solo si cambió: reescribirlo con cada novedad del tablero cerraría el menú abierto
    if (select.dataset.html !== html) { select.innerHTML = html; select.dataset.html = html; }
    select.value = dice.linkId;
    select.closest('label').hidden = !bags.length;
  }

  async function toggleDice(show = !panel || panel.hidden) {
    if (!panel) build();
    panel.hidden = !show;
    document.body.classList.toggle('dice-open', show);
    api.refresh();
    if (!show) return;
    paintWho();
    load3d();
    try { rolls = await apiClient.get(`${rollsUrl()}?limit=50`); } catch (e) { toast(e.message); }
    if (!styles) await loadStyles(); // hacen falta para saber si la mesa tiene un plan
    paintLog();
  }

  function addRoll(r) {
    if (!panel) return;
    rolls = [r, ...rolls.filter((x) => x.id !== r.id)].slice(0, 200);
    paintLog();
  }

  const facesOf = (r) => {
    const faces = [];
    for (const t of r.terms || []) {
      if (t.kind !== 'dice') continue;
      for (const value of t.results) faces.push({ sides: t.sides, value });
      for (const value of t.dropped || []) faces.push({ sides: t.sides, value, dropped: true });
    }
    return faces;
  };

  // Los dados de cada persona, con su personalización
  let styles = null;
  async function loadStyles() {
    try { styles = Object.fromEntries((await apiClient.get(`/campaigns/${encodeURIComponent(api.code)}/styles`)).users.map((u) => [u.id, u])); } catch { styles = {}; }
  }
  async function styleOf(userId) {
    if (!styles?.[userId]) await loadStyles();
    return styles[userId] || {};
  }

  let throwSeq = 0, closedByHand = false;
  /** La tirada de otra persona: se abre la bandeja (en pantallas anchas) y caen sus dados. */
  async function watch(r) {
    const fresh = !rolls.some((x) => x.id === r.id);
    addRoll(r);
    if (!fresh || r.userId === api.view().me || r.context?.voided) return;
    const faces = facesOf(r);
    if (!faces.length) return;
    const wide = window.matchMedia('(min-width: 761px)').matches;
    if ((!panel || panel.hidden) && wide && !closedByHand) await toggleDice(true);
    if (!panel || panel.hidden) return toast(`${r.character?.name || r.user}: ${num(r.total)} (${r.formula})`);
    addRoll(r);
    const seq = ++throwSeq, out = panel.querySelector('.dice__result');
    out.textContent = '…';
    await load3d();
    if (window.MesaDados) await window.MesaDados.roll(faces, await styleOf(r.userId));
    if (seq === throwSeq) out.textContent = `${r.character?.name || r.user}: ${r.formula} = ${num(r.total)}`;
  }

  async function roll(sides) {
    const count = Math.min(20, Math.max(1, Math.round(Number(dice.count) || 1)));
    const mod = Math.min(99, Math.max(-99, Math.round(Number(dice.mod) || 0)));
    const out = panel.querySelector('.dice__result');
    try {
      const r = await apiClient.post(rollsUrl(), {
        formula: `${count}d${sides}${mod ? ` ${mod > 0 ? '+' : '-'} ${Math.abs(mod)}` : ''}`,
        mode: sides === 20 ? dice.mode || undefined : undefined, visibility: dice.vis, linkId: dice.linkId || undefined
      });
      const faces = facesOf(r);
      const seq = ++throwSeq;
      out.textContent = '…';
      await load3d();
      if (window.MesaDados && !panel.hidden) await window.MesaDados.roll(faces, await window.CriptaStudio.worn());
      if (seq === throwSeq) out.textContent = `${r.formula} = ${num(r.total)}`;
      addRoll(r);
    } catch (e) { out.textContent = e.message; }
  }

  // ─────────────── Mochila de campaña ───────────────

  let bagId = '';

  function openBag(id = bagId) {
    const bags = api.view().bags || [];
    if (!bags.length) return toast(api.dm() ? 'Todavía no hay personajes aprobados en la campaña.' : 'Necesitás un personaje en la campaña.');
    const bag = bags.find((b) => b.linkId === id) || bags[0];
    bagId = bag.linkId;
    const modal = $('modal');
    const over = bag.capacity && bag.carried > bag.capacity;
    const row = (i, mine) => `<li><span title="${esc(i.desc || '')}">${esc(i.name)}${i.qty > 1 ? ` ×${i.qty}` : ''}<small>${i.weight ? `${num(i.weight * i.qty)} lb` : 'sin peso'}${mine ? '' : ' · entregado por el DM'}</small>${i.desc ? `<span class="md md--small">${window.BoardDialogs.md(i.desc)}</span>` : ''}</span>${mine ? `<button type="button" class="btn" data-use="${esc(i.id)}" aria-label="Sacar uno: ${esc(i.name)}">−1</button>` : ''}</li>`;
    modal.innerHTML = `<form method="dialog"><h2>Mochila de campaña</h2>
      ${bags.length > 1 ? `<label class="field">Personaje<select name="who">${bags.map((b) => `<option value="${esc(b.linkId)}"${b.linkId === bagId ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>` : `<p><b>${esc(bag.name)}</b></p>`}
      <div class="load${over ? ' load--over' : ''}"><span>Carga total: <b>${num(bag.carried)}</b>${bag.capacity ? ` / ${num(bag.capacity)}` : ''} lb (${num(bag.carried * 0.4536)} kg)</span>${bag.capacity ? `<i><u style="width:${Math.min(100, (bag.carried / bag.capacity) * 100)}%"></u></i>` : '<small>La capacidad se calcula cuando la ficha tiene Fuerza cargada.</small>'}${over ? '<strong>Sobrecargado: la velocidad baja a 5 pies.</strong>' : ''}</div>
      <ul class="bag">${bag.items.map((i) => row(i, true)).join('') + bag.granted.map((i) => row(i, false)).join('') || '<li><span><small>Todavía no encontraste nada.</small></span></li>'}</ul>
      <div class="btns">${api.dm() ? '<button type="button" class="btn btn--main" data-add>Agregar objeto</button>' : ''}<button class="btn">Cerrar</button></div></form>`;
    modal.onclose = null;
    if (!modal.open) modal.showModal();
    modal.querySelector('[name="who"]')?.addEventListener('change', (e) => openBag(e.target.value));
    modal.querySelectorAll('[data-use]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      if (await api.send({ t: 'bag.remove', linkId: bag.linkId, item: b.dataset.use, qty: 1 })) openBag(bag.linkId);
    }));
    modal.querySelector('[data-add]')?.addEventListener('click', async () => {
      const item = await api.pickItem(null);
      if (item && !item.del) await api.send({ t: 'bag.add', linkId: bag.linkId, item });
      openBag(bag.linkId);
    });
  }

  // ─────────────── Permisos ───────────────

  const RULES = [['move', 'Mover sus fichas'], ['edit', 'Cambiar apariencia (tamaño, color, imagen, capa, nombre)'], ['vision', 'Cambiar su propia visión'],
    ['add', 'Sumar, duplicar y sacar fichas propias'], ['draw', 'Dibujar en el mapa'], ['doors', 'Abrir puertas y usar palancas'], ['loot', 'Tomar objetos de los cofres']];

  async function openRules() {
    const view = api.view();
    const scene = api.scene();
    const v = await window.BoardUI.form({
      title: 'Permisos de los jugadores', 
      fields: [...RULES.map(([name, label]) => ({ name, label, type: 'checkbox', value: view.rules[name] })), { name: 'shared', label: 'Comparten la visión entre ellos (en esta sala)', type: 'checkbox', value: scene.shared }]
    });
    if (!v) return;
    const { shared, ...rules } = v;
    await api.send({ t: 'rules.set', ...rules }, { t: 'scene.update', id: scene.id, shared });
    toast('Permisos guardados.');
  }

  window.BoardTable = {
    init(options) { api = options; },
    toggleDice, openBag, openRules,
    isDiceOpen: () => !!panel && !panel.hidden,
    onRoll(p) { if (p.campaign === api.code) watch(p.roll).catch(() => {}); },
    refresh() { if (panel && !panel.hidden) paintWho(); }
  };
})();
