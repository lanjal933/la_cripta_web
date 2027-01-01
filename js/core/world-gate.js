/**
 * Acceso al mundo de La Cripta.
 * Mapa, facciones, ciudades, lore, juegos, mercado y guía solo se muestran a cuentas con
 * un personaje Cripta APROBADO. Sin eso, la navegación ofrece crear personaje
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
  var GATED = ['npcs', 'market', 'mercado'];
  // Páginas de la sección La Cripta: llevan la barra secundaria
  var SECTION = ['cripta', 'sala', 'lore', 'mapa', 'mapa-interactivo', 'atlas', 'ciudades', 'ciudades-new', 'ciudad', 'npcs', 'facciones', 'ubicaciones', 'aventuras', 'aventura-play', 'contrahechizo', 'eventos', 'mercado', 'market', 'blog'];
  var SUBNAV = [['cripta.html', 'Inicio', ['cripta']], ['lore.html', 'Lore', ['lore']], ['blog.html', 'Enciclopedia', ['blog']], ['mapa-interactivo.html', 'Mapa', ['mapa', 'mapa-interactivo']], ['atlas.html', 'Atlas', ['atlas']],
    ['ciudades.html', 'Ciudades', ['ciudades', 'ciudades-new', 'ciudad']], ['ubicaciones.html', 'Ubicaciones', ['ubicaciones']], ['mercado.html', 'Mercado', ['mercado', 'market']], ['npcs.html', 'NPCs', ['npcs']], ['facciones.html', 'Facciones', ['facciones']],
    ['aventuras.html', 'Juegos', ['aventuras', 'aventura-play', 'contrahechizo', 'eventos', 'sala']]];

  var page = (location.pathname.split('/').pop() || 'index.html').replace('.html', '');
  var gatedPage = GATED.indexOf(page) !== -1;
  if (gatedPage) root.setAttribute('data-gate', 'world');
  if (localStorage.getItem(CACHE) === '1') root.classList.add('cripta-world');

  var host = location.hostname;
  var API = window.API_BASE_URL || (host === 'localhost' || host === '127.0.0.1'
    ? 'http://localhost:3000/api'
    : 'https://api-nvwk.onrender.com/api');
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
        '<h1 id="worldLockTitle" class="world-lock__title">Tenés que tener un personaje activo</h1>' +
        '<p class="world-lock__text">' + (page === 'market' || page === 'mercado' ? 'El Mercado' : 'La Cripta (lore, mapa, ciudades, facciones y juegos)') +
          ' se abre cuando tenés un <strong>personaje aprobado</strong>. Crealo y <a class="review-call" href="https://discord.com/channels/1467738240567083133/1583710536544030770" target="_blank" rel="noopener">ponelo a revisar acá</a>.</p>' +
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

  // Campañas se suma a la barra (el tablero vive dentro de cada campaña)
  function addCampaignsLink() {
    var links = document.querySelector('nav .flex.flex-wrap, nav [data-nav-links]');
    if (!links || document.getElementById('navCampanas')) return;
    var camp = document.createElement('a');
    camp.id = 'navCampanas';
    camp.className = 'nav-link';
    camp.href = href('campanas.html');
    camp.textContent = 'Campañas';
    links.appendChild(camp);
  }

  // Barra secundaria de La Cripta: segunda fila de la barra fija
  function addSubnav() {
    if (SECTION.indexOf(page) === -1 || document.getElementById('criptaSubnav')) return;
    if (page === 'blog' && /[?&]c=/.test(location.search)) return; // enciclopedia de una comunidad: no es La Cripta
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

  function check() {
    var token = localStorage.getItem('token');
    if (!token) return setUnlocked(false);
    fetch(API + '/auth/me', { headers: { Authorization: 'Bearer ' + token } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (me) { setUnlocked(!!(me && me.hasApprovedCharacter)); })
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
    addCampaignsLink();
    check();
  });

  window.CriptaGate = { refresh: check, isUnlocked: function () { return root.classList.contains('cripta-world'); } };
})();
