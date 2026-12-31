// pages/comunidad.html?c=slug: expediciones, personajes y administración de una comunidad.
// Lo que cada rol puede hacer lo decide la API; acá solo se muestra u oculta.
(function () {
  const $ = (id) => document.getElementById(id);
  const { esc, toast, statusBadge, expStatusBadge, signupBadge, fmtDateTime } = window.CriptaUI;
  const slug = new URLSearchParams(location.search).get('c') || '';
  const path = `/communities/${encodeURIComponent(slug)}`;
  const ROLE = { OWNER: 'Dueño', ADMIN: 'Admin', DM_AVANZADO: 'DM avanzado', DM: 'DM', PLAYER: 'Jugador' };
  const RANK = { PLAYER: 0, DM: 1, DM_AVANZADO: 2, ADMIN: 3, OWNER: 4 };
  let com, mine = [], expeditions = [], data = {};
  let tab = location.hash.slice(1) || 'inicio';

  const enc = encodeURIComponent;
  const is = (min) => RANK[com.myRole] >= RANK[min];
  const api = (url, method = 'GET', body) => apiClient.request(url, { method, headers: { 'X-Community': slug }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const panel = (id, title, html) => `<section class="g-panel" aria-labelledby="${id}"><h2 class="craft-h" id="${id}">${title}</h2>${html}</section>`;
  const list = (items, none) => `<ul class="g-list">${items.length ? items.join('') : `<li><span>${none}</span></li>`}</ul>`;
  const sheet = (c) => `<a href="ficha.html?pj=${enc(c.shortId)}">${esc(c.name)}</a>`;
  const btn = (action, label, data = {}, kind = 'btn-secondary') =>
    `<button type="button" class="${kind}" data-do="${action}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${label}</button>`;

  // Cada nombre tiene su color fijo y sus iniciales
  const hue = (name) => [...String(name)].reduce((n, ch) => (n * 31 + ch.codePointAt(0)) % 360, 7);
  const skeleton = (n = 6, kind = 'card') => `<div class="com-skel com-skel--${kind}" role="status" aria-label="Cargando">${'<i></i>'.repeat(n)}</div>`;
  const empty = (title, text, action = '') => `<div class="com-empty"><h3>${title}</h3><p>${text}</p>${action}</div>`;
  const relative = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  function until(iso) {
    const ms = new Date(iso) - Date.now();
    const [unit, size] = Math.abs(ms) < 3600000 ? ['minute', 60000] : Math.abs(ms) < 86400000 ? ['hour', 3600000] : ['day', 86400000];
    return relative.format(Math.round(ms / size), unit);
  }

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
    const tools = [
      ['ABIERTA', 'CERRADA'].includes(e.status) ? btn('ics', 'Agregar al calendario', { id: e.id }, 'com-link') : '',
      e.canManage ? btn('repeat', 'Repetir', { id: e.id }, 'com-link') : '',
      e.canManage && e.discordMessageId ? '<small>Anunciada en Discord</small>' : ''
    ].join('');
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
    const when = new Date(e.startsAt);
    const live = ['ABIERTA', 'CERRADA', 'EN_CURSO'].includes(e.status);
    const full = e.confirmedCount >= e.slots;
    const seats = `<div class="com-seats"><span class="com-meter" role="meter" aria-valuemin="0" aria-valuemax="${e.slots}" aria-valuenow="${e.confirmedCount}" aria-label="Lugares ocupados"><i style="width:${Math.min(100, (e.confirmedCount / e.slots) * 100)}%"></i></span><small>${full ? 'Completa' : `${e.confirmedCount} de ${e.slots} lugares`}</small></div>`;
    return `<li class="com-exp" data-status="${esc(e.status)}"><time class="com-date" datetime="${esc(e.startsAt)}"><b>${when.getDate()}</b><span>${esc(when.toLocaleDateString('es-AR', { month: 'short' }))}</span></time>
      <div class="com-exp__body"><h3>${esc(e.title)} ${expStatusBadge(e.status)}</h3>
        <p class="com-meta">${live ? `<b>${esc(until(e.startsAt))}</b>` : ''}<span>${esc(fmtDateTime(e.startsAt))}</span><span>Nivel ${e.minLevel} a ${e.maxLevel}</span><span>DM ${esc(e.dm?.username || '')}</span></p>
        ${seats}
        <div class="com-md">${md(e.description)}</div>
        ${tools ? `<div class="com-tools">${tools}</div>` : ''}</div>
      <span class="com-actions">${join}${manage}</span>
      ${people.length ? `<ul class="g-list small" style="flex-basis:100%">${people.join('')}</ul>` : ''}
      <div id="finish-${esc(e.id)}" style="flex-basis:100%"></div></li>`;
  }

  // El archivo se arma en el navegador: nada sale a servicios de calendario
  function calendarFile(e) {
    const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const text = (v) => String(v || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
    const start = new Date(e.startsAt);
    const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cripta20//Expediciones//ES', 'BEGIN:VEVENT',
      `UID:${e.id}@cripta20.lat`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(new Date(start.getTime() + e.durationMin * 60000))}`, `SUMMARY:${text(e.title)}`,
      `DESCRIPTION:${text(e.description)}`, `URL:${location.href.split('#')[0]}#expediciones`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([body], { type: 'text/calendar' })), download: 'expedicion.ics' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Abre el formulario con los datos de otra expedición, una semana después
  function repeatExpedition(e) {
    const f = document.querySelector('[data-form="expedition"]');
    if (!f) return;
    const next = new Date(e.startsAt);
    do { next.setDate(next.getDate() + 7); } while (next < new Date());
    const local = new Date(next.getTime() - next.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    for (const [k, v] of Object.entries({ title: e.title, startsAt: local, durationMin: e.durationMin, slots: e.slots, minLevel: e.minLevel, maxLevel: e.maxLevel, description: e.description })) f.elements[k].value = v;
    f.closest('details').open = true;
    f.scrollIntoView({ block: 'start' });
    f.elements.title.focus({ preventScroll: true });
  }

  const copyBtn = (text, label = 'Copiar') => btn('copy', label, { text }, 'com-link');

  // Mañana a las 21, en hora local, como punto de partida
  const localInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const tonight = () => { const d = new Date(Date.now() + 86400000); d.setHours(21, 0, 0, 0); return localInput(d); };

  const newExpedition = () => `<details class="com-new"><summary>Nueva expedición</summary>
    <form class="g-form" data-form="expedition">
      <label>Título<input name="title" maxlength="100" required></label>
      <label>Fecha y hora<input name="startsAt" type="datetime-local" value="${tonight()}" min="${localInput(new Date())}" required></label>
      <label>Duración (minutos)<input name="durationMin" type="number" min="30" max="720" value="180" required></label>
      <label>Lugares<input name="slots" type="number" min="1" max="12" value="5" required></label>
      <label>Nivel mínimo<input name="minLevel" type="number" min="1" max="20" value="1" required></label>
      <label>Nivel máximo<input name="maxLevel" type="number" min="1" max="20" value="4" required></label>
      <label class="wide">Descripción (admite Markdown)<textarea name="description" maxlength="4000" required></textarea></label>
      <div class="craft-actions wide"><button type="submit" class="btn-primary">Publicar expedición</button></div>
    </form></details>`;

  const agenda = () => {
    const past = data.when === 'past';
    const all = past ? data.past : data.exps;
    const shown = data.onlyMine && !past ? all.filter((e) => e.mySignup && !['RETIRADO', 'RECHAZADO'].includes(e.mySignup.status)) : all;
    const chip = (when, mineOnly, label) => `<button type="button" data-do="agenda" data-when="${when}" data-mine="${mineOnly}" aria-pressed="${(data.when || 'next') === when && Boolean(data.onlyMine) === Boolean(mineOnly)}">${label}</button>`;
    return `<div class="com-chips" role="group" aria-label="Filtrar expediciones">${chip('next', '', 'Próximas')}${chip('next', '1', 'Anotadas por mí')}${chip('past', '', 'Historial')}</div>`
      + (!all ? skeleton(3, 'row') : shown.length ? list(shown.map(expeditionItem))
        : past ? empty('Todavía no hay historia', 'Las expediciones terminadas quedan acá.')
          : empty(data.onlyMine ? 'No estás anotado en ninguna' : 'No hay expediciones abiertas', data.onlyMine ? 'Mirá las próximas y sumate.' : is('DM') ? 'Publicá la primera y avisá a tu mesa.' : 'Cuando un DM publique una, aparece acá.'));
  };

  function finishForm(id) {
    const e = expeditions.find((x) => x.id === id);
    const present = e.signups.filter((s) => s.status === 'CONFIRMADO');
    $(`finish-${id}`).innerHTML = `<form data-form="finish" data-id="${esc(id)}">
      <ul class="g-list small">${present.map((s) => `<li data-signup="${esc(s.id)}"><span>${esc(s.character.name)}</span>
        <label><input type="checkbox" checked> Asistió</label> <label>XP <input type="number" min="0" max="50000" value="0"></label></li>`).join('') || '<li><span>No hay confirmados.</span></li>'}</ul>
      <div class="g-form"><label class="wide">Resumen de la sesión<textarea name="summary" maxlength="4000" required></textarea></label>
      <div class="craft-actions wide"><button type="submit" class="btn-primary">Finalizar expedición</button></div></div></form>`;
  }

  // ─────────────── Apariencia ───────────────

  const THEMES = { cripta: ['Cripta', 'Carbón y brillo'], pergamino: ['Pergamino', 'Serif y papel'], bosque: ['Bosque', 'Verde y redondeado'], brasa: ['Brasa', 'Fuego y bordes rectos'], arcano: ['Arcano', 'Azul y cristal'] };
  const LAYOUTS = { portada: ['Portada', 'Banner a lo ancho con el título encima'], lado: ['Dividida', 'Texto a un lado, imagen al otro'], centrada: ['Centrada', 'Banner fino y todo al medio'] };
  const look = () => ({ theme: 'cripta', layout: 'portada', tagline: '', about: '', gallery: [], ...com.look });
  const lookFrom = (f) => ({ theme: f.elements.theme.value, layout: f.elements.layout.value, tagline: f.elements.tagline.value, about: f.elements.about.value });
  const img = (src, alt = '') => `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" referrerpolicy="no-referrer">`;
  const md = (text) => window.CriptaMarkdown.render(text, 3);
  // Texto blanco o negro según lo claro que sea el color elegido
  const inkOn = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#14121c' : '#fff'; };

  // El estilo viste la página entera, no cada bloque
  function theme(name, color) {
    document.body.dataset.comTheme = THEMES[name] ? name : 'cripta';
    document.body.style.setProperty('--com', color);
    document.body.style.setProperty('--com-ink', inkOn(color));
  }

  // Cifras de la comunidad: cada una lleva a su sección
  const stats = () => `<ul class="com-stats">${[['miembros', data.people, 'miembro', 'miembros'], ['personajes', data.roster.total, 'personaje', 'personajes'],
    ['campanias', data.camps.length, 'campaña', 'campañas'], ['expediciones', data.exps.length, 'expedición próxima', 'expediciones próximas']]
    .filter(([, n]) => n !== null)
    .map(([to, n, one, many]) => `<li><button type="button" data-do="tab" data-tab="${to}"><b>${n}</b><span>${n === 1 ? one : many}</span></button></li>`).join('')}</ul>`;

  function hero(l = look(), color = com.color || '#7b5ce8', description = com.description) {
    theme(l.theme, color);
    const member = !!com.myRole;
    $('hero').hidden = false;
    $('hero').dataset.layout = LAYOUTS[l.layout] ? l.layout : 'portada';
    $('hero').dataset.banner = com.banner ? 'si' : 'no';
    $('hero').dataset.size = !member || tab === 'inicio' ? 'full' : 'mini';
    $('hero').innerHTML = `
      <div class="com-hero__art" aria-hidden="true">${com.banner ? img(com.banner) : ''}</div>
      <div class="com-hero__copy">
        <span class="com-badge">${com.logo ? img(com.logo) : '<span class="noart noart--crest"></span>'}</span>
        ${member ? `<p class="com-role">Sos ${ROLE[com.myRole]}</p>` : ''}
        <h1>${esc(com.name)}</h1>
        ${l.tagline ? `<p class="com-hero__tag">${esc(l.tagline)}</p>` : ''}
        ${description ? `<div class="com-hero__lead com-md">${md(description)}</div>` : ''}
        <div class="com-hero__actions">${member
          ? `<a class="btn-primary" href="creacion-personaje.html?comunidad=${enc(slug)}">Crear personaje</a>${btn('tab', 'Ver campañas', { tab: 'campanias' })}`
          : btn('join', 'Unirme a la comunidad', {}, 'btn-primary')}${btn('share', 'Copiar enlace', {}, 'com-link')}</div>
        ${member && data.roster ? stats() : ''}
      </div>`;
  }

  // ─────────────── Personajes ───────────────

  const face = (c) => `<span class="com-face" style="--h:${hue(c.name)}"><span class="noart"></span>${c.portrait ? img(c.portrait) : ''}</span>`;
  const charCards = (items, none) => (items.length ? `<ul class="com-grid com-grid--pj">${items.map((c) => `<li><button type="button" data-do="character" data-ref="${esc(c.shortId)}">
      ${face(c)}<strong>${esc(c.name)}</strong><small>${esc([c.race, c.class].filter(Boolean).join(' · '))}</small>
      <small><em>Nivel ${c.level}</em>${c.owner?.username ? ` ${esc(c.owner.username)}` : ''}</small></button></li>`).join('')}</ul>` : `<p class="craft-hint">${none}</p>`);

  // Cada lista pide de a páginas y vuelve a pintar solo sus resultados (el buscador no pierde el foco)
  const page = (all, offset, limit) => ({ items: all.slice(offset, offset + limit), total: all.length });
  const paged = (source) => (params, offset, limit) => api(`${path}/${source}?${new URLSearchParams({ ...params, offset, limit })}`);
  const LISTS = {
    chars: { size: 24, load: paged('characters'), render: (items) => charCards(items, ''), empty: 'Ningún personaje coincide.' },
    members: { size: 30, load: paged('members'), render: (items) => memberRows(items), empty: 'Nadie coincide.' },
    scenes: { size: 12, load: paged('scenes'), render: (items) => sceneCards(items), empty: 'Todavía no hay escenas compartidas.' },
    camps: { size: 9, render: (items) => campaignCards(items), empty: 'Ninguna campaña coincide.',
      load: async (p, offset, limit) => page(data.camps.filter((c) => `${c.name} ${c.dm}`.toLowerCase().includes((p.q || '').toLowerCase())), offset, limit) },
    pending: { size: 8, render: (items) => reviewRows(items), empty: 'No hay nada pendiente.', load: async (p, offset, limit) => page(data.pending, offset, limit) }
  };
  const state = Object.fromEntries(Object.keys(LISTS).map((k) => [k, { params: {}, items: [], total: 0, seq: 0, extra: {} }]));

  async function fetchList(key, more = false) {
    const s = state[key], cfg = LISTS[key], seq = ++s.seq;
    const limit = more ? cfg.size : Math.min(96, Math.max(cfg.size, s.items.length));
    let r;
    try { r = await cfg.load(s.params, more ? s.items.length : 0, limit); } catch (e) { return toast(e.message, 'error'); }
    if (seq !== s.seq) return; // llegó tarde: ya se pidió otra cosa
    s.items = more ? s.items.concat(r.items) : r.items;
    s.total = r.total;
    s.extra = r;
    paint(key);
  }

  function paint(key) {
    const box = document.querySelector(`[data-list="${key}"]`);
    if (!box) return;
    const s = state[key], cfg = LISTS[key];
    box.innerHTML = (s.items.length ? cfg.render(s.items) : `<p class="craft-hint">${cfg.empty}</p>`)
      + (s.total > cfg.size ? `<p class="com-more"><small>${s.items.length} de ${s.total}</small>${s.items.length < s.total ? btn('more', 'Ver más', { key }) : ''}</p>` : '');
    // Filtros que dependen de lo que devuelve la API
    const cls = key === 'chars' && document.querySelector('[data-param="cls"]');
    if (cls && s.extra.classes) cls.innerHTML = `<option value="">Todas las clases</option>${s.extra.classes.map((c) => `<option ${c === s.params.cls ? 'selected' : ''}>${esc(c)}</option>`).join('')}`;
    const chips = key === 'members' && $('roleChips');
    if (chips && s.extra.counts) {
      const all = Object.values(s.extra.counts).reduce((a, b) => a + b, 0);
      chips.innerHTML = [['', 'Todos', all], ...Object.keys(ROLE).filter((r) => s.extra.counts[r]).map((r) => [r, ROLE[r], s.extra.counts[r]])]
        .map(([r, label, n]) => `<button type="button" data-do="role" data-role="${r}" aria-pressed="${(s.params.role || '') === r}">${label} <span>${n}</span></button>`).join('');
    }
  }

  const toolbar = (key, placeholder, more = '') => `<div class="com-toolbar">
      <input type="search" data-search="${key}" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(state[key].params.q || '')}">${more}</div>`;
  const results = (key) => `<div data-list="${key}" aria-live="polite">${skeleton(key === 'members' || key === 'pending' ? 4 : 8, key === 'members' || key === 'pending' ? 'row' : 'card')}</div>`;

  const myCharacters = () => panel('pjTitle', 'Mis personajes', list(mine.map((c) => `<li><span>${sheet(c)} <small>nivel ${c.level} · ${c.xp} XP</small></span> ${statusBadge(c.status)}
      ${['BORRADOR', 'SIN_APROBAR'].includes(c.status) ? btn('submit', 'Enviar a revisión', { ref: c.shortId }, 'btn-primary') : ''}</li>`), 'Todavía no tenés personajes en esta comunidad.')
    + `<div class="craft-actions"><a class="btn-primary" href="creacion-personaje.html?comunidad=${enc(slug)}">Crear personaje</a></div>`);

  const reviewRows = (items) => list(items.map((c) => `<li><span>${sheet(c)} <small>${esc(c.owner.username)} · ${esc(c.race || '')} ${esc(c.class || '')}</small></span>
      ${btn('approve', 'Aprobar', { ref: c.shortId }, 'btn-primary')}${btn('reject', 'Devolver', { ref: c.shortId })}</li>`), '');

  const roster = () => panel('rosTitle', 'Personajes', (is('DM') ? '<p class="craft-hint">Tocá un personaje para darle XP u objetos.</p>' : '')
    + toolbar('chars', 'Buscar por personaje, jugador o código', `<select data-param="cls" data-list-key="chars" aria-label="Clase"><option value="">Todas las clases</option></select>
      <select data-param="sort" data-list-key="chars" aria-label="Orden">${[['', 'Más nuevos'], ['nivel', 'Más nivel'], ['nombre', 'Nombre']].map(([v, l]) => `<option value="${v}" ${v === (state.chars.params.sort || '') ? 'selected' : ''}>${l}</option>`).join('')}</select>`)
    + results('chars'));

  // Armas, armaduras y escudo del SRD (la misma lista que valida la API)
  const giveItem = (ref) => {
    const C = window.CriptaCatalog;
    const group = (label, items) => `<optgroup label="${label}">${items.map((x) => `<option value="srd-${esc(x.id)}">${esc(x.name)}</option>`).join('')}</optgroup>`;
    return `<details class="com-new"><summary>Dar un objeto</summary><form class="g-inline" data-form="item">
      <input type="hidden" name="ref" value="${esc(ref)}">
      <select name="slug" aria-label="Objeto">${group('Armas', C.WEAPONS)}${group('Armaduras', [...C.ARMORS, C.SHIELD])}</select>
      <input name="quantity" type="number" min="1" max="100" value="1" required aria-label="Cantidad">
      <input name="reason" maxlength="200" placeholder="Motivo" required><button type="submit" class="btn-secondary">Dar objeto</button></form></details>`;
  };

  // ─────────────── Campañas ───────────────

  const campaignCards = (items) => `<ul class="com-grid com-grid--camp">${items.map((c) => {
    const inner = `<span class="com-cover" style="--h:${hue(c.name)}"><span class="noart noart--crest" aria-hidden="true"></span>${c.cover ? img(c.cover) : ''}<strong>${esc(c.name)}</strong></span>
      <small>DM ${esc(c.dm)} · ${c.players} ${c.players === 1 ? 'jugador' : 'jugadores'}</small>
      ${c.description ? `<small class="com-clamp">${esc(c.description)}</small>` : ''}<small class="com-cta">${c.joined ? 'Entrar →' : 'Pedile la invitación al DM'}</small>`;
    return `<li>${c.joined ? `<a href="campanas.html?c=${enc(c.shortId)}">${inner}</a>` : `<div>${inner}</div>`}</li>`;
  }).join('')}</ul>`;

  const newCampaign = () => `<details class="com-new"><summary>Nueva campaña</summary><form class="g-inline" data-form="campaign">
      <input name="name" minlength="3" maxlength="80" placeholder="Nombre" required aria-label="Nombre de la campaña">
      <button type="submit" class="btn-secondary">Crear campaña</button></form></details>`;

  // ─────────────── Administración ───────────────

  const ROLE_HELP = {
    PLAYER: 'Crea personajes, se anota a expediciones y entra a campañas.',
    DM: 'Además aprueba personajes, publica expediciones, da XP y comparte mapas.',
    DM_AVANZADO: 'DM que también crea objetos, rasgos y criaturas propias.',
    ADMIN: 'Además cambia la apariencia, invita y maneja roles.'
  };
  const avatar = (m) => `<span class="com-avatar" style="--h:${hue(m.username)}"><span class="noart"></span>${m.avatar && /^https:/.test(m.avatar) ? img(m.avatar) : ''}</span>`;
  const memberRows = (items) => `<ul class="com-people">${items.map((m) => `<li><button type="button" data-do="person" data-user="${esc(m.id)}">
      ${avatar(m)}<strong>${esc(m.username)}</strong><span>${m.status === 'EXPULSADO' ? 'Expulsado' : ROLE[m.role]}</span></button></li>`).join('')}</ul>`;

  const peoplePanel = () => panel('memTitle', 'Miembros', toolbar('members', 'Buscar por nombre') + '<div class="com-chips" id="roleChips"></div>' + results('members'));

  // Vista previa de la planta baja: mapa de fondo, zonas, paredes, puertas, teleports y fichas
  function scenePreview(p) {
    const c = p.cell;
    const pts = [...p.walls.flatMap((w) => [w.a, w.b]), ...[...p.pads, ...p.things, ...p.tokens].map((t) => [t.x, t.y]), ...p.zones.flatMap((z) => [[z.x, z.y], [z.x + z.w, z.y + z.h]])];
    if (p.map) pts.push([p.map.x, p.map.y], [p.map.x + p.map.w, p.map.y + p.map.h]);
    if (!pts.length) pts.push([0, 0], [c * 10, c * 7]);
    const x = Math.min(...pts.map((q) => q[0])) - c / 2, y = Math.min(...pts.map((q) => q[1])) - c / 2;
    const w = Math.max(...pts.map((q) => q[0])) + c / 2 - x, h = Math.max(...pts.map((q) => q[1])) + c / 2 - y;
    const WALL = { wall: '#e8e6f0', door: '#f0a63c', window: '#58b8e8' };
    return `<svg viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="Vista previa de la escena">
      ${p.map?.url ? `<image href="${esc(p.map.url)}" x="${p.map.x}" y="${p.map.y}" width="${p.map.w}" height="${p.map.h}" preserveAspectRatio="none"/>` : ''}
      ${p.zones.map((z) => `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="${esc(z.color || '#8b5cf6')}" fill-opacity="0.25"/>`).join('')}
      ${p.walls.map((l) => `<line x1="${l.a[0]}" y1="${l.a[1]}" x2="${l.b[0]}" y2="${l.b[1]}" stroke="${WALL[l.kind] || WALL.wall}" stroke-width="${Math.max(w / 140, c * 0.14)}" stroke-linecap="round"/>`).join('')}
      ${p.pads.map((t) => `<circle cx="${t.x}" cy="${t.y}" r="${c * 0.4}" fill="none" stroke="#c084fc" stroke-width="${c * 0.16}"/>`).join('')}
      ${p.things.map((t) => `<rect x="${t.x - c * 0.22}" y="${t.y - c * 0.22}" width="${c * 0.44}" height="${c * 0.44}" fill="#ffd35c"/>`).join('')}
      ${p.tokens.map((t) => `<circle cx="${t.x}" cy="${t.y}" r="${(t.w || c * t.size) * 0.42}" fill="${esc(t.color)}" stroke="#fff" stroke-width="${c * 0.05}"/>`).join('')}
    </svg>`;
  }

  const count = (n, one, many) => (n ? `${n} ${n === 1 ? one : many}` : '');
  const sceneStats = (s) => [s.floors > 1 ? `${s.floors} pisos` : '', count(s.walls, 'pared', 'paredes'), count(s.doors, 'puerta', 'puertas'),
    count(s.pads / 2, 'teleport', 'teleports'), count(s.tokens, 'ficha', 'fichas'), count(s.things, 'interacción', 'interacciones'), count(s.zones, 'zona', 'zonas')].filter(Boolean).join(' · ') || 'Solo el mapa';

  const sceneCards = (items) => `<ul class="com-grid com-grid--map">${items.map((m) => `<li><button type="button" data-do="scene" data-id="${esc(m.id)}">
      <span class="com-cover">${scenePreview(m.preview)}</span><strong>${esc(m.name)}</strong><small>${esc(sceneStats(m.stats))}</small><small>${esc([m.author, m.tags].filter(Boolean).join(' · '))}</small></button></li>`).join('')}</ul>`;

  const options = (items) => items.map((c) => `<option value="${esc(c.shortId)}">${esc(c.name)}</option>`).join('');
  const myTables = () => data.camps.filter((c) => c.canRun);

  const scenesPanel = () => panel('sceTitle', 'Escenas compartidas', `<p class="craft-hint">Armá la escena en el tablero de una campaña tuya (mapa, paredes, puertas, teleports, fichas) y compartila. Otro DM suma una copia a su tablero. Los personajes de los jugadores no se copian.</p>`
    + toolbar('scenes', 'Buscar por nombre, etiqueta o autor')
    + (myTables().length ? `<details class="com-new com-upload" id="shareScene"><summary>Compartir una escena mía</summary><form class="com-fields" data-form="share">
        <label class="com-field">Campaña<select name="campaign" data-tables required>${options(myTables())}</select></label>
        <label class="com-field">Sala del tablero<select name="scene" id="shareRoom" required></select></label>
        <label class="com-field">Nombre<input name="name" maxlength="60" placeholder="Se usa el de la sala"></label>
        <label class="com-field">Etiquetas<input name="tags" maxlength="60" placeholder="bosque, emboscada, nivel 3"></label>
        <p class="craft-hint" id="roomInfo"></p>
        <div class="com-row"><button type="submit" class="btn-primary">Compartir escena</button></div></form></details>`
      : '<p class="craft-hint">Para compartir una escena necesitás dirigir una campaña de esta comunidad.</p>')
    + results('scenes'));

  // Las salas del tablero de la campaña elegida
  async function loadRooms(form) {
    const sel = form.elements.scene, campaign = form.elements.campaign.value;
    sel.innerHTML = '<option value="">Cargando…</option>';
    try {
      const rooms = await api(`${path}/table-scenes/${enc(campaign)}`);
      if (form.elements.campaign.value !== campaign) return;
      sel.innerHTML = rooms.map((r) => `<option value="${esc(r.id)}" data-info="${esc(sceneStats(r.stats))}">${esc(r.name)}</option>`).join('');
      $('roomInfo').textContent = sel.selectedOptions[0]?.dataset.info || '';
    } catch (e) { sel.innerHTML = ''; toast(e.message, 'error'); }
  }

  function openModal(html) {
    const m = $('modal');
    m.innerHTML = `<div class="com-modal__body"><button type="button" class="com-modal__close" data-do="close" aria-label="Cerrar">×</button>${html}</div>`;
    if (!m.open) m.showModal();
  }

  function characterModal(c) {
    openModal(`<div class="com-modal__head">${face(c)}<div><h2>${esc(c.name)}</h2>
        <p>${esc([c.race, c.class, c.background].filter(Boolean).join(' · '))}</p>
        <p>Nivel ${c.level} · ${c.xp} XP · ${esc(c.owner.username)} · ${esc(c.shortId)}</p></div></div>
      <div class="com-row"><a class="btn-primary" href="ficha.html?pj=${enc(c.shortId)}">Ver ficha completa</a></div>
      ${is('DM') ? `<details class="com-new"><summary>Dar XP</summary><form class="g-inline" data-form="xp"><input type="hidden" name="ref" value="${esc(c.shortId)}">
          <input name="amount" type="number" min="1" placeholder="XP" required aria-label="XP">
          <input name="reason" maxlength="200" placeholder="Motivo" required><button type="submit" class="btn-secondary">Dar XP</button></form></details>${giveItem(c.shortId)}` : ''}`);
  }

  async function personModal(m) {
    const locked = m.role === 'OWNER' || (m.role === 'ADMIN' && !is('OWNER'));
    const roles = ['PLAYER', 'DM', 'DM_AVANZADO', ...(is('OWNER') ? ['ADMIN'] : [])];
    openModal(`<div class="com-modal__head">${avatar(m)}<div><h2>${esc(m.username)}</h2><p>${ROLE[m.role]} · desde ${esc(new Date(m.joinedAt).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }))}</p></div></div>
      ${is('ADMIN') && !locked ? `<form data-form="role" data-user="${esc(m.id)}"><h3>Rol</h3>
          ${roles.map((r) => `<label class="com-roleopt"><input type="radio" name="role" value="${r}" ${r === m.role ? 'checked' : ''}><span><strong>${ROLE[r]}</strong><small>${ROLE_HELP[r]}</small></span></label>`).join('')}
          <div class="com-row"><button type="submit" class="btn-primary">Guardar rol</button>
          ${btn('member', m.status === 'EXPULSADO' ? 'Readmitir' : 'Expulsar', { user: m.id, status: m.status === 'EXPULSADO' ? 'ACTIVO' : 'EXPULSADO' }, 'com-link')}</div></form>` : ''}
      <h3>Personajes</h3><div id="personChars"><p class="craft-hint">Cargando…</p></div>`);
    try {
      const r = await api(`${path}/characters?owner=${enc(m.id)}&limit=12`);
      const box = $('personChars');
      if (box) box.innerHTML = r.items.length ? `<ul class="g-list">${r.items.map((c) => `<li><span>${sheet(c)} <small>${esc(c.class || '')} · nivel ${c.level}</small></span></li>`).join('')}</ul>` : '<p class="craft-hint">Todavía no tiene personajes aprobados.</p>';
    } catch (e) { toast(e.message, 'error'); }
  }

  // ─────────────── Secciones ───────────────

  const about = () => {
    const l = look();
    return (l.about ? panel('aboutTitle', 'Sobre nosotros', `<div class="com-md">${md(l.about)}</div>`) : '')
      + (l.gallery.length ? `<ul class="com-gallery">${l.gallery.map((g, i) => `<li><button type="button" data-do="lightbox" data-i="${i}" aria-label="Ampliar foto ${i + 1}">${img(g, `Foto ${i + 1} de ${com.name}`)}</button></li>`).join('')}</ul>` : '');
  };
  const nextUp = () => {
    const e = data.exps.find((x) => new Date(x.startsAt) > Date.now());
    if (!e) return '';
    return `<section class="com-next" aria-label="Próxima expedición"><div><p>Próxima expedición, ${esc(until(e.startsAt))}</p><h2>${esc(e.title)}</h2>
      <p class="com-meta"><span>${esc(fmtDateTime(e.startsAt))}</span><span>Nivel ${e.minLevel} a ${e.maxLevel}</span><span>${e.confirmedCount} de ${e.slots} lugares</span></p></div>
      ${btn('tab', 'Ver y anotarme', { tab: 'expediciones' }, 'btn-primary')}</section>`;
  };
  const more = (to, label) => `<div class="craft-actions">${btn('tab', label, { tab: to })}</div>`;

  const SWATCHES = ['#7b5ce8', '#3b82f6', '#2e8b57', '#d97a2b', '#c0392b', '#b8457a', '#b08d3c'];
  let draft = null; // cambios de apariencia sin guardar (sobreviven a subir una imagen)

  const choices = (name, map, current) => `<div class="com-choices">${Object.entries(map).map(([k, [label, hint]]) => `<label class="com-choice" data-kind="${name}" data-value="${k}" title="${esc(hint)}">
      <input type="radio" name="${name}" value="${k}" ${k === current ? 'checked' : ''}><span class="com-choice__demo" aria-hidden="true"><i></i><i></i><i></i></span><span>${label}</span></label>`).join('')}</div>`;

  const TOOLS = { bold: ['B', 'Negrita'], italic: ['I', 'Cursiva'], title: ['Título', 'Título'], list: ['Lista', 'Lista'], link: ['Enlace', 'Enlace'] };
  const editor = (name, label, value, max, rows) => `<div class="com-editor">
      <div class="com-editor__bar"><label for="ed-${name}">${label}</label><span>${Object.entries(TOOLS).map(([k, [text, title]]) => `<button type="button" data-do="fmt" data-md="${k}" title="${title}" aria-label="${title}">${text}</button>`).join('')}
        <button type="button" data-do="mdview" aria-pressed="false">Vista previa</button></span></div>
      <textarea id="ed-${name}" name="${name}" rows="${rows}" maxlength="${max}">${esc(value || '')}</textarea>
      <div class="com-editor__preview com-md" hidden></div></div>`;

  const block = (id, title, hint, body) => `<section class="com-set" id="adm-${id}"><header><h2>${title}</h2>${hint ? `<p>${hint}</p>` : ''}</header><div>${body}</div></section>`;
  const picture = (kind, src, label) => `<figure class="com-photo com-photo--${kind}">
      <label>${src ? img(src, label) : `<span>+ ${label}</span>`}<input type="file" data-photo="${kind}" accept="image/png,image/jpeg,image/webp" aria-label="${src ? 'Cambiar' : 'Subir'} ${label.toLowerCase()}"></label>
      <figcaption>${label}${src ? ` · ${btn(kind === 'logo' ? 'nologo' : 'nobanner', 'Quitar', {}, 'com-link')}` : ''}</figcaption></figure>`;

  // El bot de la comunidad: añadirlo, vincularlo y ajustarlo. Los canales y roles los informa el bot.
  // La configuración del bot tiene su propia página; acá va el estado y el acceso
  function discordPanel() {
    const bot = data.discord;
    if (!bot) return '<p class="craft-hint">No se pudo cargar el estado del bot.</p>';
    const state = bot.link ? `Conectado a <b>${esc(bot.link.guildName || 'tu servidor')}</b>.` : 'Todavía no está en ningún servidor.';
    return `<p>${state}</p><div class="com-row"><a class="btn-primary" href="bot.html?c=${enc(slug)}">Configurar el bot</a></div>`;
  }

  const LIMITS = { members: 'Miembros', openExpeditions: 'Expediciones abiertas', scenes: 'Escenas compartidas', reviews: 'Revisiones de ficha este mes' };
  const day = (iso) => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
  const perks = (p) => [`${p.members} miembros`, `${p.openExpeditions} expediciones abiertas a la vez`, `${p.scenes} escenas compartidas`, `${p.gallery} fotos de portada`,
    `${p.reviews} revisiones de ficha por mes`, ...(EXTRAS[p.id] || [])];
  // Lo que suma cada plan en el bot (los topes los aplica la API: lib/communityGame.js)
  const EXTRAS = {
    libre: ['Anuncios y recordatorios del bot', 'Monedas, /dar y expediciones desde Discord'],
    grupo: ['Mensajes propios y resumen semanal', 'Moneda y nombres a tu gusto', 'Paneles de trabajar y buscar partida', 'Bóveda, 3 cofres y 100 objetos'],
    comunidad: ['Todo lo del bot de Grupo', 'Ficha a medida: campos, color y privacidad', 'Tienda en Discord', 'Aprobación y puntaje de DMs', '6 cofres y 500 objetos'],
    reino: ['Todo lo del bot de Comunidad', '10 cofres y 1000 objetos']
  };

  // Quien es dueño conecta su Patreon una vez y elige en qué comunidad vale
  function patreonRow({ patreon, plan }) {
    if (!patreon?.enabled || !is('OWNER') || plan === 'global') return '';
    if (patreon.here && patreon.paying) return '<p class="craft-hint">Esta comunidad se renueva sola con tu Patreon.</p>';
    if (patreon.paying) return '<div class="com-row"><button type="button" class="btn-primary" data-do="patreonPlan">Usar mi Patreon acá</button></div><p class="craft-hint">Cubre una comunidad a la vez: si ya lo usás en otra, esa vuelve a Libre.</p>';
    return '<div class="com-row"><button type="button" class="btn-secondary" data-do="patreonConnect">Conectar Patreon</button></div><p class="craft-hint">Después de suscribirte, conectá tu cuenta para activar el plan.</p>';
  }

  function planPanel() {
    const p = data.plan;
    if (!p) return '<p class="craft-hint">No se pudo cargar el plan.</p>';
    const names = Object.fromEntries(p.catalog.map((c) => [c.id, c.name]));
    const current = names[p.plan] || 'Sin límites';
    const lapsed = p.plan === 'libre' && p.paidPlan !== 'libre' && p.until;
    const meters = Object.entries(LIMITS).map(([k, label]) => {
      const max = p.limits[k], used = p.usage[k];
      return `<li><span>${label}</span><span class="com-meter" aria-hidden="true"><i style="width:${max ? Math.min(100, (used / max) * 100) : 0}%"></i></span><span>${used}${max ? ` de ${max}` : ''}</span></li>`;
    }).join('');
    const offer = p.plan === 'global' ? '' : `<div class="com-plans">${p.catalog.map((c) => `<article ${c.id === p.plan ? 'aria-current="true"' : ''}>
        <h3>${esc(c.name)}</h3><p class="com-price">${c.id === 'libre' ? 'Gratis' : esc(c.price || 'Precio a definir')}</p>
        <ul>${perks(c).map((x) => `<li>${x}</li>`).join('')}</ul>
        ${c.id === p.plan ? '<p class="craft-hint">Tu plan actual</p>' : c.id === 'libre' ? '' : c.checkoutUrl
    ? `<a class="btn-secondary" href="${esc(c.checkoutUrl)}" target="_blank" rel="noopener">Contratar ${esc(c.name)}</a>`
    : '<p class="craft-hint">Todavía no se puede contratar desde la web.</p>'}</article>`).join('')}</div>`;
    const manual = data.platformAdmin && p.plan !== 'global' ? `<form class="com-row com-manual" data-form="plan">
        <label>Plan<select name="plan">${p.catalog.map((c) => `<option value="${c.id}" ${c.id === p.plan ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label>Meses<input name="months" type="number" min="1" max="24" value="1"></label>
        <button type="submit" class="btn-secondary">Activar a mano</button></form>` : '';
    const history = p.payments.length ? `<h3>Movimientos</h3><ul class="g-list small">${p.payments.map((m) => `<li><span>${esc(names[m.plan] || m.plan)}${m.months ? ` · ${m.months} ${m.months === 1 ? 'mes' : 'meses'}` : ''}
        <small>${esc(day(m.createdAt))} · ${m.provider === 'manual' ? 'activado por Cripta20' : m.provider === 'patreon' ? 'por Patreon' : esc(m.provider)}</small></span></li>`).join('')}</ul>` : '';
    return `<p class="com-linked"><b>${esc(current)}</b> ${p.plan !== 'libre' && p.until ? `<small>Hasta el ${esc(day(p.until))}</small>` : ''}</p>
      ${lapsed ? `<p class="com-warn" role="status">Tu plan venció el ${esc(day(p.until))}. No se borró nada; los extras están en pausa.</p>` : ''}
      <ul class="com-usage">${meters}</ul>${offer}${patreonRow(p)}${manual}${history}`;
  }

  const inviteUrl = (code) => new URL(`comunidades.html?invitacion=${enc(code)}`, location.href).href;
  const inviteList = () => (data.invites?.length ? `<h3>Enlaces activos</h3><ul class="g-list small">${data.invites.map((i) => `<li>
      <span>…${esc(i.code.slice(-5))} <small>${i.uses} ${i.uses === 1 ? 'uso' : 'usos'}${i.maxUses ? ` de ${i.maxUses}` : ''} · vence ${esc(fmtDateTime(i.expiresAt))}</small></span>
      <span class="com-tools">${copyBtn(inviteUrl(i.code), 'Copiar enlace')}${btn('revoke', 'Anular', { id: i.id }, 'com-link')}</span></li>`).join('')}</ul>` : '');

  // Lo que le falta a una comunidad nueva para que la gente pueda jugar. Se va solo al completarlo.
  function firstSteps() {
    const bot = data.discord?.link;
    const steps = [
      ['textos', 'Contá de qué va tu mesa', !!(com.description || look().about)],
      ['discord', 'Sumá el bot a tu servidor', !!bot],
      ['discord', 'Elegí el canal de anuncios', !!bot?.settings.announceChannelId],
      ['invitar', 'Invitá a tu gente', data.people > 1],
      [null, 'Publicá la primera expedición', data.exps.length > 0]
    ];
    const done = steps.filter(([, , ok]) => ok).length;
    if (done === steps.length) return '';
    return `<section class="com-first" aria-labelledby="firstTitle"><h2 id="firstTitle">Primeros pasos <small>${done} de ${steps.length}</small></h2>
      <ul>${steps.map(([to, label, ok]) => `<li class="${ok ? 'is-done' : ''}"><span aria-hidden="true">${ok ? '✓' : '○'}</span>
        ${ok ? `<span>${label}<em class="com-sr"> (listo)</em></span>` : to === 'discord' ? `<a class="com-link" href="bot.html?c=${enc(slug)}${label.includes('anuncios') ? '#anuncios' : ''}">${label} →</a>` : to ? btn('jump', label, { to }, 'com-link') : btn('tab', label, { tab: 'expediciones' }, 'com-link')}</li>`).join('')}</ul></section>`;
  }

  function admin() {
    const l = look();
    const color = com.color || '#7b5ce8';
    const index = [['imagenes', 'Imágenes'], ['estilo', 'Estilo'], ['textos', 'Textos'], ['invitar', 'Invitar'], ['discord', 'Discord'], ['plan', 'Plan'], ['datos', 'Acceso'], ...(is('OWNER') ? [['riesgo', 'Borrar']] : [])];
    return `<div class="com-admin">
      <nav class="com-index" aria-label="Apartados de administración">${index.map(([to, label]) => btn('jump', label, { to }, 'com-link')).join('')}</nav>
      <div class="com-sets">
      ${firstSteps()}
      ${block('imagenes', 'Imágenes', 'Tocá una para cambiarla. Se guardan al instante.', `
        <div class="com-photos">${picture('banner', com.banner, 'Banner')}${picture('logo', com.logo, 'Logo')}</div>
        <h3>Fotos de la portada <small>${l.gallery.length} de 4</small></h3>
        <div class="com-shots">${l.gallery.map((g, i) => `<figure>${img(g, `Foto ${i + 1}`)}<figcaption>${btn('nophoto', 'Quitar', { i }, 'com-link')}</figcaption></figure>`).join('')}
          ${l.gallery.length < 4 ? '<label class="com-add"><span>+ Agregar foto</span><input type="file" data-photo="gallery" accept="image/png,image/jpeg,image/webp" aria-label="Agregar foto"></label>' : ''}</div>`)}
      <form data-form="look">
        ${block('estilo', 'Estilo', 'La vista de arriba cambia mientras elegís.', `
          <h3>Ambiente</h3>${choices('theme', THEMES, l.theme)}
          <h3>Portada</h3>${choices('layout', LAYOUTS, l.layout)}
          <h3>Color</h3>
          <div class="com-swatches">${SWATCHES.map((c) => `<button type="button" data-do="swatch" data-color="${c}" style="--sw:${c}" aria-label="Color ${c}" aria-pressed="${c === color}"></button>`).join('')}
            <label title="Otro color"><input name="color" type="color" value="${esc(color)}" aria-label="Otro color"></label></div>`)}
        ${block('textos', 'Textos', 'La descripción y la presentación admiten Markdown.', `
          <label class="com-field">Frase de portada<input name="tagline" maxlength="90" value="${esc(l.tagline)}" placeholder="Ej.: Cada semana, una mesa nueva"></label>
          ${editor('description', 'Descripción', com.description, 2000, 4)}
          ${editor('about', 'Sobre nosotros', l.about, 1500, 8)}`)}
        <div class="com-save"><span id="dirty">Todo guardado</span><button type="submit" class="btn-primary">Guardar cambios</button></div>
      </form>
      ${block('invitar', 'Invitar', 'El enlace dura 7 días.', `<div class="com-row">${btn('invite', 'Crear enlace de invitación')}</div><p id="inviteOut" class="craft-hint"></p>${inviteList()}`)}
      ${block('discord', 'Bot de Discord', 'Sumá el bot a tu servidor y decidí qué hace ahí.', discordPanel())}
      ${block('plan', 'Plan', 'Lo que entra en tu comunidad. Lo paga la comunidad, no cada jugador.', planPanel())}
      ${block('datos', 'Acceso', 'Nombre y quién puede entrar.', `<form class="com-fields" data-form="settings">
          <label class="com-field">Nombre<input name="name" maxlength="60" minlength="3" required value="${esc(com.name)}"></label>
          <label class="com-field">Quién puede entrar<select name="visibility">
            <option value="PRIVADA" ${com.visibility === 'PRIVADA' ? 'selected' : ''}>Solo con invitación</option>
            <option value="PUBLICA" ${com.visibility === 'PUBLICA' ? 'selected' : ''}>Cualquiera con el enlace</option></select></label>
          <div class="com-row"><button type="submit" class="btn-secondary">Guardar acceso</button></div></form>`)}
      ${is('OWNER') ? block('riesgo', 'Borrar comunidad', 'No se puede deshacer. Los personajes dejan de estar en ella.', `<div class="com-row">${btn('delete', 'Borrar comunidad', {}, 'btn-danger')}</div>`) : ''}
      </div></div>`;
  }

  // Marca los cambios sin guardar y los muestra arriba
  function preview(f) {
    const color = f.elements.color.value;
    draft = { ...lookFrom(f), color, description: f.elements.description.value };
    hero({ ...look(), ...lookFrom(f) }, color, draft.description);
    f.querySelectorAll('[data-color]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === color)));
    $('dirty').textContent = 'Tenés cambios sin guardar';
    f.querySelector('.com-save').dataset.dirty = 'si';
  }

  function restoreDraft() {
    const f = document.querySelector('[data-form="look"]');
    if (!f || !draft) return;
    for (const [k, v] of Object.entries(draft)) if (f.elements[k]) f.elements[k].value = v;
    preview(f);
  }

  // Botones del editor: envuelven la selección o marcan la línea
  function format(el, kind) {
    const area = el.closest('.com-editor').querySelector('textarea');
    const { selectionStart: a, selectionEnd: b, value } = area;
    const sel = value.slice(a, b);
    const line = value.lastIndexOf('\n', a - 1) + 1;
    if (kind === 'title' || kind === 'list') area.setRangeText(kind === 'title' ? '## ' : '- ', line, line, 'end');
    else {
      const [pre, post, empty] = { bold: ['**', '**', 'texto'], italic: ['*', '*', 'texto'], link: ['[', '](https://)', 'enlace'] }[kind];
      area.setRangeText(pre + (sel || empty) + post, a, b, 'select');
    }
    area.focus();
    area.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function sceneModal(m) {
    openModal(`<h2>${esc(m.name)}</h2><p>${esc([m.author, m.tags].filter(Boolean).join(' · '))}</p>
      <div class="com-modal__map">${scenePreview(m.preview)}</div><p>${esc(sceneStats(m.stats))}</p>
      ${myTables().length ? `<form class="g-inline" data-form="usescene" data-id="${esc(m.id)}"><select name="campaign" aria-label="Campaña">${options(myTables())}</select>
          <button type="submit" class="btn-primary">Sumar a su tablero</button></form>` : '<p class="craft-hint">Para usarla necesitás dirigir una campaña de esta comunidad.</p>'}
      ${m.canDelete ? `<div class="com-row">${btn('delscene', 'Dejar de compartir', { id: m.id }, 'com-link')}</div>` : ''}`);
  }

  // La enciclopedia de la comunidad vive en su propia página; acá, lo último y las puertas
  function worldPanel() {
    const link = (page, extra = '') => `${page}?c=${enc(slug)}${extra}`;
    const arts = data.world?.articles || [];
    const last = arts.filter((a) => a.published).sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt))).slice(0, 6);
    return panel('worldTitle', 'Mundo', `<p class="craft-hint">Lugares, personajes, facciones e historias de la comunidad, enlazados entre sí. Los DMs pueden guardar secretos que los jugadores no ven.</p>`
      + (last.length ? list(last.map((a) => `<li><a href="${esc(link('blog.html', `&p=${enc(a.slug)}`))}">${esc(a.title)}</a><span>${esc(a.excerpt || '')}</span></li>`)) : empty('El mundo está en blanco', 'Todavía no hay artículos publicados.'))
      + `<div class="craft-actions"><a class="btn-primary" href="${link('blog.html')}">Abrir la enciclopedia${arts.length ? ` (${arts.length})` : ''}</a>${is('DM') ? `<a class="btn-secondary" href="${link('blog-editor.html')}">Escribir un artículo</a>` : ''}</div>`);
  }

  // ─────────────── Contenido: qué se puede elegir en la comunidad ───────────────
  const KIND = { spell: 'Conjuros', race: 'Razas', class: 'Clases', subclass: 'Subclases', background: 'Trasfondos', feat: 'Dotes' };
  const STATE = { aceptado: 'Aceptado', vetado: 'Vetado', exclusivo: 'Exclusivo' };
  const cont = { kind: 'spell', q: '', state: '', picked: new Set() };
  const MAX_ROWS = 100;
  const stateOf = (key) => data.content.rules[`${cont.kind}:${key}`]?.s || 'aceptado';
  const found = () => {
    const q = cont.q.trim().toLowerCase();
    return data.content.catalog[cont.kind].filter((x) => (!q || x.name.toLowerCase().includes(q) || x.book.toLowerCase().includes(q)) && (!cont.state || stateOf(x.key) === cont.state));
  };
  function contentRows() {
    const all = found();
    if (!all.length) return '<p class="craft-hint">Nada con ese filtro.</p>';
    const names = Object.fromEntries(data.content.members.map((m) => [m.id, m.username]));
    return `<ul class="com-content">${all.slice(0, MAX_ROWS).map((x) => {
      const r = data.content.rules[`${cont.kind}:${x.key}`];
      const who = r?.s === 'exclusivo' ? ` · ${(r.u || []).map((id) => names[id]).filter(Boolean).join(', ') || 'nadie todavía'}` : '';
      return `<li><label><input type="checkbox" data-pick value="${esc(x.key)}" ${cont.picked.has(x.key) ? 'checked' : ''}><span><strong>${esc(x.name)}</strong><small>${esc(x.book)}</small></span></label>
        <span class="com-state" data-s="${r?.s || 'aceptado'}">${STATE[r?.s || 'aceptado']}${esc(who)}</span></li>`;
    }).join('')}</ul>${all.length > MAX_ROWS ? `<p class="craft-hint">Se muestran ${MAX_ROWS} de ${all.length}. Buscá por nombre o libro para ver el resto.</p>` : ''}`;
  }
  function contentPanel() {
    if (!data.content) return panel('conTitle', 'Contenido', '<p class="craft-hint">No se pudo cargar. Recargá la página.</p>');
    return panel('conTitle', 'Contenido', `<p class="craft-hint">Elegí qué pueden usar los personajes de la comunidad. Todo está aceptado salvo lo que marques como <strong>vetado</strong> (nadie) o <strong>exclusivo</strong> (solo quienes elijas). Los personajes que ya lo tenían lo conservan, y los admins no tienen límite.</p>
      <div class="com-content-bar">
        <label class="com-field">Qué<select data-content="kind">${Object.entries(KIND).map(([k, l]) => `<option value="${k}" ${k === cont.kind ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="com-field">Buscar<input type="search" data-content="q" value="${esc(cont.q)}" placeholder="Nombre o libro"></label>
        <label class="com-field">Estado<select data-content="state"><option value="">Todos</option>${Object.entries(STATE).map(([k, l]) => `<option value="${k}" ${k === cont.state ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="craft-actions com-content-actions">${btn('cpickall', 'Marcar los que se ven')}${btn('cset', 'Aceptar', { status: 'aceptado' })}${btn('cset', 'Vetar', { status: 'vetado' })}${btn('cset', 'Hacer exclusivo', { status: 'exclusivo' })}<span class="craft-hint" id="conCount">${cont.picked.size} marcados</span></div>
      <details class="com-only"><summary>Quiénes pueden usar lo exclusivo</summary><div class="com-only__list">${data.content.members.map((m) => `<label><input type="checkbox" data-only value="${esc(m.id)}"> ${esc(m.username)}</label>`).join('') || '<p class="craft-hint">Todavía no hay miembros.</p>'}</div></details>
      <div id="conRows">${contentRows()}</div>`);
  }
  const redrawContent = () => { $('conRows').innerHTML = contentRows(); $('conCount').textContent = `${cont.picked.size} marcados`; };
  async function setContent(status) {
    if (!cont.picked.size) return toast('Marcá primero al menos una opción.');
    const users = [...document.querySelectorAll('[data-only]:checked')].map((el) => el.value);
    const n = cont.picked.size;
    try {
      const r = await api(`${path}/content`, 'PATCH', { items: [...cont.picked].slice(0, 200).map((k) => `${cont.kind}:${k}`), status, users });
      data.content.rules = r.rules;
      cont.picked.clear();
      redrawContent();
      toast(`Listo: ${n} ${n === 1 ? 'opción' : 'opciones'} como «${STATE[status].toLowerCase()}».`);
    } catch (e) { toast(e.message); }
  }

  const TABS = {
    inicio: ['Inicio', () => nextUp() + about()
      + panel('heroesTitle', 'Personajes', charCards(data.roster.items, 'Todavía no hay personajes aprobados. El tuyo puede ser el primero.') + (data.roster.total > data.roster.items.length ? more('personajes', `Ver los ${data.roster.total}`) : more('personajes', 'Buscar personajes')))
      + panel('tablesTitle', 'Campañas', data.camps.length ? campaignCards(data.camps.slice(0, 3)) + more('campanias', 'Ver campañas') : empty('Sin campañas todavía', 'Las mesas de la comunidad se listan acá.', is('DM') ? btn('tab', 'Crear la primera', { tab: 'campanias' }) : ''))],
    personajes: ['Personajes', () => (data.pending?.length ? panel('revTitle', `Por revisar (${data.pending.length})`, results('pending')) : '') + roster() + myCharacters()],
    campanias: ['Campañas', () => panel('camTitle', 'Campañas', (data.camps.length > 6 ? toolbar('camps', 'Buscar campaña o DM') : '') + results('camps') + (is('DM') ? newCampaign() : ''))],
    expediciones: ['Expediciones', () => panel('expTitle', 'Expediciones', agenda() + (is('DM') ? newExpedition() : ''))],
    mundo: ['Mundo', worldPanel],
    escenas: ['Escenas', scenesPanel, 'DM'],
    miembros: ['Miembros', peoplePanel],
    contenido: ['Contenido', contentPanel, 'ADMIN'],
    administrar: ['Administrar', admin, 'ADMIN']
  };

  function show(name) {
    const visible = Object.entries(TABS).filter(([, [, , min]]) => !min || is(min));
    tab = visible.some(([k]) => k === name) ? name : 'inicio';
    history.replaceState(null, '', `#${tab}`);
    $('tabs').hidden = false;
    const badge = { personajes: data.pending?.length, expediciones: data.exps.filter((e) => e.status === 'ABIERTA').length };
    $('tabs').innerHTML = visible.map(([k, [label]]) => `<button type="button" data-do="tab" data-tab="${k}" aria-current="${k === tab ? 'page' : 'false'}">${label}${badge[k] ? `<span class="com-count">${badge[k]}</span>` : ''}</button>`).join('');
    hero();
    $('root').innerHTML = TABS[tab][1]();
    restoreDraft();
    enhance();
    $('tabs').querySelector('[aria-current="page"]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
    document.querySelectorAll('#root [data-list]').forEach((el) => fetchList(el.dataset.list));
    const share = document.querySelector('[data-form="share"]');
    if (share) loadRooms(share);
  }

  // Contador de caracteres y apartado activo del índice de administración
  let spy;
  const tally = (el) => { const out = el.parentElement.querySelector(':scope > .com-tally'); if (out) out.textContent = `${el.value.length} / ${el.maxLength}`; };
  function enhance() {
    document.querySelectorAll('#root textarea[maxlength]').forEach((el) => {
      el.insertAdjacentHTML('afterend', '<span class="com-tally" aria-hidden="true"></span>');
      tally(el);
    });
    spy?.disconnect();
    const links = [...document.querySelectorAll('.com-index [data-to]')];
    if (!links.length) return;
    spy = new IntersectionObserver((seen) => seen.forEach((s) => {
      if (s.isIntersecting) links.forEach((l) => l.toggleAttribute('aria-current', `adm-${l.dataset.to}` === s.target.id));
    }), { rootMargin: '-20% 0px -70% 0px' });
    document.querySelectorAll('.com-set').forEach((s) => spy.observe(s));
  }

  // ─────────────── Carga y acciones ───────────────

  function fail(msg, retry) {
    $('msg').hidden = false;
    $('msg').innerHTML = `<p>${esc(msg)}</p>${retry ? btn('retry', 'Reintentar') : ''}`;
    $('root').innerHTML = '';
  }

  async function load() {
    if (!apiClient.isLoggedIn()) return fail('Iniciá sesión para ver esta comunidad.');
    if (!com) $('root').innerHTML = skeleton(8);
    try { com = await api(path); } catch (e) { return fail(e.message, !e.status || e.status >= 500); }
    $('msg').hidden = true;
    document.title = `${com.name} · Cripta20`;
    if (!com.myRole) {
      hero();
      $('root').innerHTML = about();
      return;
    }
    try {
      const [chars, exps, roster, camps, pending, discord, invites, members, plan, me, world, content] = await Promise.all([

        apiClient.listCharacters(), api('/expeditions?scope=upcoming'), api(`${path}/characters?limit=8`), api(`${path}/campaigns`),
        is('DM') ? api('/characters/review/pending') : null,
        is('ADMIN') ? api(`${path}/discord`).catch(() => null) : null,
        is('ADMIN') ? api(`${path}/invites`).catch(() => null) : null,
        api(`${path}/members?limit=1`).catch(() => null),
        is('ADMIN') ? api(`${path}/plan`).catch(() => null) : null,
        is('ADMIN') ? CriptaUI.getMe().catch(() => null) : null,
        apiClient.get(`/blog/index?community=${enc(slug)}`).catch(() => null),
        is('ADMIN') ? api(`${path}/content`).catch(() => null) : null
      ]);
      mine = chars.filter((c) => c.community?.slug === slug);
      expeditions = exps;
      const people = members?.counts ? Object.values(members.counts).reduce((a, b) => a + b, 0) : null;
      data = { content, world, exps, roster, camps, pending, discord, invites, people, plan, platformAdmin: me?.role === 'ADMIN', when: data.when, onlyMine: data.onlyMine };
      if (data.when === 'past') data.past = await api('/expeditions?scope=past');
      show(tab);
    } catch (e) { fail(e.message, true); }
  }

  // Ejecuta una acción y vuelve a pintar; los errores de la API se muestran tal cual
  async function run(fn, done) {
    try {
      await fn();
      $('modal').close();
      if (done) toast(done);
      await load();
    } catch (e) { toast(e.message, 'error'); }
  }

  const ask = (title, extra = {}) => CriptaUI.confirm({ title, ...extra });

  // Las fotos se recortan al centro y se achican hasta entrar en el límite de la API
  async function shrink(file, width, height) {
    const bmp = await createImageBitmap(file);
    for (let scale = 1; scale > 0.2; scale *= 0.8) {
      const w = Math.round(width * scale), h = Math.round(height * scale);
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const k = Math.max(w / bmp.width, h / bmp.height);
      canvas.getContext('2d').drawImage(bmp, (w - bmp.width * k) / 2, (h - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
      const out = canvas.toDataURL('image/webp', 0.8);
      if (out.length <= (width === 128 ? 60000 : 90000)) return out;
    }
    throw new Error('Esa imagen no se pudo achicar lo suficiente');
  }
  const PHOTO = { banner: [1400, 500], logo: [128, 128], gallery: [900, 600] };

  async function upload(kind, file) {
    let image;
    try { image = await shrink(file, ...PHOTO[kind]); } catch { return toast('No se pudo leer esa imagen', 'error'); }
    await run(() => (kind === 'gallery' ? api(`${path}/gallery`, 'POST', { image }) : api(path, 'PATCH', { [kind]: image })), 'Imagen subida');
  }

  const ACTIONS = {
    close: () => $('modal').close(),
    patreonConnect: async () => {
      try { location.href = (await api(`/patreon/connect?community=${encodeURIComponent(slug)}`)).url; } catch (e) { toast(e.message, 'error'); }
    },
    patreonPlan: () => run(() => api(`${path}/plan/patreon`, 'POST', {}), 'Tu Patreon ahora cubre esta comunidad'),
    retry: () => load(),
    share: () => ACTIONS.copy({ text: location.href.split('#')[0] }),
    agenda: async (d) => {
      data.when = d.when;
      data.onlyMine = Boolean(d.mine);
      show('expediciones');
      if (d.when === 'past' && !data.past) {
        try { data.past = await api('/expeditions?scope=past'); } catch (e) { data.past = []; toast(e.message, 'error'); }
        show('expediciones');
      }
    },
    lightbox: (d) => openModal(`<div class="com-zoom">${img(look().gallery[d.i], `Foto de ${com.name}`)}</div>`),
    more: (d) => fetchList(d.key, true),
    role: (d) => { state.members.params.role = d.role; state.members.items = []; fetchList('members'); },
    character: (d) => { const c = [...state.chars.items, ...data.roster.items].find((x) => x.shortId === d.ref); if (c) characterModal(c); },
    person: (d) => { const m = state.members.items.find((x) => x.id === d.user); if (m) personModal(m); },
    scene: (d) => { const m = state.scenes.items.find((x) => x.id === d.id); if (m) sceneModal(m); },
    delscene: async (d) => {
      $('modal').close();
      const r = await ask('Dejar de compartir la escena', { danger: true, confirmLabel: 'Quitar' });
      if (r.ok) run(() => api(`${path}/scenes/${enc(d.id)}`, 'DELETE'), 'Escena quitada');
    },
    tab: (d) => show(d.tab),
    cset: (d) => setContent(d.status),
    cpickall: () => { found().slice(0, MAX_ROWS).forEach((x) => cont.picked.add(x.key)); redrawContent(); },
    jump: (d) => $(`adm-${d.to}`).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }),
    swatch: (d, el) => { el.form.elements.color.value = d.color; preview(el.form); },
    fmt: (d, el) => format(el, d.md),
    mdview: (d, el) => {
      const box = el.closest('.com-editor');
      const area = box.querySelector('textarea'), out = box.querySelector('.com-editor__preview');
      const on = out.hidden;
      out.innerHTML = md(area.value) || '<p>Nada para mostrar.</p>';
      out.hidden = !on;
      area.hidden = on;
      el.setAttribute('aria-pressed', String(on));
      el.textContent = on ? 'Seguir escribiendo' : 'Vista previa';
    },
    nobanner: () => run(() => api(path, 'PATCH', { banner: null }), 'Banner quitado'),
    nophoto: (d) => run(() => api(`${path}/gallery/${enc(d.i)}`, 'DELETE'), 'Foto quitada'),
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
      $('modal').close();
      const r = d.status === 'EXPULSADO' ? await ask('Expulsar de la comunidad', { danger: true, confirmLabel: 'Expulsar' }) : { ok: true };
      if (r.ok) run(() => api(`${path}/members/${enc(d.user)}`, 'PATCH', { status: d.status }));
    },
    invite: async () => {
      try {
        const i = await api(`${path}/invites`, 'POST', {});
        const url = inviteUrl(i.code);
        await load();
        $('inviteOut').innerHTML = `<span class="com-code" style="font-size:1rem">${esc(url)}</span> ${copyBtn(url)}`;
      } catch (e) { toast(e.message, 'error'); }
    },
    copy: async (d) => {
      try { await navigator.clipboard.writeText(d.text); toast('Copiado'); } catch { toast('No se pudo copiar: seleccionalo a mano', 'error'); }
    },
    revoke: (d) => run(() => api(`${path}/invites/${enc(d.id)}`, 'DELETE'), 'Enlace anulado'),
    ics: (d) => { const e = expeditions.find((x) => x.id === d.id); if (e) calendarFile(e); },
    repeat: (d) => { const e = expeditions.find((x) => x.id === d.id); if (e) repeatExpedition(e); },
    delete: async () => {
      const r = await ask('Borrar la comunidad', { body: `${com.name} deja de estar disponible para todos sus miembros.`, danger: true, confirmLabel: 'Borrar' });
      if (!r.ok) return;
      try { await api(path, 'DELETE'); location.href = 'comunidades.html'; } catch (e) { toast(e.message, 'error'); }
    }
  };

  const FORMS = {
    role: (f) => run(() => api(`${path}/members/${enc(f.dataset.user)}`, 'PATCH', { role: f.elements.role.value }), 'Rol actualizado'),
    share: (f) => run(async () => {
      await api(`${path}/scenes`, 'POST', Object.fromEntries(new FormData(f)));
      state.scenes.items = [];
    }, 'Escena compartida'),
    usescene: async (f) => {
      try {
        const r = await api(`${path}/scenes/${enc(f.dataset.id)}/use`, 'POST', { campaign: f.elements.campaign.value });
        openModal(`<h2>Escena sumada</h2><p>Está en el tablero como una sala nueva. Los jugadores no la ven hasta que la actives.</p>
          <div class="com-row"><a class="btn-primary" href="tablero.html?c=${enc(r.campaign)}&sala=${enc(r.scene)}">Abrir el tablero en esa sala</a></div>`);
      } catch (e) { toast(e.message, 'error'); }
    },
    expedition: (f) => {
      const d = Object.fromEntries(new FormData(f));
      for (const k of ['durationMin', 'slots', 'minLevel', 'maxLevel']) d[k] = Number(d[k]);
      if (d.minLevel > d.maxLevel) return toast('El nivel mínimo no puede superar al máximo', 'error');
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
    look: (f) => run(async () => {
      await api(path, 'PATCH', { color: f.elements.color.value, description: f.elements.description.value, look: lookFrom(f) });
      draft = null;
    }, 'Cambios guardados'),
    plan: async (f) => {
      const { plan, months } = f.elements;
      const r = await ask('Cambiar el plan a mano', { body: `${com.name} pasa a ${plan.selectedOptions[0].textContent}. Queda anotado en los movimientos.`, confirmLabel: 'Activar' });
      if (r.ok) await run(() => api(`${path}/plan`, 'POST', { plan: plan.value, months: Number(months.value) }), 'Plan actualizado');
    },
    settings: (f) => run(() => api(path, 'PATCH', Object.fromEntries(new FormData(f))), 'Cambios guardados')
  };

  const pageEl = document.querySelector('.com-page');
  pageEl.addEventListener('click', (e) => {
    if (e.target === $('modal')) return $('modal').close(); // clic fuera de la ventana
    const el = e.target.closest('[data-do]');
    if (el) ACTIONS[el.dataset.do](el.dataset, el);
  });
  let typing;
  pageEl.addEventListener('input', (e) => {
    if (e.target.matches('[data-content="q"]')) { cont.q = e.target.value; return redrawContent(); }
    if (e.target.matches('textarea[maxlength]')) tally(e.target);
    const f = e.target.closest('[data-form="look"]');
    if (f) return preview(f);
    const key = e.target.dataset.search;
    if (!key) return;
    clearTimeout(typing);
    typing = setTimeout(() => { state[key].params.q = e.target.value.trim(); state[key].items = []; fetchList(key); }, 250);
  });
  pageEl.addEventListener('change', (e) => {
    if (e.target.matches('[data-pick]')) {
      cont.picked[e.target.checked ? 'add' : 'delete'](e.target.value);
      return void ($('conCount').textContent = `${cont.picked.size} marcados`);
    }
    if (e.target.matches('[data-content="kind"]')) { cont.kind = e.target.value; cont.picked.clear(); return redrawContent(); }
    if (e.target.matches('[data-content="state"]')) { cont.state = e.target.value; return redrawContent(); }
    if (e.target.matches('[data-photo]') && e.target.files[0]) return upload(e.target.dataset.photo, e.target.files[0]);
    const { param, listKey } = e.target.dataset;
    if (param) { state[listKey].params[param] = e.target.value; state[listKey].items = []; fetchList(listKey); }
    if (e.target.matches('[data-tables]')) loadRooms(e.target.form);
    if (e.target.id === 'shareRoom') $('roomInfo').textContent = e.target.selectedOptions[0]?.dataset.info || '';
  });
  pageEl.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-form]');
    if (!f) return;
    e.preventDefault();
    if (f.dataset.busy) return; // evita publicar o guardar dos veces
    const button = e.submitter;
    f.dataset.busy = '1';
    if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
    Promise.resolve(FORMS[f.dataset.form](f)).finally(() => {
      delete f.dataset.busy;
      if (button) { button.disabled = false; button.removeAttribute('aria-busy'); }
    });
  });
  // Atajo para guardar la apariencia y aviso antes de perder cambios
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      const f = document.querySelector('[data-form="look"]');
      if (f) { e.preventDefault(); f.requestSubmit(); }
    }
  });
  window.addEventListener('beforeunload', (e) => { if (draft) e.preventDefault(); });
  // Flechas para moverse entre pestañas
  $('tabs').addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const all = [...$('tabs').querySelectorAll('[data-tab]')];
    const next = all[(all.indexOf(e.target) + step + all.length) % all.length];
    show(next.dataset.tab);
    $('tabs').querySelector('[aria-current="page"]').focus();
  });
  // Una imagen rota (enlace caído) deja ver la inicial que va detrás
  pageEl.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);

  window.addEventListener('hashchange', () => { if (data.roster) show(location.hash.slice(1)); });
  load();
})();
