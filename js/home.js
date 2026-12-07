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

// Reseña: solo con cuenta. Si ya mandaste una, aparece cargada para corregirla.
(function () {
  var form = document.getElementById('reviewForm');
  if (!form || !apiClient.isLoggedIn()) return;
  var guest = document.getElementById('reviewGuest');
  var msg = document.getElementById('reviewMsg');
  var button = form.querySelector('button');
  var fields = ['opinion', 'impression', 'improve'];
  guest.hidden = true;
  form.hidden = false;

  apiClient.myReview().then(function (r) {
    if (!r.review) return;
    fields.forEach(function (k) { if (!form.elements[k].value) form.elements[k].value = r.review[k]; });
    button.textContent = 'Actualizar reseña';
  }).catch(function (e) {
    // Sesión vencida: vuelve la invitación a entrar
    if (e.status === 401) { form.hidden = true; guest.hidden = false; }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var data = {};
    fields.forEach(function (k) { data[k] = form.elements[k].value; });
    button.disabled = true;
    msg.textContent = '';
    apiClient.saveReview(data).then(function () {
      msg.textContent = '¡Gracias! Tu reseña le llegó al equipo.';
      button.textContent = 'Actualizar reseña';
    }).catch(function (err) {
      msg.textContent = err.message;
    }).then(function () { button.disabled = false; });
  });
})();
