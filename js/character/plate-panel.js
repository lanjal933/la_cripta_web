// Placa del personaje: fondo dibujado, título coleccionable y medallas, con la colección completa en una ventana.
// Qué se ganó y qué se puede usar lo decide la API (/characters/:ref/plate); acá solo se muestra y se elige.
(function (root) {
  const esc = (s) => window.CriptaUI.esc(s);
  let ref = null, data = null, name = '', redraw = () => {}, dialog = null, tab = 'medals', busy = false;

  const url = (what = 'plate') => `/characters/${encodeURIComponent(ref)}/${what}`;
  const bgUrl = (id) => `../images/placas/${encodeURIComponent(id)}.svg`;
  const medalImg = (m, size) => `<img src="../images/medallas/${encodeURIComponent(m.id)}.svg" width="${size}" height="${size}" alt="" loading="lazy">`;

  /** Pide los datos una vez por personaje y vuelve a dibujar cuando llegan. */
  function load(character, draw) {
    redraw = draw;
    name = character.name;
    if (ref === character.shortId) return;
    ref = character.shortId;
    data = null;
    apiClient.get(url()).then((r) => { data = r; redraw(); }).catch(() => { ref = null; });
  }

  function html() {
    if (!data) return '';
    const p = data.plate;
    const shown = p.medals.map((id) => data.medals.find((m) => m.id === id)).filter(Boolean);
    return `<section class="placa" style="background-image:url('${bgUrl(p.bg)}')" aria-label="Placa de ${esc(name)}">
      <div class="placa__texto">
        <strong class="placa__nombre">${esc(name)}</strong>
        ${p.title ? `<span class="placa__titulo">${esc(p.title)}</span>` : ''}
        <button type="button" class="placa__boton" data-placa="open">Colección · ${data.medals.filter((m) => m.earned).length} de ${data.medals.length}</button>
      </div>
      <ul class="placa__medallas">${shown.map((m) => `<li title="${esc(m.name)}">${medalImg(m, 76)}<span>${esc(m.name)}</span></li>`).join('')}</ul>
    </section>`;
  }

  const card = ({ on, locked, attrs, art, title, note, extra = '' }) => `<li class="col-item ${on ? 'is-on' : ''} ${locked ? 'is-locked' : ''}">
    <button type="button" ${attrs} ${locked || !data.mine ? 'disabled' : ''} aria-pressed="${!!on}">${art}<b>${locked ? '🔒 ' : ''}${esc(title)}</b><small>${esc(note)}</small></button>${extra}</li>`;

  function body() {
    const p = data.plate;
    if (tab === 'plates') {
      return data.plates.map((x) => card({ on: p.bg === x.id, locked: !x.unlocked, attrs: `data-placa="bg" data-id="${esc(x.id)}"`,
        art: `<img class="col-fondo" src="${bgUrl(x.id)}" alt="" loading="lazy">`, title: x.name, note: x.how })).join('');
    }
    if (tab === 'titles') {
      if (!data.titles.length) return '<li class="col-vacio">Todavía no hay títulos. Con un plan del Panteón se suma uno por mes.</li>';
      return data.titles.map((t) => card({ on: p.title === t, attrs: `data-placa="title" data-id="${esc(t)}"`, art: '<span class="col-cinta" aria-hidden="true">✦</span>',
        title: t, note: p.title === t ? 'En tu placa (tocá para sacarlo)' : 'Tocá para lucirlo' })).join('');
    }
    return data.medals.map((m) => card({ on: p.medals.includes(m.id), locked: !m.earned, attrs: `data-placa="medal" data-id="${esc(m.id)}"`,
      art: medalImg(m, 110), title: m.name, note: m.how,
      extra: data.canGive && m.exclusive ? `<button type="button" class="col-dar" data-placa="give" data-id="${esc(m.id)}" data-remove="${m.earned ? 1 : ''}">${m.earned ? 'Quitar' : 'Entregar'}</button>` : '' })).join('');
  }

  function paint() {
    if (!dialog) return;
    const tabs = [['medals', 'Medallas'], ['titles', 'Títulos'], ['plates', 'Fondos de placa']];
    dialog.innerHTML = `<div class="col-cabeza"><h2>Colección de ${esc(name)}</h2><button type="button" data-placa="close" aria-label="Cerrar">×</button></div>
      <div class="col-tabs">${tabs.map(([id, label]) => `<button type="button" data-placa="tab" data-id="${id}" aria-pressed="${tab === id}">${label}</button>`).join('')}</div>
      ${data.mine ? `<p class="col-ayuda">${tab === 'medals' ? 'Tocá hasta 3 medallas para ponerlas en tu placa.' : tab === 'titles' ? 'Elegí el título que se ve en tu placa.' : 'Elegí el fondo de tu placa.'}</p>` : ''}
      <ul class="col-grilla col-grilla--${tab}">${body()}</ul>`;
  }

  async function send(what, payload) {
    if (busy) return;
    busy = true;
    try { data = await apiClient.post(url(what), payload); }
    catch (e) { window.CriptaUI.toast(e.message, 'error'); }
    busy = false;
    paint();
    redraw();
  }

  function open() {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'col-ventana';
      document.body.append(dialog);
    }
    paint();
    dialog.showModal();
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-placa]');
    if (!b) return;
    const { placa: action, id } = b.dataset;
    if (action === 'open') return void open();
    if (action === 'close') return void dialog.close();
    if (action === 'tab') { tab = id; return void paint(); }
    if (action === 'bg') return void send('plate', { bg: id });
    if (action === 'title') return void send('plate', { title: data.plate.title === id ? null : id });
    if (action === 'give') return void send('medals', { medal: id, remove: !!b.dataset.remove });
    if (action === 'medal') {
      const list = data.plate.medals;
      if (!list.includes(id) && list.length >= 3) return void window.CriptaUI.toast('En la placa entran 3 medallas: sacá una primero.', 'error');
      send('plate', { medals: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] });
    }
  });

  root.CriptaPlate = { load, html };
})(window);
