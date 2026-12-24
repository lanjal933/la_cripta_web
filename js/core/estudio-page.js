// Pantalla para elegir dados, marco, ficha y retrato, con vista previa.
(function () {
  const S = window.CriptaStudio;
  const $ = (id) => document.getElementById(id);
  const form = $('form');
  let state = { active: false, cosmetics: {} };

  const radios = (name, items, current) => `<div class="est__opts">${[['', 'Normal'], ...Object.entries(items)]
    .map(([id, label]) => `<label><input type="radio" name="${name}" value="${id}" ${(current || '') === id ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div>`;

  const faces = (current) => `<div class="est__opts">${[['', 'Al azar'], ...Object.entries({ ...S.HEROES, ...S.BEASTS })]
    .map(([id, label]) => `<label title="${label}"><input type="radio" name="avatar" value="${id}" ${(current || '') === id ? 'checked' : ''} aria-label="${label}">${id ? `<span class="est__art"><img class="art" src="${S.artUrl(id)}" alt="" loading="lazy"></span>` : '<span>Al azar</span>'}</label>`).join('')}</div>`;

  function build() {
    const c = state.cosmetics;
    form.innerHTML = `<fieldset><legend>Color de los dados · gratis</legend><div class="est__colors">
        <label>Cuerpo<input type="color" name="body" value="${c.body || '#9674ff'}"></label>
        <label>Números<input type="color" name="text" value="${c.text || '#ffffff'}"></label></div></fieldset>
      ${Object.entries(S.OPTIONS).map(([name, o]) => `<fieldset><legend>${o.title}</legend>${radios(name, o.items, c[name])}</fieldset>`).join('')}
      <fieldset><legend>Retrato cuando tu personaje no tiene foto</legend>${faces(c.avatar)}
        <p><label><input type="checkbox" name="animated" ${c.animated ? 'checked' : ''}> Animado</label></p></fieldset>`;
    const until = state.until && new Date(state.until).toLocaleDateString('es-AR');
    $('plan').innerHTML = state.active
      ? `<p><strong>Tu Estudio está activo</strong>${until ? ` hasta el ${until}` : ''}.</p>`
      : `<p><strong>Todo el pack animado desde ${S.PRICE}.</strong> Podés probarlo todo acá; en la mesa se ve cuando activás tu apoyo y te lo confirma un administrador.</p><a class="btn-primary" href="${S.PATREON}" target="_blank" rel="noopener">Apoyar en Patreon</a>`;
    paint();
  }

  function read() {
    const data = Object.fromEntries(new FormData(form));
    data.animated = !!data.animated;
    for (const k of Object.keys(data)) if (data[k] === '') delete data[k];
    if (data.body === '#9674ff') delete data.body;
    if (data.text === '#ffffff') delete data.text;
    return data;
  }

  function paint() {
    const c = read();
    $('sample').className = `est__card${S.card(c)}`;
    $('sample').innerHTML = `<span class="est__face${S.ring(c)}">${S.portrait('', 'vista-previa', c)}</span><div><strong>Tu personaje</strong><br><small>Nv 3 · así te ve el grupo</small></div>`;
  }

  function throwDice(kind) {
    const d20 = kind === 'crit' ? 20 : kind === 'fumble' ? 1 : 2 + Math.floor(Math.random() * 18);
    window.MesaDados.roll([{ sides: 20, value: d20 }, { sides: 6, value: 4 }, { sides: 8, value: 7 }], read());
  }

  form.addEventListener('change', () => { paint(); $('msg').textContent = ''; });
  document.querySelector('.est__throws').addEventListener('click', (e) => { const b = e.target.closest('[data-throw]'); if (b) throwDice(b.dataset.throw); });
  $('save').addEventListener('click', async () => {
    try {
      state = await S.save(read());
      $('msg').textContent = state.active ? 'Guardado.' : 'Guardado. Los colores ya se ven; lo demás, cuando actives tu apoyo.';
    } catch (e) { $('msg').textContent = e.status === 401 ? 'Iniciá sesión para guardar.' : e.message; }
  });
  S.load().then((s) => { state = s; build(); throwDice('normal'); });
})();
