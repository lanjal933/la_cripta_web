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
    ['dice', 'Dados'], ['action', 'Acciones'], ['bonus', 'Adicionales'], ['reaction', 'Reacciones'],
    ['items', 'Objetos'], ['spells', 'Conjuros'], ['traits', 'Rasgos'], ['resources', 'Recursos']
  ];
  const TAG = { action: 'Acción', bonus: 'Acción adicional', reaction: 'Reacción', passive: 'Pasivo', special: 'Especial', free: 'Sin acción' };
  const RARITY = { comun: 'Común', 'poco-comun': 'Poco común', rara: 'Rara', 'muy-rara': 'Muy rara', legendaria: 'Legendaria', artefacto: 'Artefacto' };
  const ABIL = { FUE: 'Fuerza', DES: 'Destreza', CON: 'Constitución', INT: 'Inteligencia', SAB: 'Sabiduría', CAR: 'Carisma' };

  const st = { shared: null, ref: '', linkId: null, con: null, tab: 'dice', loading: false, err: '', seq: 0, pending: null };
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
    $('mesaTabs').innerHTML = TABS.map(([id, label]) => `
      <button type="button" role="tab" id="mtab-${id}" class="mtab" data-tab="${id}" aria-selected="${st.tab === id}" aria-controls="${id === 'dice' ? 'mesaPaneDice' : 'mesaPane'}" tabindex="${st.tab === id ? 0 : -1}">
        ${label}${id !== 'dice' && n[id] ? ` <span class="mtab__n">${n[id]}</span>` : ''}
      </button>`).join('');
  }

  function render() {
    renderTabs();
    const dice = st.tab === 'dice';
    $('mesaPaneDice').hidden = !dice;
    $('mesaPane').hidden = dice;
    $('mesaPane').setAttribute('aria-labelledby', `mtab-${st.tab}`);
    if (dice) return;
    const box = $('mesaPane');
    if (!st.linkId) { box.innerHTML = '<p class="mesa-empty">Elegí un personaje: tocá su retrato o «Usar este personaje» para ver sus acciones.</p>'; return; }
    if (st.loading && !st.con) { box.innerHTML = '<p class="mesa-empty" role="status">Cargando la consola…</p>'; return; }
    if (st.err) { box.innerHTML = `<p class="mesa-empty" role="alert">${esc(st.err)}</p>`; return; }
    if (st.con.legacy) { box.innerHTML = '<p class="mesa-empty">Esta ficha es del formato anterior: actualizala desde Personajes para usar la consola.</p>'; return; }
    const head = `<p class="cx-who">Consola de <strong>${esc(st.con.character.name)}</strong></p>`;
    box.innerHTML = head + ({ action: paneEntries, bonus: paneEntries, reaction: paneEntries, items: paneItems, spells: paneSpells, traits: paneTraits, resources: paneResources }[st.tab])();
  }

  function entryBtn(e) {
    const why = blocked(e) || combatBlocked(e);
    const rolls = e.rolls.filter((r) => !r.optional).map((r) => `<code>${esc(r.formula)}</code>`).join(' · ');
    return `
      <li><button type="button" class="cx ${why ? 'is-off' : ''}" data-entry="${esc(e.id)}">
        <span class="cx__tag cx__tag--${e.cat}">${TAG[e.cat]}</span>
        <span class="cx__name">${esc(e.name)}</span>
        <span class="cx__meta">${[rolls, esc(costText(e)), why ? `<em>${esc(why)}</em>` : ''].filter(Boolean).join(' · ')}</span>
      </button></li>`;
  }

  function paneEntries() {
    const cat = st.tab;
    let list = st.con.entries.filter((e) => (cat === 'action' ? (e.cat === 'action' && !e.hidden) || e.cat === 'free' : e.cat === cat));
    if (!list.length) return `<p class="mesa-empty">${cat === 'bonus' ? 'Este personaje no tiene acciones adicionales.' : 'Sin reacciones disponibles.'}</p>`;
    const groups = new Map();
    for (const e of list) {
      const g = e.source === 'Arma' ? 'Ataques' : /^Conjuro|^Truco/.test(e.source) ? 'Conjuros' : e.source;
      groups.set(g, [...(groups.get(g) || []), e]);
    }
    const note = cat === 'reaction' && st.con.reactionUsedAt
      ? `<p class="mesa-note">Última reacción usada a las ${new Date(st.con.reactionUsedAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}. Se recupera al inicio de tu turno.</p>` : '';
    const cb = st.con.combat;
    const econ = cb?.inCombat ? `<p class="econ-line">⚔ Ronda ${cb.round}${cb.isTurn ? ' · tu turno' : ''}: ${{ action: 'acción', bonus: 'acción adicional', reaction: 'reacción' }[cat]} <strong>${cb.turn[cat] ? 'utilizada' : 'disponible'}</strong></p>` : '';
    const tip = cat === 'action' ? '<p class="mesa-note">Los conjuros de 1 acción están en <button type="button" class="mesa-link" data-tab="spells">Conjuros</button>.</p>' : '';
    return econ + note + [...groups].map(([g, es]) => `<h3 class="cx-group">${esc(g)}</h3><ul class="cx-list">${es.map(entryBtn).join('')}</ul>`).join('') + tip;
  }

  function paneItems() {
    if (!st.con.items.length) return '<p class="mesa-empty">Sin objetos.</p>';
    return `<ul class="cx-items">${st.con.items.map((it, i) => `
      <li><button type="button" class="cxi" data-item="${i}">
        <span class="cxi__icon" aria-hidden="true">${it.icon && /^https:/.test(it.icon) ? `<img src="${esc(it.icon)}" alt="">` : icon(it)}</span>
        <span class="cxi__body"><span class="cxi__name">${esc(it.name)}${it.qty > 1 ? ` ×${it.qty}` : ''}</span>
          <span class="cxi__meta">${[it.damage, it.rarity ? RARITY[it.rarity] || it.rarity : '', it.inHand ? 'En la mano' : it.equipped ? 'Equipado' : '', it.author ? 'Del DM' : ''].filter(Boolean).map(esc).join(' · ')}</span></span>
        ${it.actions.length ? `<span class="cxi__n" title="Acciones">${it.actions.length} ⚔</span>` : ''}
      </button></li>`).join('')}</ul>`;
  }

  function slotsHtml(sp) {
    if (!sp.slots.length) return '<p class="mesa-note">Sin espacios de conjuro.</p>';
    return `<ul class="cx-slots" aria-label="Espacios de conjuro">${sp.slots.map((s) => `
      <li class="cx-slot ${s.available ? '' : 'is-empty'}"><span class="cx-slot__lvl">Nivel ${s.level}${sp.pact ? ' (pacto)' : ''}</span>
        <span class="cx-slot__pips" aria-hidden="true">${'●'.repeat(s.available)}${'○'.repeat(s.used)}</span>
        <span class="cx-slot__n">${s.available} / ${s.total}</span></li>`).join('')}</ul>`;
  }

  function paneSpells() {
    const sp = st.con.spells;
    if (!sp) return '<p class="mesa-empty">Este personaje no lanza conjuros.</p>';
    return `
      ${sp.dc != null ? `<p class="mesa-note">${esc(sp.ability || '')} · CD de salvación <strong>${sp.dc}</strong> · ataque de conjuro <strong>${sp.attack >= 0 ? '+' : ''}${sp.attack}</strong></p>` : '<p class="mesa-note">Conjuros añadidos por rasgos de libro.</p>'}
      ${slotsHtml(sp)}
      <button type="button" class="hpd__b" data-spellbook>Abrir conjuros (${sp.list.length})</button>`;
  }

  function paneTraits() {
    const groups = new Map();
    for (const t of st.con.traits) groups.set(t.group, [...(groups.get(t.group) || []), t]);
    return [...groups].map(([g, ts]) => `<h3 class="cx-group">${esc(g)}</h3>${ts.map((t) => `
      <details class="cxt">
        <summary>${catIcon(t.icon || 'lorc/justice-star')}<span class="cx__tag cx__tag--${t.activation}">${esc(t.activationLabel)}</span> <span class="cx__name">${esc(t.name)}</span>
          ${t.uses ? `<span class="cxt__uses">${t.uses.current}/${t.uses.max}</span>` : ''}</summary>
        <div class="cxt__body">
          <p>${rich(t.text)}</p>
          ${t.effect ? `<p><strong>Efecto:</strong> ${rich(t.effect)}</p>` : ''}
          <dl class="cxt__dl">
            ${t.requirements ? `<dt>Requisitos</dt><dd>${esc(t.requirements)}</dd>` : ''}
            ${t.uses ? `<dt>Usos</dt><dd>${t.uses.current} de ${t.uses.max}</dd>` : ''}
            ${t.recovery ? `<dt>Recuperación</dt><dd>${esc(t.recovery)}</dd>` : ''}
            ${t.cost ? `<dt>Consume</dt><dd>${esc(t.cost)}</dd>` : ''}
            ${t.restrictions ? `<dt>Restricciones</dt><dd>${esc(t.restrictions)}</dd>` : ''}
            ${t.author ? `<dt>Creado por</dt><dd>${esc(t.author)} (DM)</dd>` : ''}
          </dl>
          ${t.entryId ? `<button type="button" class="hpd__b" data-entry="${esc(t.entryId)}">Usar</button>` : ''}
        </div>
      </details>`).join('')}`).join('');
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
    const rows = [
      ['Tipo', it.type], ['Rareza', it.rarity ? RARITY[it.rarity] || it.rarity : ''], ['Peso', it.weight != null ? `${it.weight} lb` : ''],
      ['Daño', it.damage], ['Propiedades', it.props.join(', ')], ['Bonificadores', [it.magic ? `+${it.magic} mágico` : '', it.acBonus ? `CA ${it.acBonus > 0 ? '+' : ''}${it.acBonus}` : '', it.bonuses || ''].filter(Boolean).join(' · ')],
      ['Requisitos', it.requirements], ['Efectos', it.effects], ['Restricciones', it.restrictions],
      ['Cargas', (() => { const r = resOf(`item:${it.key}`); return r ? `${r.current} / ${r.max} (${r.recoveryLabel})` : ''; })()],
      ['Estado', it.inHand ? 'En la mano' : it.equipped ? 'Equipado' : 'Guardado'], ['Procedencia', it.origin], ['Autor', it.author ? `${it.author} (DM)` : '']
    ].filter(([, v]) => v);
    const d = st.shared.dialog(it.name, `
      <div class="cxo">
        <span class="cxo__icon" aria-hidden="true">${it.icon && /^https:/.test(it.icon) ? `<img src="${esc(it.icon)}" alt="">` : icon(it)}</span>
        <p>${rich(it.desc) || '<span class="mesa-note">Sin descripción.</span>'}</p>
      </div>
      <dl class="cxt__dl">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      ${it.actions.length ? `<h3 class="mesa-h3">Acciones del objeto</h3><ul class="cx-list">${it.actions.map(entryOf).filter(Boolean).map(entryBtn).join('')}</ul>` : ''}`, { wide: true });
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-entry]'); if (b) { d.close(); openEntry(entryOf(b.dataset.entry)); } });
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

  function rollResultHtml(r) {
    const used = r.context?.kind === 'uso';
    return `<li class="cxres"><span class="cxres__label">${esc(r.label || '')}</span>${used ? '<span class="cxres__total">✓</span>' : `<span class="cxres__terms">${st.shared.termsHtml(r.terms)}</span><span class="cxres__total">${r.total}</span>`}</li>`;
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
      ${combatNote(e)}
      <form class="condd cxd" novalidate>
        ${slotOpts.length ? `<label>Nivel de lanzamiento <select name="slotLevel">${slotOpts.map((s) => `<option value="${s.level}" ${s === firstFree ? 'selected' : ''} ${s.available ? '' : 'disabled'}>Nivel ${s.level} (${s.available}/${s.total})</option>`).join('')}</select></label>` : ''}
        ${info?.ritual ? `<label class="camp-switch"><input type="checkbox" name="ritual" ${!firstFree ? 'checked' : ''}><span>Como ritual (sin espacio, +10 minutos)</span></label>` : ''}
        ${e.cost?.pool ? `<label>Puntos a usar <input name="amount" type="number" min="1" max="${res?.current || 1}" value="${Math.min(5, res?.current || 1)}"></label>` : ''}
        ${e.rolls.length ? `<fieldset class="cxd__rolls"><legend>Tiradas</legend>${e.rolls.map((r, i) => `
          <label class="condd__opt"><input type="checkbox" name="roll" value="${i}" ${r.optional ? '' : 'checked'}> ${esc(r.label)} <code>${esc(r.formula)}</code>${r.fixed ? ' <span class="mesa-hint">(fijo)</span>' : ''}</label>`).join('')}</fieldset>` : ''}
        <div class="condd__row">
          ${e.target ? '<label>Objetivo <span class="mesa-hint">(opcional)</span><input name="target" maxlength="80" placeholder="Ej.: goblin arquero"></label>' : ''}
          ${e.rolls.some((r) => r.kind === 'attack' || r.kind === 'check') ? '<label>Bonificador extra <span class="mesa-hint">(ataque o prueba)</span><input name="extra" maxlength="20" placeholder="+1d4" pattern="[+-]?(\\d*d\\d+|\\d+)([+-](\\d*d\\d+|\\d+))*"></label>' : ''}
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
          target: fd.get('target') || undefined, extra: extra || undefined, visibility: fd.get('visibility'),
          override: form.dataset.override === '1' || undefined
        });
        const approval = out.turnAction?.status === 'PENDIENTE' ? '<li class="mesa-note">⏳ Pendiente de aprobación del DM.</li>' : '';
        d.querySelector('[data-out]').innerHTML = out.rolls.map(rollResultHtml).join('') + (out.spent.length ? `<li class="mesa-note">${out.spent.map((x) => esc(x.label)).join(' · ')}</li>` : '') + approval;
        st.shared.pushRolls(out.rolls);
        btn.textContent = 'Usar de nuevo';
        await load();
        const again = entryOf(e.id);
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

  function load() {
    st.pending = doLoad();
    return st.pending;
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
    st.tab = id;
    sessionStorage.setItem(`mesaTab:${st.ref}`, id);
    render();
    if (focus) $(`mtab-${id}`)?.focus();
    if (id === 'spells' && st.con?.spells) openSpellbook();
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
    $('mesaPane').addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tab) return setTab(b.dataset.tab, true);
      if (b.dataset.entry) {
        const e = entryOf(b.dataset.entry);
        // «Atacar» y «Lanzar un conjuro» llevan a las armas y al libro de conjuros
        if (e?.opens === 'items') return setTab('items', true);
        if (e?.opens === 'spells' && st.con.spells) return setTab('spells', true);
        return openEntry(e);
      }
      if (b.dataset.item) return openItem(st.con.items[Number(b.dataset.item)]);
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
    });
  }

  window.MesaConsole = {
    init(shared) {
      st.shared = shared;
      st.ref = shared.ref;
      st.tab = sessionStorage.getItem(`mesaTab:${shared.ref}`) || 'dice';
      if (st.tab === 'spells') st.tab = 'dice';
      bind();
      render();
    },
    /** Cambió el personaje seleccionado. */
    setCharacter(linkId) {
      if (linkId === st.linkId) return;
      st.linkId = linkId || null;
      st.con = null; st.err = '';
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
      if (e?.opens === 'items') return setTab('items', true);
      if (e?.opens === 'spells' && st.con?.spells) return setTab('spells', true);
      return openEntry(e);
    },
    tab(id) { setTab(id, true); $('mesaPane').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  };
})();
