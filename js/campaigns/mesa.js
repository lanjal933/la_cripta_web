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
    moreRolls: true,
    sheet: null           // ficha abierta en el modal: { linkId, box }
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


  // Estética de cada persona de la mesa (dados, marcos, fichas)
  const S = window.CriptaStudio;
  let styles = null;
  const styleOf = (userId) => styles?.[userId] || {};
  const face = (cd) => S.portrait(cd.character.portrait, cd.character.shortId, styleOf(cd.userId));
  /** Los que tienen entrada cinemática (Plus King) se presentan al empezar el combate. */
  const enter = (cards) => window.CriptaFX.intro(cards.map((cd) => ({ cd, st: styleOf(cd.userId) })).filter((x) => x.st.entrance).slice(0, 6).map(({ cd, st }) => ({
    name: cd.character.name, img: cd.character.portrait || `site:images/biblio/${st.avatar || S.heroFor(cd.character.shortId)}.webp`, title: S.OPTIONS.title.items[st.title]?.[0], scene: st.scene
  })));
  async function loadStyles() {
    try { styles = Object.fromEntries((await apiClient.get(`/campaigns/${encodeURIComponent(ref)}/styles`)).users.map((u) => [u.id, u])); } catch { styles = {}; }
    if (state.rolls.length) renderHistory();
  }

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
    const style = styleOf(r.userId);
    return `<span class="roll__pic${S.ring(style)}" aria-hidden="true">${cd ? face(cd) : S.portrait('', r.character.shortId, style)}</span>`;
  }

  /** La barra de vida. Si el DM no comparte los números, solo el estado aproximado (o nada). */
  function hpHtml(cd) {
    if (cd.hp.hidden) return cd.hp.band ? `<p class="mc-band">${esc(cd.hp.band)}</p>` : '';
    const pct = Math.max(0, Math.min(100, Math.round((cd.hp.current / cd.hp.max) * 100)));
    const lvl = pct > 50 ? 'ok' : pct > 25 ? 'mid' : 'low';
    return `<button class="mc-hp mc-hp--${lvl}" type="button" data-hp="${cd.linkId}" aria-label="Vida ${cd.hp.current} de ${cd.hp.max}${cd.hp.temp ? `, ${cd.hp.temp} temporales` : ''}. ${canEdit(cd, 'hp') ? 'Editar' : 'Ver detalle'}">
          <span class="mc-hp__bar" style="width:${pct}%"></span>
          <span class="mc-hp__text">${cd.hp.current} / ${cd.hp.max}${cd.hp.temp ? ` <span class="mc-hp__temp">+${cd.hp.temp} tmp</span>` : ''}</span>
          <span class="mc-hp__edit" aria-hidden="true">${canEdit(cd, 'hp') ? '✎' : ''}</span>
        </button>`;
  }

  /** El resto del grupo: retrato, nombre, vida y condiciones; la ficha resumida, a un toque. */
  function compactHtml(cd, turn) {
    const ch = cd.character;
    return `
      <article class="mc${S.card(styleOf(cd.userId))} mc--mini ${state.selected === cd.linkId ? 'is-selected' : ''} ${turn ? 'is-turn' : ''} mc--${cd.life?.id || 'vivo'}" data-link="${cd.linkId}" aria-label="${esc(ch.name)}${turn ? ' (su turno)' : ''}">
        <header class="mc__head">
          <button class="mc__portrait${S.ring(styleOf(cd.userId))}" type="button" data-select="${cd.linkId}" title="${isDm() ? 'Jugar con este personaje' : esc(ch.name)}">
            ${face(cd)}
          </button>
          <div class="mc__id"><h3 class="mc__name">${esc(ch.name)}</h3>${S.title(styleOf(cd.userId))}<p class="mc__sub">${turn ? '▶ Su turno' : esc(ch.className || cd.player || '')}</p></div>
          <button class="mc-mini mc-mini--open" type="button" data-expand="${cd.linkId}" aria-label="Ver la ficha de ${esc(ch.name)}" title="Ver la ficha"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M6 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M15 9h3M15 13h3"/></svg></button>
        </header>
        ${hpHtml(cd)}
        ${ch.ac != null || ch.level ? `<dl class="mc-row"><div><dt>CA</dt><dd>${ch.ac ?? '—'}</dd></div><div><dt>Nivel</dt><dd>${ch.level ?? '—'}</dd></div>${ch.blines != null ? `<div><dt>Blines</dt><dd>${ch.blines}</dd></div>` : ''}</dl>` : ''}
        ${cd.conditions.length ? `<div class="mc-conds">${cd.conditions.map((x) => `<span class="mc-cond">${esc(x.name)}</span>`).join('')}</div>` : ''}
        ${cd.hp.current <= 0 && cd.life.id !== 'muerto' ? deathHtml(cd) : ''}
      </article>`;
  }

  function cardHtml(cd) {
    const ch = cd.character;
    const selected = state.selected === cd.linkId;
    const lifeIcon = { vivo: '●', inconsciente: '◐', muerto: '✕' }[cd.life?.id];
    const editHands = canEdit(cd, 'hands');
    const turn = window.MesaCombat?.turnLinkId() === cd.linkId;
    return `
      <article class="mc${S.card(styleOf(cd.userId))} ${selected ? 'is-selected' : ''} ${cd.active ? 'is-active' : ''} ${turn ? 'is-turn' : ''} mc--${cd.life?.id || 'vivo'}" data-link="${cd.linkId}" aria-label="${esc(ch.name)}${turn ? ' (su turno)' : ''}">
        <header class="mc__head">
          <button class="mc__portrait${S.ring(styleOf(cd.userId))}" type="button" data-select="${cd.linkId}" aria-pressed="${selected}" title="${selected ? 'Tirando con este personaje' : 'Tirar con este personaje'}">
            ${face(cd)}
          </button>
          <div class="mc__id">
            <h3 class="mc__name">${esc(ch.name)}</h3>
            ${S.title(styleOf(cd.userId))}
            <p class="mc__sub">Nv ${ch.level} · ${esc(ch.className || '')}</p>
            <p class="mc__sub">${esc(cd.player || '')} · ${esc(ch.origin)} · <span class="mc__dni">${esc(ch.shortId)}</span></p>
            ${cd.mine || isDm() ? `<button class="mesa-link mc__photo" type="button" data-photo="${cd.linkId}">${ch.portrait ? 'Cambiar foto' : 'Poner foto'}</button>` : ''}
          </div>
        </header>
        ${hpHtml(cd)}
        ${cd.hp.current <= 0 && cd.life?.id !== 'muerto' ? deathHtml(cd) : ''}
        ${cd.limited ? '' : `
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
        </div>`}
        <footer class="mc__foot">
          ${cd.mine
            ? (state.table.cards.filter((c) => c.mine).length < 2 ? '' : cd.active ? '<span class="mc-inuse">✓ En uso</span>' : `<button class="mc-use" type="button" data-use="${cd.linkId}">Usar este personaje</button>`)
            : (cd.active ? '<span class="mc-inuse mc-inuse--other">En uso</span>' : '')}
        </footer>
      </article>`;
  }

  function deathHtml(cd) {
    const ds = cd.deathSaves || { ok: 0, fail: 0 };
    const pips = (n, cls) => [0, 1, 2].map((i) => `<i class="mc-pip ${i < n ? cls : ''}"></i>`).join('');
    return `
      <div class="mc-death" role="group" aria-label="Salvaciones de muerte: ${ds.ok} éxitos y ${ds.fail} fallos">
        <span>Éxitos ${pips(ds.ok, 'is-ok')}</span><span>Fallos ${pips(ds.fail, 'is-fail')}</span>
        ${ds.ok >= 3 ? '<strong>Estable</strong>' : cd.mine || isDm() ? `<button class="mc-use" type="button" data-death="${cd.linkId}">Tirar salvación de muerte</button>` : ''}
      </div>`;
  }

  function renderSheet() {
    const cd = state.sheet && cardOf(state.sheet.linkId);
    if (cd) state.sheet.box.innerHTML = cardHtml(cd);
  }

  function openSheet(cd) {
    const d = dialog('Personaje', '');
    d.classList.add('mesa-dlg--sheet');
    state.sheet = { linkId: cd.linkId, box: d.querySelector('.mesa-dlg__body') };
    d.addEventListener('close', () => { if (state.sheet?.box === d.querySelector('.mesa-dlg__body')) state.sheet = null; });
    d.addEventListener('click', onCardClick);
    renderSheet();
  }

  function renderCards() {
    const t = state.table;
    const box = $('mesaCards');
    if (!t.cards.length) {
      box.innerHTML = `<p class="mesa-empty">No hay personajes aprobados en la campaña. <a href="campanas.html?c=${esc(ref)}">Sumá o aprobá personajes</a>.</p>`;
    } else {
      const rank = (c) => (c.linkId === state.selected ? 0 : c.mine ? 1 : 2);
      box.innerHTML = [...t.cards].sort((a, b) => rank(a) - rank(b)).map((c) => compactHtml(c, window.MesaCombat?.turnLinkId() === c.linkId)).join('');
    }
    renderSheet();
    window.MesaExtra.apply(t);
    window.MesaExtra.renderCustom(cardOf(state.selected));
    const fighting = !!window.MesaCombat?.inCombat();
    if (fighting && state.fighting === false) enter(t.cards); // recién empieza el combate (no al entrar a la página)
    if (fighting !== state.fighting) { state.fighting = fighting; $('mesaSheets').open = !fighting; } // en combate manda la lista de turnos
    renderRollingAs();
    window.MesaConsole?.setCharacter(state.selected);
    document.body.classList.toggle('mesa-player', !isDm());
    window.MesaSimple?.sync({ isDm: isDm(), settings: settings() });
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
    $('mesaRoll').textContent = f && !errors.length ? `Tirar ${f}` : 'Tirar';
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
      const die = (r, cls, title) => `<span class="rt-die die--${DIE_SHAPES[t.sides] || 'dx'} ${cls}" title="${title}">${r}</span>`;
      const res = t.results.map((r) => die(r, `${r === t.sides ? 'is-max' : r === 1 ? 'is-min' : ''}${t.mode ? ' is-kept' : ''}`, `d${t.sides}${t.mode ? ' · se usa' : ''}`)).join('');
      const out = (t.dropped || []).map((r) => die(r, 'is-drop', `Descartado${t.mode ? ` por ${t.mode}` : ''}`)).join('');
      const tag = t.mode ? `<span class="rt-tag">${t.mode === 'ventaja' ? 'Ventaja' : 'Desventaja'}</span>` : '';
      return `${sign}<span class="rt-group">${tag}${res}${out}</span>`;
    }).join('');
  }

  const natOf = (r) => (r.terms?.[0]?.kind === 'dice' && r.terms[0].sides === 20 && r.terms[0].count === 1 ? r.terms[0].results[0] : null);

  function rollHtml(r) {
    const [visLabel, visIcon] = VIS[r.visibility] || VIS.PUBLICA;
    if (r.context?.kind === 'conjunta') return window.MesaExtra.jointHtml(r, state.rolls);
    const media = window.MesaExtra.media(cardOf(r.character?.linkId), r.label);
    const art = media ? `<img class="roll__media" src="${esc(media)}" alt="" loading="lazy">` : '';
    if (r.context?.kind === 'canto') return `<li class="roll roll--event"><span class="roll__event"><strong>${esc(r.character?.name || '')}</strong> · ${esc(r.label)}${r.context.text ? `<br><span class="roll__chant">«${esc(r.context.text)}»</span>` : ''}${art}</span><span class="roll__time">${time(r.at)}</span></li>`;
    if (r.context?.kind === 'evento') {
      return `<li class="roll roll--event ${r.visibility !== 'PUBLICA' ? 'roll--hidden' : ''}"><span class="roll__event">⚔ ${esc(r.label || '')}</span><span class="roll__time">${time(r.at)}${r.visibility !== 'PUBLICA' ? ` · ${visIcon}` : ''}</span></li>`;
    }
    const nat = natOf(r);
    const used = r.context?.kind === 'uso';
    const who = r.character?.name || r.user || '';
    const off = r.context?.voided;
    const extra = [off ? `Anulada por ${off.by}` : '', r.context?.target ? `→ ${r.context.target}` : '', ...(r.context?.spent || []), r.context?.approval === 'PENDIENTE' ? '⏳ Para aprobar por el DM' : ''].filter(Boolean);
    return `
      <li class="roll ${off ? 'roll--void' : ''} ${r.visibility !== 'PUBLICA' ? 'roll--hidden' : ''} ${nat === 20 ? 'roll--crit' : nat === 1 ? 'roll--fumble' : ''}">
        ${rollPortrait(r) || `<span class="roll__pic" aria-hidden="true"><span class="noart"></span></span>`}
        <div class="roll__main">
          <p class="roll__head"><strong>${esc(who)}</strong>${r.label ? ` <span class="roll__label">${esc(r.label)}</span>` : ''}${nat === 20 ? ' <span class="roll__nat">¡Crítico!</span>' : nat === 1 ? ' <span class="roll__nat">Pifia</span>' : ''}${r.visibility !== 'PUBLICA' ? ` <span title="${visLabel}">${visIcon}</span>` : ''}</p>
          ${used ? '<p class="roll__extra">Uso registrado</p>' : `<div class="roll__terms">${termsHtml(r.terms)}</div>`}
          ${art}
          ${extra.length ? `<p class="roll__extra">${extra.map(esc).join(' · ')}</p>` : ''}
        </div>
        <div class="roll__side">
          ${used ? '' : `<span class="roll__total" aria-label="Total ${r.total}">${r.total}</span>`}
          <button class="roll__info" type="button" data-roll="${esc(r.id)}" aria-label="Detalle de la tirada de ${esc(who)}"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg></button>
        </div>
        ${voidBtn(r)}
      </li>`;
  }

  const canVoid = (r) => !r.context?.voided && ['libre', 'prueba', 'accion', 'uso'].includes(r.context?.kind) && r.context?.rollKind !== 'iniciativa' && T.canVoidRoll({ isDm: isDm(), own: r.userId === state.me?.id, settings: settings() });
  const voidBtn = (r, text = 'Anular') => (canVoid(r) ? `<button type="button" class="res__void" data-void="${esc(r.id)}">${text}</button>` : '');

  async function voidRoll(btn) {
    const r = state.rolls.find((x) => String(x.id) === btn.dataset.void);
    if (!confirm(`¿Anular «${r?.label || r?.formula || 'esta tirada'}»? Queda marcada en el registro.`)) return;
    btn.disabled = true;
    try {
      const out = await A.voidRoll(ref, btn.dataset.void);
      let changed = false;
      for (const x of out.rolls) changed = addRoll(x) || changed;
      if (changed) renderHistory();
      $('mesaResult').innerHTML = '<p class="res__hint">Tirada anulada.</p>';
      toast('Tirada anulada.');
      await window.MesaConsole?.voided(out.rolls.filter((x) => x.context?.voided));
    } catch (ex) { toast(errText(ex), 'error'); btn.disabled = false; }
  }

  function openRoll(r) {
    const [visLabel, visIcon] = VIS[r.visibility] || VIS.PUBLICA;
    const row = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '');
    dialog(r.label || 'Tirada', `
      <p class="rd__total">${r.total}</p>
      <div class="roll__terms rd__terms">${termsHtml(r.terms)}</div>
      <dl class="rd">
        ${row('Quién', esc(r.character?.name ? `${r.character.name} · ${r.user || ''}` : r.user || ''))}
        ${row('Fórmula', `<code>${esc(r.formula)}</code>`)}
        ${row('La ven', `${visIcon} ${visLabel}`)}
        ${row('Hora', time(r.at))}
        ${row('Contra', esc(r.context?.target || ''))}
        ${row('Gasto', esc((r.context?.spent || []).join(' · ')))}
        ${row('Modo', r.context?.cripta ? 'Cripta' : '')}
      </dl>`);
  }

  // Avisos propios del registro: uno cada 12 tiradas, turnándose en este orden
  const ADS = [
    ['Plus y Plus King', 'Dados, efectos y marcos para lucir en la mesa.', '<a class="mesa-link" href="estudio.html" target="_blank" rel="noopener">Ver planes</a>'],
    ['¿Jugás con amigos?', 'Pasales La Cripta y sumalos a la mesa.', '<button class="mesa-link" type="button" data-share>Compartir</button>'],
    ['¿Tenés tu propia comunidad?', 'Usá La Cripta en tu servidor de Discord.', '<a class="mesa-link" href="comunidades.html" target="_blank" rel="noopener">Conocer más</a>']
  ];
  /** El registro va de lo nuevo a lo viejo; se cuenta desde la tirada más vieja para que el aviso no se corra con cada tirada. */
  function historyHtml() {
    // Con que una persona de la mesa tenga Plus, nadie ve avisos. Sin saber aún quién es quién, tampoco se muestran.
    // Solo cuenta quien tiene Plus de verdad: la cuenta administradora figura como Plus King y los apagaba en todas sus mesas
    const ads = styles && !Object.values(styles).some((u) => u.supporter ?? u.tier > 0);
    let n = 0;
    return state.rolls.slice().reverse().map((r) => {
      const html = rollHtml(r);
      if (!ads || !(r.terms || []).some((t) => t.kind === 'dice') || ++n % 12) return html;
      const [title, text, action] = ADS[(n / 12 - 1) % ADS.length];
      return `<li class="roll-ad"><small>Publicidad</small><p><strong>${title}</strong> ${text}</p>${action}</li>${html}`;
    }).reverse().join('');
  }
  async function shareSite() {
    const data = { title: 'La Cripta', text: 'Jugamos D&D en La Cripta', url: 'https://cripta20.lat/' };
    try {
      if (navigator.share) return await navigator.share(data);
      await navigator.clipboard.writeText(data.url);
      toast('Enlace copiado: pegáselo a tus amigos.');
    } catch (e) { if (e?.name !== 'AbortError') toast(`Pasales este enlace: ${data.url}`); }
  }

  function renderHistory() {
    $('mesaHistory').innerHTML = state.rolls.length
      ? historyHtml() + (state.moreRolls ? '<li class="roll-more"><button class="mesa-link" type="button" id="mesaMore">Ver tiradas anteriores</button></li>' : '')
      : '<li class="mesa-empty">Todavía no hay tiradas en esta campaña.</li>';
  }

  function addRoll(r, top = true) {
    if (state.rollIds.has(r.id)) {
      const i = state.rolls.findIndex((x) => x.id === r.id);
      if (i < 0 || !r.context?.voided || state.rolls[i].context?.voided) return false;
      state.rolls[i] = r;
      return true;
    }
    state.rollIds.add(r.id);
    if (top) state.rolls.unshift(r); else state.rolls.push(r);
    return true;
  }

  /** Los dados que salieron, para animarlos. El resultado ya lo decidió el servidor. */
  function diceOf(rolls) {
    const out = [];
    for (const r of rolls) for (const t of r.terms || []) {
      if (t.kind !== 'dice') continue;
      const sides = [4, 6, 8, 10, 12, 20, 100].includes(t.sides) ? t.sides : 6;
      for (const value of t.results || []) out.push({ sides, value, kept: !!t.mode });
      for (const value of t.dropped || []) out.push({ sides, value, dropped: true });
    }
    return out;
  }

  function writeResult(rolls) {
    const box = $('mesaResult');
    box.classList.add('is-on');
    box.innerHTML = rolls.map((r, i) => {
      const d20 = (r.terms || []).find((t) => t.kind === 'dice' && t.sides === 20 && t.results.length === 1)?.results[0];
      const adv = (r.terms || []).find((t) => t.mode);
      return `
      <p class="res__total ${d20 === 20 ? 'is-crit' : d20 === 1 ? 'is-fumble' : ''}">${r.total}</p>
      <p class="res__who">${esc(r.character?.name || r.user)}${r.label ? ` · ${esc(r.label)}` : ''}${adv ? `<span class="res__pair">${adv.mode === 'ventaja' ? 'Ventaja' : 'Desventaja'} <b>${adv.results[0]}</b><s>${adv.dropped[0]}</s></span>` : ''}<br><small class="res__meta"><code>${esc(r.formula)}</code>${r.visibility !== 'PUBLICA' ? ` · ${VIS[r.visibility][1]} ${VIS[r.visibility][0]}` : ''}</small> ${i ? '' : voidBtn(r, 'Anular tirada')}</p>`;
    }).join('');
  }

  let throwSeq = 0;
  // Tiradas de los demás: caen en tu bandeja con sus dados. Ataque y daño llegan juntos, así que se agrupan.
  const inbox = new Map(); // usuario → tiradas recién llegadas
  function incoming(r) {
    if (inbox.has(r.userId)) return void inbox.get(r.userId).push(r);
    inbox.set(r.userId, [r]);
    setTimeout(async () => {
      const batch = inbox.get(r.userId);
      inbox.delete(r.userId);
      if (!styles?.[r.userId]) await loadStyles();
      showResult(...batch);
    }, 200);
  }

  /** Tira los dados en la bandeja y muestra el total cuando frenan. */
  function showResult(...rolls) {
    const list = diceOf(rolls);
    const seq = ++throwSeq;
    if (!list.length || !window.MesaDados || settings().dice3d === false) return writeResult(rolls);
    const box = $('mesaResult');
    box.classList.remove('is-on');
    box.innerHTML = '<p class="sr-only">Tirando…</p>';
    if (rolls[0]?.userId === state.me?.id) $('mesaTray').scrollIntoView({ block: 'nearest' }); // lo ajeno no te mueve la página
    let shown = false;
    const show = () => { if (!shown && seq === throwSeq) { shown = true; writeResult(rolls); } };
    window.MesaDados.roll(list, styleOf(rolls[0]?.userId)).then(show);
    setTimeout(show, 2500); // en una pestaña en segundo plano la animación no avanza
  }

  async function doRoll() {
    if (state.rolling || !validateFormula()) return;
    state.rolling = true;
    $('mesaRoll').disabled = true;
    const formula = $('mesaFormula').value.trim();
    try {
      const r = await A.roll(ref, {
        formula, mode: $('mesaMode').value, label: $('mesaLabel').value.trim() || undefined, visibility: $('mesaVis').value, linkId: state.selected || undefined
      });
      $('mesaMode').value = 'normal';
      showResult(r);
      if (addRoll(r)) renderHistory();
    } catch (e) {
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

  /** Recorta al centro y achica a 256 px: así la foto pesa poco. */
  async function shrink(file) {
    const img = await createImageBitmap(file);
    const side = Math.min(img.width, img.height);
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
    return c.toDataURL('image/jpeg', 0.82);
  }

  /** Las imágenes que ya vienen: los héroes de la Cripta y los personajes del pack. */
  async function stockPictures() {
    const [heroes, pack] = await Promise.all([
      Promise.resolve(Object.entries(window.CriptaStudio?.HEROES || {}).map(([id, name]) => ({ src: `../images/biblio/${id}.webp`, name }))),
      fetch('../images/vtt/manifest.json').then((r) => r.json()).then((m) => m.personajes.map((p) => ({ src: `../images/vtt/${p.retrato}`, name: p.nombre }))).catch(() => [])
    ]);
    return [...pack, ...heroes];
  }
  /** Pasa una imagen del sitio al mismo formato chico que las subidas. */
  async function fromSite(src) {
    const img = new Image();
    img.src = src;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#2a2140'; g.fillRect(0, 0, 256, 256); // los retratos con transparencia no quedan negros
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
    return c.toDataURL('image/jpeg', 0.85);
  }

  function openPhoto(cd) {
    if (!canEdit(cd, 'portrait')) return toast('El DM desactivó el cambio de foto.', 'error');
    const pic = cd.character.portrait;
    const d = dialog(`Foto de ${cd.character.name}`, `
      <div class="photo">
        <span class="photo__view">${pic ? `<img src="${esc(pic)}" alt="">` : '<span class="noart"></span>'}</span>
        <label class="photo__pick">Subir una imagen<input type="file" accept="image/*" class="sr-only"></label>
        <div class="photo__stock">
          <input type="search" class="photo__find" placeholder="Buscar: elfo, maga, bárbaro…" aria-label="Buscar entre las imágenes que ya vienen">
          <div class="photo__grid" role="group" aria-label="Imágenes que ya vienen">Cargando…</div>
        </div>
        <p class="mesa-note">Se recorta en cuadrado. Se usa en esta campaña.</p>
        <div class="photo__actions">
          ${cd.character.ownPicture ? '<button type="button" class="camp-btn camp-btn--ghost" data-drop>Quitar</button>' : ''}
          <button type="button" class="camp-btn" data-save disabled>Guardar</button>
        </div>
      </div>`);
    let image = null;
    const send = async (value, btn) => {
      btn.disabled = true;
      try { replaceCard(await A.portrait(ref, cd.linkId, value)); d.close(); window.MesaCombat?.refresh?.(); toast('Foto actualizada.'); }
      catch (ex) { toast(errText(ex), 'error'); btn.disabled = false; }
    };
    d.querySelector('input').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try { image = await shrink(file); } catch { return toast('No pude leer esa imagen.', 'error'); }
      d.querySelector('.photo__view').innerHTML = `<img src="${image}" alt="Vista previa">`;
      d.querySelector('[data-save]').disabled = false;
    });
    const grid = d.querySelector('.photo__grid');
    const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    stockPictures().then((list) => {
      grid.innerHTML = list.map((p) => `<button type="button" class="photo__opt" data-src="${esc(p.src)}" data-name="${esc(plain(p.name))}" title="${esc(p.name)}" aria-label="${esc(p.name)}" aria-pressed="false"><img src="${esc(p.src)}" alt="" loading="lazy" decoding="async"></button>`).join('');
    });
    d.querySelector('.photo__find').addEventListener('input', (e) => {
      const q = plain(e.target.value.trim());
      for (const b of grid.querySelectorAll('.photo__opt')) b.hidden = !b.dataset.name.includes(q);
    });
    grid.addEventListener('click', async (e) => {
      const b = e.target.closest('.photo__opt');
      if (!b) return;
      try { image = await fromSite(b.dataset.src); } catch { return toast('No pude cargar esa imagen.', 'error'); }
      for (const o of grid.querySelectorAll('.photo__opt')) o.setAttribute('aria-pressed', o === b);
      d.querySelector('.photo__view').innerHTML = `<img src="${image}" alt="Vista previa">`;
      d.querySelector('[data-save]').disabled = false;
    });
    d.querySelector('[data-save]').addEventListener('click', (e) => send(image, e.currentTarget));
    d.querySelector('[data-drop]')?.addEventListener('click', (e) => send(null, e.currentTarget));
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
        <p class="mesa-note">El daño consume primero los temporales.</p>
      </form>` : `<p class="mesa-note">${cd.mine ? 'El DM desactivó la auto-gestión de la vida: solo puede cambiarla el DM.' : 'Solo el dueño del personaje (si el DM lo habilita) y el DM pueden cambiar su vida.'}</p>`}
`);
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
    const [t] = await Promise.all([A.table(ref), styles || loadStyles()]);
    state.table = t;
    document.title = `Mesa · ${t.campaign.name} - La Cripta`;
    const words = String(t.campaign.name).split(' ');
    const half = Math.ceil(words.length / 2);
    $('mesaTitle').innerHTML = `${esc(words.slice(0, half).join(' '))} <em>${esc(words.slice(half).join(' '))}</em>`;
    $('mesaBack').href = `campanas.html?c=${encodeURIComponent(ref)}`;
    $('mesaBoard').href = `tablero.html?c=${encodeURIComponent(ref)}`;
    $('mesaRole').textContent = t.me.isDm ? 'DM' : 'Jugador';
    $('mesaConfigBtn').hidden = !t.me.isDm;
    // Selección por defecto: el PJ que uso (o el que tenía elegido si sigue en la mesa)
    const mine = t.cards.filter((c) => c.mine);
    if (!state.selected || !cardOf(state.selected)) state.selected = (mine.find((c) => c.active) || (mine.length === 1 && mine[0]))?.linkId || null;
    renderCards();
    renderVisibility();
    renderCripta();
    window.MesaConsole?.redraw();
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
    $('mesaHistory').addEventListener('click', (e) => { if (e.target.closest('[data-share]')) shareSite(); });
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

    $('mesaCards').addEventListener('click', onCardClick);
    document.addEventListener('click', (e) => { const b = e.target.closest('[data-void]'); if (b) voidRoll(b); });
    $('mesaHistory').addEventListener('click', (e) => {
      const b = e.target.closest('[data-roll]');
      const r = b && state.rolls.find((x) => String(x.id) === b.dataset.roll);
      if (r) openRoll(r);
    });
  }

  async function onCardClick(e) {
      const b = e.target.closest('button');
      if (!b) return;
      const id = b.dataset.select || b.dataset.hp || b.dataset.use || b.dataset.hands || b.dataset.conds || b.dataset.death || b.dataset.expand || b.dataset.photo;
      const cd = id && cardOf(id);
      if (!cd) return;
      if (b.dataset.expand) {
        openSheet(cd);
      } else if (b.dataset.photo) {
        openPhoto(cd);
      } else if (b.dataset.select) {
        if (!isDm() && !cd.mine) { toast('Solo podés tirar con tus personajes.', 'error'); return; }
        state.selected = state.selected === cd.linkId ? null : cd.linkId;
        renderCards();
      } else if (b.dataset.death) {
        b.disabled = true;
        try {
          const out = await A.deathSave(ref, cd.linkId);
          replaceCard(out.card);
          showResult(out.roll);
          if (addRoll(out.roll)) renderHistory();
          toast(`${cd.character.name}: sacó ${out.roll.total}. ${out.outcome}.`);
        } catch (ex) { toast(errText(ex), 'error'); b.disabled = false; }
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
    state.me = me;
    renderDiceBar();
    window.Mesa = {
      async quickRoll(formula, label = '') {
        const keep = [$('mesaFormula').value, $('mesaLabel').value];
        $('mesaFormula').value = formula; $('mesaLabel').value = label;
        await doRoll();
        window.MesaConsole.setMode(null); // la ventaja vale para una sola tirada
        [$('mesaFormula').value, $('mesaLabel').value] = keep;
        validateFormula();
        window.MesaSimple?.sync();
      }
    };
    $('mesaNavCamp').href = `campanas.html?c=${encodeURIComponent(ref)}`;
    $('mesaCmd').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('mesaCmdIn').value.trim();
      const m = text.match(/^((?:\s*[+-]?\s*(?:\d*d\d+(?:k[hl]\d+)?|\d+))+)(?:\s+(.*))?$/i);
      const errors = m ? T.parseFormula(m[1]).errors : ['No entendí. Probá 2d6+3, 4d6kh3 o 1d20+5 sigilo.'];
      if (errors.length) return toast(errors[0], 'error');
      $('mesaCmdIn').value = '';
      window.Mesa.quickRoll(m[1].trim(), m[2] || '');
    });
    window.MesaConfig?.init({ ref, dialog, isDm, settings, reload: () => loadTable() });
    window.MesaConsole?.init({
      ref, dialog, termsHtml, replaceCard, isDm, settings, canVoid,
      visOptions: () => $('mesaVis').innerHTML,
      pushRolls: (rows) => { let changed = false; for (const r of rows) changed = addRoll(r) || changed; if (changed) renderHistory(); const live = rows.filter((r) => !r.context?.voided); if (live.length) showResult(...live); }
    });
    try {
      await loadTable();
      if (settings().dice3d !== false) window.MesaDados?.roll([{ sides: 8, value: 7 }, { sides: 20, value: 17 }, { sides: 6, value: 5 }], styleOf(state.table.me.id));
      await window.MesaCombat?.init({
        ref, dialog,
        cards: () => state.table?.cards || [],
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
    // Al entrar queda a la vista la última tirada de la mesa
    loadRolls().then(async () => {
      const last = state.rolls[0];
      if (!last || last.context?.voided || throwSeq) return;
      if (!styles) await loadStyles();
      if (!throwSeq) showResult(last);
    }).catch((e) => toast(errText(e), 'error'));

    setLive(false);
    window.CriptaFX.dock({ ref });
    window.MesaExtra.init({ ref, dialog, card: () => cardOf(state.selected), mode: () => $('mesaMode').value, reload: loadTable, add: (r) => { if (addRoll(r)) renderHistory(); }, show: showResult });
    A.connect(ref, {
      status: setLive,
      roll: (r) => {
        const fresh = !state.rollIds.has(r.id);
        if (!addRoll(r)) return;
        renderHistory();
        window.MesaExtra.onRoll(r, state.me?.id);
        if (fresh && r.userId !== state.me?.id) incoming(r);
      },
      fx: (fx) => window.CriptaFX.receive(fx),
      table: (p) => loadTable().then(() => { if (p?.settings && !isDm()) { state.rolls = []; state.rollIds.clear(); return loadRolls(); } }).then(() => window.MesaConsole?.refresh(p?.content ? null : p?.linkId)).then(() => window.MesaCombat?.refresh()).catch(() => {}),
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
