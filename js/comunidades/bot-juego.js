// Secciones de juego de pages/bot.html: ficha, economía, paneles fijos, cofres y DMs.
// bot.js les pasa lo que comparten; lo que no entra en el plan se ve, pero bloqueado.
(function () {
  const FIELDS = { portrait: 'Retrato', race_class: 'Especie y clase', level_xp: 'Nivel y XP', abilities: 'Características', combat: 'PG, CA y velocidad', skills: 'Habilidades', spells: 'Conjuros', inventory: 'Inventario', coins: 'Monedas', n20: 'Enlace a Nivel20' };
  const PLAN = { 1: 'Plan Grupo', 2: 'Plan Comunidad' };
  const CHESTS = [0, 3, 6, 10];
  const ITEMS = [0, 100, 500, 1000];

  window.CriptaBotGame = ({ esc, btn, panel, picker, select, getBot, patch, run, api, path, toast, isDirty }) => {
    const data = () => getBot().link;
    const tier = () => data().tier;
    const tag = (min) => (tier() >= min ? '' : ` <em class="com-tag">${PLAN[min]}</em>`);
    const off = (min) => (tier() >= min ? '' : 'disabled');
    const save = '<div class="com-row"><button type="submit" class="btn-primary">Guardar</button></div><p class="craft-hint">El bot aplica los cambios en un minuto.</p>';
    const group = (title, min, html, lead = '') => `<fieldset class="com-group" ${off(min)}><legend>${title}${tag(min)}</legend>${lead ? `<p class="craft-hint">${lead}</p>` : ''}${html}</fieldset>`;

    const input = (name, label, value, attrs = '', hint = '') => `<label class="com-field">${label}<input name="${name}" value="${esc(value ?? '')}" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;
    const number = (name, label, value, max, hint) => input(name, label, value, `type="number" min="0" max="${max}"`, hint);
    const check = (name, label, on) => `<label class="com-check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
    const choose = (name, label, map, value, hint = '') => `<label class="com-field">${label}<select name="${name}">${Object.entries(map).map(([v, t]) => `<option value="${v}" ${String(value) === v ? 'selected' : ''}>${t}</option>`).join('')}</select>${hint ? `<small>${hint}</small>` : ''}</label>`;
    const channel = (name, label, value, none, hint) => select(name, label, data().channels, '#', none, hint, value);
    const role = (name, label, value, none, hint) => select(name, label, data().roles, '@', none, hint, value);

    // Listas cortas (objetos, trabajos, cofres): una tarjeta por fila; la que queda sin nombre se descarta
    const cell = ([key, label, type, width], row) => (type === 'checkbox'
      ? `<label class="com-check"><input type="checkbox" data-col="${key}" ${row[key] ? 'checked' : ''}><span>${label}</span></label>`
      : `<label class="com-cell" style="--w:${width || 1}">${label}<input data-col="${key}" type="${type || 'text'}" value="${esc(row[key] ?? '')}"></label>`);
    const row = (cols, values) => `<div class="com-item">${cols.map((c) => cell(c, values)).join('')}</div>`;
    function rows(name, cols, values, max, addLabel) {
      const shown = values.length < max && !values.length ? [{}] : values;
      return `<div class="com-items" data-rows="${name}" data-max="${max}">${shown.map((v) => row(cols, v)).join('')}<template>${row(cols, {})}</template></div>
        ${max > 0 ? `<button type="button" class="com-link" data-do="addRow" data-rows="${name}">${addLabel}</button>` : ''}`;
    }
    const readRows = (form, name) => [...form.querySelectorAll(`[data-rows="${name}"] > .com-item`)].map((el) => Object.fromEntries(
      [...el.querySelectorAll('[data-col]')].map((i) => [i.dataset.col, i.type === 'checkbox' ? i.checked : i.type === 'number' ? (i.value === '' ? null : Number(i.value)) : i.value.trim()])
    )).filter((r) => r.name);

    const ITEM_COLS = [['name', 'Objeto', 'text', 3], ['price', 'Precio', 'number'], ['stock', 'Stock', 'number'], ['desc', 'Descripción', 'text', 4]];
    const JOB_COLS = [['name', 'Trabajo', 'text', 3], ['pay', 'Pago', 'number'], ['hours', 'Cada (horas)', 'number']];
    const CHEST_COLS = [['name', 'Cofre', 'text', 3], ['min', 'Mínimo', 'number'], ['max', 'Máximo', 'number'], ['hours', 'Cada (horas)', 'number'],
      ['minLevel', 'Nivel desde', 'number'], ['maxLevel', 'Nivel hasta', 'number'], ['item', 'Objeto posible', 'text', 3], ['chance', '% de objeto', 'number'], ['key', 'Gasta una llave', 'checkbox']];

    const publish = (kind, ready) => (ready ? btn(`panel-${kind}`, data().panels.includes(kind) ? 'Panel en camino' : 'Publicar panel') : '');

    // ─────────────── Secciones ───────────────

    function ficha() {
      const s = data().game.sheet;
      return panel('Ficha y /ver_pj', 'Qué muestra el bot cuando alguien pide una ficha, y quién puede pedirla.', `<form class="com-fields" data-form="ficha">
        ${group('Qué se muestra', 2, `<div class="com-grid">${Object.entries(FIELDS).map(([key, label]) => check(`f:${key}`, label, s.fields.includes(key))).join('')}</div>`, tier() < 2 ? 'En los planes Libre y Grupo el diseño es fijo.' : '')}
        ${group('Quién la ve', 2, `${choose('who', 'Fichas ajenas', { todos: 'Las puede ver cualquiera', dm: 'Solo los DMs', dueno: 'Nadie más que su dueño' }, s.who)}${check('private', 'Responder solo a quien pide', s.private)}`)}
        ${group('Color de la tarjeta', 2, input('color', 'Color', s.color, 'placeholder="#7b5ce8" maxlength="7"', 'Vacío = el color de la comunidad.'))}
        <p class="craft-hint">Para cargar fichas desde Nivel20 activá <code>/importar_pj</code> en Comandos y canales.</p>${save}</form>`);
    }

    function economia() {
      const e = data().game.economy;
      return panel('Economía e inventario', 'La moneda y los objetos de tu comunidad. Los comandos (/dar, /quitar, /regalar, /bolsa) se activan en Comandos y canales.', `<form class="com-fields" data-form="economia">
        ${input('currency', 'Moneda', e.currency, 'maxlength="20"', 'Nombre o símbolo. Por defecto, PO.')}
        ${number('start', 'Saldo inicial', e.start, 100000, 'Se entrega una vez a cada personaje.')}
        ${choose('gifts', 'Regalos entre jugadores', { ambos: 'Monedas y objetos', monedas: 'Solo monedas', objetos: 'Solo objetos', nada: 'No se puede' }, e.gifts)}
        ${channel('logChannelId', 'Canal de registro', e.logChannelId, 'Sin registro', 'Cada movimiento queda anotado.')}
        ${check('reason', 'Los DMs tienen que escribir un motivo', e.reason)}
        ${group('Topes para los DMs', 1, `${number('maxGive', 'Máximo por entrega', e.maxGive, 100000, '0 = sin tope.')}${number('maxDay', 'Monedas por día y por DM', e.maxDay, 1000000, '0 = sin tope.')}`)}
        ${group('Nombres propios', 1, `${input('xpName', 'Experiencia', e.xpName, 'maxlength="20"')}${input('keyName', 'Llave de cofre', e.keyName, 'maxlength="20"')}${input('chestName', 'Cofre', e.chestName, 'maxlength="20"')}${input('vaultName', 'Bóveda', e.vaultName, 'maxlength="20"')}`)}
        ${group('Catálogo de objetos', 1, rows('items', ITEM_COLS, e.items, ITEMS[tier()], '+ Agregar objeto'), `Hasta ${ITEMS[tier()]}. Con precio mayor que 0 salen en la tienda. Stock vacío = sin límite.`)}
        ${save}</form>`);
    }

    function paneles() {
      const { work, lfg, shop, economy } = data().game;
      return panel('Paneles fijos', 'Mensajes con botones que quedan en un canal. Guardá y después publicalos.', `<form class="com-fields" data-form="paneles">
        ${group('Trabajar', 1, `${channel('work.channelId', 'Canal', work.channelId, 'Apagado', '')}${rows('jobs', JOB_COLS, work.jobs, 5, '+ Agregar trabajo')}<div class="com-row">${publish('work', tier() >= 1 && work.channelId && work.jobs.length)}</div>`, 'Hasta 5 trabajos. Cada personaje trabaja cuando pasa su espera.')}
        ${group('Buscar partida', 1, `${channel('lfg.channelId', 'Canal', lfg.channelId, 'Apagado', '')}${channel('lfg.groupChannelId', 'Canal de grupos armados', lfg.groupChannelId, 'El mismo', '')}${role('lfg.pingRoleId', 'Rol de aviso', lfg.pingRoleId, 'Nadie', '')}${number('lfg.size', 'Jugadores por grupo', lfg.size, 10, '')}<div class="com-row">${publish('lfg', tier() >= 1 && lfg.channelId)}</div>`)}
        ${group('Tienda', 2, `${channel('shop.channelId', 'Canal', shop.channelId, 'Apagado', 'Vende los objetos del catálogo que tienen precio.')}<div class="com-row">${publish('shop', tier() >= 2 && shop.channelId && economy.items.some((i) => i.price > 0))}</div>`)}
        ${save}</form>`);
    }

    function cofres() {
      const { chests, vault } = data().game;
      return panel('Cofres y bóvedas', 'Activá /cofre y /boveda en Comandos y canales. Las llaves las entregan los DMs con /dar.', `<form class="com-fields" data-form="cofres">
        ${group('Cofres', 1, rows('chests', CHEST_COLS, chests.list, CHESTS[tier()], '+ Agregar cofre'), tier() ? `Hasta ${CHESTS[tier()]}. Cada uno entrega monedas entre el mínimo y el máximo.` : 'No están en el plan Libre.')}
        ${group('Bóveda', 1, `${check('on', 'Bóveda activada', vault.on)}${number('cap', 'Cuánto guarda', vault.cap, 10000000, '0 = sin tope.')}`)}
        ${save}</form>`);
    }

    function expediciones() {
      const d = data().game.dm;
      const questions = [0, 1, 2, 3, 4].map((i) => input(`q${i}`, `Pregunta ${i + 1}`, d.questions[i] || '', 'maxlength="45"')).join('');
      return panel('Expediciones y DMs', 'Activá /expedicion_crear, /registrar_dm, /perfil_dm y /puntuar_dm en Comandos y canales.', `<form class="com-fields" data-form="expediciones">
        ${check('expeditionApproval', 'Las expediciones creadas en Discord las publica un admin', d.expeditionApproval)}
        ${group('Registro de DM', 0, `${role('roleId', 'Rol que se entrega', d.roleId, 'Ninguno', 'El del bot tiene que estar por encima.')}${questions}`, 'Sin preguntas propias se usan tres generales.')}
        ${group('Aprobación y puntajes', 2, `${check('approval', 'Los registros de DM se aprueban', d.approval)}${channel('approvalChannelId', 'Canal de aprobación', d.approvalChannelId, 'Sin elegir', 'Aprueban el rol de Aprobador y los admins.')}${choose('ratings', 'Puntajes', { jugadores: 'Puntúa quien jugó con el DM', nadie: 'Apagados' }, d.ratings)}`)}
        ${save}</form>`);
    }

    // ─────────────── Guardar ───────────────

    // Lo bloqueado por el plan no se lee: queda como estaba guardado
    const read = (f, name) => {
      const el = f.elements[name];
      if (!el || el.matches(':disabled')) return undefined;
      return el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) || 0 : el.value.trim();
    };
    const merge = (stored, values) => ({ ...stored, ...Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)) });
    const fields = (f, keys, prefix = '') => Object.fromEntries(keys.map((k) => [k, read(f, prefix + k)]));
    const list = (f, name, min) => (tier() >= min ? readRows(f, name) : undefined);

    const forms = {
      ficha: (f) => {
        const boxes = Object.keys(FIELDS).filter((k) => !f.elements[`f:${k}`].matches(':disabled'));
        return patch({ game: { sheet: merge(data().game.sheet, { ...fields(f, ['who', 'private', 'color']), fields: boxes.length ? boxes.filter((k) => f.elements[`f:${k}`].checked) : undefined }) } });
      },
      economia: (f) => patch({ game: { economy: merge(data().game.economy, { ...fields(f, ['currency', 'start', 'gifts', 'logChannelId', 'reason', 'maxGive', 'maxDay', 'xpName', 'keyName', 'chestName', 'vaultName']), items: list(f, 'items', 1) }) } }),
      paneles: (f) => {
        const g = data().game;
        return patch({ game: {
          work: merge(g.work, { ...fields(f, ['channelId'], 'work.'), jobs: list(f, 'jobs', 1) }),
          lfg: merge(g.lfg, fields(f, ['channelId', 'groupChannelId', 'pingRoleId', 'size'], 'lfg.')),
          shop: merge(g.shop, fields(f, ['channelId'], 'shop.'))
        } });
      },
      cofres: (f) => patch({ game: { chests: merge(data().game.chests, { list: list(f, 'chests', 1) }), vault: merge(data().game.vault, fields(f, ['on', 'cap'])) } }),
      expediciones: (f) => patch({ game: { dm: merge(data().game.dm, { ...fields(f, ['expeditionApproval', 'approval', 'approvalChannelId', 'roleId', 'ratings']), questions: [0, 1, 2, 3, 4].map((i) => f.elements[`q${i}`].value.trim()).filter(Boolean) }) } })
    };

    const publishNow = (kind) => () => (isDirty() ? toast('Guardá los cambios antes de publicar', 'error')
      : run(() => api(`${path}/discord/panel`, 'POST', { panel: kind }), 'El bot publica el panel en menos de un minuto'));

    const actions = {
      addRow: (d) => {
        const box = document.querySelector(`[data-rows="${d.rows}"]:not(button)`);
        if (box.querySelectorAll(':scope > .com-item').length >= Number(box.dataset.max)) return toast(`Hasta ${box.dataset.max}`, 'error');
        box.querySelector('template').before(box.querySelector('template').content.cloneNode(true));
        box.lastElementChild.previousElementSibling.querySelector('input').focus();
      },
      'panel-work': publishNow('work'),
      'panel-lfg': publishNow('lfg'),
      'panel-shop': publishNow('shop')
    };

    return { render: { ficha, economia, paneles, cofres, expediciones }, forms, actions };
  };
})();
