// pages/mesa.html?c=CA-XXXXXX — Mesa virtual (Etapas 1 a 3; consola de acciones en mesa-console.js, combate en mesa-combat.js).
// Arriba (≈45 %): tarjetas de los PJ de la campaña. Abajo (≈55 %): dados, constructor, resultado e historial.
// El servidor genera cada tirada y decide permisos; acá solo se arma, se anima y se muestra.
(function () {
  const A = window.CampaignsApi;
  const T = window.CriptaTable;
  const { esc, toast, getMe } = window.CriptaUI;
  const icon = (it) => (window.CriptaItemIcons ? window.CriptaItemIcons.iconFor(it) : '');
  const $ = (id) => document.getElementById(id);
  const ref = (new URLSearchParams(location.search).get('c') || '').toUpperCase();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DRAFT_KEY = `mesaDraft:${ref}`;

  const state = {
    table: null,          // respuesta de /table
    rolls: [],            // historial visible (más nuevo primero)
    rollIds: new Set(),
    selected: null,       // linkId con el que se tira
    draft: loadDraft(),   // tirada en construcción: { counts, mod, formula, label, visibility }
    rolling: false,
    live: false,
    moreRolls: true
  };

  function loadDraft() {
    try { return { counts: {}, mod: 0, formula: '', label: '', visibility: '', ...JSON.parse(sessionStorage.getItem(DRAFT_KEY) || '{}') }; } catch { return { counts: {}, mod: 0, formula: '', label: '', visibility: '' }; }
  }
  const saveDraft = () => sessionStorage.setItem(DRAFT_KEY, JSON.stringify(state.draft));
  const errText = (e) => e?.message || 'Algo salió mal.';
  const isDm = () => !!state.table?.me.isDm;
  const settings = () => state.table?.campaign.settings || T.DEFAULT_SETTINGS;
  const cardOf = (linkId) => state.table?.cards.find((c) => c.linkId === linkId);
  const canSelf = (cd, field) => cd.mine && settings().selfManage[field];
  const canEdit = (cd, field) => isDm() || canSelf(cd, field);
  const time = (d) => new Date(d).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });

  // ─────────────── Tarjetas ───────────────

  function initials(name) { return String(name).split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase(); }

  function handSlot(h, label) {
    if (!h) return `<span class="mc-hand mc-hand--empty" title="${label}: vacía"><span class="mc-hand__icon" aria-hidden="true">—</span><span class="sr-only">${label}: vacía</span></span>`;
    const detail = h.weapon ? ` (${h.weapon.dice} ${h.weapon.type})` : '';
    return `<span class="mc-hand" title="${esc(`${label}: ${h.name}${detail}`)}" tabindex="0"><span class="mc-hand__icon" aria-hidden="true">${icon(h)}</span><span class="mc-hand__name">${esc(h.name)}</span><span class="sr-only">${label}</span></span>`;
  }

  /** XP con la tabla del servidor: «actual / próximo nivel» y el tier; en las fichas libres, solo el número. */
  function xpStat(ch) {
    const p = ch.progress;
    if (!p) return `<div><dt>XP</dt><dd>${ch.xp}</dd></div>`;
    const tip = p.nextLevel ? `Tier ${p.tier}. Nivel ${p.nextLevel} con ${p.nextXp} XP.${p.canLevelUp ? ' Ya puede subir de nivel.' : p.reason ? ` ${p.reason}` : ''}` : `Tier ${p.tier}. Nivel máximo del servidor.`;
    return `<div class="mc-xp ${p.canLevelUp ? 'is-up' : ''}" title="${esc(tip)}"><dt>XP</dt><dd>${ch.xp}${p.nextLevel ? `<small>/${p.nextXp}</small>` : ' <small>máx</small>'}${p.canLevelUp ? ' <span aria-label="Puede subir de nivel">⬆</span>' : ''}</dd></div>`;
  }

  /** Miniatura del PJ de una tirada: se toma de las tarjetas de la mesa. */
  function rollPortrait(r) {
    if (!r.character) return '';
    const cd = state.table?.cards.find((x) => x.linkId === r.character.linkId || x.character.shortId === r.character.shortId);
    const pic = cd?.character.portrait;
    return `<span class="roll__pic" aria-hidden="true">${pic ? `<img src="${esc(pic)}" alt="">` : esc(initials(r.character.name || ''))}</span>`;
  }

  function cardHtml(cd) {
    const ch = cd.character;
    const pct = Math.max(0, Math.min(100, Math.round((cd.hp.current / cd.hp.max) * 100)));
    const lvl = pct > 50 ? 'ok' : pct > 25 ? 'mid' : 'low';
    const selected = state.selected === cd.linkId;
    const lifeIcon = { vivo: '●', inconsciente: '◐', muerto: '✕' }[cd.life.id];
    const editHands = canEdit(cd, 'hands');
    const turn = window.MesaCombat?.turnLinkId() === cd.linkId;
    return `
      <article class="mc ${selected ? 'is-selected' : ''} ${cd.active ? 'is-active' : ''} ${turn ? 'is-turn' : ''} mc--${cd.life.id}" data-link="${cd.linkId}" aria-label="${esc(ch.name)}${turn ? ' (su turno)' : ''}">
        ${turn ? '<span class="mc__turn">▶ Su turno</span>' : ''}
        <header class="mc__head">
          <button class="mc__portrait" type="button" data-select="${cd.linkId}" aria-pressed="${selected}" title="${selected ? 'Tirando con este personaje' : 'Tirar con este personaje'}">
            ${ch.portrait ? `<img src="${esc(ch.portrait)}" alt="">` : `<span aria-hidden="true">${esc(initials(ch.name))}</span>`}
          </button>
          <div class="mc__id">
            <h3 class="mc__name">${esc(ch.name)}</h3>
            <p class="mc__sub">Nv ${ch.level} · ${esc(ch.className || '')} · <span class="mc__dni">${esc(ch.shortId)}</span></p>
            <p class="mc__sub"><span class="mc-origin mc-origin--${ch.mode === 'CRIPTA' ? 'cripta' : 'libre'}">${esc(ch.origin)}</span> · ${esc(cd.player || '')}</p>
          </div>
          ${selected ? '<span class="mc__sel" title="Seleccionado para tirar">◆<span class="sr-only">Seleccionado</span></span>' : ''}
        </header>
        <button class="mc-hp mc-hp--${lvl}" type="button" data-hp="${cd.linkId}" aria-label="Vida ${cd.hp.current} de ${cd.hp.max}${cd.hp.temp ? `, ${cd.hp.temp} temporales` : ''}. ${canEdit(cd, 'hp') ? 'Editar' : 'Ver detalle'}">
          <span class="mc-hp__bar" style="width:${pct}%"></span>
          <span class="mc-hp__text">${cd.hp.current} / ${cd.hp.max}${cd.hp.temp ? ` <span class="mc-hp__temp">+${cd.hp.temp} tmp</span>` : ''}</span>
          <span class="mc-hp__edit" aria-hidden="true">${canEdit(cd, 'hp') ? '✎' : '🔍'}</span>
        </button>
        <dl class="mc-stats">
          <div><dt>CA</dt><dd>${ch.ac ?? '—'}</dd></div>
          ${xpStat(ch)}
          <div><dt>Blines</dt><dd>${ch.blines ?? '—'}</dd></div>
          <div><dt>Estado</dt><dd class="mc-life mc-life--${cd.life.id}"><span aria-hidden="true">${lifeIcon}</span> ${cd.life.label}</dd></div>
        </dl>
        <div class="mc-hands" aria-label="Manos">
          ${handSlot(cd.hands.main, 'Mano dominante')}
          ${handSlot(cd.hands.off, 'Mano secundaria')}
          ${editHands ? `<button class="mc-mini" type="button" data-hands="${cd.linkId}" aria-label="Cambiar lo que tiene en las manos">⇄</button>` : ''}
        </div>
        <div class="mc-conds">
          ${cd.conditions.map((x) => `<span class="mc-cond" title="${esc([x.name, x.note, x.rounds ? `${x.rounds} rondas` : '', x.source ? `por ${x.source}` : ''].filter(Boolean).join(' · '))}">${esc(x.name)}</span>`).join('') || '<span class="mc-cond mc-cond--none">Sin condiciones</span>'}
          ${canEdit(cd, 'conditions') ? `<button class="mc-mini" type="button" data-conds="${cd.linkId}" aria-label="Editar condiciones">＋</button>` : ''}
        </div>
        <footer class="mc__foot">
          ${cd.mine
            ? (cd.active ? '<span class="mc-inuse">✓ En uso</span>' : `<button class="mc-use" type="button" data-use="${cd.linkId}">Usar este personaje</button>`)
            : (cd.active ? '<span class="mc-inuse mc-inuse--other">En uso</span>' : '')}
        </footer>
      </article>`;
  }

  function renderCards() {
    const t = state.table;
    const box = $('mesaCards');
    if (!t.cards.length) {
      box.innerHTML = `<p class="mesa-empty">No hay personajes aprobados en la campaña. <a href="campanas.html?c=${esc(ref)}">Sumá o aprobá personajes</a>.</p>`;
    } else {
      box.innerHTML = t.cards.map(cardHtml).join('');
    }
    renderRollingAs();
    window.MesaConsole?.setCharacter(state.selected);
  }

  // ─────────────── Dados ───────────────

  const DIE_SHAPES = { 4: 'd4', 6: 'd6', 8: 'd8', 10: 'd10', 12: 'd12', 20: 'd20', 100: 'd100' };

  function renderDiceBar() {
    $('mesaDice').innerHTML = T.DICE.map((s) => {
      const n = state.draft.counts[s] || 0;
      return `
        <div class="die-pick ${n ? 'is-on' : ''}">
          <button class="die die--${DIE_SHAPES[s]}" type="button" data-die="${s}" aria-label="Agregar un d${s}${n ? ` (hay ${n})` : ''}" aria-pressed="${n > 0}">
            <span class="die__face" aria-hidden="true">${s === 100 ? '%' : s}</span>
          </button>
          <span class="die-pick__label">1d${s}</span>
          ${n ? `<span class="die-pick__count" aria-hidden="true">×${n}</span><button class="die-pick__minus" type="button" data-die-minus="${s}" aria-label="Quitar un d${s}">−</button>` : ''}
        </div>`;
    }).join('');
  }

  /** La fórmula escrita manda; los botones de dados la reescriben. */
  function syncFormulaFromCounts() {
    if (Object.keys(state.draft.counts).length) state.draft.formula = T.buildFormula(state.draft.counts, state.draft.mod);
    else {
      // Fórmula escrita a mano: el modificador reemplaza los números sueltos y conserva los dados
      const dice = T.parseFormula($('mesaFormula').value).terms.filter((t) => t.kind === 'dice');
      const v = Math.trunc(state.draft.mod || 0);
      state.draft.formula = dice.length ? T.formatTerms(v ? [...dice, { kind: 'mod', value: v }] : dice) : '';
    }
    $('mesaFormula').value = state.draft.formula;
    validateFormula();
    saveDraft();
  }

  function validateFormula() {
    const f = $('mesaFormula').value.trim();
    const { errors } = f ? T.parseFormula(f) : { errors: [] };
    $('mesaFormulaErr').textContent = errors[0] || '';
    $('mesaFormula').setAttribute('aria-invalid', String(!!errors.length));
    $('mesaRoll').disabled = !f || !!errors.length || state.rolling;
    return !errors.length && !!f;
  }

  function renderVisibility() {
    const sel = $('mesaVis');
    const opts = [['PUBLICA', 'Pública']];
    if (isDm() || settings().allowPrivateRolls) opts.push(['PRIVADA', isDm() ? 'Privada (vos y quien tira)' : 'Privada (vos y el DM)']);
    if (isDm()) opts.push(['DM', 'Oculta (solo DM)']);
    const want = state.draft.visibility || (isDm() ? 'PUBLICA' : settings().defaultVisibility);
    sel.innerHTML = opts.map(([v, l]) => `<option value="${v}" ${v === want ? 'selected' : ''}>${l}</option>`).join('');
  }

  function renderCripta() {
    const can = !!state.table.me.criptaRoll;
    $('mesaCriptaBox').hidden = !can;
    $('mesaCripta').checked = can && sessionStorage.getItem('criptaRoll') === ref;
  }

  function renderRollingAs() {
    const cd = state.selected ? cardOf(state.selected) : null;
    $('mesaAs').innerHTML = cd
      ? `Tirando como <strong>${esc(cd.character.name)}</strong> <button class="mesa-link" type="button" data-unselect>sin personaje</button>`
      : `Tirando como <strong>${esc(state.table.me.username)}</strong>${isDm() ? ' (DM)' : ''}`;
  }

  // ─────────────── Resultado e historial ───────────────

  const VIS = { PUBLICA: ['Pública', '👁'], PRIVADA: ['Privada', '🔒'], DM: ['Solo DM', '🜏'] };

  function termsHtml(terms) {
    return terms.map((t, i) => {
      const sign = i === 0 ? (t.kind === 'dice' ? (t.sign < 0 ? '−' : '') : (t.value < 0 ? '−' : '')) : ((t.kind === 'dice' ? t.sign < 0 : t.value < 0) ? ' − ' : ' + ');
      if (t.kind === 'mod') return `${sign}<span class="rt-mod">${Math.abs(t.value)}</span>`;
      const res = t.results.map((r) => `<span class="rt-die die--${DIE_SHAPES[t.sides] || 'dx'} ${r === t.sides ? 'is-max' : r === 1 ? 'is-min' : ''}" title="d${t.sides}">${r}</span>`).join('');
      return `${sign}<span class="rt-group"><span class="rt-label">${t.count}d${t.sides}</span>${res}</span>`;
    }).join('');
  }

  function rollHtml(r) {
    const [visLabel, visIcon] = VIS[r.visibility] || VIS.PUBLICA;
    const nat = r.terms.length && r.terms[0].kind === 'dice' && r.terms[0].sides === 20 && r.terms[0].count === 1 ? r.terms[0].results[0] : null;
    const used = r.context?.kind === 'uso';
    if (r.context?.kind === 'evento') {
      return `<li class="roll roll--event ${r.visibility !== 'PUBLICA' ? 'roll--hidden' : ''}"><span class="roll__event">⚔ ${esc(r.label || '')}</span><span class="roll__time">${time(r.at)}${r.visibility !== 'PUBLICA' ? ` · ${VIS[r.visibility][1]}` : ''}</span></li>`;
    }
    const extra = [r.context?.target ? `→ ${r.context.target}` : '', ...(r.context?.spent || []), r.context?.approval === 'PENDIENTE' ? '⏳ Para aprobar por el DM' : ''].filter(Boolean);
    return `
      <li class="roll ${r.visibility !== 'PUBLICA' ? 'roll--hidden' : ''}">
        <div class="roll__top">
          <span class="roll__who">${rollPortrait(r)}<span>${esc(r.character?.name || r.user || '')}${r.character ? ` <span class="roll__user">(${esc(r.user || '')})</span>` : ''}</span></span>
          <span class="roll__time">${time(r.at)}</span>
        </div>
        ${r.label ? `<p class="roll__label">${esc(r.label)}</p>` : ''}
        ${used ? '' : `<div class="roll__body">
          <span class="roll__terms">${termsHtml(r.terms)}</span>
          <span class="roll__total ${nat === 20 ? 'is-crit' : nat === 1 ? 'is-fumble' : ''}" aria-label="Total ${r.total}">${r.total}</span>
        </div>`}
        ${extra.length ? `<p class="roll__extra">${extra.map(esc).join(' · ')}</p>` : ''}
        <p class="roll__meta">${used ? 'Uso registrado' : `<code>${esc(r.formula)}</code>`} · <span class="roll__vis">${visIcon} ${visLabel}</span>${r.context?.cripta ? ' · <strong>Cripta</strong>' : ''}${nat === 20 ? ' · <strong>¡20 natural!</strong>' : nat === 1 ? ' · <strong>1 natural</strong>' : ''}</p>
      </li>`;
  }

  function renderHistory() {
    $('mesaHistory').innerHTML = state.rolls.length
      ? state.rolls.map(rollHtml).join('') + (state.moreRolls ? '<li class="roll-more"><button class="mesa-link" type="button" id="mesaMore">Ver tiradas anteriores</button></li>' : '')
      : '<li class="mesa-empty">Todavía no hay tiradas en esta campaña.</li>';
  }

  function addRoll(r, top = true) {
    if (state.rollIds.has(r.id)) return false;
    state.rollIds.add(r.id);
    if (top) state.rolls.unshift(r); else state.rolls.push(r);
    return true;
  }

  function showResult(r) {
    $('mesaResult').innerHTML = `
      <p class="res__who">${esc(r.character?.name || r.user)}${r.label ? ` · ${esc(r.label)}` : ''}</p>
      <p class="res__total">${r.total}</p>
      <p class="res__terms">${termsHtml(r.terms)}</p>
      <p class="res__meta"><code>${esc(r.formula)}</code>${r.visibility !== 'PUBLICA' ? ` · ${VIS[r.visibility][1]} ${VIS[r.visibility][0]}` : ''}</p>`;
  }

  /** Animación visual mientras el servidor tira: caras que cambian rápido. No decide nada. */
  function animate(formula) {
    const { terms } = T.parseFormula(formula);
    const dice = [];
    for (const t of terms) if (t.kind === 'dice') for (let i = 0; i < Math.min(t.count, 8); i++) dice.push(t.sides);
    $('mesaResult').innerHTML = `<div class="res__tumble" aria-hidden="true">${dice.map((s) => `<span class="tumble die--${DIE_SHAPES[s] || 'd20'}"><span>${s}</span></span>`).join('')}</div><p class="sr-only" role="status">Tirando…</p>`;
    if (reduceMotion) return () => {};
    const nodes = [...$('mesaResult').querySelectorAll('.tumble span')];
    const id = setInterval(() => nodes.forEach((n, i) => { n.textContent = 1 + Math.floor(Math.random() * dice[i]); }), 70);
    return () => clearInterval(id);
  }

  async function doRoll() {
    if (state.rolling || !validateFormula()) return;
    state.rolling = true;
    $('mesaRoll').disabled = true;
    const formula = $('mesaFormula').value.trim();
    const stop = animate(formula);
    const wait = new Promise((r) => setTimeout(r, reduceMotion ? 0 : 650));
    try {
      const [r] = await Promise.all([A.roll(ref, {
        formula, label: $('mesaLabel').value.trim() || undefined, visibility: $('mesaVis').value, linkId: state.selected || undefined
      }), wait]);
      stop();
      showResult(r);
      if (addRoll(r)) renderHistory();
    } catch (e) {
      stop();
      $('mesaResult').innerHTML = `<p class="res__err" role="alert">${esc(errText(e))}</p>`;
    } finally {
      state.rolling = false;
      validateFormula();
    }
  }

  // ─────────────── Diálogos ───────────────

  function dialog(title, body, { wide = false } = {}) {
    const d = document.createElement('dialog');
    d.className = `mesa-dlg ${wide ? 'mesa-dlg--wide' : ''}`;
    d.innerHTML = `<div class="mesa-dlg__head"><h2>${esc(title)}</h2><button type="button" class="mesa-dlg__x" data-close aria-label="Cerrar">✕</button></div><div class="mesa-dlg__body">${body}</div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => d.remove());
    d.showModal();
    return d;
  }

  const ACTION_LABEL = { 'table.hp.damage': 'Daño', 'table.hp.heal': 'Curación', 'table.hp.set': 'Vida fijada', 'table.hp.temp': 'Temporales', 'table.conditions': 'Condiciones', 'table.hands': 'Manos', 'campaign.character.review': 'Revisión del DM', 'campaign.character.link': 'Entró a la campaña', 'campaign.character.remove': 'Salió de la campaña' };

  async function loadHistory(cd, box) {
    if (!isDm() && !cd.mine) { box.innerHTML = '<p class="mesa-note">El historial lo ven el dueño del PJ y el DM.</p>'; return; }
    box.innerHTML = '<p class="mesa-note">Cargando historial…</p>';
    try {
      const rows = await A.history(ref, cd.linkId);
      box.innerHTML = rows.length ? `<ol class="hist">${rows.map((h) => {
        const b = h.before || {}, a = h.after || {};
        let change = '';
        if ('hp' in a || 'temp' in a) {
          if (b.hp !== a.hp) change += `Vida ${b.hp ?? '—'} → ${a.hp}. `;
          if (b.temp !== a.temp) change += `Temporales ${b.temp ?? 0} → ${a.temp}. `;
          if (String(b.conditions) !== String(a.conditions)) change += `Condiciones: ${(a.conditions || []).join(', ') || 'ninguna'}. `;
        } else if (a.status) change = `${b.status ? `${b.status} → ` : ''}${a.status}`;
        return `<li><span class="hist__when">${new Date(h.at).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span> <strong>${esc(ACTION_LABEL[h.action] || h.action)}</strong> por ${esc(h.by)} · ${esc(change.trim())}${h.reason ? ` <em>«${esc(h.reason)}»</em>` : ''}</li>`;
      }).join('')}</ol>` : '<p class="mesa-note">Sin cambios registrados.</p>';
    } catch (e) { box.innerHTML = `<p class="res__err">${esc(errText(e))}</p>`; }
  }

  function openHp(cd) {
    const editHp = canEdit(cd, 'hp'), editTemp = canEdit(cd, 'temp');
    const d = dialog(`Vida de ${cd.character.name}`, `
      <p class="hpd__now"><span class="hpd__big">${cd.hp.current}</span> / ${cd.hp.max} PG${cd.hp.temp ? ` · <strong>${cd.hp.temp}</strong> temporales` : ''} · ${cd.life.label}</p>
      ${editHp || editTemp ? `
      <form class="hpd" novalidate>
        <label>Cantidad <input name="amount" type="number" min="0" max="9999" inputmode="numeric" required autofocus></label>
        <label>Motivo <span class="mesa-hint">(opcional)</span><input name="reason" maxlength="200" placeholder="Ej.: flecha del goblin"></label>
        <div class="hpd__btns">
          ${editHp ? '<button class="hpd__b hpd__b--dmg" value="damage">Recibir daño</button><button class="hpd__b hpd__b--heal" value="heal">Recuperar vida</button><button class="hpd__b" value="set">Fijar vida actual</button>' : ''}
          ${editTemp ? '<button class="hpd__b" value="temp">Fijar temporales</button>' : ''}
        </div>
        <p class="res__err" data-err role="alert"></p>
        <p class="mesa-note">El daño consume primero los temporales. Todo cambio queda registrado.</p>
      </form>` : `<p class="mesa-note">${cd.mine ? 'El DM desactivó la auto-gestión de la vida: solo puede cambiarla el DM.' : 'Solo el dueño del personaje (si el DM lo habilita) y el DM pueden cambiar su vida.'}</p>`}
      <h3 class="mesa-h3">Historial de cambios</h3><div data-hist></div>`);
    loadHistory(cd, d.querySelector('[data-hist]'));
    d.querySelector('form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const op = e.submitter?.value;
      const f = new FormData(e.target);
      const amount = Number(f.get('amount'));
      const err = d.querySelector('[data-err]');
      if (f.get('amount') === '' || !Number.isInteger(amount) || amount < 0) { err.textContent = 'Poné una cantidad entera de 0 o más.'; return; }
      e.submitter.disabled = true;
      try {
        const updated = await A.hp(ref, cd.linkId, op, amount, f.get('reason') || undefined);
        replaceCard(updated);
        d.close();
        toast(`${cd.character.name}: ${updated.hp.current}/${updated.hp.max} PG${updated.hp.temp ? ` (+${updated.hp.temp})` : ''}.`);
      } catch (ex) { err.textContent = errText(ex); e.submitter.disabled = false; }
    });
  }

  function openConditions(cd) {
    const MC = window.MesaCombat;
    if (MC?.hasOptions()) {
      const d = dialog(`Condiciones de ${cd.character.name}`, `<form class="condd">${MC.conditionsForm(cd.conditions)}<p class="res__err" data-err role="alert"></p><div class="hpd__btns"><button class="hpd__b" value="save">Guardar condiciones</button></div></form>`, { wide: true });
      d.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        e.submitter.disabled = true;
        try { replaceCard(await A.conditions(ref, cd.linkId, MC.readConditions(e.target, cd.conditions))); d.close(); window.MesaCombat?.refresh(); }
        catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); e.submitter.disabled = false; }
      });
      return;
    }
    const have = new Map(cd.conditions.map((x) => [x.id, x]));
    const list = Object.entries(state.table.conditions);
    const custom = cd.conditions.filter((x) => x.id.startsWith('custom:'));
    const d = dialog(`Condiciones de ${cd.character.name}`, `
      <form class="condd">
        <fieldset><legend class="sr-only">Condiciones</legend>
          <div class="condd__grid">${list.map(([id, name]) => `<label class="condd__opt"><input type="checkbox" name="c" value="${id}" ${have.has(id) ? 'checked' : ''}> ${esc(name)}</label>`).join('')}
          ${custom.map((x) => `<label class="condd__opt"><input type="checkbox" name="c" value="${esc(x.id)}" checked> ${esc(x.name)}</label>`).join('')}</div>
        </fieldset>
        <label>Otra condición <span class="mesa-hint">(personalizada)</span><input name="custom" maxlength="30" pattern="[\\p{L}\\d ]{2,30}" placeholder="Ej.: Maldito"></label>
        <div class="condd__row">
          <label>Duración en rondas <span class="mesa-hint">(opcional, para las nuevas)</span><input name="rounds" type="number" min="1" max="100"></label>
          <label>Origen <span class="mesa-hint">(opcional)</span><input name="source" maxlength="60" placeholder="Ej.: veneno de araña"></label>
        </div>
        <p class="res__err" data-err role="alert"></p>
        <div class="hpd__btns"><button class="hpd__b" value="save">Guardar condiciones</button></div>
      </form>`);
    d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const rounds = Number(f.get('rounds')) || null;
      const source = String(f.get('source') || '').trim() || null;
      const ids = f.getAll('c');
      const extra = String(f.get('custom') || '').trim();
      if (extra) ids.push(`custom:${extra}`);
      const conditions = ids.map((id) => have.get(id) || { id, rounds: rounds || undefined, source: source || undefined });
      e.submitter.disabled = true;
      try { replaceCard(await A.conditions(ref, cd.linkId, conditions)); d.close(); } catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); e.submitter.disabled = false; }
    });
  }

  function openHands(cd) {
    const opts = (sel) => `<option value="">Vacía</option>${cd.hands.options.map((o) => `<option value="${esc(o.key)}" ${sel?.key === o.key ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}`;
    const d = dialog(`Manos de ${cd.character.name}`, `
      <form class="condd">
        <label>Mano dominante <select name="main">${opts(cd.hands.main)}</select></label>
        <label>Mano secundaria <select name="off">${opts(cd.hands.off)}</select></label>
        <p class="mesa-note">Solo aparecen armas, escudos y objetos de protección del equipo del personaje.</p>
        <p class="res__err" data-err role="alert"></p>
        <div class="hpd__btns"><button class="hpd__b" value="save">Guardar</button></div>
      </form>`);
    d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      e.submitter.disabled = true;
      try { replaceCard(await A.hands(ref, cd.linkId, f.get('main') || null, f.get('off') || null)); d.close(); } catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); e.submitter.disabled = false; }
    });
  }

  function replaceCard(updated) {
    const i = state.table.cards.findIndex((c) => c.linkId === updated.linkId);
    if (i >= 0) state.table.cards[i] = { ...updated, active: state.table.cards[i].active };
    renderCards();
  }

  // ─────────────── Carga y eventos ───────────────

  async function loadTable() {
    const t = await A.table(ref);
    state.table = t;
    document.title = `Mesa · ${t.campaign.name} - La Cripta`;
    $('mesaTitle').textContent = t.campaign.name;
    $('mesaBack').href = `campanas.html?c=${encodeURIComponent(ref)}`;
    $('mesaRole').textContent = t.me.isDm ? 'DM' : 'Jugador';
    // Selección por defecto: el PJ que uso (o el que tenía elegido si sigue en la mesa)
    if (!state.selected || !cardOf(state.selected)) state.selected = t.cards.find((c) => c.mine && c.active)?.linkId || null;
    renderCards();
    renderVisibility();
    renderCripta();
  }

  async function loadRolls(older = false) {
    const before = older && state.rolls.length ? state.rolls[state.rolls.length - 1].at : null;
    const rows = await A.rolls(ref, before);
    if (older) { rows.forEach((r) => addRoll(r, false)); state.moreRolls = rows.length >= 50; }
    else {
      // refresco: agrega las nuevas arriba, en orden
      rows.slice().reverse().forEach((r) => addRoll(r, true));
      state.rolls.sort((a, b) => new Date(b.at) - new Date(a.at));
      if (!state.rolls.length || rows.length < 50) state.moreRolls = rows.length >= 50;
    }
    renderHistory();
  }

  function bind() {
    $('mesaDice').addEventListener('click', (e) => {
      const add = e.target.closest('[data-die]');
      const minus = e.target.closest('[data-die-minus]');
      if (!add && !minus) return;
      const s = Number((add || minus).dataset.die || minus.dataset.dieMinus);
      const c = state.draft.counts;
      c[s] = Math.max(0, Math.min(T.LIMITS.maxDice, (c[s] || 0) + (add ? 1 : -1)));
      if (!c[s]) delete c[s];
      renderDiceBar();
      syncFormulaFromCounts();
      $('mesaDice').querySelector(`[data-die="${s}"]`)?.focus();
    });
    $('mesaModMinus').addEventListener('click', () => { state.draft.mod = Math.max(-T.LIMITS.maxMod, (state.draft.mod || 0) - 1); $('mesaMod').value = state.draft.mod; syncFormulaFromCounts(); });
    $('mesaModPlus').addEventListener('click', () => { state.draft.mod = Math.min(T.LIMITS.maxMod, (state.draft.mod || 0) + 1); $('mesaMod').value = state.draft.mod; syncFormulaFromCounts(); });
    $('mesaMod').addEventListener('input', () => { state.draft.mod = Math.trunc(Number($('mesaMod').value) || 0); syncFormulaFromCounts(); });
    $('mesaFormula').addEventListener('input', () => {
      // escribir a mano reemplaza la selección de los botones
      state.draft.formula = $('mesaFormula').value;
      state.draft.counts = {};
      state.draft.mod = T.parseFormula(state.draft.formula).terms.filter((t) => t.kind === 'mod').reduce((a, t) => a + t.value, 0);
      $('mesaMod').value = state.draft.mod;
      renderDiceBar();
      validateFormula();
      saveDraft();
    });
    $('mesaLabel').addEventListener('input', () => { state.draft.label = $('mesaLabel').value; saveDraft(); });
    $('mesaCripta').addEventListener('change', (e) => {
      if (e.target.checked) sessionStorage.setItem('criptaRoll', ref); else sessionStorage.removeItem('criptaRoll');
    });
    $('mesaVis').addEventListener('change', () => { state.draft.visibility = $('mesaVis').value; saveDraft(); });
    $('mesaClear').addEventListener('click', () => {
      state.draft = { counts: {}, mod: 0, formula: '', label: '', visibility: state.draft.visibility };
      $('mesaMod').value = 0; $('mesaLabel').value = ''; $('mesaFormula').value = '';
      renderDiceBar(); validateFormula(); saveDraft();
      $('mesaFormula').focus();
    });
    $('mesaForm').addEventListener('submit', (e) => { e.preventDefault(); doRoll(); });
    document.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => {
      $('mesaFormula').value = b.dataset.quick;
      $('mesaFormula').dispatchEvent(new Event('input'));
      doRoll();
    }));

    $('mesaAs').addEventListener('click', (e) => { if (e.target.closest('[data-unselect]')) { state.selected = null; renderCards(); } });
    $('mesaHistory').addEventListener('click', async (e) => {
      if (!e.target.closest('#mesaMore')) return;
      e.target.disabled = true;
      try { await loadRolls(true); } catch (ex) { toast(errText(ex), 'error'); }
    });

    $('mesaCards').addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const id = b.dataset.select || b.dataset.hp || b.dataset.use || b.dataset.hands || b.dataset.conds;
      const cd = id && cardOf(id);
      if (!cd) return;
      if (b.dataset.select) {
        if (!isDm() && !cd.mine) { toast('Solo podés tirar con tus personajes.', 'error'); return; }
        state.selected = state.selected === cd.linkId ? null : cd.linkId;
        renderCards();
      } else if (b.dataset.hp) openHp(cd);
      else if (b.dataset.hands) openHands(cd);
      else if (b.dataset.conds) openConditions(cd);
      else if (b.dataset.use) {
        b.disabled = true;
        try {
          await A.use(ref, cd.linkId);
          state.selected = cd.linkId;
          await loadTable();
          toast(`Usando a ${cd.character.name}.`);
        } catch (ex) { toast(errText(ex), 'error'); b.disabled = false; }
      }
    });
  }

  function setLive(on) {
    state.live = on;
    const el = $('mesaLive');
    el.textContent = on ? 'En vivo' : 'Sin conexión en vivo: se actualiza cada 10 s';
    el.dataset.on = String(on);
  }

  async function start() {
    if (!ref) { $('mesaMain').innerHTML = '<p class="mesa-empty">Falta la campaña. <a href="campanas.html">Elegí una</a>.</p>'; return; }
    const me = await getMe();
    if (!me) {
      $('mesaMain').innerHTML = '<p class="mesa-empty">Entrá con tu cuenta para usar la mesa. <button class="mesa-link" id="mesaLogin" type="button">Entrar</button></p>';
      $('mesaLogin').addEventListener('click', () => apiClient.goToLogin());
      return;
    }
    renderDiceBar();
    window.MesaConsole?.init({
      ref, dialog, termsHtml, replaceCard, isDm,
      visOptions: () => $('mesaVis').innerHTML,
      pushRolls: (rows) => { let changed = false; for (const r of rows) changed = addRoll(r) || changed; if (changed) renderHistory(); }
    });
    try {
      await loadTable();
      await window.MesaCombat?.init({
        ref, dialog,
        select: (linkId) => { if (linkId && state.selected !== linkId && cardOf(linkId)) { state.selected = linkId; renderCards(); } },
        onChange: () => { if (state.table) renderCards(); }
      });
    } catch (e) {
      $('mesaMain').innerHTML = `<p class="mesa-empty" role="alert">${esc(errText(e))} <a href="campanas.html">Volver a Campañas</a></p>`;
      return;
    }
    // Restaurar la tirada en construcción
    $('mesaFormula').value = state.draft.formula || '';
    $('mesaMod').value = state.draft.mod || 0;
    $('mesaLabel').value = state.draft.label || '';
    renderDiceBar();
    validateFormula();
    bind();
    loadRolls().catch((e) => toast(errText(e), 'error'));

    setLive(false);
    A.connect(ref, {
      status: setLive,
      roll: (r) => { if (addRoll(r)) renderHistory(); },
      table: (p) => loadTable().then(() => window.MesaConsole?.refresh(p?.content ? null : p?.linkId)).then(() => window.MesaCombat?.refresh()).catch(() => {}),
      // Combate: la línea, y la consola del PJ mostrado (economía del turno)
      combat: () => window.MesaCombat?.refresh().then(() => window.MesaConsole?.refresh()).catch(() => {})
    });
    // Respaldo sin socket: refresco periódico
    setInterval(() => {
      if (state.live || document.hidden) return;
      loadTable().catch(() => {});
      loadRolls().catch(() => {});
      window.MesaCombat?.refresh();
    }, 10000);
  }

  document.addEventListener('DOMContentLoaded', start);
})();
