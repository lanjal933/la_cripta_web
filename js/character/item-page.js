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
