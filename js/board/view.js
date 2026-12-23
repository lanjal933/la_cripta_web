// Qué se ve en pantalla: cada quien oculta lo que le molesta (queda guardado en su navegador).
(function () {
  const { esc } = window.BoardUI;
  const KEY = 'boardView';
  const ITEMS = [['players', 'Lista de fichas y jugadores'], ['sheet', 'Panel de la ficha al tocarla'], ['tokenmenu', 'Botones alrededor de la ficha'],
    ['topbar', 'Barra de arriba'], ['tools', 'Herramientas de la derecha'], ['dock', 'Barra de abajo (imágenes y fichas)'], ['scenes', 'Salas y pisos'],
    ['scale', 'Escala del mapa'], ['timers', 'Relojes'], ['names', 'Nombres sobre el mapa'], ['hp', 'Vida y estados en números'], ['height', 'Altura y terreno elevado']];
  let api, hidden = new Set(), zen = false;
  try { hidden = new Set(JSON.parse(localStorage.getItem(KEY)) || []); } catch { /* preferencias rotas: se muestra todo */ }

  function apply() {
    for (const [id] of ITEMS) document.body.classList.toggle(`no-${id}`, hidden.has(id));
    document.body.classList.toggle('zen', zen);
    api?.refresh();
  }
  function set(id, show) {
    if (show) hidden.delete(id); else hidden.add(id);
    localStorage.setItem(KEY, JSON.stringify([...hidden]));
    apply();
  }
  function toggleAll() { zen = !zen; apply(); }

  function menu() {
    const modal = document.getElementById('modal');
    modal.onclose = null;
    modal.innerHTML = `<form method="dialog"><h2>Qué se ve</h2><p>Solo cambia tu pantalla. Con la tecla H escondés y recuperás todo.</p>
      ${ITEMS.map(([id, name]) => `<label class="check"><input type="checkbox" data-view="${id}"${hidden.has(id) ? '' : ' checked'}> ${esc(name)}</label>`).join('')}
      <div class="btns"><button type="button" class="btn" data-zen>Ocultar todo</button><button type="button" class="btn" data-reset>Mostrar todo</button><button class="btn btn--main">Listo</button></div></form>`;
    modal.querySelectorAll('[data-view]').forEach((i) => i.addEventListener('change', () => set(i.dataset.view, i.checked)));
    modal.querySelector('[data-zen]').onclick = () => { modal.close(); if (!zen) toggleAll(); };
    modal.querySelector('[data-reset]').onclick = () => { hidden.clear(); localStorage.removeItem(KEY); zen = false; apply(); menu(); };
    if (!modal.open) modal.showModal();
  }

  window.BoardView = {
    init(options) { api = options; apply(); },
    menu, set, toggleAll,
    shows: (id) => !hidden.has(id),
    zen: () => zen
  };
})();
