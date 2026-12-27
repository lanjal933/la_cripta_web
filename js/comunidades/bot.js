// pages/bot.html?c=slug: todo lo que la comunidad ajusta de su bot de Discord.
// Quién puede entrar y qué se guarda lo decide la API; acá solo se muestra.
(function () {
  const $ = (id) => document.getElementById(id);
  const { esc, toast, fmtDateTime } = window.CriptaUI;
  const slug = new URLSearchParams(location.search).get('c') || '';
  const path = `/communities/${encodeURIComponent(slug)}`;
  const api = (url, method = 'GET', body) => apiClient.request(url, { method, headers: { 'X-Community': slug }, ...(body ? { body: JSON.stringify(body) } : {}) });

  const COMMANDS = {
    ver_pj: ['/ver_pj', 'Ver las fichas de la comunidad'],
    dar_xp: ['/dar_xp', 'Los DMs dan experiencia'],
    expediciones: ['/expediciones', 'Lista de próximas expediciones'],
    unirme: ['/unirme', 'Entrar a la comunidad sin invitación'],
    importar_pj: ['/importar_pj', 'Crear el personaje desde el PDF de Nivel20'],
    bolsa: ['/bolsa', 'Ver monedas y objetos'],
    dar: ['/dar', 'Los DMs entregan monedas, objetos y llaves'],
    quitar: ['/quitar', 'Los DMs los quitan'],
    regalar: ['/regalar', 'Regalar entre jugadores'],
    boveda: ['/boveda', 'Guardar y retirar monedas'],
    cofre: ['/cofre', 'Abrir cofres'],
    expedicion_crear: ['/expedicion_crear', 'Los DMs crean expediciones desde Discord'],
    registrar_dm: ['/registrar_dm', 'Anotarse como DM'],
    perfil_dm: ['/perfil_dm', 'Ver el perfil de un DM'],
    puntuar_dm: ['/puntuar_dm', 'Puntuar a un DM']
  };
  const REMINDERS = { 0: 'No recordar', 1: '1 hora antes', 3: '3 horas antes', 24: '1 día antes' };
  const DAYS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
  const REQUIRES = { ambas: 'PDF de Nivel20 y ficha Cripta20', cripta: 'Solo la ficha Cripta20', nivel20: 'Solo el PDF de Nivel20' };
  const PERMS = { manage_roles: 'Gestionar roles', create_public_threads: 'Crear hilos públicos', send_messages_in_threads: 'Enviar mensajes en hilos' };
  const SECTIONS = { inicio: 'Inicio', comandos: 'Comandos y canales', roles: 'Roles y permisos', revision: 'Revisión de fichas', ficha: 'Ficha y /ver_pj', economia: 'Economía e inventario', paneles: 'Paneles fijos', cofres: 'Cofres y bóvedas', expediciones: 'Expediciones y DMs', anuncios: 'Anuncios' };

  let com, bot, dirty = false;
  let section = SECTIONS[location.hash.slice(1)] ? location.hash.slice(1) : 'inicio';

  const btn = (action, label, kind = 'btn-secondary') => `<button type="button" class="${kind}" data-do="${action}">${label}</button>`;
  const warn = (text) => `<p class="com-warn" role="status">${text}</p>`;
  const panel = (title, lead, html) => `<section class="g-panel"><h2 class="craft-h">${title}</h2>${lead ? `<p class="com-lead">${lead}</p>` : ''}${html}</section>`;
  const save = '<div class="com-row"><button type="submit" class="btn-primary">Guardar</button></div><p class="craft-hint">El bot aplica los cambios en un minuto.</p>';

  // Varias casillas plegadas; el resumen dice lo elegido sin abrir
  function picker(name, label, items, chosen, prefix, none) {
    const picked = items.filter((i) => chosen.includes(i.id));
    return `<details class="com-pick"><summary><span>${label}</span><b data-summary>${picked.length ? picked.map((i) => esc(prefix + i.name)).join(', ') : none}</b></summary>
      ${items.length > 12 ? `<input type="search" data-filter placeholder="Buscar" aria-label="Buscar en ${label}">` : ''}
      <fieldset data-none="${esc(none)}" data-prefix="${prefix}"><legend class="com-sr">${label}</legend>
        ${items.map((i) => `<label><input type="checkbox" name="${name}" value="${esc(i.id)}" ${chosen.includes(i.id) ? 'checked' : ''}><span>${esc(prefix + i.name)}${i.send === false ? ' <small>(el bot no puede escribir)</small>' : ''}</span></label>`).join('') || '<p class="craft-hint">No hay ninguno.</p>'}
      </fieldset></details>`;
  }

  const select = (name, label, items, prefix, none, hint, value = bot.link.settings[name]) => `<label class="com-field">${label}<select name="${name}"><option value="">${none}</option>
    ${items.map((i) => `<option value="${esc(i.id)}" ${value === i.id ? 'selected' : ''}>${esc(prefix + i.name)}${i.send === false ? ' (el bot no puede escribir)' : ''}</option>`).join('')}</select><small>${hint}</small></label>`;

  const addLink = (label) => (bot.inviteUrl
    ? `<a class="btn-secondary" href="${esc(bot.inviteUrl)}" target="_blank" rel="noopener">${label}</a>`
    : '<p class="craft-hint">El enlace para añadir el bot todavía no está configurado.</p>');

  // ─────────────── Secciones ───────────────

  function inicio() {
    const link = bot.link;
    if (!link) {
      return panel('Conectá tu servidor', 'Son dos pasos y tardan un minuto.', `<ol class="com-steps">
        <li><h3>Añadí el bot</h3><p>Discord te pide elegir el servidor. Tenés que poder administrarlo.</p>${addLink('Añadir el bot a mi servidor')}</li>
        <li><h3>Vinculalo</h3><p>Generá un código, <a href="https://discord.com/app" target="_blank" rel="noopener">abrí Discord</a> y en tu servidor escribí <code>/vincular_comunidad</code>. Pegá el código donde lo pide. Vale 15 minutos y esta pantalla avanza sola.</p>
          <div class="com-row">${btn('code', 'Generar código')}${btn('reload', 'Ya lo vinculé')}</div><p id="codeOut" class="craft-hint"></p></li></ol>`);
    }
    const { guildName, channels, seenAt, missing, settings } = link;
    // El bot pasa cada minuto: si hace rato que no aparece, está apagado o sin permisos
    const alive = seenAt && Date.now() - new Date(seenAt).getTime() < 5 * 60000;
    const announce = channels.find((c) => c.id === settings.announceChannelId);
    const checks = [
      [alive, 'El bot responde', seenAt ? `Lo vio ${esc(fmtDateTime(seenAt))}.` : 'Esperando al bot: tarda hasta un minuto.', btn('reload', 'Actualizar', 'com-link')],
      [seenAt && !missing.length, 'Permisos del servidor', missing.length ? `Faltan: ${missing.map((p) => PERMS[p]).join(', ')}. Volvé a autorizarlo o dáselos a su rol.` : 'Completos.', missing.length ? addLink('Autorizar de nuevo') : ''],
      [announce && announce.send !== false, 'Canal de anuncios', announce ? (announce.send === false ? `El bot no puede escribir en #${esc(announce.name)}.` : `#${esc(announce.name)}`) : 'Sin elegir: las expediciones no se anuncian.', btn('go-anuncios', 'Elegir', 'com-link')],
      [settings.dmRoleIds.length > 0, 'Rol de DM', settings.dmRoleIds.length ? 'Elegido.' : 'Opcional: deja usar los comandos de DM desde Discord.', btn('go-roles', 'Elegir', 'com-link')]
    ];
    return panel(esc(guildName || 'Servidor vinculado'), '', `<ul class="com-status">${checks.map(([ok, title, detail, action]) => `<li class="${ok ? 'is-ok' : ''}">
        <span class="com-mark" aria-hidden="true">${ok ? '✓' : '!'}</span><div><b>${title}<span class="com-sr">${ok ? ' (bien)' : ' (pendiente)'}</span></b><small>${detail}</small></div>${ok ? '' : action}</li>`).join('')}</ul>
      <details class="com-does"><summary>Qué hace y qué no hace el bot en tu servidor</summary>
        <ul><li>Responde solo los comandos que dejás activos, donde y para quien elijas.</li>
          <li>Publica anuncios, recordatorios y resumen en los canales que elegís.</li>
          <li>Lee los nombres de canales y roles para que puedas elegirlos acá.</li>
          <li>Si activás la revisión de fichas, lee el PDF que sube cada jugador, lo publica en tu canal de aprobación y puede dar un rol al aprobar. No guarda el PDF.</li>
          <li>Lleva las monedas, objetos y cofres de tu comunidad, y da el rol de DM que elijas.</li>
          <li>Publica los paneles de trabajar, buscar partida y tienda donde le indiques.</li>
          <li>Todavía no usa los permisos de hilos.</li>
          <li>No lee ni guarda conversaciones y no modera.</li>
          <li>No toca nada de La Cripta ni de otras comunidades.</li></ul></details>
      <div class="com-row">${btn('unlink', 'Desvincular servidor', 'com-link')}</div>`);
  }

  // Comandos que solo hacen algo desde cierto plan (1 Grupo, 2 Comunidad)
  const PAID_COMMANDS = { cofre: 1, boveda: 1, puntuar_dm: 2 };

  function comandos() {
    const { channels, roles, settings, tier } = bot.link;
    const toggle = (key, name, what) => {
      const min = PAID_COMMANDS[key];
      const off = min && tier < min && !settings.commands[key];
      const label = `<label class="com-cmd__on"><input type="checkbox" name="on:${key}" ${settings.commands[key] ? 'checked' : ''} ${off ? 'disabled' : ''}><span><code>${name}</code> ${what}${min ? window.CriptaPlans.tag(min, tier < min) : ''}</span></label>`;
      return window.CriptaPlans.lock(label, min, off);
    };
    return panel('Comandos y canales', 'Para cada comando: si está activo, en qué canales anda y quién puede usarlo. Quien administra el servidor no necesita el rol.',
      `<form data-form="comandos">${Object.entries(COMMANDS).map(([key, [name, what]]) => `<div class="com-cmd">
          ${toggle(key, name, what)}
          ${picker(`ch:${key}`, 'Canales', channels, settings.rules[key].channels, '#', 'Cualquiera')}
          ${picker(`ro:${key}`, 'Roles', roles, settings.rules[key].roles, '@', 'Todos')}</div>`).join('')}${save}</form>`);
  }

  function rolesSection() {
    const { roles, settings } = bot.link;
    return panel('Roles y permisos', 'Qué puede hacer cada rol de tu Discord. Los roles de la web (admin, DM, jugador) se cambian en la comunidad.',
      `<form data-form="roles">
        <div class="com-cmd"><div><b>Dungeon Master</b><small>Usa los comandos de DM, como <code>/dar_xp</code>, sin cambiar su rol en la web. Hasta 10 roles.</small></div>
          ${picker('dm', 'Roles', roles, settings.dmRoleIds, '@', 'Ninguno')}</div>
        <div class="com-cmd"><div><b>Aprobador de fichas</b><small>Aprueba o pide cambios en Discord. Los DM y admins de la comunidad ya pueden.</small></div>
          ${picker('approver', 'Roles', roles, settings.approverRoleIds, '@', 'Ninguno')}</div>
        <p class="craft-hint">El permiso de Tesorero aparece acá cuando llegue la economía.</p>${save}</form>`);
  }

  function revision() {
    const { channels, roles, settings, panelPending } = bot.link;
    const r = settings.review;
    const paid = window.CriptaPlans.tag(1, !bot.extras);
    const locked = (saved) => (bot.extras || saved ? '' : 'disabled');
    const lock = (html, saved) => window.CriptaPlans.lock(html, 1, !bot.extras && !saved);
    const options = (map, value) => Object.entries(map).map(([v, label]) => `<option value="${v}" ${String(value) === v ? 'selected' : ''}>${label}</option>`).join('');
    const ready = r.on && r.panelChannelId;
    return panel('Revisión de fichas', 'El jugador sube su ficha desde un botón, el bot la mira y alguien de tu equipo la aprueba en Discord o en la web.',
      `<form class="com-fields" data-form="revision">
      <fieldset class="com-checks"><legend>Estado</legend><label><input type="checkbox" name="on" ${r.on ? 'checked' : ''}><span>Revisión activada</span></label></fieldset>
      <label class="com-field">Qué se pide<select name="require">${options(REQUIRES, r.require)}</select><small>Con las dos, el bot compara el PDF contra la ficha.</small></label>
      <label class="com-field">Si el bot encuentra errores<select name="onErrors">${options({ bloquear: 'El jugador corrige antes de seguir', avisar: 'Pasa igual, con los errores a la vista' }, r.onErrors)}</select></label>
      <label class="com-field">Reglas del PDF<select name="edition">${options({ 2014: 'D&D 2014', 2024: 'D&D 2024' }, r.edition)}</select><small>Solo cuando se pide únicamente Nivel20.</small></label>
      <label class="com-field">Nivel inicial<input type="number" name="level" min="0" max="20" value="${r.level}"><small>Solo con Nivel20. 0 = cualquiera.</small></label>
      ${select('panelChannelId', 'Canal del panel', channels, '#', 'Sin elegir', 'Donde queda el botón «Iniciar revisión».', r.panelChannelId)}
      ${select('approvalChannelId', 'Canal de aprobación (opcional)', channels, '#', 'El mismo canal del panel', 'Sin elegir uno, la ficha y su PDF quedan a la vista donde se pide. Aprobar sigue siendo solo para tu equipo.', r.approvalChannelId)}
      <div class="com-field">A quién se llama${picker('ping', 'Roles', roles, r.pingRoleIds, '@', 'Nadie')}<small>Se mencionan cuando llega una ficha.</small></div>
      ${select('approvedRoleId', 'Rol al aprobar', roles, '@', 'Ninguno', 'El del bot tiene que estar por encima.', r.approvedRoleId)}
      ${lock(`<label class="com-field"><span>Texto del panel${paid}</span><textarea name="panelText" maxlength="1500" rows="3" ${locked(r.panelText)}>${esc(r.panelText)}</textarea></label>`, r.panelText)}
      ${lock(`<label class="com-field"><span>Mensaje al aprobar${paid}</span><input name="approvedMessage" maxlength="500" value="${esc(r.approvedMessage)}" ${locked(r.approvedMessage)}><small>Se agrega al aviso privado del jugador.</small></label>`, r.approvedMessage)}
      <div class="com-row"><button type="submit" class="btn-primary">Guardar</button>${ready ? btn('publish', panelPending ? 'Panel en camino' : 'Publicar panel') : ''}</div>
      <p class="craft-hint">El bot aplica los cambios en un minuto.${ready ? '' : ' Para publicar el panel: activá la revisión, elegí el canal del panel y guardá.'}</p></form>`);
  }

  function anuncios() {
    const { channels, roles, settings, testPending } = bot.link;
    // Lo de plan pago se ve siempre; se bloquea solo si no hay plan ni algo guardado para quitar
    const locked = (saved) => (bot.extras || saved ? '' : 'disabled');
    const paid = window.CriptaPlans.tag(1, !bot.extras);
    const lock = (html, saved) => window.CriptaPlans.lock(html, 1, !bot.extras && !saved);
    return panel('Anuncios', 'Qué publica el bot por su cuenta.', `<form class="com-fields" data-form="anuncios">
      ${select('announceChannelId', 'Canal de anuncios', channels, '#', 'No anunciar', 'Las expediciones publicadas en la web se anuncian acá.')}
      ${select('pingRoleId', 'Rol a mencionar', roles, '@', 'Nadie', 'Se menciona en cada anuncio.')}
      ${lock(`<label class="com-field"><span>Mensaje del anuncio${paid}</span><input name="announceText" maxlength="200" value="${esc(settings.announceText)}" placeholder="Ej.: Nueva misión en el tablón: {titulo}" ${locked(settings.announceText)}><small>Va arriba de la tarjeta. {titulo} se cambia por el nombre de la expedición.</small></label>`, settings.announceText)}
      <label class="com-field">Recordatorio<select name="reminderHours">${Object.entries(REMINDERS).map(([h, label]) => `<option value="${h}" ${settings.reminderHours === Number(h) ? 'selected' : ''}>${label}</option>`).join('')}</select><small>Cuánto antes de empezar avisa el bot.</small></label>
      ${select('reminderChannelId', 'Canal de recordatorios', channels, '#', 'El de anuncios', 'Para no llenar el canal de anuncios.')}
      <fieldset class="com-checks"><legend>En los recordatorios</legend>
        <label><input type="checkbox" name="mentionPlayers" ${settings.mentionPlayers ? 'checked' : ''}><span>Mencionar a quienes van</span></label></fieldset>
      ${lock(`<label class="com-field"><span>Resumen semanal${paid}</span><select name="summaryDay" ${locked(settings.summaryDay !== null)}><option value="">No enviar</option>
        ${DAYS.map((d, i) => `<option value="${i}" ${settings.summaryDay === i ? 'selected' : ''}>Los ${d}</option>`).join('')}</select><small>Las expediciones de los próximos 7 días, al mediodía de Argentina.</small></label>`, settings.summaryDay !== null)}
      <div class="com-row"><button type="submit" class="btn-primary">Guardar</button>${settings.announceChannelId ? btn('test', testPending ? 'Prueba en camino' : 'Enviar mensaje de prueba') : ''}</div>
      <p class="craft-hint">El bot aplica los cambios en un minuto.</p></form>`);
  }

  const RENDER = { inicio, comandos, roles: rolesSection, revision, anuncios };
  // Ficha, economía, paneles, cofres y DMs viven en bot-juego.js
  let game;

  function paint() {
    dirty = false;
    $('nav').hidden = false;
    $('nav').innerHTML = Object.entries(SECTIONS).map(([id, name]) => `<button type="button" data-section="${id}" ${id === section ? 'aria-current="page"' : ''}>${name}</button>`).join('')
;
    // Sin servidor conectado, o antes de que el bot cuente sus canales, no hay nada que elegir
    const ready = bot.link && (section === 'inicio' || bot.link.seenAt);
    $('view').innerHTML = ready ? RENDER[section]()
      : !bot.link ? inicio()
        : panel(SECTIONS[section], 'Esperando al bot: tarda hasta un minuto.', btn('reload', 'Actualizar'));
  }

  // ─────────────── Carga y acciones ───────────────

  function fail(msg, retry) {
    $('msg').hidden = false;
    $('msg').innerHTML = `<p>${esc(msg)}</p>${retry ? btn('retry', 'Reintentar') : ''}`;
    $('nav').hidden = true;
    $('view').innerHTML = '';
  }

  // Con el código en pantalla se pregunta cada 5 s si ya se vinculó, mientras dure
  let watching;
  function watchLink() {
    clearInterval(watching);
    const until = Date.now() + 15 * 60000;
    watching = setInterval(async () => {
      if (bot.link || Date.now() > until || !$('codeOut')) return clearInterval(watching);
      const now = await api(`${path}/discord`).catch(() => null);
      if (!now?.link) return;
      clearInterval(watching);
      bot = now;
      paint();
      toast('Servidor vinculado');
    }, 5000);
  }

  async function load() {
    if (!apiClient.isLoggedIn()) return fail('Iniciá sesión para configurar el bot.');
    try {
      com = await api(path);
      bot = await api(`${path}/discord`);
    } catch (e) { return fail(e.message, !e.status || e.status >= 500); }
    $('msg').hidden = true;
    document.title = `Bot de ${com.name} · Cripta20`;
    $('title').textContent = `Bot de ${com.name}`;
    $('back').href = `comunidad.html?c=${encodeURIComponent(slug)}#administrar`;
    const color = com.color || '#7b5ce8';
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    document.body.style.setProperty('--com', color);
    document.body.style.setProperty('--com-ink', r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#14121c' : '#fff');
    paint();
  }

  async function run(fn, done) {
    try {
      bot = (await fn()) || (await api(`${path}/discord`));
      paint();
      if (done) toast(done);
    } catch (e) { toast(e.message, 'error'); }
  }

  const patch = (body) => run(() => api(`${path}/discord`, 'PATCH', body), 'Ajustes guardados');
  const checked = (f, name) => [...f.querySelectorAll(`input[name="${name}"]:checked`)].map((i) => i.value);

  const FORMS = {
    comandos: (f) => patch({
      commands: Object.fromEntries(Object.keys(COMMANDS).map((k) => [k, f.elements[`on:${k}`].checked])),
      rules: Object.fromEntries(Object.keys(COMMANDS).map((k) => [k, { channels: checked(f, `ch:${k}`), roles: checked(f, `ro:${k}`) }]))
    }),
    roles: (f) => patch({ dmRoleIds: checked(f, 'dm'), approverRoleIds: checked(f, 'approver') }),
    revision: (f) => patch({
      review: {
        on: f.elements.on.checked,
        level: Number(f.elements.level.value) || 0,
        pingRoleIds: checked(f, 'ping'),
        ...Object.fromEntries(['require', 'onErrors', 'edition', 'panelChannelId', 'approvalChannelId', 'approvedRoleId'].map((k) => [k, f.elements[k].value])),
        // Un campo bloqueado por el plan no se manda
        ...Object.fromEntries(['panelText', 'approvedMessage'].filter((k) => !f.elements[k].disabled).map((k) => [k, f.elements[k].value]))
      }
    }),
    anuncios: (f) => patch({
      announceChannelId: f.elements.announceChannelId.value,
      pingRoleId: f.elements.pingRoleId.value,
      reminderHours: Number(f.elements.reminderHours.value),
      reminderChannelId: f.elements.reminderChannelId.value,
      mentionPlayers: f.elements.mentionPlayers.checked,
      // Un campo bloqueado por el plan no se manda: queda como estaba
      ...(f.elements.announceText.disabled ? {} : { announceText: f.elements.announceText.value }),
      ...(f.elements.summaryDay.disabled ? {} : { summaryDay: f.elements.summaryDay.value === '' ? null : Number(f.elements.summaryDay.value) })
    })
  };

  async function go(id) {
    if (dirty && !(await CriptaUI.confirm({ title: 'Hay cambios sin guardar', body: 'Si cambiás de sección se pierden.', confirmLabel: 'Descartar', danger: true })).ok) return;
    section = id;
    history.replaceState(null, '', `#${id}`);
    paint();
  }

  const ACTIONS = {
    retry: load,
    reload: () => run(async () => null),
    'go-anuncios': () => go('anuncios'),
    'go-roles': () => go('roles'),
    publish: () => (dirty ? toast('Guardá los cambios antes de publicar', 'error')
      : run(() => api(`${path}/discord/review-panel`, 'POST', {}), 'El bot publica el panel en menos de un minuto')),
    test: () => run(() => api(`${path}/discord/test`, 'POST', {}), 'El bot publica la prueba en menos de un minuto'),
    code: async () => {
      try {
        const r = await api(`${path}/discord-code`, 'POST', {});
        $('codeOut').innerHTML = `<span class="com-code">${esc(r.code)}</span> <button type="button" class="com-link" data-do="copy" data-text="${esc(r.code)}">Copiar código</button>`;
        watchLink();
      } catch (e) { toast(e.message, 'error'); }
    },
    copy: async (d) => {
      try { await navigator.clipboard.writeText(d.text); toast('Copiado'); } catch { toast('No se pudo copiar: seleccionalo a mano', 'error'); }
    },
    unlink: async () => {
      const r = await CriptaUI.confirm({ title: 'Desvincular el servidor', body: 'El bot deja de atender a tu comunidad ahí. Podés vincularlo de nuevo con otro código.', danger: true, confirmLabel: 'Desvincular' });
      if (r.ok) run(() => api(`${path}/discord`, 'DELETE'), 'Servidor desvinculado');
    }
  };

  game = window.CriptaBotGame({ esc, btn, panel, picker, select, getBot: () => bot, patch, run, api, path, toast, isDirty: () => dirty });
  Object.assign(RENDER, game.render);
  Object.assign(FORMS, game.forms);
  Object.assign(ACTIONS, game.actions);

  const page = document.querySelector('.com-page');
  page.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-section]');
    if (nav) return go(nav.dataset.section);
    const el = e.target.closest('[data-do]');
    if (!el) return;
    if (el.dataset.do === 'addRow') dirty = true;
    ACTIONS[el.dataset.do](el.dataset);
  });
  page.addEventListener('input', (e) => {
    if (!e.target.matches('[data-filter]')) return;
    const q = e.target.value.trim().toLowerCase();
    e.target.parentElement.querySelectorAll('fieldset label').forEach((l) => { l.hidden = !l.textContent.toLowerCase().includes(q); });
  });
  page.addEventListener('change', (e) => {
    if (e.target.matches('[data-filter]')) return;
    dirty = true;
    const set = e.target.closest('.com-pick fieldset');
    if (!set) return;
    const names = [...set.querySelectorAll('input:checked')].map((i) => set.dataset.prefix + i.parentElement.querySelector('span').firstChild.textContent.replace(set.dataset.prefix, '').trim());
    set.closest('details').querySelector('[data-summary]').textContent = names.join(', ') || set.dataset.none;
  });
  page.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-form]');
    if (!f) return;
    e.preventDefault();
    if (f.dataset.busy) return; // evita guardar dos veces
    f.dataset.busy = '1';
    const button = e.submitter;
    if (button) button.disabled = true;
    FORMS[f.dataset.form](f).finally(() => { delete f.dataset.busy; if (button) button.disabled = false; });
  });
  window.addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

  load();
})();
