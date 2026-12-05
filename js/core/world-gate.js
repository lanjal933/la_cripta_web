/**
 * Acceso al mundo de La Cripta.
 * Mapa, facciones, ciudades, lore, juegos, mercado y guía solo se muestran a cuentas con
 * un personaje Cripta APROBADO. Sin eso, la navegación ofrece crear personaje y el VTT
 * (próximamente).
 *
 * Va en el <head> de cada página, antes que el CSS se pinte: aplica enseguida el último
 * estado conocido (localStorage) y lo confirma con el backend.
 *
 * Nota: la web es estática; esto oculta la navegación y el contenido, pero los archivos
 * siguen siendo accesibles por URL directa.
 */
(function () {
  var root = document.documentElement;
  var CACHE = 'criptaWorld';
  var GATED = ['cripta', 'mapa', 'facciones', 'ciudades', 'ciudades-new', 'ciudad', 'npcs', 'lore', 'aventuras', 'aventura-play',
    'contrahechizo', 'market', 'mercado', 'eventos'];
  // Páginas de la sección La Cripta: llevan la barra secundaria
  var SECTION = ['cripta', 'lore', 'mapa', 'ciudades', 'ciudades-new', 'ciudad', 'npcs', 'facciones', 'aventuras', 'aventura-play', 'contrahechizo', 'eventos'];
  var SUBNAV = [['cripta.html', 'Inicio', ['cripta']], ['lore.html', 'Lore', ['lore']], ['mapa.html', 'Mapa', ['mapa']],
    ['ciudades.html', 'Ciudades', ['ciudades', 'ciudades-new', 'ciudad']], ['npcs.html', 'NPCs', ['npcs']], ['facciones.html', 'Facciones', ['facciones']],
    ['aventuras.html', 'Juegos', ['aventuras', 'aventura-play', 'contrahechizo', 'eventos']]];

  var page = (location.pathname.split('/').pop() || 'index.html').replace('.html', '');
  var gatedPage = GATED.indexOf(page) !== -1;
  if (gatedPage) root.setAttribute('data-gate', 'world');
  if (localStorage.getItem(CACHE) === '1') root.classList.add('cripta-world');

  var host = location.hostname;
  var API = window.API_BASE_URL || (host === 'localhost' || host === '127.0.0.1'
    ? 'http://localhost:3000/api'
    : 'https://your-backend-url.onrender.com/api');
  var inPages = location.pathname.indexOf('/pages/') !== -1;
  var href = function (file) { return inPages ? file : 'pages/' + file; };

  function setUnlocked(on) {
    root.classList.toggle('cripta-world', on);
    if (on) localStorage.setItem(CACHE, '1'); else localStorage.removeItem(CACHE);
    root.classList.add('gate-ready');
    if (gatedPage && !on) renderLock();
    document.dispatchEvent(new CustomEvent('cripta:gate', { detail: { unlocked: on } }));
  }

  function renderLock() {
    if (document.getElementById('worldLock')) return;
    var loggedIn = !!localStorage.getItem('token');
    var box = document.createElement('section');
    box.id = 'worldLock';
    box.className = 'world-lock';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-labelledby', 'worldLockTitle');
    box.innerHTML =
      '<div class="world-lock__folio">' +
        '<p class="world-lock__seal" aria-hidden="true">✦</p>' +
        '<h1 id="worldLockTitle" class="world-lock__title">Tenés que tener un personaje activo</h1>' +
        '<p class="world-lock__text">' + (page === 'market' || page === 'mercado' ? 'El Mercado' : 'La Cripta (lore, mapa, ciudades, facciones y juegos)') +
          ' se abre cuando tenés un <strong>personaje aprobado</strong>. Crealo y pedí que lo verifiquen en el Discord.</p>' +
        '<div class="world-lock__actions">' +
          '<a class="btn-primary" href="' + href('creacion-personaje.html') + '">Crear mi personaje</a>' +
          (loggedIn
            ? '<a class="btn-secondary" href="' + href('personajes.html') + '">Ver mis personajes</a>'
            : '<a class="btn-secondary" href="' + href('cuenta.html') + '#entrar" id="worldLockLogin">Ya tengo uno: entrar</a>') +
        '</div>' +
      '</div>';
    // Va como hijo directo de <body>, después de la navegación
    var nav = document.querySelector('body > nav');
    document.body.insertBefore(box, nav ? nav.nextSibling : document.body.firstChild);
    var login = document.getElementById('worldLockLogin');
    if (login) login.addEventListener('click', function () { sessionStorage.setItem('postLoginReturn', location.href); });
  }

  // "VTT · próximamente" en la navegación (no es un link: todavía no existe)
  function addVttTeaser() {
    var links = document.querySelector('nav .flex.flex-wrap, nav [data-nav-links]');
    if (!links || document.getElementById('navVtt')) return;
    var vtt = document.createElement('span');
    vtt.id = 'navVtt';
    vtt.className = 'nav-link nav-soon';
    vtt.setAttribute('aria-disabled', 'true');
    vtt.innerHTML = 'VTT <small>próximamente</small>';
    var creation = links.querySelector('a[href*="mercado.html"]');
    if (creation && creation.nextSibling) links.insertBefore(vtt, creation.nextSibling);
    else links.appendChild(vtt);
  }

  // Barra secundaria de La Cripta: segunda fila de la barra fija
  function addSubnav() {
    if (SECTION.indexOf(page) === -1 || document.getElementById('criptaSubnav')) return;
    var nav = document.querySelector('body > nav.fixed') || document.querySelector('body > nav');
    if (!nav) return;
    var bar = document.createElement('div');
    bar.id = 'criptaSubnav';
    bar.className = 'cripta-subnav';
    bar.setAttribute('role', 'navigation');
    bar.setAttribute('aria-label', 'Secciones de La Cripta');
    bar.innerHTML = '<div class="cripta-subnav__row">' + SUBNAV.map(function (s) {
      var on = s[2].indexOf(page) !== -1;
      return '<a href="' + href(s[0]) + '"' + (on ? ' class="is-active" aria-current="page"' : '') + '>' + s[1] + '</a>';
    }).join('') + '</div>';
    nav.appendChild(bar);
  }

  // Link al panel de admin (libros de contenido) para cuentas ADMIN
  function addAdminLink(me) {
    if (!me || me.role !== 'ADMIN' || document.getElementById('navAdmin')) return;
    var links = document.querySelector('nav .flex.flex-wrap, nav [data-nav-links]');
    if (!links) return;
    var a = document.createElement('a');
    a.id = 'navAdmin';
    a.href = href('admin-libros.html');
    a.className = 'nav-link text-sm uppercase tracking-wider' + (page === 'admin-libros' ? ' active' : '');
    a.textContent = 'Admin';
    links.appendChild(a);
  }

  function check() {
    var token = localStorage.getItem('token');
    if (!token) return setUnlocked(false);
    fetch(API + '/auth/me', { headers: { Authorization: 'Bearer ' + token } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (me) { addAdminLink(me); setUnlocked(!!(me && me.hasApprovedCharacter)); })
      // Sin conexión con el backend: se mantiene el último estado conocido.
      .catch(function () { setUnlocked(localStorage.getItem(CACHE) === '1'); });
  }

  // La barra fija cambia de alto (celular, login): el contenido siempre arranca debajo.
  // Vive acá porque world-gate se carga en todas las páginas.
  function keepContentBelowNav() {
    var nav = document.querySelector('body > nav.fixed');
    if (!nav || !window.ResizeObserver) return;
    var first = nav.nextElementSibling;
    while (first && (first.tagName === 'SCRIPT' || first.id === 'worldLock' || first.classList.contains('premium-bg') || first.classList.contains('flash-overlay'))) {
      first = first.nextElementSibling;
    }
    if (!first) return;
    new ResizeObserver(function () { first.style.paddingTop = (nav.offsetHeight + 16) + 'px'; }).observe(nav);
  }

  document.addEventListener('DOMContentLoaded', function () {
    addSubnav();
    keepContentBelowNav();
    addVttTeaser();
    check();
  });

  window.CriptaGate = { refresh: check, isUnlocked: function () { return root.classList.contains('cripta-world'); } };
})();
