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
    PLAYER: 'Juega con sus personajes y puede crear campañas libres.',
    DM: 'Crea y dirige campañas: jugadores, encuentros, criaturas del bestiario y sesiones.',
    DM_AVANZADO: 'Además crea rasgos, objetos y criaturas propias, los entrega y comparte bibliotecas.',
    ADMIN: 'Administra la plataforma: roles, auditoría, campañas y biblioteca global.'
  };
  const ASSIGNABLE = ['PLAYER', 'DM', 'DM_AVANZADO'];
  const ORIGIN = { global: 'Biblioteca Cripta20', srd: 'SRD 5.1', cripta: 'La Cripta' };
  // Etiquetas de procedencia (16)
  const LABELS = { SRD_5_1: 'SRD 5.1', SRD_5_2_1: 'SRD 5.2.1', CRIPTA_ORIGINAL: 'Cripta20 Original', EXTERNAL_AUTHORIZED: 'Fuente externa autorizada', PENDING: 'Pendiente de revisión' };
  const STATUS = { PENDING: 'Pendiente de revisión', APPROVED: 'Aprobada', REJECTED: 'Rechazada' };
  const labelTag = (l) => (l ? `<span class="adm-label adm-label--${esc(l.key)}">${esc(l.text)}</span>` : '');
  const statusTag = (st) => `<span class="adm-label adm-label--${st === 'APPROVED' ? 'OK' : st === 'REJECTED' ? 'NO' : 'PENDING'}">${esc(STATUS[st] || st)}</span>`;
  const ACTION = {
    'user.role.change': 'Cambio de rol', 'campaign.create': 'Campaña creada', 'campaign.delete': 'Campaña eliminada', 'campaign.restore': 'Campaña restaurada',
    'campaign.update': 'Configuración de campaña', 'campaign.join': 'Entró a una campaña', 'campaign.member.status': 'Estado de un miembro',
    'campaign.invite.create': 'Invitación creada', 'campaign.invite.revoke': 'Invitación revocada',
    'campaign.creature.create': 'Criatura creada', 'campaign.creature.update': 'Criatura modificada', 'campaign.creature.delete': 'Criatura borrada', 'campaign.creature.duplicate': 'Criatura duplicada',
    'admin.creature.create': 'Criatura global creada', 'admin.creature.update': 'Criatura global modificada', 'admin.creature.delete': 'Criatura global borrada', 'admin.creature.promote': 'Criatura pasada a la biblioteca global',
    'item.create': 'Objeto creado', 'item.update': 'Objeto modificado', 'item.delete': 'Objeto borrado', 'inventory.grant': 'Objeto entregado', 'inventory.remove': 'Objeto retirado', 'inventory.add': 'Objeto agregado',
    'trait.create': 'Rasgo creado', 'trait.update': 'Rasgo modificado', 'trait.delete': 'Rasgo borrado',
    'character.create': 'Personaje creado', 'character.approve': 'Personaje aprobado', 'character.xp': 'Experiencia', 'character.level_up': 'Subida de nivel',
    'campaign.session.start': 'Sesión iniciada', 'campaign.session.end': 'Sesión terminada', 'vtt.combat.start': 'Combate iniciado', 'vtt.combat.end': 'Combate terminado',
    'vtt.roll.cripta': 'Tirada en modo Cripta',
    'character.to_libre': 'Pasó de Cripta a Libre',
    'character.class_options': 'Opciones de clase',
    'admin.source.create': 'Fuente registrada', 'admin.source.update': 'Fuente modificada', 'admin.source.status': 'Estado de una fuente',
    'admin.creature.review': 'Revisión de criatura', 'admin.creature.restore': 'Criatura global restaurada', 'campaign.creature.restore': 'Criatura restaurada'
  };
  const TABS = [['resumen', 'Resumen'], ['roles', 'Gestión de roles'], ['auditoria', 'Auditoría'], ['campanas', 'Campañas'], ['biblioteca', 'Biblioteca global'], ['revision', 'Revisión'], ['fuentes', 'Fuentes y licencias'], ['libros', 'Libros'], ['resenas', 'Reseñas'], ['planes', 'Planes']];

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
    ({ resumen: renderSummary, roles: renderRoles, auditoria: renderAudit, campanas: renderCampaigns, biblioteca: renderLibrary, revision: renderReview, fuentes: renderSources, libros: renderBooks, resenas: renderReviews, planes: renderPlans })[id](pane);
  }

  // ─────────────── Planes del Panteón (Patreon) ───────────────

  async function renderPlans(pane) {
    pane.innerHTML = '<p class="camp-empty" role="status">Cargando…</p>';
    const paint = async () => {
      let o;
      try { o = await api.get('/admin/pantheon'); } catch (e) { pane.innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</p>`; return; }
      const pending = o.deliveries.filter((d) => !d.manualDoneAt);
      const gained = (g) => [[g.blines, 'blines'], [g.xp, 'XP'], [g.tokens, 'fichas'], [g.vaultKeys, g.vaultKeys === 1 ? 'llave de bóveda' : 'llaves de bóveda']].filter(([n]) => n > 0).map(([n, l]) => `+${n} ${l}`).join(' · ') || 'ya entregado a mano';
      const delivery = (d) => `<article class="review-card"><header><strong>${esc(d.username)} · ${esc(d.character || '—')} (${esc(d.shortId || '—')})</strong><time>${fmt(d.createdAt)}</time></header>
        <p>${esc(d.planName)}${d.note ? ` (${esc(d.note)})` : ''}: ${gained(d.grant)}${d.potion ? ` · ${esc(d.potion)}` : ''}${d.gift ? ` · ${esc(d.gift)}` : ''}</p>
        ${d.manual.length && !d.manualDoneAt ? `<ul>${d.manual.map((m) => `<li>${esc(m)}</li>`).join('')}</ul><button type="button" class="camp-btn" data-done="${esc(d.id)}">Marcar entregado</button>` : ''}</article>`;
      const subscriber = (u) => `<article class="review-card"><header><strong>${esc(u.username)} · ${esc(u.planName)}</strong><time>${u.active ? 'hasta' : 'venció'} ${day(u.until)}</time></header>
        <p>${u.terms ? 'Aceptó los términos' : 'Falta que acepte los términos'}</p>
        <label>Personaje <select data-user="${esc(u.id)}"><option value="">Sin elegir</option>${u.characters.map((c) => `<option value="${esc(c.id)}" ${c.id === u.characterId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label></article>`;
      pane.innerHTML = `<h2 class="camp-h2">Dar un plan a mano</h2>
        <p class="camp-hint">Para quien paga por otra plataforma. Da un mes, con los mismos premios que Patreon.</p>
        <form id="admGrant"><label>ID del personaje <input name="character" placeholder="CR-XXXXXX" required></label>
          <label>Plan <select name="plan"><option value="mision">Plateado</option><option value="ejercito">Dorado</option><option value="region">Esmeralda</option></select></label>
          <label>Por dónde pagó <input name="note" maxlength="60" placeholder="PayPal, Mercado Pago…"></label>
          <button type="submit" class="camp-btn">Dar un mes</button></form>
        <h2 class="camp-h2">Falta entregar a mano (${pending.length})</h2>${pending.map(delivery).join('') || '<p class="camp-empty">Nada pendiente.</p>'}
        <h2 class="camp-h2">Suscriptores (${o.subscribers.length})</h2>${o.subscribers.map(subscriber).join('') || '<p class="camp-empty">Todavía nadie conectó un plan.</p>'}
        <h2 class="camp-h2">Entregas recientes</h2>${o.deliveries.filter((d) => d.manualDoneAt).map(delivery).join('') || '<p class="camp-empty">Sin entregas.</p>'}`;
    };
    pane.addEventListener('submit', async (e) => {
      if (e.target.id !== 'admGrant') return;
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target));
      const plan = e.target.plan.selectedOptions[0].textContent;
      if (!await confirm({ title: `¿Dar un mes de ${plan}?`, body: `Al personaje ${data.character.toUpperCase()}. Los premios se entregan en el momento.` })) return;
      try { const r = await api.post('/admin/pantheon/grant', data); toast(`${r.planName} para ${r.character} hasta el ${day(r.until)}.`); await paint(); }
      catch (err) { toast(errText(err), 'error'); }
    });
    pane.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-done]');
      if (!b) return;
      b.disabled = true;
      try { await api.post(`/admin/pantheon/deliveries/${encodeURIComponent(b.dataset.done)}/done`, {}); await paint(); }
      catch (err) { toast(errText(err), 'error'); b.disabled = false; }
    });
    pane.addEventListener('change', async (e) => {
      const select = e.target.closest('[data-user]');
      if (!select || !select.value) return;
      try { await api.post(`/admin/pantheon/users/${encodeURIComponent(select.dataset.user)}/character`, { characterId: select.value }); toast('Personaje guardado.'); await paint(); }
      catch (err) { toast(errText(err), 'error'); }
    });
    await paint();
  }

  // ─────────────── Reseñas ───────────────

  async function renderReviews(pane) {
    pane.innerHTML = '<p class="camp-empty" role="status">Cargando…</p>';
    try {
      const list = await api.adminReviews();
      const answer = (q, a) => (a ? `<h4>${q}</h4><p>${esc(a)}</p>` : '');
      pane.innerHTML = list.length
        ? list.map((r) => `<article class="review-card">
            <header><strong>${esc(r.user.username)}</strong><time>${fmt(r.updatedAt)}</time></header>
            ${answer('Qué opina', r.opinion)}${answer('Qué le parece la página', r.impression)}${answer('Qué mejoraría o cambiaría', r.improve)}
          </article>`).join('')
        : '<p class="camp-empty">Todavía no llegó ninguna reseña.</p>';
    } catch (e) {
      pane.innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</p>`;
    }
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
        <div class="camp-stat"><dt>Para revisar</dt><dd>${s.pendingReview || 0} <span class="camp-hint">criaturas · ${s.pendingSources || 0} fuentes</span></dd></div>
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
    const studioOn = (u) => u.studioUntil && new Date(u.studioUntil) > new Date();
    pane.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-studio]');
      if (!b) return;
      b.disabled = true;
      try {
        const row = b.closest('[data-user]');
        const user = await apiClient.post(`/admin/users/${encodeURIComponent(row.dataset.user)}/studio`, { months: Number(b.dataset.studio), tier: Number(b.dataset.tier || 1) });
        row.outerHTML = userRow(user);
        toast(studioOn(user) ? `${user.studioTier === 2 ? 'Plus King' : 'Plus'} activo hasta el ${fmt(user.studioUntil)}.` : 'Estudio quitado.');
      } catch (err) { toast(errText(err), 'error'); b.disabled = false; }
    });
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
            <button class="camp-btn camp-btn--ghost" type="button" data-studio="1" data-tier="1">+1 mes Plus</button> <button class="camp-btn camp-btn--ghost" type="button" data-studio="1" data-tier="2">+1 mes Plus King</button>
            ${studioOn(u) ? `<span class="camp-hint">${u.studioTier === 2 ? 'Plus King' : 'Plus'} hasta el ${fmt(u.studioUntil)}</span> <button class="camp-btn camp-btn--ghost adm-danger" type="button" data-studio="0">Quitar</button>` : ''}
            <button class="camp-btn camp-btn--ghost" type="button" data-history>Historial</button>
            ${self ? '' : '<button class="camp-btn camp-btn--ghost adm-danger" type="button" data-logout>Cerrar sesiones</button>'}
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
        confirmLabel: from === 'ADMIN' ? 'Quitar ADMIN' : 'Cambiar rol', danger: from === 'ADMIN', reason: true, reasonLabel: 'Motivo (queda en la auditoría)'
      });
      if (!ok.ok) return;
      try {
        await api.adminSetRole(row.dataset.user, role, ok.reason || '', isAdmin || from === 'ADMIN');
        toast(`${name} ahora es ${ROLE_LABEL[role]}.`);
        load();
      } catch (e) { toast(errText(e), 'error'); }
    }
    async function logout(row) {
      const ok = await confirm({ title: `Cerrar las sesiones de ${row.dataset.name}`, body: 'Va a tener que volver a entrar en todos sus dispositivos. No cambia su contraseña ni su rol.', confirmLabel: 'Cerrar sesiones', danger: true });
      if (!(ok === true || ok?.ok)) return;
      try { await api.adminLogout(row.dataset.user); toast(`Se cerraron las sesiones de ${row.dataset.name}.`); }
      catch (e) { toast(errText(e), 'error'); }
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
      if (e.target.closest('[data-logout]')) logout(row);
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
        <label>Procedencia<select name="label"><option value="">Todas</option>${Object.entries(LABELS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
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
              <span class="crl__src crl__src--${esc(m.origin)}">${ORIGIN[m.origin] || esc(m.origin)} ${labelTag(m.label)}</span>
            </button>
          </li>`).join('') || '<li class="camp-empty">Ninguna criatura coincide con los filtros.</li>';
      } catch (e) { $('[data-list]', pane).innerHTML = `<li class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</li>`; }
    }
    async function openSheet(cref) {
      let full;
      try { full = await api.adminCreature(cref); } catch (e) { return toast(errText(e), 'error'); }
      const isGlobal = full.ref.startsWith('db:');
      const d = dialog(full.data.name, `
        ${isGlobal ? `<div class="adm-review">${labelTag(full.label)} ${statusTag(full.review)} <span class="camp-hint">Versión ${full.version || 1}</span>
          ${full.reviewNote ? `<p class="camp-row__meta">Nota de revisión: ${esc(full.reviewNote)}</p>` : ''}
          ${validationHtml(full.validation)}</div>` : `<div class="adm-review">${labelTag(full.label)}</div>`}
        ${CS().html(full)}
        <div class="crl__actions">
          ${isGlobal ? `
            <button type="button" class="camp-btn" data-edit>Editar</button>
            <button type="button" class="camp-btn camp-btn--ghost" data-versions>Historial</button>
            <button type="button" class="camp-btn camp-btn--ghost adm-danger" data-del>Borrar de la biblioteca global</button>`
            : '<button type="button" class="camp-btn" data-promote>Pasar a la biblioteca global</button>'}
        </div>
        <p class="res__err" data-err role="alert"></p>`);
      const err = $('[data-err]', d);
      d.addEventListener('click', async (e) => {
        const b = e.target.closest('button');
        if (e.target.closest('[data-edit]')) { d.close(); openEditor(full); }
        if (e.target.closest('[data-versions]')) {
          versionsDialog(full.data.name, () => api.adminCreatureVersions(full.ref), (v) => api.adminRestoreCreatureVersion(full.ref, v), async () => { d.close(); await load(); openSheet(full.ref); });
        }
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
    async function openEditor(full) {
      let sources = [];
      try { sources = (await api.adminSources()).sources.filter((x) => x.status !== 'REJECTED'); } catch (e) { return toast(errText(e), 'error'); }
      const current = full?.sourceId || (full?.label?.key === 'SRD_5_1' ? 'builtin:srd-5.1' : 'builtin:cripta-original');
      const d = dialog(full ? `Editar ${full.data.name}` : 'Nueva criatura global', `
        <form class="cre-form" novalidate>
          <fieldset class="cre-sec"><legend>Procedencia</legend>
            <label>Fuente<select name="sourceId">${sources.map((x) => `<option value="${esc(x.id)}" ${x.id === current ? 'selected' : ''}>${esc(x.name)} · ${esc(x.kindLabel)}${x.status === 'PENDING' ? ' (fuente pendiente)' : ''}</option>`).join('')}</select></label>
            <p class="camp-hint">Si sale de una fuente externa o del SRD 5.2.1, queda «Pendiente de revisión» y no se ve en las campañas hasta que la apruebes en Revisión. Las fuentes se cargan en «Fuentes y licencias».</p>
            ${full ? '<label>Motivo del cambio <span class="camp-hint">(opcional, queda en el historial)</span><input name="note" maxlength="200"></label>' : ''}
          </fieldset>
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
        const sourceId = f.elements.sourceId.value;
        const note = f.elements.note?.value || '';
        btn.disabled = true;
        try {
          let review = null;
          if (full) await api.adminUpdateCreature(full.ref, { data, note, ...(sourceId !== current ? { sourceId } : {}) });
          else review = (await api.adminCreateCreature({ data, sourceId })).review;
          toast(full ? 'Criatura actualizada.' : review === 'PENDING' ? 'Creada: queda pendiente de revisión.' : 'Criatura creada en la biblioteca global.');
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

  // ─────────────── Validación e historial (compartidos) ───────────────

  function validationHtml(v) {
    if (!v) return '';
    const list = (arr, cls) => (arr.length ? `<ul class="adm-val adm-val--${cls}">${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
    return `<div class="adm-validation">${v.ok ? '<p class="adm-val-ok">Pasa la validación: se puede publicar.</p>' : '<p class="adm-val-bad">No se puede publicar todavía:</p>'}${list(v.errors, 'err')}${v.warnings.length ? `<p class="camp-hint">Para revisar:</p>${list(v.warnings, 'warn')}` : ''}</div>`;
  }

  async function versionsDialog(name, loadFn, restoreFn, after) {
    const d = dialog(`Historial · ${name}`, '<ul class="camp-list" data-v><li class="camp-empty">Cargando…</li></ul>', false);
    async function draw() {
      try {
        const r = await loadFn();
        $('[data-v]', d).innerHTML = r.versions.map((v) => `
          <li class="camp-row"><span>
            <strong>Versión ${v.version}${v.version === r.current ? ' <span class="camp-hint">(actual)</span>' : ''}</strong>
            <span class="camp-row__meta">${fmt(v.at)} · ${esc(v.by)} · ${esc(v.name)} · VD ${esc(v.cr ?? '—')} · CA ${esc(v.ac ?? '—')} · PG ${esc(v.hp ?? '—')}</span>
            ${v.note ? `<span class="camp-row__meta">${esc(v.note)}</span>` : ''}
          </span>${v.version === r.current ? '' : `<span class="camp-row__actions"><button class="camp-btn camp-btn--ghost" type="button" data-restore="${v.version}">Volver a esta</button></span>`}</li>`).join('')
          || '<li class="camp-empty">Todavía no hay cambios guardados.</li>';
      } catch (e) { $('[data-v]', d).innerHTML = `<li class="camp-empty camp-empty--error">${esc(errText(e))}</li>`; }
    }
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-restore]');
      if (!b) return;
      const ok = await confirm({ title: `Volver a la versión ${b.dataset.restore}`, body: 'Se guarda como una versión nueva: no se pierde nada del historial.', confirmLabel: 'Restaurar' });
      if (!ok.ok) return;
      b.disabled = true;
      try { await restoreFn(b.dataset.restore); toast('Versión restaurada.'); d.close(); after?.(); } catch (ex) { toast(errText(ex), 'error'); b.disabled = false; }
    });
    draw();
  }

  // ─────────────── Revisión ───────────────

  function renderReview(pane) {
    pane.innerHTML = `
      <h2 class="camp-h2">Revisión de contenido</h2>
      <p class="camp-note">Las criaturas globales que salen de fuentes externas o del SRD 5.2.1 esperan acá. Solo se pueden aprobar si pasan la validación (fuente aprobada, licencia y atribución). Hasta entonces no aparecen en las campañas.</p>
      <form class="camp-inline adm-filters" aria-label="Estado">
        <label>Estado<select name="status"><option value="PENDING">Pendientes</option><option value="REJECTED">Rechazadas</option></select></label>
      </form>
      <ul class="camp-list" data-queue aria-live="polite"><li class="camp-empty">Cargando…</li></ul>`;
    const form = $('form', pane);
    async function load() {
      try {
        const rows = await api.adminReview(form.elements.status.value);
        $('[data-queue]', pane).innerHTML = rows.map((c) => `
          <li class="camp-row adm-log" data-ref="${esc(c.ref)}" data-name="${esc(c.name)}">
            <span>
              <strong>${esc(c.name)}</strong> <span class="camp-hint">VD ${esc(c.cr)}</span>
              <span class="camp-row__meta">Fuente: ${esc(c.sourceName || '—')} · ${esc(c.author || '—')}, ${fmt(c.updatedAt)}</span>
              ${c.reviewNote ? `<span class="camp-row__meta">Nota: ${esc(c.reviewNote)}</span>` : ''}
              ${validationHtml(c.validation)}
            </span>
            <span class="camp-row__actions">
              <button class="camp-btn camp-btn--ghost" type="button" data-see>Ver ficha</button>
              <button class="camp-btn" type="button" data-approve ${c.validation.ok ? '' : 'disabled title="Corregí lo que marca la validación"'}>Aprobar</button>
              ${c.review === 'REJECTED' ? '' : '<button class="camp-btn camp-btn--ghost adm-danger" type="button" data-reject>Rechazar</button>'}
            </span>
          </li>`).join('') || `<li class="camp-empty">${form.elements.status.value === 'PENDING' ? 'No hay nada pendiente de revisión.' : 'No hay criaturas rechazadas.'}</li>`;
      } catch (e) { $('[data-queue]', pane).innerHTML = `<li class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</li>`; }
    }
    pane.addEventListener('click', async (e) => {
      const row = e.target.closest('[data-ref]');
      if (!row) return;
      if (e.target.closest('[data-see]')) {
        try { const full = await api.adminCreature(row.dataset.ref); dialog(full.data.name, `<div class="adm-review">${labelTag(full.label)} ${statusTag(full.review)}${validationHtml(full.validation)}</div>${CS().html(full)}`); }
        catch (ex) { toast(errText(ex), 'error'); }
      }
      if (e.target.closest('[data-approve]')) {
        const ok = await confirm({ title: `Aprobar «${row.dataset.name}»`, body: 'Va a aparecer en la biblioteca de todas las campañas.', confirmLabel: 'Aprobar' });
        if (!ok.ok) return;
        try { await api.adminReviewCreature(row.dataset.ref, 'APPROVED', ''); toast('Criatura aprobada.'); load(); } catch (ex) { toast(errText(ex), 'error'); }
      }
      if (e.target.closest('[data-reject]')) {
        const ok = await confirm({ title: `Rechazar «${row.dataset.name}»`, body: 'No se va a ver en las campañas. Escribí por qué:', confirmLabel: 'Rechazar', danger: true, reason: true, reasonLabel: 'Motivo (queda en la auditoría)' });
        if (!ok.ok) return;
        try { await api.adminReviewCreature(row.dataset.ref, 'REJECTED', ok.reason || ''); toast('Criatura rechazada.'); load(); } catch (ex) { toast(errText(ex), 'error'); }
      }
    });
    form.addEventListener('change', load);
    load();
  }

  // ─────────────── Libros ───────────────

  // Libros de contenido: qué trae cada uno, retirarlo, mover una opción a otro libro y cargar dotes propias.
  async function renderContentBooks(box) {
    const fam = window.CriptaRaceFamilies;
    const isSub = (x) => !!fam && fam.familyOf(x.label) !== x.label;
    const send = (url, method, body) => apiClient.request(url, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
    let books = [];
    const options = (current) => books.map((b) => `<option value="${esc(b.id)}" ${b.id === current ? 'selected' : ''}>${esc(b.name)}</option>`).join('');
    const draw = (data) => {
      books = data;
      const open = new Set([...box.querySelectorAll('details[open]')].map((d) => d.dataset.id));
      const attr = (id) => `data-id="${esc(id)}" ${open.has(id) ? 'open' : ''}`;
      const list = (book, label, kind, items) => (items && items.length
        ? `<details ${attr(`${book}:${label}`)}><summary>${label} (${items.length})</summary><ul class="book-items">${items.map((x) => `<li><span>${esc(x.label)}</span>
            <button type="button" class="camp-btn" data-move="${kind}" data-key="${esc(x.key)}" data-book="${esc(book)}">Mover</button>
            ${x.key.startsWith('custom:') ? `<button type="button" class="camp-btn" data-del-feat="${esc(x.key)}" data-name="${esc(x.label)}">Borrar</button>` : ''}</li>`).join('')}</ul></details>` : '');
      box.innerHTML = `
        <details ${attr('new-feat')}><summary>Agregar una dote propia</summary>
          <form class="book-form" data-feat-form>
            <label>Nombre<input name="name" required minlength="3" maxlength="80"></label>
            <label>Libro<select name="bookId">${options('homebrew')}</select></label>
            <label>Requisito (opcional)<input name="prereq" maxlength="120"></label>
            <label>Qué hace<textarea name="summary" rows="4" maxlength="2000"></textarea></label>
            <p><button type="submit" class="camp-btn">Guardar dote</button></p>
          </form>
        </details>` + books.map((b) => {
        const c = b.contents || {};
        const races = c.races || [];
        return `<article class="adm-review">
          <h3>${esc(b.name)} ${b.enabled ? '' : '<span class="adm-label adm-label--PENDING">Retirado</span>'}</h3>
          ${b.note ? `<p class="camp-hint">${esc(b.note)}</p>` : ''}
          ${list(b.id, 'Razas', 'race', races.filter((x) => !isSub(x)))}${list(b.id, 'Subrazas', 'race', races.filter(isSub))}
          ${list(b.id, 'Clases', 'class', c.classes)}${list(b.id, 'Subclases', 'subclass', c.subclasses)}${list(b.id, 'Dotes', 'feat', c.feats)}
          ${list(b.id, 'Conjuros', 'spell', c.spells)}${list(b.id, 'Enemigos', 'creature', c.creatures)}${list(b.id, 'Trasfondos', 'background', c.backgrounds)}
          <p><button type="button" class="camp-btn" data-content-book="${esc(b.id)}" data-name="${esc(b.name)}" data-enable="${b.enabled ? 'false' : 'true'}">${b.enabled ? 'Retirar' : 'Restaurar'}</button></p>
        </article>`;
      }).join('');
    };
    const run = async (fn, message) => {
      try { draw(await fn()); if (message) window.CriptaUI.toast(message); } catch (err) { window.CriptaUI.toast(err.message, 'error'); }
    };
    // onsubmit / onclick (y no addEventListener) para no duplicar manejadores al volver a la pestaña
    box.onsubmit = (e) => {
      const form = e.target.closest('[data-feat-form]');
      if (!form) return;
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form));
      form.reset();
      run(() => send('/admin/feats', 'POST', body), 'Dote guardada');
    };
    box.onclick = async (e) => {
      const move = e.target.closest('[data-move]');
      if (move) {
        // El botón se cambia por un selector: elegir el libro ya guarda
        const select = document.createElement('select');
        select.innerHTML = options(move.dataset.book);
        select.setAttribute('aria-label', 'Mover a otro libro');
        select.onchange = () => run(() => send('/admin/content-item', 'PUT', { kind: move.dataset.move, key: move.dataset.key, bookId: select.value }), 'Movido');
        move.replaceWith(select);
        select.focus();
        return;
      }
      const del = e.target.closest('[data-del-feat]');
      if (del) {
        const ok = await window.CriptaUI.confirm({ title: `Borrar «${del.dataset.name}»`, body: 'Los personajes que ya la eligieron la conservan.', confirmLabel: 'Borrar', danger: true });
        if (ok.ok) run(() => send(`/admin/feats/${encodeURIComponent(del.dataset.delFeat)}`, 'DELETE'), 'Dote borrada');
        return;
      }
      const btn = e.target.closest('[data-content-book]');
      if (!btn) return;
      const enable = btn.dataset.enable === 'true';
      const ok = await window.CriptaUI.confirm({
        title: `${enable ? 'Restaurar' : 'Retirar'} «${btn.dataset.name}»`, danger: !enable, confirmLabel: enable ? 'Restaurar' : 'Retirar',
        body: enable ? '' : 'Lo que trae deja de poder elegirse. Los personajes que ya lo tienen se conservan.'
      });
      if (ok.ok) run(() => send(`/admin/books/${encodeURIComponent(btn.dataset.contentBook)}`, 'PUT', { enabled: enable }));
    };
    try { draw(await apiClient.request('/admin/content-books')); } catch (err) { box.innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(err.message)}</p>`; }
  }

  async function renderBooks(pane) {
    pane.innerHTML = '<section class="camp-section"><h2 class="camp-h2">Libros de contenido</h2><p class="camp-note">Razas, subrazas, clases, subclases, dotes, conjuros, enemigos y trasfondos, ordenados por libro. Retirar un libro oculta lo que trae; se puede restaurar cuando quieras.</p><div data-content-books><p class="camp-empty" role="status">Cargando…</p></div></section><div data-dm-books></div>';
    renderContentBooks(pane.querySelector('[data-content-books]'));
    pane = pane.querySelector('[data-dm-books]');
    pane.innerHTML = '<section class="camp-section"><h2 class="camp-h2">Libros</h2><p class="camp-note">Los libros que arman los DM. Retirar uno lo oculta de todas las campañas y corta su enlace; no se borra y se puede restaurar.</p><div data-list><p class="camp-empty" role="status">Cargando…</p></div></section>';
    const list = pane.querySelector('[data-list]');
    const load = async () => {
      const books = await apiClient.adminBooks();
      list.innerHTML = books.map((b) => `
        <article class="adm-review">
          <h3>${esc(b.title)} ${b.status === 'WITHDRAWN' ? '<span class="adm-label adm-label--PENDING">Retirado</span>' : ''}</h3>
          <p class="camp-hint">De ${esc(b.author)} · ${b.sections} capítulos · ${b.creatures} criaturas · en ${b.campaigns} campañas${b.shared ? ' · con enlace activo' : ''}</p>
          ${b.statusNote ? `<p class="camp-hint">Nota: ${esc(b.statusNote)}</p>` : ''}
          <p><a class="camp-link" href="libros.html?libro=${encodeURIComponent(b.id)}">Ver contenido</a>
          <button type="button" class="camp-btn" data-id="${esc(b.id)}" data-title="${esc(b.title)}" data-to="${b.status === 'ACTIVE' ? 'WITHDRAWN' : 'ACTIVE'}">${b.status === 'ACTIVE' ? 'Retirar' : 'Restaurar'}</button></p>
        </article>`).join('') || '<p class="camp-empty">Todavía no hay libros.</p>';
    };
    list.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-to]');
      if (!b) return;
      const out = b.dataset.to === 'WITHDRAWN';
      const ok = await window.CriptaUI.confirm({ title: `${out ? 'Retirar' : 'Restaurar'} «${b.dataset.title}»`, confirmLabel: out ? 'Retirar' : 'Restaurar', danger: out, reason: out, reasonLabel: 'Motivo (queda en la auditoría)' });
      if (!ok.ok) return;
      try { await apiClient.adminBookStatus(b.dataset.id, b.dataset.to, ok.reason); await load(); } catch (err) { window.CriptaUI.toast(err.message, 'error'); }
    });
    try { await load(); } catch (e) { list.innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(e.message)}</p>`; }
  }

  // ─────────────── Fuentes y licencias ───────────────

  function renderSources(pane) {
    pane.innerHTML = `
      <div class="crl__head">
        <h2 class="camp-h2">Fuentes y licencias</h2>
        <button class="btn-primary" type="button" data-new-source>Registrar fuente</button>
      </div>
      <p class="camp-note">De dónde sale cada contenido, con qué licencia y qué atribución exige. Una fuente nueva queda pendiente hasta que la apruebes; sin fuente aprobada, sus criaturas no se pueden publicar. No registres un libro entero como liberado solo porque incluye algunas criaturas del SRD. El registro público está en <a href="licencias.html">Fuentes y licencias</a>.</p>
      <ul class="camp-list" data-sources aria-live="polite"><li class="camp-empty">Cargando…</li></ul>`;
    let kinds = {};
    async function load() {
      try {
        const r = await api.adminSources();
        kinds = r.kinds;
        $('[data-sources]', pane).innerHTML = r.sources.map((x) => `
          <li class="camp-row adm-log" data-src="${esc(x.id)}" data-name="${esc(x.name)}">
            <span>
              <strong>${esc(x.name)}</strong> <span>${labelTag({ key: x.kind, text: x.kindLabel })} ${statusTag(x.status)}${x.builtin ? ' <span class="camp-hint">incluida</span>' : ''}</span>
              <span class="camp-row__meta">Licencia: ${esc(x.license)}${x.author ? ` · Autor: ${esc(x.author)}` : ''}${x.version ? ` · Versión ${esc(x.version)}` : ''} · ${x.creatures} criaturas</span>
              ${x.url ? `<span class="camp-row__meta"><a class="camp-link" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.url)}</a></span>` : ''}
              ${x.attribution ? `<details class="adm-details"><summary>Atribución</summary><p class="camp-row__meta">${esc(x.attribution)}</p></details>` : ''}
              ${x.notes ? `<span class="camp-row__meta">${esc(x.notes)}</span>` : ''}
            </span>
            ${x.builtin ? '' : `<span class="camp-row__actions">
              <button class="camp-btn camp-btn--ghost" type="button" data-edit-source>Editar</button>
              ${x.status === 'APPROVED' ? '' : '<button class="camp-btn" type="button" data-status="APPROVED">Aprobar</button>'}
              ${x.status === 'REJECTED' ? '' : '<button class="camp-btn camp-btn--ghost adm-danger" type="button" data-status="REJECTED">Rechazar</button>'}
            </span>`}
          </li>`).join('');
        pane._sources = r.sources;
      } catch (e) { $('[data-sources]', pane).innerHTML = `<li class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</li>`; }
    }
    function sourceForm(x) {
      const d = dialog(x ? `Editar ${x.name}` : 'Registrar fuente', `
        <form class="camp-form adm-form" novalidate>
          <label>Nombre<input name="name" required maxlength="120" value="${esc(x?.name || '')}"></label>
          <label>Tipo<select name="kind">${Object.entries(kinds).map(([k, l]) => `<option value="${k}" ${k === (x?.kind || 'EXTERNAL_AUTHORIZED') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
          <label>Autor o editorial<input name="author" maxlength="120" value="${esc(x?.author || '')}"></label>
          <label>Licencia o permiso de uso<input name="license" required maxlength="120" placeholder="CC BY 4.0, permiso escrito del autor…" value="${esc(x?.license || '')}"></label>
          <label>Atribución requerida <span class="camp-hint">(obligatoria si la licencia es CC BY)</span><textarea name="attribution" rows="4" maxlength="2000">${esc(x?.attribution || '')}</textarea></label>
          <label>Enlace <span class="camp-hint">(https://, para comprobar el permiso)</span><input name="url" type="url" maxlength="500" value="${esc(x?.url || '')}"></label>
          <label>Versión<input name="version" maxlength="40" value="${esc(x?.version || '')}"></label>
          <label>Notas<textarea name="notes" rows="2" maxlength="2000">${esc(x?.notes || '')}</textarea></label>
          ${x?.status === 'APPROVED' ? '<p class="camp-hint">Si cambiás el tipo, la licencia, la atribución o el enlace, la fuente vuelve a quedar pendiente.</p>' : ''}
          <p class="res__err" data-err role="alert"></p>
          <div class="crl__actions"><button type="button" class="camp-btn camp-btn--ghost" data-close>Cancelar</button><button class="btn-primary" type="submit">Guardar</button></div>
        </form>`, false);
      $('form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target));
        e.submitter.disabled = true;
        try {
          if (x) await api.adminUpdateSource(x.id, body); else await api.adminCreateSource(body);
          toast(x ? 'Fuente actualizada.' : 'Fuente registrada: queda pendiente de aprobación.');
          d.close(); load();
        } catch (ex) { $('[data-err]', d).textContent = errText(ex); e.submitter.disabled = false; }
      });
    }
    pane.addEventListener('click', async (e) => {
      if (e.target.closest('[data-new-source]')) return sourceForm(null);
      const row = e.target.closest('[data-src]');
      if (!row) return;
      if (e.target.closest('[data-edit-source]')) return sourceForm(pane._sources.find((x) => x.id === row.dataset.src));
      const st = e.target.closest('[data-status]')?.dataset.status;
      if (st) {
        const ok = await confirm({
          title: `${st === 'APPROVED' ? 'Aprobar' : 'Rechazar'} «${row.dataset.name}»`,
          body: st === 'APPROVED' ? 'Confirmá que revisaste la licencia y que permite usar este contenido en Cripta20.' : 'Sus criaturas globales aprobadas vuelven a quedar pendientes y dejan de verse en las campañas.',
          confirmLabel: st === 'APPROVED' ? 'Aprobar' : 'Rechazar', danger: st === 'REJECTED', reason: true, reasonLabel: 'Motivo (queda en la auditoría)'
        });
        if (!ok.ok) return;
        try { await api.adminSourceStatus(row.dataset.src, st, ok.reason || ''); toast(st === 'APPROVED' ? 'Fuente aprobada.' : 'Fuente rechazada.'); load(); } catch (ex) { toast(errText(ex), 'error'); }
      }
    });
    load();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
