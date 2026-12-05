// Minijuegos de la sección Juegos.
// Lista las cámaras de combate de content/minijuegos/index.json (todas usan el motor común de js/combat/)
// y el Contrahechizo, cuyas reglas viven en un solo lugar: extras/Contraechizo_minijuego.txt.
(function () {
  'use strict';

  var CONTRAHECHIZO = {
    id: 'contrahechizo',
    title: 'Contrahechizo',
    description: 'El deporte de los magos: dos equipos, una esfera de energía arcana y una red. Hay que hacerla caer en el campo rival antes de que caiga en el tuyo.',
    tags: ['deporte', '2 contra 2', 'mismo dispositivo'],
    meta: ['2–4 jugadores', '15–30 minutos'],
    url: 'contrahechizo.html',
    action: 'Jugar'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function fromIndex(item) {
    var m = item.metadata || {};
    var meta = [];
    if (m.players) meta.push(m.players === '1' ? 'Para 1 jugador' : m.players + ' jugadores');
    if (m.difficulty) meta.push(m.difficulty);
    if (m.duration) meta.push(m.duration);
    return {
      id: item.id,
      title: item.title,
      description: item.description,
      tags: (item.tags || []).filter(function (t) { return t !== 'combate' && t !== 'tactico'; }),
      meta: meta,
      url: '../' + String(item.path || '').replace(/^\.\//, '') + 'index.html',
      action: 'Jugar'
    };
  }

  function card(g) {
    return '<article class="card card-compact">' +
      '<div class="p-6">' +
        '<h3 class="font-title text-xl text-violet-soft mb-2">' + esc(g.title) + '</h3>' +
        '<p class="text-silver-soft/80 text-sm mb-4">' + esc(g.description) + '</p>' +
        (g.tags.length ? '<div class="flex flex-wrap gap-2 mb-4">' + g.tags.map(function (t) {
          return '<span class="text-xs bg-violet-primary/20 text-violet-soft px-2 py-1 rounded">' + esc(t) + '</span>';
        }).join('') + '</div>' : '') +
        (g.meta.length ? '<p class="text-xs text-silver-muted/70 mb-4">' + g.meta.map(esc).join(' · ') + '</p>' : '') +
        '<a class="btn-primary" style="display:inline-flex;align-items:center;text-decoration:none" href="' + esc(g.url) + '">' + esc(g.action) + '</a>' +
      '</div></article>';
  }

  function render(list) {
    var grid = document.getElementById('minigamesGrid');
    var empty = document.getElementById('minigamesEmptyState');
    if (!grid) return;
    grid.innerHTML = list.map(card).join('');
    if (empty) empty.classList.toggle('hidden', list.length > 0);
  }

  function load() {
    // Restos de la versión anterior, que guardaba minijuegos en el navegador.
    try { localStorage.removeItem('dd_minigames'); } catch (e) { /* sin almacenamiento */ }
    render([CONTRAHECHIZO]);
    fetch('../content/minijuegos/index.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : { items: [] }; })
      .then(function (data) {
        var items = (data.items || [])
          .filter(function (i) { return i.published !== false; })
          .sort(function (a, b) { return (a.order || 0) - (b.order || 0); })
          .map(fromIndex);
        render([CONTRAHECHIZO].concat(items));
      })
      .catch(function () { /* queda al menos el Contrahechizo */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
})();
