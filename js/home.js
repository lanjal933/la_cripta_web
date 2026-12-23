// Portada: cifras reales del registro (si el backend no responde, no se muestra nada).
(function () {
  var el = document.getElementById('tally');
  if (!el) return;
  var api = window.API_BASE_URL || 'http://localhost:3000/api';
  var paint = function (s) {
    el.textContent = '';
    el.appendChild(document.createElement('b')).textContent = s.adventurers;
    el.appendChild(document.createElement('span')).textContent = 'Aventureros Iniciados';
    el.appendChild(document.createElement('small')).textContent = s.upcomingExpeditions + ' expediciones por partir';
    el.hidden = false;
  };
  // La última cifra conocida aparece al instante: el servidor puede tardar en despertar.
  try { var saved = JSON.parse(localStorage.getItem('cripta-cifras')); if (saved) paint(saved); } catch (e) {}
  fetch(api + '/stats').then(function (r) { return r.ok ? r.json() : null; }).then(function (s) {
    if (!s) return;
    paint(s);
    try { localStorage.setItem('cripta-cifras', JSON.stringify(s)); } catch (e) {}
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

// Últimas entradas del blog. Si el servidor no responde queda el enlace al blog.
(function () {
  var list = document.getElementById('homeBlog');
  if (!list) return;
  var api = window.API_BASE_URL || 'http://localhost:3000/api';
  var add = function (parent, tag, text, cls) {
    var n = parent.appendChild(document.createElement(tag));
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  fetch(api + '/blog').then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
    var posts = data && data.posts ? data.posts.slice(0, 3) : [];
    if (!posts.length) return;
    list.textContent = '';
    posts.forEach(function (p, i) {
      var li = add(list, 'li');
      li.style.setProperty('--i', i);
      var a = add(li, 'a');
      a.href = 'pages/blog.html?p=' + encodeURIComponent(p.slug);
      if (/^https:\/\//.test(p.cover || '')) {
        var img = add(a, 'img');
        img.src = p.cover; img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
        img.onerror = function () { img.remove(); };
      }
      var body = add(a, 'div');
      add(body, 'small', new Date(p.publishedAt).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + p.author);
      add(body, 'strong', p.title);
      if (p.excerpt) add(body, 'span', p.excerpt);
    });
    window.dispatchEvent(new Event('resize')); // la página creció: se vuelven a medir los efectos
  }).catch(function () {});
})();

// Efectos ligados al desplazamiento: barra de avance, imágenes en profundidad y la línea de la hoja de ruta.
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var bar = document.body.appendChild(document.createElement('div'));
  bar.className = 'avance';
  bar.setAttribute('aria-hidden', 'true');
  var images = [].slice.call(document.querySelectorAll('[data-parallax]'));
  var line = document.querySelector('[data-line]');
  var hero = document.querySelector('.hero-bg');
  var waiting = false;
  var clamp = function (n) { return Math.max(0, Math.min(1, n)); };
  var update = function () {
    waiting = false;
    var h = window.innerHeight;
    var total = document.documentElement.scrollHeight - h;
    bar.style.transform = 'scaleX(' + clamp(window.scrollY / (total || 1)) + ')';
    if (hero && window.scrollY < h * 1.5) hero.style.translate = '0 ' + (window.scrollY * 0.25) + 'px';
    images.forEach(function (img) {
      var r = img.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > h) return;
      img.style.translate = '0 ' + ((clamp((h - r.top) / (h + r.height)) - 0.5) * -14) + '%';
    });
    if (line) {
      var box = line.getBoundingClientRect();
      line.style.setProperty('--fill', clamp((h * 0.8 - box.top) / box.height));
    }
  };
  var ask = function () { if (!waiting) { waiting = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', ask);
  update();
})();

// Preguntas frecuentes: un tema a la vez. Sin JS se ven todos.
(function () {
  var bar = document.querySelector('[data-temas]');
  if (!bar) return;
  var groups = [].slice.call(document.querySelectorAll('[data-grupo]'));
  var show = function (id) {
    groups.forEach(function (g) { g.hidden = g.dataset.grupo !== id; });
    [].forEach.call(bar.children, function (b) { b.setAttribute('aria-pressed', b.dataset.tema === id); });
  };
  bar.hidden = false;
  bar.closest('.guia').classList.add('con-temas');
  bar.addEventListener('click', function (e) { if (e.target.dataset.tema) show(e.target.dataset.tema); });
  show(groups[0].dataset.grupo);
})();

// Escenas fijas: el portal de Expencior que se abre y el carrete de ciudades que avanza al bajar.
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.innerHeight < 520) return;
  document.documentElement.classList.add('epica');
  var portal = document.querySelector('[data-escena="portal"]');
  var reel = document.querySelector('[data-escena="carrete"]');
  var track = reel && reel.querySelector('.carrete-pista');
  var drift = document.querySelector('[data-deriva] span');
  var counts = [].slice.call(document.querySelectorAll('[data-count]'));
  var travel = 0, waiting = false;
  var clamp = function (n) { return Math.max(0, Math.min(1, n)); };
  var progress = function (el) {
    var r = el.getBoundingClientRect();
    return clamp(-r.top / (r.height - window.innerHeight || 1));
  };
  var update = function () {
    waiting = false;
    if (portal) {
      var p = progress(portal);
      portal.style.setProperty('--p', p);
      portal.style.setProperty('--a', clamp(p / 0.5));
      var n = clamp((p - 0.45) / 0.3);
      counts.forEach(function (c) { c.textContent = Math.round(c.dataset.count * n); });
    }
    if (reel) track.style.transform = 'translateX(' + (-progress(reel) * travel) + 'px)';
    if (drift) {
      var r = drift.parentElement.getBoundingClientRect();
      drift.style.translate = (-clamp((window.innerHeight - r.top) / (window.innerHeight + r.height)) * 45) + '% 0';
    }
  };
  var measure = function () {
    if (reel) {
      travel = Math.max(0, track.offsetWidth - document.documentElement.clientWidth);
      reel.style.height = (window.innerHeight + travel) + 'px';
    }
    update();
  };
  var ask = function () { if (!waiting) { waiting = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', measure);
  // Con teclado, la tarjeta enfocada tiene que quedar a la vista.
  if (reel) track.addEventListener('focusin', function (e) {
    var li = e.target.closest('li');
    var x = Math.min(travel, Math.max(0, li.offsetLeft - 24));
    reel.querySelector('.carrete-pin').scrollLeft = 0;
    window.scrollTo(0, reel.offsetTop + x);
  });
  measure();
})();
