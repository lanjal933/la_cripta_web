// Pantalla del Estudio: planes, y cada opción agrupada por Free, Plateado y Dorado, y Esmeralda, con vista previa.
(function () {
  const S = window.CriptaStudio;
  const $ = (id) => document.getElementById(id);
  const form = $('form');
  let state = { tier: 0, active: false, cosmetics: {} };
  let tab = 'dados';

  const TABS = [
    ['dados', 'Dados', ['fall', 'skin', 'finish', 'fx', 'burst', 'sound', 'emblem']],
    ['fondos', 'Escenarios', ['tray', 'mood', 'mascot']],
    ['retrato', 'Retrato', ['ring', 'aura', 'avatar']],
    ['ficha', 'Ficha', ['scene', 'card', 'title', 'entrance']]
  ];
  const faces = { ...S.HEROES, ...S.BEASTS };

  const thumb = (name, id) => {
    if (!id) return '';
    if (name === 'tray' && id.startsWith('e-')) return `<i class="est__thumb" style="background-image:url(../images/escenas/${id.slice(2)}.webp)"></i>`;
    if (name === 'scene') return `<i class="est__thumb" style="background-image:url(../images/escenas/${id}.webp)"></i>`;
    if (name === 'mascot' || name === 'avatar') return `<i class="est__thumb est__thumb--face" style="background-image:url(${S.artUrl(id)})"></i>`;
    return '';
  };
  const option = (name, id, label, current) => `<label class="${thumb(name, id) ? 'has-thumb' : ''}"><input type="radio" name="${name}" value="${id}" ${(current || '') === id ? 'checked' : ''}><span>${thumb(name, id)}<b>${label}</b></span></label>`;

  /** Las opciones de una categoría, repartidas en los tres niveles. */
  function group(name) {
    const title = name === 'avatar' ? 'Retrato cuando tu personaje no tiene foto' : S.OPTIONS[name].title;
    const items = name === 'avatar' ? Object.entries(faces).map(([id, label]) => [id, label, S.tierOf('avatar', id)]) : Object.entries(S.OPTIONS[name].items).map(([id, [label, tier]]) => [id, label, tier]);
    const current = state.cosmetics[name];
    return `<fieldset><legend>${title}</legend><div class="est__opts">${option(name, '', name === 'avatar' ? 'Al azar' : S.OPTIONS[name].none || 'Ninguno', current)}</div>
      ${S.PLANS.map((p) => {
        const list = items.filter((i) => i[2] === p.tier);
        return list.length ? `<div class="est__tier est__tier--${p.id}"><h3>${p.name}${p.tier > state.tier ? ' <small>podés probarlo</small>' : ''}</h3><div class="est__opts">${list.map(([id, label]) => option(name, id, label, current)).join('')}</div></div>` : '';
      }).join('')}</fieldset>`;
  }

  function plans() {
    const all = Object.entries(S.OPTIONS).flatMap(([, o]) => Object.values(o.items));
    const count = (tier) => all.filter((i) => i[1] === tier).length + Object.keys(faces).filter((id) => S.tierOf('avatar', id) === tier).length;
    const what = {
      free: ['Colores de dados a tu gusto', 'Un par de marcos, fondos y retratos', `${count(0)} piezas`],
      plata: ['Todo lo de Free', 'Materiales, estelas, críticos y compañeros', 'Dados que saltan, ruedan o salen del cubilete', 'Escenarios como fondo de dados y ficha, retratos animados', 'Sonidos de dados, reacciones y hechizos animados', 'Herramientas de DM: enemigos automáticos, clima y sonido ambiente', `${count(1)} piezas más`],
      dorado: ['En el Estudio, lo mismo que Plateado', 'Más los premios del plan Dorado para tu personaje'],
      esmeralda: ['Todo lo de Plateado y Dorado', 'Dados que caen como meteoros o en remolino', 'El dragón irrumpe en tus críticos', 'Entrada cinemática, aura y emblema en los dados', 'Presentación de jefes para el DM', 'Dados prisma, vacío y escamas de dragón', 'Guarida, volcán, trono, biblioteca y ciudad', `${count(2)} piezas más`]
    };
    const until = state.until && new Date(state.until).toLocaleDateString('es-AR');
    const mine = (p) => state.tier === p.tier;
    $('plan').innerHTML = S.CARDS.map((p) => `<article class="est__card-plan est__card-plan--${p.id} ${mine(p) ? 'is-mine' : ''}">
        <h2>${p.name}</h2><p class="est__price">${p.price}</p><ul>${what[p.id].map((x) => `<li>${x}</li>`).join('')}</ul>
        ${mine(p) ? `<p class="est__mine">Tu nivel${p.tier && until ? ` hasta el ${until}` : ''}</p>` : p.tier > state.tier ? `<a class="btn-primary" href="${S.PATREON}" target="_blank" rel="noopener">Apoyar en Patreon</a>` : ''}
        ${p.tier ? '<a class="mesa-link" href="mas-informacion.html">Ver todo lo que incluye</a>' : ''}
      </article>`).join('');
    // Solo aparece si el servidor tiene Patreon configurado y hay sesión
    const p = state.patreon;
    $('link').hidden = !p?.enabled;
    if (p?.enabled) $('link').innerHTML = `<p>${p.linked ? '<strong>Patreon conectado.</strong> Tu nivel se renueva solo con cada pago.' : 'Después de pagar, conectá tu Patreon y tu nivel se activa solo.'}</p>
      <button type="button" class="btn-secondary" id="connect">${p.linked ? 'Actualizar mi nivel' : 'Conectar Patreon'}</button>`;
  }

  $('link').addEventListener('click', async (e) => {
    if (!e.target.closest('#connect')) return;
    try { location.href = (await apiClient.get('/patreon/connect')).url; }
    catch (err) { $('linkMsg').textContent = err.message; }
  });

  /** Vuelta desde Patreon (?code&state): se vincula y se limpia la dirección. */
  async function comeBack() {
    const q = new URLSearchParams(location.search);
    if (!q.has('code') || !q.has('state')) return;
    history.replaceState(null, '', location.pathname);
    try {
      const out = await apiClient.post('/patreon/link', { code: q.get('code'), state: q.get('state') });
      // La conexión de una comunidad vuelve a su pantalla
      if (out.community) return location.replace(`comunidad.html?c=${encodeURIComponent(out.community)}`);
      if (out.back === 'plan') return location.replace('mi-plan.html');
      state = { ...state, ...out };
      $('linkMsg').textContent = out.tier ? `Listo: ya tenés ${S.PLANS[out.tier].name}.` : 'Patreon conectado, pero no encontramos un pago activo de Plateado, Dorado o Esmeralda.';
    } catch (err) { $('linkMsg').textContent = err.status === 401 ? 'Iniciá sesión y tocá «Conectar Patreon» otra vez.' : err.message; }
  }

  function build() {
    const c = state.cosmetics;
    form.innerHTML = `<div class="est__tabs" role="tablist">${TABS.map(([id, label]) => `<button type="button" role="tab" data-tab="${id}" aria-selected="${tab === id}">${label}</button>`).join('')}</div>
      ${TABS.map(([id, , names]) => `<div class="est__panel" data-panel="${id}" ${tab === id ? '' : 'hidden'}>
        ${id === 'dados' ? `<fieldset><legend>Color de los dados · gratis</legend><div class="est__colors">
          <label>Cuerpo<input type="color" name="body" value="${c.body || '#9674ff'}"></label>
          <label>Números<input type="color" name="text" value="${c.text || '#ffffff'}"></label>
          <label>Bordes<input type="color" name="edge" value="${c.edge || '#e6dcff'}"></label></div></fieldset>` : ''}
        ${id === 'retrato' ? `<p><label><input type="checkbox" name="animated" ${c.animated ? 'checked' : ''}> Retrato animado <small>(Plateado o superior)</small></label></p>` : ''}
        ${names.map(group).join('')}</div>`).join('')}`;
    plans();
    paint();
  }

  function read() {
    const data = Object.fromEntries(new FormData(form));
    if (data.animated) data.animated = true;
    for (const k of Object.keys(data)) if (data[k] === '') delete data[k];
    if (data.body === '#9674ff') delete data.body;
    if (data.text === '#ffffff') delete data.text;
    if (data.edge === '#e6dcff') delete data.edge;
    return data;
  }

  function paint() {
    const c = read();
    $('sample').className = `est__card${S.card(c)}`;
    $('sample').innerHTML = `<span class="est__face${S.ring(c)}${c.aura ? ` aura--${c.aura}` : ''}">${S.portrait('', 'vista-previa', c)}</span><div><strong>Tu personaje</strong>${S.title(c)}<small>Nv 3 · así te ve el grupo</small></div>`;
    const locked = Object.entries(c).filter(([k, v]) => S.tierOf(k, v) > state.tier);
    const need = Math.max(0, ...locked.map(([k, v]) => S.tierOf(k, v)));
    $('locked').textContent = locked.length ? `${locked.length === 1 ? 'Una pieza que elegiste se ve' : `${locked.length} piezas que elegiste se ven`} recién con ${S.PLANS[need].name}.` : '';
  }

  // En la vista previa se ve todo, tenga o no el nivel
  function throwDice(kind) {
    const d20 = kind === 'crit' ? 20 : kind === 'fumble' ? 1 : 2 + Math.floor(Math.random() * 18);
    window.MesaDados.roll([{ sides: 20, value: d20 }, { sides: 6, value: 4 }, { sides: 8, value: 7 }], { ...read(), tier: 2 });
  }

  form.addEventListener('change', (e) => {
    paint(); $('msg').textContent = '';
    const n = e.target.name;
    if (n === 'burst' || n === 'emblem') throwDice('crit');
    else if (n === 'sound') throwDice('normal');
    else if (n === 'entrance' && e.target.value) { const c = read(); window.CriptaFX.present({ name: 'Tu personaje', img: `site:images/biblio/${c.avatar || S.heroFor('vista-previa')}.webp`, title: S.OPTIONS.title.items[c.title]?.[0], scene: c.scene }); }
    else if (['fall', 'skin', 'finish', 'fx', 'tray', 'mood', 'mascot', 'body', 'text', 'edge'].includes(n)) throwDice('normal');
  });
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    tab = b.dataset.tab;
    for (const x of form.querySelectorAll('[data-tab]')) x.setAttribute('aria-selected', x === b);
    for (const x of form.querySelectorAll('[data-panel]')) x.hidden = x.dataset.panel !== tab;
  });
  document.querySelector('.est__throws').addEventListener('click', (e) => { const b = e.target.closest('[data-throw]'); if (b) throwDice(b.dataset.throw); });
  $('save').addEventListener('click', async () => {
    try {
      state = await S.save(read());
      $('msg').textContent = $('locked').textContent ? 'Guardado. Lo de niveles superiores aparece cuando los actives.' : 'Guardado.';
    } catch (e) { $('msg').textContent = e.status === 401 ? 'Iniciá sesión para guardar.' : e.message; }
  });
  S.load().then(async (s) => { state = s; await comeBack(); build(); throwDice('normal'); });
})();
