/* Perfil personal (sin ?u) y perfil de otra persona (?u=id): foto, datos, reseñas a DMs y amistades. */
(function () {
  'use strict';
  const root = document.getElementById('pf');
  const UI = window.CriptaUI;
  const esc = UI.esc;
  const other = new URLSearchParams(location.search).get('u') || '';
  const NOT_ENOUGH = 'Este DM aún no tiene suficientes reseñas';

  const STAR = (full) => `<svg viewBox="0 0 24 24" fill="${full ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.2 6.1L12 16.800l-5.500 2.900 1.200-6.100-4.500-4.200 6.100-.8z"/></svg>`;
  const stars = (n) => `<span class="pf-stars" role="img" aria-label="${n} de 5 estrellas">${[1, 2, 3, 4, 5].map((i) => STAR(i <= Math.round(n))).join('')}</span>`;
  const date = (d) => new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  const rank = (level) => ['I', 'II', 'III', 'IV', 'V', 'VI'][Math.max(0, Math.min(5, Math.floor((level - 1) / 2)))];
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  function photo(p, small) {
    const cls = `pf-photo${small ? ' pf-photo--sm' : ''}`;
    return p.photo ? `<img class="${cls}" src="${esc(p.photo)}" alt="">` : `<span class="${cls}" aria-hidden="true">${esc((p.username || '?').slice(0, 1).toUpperCase())}</span>`;
  }

  const head = (p, extra) => `<section class="pf-box pf-head">${photo(p)}<div>
    <h1>${esc(p.username)}</h1>
    <p class="pf-note">En La Cripta desde el ${date(p.joinedAt)} · ${plural(p.friends, 'amistad', 'amistades')}</p>
    ${extra || ''}</div></section>`;

  const characters = (list) => `<section class="pf-box"><h2>Personajes</h2>${list.length
    ? `<ul class="pf-list">${list.map((c) => `<li><span class="pf-grow"><strong>${esc(c.name)}</strong> <span class="pf-note">${esc([c.race, c.class].filter(Boolean).join(' '))}</span></span><span>Nivel ${c.level} · Rango ${rank(c.level)}</span></li>`).join('')}</ul>`
    : '<p class="pf-note">Todavía no tiene personajes aprobados.</p>'}</section>`;

  const person = (p, actions) => `<li>${photo(p, true)}<a class="pf-grow" href="perfil.html?u=${encodeURIComponent(p.id)}">${esc(p.username)}</a>${actions || ''}</li>`;
  const act = (label, action, id, cls) => `<button type="button" class="pf-btn ${cls || ''}" data-act="${action}" data-id="${esc(id)}">${label}</button>`;
  const people = (title, list, actions, empty) => (list.length || empty
    ? `<h3>${title}</h3>${list.length ? `<ul class="pf-list">${list.map((p) => person(p, actions(p))).join('')}</ul>` : `<p class="pf-note">${empty}</p>`}` : '');

  // Cambia la foto: se recorta al cuadrado y se achica antes de subirla
  async function shrink(file) {
    const img = await createImageBitmap(file);
    const side = Math.min(img.width, img.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
    for (const q of [0.85, 0.7, 0.5]) {
      let data = canvas.toDataURL('image/webp', q);
      if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', q);
      if (data.length <= 80000) return data;
    }
    throw new Error('Esa imagen es demasiado pesada. Probá con otra.');
  }

  function field(name, label, value, max, hint, rows) {
    return `<label class="pf-field">${label}<textarea name="${name}" maxlength="${max}" rows="${rows}">${esc(value || '')}</textarea><span class="pf-hint">${hint}</span></label>`;
  }

  function mine(me) {
    const p = me.profile || {};
    const r = me.received;
    const written = r.reviews.filter((x) => x.comment);
    return head(me, `<div class="pf-row">
        <label class="pf-btn">Cambiar foto<input type="file" id="pfFile" accept="image/png,image/jpeg,image/webp" hidden></label>
        ${me.hasPhoto ? act('Quitar foto', 'nophoto', '') : ''}
        <a class="pf-btn" href="perfil.html?u=${encodeURIComponent(me.id)}">Ver cómo me ven</a></div>`)
      + `<section class="pf-box"><h2>Mis datos</h2><form id="pfForm">
        ${field('description', 'Sobre vos', p.description, 300, 'Quién sos, qué te gusta, hace cuánto jugás.', 4)}
        ${field('playStyle', 'Lo que más disfrutás', p.playStyle, 150, 'Combate, rol, exploración, acertijos…', 2)}
        ${field('availability', 'Horarios', p.availability, 150, 'Por ejemplo: sábados a la noche, hora de Argentina.', 2)}
        <label class="pf-check"><input type="checkbox" name="allowFriends" ${me.settings.allowFriends ? 'checked' : ''}><span>Recibir solicitudes de amistad</span></label>
        ${me.isDm ? `<label class="pf-check"><input type="checkbox" name="hideRating" ${me.settings.hideRating ? 'checked' : ''}><span>Ocultar mi calificación como DM<br><span class="pf-hint">Los demás van a ver «${NOT_ENOUGH}».</span></span></label>` : ''}
        <div class="pf-row"><button type="submit" class="pf-btn pf-btn--main">Guardar</button></div></form></section>`
      + characters(me.characters)
      + (me.isDm ? `<section class="pf-box"><h2>Reseñas que recibí</h2>
        <p class="pf-note">Solo vos las leés y no dicen quién las escribió.</p>
        ${r.votes ? `<p>${stars(r.average)} <strong>${r.average.toLocaleString('es-AR')}</strong> · ${plural(r.votes, 'reseña', 'reseñas')}</p>` : ''}
        ${r.votes < r.minimum ? `<p class="pf-note">Los demás ven el promedio a partir de ${r.minimum} reseñas.</p>` : me.settings.hideRating ? '<p class="pf-note">Tu calificación está oculta.</p>' : ''}
        ${written.length ? `<ul class="pf-list">${written.map((x) => `<li>${stars(x.stars)}<span class="pf-grow pf-text">${esc(x.comment)}</span><span class="pf-note">${date(x.updatedAt)}</span></li>`).join('')}</ul>` : '<p class="pf-note">Todavía nadie te escribió un comentario.</p>'}
      </section>` : '')
      + `<section class="pf-box" id="amistades"><h2>Amistades</h2>
        ${people('Solicitudes recibidas', me.incoming, (x) => act('Aceptar', 'add', x.id, 'pf-btn--main') + act('Rechazar', 'remove', x.id))}
        ${people('Tus amistades', me.friendList, (x) => act('Quitar', 'unfriend', x.id, 'pf-btn--danger'), 'Todavía no agregaste a nadie.')}
        ${people('Enviadas, sin respuesta', me.outgoing, (x) => act('Cancelar', 'remove', x.id))}
        <h3>Buscar personas</h3>
        <input type="search" id="pfSearch" maxlength="40" placeholder="Nombre" aria-label="Buscar personas por nombre">
        <ul class="pf-list" id="pfResults"></ul></section>`;
  }

  function friendButtons(u) {
    if (u.self) return '<a class="pf-btn" href="perfil.html">Editar mi perfil</a>';
    if (u.friendship === 'friends') return `<span class="pf-note">Ya son amistades</span>${act('Quitar', 'unfriend', u.id, 'pf-btn--danger')}`;
    if (u.friendship === 'sent') return `<span class="pf-note">Solicitud enviada</span>${act('Cancelar', 'remove', u.id)}`;
    if (u.friendship === 'received') return act('Aceptar solicitud', 'add', u.id, 'pf-btn--main') + act('Rechazar', 'remove', u.id);
    return u.allowFriends ? act('Agregar', 'add', u.id, 'pf-btn--main') : '<span class="pf-note">No recibe solicitudes de amistad.</span>';
  }

  function reviewForm(u) {
    if (u.self) return '';
    const m = u.myReview;
    if (!u.canReview && !m) return '<p class="pf-note">Para dejar una reseña necesitás un personaje aprobado.</p>';
    return `<form id="pfReview" data-id="${esc(u.id)}"><h3>${m ? 'Tu reseña' : 'Dejá tu reseña'}</h3>
      <fieldset class="pf-rate"><legend>Puntaje</legend><div>${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="stars" id="s${n}" value="${n}" required ${m?.stars === n ? 'checked' : ''}><label for="s${n}" title="${n} de 5">${STAR(true)}</label>`).join('')}</div></fieldset>
      <label class="pf-field">Comentario (opcional)<textarea name="comment" maxlength="500" rows="4">${esc(m?.comment || '')}</textarea>
        <span class="pf-hint">Solo lo lee el DM, sin tu nombre.</span></label>
      <div class="pf-row"><button type="submit" class="pf-btn pf-btn--main">${m ? 'Guardar cambios' : 'Publicar reseña'}</button>
        ${m ? act('Borrar reseña', 'delreview', u.id, 'pf-btn--danger') : ''}</div></form>`;
  }

  function theirs(u) {
    const p = u.profile || {};
    const section = (title, text) => (text ? `<h3>${title}</h3><p class="pf-text">${esc(text)}</p>` : '');
    return head(u, `<div class="pf-row">${friendButtons(u)}</div>`)
      + `<section class="pf-box"><h2>Sobre ${esc(u.username)}</h2>
        ${p.description ? `<p class="pf-text">${esc(p.description)}</p>` : '<p class="pf-note">Todavía no escribió nada.</p>'}
        ${section('Lo que más disfruta', p.playStyle)}${section('Horarios', p.availability)}</section>`
      + (u.dm ? `<section class="pf-box"><h2>Como DM${u.dm.name ? `: ${esc(u.dm.name)}` : ''}</h2>
        <p>${u.dm.average === null ? NOT_ENOUGH : `${stars(u.dm.average)} <strong>${u.dm.average.toLocaleString('es-AR')}</strong> · ${plural(u.dm.votes, 'reseña', 'reseñas')}`}</p>
        ${reviewForm(u)}</section>` : '')
      + characters(u.characters);
  }

  async function load() {
    if (!apiClient.isLoggedIn()) {
      root.innerHTML = '<section class="pf-box"><h1>Tu perfil</h1><p class="pf-note">Entrá a tu cuenta para verlo.</p><p><button type="button" class="pf-btn pf-btn--main" data-act="login">Iniciar sesión</button></p></section>';
      return;
    }
    try {
      const data = await apiClient.get(other ? `/profiles/u/${encodeURIComponent(other)}` : '/profiles/me');
      root.innerHTML = other ? theirs(data) : mine(data);
      if (!other) search('');
    } catch (e) {
      root.innerHTML = `<section class="pf-box"><p>${esc(e.message)}</p><p><a class="pf-btn" href="perfil.html">Volver a mi perfil</a></p></section>`;
    }
  }

  let timer;
  let asked = 0;
  async function search(q) {
    const box = document.getElementById('pfResults');
    if (!box) return;
    const turn = ++asked;
    try {
      const list = await apiClient.get(`/profiles/search?q=${encodeURIComponent(q)}`);
      if (turn !== asked) return;
      box.innerHTML = list.length ? list.map((p) => person(p, p.isDm ? '<span class="pf-note">DM</span>' : '')).join('') : '<li class="pf-note">Nadie con ese nombre.</li>';
    } catch (e) { box.innerHTML = `<li class="pf-note">${esc(e.message)}</li>`; }
  }

  // Hace el cambio, avisa y vuelve a dibujar
  async function run(button, task, done) {
    if (button) button.disabled = true;
    try {
      await task();
      if (done) UI.toast(done);
      await load();
    } catch (e) {
      UI.toast(e.message, 'error');
      if (button) button.disabled = false;
    }
  }

  const friendUrl = (id) => `/profiles/u/${encodeURIComponent(id)}/friend`;
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const { act: action, id } = b.dataset;
    if (action === 'login') return apiClient.goToLogin();
    if (action === 'nophoto') return run(b, () => apiClient.put('/profiles/me/photo', { photo: null }), 'Foto quitada');
    if (action === 'add') return run(b, () => apiClient.post(friendUrl(id)), 'Listo');
    if (action === 'remove') return run(b, () => apiClient.delete(friendUrl(id)));
    const question = action === 'unfriend'
      ? { title: '¿Quitar esta amistad?', confirmLabel: 'Quitar' }
      : { title: '¿Borrar tu reseña?', body: 'Se quita tu puntaje y tu comentario.', confirmLabel: 'Borrar' };
    if (!(await UI.confirm({ ...question, danger: true })).ok) return;
    if (action === 'unfriend') return run(b, () => apiClient.delete(friendUrl(id)));
    return run(b, () => apiClient.delete(`/profiles/u/${encodeURIComponent(id)}/review`), 'Reseña borrada');
  });

  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;
    const data = new FormData(form);
    const button = form.querySelector('[type="submit"]');
    if (form.id === 'pfForm') {
      const body = { description: data.get('description'), playStyle: data.get('playStyle'), availability: data.get('availability'), allowFriends: data.has('allowFriends') };
      if (form.elements.hideRating) body.hideRating = data.has('hideRating');
      return run(button, () => apiClient.put('/profiles/me', body), 'Perfil guardado');
    }
    return run(button, () => apiClient.put(`/profiles/u/${encodeURIComponent(form.dataset.id)}/review`, { stars: Number(data.get('stars')), comment: data.get('comment') }), 'Reseña guardada');
  });

  root.addEventListener('change', (e) => {
    if (e.target.id !== 'pfFile' || !e.target.files[0]) return;
    const file = e.target.files[0];
    run(null, async () => apiClient.put('/profiles/me/photo', { photo: await shrink(file) }), 'Foto actualizada');
  });

  root.addEventListener('input', (e) => {
    if (e.target.id !== 'pfSearch') return;
    clearTimeout(timer);
    timer = setTimeout(() => search(e.target.value.trim()), 300);
  });

  load();
})();
