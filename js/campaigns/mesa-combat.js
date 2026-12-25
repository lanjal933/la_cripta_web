// pages/mesa.html — Combate por turnos (Etapa 3): línea de iniciativa, turno del jugador,
// controles del DM y aprobación de acciones. El servidor decide permisos y visibilidad; acá se muestra.
(function () {
  // Ícono de criatura según su nombre (game-icons.net, CC BY 3.0; ver images/retratos/LICENSE.txt)
  const ICONS = [['goblin', /goblin|trasgo/], ['kobold', /kobold|dragonil|drag[oó]n/], ['orco', /orc[oa]|bugbear|hobgoblin|osgo/], ['arana', /ara[ñn]a|insecto|escorpi/],
    ['calavera', /esqueleto|calavera|liche?\b|hueso/], ['momia', /momia|zombi|necr[oó]fago|ghoul/], ['gigante', /gigante|ogro|trol|g[oó]lem|coloso/], ['perro', /lobo|perro|sabueso|bestia|oso\b|huargo/],
    ['sombra', /sombra|espectro|fantasma|esp[ií]ritu|demonio|diablo/], ['mago', /mago|bruj|hechicer|nigromante/], ['clerigo', /cl[eé]rigo|sacerdot|ac[oó]lito|cultista/], ['picaro', /p[ií]caro|bandid|ladr|asesin|explorador/], ['guerrero', /guard|soldad|guerrer|caballero|mercenari|capit[aá]n/]];
  const creatureIcon = (cb) => (cb.unknown ? 'sombra' : (ICONS.find(([, re]) => re.test(String(cb.name).toLowerCase())) || ['figura'])[0]);
  const A = window.CampaignsApi;
  const { esc, toast } = window.CriptaUI;
  const $ = (id) => document.getElementById(id);

  const ECON = [['action', 'Acción'], ['bonus', 'Acción adicional'], ['reaction', 'Reacción']];
  const STATUS = {
    AUTOMATICA: ['✓', 'Registrada'], PENDIENTE: ['⏳', 'Pendiente de aprobación'], APROBADA: ['✔', 'Aprobada'],
    RECHAZADA: ['✕', 'Rechazada'], CORREGIR: ['↺', 'A corregir']
  };
  const st = { shared: null, ref: '', data: null, combat: null, seen: new Map(), turnDlg: null, reviewDlg: null, busy: false };
  const errText = (e) => e?.message || 'Algo salió mal.';
  const isDm = () => !!st.data?.isDm;
  const initials = (name) => String(name).split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
  const cbOf = (id) => st.combat?.combatants.find((x) => x.id === id);
  const current = () => st.combat?.combatants.find((x) => x.current) || null;
  const myCurrent = () => { const c = current(); return c && c.mine ? c : null; };

  // ─────────────── Línea de iniciativa ───────────────

  function condChips(list) {
    return (list || []).map((x) => {
      const fx = st.data.options.effects[x.id];
      const tip = [x.name, fx?.text, x.rounds ? `${x.rounds} ${x.rounds === 1 ? 'ronda' : 'rondas'}` : '', x.removal === 'salvacion' && x.save ? x.save : '', x.source ? `por ${x.source}` : ''].filter(Boolean).join(' · ');
      return `<span class="mc-cond" title="${esc(tip)}">${esc(x.name)}${x.rounds ? ` <small>${x.rounds}r</small>` : ''}</span>`;
    }).join('');
  }

  function chip(cb) {
    const life = cb.hp ? `${cb.hp.current}/${cb.hp.max}` : cb.life ? cb.life.label : '';
    const down = cb.life && (cb.life.id === 'caido' || cb.life.id === 'inconsciente' || cb.life.id === 'muerto');
    const showInit = cb.initiative != null ? cb.initiative : cb.rolled ? '?' : '—';
    return `
      <li class="ci ${cb.current ? 'is-current' : ''} ${cb.unknown ? 'is-unknown' : ''} ${cb.hidden ? 'is-hidden' : ''} ${down ? 'is-down' : ''} ci--${cb.kind === 'PJ' ? 'pj' : 'cr'}">
        <button type="button" class="ci__btn" data-cb="${cb.id}" aria-current="${cb.current ? 'true' : 'false'}"
          aria-label="${esc(`${cb.name}. Iniciativa ${showInit}.${cb.current ? ' Turno actual.' : ''}${life ? ` Vida ${life}.` : ''}`)}">
          <span class="ci__init" title="Iniciativa">${esc(String(showInit))}</span>
          <span class="ci__portrait" aria-hidden="true">${cb.portrait ? `<img src="${esc(cb.portrait)}" alt="">` : cb.kind === 'CRIATURA' ? `<img class="ci__icon" src="../images/retratos/${creatureIcon(cb)}.svg" alt="">` : esc(initials(cb.name))}</span>
          <span class="ci__name">${esc(cb.name)}</span>
          ${cb.current ? '<span class="ci__turn">▶ Turno</span>' : ''}
          ${cb.hidden ? '<span class="ci__tag" title="Oculto para los jugadores">🜏 Oculto</span>' : ''}
          ${life ? `<span class="ci__life">${cb.hp ? '♥ ' : ''}${esc(life)}</span>` : ''}
          ${cb.conditions?.length ? `<span class="ci__conds">${condChips(cb.conditions)}</span>` : ''}
        </button>
        ${cb.hp?.max ? `<span class="ci__bar"><i class="${cb.hp.current * 2 > cb.hp.max ? '' : cb.hp.current * 4 > cb.hp.max ? 'mid' : 'low'}" style="width:${Math.max(0, Math.min(100, Math.round(cb.hp.current / cb.hp.max * 100)))}%"></i></span>` : ''}
        ${isDm() ? `<span class="ci__tools">
          <button type="button" data-cb="${cb.id}">Editar</button>
          ${cb.kind === 'PJ' && cb.linkId ? `<button type="button" data-play="${cb.linkId}">Jugar</button>` : ''}
          ${cb.kind === 'CRIATURA' ? `<button type="button" data-hide="${cb.id}" aria-pressed="${cb.hidden ? 'true' : 'false'}">${cb.hidden ? 'Mostrar' : 'Ocultar'}</button>` : ''}
          <button type="button" data-remove="${cb.id}">Sacar</button>
        </span>` : ''}
      </li>`;
  }

  // Criaturas iguales: una sola ficha con cada una adentro
  const mates = (cb) => (cb.group ? st.combat.combatants.filter((x) => x.group === cb.group) : [cb]);
  const baseName = (n) => String(n).replace(/( \(\d+\))+$/, '').replace(/ \d+$/, '');
  const hurt = (hp) => (hp.current * 2 > hp.max ? '' : hp.current * 4 > hp.max ? 'mid' : 'low');

  function groupChip(list) {
    const first = list[0];
    const now = list.some((x) => x.current);
    return `<li class="ci ci--cr ci--group ${now ? 'is-current' : ''}">
      <p class="grp__head"><strong>${esc(baseName(first.name))} ×${list.length}</strong><span>${first.initiative != null ? `Inic. ${first.initiative}` : ''}${now ? ' · ▶ Turno' : ''}</span></p>
      <ul class="grp__list">${list.map((cb) => `<li class="${cb.life?.id === 'caido' ? 'is-down' : ''}">
        <button type="button" data-cb="${cb.id}">${esc(cb.name)}${cb.hidden ? ' · oculta' : ''}${cb.conditions?.length ? ` ${condChips(cb.conditions)}` : ''}</button>
        <span>${cb.hp ? `♥ ${cb.hp.current}/${cb.hp.max}` : esc(cb.life?.label || '')}</span>
        ${cb.hp?.max ? `<span class="grp__bar"><i class="${hurt(cb.hp)}" style="width:${Math.max(0, Math.min(100, Math.round(cb.hp.current / cb.hp.max * 100)))}%"></i></span>` : ''}</li>`).join('')}</ul>
      ${isDm() ? `<span class="ci__tools"><button type="button" data-grp="sheet" data-id="${first.id}">Acciones</button><button type="button" data-grp="hp" data-id="${first.id}">Daño a todos</button><button type="button" data-grp="hide" data-id="${first.id}">${list.every((x) => x.hidden) ? 'Mostrar' : 'Ocultar'}</button><button type="button" data-grp="remove" data-id="${first.id}">Sacar</button></span>` : ''}
    </li>`;
  }

  function lineHtml(list) {
    const done = new Set();
    return list.map((cb) => {
      if (!cb.group) return chip(cb);
      if (done.has(cb.group)) return '';
      done.add(cb.group);
      const all = list.filter((x) => x.group === cb.group);
      return all.length > 1 ? groupChip(all) : chip(cb);
    }).join('');
  }

  async function groupDo(what, id) {
    const list = mates(cbOf(id));
    if (what === 'sheet') return openCombatant(list.find((x) => x.current) || list.find((x) => x.life?.id !== 'caido') || list[0]);
    let amount = 0;
    if (what === 'hp') {
      amount = Math.trunc(Number(prompt(`¿Cuánto daño recibe cada ${baseName(list[0].name)}? (número negativo para curar)`)) || 0);
      if (!amount) return;
    }
    if (what === 'remove' && !confirm(`¿Sacar a los ${list.length} del combate?`)) return;
    const hide = !list.every((x) => x.hidden);
    st.busy = true;
    try {
      for (const cb of list) {
        if (what === 'hp') await A.combatHp(st.ref, cb.id, amount > 0 ? 'damage' : 'heal', Math.abs(amount));
        else if (what === 'hide') await A.combatEdit(st.ref, cb.id, { hidden: hide });
        else await A.combatRemove(st.ref, cb.id);
      }
    } catch (ex) { toast(errText(ex), 'error'); }
    st.busy = false;
    await load();
  }

  /** Lo que la criatura puede hacer, a mano: acciones, adicionales, reacciones y rasgos. */
  function quickHtml(cb) {
    const s = cb.data?.sheet;
    if (!s) return '';
    const tabs = [['actions', 'Acciones'], ['bonusActions', 'Adicionales'], ['reactions', 'Reacciones'], ['traits', 'Rasgos']].filter(([k]) => s[k]?.length);
    if (!tabs.length) return '';
    const alive = mates(cb).filter((x) => x.life?.id !== 'caido').length;
    const btn = (kind, key, i, label) => `<button type="button" data-cr-roll='${esc(JSON.stringify({ kind, section: key, index: i }))}'>${label}</button>`;
    return `<div class="qk"><div class="qk__tabs">${tabs.map(([k, l], i) => `<button type="button" data-qk="${k}" aria-pressed="${!i}">${l}</button>`).join('')}</div>
      ${tabs.map(([k], i) => `<div class="qk__list" data-qkl="${k}" ${i ? 'hidden' : ''}>${s[k].map((b, n) => `<div class="qk__item"><strong>${esc(b.name)}</strong>${b.recharge ? ` <small>Recarga ${esc(b.recharge)}</small>` : ''}
        ${b.text ? `<p>${esc(b.text)}</p>` : ''}<div class="qk__btns">${b.attack ? btn('attack', k, n, `Atacar ${b.attack.bonus >= 0 ? '+' : ''}${b.attack.bonus}`) : ''}${b.damage?.length ? btn('damage', k, n, `Daño ${esc(b.damage.map((d) => d.dice).join(' + '))}`) : ''}
        ${b.attack && alive > 1 ? `<button type="button" data-horde="${k}:${n}">Ataque en horda ×${alive}</button>` : ''}</div></div>`).join('')}</div>`).join('')}
      ${alive > 1 ? '<label class="qk__horde">CA del objetivo (para la horda) <input type="number" data-ac min="1" max="40" style="width:4rem"></label>' : ''}</div>`;
  }

  /** Todas las del grupo atacan a la vez. */
  async function horde(cb, spec, d) {
    const [section, index] = spec.split(':');
    const ac = Number(d.querySelector('[data-ac]')?.value) || 0;
    const list = mates(cb).filter((x) => x.life?.id !== 'caido');
    const lines = [];
    let hits = 0, damage = 0;
    for (const one of list) {
      const r = await A.combatRoll(st.ref, one.id, { kind: 'attack', section, index: Number(index), mode: d.querySelector('[data-rmode]').value, visibility: d.querySelector('[data-rvis]').value });
      const atk = r.rolls[0];
      const hit = atk.context?.crit || (!atk.context?.fumble && (!ac || atk.total >= ac));
      const dmg = r.rolls.slice(1).reduce((n, x) => n + x.total, 0);
      if (hit) { hits++; damage += dmg; }
      lines.push(`${one.name}: ${atk.total}${ac ? (hit ? ' acierta' : ' falla') : ''}${hit && dmg ? ` · ${dmg} de daño` : ''}`);
    }
    d.querySelector('[data-rolls]').innerHTML = `<li class="mc-roll is-crit"><span class="mc-roll__label">Horda: ${ac ? `${hits} de ${list.length} aciertan · ` : ''}${damage} de daño en total</span></li>${lines.map((l) => `<li class="mc-roll"><span class="mc-roll__label">${esc(l)}</span></li>`).join('')}`;
  }

  function render() {
    const box = $('mesaCombat');
    const c = st.combat;
    if (!c) {
      box.hidden = !isDm();
      box.innerHTML = isDm() ? `<div class="cmb-bar"><span class="cmb-title">Sin combate</span><button type="button" class="cmb-btn cmb-btn--hi" data-do="begin" title="Crea el combate y tira la iniciativa de todos los personajes">⚔ Iniciar combate</button><button type="button" class="cmb-btn cmb-btn--ghost" data-do="create" title="Armarlo con calma y usarlo cuando quieras">Preparar combate</button></div>${savedHtml()}` : '';
      st.shared.onChange?.();
      return;
    }
    box.hidden = false;
    const cur = current();
    const mine = myCurrent();
    const pending = c.actions.filter((a) => a.status === 'PENDIENTE').length;
    const needRoll = c.combatants.filter((x) => x.mine && !x.rolled);
    const status = c.status === 'PREPARANDO' ? 'Preparando' : `Ronda ${c.round}`;
    const whose = c.status === 'ACTIVO' ? (cur ? `Turno de <strong>${esc(cur.name)}</strong>` : c.currentHidden ? 'Turno de un participante oculto' : '') : 'Esperando que el DM active los turnos';
    box.innerHTML = `
      ${mine ? `<div class="cmb-yours" role="status"><span>Es tu turno con <strong>${esc(mine.name)}</strong>.</span><button type="button" class="cmb-cta" data-do="turn">CONFIGURAR TU TURNO</button></div>` : ''}
      <div class="cmb-bar">
        <span class="cmb-title">⚔ ${esc(c.name)}</span>
        <span class="cmb-round">${status}</span>
        <span class="cmb-whose">${whose}</span>
        <span class="cmb-tools">
          ${needRoll.map((x) => `<button type="button" class="cmb-btn cmb-btn--hi" data-roll="${x.id}">🎲 Tirar iniciativa de ${esc(x.name)}</button>`).join('')}
          ${!isDm() && c.actions.length ? `<button type="button" class="cmb-btn" data-do="mine">Mis acciones (${c.actions.filter((a) => a.status !== 'AUTOMATICA').length})</button>` : ''}
          ${isDm() ? dmTools(c, pending) : ''}
        </span>
      </div>
      <ol class="ci-line" aria-label="Orden de iniciativa">${lineHtml(c.combatants) || '<li class="mesa-empty">Sin participantes.</li>'}</ol>
      ${isDm() ? savedHtml() : ''}`;
    st.shared.onChange?.();
  }

  /** Combates armados de antemano: se usan de a uno. */
  function savedHtml() {
    const list = st.data?.saved || [];
    const busy = !!st.combat;
    return `<div class="cmb-prep">
      ${list.length ? `<h3 class="cmb-prep__h">Preparados</h3><ul>${list.map((e) => `
        <li><span class="cmb-prep__name">${esc(e.name)}<small>${e.combatants.length} ${e.combatants.length === 1 ? 'participante' : 'participantes'}</small></span>
          <button type="button" data-use="${esc(e.id)}" ${busy ? 'disabled title="Terminá el combate actual primero"' : ''}>Usar</button>
          <button type="button" data-edit="${esc(e.id)}">Editar</button></li>`).join('')}</ul>` : ''}
      ${busy ? '<button type="button" class="mesa-link" data-do="create">＋ Preparar otro combate</button>' : ''}
    </div>`;
  }

  /** Armar un combate guardado: quién entra. Se guarda solo con cada cambio. */
  function openSaved(id) {
    const d = st.shared.dialog('Preparar combate', '');
    const body = d.querySelector('.mesa-dlg__body');
    const draw = () => {
      const enc = (st.data?.saved || []).find((e) => e.id === id);
      if (!enc) return d.close();
      d.querySelector('h2').textContent = enc.name;
      const have = new Set(enc.combatants.map((x) => x.linkId));
      const missing = (st.cards?.() || []).filter((p) => !have.has(p.linkId));
      body.innerHTML = `
        <ul class="prep__list">${enc.combatants.map((x) => `
          <li><span class="prep__pic" aria-hidden="true">${x.kind === 'CRIATURA' ? `<img src="../images/retratos/${creatureIcon(x)}.svg" alt="">` : esc(initials(x.name))}</span>
            <span class="prep__name">${esc(x.name)}<small>${x.kind === 'CRIATURA' ? `Criatura · ${x.hp} PG` : 'Personaje'}</small></span>
            <button type="button" data-drop="${esc(x.id)}" aria-label="Sacar a ${esc(x.name)}">✕</button></li>`).join('') || '<li class="mesa-empty">Todavía no entra nadie.</li>'}</ul>
        <div class="prep__add"><button type="button" class="hpd__b" data-p="creature">＋ Criatura</button>
          ${missing.map((p) => `<button type="button" class="hpd__b" data-pc="${esc(p.linkId)}">＋ ${esc(p.character.name)}</button>`).join('')}</div>
        <p class="res__err" data-err role="alert"></p>
        <div class="prep__foot"><button type="button" class="mesa-link" data-p="discard">Borrar combate</button>
          <button type="button" class="hpd__b" data-close>Listo</button>
          <button type="button" class="mesa-roll" data-p="use" ${st.combat ? 'disabled title="Terminá el combate actual primero"' : ''}>Usar ahora</button></div>`;
    };
    const act = async (fn) => {
      try { await fn(); await load(); draw(); } catch (ex) { toast(errText(ex), 'error'); }
    };
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.drop) return act(() => A.combatRemove(st.ref, b.dataset.drop, id));
      if (b.dataset.pc) { b.disabled = true; return act(() => A.combatAdd(st.ref, { kind: 'PJ', linkId: b.dataset.pc, encounterId: id })); }
      if (b.dataset.p === 'creature') return openAddCreature(id, draw);
      if (b.dataset.p === 'use') return act(async () => { await A.combatUse(st.ref, id); toast('Listo: tocá «Activar turnos» cuando empiece.'); });
      if (b.dataset.p === 'discard' && confirm('¿Borrar este combate preparado?')) return act(() => A.combatDiscard(st.ref, id));
    });
    draw();
  }

  function dmTools(c, pending) {
    if (c.status === 'PREPARANDO') {
      return `
        <button type="button" class="cmb-btn" data-do="add">＋ Criatura</button>
        ${c.available?.length ? '<button type="button" class="cmb-btn" data-do="addpc">＋ Personaje</button>' : ''}
        <button type="button" class="cmb-btn cmb-btn--hi" data-do="start">ACTIVAR TURNOS</button>
        <button type="button" class="cmb-btn" data-do="keep">Guardar combate</button>
        <button type="button" class="cmb-btn cmb-btn--ghost" data-do="end">Descartar</button>`;
    }
    return `
      <button type="button" class="cmb-btn" data-do="keep" title="Lo deja en «Preparados» para usarlo otra vez">Guardar combate</button>
      <button type="button" class="cmb-btn cmb-btn--hi" data-turn="next" title="Termina el turno actual y pasa al siguiente">Siguiente ▶</button>
      ${pending ? `<button type="button" class="cmb-btn cmb-btn--alert" data-do="review">Por revisar <span class="mtab__n">${pending}</span></button>` : ''}
      <details class="cmb-more"><summary class="cmb-btn">Más</summary><div>
        <button type="button" class="cmb-btn" data-turn="prev" title="Volver al turno anterior">◀ Anterior</button>
        <button type="button" class="cmb-btn" data-turn="skip" title="Pasa sin procesar el fin del turno">Saltar turno</button>
        <button type="button" class="cmb-btn" data-do="add">＋ Criatura</button>
        ${c.available?.length ? '<button type="button" class="cmb-btn" data-do="addpc">＋ Personaje</button>' : ''}
        ${pending ? '' : '<button type="button" class="cmb-btn" data-do="review">Acciones por revisar</button>'}
        <button type="button" class="cmb-btn cmb-btn--ghost" data-do="end">Terminar combate</button>
      </div></details>`;
  }

  // ─────────────── Carga ───────────────

  async function load() {
    try {
      const d = await A.combat(st.ref);
      st.data = d;
      st.combat = d.combat;
      notifyChanges();
      render();
      if (st.turnDlg?.open) renderTurn();
      if (st.reviewDlg?.open) renderReview();
    } catch (e) { /* la mesa sigue funcionando sin la línea */ }
  }

  /** Avisa al jugador cuando el DM revisa sus acciones y cuando le toca. */
  function notifyChanges() {
    const c = st.combat;
    if (!c) { st.seen.clear(); return; }
    if (!isDm()) for (const a of c.actions) {
      const prev = st.seen.get(a.id);
      if (prev && prev !== a.status && ['APROBADA', 'RECHAZADA', 'CORREGIR'].includes(a.status)) {
        toast(`El DM ${a.status === 'APROBADA' ? 'aprobó' : a.status === 'RECHAZADA' ? 'rechazó' : 'pidió corregir'} «${a.label}»${a.dmNote ? `: ${a.dmNote}` : ''}`, a.status === 'APROBADA' ? 'success' : 'error');
      }
      st.seen.set(a.id, a.status);
    }
    const mine = myCurrent();
    const key = mine ? `${c.id}:${c.round}:${mine.id}` : '';
    if (key && st.lastTurn !== key) toast(`¡Es tu turno con ${mine.name}!`);
    st.lastTurn = key;
  }

  // ─────────────── Turno del jugador ───────────────

  async function openTurn() {
    const mine = myCurrent();
    if (!mine) return;
    st.shared.select(mine.linkId);
    st.turnDlg = st.shared.dialog(`Tu turno · ${mine.name}`, '<div data-turn-body><p class="mesa-note">Cargando…</p></div>', { wide: true });
    st.turnDlg.addEventListener('close', () => { st.turnDlg = null; });
    st.turnDlg.addEventListener('click', onTurnClick);
    st.turnCon = await window.MesaConsole.ensure(mine.linkId);
    renderTurn();
  }

  function econHtml(turn, con) {
    const w = con?.combat?.warnings || {};
    return `<ul class="econ" aria-label="Uso del turno">${ECON.map(([k, label]) => {
      const blocked = (w[k] || []).some((x) => x.blocks);
      const used = turn[k];
      const state = used ? 'utilizada' : blocked ? 'bloqueada' : 'disponible';
      const ico = used ? '✕' : blocked ? '⛔' : '●';
      return `<li class="econ__i econ--${state}"><span aria-hidden="true">${ico}</span> ${label}: <strong>${state}</strong></li>`;
    }).join('')}</ul>`;
  }

  async function renderTurn() {
    const d = st.turnDlg;
    if (!d) return;
    const mine = cbOf(d.dataset.cb) || myCurrent() || st.combat?.combatants.find((x) => x.mine);
    if (!mine) { d.querySelector('[data-turn-body]').innerHTML = '<p class="mesa-note">Tu turno terminó.</p>'; return; }
    d.dataset.cb = mine.id;
    const con = await window.MesaConsole.ensure(mine.linkId);
    const isNow = mine.current;
    const turn = mine.turn || { action: false, bonus: false, reaction: false, move: 0 };
    const speed = mine.speed || 30;
    const entries = (con?.entries || []).filter((e) => !e.hidden && e.cat !== 'passive');
    const by = (cat) => entries.filter((e) => e.cat === cat);
    const btn = (e) => `<li><button type="button" class="cx ${turn[e.cat] ? 'is-off' : ''}" data-entry="${esc(e.id)}"><span class="cx__tag cx__tag--${e.cat}">${esc(e.catLabel || e.cat)}</span><span class="cx__name">${esc(e.name)}</span></button></li>`;
    const group = (title, list) => (list.length ? `<h3 class="cx-group">${title}</h3><ul class="cx-list">${list.map(btn).join('')}</ul>` : '');
    // Rasgos que se activan fuera de las tres categorías (los demás ya están en su lista)
    const listed = new Set(entries.filter((e) => ['action', 'bonus', 'reaction', 'free'].includes(e.cat)).map((e) => e.id));
    const traits = (con?.traits || []).filter((t) => t.entryId && !listed.has(t.entryId));
    const warnings = (con?.conditionWarnings || []);
    const myActs = st.combat.actions.filter((a) => a.round === st.combat.round && a.character === mine.name);
    d.querySelector('[data-turn-body]').innerHTML = `
      ${isNow ? '' : '<p class="mesa-note" role="status">Ya no es tu turno: podés usar reacciones si te quedan.</p>'}
      ${econHtml(turn, con)}
      <div class="econ-move">
        <span>Movimiento: <strong>${turn.move}</strong> de ${speed} pies${turn.move > speed ? ' (con Correr)' : ''}</span>
        <span class="cxr__step">
          <button type="button" class="mc-mini" data-move="${Math.max(0, turn.move - 5)}" ${turn.move <= 0 ? 'disabled' : ''} aria-label="Devolver 5 pies">−5</button>
          <button type="button" class="mc-mini" data-move="${Math.min(speed * 2, turn.move + 5)}" aria-label="Moverse 5 pies">+5</button>
          <button type="button" class="mesa-link" data-move="${speed}">Todo</button>
        </span>
      </div>
      ${warnings.length ? `<div class="econ-warn" role="note"><strong>Condiciones:</strong><ul>${warnings.map((w) => `<li>${w.blocks ? '⛔' : '⚠'} <strong>${esc(w.name)}</strong>: ${esc(w.text)}</li>`).join('')}</ul></div>` : '<p class="mesa-note">Sin condiciones.</p>'}
      ${myActs.length ? `<h3 class="cx-group">Este turno</h3><ul class="turn-acts">${myActs.map(actLine).join('')}</ul>` : ''}
      ${group('Acciones', by('action').concat(by('free')))}
      ${group('Acciones adicionales', by('bonus'))}
      ${group('Reacciones', by('reaction'))}
      ${traits.length ? `<h3 class="cx-group">Rasgos activables</h3><ul class="cx-list">${traits.map((t) => `<li><button type="button" class="cx" data-entry="${esc(t.entryId)}"><span class="cx__tag cx__tag--${t.activation}">${esc(t.activationLabel)}</span><span class="cx__name">${esc(t.name)}</span>${t.uses ? `<span class="cx__meta">${t.uses.current}/${t.uses.max}</span>` : ''}</button></li>`).join('')}</ul>` : ''}
      <div class="hpd__btns">
        ${con?.items?.length ? '<button type="button" class="hpd__b" data-goto="items">Armas y objetos</button>' : ''}
        ${con?.spells ? '<button type="button" class="hpd__b" data-goto="spells">Conjuros</button>' : ''}
        ${con?.resources?.length ? `<button type="button" class="hpd__b" data-goto="resources">Recursos (${con.resources.map((r) => `${r.name} ${r.current}/${r.max}`).slice(0, 2).join(', ')}${con.resources.length > 2 ? '…' : ''})</button>` : ''}
      </div>
      ${isNow ? '<div class="turn-end"><button type="button" class="mesa-roll" data-end>TERMINAR TURNO</button><p class="res__err" data-err role="alert"></p></div>' : ''}`;
  }

  const actLine = (a) => {
    const [ico, label] = STATUS[a.status] || ['', a.status];
    const corr = a.payload?.corrected ? ` · resultado corregido ${a.payload.corrected.from ?? '—'} → ${a.payload.corrected.to}` : '';
    return `<li class="turn-act turn-act--${a.status.toLowerCase()}"><span aria-hidden="true">${ico}</span> <strong>${esc(a.label)}</strong> · ${label}${a.payload?.target ? ` · → ${esc(a.payload.target)}` : ''}${corr}${a.dmNote ? ` · <em>«${esc(a.dmNote)}»</em>` : ''}</li>`;
  };

  async function onTurnClick(e) {
    const b = e.target.closest('button');
    const d = st.turnDlg;
    if (!b || !d) return;
    const mine = cbOf(d.dataset.cb);
    if (b.dataset.entry) { window.MesaConsole.open(b.dataset.entry); return; }
    if (b.dataset.goto) { d.close(); window.MesaConsole.tab(b.dataset.goto); return; }
    if (b.dataset.move !== undefined && mine) {
      b.disabled = true;
      try { await A.combatTurnUse(st.ref, mine.id, { move: Number(b.dataset.move) }); await load(); } catch (ex) { toast(errText(ex), 'error'); b.disabled = false; }
      return;
    }
    if (b.hasAttribute('data-end')) return endTurn(b, d.querySelector('[data-err]'));
  }

  async function endTurn(b, err, confirm = false) {
    b.disabled = true;
    try {
      await A.combatTurn(st.ref, { op: 'end', confirm });
      st.turnDlg?.close();
      toast('Turno terminado.');
      await load();
    } catch (ex) {
      b.disabled = false;
      const data = ex.data || {};
      if (data.needsConfirm) {
        const items = [...(data.leftovers || []).map((x) => `${x} sin usar`), data.pending ? `${data.pending} ${data.pending === 1 ? 'acción pendiente' : 'acciones pendientes'} de aprobación` : ''].filter(Boolean);
        err.innerHTML = `Te queda: ${items.map(esc).join(', ')}. <button type="button" class="mesa-link" data-confirm-end>Terminar igual</button>`;
        err.querySelector('[data-confirm-end]').addEventListener('click', () => endTurn(b, err, true), { once: true });
      } else err.textContent = errText(ex);
    }
  }

  // ─────────────── DM: participantes ───────────────

  function openCreate() {
    const d = st.shared.dialog('Preparar combate', `
      <form class="condd">
        <label>Nombre del combate <input name="name" maxlength="80" placeholder="Ej.: Emboscada en el puente" required autofocus></label>
        <p class="mesa-note">Queda guardado: los jugadores no lo ven hasta que lo uses.</p>
        <p class="res__err" data-err role="alert"></p>
        <div class="hpd__btns"><button class="hpd__b">Continuar</button></div>
      </form>`);
    d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      e.submitter.disabled = true;
      try { const out = await A.combatCreate(st.ref, { name: new FormData(e.target).get('name'), draft: true }); d.close(); await load(); openSaved(out.id); }
      catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); e.submitter.disabled = false; }
    });
  }

  /** Agregar criaturas desde la biblioteca de la campaña (SRD, La Cripta y las propias) o a mano. Entran ocultas. */
  function openAddCreature(saved, after) {
    const CS = window.CreatureSheet;
    const d = st.shared.dialog('Agregar criatura', `
      <div class="addc">
        <form class="addc__filters" data-f="filters" role="search" aria-label="Buscar en la biblioteca">
          <label class="addc__q">Buscar<input name="q" type="search" maxlength="60" placeholder="Nombre o tipo…" autocomplete="off"></label>
          <label>Tipo<select name="type"><option value="">Todos</option>${CS.TYPES.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
          <label>Tamaño<select name="size"><option value="">Todos</option>${CS.SIZES.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
          <label>Entorno<select name="env"><option value="">Todos</option>${Object.entries(CS.ENVIRONMENTS).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
          <label>VD mín.<select name="crMin"><option value="">—</option>${CS.CRS.map((c) => `<option>${c}</option>`).join('')}</select></label>
          <label>VD máx.<select name="crMax"><option value="">—</option>${CS.CRS.map((c) => `<option>${c}</option>`).join('')}</select></label>
          <label>Origen<select name="origin"><option value="">Todos</option><option value="campaign">De la campaña</option><option value="shared">Compartidas</option><option value="srd">SRD 5.1</option><option value="cripta">La Cripta</option></select></label>
        </form>
        <ul class="addc__list" data-list aria-live="polite"><li class="mesa-empty">Cargando…</li></ul>
        <div class="addc__pick" data-pick hidden></div>
        <form class="condd" data-f="add">
          <p class="mesa-note" data-picked>Elegí una criatura de la lista o cargá una a mano.</p>
          <div class="condd__row">
            <label>Nombre en el combate <input name="name" maxlength="60" required></label>
            <label>Cantidad <input name="count" type="number" min="1" max="20" value="1"></label>
          </div>
          <div class="condd__row">
            <label>Puntos de golpe <input name="hpMax" type="number" min="1" max="9999" value="10" required></label>
            <label>CA <input name="ac" type="number" min="0" max="40" value="12"></label>
            <label>Mod. de iniciativa <input name="initMod" type="number" min="-10" max="20" value="0"></label>
            <label>Velocidad (pies) <input name="speed" type="number" min="0" max="300" value="30"></label>
          </div>
          <label class="camp-switch"><input type="checkbox" name="hidden" checked><span>Oculta para los jugadores (se revela desde su ficha)</span></label>
          <label class="camp-switch" data-rollhp hidden><input type="checkbox" name="rollHp"><span>Tirar los puntos de golpe de cada una</span></label>
          <label>Notas para el DM <span class="mesa-hint">(opcional)</span><input name="notes" maxlength="500"></label>
          <p class="res__err" data-err role="alert"></p>
          <div class="hpd__btns"><button class="hpd__b">Agregar al combate</button></div>
        </form>
      </div>`, { wide: true });
    const ff = d.querySelector('[data-f="filters"]');
    const form = d.querySelector('[data-f="add"]');
    const listEl = d.querySelector('[data-list]');
    const pickEl = d.querySelector('[data-pick]');
    let picked = null, items = [], timer = null, seq = 0;

    async function search() {
      const my = ++seq;
      const f = Object.fromEntries(new FormData(ff));
      try {
        const r = await A.creatures(st.ref, f);
        if (my !== seq) return;
        items = r.items;
        listEl.innerHTML = items.length ? items.slice(0, 80).map((m) => `
          <li><button type="button" class="addc__item ${picked?.ref === m.ref ? 'is-on' : ''}" data-ref="${esc(m.ref)}" aria-pressed="${picked?.ref === m.ref}">
            <span class="addc__name">${esc(m.name)}</span>
            <span class="addc__meta">VD ${esc(m.cr)} · ${esc(m.type)} ${esc(m.size.toLowerCase())} · CA ${m.ac} · PG ${m.hp}</span>
            <span class="addc__src">${esc(m.origin === 'campaign' ? 'Campaña' : m.origin === 'shared' ? 'Compartida' : m.origin === 'cripta' ? 'La Cripta' : 'SRD 5.1')}</span>
          </button></li>`).join('') + (items.length > 80 ? `<li class="mesa-empty">Y ${items.length - 80} más: afiná la búsqueda.</li>` : '')
          : '<li class="mesa-empty">Ninguna criatura coincide.</li>';
      } catch (ex) { listEl.innerHTML = `<li class="mesa-empty">${esc(errText(ex))}</li>`; }
    }
    ff.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 200); });
    ff.addEventListener('submit', (e) => e.preventDefault());
    listEl.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ref]');
      if (!b) return;
      try {
        const full = await A.creature(st.ref, b.dataset.ref);
        picked = full;
        const x = full.data;
        form.elements.name.value = x.name; form.elements.hpMax.value = x.hp; form.elements.ac.value = x.ac;
        form.elements.initMod.value = full.initMod; form.elements.speed.value = x.speed.walk || 0;
        d.querySelector('[data-rollhp]').hidden = !x.hpDice;
        d.querySelector('[data-picked]').innerHTML = `Elegida: <strong>${esc(x.name)}</strong> (VD ${esc(x.cr)}). Su ficha completa se copia al combate; lo que cambies ahí no toca la biblioteca. <button type="button" class="mesa-link" data-x="toggle-sheet">Ver ficha</button>`;
        pickEl.innerHTML = CS.html(full);
        pickEl.hidden = true;
        listEl.querySelectorAll('.addc__item').forEach((y) => { const on = y.dataset.ref === full.ref; y.classList.toggle('is-on', on); y.setAttribute('aria-pressed', String(on)); });
      } catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); }
    });
    d.addEventListener('click', (e) => {
      if (e.target.closest('[data-x="toggle-sheet"]')) pickEl.hidden = !pickEl.hidden;
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      e.submitter.disabled = true;
      try {
        await A.combatAdd(st.ref, {
          kind: 'CRIATURA', encounterId: saved, creatureRef: picked?.ref, name: f.get('name'), count: Number(f.get('count')), hpMax: Number(f.get('hpMax')), ac: Number(f.get('ac')),
          initMod: Number(f.get('initMod')), speed: Number(f.get('speed')), hidden: f.get('hidden') === 'on', rollHp: f.get('rollHp') === 'on', notes: f.get('notes') || undefined
        });
        d.close(); toast(f.get('hidden') === 'on' ? 'Criatura agregada (oculta para los jugadores).' : 'Criatura agregada.'); await load(); after?.();
      } catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); e.submitter.disabled = false; }
    });
    search();
  }

  function openAddPc() {
    const av = st.combat.available || [];
    const d = st.shared.dialog('Agregar personaje', `
      <ul class="cx-list">${av.map((p) => `<li><button type="button" class="cx" data-link="${esc(p.linkId)}"><span class="cx__name">${esc(p.name)}</span><span class="cx__meta">${esc(p.player)}</span></button></li>`).join('')}</ul>
      <p class="res__err" data-err role="alert"></p>`);
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-link]');
      if (!b) return;
      b.disabled = true;
      try { await A.combatAdd(st.ref, { kind: 'PJ', linkId: b.dataset.link }); d.close(); await load(); } catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); b.disabled = false; }
    });
  }

  /** Detalle de un participante: el DM lo maneja; los jugadores ven sus condiciones. */
  function openCombatant(cb) {
    const opt = st.data.options;
    const fx = (cb.conditions || []).map((x) => `<li><strong>${esc(x.name)}</strong>${opt.effects[x.id] ? `: ${esc(opt.effects[x.id].text)}` : ''}${x.rounds ? ` · ${x.rounds} ${x.rounds === 1 ? 'ronda' : 'rondas'}` : ''}${x.removal === 'salvacion' && x.save ? ` · ${esc(x.save)}` : ''}${x.source ? ` · por ${esc(x.source)}` : ''}</li>`).join('');
    const ir = cb.initRoll;
    const initInfo = ir ? `${ir.manual ? 'Fijada por el DM' : `d20 ${ir.die ?? '?'} ${ir.mod >= 0 ? '+' : '−'} ${Math.abs(ir.mod ?? 0)}`} = <strong>${ir.total}</strong>${ir.tie ? ` · desempate: ${esc(opt.settings.tiebreak[ir.tie.by] || ir.tie.by)}${ir.tie.value != null ? ` (${ir.tie.value})` : ''}` : ''}` : cb.rolled ? 'Oculta' : 'Sin tirar';
    const dm = isDm();
    const c = st.combat;
    const idx = c.combatants.findIndex((x) => x.id === cb.id);
    const d = st.shared.dialog(cb.name, `
      <dl class="cxt__dl">
        <dt>Tipo</dt><dd>${cb.kind === 'PJ' ? `Personaje${cb.player ? ` de ${esc(cb.player)}` : ''}` : 'Criatura'}${cb.data?.source && cb.data.source !== 'dm' ? ` · ${esc(cb.data.source)}${cb.data.license ? ` (${esc(cb.data.license)})` : ''}` : ''}</dd>
        <dt>Iniciativa</dt><dd>${initInfo}</dd>
        ${cb.hp ? `<dt>Vida</dt><dd>${cb.hp.current} / ${cb.hp.max}${cb.hp.temp ? ` (+${cb.hp.temp})` : ''}</dd>` : cb.life ? `<dt>Vida</dt><dd>${esc(cb.life.label)}</dd>` : ''}
        ${cb.ac != null ? `<dt>CA</dt><dd>${cb.ac}</dd>` : ''}
        ${cb.turn ? `<dt>Turno</dt><dd>${ECON.map(([k, l]) => `${l}: ${cb.turn[k] ? 'utilizada' : 'disponible'}`).join(' · ')} · movimiento ${cb.turn.move} pies</dd>` : ''}
        ${dm && cb.data?.notes ? `<dt>Notas</dt><dd>${esc(cb.data.notes)}</dd>` : ''}
      </dl>
      ${fx ? `<h3 class="mesa-h3">Condiciones</h3><ul class="econ-warn">${fx}</ul>` : ''}
      ${dm && cb.kind === 'CRIATURA' ? `
      <section class="mc-sheet" aria-label="Ficha de la criatura">
        ${cb.data?.sheet ? `
        <div class="mc-sheet__bar">
          <label>Tirada<select data-rmode><option value="normal">Normal</option><option value="ventaja">Con ventaja</option><option value="desventaja">Con desventaja</option></select></label>
          <label>La ven<select data-rvis><option value="DM">Solo el DM</option><option value="PUBLICA">Todos${cb.hidden ? ' (sin el nombre)' : ''}</option></select></label>
        </div>
        ${quickHtml(cb)}
        <ul class="mc-sheet__rolls" data-rolls aria-live="polite"></ul>
        <details><summary>Ficha completa</summary><div data-sheet>${window.CreatureSheet.html({ data: cb.data.sheet, source: cb.data.source, license: cb.data.license, attribution: cb.data.attribution }, { roll: true })}</div></details>` : cb.creatureRef ? '<p class="mesa-note" data-libsheet>Cargando la ficha de la biblioteca…</p>' : '<p class="mesa-note">Criatura cargada a mano: no tiene ficha. Podés armarle una en Campaña → Biblioteca → Criaturas.</p>'}
      </section>` : ''}
      ${dm ? `
      <div class="hpd__btns">
        ${idx > 0 ? '<button type="button" class="hpd__b" data-x="up">↑ Subir</button>' : ''}
        ${idx < c.combatants.length - 1 ? '<button type="button" class="hpd__b" data-x="down">↓ Bajar</button>' : ''}
        ${c.status === 'ACTIVO' && !cb.current ? '<button type="button" class="hpd__b" data-x="goto">Darle el turno</button>' : ''}
        ${cb.kind === 'CRIATURA' ? `<button type="button" class="hpd__b" data-x="hide">${cb.hidden ? 'Revelar' : 'Ocultar'}</button>` : ''}
        <button type="button" class="hpd__b" data-x="reroll">${cb.rolled ? 'Volver a tirar iniciativa' : 'Tirar iniciativa'}</button>
        <button type="button" class="hpd__b hpd__b--dmg" data-x="remove">Retirar del combate</button>
      </div>
      <form class="condd" data-f="init"><div class="condd__row">
        <label>Fijar iniciativa <input name="initiative" type="number" min="-10" max="50" value="${cb.initiative ?? ''}"></label>
        <label>Modificador <input name="initMod" type="number" min="-10" max="20" value="${cb.initMod ?? 0}"></label>
      </div><div class="hpd__btns"><button class="hpd__b">Guardar iniciativa</button></div></form>
      ${cb.turn ? `<fieldset class="condd"><legend>Corregir el turno</legend>${ECON.map(([k, l]) => `<label class="camp-switch"><input type="checkbox" data-econ="${k}" ${cb.turn[k] ? 'checked' : ''}><span>${l} utilizada</span></label>`).join('')}</fieldset>` : ''}
      ${cb.kind === 'CRIATURA' ? `
      <form class="hpd" data-f="hp">
        <label>Cantidad <input name="amount" type="number" min="0" max="9999" inputmode="numeric"></label>
        <div class="hpd__btns"><button class="hpd__b hpd__b--dmg" value="damage">Daño</button><button class="hpd__b hpd__b--heal" value="heal">Curar</button><button class="hpd__b" value="set">Fijar</button></div>
      </form>
      <button type="button" class="hpd__b" data-x="conds">Condiciones…</button>` : '<p class="mesa-note">La vida y las condiciones de los personajes se cambian desde su tarjeta.</p>'}` : ''}
      <p class="res__err" data-err role="alert"></p>`, { wide: dm });
    // Criaturas agregadas antes de la Etapa 5: su ficha se muestra desde la biblioteca (sin tiradas)
    const lib = d.querySelector('[data-libsheet]');
    if (lib) A.creature(st.ref, cb.creatureRef).then((full) => { lib.outerHTML = window.CreatureSheet.html(full); }).catch(() => { lib.textContent = 'No se pudo cargar la ficha.'; });
    const err = d.querySelector('[data-err]');
    const run = async (fn) => { try { await fn(); await load(); return true; } catch (ex) { err.textContent = errText(ex); return false; } };
    d.addEventListener('click', async (e) => {
      const tab = e.target.closest('[data-qk]');
      if (tab) {
        d.querySelectorAll('[data-qk]').forEach((x) => x.setAttribute('aria-pressed', String(x === tab)));
        d.querySelectorAll('[data-qkl]').forEach((x) => { x.hidden = x.dataset.qkl !== tab.dataset.qk; });
        return;
      }
      const h = e.target.closest('[data-horde]');
      if (h) { h.disabled = true; try { await horde(cb, h.dataset.horde, d); } catch (ex) { err.textContent = errText(ex); } h.disabled = false; return; }
      const rbtn = e.target.closest('[data-cr-roll]');
      if (rbtn) {
        rbtn.disabled = true;
        try {
          const spec = JSON.parse(rbtn.dataset.crRoll);
          const r = await A.combatRoll(st.ref, cb.id, { ...spec, mode: d.querySelector('[data-rmode]').value, visibility: d.querySelector('[data-rvis]').value });
          const out = d.querySelector('[data-rolls]');
          out.insertAdjacentHTML('afterbegin', r.rolls.map((x) => `<li class="mc-roll ${x.context?.crit ? 'is-crit' : ''} ${x.context?.fumble ? 'is-fumble' : ''}"><span class="mc-roll__label">${esc(x.label.split(' · ').slice(1).join(' · ') || x.label)}</span><span class="mc-roll__f">${esc(x.formula)}${x.terms.filter((t) => t.results).map((t) => ` [${t.results.join(', ')}]`).join('')}</span><strong class="mc-roll__t">${x.total}</strong>${x.context?.types ? `<small>${esc(x.context.types.join(' + '))}</small>` : ''}</li>`).join(''));
          while (out.children.length > 6) out.lastElementChild.remove();
        } catch (ex) { err.textContent = errText(ex); }
        rbtn.disabled = false;
        return;
      }
      const b = e.target.closest('[data-x]');
      if (!b) return;
      b.disabled = true;
      const x = b.dataset.x;
      if (x === 'up' || x === 'down') {
        const ids = c.combatants.map((y) => y.id);
        const j = idx + (x === 'up' ? -1 : 1);
        [ids[idx], ids[j]] = [ids[j], ids[idx]];
        if (await run(() => A.combatOrder(st.ref, ids))) d.close();
      } else if (x === 'goto') { if (await run(() => A.combatTurn(st.ref, { op: 'goto', id: cb.id }))) d.close(); }
      else if (x === 'hide') { if (await run(() => A.combatEdit(st.ref, cb.id, { hidden: !cb.hidden }))) d.close(); }
      else if (x === 'reroll') { if (await run(() => A.combatInitiative(st.ref, cb.id))) d.close(); }
      else if (x === 'remove') {
        if (!confirm(`¿Retirar a ${cb.name} del combate?`)) { b.disabled = false; return; }
        if (await run(() => A.combatRemove(st.ref, cb.id))) d.close();
      } else if (x === 'conds') { d.close(); openCreatureConditions(cb); }
      b.disabled = false;
    });
    d.addEventListener('change', async (e) => {
      const k = e.target.dataset?.econ;
      if (k) await run(() => A.combatTurnUse(st.ref, cb.id, { [k]: e.target.checked }));
    });
    d.querySelector('[data-f="init"]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const data = { initMod: Number(f.get('initMod')) };
      if (f.get('initiative') !== '') data.initiative = Number(f.get('initiative'));
      if (await run(() => A.combatEdit(st.ref, cb.id, data))) d.close();
    });
    d.querySelector('[data-f="hp"]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const amount = Number(new FormData(e.target).get('amount'));
      if (!Number.isInteger(amount) || amount < 0) { err.textContent = 'Poné una cantidad entera.'; return; }
      if (await run(() => A.combatHp(st.ref, cb.id, e.submitter.value, amount))) d.close();
    });
  }

  /** Formulario de condiciones con duración, origen y forma de eliminación (también lo usa la tarjeta del PJ). */
  function conditionsForm(have) {
    const opt = st.data?.options;
    const map = new Map((have || []).map((x) => [x.id, x]));
    const custom = (have || []).filter((x) => x.id.startsWith('custom:'));
    return `
      <fieldset><legend class="sr-only">Condiciones</legend>
        <div class="condd__grid">${Object.entries(opt.conditions).map(([id, name]) => `<label class="condd__opt" title="${esc(opt.effects[id]?.text || '')}"><input type="checkbox" name="c" value="${id}" ${map.has(id) ? 'checked' : ''}> ${esc(name)}${map.get(id)?.rounds ? ` <small>(${map.get(id).rounds}r)</small>` : ''}</label>`).join('')}
        ${custom.map((x) => `<label class="condd__opt"><input type="checkbox" name="c" value="${esc(x.id)}" checked> ${esc(x.name)}</label>`).join('')}</div>
      </fieldset>
      <label>Otra condición <span class="mesa-hint">(personalizada)</span><input name="custom" maxlength="30" placeholder="Ej.: Maldito"></label>
      <p class="mesa-note">Para las condiciones nuevas:</p>
      <div class="condd__row">
        <label>Se quita <select name="removal">${Object.entries(opt.removals).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
        <label>Rondas <input name="rounds" type="number" min="1" max="100"></label>
        <label>Salvación <input name="save" maxlength="60" placeholder="SAB CD 13 al final del turno"></label>
        <label>Origen <input name="source" maxlength="60" placeholder="Ej.: veneno de araña"></label>
      </div>`;
  }
  function readConditions(form, have) {
    const f = new FormData(form);
    const map = new Map((have || []).map((x) => [x.id, x]));
    const ids = f.getAll('c');
    const extra = String(f.get('custom') || '').trim();
    if (extra) ids.push(`custom:${extra}`);
    const fresh = { removal: f.get('removal'), rounds: Number(f.get('rounds')) || undefined, save: String(f.get('save') || '').trim() || undefined, source: String(f.get('source') || '').trim() || undefined };
    return ids.map((id) => map.get(id) || { id, ...fresh });
  }

  function openCreatureConditions(cb) {
    const d = st.shared.dialog(`Condiciones de ${cb.name}`, `<form class="condd">${conditionsForm(cb.conditions)}<p class="res__err" data-err role="alert"></p><div class="hpd__btns"><button class="hpd__b">Guardar</button></div></form>`, { wide: true });
    d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      e.submitter.disabled = true;
      try { await A.combatConditions(st.ref, cb.id, readConditions(e.target, cb.conditions)); d.close(); await load(); }
      catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); e.submitter.disabled = false; }
    });
  }

  // ─────────────── DM: aprobación ───────────────

  function openReview() {
    st.reviewDlg = st.shared.dialog('Acciones por revisar', '<div data-review></div>', { wide: true });
    st.reviewDlg.addEventListener('close', () => { st.reviewDlg = null; });
    st.reviewDlg.addEventListener('submit', onReview);
    renderReview();
  }

  function renderReview() {
    const box = st.reviewDlg?.querySelector('[data-review]');
    if (!box) return;
    const list = st.combat?.actions || [];
    box.innerHTML = list.length ? list.map((a) => `
      <form class="rv" data-id="${a.id}">
        <p class="rv__head"><span class="turn-act--${a.status.toLowerCase()}">${STATUS[a.status][0]} ${STATUS[a.status][1]}</span> · ronda ${a.round} · ${new Date(a.at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</p>
        <dl class="cxt__dl">
          <dt>Jugador</dt><dd>${esc(a.player)}</dd>
          <dt>Personaje</dt><dd>${esc(a.character)}</dd>
          <dt>Acción</dt><dd>${esc(a.label)} <span class="mesa-hint">(${esc({ action: 'acción', bonus: 'adicional', reaction: 'reacción' }[a.category] || 'especial')})</span></dd>
          ${a.payload?.target ? `<dt>Objetivo</dt><dd>${esc(a.payload.target)}</dd>` : ''}
          <dt>Tiradas</dt><dd>${(a.payload?.results || []).map((r) => `${esc(r.label)}: <strong>${r.total}</strong>`).join(' · ') || 'Sin tiradas'}</dd>
          <dt>Recursos</dt><dd>${(a.payload?.spent || []).map(esc).join(' · ') || 'Ninguno'}</dd>
          ${a.payload?.warnings?.length ? `<dt>Condiciones</dt><dd>⚠ ${a.payload.warnings.map(esc).join(', ')}</dd>` : ''}
          ${a.dmNote ? `<dt>Nota</dt><dd>${esc(a.dmNote)}</dd>` : ''}
        </dl>
        <div class="condd__row">
          <label>Observación <input name="note" maxlength="300" placeholder="Opcional"></label>
          <label>Corregir resultado <input name="total" type="number" min="-999" max="9999" placeholder="${(a.payload?.results || [])[0]?.total ?? ''}"></label>
        </div>
        <div class="hpd__btns">
          <button class="hpd__b hpd__b--heal" value="APROBADA">✔ Aprobar</button>
          <button class="hpd__b" value="CORREGIR">↺ Pedir corrección</button>
          <button class="hpd__b hpd__b--dmg" value="RECHAZADA">✕ Rechazar</button>
        </div>
        <p class="mesa-note">Rechazar o pedir corrección devuelve los recursos gastados y libera la acción del turno.</p>
        <p class="res__err" data-err role="alert"></p>
      </form>`).join('') : '<p class="mesa-empty">No hay acciones esperando revisión.</p>';
  }

  async function onReview(e) {
    e.preventDefault();
    const form = e.target.closest('form[data-id]');
    if (!form) return;
    const f = new FormData(form);
    e.submitter.disabled = true;
    try {
      await A.combatReview(st.ref, form.dataset.id, { decision: e.submitter.value, note: f.get('note') || undefined, total: f.get('total') === '' ? undefined : Number(f.get('total')) });
      await load();
    } catch (ex) { form.querySelector('[data-err]').textContent = errText(ex); e.submitter.disabled = false; }
  }

  function openMine() {
    const d = st.shared.dialog('Mis acciones en el combate', `<ul class="turn-acts">${st.combat.actions.map(actLine).join('') || '<li class="mesa-empty">Todavía no hiciste acciones.</li>'}</ul>`);
    return d;
  }

  // ─────────────── Eventos ───────────────

  function bind() {
    $('mesaCombat').addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b || st.busy) return;
      if (b.dataset.grp) return groupDo(b.dataset.grp, b.dataset.id);
      if (b.dataset.edit) return openSaved(b.dataset.edit);
      if (b.dataset.use) { st.busy = true; try { await A.combatUse(st.ref, b.dataset.use); await load(); toast('Listo: tocá «Activar turnos» cuando empiece.'); } catch (ex) { toast(errText(ex), 'error'); } finally { st.busy = false; } return; }
      if (b.dataset.cb) return openCombatant(cbOf(b.dataset.cb));
      const run = async (fn, ok) => {
        st.busy = true; b.disabled = true;
        try { await fn(); if (ok) toast(ok); await load(); } catch (ex) { toast(errText(ex), 'error'); } finally { st.busy = false; b.disabled = false; }
      };
      if (b.dataset.hide) { const cb = cbOf(b.dataset.hide); return run(() => A.combatEdit(st.ref, cb.id, { hidden: !cb.hidden }), cb.hidden ? `${cb.name} ya es visible.` : `${cb.name} quedó oculta.`); }
      if (b.dataset.play) return st.shared.select(b.dataset.play);
      if (b.dataset.remove) { const cb = cbOf(b.dataset.remove); return confirm(`¿Sacar a ${cb.name} del combate?`) ? run(() => A.combatRemove(st.ref, cb.id), 'Fuera del combate.') : undefined; }
      if (b.dataset.roll) return run(() => A.combatInitiative(st.ref, b.dataset.roll), 'Iniciativa tirada.');
      if (b.dataset.turn) return run(() => A.combatTurn(st.ref, { op: b.dataset.turn }));
      const x = b.dataset.do;
      if (x === 'keep') { const name = prompt('Nombre para guardarlo', st.combat.name); return name ? run(() => A.combatSave(st.ref, { name }), 'Combate guardado en «Preparados».') : undefined; }
      if (x === 'create') return openCreate();
      if (x === 'begin') return run(() => A.combatCreate(st.ref, { name: 'Combate', rollAll: true }), 'Combate iniciado: iniciativas tiradas.');
      if (x === 'add') return openAddCreature();
      if (x === 'addpc') return openAddPc();
      if (x === 'turn') return openTurn();
      if (x === 'review') return openReview();
      if (x === 'mine') return openMine();
      if (x === 'start') return run(() => A.combatStart(st.ref), '¡Turnos activados!');
      if (x === 'end') {
        if (!confirm(st.combat.status === 'ACTIVO' ? '¿Terminar el combate?' : '¿Descartar este combate?')) return;
        return run(() => A.combatEnd(st.ref));
      }
    });
  }

  window.MesaCombat = {
    /** shared: { ref, dialog, select(linkId), onChange() } */
    init(shared) { st.shared = shared; st.ref = shared.ref; st.cards = shared.cards; bind(); return load(); },
    refresh: load,
    /** linkId del PJ que tiene el turno (para marcar su tarjeta). */
    turnLinkId: () => current()?.linkId || null,
    inCombat: () => st.combat?.status === 'ACTIVO',
    conditionsForm, readConditions,
    hasOptions: () => !!st.data
  };
})();
