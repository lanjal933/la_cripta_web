// pages/admin.html — Panel ADMIN (Etapa 6 · 12.2, 12.3 y biblioteca global).
// Resumen, gestión de roles, auditoría, campañas y biblioteca global de criaturas.
// Cada ruta /admin/* comprueba en el servidor que la cuenta sea ADMIN; esta página solo muestra lo que el servidor permite.
(function () {
  const { esc, toast, confirm, getMe } = window.CriptaUI;
  const api = apiClient;
  const CS = () => window.CreatureSheet;
  const $ = (s, el = document) => el.querySelector(s);
  const root = () => document.getElementById('adminRoot');
  const errText = (e) => e?.message || 'Algo salió mal.';
  const fmt = (d) => (d ? new Date(d).toLocaleString('es-AR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
  const day = (d) => (d ? new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

  const ROLE_LABEL = { PLAYER: 'Jugador', DM: 'DM CRIPTA', DM_AVANZADO: 'DM CRIPTA AVANZADO', ADMIN: 'ADMIN' };
  const ROLE_HELP = {
    PLAYER: 'Juega con sus personajes; no crea campañas.',
    DM: 'Crea y dirige campañas: jugadores, encuentros, criaturas del bestiario y sesiones.',
    DM_AVANZADO: 'Además crea rasgos, objetos y criaturas propias, los entrega y comparte bibliotecas.',
    ADMIN: 'Administra la plataforma: roles, auditoría, campañas y biblioteca global.'
  };
  const ASSIGNABLE = ['PLAYER', 'DM', 'DM_AVANZADO'];
  const ORIGIN = { global: 'Biblioteca Cripta20', srd: 'SRD 5.1', cripta: 'La Cripta' };
  const ACTION = {
    'user.role.change': 'Cambio de rol', 'campaign.create': 'Campaña creada', 'campaign.delete': 'Campaña eliminada', 'campaign.restore': 'Campaña restaurada',
    'campaign.update': 'Configuración de campaña', 'campaign.join': 'Entró a una campaña', 'campaign.member.status': 'Estado de un miembro',
    'campaign.invite.create': 'Invitación creada', 'campaign.invite.revoke': 'Invitación revocada',
    'campaign.creature.create': 'Criatura creada', 'campaign.creature.update': 'Criatura modificada', 'campaign.creature.delete': 'Criatura borrada', 'campaign.creature.duplicate': 'Criatura duplicada',
    'admin.creature.create': 'Criatura global creada', 'admin.creature.update': 'Criatura global modificada', 'admin.creature.delete': 'Criatura global borrada', 'admin.creature.promote': 'Criatura pasada a la biblioteca global',
    'item.create': 'Objeto creado', 'item.update': 'Objeto modificado', 'item.delete': 'Objeto borrado', 'inventory.grant': 'Objeto entregado', 'inventory.remove': 'Objeto retirado', 'inventory.add': 'Objeto agregado',
    'trait.create': 'Rasgo creado', 'trait.update': 'Rasgo modificado', 'trait.delete': 'Rasgo borrado',
    'character.create': 'Personaje creado', 'character.approve': 'Personaje aprobado', 'character.xp': 'Experiencia', 'character.level_up': 'Subida de nivel',
    'campaign.session.start': 'Sesión iniciada', 'campaign.session.end': 'Sesión terminada', 'vtt.combat.start': 'Combate iniciado', 'vtt.combat.end': 'Combate terminado'
  };
  const TABS = [['resumen', 'Resumen'], ['roles', 'Gestión de roles'], ['auditoria', 'Auditoría'], ['campanas', 'Campañas'], ['biblioteca', 'Biblioteca global']];

  let me = null;
  let summary = null;

  function dialog(title, body, wide = true) {
    const d = document.createElement('dialog');
    d.className = `mesa-dlg${wide ? ' mesa-dlg--wide' : ''}`;
    d.innerHTML = `<div class="mesa-dlg__head"><h2>${esc(title)}</h2><button type="button" class="mesa-dlg__x" data-close aria-label="Cerrar">✕</button></div><div class="mesa-dlg__body">${body}</div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => d.remove());
    d.showModal();
    return d;
  }
  const roleTag = (r) => `<span class="adm-role adm-role--${esc(r)}">${esc(ROLE_LABEL[r] || r)}</span>`;

  // ─────────────── Arranque ───────────────

  async function init() {
    me = await getMe();
    if (!me) {
      root().innerHTML = `<div class="camp-invite"><p>Entrá con tu cuenta para ver el panel.</p><button class="btn-primary" type="button" data-login>Entrar</button></div>`;
      $('[data-login]', root()).addEventListener('click', () => api.goToLogin());
      return;
    }
    if (me.role !== 'ADMIN') {
      root().innerHTML = '<div class="camp-invite" role="alert"><p>Este panel es solo para cuentas ADMIN de Cripta20.</p><a class="camp-btn" href="campanas.html">Ir a mis campañas</a></div>';
      return;
    }
    const current = TABS.some(([id]) => id === location.hash.slice(1)) ? location.hash.slice(1) : 'resumen';
    root().innerHTML = `
      <nav class="camp-tabs" role="tablist" aria-label="Secciones del panel">
        ${TABS.map(([id, label]) => `<button class="camp-tab" type="button" role="tab" id="admTab-${id}" aria-controls="admPane" aria-selected="${id === current}" data-tab="${id}">${label}</button>`).join('')}
      </nav>
      <section id="admPane" class="camp-section" role="tabpanel"></section>`;
    $('.camp-tabs', root()).addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (t) show(t.dataset.tab); });
    $('.camp-tabs', root()).addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
      const tabs = [...root().querySelectorAll('[data-tab]')];
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.focus(); show(n.dataset.tab);
    });
    try { summary = await api.adminSummary(); } catch (e) { $('#admPane').innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</p>`; return; }
    show(current);
  }

  function show(id) {
    root().querySelectorAll('[data-tab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === id)));
    history.replaceState(null, '', `#${id}`);
    // Panel nuevo en cada pestaña, así no se acumulan los oyentes de la anterior
    const old = $('#admPane');
    const pane = old.cloneNode(false);
    old.replaceWith(pane);
    pane.setAttribute('aria-labelledby', `admTab-${id}`);
    ({ resumen: renderSummary, roles: renderRoles, auditoria: renderAudit, campanas: renderCampaigns, biblioteca: renderLibrary })[id](pane);
  }

  // ─────────────── Resumen ───────────────

  async function renderSummary(pane) {
    try { summary = await api.adminSummary(); } catch (e) { pane.innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</p>`; return; }
    const s = summary;
    pane.innerHTML = `
      <h2 class="camp-h2">Resumen de la plataforma</h2>
      <dl class="camp-stats">
        ${Object.keys(ROLE_LABEL).map((r) => `<div class="camp-stat"><dt>${ROLE_LABEL[r]}</dt><dd>${s.roles[r] || 0}</dd></div>`).join('')}
        <div class="camp-stat"><dt>Campañas activas</dt><dd>${s.campaigns}${s.deletedCampaigns ? ` <span class="camp-hint">${s.deletedCampaigns} eliminadas</span>` : ''}</dd></div>
        <div class="camp-stat"><dt>Biblioteca global</dt><dd>${s.globalCreatures} <span class="camp-hint">criaturas propias</span></dd></div>
        <div class="camp-stat"><dt>Auditoría (7 días)</dt><dd>${s.auditsLastWeek}</dd></div>
      </dl>
      <h3 class="camp-h3">Qué habilita cada rol</h3>
      <ul class="camp-list">${Object.keys(ROLE_LABEL).map((r) => `<li class="camp-row"><span>${roleTag(r)}<span class="camp-row__meta">${ROLE_HELP[r]}</span></span></li>`).join('')}</ul>
      <h3 class="camp-h3">Últimos movimientos</h3>
      <ul class="camp-list" data-recent><li class="camp-empty">Cargando…</li></ul>`;
    try {
      const r = await api.adminAudit({ limit: 8 });
      $('[data-recent]', pane).innerHTML = r.logs.map(auditRow).join('') || '<li class="camp-empty">Todavía no hay movimientos.</li>';
    } catch (e) { $('[data-recent]', pane).innerHTML = `<li class="camp-empty camp-empty--error">${esc(errText(e))}</li>`; }
  }

  // ─────────────── Gestión de roles ───────────────

  function renderRoles(pane) {
    pane.innerHTML = `
      <h2 class="camp-h2">Gestión de roles</h2>
      <p class="camp-note">Solo una cuenta ADMIN cambia roles, y el servidor lo verifica. Cada cambio pide un motivo, queda en la auditoría y cierra las sesiones abiertas de esa cuenta para que el permiso nuevo se aplique enseguida.</p>
      <form class="camp-inline adm-filters" role="search" aria-label="Buscar usuarios">
        <label>Buscar<input name="q" type="search" maxlength="60" placeholder="Nombre o Discord ID" autocomplete="off"></label>
        <label>Rol<select name="role"><option value="">Todos</option>${Object.entries(ROLE_LABEL).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
      </form>
      <ul class="camp-list" data-users aria-live="polite"><li class="camp-empty">Cargando…</li></ul>`;
    const form = $('form', pane);
    let timer = null, seq = 0;
    async function load() {
      const my = ++seq;
      const f = Object.fromEntries(new FormData(form));
      try {
        const users = await api.adminUsers(f.q.trim(), f.role);
        if (my !== seq) return;
        $('[data-users]', pane).innerHTML = users.map(userRow).join('') || '<li class="camp-empty">Nadie coincide con la búsqueda.</li>';
      } catch (e) { $('[data-users]', pane).innerHTML = `<li class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</li>`; }
    }
    function userRow(u) {
      const self = u.id === me.id;
      return `
        <li class="camp-row" data-user="${esc(u.id)}" data-name="${esc(u.username)}" data-role="${esc(u.role)}">
          <span>
            <strong>${esc(u.username)}${self ? ' <span class="camp-hint">(vos)</span>' : ''}</strong>
            <span>${roleTag(u.role)}</span>
            <span class="camp-row__meta">${u.roleGrantedAt ? `Rol otorgado el ${fmt(u.roleGrantedAt)}${u.roleGrantedBy ? ` por ${esc(u.roleGrantedBy.username)}` : ''}` : 'Rol inicial de la cuenta'} · cuenta desde ${day(u.createdAt)}</span>
          </span>
          <span class="camp-row__actions">
            ${self ? '<span class="camp-hint">No podés cambiar tu propio rol.</span>' : `
              <label class="adm-sr" for="r-${esc(u.id)}">Rol nuevo para ${esc(u.username)}</label>
              <select id="r-${esc(u.id)}" data-new-role>${u.role === 'ADMIN' ? '<option value="ADMIN" selected disabled>ADMIN (actual)</option>' : ''}${ASSIGNABLE.map((r) => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select>
              <button class="camp-btn" type="button" data-apply>Asignar</button>
              ${u.role === 'ADMIN' ? '' : '<button class="camp-btn camp-btn--ghost adm-danger" type="button" data-admin>Dar ADMIN</button>'}`}
            <button class="camp-btn camp-btn--ghost" type="button" data-history>Historial</button>
          </span>
        </li>`;
    }
    async function change(row, role, isAdmin) {
      const name = row.dataset.name;
      const from = row.dataset.role;
      if (role === from) return toast(`Ya tiene el rol ${ROLE_LABEL[role]}.`);
      const ok = await confirm(isAdmin ? {
        title: `Dar ADMIN a ${name}`,
        body: 'ADMIN puede cambiar roles de cualquier cuenta, eliminar campañas y editar la biblioteca global. Dáselo solo a quien administre Cripta20. Escribí el motivo:',
        confirmLabel: 'Dar ADMIN', danger: true, reason: true, reasonLabel: 'Motivo (queda en la auditoría)'
      } : {
        title: `Cambiar el rol de ${name}`,
        body: `De ${ROLE_LABEL[from]} a ${ROLE_LABEL[role]}. ${ROLE_HELP[role]} Escribí el motivo (queda en la auditoría):`,
        confirmLabel: 'Cambiar rol', danger: from === 'ADMIN', reason: true, reasonLabel: 'Motivo (queda en la auditoría)'
      });
      if (!ok.ok) return;
      try {
        await api.adminSetRole(row.dataset.user, role, ok.reason || '', isAdmin);
        toast(`${name} ahora es ${ROLE_LABEL[role]}.`);
        load();
      } catch (e) { toast(errText(e), 'error'); }
    }
    async function historyOf(row) {
      const d = dialog(`Historial de roles · ${row.dataset.name}`, '<ul class="camp-list" data-h><li class="camp-empty">Cargando…</li></ul>', false);
      try {
        const rows = await api.adminRoleHistory(row.dataset.user);
        $('[data-h]', d).innerHTML = rows.map((h) => `
          <li class="camp-row"><span>
            <strong>${esc(ROLE_LABEL[h.from] || h.from || '—')} → ${esc(ROLE_LABEL[h.to] || h.to || '—')}</strong>
            <span class="camp-row__meta">${fmt(h.at)} · por ${esc(h.by)}</span>
            ${h.reason ? `<span class="camp-row__meta">Motivo: ${esc(h.reason)}</span>` : ''}
          </span></li>`).join('') || '<li class="camp-empty">Sin cambios de rol registrados.</li>';
      } catch (e) { $('[data-h]', d).innerHTML = `<li class="camp-empty camp-empty--error">${esc(errText(e))}</li>`; }
    }
    pane.addEventListener('click', (e) => {
      const row = e.target.closest('[data-user]');
      if (!row) return;
      if (e.target.closest('[data-apply]')) change(row, $('[data-new-role]', row).value, false);
      if (e.target.closest('[data-admin]')) change(row, 'ADMIN', true);
      if (e.target.closest('[data-history]')) historyOf(row);
    });
    form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 200); });
    form.addEventListener('submit', (e) => { e.preventDefault(); load(); });
    load();
  }

  // ─────────────── Auditoría ───────────────

  function diff(before, after) {
    const b = before && typeof before === 'object' ? before : {};
    const a = after && typeof after === 'object' ? after : {};
    const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
    if (!keys.length) return '';
    const v = (x) => (x === undefined ? '—' : esc(typeof x === 'object' ? JSON.stringify(x) : String(x)));
    return `<table class="adm-diff"><thead><tr><th scope="col">Campo</th><th scope="col">Antes</th><th scope="col">Después</th></tr></thead><tbody>
      ${keys.map((k) => `<tr><th scope="row">${esc(k)}</th><td>${v(b[k])}</td><td>${v(a[k])}</td></tr>`).join('')}</tbody></table>`;
  }
  function auditRow(l) {
    const detail = diff(l.before, l.after);
    return `
      <li class="camp-row adm-log">
        <span>
          <strong>${esc(ACTION[l.action] || l.action)}</strong>
          <span class="camp-row__meta">${fmt(l.createdAt)} · ${esc(l.actor?.username || 'Sistema')}${l.campaign ? ` · ${esc(l.campaign)}` : ''} · <span class="camp-code">${esc(l.action)}</span>${l.entityType ? ` · ${esc(l.entityType)}` : ''}</span>
          ${l.reason ? `<span class="camp-row__meta">Motivo: ${esc(l.reason)}</span>` : ''}
          ${detail ? `<details class="adm-details"><summary>Ver cambios</summary>${detail}</details>` : ''}
        </span>
      </li>`;
  }

  function renderAudit(pane) {
    const cats = summary?.categories || {};
    pane.innerHTML = `
      <h2 class="camp-h2">Auditoría</h2>
      <p class="camp-note">Quién hizo qué y cuándo: roles, personajes, objetos, rasgos, permisos, campañas, criaturas y recursos. Los registros no se pueden editar ni borrar.</p>
      <form class="camp-inline adm-filters" role="search" aria-label="Filtrar la auditoría">
        <label>Categoría<select name="category"><option value="">Todas</option>${Object.entries(cats).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
        <label>Cuenta<input name="actor" type="search" maxlength="60" placeholder="Nombre" autocomplete="off"></label>
        <label>Campaña<input name="campaignRef" type="search" maxlength="20" placeholder="CA-XXXXXX" autocomplete="off"></label>
        <label>Desde<input name="from" type="date"></label>
        <label>Hasta<input name="to" type="date"></label>
        <button class="camp-btn camp-btn--ghost" type="reset">Limpiar</button>
      </form>
      <ul class="camp-list" data-logs aria-live="polite"><li class="camp-empty">Cargando…</li></ul>
      <p class="adm-more"><button class="camp-btn" type="button" data-more hidden>Cargar más</button></p>`;
    const form = $('form', pane);
    let next = null, seq = 0, timer = null;
    async function load(more = false) {
      const my = ++seq;
      const params = { ...Object.fromEntries(new FormData(form)), limit: 40, ...(more && next ? { before: next } : {}) };
      const btn = $('[data-more]', pane);
      btn.disabled = true;
      try {
        const r = await api.adminAudit(params);
        if (my !== seq) return;
        const html = r.logs.map(auditRow).join('');
        if (more) $('[data-logs]', pane).insertAdjacentHTML('beforeend', html);
        else $('[data-logs]', pane).innerHTML = html || '<li class="camp-empty">No hay registros con esos filtros.</li>';
        next = r.next;
        btn.hidden = !next;
      } catch (e) { $('[data-logs]', pane).innerHTML = `<li class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</li>`; }
      finally { btn.disabled = false; }
    }
    form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load(), 250); });
    form.addEventListener('submit', (e) => { e.preventDefault(); load(); });
    form.addEventListener('reset', () => setTimeout(() => load(), 0));
    $('[data-more]', pane).addEventListener('click', () => load(true));
    load();
  }

  // ─────────────── Campañas ───────────────

  function renderCampaigns(pane) {
    pane.innerHTML = `
      <h2 class="camp-h2">Campañas</h2>
      <p class="camp-note">Eliminar una campaña la saca de las listas de su DM y sus jugadores, pero no borra nada: los personajes siguen siendo de sus dueños y la podés restaurar desde «Eliminadas».</p>
      <form class="camp-inline adm-filters" role="search" aria-label="Buscar campañas">
        <label>Buscar<input name="q" type="search" maxlength="60" placeholder="Nombre, código o DM" autocomplete="off"></label>
        <label class="camp-switch"><input type="checkbox" name="deleted" value="1"><span>Ver eliminadas</span></label>
      </form>
      <ul class="camp-list" data-camps aria-live="polite"><li class="camp-empty">Cargando…</li></ul>`;
    const form = $('form', pane);
    let seq = 0, timer = null;
    async function load() {
      const my = ++seq;
      const f = Object.fromEntries(new FormData(form));
      try {
        const rows = await api.adminCampaigns({ q: (f.q || '').trim(), deleted: f.deleted });
        if (my !== seq) return;
        $('[data-camps]', pane).innerHTML = rows.map((c) => `
          <li class="camp-row ${c.deletedAt ? 'camp-row--off' : ''}" data-camp="${esc(c.id)}" data-name="${esc(c.name)}">
            <span>
              <strong>${esc(c.name)}</strong> <span class="camp-code">${esc(c.shortId)}</span>
              <span class="camp-row__meta">DM ${esc(c.dm)} (${esc(ROLE_LABEL[c.dmRole] || c.dmRole)}) · ${c.members} jugadores · ${c.characters} personajes · ${c.sessions} sesiones</span>
              <span class="camp-row__meta">${c.deletedAt ? `Eliminada el ${fmt(c.deletedAt)}` : `Última actividad ${fmt(c.updatedAt)}`}</span>
            </span>
            <span class="camp-row__actions">
              ${c.deletedAt
                ? '<button class="camp-btn" type="button" data-restore>Restaurar</button>'
                : `<a class="camp-btn camp-btn--ghost" href="campanas.html?c=${encodeURIComponent(c.shortId)}">Abrir</a>
                   <button class="camp-btn camp-btn--ghost" type="button" data-audit="${esc(c.shortId)}">Auditoría</button>
                   <button class="camp-btn camp-btn--ghost adm-danger" type="button" data-delete>Eliminar</button>`}
            </span>
          </li>`).join('') || `<li class="camp-empty">${f.deleted ? 'No hay campañas eliminadas.' : 'Ninguna campaña coincide.'}</li>`;
      } catch (e) { $('[data-camps]', pane).innerHTML = `<li class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</li>`; }
    }
    pane.addEventListener('click', async (e) => {
      const row = e.target.closest('[data-camp]');
      if (!row) return;
      const btn = e.target.closest('button');
      if (e.target.closest('[data-audit]')) {
        show('auditoria');
        const inp = $('#admPane input[name="campaignRef"]');
        inp.value = e.target.closest('[data-audit]').dataset.audit;
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      if (e.target.closest('[data-delete]')) {
        const ok = await confirm({ title: `Eliminar «${row.dataset.name}»`, body: 'La campaña deja de verse para su DM y sus jugadores. Se puede restaurar. Escribí el motivo:', confirmLabel: 'Eliminar', danger: true, reason: true, reasonLabel: 'Motivo (queda en la auditoría)' });
        if (!ok.ok) return;
        btn.disabled = true;
        try { await api.adminDeleteCampaign(row.dataset.camp, ok.reason || ''); toast('Campaña eliminada.'); load(); } catch (ex) { toast(errText(ex), 'error'); btn.disabled = false; }
      }
      if (e.target.closest('[data-restore]')) {
        btn.disabled = true;
        try { await api.adminRestoreCampaign(row.dataset.camp); toast('Campaña restaurada.'); load(); } catch (ex) { toast(errText(ex), 'error'); btn.disabled = false; }
      }
    });
    form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 200); });
    form.addEventListener('submit', (e) => e.preventDefault());
    load();
  }

  // ─────────────── Biblioteca global ───────────────

  function renderLibrary(pane) {
    pane.innerHTML = `
      <div class="crl__head">
        <h2 class="camp-h2">Biblioteca global de criaturas</h2>
        <button class="btn-primary" type="button" data-new>Crear criatura global</button>
      </div>
      <p class="camp-note">Las criaturas de la biblioteca global aparecen en la biblioteca de todas las campañas. Para adaptar una del SRD 5.1 o de La Cripta, pasala a la biblioteca global: se copia y la original no cambia.</p>
      <form class="crl__filters" role="search" aria-label="Filtrar criaturas">
        <label class="crl__q">Buscar<input name="q" type="search" maxlength="60" placeholder="Nombre o tipo…" autocomplete="off"></label>
        <label>Tipo<select name="type"><option value="">Todos</option>${CS().TYPES.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
        <label>VD mín.<select name="crMin"><option value="">—</option>${CS().CRS.map((c) => `<option>${c}</option>`).join('')}</select></label>
        <label>VD máx.<select name="crMax"><option value="">—</option>${CS().CRS.map((c) => `<option>${c}</option>`).join('')}</select></label>
        <label>Origen<select name="origin"><option value="">Todos</option>${Object.entries(ORIGIN).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
        <button class="camp-btn camp-btn--ghost" type="reset">Limpiar</button>
      </form>
      <p class="camp-hint" data-count aria-live="polite"></p>
      <ul class="crl__list" data-list></ul>`;
    const form = $('form', pane);
    let filters = {}, seq = 0, timer = null;
    async function load() {
      const my = ++seq;
      try {
        const r = await api.adminCreatures(filters);
        if (my !== seq) return;
        $('[data-count]', pane).textContent = `${r.items.length} de ${r.total} criaturas`;
        $('[data-list]', pane).innerHTML = r.items.map((m) => `
          <li class="crl__item">
            <button type="button" class="crl__open" data-open="${esc(m.ref)}">
              <span class="crl__cr">VD ${esc(m.cr)}</span>
              <span class="crl__name">${esc(m.name)}</span>
              <span class="crl__meta">${esc(m.type)} ${esc(String(m.size || '').toLowerCase())} · CA ${m.ac} · PG ${m.hp} · ${Number(m.xp || 0).toLocaleString('es-AR')} PX</span>
              <span class="crl__src crl__src--${esc(m.origin)}">${ORIGIN[m.origin] || esc(m.origin)}</span>
            </button>
          </li>`).join('') || '<li class="camp-empty">Ninguna criatura coincide con los filtros.</li>';
      } catch (e) { $('[data-list]', pane).innerHTML = `<li class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</li>`; }
    }
    async function openSheet(cref) {
      let full;
      try { full = await api.adminCreature(cref); } catch (e) { return toast(errText(e), 'error'); }
      const isGlobal = full.ref.startsWith('db:');
      const d = dialog(full.data.name, `
        ${CS().html(full)}
        <div class="crl__actions">
          ${isGlobal ? `
            <button type="button" class="camp-btn" data-edit>Editar</button>
            <button type="button" class="camp-btn camp-btn--ghost adm-danger" data-del>Borrar de la biblioteca global</button>`
            : '<button type="button" class="camp-btn" data-promote>Pasar a la biblioteca global</button>'}
        </div>
        <p class="res__err" data-err role="alert"></p>`);
      const err = $('[data-err]', d);
      d.addEventListener('click', async (e) => {
        const b = e.target.closest('button');
        if (e.target.closest('[data-edit]')) { d.close(); openEditor(full); }
        if (e.target.closest('[data-promote]')) {
          b.disabled = true;
          try { const r = await api.adminPromoteCreature(full.ref); toast('Copiada a la biblioteca global.'); d.close(); await load(); openSheet(r.ref); }
          catch (ex) { err.textContent = errText(ex); b.disabled = false; }
        }
        if (e.target.closest('[data-del]')) {
          const ok = await confirm({ title: 'Borrar criatura global', body: `«${full.data.name}» deja de aparecer en la biblioteca de todas las campañas. Las que ya están en un combate no cambian.`, confirmLabel: 'Borrar', danger: true });
          if (!ok.ok) return;
          try { await api.adminDeleteCreature(full.ref); toast('Criatura borrada.'); d.close(); await load(); } catch (ex) { err.textContent = errText(ex); }
        }
      });
    }
    function openEditor(full) {
      const d = dialog(full ? `Editar ${full.data.name}` : 'Nueva criatura global', `
        <form class="cre-form" novalidate>
          ${CS().editorHtml(full?.data || {})}
          <p class="res__err" data-err role="alert"></p>
          <div class="crl__actions crl__actions--sticky">
            <button type="button" class="camp-btn camp-btn--ghost" data-close>Cancelar</button>
            <button class="btn-primary" type="submit">Guardar</button>
          </div>
        </form>`);
      const f = $('form', d);
      CS().bindEditor(f);
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = e.submitter;
        const data = CS().readEditor(f);
        if (data.name.length < 2) { $('[data-err]', d).textContent = 'La criatura necesita un nombre.'; return; }
        btn.disabled = true;
        try {
          if (full) await api.adminUpdateCreature(full.ref, { data });
          else await api.adminCreateCreature({ data });
          toast(full ? 'Criatura actualizada.' : 'Criatura creada en la biblioteca global.');
          d.close(); await load();
        } catch (ex) { $('[data-err]', d).textContent = errText(ex); btn.disabled = false; }
      });
    }
    pane.addEventListener('click', (e) => {
      const o = e.target.closest('[data-open]');
      if (o) return openSheet(o.dataset.open);
      if (e.target.closest('[data-new]')) return openEditor(null);
    });
    const apply = () => { filters = Object.fromEntries(new FormData(form)); load(); };
    form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(apply, 200); });
    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('reset', () => setTimeout(apply, 0));
    load();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
