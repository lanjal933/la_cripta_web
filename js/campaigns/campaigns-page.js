// pages/campanas.html
//   sin parámetros   → mis campañas + crear (cuentas DM Cripta o más)
//   ?invitar=CODIGO  → vista previa de la invitación y botón para entrar
//   ?c=CA-XXXXXX     → la campaña: personajes, miembros, invitaciones y configuración (DM)
(function () {
  const A = window.CampaignsApi;
  const { esc, toast, confirm, getMe } = window.CriptaUI;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const root = () => $('campRoot');

  const MODE = { CRIPTA: 'De la Cripta', LIBRE: 'Libre', CAMPANA: 'De campaña' };
  const LINK_STATUS = { PENDIENTE: 'Esperando al DM', APROBADO: 'Aprobado', RECHAZADO: 'Rechazado', RETIRADO: 'Retirado' };
  const ROLE = { DM: 'DM', CO_DM: 'Co-DM', PLAYER: 'Jugador' };
  const fmt = (d) => (d ? new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const errText = (e) => e?.message || 'Algo salió mal.';
  const busy = async (btn, fn) => {
    btn.disabled = true;
    try { await fn(); } catch (e) { toast(errText(e), 'error'); } finally { btn.disabled = false; }
  };

  function loading(text = 'Cargando…') { root().innerHTML = `<p class="camp-empty" role="status">${esc(text)}</p>`; }
  function fail(e) { root().innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</p>`; }

  // ─────────────── Lista ───────────────

  async function renderList() {
    window.CampaignLook?.apply({});
    loading();
    let data;
    try { data = await A.list(); } catch (e) { return fail(e); }
    const cards = data.campaigns.map((c) => `
      <a class="camp-card" href="campanas.html?c=${esc(c.shortId)}">
        <span class="camp-card__crest emblem--${[...String(c.shortId)].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 8}" aria-hidden="true"><span class="noart"></span></span>
        <span class="camp-card__name">${esc(c.name)}</span>
        <span class="camp-card__meta">DM ${esc(c.dm)} · ${c.players} ${c.players === 1 ? 'miembro' : 'miembros'} · ${c.characters} PJ</span>
        ${c.membership?.status === 'PENDIENTE' ? '<span class="camp-tag camp-tag--wait">Ingreso pendiente</span>' : c.isDm ? '<span class="camp-tag">Sos el DM</span>' : ''}
        ${c.description ? `<span class="camp-card__desc">${esc(c.description)}</span>` : ''}
      </a>`).join('');
    root().innerHTML = `
      <section class="camp-section">
        <h2 class="camp-h2">Mis campañas</h2>
        ${cards ? `<div class="camp-grid">${cards}</div>` : '<p class="camp-empty">Todavía no estás en ninguna campaña. Creá la tuya o pedile a tu DM el enlace de invitación.</p>'}
        <form id="campCode" class="camp-inline">
          <label>¿Tenés un código de invitación?<input name="code" required minlength="6" maxlength="80" autocomplete="off" placeholder="Pegá el código o el enlace"></label>
          <button class="camp-btn" type="submit">Ver invitación</button>
        </form>
      </section>
      ${data.canCreate ? `
      <details class="camp-section camp-new" ${cards ? '' : 'open'}>
        <summary class="camp-h2">＋ Crear una campaña</summary>
        <p class="camp-note">Cualquiera puede crear la suya e invitar a su grupo.</p>
        <form id="campCreate" class="camp-form">
          <label>Nombre<input name="name" required minlength="3" maxlength="80" autocomplete="off"></label>
          <label>Descripción <span class="camp-hint">(opcional)</span><textarea name="description" rows="3" maxlength="1000"></textarea></label>
          <button class="btn-primary" type="submit">Crear campaña</button>
        </form>
      </details>` : ''}`;
    $('campCode').addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = String(new FormData(e.target).get('code') || '').trim();
      // Acepta el código solo o el enlace entero
      const code = (raw.match(/[?&]invitar=([^&#\s]+)/) || [])[1] || raw;
      location.href = `campanas.html?invitar=${encodeURIComponent(code)}`;
    });
    $('campCreate')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      busy(e.submitter, async () => {
        const c = await A.create({ name: f.get('name'), description: f.get('description') });
        location.href = `campanas.html?c=${c.shortId}`;
      });
    });
  }

  // ─────────────── Invitación ───────────────

  async function renderInvite(code) {
    window.CampaignLook?.apply({});
    loading();
    let p;
    try { p = await A.invitePreview(code); } catch (e) { return fail(e); }
    const inside = p.membership && ['ACTIVO', 'PENDIENTE'].includes(p.membership.status);
    root().innerHTML = `
      <section class="camp-invite">
        <p class="camp-eyebrow">Invitación a una campaña</p>
        <h2 class="camp-h2">${esc(p.campaign.name)}</h2>
        <p class="camp-card__meta">DM ${esc(p.campaign.dm)}</p>
        ${p.campaign.description ? `<p class="camp-desc">${esc(p.campaign.description)}</p>` : ''}
        ${inside
          ? `<p class="camp-note">${p.membership.status === 'PENDIENTE' ? 'Ya pediste entrar: falta que el DM te acepte.' : 'Ya sos parte de esta campaña.'}</p>
             <a class="btn-primary" href="campanas.html?c=${esc(p.campaign.shortId)}">Ir a la campaña</a>`
          : p.valid
            ? `<p class="camp-note">${p.autoJoin ? 'Entrás como jugador apenas aceptes.' : 'El DM revisa cada pedido de ingreso.'}</p>
               <button class="btn-primary" id="campJoin" type="button">${p.autoJoin ? 'Unirme a la campaña' : 'Pedir ingreso'}</button>`
            : `<p class="camp-empty camp-empty--error" role="alert">${esc(p.problem)}</p>`}
      </section>`;
    $('campJoin')?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
      const r = await A.join(code);
      if (r.status === 'PENDIENTE') { toast('Pedido enviado: el DM te va a aceptar desde la campaña.'); return renderInvite(code); }
      location.href = `campanas.html?c=${r.campaign}`;
    }));
  }

  // ─────────────── Home de la campaña ───────────────

  const when = (d) => new Date(d).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const dayLabel = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });

  async function renderHome(box, c, goTo) {
    box.innerHTML = '<p class="camp-empty" role="status">Cargando…</p>';
    let h;
    try { h = await A.home(c.shortId); } catch (e) { box.innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</p>`; return; }
    const s = h.summary;
    const next = s.nextSession ? new Date(s.nextSession.at) : null;
    const changes = h.activity.filter((a) => a.character);
    const actRow = (a) => `<li class="camp-act"><span class="camp-act__text"><strong>${esc(a.by)}</strong> ${esc(a.text)}${a.reason ? ` <span class="camp-hint">· ${esc(a.reason)}</span>` : ''}</span><time class="camp-act__when" datetime="${esc(a.at)}">${when(a.at)}</time></li>`;
    const face = (p) => `
      <button class="camp-face" type="button" data-go="personajes">
        <span class="camp-face__pic">${p.character.portrait ? `<img src="${esc(p.character.portrait)}" alt="">` : '<span class="noart"></span>'}</span>
        <strong>${esc(p.character.name)}</strong>
        <span>Nv ${p.character.level} · ${esc(p.character.className || '')}</span>
      </button>`;
    const chip = (n, label) => `<li><b>${n}</b> ${label}</li>`;
    const fold = (title, body) => `<details class="camp-section camp-fold"><summary class="camp-h2">${title}</summary>${body}</details>`;
    box.innerHTML = `
      <div class="camp-home">
        ${s.sessions.current || s.combat || next ? `<div class="camp-now">
          ${s.sessions.current ? `<p class="camp-pill camp-pill--live">● Sesión ${s.sessions.current.number} en curso desde las ${esc(new Date(s.sessions.current.startedAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }))}</p>` : ''}
          ${s.combat ? `<a class="camp-pill camp-pill--fight" href="mesa.html?c=${esc(c.shortId)}">⚔ ${esc(s.combat.name)} · ${s.combat.status === 'ACTIVO' ? `ronda ${s.combat.round}` : 'en preparación'} →</a>` : ''}
          ${next ? `<p class="camp-pill">🗓 ${esc(next.toLocaleString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))}${s.nextSession.note ? ` · ${esc(s.nextSession.note)}` : ''}</p>` : ''}
        </div>` : ''}

        <section class="camp-section">
          ${h.campaign.description ? `<p class="camp-desc">${esc(h.campaign.description)}</p>` : ''}
          <h2 class="camp-h2">El grupo</h2>
          <div class="camp-party">
            ${(c.party || []).map(face).join('')}
            ${h.isDm ? '<button class="camp-face camp-face--add" type="button" data-go="personajes" data-focus="campInvite"><span class="camp-face__pic">＋</span><strong>Invitar</strong></button>' : !(c.party || []).length ? '<p class="camp-note">Todavía no hay personajes.</p>' : ''}
          </div>
          <ul class="camp-chips">
            ${chip(s.players, s.players === 1 ? 'jugador' : 'jugadores')}
            ${chip(s.sessions.held, s.sessions.held === 1 ? 'sesión jugada' : 'sesiones jugadas')}
            ${chip(s.diaryEntries, s.diaryEntries === 1 ? 'entrada del diario' : 'entradas del diario')}
            ${s.pending ? `<li class="camp-chips__warn"><b>${s.pending}</b> por aprobar</li>` : ''}
          </ul>
          ${s.sessions.last?.summary ? `<p class="camp-note"><strong>La última vez:</strong> ${esc(s.sessions.last.summary)}</p>` : ''}
        </section>

        ${h.isDm ? `
        <section class="camp-section">
          <h2 class="camp-h2">Preparar y dirigir</h2>
          <div class="camp-tools">
            ${s.sessions.current ? '' : `<button class="camp-tool" type="button" id="campSessStart"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg><span>Iniciar sesión ${s.sessions.held + 1}</span></button>`}
            <button class="camp-tool" type="button" data-go="biblioteca"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14zM10 20v-2M14 20v-2"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/></svg><span>Criaturas</span></button>
            <button class="camp-tool" type="button" data-go="biblioteca" data-focus="campContent"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/></svg><span>Objetos y rasgos</span></button>
            <button class="camp-tool" type="button" data-go="diario"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19c2-8 7-13 15-14-1 8-6 13-13 13zM5 19l7-7"/></svg><span>Escribir en el diario</span></button>
            <button class="camp-tool" type="button" data-go="personajes" data-focus="campInvite"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg><span>Invitar jugadores</span></button>
            <button class="camp-tool" type="button" data-go="personajes"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="9" r="3"/><path d="M3.5 19c.7-3 2.9-4.5 5.5-4.5s4.8 1.500 5.500 4.5M16 6.5a3 3 0 0 1 0 5.5M17 14.8c1.900.5 3 2 3.5 4.2"/></svg><span>Participantes</span>${s.pending ? `<span class="camp-tag camp-tag--wait">${s.pending}</span>` : ''}</button>
          </div>
          ${`<form class="camp-quick" id="campEnc"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l11 11M20 4L9 15M6 14l4 4M18 14l-4 4M5 19l2-2M19 19l-2-2"/></svg><label class="sr-only" for="campEncName">Nombre del encuentro</label><input id="campEncName" name="name" maxlength="80" placeholder="Nuevo encuentro: Emboscada en el puente…"><button class="camp-btn" type="submit">Preparar</button></form>`}
          ${s.sessions.current ? `<form class="camp-quick" id="campSessEnd"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg><label class="sr-only" for="campSessSum">Resumen de la sesión</label><input id="campSessSum" name="summary" maxlength="2000" placeholder="Resumen de la sesión ${s.sessions.current.number} (opcional)"><button class="camp-btn" type="submit">Terminar sesión</button></form>` : ''}
        </section>
        <section class="camp-section" id="campDmNotes"></section>` : ''}

        <section class="camp-section">
          <h2 class="camp-h2">Diario <button class="camp-btn camp-btn--ghost" type="button" data-go="diario">Ver todo</button></h2>
          ${h.diary.length ? `<ul class="camp-list">${h.diary.map((e) => `
            <li class="camp-row"><span><strong>${esc(e.title)}</strong>
              <span class="camp-row__meta">${dayLabel(e.date)} · ${esc(e.kindLabel)} · ${esc(e.author.username)}</span></span></li>`).join('')}</ul>`
            : '<p class="camp-note">Todavía no hay entradas.</p>'}
        </section>

        ${fold(h.isDm ? 'Cambios en los personajes' : 'Cambios en tus personajes', changes.length ? `<ul class="camp-acts">${changes.slice(0, 8).map(actRow).join('')}</ul>` : '<p class="camp-note">Sin cambios registrados.</p>')}
        ${h.isDm ? fold('Actividad reciente', h.activity.length ? `<ul class="camp-acts">${h.activity.map(actRow).join('')}</ul>` : '<p class="camp-note">Sin actividad todavía.</p>') : ''}
      </div>`;
    box.onclick = (e) => {
      const b = e.target.closest('[data-go]');
      if (!b) return;
      goTo(b.dataset.go);
      if (b.dataset.focus) setTimeout(() => $(b.dataset.focus)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    };
    if (h.isDm) window.CampaignCreatures?.renderNotes($('campDmNotes'), c.shortId);
    const rehome = () => renderHome(box, c, goTo);
    $('campSessStart')?.addEventListener('click', (e) => busy(e.currentTarget, async () => { await A.sessionStart(c.shortId); toast('Sesión iniciada.'); rehome(); }));
    $('campSessEnd')?.addEventListener('submit', (e) => {
      e.preventDefault();
      busy(e.submitter, async () => { await A.sessionEnd(c.shortId, String(new FormData(e.target).get('summary') || '')); toast('Sesión terminada.'); rehome(); });
    });
    $('campEnc')?.addEventListener('submit', (e) => {
      e.preventDefault();
      busy(e.submitter, async () => {
        await A.combatCreate(c.shortId, { name: String(new FormData(e.target).get('name') || '').trim() || 'Combate', draft: true });
        location.href = `mesa.html?c=${encodeURIComponent(c.shortId)}`;
      });
    });
  }

  // ─────────────── Campaña ───────────────

  let activeClick = null;
  async function renderCampaign(ref) {
    if (activeClick) root().removeEventListener('click', activeClick);
    activeClick = null;
    loading();
    let c, table;
    try { [c, table] = await Promise.all([A.get(ref), A.table(ref)]); } catch (e) { return fail(e); }
    document.title = `${c.name} - La Cripta`;
    c.party = table.cards;
    window.CampaignLook?.apply(c.settings.look);
    const linkUrl = (code) => `${location.origin}${location.pathname}?invitar=${code}`;
    const pending = c.characters.filter((x) => x.status === 'PENDIENTE');
    const approved = c.characters.filter((x) => x.status === 'APROBADO');
    const mineOther = c.characters.filter((x) => x.mine && x.status === 'RECHAZADO');
    const charRow = (x) => `
      <li class="camp-row">
        <span><strong>${esc(x.name)}</strong> <span class="camp-dni">${esc(x.shortId)}</span>
          <span class="camp-row__meta">Nivel ${x.level} · ${esc(x.race || '')} ${esc(x.class || '')} · ${esc(MODE[x.mode] || x.mode)} · ${esc(x.player)}</span></span>
        <span class="camp-row__actions">
          ${x.status !== 'APROBADO' ? `<span class="camp-tag ${x.status === 'PENDIENTE' ? 'camp-tag--wait' : 'camp-tag--no'}">${LINK_STATUS[x.status]}</span>` : ''}
          ${c.isDm && x.status === 'PENDIENTE' ? `<button class="camp-btn" data-review="${x.linkId}" data-status="APROBADO">Aprobar</button><button class="camp-btn camp-btn--ghost" data-review="${x.linkId}" data-status="RECHAZADO">Rechazar</button>` : ''}
          ${(c.isDm || x.mine) && x.status !== 'RECHAZADO' ? `<button class="camp-btn camp-btn--ghost" data-unlink="${x.linkId}" data-name="${esc(x.name)}">Retirar</button>` : ''}
        </span>
      </li>`;
    const s = c.settings;
    const CO = window.CriptaTable?.COMBAT_OPTIONS || {};
    const choice = (key, label) => (CO[key] ? `<label class="camp-choice">${esc(label)}<select data-choice="${key}">${Object.entries(CO[key]).map(([v, l]) => `<option value="${v}" ${s[key] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : '');
    const toggle = (path, label, on, hint = '') => `<label class="camp-switch"><input type="checkbox" data-setting="${path}" ${on ? 'checked' : ''}><span>${esc(label)}${hint ? ` <span class="camp-hint">${esc(hint)}</span>` : ''}</span></label>`;

    const TABS = [
      ['home', 'Inicio'], ['tablero', 'Tablero'], ['diario', 'Diario'], ['personajes', 'Personajes'], ['libros', 'Libros'],
      ...(c.isDm ? [['biblioteca', 'Biblioteca'], ['config', 'Configuración']] : [])
    ];
    const tabOf = (id) => (id !== 'libros' && id !== 'tablero' && TABS.some(([t]) => t === id) ? id : 'home');
    let current = tabOf(new URLSearchParams(location.search).get('s'));
    const ns = s.nextSession || {};
    const STATUS_OPTS = { ACTIVA: 'Activa', PAUSADA: 'En pausa', TERMINADA: 'Terminada' };

    root().innerHTML = `
      <section class="camp-head ${c.cover ? 'camp-head--cover' : ''}" ${c.cover ? `style="--cover:url('${esc(c.cover)}')"` : ''}>
        <div>
          <p class="camp-eyebrow"><a href="campanas.html">Campañas</a> · ${esc(c.shortId)}</p>
          <h2 class="camp-title">${esc(c.name)}</h2>
          <p class="camp-card__meta">DM ${esc(c.dm)} · ${esc(STATUS_OPTS[c.status] || c.status)} · creada el ${fmt(c.createdAt)}</p>
        </div>
        <a class="btn-primary camp-open" href="mesa.html?c=${esc(c.shortId)}">Entrar a la mesa →</a>
        <a class="btn-secondary camp-open" href="tablero.html?c=${esc(c.shortId)}">Abrir el tablero →</a>
      </section>
      <nav class="camp-tabs" role="tablist" aria-label="Secciones de la campaña">
        ${TABS.map(([id, label]) => id === 'tablero' || id === 'libros'
          ? `<a class="camp-tab" href="${id === 'tablero' ? 'tablero.html?c=' : 'libros.html?campana='}${esc(c.shortId)}">${label}${id === 'libros' ? ' ↗' : ''}</a>`
          : `<button class="camp-tab" type="button" role="tab" id="campTab-${id}" aria-controls="campPane-${id}" aria-selected="${id === current}" data-tab="${id}">${label}</button>`).join('')}
      </nav>

      <div class="camp-pane" id="campPane-home" role="tabpanel" aria-labelledby="campTab-home" hidden></div>
      <div class="camp-pane" id="campPane-diario" role="tabpanel" aria-labelledby="campTab-diario" hidden></div>
      <div class="camp-pane" id="campPane-personajes" role="tabpanel" aria-labelledby="campTab-personajes" hidden>
      <section class="camp-section">
        <h2 class="camp-h2">Personajes</h2>
        ${approved.length ? `<ul class="camp-list">${approved.map(charRow).join('')}</ul>` : '<p class="camp-empty">Todavía no hay personajes aprobados.</p>'}
        ${pending.length ? `<h3 class="camp-h3">${c.isDm ? 'Esperando tu aprobación' : 'Esperando al DM'}</h3><ul class="camp-list">${pending.map(charRow).join('')}</ul>` : ''}
        ${mineOther.length ? `<ul class="camp-list">${mineOther.map(charRow).join('')}</ul>` : ''}
        ${table.linkable.length ? `
          <form id="campLink" class="camp-inline">
            <label class="sr-only" for="campLinkSel">Personaje a sumar</label>
            <select id="campLinkSel" name="character">${table.linkable.map((x) => `<option value="${esc(x.shortId)}">${esc(x.name)} · nivel ${x.level} · ${esc(MODE[x.mode] || x.mode)}</option>`).join('')}</select>
            <button class="camp-btn" type="submit">${c.isDm ? 'Sumar a la campaña' : 'Pedir que entre'}</button>
          </form>` : '<p class="camp-note">No tenés otros personajes para sumar (tienen que estar fuera de borrador). <a href="creacion-personaje.html">Crear uno</a></p>'}
      </section>

      <section class="camp-section">
        <h2 class="camp-h2">Miembros</h2>
        <ul class="camp-list">${c.members.map((m) => `
          <li class="camp-row">
            <span><strong>${esc(m.username)}</strong> <span class="camp-row__meta">${ROLE[m.role]} · desde ${fmt(m.joinedAt)}</span></span>
            <span class="camp-row__actions">
              ${m.status === 'PENDIENTE' ? '<span class="camp-tag camp-tag--wait">Pidió entrar</span>' : ''}
              ${c.isDm && m.status === 'PENDIENTE' ? `<button class="camp-btn" data-member="${m.userId}" data-status="ACTIVO">Aceptar</button>` : ''}
              ${c.isDm && m.role !== 'DM' ? `<button class="camp-btn camp-btn--ghost" data-member="${m.userId}" data-status="EXPULSADO" data-name="${esc(m.username)}">${m.status === 'PENDIENTE' ? 'Rechazar' : 'Retirar'}</button>` : ''}
            </span>
          </li>`).join('')}</ul>
      </section>

        ${c.isDm ? `
      <section class="camp-section">
        <h2 class="camp-h2">Invitaciones</h2>
        <p class="camp-note">Un enlace de invitación nunca da permisos de DM: quien entra lo hace como jugador.</p>
        <form id="campInvite" class="camp-inline camp-inline--wrap">
          <label>Vence en <select name="days"><option value="">nunca</option><option value="1">1 día</option><option value="7" selected>7 días</option><option value="30">30 días</option></select></label>
          <label>Usos <input name="uses" type="number" min="1" max="500" placeholder="sin límite"></label>
          <label class="camp-switch"><input type="checkbox" name="autoJoin" checked><span>Entran sin aprobación</span></label>
          <button class="camp-btn" type="submit">Crear enlace</button>
        </form>
        <ul class="camp-list">${c.invites.map((i) => `
          <li class="camp-row ${i.valid ? '' : 'camp-row--off'}">
            <span><code class="camp-code">${esc(i.code)}</code>
              <span class="camp-row__meta">${i.uses}${i.maxUses ? `/${i.maxUses}` : ''} usos · ${i.expiresAt ? `vence ${fmt(i.expiresAt)}` : 'sin vencimiento'} · ${i.autoJoin ? 'ingreso directo' : 'con aprobación'}${i.revoked ? ' · revocada' : !i.valid ? ' · ya no sirve' : ''}</span></span>
            <span class="camp-row__actions">
              ${i.valid ? `<button class="camp-btn" data-copy="${esc(linkUrl(i.code))}">Copiar enlace</button><button class="camp-btn camp-btn--ghost" data-revoke="${i.id}">Revocar</button>` : ''}
            </span>
          </li>`).join('') || '<li class="camp-empty">Sin enlaces todavía.</li>'}</ul>
      </section>` : ''}
      </div>
      ${c.isDm ? `
      <div class="camp-pane" id="campPane-biblioteca" role="tabpanel" aria-labelledby="campTab-biblioteca" hidden>
        <section class="camp-section" id="campCreatures"></section>
        <section class="camp-section" id="campContent"></section>
      </div>
      <div class="camp-pane" id="campPane-config" role="tabpanel" aria-labelledby="campTab-config" hidden>
        <section class="camp-section">
          <h2 class="camp-h2">Datos de la campaña</h2>
          <form id="campData" class="camp-form camp-form--wide">
            <label>Nombre<input name="name" required minlength="3" maxlength="80" value="${esc(c.name)}"></label>
            <label>Descripción<textarea name="description" rows="3" maxlength="1000">${esc(c.description || '')}</textarea></label>
            <label>Portada <span class="camp-hint">(enlace https a una imagen, opcional)</span><input name="cover" type="url" maxlength="500" value="${esc(c.cover || '')}" placeholder="https://…"></label>
            <label>Estado<select name="status">${Object.entries(STATUS_OPTS).map(([v, l]) => `<option value="${v}" ${c.status === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
            <fieldset class="camp-fieldset">
              <legend>Próxima sesión</legend>
              <label>Fecha y hora<input name="nextAt" type="datetime-local" value="${esc(ns.at || '')}"></label>
              <label>Nota <span class="camp-hint">(opcional)</span><input name="nextNote" maxlength="200" value="${esc(ns.note || '')}" placeholder="Ej.: en Discord, traer la ficha al día"></label>
            </fieldset>
            <button class="btn-primary" type="submit">Guardar datos</button>
          </form>
        </section>
      <section class="camp-section">
        <h2 class="camp-h2">Apariencia</h2>
        <div id="campLook"></div>
      </section>
      <section class="camp-section">
        <h2 class="camp-h2">Configuración</h2>
        <h3 class="camp-h3">Auto-gestión: qué pueden cambiar los jugadores de sus propios PJ</h3>
        <div class="camp-switches">
          ${toggle('selfManage.hp', 'Vida actual', s.selfManage.hp, 'daño y curación')}
          ${toggle('selfManage.temp', 'Puntos de golpe temporales', s.selfManage.temp)}
          ${toggle('selfManage.conditions', 'Condiciones', s.selfManage.conditions)}
          ${toggle('selfManage.hands', 'Objetos en las manos', s.selfManage.hands)}
          ${toggle('selfManage.slots', 'Espacios de conjuro', s.selfManage.slots, 'lanzar conjuros con espacio y ajustarlos')}
          ${toggle('selfManage.resources', 'Recursos de clase y usos', s.selfManage.resources, 'furia, ki, cargas, usos de rasgos y descansos')}
          ${toggle('selfManage.portrait', 'Foto del personaje', s.selfManage.portrait)}
        </div>
        <h3 class="camp-h3">Mesa</h3>
        <div class="camp-switches">
          ${toggle('allowPrivateRolls', 'Tiradas privadas (jugador + DM)', s.allowPrivateRolls)}
          ${toggle('multiCharacter', 'Un jugador puede usar varios PJ a la vez', s.multiCharacter)}
        </div>
        <h3 class="camp-h3">Diario</h3>
        <div class="camp-switches">
          ${toggle('diaryPersonalToDm', 'Leer los diarios personales de los jugadores', s.diaryPersonalToDm, 'por defecto son privados: avisales antes de activarlo')}
        </div>
        <h3 class="camp-h3">Combate</h3>
        <div class="camp-choices">
          ${choice('approval', 'Acciones que necesitan tu aprobación')}
          ${choice('tiebreak', 'Desempate de iniciativa')}
          ${choice('pcInitiative', 'Iniciativa de los personajes')}
          ${choice('creatureInitiative', 'Iniciativa de las criaturas')}
          ${choice('hiddenMode', 'Criaturas ocultas')}
          ${choice('creatureLife', 'Vida de las criaturas para los jugadores')}
        </div>
        <p class="camp-note">Vos siempre podés editar todo; los cambios quedan registrados con quién, cuándo y el valor anterior.</p>
      </section>
      </div>` : ''}`;

    const loaded = {};
    function show(id) {
      current = tabOf(id);
      TABS.forEach(([t]) => {
        const pane = $(`campPane-${t}`), tab = $(`campTab-${t}`);
        if (pane) pane.hidden = t !== current;
        if (tab) tab.setAttribute('aria-selected', String(t === current));
      });
      const url = new URL(location.href);
      if (current === 'home') url.searchParams.delete('s'); else url.searchParams.set('s', current);
      history.replaceState(null, '', url);
      if (loaded[current]) return;
      loaded[current] = true;
      if (current === 'home') renderHome($('campPane-home'), c, show);
      if (current === 'diario') window.CampaignDiary?.render($('campPane-diario'), c.shortId);
      if (current === 'biblioteca') { window.CampaignCreatures?.render($('campCreatures'), c.shortId); window.CampaignContent?.render($('campContent'), c.shortId); }
    }
    root().querySelector('.camp-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (b) show(b.dataset.tab);
    });
    root().querySelector('.camp-tabs').addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const tabs = [...root().querySelectorAll('[data-tab]')];
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus(); show(next.dataset.tab);
    });
    show(current);
    $('campData')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      busy(e.submitter, async () => {
        const at = String(f.get('nextAt') || '');
        await A.update(ref, {
          name: f.get('name'), description: f.get('description'), cover: f.get('cover'), status: f.get('status'),
          settings: { nextSession: at ? { at, note: f.get('nextNote') } : null }
        });
        toast('Datos guardados.');
        reload();
      });
    });
    function reload() { return renderCampaign(ref); }
    root().addEventListener('click', onClick);
    activeClick = onClick;
    async function onClick(e) {
      const b = e.target.closest('button[data-review], button[data-unlink], button[data-member], button[data-copy], button[data-revoke]');
      if (!b) return;
      if (b.dataset.copy) {
        try { await navigator.clipboard.writeText(b.dataset.copy); toast('Enlace copiado.'); } catch { window.prompt('Copiá el enlace:', b.dataset.copy); }
        return;
      }
      if (b.dataset.unlink) {
        const ok = await confirm({ title: 'Retirar personaje', body: `${b.dataset.name} sale de la campaña. Se puede volver a sumar después.`, confirmLabel: 'Retirar', danger: true });
        if (!ok.ok) return;
      }
      if (b.dataset.member && b.dataset.status === 'EXPULSADO') {
        const ok = await confirm({ title: 'Retirar de la campaña', body: `${b.dataset.name} deja de ver la campaña y sus PJ salen de la mesa.`, confirmLabel: 'Retirar', danger: true });
        if (!ok.ok) return;
      }
      busy(b, async () => {
        if (b.dataset.review) await A.review(ref, b.dataset.review, b.dataset.status);
        else if (b.dataset.unlink) await A.unlink(ref, b.dataset.unlink);
        else if (b.dataset.member) await A.setMember(ref, b.dataset.member, b.dataset.status);
        else if (b.dataset.revoke) await A.revokeInvite(ref, b.dataset.revoke);
        reload();
      });
    }
    $('campLink')?.addEventListener('submit', (e) => {
      e.preventDefault();
      busy(e.submitter, async () => {
        const r = await A.link(ref, $('campLinkSel').value);
        toast(r.status === 'APROBADO' ? 'Personaje sumado.' : 'Listo: el DM tiene que aprobarlo.');
        reload();
      });
    });
    $('campInvite')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      busy(e.submitter, async () => {
        const inv = await A.createInvite(ref, { expiresInDays: Number(f.get('days')) || null, maxUses: Number(f.get('uses')) || null, autoJoin: f.get('autoJoin') === 'on' });
        try { await navigator.clipboard.writeText(linkUrl(inv.code)); toast('Enlace creado y copiado.'); } catch { toast('Enlace creado.'); }
        reload();
      });
    });
    if ($('campLook')) window.CampaignLook?.editor($('campLook'), { look: c.settings.look, toast, save: async (look) => (c.settings = (await A.update(ref, { settings: { look } })).settings).look });
    root().querySelectorAll('[data-choice]').forEach((sel) => sel.addEventListener('change', async () => {
      const prev = c.settings[sel.dataset.choice];
      sel.disabled = true;
      try { const out = await A.update(ref, { settings: { [sel.dataset.choice]: sel.value } }); c.settings = out.settings; toast('Configuración guardada.'); }
      catch (e) { sel.value = prev; toast(errText(e), 'error'); } finally { sel.disabled = false; }
    }));
    root().querySelectorAll('[data-setting]').forEach((input) => input.addEventListener('change', async () => {
      const [a, b] = input.dataset.setting.split('.');
      const settings = b ? { [a]: { [b]: input.checked } } : { [a]: input.checked };
      input.disabled = true;
      try { await A.update(ref, { settings }); toast('Configuración guardada.'); } catch (e) { input.checked = !input.checked; toast(errText(e), 'error'); } finally { input.disabled = false; }
    }));
  }

  async function start() {
    const me = await getMe();
    if (!me) {
      root().innerHTML = '<div class="camp-empty"><p>Entrá con tu cuenta para ver tus campañas o usar una invitación.</p><button class="btn-primary" id="campLogin" type="button">Entrar</button></div>';
      $('campLogin').addEventListener('click', () => apiClient.goToLogin());
      return;
    }
    if (params.get('invitar')) return renderInvite(params.get('invitar'));
    if (params.get('c')) return renderCampaign(params.get('c'));
    renderList();
  }
  document.addEventListener('DOMContentLoaded', start);
})();
