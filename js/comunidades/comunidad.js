// pages/comunidad.html?c=slug: expediciones, personajes y administración de una comunidad.
// Lo que cada rol puede hacer lo decide la API; acá solo se muestra u oculta.
(function () {
  const $ = (id) => document.getElementById(id);
  const { esc, toast, statusBadge, expStatusBadge, signupBadge, fmtDateTime } = window.CriptaUI;
  const slug = new URLSearchParams(location.search).get('c') || '';
  const path = `/communities/${encodeURIComponent(slug)}`;
  const ROLE = { OWNER: 'Dueño', ADMIN: 'Admin', DM_AVANZADO: 'DM avanzado', DM: 'DM', PLAYER: 'Jugador' };
  const RANK = { PLAYER: 0, DM: 1, DM_AVANZADO: 2, ADMIN: 3, OWNER: 4 };
  let com, mine = [], expeditions = [];

  const enc = encodeURIComponent;
  const is = (min) => RANK[com.myRole] >= RANK[min];
  const api = (url, method = 'GET', body) => apiClient.request(url, { method, headers: { 'X-Community': slug }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const panel = (id, title, html) => `<section class="g-panel" aria-labelledby="${id}"><h2 class="craft-h" id="${id}">${title}</h2>${html}</section>`;
  const list = (items, empty) => `<ul class="g-list">${items.length ? items.join('') : `<li><span>${empty}</span></li>`}</ul>`;
  const sheet = (c) => `<a href="ficha.html?pj=${enc(c.shortId)}">${esc(c.name)}</a>`;
  const btn = (action, label, data = {}, kind = 'btn-secondary') =>
    `<button type="button" class="${kind}" data-do="${action}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${label}</button>`;

  // ─────────────── Expediciones ───────────────

  function expeditionItem(e) {
    const open = e.status === 'ABIERTA';
    const free = mine.filter((c) => c.status === 'APROBADO' && c.level >= e.minLevel && c.level <= e.maxLevel);
    const signed = e.mySignup && !['RETIRADO', 'RECHAZADO'].includes(e.mySignup.status);
    let join = '';
    if (signed) join = `${signupBadge(e.mySignup.status)} ${['ABIERTA', 'CERRADA'].includes(e.status) ? btn('withdraw', 'Retirarme', { id: e.id }) : ''}`;
    else if (open && !e.canManage && free.length) {
      join = `<select aria-label="Personaje para ${esc(e.title)}">${free.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>${btn('signup', 'Anotarme', { id: e.id }, 'btn-primary')}`;
    }
    const manage = !e.canManage ? '' : [
      open ? btn('exp', 'Cerrar inscripción', { id: e.id, action: 'close' }) : '',
      e.status === 'CERRADA' ? btn('exp', 'Reabrir', { id: e.id, action: 'reopen' }) : '',
      ['ABIERTA', 'CERRADA', 'EN_CURSO'].includes(e.status) ? btn('finish', 'Finalizar y dar XP', { id: e.id }, 'btn-primary') : '',
      ['ABIERTA', 'CERRADA'].includes(e.status) ? btn('cancel', 'Cancelar', { id: e.id }) : ''
    ].join('');
    const people = e.signups.filter((s) => !['RETIRADO', 'RECHAZADO'].includes(s.status)).map((s) => `<li>
        <span>${sheet(s.character)} <small>${esc(s.user.username)}</small></span> ${signupBadge(s.status)}
        ${e.canManage && ['PENDIENTE', 'ESPERA'].includes(s.status) ? btn('review', 'Aceptar', { id: e.id, signup: s.id, action: 'accept' }) + btn('review', 'Rechazar', { id: e.id, signup: s.id, action: 'reject' }) : ''}
      </li>`);
    return `<li><span><strong>${esc(e.title)}</strong> ${expStatusBadge(e.status)}<br>
        <small>${esc(fmtDateTime(e.startsAt))} · nivel ${e.minLevel}–${e.maxLevel} · ${e.confirmedCount}/${e.slots} lugares · DM ${esc(e.dm?.username || '')}</small><br>
        <small>${esc(e.description)}</small></span>
      <span class="com-actions">${join}${manage}</span>
      ${people.length ? `<ul class="g-list small" style="flex-basis:100%">${people.join('')}</ul>` : ''}
      <div id="finish-${esc(e.id)}" style="flex-basis:100%"></div></li>`;
  }

  const newExpedition = () => `<h3 class="g-sub">Nueva expedición</h3>
    <form class="g-form" data-form="expedition">
      <label>Título<input name="title" maxlength="100" required></label>
      <label>Fecha y hora<input name="startsAt" type="datetime-local" required></label>
      <label>Duración (minutos)<input name="durationMin" type="number" min="30" max="720" value="180" required></label>
      <label>Lugares<input name="slots" type="number" min="1" max="12" value="5" required></label>
      <label>Nivel mínimo<input name="minLevel" type="number" min="1" max="20" value="1" required></label>
      <label>Nivel máximo<input name="maxLevel" type="number" min="1" max="20" value="4" required></label>
      <label class="wide">Descripción<textarea name="description" maxlength="4000" required></textarea></label>
      <div class="craft-actions wide"><button type="submit" class="btn-primary">Publicar expedición</button></div>
    </form>`;

  function finishForm(id) {
    const e = expeditions.find((x) => x.id === id);
    const present = e.signups.filter((s) => s.status === 'CONFIRMADO');
    $(`finish-${id}`).innerHTML = `<form data-form="finish" data-id="${esc(id)}">
      <ul class="g-list small">${present.map((s) => `<li data-signup="${esc(s.id)}"><span>${esc(s.character.name)}</span>
        <label><input type="checkbox" checked> Asistió</label> <label>XP <input type="number" min="0" max="50000" value="0"></label></li>`).join('') || '<li><span>No hay confirmados.</span></li>'}</ul>
      <div class="g-form"><label class="wide">Resumen de la sesión<textarea name="summary" maxlength="4000" required></textarea></label>
      <div class="craft-actions wide"><button type="submit" class="btn-primary">Finalizar expedición</button></div></div></form>`;
  }

  // ─────────────── Personajes ───────────────

  const myCharacters = () => panel('pjTitle', 'Mis personajes', list(mine.map((c) => `<li><span>${sheet(c)} <small>nivel ${c.level} · ${c.xp} XP</small></span> ${statusBadge(c.status)}
      ${['BORRADOR', 'SIN_APROBAR'].includes(c.status) ? btn('submit', 'Enviar a revisión', { ref: c.shortId }, 'btn-primary') : ''}</li>`), 'Todavía no tenés personajes en esta comunidad.')
    + `<div class="craft-actions"><a class="btn-primary" href="creacion-personaje.html?comunidad=${enc(slug)}">Crear personaje</a></div>`);

  const reviewQueue = (pending) => panel('revTitle', 'Personajes por revisar', list(pending.map((c) => `<li><span>${sheet(c)} <small>${esc(c.owner.username)} · ${esc(c.race || '')} ${esc(c.class || '')}</small></span>
      ${btn('approve', 'Aprobar', { ref: c.shortId }, 'btn-primary')}${btn('reject', 'Devolver', { ref: c.shortId })}</li>`), 'No hay nada pendiente.'));

  const roster = (approved) => panel('rosTitle', 'Personajes aprobados', list(approved.map((c) => `<li><span>${sheet(c)} <small>${esc(c.owner?.username || '')} · nivel ${c.level}</small></span></li>`), 'Todavía no hay personajes aprobados.')
    + (is('DM') && approved.length ? `<h3 class="g-sub">Dar XP</h3><form class="g-inline" data-form="xp">
        <select name="ref" aria-label="Personaje">${approved.map((c) => `<option value="${esc(c.shortId)}">${esc(c.name)}</option>`).join('')}</select>
        <input name="amount" type="number" min="1" placeholder="XP" required aria-label="XP">
        <input name="reason" maxlength="200" placeholder="Motivo" required><button type="submit" class="btn-secondary">Dar XP</button></form>${giveItem(approved)}` : ''));

  // Armas, armaduras y escudo del SRD (la misma lista que valida la API)
  const giveItem = (approved) => {
    const C = window.CriptaCatalog;
    const group = (label, items) => `<optgroup label="${label}">${items.map((x) => `<option value="srd-${esc(x.id)}">${esc(x.name)}</option>`).join('')}</optgroup>`;
    return `<h3 class="g-sub">Dar un objeto</h3><form class="g-inline" data-form="item">
      <select name="ref" aria-label="Personaje">${approved.map((c) => `<option value="${esc(c.shortId)}">${esc(c.name)}</option>`).join('')}</select>
      <select name="slug" aria-label="Objeto">${group('Armas', C.WEAPONS)}${group('Armaduras', [...C.ARMORS, C.SHIELD])}</select>
      <input name="quantity" type="number" min="1" max="100" value="1" required aria-label="Cantidad">
      <input name="reason" maxlength="200" placeholder="Motivo" required><button type="submit" class="btn-secondary">Dar objeto</button></form>`;
  };

  // ─────────────── Campañas ───────────────

  const campaigns = (all) => panel('camTitle', 'Campañas', list(all.map((c) => `<li><span><a href="campanas.html?c=${enc(c.shortId)}">${esc(c.name)}</a> <small>DM ${esc(c.dm)} · ${c.players} jugadores</small></span></li>`), 'No participás en ninguna campaña de esta comunidad.')
    + (is('DM') ? `<h3 class="g-sub">Nueva campaña</h3><form class="g-inline" data-form="campaign">
        <input name="name" minlength="3" maxlength="80" placeholder="Nombre" required aria-label="Nombre de la campaña">
        <button type="submit" class="btn-secondary">Crear campaña</button></form>` : ''));

  // ─────────────── Administración ───────────────

  function members(all) {
    return panel('memTitle', 'Miembros', list(all.map((m) => {
      const locked = m.role === 'OWNER' || (m.role === 'ADMIN' && !is('OWNER'));
      const roles = ['PLAYER', 'DM', 'DM_AVANZADO', ...(is('OWNER') ? ['ADMIN'] : [])];
      const controls = !is('ADMIN') || locked ? `<small>${esc(ROLE[m.role])}</small>`
        : `<select data-role data-user="${esc(m.id)}" aria-label="Rol de ${esc(m.username)}">${roles.map((r) => `<option value="${r}" ${r === m.role ? 'selected' : ''}>${ROLE[r]}</option>`).join('')}</select>
           ${btn('member', m.status === 'EXPULSADO' ? 'Readmitir' : 'Expulsar', { user: m.id, status: m.status === 'EXPULSADO' ? 'ACTIVO' : 'EXPULSADO' })}`;
      return `<li><span>${esc(m.username)}${m.status === 'EXPULSADO' ? ' <small>(expulsado)</small>' : ''}</span><span class="com-actions">${controls}</span></li>`;
    }), 'Sin miembros.'));
  }

  const admin = () => panel('admTitle', 'Administración', `
    <h3 class="g-sub">Invitar</h3>
    <p class="craft-hint">El enlace dura 7 días.</p>
    <div class="craft-actions">${btn('invite', 'Crear enlace de invitación')}</div><p id="inviteOut" class="craft-hint"></p>
    <h3 class="g-sub">Discord</h3>
    <p class="craft-hint">Invitá el bot a tu servidor y escribí <code>/vincular_comunidad</code> con el código. Vale 15 minutos.</p>
    <div class="craft-actions">${btn('discord', 'Generar código')}</div><p id="discordOut" class="craft-hint"></p>
    <h3 class="g-sub">Ajustes</h3>
    <form class="g-form" data-form="settings">
      <label>Nombre<input name="name" maxlength="60" minlength="3" required value="${esc(com.name)}"></label>
      <label>Color<input name="color" type="color" value="${esc(com.color || '#7b5ce8')}"></label>
      <label>Logo (cuadrado, se achica solo)<input type="file" data-logo accept="image/png,image/jpeg,image/webp"></label>
      <label>Quién puede entrar<select name="visibility">
        <option value="PRIVADA" ${com.visibility === 'PRIVADA' ? 'selected' : ''}>Solo con invitación</option>
        <option value="PUBLICA" ${com.visibility === 'PUBLICA' ? 'selected' : ''}>Cualquiera con el enlace</option></select></label>
      <label class="wide">Descripción<textarea name="description" maxlength="500">${esc(com.description || '')}</textarea></label>
      <div class="craft-actions wide"><button type="submit" class="btn-secondary">Guardar cambios</button></div>
    </form>
    ${com.logo ? `<div class="craft-actions">${btn('nologo', 'Quitar logo')}</div>` : ''}
    ${is('OWNER') ? `<div class="craft-actions">${btn('delete', 'Borrar comunidad', {}, 'btn-danger')}</div>` : ''}`);

  // ─────────────── Carga y acciones ───────────────

  function fail(msg) { $('msg').hidden = false; $('msg').textContent = msg; $('root').innerHTML = ''; }

  async function load() {
    if (!apiClient.isLoggedIn()) return fail('Iniciá sesión para ver esta comunidad.');
    try { com = await api(path); } catch (e) { return fail(e.message); }
    $('name').textContent = com.name;
    $('name').style.setProperty('--com', com.color || '#7b5ce8');
    $('desc').textContent = com.description || '';
    $('logo').hidden = !com.logo;
    $('logo').style.setProperty('--com', com.color || '#7b5ce8');
    $('logo').innerHTML = com.logo ? `<img src="${esc(com.logo)}" alt="">` : '';
    document.title = `${com.name} · Cripta20`;
    if (!com.myRole) {
      $('root').innerHTML = panel('joinTitle', 'Sumate', `<div class="craft-actions">${btn('join', 'Unirme a la comunidad', {}, 'btn-primary')}</div>`);
      return;
    }
    try {
      const [chars, exps, approved, all, camps, pending] = await Promise.all([
        apiClient.listCharacters(), api('/expeditions?scope=upcoming'), api('/characters/search'), api(`${path}/members`), api('/campaigns'),
        is('DM') ? api('/characters/review/pending') : null
      ]);
      mine = chars.filter((c) => c.community?.slug === slug);
      expeditions = exps;
      $('root').innerHTML = [
        panel('expTitle', 'Expediciones', list(exps.map(expeditionItem), 'No hay expediciones abiertas.') + (is('DM') ? newExpedition() : '')),
        myCharacters(),
        pending ? reviewQueue(pending) : '',
        roster(approved),
        campaigns(camps.campaigns.filter((c) => c.community?.slug === slug)),
        members(all),
        is('ADMIN') ? admin() : ''
      ].join('');
    } catch (e) { fail(e.message); }
  }

  // Ejecuta una acción y vuelve a pintar; los errores de la API se muestran tal cual
  async function run(fn, done) {
    try {
      await fn();
      if (done) toast(done);
      await load();
    } catch (e) { toast(e.message, 'error'); }
  }

  const ask = (title, extra = {}) => CriptaUI.confirm({ title, ...extra });

  // El logo se recorta al centro y se achica a 128 px antes de subirlo
  async function uploadLogo(file) {
    try {
      const img = await createImageBitmap(file);
      const side = Math.min(img.width, img.height);
      const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
      canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128);
      await run(() => api(path, 'PATCH', { logo: canvas.toDataURL('image/webp', 0.85) }), 'Logo actualizado');
    } catch { toast('No se pudo leer esa imagen', 'error'); }
  }

  const ACTIONS = {
    nologo: () => run(() => api(path, 'PATCH', { logo: null }), 'Logo quitado'),
    join: () => run(() => api(`${path}/join`, 'POST', {}), 'Ya sos parte de la comunidad'),
    signup: (d, el) => run(() => api(`/expeditions/${enc(d.id)}/signup`, 'POST', { characterId: el.parentElement.querySelector('select').value }), 'Anotado'),
    withdraw: (d) => run(() => api(`/expeditions/${enc(d.id)}/withdraw`, 'POST', {})),
    exp: (d) => run(() => api(`/expeditions/${enc(d.id)}/${d.action}`, 'POST', {})),
    cancel: async (d) => {
      const r = await ask('Cancelar expedición', { danger: true, reason: true });
      if (r.ok) run(() => api(`/expeditions/${enc(d.id)}/cancel`, 'POST', { reason: r.reason }));
    },
    finish: (d) => finishForm(d.id),
    review: async (d) => {
      const r = d.action === 'reject' ? await ask('Rechazar inscripción', { danger: true, reason: true }) : { ok: true };
      if (r.ok) run(() => api(`/expeditions/${enc(d.id)}/signups/${enc(d.signup)}/${d.action}`, 'POST', r.reason ? { reason: r.reason } : {}));
    },
    submit: (d) => run(() => api(`/characters/${enc(d.ref)}/submit`, 'POST', {}), 'Enviado a revisión'),
    approve: (d) => run(() => api(`/characters/${enc(d.ref)}/approve`, 'POST', {}), 'Personaje aprobado'),
    reject: async (d) => {
      const r = await ask('Devolver personaje', { reason: true });
      if (r.ok) run(() => api(`/characters/${enc(d.ref)}/reject`, 'POST', { reason: r.reason }));
    },
    member: async (d) => {
      const r = d.status === 'EXPULSADO' ? await ask('Expulsar de la comunidad', { danger: true, confirmLabel: 'Expulsar' }) : { ok: true };
      if (r.ok) run(() => api(`${path}/members/${enc(d.user)}`, 'PATCH', { status: d.status }));
    },
    invite: async () => {
      try {
        const i = await api(`${path}/invites`, 'POST', {});
        const url = new URL(`comunidades.html?invitacion=${enc(i.code)}`, location.href).href;
        $('inviteOut').innerHTML = `<span class="com-code" style="font-size:1rem">${esc(url)}</span>`;
      } catch (e) { toast(e.message, 'error'); }
    },
    discord: async () => {
      try {
        const r = await api(`${path}/discord-code`, 'POST', {});
        $('discordOut').innerHTML = `<span class="com-code">${esc(r.code)}</span>`;
      } catch (e) { toast(e.message, 'error'); }
    },
    delete: async () => {
      const r = await ask('Borrar la comunidad', { body: `${com.name} deja de estar disponible para todos sus miembros.`, danger: true, confirmLabel: 'Borrar' });
      if (!r.ok) return;
      try { await api(path, 'DELETE'); location.href = 'comunidades.html'; } catch (e) { toast(e.message, 'error'); }
    }
  };

  const FORMS = {
    expedition: (f) => {
      const d = Object.fromEntries(new FormData(f));
      for (const k of ['durationMin', 'slots', 'minLevel', 'maxLevel']) d[k] = Number(d[k]);
      d.startsAt = new Date(d.startsAt).toISOString();
      return run(async () => {
        const e = await api('/expeditions', 'POST', d);
        await api(`/expeditions/${enc(e.id)}/publish`, 'POST', {});
      }, 'Expedición publicada');
    },
    finish: (f) => {
      const attendees = [...f.querySelectorAll('li[data-signup]')].map((li) => {
        const attended = li.querySelector('[type="checkbox"]').checked;
        return { signupId: li.dataset.signup, attended, xp: attended ? Number(li.querySelector('[type="number"]').value) || 0 : 0 };
      });
      return run(() => api(`/expeditions/${enc(f.dataset.id)}/finish`, 'POST', { summary: f.elements.summary.value, attendees }), 'Expedición finalizada');
    },
    xp: (f) => run(() => api(`/characters/${enc(f.elements.ref.value)}/xp`, 'POST', { amount: Number(f.elements.amount.value), reason: f.elements.reason.value }), 'XP entregada'),
    item: (f) => run(() => api(`/characters/${enc(f.elements.ref.value)}/inventory/grant`, 'POST', { slug: f.elements.slug.value, quantity: Number(f.elements.quantity.value), reason: f.elements.reason.value }), 'Objeto entregado'),
    campaign: (f) => run(() => api('/campaigns', 'POST', { name: f.elements.name.value }), 'Campaña creada'),
    settings: (f) => run(() => api(path, 'PATCH', Object.fromEntries(new FormData(f))), 'Cambios guardados')
  };

  $('root').addEventListener('click', (e) => {
    const el = e.target.closest('[data-do]');
    if (el) ACTIONS[el.dataset.do](el.dataset, el);
  });
  $('root').addEventListener('change', (e) => {
    if (e.target.matches('[data-logo]') && e.target.files[0]) return uploadLogo(e.target.files[0]);
    if (e.target.matches('[data-role]')) run(() => api(`${path}/members/${enc(e.target.dataset.user)}`, 'PATCH', { role: e.target.value }), 'Rol actualizado');
  });
  $('root').addEventListener('submit', (e) => {
    const f = e.target.closest('[data-form]');
    if (!f) return;
    e.preventDefault();
    FORMS[f.dataset.form](f);
  });

  load();
})();
