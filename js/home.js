// Portada: cifras reales del registro (si el backend no responde, no se muestra nada).
(function () {
  var api = window.API_BASE_URL || 'http://localhost:3000/api';
  fetch(api + '/stats').then(function (r) { return r.ok ? r.json() : null; }).then(function (s) {
    if (!s) return;
    var el = document.getElementById('tally');
    el.textContent = s.adventurers + ' aventureros con folio sellado · ' + s.upcomingExpeditions + ' expediciones por partir';
    el.hidden = false;
  }).catch(function () {});
})();
