// Marco común de todas las páginas: tema claro/oscuro, logo e íconos de la barra y anuncios.
// Va en el <head>, antes de pintar, para que el tema no parpadee.
(function () {
  var root = document.documentElement;
  var KEY = 'criptaTheme';
  var base = (document.currentScript.getAttribute('src') || '').replace(/js\/core\/shell\.js.*$/, '');

  root.setAttribute('data-theme', localStorage.getItem(KEY) === 'light' ? 'light' : 'dark');

  // Los colores de Tailwind de cada página pasan a seguir el tema
  var v = function (name) { return 'rgb(var(--c-' + name + ') / <alpha-value>)'; };
  var COLORS = {
    'bg-deep': v('bg'), 'bg-violet': v('bg'), 'bg-panel': v('panel'), 'bg-card': v('panel'), 'bg-hover': v('hover'),
    'violet-soft': v('link'), 'violet-bright': v('link'), 'silver-soft': v('ink-2'), 'silver-muted': v('ink-3'), 'white-warm': v('ink')
  };
  function themeTailwind() {
    if (!window.tailwind) return;
    var cfg = window.tailwind.config || {};
    var theme = cfg.theme || {};
    var extend = theme.extend || {};
    window.tailwind.config = Object.assign({}, cfg, {
      theme: Object.assign({}, theme, { extend: Object.assign({}, extend, { colors: Object.assign({}, extend.colors, COLORS) }) })
    });
  }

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
    vtt: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9z"/><path d="m4 7.500 8 4.500 8-4.500M12 12v9"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19"/>',
    moon: '<path d="M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z"/>'
  };

  function addIcons(nav) {
    var items = nav.querySelectorAll('.nav-link:not([data-icon])');
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      var key = el.id === 'navVtt' ? 'vtt' : ((el.getAttribute('href') || '').split('/').pop() || '').replace('.html', '');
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
    icon.href = base + 'images/logo-cripta.png';

    var brand = links.parentElement.querySelector('a');
    if (brand) {
      brand.classList.add('site-brand');
      brand.innerHTML = '<img src="' + base + 'images/logo-cripta.png" alt="" width="34" height="34"><span>La Cripta</span>';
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
    links.parentElement.appendChild(themeButton());
    addIcons(nav);
    // La cuenta y el VTT se agregan después: cada vez que aparecen, reciben su ícono
    new MutationObserver(function () { addIcons(nav); }).observe(nav, { childList: true, subtree: true });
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

  // Páginas de formularios, juego o administración: sin publicidad
  var SIN_ANUNCIOS = /\/(admin|cuenta|verificar|restablecer|vincular-discord|mesa|creacion-personaje|aventura-editor|aventura-play)(\.html)?$/;
  // En la computadora de desarrollo se ven los huecos vacíos, para saber dónde caen
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  // Reparte los huecos sin tener que tocar cada página
  function placeAds() {
    if (SIN_ANUNCIOS.test(location.pathname)) return;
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
    if (!adsenseLoaded) {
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
    slot.replaceChildren(ins);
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
    var ads = window.CRIPTA_ADS || {};
    var google = ads.adsense || {};
    var slots = document.querySelectorAll('[data-ad]');
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      var kind = slot.getAttribute('data-ad');
      var block = google.bloques && google.bloques[kind];
      var list = ads[kind] || [];
      slot.hidden = false;
      if (google.client && block) adsense(slot, kind, google.client, block);
      else if (list.length) houseAd(slot, list[Math.floor(Math.random() * list.length)]);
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

  document.addEventListener('DOMContentLoaded', function () {
    themeTailwind();
    decorateNav();
    mountAds();
  });
})();
