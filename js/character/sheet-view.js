// Ficha de personaje: pages/ficha.html?pj=CR-XXXXXX
// Pestañas: Estadísticas, Trasfondo, Rasgos, Equipo, Hechizos (solo si lanza conjuros), Compañeros y Acciones.
// Todo lo derivado (modificadores, CA, PG, CD, ataques) lo calcula CriptaSheet.deriveSheet,
// el mismo módulo que usa el backend para validar.
(function () {
  const { esc, statusBadge, modeBadge, toast } = CriptaUI;
  const R = window.CriptaSheet;
  const C = window.CriptaCatalog;
  const SP = window.CriptaSpells;
  const $ = (id) => document.getElementById(id);
  const sign = R.signed;
  const meters = (m) => `${String(m).replace('.', ',')} m`;

  const ALL_TABS = ['estadisticas', 'trasfondo', 'rasgos', 'equipo', 'hechizos', 'companeros', 'acciones'];
  let TABS = ALL_TABS.slice();
  const SEAL = { APROBADO: '', PENDIENTE: 'pending', BORRADOR: 'draft', SIN_APROBAR: 'draft', ARCHIVADO: 'struck', SUSPENDIDO: 'suspended' };
  const TIME = { action: '1 acción', bonus: '1 acción adicional', reaction: '1 reacción' };
  const KIND = { familiar: 'Familiar', mascota: 'Mascota', montura: 'Montura' };

  let character = null;
  let d = null;
  let inventory = null; // respuesta de /characters/:ref/inventory (null mientras carga, false si falló)

  // ─────────────── Tiradas ───────────────
  const rollLog = [];
  const randInt = (n) => 1 + Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * n);

  /** Tira una expresión simple: "d20+5", "1d8+3", "2d6", "7". */
  function roll(label, expr) {
    const m = String(expr).replace(/\s/g, '').match(/^(\d*)d(\d+)([+-]\d+)?$/i);
    let total, detail;
    if (!m) {
      total = Number(expr) || 0;
      detail = String(total);
    } else {
      const n = Number(m[1] || 1), sides = Number(m[2]), bonus = Number(m[3] || 0);
      const dice = Array.from({ length: n }, () => randInt(sides));
      total = dice.reduce((s, x) => s + x, 0) + bonus;
      detail = `${n}d${sides}${m[3] || ''} → [${dice.join(', ')}]${bonus ? ` ${sign(bonus)}` : ''}`;
      if (n === 1 && sides === 20 && dice[0] === 20) detail += ' · ¡20 natural!';
      if (n === 1 && sides === 20 && dice[0] === 1) detail += ' · 1 natural';
    }
    rollLog.unshift({ label, total, detail });
    rollLog.length = Math.min(rollLog.length, 12);
    $('rollList').innerHTML = rollLog.map((r) => `<li><span class="total">${r.total}</span> ${esc(r.label)} <span class="text-xs">${esc(r.detail)}</span></li>`).join('');
    $('rollLog').dataset.empty = 'false';
  }

  const rollBtn = (label, expr, text) =>
    `<button type="button" class="ficha-roll" data-roll="${esc(expr)}" data-label="${esc(label)}" aria-label="Tirar ${esc(label)}: ${esc(expr)}">${esc(text ?? expr)}</button>`;
  const d20 = (label, bonus) => rollBtn(label, `d20${sign(bonus)}`, sign(bonus));

  // ─────────────── Encabezado ───────────────
  function renderHead() {
    const c = character;
    const seal = SEAL[c.status];
    const sub = d.legacy
      ? [c.race, c.class].filter(Boolean).join(' · ')
      : `${d.race} · ${d.className}${d.subclass ? ` (${d.subclass})` : ''}`;
    let html = `
      <div class="ficha-head__top">
        <span class="seal" ${seal ? `data-state="${seal}"` : ''} aria-hidden="true"></span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap gap-2 mb-2">${statusBadge(c.status)} ${modeBadge(c.mode)}</div>
          <h1 id="charName" class="ficha-name">${esc(c.name)}</h1>
          <p class="ficha-sub">${esc(sub)} · nivel ${c.level}</p>
          <div class="ficha-meta">
            ${c.background ? `<span>Trasfondo <strong>${esc(c.background)}</strong></span>` : ''}
            <span>DNI <span class="ficha-dni">${esc(c.shortId)}</span></span>
            <span>XP <strong class="tabular">${c.xp.toLocaleString('es-AR')}</strong></span>
            ${c.owner?.username ? `<span>Jugador <strong>${esc(c.owner.username)}</strong></span>` : ''}
          </div>
        </div>
      </div>`;
    if (!d.legacy) {
      const cell = (label, value, note) => `<div><span class="col-label">${label}</span><span class="ficha-big">${value}</span>${note ? `<span class="ficha-note">${note}</span>` : ''}</div>`;
      html += `<div class="ficha-ledger">
        ${cell('clase de armadura', d.armorClass.ac, esc(d.armorClass.armor || 'sin armadura'))}
        ${cell('puntos de golpe', d.hp, `dados ${d.hitDice}`)}
        ${cell('iniciativa', sign(d.initiative))}
        ${cell('velocidad', meters(d.speed))}
        ${cell('competencia', sign(d.proficiencyBonus))}
        ${cell('percepción pasiva', d.passivePerception)}
      </div>`;
    }
    $('sheetHead').innerHTML = html;
  }

  // ─────────────── Estadísticas ───────────────
  function renderStats() {
    const abilities = d.abilities.map((a) => `
      <button type="button" class="ficha-ability" data-roll="d20${sign(a.mod)}" data-label="Prueba de ${esc(a.name)}" aria-label="${esc(a.name)} ${a.score}, modificador ${sign(a.mod)}. Tirar prueba">
        <span class="col-label block">${esc(a.name)}</span>
        <span class="ficha-ability__mod block">${sign(a.mod)}</span>
        <span class="ficha-ability__score">${a.score}</span>
      </button>`).join('');
    const saves = d.saves.map((s) => `
      <li><span class="ficha-pip" data-on="${s.proficient ? 1 : 0}" aria-hidden="true"></span>
        <span class="grow">${esc(s.name)}${s.proficient ? '<span class="sr-only"> (competente)</span>' : ''}</span>
        ${d20(`Salvación de ${s.name}`, s.bonus)}</li>`).join('');
    const skills = d.skills.map((s) => `
      <li><span class="ficha-pip" data-on="${s.expert ? 2 : s.proficient ? 1 : 0}" aria-hidden="true"></span>
        <span class="grow">${esc(s.name)} <span class="dim">${s.ability}</span>${s.expert ? '<span class="sr-only"> (pericia)</span>' : s.proficient ? '<span class="sr-only"> (competente)</span>' : ''}</span>
        ${d20(s.name, s.bonus)}</li>`).join('');
    const p = d.proficiencies;
    const line = (label, items) => `<li><span class="grow"><span class="text-violet-soft">${label}:</span> ${esc(items.length ? items.join(', ') : '—')}</span></li>`;
    $('panel-estadisticas').innerHTML = `
      <div class="ficha-folio">
        <h2>Características</h2>
        <div class="ficha-abilities">${abilities}</div>
        <p class="text-sm text-silver-muted mt-3">${d.method === 'pointbuy' ? 'Compra de puntos' : d.method === 'standard' ? 'Arreglo estándar' : d.method === 'roll' ? 'Tirada 4d6' : ''}${d.method ? ' · ' : ''}tocá una característica, salvación o habilidad para tirarla.</p>
      </div>
      <div class="ficha-grid-2">
        <div class="ficha-folio"><h2>Salvaciones</h2><ul class="ficha-rows">${saves}</ul>
          <h3>Competencias e idiomas</h3>
          <ul class="ficha-rows">
            ${line('Armaduras', p.armor)}${line('Armas', p.weapons)}${line('Herramientas', p.tools)}${line('Idiomas', p.languages)}
          </ul>
        </div>
        <div class="ficha-folio"><h2>Habilidades</h2>
          <p class="text-xs text-silver-muted mb-2"><span class="ficha-pip inline-block" data-on="1"></span> competente · <span class="ficha-pip inline-block" data-on="2"></span> pericia</p>
          <ul class="ficha-rows">${skills}</ul>
        </div>
      </div>`;
  }

  // ─────────────── Rasgos ───────────────
  function renderTraits() {
    const t = d.traits;
    const item = (src) => (f) => `<div class="ficha-trait"><span class="ficha-trait__name">${esc(f.name)}</span><span class="ficha-trait__src">${src}</span><p>${esc(f.text)}</p></div>`;
    $('panel-rasgos').innerHTML = `
      <div class="ficha-folio">
        <h2>Rasgos de raza y clase</h2>
        ${t.race.map(item(esc(d.race))).join('')}
        ${t.class.map(item(esc(d.className))).join('')}
      </div>`;
  }

  // ─────────────── Trasfondo ───────────────
  const NARRATIVE = [
    ['personalidad', 'Rasgos de personalidad'], ['ideales', 'Ideales'], ['vinculos', 'Vínculos'],
    ['defectos', 'Defectos'], ['apariencia', 'Apariencia'], ['historia', 'Historia']
  ];
  const narrative = () => (character.sheet?.narrative && typeof character.sheet.narrative === 'object' ? character.sheet.narrative : {});
  const canEditNarrative = () => !!character.editable?.fields?.includes('sheet');

  function renderBackground() {
    const t = d.traits;
    const item = (f) => `<div class="ficha-trait"><span class="ficha-trait__name">${esc(f.name)}</span><span class="ficha-trait__src">trasfondo</span><p>${esc(f.text)}</p></div>`;
    const n = narrative();
    const filled = NARRATIVE.filter(([k]) => String(n[k] || '').trim());
    const view = filled.length
      ? filled.map(([k, label]) => `<div class="ficha-trait"><span class="ficha-trait__name">${label}</span><p class="whitespace-pre-line">${esc(n[k])}</p></div>`).join('')
      : '<p class="text-silver-soft">Todavía no hay detalles personales anotados.</p>';
    const form = canEditNarrative() ? `
      <details class="ficha-spell mt-4"${filled.length ? '' : ' open'}><summary><span class="grow text-white-warm">Editar detalles personales</span></summary>
        <form id="narrativeForm" class="ficha-spell__body grid gap-3">
          ${NARRATIVE.map(([k, label]) => `<label class="block"><span class="col-label block mb-1">${label}</span>
            <textarea class="ficha-field" name="${k}" rows="${k === 'historia' ? 5 : 2}" maxlength="${k === 'historia' ? 4000 : 600}">${esc(n[k] || '')}</textarea></label>`).join('')}
          <div><button type="submit" class="btn-primary">Guardar detalles</button></div>
        </form></details>` : '';
    $('panel-trasfondo').innerHTML = `
      <div class="ficha-grid-2">
        <div class="ficha-folio"><h2>Trasfondo: ${esc(d.background)}</h2>
          ${t.background.length ? t.background.map(item).join('') : '<p class="text-silver-soft">Sin rasgos de trasfondo.</p>'}
          <h3>Idiomas</h3><p class="text-silver-soft">${esc(d.proficiencies.languages.join(', ') || '—')}</p>
        </div>
        <div class="ficha-folio"><h2>Detalles personales</h2>${view}${form}</div>
      </div>`;
  }

  // ─────────────── Hechizos ───────────────
  const slotKey = () => `ficha-slots:${character.shortId}`;
  const usedSlots = () => { try { return JSON.parse(localStorage.getItem(slotKey())) || {}; } catch { return {}; } };

  function renderSpells() {
    const sc = d.spellcasting;
    if (!sc && !d.racialSpells) {
      $('panel-hechizos').innerHTML = '<div class="ficha-folio"><h2>Hechizos</h2><p class="text-silver-soft">Este personaje no lanza conjuros.</p></div>';
      return;
    }
    let html = '';
    if (sc) {
      const used = usedSlots();
      const slots = sc.slots.length ? sc.slots.map((s) => `
        <div class="flex items-center gap-2 justify-center flex-wrap"><span class="text-sm text-silver-soft">nv ${s.level}</span>
          <span class="ficha-slots">${Array.from({ length: s.total }, (_, i) => `<button type="button" class="ficha-slot" data-slot="${s.level}" data-i="${i}" aria-pressed="${i < (used[s.level] || 0)}" aria-label="Espacio de nivel ${s.level} ${i + 1}${i < (used[s.level] || 0) ? ', gastado' : ''}"></button>`).join('')}</span></div>`).join('')
        : '<span class="text-silver-muted text-sm">sin espacios</span>';
      html += `<div class="ficha-folio">
        <h2>Lanzamiento de conjuros</h2>
        <div class="ficha-castbar">
          <div><span class="col-label block">característica</span><span class="text-lg">${esc(sc.abilityName)}</span></div>
          <div><span class="col-label block">cd de salvación</span><span class="ficha-big">${sc.dc}</span></div>
          <div><span class="col-label block">ataque de conjuro</span>${d20('Ataque de conjuro', sc.attack)}</div>
          <div><span class="col-label block">espacios${sc.pact ? ' de pacto' : ''}</span>${slots}</div>
        </div>
        ${sc.slots.length ? `<div class="flex justify-end mt-2"><button type="button" id="longRest" class="text-sm text-silver-soft hover:text-violet-bright px-2 py-1">${sc.pact ? 'Descanso corto o largo' : 'Descanso largo'}: recuperar espacios</button></div>` : ''}
      </div>`;
      for (const g of sc.byLevel) {
        html += `<div class="ficha-folio"><h2>${g.label}${g.level ? ` <span class="text-base text-silver-muted">· ${sc.slots.find((s) => s.level === g.level)?.total ?? 0} espacios</span>` : ''}</h2>
          ${g.spells.map((s) => {
            const tags = [
              s.always && '<span class="ficha-tag ficha-tag--seal">siempre preparado</span>',
              g.level && s.prepared === false && '<span class="ficha-tag">en el libro</span>',
              g.level && s.prepared && !s.always && '<span class="ficha-tag ficha-tag--seal">preparado</span>',
              s.conc && '<span class="ficha-tag">concentración</span>',
              s.ritual && '<span class="ficha-tag">ritual</span>'
            ].filter(Boolean).join(' ');
            return `<details class="ficha-spell"><summary><span class="grow text-white-warm">${esc(s.name)}</span> ${tags}</summary>
              <div class="ficha-spell__body">
                <p class="text-sm text-silver-muted">${esc(s.school)} · ${esc(TIME[s.time] || s.time)} · ${esc(s.range)} · ${esc(s.components)} · ${esc(s.duration)}</p>
                <p class="mt-1">${esc(s.text)}</p>
              </div></details>`;
          }).join('')}
        </div>`;
      }
    }
    if (d.racialSpells) html += `<div class="ficha-folio"><h2>Conjuros raciales</h2><p class="text-silver-soft">${esc(d.racialSpells)}</p></div>`;
    $('panel-hechizos').innerHTML = html;
  }

  // ─────────────── Equipo: grilla de inventario ───────────────
  const ICONS = window.CriptaItemIcons;
  const COLS = 9, MIN_ROWS = 4;
  const RARITY = { comun: 'común', infrecuente: 'infrecuente', raro: 'raro', muy_raro: 'muy raro', legendario: 'legendario', artefacto: 'artefacto' };
  const lbFmt = (n) => (Math.round(n * 100) / 100).toLocaleString('es-AR');
  const kg = (lb) => (Math.round(lb * 0.4536 * 10) / 10).toLocaleString('es-AR');
  let selectedSlot = null;

  /** Une el equipo inicial de la ficha con el inventario real del backend, un objeto por casillero. */
  function inventoryItems() {
    const out = [];
    for (const e of d.equipment) {
      out.push({
        name: e.item, quantity: e.qty || 1, weight: e.lb, origin: e.source ? `Equipo inicial · ${e.source}` : 'Equipo inicial',
        type: e.tags.includes('armadura') ? 'armadura' : e.tags.includes('escudo') ? 'escudo' : e.tags.includes('arma') ? 'arma' : 'objeto'
      });
    }
    if (inventory) {
      for (const en of inventory.entries || []) {
        const it = en.item || {};
        const w = Number(it.weight);
        out.push({
          slug: it.slug, icon: it.icon, name: it.name || it.slug, type: it.type, rarity: it.rarity,
          quantity: en.quantity || 1, weight: Number.isFinite(w) ? w : null, value: it.value, origin: 'Inventario de la Cripta'
        });
      }
      for (const l of inventory.legacy || []) {
        const name = typeof l === 'string' ? l : l?.nombre || l?.name || '';
        if (name) out.push({ name, quantity: Number(l?.cantidad || l?.quantity) || 1, weight: null, type: 'objeto', origin: 'Del bot (sin ficha de objeto)' });
      }
    }
    return out;
  }

  function renderEquipment() {
    const items = inventoryItems();
    const known = items.filter((i) => i.weight != null);
    const total = known.reduce((sum, i) => sum + i.weight * i.quantity, 0);
    const unknown = items.length - known.length;
    const { capacity, pushDragLift } = d.carry;
    const over = total > capacity;
    const pct = Math.min(100, capacity ? (total / capacity) * 100 : 0);
    // Múltiplo de 18 para que la grilla cierre completa con 9 columnas (escritorio) y con 6 (móvil)
    const slotCount = Math.max(COLS * MIN_ROWS, Math.ceil(items.length / 18) * 18);
    const slots = Array.from({ length: slotCount }, (_, i) => {
      const it = items[i];
      if (!it) return '<li class="inv-slot" data-empty="true" aria-hidden="true"></li>';
      const label = `${it.name}${it.quantity > 1 ? `, ${it.quantity} unidades` : ''}`;
      return `<li class="inv-slot" ${it.rarity && it.rarity !== 'comun' ? `data-rarity="${esc(it.rarity)}"` : ''}>
        <button type="button" class="inv-item" data-inv="${i}" aria-pressed="${selectedSlot === i}" aria-label="${esc(label)}" title="${esc(label)}">
          <span class="inv-icon">${ICONS.iconFor(it)}</span>
          ${it.quantity > 1 ? `<span class="inv-qty">${it.quantity}</span>` : ''}
        </button></li>`;
    }).join('');
    const sel = items[selectedSlot];
    const detail = sel ? `
      <div class="inv-detail" aria-live="polite">
        <span class="inv-detail__icon inv-icon">${ICONS.iconFor(sel)}</span>
        <div class="min-w-0">
          <p class="text-white-warm text-lg leading-tight">${esc(sel.name)}</p>
          <p class="text-sm text-silver-muted">${[sel.type, sel.rarity && RARITY[sel.rarity]].filter(Boolean).map(esc).join(' · ')}</p>
          <p class="text-sm text-silver-soft mt-1">Cantidad ${sel.quantity} · Peso ${sel.weight == null ? 'sin dato' : `${lbFmt(sel.weight)} lb c/u (${lbFmt(sel.weight * sel.quantity)} lb)`}${sel.value ? ` · Valor ${sel.value} blines` : ''}</p>
          <p class="text-xs text-silver-muted mt-1">${esc(sel.origin)}</p>
        </div>
      </div>` : '<p class="text-sm text-silver-muted">Tocá un casillero para ver el objeto.</p>';
    const status = inventory === null ? '<p class="text-xs text-silver-muted mt-2">Cargando el inventario de la Cripta…</p>'
      : inventory === false ? '<p class="text-xs text-red-200 mt-2">No se pudo cargar el inventario de la Cripta; se muestra solo el equipo inicial.</p>' : '';
    $('panel-equipo').innerHTML = `
      <div class="ficha-folio">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2>Inventario</h2>
          ${inventory ? `<span class="text-silver-soft"><span class="col-label">blines</span> <strong class="tabular text-white-warm">${Number(inventory.balance || 0).toLocaleString('es-AR')}</strong></span>` : ''}
        </div>
        <div class="inv-carry ${over ? 'is-over' : ''}">
          <div class="flex flex-wrap justify-between gap-2 text-sm">
            <span><span class="col-label">carga</span> <strong class="tabular">${lbFmt(total)}</strong> / ${lbFmt(capacity)} lb <span class="text-silver-muted">(${kg(total)} / ${kg(capacity)} kg)</span></span>
            <span class="text-silver-muted">Empujar, arrastrar o levantar: ${lbFmt(pushDragLift)} lb</span>
          </div>
          <div class="inv-bar" role="meter" aria-label="Carga" aria-valuemin="0" aria-valuemax="${capacity}" aria-valuenow="${Math.round(total)}"><span style="width:${pct}%"></span></div>
          ${over ? `<p class="inv-warn" role="alert">Sobrecargado: llevás ${lbFmt(total - capacity)} lb de más. Con más peso que tu capacidad de carga (Fuerza × 15) solo podés empujar o arrastrar, y tu velocidad baja a 1,5 m.</p>` : ''}
          <p class="text-xs text-silver-muted mt-1">Capacidad = Fuerza ${d.abilities.find((a) => a.key === 'FUE').score} × 15 lb.${unknown ? ` ${unknown} objeto${unknown > 1 ? 's' : ''} sin peso cargado no suma${unknown > 1 ? 'n' : ''}.` : ''}</p>
        </div>
        <ul class="inv-grid" style="--cols:${COLS}" aria-label="Casilleros de inventario">${slots}</ul>
        ${detail}
        ${status}
      </div>
      <div class="ficha-grid-2">
        <div class="ficha-folio"><h2>Defensa</h2>
          <p><span class="ficha-big inline">${d.armorClass.ac}</span> <span class="text-silver-soft">CA</span></p>
          <p class="text-sm text-silver-soft mt-1">${esc(d.armorClass.detail)}</p>
        </div>
        <div class="ficha-folio"><h2>Competencias</h2>
          <ul class="ficha-rows">
            <li><span class="grow"><span class="text-violet-soft">Armaduras:</span> ${esc(d.proficiencies.armor.join(', ') || 'ninguna')}</span></li>
            <li><span class="grow"><span class="text-violet-soft">Armas:</span> ${esc(d.proficiencies.weapons.join(', ') || '—')}</span></li>
          </ul>
        </div>
      </div>`;
  }

  async function loadInventory() {
    try {
      inventory = await apiClient.get(`/characters/${encodeURIComponent(character.shortId)}/inventory`);
    } catch {
      inventory = false;
    }
    if (d && !d.legacy) renderEquipment();
  }

  // ─────────────── Compañeros ───────────────
  const canEditCompanions = () => character.editable?.fields?.includes('sheet') && !character.editable?.narrativeOnly;

  function renderCompanions() {
    const list = d.companions;
    const editable = canEditCompanions();
    const cards = list.map((c, i) => `
      <div class="ficha-companion">
        <div class="flex items-start justify-between gap-2">
          <div><p class="text-white-warm font-semibold">${esc(c.name)}</p><p class="text-sm text-silver-muted">${esc(KIND[c.kind] || c.kind)}${c.type ? ` · ${esc(c.type)}` : ''}</p></div>
          ${editable ? `<button type="button" data-remove="${i}" class="text-sm text-silver-muted hover:text-red-200 px-2 py-1" aria-label="Quitar a ${esc(c.name)}">Quitar</button>` : ''}
        </div>
        <dl><div><dt class="col-label">ca</dt><dd>${esc(c.ac ?? '—')}</dd></div><div><dt class="col-label">pg</dt><dd>${esc(c.hp ?? '—')}</dd></div><div><dt class="col-label">velocidad</dt><dd>${esc(c.speed || '—')}</dd></div></dl>
        ${c.notes ? `<p class="text-sm text-silver-soft mt-2">${esc(c.notes)}</p>` : ''}
      </div>`).join('');
    const suggestions = d.companionSuggestions.map((s) => `
      <li class="flex flex-wrap items-center gap-3 justify-between"><span class="text-silver-soft"><strong class="text-white-warm">${esc(s.name)}</strong> · ${esc(s.text)}</span>
        ${editable ? `<button type="button" class="btn-secondary !py-1.5 !px-3 text-sm" data-suggest="${esc(s.kind)}" data-name="${esc(s.name)}">Agregar</button>` : ''}</li>`).join('');
    $('panel-companeros').innerHTML = `
      <div class="ficha-folio">
        <h2>Compañeros</h2>
        ${list.length ? `<div class="ficha-companions">${cards}</div>` : '<p class="text-silver-soft">Sin familiares, mascotas ni monturas.</p>'}
        ${suggestions ? `<h3>Sugeridos por tu ficha</h3><ul class="space-y-2">${suggestions}</ul>` : ''}
      </div>
      ${editable ? `<form class="ficha-folio" id="companionForm" novalidate>
        <h2>Agregar compañero</h2>
        <div class="grid sm:grid-cols-2 gap-3">
          <label class="text-sm text-silver-soft">Nombre<input name="name" required maxlength="40" class="ficha-field mt-1"></label>
          <label class="text-sm text-silver-soft">Tipo<select name="kind" class="ficha-field mt-1"><option value="familiar">Familiar</option><option value="mascota">Mascota</option><option value="montura">Montura</option></select></label>
          <label class="text-sm text-silver-soft">Especie<input name="type" maxlength="40" list="familiarList" class="ficha-field mt-1" placeholder="Búho, gato, caballo de monta…"></label>
          <div class="grid grid-cols-3 gap-2">
            <label class="text-sm text-silver-soft">CA<input name="ac" type="number" min="0" max="30" inputmode="numeric" class="ficha-field mt-1"></label>
            <label class="text-sm text-silver-soft">PG<input name="hp" type="number" min="0" max="999" inputmode="numeric" class="ficha-field mt-1"></label>
            <label class="text-sm text-silver-soft">Velocidad<input name="speed" maxlength="20" class="ficha-field mt-1" placeholder="9 m"></label>
          </div>
          <label class="text-sm text-silver-soft sm:col-span-2">Notas<input name="notes" maxlength="200" class="ficha-field mt-1"></label>
        </div>
        <datalist id="familiarList">${C.FAMILIARS.map((f) => `<option value="${esc(f)}">`).join('')}</datalist>
        <p id="companionError" class="hidden text-red-300 text-sm mt-2" role="alert"></p>
        <button type="submit" class="btn-primary mt-4">Agregar</button>
      </form>` : `<p class="text-sm text-silver-muted">${character.mode === 'CRIPTA' && character.status === 'APROBADO' ? 'En un personaje aprobado los compañeros los anota un DM.' : 'Los compañeros se editan mientras la ficha se puede editar.'}</p>`}`;
  }

  async function saveCompanions(companions) {
    try {
      const updated = await apiClient.updateCharacter(character.shortId, { sheet: { ...character.sheet, companions } });
      character = { ...character, ...updated, editable: character.editable };
      d = R.deriveSheet(character);
      renderCompanions();
      toast('Compañeros actualizados');
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    }
  }

  // ─────────────── Acciones ───────────────
  function renderActions() {
    const attackRows = d.attacks.map((a) => `
      <tr>
        <td data-wide><span class="text-white-warm">${esc(a.name)}</span> <span class="text-xs text-silver-muted">${esc(a.kind)}${a.proficient ? '' : ' · sin competencia'}</span></td>
        <td>${d20(`Ataque: ${a.name}`, a.toHit)}</td>
        <td>${rollBtn(`Daño: ${a.name}`, a.damage)}</td>
        <td class="text-sm text-silver-soft">${esc(a.damageType)}${a.props.length ? `<span class="block text-xs text-silver-muted">${esc(a.props.join(', '))}</span>` : ''}</td>
      </tr>`).join('');
    const spellRows = d.spellActions.map((s) => {
      const hit = s.toHit !== undefined ? d20(`Ataque: ${s.name}`, s.toHit)
        : s.save ? `<span class="tabular text-sm">CD ${s.save.dc} ${s.save.ability}</span>` : '<span class="text-silver-muted">—</span>';
      const effect = s.damage ? rollBtn(`${s.name}`, s.damage) : s.heal ? rollBtn(`Curación: ${s.name}`, s.heal) : '—';
      return `<tr>
        <td data-wide><span class="text-white-warm">${esc(s.name)}</span> <span class="text-xs text-silver-muted">${s.level ? `nivel ${s.level}` : 'truco'} · ${esc(TIME[s.time] || s.time)} · ${esc(s.range)}</span></td>
        <td>${hit}</td><td>${effect}</td>
        <td class="text-sm text-silver-soft">${esc(s.damageType || '')}${s.note ? `<span class="block text-xs text-silver-muted">${esc(s.note)}</span>` : ''}</td>
      </tr>`;
    }).join('');
    const listOf = (items) => items.length ? `<ul class="ficha-rows">${items.map((a) => `
      <li class="!items-start"><span class="grow"><span class="text-white-warm">${esc(a.label)}</span>${a.spell ? ' <span class="ficha-tag">conjuro</span>' : ''}<span class="block text-sm text-silver-soft">${esc(a.text)}</span></span>${a.roll ? rollBtn(a.label, a.roll) : ''}</li>`).join('')}</ul>` : '<p class="text-silver-muted text-sm">Ninguna.</p>';
    const actions = [...d.featureActions.filter((a) => a.kind === 'action'), ...d.standardActions];
    const head = '<thead><tr><th scope="col">nombre</th><th scope="col">ataque / cd</th><th scope="col">efecto</th><th scope="col">tipo</th></tr></thead>';
    $('panel-acciones').innerHTML = `
      <div class="ficha-folio"><h2>Ataques</h2>
        <table class="ficha-table ficha-table--stack">${head}<tbody>${attackRows}</tbody></table></div>
      ${spellRows ? `<div class="ficha-folio"><h2>Conjuros con tirada</h2><table class="ficha-table ficha-table--stack">${head}<tbody>${spellRows}</tbody></table></div>` : ''}
      <div class="ficha-grid-2">
        <div class="ficha-folio"><h2>Acciones</h2>${listOf(actions)}</div>
        <div class="ficha-folio"><h2>Acciones adicionales</h2>${listOf(d.bonusActions)}<h3>Reacciones</h3>${listOf(d.reactions)}</div>
      </div>`;
  }

  // ─────────────── Pestañas ───────────────
  function selectTab(name, { focus = false, push = true } = {}) {
    if (!TABS.includes(name)) name = TABS[0];
    for (const t of ALL_TABS) {
      const tab = $(`tab-${t}`), panel = $(`panel-${t}`);
      const on = t === name;
      tab.hidden = !TABS.includes(t);
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      panel.hidden = !on;
    }
    const cur = $(`tab-${name}`);
    const strip = $('tabs'); // solo desplaza la tira de pestañas, nunca la página
    if (strip.scrollWidth > strip.clientWidth) { const a = cur.getBoundingClientRect(), b = strip.getBoundingClientRect(); strip.scrollLeft += (a.left + a.width / 2) - (b.left + b.width / 2); }
    if (focus) cur.focus();
    if (push) history.replaceState(null, '', `${location.pathname}${location.search}#${name}`);
  }

  function renderAll() {
    renderHead();
    if (d.legacy) {
      $('tabs').classList.add('hidden');
      ALL_TABS.forEach((t) => { $(`panel-${t}`).hidden = true; });
      $('panel-estadisticas').hidden = false;
      $('panel-estadisticas').innerHTML = `<div class="ficha-folio">
        <h2>Ficha de una versión anterior del asistente</h2>
        <p class="text-silver-soft">Este personaje se creó antes de que el asistente pidiera características, competencias y conjuros, así que no hay ficha completa para mostrar.</p>
        <p class="text-silver-soft mt-2">Creá uno nuevo con el asistente para tener la ficha completa${character.mode === 'CRIPTA' ? ' (para enviarlo a revisión hace falta una ficha completa y legal)' : ''}.</p>
        <a href="creacion-personaje.html" class="btn-primary inline-block mt-4">Ir al asistente</a></div>`;
      return;
    }
    // Como en las fichas de referencia, la pestaña de conjuros solo aparece si el personaje lanza alguno
    TABS = ALL_TABS.filter((t) => t !== 'hechizos' || d.spellcasting || d.racialSpells);
    renderStats();
    renderBackground();
    renderTraits();
    renderSpells();
    renderEquipment();
    renderCompanions();
    renderActions();
    $('attribution').textContent = SP.ATTRIBUTION;
  }

  // ─────────────── Arranque ───────────────
  async function load() {
    const ref = new URLSearchParams(location.search).get('pj');
    if (!ref) {
      $('status').innerHTML = '<p class="text-silver-soft">Falta el personaje. Abrí la ficha desde <a class="text-violet-soft underline" href="mis-personajes.html">Mis personajes</a>.</p>';
      return;
    }
    try {
      character = await apiClient.getCharacter(ref);
      d = R.deriveSheet(character);
      document.title = `${character.name} - Ficha - La Cripta`;
      renderAll();
      $('status').classList.add('hidden');
      $('sheet').classList.remove('hidden');
      if (!d.legacy) {
        selectTab(location.hash.slice(1), { push: false });
        loadInventory();
      }
    } catch (e) {
      if (e.status === 401) return showLoggedOut();
      $('status').innerHTML = `<p class="text-red-200 mb-4">${esc(e.status === 404 ? 'No encontramos ese personaje (o no tenés permiso para verlo).' : e.message)}</p>
        <a href="mis-personajes.html" class="btn-secondary inline-block">Volver a Mis personajes</a>`;
    }
  }

  function showLoggedOut() {
    $('status').classList.add('hidden');
    $('loggedOut').classList.remove('hidden');
  }

  function wire() {
    // Pestañas: clic y flechas (patrón de tabs de ARIA)
    $('tabs').addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (t) selectTab(t.dataset.tab); });
    $('tabs').addEventListener('keydown', (e) => {
      const i = TABS.indexOf(document.activeElement?.dataset?.tab);
      if (i === -1) return;
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      selectTab(TABS[(next + TABS.length) % TABS.length], { focus: true });
    });
    window.addEventListener('hashchange', () => { if (d && !d.legacy) selectTab(location.hash.slice(1), { push: false }); });

    // Tiradas, espacios de conjuro y compañeros
    $('sheet').addEventListener('click', async (e) => {
      const r = e.target.closest('[data-roll]');
      if (r) return roll(r.dataset.label, r.dataset.roll);
      const inv = e.target.closest('[data-inv]');
      if (inv) {
        const i = Number(inv.dataset.inv);
        selectedSlot = selectedSlot === i ? null : i;
        renderEquipment();
        return document.querySelector(`[data-inv="${i}"]`)?.focus();
      }
      const slot = e.target.closest('[data-slot]');
      if (slot) {
        const used = usedSlots();
        const lvl = slot.dataset.slot, i = Number(slot.dataset.i);
        used[lvl] = i < (used[lvl] || 0) ? i : i + 1;
        localStorage.setItem(slotKey(), JSON.stringify(used));
        return renderSpells();
      }
      if (e.target.closest('#longRest')) {
        localStorage.removeItem(slotKey());
        toast('Espacios de conjuro recuperados');
        return renderSpells();
      }
      const rm = e.target.closest('[data-remove]');
      if (rm) {
        const list = d.companions.filter((_, i) => i !== Number(rm.dataset.remove));
        return saveCompanions(list);
      }
      const sug = e.target.closest('[data-suggest]');
      if (sug) {
        const form = $('companionForm');
        form.elements.kind.value = sug.dataset.suggest;
        form.elements.type.value = sug.dataset.name === 'Familiar' ? '' : sug.dataset.name;
        form.elements.name.focus();
      }
    });
    $('sheet').addEventListener('submit', async (e) => {
      if (e.target.id === 'narrativeForm') {
        e.preventDefault();
        const f = e.target.elements;
        const narrativeData = Object.fromEntries(NARRATIVE.map(([k]) => [k, f[k].value.trim()]));
        const btn = e.target.querySelector('[type="submit"]');
        btn.disabled = true;
        try {
          // Con el personaje aprobado el backend solo acepta sheet.narrative; si no, va la ficha completa.
          const sheet = character.editable?.narrativeOnly ? { narrative: narrativeData } : { ...character.sheet, narrative: narrativeData };
          const updated = await apiClient.updateCharacter(character.shortId, { sheet });
          character = { ...character, ...updated, editable: character.editable };
          d = R.deriveSheet(character);
          renderBackground();
          toast('Detalles guardados');
        } catch (err) {
          toast(err.message, 'error');
          btn.disabled = false;
        }
        return;
      }
      if (e.target.id !== 'companionForm') return;
      e.preventDefault();
      const f = e.target.elements;
      const name = f.name.value.trim();
      if (!name) {
        $('companionError').textContent = 'Poné un nombre.';
        $('companionError').classList.remove('hidden');
        return f.name.focus();
      }
      const num = (v) => (v === '' ? null : Math.max(0, Math.min(999, parseInt(v, 10) || 0)));
      const companion = { name, kind: f.kind.value, type: f.type.value.trim(), ac: num(f.ac.value), hp: num(f.hp.value), speed: f.speed.value.trim(), notes: f.notes.value.trim() };
      const btn = e.target.querySelector('[type="submit"]');
      btn.disabled = true;
      const ok = await saveCompanions([...d.companions, companion]);
      if (!ok) btn.disabled = false;
    });

    $('rollClear').addEventListener('click', () => { rollLog.length = 0; $('rollList').innerHTML = ''; $('rollLog').dataset.empty = 'true'; });
    $('loginBtn').addEventListener('click', () => apiClient.goToLogin());

    // Las pestañas quedan pegadas justo debajo de la barra de navegación.
    const nav = document.querySelector('nav.fixed');
    if (nav && window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--nav-h', `${nav.offsetHeight}px`)).observe(nav);
  }

  document.addEventListener('DOMContentLoaded', () => {
    wire();
    if (!apiClient.isLoggedIn()) return showLoggedOut();
    load();
  });
})();
