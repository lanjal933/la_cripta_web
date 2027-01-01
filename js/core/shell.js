// Marco común de todas las páginas: tema claro/oscuro, logo e íconos de la barra y anuncios.
// Va en el <head>, antes de pintar, para que el tema no parpadee.
(function () {
  var root = document.documentElement;
  var KEY = 'criptaTheme';
  var base = (document.currentScript.getAttribute('src') || '').replace(/js\/core\/shell\.js.*$/, '');

  root.setAttribute('data-theme', localStorage.getItem(KEY) === 'light' ? 'light' : 'dark');

  var svg = function (d) {
    return '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  };
  var ICONS = {
    index: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    cripta: '<path d="m9 4-6 2v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    personajes: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.500 4-6.500 8-6.500s7 2 8 6.500"/>',
    mercado: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    campanas: '<path d="M12 6C10 4.500 7 4 3 4.500v14C7 18 10 18.500 12 20c2-1.500 5-2 9-1.500v-14C17 4 14 4.500 12 6z"/><path d="M12 6v14"/>',
    libros: '<path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="m16 5 3.500-.800 3 15.600-3.500.700z"/>',
    admin: '<path d="M12 3 4 6v6c0 4.500 3.500 7.500 8 9 4.500-1.500 8-4.500 8-9V6z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19"/>',
    moon: '<path d="M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z"/>'
  };

  // Piezas del acceso a la cuenta (las usa también cripta-ui.js)
  var icon24 = function (cls, d) {
    return '<svg class="' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  };
  var ACCT = {
    avatar: '<span class="acct__pic acct__pic--empty" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 4a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM3 24c0-6 4-9 9-9s9 3 9 9z"/></svg></span>',
    enter: icon24('acct__ico', '<path d="M14 4h5v16h-5"/><path d="M4 12h11M11 8l4 4-4 4"/>'),
    exit: icon24('acct__ico', '<path d="M10 4H5v16h5"/><path d="M9 12h11M16 8l4 4-4 4"/>')
  };
  window.CriptaShell = ACCT;

  // Botones de redes: los que tienen enlace abren la red; los demás todavía no
  var glyph = function (d) { return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + d + '</svg>'; };
  var REDES = [
    ['mail', 'Correo', glyph('<path d="M3 5h18v14H3zm2 3.2V17h14V8.2l-7 5zM6.4 7 12 11l5.6-4z"/>')],
    ['facebook', 'Facebook', glyph('<path d="M13.5 22v-8h2.8l.5-3.6h-3.3V8.2c0-1 .3-1.7 1.8-1.7H17V3.3c-.3 0-1.4-.1-2.6-.1-2.6 0-4.3 1.6-4.3 4.4v2.8H7.2V14h2.9v8z"/>'), 'https://www.facebook.com/profile.php?id=61597645133078'],
    ['x', 'X', glyph('<path d="M17.8 3H21l-7 8 8.2 10h-6.4l-5-6.2L5 21H1.8l7.5-8.6L1.5 3H8l4.5 5.7zm-1.1 16.2h1.8L7.1 4.7H5.2z"/>')],
    ['instagram', 'Instagram', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7h.01" stroke-linecap="round" stroke-width="3"/></svg>', 'https://www.instagram.com/la.cripta.comunidad'],
    ['youtube', 'YouTube', glyph('<path d="M22 8.2c-.2-1.1-1-1.9-2-2.1C18.3 5.7 12 5.7 12 5.7s-6.3 0-8 .4c-1 .2-1.800 1-2 2.100C1.700 9.900 1.700 12 1.700 12s0 2.100.3 3.800c.2 1.100 1 1.900 2 2.100 1.700.4 8 .4 8 .4s6.300 0 8-.4c1-.2 1.800-1 2-2.100.3-1.700.3-3.800.3-3.800s0-2.100-.3-3.800zM10 15V9l5.200 3z"/>'), 'https://www.youtube.com/@LaCripta20'],
    ['tiktok', 'TikTok', glyph('<path d="M16.600 2h-3.200v13.200a2.800 2.800 0 1 1-2.800-2.800c.3 0 .6 0 .8.100V9.200a6 6 0 1 0 5.200 5.900V8.500a7.700 7.700 0 0 0 4.400 1.400V6.700A4.600 4.600 0 0 1 16.600 2z"/>'), 'https://www.tiktok.com/@la_cripta_comunidad_rol'],
    ['pinterest', 'Pinterest', glyph('<path d="M12 2a10 10 0 0 0-3.600 19.300c-.1-.8-.2-2 0-2.900l1.200-5s-.3-.6-.3-1.500c0-1.400.8-2.400 1.800-2.400.9 0 1.300.6 1.300 1.400 0 .9-.5 2.100-.8 3.300-.2 1 .5 1.800 1.500 1.800 1.800 0 3.200-1.900 3.200-4.700 0-2.400-1.800-4.200-4.300-4.200-2.900 0-4.600 2.200-4.600 4.400 0 .9.300 1.800.8 2.300.1.100.1.200.1.300l-.3 1.200c0 .2-.2.200-.4.100-1.300-.6-2.100-2.500-2.100-4 0-3.300 2.400-6.300 6.900-6.300 3.600 0 6.400 2.600 6.400 6 0 3.600-2.300 6.500-5.400 6.500-1.100 0-2.100-.6-2.400-1.200l-.7 2.500c-.2.900-.9 2-1.300 2.700A10 10 0 1 0 12 2z"/>'), 'https://www.pinterest.com/lacriptacomunidad/'],
    ['patreon', 'Patreon', glyph('<path d="M3 3h3.500v18H3z"/><circle cx="15" cy="9.500" r="6.500"/>')],
    ['bluesky', 'Bluesky', glyph('<path d="M5.4 4.2c2.6 2 5.4 5.9 6.6 8 1.2-2.1 4-6 6.6-8 1.900-1.400 4.900-2.500 4.900 1 0 .7-.4 5.800-.6 6.600-.8 2.900-3.700 3.600-6.200 3.200 4.400.8 5.500 3.200 3.100 5.700-4.600 4.700-6.600-1.200-7.100-2.700l-.7-1.500-.7 1.500c-.5 1.500-2.500 7.400-7.100 2.700-2.400-2.500-1.300-4.900 3.100-5.700-2.500.4-5.400-.3-6.200-3.200C.9 11 .5 5.900.5 5.200c0-3.500 3-2.400 4.900-1z"/>'), 'https://bsky.app/profile/criptacomunidadnd.bsky.social']
  ];
  function socialRow() {
    return '<div class="redes">' + REDES.map(function (r) {
      var attrs = ' class="red red--' + r[0] + '" aria-label="' + r[1] + '" title="' + r[1] + '">' + r[2];
      return r[3]
        ? '<a href="' + r[3] + '" target="_blank" rel="noopener"' + attrs + '</a>'
        : '<button type="button"' + attrs + '</button>';
    }).join('') + '</div>';
  }

  function addIcons(nav) {
    var items = nav.querySelectorAll('.nav-link:not([data-icon])');
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      var key = el.id === 'navCampanas' ? 'campanas' : ((el.getAttribute('href') || '').split('/').pop() || '').replace('.html', '');
      el.setAttribute('data-icon', key);
      if (ICONS[key]) el.insertAdjacentHTML('afterbegin', svg(ICONS[key]));
    }
  }

  function themeButton() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'theme-toggle';
    var paint = function () {
      var light = root.getAttribute('data-theme') === 'light';
      b.innerHTML = svg(light ? ICONS.moon : ICONS.sun);
      b.setAttribute('aria-label', light ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro');
      b.title = b.getAttribute('aria-label');
    };
    b.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      localStorage.setItem(KEY, next);
      paint();
    });
    paint();
    return b;
  }

  // Se pregunta una vez por sesión del navegador. Apagado (404) o sin conexión: la barra queda como está.
  function communitiesNav(links) {
    var KEY_COM = 'criptaComunidades';
    var apply = function () {
      var drop = links.querySelectorAll('a[href$="cripta.html"], a[href$="mercado.html"]');
      if (!drop.length) return;
      var a = document.createElement('a');
      a.href = base + 'pages/comunidades.html';
      a.className = 'nav-link text-sm uppercase tracking-wider';
      a.textContent = 'Comunidades';
      if (/\/(comunidades|comunidad|para-tu-servidor|bot|cripta|mercado)(\.html)?$/.test(location.pathname)) a.classList.add('active');
      drop[0].parentNode.insertBefore(a, drop[0]);
      for (var i = 0; i < drop.length; i++) drop[i].remove();
    };
    var known = sessionStorage.getItem(KEY_COM);
    if (known !== null) { if (known === '1') apply(); return; }
    var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    var api = window.API_BASE_URL || (local ? 'http://localhost:3000/api' : 'https://api-nvwk.onrender.com/api');
    fetch(api + '/communities').then(function (r) {
      // 401 = abierta y sin sesión; 404 = apagada
      var on = r.status === 401 || r.ok;
      if (on || r.status === 404) sessionStorage.setItem(KEY_COM, on ? '1' : '0');
      if (on) apply();
    }).catch(function () {});
  }

  function decorateNav() {
    var nav = document.querySelector('body > nav');
    if (!nav) return;
    var links = nav.querySelector('.flex.flex-wrap');
    if (!links) return;
    nav.classList.add('site-nav');
    links.classList.add('site-links');

    // Ícono de la pestaña en todas las páginas
    var icon = document.querySelector('link[rel="icon"]') || document.head.appendChild(document.createElement('link'));
    icon.rel = 'icon';
    icon.href = base + 'images/logo-cripta.webp';

    var brand = links.parentElement.querySelector('a');
    if (brand) {
      brand.classList.add('site-brand');
      brand.innerHTML = '<img src="' + base + 'images/logo-cripta.webp" alt="" width="34" height="34"><span>La Cripta</span>';
    }
    if (!links.querySelector('a[href$="index.html"]')) {
      var home = document.createElement('a');
      home.href = base + 'index.html';
      home.className = 'nav-link';
      home.textContent = 'Inicio';
      var page = location.pathname.split('/').pop();
      if (!page || page === 'index.html') home.classList.add('active');
      links.insertBefore(home, links.firstChild);
    }

    // Una sola barra: marca, secciones, tema y cuenta. Las redes quedan en el pie.
    var top = document.createElement('div');
    top.className = 'site-top';
    top.innerHTML = '<div class="site-top__in"><div class="site-top__right"><div class="site-account"></div></div></div>';
    var row = top.firstChild;
    var wrapper = links.closest('body > nav > div');
    if (brand) row.insertBefore(brand, row.firstChild);
    row.insertBefore(links, row.lastChild);
    if (wrapper) wrapper.remove();
    var burger = document.createElement('button');
    burger.type = 'button';
    burger.className = 'nav-burger';
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Abrir menú');
    burger.innerHTML = '<span></span><span></span>';
    var setMenu = function (open) {
      nav.classList.toggle('is-open', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    };
    burger.addEventListener('click', function () { setMenu(!nav.classList.contains('is-open')); });
    links.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); burger.focus(); } });
    var right = top.querySelector('.site-top__right');
    right.insertBefore(themeButton(), right.firstChild);
    right.appendChild(burger);
    // Sin sesión se ve enseguida; con sesión la completa cripta-ui.js
    if (!localStorage.getItem('token')) {
      right.querySelector('.site-account').innerHTML = '<a class="acct" href="' + base + 'pages/cuenta.html#entrar">' + ACCT.avatar + '<span class="acct__name">Iniciar sesión</span>' + ACCT.enter + '</a>';
    }
    nav.insertBefore(top, nav.firstChild);
    addIcons(nav);
    communitiesNav(links);
    // La cuenta y Campañas se agregan después: cada vez que aparecen, reciben su ícono
    new MutationObserver(function () { addIcons(nav); }).observe(nav, { childList: true, subtree: true });
  }

  // Pie común. Las pantallas de juego a pantalla completa no lo llevan.
  var SIN_PIE = /\/(atlas|mesa|aventura-play|aventura-editor|contrahechizo|objeto)(\.html)?$/;
  function siteFooter() {
    if (SIN_PIE.test(location.pathname)) return;
    var foot = document.querySelector('body > footer') || document.body.appendChild(document.createElement('footer'));
    var list = function (items) {
      return '<ul>' + items.map(function (i) {
        var out = /^https?:/.test(i[0]);
        return '<li><a href="' + (out ? i[0] : base + i[0]) + '"' + (out ? ' target="_blank" rel="noopener"' : '') + '>' + i[1] + '</a></li>';
      }).join('') + '</ul>';
    };
    foot.className = 'site-foot';
    foot.innerHTML = '<div class="site-foot__in">' +
      '<div class="site-foot__brand"><img src="' + base + 'images/logo-cripta.webp" alt="" width="40" height="40">' +
      '<div><p><strong>La Cripta</strong>Comunidad de Dungeons &amp; Dragons 5e en español, jugada como West Marches.</p>' + socialRow() + '</div></div>' +
      '<div><h2>En el sitio</h2>' + list([['index.html', 'Inicio'], ['pages/personajes.html', 'Personajes'], ['pages/cripta.html', 'La Cripta'], ['pages/campanas.html', 'Campañas'], ['pages/blog.html', 'Enciclopedia'], ['pages/estudio.html', 'Estudio']]) + '</div>' +
      '<div><h2>Comunidad</h2>' + list([['https://discord.gg/gsdHM8fDeB', 'Discord'], ['https://www.instagram.com/la.cripta.comunidad', 'Instagram'], ['pages/acerca.html', 'Acerca de Cripta20'], ['pages/contacto.html', 'Contacto'], ['pages/mas-informacion.html', 'Planes del Panteón'], ['pages/mi-plan.html', 'Mi plan'], ['pages/legal.html', 'Legal'], ['pages/licencias.html', 'Licencias y créditos'], ['pages/privacidad.html', 'Privacidad'], ['pages/cookies.html', 'Cookies']]) + '</div>' +
      '</div><p class="site-foot__legal"><span>© La Cripta · Creado por Roko</span><span>Incluye material del SRD 5.1 y 5.2.1 (CC-BY-4.0).</span></p>';
  }

  // Anuncios: <div data-ad="sidebar|banner|rail"></div> + js/ads-config.js
  function safeHref(url) {
    if (/^https?:\/\//i.test(url)) return url;
    return /^[\w./#?=&-]+$/.test(url) ? base + url : '#';
  }
  function el(tag, cls, text, parent) {
    var node = document.createElement(tag);
    node.className = cls;
    if (text) node.textContent = text;
    if (parent) parent.appendChild(node);
    return node;
  }

  // La publicidad sale solo en Inicio, el mundo, la biblioteca y el Mercado.
  // En fichas, formularios, campañas, mesa y administración no hay.
  var CON_ANUNCIOS = /(^\/|\/(index|cripta|lore|mapa|ciudades|ciudad|ubicaciones|facciones|npcs|mercado)(\.html)?)$/;
  // En la computadora de desarrollo se ven los huecos vacíos, para saber dónde caen
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  // Reparte los huecos sin tener que tocar cada página
  function placeAds() {
    if (!CON_ANUNCIOS.test(location.pathname)) return;
    var main = document.querySelector('body > main') || document.querySelector('main');
    if (!main) return;
    var slot = function (kind, cls) {
      var d = el('div', cls);
      d.setAttribute('data-ad', kind);
      return d;
    };
    if (!main.classList.contains('home')) {
      var hero = main.querySelector('.world-hero');
      if (hero) hero.insertAdjacentElement('afterend', slot('banner', 'ad-slot'));
      var foot = document.querySelector('body > footer');
      var last = slot('banner', 'ad-slot');
      if (foot) foot.parentNode.insertBefore(last, foot); else main.appendChild(last);
    }
    if (window.matchMedia('(min-width: 1700px)').matches) {
      document.body.appendChild(slot('rail', 'ad-rail ad-rail--left'));
      document.body.appendChild(slot('rail', 'ad-rail ad-rail--right'));
    }
  }

  // Bloque de Google AdSense
  var adsenseLoaded = false;
  function adsense(slot, kind, client, block) {
    if (!adsenseLoaded && !document.querySelector('script[src*="adsbygoogle.js"]')) {
      var s = document.createElement('script');
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
      document.head.appendChild(s);
      adsenseLoaded = true;
    }
    var ins = el('ins', 'adsbygoogle');
    ins.setAttribute('data-ad-client', client);
    ins.setAttribute('data-ad-slot', block);
    if (kind === 'rail') {
      ins.style.cssText = 'display:inline-block;width:160px;height:600px';
    } else {
      ins.style.display = 'block';
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
    }
    slot.replaceChildren(el('span', 'ad-label', 'Publicidad'), ins);
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  }

  // Anuncio propio (o hueco de muestra)
  function houseAd(slot, ad) {
    var a = el('a', 'ad');
    a.href = safeHref(ad.href || '#');
    if (/^https?:/i.test(a.getAttribute('href'))) { a.target = '_blank'; a.rel = 'sponsored noopener'; }
    el('span', 'ad-label', 'Publicidad', a);
    if (ad.image) { var img = el('img', 'ad-image', '', a); img.src = safeHref(ad.image); img.alt = ''; img.loading = 'lazy'; }
    el('strong', 'ad-title', ad.title, a);
    if (ad.text) el('span', 'ad-text', ad.text, a);
    if (ad.cta) el('span', 'btn-secondary ad-cta', ad.cta, a);
    slot.replaceChildren(a);
  }

  function fillAds() {
    if (document.querySelector('.world-lock')) return;
    var ads = window.CRIPTA_ADS || {};
    var google = ads.adsense || {};
    var slots = document.querySelectorAll('[data-ad]');
    var turn = Math.floor(Math.random() * 100);
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      var kind = slot.getAttribute('data-ad');
      var block = google.bloques && google.bloques[kind];
      var list = ads[kind] || [];
      slot.hidden = false;
      if (google.client && block) adsense(slot, kind, google.client, block);
      else if (list.length) houseAd(slot, list[turn++ % list.length]);
      else if (LOCAL) slot.replaceChildren(el('div', 'ad-empty', 'Espacio publicitario'));
      else slot.hidden = true;
    }
  }
  function mountAds() {
    placeAds();
    if (!document.querySelector('[data-ad]')) return;
    var s = document.createElement('script');
    s.src = base + 'js/ads-config.js';
    s.onload = fillAds;
    document.head.appendChild(s);
  }

  // Ruedita de "carga": una pausa muy corta al cambiar de página o tocar los botones principales
  var DELAY = 280;
  var BUTTONS = 'button.btn-primary, button.btn-secondary, button.camp-tab, [data-open]';
  var spinner = null;

  function spin(host) {
    stopSpin();
    spinner = document.createElement('div');
    spinner.className = 'cargando';
    spinner.setAttribute('role', 'status');
    spinner.setAttribute('aria-label', 'Cargando');
    spinner.innerHTML = '<span></span>';
    (host || document.body).appendChild(spinner);
  }
  function stopSpin() {
    if (spinner) spinner.remove();
    spinner = null;
  }

  // Botones: se frena el clic, gira la rueda y recién ahí se repite el clic
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest(BUTTONS);
    if (!b) return;
    if (b.getAttribute('data-listo')) { b.removeAttribute('data-listo'); return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (spinner) return;
    spin(b.closest('dialog'));
    setTimeout(function () {
      stopSpin();
      if (!b.isConnected || b.disabled) return;
      b.setAttribute('data-listo', '1');
      b.click();
      b.removeAttribute('data-listo');
    }, DELAY);
  }, true);

  // Enlaces a otra página del sitio
  window.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    if (a.origin !== location.origin || (a.pathname === location.pathname && a.search === location.search)) return;
    e.preventDefault();
    spin(a.closest('dialog'));
    setTimeout(function () { location.href = a.href; }, DELAY);
  });
  // Al volver con "atrás" la página puede venir de la caché con la rueda puesta
  window.addEventListener('pageshow', stopSpin);

  // ─── Movimiento: barra que se esconde, entradas al hacer scroll y efectos de la portada ───
  var QUIET = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function navScroll() {
    var nav = document.querySelector('body > nav.site-nav');
    if (!nav) return;
    var last = window.scrollY;
    var update = function () {
      var y = window.scrollY;
      nav.classList.toggle('is-scrolled', y > 16);
      var keep = nav.classList.contains('is-open') || nav.contains(document.activeElement) || SIN_PIE.test(location.pathname);
      if (keep || y < 400 || y < last - 4) nav.classList.remove('is-hidden');
      else if (y > last + 4) nav.classList.add('is-hidden');
      last = y;
    };
    window.addEventListener('scroll', update, { passive: true });
    nav.addEventListener('focusin', function () { nav.classList.remove('is-hidden'); });
    update();
  }

  // Palabras del título que suben desde una máscara
  function splitTitle(title) {
    var i = 0;
    title.setAttribute('aria-label', title.textContent.replace(/\s+/g, ' ').trim());
    var walk = function (node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType !== 3) return walk(child);
        var frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part.trim()) return frag.appendChild(document.createTextNode(part));
          var line = el('span', 'split-line', '', frag);
          line.setAttribute('aria-hidden', 'true');
          el('span', 'split-word', part, line).style.setProperty('--rv-d', (i++ * 0.08) + 's');
        });
        node.replaceChild(frag, child);
      });
    };
    walk(title);
  }

  function reveals() {
    if (!window.IntersectionObserver || SIN_PIE.test(location.pathname)) return;
    var nodes = document.querySelectorAll('[data-reveal], main:not(.home) > :not([data-ad]):not([data-static]):not(script):not(dialog):not(.fixed), main:not(.home) .card, .site-foot__in > div');
    var io = new IntersectionObserver(function (entries) {
      var n = 0;
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var node = en.target;
        io.unobserve(node);
        node.style.setProperty('--rv-d', Math.min(n++, 6) * 0.08 + 's');
        node.classList.add('rv-anim');
        node.classList.remove('rv');
        // Al terminar se quitan las clases, para no pisar los efectos propios del elemento
        setTimeout(function () { node.classList.remove('rv-anim'); node.style.removeProperty('--rv-d'); }, 1500);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    Array.prototype.forEach.call(nodes, function (node) { node.classList.add('rv'); io.observe(node); });
  }

  // El manifiesto se enciende palabra por palabra y los pasos se marcan al pasar
  function scrollStory() {
    var text = document.querySelector('[data-words]');
    var steps = document.querySelectorAll('[data-steps] > li');
    var bar = document.querySelector('[data-steps-bar]');
    var words = [];
    if (text) {
      var walk = function (node) {
        Array.prototype.slice.call(node.childNodes).forEach(function (child) {
          if (child.nodeType !== 3) return walk(child);
          var frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part.trim()) return frag.appendChild(document.createTextNode(part));
            words.push(el('span', 'w', part, frag));
          });
          node.replaceChild(frag, child);
        });
      };
      walk(text);
      text.classList.add('is-armed');
    }
    if (!words.length && !steps.length) return;
    var update = function () {
      var h = window.innerHeight;
      var bottom = window.scrollY + h >= document.documentElement.scrollHeight - 2;
      if (words.length) {
        var r = text.getBoundingClientRect();
        var p = bottom ? 1 : (h * 0.85 - r.top) / (r.height + h * 0.35);
        var lit = Math.round(Math.max(0, Math.min(1, p)) * words.length);
        words.forEach(function (w, k) { w.classList.toggle('on', k < lit); });
      }
      var active = 0;
      Array.prototype.forEach.call(steps, function (li, k) { if (li.getBoundingClientRect().top < h * 0.6) active = k; });
      Array.prototype.forEach.call(steps, function (li, k) { li.classList.toggle('is-active', k === active); });
      if (bar) bar.style.transform = 'scaleX(' + (active + 1) / steps.length + ')';
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  // Brillo bajo el cursor y botones que se le acercan
  function pointerFx() {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    document.addEventListener('pointermove', function (e) {
      var card = e.target.closest && e.target.closest('.card, .card-elevated, .card-compact, .cap, .steps li');
      if (!card) return;
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });
    Array.prototype.forEach.call(document.querySelectorAll('.home .btn-primary, .home .btn-secondary'), function (b) {
      b.addEventListener('pointermove', function (e) {
        var r = b.getBoundingClientRect();
        b.style.translate = ((e.clientX - r.left - r.width / 2) * 0.18) + 'px ' + ((e.clientY - r.top - r.height / 2) * 0.28) + 'px';
      });
      b.addEventListener('pointerleave', function () { b.style.translate = ''; });
    });
  }

  // Accesos de la portada: en pantallas anchas, bajar mueve las tarjetas de costado
  function sideScroll() {
    var box = document.querySelector('.menu');
    var track = box && box.querySelector('.caps');
    if (!track) return;
    var wide = window.matchMedia('(min-width: 900px) and (min-height: 620px)');
    var distance = 0;
    var update = function () {
      if (!distance) return;
      var p = Math.max(0, Math.min(1, -box.getBoundingClientRect().top / distance));
      track.style.transform = 'translateX(' + (-p * distance) + 'px)';
    };
    var measure = function () {
      box.classList.toggle('is-side', wide.matches);
      track.style.transform = '';
      box.style.height = '';
      distance = wide.matches ? Math.max(0, track.scrollWidth - track.parentElement.clientWidth) : 0;
      if (distance) box.style.height = (window.innerHeight + distance) + 'px';
      else box.classList.remove('is-side');
      update();
    };
    // Con teclado, la tarjeta enfocada se trae a la vista
    track.addEventListener('focusin', function (e) {
      if (!distance) return;
      var p = Math.max(0, Math.min(1, e.target.closest('li').offsetLeft / distance));
      track.parentElement.scrollLeft = 0;
      window.scrollTo(0, window.scrollY + box.getBoundingClientRect().top + p * distance);
    });
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', measure);
    window.addEventListener('load', measure);
    document.addEventListener('cripta:gate', measure);
    measure();
  }

  function motion() {
    navScroll();
    if (QUIET) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-split]'), splitTitle);
    reveals();
    scrollStory();
    pointerFx();
    sideScroll();
  }

  document.addEventListener('DOMContentLoaded', function () {
    decorateNav();
    siteFooter();
    mountAds();
    motion();
  });
})();
