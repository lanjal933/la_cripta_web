// Portada de Juegos: tarjetas del catálogo y entrada a una sala por código.
(function () {
  'use strict';
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function card(j) {
    var solo = j.tipo === 'historia' ? '../content/aventuras/' + j.id.slice(9) + '/index.html' : j.solo;
    return '<article class="juego"><img src="' + j.img + '" alt="" loading="lazy" width="640" height="400">' +
      '<div class="juego__cuerpo"><h3>' + esc(j.titulo) + '</h3><p>' + esc(j.texto) + '</p>' +
      '<ul class="juego__datos">' + j.datos.map(function (d, i) { return '<li>' + (i === 0 ? d + ' personas' : d) + '</li>'; }).join('') + '</ul>' +
      '<div class="juego__botones"><a class="btn-primary" href="sala.html?crear=' + encodeURIComponent(j.id) + '">Crear sala</a>' +
      (solo ? '<a class="btn-secondary" href="' + solo + '">' + (j.tipo === 'historia' ? 'Sin sala' : 'Jugar acá') + '</a>' : '') +
      '</div></div></article>';
  }

  var games = window.CriptaJuegos;
  document.getElementById('gridHistorias').innerHTML = games.filter(function (j) { return j.tipo === 'historia'; }).map(card).join('');
  document.getElementById('gridMinijuegos').innerHTML = games.filter(function (j) { return j.tipo !== 'historia'; }).map(card).join('');
  document.getElementById('joinForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    location.href = 'sala.html?c=' + encodeURIComponent(document.getElementById('joinCode').value.trim().toUpperCase());
  });
})();
