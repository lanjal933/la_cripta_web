// Página de un objeto (pages/objeto.html?slug=…). Es el destino de los links que publica el bot de Discord.
(function () {
  var card = document.getElementById('card');
  var params = new URLSearchParams(location.search);
  var slug = (params.get('slug') || '').toLowerCase();
  var fallbackName = (params.get('n') || '').slice(0, 100);

  function text(tag, value, cls) {
    var el = document.createElement(tag);
    el.textContent = value;
    if (cls) el.className = cls;
    return el;
  }

  function show(item) {
    card.textContent = '';
    card.appendChild(text('h1', item.name));
    var meta = [item.type, item.rarity].filter(Boolean).join(' · ');
    if (meta) card.appendChild(text('p', meta, 'meta'));
    var dl = document.createElement('dl');
    [['Valor', item.value != null ? item.value + ' blines' : null], ['Peso', item.weight != null ? item.weight + ' lb' : null]].forEach(function (row) {
      if (row[1] == null) return;
      dl.appendChild(text('dt', row[0]));
      dl.appendChild(text('dd', row[1]));
    });
    if (dl.children.length) card.appendChild(dl);
    card.appendChild(text('p', item.description || 'Todavía no hay descripción de este objeto en el catálogo.', 'desc'));
    if (item.ficha) card.appendChild(renderFicha(item.ficha));
  }

  // Ficha de juego: CA, PG, velocidad, atributos, rasgos y acciones (viene del catálogo del Mercado)
  function renderFicha(f) {
    var box = document.createElement('section');
    box.className = 'ficha';
    box.appendChild(text('h2', 'Ficha'));
    if (f.subtitulo) box.appendChild(text('p', f.subtitulo, 'ficha-sub'));
    if (f.accionesPorTurno != null) {
      box.appendChild(text('p', f.accionesPorTurno + (f.accionesPorTurno === 1 ? ' acción por turno' : ' acciones por turno'), 'ficha-acc'));
    }
    if (f.stats && f.stats.length) {
      var grid = document.createElement('dl');
      grid.className = 'ficha-stats';
      f.stats.forEach(function (s) {
        var cell = document.createElement('div');
        cell.appendChild(text('dt', s[0]));
        cell.appendChild(text('dd', String(s[1])));
        grid.appendChild(cell);
      });
      box.appendChild(grid);
    }
    if (f.atributos) {
      var ab = document.createElement('div');
      ab.className = 'ficha-attrs';
      Object.keys(f.atributos).forEach(function (k) {
        var v = f.atributos[k];
        var mod = Math.floor((v - 10) / 2);
        var cell = document.createElement('div');
        cell.appendChild(text('b', k));
        cell.appendChild(text('span', v + ' (' + (mod >= 0 ? '+' : '') + mod + ')'));
        ab.appendChild(cell);
      });
      box.appendChild(ab);
    }
    (f.secciones || []).forEach(function (sec) {
      box.appendChild(text('h3', sec.titulo));
      (sec.entradas || []).forEach(function (e) {
        var p = document.createElement('p');
        p.className = 'ficha-entry';
        if (e.nombre) p.appendChild(text('b', e.nombre + '. '));
        p.appendChild(document.createTextNode(e.texto));
        box.appendChild(p);
      });
    });
    if (f.nota) box.appendChild(text('p', f.nota, 'ficha-nota'));
    return box;
  }

  if (!/^[a-z0-9-]{1,80}$/.test(slug)) {
    show({ name: 'Objeto no encontrado', description: 'El enlace no es válido.' });
    return;
  }
  fetch(API_CONFIG.BASE_URL + '/public/items/' + encodeURIComponent(slug))
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (item) {
      show(item || { name: fallbackName || slug.replace(/-/g, ' '), description: '' });
    })
    .catch(function () {
      show({ name: fallbackName || slug.replace(/-/g, ' '), description: 'No se pudo cargar el catálogo ahora.' });
    });
})();
