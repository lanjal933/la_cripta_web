// pages/mesa.html — La primera vista: cuatro botones grandes, la guía para quien recién llega y el buscador («/»).
// No decide nada: lee la consola del personaje (MesaConsole.info) y abre lo que ya existe.
(function () {
  const { esc } = window.CriptaUI;
  const $ = (id) => document.getElementById(id);
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    action: svg('<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/>'),
    spells: svg('<path d="m12 3 1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3z"/>'),
    bonus: svg('<path d="M12 3 4 6v6c0 5 3.400 8 8 9 4.600-1 8-4 8-9V6z"/>'),
    items: svg('<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
    dm: svg('<path d="m3 7 4.500 4L12 4l4.500 7L21 7l-2 12H5z"/>'),
    traits: svg('<path d="m12 2 3 6.5 7 .8-5.2 4.8 1.4 7L12 17.5 5.800 21l1.400-7L2 9.300l7-.8z"/>'),
    checks: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'),
    dice: svg('<path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="m12 7 5 9H7z"/><path d="M12 2v5M3 7l4 9M21 7l-4 9M7 16l5 6 5-6"/>'),
    more: svg('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>')
  };

  let ctx = { isDm: false, settings: null };
  
  const panelOn = (id) => ctx.isDm || !ctx.settings || ctx.settings.panels[id] !== false;
  const diceOn = () => ctx.isDm || !ctx.settings || ctx.settings.freeRolls;
  const guideOn = () => { const v = localStorage.getItem('mesaGuide'); return v ? v === '1' : ctx.settings?.guide !== false; };
  let dm = null; // panel «Dirigir»: null = abierto solo si el DM no eligió personaje

  const dmOpen = (info) => ctx.isDm && info.tab !== 'dice' && (dm ?? !info.linkId);
  const groupOf = (info) => info.tab;

  function tiles(info) {
    const t = [];
    if (info.ready) {
      t.push(['action', 'Acciones']);
      if (info.con.spells && panelOn('spells')) t.push(['spells', 'Conjuros']);
      if (panelOn('checks')) t.push(['checks', 'Pruebas']);
      t.push(['bonus', 'Adicionales']);
      if (panelOn('items')) t.push(['items', 'Mochila']);
      if (panelOn('traits')) t.push(['traits', 'Rasgos']);
      else if (panelOn('resources')) t.push(['resources', 'Recursos']);
    }
    if (ctx.isDm) t.push(['dm', 'Dirigir']);
    return t;
  }

  /** Una frase que dice qué hacer ahora, según lo que está abierto y de quién es el turno. */
  function coach(info) {
    if (dmOpen(info)) return 'Desde acá manejás el combate. Para jugar con un personaje, tocá su retrato en el grupo.';
    if (!info.linkId) return 'Tocá el retrato de tu personaje para ver sus acciones.';
    const cb = info.con?.combat;
    if (cb?.inCombat && !cb.isTurn && !ctx.isDm) return 'Ahora juega otro. Mientras tanto podés tirar pruebas o usar tu reacción.';
    return info.tab === 'dice' ? 'Tocá los dados que necesites y después «Tirar».' : 'Tocá «Ver más» y tirá desde ahí. Si te equivocás, tocá «Anular».';
  }

  const combatBtn = (sel) => $('mesaCombat').querySelector(sel);

  function turnbar(info) {
    const box = $('mesaTurnbar');
    const cb = info.ready ? info.con.combat : null;
    const slots = info.ready && panelOn('spells') ? (info.con.spells?.slots || []).filter((x) => x.total) : [];
    const next = combatBtn('[data-turn="next"]'), mine = combatBtn('[data-do="turn"]');
    const name = info.linkId ? document.querySelector(`#mesaCards [data-link="${info.linkId}"] .mc__name`)?.textContent : '';
    box.hidden = !name && !next;
    box.innerHTML = `<ul class="mesa-econ">
        ${name ? `<li class="who">${esc(name)}</li>` : ''}
        ${cb?.inCombat ? [['action', 'Acción'], ['bonus', 'Adicional'], ['reaction', 'Reacción']].map(([k, l]) => `<li class="dot ${cb.turn[k] ? 'used' : ''}">${l}</li>`).join('') : ''}
        ${slots.length ? `<li class="slots">Espacios ${slots.map((x) => `<b>${x.available}</b> nv${x.level}`).join(' · ')}</li>` : ''}
      </ul>
      ${next ? '<button type="button" class="mesa-turn" data-proxy="[data-turn=&quot;next&quot;]">Siguiente turno</button>' : mine ? '<button type="button" class="mesa-turn" data-proxy="[data-do=&quot;turn&quot;]">Configurar tu turno</button>' : ''}`;
  }

  function dmPanel() {
    const tools = [...$('mesaCombat').querySelectorAll('.cmb-tools button, .cmb-bar > button')];
    $('mesaDm').innerHTML = tools.map((b, i) => `<button type="button" data-dmtool="${i}">${esc(b.textContent.trim())}</button>`).join('')
      + '<button type="button" data-dmtool="config">Configuración de la mesa</button>';
  }

  function sync(next) {
    if (next) ctx = { ...ctx, ...next };
    const box = $('mesaQuick');
    const info = window.MesaConsole?.info();
    if (!box || !info || !ctx.settings) return;
    const isOpen = dmOpen(info);
    const current = isOpen ? 'dm' : groupOf(info);
    const focused = document.activeElement?.dataset?.quickTab;
    box.innerHTML = tiles(info).map(([id, name], i) => `
      <button type="button" class="quick" data-quick-tab="${id}" aria-pressed="${current === id}">${ICONS[id]}<strong>${name}</strong><kbd aria-hidden="true">${i + 1}</kbd></button>`).join('');
    if (focused) box.querySelector(`[data-quick-tab="${focused}"]`)?.focus();
    $('mesaDm').hidden = !isOpen;
    if (isOpen) dmPanel();
    $('mesaTabs').hidden = true; // los siete botones de arriba ya son las secciones
    $('mesaPane').classList.toggle('is-off', isOpen);
    if (isOpen) $('mesaPaneDice').hidden = true;
    turnbar(info);
    box.hidden = box.children.length === 1 && ctx.isDm; // solo «Dirigir»: el panel ya está abierto
    if (isOpen && !info.linkId) $('mesaTurnbar').hidden = true;
    const mode = info.mode || $('mesaMode').value;
    for (const b of $('mesaSeg').children) b.setAttribute('aria-pressed', String(b.dataset.seg === mode));
    $('mesaCoach').hidden = !guideOn();
    $('mesaCoach').textContent = coach(info);
    $('mesaGuideBtn').setAttribute('aria-pressed', String(guideOn()));
    const b = document.body.classList;
    b.toggle('mesa-nohistory', !panelOn('history'));
    b.toggle('mesa-nodice', !diceOn());
  }

  function pick(id) {
    dm = id === 'dm';
    if (id === 'dm') { if (window.MesaConsole.info().tab === 'dice') window.MesaConsole.tab('action'); else sync(); }
    else window.MesaConsole.tab(id);
  }

  // ─────────────── Buscador ───────────────

  let found = [], sel = 0;

  function everything() {
    const info = window.MesaConsole.info();
    const out = [];
    const add = (name, group, run) => out.push({ name, group, run });
    for (const [id, name] of tiles(info)) add(name, 'Ir a', () => pick(id));
    if (info.ready) {
      for (const [id, name] of info.tabs) add(name, 'Ir a', () => pick(id));
      for (const e of info.con.entries.filter((x) => !x.hidden)) if (!e.spell || panelOn('spells')) add(e.name, e.source || 'Acción', () => { dm = false; window.MesaConsole.open(e.id); });
      if (panelOn('checks')) (info.con.checks || []).forEach((c, i) => add(`${c.label} (${c.mod >= 0 ? '+' : ''}${c.mod})`, 'Prueba', () => window.MesaConsole.check(i)));
      if (panelOn('items')) info.con.items.forEach((it, i) => add(it.name, 'Objeto', () => window.MesaConsole.item(i)));
    }
    if (diceOn()) for (const d of [4, 6, 8, 10, 12, 20, 100]) add(`Tirar 1d${d}`, 'Dados', () => window.Mesa.quickRoll(`1d${d}`));
    if (ctx.isDm) {
      add('Configuración de la mesa', 'DM', () => window.MesaConfig.open());
      for (const b of $('mesaCombat').querySelectorAll('.cmb-tools button')) add(b.textContent.trim(), 'Combate', () => b.click());
    }
    return out;
  }

  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  function paint() {
    const q = norm($('mesaFind').value.trim());
    found = everything().filter((x) => norm(`${x.name} ${x.group}`).includes(q)).slice(0, 12);
    sel = Math.min(sel, Math.max(0, found.length - 1));
    $('mesaFound').innerHTML = found.map((x, i) => `<li role="option" aria-selected="${i === sel}"><button type="button" data-found="${i}"><span>${esc(x.name)}</span><small>${esc(x.group)}</small></button></li>`).join('') || '<li class="mesa-empty">No hay nada con ese nombre.</li>';
  }

  function openSearch() {
    if (!window.MesaConsole || document.querySelector('dialog[open]')) return;
    $('mesaFind').value = ''; sel = 0; paint();
    $('mesaSearch').showModal();
    $('mesaFind').focus();
  }
  const run = (i) => { $('mesaSearch').close(); found[i]?.run(); };

  function bind() {
    $('mesaQuick').addEventListener('click', (e) => {
      const b = e.target.closest('[data-quick-tab]');
      if (b) pick(b.dataset.quickTab);
    });
    $('mesaSeg').addEventListener('click', (e) => {
      const b = e.target.closest('[data-seg]');
      if (!b) return;
      $('mesaMode').value = b.dataset.seg;
      window.MesaConsole.setMode(b.dataset.seg);
    });
    $('mesaQd').addEventListener('click', (e) => { const b = e.target.closest('[data-qd]'); if (b) window.Mesa.quickRoll(`1d${b.dataset.qd}`); });
    $('mesaBuild').addEventListener('click', () => { dm = false; window.MesaConsole.tab(window.MesaConsole.info().tab === 'dice' ? 'action' : 'dice'); });
    $('mesaTurnbar').addEventListener('click', (e) => { const b = e.target.closest('[data-proxy]'); if (b) combatBtn(b.dataset.proxy)?.click(); });
    $('mesaDm').addEventListener('click', (e) => {
      const b = e.target.closest('[data-dmtool]');
      if (!b) return;
      if (b.dataset.dmtool === 'config') return window.MesaConfig.open();
      [...$('mesaCombat').querySelectorAll('.cmb-tools button, .cmb-bar > button')][Number(b.dataset.dmtool)]?.click();
    });
    $('mesaSearchBtn').addEventListener('click', openSearch);
    $('mesaGuideBtn').addEventListener('click', () => { localStorage.setItem('mesaGuide', guideOn() ? '0' : '1'); sync(); });
    $('mesaConfigBtn').addEventListener('click', () => window.MesaConfig.open());
    $('mesaFind').addEventListener('input', () => { sel = 0; paint(); });
    $('mesaFind').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % (found.length || 1); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
    });
    $('mesaSearch').addEventListener('click', (e) => {
      const b = e.target.closest('[data-found]');
      if (b) run(Number(b.dataset.found)); else if (e.target === $('mesaSearch')) $('mesaSearch').close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
      if (/^[1-7]$/.test(e.key)) return $('mesaQuick').children[Number(e.key) - 1]?.click();
      if (e.key !== '/') return;
      e.preventDefault();
      openSearch();
    });
  }

  document.addEventListener('DOMContentLoaded', bind);
  window.MesaSimple = { sync };
})();
