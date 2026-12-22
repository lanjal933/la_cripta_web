// pages/mesa.html — Consola de acciones del personaje (Etapa 2).
// Pestañas: Dados · Acciones · Adicionales · Reacciones · Objetos · Conjuros · Rasgos · Recursos.
// La consola la arma el servidor (/console) y todo uso pasa por /act: acá solo se muestra y se elige.
(function () {
  const A = window.CampaignsApi;
  const { esc, toast } = window.CriptaUI;
  const $ = (id) => document.getElementById(id);
  const catIcon = (path) => (/^[a-z0-9-]+\/[a-z0-9-]+$/.test(path || '') ? `<img class="cx-ico" src="../images/icons/${path}.svg" alt="" width="18" height="18" loading="lazy">` : '');
  // Íconos por defecto: los rasgos y conjuros sin ícono propio muestran uno según su escuela
  const SCHOOL_ICON = { Abjuración: 'delapouite/healing-shield', Adivinación: 'delapouite/all-seeing-eye', Conjuración: 'delapouite/magic-hat', Encantamiento: 'lorc/fairy-wand', Evocación: 'lorc/fire-breath', Ilusión: 'delapouite/bottled-shadow', Nigromancia: 'delapouite/skull-staff', Transmutación: 'delapouite/magic-potion' };
  const icon = (it) => (window.CriptaItemIcons ? window.CriptaItemIcons.iconFor(it) : '');

  const TABS = [
    ['dice', 'Dados'], ['checks', 'Pruebas'], ['action', 'Acciones'], ['bonus', 'Adicionales'], ['reaction', 'Reacciones'],
    ['items', 'Objetos'], ['spells', 'Conjuros'], ['traits', 'Rasgos'], ['resources', 'Recursos']
  ];
  const TAG = { action: 'Acción', bonus: 'Acción adicional', reaction: 'Reacción', passive: 'Pasivo', special: 'Especial', free: 'Sin acción' };
  const RARITY = { comun: 'Común', 'poco-comun': 'Poco común', rara: 'Rara', 'muy-rara': 'Muy rara', legendaria: 'Legendaria', artefacto: 'Artefacto' };
  const ABIL = { FUE: 'Fuerza', DES: 'Destreza', CON: 'Constitución', INT: 'Inteligencia', SAB: 'Sabiduría', CAR: 'Carisma' };

  const st = { shared: null, ref: '', linkId: null, con: null, tab: 'dice', loading: false, err: '', seq: 0, pending: null, mode: null, vis: '', last: null };
  const PANEL_OF = { checks: 'checks', items: 'items', spells: 'spells', traits: 'traits', resources: 'resources' };
  /** Pestañas que este usuario tiene disponibles, según lo que configuró el DM. */
  function tabsFor() {
    const s = st.shared?.settings?.();
    const dm = st.shared?.isDm?.();
    return TABS.filter(([id]) => dm || !s || (id === 'dice' ? s.freeRolls : s.panels[PANEL_OF[id]] !== false));
  }

  // ─────────────── Ventaja y desventaja ───────────────

  const MODES = [['desventaja', 'Desventaja'], ['normal', 'Normal'], ['ventaja', 'Ventaja']];
  /** Lo que sugieren las condiciones del PJ para un ataque o una prueba. Si hay de las dos, se anulan. */
  function suggested(kind) {
    const fx = window.CriptaTable.CONDITION_EFFECTS || {};
    const hits = (st.con?.conditionWarnings || []).map((w) => ({ name: w.name, way: kind === 'attack' ? fx[w.id]?.attack : ['envenenado', 'asustado'].includes(w.id) ? 'desventaja' : null })).filter((x) => x.way);
    const ways = [...new Set(hits.map((x) => x.way))];
    return ways.length === 1 ? { mode: ways[0], why: hits.map((x) => x.name).join(', ') } : { mode: 'normal', why: '' };
  }
  const modeSelect = (name, value) => `<select name="${name}" data-mode>${MODES.map(([v, l]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${l}</option>`).join('')}</select>`;

  function paneChecks() {
    const list = st.con.checks || [];
    if (!list.length) return '<p class="mesa-empty">Esta ficha no tiene características cargadas.</p>';
    const s = suggested('check');
    const groups = new Map();
    list.forEach((c, i) => groups.set(c.group, [...(groups.get(c.group) || []), { ...c, i }]));
    return `
      <div class="mesa-builder__row">
        <label class="mesa-field">Tirada ${modeSelect('mode', st.mode || s.mode)}</label>
        <label class="mesa-field">Visibilidad <select data-vis>${st.shared.visOptions()}</select></label>
      </div>
      ${s.why ? `<p class="mesa-note">Sugerido: desventaja por ${esc(s.why)}.</p>` : ''}
      <div class="chk-last" role="status">${st.last ? rollResultHtml(st.last) : ''}</div>
      ${[...groups].map(([g, cs]) => `<h3 class="cx-group">${esc(g)}</h3><ul class="chk-list">${cs.map((c) => `
        <li><button type="button" class="chk ${c.proficient ? 'is-prof' : ''}" data-check="${c.i}"><span>${esc(c.label)}</span><strong>${c.mod >= 0 ? '+' : ''}${c.mod}</strong></button></li>`).join('')}</ul>`).join('')}
      <p class="mesa-note">Las pruebas no gastan tu acción. Las marcadas tienen competencia.</p>`;
  }

  async function rollCheck(btn) {
    const c = st.con.checks[Number(btn.dataset.check)];
    const box = btn.closest('[data-box]');
    btn.disabled = true;
    try {
      const r = await A.roll(st.ref, {
        formula: `1d20${c.mod >= 0 ? '+' : ''}${c.mod}`, label: c.label, linkId: st.linkId, kind: 'prueba',
        mode: box?.querySelector('[data-mode]').value || st.mode || suggested('check').mode, visibility: box?.querySelector('[data-vis]').value || $('mesaVis').value
      });
      st.last = r;
      st.mode = null; // la ventaja vale para una sola tirada
      st.shared.pushRolls([r]);
      render();
      st.section?.d.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (ex) { toast(errText(ex), 'error'); btn.disabled = false; }
  }
  const ECON_LABEL = { action: 'acción', bonus: 'acción adicional', reaction: 'reacción' };

  /** Combate: estado del casillero que consume esta entrada y avisos de condiciones. */
  function combatNote(e) {
    const cb = st.con?.combat;
    if (!cb?.inCombat || !ECON_LABEL[e.cat]) return '';
    const used = cb.turn[e.cat];
    const notTurn = e.cat !== 'reaction' && !cb.isTurn;
    const warn = (cb.warnings?.[e.cat] || []).map((w) => `<li>${w.blocks ? '⛔' : '⚠'} <strong>${esc(w.name)}</strong>: ${esc(w.text)}</li>`).join('');
    const state = used ? `ya usaste tu ${ECON_LABEL[e.cat]}${e.cat === 'reaction' ? ' (vuelve al empezar tu turno)' : ' en este turno'}` : notTurn ? `no es tu turno (la ${ECON_LABEL[e.cat]} se usa en tu turno)` : `consume tu ${ECON_LABEL[e.cat]} (disponible)`;
    return `<div class="econ-warn" role="note"><p>⚔ Ronda ${cb.round}: ${state}.</p>${warn ? `<ul>${warn}</ul>` : ''}</div>`;
  }
  const noteBox = (e) => `<div data-note>${combatNote(e)}</div>`;
  function combatBlocked(e) {
    const cb = st.con?.combat;
    if (!cb?.inCombat || !ECON_LABEL[e.cat]) return '';
    if (cb.turn[e.cat]) return `Ya usaste tu ${ECON_LABEL[e.cat]}.`;
    if (e.cat !== 'reaction' && !cb.isTurn) return 'No es tu turno.';
    return '';
  }
  const errText = (e) => e?.message || 'Algo salió mal.';
  /** Texto de reglas: escapa y convierte **negrita** y saltos de línea. */
  const rich = (t) => esc(t || '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
  const resOf = (id) => st.con?.resources.find((r) => r.id === id);
  const entryOf = (id) => st.con?.entries.find((e) => e.id === id);

  function costText(e) {
    if (!e.cost) return '';
    if (e.cost.slot) return `Espacio de nivel ${e.cost.slot}+`;
    const r = resOf(e.cost.resource);
    return r ? `${r.name}: ${e.cost.pool ? 'puntos a elegir' : `−${e.cost.amount}`} (quedan ${r.current}/${r.max})` : '';
  }
  /** ¿Se puede pagar? Devuelve el motivo si no. */
  function blocked(e) {
    if (e.cost?.slot) {
      const sp = st.con.spells;
      const info = sp?.list.find((s) => s.entryId === e.id);
      if (info && !info.castable) return 'No está preparado.';
      if (!sp?.slots.some((s) => s.level >= e.cost.slot && s.available > 0) && !info?.ritual) return 'Sin espacios disponibles.';
    }
    if (e.cost?.resource) {
      const r = resOf(e.cost.resource);
      if (!r || r.current < 1) return `Sin usos de ${r ? r.name : 'ese recurso'}.`;
    }
    return '';
  }

  // ─────────────── Estructura ───────────────

  function renderTabs() {
    const c = st.con?.counts || {};
    const n = { action: c.action, bonus: c.bonus, reaction: c.reaction, items: st.con?.items.length, spells: st.con?.spells?.list.length, traits: st.con?.traits.length, resources: st.con?.resources.length };
    $('mesaTabs').innerHTML = tabsFor().map(([id, label]) => `
      <button type="button" role="tab" id="mtab-${id}" class="mtab" data-tab="${id}" aria-selected="${st.tab === id}" aria-controls="${id === 'dice' ? 'mesaPaneDice' : 'mesaPane'}" tabindex="${st.tab === id ? 0 : -1}">
        ${label}${id !== 'dice' && n[id] ? ` <span class="mtab__n">${n[id]}</span>` : ''}
      </button>`).join('');
  }

  function render() {
    if (st.tab !== 'home' && !tabsFor().some(([id]) => id === st.tab)) st.tab = 'home';
    renderTabs();
    drawSection();
    const dice = st.tab === 'dice';
    $('mesaPaneDice').hidden = !dice;
    $('mesaPane').hidden = dice || st.tab === 'home';
    window.MesaSimple?.sync();
    if (st.tab === 'home') return;
    $('mesaPane').setAttribute('aria-labelledby', `mtab-${st.tab}`);
    if (dice) return;
    const box = $('mesaPane');
    if (!st.linkId) { box.innerHTML = '<p class="mesa-empty">Elegí un personaje: tocá su retrato o «Usar este personaje» para ver sus acciones.</p>'; return; }
    if (st.loading && !st.con) { box.innerHTML = '<p class="mesa-empty" role="status">Cargando la consola…</p>'; return; }
    if (st.err) { box.innerHTML = `<p class="mesa-empty" role="alert">${esc(st.err)}</p>`; return; }
    if (st.con.legacy) { box.innerHTML = '<p class="mesa-empty">Esta ficha es del formato anterior: actualizala desde Personajes para usar la consola.</p>'; return; }
    const head = `<p class="cx-who">Consola de <strong>${esc(st.con.character.name)}</strong></p>`;
    box.innerHTML = head + preview(st.tab);
  }

  /** El modal de lectura: imagen, etiquetas, datos, texto completo y la acción principal. */
  function infoDialog({ name, art, tags = [], rows = [], text = '', extra = '', actions = [] }) {
    const d = st.shared.dialog(name, `
      <div class="info">
        <span class="info__art" aria-hidden="true">${art}</span>
        <p class="info__tags">${tags.filter(Boolean).map((t) => `<span>${esc(t)}</span>`).join('')}</p>
      </div>
      ${rows.filter(([, v]) => v).length ? `<dl class="info__dl">${rows.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
      <p class="info__text">${rich(text) || '<span class="mesa-note">Sin descripción.</span>'}</p>
      ${extra}
      ${actions.length ? `<div class="info__acts">${actions.map((a, i) => `<button type="button" class="mesa-roll" data-act="${i}" ${a.off ? `disabled title="${esc(a.off)}"` : ''}>${esc(a.label)}</button>`).join('')}</div>` : ''}`);
    d.classList.add('mesa-dlg--info');
    d.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-act]');
      if (b) { d.close(); actions[Number(b.dataset.act)].run(); }
    });
  }

  const artOf = (path, fallback) => catIcon(path) || `<b>${esc(fallback.charAt(0).toUpperCase())}</b>`;

  /** «Ver más» de cualquier cosa de la ficha: conjuro, arma, objeto, rasgo o acción. */
  function openMore(ref) {
    const [kind, ...rest] = ref.split(':');
    const id = rest.join(':');
    if (kind === 'item') return openItem(st.con.items[Number(id)]);
    if (kind === 'spell') return openSpell(st.con.spells.list.find((s) => s.entryId === id));
    if (kind === 'trait') return openTrait(st.con.traits.find((t) => t.id === id));
    const e = entryOf(id);
    if (!e) return;
    const spell = st.con.spells?.list.find((s) => s.entryId === id);
    if (spell) return openSpell(spell);
    const i = st.con.items.findIndex((it) => it.actions.includes(id));
    if (i >= 0) return openItem(st.con.items[i]);
    infoDialog({
      name: e.name, art: artOf(null, e.name), tags: [TAG[e.cat], e.source],
      rows: [['Tiradas', e.rolls.map((r) => `${r.label} ${r.formula}`).join(' · ')], ['Requisitos', e.requirements], ['Consume', e.cost ? costText(e) : '']],
      text: e.text, actions: [{ label: 'Usar', run: () => window.MesaConsole.open(e.id) }]
    });
  }

  function openSpell(s) {
    if (!s) return;
    const e = entryOf(s.entryId);
    infoDialog({
      name: s.name, art: artOf(s.icon || SCHOOL_ICON[s.school] || 'lorc/crystal-wand', s.name),
      tags: [s.level ? `Nivel ${s.level}` : 'Truco', s.school, s.conc ? 'Concentración' : '', s.ritual ? 'Ritual' : ''],
      rows: [['Lanzamiento', s.timeLabel], ['Alcance', s.range], ['Componentes', `${s.components || ''}${s.material ? ` (${s.material})` : ''}`], ['Duración', s.duration],
        ['Tirada', s.attack ? 'Ataque de conjuro' : s.save ? `Salvación de ${ABIL[s.save.ability] || s.save.ability} CD ${s.save.dc}` : '']],
      text: s.desc, extra: s.higher ? `<p class="info__text"><strong>A niveles superiores:</strong> ${rich(s.higher)}</p>` : '',
      actions: e ? [{ label: s.level ? 'Lanzar' : 'Usar truco', off: blocked(e), run: () => openEntry(e) }] : []
    });
  }

  function openTrait(t) {
    if (!t) return;
    infoDialog({
      name: t.name, art: artOf(t.icon || 'lorc/justice-star', t.name), tags: [t.activationLabel, t.group, t.author ? `${t.author} (DM)` : ''],
      rows: [['Usos', t.uses ? `${t.uses.current} de ${t.uses.max}` : ''], ['Recuperación', t.recovery], ['Requisitos', t.requirements], ['Consume', t.cost], ['Restricciones', t.restrictions]],
      text: t.text, extra: t.effect ? `<p class="info__text"><strong>Efecto:</strong> ${rich(t.effect)}</p>` : '',
      actions: t.entryId && entryOf(t.entryId) ? [{ label: 'Usar', run: () => openEntry(entryOf(t.entryId)) }] : []
    });
  }

  const SECTION = { action: 'Acciones', bonus: 'Adicionales', spells: 'Conjuros', checks: 'Pruebas', items: 'Mochila', traits: 'Rasgos', resources: 'Recursos' };
  const panelOk = (id) => tabsFor().some(([t]) => t === id);
  const usable = (cats) => st.con.entries.filter((e) => cats.includes(e.cat) && !e.hidden && !e.opens && (!e.spell || panelOk('spells')));
  const goLabel = (e) => (e.spell ? 'Lanzar' : e.rolls.length ? 'Tirar' : 'Usar');

  /** Una fila de la sección: qué es, «Detalles» y el botón que tira. */
  function row({ art, name, meta = '', more, entry }) {
    const why = entry ? blocked(entry) || (st.shared.isDm?.() ? '' : combatBlocked(entry)) : '';
    return `<li class="sx ${why ? 'is-off' : ''}">
      <span class="sx__art" aria-hidden="true">${art}</span>
      <span class="sx__body"><b>${esc(name)}</b><small>${meta}${why ? ` <em>${esc(why)}</em>` : ''}</small></span>
      <span class="sx__acts">${more ? `<button type="button" class="sx__info" data-more="${esc(more)}" aria-label="Detalles de ${esc(name)}">Detalles</button>` : ''}
        ${entry ? `<button type="button" class="sx__go" data-use="${esc(entry.id)}" ${why ? 'disabled' : ''} aria-label="${goLabel(entry)} ${esc(name)}">${goLabel(entry)}</button>` : ''}</span></li>`;
  }
  const entryRow = (e) => row({
    art: artOf(null, e.name), name: e.name, more: `entry:${e.id}`, entry: e,
    meta: [e.rolls.filter((r) => !r.optional).map((r) => esc(r.formula)).join(' · '), esc(costText(e))].filter(Boolean).join(' · ')
  });
  const group = (title, rows) => (rows.length ? `<h3 class="cx-group">${esc(title)}</h3><ul class="sx-list">${rows.join('')}</ul>` : '');

  function econLine(cats) {
    const cb = st.con.combat;
    if (!cb?.inCombat) return '';
    return `<p class="econ-line">⚔ Ronda ${cb.round}${cb.isTurn ? ' · tu turno' : ''}: ${cats.map((c) => `${ECON_LABEL[c]} <strong>${cb.turn[c] ? 'utilizada' : 'disponible'}</strong>`).join(' · ')}</p>`;
  }

  function sectionEntries(cat) {
    if (cat === 'action') {
      const list = usable(['action', 'free']);
      const groups = new Map();
      for (const e of list) {
        const g = e.source === 'Arma' ? 'Ataques' : e.spell ? 'Conjuros' : e.source;
        groups.set(g, [...(groups.get(g) || []), e]);
      }
      // los conjuros tienen su propia sección
      groups.delete('Conjuros');
      return econLine(['action']) + ([...groups].sort(([a], [b]) => (b === 'Ataques') - (a === 'Ataques')).map(([g, es]) => group(g, es.map(entryRow))).join('') || '<p class="mesa-empty">No hay acciones.</p>');
    }
    const bonus = usable(['bonus']), react = usable(['reaction']);
    return econLine(['bonus', 'reaction'])
      + group('Acciones adicionales', bonus.map(entryRow)) + group('Reacciones', react.map(entryRow))
      + (bonus.length + react.length ? '' : '<p class="mesa-empty">No tenés acciones adicionales ni reacciones.</p>');
  }

  function sectionItems() {
    if (!st.con.items.length) return '<p class="mesa-empty">Sin objetos.</p>';
    return `<ul class="sx-list">${st.con.items.map((it, i) => row({
      art: it.icon && /^https:/.test(it.icon) ? `<img src="${esc(it.icon)}" alt="">` : icon(it) || artOf(null, it.name),
      name: `${it.name}${it.qty > 1 ? ` ×${it.qty}` : ''}`, more: `item:${i}`, entry: it.actions.map(entryOf).find(Boolean),
      meta: [it.damage, it.rarity ? RARITY[it.rarity] || it.rarity : '', it.inHand ? 'En la mano' : it.equipped ? 'Equipado' : ''].filter(Boolean).map(esc).join(' · ')
    })).join('')}</ul>`;
  }

  function slotsHtml(sp) {
    if (!sp.slots.length) return '<p class="mesa-note">Sin espacios de conjuro.</p>';
    return `<ul class="cx-slots" aria-label="Espacios de conjuro">${sp.slots.map((s) => `
      <li class="cx-slot ${s.available ? '' : 'is-empty'}"><span class="cx-slot__lvl">Nivel ${s.level}${sp.pact ? ' (pacto)' : ''}</span>
        <span class="cx-slot__pips" aria-hidden="true">${'●'.repeat(s.available)}${'○'.repeat(s.used)}</span>
        <span class="cx-slot__n">${s.available} / ${s.total}</span></li>`).join('')}</ul>`;
  }

  function sectionSpells() {
    const sp = st.con.spells;
    if (!sp) return '<p class="mesa-empty">Este personaje no lanza conjuros.</p>';
    return `
      ${sp.dc != null ? `<p class="mesa-note">${esc(sp.ability || '')} · CD de salvación <strong>${sp.dc}</strong> · ataque de conjuro <strong>${sp.attack >= 0 ? '+' : ''}${sp.attack}</strong></p>` : ''}
      ${slotsHtml(sp)}
      ${[...new Set(sp.list.map((s) => s.level))].sort((a, b) => a - b).map((l) => group(l ? `Nivel ${l}` : 'Trucos', sp.list.filter((s) => s.level === l).map((s) => row({
        art: artOf(s.icon || SCHOOL_ICON[s.school] || 'lorc/crystal-wand', s.name), name: s.name, more: `spell:${s.entryId}`, entry: entryOf(s.entryId),
        meta: [s.timeLabel, s.range].filter(Boolean).map(esc).join(' · ')
      })))).join('')}
      <button type="button" class="hpd__b" data-spellbook>Buscar y filtrar</button>`;
  }

  function sectionTraits() {
    const groups = new Map();
    for (const t of panelOk('traits') ? st.con.traits : []) groups.set(t.group, [...(groups.get(t.group) || []), t]);
    return [...groups].map(([g, ts]) => group(g, ts.map((t) => row({
      art: artOf(t.icon || 'lorc/justice-star', t.name), name: t.name, more: `trait:${t.id}`, entry: t.entryId ? entryOf(t.entryId) : null,
      meta: `${esc(t.activationLabel)}${t.uses ? ` · ${t.uses.current}/${t.uses.max}` : ''}`
    })))).join('') + (panelOk('resources') ? `<h3 class="cx-group">Recursos y descansos</h3>${paneResources()}` : '');
  }

  const sectionBody = (id) => ({ action: () => sectionEntries('action'), bonus: () => sectionEntries('bonus'), spells: sectionSpells, checks: paneChecks, items: sectionItems, traits: sectionTraits, resources: paneResources }[id])();

  /** En el panel solo va un vistazo: todo se hace desde «Ver más». */
  function preview(id) {
    const names = {
      action: () => usable(['action', 'free']).filter((e) => !e.spell).map((e) => e.name),
      bonus: () => usable(['bonus', 'reaction']).map((e) => e.name),
      spells: () => (st.con.spells?.list || []).map((s) => s.name),
      checks: () => (st.con.checks || []).map((c) => c.label),
      items: () => st.con.items.map((i) => i.name),
      traits: () => st.con.traits.map((t) => t.name),
      resources: () => st.con.resources.map((r) => r.name)
    }[id]();
    const cats = id === 'action' ? ['action'] : id === 'bonus' ? ['bonus', 'reaction'] : [];
    return `${econLine(cats)}
      ${id === 'spells' && st.con.spells ? slotsHtml(st.con.spells) : ''}
      <ul class="sx-peek">${names.slice(0, 6).map((n) => `<li>${esc(n)}</li>`).join('')}${names.length > 6 ? `<li>+${names.length - 6}</li>` : ''}</ul>
      <button type="button" class="mesa-roll sx-open" data-section="${id}">Ver más</button>`;
  }

  // ─────────────── Modal de sección ───────────────

  /** Lo último que se tiró desde la sección, con su «Anular». */
  const lastHtml = () => (st.used ? `<ol class="cxres-list">${st.used.rolls.map(rollResultHtml).join('')}${st.used.note ? `<li class="mesa-note">${esc(st.used.note)}</li>` : ''}</ol>` : '');

  function drawSection() {
    const s = st.section;
    if (!s?.d.open || !st.con) return;
    const box = s.d.querySelector('.mesa-dlg__body');
    const top = s.d.scrollTop;
    box.innerHTML = `<div class="sx-last" role="status">${s.id === 'checks' ? '' : lastHtml()}</div>${sectionBody(s.id)}`;
    s.d.scrollTop = top;
  }

  function openSection(id) {
    if (!st.con || st.con.legacy) return;
    st.used = null; st.last = null;
    const d = st.shared.dialog(`${SECTION[id]} de ${st.con.character.name}`, '', { wide: true });
    d.classList.add('mesa-dlg--section');
    d.querySelector('.mesa-dlg__body').setAttribute('data-box', '');
    st.section = { id, d };
    d.addEventListener('click', onPaneClick);
    d.addEventListener('change', (e) => { if (e.target.matches('[data-mode]')) st.mode = e.target.value; });
    drawSection();
  }

  /** Tira de una con lo habitual; solo pregunta si hay algo que elegir (nivel, puntos o ritual). */
  async function quickUse(btn) {
    const e = entryOf(btn.dataset.use);
    if (!e) return;
    const info = e.spell ? st.con.spells?.list.find((s) => s.entryId === e.id) : null;
    const slots = e.cost?.slot ? st.con.spells.slots.filter((s) => s.level >= e.cost.slot && s.available > 0) : [];
    if (e.cost?.pool || slots.length > 1 || info?.ritual) return openEntry(e);
    const aimed = e.rolls.find((r) => r.kind === 'attack' || r.kind === 'check');
    btn.disabled = true;
    try {
      const out = await A.act(st.ref, st.linkId, {
        entryId: e.id, slotLevel: slots[0]?.level, visibility: $('mesaVis').value,
        mode: aimed ? st.mode || suggested(aimed.kind === 'attack' ? 'attack' : 'check').mode : undefined
      });
      st.mode = null;
      st.used = { rolls: out.rolls, note: [...out.spent.map((x) => x.label), out.turnAction?.status === 'PENDIENTE' ? 'Pendiente de aprobación del DM' : ''].filter(Boolean).join(' · ') };
      st.shared.pushRolls(out.rolls);
      await load();
      st.section?.d.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (ex) { toast(errText(ex), 'error'); btn.disabled = false; }
  }

  function paneResources() {
    const can = st.con.can;
    const sp = st.con.spells;
    const stepper = (kind, id, used, max, label) => `
      <span class="cxr__step">
        <button type="button" class="mc-mini" data-adj="${kind}" data-id="${esc(id)}" data-used="${used + 1}" ${used >= max ? 'disabled' : ''} aria-label="Gastar un uso de ${esc(label)}">−</button>
        <button type="button" class="mc-mini" data-adj="${kind}" data-id="${esc(id)}" data-used="${used - 1}" ${used <= 0 ? 'disabled' : ''} aria-label="Recuperar un uso de ${esc(label)}">＋</button>
      </span>`;
    const res = st.con.resources.map((r) => `
      <li class="cxr">
        <span class="cxr__name">${esc(r.name)} <span class="cxr__src">${esc(r.source)} · ${esc(r.recoveryLabel)}</span></span>
        <span class="cxr__bar" aria-hidden="true"><span style="width:${r.max ? Math.round((r.current / r.max) * 100) : 0}%"></span></span>
        <span class="cxr__n">${r.current} / ${r.max}</span>
        ${can.resources ? stepper('resource', r.id, r.used, r.max, r.name) : ''}
      </li>`).join('');
    const slots = sp && sp.slots.length ? sp.slots.map((s) => `
      <li class="cxr">
        <span class="cxr__name">Espacios de nivel ${s.level}${sp.pact ? ' (pacto)' : ''} <span class="cxr__src">${sp.pact ? 'Descanso corto o largo' : 'Descanso largo'}</span></span>
        <span class="cxr__bar" aria-hidden="true"><span style="width:${Math.round((s.available / s.total) * 100)}%"></span></span>
        <span class="cxr__n">${s.available} / ${s.total}</span>
        ${can.slots ? stepper('slot', String(s.level), s.used, s.total, `nivel ${s.level}`) : ''}
      </li>`).join('') : '';
    return `
      ${res || slots ? `<ul class="cxr-list">${res}${slots}</ul>` : '<p class="mesa-empty">Este personaje no tiene recursos con usos limitados.</p>'}
      ${can.resources ? `<div class="hpd__btns"><button type="button" class="hpd__b" data-rest="corto">Descanso corto</button><button type="button" class="hpd__b" data-rest="largo">Descanso largo</button></div>
        <p class="mesa-note">El descanso recupera los recursos que correspondan${can.hp ? ' y, si es largo, la vida' : ''}. Queda registrado.</p>`
        : '<p class="mesa-note">El DM desactivó la auto-gestión de recursos: solo el DM puede cambiarlos.</p>'}`;
  }

  // ─────────────── Diálogos ───────────────

  function openItem(it) {
    if (!it) return;
    const charges = resOf(`item:${it.key}`);
    const acts = it.actions.map(entryOf).filter(Boolean);
    infoDialog({
      name: it.name,
      art: it.icon && /^https:/.test(it.icon) ? `<img src="${esc(it.icon)}" alt="">` : icon(it) || artOf(null, it.name),
      tags: [it.type, it.rarity ? RARITY[it.rarity] || it.rarity : '', it.inHand ? 'En la mano' : it.equipped ? 'Equipado' : 'Guardado', it.qty > 1 ? `×${it.qty}` : ''],
      rows: [['Daño', it.damage], ['Propiedades', it.props.join(', ')], ['Bonificadores', [it.magic ? `+${it.magic} mágico` : '', it.acBonus ? `CA ${it.acBonus > 0 ? '+' : ''}${it.acBonus}` : '', it.bonuses || ''].filter(Boolean).join(' · ')],
        ['Peso', it.weight != null ? `${it.weight} lb` : ''], ['Requisitos', it.requirements], ['Efectos', it.effects], ['Restricciones', it.restrictions],
        ['Cargas', charges ? `${charges.current} / ${charges.max} (${charges.recoveryLabel})` : ''], ['Procedencia', it.origin], ['Autor', it.author ? `${it.author} (DM)` : '']],
      text: it.desc,
      actions: acts.map((e) => ({ label: acts.length > 1 ? e.name : 'Usar', off: blocked(e), run: () => openEntry(e) }))
    });
  }

  function openSpellbook() {
    const sp = st.con.spells;
    const levels = [...new Set(sp.list.map((s) => s.level))].sort((a, b) => a - b);
    const times = [...new Set(sp.list.map((s) => s.timeLabel))];
    const d = st.shared.dialog(`Conjuros de ${st.con.character.name}`, `
      ${slotsHtml(sp)}
      <div class="sbk__filters">
        <label>Buscar<input type="search" data-f="q" placeholder="Nombre…"></label>
        <label>Nivel<select data-f="level"><option value="">Todos</option>${levels.map((l) => `<option value="${l}">${l ? `Nivel ${l}` : 'Trucos'}</option>`).join('')}</select></label>
        <label>Escuela<select data-f="school"><option value="">Todas</option>${sp.schools.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
        <label>Lanzamiento<select data-f="time"><option value="">Cualquiera</option>${times.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
      </div>
      <ul class="sbk__list" data-list></ul>`, { wide: true });
    const f = (k) => d.querySelector(`[data-f="${k}"]`).value;
    const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const draw = () => {
      const q = norm(f('q'));
      const list = sp.list.filter((s) => (!q || norm(s.name).includes(q)) && (f('level') === '' || String(s.level) === f('level')) && (!f('school') || s.school === f('school')) && (!f('time') || s.timeLabel === f('time')));
      d.querySelector('[data-list]').innerHTML = list.map((s) => {
        const e = entryOf(s.entryId);
        const why = e ? blocked(e) : '';
        return `
        <li class="sbk">
          <details>
            <summary>
              <span class="sbk__lvl">${s.level ? s.level : 'T'}</span>
              <span class="sbk__name">${catIcon(s.icon || SCHOOL_ICON[s.school] || 'lorc/crystal-wand')}${esc(s.name)}</span>
              <span class="sbk__tags">${esc(s.school)} · ${esc(s.timeLabel)}${s.conc ? ' · <abbr title="Concentración">C</abbr>' : ''}${s.ritual ? ' · <abbr title="Ritual">R</abbr>' : ''}</span>
              <span class="sbk__state ${why ? 'is-off' : ''}">${s.level === 0 ? 'A voluntad' : why || 'Disponible'}</span>
            </summary>
            <dl class="cxt__dl">
              <dt>Alcance</dt><dd>${esc(s.range)}</dd>
              <dt>Componentes</dt><dd>${esc(s.components)}${s.material ? ` (${esc(s.material)})` : ''}</dd>
              <dt>Duración</dt><dd>${esc(s.duration)}${s.conc ? ' · concentración' : ''}</dd>
              <dt>Tirada</dt><dd>${s.attack ? 'Ataque de conjuro' : s.save ? `Salvación de ${esc(ABIL[s.save.ability] || s.save.ability)} CD ${s.save.dc}` : 'No requiere'}</dd>
              ${s.always ? '<dt>Preparación</dt><dd>Siempre preparado (subclase)</dd>' : ''}
            </dl>
            <p class="sbk__desc">${rich(s.desc)}</p>
            ${s.higher ? `<p class="sbk__desc"><strong>A niveles superiores:</strong> ${rich(s.higher)}</p>` : ''}
            ${e ? `<button type="button" class="hpd__b" data-cast="${esc(e.id)}">${s.level ? 'Lanzar' : 'Usar truco'}</button>` : ''}
          </details>
        </li>`;
      }).join('') || '<li class="mesa-empty">Ningún conjuro coincide.</li>';
    };
    d.addEventListener('input', (e) => { if (e.target.matches('[data-f]')) draw(); });
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-cast]'); if (b) { d.close(); openEntry(entryOf(b.dataset.cast)); } });
    draw();
    d.querySelector('[data-f="q"]').focus();
  }

  // Un solo «Anular» por uso: anula todas sus tiradas (por eso las siguientes no lo repiten)
  function rollResultHtml(r, again) {
    const used = r.context?.kind === 'uso';
    const off = !!r.context?.voided;
    return `<li class="cxres ${off ? 'is-void' : ''}"><span class="cxres__label">${esc(r.label || '')}</span>${used ? '<span class="cxres__total">✓</span>' : `<span class="cxres__terms">${st.shared.termsHtml(r.terms)}</span><span class="cxres__total">${r.total}</span>`}${off ? '<span class="rt-tag">Anulada</span>' : again || !st.shared.canVoid(r) ? '' : `<button type="button" class="res__void" data-void="${esc(r.id)}">Anular tirada</button>`}</li>`;
  }

  function openEntry(e) {
    if (!e) return;
    const sp = st.con.spells;
    const info = e.spell ? sp?.list.find((s) => s.entryId === e.id) : null;
    // En combate, al jugador se le bloquea lo que su turno ya no permite (el DM puede forzarlo)
    const why = blocked(e) || (st.shared.isDm?.() ? '' : combatBlocked(e));
    const slotOpts = e.cost?.slot ? sp.slots.filter((s) => s.level >= e.cost.slot) : [];
    const firstFree = slotOpts.find((s) => s.available > 0);
    const res = e.cost?.resource ? resOf(e.cost.resource) : null;
    const d = st.shared.dialog(e.name, `
      <p><span class="cx__tag cx__tag--${e.cat}">${TAG[e.cat]}</span> <span class="mesa-note">${esc(e.source || '')}</span></p>
      <p class="cxd__text">${rich(e.text)}</p>
      ${info ? `<p class="mesa-note">${esc(info.timeLabel)} · ${esc(info.range)} · ${esc(info.duration)}${info.conc ? ' · concentración' : ''}</p>` : ''}
      ${e.requirements ? `<p class="mesa-note"><strong>Requisitos:</strong> ${esc(e.requirements)}</p>` : ''}
      ${e.save ? `<p class="mesa-note"><strong>Salvación:</strong> ${esc(ABIL[e.save.ability] || e.save.ability)} CD ${e.save.dc}${e.save.note ? ` (${esc(e.save.note)})` : ''}</p>` : ''}
      ${e.cost ? `<p class="mesa-note"><strong>Consume:</strong> ${esc(costText(e))}</p>` : ''}
      ${noteBox(e)}
      <form class="condd cxd" novalidate>
        ${slotOpts.length ? `<label>Nivel de lanzamiento <select name="slotLevel">${slotOpts.map((s) => `<option value="${s.level}" ${s === firstFree ? 'selected' : ''} ${s.available ? '' : 'disabled'}>Nivel ${s.level} (${s.available}/${s.total})</option>`).join('')}</select></label>` : ''}
        ${info?.ritual ? `<label class="camp-switch"><input type="checkbox" name="ritual" ${!firstFree ? 'checked' : ''}><span>Como ritual (sin espacio, +10 minutos)</span></label>` : ''}
        ${e.cost?.pool ? `<label>Puntos a usar <input name="amount" type="number" min="1" max="${res?.current || 1}" value="${Math.min(5, res?.current || 1)}"></label>` : ''}
        ${e.rolls.length ? `<fieldset class="cxd__rolls"><legend>Tiradas</legend>${e.rolls.map((r, i) => `
          <label class="condd__opt"><input type="checkbox" name="roll" value="${i}" ${r.optional ? '' : 'checked'}> ${esc(r.label)} <code>${esc(r.formula)}</code>${r.fixed ? ' <span class="mesa-hint">(fijo)</span>' : ''}</label>`).join('')}</fieldset>` : ''}
        <div class="condd__row">
          ${e.target ? '<label>Objetivo <span class="mesa-hint">(opcional)</span><input name="target" maxlength="80" placeholder="Ej.: goblin arquero"></label>' : ''}
          ${e.rolls.some((r) => r.kind === 'attack' || r.kind === 'check') ? '<label>Bonificador extra <span class="mesa-hint">(ataque o prueba)</span><input name="extra" maxlength="20" placeholder="+1d4" pattern="[+-]?(\\d*d\\d+|\\d+)([+-](\\d*d\\d+|\\d+))*"></label>' : ''}
          ${e.rolls.some((r) => r.kind === 'attack' || r.kind === 'check') ? `<label>Ventaja ${modeSelect('mode', suggested(e.rolls.some((r) => r.kind === 'attack') ? 'attack' : 'check').mode)}</label>` : ''}
          <label>Visibilidad <select name="visibility">${st.shared.visOptions()}</select></label>
        </div>
        <p class="res__err" data-err role="alert">${why && !info?.ritual ? esc(why) : ''}</p>
        <div class="hpd__btns"><button class="mesa-roll" value="go" ${why && !info?.ritual ? 'disabled' : ''}>${e.rolls.length ? 'Usar y tirar' : 'Usar'}</button></div>
        <ol class="cxres-list" data-out aria-live="polite"></ol>
      </form>`, { wide: true });
    const form = d.querySelector('form');
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(form);
      const err = d.querySelector('[data-err]');
      const extra = String(fd.get('extra') || '').trim().replace(/\s+/g, '');
      if (extra && !form.elements.extra.checkValidity()) { err.textContent = 'El bonificador extra va como dado o número: +1d4, -2…'; return; }
      const btn = ev.submitter || form.querySelector('[value="go"]');
      btn.disabled = true;
      err.textContent = '';
      try {
        const out = await A.act(st.ref, st.linkId, {
          entryId: e.id, slotLevel: Number(fd.get('slotLevel')) || undefined, ritual: fd.get('ritual') === 'on',
          amount: Number(fd.get('amount')) || undefined, rolls: e.rolls.length ? fd.getAll('roll').map(Number) : undefined,
          target: fd.get('target') || undefined, extra: extra || undefined, visibility: fd.get('visibility'), mode: fd.get('mode') || undefined,
          override: form.dataset.override === '1' || undefined
        });
        const approval = out.turnAction?.status === 'PENDIENTE' ? '<li class="mesa-note">⏳ Pendiente de aprobación del DM.</li>' : '';
        d.querySelector('[data-out]').innerHTML = out.rolls.map(rollResultHtml).join('') + (out.spent.length ? `<li class="mesa-note">${out.spent.map((x) => esc(x.label)).join(' · ')}</li>` : '') + approval;
        // Con dados de por medio, la ventana se cierra para que se vean caer en la bandeja
        if (out.rolls.some((r) => (r.terms || []).some((t) => t.kind === 'dice'))) {
          const info = [...out.spent.map((x) => x.label), out.turnAction?.status === 'PENDIENTE' ? 'Pendiente de aprobación del DM' : ''].filter(Boolean).join(' · ');
          if (info) toast(info);
          d.close();
        }
        if (st.section?.d.open) st.used = { rolls: out.rolls, note: out.spent.map((x) => x.label).join(' · ') };
        st.shared.pushRolls(out.rolls);
        btn.textContent = 'Usar de nuevo';
        await load();
        const again = entryOf(e.id);
        if (again) d.querySelector('[data-note]').innerHTML = combatNote(again);
        const stop = again && ((blocked(again) && !info?.ritual) || (st.shared.isDm?.() ? '' : combatBlocked(again)));
        btn.disabled = !!stop;
        if (btn.disabled) err.textContent = blocked(again) || combatBlocked(again);
      } catch (ex) {
        err.textContent = errText(ex); btn.disabled = false;
        // El DM puede usar una acción fuera de la economía del turno, a conciencia
        if (ex.data?.canOverride) {
          err.insertAdjacentHTML('beforeend', ' <button type="button" class="mesa-link" data-override>Usar igual (DM)</button>');
          err.querySelector('[data-override]').addEventListener('click', () => { form.dataset.override = '1'; form.requestSubmit(form.querySelector('[value="go"]')); }, { once: true });
        }
      }
    });
    return d;
  }

  // ─────────────── Carga y eventos ───────────────

  /** Si otra carga (un aviso en vivo) la pisa, espera a la última: así quien pidió ve el estado nuevo. */
  function load() {
    const p = doLoad();
    st.pending = p;
    return p.then(() => (st.pending === p ? undefined : st.pending));
  }
  async function doLoad() {
    if (!st.linkId) { st.con = null; render(); return; }
    const seq = ++st.seq;
    st.loading = true;
    if (!st.con) render();
    try {
      const con = await A.console(st.ref, st.linkId);
      if (seq !== st.seq) return;
      st.con = con; st.err = '';
    } catch (e) {
      if (seq !== st.seq) return;
      st.con = null; st.err = errText(e);
    }
    st.loading = false;
    render();
  }

  function setTab(id, focus) {
    if (id === 'reaction') id = 'bonus';
    if (id === 'resources' && panelOk('traits')) id = 'traits';
    st.tab = id;
    sessionStorage.setItem(`mesaTab:${st.ref}`, id);
    render();
    if (focus) $(`mtab-${id}`)?.focus({ preventScroll: true });
  }

  function bind() {
    $('mesaTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
    $('mesaTabs').addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const i = TABS.findIndex(([id]) => id === st.tab);
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
      setTab(TABS[n][0], true);
    });
    $('mesaPane').addEventListener('change', (e) => { if (e.target.matches('[data-mode]')) st.mode = e.target.value; });
    $('mesaPane').addEventListener('click', onPaneClick);
  }

  async function onPaneClick(e) {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.section) return openSection(b.dataset.section);
      if (b.dataset.use) return quickUse(b);
      if (b.dataset.tab) return setTab(b.dataset.tab, true);
      if (b.dataset.more) return openMore(b.dataset.more);
      if (b.dataset.check) return rollCheck(b);
      if (b.hasAttribute('data-spellbook')) return openSpellbook();
      if (b.dataset.adj) {
        b.disabled = true;
        try { await A.setResource(st.ref, st.linkId, { kind: b.dataset.adj, id: b.dataset.id, used: Number(b.dataset.used) }); await load(); } catch (ex) { toast(errText(ex), 'error'); b.disabled = false; }
        return;
      }
      if (b.dataset.rest) {
        b.disabled = true;
        try {
          const r = await A.rest(st.ref, st.linkId, b.dataset.rest);
          toast(r.restored.length ? `Descanso ${b.dataset.rest}: ${r.restored.join(', ')}.` : 'Descanso registrado: no había nada para recuperar.');
          st.shared.replaceCard?.(r.card);
          await load();
        } catch (ex) { toast(errText(ex), 'error'); b.disabled = false; }
      }
  }

  window.MesaConsole = {
    init(shared) {
      st.shared = shared;
      st.ref = shared.ref;
      st.tab = 'action';
      bind();
      render();
    },
    /** Cambió el personaje seleccionado. */
    setCharacter(linkId) {
      if (linkId === st.linkId) return;
      st.linkId = linkId || null;
      st.con = null; st.err = ''; st.last = null; st.mode = null;
      load();
    },
    /** La mesa cambió (socket o refresco): recarga si afecta al PJ mostrado. */
    refresh(linkId) {
      if (st.linkId && (!linkId || linkId === st.linkId)) return load();
      return Promise.resolve();
    },
    /** Etapa 3: consola cargada de ese PJ (el panel de turno la usa). */
    async ensure(linkId) {
      if (st.linkId !== linkId) this.setCharacter(linkId);
      await st.pending;
      return st.con;
    },
    open(entryId) {
      const e = entryOf(entryId);
      if (e?.opens === 'items') { setTab('items'); return openSection('items'); }
      if (e?.opens === 'spells' && st.con?.spells) { setTab('spells'); return openSection('spells'); }
      return openEntry(e);
    },
    /** Se anuló una tirada: se actualiza lo que se esté mostrando. */
    voided(rows) {
      const swap = (r) => rows.find((x) => x.id === r.id) || r;
      if (st.used) st.used = { rolls: st.used.rolls.map(swap), note: 'Anulada: se devolvió lo que había gastado.' };
      if (st.last) st.last = swap(st.last);
      for (const li of document.querySelectorAll('.cxres [data-void]')) if (rows.some((x) => String(x.id) === li.dataset.void)) { li.closest('.cxres').classList.add('is-void'); li.outerHTML = '<span class="rt-tag">Anulada</span>'; }
      return load();
    },
    tab(id) { setTab(id, false); },
    setMode(m) { st.mode = m; render(); },
    /** Lo que la primera vista y el buscador necesitan saber. */
    info: () => ({ mode: st.mode, tab: st.tab, linkId: st.linkId, con: st.con, ready: !!(st.linkId && st.con && !st.con.legacy), tabs: tabsFor().filter(([id]) => id !== 'dice') }),
    item: (i) => openItem(st.con.items[i]),
    async check(i) { setTab('checks'); openSection('checks'); const b = st.section?.d.querySelector(`[data-check="${i}"]`); if (b) await rollCheck(b); },
    redraw: () => render()
  };
})();
