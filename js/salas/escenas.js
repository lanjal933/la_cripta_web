/* La Cripta · Salas · escenarios ilustrados de las historias cooperativas.
   Todo se dibuja por código: cada ambiente devuelve un <svg> de 800x360 armado por capas
   (fondo, medio, primer plano). Sin dependencias, sin red. Funciona en navegador y en Node.
   CriptaEscenas.svg(clave, { momento, esfera, alerta }) */
(function (raiz) {
  'use strict';

  var serie = 0; // hace únicos los ids de degradés entre un SVG y otro

  /* ---------- Color y números ---------- */
  function n(v) { return Math.round(v); }
  function d1(v) { return Math.round(v * 10) / 10; }
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function mez(a, b, t) {
    var A = rgb(a), B = rgb(b);
    t = Math.max(0, Math.min(1, t));
    return '#' + A.map(function (v, i) {
      return ('0' + Math.round(v + (B[i] - v) * t).toString(16)).slice(-2);
    }).join('');
  }
  function azar(semilla) {
    var s = 7;
    for (var i = 0; i < semilla.length; i++) s = (s * 31 + semilla.charCodeAt(i)) >>> 0;
    return function (a, b) {
      s = (s * 1664525 + 1013904223) >>> 0;
      var v = s / 4294967296;
      return a === undefined ? v : a + v * (b - a);
    };
  }

  /* ---------- Luz según el momento del día ---------- */
  var LUZ = {
    noche:    { cielo: ['#050816', '#14204a', '#3a4a80'], tinte: '#0b1440', kt: 0.36, haz: '#a9c2ff', hz: 0.34, fuego: 1,    bruma: '#22305f', nube: '#1a2550' },
    amanecer: { cielo: ['#33305f', '#b5607f', '#ffc08a'], tinte: '#b5607f', kt: 0.2,  haz: '#ffbfa0', hz: 0.5,  fuego: 0.72, bruma: '#8a5a78', nube: '#d98a92' },
    dia:      { cielo: ['#3d7fb5', '#8cc2dc', '#e9f1df'], tinte: '#d9d3b4', kt: 0.2, haz: '#fff3cc', hz: 0.66, fuego: 0.5,  bruma: '#8f9da0', nube: '#ffffff' },
    tarde:    { cielo: ['#3b2350', '#c2502f', '#ffb648'], tinte: '#a8431c', kt: 0.21, haz: '#ff9f45', hz: 0.55, fuego: 0.8,  bruma: '#85452f', nube: '#8c3a3a' }
  };

  var ESTILO = '<style>' +
    '.ces-f,.ces-c,.ces-r{transform-box:fill-box}' +
    '.ces-f{transform-origin:50% 100%;animation:cesF 1.3s ease-in-out infinite alternate}' +
    '.ces-g{animation:cesG 2.3s ease-in-out infinite alternate}' +
    '.ces-p{animation:cesP 4.5s ease-in-out infinite alternate}' +
    '.ces-n{animation:cesN 26s ease-in-out infinite alternate}' +
    '.ces-m{animation:cesM 9s linear infinite}' +
    '.ces-o{animation:cesO 5s ease-in-out infinite alternate}' +
    '.ces-c{transform-origin:50% 0;animation:cesC 5.5s ease-in-out infinite alternate}' +
    '.ces-r{transform-origin:50% 50%;animation:cesR 90s linear infinite}' +
    '.ces-l{animation:cesL 8s linear infinite}' +
    '@keyframes cesF{0%{transform:scale(1,1)}30%{transform:scale(.93,1.08) skewX(2deg)}65%{transform:scale(1.05,.94) skewX(-3deg)}100%{transform:scale(.96,1.1) skewX(1deg)}}' +
    '@keyframes cesG{0%{opacity:.72}35%{opacity:1}60%{opacity:.8}100%{opacity:.95}}' +
    '@keyframes cesP{from{opacity:.5}to{opacity:1}}' +
    '@keyframes cesN{from{transform:translateX(-45px)}to{transform:translateX(45px)}}' +
    '@keyframes cesM{0%{transform:translate(0,14px);opacity:0}25%{opacity:.9}75%{opacity:.6}100%{transform:translate(12px,-42px);opacity:0}}' +
    '@keyframes cesO{from{transform:translateY(-4px)}to{transform:translateY(5px)}}' +
    '@keyframes cesC{from{transform:rotate(-2.2deg)}to{transform:rotate(2.2deg)}}' +
    '@keyframes cesR{to{transform:rotate(360deg)}}' +
    '@keyframes cesL{0%,91%,95%,100%{opacity:0}92%,94%{opacity:.9}96%{opacity:.5}}' +
    '@media (prefers-reduced-motion:reduce){.ces *{animation:none!important}.ces-l{opacity:0}}' +
    '</style>';

  /* ---------- Siluetas (pies en y=0, 100 de alto) ---------- */
  var FIG = {
    capa: '<path d="M-17 0C-19-30-17-60-10-73C-12-88-7-99 0-100C7-99 12-88 10-73C17-60 19-30 17 0Q12-4 8 0Q3-4-2 0Q-8-5-12 0Q-15-3-17 0Z"/>',
    baston: '<path d="M-17 0C-19-30-17-60-10-73C-12-88-7-99 0-100C7-99 12-88 10-73C17-60 19-30 17 0Q12-4 8 0Q3-4-2 0Q-8-5-12 0Q-15-3-17 0Z"/><path d="M10-66L24-54L22-49L10-55Z"/><path d="M21 0L23-108H26L24.500 0Z"/><path d="M24.500-122L30-113L24.500-104L19-113Z"/>',
    guerrero: '<path d="M-12 0L-11-44H11L13 0H4L1-36L-4 0Z"/><path d="M-12-40L-17-76Q0-86 17-76L12-40Z"/><circle cy="-91" r="8.500"/><path d="M-5-84H5V-76H-5Z"/><path d="M-17-76Q-25-60-21-42L-15-42L-13-70Z"/><path d="M17-76Q26-62 23-42L17-42L13-70Z"/><circle cx="-3" cy="-60" r="15"/><path d="M12-82L-22-28L-25-31L8-85Z"/>',
    arquera: '<path d="M-10 0L-8-48H9L11 0H4L1-38L-3 0Z"/><path d="M-13-32Q-15-66-8-78H8Q15-66 13-32Q0-26-13-32Z"/><path d="M-8-78Q-9-98 0-99Q9-98 8-78Z"/><path d="M8-72L22-62L20-57L7-62Z"/><path d="M20-104Q40-60 20-16L18-17Q34-60 18-103Z"/><path d="M-13-86L-4-52L-9-50L-18-84Z"/>',
    bajo: '<path d="M-13 0L-13-26H13L13 0H4L0-20L-4 0Z"/><path d="M-15-22L-18-50Q0-60 18-50L15-22Z"/><circle cy="-63" r="10"/><path d="M-9-60Q0-36 9-60Z"/><path d="M-18-50Q-26-36-20-24L-14-26Z"/><path d="M18-50L27-32L22-28L13-40Z"/><path d="M24-6L25-84H28L27-6Z"/><path d="M27-84Q42-82 40-62Q34-68 27-68Z"/>',
    guardia: '<path d="M-13 0L-11-44H11L13 0H4L1-37H-1L-4 0Z"/><path d="M-12-36L-16-77Q0-85 16-77L12-36Q0-31-12-36Z"/><ellipse cx="-16" cy="-75" rx="7" ry="6"/><ellipse cx="16" cy="-75" rx="7" ry="6"/><path d="M-21-74Q-26-58-20-42L-14-44L-13-70Z"/><path d="M21-74Q29-64 27-52L20-50L14-66Z"/><path d="M-8-79V-90Q-8-100 0-101Q8-100 8-90V-79L3-76H-3Z"/><path d="M-3-99Q4-114 16-102Q8-104 4-98Z"/><path d="M24 2L25-124H27.500L27 2Z"/><path d="M26-144L31-124L26-120L21-124Z"/>',
    sentado: '<path d="M-20 0Q-22-16-12-22Q-18-44-6-54Q-9-70 2-72Q13-71 11-56Q20-46 17-26L30-24Q36-22 34 0H26L24-13L8-10L6 0Z"/>',
    orador: '<path d="M-15 0Q-17-40-10-72H10Q17-40 15 0Q0-5-15 0Z"/><circle cy="-88" r="9"/><path d="M-9-88Q-10-100 0-100Q11-99 10-84Q12-74 7-72L6-86Z"/><path d="M8-72L26-94L30-91L13-60Z"/><path d="M-8-72L-24-52L-20-48L-6-60Z"/>',
    mago: '<path d="M-22 0C-20-34-16-62-9-74Q-6-80-6-84Q-7-99 0-101Q7-99 6-84Q6-80 9-74C16-62 20-34 24-4Q17 6 11-2Q5 9 0-1Q-7 10-12-1Q-17 6-22 0Z"/><path d="M-9-73L-38-60L-46-68L-44-56L-36-48L-10-56Z"/><path d="M9-73L36-66L46-76L45-62L36-54L10-56Z"/><path d="M-8-97L-6-112L-2-102L0-116L3-102L7-112L8-97Z"/>'
  };

  /* ---------- Contexto de dibujo ---------- */
  function crear(clave, op) {
    op = op || {};
    var c = {};
    c.u = 'ces' + (++serie) + '_';
    c.mom = LUZ[op.momento] ? op.momento : 'noche';
    c.L = LUZ[c.mom];
    c.al = Number(op.alerta) >= 60;
    c.esf = !!op.esfera;
    c.vil = clave.charAt(0) === 'v';
    c.rnd = azar(clave);
    c.defs = '';
    c.cache = {};
    c.nid = 0;
    c.tor = c.al ? ['#ff3b1f', '#ff7a3a', '#ffd9a0'] : c.vil ? ['#3f7dff', '#76b8ff', '#e6f6ff'] : ['#2fae5c', '#7fe07a', '#f0ffc0'];
    return c;
  }
  // Tiñe un color con la luz del momento; z (0 a 1) lo hunde en la bruma.
  function k(c, h, z) {
    var o = mez(h, c.L.tinte, c.L.kt);
    if (c.mom === 'noche') o = mez(o, '#02040c', 0.12);
    if (c.al) o = mez(o, '#5a1010', 0.13);
    return z ? mez(o, c.L.bruma, z) : o;
  }
  function lin(c, paradas, vert) {
    var key = 'l' + paradas.join() + vert;
    if (!c.cache[key]) {
      var id = c.u + (c.nid++);
      c.defs += '<linearGradient id="' + id + '"' + (vert === false ? '' : ' x2="0" y2="1"') + '>' + pasos(paradas) + '</linearGradient>';
      c.cache[key] = 'url(#' + id + ')';
    }
    return c.cache[key];
  }
  function pasos(p) {
    return p.map(function (s, i) {
      var q = s.split('/');
      return '<stop offset="' + (q[2] || d1(i / (p.length - 1) * 100) / 100) + '" stop-color="' + q[0] + '"' + (q[1] ? ' stop-opacity="' + q[1] + '"' : '') + '/>';
    }).join('');
  }
  function rad(c, col) {
    var key = 'r' + col;
    if (!c.cache[key]) {
      var id = c.u + (c.nid++);
      c.defs += '<radialGradient id="' + id + '">' + pasos([col + '/1/0', col + '/.45/.35', col + '/.12/.7', col + '/0/1']) + '</radialGradient>';
      c.cache[key] = 'url(#' + id + ')';
    }
    return c.cache[key];
  }
  function halo(c, x, y, rx, ry, col, o, cl) {
    var e = '<ellipse cx="' + n(x) + '" cy="' + n(y) + '" rx="' + n(rx) + '" ry="' + n(ry) + '" fill="' + rad(c, col) + '"' + (cl ? ' class="' + cl + '"' : '') + '/>';
    return '<g opacity="' + d2(o) + '">' + e + '</g>';
  }
  function d2(v) { return Math.round(v * 100) / 100; }
  function pa(d, f, x) { return '<path d="' + d + '" fill="' + f + '"' + (x ? ' ' + x : '') + '/>'; }
  function tr(d, col, w, x) { return '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + w + '"' + (x ? ' ' + x : '') + '/>'; }
  function re(x, y, w, h, f, x2) { return '<rect x="' + d1(x) + '" y="' + d1(y) + '" width="' + d1(w) + '" height="' + d1(h) + '" fill="' + f + '"' + (x2 ? ' ' + x2 : '') + '/>'; }
  function ci(x, y, r, f, x2) { return '<circle cx="' + d1(x) + '" cy="' + d1(y) + '" r="' + d1(r) + '" fill="' + f + '"' + (x2 ? ' ' + x2 : '') + '/>'; }
  function el(x, y, a, b, f, x2) { return '<ellipse cx="' + d1(x) + '" cy="' + d1(y) + '" rx="' + d1(a) + '" ry="' + d1(b) + '" fill="' + f + '"' + (x2 ? ' ' + x2 : '') + '/>'; }
  function poli(ps) { return 'M' + ps.map(function (p) { return n(p[0]) + ' ' + n(p[1]); }).join('L') + 'Z'; }
  // Agrupa muchas piezas por color para que el SVG pese poco.
  function lote() {
    var m = {}, orden = [];
    return {
      p: function (col, d) { if (!m[col]) { m[col] = ''; orden.push(col); } m[col] += d; },
      s: function (x) { return orden.map(function (q) { return pa(m[q], q, x); }).join(''); }
    };
  }

  /* ---------- Piezas ---------- */
  function fig(c, tipo, x, y, h, col, borde, x2) {
    var key = 'f' + tipo;
    if (!c.cache[key]) {
      c.cache[key] = c.u + (c.nid++);
      c.defs += '<g id="' + c.cache[key] + '">' + FIG[tipo] + '</g>';
    }
    var s = d2(h / 100), u = '<use href="#' + c.cache[key] + '"';
    return '<g transform="translate(' + n(x) + ' ' + n(y) + ') scale(' + s + ')"' + (x2 ? ' ' + x2 : '') + '>' +
      (borde ? u + ' x="' + d1(-1.1 / s * 1.1) + '" y="' + d1(-0.7 / s) + '" fill="' + borde + '"/>' : '') + u + ' fill="' + col + '"/></g>';
  }
  function sombraPie(c, x, y, w) { return halo(c, x, y, w, w * 0.22, '#000000', 0.7); }

  // El grupo, de espaldas, en primer plano.
  function grupo(c, x, y, h, borde, col) {
    var o = '', q = [['baston', -62, 1], ['guerrero', -18, 1.06], ['arquera', 26, 0.98], ['bajo', 66, 1]];
    col = col || '#07080f';
    q.forEach(function (f) {
      o += sombraPie(c, x + f[1] * h / 90, y, h * 0.42) + fig(c, f[0], x + f[1] * h / 90, y, h * f[2], col, borde);
    });
    return o;
  }

  function cielo(c, x, y, w, h, o) {
    o = o || {};
    var L = c.L, s = re(x, y, w, h, lin(c, o.nublado ? L.cielo.map(function (q) { return mez(q, '#30343f', 0.4); }) : L.cielo));
    var i, ax = x + w * (o.ax || 0.7), ay, R = o.r || 20, luz = '';
    if (c.mom === 'noche') {
      var e = '';
      for (i = 0; i < (o.est || 34); i++) e += 'M' + n(x + c.rnd() * w) + ' ' + n(y + c.rnd() * h * 0.7) + 'h1.300v1.300h-1.300z';
      s += pa(e, '#dfe8ff', 'opacity=".75"');
      ay = y + h * (o.ay || 0.24);
      luz = halo(c, ax, ay, R * 6, R * 6, '#9fb8ff', 0.6, 'ces-p') + ci(ax, ay, R, '#eef2ff') +
        pa('M' + n(ax - R * 0.4) + ' ' + n(ay - R * 0.3) + 'h.1M' + n(ax + R * 0.3) + ' ' + n(ay + R * 0.2) + 'h.1', 'none', 'stroke="#c3cdec" stroke-width="' + n(R * 0.45) + '" stroke-linecap="round"');
    } else {
      ay = y + h * (c.mom === 'dia' ? (o.ay || 0.24) : (o.ayb || 0.62));
      var cs = c.mom === 'dia' ? '#fffbe0' : c.mom === 'tarde' ? '#ffd27a' : '#ffe3c0';
      luz = halo(c, ax, ay, R * 9, R * 8, c.L.haz, 0.95, 'ces-p') + ci(ax, ay, R * (c.mom === 'dia' ? 1 : 1.35), cs);
    }
    return s + luz;
  }
  function nubes(c, y, m, op, esc) {
    var o = '';
    for (var i = 0; i < m; i++) {
      var x = c.rnd(-40, 800), w = c.rnd(90, 200) * (esc || 1), yy = y + c.rnd(-28, 28);
      o += '<path d="M' + n(x) + ' ' + n(yy) + 'q' + n(w * 0.12) + ' ' + n(-w * 0.13) + ' ' + n(w * 0.3) + ' ' + n(-w * 0.09) + 'q' + n(w * 0.16) + ' ' + n(-w * 0.17) + ' ' + n(w * 0.36) + ' ' + n(-w * 0.03) + 'q' + n(w * 0.22) + ' ' + n(-w * 0.06) + ' ' + n(w * 0.34) + ' ' + n(w * 0.12) + 'z"/>';
    }
    return '<g fill="' + c.L.nube + '" opacity="' + op + '" class="ces-n">' + o + '</g>';
  }
  function niebla(c, y, op, col) {
    var o = '';
    for (var i = 0; i < 5; i++) o += el(i * 200 + c.rnd(-40, 40), y + c.rnd(-12, 12), c.rnd(190, 270), c.rnd(24, 46), rad(c, col || c.L.bruma));
    return '<g class="ces-n" opacity="' + op + '">' + o + '</g>';
  }
  function motas(c, m, col, x0, x1, y0, y1) {
    var o = '';
    for (var i = 0; i < m; i++) o += ci(c.rnd(x0 || 60, x1 || 740), c.rnd(y0 || 80, y1 || 320), c.rnd(0.8, 2.1), col, 'class="ces-m" style="animation-delay:-' + d1(c.rnd(0, 9)) + 's"');
    return o;
  }
  function haz(c, x1, x2, y1, X1, X2, y2, op) {
    var h = c.L.haz, f = lin(c, [h + '/.85', h + '/.3', h + '/.05']);
    return '<g opacity="' + d2(c.L.hz * (op || 1)) + '" class="ces-p">' + pa(poli([[x1, y1], [x2, y1], [X2, y2], [X1, y2]]), f) + '</g>' +
      halo(c, (X1 + X2) / 2, y2, Math.abs(X2 - X1) * 0.75, 17, h, c.L.hz * 1.1 * (op || 1));
  }
  function antorcha(c, x, y, s, col, radio, suelta) {
    var t = col || c.tor, f = c.L.fuego, a = 'style="animation-delay:-' + d1(c.rnd(0, 2)) + 's"';
    return halo(c, x, y - 10 * s, (radio || 120) * s, (radio || 120) * s, t[0], 0.75 * f + 0.1, 'ces-g') +
      (suelta ? '' : pa('M' + d1(x - 4 * s) + ' ' + n(y) + 'h' + d1(8 * s) + 'l' + d1(-2 * s) + ' ' + d1(24 * s) + 'h' + d1(-4 * s) + 'z', '#1a1310') +
      pa('M' + d1(x - 6 * s) + ' ' + d1(y - 1) + 'h' + d1(12 * s) + 'v' + d1(4 * s) + 'h' + d1(-12 * s) + 'z', '#3a3230')) +
      '<g transform="translate(' + d1(x) + ' ' + d1(y) + ') scale(' + d2(s) + ')"><g class="ces-f" ' + a + '>' +
      pa('M-8 0C-13-12-4-16-5-30C2-24 2-20 4-16C6-19 6-22 5-25C13-15 12-6 8 0Z', t[0]) +
      pa('M-5 0C-8-9-1-12-1-21C5-13 8-7 5 0Z', t[1]) + pa('M-2.500 0C-4-5 0-7 0-12C3-7 4-3 2.500 0Z', t[2]) + '</g></g>';
  }
  function vela(c, x, y, h) {
    return halo(c, x, y - h - 5, 42, 38, '#ffb347', 0.55, 'ces-g') + re(x - 2.5, y - h, 5, h, '#d8cba6') +
      '<g transform="translate(' + d1(x) + ' ' + d1(y - h) + ')"><path class="ces-f" d="M-2.500 0Q-4-5 0-11Q4-5 2.500 0Z" fill="#ffe08a"/></g>';
  }
  function muro(c, x, y, w, h, col, z, bw, bh) {
    var L = lote(), fila = 0, yy, xx, a;
    bw = bw || 54; bh = bh || 26;
    for (yy = y; yy < y + h; yy += bh, fila++) {
      for (xx = x - (fila % 2) * bw * 0.5; xx < x + w; xx += a) {
        a = bw * c.rnd(0.7, 1.25);
        var X0 = Math.max(x, xx) + 1, X1 = Math.min(x + w, xx + a) - 1, H = Math.min(bh, y + h - yy) - 2;
        if (X1 - X0 < 4 || H < 3) continue;
        L.p(k(c, mez(col, ['#000000', '#000000', '#8a93a8', '#000000'][n(c.rnd(0, 3))], [0.02, 0.1, 0.07, 0.18][n(c.rnd(0, 3))]), z),
          'M' + n(X0) + ' ' + n(yy + 1 + c.rnd()) + 'H' + n(X1) + 'V' + n(yy + H + c.rnd()) + 'H' + n(X0) + 'z');
      }
    }
    return re(x, y, w, h, k(c, mez(col, '#000000', 0.42), z)) + L.s();
  }
  // Piso de losas en perspectiva hacia (vx, vy).
  function piso(c, y0, col, vx, vy, z) {
    var L = lote(), i, j, ys = [y0], K = (y0 - vy), t;
    vx = vx || 400; vy = vy === undefined ? y0 - 60 : vy; K = y0 - vy;
    for (i = 1; ys[ys.length - 1] < 364; i++) ys.push(vy + K / (1 - i * 0.115));
    for (i = 0; i < ys.length - 1; i++) {
      var a = (ys[i] - vy) / (360 - vy), b = (Math.min(ys[i + 1], 372) - vy) / (360 - vy), des = i % 2 ? 0.5 : 0;
      for (j = -14; j < 14; j++) {
        var p = (j + des) * 92, q = p + 92;
        if (vx + q * b < -10 && vx + q * a < -10 || vx + p * b > 810 && vx + p * a > 810) continue;
        t = c.rnd(0, 0.26);
        L.p(k(c, mez(col, '#000000', n(t * 12) / 12), (z || 0) * (1 - i / ys.length)),
          poli([[vx + p * a + 1, ys[i] + 1], [vx + q * a - 1, ys[i] + 1], [vx + q * b - 1, Math.min(ys[i + 1], 372) - 1], [vx + p * b + 1, Math.min(ys[i + 1], 372) - 1]]));
      }
    }
    return re(0, y0, 800, 361 - y0, k(c, mez(col, '#000000', 0.5))) + L.s();
  }
  // Pasillo en perspectiva real: muros, losas y arcos. o.puertas: celdas a los lados.
  function pasillo(c, o) {
    var vx = o.vx || 400, vy = o.vy || 158, F = 400, Z = o.z || 6.2, col = o.col || '#3a404c', L = lote(), s, i, j, z, q;
    var X = function (x, zz) { return vx + x * F / zz; }, Y = function (y, zz) { return vy + y * F / zz; };
    var niv = function (zz) { return Math.pow(Math.max(0, (zz - 0.8) / (Z - 0.8)), 0.8) * (o.bruma || 0.72); };
    s = re(0, 0, 800, 360, k(c, mez(col, '#000000', 0.55)));
    for (z = Z; z > 0.75; z -= 0.42) {
      var za = z, zb = Math.max(0.72, z - 0.42), P = niv((za + zb) / 2);
      for (i = 0; i < 6; i++) {
        for (j = -1; j < 2; j += 2) {
          var ya = -0.62 + i * 0.187, yb = ya + 0.187, t = n(c.rnd(0, 3)) * 0.07;
          L.p(k(c, mez(col, '#000000', t + (j > 0 ? 0.12 : 0)), P), poli([[X(j, za) , Y(ya, za) + 1], [X(j, zb) - j, Y(ya, zb) + 1], [X(j, zb) - j, Y(yb, zb) - 1], [X(j, za), Y(yb, za) - 1]]));
        }
        var xa = -1 + i / 3, xb = xa + 1 / 3;
        L.p(k(c, mez(o.piso || col, '#000000', 0.18 + n(c.rnd(0, 3)) * 0.06), P), poli([[X(xa, za) + 1, Y(0.5, za)], [X(xb, za) - 1, Y(0.5, za)], [X(xb, zb) - 1, Y(0.5, zb) - 1], [X(xa, zb) + 1, Y(0.5, zb) - 1]]));
      }
    }
    s += L.s();
    s += re(X(-1, Z), Y(-0.62, Z), 2 * F / Z, 1.12 * F / Z, k(c, col, niv(Z)));
    s += o.fondo ? o.fondo(X, Y, Z) : '';
    (o.puertas || []).forEach(function (p) {
      var j2 = p[0], a = p[1], b = a - 0.55, bar = '', m;
      s += pa(poli([[X(j2, a), Y(-0.28, a)], [X(j2, b), Y(-0.28, b)], [X(j2, b), Y(0.48, b)], [X(j2, a), Y(0.48, a)]]), k(c, '#07080d', niv(a) * 0.5));
      for (m = 0; m <= 6; m++) { q = a - m * 0.55 / 6; bar += 'M' + d1(X(j2, q)) + ' ' + n(Y(-0.28, q)) + 'V' + n(Y(0.48, q)); }
      bar += 'M' + n(X(j2, a)) + ' ' + n(Y(0.08, a)) + 'L' + n(X(j2, b)) + ' ' + n(Y(0.08, b));
      s += tr(bar, k(c, '#6b7280', niv(a)), d1(5 / a));
    });
    (o.arcos || [5, 3.6, 2.5, 1.7, 1.1]).forEach(function (zz, ix) {
      var x0 = X(-1.02, zz), x1 = X(1.02, zz), a0 = X(-0.84, zz), a1 = X(0.84, zz), yt = Y(-0.64, zz), yf = Y(0.52, zz), ys = Y(-0.2, zz), r = (a1 - a0) / 2, h = Y(-0.2, zz) - Y(-0.55, zz);
      var d = 'M' + n(a0) + ' ' + n(yf) + 'V' + n(ys) + 'A' + n(r) + ' ' + n(h) + ' 0 0 1 ' + n(a1) + ' ' + n(ys) + 'V' + n(yf);
      s += pa('M' + n(x0) + ' ' + n(yt - 300 / zz) + 'H' + n(x1) + 'V' + n(yf) + 'H' + n(a1) + 'V' + n(ys) + 'A' + n(r) + ' ' + n(h) + ' 0 0 0 ' + n(a0) + ' ' + n(ys) + 'V' + n(yf) + 'H' + n(x0) + 'Z', k(c, mez(col, '#000000', 0.34), niv(zz) * 0.95));
      s += tr(d, k(c, mez(col, '#c8d0e0', 0.22), niv(zz)), d1(7 / zz), 'opacity=".8"');
      if (o.antorchas && o.antorchas.indexOf(ix) >= 0) {
        s += antorcha(c, X(-0.92, zz), Y(-0.1, zz), 1.9 / zz, o.torcol) + antorcha(c, X(0.92, zz), Y(-0.1, zz), 1.9 / zz, o.torcol);
        s += halo(c, vx, yf, r * 0.9, 34 / zz, (o.torcol || c.tor)[0], 0.4, 'ces-g');
      }
    });
    return s;
  }
  function ventana(c, x, y, w, h, o) {
    o = o || {};
    var id = c.u + (c.nid++), d = o.recta ? 'M' + x + ' ' + (y + h) + 'V' + y + 'H' + (x + w) + 'V' + (y + h) + 'Z' : 'M' + x + ' ' + (y + h) + 'V' + (y + w / 2) + 'A' + w / 2 + ' ' + w / 2 + ' 0 0 1 ' + (x + w) + ' ' + (y + w / 2) + 'V' + (y + h) + 'Z';
    c.defs += '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>';
    var s = tr(d, k(c, '#14161f'), 13) + '<g clip-path="url(#' + id + ')">' + cielo(c, x, y, w, h, { r: o.r || Math.min(w, h) * 0.17, est: 10, ay: 0.4, ayb: 0.55, ax: 0.6 }) + (o.dentro || '') + '</g>', b = '';
    for (var i = 1; i < (o.barras || 4); i++) b += 'M' + d1(x + w * i / (o.barras || 4)) + ' ' + y + 'v' + h;
    if (o.barras !== 0) s += tr(b + 'M' + x + ' ' + n(y + h * 0.55) + 'h' + w, '#0d0e14', 4);
    return s + tr('M' + (x - 9) + ' ' + (y + h + 5) + 'h' + (w + 18), k(c, '#6a7080'), 7);
  }
  // Rejilla en el techo: por acá se nota la hora incluso bajo tierra.
  function rejilla(c, x, w, xf, wf, yf, op) {
    var b = '';
    for (var i = 1; i < 6; i++) b += 'M' + n(x - w / 2 + w * i / 6) + ' 0v12';
    return re(x - w / 2, 0, w, 11, c.L.cielo[2]) + tr(b + 'M' + n(x - w / 2) + ' 12h' + n(w), '#0a0b10', 4) + haz(c, x - w / 2, x + w / 2, 12, xf - wf / 2, xf + wf / 2, yf, op || 1);
  }
  function runas(c, lista, col, w, cl) {
    var g = ['M0 8V-8L6-3M0 0L6 4', 'M-5 8L0-8L5 8M-3 1H3', 'M0-8V8M-5-4L5 3M5-4L-5 3', 'M-4 8V-8L4 0L-4 3', 'M0 8V-3M0-3L-5-8M0-3L5-8M-4 4H4', 'M-4-7H4L-4 7H4', 'M0-8L5 0L0 8L-5 0ZM0-2V2'], o = '';
    lista.forEach(function (p, i) { o += '<path transform="translate(' + n(p[0]) + ' ' + n(p[1]) + ') scale(' + d2(p[2] || 1) + ')" d="' + g[(i * 3 + n(p[0])) % g.length] + '"/>'; });
    return '<g fill="none" stroke="' + col + '" stroke-width="' + (w || 1.8) + '" stroke-linecap="round" class="' + (cl || 'ces-p') + '">' + o + '</g>';
  }
  function circuloRunas(c, x, y, r, ap, col, m) {
    var l = [], i, a;
    for (i = 0; i < (m || 12); i++) { a = i / (m || 12) * 6.283; l.push([x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86 * ap, r / 95 * (0.6 + ap * 0.4)]); }
    var e = function (q, w) { return '<ellipse cx="' + n(x) + '" cy="' + n(y) + '" rx="' + n(r * q) + '" ry="' + n(r * q * ap) + '" fill="none" stroke="' + col + '" stroke-width="' + w + '"/>'; };
    return '<g class="ces-p">' + e(1, 2.5) + e(0.72, 1.6) + e(0.3, 1.4) + '</g>' + runas(c, l, col, 2);
  }
  function estante(c, x, y, w, h, filas, tonos, z) {
    var mad = k(c, '#2c1c14', z), s = re(x - 5, y - 6, w + 10, h + 6, k(c, '#1a100c', z)), L = lote(), f, fh = h / filas, xx, a, b;
    for (f = 0; f < filas; f++) {
      for (xx = x + 2; xx < x + w - 5; xx += a) {
        a = c.rnd(5, 12); b = fh * c.rnd(0.55, 0.84);
        if (c.rnd() < 0.09) { a = 13; continue; }
        L.p(k(c, tonos[n(c.rnd(0, tonos.length - 1))], z), 'M' + n(xx) + ' ' + n(y + fh * (f + 1) - 4 - b) + 'h' + n(a - 1) + 'v' + n(b) + 'h-' + n(a - 1) + 'z');
      }
      s += re(x - 5, y + fh * (f + 1) - 4, w + 10, 5, mad);
    }
    return s + L.s() + tr('M' + n(x - 3) + ' ' + n(y - 4) + 'V' + n(y + h) + 'M' + n(x + w + 3) + ' ' + n(y - 4) + 'V' + n(y + h), mad, 6);
  }
  function cadena(c, x, y, l, col) {
    return tr('M' + n(x) + ' ' + n(y) + 'v' + n(l), col || k(c, '#4a4f5c'), 4, 'stroke-dasharray="7 3" stroke-linecap="round" class="ces-c"');
  }
  function telarana(x, y, r, sx) {
    var o = '', i, a, b, q;
    for (i = 0; i < 5; i++) { a = i * 0.39; o += 'M' + x + ' ' + y + 'L' + n(x + Math.cos(a) * r * sx) + ' ' + n(y + Math.sin(a) * r); }
    for (q = 0.3; q < 1; q += 0.25) for (i = 0; i < 4; i++) { a = i * 0.39; b = a + 0.39; o += 'M' + n(x + Math.cos(a) * r * q * sx) + ' ' + n(y + Math.sin(a) * r * q) + 'Q' + n(x + Math.cos(a + 0.2) * r * q * 0.82 * sx) + ' ' + n(y + Math.sin(a + 0.2) * r * q * 0.82) + ' ' + n(x + Math.cos(b) * r * q * sx) + ' ' + n(y + Math.sin(b) * r * q); }
    return tr(o, '#aab4c8', 0.8, 'opacity=".4"');
  }
  // Boca de roca: bóveda irregular con piso casi plano; pinta todo menos el hueco.
  function roca(c, x, y, rx, ry, col, borde) {
    var p = [], i, a, q, m = 26, d, yp = y + ry * 0.72;
    for (i = 0; i < m; i++) {
      a = i / m * 6.283; q = c.rnd(0.9, 1.08);
      p.push([x + Math.cos(a) * rx * q, Math.min(y + Math.sin(a) * ry * q, yp + c.rnd(-2, 3))]);
    }
    d = 'M' + n((p[m - 1][0] + p[0][0]) / 2) + ' ' + n((p[m - 1][1] + p[0][1]) / 2);
    for (i = 0; i < m; i++) { q = p[(i + 1) % m]; d += 'Q' + n(p[i][0]) + ' ' + n(p[i][1]) + ' ' + n((p[i][0] + q[0]) / 2) + ' ' + n((p[i][1] + q[1]) / 2); }
    d += 'Z';
    return pa('M-10-10H810V370H-10Z' + d, col, 'fill-rule="evenodd"') + (borde ? tr(d, borde, 2, 'opacity=".5"') : '');
  }
  function barril(c, x, y, s) {
    return '<g transform="translate(' + n(x) + ' ' + n(y) + ') scale(' + s + ')">' + pa('M-17 0Q-24-24-17-48H17Q24-24 17 0Z', k(c, '#5a3a22')) + pa('M3 0Q8-24 3-48H17Q24-24 17 0Z', k(c, '#3a2415')) +
      tr('M-20-11Q0-7 20-11M-20-37Q0-33 20-37', k(c, '#8a8f99'), 3.5) + tr('M-8-1Q-11-24-8-47M4-1Q7-24 4-47', '#1c100a', 1) + el(0, -48, 17, 4, k(c, '#75502f')) + '</g>';
  }
  function caja(c, x, y, w, h) {
    return re(x, y - h, w, h, k(c, '#5b4129')) + tr('M' + n(x + 3) + ' ' + n(y - h + 3) + 'h' + n(w - 6) + 'v' + n(h - 6) + 'h-' + n(w - 6) + 'zM' + n(x + 3) + ' ' + n(y - 3) + 'L' + n(x + w - 3) + ' ' + n(y - h + 3), k(c, '#33221a'), 4) + re(x, y - h, w, 3, k(c, '#8a6540'));
  }
  function calavera(c, x, y, s) {
    return '<g transform="translate(' + n(x) + ' ' + n(y) + ') scale(' + s + ')">' + pa('M-9-4Q-11-18 0-18Q11-18 9-4L5-2V4H-5V-2Z', k(c, '#b9b29c')) + pa('M-6-8a2.600 2.600 0 1 0 5 0a2.600 2.600 0 1 0-5 0M1-8a2.600 2.600 0 1 0 5 0a2.600 2.600 0 1 0-5 0M-1-3L0-5L1-3Z', '#0c0b0e') + '</g>';
  }
  function columna(c, x, y, h, w, col, z, rota) {
    var f = lin(c, [k(c, mez(col, '#000000', 0.45), z), k(c, mez(col, '#ffffff', 0.14), z), k(c, mez(col, '#000000', 0.55), z)], false), t = y - h, s;
    s = rota ? pa('M' + n(x - w / 2) + ' ' + y + 'V' + n(t + 8) + 'l' + n(w * 0.22) + '-12l' + n(w * 0.2) + ' 9l' + n(w * 0.3) + '-16l' + n(w * 0.28) + ' 14V' + y + 'Z', f)
      : re(x - w / 2, t, w, h, f) + re(x - w * 0.68, t, w * 1.36, w * 0.28, f) + re(x - w * 0.6, t + w * 0.28, w * 1.2, w * 0.16, k(c, mez(col, '#000000', 0.5), z));
    return s + tr('M' + n(x - w * 0.22) + ' ' + n(t + w * 0.6) + 'V' + n(y - w * 0.3) + 'M' + n(x + w * 0.1) + ' ' + n(t + w * 0.6) + 'V' + n(y - w * 0.3), k(c, mez(col, '#000000', 0.5), z), 1.5, 'opacity=".6"') + re(x - w * 0.68, y - w * 0.3, w * 1.36, w * 0.3, f);
  }
  function altar(c, x, y, w, h, col, luz) {
    var a = k(c, col), b = k(c, mez(col, '#ffffff', 0.18)), d = k(c, mez(col, '#000000', 0.45));
    return sombraPie(c, x, y + 3, w * 0.8) + pa(poli([[x - w * 0.42, y - h + 12], [x + w * 0.42, y - h + 12], [x + w * 0.36, y - 12], [x - w * 0.36, y - 12]]), lin(c, [a, d])) + re(x - w * 0.46, y - 13, w * 0.92, 13, a) +
      pa(poli([[x - w * 0.44, y - h - 8], [x + w * 0.44, y - h - 8], [x + w * 0.5, y - h + 4], [x - w * 0.5, y - h + 4]]), b) + re(x - w * 0.5, y - h + 4, w, 9, a) +
      (luz ? runas(c, [[x - w * 0.22, y - h * 0.45, 1.1], [x, y - h * 0.45, 1.3], [x + w * 0.22, y - h * 0.45, 1.1]], luz) : '');
  }
  function primerPlano(c, izq, der) {
    var f = lin(c, ['#04050a/.95', '#04050a/.6', '#04050a/.2', '#04050a/0'], false), g = lin(c, ['#04050a/0', '#04050a/.2', '#04050a/.6', '#04050a/.95'], false);
    return (izq === 0 ? '' : re(0, 0, izq || 90, 360, f)) + (der === 0 ? '' : re(800 - (der || 90), 0, der || 90, 360, g));
  }
  function cristal(x, y, s, a, b, d) {
    return '<g transform="translate(' + n(x) + ' ' + n(y) + ') scale(' + s + ')">' + pa('M0-30L11-10L7 20L0 30L-7 20L-11-10Z', a) + pa('M0-30L-11-10L-7 20L0 30Z', b) + pa('M0-30L4-8L0 30L-3-8Z', d) + '</g>';
  }
  function cetro(x, y, s) {
    return '<g transform="translate(' + n(x) + ' ' + n(y) + ') scale(' + s + ')">' + pa('M-3-40H3L2 80L0 90L-2 80Z', '#dfe4ee') + pa('M0-40H3L2 80L0 90Z', '#8d96ad') + pa('M-7 2H7V8H-7ZM-5 44H5V49H-5Z', '#d9b45a') +
      pa('M-4-38Q-22-48-17-74Q-14-58-7-52ZM4-38Q22-48 17-74Q14-58 7-52Z', '#d9b45a') + ci(0, -60, 12, '#7a3cff') + ci(0, -60, 9, '#c9a2ff') + ci(-3, -63, 3.5, '#ffffff') + ci(0, 5, 2.4, '#ff4a5a') + '</g>';
  }
  function serpiente(x, y, r, col, w) {
    return '<g transform="translate(' + n(x) + ' ' + n(y) + ')">' + tr('M' + d1(r * 0.3) + ' ' + d1(-r * 0.954) + 'A' + r + ' ' + r + ' 0 1 1 ' + d1(-r * 0.12) + ' ' + d1(-r * 0.99), col, w, 'stroke-linecap="round"') +
      pa('M' + d1(-r * 0.2) + ' ' + d1(-r * 1.13) + 'q' + d1(r * 0.26) + '-3 ' + d1(r * 0.42) + ' ' + d1(r * 0.13) + 'q-' + d1(r * 0.18) + ' ' + d1(r * 0.17) + '-' + d1(r * 0.42) + ' ' + d1(r * 0.13) + 'z', col) + '</g>';
  }
  function guardias(c, x, y, h, m, sep, col, borde) {
    var o = '';
    for (var i = 0; i < m; i++) o += sombraPie(c, x + i * sep, y, h * 0.4) + fig(c, 'guardia', x + i * sep, y + (i % 2) * 5, h * (1 - (i % 2) * 0.05), col || '#090a11', borde) + pa('M' + d1(x + i * sep - h * 0.05) + ' ' + d1(y + (i % 2) * 5 - h * 0.87) + 'h' + d1(h * 0.1) + 'v' + d1(h * 0.018) + 'h-' + d1(h * 0.1) + 'z', '#ff5a3a', 'class="ces-p"');
    return o;
  }

  /* ---------- Ambientes de Moorgön ---------- */
  var A = {};

  A['m-celda'] = ['Celda de piedra negra con ventanuco enrejado y puerta de barrotes', function (c) {
    var s = muro(c, 0, 0, 800, 262, '#3b414e'), b = '', i;
    s += re(0, 0, 800, 262, lin(c, ['#04050c/.65', '#04050c/0', '#04050c/.25']));
    s += piso(c, 258, '#353a45', 400, 150);
    // puerta de barrotes con el pasillo detrás
    s += re(520, 62, 172, 200, k(c, '#12151d')) + muro(c, 528, 70, 156, 160, '#2a303b', 0.2, 34, 18) + pa('M528 262L560 226H652L684 262Z', k(c, '#20242e')) + antorcha(c, 632, 142, 1.35);
    for (i = 0; i < 9; i++) b += 'M' + (530 + i * 19) + ' 62V262';
    s += tr(b + 'M520 112H692M520 206H692', '#05060a', 7) + tr(b.replace(/M(\d+) /g, function (_, v) { return 'M' + (v - 2) + ' '; }), k(c, '#7a8494'), 1.4) + re(664, 150, 20, 26, '#0a0b10') + ci(674, 161, 3, k(c, '#8d95a5'));
    s += tr('M514 262V56H698V262', k(c, '#565d6c'), 12);
    s += ventana(c, 214, 48, 74, 66);
    s += haz(c, 216, 286, 100, 300, 470, 318, 1.05);
    // catre y paja
    s += pa('M52 246H206L226 282H60Z', k(c, '#5d4a31')) + pa('M60 282H226V292H60Z', k(c, '#33261a')) + tr('M66 292V318M220 292V318', k(c, '#33261a'), 7) + pa('M56 246Q92 226 122 244Q160 232 204 248L212 262H60Z', k(c, '#7d7560'));
    s += cadena(c, 382, 96, 62) + cadena(c, 430, 96, 50) + tr('M375 166a8 8 0 1 0 15 0M423 154a8 8 0 1 0 15 0', k(c, '#6a7080'), 3.500) + ci(382, 94, 6, k(c, '#6a7080')) + ci(430, 94, 6, k(c, '#6a7080'));
    s += sombraPie(c, 470, 298, 46) + fig(c, 'sentado', 466, 300, 92, '#0a0b12', mez(c.L.haz, '#000000', 0.35)) + sombraPie(c, 152, 262, 30) + fig(c, 'sentado', 140, 262, 82, '#0b0c14', mez(c.L.haz, '#000000', 0.5));
    s += tr('M320 322l20-6M334 326l24-2M356 318l18 7M302 330l22 4M610 320l22-5M596 326l26 3', k(c, '#a8935a'), 2);
    return s + motas(c, 9, c.L.haz, 230, 440, 110, 300) + niebla(c, 338, 0.35) + primerPlano(c, 70, 60);
  }];

  A['m-esfera'] = ['Hueco en el muro con una esfera luminosa y una serpiente que se muerde la cola', function (c) {
    var v = '#8a6bff', s = muro(c, 0, 0, 800, 290, '#343a48', 0, 78, 38), l = [], i, a;
    s += ventana(c, 96, 30, 66, 58) + haz(c, 98, 160, 80, 170, 330, 310, 0.9);
    s += piso(c, 284, '#2e333f', 400, 170);
    s += halo(c, 420, 170, 340, 240, v, 0.55, 'ces-p');
    s += pa('M322 262V158Q322 74 420 74Q518 74 518 158V262Z', '#07060f') + tr('M322 262V158Q322 74 420 74Q518 74 518 158V262', k(c, '#6d7488'), 14) + tr('M329 262V158Q329 81 420 81Q511 81 511 158V262', v, 2, 'opacity=".7"');
    s += pa('M306 258H534L548 282H292Z', k(c, '#5a6172')) + pa('M292 282H548V296H292Z', k(c, '#2b303c'));
    s += halo(c, 420, 178, 130, 130, '#6fe0ff', 0.75, 'ces-g') + serpiente(420, 176, 64, '#cdbcff', 5) + pa('M392 250Q420 268 448 250L440 262H400Z', '#241c3c');
    s += '<g class="ces-o">' + ci(420, 178, 42, lin(c, ['#e9fbff', '#7d8cff', '#3a1c86'])) + pa('M394 176Q410 158 424 174T448 168M398 192Q418 180 440 194', 'none', 'stroke="#eafcff" stroke-width="2.500" opacity=".8"') + el(406, 158, 13, 8, '#ffffff', 'opacity=".75" transform="rotate(-30 406 158)"') + '</g>';
    for (i = 0; i < 9; i++) { a = 3.5 + i * 0.29; l.push([420 + Math.cos(a) * 152, 190 + Math.sin(a) * 142, 1.2]); }
    s += runas(c, l, '#a99bff', 2.2);
    s += pa('M556 300l40-14 34 10-10 18-48 4zM246 306l26-10 24 12-14 12z', k(c, '#444b5a'));
    s += fig(c, 'capa', 662, 384, 230, '#05060c', '#7a68d8') + fig(c, 'arquera', 206, 400, 220, '#05060c', '#7a68d8');
    return s + motas(c, 14, '#cfe6ff', 300, 540, 80, 280) + primerPlano(c, 70, 70);
  }];

  A['m-celda417'] = ['Celda vacía con marcas en las paredes y un pasaje oculto entreabierto', function (c) {
    var s = muro(c, 0, 0, 800, 258, '#403f48', 0, 60, 30), m = '', l = [], i, j;
    s += re(0, 0, 800, 258, lin(c, ['#04050c/.6', '#04050c/0']));
    s += piso(c, 256, '#37363f', 400, 140);
    for (i = 0; i < 11; i++) for (j = 0; j < 5; j++) { var x = 236 + i * 26 + c.rnd(-3, 3), y = 66 + (i % 4) * 34; if (j < 4) m += 'M' + n(x + j * 4) + ' ' + n(y) + 'l' + n(c.rnd(-2, 2)) + ' 16'; else m += 'M' + n(x - 3) + ' ' + n(y + 13) + 'l19-9'; }
    s += tr(m, k(c, '#b8b6a8'), 1.6, 'opacity=".8"');
    for (i = 0; i < 6; i++) l.push([250 + i * 48, 218 + (i % 2) * 14, 1.2]);
    s += runas(c, l, '#9ad0c0', 2);
    // losa corrida
    s += pa('M566 258V92Q566 60 610 60Q660 60 660 92V258Z', '#04060a') + halo(c, 616, 200, 70, 90, '#47d6b0', 0.6, 'ces-p') + pa('M590 258L600 226H630L642 258Z', k(c, '#2a2f38')) + pa('M598 232H634V222H598ZM602 218H630V210H602Z', k(c, '#454c58'));
    s += muro(c, 662, 62, 88, 198, '#4b4a55', 0, 44, 28) + tr('M662 62V260', '#9adfc8', 2.5, 'class="ces-p"') + tr('M566 258V92Q566 60 610 60Q640 60 652 74', k(c, '#6d7080'), 7) + tr('M570 264Q640 276 744 266', k(c, '#17181f'), 4);
    s += ventana(c, 92, 54, 72, 62) + haz(c, 94, 162, 104, 190, 370, 312, 1.1);
    s += pa('M60 262H168V274H60Z', k(c, '#54432e')) + tr('M66 274V298M162 274V298', k(c, '#33261a'), 6) + tr('M400 316l22-6M418 322l26-2M380 324l16 4', k(c, '#a8935a'), 2);
    s += sombraPie(c, 520, 322, 60) + fig(c, 'capa', 520, 326, 150, '#070810', '#4fae94') + fig(c, 'guerrero', 448, 336, 152, '#070810', '#3c7f70');
    return s + motas(c, 8, c.L.haz, 130, 340, 110, 300) + niebla(c, 336, 0.35) + primerPlano(c, 60, 60);
  }];

  function finOscuro(c) { return function (X, Y, Z) { return pa('M' + n(X(-0.5, Z)) + ' ' + n(Y(0.5, Z)) + 'V' + n(Y(-0.1, Z)) + 'A' + n(X(0.5, Z) - X(0, Z)) + ' ' + n(X(0.5, Z) - X(0, Z)) + ' 0 0 1 ' + n(X(0.5, Z)) + ' ' + n(Y(-0.1, Z)) + 'V' + n(Y(0.5, Z)) + 'Z', '#05060b'); }; }

  A['m-pasillo'] = ['Pasillo de la prisión con arcos, celdas y antorchas', function (c) {
    var s = pasillo(c, { fondo: finOscuro(c), puertas: [[-1, 4.7], [1, 4.7], [-1, 3.3], [1, 3.3], [-1, 2.25], [1, 2.25], [-1, 1.55], [1, 1.55]], antorchas: [0, 1, 2, 3] });
    s += rejilla(c, 430, 90, 356, 200, 300, 0.85);
    s += cadena(c, 300, 0, 74) + cadena(c, 318, 0, 48);
    s += halo(c, 400, 330, 230, 26, c.L.haz, 0.18) + el(470, 330, 60, 6, k(c, '#8fa0b8'), 'opacity=".25"');
    return s + niebla(c, 318, 0.5) + motas(c, 10, c.tor[1], 180, 620, 90, 300) + primerPlano(c, 60, 60);
  }];

  A['m-emboscada'] = ['Guardias con lanzas cierran el paso en el pasillo', function (c) {
    var t = ['#ff4a24', '#ff8a3c', '#ffe2a0'], s = pasillo(c, { col: '#41404a', vy: 150, fondo: finOscuro(c), puertas: [[-1, 3.3], [1, 3.3], [-1, 1.55], [1, 1.55]], antorchas: [1, 2, 3], torcol: t });
    s += rejilla(c, 400, 80, 400, 210, 292, 0.8) + halo(c, 400, 210, 260, 130, '#ff5a2a', 0.45, 'ces-g');
    s += guardias(c, 346, 246, 92, 3, 54, '#15121a', '#c2572f') + guardias(c, 312, 284, 140, 3, 90, '#0a0910', '#e0683a');
    s += '<g class="ces-c">' + tr('M610 0V46', '#15131a', 4) + pa('M590 78Q594 44 610 44Q626 44 630 78L634 84H586Z', k(c, '#9a6e34')) + ci(610, 88, 5, '#2a1c10') + '</g>';
    s += tr('M566 62q-8 10-2 24M654 62q8 10 2 24M552 54q-14 18-4 40M668 54q14 18 4 40', '#ffb27a', 2, 'class="ces-g" opacity=".7"');
    s += grupo(c, 400, 374, 128, '#b8502c');
    return s + niebla(c, 330, 0.35) + motas(c, 12, '#ffb070', 160, 640, 90, 300) + primerPlano(c, 80, 80);
  }];

  A['m-pasillo-oscuro'] = ['Pasillo sin luz con trampas y ojos en las sombras', function (c) {
    var s = pasillo(c, { col: '#2a2f3b', vx: 372, vy: 164, fondo: finOscuro(c), bruma: 0.4, puertas: [[1, 2.9], [-1, 2]], antorchas: [] }), ojos = '', p = '', i;
    s += re(0, 0, 800, 360, '#02030a', 'opacity=".42"');
    s += rejilla(c, 300, 60, 420, 130, 296, 1);
    [[350, 172, 1], [392, 180, 0.8], [372, 150, 0.7], [596, 214, 1.5], [168, 178, 1.3], [640, 150, 1]].forEach(function (o, ix) {
      ojos += '<g class="ces-p" style="animation-delay:-' + ix * 1.3 + 's" transform="translate(' + o[0] + ' ' + o[1] + ') scale(' + o[2] + ')">' + pa('M-9 0Q-5-5-1 0Q-5 3-9 0ZM1 0Q5-5 9 0Q5 3 1 0Z', '#ffd23c') + pa('M-5.500-2h1v4h-1zM4.500-2h1v4h-1z', '#1a0c00') + '</g>';
    });
    s += halo(c, 596, 214, 60, 40, '#ffb020', 0.3) + ojos;
    s += pa('M258 300H512L540 334H232Z', '#030408');
    for (i = 0; i < 9; i++) p += 'M' + (256 + i * 29) + ' 334L' + (266 + i * 28) + ' 286L' + (276 + i * 29) + ' 334Z';
    s += pa(p, k(c, '#8b93a5')) + pa(p.replace(/M(\d+) 334L/g, function (_, v) { return 'M' + (+v + 10) + ' 334L'; }), k(c, '#4a505e')) + tr('M232 335H540', k(c, '#565d6c'), 4) + tr('M150 286H660', '#c8d0e0', 0.8, 'opacity=".5"');
    s += telarana(118, 0, 130, 1) + telarana(690, 0, 110, -1) + calavera(c, 600, 332, 1.2) + tr('M618 332l26-6M622 338l22 2', k(c, '#a9a28c'), 4, 'stroke-linecap="round"');
    // antorcha del grupo
    s += antorcha(c, 178, 214, 1.7, ['#ff8a2a', '#ffb84a', '#fff0b0'], 105) + fig(c, 'guerrero', 136, 392, 200, '#05060b', '#a8622c') + pa('M150 262L182 240L190 250L160 284Z', '#05060b');
    return s + niebla(c, 322, 0.5) + primerPlano(c, 70, 100);
  }];

  function biblioteca(c, o) {
    var t = o.tonos, s = re(0, 0, 800, 270, lin(c, [k(c, o.techo), k(c, o.pared)])), i, l = '';
    s += muro(c, 262, 0, 276, 262, o.pared, 0.15, 46, 22);
    s += ventana(c, 336, 26, 128, 176, { barras: 0, r: 20 });
    s += tr('M400 26V202M336 92H464M336 148H464M400 58m-30 0a30 30 0 1 0 60 0a30 30 0 1 0-60 0', k(c, '#1a1a24'), 4);
    s += piso(c, 256, o.piso, 400, 130, 0.2);
    s += haz(c, 338, 462, 190, 268, 532, 330, 0.85);
    s += estante(c, 214, 34, 84, 224, 7, t, 0.32) + estante(c, 504, 34, 84, 224, 7, t, 0.32);
    s += estante(c, 98, -14, 118, 294, 6, t, 0.12) + estante(c, 588, -14, 118, 294, 6, t, 0.12);
    s += estante(c, -30, -40, 122, 356, 5, t) + estante(c, 712, -40, 122, 356, 5, t);
    s += pa('M98 280H216V288H98ZM588 280H706V288H588Z', '#000000', 'opacity=".5"');
    for (i = 0; i < 9; i++) l += 'M' + (640 - i * 2) + ' ' + (40 + i * 30) + 'h22';
    s += tr(l + 'M642 20L622 304M664 20L644 304', k(c, '#7a5532'), 4.5);
    [[292, 92, -14], [520, 74, 12], [476, 128, -8], [318, 156, 18]].forEach(function (b, ix) {
      s += '<g class="ces-o" style="animation-delay:-' + ix * 1.7 + 's"><g transform="translate(' + b[0] + ' ' + b[1] + ') rotate(' + b[2] + ')">' + pa('M0 4Q-9-3-19 0V-11Q-9-14 0-7Q9-14 19-11V0Q9-3 0 4Z', '#efe4c4') + tr('M0 4V-7', '#8a6f45', 1.5) + pa('M0 6Q-9-1-21 2V0Q-9-3 0 4Q9-3 21 0V2Q9-1 0 6Z', o.luz) + '</g></g>';
    });
    return s;
  }
  A['m-biblioteca'] = ['Biblioteca sellada con libros flotantes y el Bibliotecario tras su atril', function (c) {
    var s = biblioteca(c, { techo: '#15121c', pared: '#3c3a48', piso: '#40322a', luz: '#4fd6a0', tonos: ['#6e2f2f', '#2f4d4a', '#75592e', '#39365e', '#4d4a42', '#59304a'] });
    s += tr('M262 0L400 74L538 0M262 44L400 74L538 44', k(c, '#767d8c'), 5, 'stroke-dasharray="11 4" stroke-linecap="round"') + ci(400, 74, 15, k(c, '#8a7440')) + serpiente(400, 75, 8, '#1a1408', 2.5);
    s += halo(c, 400, 214, 150, 120, '#4fd6a0', 0.5, 'ces-p');
    s += '<g class="ces-o">' + fig(c, 'mago', 400, 262, 128, '#0c0a14', '#57c79c') + pa('M392 149h6v3h-6zM402 149h6v3h-6z', '#c8ffe0', 'class="ces-p"') + '</g>';
    s += pa('M340 238L460 238L470 254H330Z', k(c, '#7a5432')) + re(330, 254, 140, 8, k(c, '#4a2f1c')) + pa('M382 262H418L426 310H374Z', k(c, '#3a2416')) + pa('M400 240Q376 226 350 234V230Q376 220 400 234Q424 220 450 230V234Q424 226 400 240Z', '#f2ecd0');
    s += vela(c, 344, 238, 16) + vela(c, 456, 238, 12) + vela(c, 250, 306, 22) + vela(c, 264, 310, 14) + vela(c, 548, 308, 20);
    s += pa('M214 316h52v9h-52zM220 307h40v9h-40zM548 312h46v9h-46zM552 321h48v10h-48z', k(c, '#5a3040')) + pa('M216 325h48v8h-48z', k(c, '#33514a'));
    return s + motas(c, 14, '#bfffdc', 250, 550, 60, 300) + niebla(c, 336, 0.3) + primerPlano(c, 60, 60);
  }];

  function cueva(c, o) {
    var i, z = o.capas || 5, s, x, y, q, luz = mez(o.luz, c.L.haz, 0.25);
    s = re(0, 0, 800, 360, mez(luz, '#ffffff', 0.25)) + halo(c, o.x, o.y, 90, 80, '#ffffff', 0.7, 'ces-p');
    for (i = 0; i < z; i++) {
      q = Math.pow((i + 1) / z, 1.35); x = o.x + (o.cx - o.x) * q + (i % 2 ? 12 : -12) * (1 - q); y = o.y + (o.cy - o.y) * q;
      s += roca(c, x, y, 34 + 330 * q, 44 + 150 * q, mez(k(c, mez(o.col, '#04040a', 0.82 * q)), luz, 0.62 * Math.pow(1 - q, 1.3)), mez(luz, k(c, o.col), 0.2 + 0.5 * q));
      if (o.entre) s += o.entre(i, x, y, q);
    }
    return s;
  }
  A['m-pasaje'] = ['Pasaje secreto angosto excavado en la roca', function (c) {
    var s = cueva(c, { x: 452, y: 158, cx: 400, cy: 186, col: '#414654', luz: '#47d6b0', capas: 5, entre: function (i, x, y, q) {
      return i < 4 ? tr('M' + n(x - 34 - 160 * q) + ' ' + n(y + 34 + 106 * q) + 'H' + n(x + 34 + 160 * q), k(c, '#7a8292', 0.3), 3 + i * 1.5, 'opacity=".55"') + runas(c, [[x - 52 - 345 * q, y - 8, 0.6 + q], [x + 54 + 345 * q, y - 14, 0.6 + q]], '#7df0cf', 2) : '';
    } });
    s += rejilla(c, 330, 54, 372, 120, 322, 0.95);
    s += tr('M250 0V74M262 0V40M560 0V60M548 0V96', k(c, '#4a3a2c'), 3, 'class="ces-c"');
    s += fig(c, 'capa', 404, 330, 116, '#05070c', '#3fae92') + fig(c, 'bajo', 456, 322, 104, '#05070c', '#3fae92') + antorcha(c, 372, 262, 1.1, ['#ff8a2a', '#ffb84a', '#fff0b0'], 90) + pa('M394 268L372 286L376 291L400 280Z', '#05070c');
    return s + niebla(c, 330, 0.5) + motas(c, 9, '#a8ffe6', 240, 600, 90, 300) + primerPlano(c, 50, 50);
  }];

  A['m-sala-secreta'] = ['Sala oculta con un altar, un mapa desplegado y una llave de bronce', function (c) {
    var s = muro(c, 0, 0, 800, 262, '#3d4453', 0.12, 58, 28), l = [], i;
    for (i = 0; i < 10; i++) l.push([164 + i * 52, 104 + Math.sin(i * 1.05) * 26, 1.5]);
    s += re(0, 0, 800, 262, lin(c, ['#03040a/.7', '#03040a/0']));
    [120, 680, 246, 554].forEach(function (x, ix) { s += columna(c, x, 270 - (ix > 1 ? 10 : 0), 280, ix > 1 ? 30 : 46, '#565e70', ix > 1 ? 0.25 : 0); });
    s += runas(c, l.slice(2, 8), '#62e0b8', 2.4);
    s += piso(c, 258, '#363c49', 400, 130) + circuloRunas(c, 400, 312, 210, 0.2, '#3f9f86', 14);
    s += rejilla(c, 400, 110, 400, 250, 304, 1.15);
    s += altar(c, 400, 312, 230, 86, '#59627a', '#8dffd8');
    s += pa('M318 216L436 212L452 224L306 230Z', '#d9c594') + tr('M330 222l18-4 14 5 22-6 16 4M352 227l20-3 24 2', '#8a5a34', 1.5) + tr('M340 219l24 4 20-6 30 4', '#c23a2a', 2, 'stroke-dasharray="4 3"') + pa('M306 230q-8-4-2-8l14-6 2 6zM452 224q8-5 2-9l-18-3-1 7z', '#b89c66');
    s += halo(c, 482, 218, 40, 26, '#ffb84a', 0.75, 'ces-p') + tr('M476 218a7 6 0 1 0-.1 0M484 219l24 3M501 222v7M507 222v6', '#e0a04a', 4);
    s += vela(c, 292, 224, 20) + vela(c, 512, 222, 14) + vela(c, 176, 306, 26) + vela(c, 192, 310, 15) + vela(c, 624, 306, 24);
    s += pa('M196 330h36v-20q-18-9-36 0zM572 330h44v-12h-44z', k(c, '#4a3524')) + pa('M572 318q22-16 44 0z', k(c, '#6a4c30'));
    return s + motas(c, 12, c.L.haz, 300, 500, 60, 290) + niebla(c, 338, 0.35) + primerPlano(c, 70, 70);
  }];

  function granPuerta(c, x, y, w, h, col, luz, entorno) {
    var s = '', a = y - h, i, l = [];
    s += pa('M' + (x - w / 2 - 26) + ' ' + y + 'V' + n(a + w * 0.3) + 'Q' + (x - w / 2 - 26) + ' ' + (a - 26) + ' ' + x + ' ' + (a - 30) + 'Q' + (x + w / 2 + 26) + ' ' + (a - 26) + ' ' + (x + w / 2 + 26) + ' ' + n(a + w * 0.3) + 'V' + y + 'Z', k(c, entorno));
    var d = 'M' + (x - w / 2) + ' ' + y + 'V' + n(a + w * 0.32) + 'Q' + (x - w / 2) + ' ' + a + ' ' + x + ' ' + a + 'Q' + (x + w / 2) + ' ' + a + ' ' + (x + w / 2) + ' ' + n(a + w * 0.32) + 'V' + y + 'Z';
    s += pa(d, col) + tr(d, luz, 2.5, 'class="ces-p"') + tr('M' + x + ' ' + a + 'V' + y, '#04040a', 4) + tr('M' + (x + 2.5) + ' ' + (a + 4) + 'V' + y, luz, 1.2, 'class="ces-g"');
    for (i = 0; i < 7; i++) l.push([x - w / 2 - 13 + (i > 3 ? w + 26 : 0), y - 24 - (i % 4) * 44, 1.05]);
    return s + runas(c, l, luz, 2);
  }
  A['m-ala-prohibida'] = ['Ala Prohibida: una puerta colosal sellada con runas', function (c) {
    var v = '#b06bff', s = muro(c, 0, 0, 800, 270, '#322d40', 0.1, 64, 30), i, g = '';
    s += re(0, 0, 800, 270, lin(c, ['#04030c/.7', '#04030c/0']));
    [70, 730, 196, 604].forEach(function (x, ix) { s += columna(c, x, ix > 1 ? 268 : 292, 320, ix > 1 ? 40 : 60, '#4c4560', ix > 1 ? 0.15 : 0) + runas(c, [[x, 90, 1.5], [x, 134, 1.5], [x, 178, 1.5], [x, 222, 1.5]], v, 2); });
    s += halo(c, 400, 160, 340, 230, v, 0.6, 'ces-p');
    s += granPuerta(c, 400, 272, 212, 232, lin(c, [k(c, '#1b1530'), k(c, '#3a2c58'), k(c, '#141024')]), v, '#4c4560');
    s += '<g class="ces-r">' + circuloRunas(c, 400, 160, 78, 1, '#dcb8ff', 10) + '</g>' + ci(400, 160, 22, '#1a0f30') + serpiente(400, 160, 15, '#f0dcff', 4);
    s += tr('M296 96L400 160L504 96M296 226L400 160L504 226', '#8a84a0', 6, 'stroke-dasharray="13 4" stroke-linecap="round" opacity=".9"');
    s += piso(c, 270, '#2e2a3c', 400, 140) + halo(c, 400, 292, 240, 34, v, 0.7, 'ces-p');
    s += rejilla(c, 262, 62, 312, 130, 318, 0.85);
    for (i = 0; i < 7; i++) g += '<path class="ces-o" style="animation-delay:-' + d1(i * 0.9) + 's" d="M' + n(236 + i * 54) + ' ' + n(244 + (i % 3) * 22) + 'l9-7 8 6-4 9-10 1z"/>';
    s += '<g fill="' + k(c, '#6a6284') + '">' + g + '</g>';
    s += grupo(c, 400, 352, 84, '#a56be0');
    return s + motas(c, 14, '#e2c2ff', 230, 570, 60, 300) + niebla(c, 330, 0.5, '#5a3a90') + primerPlano(c, 50, 50);
  }];

  function mesa(c, x0, y0, x1, y1, w0, w1) { // mesa larga hacia el fondo
    return pa(poli([[x0 - w0, y0], [x0 + w0, y0], [x1 + w1, y1], [x1 - w1, y1]]), lin(c, [k(c, '#4d3522', 0.25), k(c, '#7d5835')])) + pa(poli([[x1 - w1, y1], [x1 + w1, y1], [x1 + w1, y1 + 14], [x1 - w1, y1 + 14]]), k(c, '#3a2517')) +
      tr('M' + n(x0) + ' ' + n(y0) + 'L' + n(x1) + ' ' + n(y1) + 'M' + n(x0 - w0 / 2) + ' ' + n(y0) + 'L' + n(x1 - w1 / 2) + ' ' + n(y1) + 'M' + n(x0 + w0 / 2) + ' ' + n(y0) + 'L' + n(x1 + w1 / 2) + ' ' + n(y1), k(c, '#33200f'), 1.3) +
      tr('M' + n(x1 - w1 + 8) + ' ' + n(y1 + 14) + 'V' + n(y1 + 52) + 'M' + n(x1 + w1 - 8) + ' ' + n(y1 + 14) + 'V' + n(y1 + 52), k(c, '#2a1a10'), 9);
  }
  function cuenco(c, x, y, s) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' + pa('M-13-6Q-10 6 0 6Q10 6 13-6Z', k(c, '#7a6a55')) + el(0, -6, 13, 3.5, k(c, '#3a2c20')) + '</g>'; }
  A['m-comedor'] = ['Comedor de la prisión con mesas largas y un desconocido encapuchado', function (c) {
    var s = muro(c, 0, 0, 800, 236, '#474a55', 0.18, 56, 26), i, f = ['#ff8a2a', '#ffb84a', '#fff0b0'];
    s += re(0, 0, 800, 236, lin(c, ['#04050c/.6', '#04050c/0']));
    [148, 356, 564].forEach(function (x) { s += ventana(c, x, 40, 84, 78); });
    s += pa('M96 0H124V240H96ZM296 0H320V236H296ZM480 0H504V236H480ZM676 0H704V240H676Z', k(c, '#353843')) + pa('M0 0H800V16H0Z', k(c, '#1f1812'));
    s += piso(c, 232, '#474149', 400, 120, 0.15);
    [148, 356, 564].forEach(function (x, ix) { s += haz(c, x + 4, x + 80, 108, x + 40 - ix * 30, x + 170 - ix * 30, 290 + ix * 6, 0.75); });
    // cocina al fondo
    s += pa('M330 236H470V204H330Z', k(c, '#2c2a30')) + halo(c, 400, 212, 90, 50, '#ff7a2a', 0.6, 'ces-g') + pa('M374 206Q370 236 386 236H414Q430 236 426 206Z', '#0d0c10') + tr('M392 200q-6-12 2-22t0-24M408 200q6-12-2-22t2-20', '#cfd4dc', 3, 'opacity=".3" class="ces-p"');
    s += mesa(c, 268, 238, 176, 300, 24, 72) + mesa(c, 532, 238, 624, 300, 24, 72);
    s += fig(c, 'sentado', 236, 262, 52, '#101119') + fig(c, 'sentado', 322, 262, 54, '#101119') + fig(c, 'sentado', 480, 262, 52, '#101119');
    s += cuenco(c, 214, 274, 0.7) + cuenco(c, 252, 254, 0.5) + cuenco(c, 148, 296, 1) + cuenco(c, 566, 262, 0.6) + cuenco(c, 596, 292, 1);
    // el desconocido, lo más iluminado
    s += halo(c, 640, 232, 120, 100, '#ffb347', 0.45, 'ces-g') + fig(c, 'capa', 668, 304, 142, '#0b0a10', '#d08a48') + pa('M600 298Q640 270 690 296V306H600Z', '#0b0a10') + pa('M660 180h5v2.500h-5zM671 180h5v2.500h-5z', '#ffd890', 'class="ces-p"') + vela(c, 612, 292, 20);
    s += pa('M560 298H696V308H560Z', k(c, '#6a4a2c')) + pa('M560 308H696V316H560Z', k(c, '#33200f'));
    for (i = 0; i < 2; i++) s += '<g class="ces-c">' + tr('M' + (276 + i * 250) + ' 0V70', '#15121a', 3) + pa('M' + (240 + i * 250) + ' 70H' + (312 + i * 250) + 'V77H' + (240 + i * 250) + 'Z', '#1c1613') + antorcha(c, 250 + i * 250, 69, 0.45, c.al ? 0 : f) + antorcha(c, 276 + i * 250, 69, 0.5, c.al ? 0 : f) + antorcha(c, 302 + i * 250, 69, 0.45, c.al ? 0 : f) + '</g>';
    return s + motas(c, 10, c.L.haz, 160, 640, 100, 280) + niebla(c, 340, 0.3) + primerPlano(c, 60, 50);
  }];

  A['m-tuneles'] = ['Reunión de la resistencia en los túneles, a la luz de las antorchas', function (c) {
    var f = c.al ? c.tor : ['#ff7a22', '#ffb040', '#fff0b0'], s = re(0, 0, 800, 360, k(c, '#1c1a20')), i, x, p = '', q = '';
    s += halo(c, 400, 170, 380, 210, f[0], 0.6, 'ces-g');
    s += pa('M236 262V130Q236 74 290 74Q344 74 344 130V262ZM456 262V130Q456 74 510 74Q564 74 564 130V262Z', '#08080d') + tr('M236 262V130Q236 74 290 74Q344 74 344 130V262M456 262V130Q456 74 510 74Q564 74 564 130V262', k(c, '#5f5a5c'), 12, 'stroke-dasharray="20 2"');
    s += roca(c, 400, 176, 318, 156, k(c, '#2b2830', 0.1), k(c, '#8a7a70'));
    s += pa('M0 256Q200 240 400 248T800 254V360H0Z', lin(c, [k(c, '#4a4144'), k(c, '#1b181d')]));
    s += rejilla(c, 400, 96, 400, 190, 262, 1);
    s += caja(c, 372, 262, 58, 34) + fig(c, 'orador', 400, 230, 108, '#0d0a10', '#f0a050') + antorcha(c, 432, 128, 1, f);
    s += antorcha(c, 206, 178, 1.2, f) + antorcha(c, 594, 178, 1.2, f);
    for (i = 0; i < 15; i++) { x = 148 + i * 36; if (Math.abs(x - 400) > 42) q += ci(x, 252 + (i * 7) % 11, 9, '#17131a') + pa('M' + (x - 15) + ' 290Q' + (x - 14) + ' ' + (262 + (i * 7) % 11) + ' ' + x + ' ' + (260 + (i * 7) % 11) + 'Q' + (x + 14) + ' ' + (262 + (i * 7) % 11) + ' ' + (x + 15) + ' 290Z', '#17131a'); }
    for (i = 0; i < 12; i++) { x = 100 + i * 56 + (i % 3) * 8; var y = 296 + (i * 5) % 13; p += ci(x, y, 15, i % 2 ? '#0a080d' : '#0e0b11') + pa('M' + (x - 27) + ' 362Q' + (x - 25) + ' ' + (y + 15) + ' ' + x + ' ' + (y + 12) + 'Q' + (x + 25) + ' ' + (y + 15) + ' ' + (x + 27) + ' 362Z', i % 2 ? '#0a080d' : '#0e0b11') + tr('M' + (x - 13) + ' ' + (y - 9) + 'a16 16 0 0 1 24-1', '#c4703a', 1.8, 'opacity=".75"'); }
    s += q + niebla(c, 286, 0.35) + p;
    s += tr('M228 0Q236 50 222 82M580 0Q570 40 584 70M254 0Q250 30 260 48', k(c, '#4a382a'), 4);
    return s + motas(c, 12, f[1], 180, 620, 70, 260) + primerPlano(c, 90, 90);
  }];

  A['m-catacumbas'] = ['Catacumbas antiguas con nichos, calaveras y un sarcófago', function (c) {
    var v = '#5cc8ff', s = pasillo(c, { col: '#46443f', vy: 146, z: 5.4, arcos: [4.4, 3, 2.05, 1.35], fondo: function (X, Y, Z) { return halo(c, X(0, Z), Y(0, Z), 60, 60, v, 0.9, 'ces-p'); }, antorchas: [] }), x;
    [[-1, 2.7], [1, 2.7], [-1, 1.85], [1, 1.85]].forEach(function (p) {
      [-0.2, 0.14].forEach(function (y, iy) {
        var a = p[1], b = a - 0.42, F = 400, X = function (z) { return 400 + p[0] * F / z; }, Y = function (q, z) { return 146 + q * F / z; };
        s += pa(poli([[X(a), Y(y, a)], [X(b), Y(y, b)], [X(b), Y(y + 0.24, b)], [X(a), Y(y + 0.24, a)]]), '#08080c');
        x = (X(a) + X(b)) / 2; s += calavera(c, x, Y(y + 0.21, (a + b) / 2), d2(1.9 / a)) + (iy ? calavera(c, x + 15 * p[0], Y(y + 0.215, b + 0.12), d2(1.6 / a)) : '');
      });
    });
    s += runas(c, [[152, 66, 1.4], [648, 66, 1.4], [246, 92, 1], [554, 92, 1]], v, 2);
    s += rejilla(c, 470, 60, 404, 170, 276, 1.05);
    s += halo(c, 400, 250, 200, 70, v, 0.35, 'ces-p');
    s += sombraPie(c, 400, 312, 170) + pa('M300 262H500L516 278H284Z', k(c, '#8b8a80')) + pa('M284 278H516V286H284Z', k(c, '#6a6960')) + pa('M292 286H508V314H292Z', lin(c, [k(c, '#4e4d48'), k(c, '#26262a')]));
    s += pa('M326 268Q332 260 346 261L456 262Q474 262 478 270Q470 275 452 273L346 274Q330 275 326 268Z', k(c, '#b4b2a4')) + runas(c, [[330, 300, 0.9], [365, 300, 0.9], [400, 300, 0.9], [435, 300, 0.9], [470, 300, 0.9]], v, 2);
    s += vela(c, 306, 262, 14) + vela(c, 496, 262, 18) + calavera(c, 238, 330, 1.5) + calavera(c, 262, 336, 1.2) + calavera(c, 560, 332, 1.4) + tr('M200 336l34 6M586 336l38-9M590 328l30 12', k(c, '#b9b29c'), 5, 'stroke-linecap="round"');
    s += tr('M180 0Q196 42 178 78Q172 96 184 118M206 0Q200 30 214 58M612 0Q600 48 622 86M590 0Q596 26 584 50', k(c, '#4d3a28'), 4.5) + telarana(70, 0, 110, 1);
    return s + niebla(c, 326, 0.45, mez(c.L.bruma, '#3f7f9a', 0.5)) + niebla(c, 288, 0.35) + motas(c, 9, '#bfeaff', 260, 560, 90, 280) + primerPlano(c, 70, 70);
  }];

  A['m-puertas'] = ['Puertas exteriores custodiadas por Trown, un gigante de acero de ojos rojos', function (c) {
    var h = c.L.haz, s = muro(c, 0, 0, 800, 274, '#3a3f4a', 0.05, 66, 32);
    s += re(0, 0, 800, 274, lin(c, ['#04050a/.6', '#04050a/0']));
    [76, 724].forEach(function (x) { s += columna(c, x, 290, 320, 66, '#4d5361'); });
    s += pa('M196 274V96Q196 6 400 0Q604 6 604 96V274Z', k(c, '#1c1e26')) + pa('M214 274V104Q214 22 396 18V274ZM404 18Q586 22 586 104V274H404Z', lin(c, [k(c, '#54402c'), k(c, '#2e2118')]));
    s += tr('M260 40V274M306 26V274M350 20V274M450 20V274M494 26V274M540 40V274', '#140d08', 2.5) + tr('M214 108H396M404 108H586M214 214H396M404 214H586', k(c, '#7b8290'), 13) + tr('M226 108h166M408 108h166M226 214h166M408 214h166', '#15161c', 4, 'stroke-dasharray="4 20" stroke-linecap="round"');
    s += piso(c, 270, '#383c47', 400, 140);
    // la luz de afuera se cuela por la rendija
    s += pa('M396 18H404V274H396Z', mez(h, '#ffffff', 0.4), 'class="ces-g"') + halo(c, 400, 150, 90, 200, h, 0.4 + c.L.hz, 'ces-p') + '<g opacity="' + c.L.hz + '">' + pa('M396 272H404L500 360H300Z', lin(c, [h + '/.9', h + '/0'])) + '</g>';
    s += antorcha(c, 150, 148, 1.7) + antorcha(c, 650, 148, 1.7);
    // Trown
    var a = lin(c, [k(c, '#555c6c'), k(c, '#1b1d26')]), o = '#0a0b11', b = mez(h, '#4a5060', 0.45);
    s += sombraPie(c, 400, 306, 150) + halo(c, 400, 112, 120, 90, '#ff2a1a', 0.4, 'ces-p');
    s += '<g stroke="' + b + '" stroke-width="1.500">' + pa('M352 306L358 232H396L392 306ZM408 306L404 232H442L448 306Z', a) + pa('M344 312Q344 296 372 298L394 300V312ZM456 312Q456 296 428 298L406 300V312Z', o) + pa('M340 150Q400 124 460 150L446 240Q400 256 354 240Z', a) + pa('M364 158L400 146L436 158L428 208L400 222L372 208Z', k(c, '#343946')) + pa('M300 166Q300 128 344 130Q362 140 354 168Q328 184 300 166ZM500 166Q500 128 456 130Q438 140 446 168Q472 184 500 166Z', a) + pa('M304 172L332 176L330 236L306 238ZM496 172L468 176L470 236L494 238Z', a) + pa('M300 236H334V258H302ZM500 236H466V258H498Z', o) + pa('M374 134V104Q376 82 400 80Q424 82 426 104V134L412 144H388Z', a) + pa('M376 98L352 72Q356 104 376 112ZM424 98L448 72Q444 104 424 112Z', k(c, '#8a8f9c')) + '</g>';
    s += pa('M382 108L396 113V117L383 115ZM418 108L404 113V117L417 115Z', '#ff3a24', 'class="ces-g"') + halo(c, 390, 113, 18, 12, '#ff4a30', 0.9, 'ces-g') + halo(c, 410, 113, 18, 12, '#ff4a30', 0.9, 'ces-g');
    s += pa('M516 92L526 92L524 312H518Z', '#17181f') + pa('M521 78Q572 74 566 138Q548 118 525 124Z', k(c, '#8a93a5')) + pa('M519 78Q480 82 482 118Q500 108 517 118Z', k(c, '#6a7284')) + pa('M494 238h30v18h-28z', o);
    s += grupo(c, 220, 366, 112, mez(h, '#30343f', 0.4));
    return s + niebla(c, 326, 0.4) + motas(c, 9, h, 330, 480, 60, 280) + primerPlano(c, 40, 50);
  }];

  function finAfuera(c, extra) {
    return function (X, Y, Z) {
      var a = X(-0.62, Z), b = X(0.62, Z), y = Y(0.5, Z), t = Y(-0.42, Z), id = c.u + (c.nid++), d = 'M' + n(a) + ' ' + n(y) + 'V' + n(t + 30) + 'Q' + n(a) + ' ' + n(t) + ' ' + n((a + b) / 2) + ' ' + n(t) + 'Q' + n(b) + ' ' + n(t) + ' ' + n(b) + ' ' + n(t + 30) + 'V' + n(y) + 'Z';
      c.defs += '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>';
      return '<g clip-path="url(#' + id + ')">' + cielo(c, a, t, b - a, y - t, { r: 9, est: 12, ayb: 0.55, ax: 0.62, ay: 0.32 }) + pa('M' + n(a) + ' ' + n(y - 26) + 'l' + n((b - a) * 0.3) + '-16l' + n((b - a) * 0.3) + ' 12l' + n((b - a) * 0.4) + '-20V' + n(y) + 'H' + n(a) + 'Z', k(c, '#3a4f4a', 0.35)) + '</g>' + tr(d, k(c, '#6d7484', 0.3), 6) + (extra || '') + halo(c, (a + b) / 2, (t + y) / 2, 150, 120, c.L.haz, c.L.hz, 'ces-p');
    };
  }
  A['m-salida'] = ['Pasillo de salida: dos guardias vigilan el arco que da al exterior', function (c) {
    var s = pasillo(c, { col: '#454955', vy: 160, z: 3.1, arcos: [2.5, 1.75, 1.15], bruma: 0.5, fondo: finAfuera(c), antorchas: [1] });
    s += '<g opacity="' + c.L.hz + '">' + pa('M322 224H478L620 360H180Z', lin(c, [c.L.haz + '/.8', c.L.haz + '/0'])) + '</g>';
    s += guardias(c, 336, 250, 104, 2, 128, '#0c0d14', mez(c.L.haz, '#20242e', 0.35));
    s += pa('M340 250L322 330H352L350 250ZM464 254L470 336H504L478 254Z', '#000000', 'opacity=".35"');
    s += caja(c, 556, 318, 66, 48) + caja(c, 572, 270, 42, 34) + barril(c, 652, 326, 1.25);
    s += fig(c, 'capa', 604, 392, 150, '#05060b', '#4b566c') + fig(c, 'bajo', 676, 398, 176, '#05060b', '#4b566c') + fig(c, 'arquera', 128, 404, 210, '#05060b', '#4b566c');
    return s + niebla(c, 324, 0.35) + motas(c, 8, c.L.haz, 300, 520, 90, 290) + primerPlano(c, 60, 60);
  }];

  A['m-escondite'] = ['Escondite de Grim: cámara baja con mantas, un mapa y una vela', function (c) {
    var f = '#ffab4a', s = muro(c, 0, 0, 800, 268, '#4a4340', 0, 50, 24), i;
    s += pa('M0 0H800V268H764V150Q740 34 400 30Q60 34 36 150V268H0Z', k(c, '#28231f')) + tr('M36 268V150Q60 34 400 30Q740 34 764 150V268', k(c, '#75685c'), 9, 'stroke-dasharray="30 3"');
    s += piso(c, 264, '#453b35', 400, 130);
    s += ventana(c, 566, 74, 62, 40, { recta: 1, barras: 5 }) + haz(c, 568, 626, 108, 452, 590, 318, 0.95);
    s += halo(c, 372, 206, 260, 170, f, 0.62, 'ces-g');
    s += pa('M96 82Q180 100 236 82L228 262Q200 250 180 264Q150 250 128 266Q112 252 88 262Z', k(c, '#6a3a34')) + tr('M128 92Q122 180 128 262M178 94Q184 180 180 260', k(c, '#3e201e'), 3) + tr('M90 82H242', k(c, '#2c1e14'), 5);
    s += re(640, 150, 96, 6, k(c, '#5b4129')) + pa('M650 150v-20h12v20zM668 150v-28h9v28zM684 150v-15h16v15zM708 150v-24h12v24z', k(c, '#3f5a50')) + tr('M480 70V128M500 70V116', k(c, '#8b7a5a'), 2) + pa('M474 126q6 18 12 0zM492 114q8 22 16 0z', k(c, '#7c8a4a'));
    s += pa('M560 292Q600 268 664 276Q712 282 716 300L712 316H560Z', k(c, '#5d5642')) + pa('M640 278Q700 268 716 300L712 316H650Z', k(c, '#7a4438'));
    // Grim del otro lado de la caja
    s += fig(c, 'capa', 296, 304, 152, '#0c090c', '#f09a48') + pa('M286 168h5v2.500h-5zM298 168h5v2.500h-5z', '#ffe0a0');
    s += pa('M306 218L356 236L352 246L300 240Z', '#0c090c');
    s += caja(c, 322, 314, 136, 66) + pa('M328 240L440 238L452 250L316 252Z', '#e0cd9c') + tr('M340 246l20-4 18 5 24-6 26 5', '#a33a2a', 2, 'stroke-dasharray="5 3"') + ci(430, 244, 3, '#a33a2a') + vela(c, 414, 243, 26) + tr('M452 246l18-20', '#c8ccd6', 3) + tr('M450 248l6-7', '#5a3a20', 5);
    s += fig(c, 'guerrero', 512, 392, 190, '#07060a', '#b8703a') + fig(c, 'capa', 196, 404, 190, '#07060a', '#b8703a');
    for (i = 0; i < 2; i++) s += cadena(c, 380 + i * 26, 30, 30 + i * 14);
    return s + motas(c, 9, '#ffdca0', 260, 520, 90, 280) + niebla(c, 342, 0.25) + primerPlano(c, 60, 60);
  }];

  A['m-patio'] = ['Zona restringida: patio de murallas con torre de vigilancia y guardias', function (c) {
    var s = cielo(c, 0, 0, 800, 230, { ax: 0.27, ay: 0.3, ayb: 0.66, r: 22 }) + nubes(c, 78, 5, 0.55), i, a = '';
    s += pa('M0 160L60 132L130 158L210 120L300 160L420 134L540 164L660 126L800 156V240H0Z', k(c, '#39445c', 0.6));
    for (i = 0; i < 17; i++) a += 'M' + (i * 48) + ' 146h26v20h-26z';
    s += pa(a, k(c, '#454b5a', 0.2)) + muro(c, 0, 160, 800, 96, '#454b5a', 0.2, 50, 20);
    s += pa('M322 256V204Q322 176 358 176Q394 176 394 204V256Z', '#06070c') + tr('M332 256V186M346 256V180M360 256V178M374 256V180M386 256V190M322 206H394M322 232H394', k(c, '#7a8292'), 3.500) + tr('M322 256V204Q322 176 358 176Q394 176 394 204V256', k(c, '#6d7484'), 8);
    // torre
    s += muro(c, 560, 64, 108, 206, '#4c5262', 0.05, 40, 20) + re(612, 64, 56, 206, '#000000', 'opacity=".28"') + pa('M540 66H688L676 86H552ZM540 40h20v28h-20zM574 40h20v28h-20zM608 40h20v28h-20zM642 40h20v28h-20zM672 40h16v28h-16z', k(c, '#3b404d')) + pa('M552 40L614-22L676 40Z', k(c, '#29222a')) + re(596, 122, 14, 32, '#07080c') + re(596, 186, 14, 32, '#07080c');
    var l = c.al ? '#ff4a2a' : '#ffd890';
    s += '<g opacity="' + d2(0.25 + c.L.fuego * 0.4) + '" class="ces-p">' + pa('M600 48L70 300H330Z', lin(c, [l + '/.1', l + '/.75'], false)) + '</g>' + halo(c, 600, 48, 70, 60, l, 0.95, 'ces-g') + ci(600, 48, 7, '#fff6d8');
    s += fig(c, 'guardia', 648, 62, 44, '#0a0b12') + fig(c, 'guardia', 250, 166, 38, '#0c0e16') + fig(c, 'guardia', 470, 166, 38, '#0c0e16');
    s += piso(c, 254, '#4a4b50', 380, 150, 0.1) + halo(c, 196, 298, 150, 24, l, 0.55, 'ces-p');
    s += antorcha(c, 300, 200, 1) + antorcha(c, 416, 200, 1);
    s += guardias(c, 402, 288, 84, 2, 58, '#0a0b12', mez(c.L.haz, '#20242e', 0.45));
    s += caja(c, 596, 330, 70, 56) + caja(c, 662, 334, 54, 42) + barril(c, 560, 334, 1.2) + pa('M88 334L96 236L104 334ZM76 244H118V250H76Z', k(c, '#33241a'));
    s += fig(c, 'capa', 636, 398, 116, '#05060b', '#56617a') + fig(c, 'guerrero', 702, 402, 140, '#05060b', '#56617a');
    return s + niebla(c, 322, 0.4) + primerPlano(c, 40, 50);
  }];

  A['m-mantenimiento'] = ['Ruta de mantenimiento: túnel de caños, válvulas y vapor', function (c) {
    var s = pasillo(c, { col: '#443c38', vx: 430, vy: 164, z: 5, arcos: [4, 2.7, 1.8, 1.2], fondo: finOscuro(c), antorchas: [1] }), X = function (x, z) { return 430 + x * 400 / z; }, Y = function (y, z) { return 164 + y * 400 / z; }, co = ['#9a5a34', '#6f7a72', '#7c4530'];
    [[-0.93, -0.36, 0], [-0.93, -0.18, 1], [0.93, -0.3, 2], [0.93, 0.06, 0], [-0.93, 0.3, 2]].forEach(function (p) {
      var g = 0.045, col = k(c, co[p[2]]), cl = k(c, mez(co[p[2]], '#ffffff', 0.4)), i, z;
      s += pa(poli([[X(p[0], 5), Y(p[1] - g, 5)], [X(p[0], 0.8), Y(p[1] - g, 0.8)], [X(p[0], 0.8), Y(p[1] + g, 0.8)], [X(p[0], 5), Y(p[1] + g, 5)]]), col) + pa(poli([[X(p[0], 5), Y(p[1] - g * 0.6, 5)], [X(p[0], 0.8), Y(p[1] - g * 0.6, 0.8)], [X(p[0], 0.8), Y(p[1] - g * 0.2, 0.8)], [X(p[0], 5), Y(p[1] - g * 0.2, 5)]]), cl, 'opacity=".55"');
      for (i = 0; i < 4; i++) { z = [3.3, 2.2, 1.5, 1.08][i]; s += re(X(p[0], z) - 9 / z, Y(p[1] - g * 1.45, z), 18 / z, 0.13 * 400 / z, k(c, '#2a2320')); }
    });
    [[640, 214, 26, '#b23a28'], [214, 130, 20, '#b28a28'], [176, 252, 22, '#b23a28']].forEach(function (v) { s += '<g transform="translate(' + v[0] + ' ' + v[1] + ')"><g class="ces-r">' + tr('M-' + v[2] + ' 0a' + v[2] + ' ' + v[2] + ' 0 1 0 ' + 2 * v[2] + ' 0a' + v[2] + ' ' + v[2] + ' 0 1 0-' + 2 * v[2] + ' 0M-' + v[2] + ' 0H' + v[2] + 'M0-' + v[2] + 'V' + v[2], k(c, v[3]), 5) + '</g>' + ci(0, 0, 5, '#1a1412') + '</g>'; });
    s += rejilla(c, 470, 84, 430, 180, 306, 1);
    s += pa('M346 306H520L556 344H316Z', '#07080b') + tr('M366 306L342 344M392 306L374 344M418 306L406 344M444 306L440 344M470 306L472 344M496 306L506 344M334 324H538', k(c, '#7d7268'), 4) + halo(c, 432, 326, 120, 20, '#ff8a3a', 0.45, 'ces-g');
    ['M600 176', 'M250 218', 'M330 330'].forEach(function (p, i) { s += '<g class="ces-m" style="animation-delay:-' + i * 3 + 's">' + halo(c, +p.slice(1, 4) + 10, +p.slice(5) - 14, 74, 52, '#dfe4e8', 0.55) + '</g>'; });
    s += fig(c, 'bajo', 402, 300, 84, '#08080c', '#c07a44') + fig(c, 'capa', 456, 296, 98, '#08080c', '#c07a44');
    return s + niebla(c, 326, 0.4) + motas(c, 6, '#ffc890', 300, 560, 100, 290) + primerPlano(c, 60, 60);
  }];

  function pinos(c, y, m, h, col, x0, x1) {
    var d = '', i, x, a;
    for (i = 0; i < m; i++) { x = c.rnd(x0 || 0, x1 || 800); a = h * c.rnd(0.65, 1.15); var yy = y + c.rnd(-5, 7); d += 'M' + n(x) + ' ' + n(yy - a) + 'l' + n(a * 0.16) + ' ' + n(a * 0.36) + 'h-' + n(a * 0.06) + 'l' + n(a * 0.15) + ' ' + n(a * 0.34) + 'h-' + n(a * 0.08) + 'l' + n(a * 0.13) + ' ' + n(a * 0.34) + 'h-' + n(a * 0.6) + 'l' + n(a * 0.13) + '-' + n(a * 0.34) + 'h-' + n(a * 0.08) + 'l' + n(a * 0.15) + '-' + n(a * 0.34) + 'h-' + n(a * 0.06) + 'z'; }
    return pa(d, col);
  }
  function pasto(c, y, col, m) {
    var d = '', i, x, h;
    for (i = 0; i < m; i++) { x = c.rnd(-5, 805); h = c.rnd(8, 24); d += 'M' + n(x) + ' ' + n(y) + 'q' + n(c.rnd(-3, 5)) + '-' + n(h * 0.6) + ' ' + n(c.rnd(-8, 12)) + '-' + n(h) + 'q-2 ' + n(h * 0.6) + '-1 ' + n(h) + 'z'; }
    return pa(d, col);
  }
  A['m-exterior'] = ['El grupo, libre, mira el horizonte con la prisión a sus espaldas', function (c) {
    var s = cielo(c, 0, 0, 800, 262, { ax: 0.63, ay: 0.26, ayb: 0.72, r: 25, est: 70 }) + nubes(c, 88, 6, 0.6), i, v = '';
    s += pa('M0 214L70 170L132 198L214 142L300 200L372 168L470 210L560 160L640 200L716 164L800 204V270H0Z', k(c, '#5a6f86', 0.62)) + niebla(c, 216, 0.6);
    // Moorgön sobre el risco
    s += pa('M0 292V168L30 150L58 156L88 142L186 146L214 170L230 214L262 240L276 292Z', k(c, '#2a2d38', 0.18));
    s += pa('M36 152V78h10v-8h8v8h8v-8h8v8h8v62h18V52h6v-9h9v9h9v-9h9v9h9v-9h9v9h6v96h16V92h7v-7h8v7h8v-7h8v7h7v62z', k(c, '#1d1f29', 0.14)) + pa('M100 52L128 14L156 52ZM34 78L56 48L80 78Z', k(c, '#17161e', 0.1));
    for (i = 0; i < 9; i++) v += 'M' + [48, 62, 112, 128, 142, 118, 138, 182, 196][i] + ' ' + [96, 118, 74, 74, 96, 120, 126, 108, 126][i] + 'h4v8h-4z';
    s += pa(v, c.tor[1], 'class="ces-g"');
    s += pa('M0 270Q180 226 400 250T800 232V360H0Z', lin(c, [k(c, '#4f6a4a', 0.35), k(c, '#33492f')])) + pinos(c, 250, 26, 46, k(c, '#2d4638', 0.3), 420, 810) + pinos(c, 258, 9, 36, k(c, '#2d4638', 0.35), 250, 420);
    s += pa('M262 254Q360 262 330 284Q290 310 420 360H590Q470 312 440 292Q410 270 470 250Q400 246 262 254Z', k(c, '#a8916a', 0.1), 'opacity=".85"');
    s += pa('M0 318Q200 292 420 326T800 312V360H0Z', k(c, '#22331f')) + pinos(c, 326, 5, 120, k(c, '#14211a'), 640, 800) + pinos(c, 334, 2, 96, k(c, '#14211a'), 20, 90);
    s += '<g class="ces-n">' + tr('M520 74q7-7 13 0q7-7 13 0M562 92q5-5 10 0q5-5 10 0M486 98q5-5 9 0q5-5 9 0', k(c, '#20242e'), 2) + '</g>';
    s += grupo(c, 420, 340, 104, mez(c.L.haz, '#3a3a40', 0.25), '#0b0d13') + pasto(c, 362, k(c, '#101a10'), 90);
    return s + motas(c, 10, c.mom === 'noche' ? '#d8ff8a' : c.L.haz, 80, 720, 220, 330);
  }];

  A['m-sello'] = ['Un ojo cósmico encadenado tras un sello inmenso', function (c) {
    var v = '#8a4bff', s = re(0, 0, 800, 360, lin(c, [k(c, '#070414'), k(c, '#241046'), k(c, '#0a0618')])), i, e = '', r = '', a;
    for (i = 0; i < 80; i++) e += 'M' + n(c.rnd(0, 800)) + ' ' + n(c.rnd(0, 280)) + 'h1.500v1.500h-1.500z';
    s += pa(e, '#e8dcff', 'opacity=".8"') + halo(c, 400, 146, 430, 240, v, 0.75, 'ces-p') + halo(c, 190, 80, 220, 120, '#2a7dff', 0.35) + halo(c, 620, 90, 220, 130, '#ff3f8a', 0.28);
    for (i = 0; i < 12; i++) { a = i / 12 * 6.283 + 0.2; r += 'M' + n(400 + Math.cos(a) * 110) + ' ' + n(146 + Math.sin(a) * 74) + 'Q' + n(400 + Math.cos(a + 0.35) * 210) + ' ' + n(146 + Math.sin(a + 0.35) * 130) + ' ' + n(400 + Math.cos(a + 0.1) * 330) + ' ' + n(146 + Math.sin(a + 0.1) * 190) + 'Q' + n(400 + Math.cos(a + 0.5) * 200) + ' ' + n(146 + Math.sin(a + 0.5) * 118) + ' ' + n(400 + Math.cos(a + 0.24) * 108) + ' ' + n(146 + Math.sin(a + 0.24) * 72) + 'Z'; }
    s += pa(r, '#0a0518', 'opacity=".9"');
    s += pa('M262 146Q400 30 538 146Q400 262 262 146Z', '#0b0616') + pa('M272 146Q400 44 528 146Q400 248 272 146Z', lin(c, ['#ff9a3c', '#ffe9a8', '#ff5a3c'])) + ci(400, 146, 50, '#5a1690') + ci(400, 146, 44, lin(c, ['#c06bff', '#3a0f7a'])) + pa('M400 104Q414 146 400 188Q386 146 400 104Z', '#04020a') + el(384, 128, 8, 11, '#ffffff', 'opacity=".8"');
    s += '<g class="ces-r">' + circuloRunas(c, 400, 146, 138, 1, '#e6ccff', 16) + '</g>';
    [[0, 20, 292, 96], [0, 262, 300, 206], [800, 20, 508, 96], [800, 262, 500, 206]].forEach(function (q) { s += tr('M' + q[0] + ' ' + q[1] + 'L' + q[2] + ' ' + q[3], '#120c20', 15) + tr('M' + q[0] + ' ' + q[1] + 'L' + q[2] + ' ' + q[3], k(c, '#8d86a8'), 9, 'stroke-dasharray="20 7" stroke-linecap="round"'); });
    s += rejilla(c, 400, 70, 400, 260, 316, 0.75);
    s += pa('M0 330L120 318L170 300H630L680 318L800 330V360H0Z', k(c, '#2b2340')) + pa('M170 300H630L640 306H160Z', '#b48aff', 'opacity=".7"');
    s += grupo(c, 400, 334, 66, '#c896ff', '#06040c');
    return s + motas(c, 16, '#e6ccff', 160, 640, 60, 310) + niebla(c, 346, 0.7, '#4a2a90') + primerPlano(c, 40, 40);
  }];

  /* ---------- Ambientes de Vilmoor ---------- */
  function torre(c, x, y, s, z) {
    var ob = '#2a2838';
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' + pa('M-62 0L-50-190L-58-196V-216L-40-212L-34-240L-18-226L-10-262L2-236L14-250L18-222L40-226L52-206L50-186L62 0Z', lin(c, [k(c, mez(ob, '#6a6490', 0.35), z), k(c, ob, z)])) + pa('M10 0L8-236L14-250L18-222L40-226L52-206L50-186L62 0Z', '#04040a', 'opacity=".35"') +
      tr('M-30-200L-22-150L-34-110L-20-60M26-190L18-140L32-96', '#06060c', 2.5) + pa('M-8-70a8 10 0 0 1 16 0v22h-16zM-30-138a6 8 0 0 1 12 0v18h-12zM18-160a6 8 0 0 1 12 0v18h-12zM-6-196a6 8 0 0 1 12 0v16h-12z', '#8ab4ff', 'class="ces-g"') + pa('M-22 0V-26Q-22-44 0-44Q22-44 22-26V0Z', '#05050b') +
      tr('M-58-20H60M-55-88H57M-52-160H53', k(c, '#565074', z), 3) + '</g>';
  }
  A['v-entrada'] = ['La torre en ruinas de Vilmoor bajo un cielo de tormenta', function (c) {
    var s = cielo(c, 0, 0, 800, 270, { nublado: 1, ax: 0.22, ay: 0.3, ayb: 0.62, r: 20, est: 14 }) + nubes(c, 50, 7, 0.55, 1.5) + nubes(c, 110, 5, 0.35, 1.3);
    s += pa('M0 214L110 176L200 204L330 160L450 206L600 170L800 212V280H0Z', k(c, '#4c5670', 0.55)) + niebla(c, 226, 0.6);
    s += tr('M560 0L536 44L556 52L520 100L540 104L508 150', '#dfeaff', 3, 'class="ces-l"') + halo(c, 540, 60, 220, 150, '#a9c4ff', 0.6, 'ces-l');
    s += halo(c, 470, 130, 200, 180, '#4b7dff', 0.45, 'ces-p') + torre(c, 470, 276, 1);
    [[404, 96, 16], [548, 74, 12], [388, 50, 9], [566, 128, 10]].forEach(function (p, i) { s += '<path class="ces-o" style="animation-delay:-' + i * 1.2 + 's" d="M' + p[0] + ' ' + p[1] + 'l' + p[2] + '-' + n(p[2] * 0.7) + ' ' + p[2] + ' ' + n(p[2] * 0.5) + '-' + n(p[2] * 0.4) + ' ' + p[2] + '-' + p[2] + ' 3z" fill="' + k(c, '#3a3650') + '"/>'; });
    s += pa('M0 292Q200 254 470 272T800 268V360H0Z', lin(c, [k(c, '#4a5548', 0.2), k(c, '#20281f')])) + pa('M452 276H488Q470 300 520 326L560 360H330Q440 318 452 276Z', k(c, '#7a7668', 0.1), 'opacity=".75"');
    s += muro(c, 330, 226, 62, 54, '#34313f', 0.05, 26, 13) + pa('M330 214L346 226H330ZM368 218L392 230H362Z', k(c, '#34313f')) + muro(c, 562, 238, 90, 40, '#34313f', 0.05, 26, 13) + columna(c, 668, 286, 92, 24, '#4a475a', 0, 1) + columna(c, 286, 290, 70, 22, '#4a475a', 0, 1);
    s += pa('M150 330L166 178L156 128L172 158L186 96L188 152L222 118L194 180L198 240L206 330Z', '#0c0d14') + tr('M166 178L120 140L104 146M120 140L112 112M194 180L240 160L258 168M187 112L176 64M214 130L240 84', '#0c0d14', 5);
    s += grupo(c, 420, 344, 92, '#7c94c8', '#090b12') + pasto(c, 362, k(c, '#10150f'), 80);
    return s + motas(c, 10, '#a9c8ff', 340, 600, 60, 260);
  }];

  A['v-patio'] = ['Patio derrumbado con columnas rotas, escombros y enredaderas', function (c) {
    var s = cielo(c, 0, 0, 800, 240, { nublado: 1, ax: 0.6, ay: 0.3, ayb: 0.6, r: 20 }) + nubes(c, 56, 7, 0.5, 1.4), i, h = '', x, y;
    s += pa('M0 240V80L34 92L60 60L96 100L128 84L156 130L200 118L236 160L300 150V240ZM800 240V52L760 74L728 40L700 90L668 78L640 128L590 116L556 158L500 150V240Z', k(c, '#393648', 0.32));
    s += muro(c, 330, 104, 140, 140, '#403c50', 0.2, 34, 17) + pa('M330 104L352 96L370 106L398 88L420 104L446 94L470 108V92H330Z', k(c, '#403c50', 0.2)) + pa('M362 246V176Q362 138 400 138Q438 138 438 176V246Z', '#07060d') + halo(c, 400, 206, 60, 70, '#4b8dff', 0.7, 'ces-p');
    s += piso(c, 240, '#4a485a', 400, 130, 0.15);
    s += haz(c, 470, 560, 0, 300, 520, 306, 0.6);
    s += columna(c, 190, 268, 200, 38, '#6a6780', 0.1) + columna(c, 272, 256, 96, 28, '#6a6780', 0.18, 1) + columna(c, 610, 270, 146, 38, '#6a6780', 0.1, 1) + columna(c, 520, 256, 150, 28, '#6a6780', 0.18) + columna(c, 86, 304, 330, 58, '#575470') + columna(c, 716, 306, 200, 58, '#575470', 0, 1);
    s += '<g transform="rotate(-9 470 306)">' + pa('M380 292H560V322H380Z', lin(c, [k(c, '#8885a0'), k(c, '#33314a')])) + el(560, 307, 7, 15, k(c, '#9a97b4')) + tr('M430 292V322M494 292V322', '#1c1b28', 2) + '</g>';
    // cabeza de estatua caída
    s += '<g transform="translate(276 318) rotate(-24)">' + pa('M-26 12Q-34-26 0-32Q32-30 28 0L34 8L26 12Q26 26 8 26H-10Z', k(c, '#8f8ca6')) + pa('M-26 12Q-34-26 0-32Q-14-10-8 26H-10Z', k(c, '#5a5772')) + pa('M10-8q8-3 12 1q-7 4-12-1zM12 14q8-1 12 1', k(c, '#26243a')) + '</g>';
    for (i = 0; i < 46; i++) { x = [86, 190, 716, 610][i % 4] + c.rnd(-26, 26); y = [c.rnd(10, 220), c.rnd(80, 200), c.rnd(120, 270), c.rnd(140, 230)][i % 4]; h += 'M' + n(x) + ' ' + n(y) + 'q7-7 13 0q-6 7-13 0z'; }
    s += tr('M70 0Q106 60 72 120T96 230M178 72Q206 120 180 170T196 232M702 110Q738 150 704 200T728 280M598 130Q628 170 600 232', k(c, '#3f5a38'), 3.5) + pa(h, k(c, '#5a8048'));
    s += pa('M560 330l26-22 34 8 12 16-30 10zM150 336l22-18 30 6 4 14z', k(c, '#5c5972')) + pasto(c, 362, k(c, '#1a2a18'), 70);
    return s + niebla(c, 326, 0.45) + motas(c, 10, '#a9c8ff', 330, 480, 120, 300) + primerPlano(c, 30, 30);
  }];

  A['v-puerta'] = ['Puerta de metal cambiante cubierta de runas azules', function (c) {
    var v = '#5aa8ff', s = muro(c, 0, 0, 800, 268, '#2b2939', 0, 70, 34), g = [], i;
    s += re(0, 0, 800, 268, lin(c, ['#03030a/.6', '#03030a/0'])) + ventana(c, 108, 40, 60, 96, { barras: 0 }) + ventana(c, 632, 40, 60, 96, { barras: 0 });
    s += halo(c, 400, 150, 360, 230, v, 0.6, 'ces-p') + granPuerta(c, 400, 270, 228, 238, lin(c, ['#1d3a78', '#5a3a9a', '#1f7f8a', '#7a3a7a', '#20305a']), '#9fd4ff', '#46425c');
    s += pa('M300 270V120L420 40L470 50L300 210Z', '#ffffff', 'opacity=".09"');
    for (i = 0; i < 24; i++) g.push([314 + (i % 6) * 34.5, 96 + Math.floor(i / 6) * 42, 1.45]);
    s += runas(c, g.filter(function (p) { return Math.abs(p[0] - 400) > 24 || p[1] > 200; }), '#d4efff', 2.6, 'ces-g') + circuloRunas(c, 400, 138, 46, 1, '#e8f7ff', 8) + ci(400, 138, 9, '#ffffff', 'class="ces-p"');
    s += piso(c, 268, '#2e2c3c', 400, 130) + halo(c, 400, 292, 250, 36, v, 0.75, 'ces-p') + haz(c, 112, 166, 120, 180, 300, 320, 0.75) + haz(c, 634, 688, 120, 500, 620, 320, 0.75);
    s += columna(c, 222, 288, 300, 44, '#4b4762') + columna(c, 578, 288, 300, 44, '#4b4762') + fig(c, 'baston', 372, 344, 112, '#06070d', '#7fb8ff') + fig(c, 'guerrero', 452, 354, 124, '#06070d', '#7fb8ff');
    return s + motas(c, 14, '#cfe8ff', 260, 540, 60, 300) + niebla(c, 336, 0.4, '#2a4a90') + primerPlano(c, 60, 60);
  }];

  A['v-galeria'] = ['Galería flanqueada por estatuas de piedra en pose de combate', function (c) {
    var s = pasillo(c, { col: '#403d50', vy: 150, z: 5.6, arcos: [4.8, 3.4], antorchas: [], fondo: function (X, Y, Z) { return halo(c, X(0, Z), Y(0, Z), 90, 80, '#7fb0ff', 0.9, 'ces-p'); } }), t = ['guerrero', 'baston', 'capa', 'arquera', 'orador', 'bajo', 'mago', 'guerrero'], i = 0;
    s += rejilla(c, 400, 130, 400, 260, 310, 0.85);
    [3.3, 2.4, 1.75, 1.28].forEach(function (z) {
      [-1, 1].forEach(function (j) {
        var x = 400 + j * 0.72 * 400 / z, y = 150 + 0.42 * 400 / z, h = 170 / z * 1.05, q = (z - 1.2) * 0.2, p = 46 / z;
        s += sombraPie(c, x, y + 28 / z, p * 1.7) + pa(poli([[x - p, y], [x + p, y], [x + p * 1.15, y + 30 / z], [x - p * 1.15, y + 30 / z]]), lin(c, [k(c, '#77738e', q), k(c, '#33304a', q)])) + fig(c, t[i++ % 8], x, y + 1, h, k(c, z < 1.4 ? '#6d6a84' : '#7a7692', q), mez(c.L.haz, k(c, '#7a7692', q), 0.35));
        if (z < 2) s += pa('M' + n(x - 5 / z) + ' ' + n(y - h * 0.9) + 'h' + d1(4 / z) + 'v' + d1(3 / z) + 'h-' + d1(4 / z) + 'zM' + n(x + 2 / z) + ' ' + n(y - h * 0.9) + 'h' + d1(4 / z) + 'v' + d1(3 / z) + 'h-' + d1(4 / z) + 'z', '#9fd0ff', 'class="ces-p"');
      });
    });
    s += antorcha(c, 226, 110, 0.9) + antorcha(c, 574, 110, 0.9) + fig(c, 'capa', 376, 350, 104, '#06070d', '#7f9ad0') + fig(c, 'arquera', 428, 356, 108, '#06070d', '#7f9ad0');
    return s + niebla(c, 316, 0.5) + motas(c, 9, '#cfe0ff', 300, 500, 90, 290) + primerPlano(c, 40, 40);
  }];

  function rotonda(c, col, z) { // sala circular: muro curvo con pilastras
    var s = re(0, 0, 800, 270, lin(c, [k(c, mez(col, '#000000', 0.75)), k(c, col, z)])), i, x, w, L = lote(), y;
    for (y = 24; y < 262; y += 26) for (i = 0; i < 16; i++) { x = 400 - Math.cos((i + (y / 26 % 2 >= 1 ? 0.5 : 0)) / 16 * 3.1416) * 420; w = 400 - Math.cos((i + 1 + (y / 26 % 2 >= 1 ? 0.5 : 0)) / 16 * 3.1416) * 420; L.p(k(c, mez(col, '#000000', 0.05 + n(c.rnd(0, 3)) * 0.07 + Math.abs(i - 7.5) * 0.045), z), 'M' + n(x + 1) + ' ' + (y + 1) + 'H' + n(w - 1) + 'v24H' + n(x + 1) + 'z'); }
    s += L.s() + re(0, 0, 800, 150, lin(c, ['#03030a/.85', '#03030a/0']));
    for (i = 1; i < 8; i++) { x = 400 - Math.cos(i / 8 * 3.1416) * 410; w = 14 + 16 * Math.sin(i / 8 * 3.1416); s += re(x - w / 2, 0, w, 262, lin(c, [k(c, mez(col, '#000000', 0.5)), k(c, mez(col, '#ffffff', 0.16)), k(c, mez(col, '#000000', 0.55))], false)); }
    return s;
  }
  function pisoRedondo(c, y, col, luz) {
    var s = re(0, y, 800, 361 - y, k(c, mez(col, '#000000', 0.5))), i;
    for (i = 5; i > 0; i--) s += el(400, y + 48, i * 96, i * 19, k(c, mez(col, i % 2 ? '#000000' : '#ffffff', i % 2 ? 0.16 : 0.06)), 'stroke="' + k(c, mez(col, '#000000', 0.5)) + '" stroke-width="2"');
    return s + (luz ? circuloRunas(c, 400, y + 48, 250, 0.2, luz, 16) : '');
  }
  A['v-eco'] = ['Cámara circular donde un cristal emite ondas de eco', function (c) {
    var v = '#6fe0e8', s = rotonda(c, '#34405a', 0.05), i, o = '';
    s += pisoRedondo(c, 252, '#36415a', '#4aa8b8') + rejilla(c, 400, 90, 400, 220, 300, 0.9) + halo(c, 400, 150, 300, 200, v, 0.5, 'ces-p');
    for (i = 1; i < 7; i++) o += '<ellipse class="ces-p" style="animation-delay:-' + d1(i * 0.75) + 's" cx="400" cy="150" rx="' + (40 + i * 46) + '" ry="' + (24 + i * 23) + '" fill="none" stroke="' + v + '" stroke-width="' + d1(3.6 - i * 0.45) + '" opacity="' + d2(0.95 - i * 0.12) + '"/>';
    s += o;
    // rostros susurrantes en la pared
    [[150, 130, 1], [650, 120, 1.1], [246, 84, 0.8], [560, 78, 0.8]].forEach(function (f, i2) { s += '<g class="ces-p" style="animation-delay:-' + i2 * 1.6 + 's" opacity=".6" transform="translate(' + f[0] + ' ' + f[1] + ') scale(' + f[2] + ')">' + pa('M-20-14Q-20-38 0-38Q20-38 20-14Q18 20 0 30Q-18 20-20-14Z', '#a8f0f0', 'opacity=".32"') + pa('M-13-14q6-6 10 0q-5 4-10 0zM3-14q6-6 10 0q-5 4-10 0zM-5 8a5 7 0 1 0 10 0a5 7 0 1 0-10 0z', '#081420') + '</g>'; });
    s += altar(c, 400, 312, 112, 92, '#4d5a78', v) + '<g class="ces-o">' + cristal(400, 166, 1.25, '#6fe0e8', '#d8ffff', '#ffffff') + '</g>' + el(400, 212, 34, 5, v, 'opacity=".5"');
    s += fig(c, 'baston', 236, 344, 118, '#06080f', '#6fc8d0') + fig(c, 'bajo', 556, 348, 126, '#06080f', '#6fc8d0');
    return s + motas(c, 12, '#d8ffff', 280, 520, 70, 300) + primerPlano(c, 70, 70);
  }];

  A['v-cruce'] = ['Gran cruce de pasillos con la estatua del archimago en el centro', function (c) {
    var s = rotonda(c, '#403c56', 0.05), p = k(c, '#8f8bab'), q = [['#ffb45a', 100, 92], ['#5aa8ff', 268, 76], ['#6fe0a0', 532, 76], ['#b06bff', 700, 92]];
    q.forEach(function (a) {
      var w = a[2] / 2, x = a[1];
      s += pa('M' + (x - w) + ' 262V' + (138) + 'Q' + (x - w) + ' 92 ' + x + ' 88Q' + (x + w) + ' 92 ' + (x + w) + ' 138V262Z', '#07060d') + halo(c, x, 200, w * 1.3, 84, a[0], 0.8, 'ces-p') + pa('M' + (x - w * 0.5) + ' 262V176Q' + (x - w * 0.5) + ' 150 ' + x + ' 150Q' + (x + w * 0.5) + ' 150 ' + (x + w * 0.5) + ' 176V262Z', mez(a[0], '#0a0812', 0.62)) + tr('M' + (x - w) + ' 262V138Q' + (x - w) + ' 92 ' + x + ' 88Q' + (x + w) + ' 92 ' + (x + w) + ' 138V262', k(c, '#77728f'), 9) + runas(c, [[x, 74, 1.4]], a[0], 2.6);
    });
    s += pisoRedondo(c, 252, '#454159', '#6a7fd0') + q.map(function (a) { return halo(c, a[1] + (400 - a[1]) * 0.12, 276, 74, 14, a[0], 0.6, 'ces-p'); }).join('');
    s += rejilla(c, 400, 120, 400, 240, 306, 1.05);
    s += altar(c, 400, 312, 130, 66, '#5d5976', '#a8c4ff') + fig(c, 'mago', 400, 240, 186, p, mez(c.L.haz, p, 0.25)) + tr('M446 112V238', k(c, '#a8a4c4'), 6) + halo(c, 446, 100, 38, 38, '#9fc4ff', 0.9, 'ces-g') + ci(446, 100, 9, '#dcecff');
    s += pa('M386 238Q392 170 396 130M414 238Q410 180 406 130', 'none', 'stroke="' + k(c, '#4f4b66') + '" stroke-width="3"') + grupo(c, 250, 356, 90, '#8d9cd0');
    return s + motas(c, 10, '#dfe6ff', 300, 500, 60, 290) + niebla(c, 336, 0.35) + primerPlano(c, 40, 40);
  }];

  A['v-biblioteca'] = ['Biblioteca perdida: estanterías hasta lo alto y libros que flotan', function (c) {
    var s = biblioteca(c, { techo: '#100f22', pared: '#34385a', piso: '#33344e', luz: '#5aa8ff', tonos: ['#2f4a86', '#5a3a7a', '#7a6a3a', '#2f6a72', '#4a4a60', '#833a4a'] }), i, l = [];
    s += halo(c, 400, 230, 200, 110, '#5aa8ff', 0.5, 'ces-p') + circuloRunas(c, 400, 308, 150, 0.22, '#5aa8ff', 12);
    s += '<g class="ces-r">' + tr('M340 190a60 60 0 1 0 120 0a60 60 0 1 0-120 0M352 154L448 226M448 154L352 226', '#caa24a', 3) + '</g>' + ci(400, 190, 24, lin(c, ['#8fc4ff', '#2a3f8a'])) + pa('M384 180q12-8 20 0t10 10q-10 6-18 0t-12-10z', '#7fd0a0', 'opacity=".8"');
    s += tr('M400 214V264M372 296L400 262L428 296', k(c, '#a87f3a'), 6) + tr('M362 300H438', k(c, '#7a5a2a'), 7);
    for (i = 0; i < 6; i++) l.push([300 + i * 40, 60 + (i % 3) * 30, 1]);
    s += runas(c, l, '#a8d0ff', 1.8) + pa('M208 318h60v10h-60zM214 308h46v10h-46zM222 299h36v9h-36zM540 316h54v10h-54zM546 306h40v10h-40z', k(c, '#5a3a7a')) + pa('M212 328h62v10h-62zM536 326h64v11h-64z', k(c, '#2f6a72'));
    s += vela(c, 236, 299, 16) + vela(c, 566, 306, 18) + fig(c, 'baston', 306, 352, 122, '#070812', '#6f9ce0') + fig(c, 'capa', 506, 356, 118, '#070812', '#6f9ce0');
    return s + motas(c, 14, '#cfe4ff', 250, 550, 50, 300) + niebla(c, 340, 0.35) + primerPlano(c, 50, 50);
  }];

  A['v-archivo'] = ['Archivo sellado: la llave de cristal azul y el Vigilante Arcano', function (c) {
    var v = '#4fa4ff', s = muro(c, 0, 0, 800, 262, '#2d3048', 0, 60, 28), l = [], i;
    for (i = 0; i < 18; i++) l.push([90 + (i % 9) * 78, 70 + Math.floor(i / 9) * 118 + (i % 2) * 18, 1.5]);
    s += re(0, 0, 800, 262, lin(c, ['#03040c/.65', '#03040c/0'])) + estante(c, 60, 66, 120, 196, 5, ['#8a7a5a', '#6a5a44', '#4a5a80', '#a08a60'], 0.1) + estante(c, 624, 66, 120, 196, 5, ['#8a7a5a', '#6a5a44', '#4a5a80', '#a08a60'], 0.1);
    s += runas(c, l.filter(function (p) { return p[0] > 200 && p[0] < 610; }), v, 2.4) + halo(c, 400, 200, 300, 180, v, 0.55, 'ces-p');
    s += piso(c, 258, '#2f3249', 400, 130) + circuloRunas(c, 400, 308, 190, 0.22, '#7fc0ff', 14) + rejilla(c, 250, 70, 320, 150, 312, 0.95);
    s += altar(c, 400, 314, 116, 84, '#23243a', '#8fd0ff') + halo(c, 400, 184, 90, 90, '#9fd8ff', 0.85, 'ces-g');
    s += '<g class="ces-o">' + cristal(400, 178, 1.1, '#3f8cff', '#a8dcff', '#ffffff') + tr('M400 144m-12 0a12 12 0 1 0 24 0a12 12 0 1 0-24 0M408 200h14v8M408 190h10', '#bfe6ff', 4.5) + '</g>';
    // Vigilante: esfera de metal con un ojo
    s += '<g class="ces-o" style="animation-delay:-2s">' + halo(c, 552, 128, 110, 100, v, 0.6, 'ces-p') + pa('M506 100L470 70L500 120ZM598 100L634 70L604 120ZM520 172L508 208L536 182ZM584 172L596 208L568 182Z', k(c, '#5a627c')) + ci(552, 130, 54, lin(c, [k(c, '#a4adc6'), k(c, '#4d556e'), k(c, '#181b2a')])) + tr('M500 118Q552 142 604 118M504 152Q552 172 600 152M552 76V184', '#12141f', 2.5) + ci(552, 130, 27, '#0a0d18') + ci(552, 130, 21, lin(c, ['#e2f5ff', '#3f9cff'])) + el(552, 130, 5, 14, '#04101f') + ci(545, 121, 4, '#ffffff') + '</g>';
    s += fig(c, 'guerrero', 232, 354, 134, '#06070e', '#6aa8e8') + fig(c, 'arquera', 300, 360, 126, '#06070e', '#6aa8e8');
    return s + motas(c, 14, '#cfe8ff', 300, 620, 60, 300) + niebla(c, 340, 0.4, '#2a4a90') + primerPlano(c, 50, 50);
  }];

  A['v-cuarteles'] = ['Cuarteles abandonados con literas vacías y armas oxidadas', function (c) {
    var s = muro(c, 0, 0, 800, 250, '#4a4650', 0.08, 56, 26), i, x, w = k(c, '#5a4028'), wd = k(c, '#332317');
    s += re(0, 0, 800, 250, lin(c, ['#04040a/.6', '#04040a/0'])) + pa('M0 0H800V14H0ZM150 14L190 60H178L132 14ZM650 14L610 60H622L668 14Z', k(c, '#2c1f16'));
    s += ventana(c, 364, 40, 72, 96, { barras: 3 }) + piso(c, 246, '#4a4144', 400, 120, 0.1) + haz(c, 366, 434, 124, 330, 500, 322, 1.1);
    // panoplia
    s += tr('M250 60L318 150M318 60L250 150', k(c, '#a08a78'), 6) + tr('M256 76l14-12M312 76l-14-12', k(c, '#7a4a28'), 6) + pa('M258 82Q284 74 310 82V116Q306 142 284 152Q262 142 258 116Z', k(c, '#6a2f38')) + pa('M284 78V152Q262 142 258 116V82Q270 78 284 78Z', k(c, '#8a4a4c')) + tr('M284 90V138M268 108H300', k(c, '#c9a860'), 4);
    s += tr('M484 56V170M508 48V170M532 62V170M556 52V170', k(c, '#6a4c30'), 5) + pa('M484 34l8 24h-16zM508 26l9 24h-18zM532 40l8 24h-16zM556 30l9 24h-18z', k(c, '#a89a90')) + tr('M470 140H570', wd, 7);
    for (i = 0; i < 4; i++) { x = [64, 168, 560, 664][i]; var y = i % 3 ? 262 : 286, e = i % 3 ? 0.85 : 1.1, W = 118 * e; s += sombraPie(c, x + W / 2, y + 3, W * 0.65) + tr('M' + x + ' ' + n(y - 132 * e) + 'V' + y + 'M' + n(x + W) + ' ' + n(y - 132 * e) + 'V' + y, w, 8 * e) + re(x, y - 38 * e, W, 11 * e, wd) + re(x, y - 104 * e, W, 11 * e, wd) + pa('M' + n(x + 4) + ' ' + n(y - 38 * e) + 'q' + n(W * 0.2) + '-15 ' + n(W * 0.4) + '-9t' + n(W * 0.55) + ' 9zM' + n(x + 4) + ' ' + n(y - 104 * e) + 'q' + n(W * 0.3) + '-16 ' + n(W * 0.5) + '-8t' + n(W * 0.42) + ' 8z', k(c, '#77705f')) + pa('M' + n(x + W * 0.6) + ' ' + n(y - 104 * e) + 'l6 34 8-10 7 16 10-22 6-18z', k(c, '#5f5a4e')); }
    s += telarana(192, 14, 80, 1) + telarana(610, 14, 80, -1) + pa('M372 322L398 306H452L470 322V336H372Z', k(c, '#5b4129')) + tr('M372 322H470M418 306V336', '#1c120a', 3) + tr('M300 330l52-10M304 320l8 16', k(c, '#a89a90'), 5);
    s += antorcha(c, 206, 122, 1) + antorcha(c, 600, 122, 1) + fig(c, 'guerrero', 510, 356, 126, '#08070c', mez(c.L.haz, '#3a3640', 0.4)) + pa('M250 336q-4-24 16-26q22 0 20 26l-8 2v-12h-18v12z', k(c, '#8a8078'));
    return s + motas(c, 14, c.L.haz, 330, 500, 90, 310) + niebla(c, 340, 0.3) + primerPlano(c, 50, 50);
  }];

  A['v-almacen'] = ['Almacén abovedado lleno de barriles, cajas y frascos', function (c) {
    var s = muro(c, 0, 0, 800, 262, '#494545', 0.05, 52, 24), i, x, f = '';
    [140, 400, 660].forEach(function (x2) { s += pa('M' + (x2 - 130) + ' 262V120Q' + (x2 - 130) + ' 10 ' + x2 + ' 10Q' + (x2 + 130) + ' 10 ' + (x2 + 130) + ' 120V262H' + (x2 + 106) + 'V126Q' + (x2 + 106) + ' 34 ' + x2 + ' 34Q' + (x2 - 106) + ' 34 ' + (x2 - 106) + ' 126V262Z', k(c, '#2d2a2c')) + tr('M' + (x2 - 106) + ' 262V126Q' + (x2 - 106) + ' 34 ' + x2 + ' 34Q' + (x2 + 106) + ' 34 ' + (x2 + 106) + ' 126V262', k(c, '#7a7272'), 3); });
    s += ventana(c, 366, 60, 68, 44, { recta: 1, barras: 4 });
    s += piso(c, 258, '#433d3c', 400, 130);
    [[62, 130], [62, 186], [582, 130], [582, 186]].forEach(function (e) { s += re(e[0], e[1], 156, 7, k(c, '#5b4129')) + tr('M' + (e[0] + 10) + ' ' + (e[1] + 7) + 'v14M' + (e[0] + 146) + ' ' + (e[1] + 7) + 'v14', k(c, '#33221a'), 5); for (i = 0; i < 9; i++) { x = e[0] + 8 + i * 16; var h = c.rnd(14, 34), q = i % 4; f += q === 1 ? pa('M' + n(x + 3) + ' ' + n(e[1] - h) + 'h5v7q7 5 6 ' + n(h - 9) + 'q-8 4-17 0q-1-' + n(h - 14) + ' 6-' + n(h - 9) + 'z', ['#5ab0a0', '#a05ab0', '#b0a04a'][i % 3], 'opacity=".85"') : re(x, e[1] - h, 12, h, k(c, ['#7a6448', '#4a5a52', '#6a4438'][i % 3])); } });
    s += f + haz(c, 368, 432, 100, 300, 480, 320, 1.1);
    s += barril(c, 104, 304, 1.7) + barril(c, 176, 294, 1.45) + barril(c, 142, 332, 1.7) + caja(c, 560, 300, 84, 66) + caja(c, 636, 310, 88, 78) + caja(c, 590, 236, 58, 42) + caja(c, 540, 332, 62, 44) + barril(c, 704, 340, 1.6);
    // el tesoro
    s += halo(c, 416, 298, 130, 70, '#ffc85a', 0.7, 'ces-p') + pa('M366 304H466V336H366Z', k(c, '#6a4424')) + pa('M366 304Q366 276 416 274Q466 276 466 304L458 296Q440 284 416 284Q392 284 374 296Z', k(c, '#8a5c30')) + pa('M374 304Q392 290 416 292Q442 290 458 304Z', '#ffd870') + tr('M366 304H466M392 304V336M440 304V336', '#c99a3a', 4) + ci(398, 299, 4, '#6fe0ff') + ci(432, 298, 5, '#ff6a7a') + re(410, 302, 12, 13, '#ffd870');
    s += pa('M286 330l54-8 5 8-54 9zM290 318l44 2-2 9-44-2z', '#cbb27a', 'opacity=".85"') + telarana(270, 10, 90, 1) + telarana(530, 10, 90, -1) + antorcha(c, 272, 150, 1.1) + antorcha(c, 528, 150, 1.1);
    return s + motas(c, 12, c.L.haz, 310, 490, 100, 300) + niebla(c, 344, 0.35) + primerPlano(c, 50, 50);
  }];

  A['v-foso'] = ['Foso profundo con una escalera en espiral que baja a la oscuridad', function (c) {
    var s = re(0, 0, 800, 360, k(c, '#2c2a3a')) + muro(c, 0, 0, 800, 110, '#3d3a50', 0.1, 58, 26), i, a, e = '', r, y, L = lote(), v = '#4f7dff';
    s += re(0, 0, 800, 110, lin(c, ['#03030a/.6', '#03030a/0']));
    s += el(400, 176, 460, 150, k(c, '#4a475e')) + el(400, 180, 400, 124, k(c, '#6c6884'));
    for (i = 0; i < 8; i++) { r = 1 - i * 0.115; y = 188 + i * 15; s += el(400, y, 382 * r, 116 * r, k(c, mez('#4b4862', '#05060f', i / 7.2))) + tr('M' + n(400 - 382 * r) + ' ' + y + 'A' + n(382 * r) + ' ' + n(116 * r) + ' 0 0 1 ' + n(400 + 382 * r) + ' ' + y, k(c, mez('#8480a0', '#0a0b18', i / 7)), 2); }
    s += el(400, 300, 92, 28, '#020308') + halo(c, 400, 290, 190, 66, v, 0.75, 'ces-p') + halo(c, 400, 296, 80, 26, '#a8c8ff', 0.6, 'ces-g');
    for (i = 0; i < 40; i++) { a = 2.7 + i * 0.235; r = 1 - i * 0.0185; y = 190 + i * 2.75; var b = a + 0.2, R = r * 0.8; L.p(k(c, mez('#a09cba', '#101226', i / 42 + (Math.sin(a) > 0 ? 0.12 : 0))), poli([[400 + Math.cos(a) * 382 * r, y + Math.sin(a) * 116 * r], [400 + Math.cos(b) * 382 * r, y + Math.sin(b) * 116 * r], [400 + Math.cos(b) * 382 * R, y + Math.sin(b) * 116 * R], [400 + Math.cos(a) * 382 * R, y + Math.sin(a) * 116 * R]])); }
    s += L.s('stroke="#06070f" stroke-width="1"');
    s += rejilla(c, 470, 100, 380, 220, 262, 0.95);
    for (i = 0; i < 9; i++) e += 'M' + (90 + i * 78) + ' 0v' + n(c.rnd(30, 74));
    s += tr(e, k(c, '#3f5a38'), 3, 'class="ces-c"') + antorcha(c, 150, 60, 1.1) + antorcha(c, 650, 60, 1.1);
    s += pa('M0 360V318Q90 304 210 326L268 360ZM800 360V312Q700 300 590 330L548 360Z', k(c, '#1b1a28')) + fig(c, 'capa', 116, 326, 118, '#06070d', '#7f94d0') + fig(c, 'guerrero', 176, 336, 122, '#06070d', '#7f94d0') + fig(c, 'baston', 676, 326, 116, '#06070d', '#7f94d0');
    return s + motas(c, 16, '#b8ccff', 260, 540, 160, 320) + niebla(c, 290, 0.35, '#3a4a90') + primerPlano(c, 40, 40);
  }];

  A['v-santuario'] = ['Santuario bajo una cúpula de cristal que muestra otro cielo', function (c) {
    var s = re(0, 0, 800, 260, k(c, '#2f2c48')), e = '', i, id = c.u + (c.nid++), x, w = '#cbb6ff', rel = '';
    c.defs += '<clipPath id="' + id + '"><path d="M90 196Q100-60 400-64Q700-60 710 196Z"/></clipPath>';
    for (i = 0; i < 110; i++) e += 'M' + n(c.rnd(90, 710)) + ' ' + n(c.rnd(0, 196)) + (i % 7 ? 'h1.500v1.500h-1.500z' : 'l2-4 2 4 4 2-4 2-2 4-2-4-4-2z');
    s += '<g clip-path="url(#' + id + ')">' + re(80, 0, 640, 200, lin(c, ['#060824', '#2a1a66', mez('#a04a9a', c.L.cielo[2], 0.35)])) + halo(c, 300, 60, 260, 70, '#5a8cff', 0.6) + halo(c, 520, 100, 240, 60, '#ff6ab8', 0.5) + pa(e, '#ffffff') + ci(560, 58, 24, lin(c, ['#ffd8a0', '#c0608a'])) + tr('M522 66Q562 86 600 46', '#ffe8c8', 3) + '</g>';
    for (i = 0; i < 9; i++) { x = 90 + i * 77.5; rel += 'M' + n(x) + ' 196Q' + n(400 + (x - 400) * 0.82) + ' 40 400-64'; }
    s += tr(rel + 'M104 130Q400 90 696 130M136 66Q400 34 664 66', k(c, '#7d76a0'), 4) + pa('M60 192H740V212H60Z', k(c, '#8a84aa')) + pa('M60 212H740V218H60Z', k(c, '#3a3654')) + muro(c, 60, 218, 680, 40, '#45415f', 0.05, 40, 20);
    s += pisoRedondo(c, 252, '#4b4670', '#9a7fff') + pa('M400 262l16 24 60 14-60 14-16 24-16-24-60-14 60-14z', '#c9a24a', 'opacity=".55"') + haz(c, 340, 460, 0, 290, 510, 312, 0.8);
    [[80, 292, 56], [720, 292, 56], [196, 262, 34], [604, 262, 34]].forEach(function (p) { s += columna(c, p[0], p[1], 300, p[2], '#6d688c', p[2] < 40 ? 0.12 : 0); });
    s += altar(c, 400, 316, 190, 76, '#1f1c30', w) + halo(c, 352, 220, 54, 46, '#4fa4ff', 0.95, 'ces-g') + halo(c, 448, 220, 54, 46, '#ff5a6a', 0.95, 'ces-p') + el(352, 236, 17, 4, '#4fa4ff') + el(448, 236, 17, 4, '#ff5a6a') + '<g class="ces-o">' + cristal(352, 208, 0.62, '#3f8cff', '#a8dcff', '#ffffff') + '</g><g class="ces-o" style="animation-delay:-2.500s">' + cristal(448, 208, 0.62, '#e03a50', '#ffb0b0', '#ffffff') + '</g>';
    s += fig(c, 'baston', 250, 350, 114, '#07060f', '#a896e0') + fig(c, 'bajo', 556, 354, 122, '#07060f', '#a896e0');
    return s + motas(c, 14, '#e6dcff', 220, 580, 50, 300) + primerPlano(c, 40, 40);
  }];

  A['v-pasaje'] = ['Túnel serpenteante de piedra negra con runas púrpuras', function (c) {
    var v = '#b05cff', s = cueva(c, { x: 306, y: 150, cx: 410, cy: 184, col: '#37304c', luz: v, capas: 6, entre: function (i, x, y, q) {
      var l = [], j, a; for (j = 0; j < 7; j++) { a = 3.3 + j * 0.45; l.push([x + Math.cos(a) * (52 + 350 * q), y + Math.sin(a) * (62 + 165 * q), 0.45 + q * 1.1]); }
      return i < 5 ? runas(c, l, i % 2 ? '#d49aff' : '#a878ff', 2.2) : '';
    } });
    s += pa('M286 176Q330 186 330 214T440 276T360 360H560Q560 300 480 258T366 200T320 174Z', k(c, '#5b5278'), 'opacity=".6"') + tr('M286 176Q330 186 330 214T440 276T360 360M320 174Q346 180 366 200T480 258T560 360', '#c08aff', 2, 'opacity=".6"');
    s += rejilla(c, 450, 56, 440, 120, 300, 0.9) + fig(c, 'capa', 428, 316, 100, '#07050d', '#b27ae8') + fig(c, 'arquera', 480, 330, 116, '#07050d', '#b27ae8');
    return s + niebla(c, 330, 0.5, '#5a3a90') + motas(c, 14, '#e8c8ff', 220, 600, 80, 310) + primerPlano(c, 40, 40);
  }];

  function camaraCetro(c, roto) {
    var v = roto ? '#ffd890' : '#b88cff', s = re(0, 0, 800, 262, k(c, '#1d1930')), i, x, w, r = '', a;
    for (i = 0; i < 9; i++) {
      x = 400 - Math.cos((i + 0.5) / 9 * 3.1416) * 400; w = 26 + 62 * Math.sin((i + 0.5) / 9 * 3.1416);
      s += re(x - w / 2, 18, w, 236, lin(c, [k(c, '#3d3a66'), k(c, '#8f9ad0'), k(c, '#4a4478')])) + pa('M' + n(x - w / 2) + ' 120L' + n(x + w / 2) + ' 40V74L' + n(x - w / 2) + ' 160Z', '#ffffff', 'opacity=".16"');
      if (i !== 4) s += '<g opacity=".5">' + cetro(x, 160, d2(w / 130)) + '</g>' + halo(c, x, 128, w * 0.5, 50, v, 0.5, 'ces-p');
      if (roto) s += tr('M' + n(x) + ' 130l' + n(w * 0.3) + '-50M' + n(x) + ' 130l-' + n(w * 0.36) + '-30M' + n(x) + ' 130l' + n(w * 0.24) + ' 60M' + n(x) + ' 130l-' + n(w * 0.3) + ' 48', '#f4f0ff', 1.5);
      s += tr('M' + n(x - w / 2) + ' 254V18H' + n(x + w / 2) + 'V254', k(c, '#b8944a'), 4);
    }
    s += re(0, 0, 800, 120, lin(c, ['#05040c/.9', '#05040c/0'])) + pisoRedondo(c, 252, '#3a355c', v) + rejilla(c, 400, 100, 400, 230, 306, 0.9) + halo(c, 400, 150, 270, 210, v, 0.75, 'ces-p');
    for (i = 0; i < 14; i++) { a = i / 14 * 6.283; r += 'M400 122L' + n(400 + Math.cos(a) * 330) + ' ' + n(122 + Math.sin(a) * 240) + 'L' + n(400 + Math.cos(a + 0.09) * 330) + ' ' + n(122 + Math.sin(a + 0.09) * 240) + 'Z'; }
    s += pa(r, rad(c, roto ? '#fff0c8' : '#dcc8ff'), 'opacity="' + (roto ? 0.95 : 0.6) + '" class="ces-p"');
    s += '<g class="ces-o">' + pa('M352 278H448L432 296H368ZM368 296H432L400 326Z', '#bcd4ff', 'opacity=".75"') + pa('M368 296H400V326ZM352 278H384L388 296H368Z', '#ffffff', 'opacity=".45"') + '</g>' + el(400, 332, 60, 7, '#000000', 'opacity=".5"');
    if (roto) {
      s += halo(c, 400, 124, 120, 110, '#ffffff', 0.95, 'ces-g') + '<g transform="rotate(-24 380 220)">' + pa('M377 170H383L382 262L380 270L378 262Z', '#dfe4ee') + '</g><g transform="rotate(20 430 190)">' + pa('M427 150H433V204L430 212L427 200Z', '#c8cede') + '</g>';
      for (i = 0; i < 16; i++) { a = i * 0.93; w = 44 + (i * 37) % 120; s += '<g class="ces-o" style="animation-delay:-' + d1(i * 0.6) + 's"><path transform="rotate(' + (i * 47) % 360 + ' ' + n(400 + Math.cos(a) * w) + ' ' + n(124 + Math.sin(a) * w * 0.72) + ')" d="M' + n(400 + Math.cos(a) * w) + ' ' + n(124 + Math.sin(a) * w * 0.72) + 'l6-13 7 11-5 9z" fill="' + ['#c9a2ff', '#ffe0a0', '#ffffff'][i % 3] + '"/></g>'; }
    } else s += '<g class="ces-o">' + halo(c, 400, 116, 80, 80, '#e0ccff', 0.95, 'ces-g') + cetro(400, 184, 1.12) + '</g>';
    s += grupo(c, 232, 358, 100, v);
    return s + motas(c, 16, roto ? '#fff0c0' : '#ecdcff', 260, 540, 50, 300) + primerPlano(c, 50, 50);
  }
  A['v-cetro'] = ['Cámara de espejos con el Cetro de Vilmoor flotando', function (c) { return camaraCetro(c, false); }];
  A['v-cetro-roto'] = ['El Cetro de Vilmoor estalla en esquirlas de luz entre los espejos', function (c) { return camaraCetro(c, true); }];

  A['v-ritual'] = ['Sala del ritual con altar de obsidiana y runas rojas', function (c) {
    var v = '#ff3a3a', s = re(0, 0, 800, 262, k(c, '#241a26')), i, l = [], P = [[0, 150, 40], [150, 262, 16], [262, 538, 0], [538, 650, 16], [650, 800, 40]], m = '';
    P.forEach(function (p, ix) { s += muro(c, p[0], 0, p[1] - p[0], 262, ['#2c2430', '#3b2f3e', '#46384a', '#352a38', '#282030'][ix], 0, 46, 27); for (var j = 0; j < 3; j++) l.push([(p[0] + p[1]) / 2 - 34 + (ix === 2 ? -48 : 0) + j * (ix === 2 ? 82 : 34), 118 + (j % 2) * 34, ix === 2 ? 1.9 : 1.5]); });
    s += re(0, 0, 800, 262, lin(c, ['#050308/.7', '#050308/0'])) + tr('M150 0V262M262 0V262M538 0V262M650 0V262', '#0b070d', 6) + runas(c, l, v, 2.8, 'ces-g') + halo(c, 400, 210, 380, 200, v, 0.55, 'ces-p');
    s += piso(c, 258, '#332832', 400, 130) + circuloRunas(c, 400, 312, 250, 0.2, '#ff6a4a', 16);
    for (i = 0; i < 5; i++) { var a = -1.571 + i * 2.513; m += (i ? 'L' : 'M') + n(400 + Math.cos(a) * 180) + ' ' + n(312 + Math.sin(a) * 36); }
    s += tr(m + 'Z', '#ff7a5a', 2, 'class="ces-p"') + rejilla(c, 400, 84, 400, 210, 306, 0.95);
    s += altar(c, 400, 316, 210, 84, '#17131c', v) + pa('M352 222Q400 212 452 224L440 232Q398 224 364 232Z', '#7a1520') + pa('M430 232q6 14 2 26q-6-10-2-26zM374 232q5 10 2 18q-5-8-2-18z', '#8a1a24') + tr('M470 224l30-12M478 214l6 12', '#d0d4e0', 4);
    // los recuerdos de la familia
    s += '<g opacity=".55" class="ces-p">' + fig(c, 'capa', 366, 216, 76, '#ffb0a0') + fig(c, 'orador', 412, 216, 74, '#ffb0a0') + fig(c, 'capa', 444, 216, 46, '#ffb0a0') + '</g>';
    [[214, 302], [586, 302], [160, 330], [640, 330], [300, 336], [500, 336]].forEach(function (p) { s += vela(c, p[0], p[1], 20); });
    s += fig(c, 'baston', 246, 364, 124, '#0a060a', '#d8584a') + fig(c, 'guerrero', 566, 368, 128, '#0a060a', '#d8584a');
    return s + motas(c, 16, '#ff9a7a', 220, 580, 80, 310) + niebla(c, 340, 0.4, '#7a2030') + primerPlano(c, 60, 60);
  }];

  A['v-guardian'] = ['El archimago Vilmoor, espectral, flota ante el grupo', function (c) {
    var v = '#8fb0ff', s = rotonda(c, '#322e4c', 0.05), i, r = '', a;
    s += pisoRedondo(c, 252, '#38335a', '#7a8cff') + rejilla(c, 250, 80, 320, 170, 304, 0.85) + halo(c, 400, 140, 340, 230, '#6a7cff', 0.75, 'ces-p');
    for (i = 0; i < 9; i++) { a = i * 0.7; r += 'M' + n(400 + Math.cos(a) * 60) + ' ' + n(150 + Math.sin(a) * 50) + 'l' + n(Math.cos(a) * 34 + 9) + ' ' + n(Math.sin(a) * 26 - 7) + 'l' + n(Math.cos(a) * 26 - 12) + ' ' + n(Math.sin(a) * 26 + 9) + 'l' + n(Math.cos(a) * 44) + ' ' + n(Math.sin(a) * 30); }
    s += '<g class="ces-r">' + circuloRunas(c, 400, 134, 128, 1, '#b8a0ff', 14) + '</g>' + tr(r, '#e6f0ff', 2, 'class="ces-g"');
    s += '<g class="ces-o"><g opacity=".88">' + fig(c, 'mago', 400, 262, 212, lin(c, ['#f2f6ff', '#8fa4ff/.85', '#5a4cc8/.12']), '#ffffff') + '</g>' + pa('M389 72l8 3v4l-8-2zM411 72l-8 3v4l8-2z', '#1a1450') + halo(c, 400, 74, 44, 32, '#ffffff', 0.7, 'ces-g') + cetro(494, 150, 0.95) + halo(c, 494, 92, 60, 60, '#c9a2ff', 0.95, 'ces-g') + '</g>';
    s += tr('M306 128Q286 170 316 206T300 262M500 206Q520 236 496 268', v, 3, 'opacity=".6" class="ces-p"');
    s += grupo(c, 400, 372, 116, '#93a4f0');
    return s + motas(c, 18, '#e0e8ff', 220, 580, 40, 310) + niebla(c, 330, 0.5, '#3a3a90') + primerPlano(c, 60, 60);
  }];

  A['v-salida'] = ['Pasillo de la torre con la puerta abierta hacia el exterior', function (c) {
    var s = pasillo(c, { col: '#403c52', vy: 158, z: 2.7, arcos: [2.2, 1.55, 1.08], bruma: 0.4, fondo: finAfuera(c), antorchas: [] });
    s += '<g opacity="' + c.L.hz + '">' + pa('M306 230H494L660 360H140Z', lin(c, [c.L.haz + '/.9', c.L.haz + '/0'])) + '</g>' + runas(c, [[196, 118, 1.6], [196, 168, 1.6], [604, 118, 1.6], [604, 168, 1.6], [110, 90, 2], [690, 90, 2]], '#6a7aa8', 2.2);
    s += pa('M250 330l30-20 34 8 6 16-36 8zM566 326l24-16 28 10-4 14z', k(c, '#57536c')) + grupo(c, 400, 330, 112, mez(c.L.haz, '#40404c', 0.25), '#090a11');
    s += pa('M340 330L250 360H330L372 332ZM430 332L460 360H560L476 330Z', '#000000', 'opacity=".3"');
    return s + motas(c, 14, c.L.haz, 280, 520, 80, 300) + niebla(c, 336, 0.3) + primerPlano(c, 60, 60);
  }];

  A['v-final'] = ['El grupo contempla la torre de Vilmoor a lo lejos, en calma', function (c) {
    var s = cielo(c, 0, 0, 800, 270, { ax: 0.34, ay: 0.28, ayb: 0.7, r: 28, est: 80 }) + nubes(c, 146, 6, 0.55, 1.1);
    s += pa('M0 220L90 164L170 206L270 150L380 214L480 172L590 216L700 150L800 200V280H0Z', k(c, '#5f7090', 0.62)) + niebla(c, 222, 0.7);
    s += halo(c, 590, 150, 130, 150, '#b88cff', 0.55, 'ces-p') + pa('M584 26H596L604 118H576Z', lin(c, ['#d8b8ff/0', '#e8d4ff/.9']), 'class="ces-p"') + torre(c, 590, 260, 0.62, 0.22);
    s += pa('M0 282Q240 226 480 256T800 236V360H0Z', lin(c, [k(c, '#5a7a58', 0.35), k(c, '#33492f')])) + pinos(c, 262, 16, 40, k(c, '#2f4a3c', 0.32), 0, 300) + pinos(c, 256, 8, 34, k(c, '#2f4a3c', 0.32), 660, 810);
    s += tr('M590 258Q540 276 580 292T470 330T440 372', k(c, '#b8a47c', 0.1), 13, 'opacity=".7"') + pa('M0 322Q200 288 420 324T800 316V360H0Z', k(c, '#24361f'));
    s += halo(c, 236, 306, 130, 60, '#ff9a3c', 0.3 + c.L.fuego * 0.5, 'ces-g') + tr('M212 328l48-12M214 316l46 12', '#2a1a10', 6) + antorcha(c, 237, 322, 1.4, ['#ff7a22', '#ffb040', '#fff0b0'], 70, true);
    s += fig(c, 'sentado', 172, 330, 76, '#0a0c12', '#c8803c') + '<g transform="matrix(-1 0 0 1 608 0)">' + fig(c, 'sentado', 304, 332, 72, '#0a0c12', '#c8803c') + '</g>' + fig(c, 'baston', 384, 336, 104, '#0a0c12', mez(c.L.haz, '#3a3a40', 0.25)) + fig(c, 'guerrero', 440, 340, 108, '#0a0c12', mez(c.L.haz, '#3a3a40', 0.25));
    s += pinos(c, 334, 3, 130, k(c, '#14211a'), 690, 790) + pasto(c, 362, k(c, '#111c10'), 90);
    return s + motas(c, 12, c.mom === 'noche' ? '#d8ff8a' : c.L.haz, 120, 700, 200, 330);
  }];

  /* ---------- Qué ambiente le toca a cada escena ---------- */
  var POR_ID = {
    'escape-prision-moorgon': {
      search_cell: 'm-esfera', study_orb: 'm-esfera', leave_orb: 'm-esfera', break_orb: 'm-esfera',
      explore_immediately: 'm-emboscada', prepare_combat: 'm-emboscada', combat_guards: 'm-emboscada', negotiate_guards: 'm-emboscada',
      offer_item: 'm-emboscada', persuade_guards: 'm-emboscada', follow_secret_route: 'm-sala-secreta', ending_truth: 'm-sello'
    },
    'cetro-vilmoor': {
      'escenario-01': 'v-entrada', 'escenario-02': 'v-patio', 'escenario-03': 'v-puerta', 'escenario-04': 'v-galeria', 'escenario-05': 'v-eco',
      'escenario-06': 'v-cruce', 'escenario-07': 'v-biblioteca', 'escenario-08': 'v-archivo', 'escenario-09': 'v-archivo', 'escenario-10': 'v-archivo',
      'escenario-11': 'v-cuarteles', 'escenario-12': 'v-almacen', 'escenario-13': 'v-foso', 'escenario-14': 'v-santuario', 'escenario-15': 'v-pasaje',
      'escenario-16': 'v-cetro', 'escenario-17': 'v-ritual', 'escenario-18': 'v-guardian', 'escenario-19': 'v-salida', 'escenario-20': 'v-final',
      'final-conservar': 'v-cetro', 'final-destruir': 'v-cetro-roto', 'final-entregar': 'v-biblioteca', 'final-usar': 'v-santuario', 'final-reflexion': 'v-final'
    }
  };
  // Por título: cubre las escenas de Moorgön y cualquiera que se agregue después.
  var POR_TITULO = {
    m: [[/417/, 'm-celda417'], [/celda|calabozo/, 'm-celda'], [/salida/, 'm-salida'], [/oscuro/, 'm-pasillo-oscuro'], [/emboscada|combate|guardias/, 'm-emboscada'], [/pasaje/, 'm-pasaje'],
      [/ruta de escape/, 'm-salida'], [/mantenimiento/, 'm-mantenimiento'], [/pasillo/, 'm-pasillo'], [/biblioteca/, 'm-biblioteca'], [/secret/, 'm-sala-secreta'],
      [/prohibida/, 'm-ala-prohibida'], [/restringida|patio|torre/, 'm-patio'], [/comedor|cocina/, 'm-comedor'], [/escondite/, 'm-escondite'], [/tunel/, 'm-tuneles'],
      [/catacumba|cripta/, 'm-catacumbas'], [/puertas/, 'm-puertas'], [/exterior|libertad|final/, 'm-exterior']],
    v: [[/entrada/, 'v-entrada'], [/patio/, 'v-patio'], [/puerta/, 'v-puerta'], [/galer|estatua/, 'v-galeria'], [/eco/, 'v-eco'], [/cruce/, 'v-cruce'], [/biblioteca/, 'v-biblioteca'],
      [/archivo|llave|vigilante/, 'v-archivo'], [/cuartel/, 'v-cuarteles'], [/almacen/, 'v-almacen'], [/foso|abismo/, 'v-foso'], [/santuario/, 'v-santuario'], [/pasaje|tunel/, 'v-pasaje'],
      [/destruir/, 'v-cetro-roto'], [/cetro/, 'v-cetro'], [/ritual/, 'v-ritual'], [/guardian/, 'v-guardian'], [/salida/, 'v-salida'], [/final/, 'v-final']]
  };
  function claveDe(historiaId, escenaId, titulo) {
    var h = String(historiaId || ''), fijo = POR_ID[h] && Object.prototype.hasOwnProperty.call(POR_ID[h], escenaId) && POR_ID[h][escenaId];
    if (fijo) return fijo;
    var vil = /vilmoor/i.test(h), t = String(titulo || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), r = POR_TITULO[vil ? 'v' : 'm'];
    for (var i = 0; i < r.length; i++) if (r[i][0].test(t)) return r[i][1];
    return vil ? 'v-cruce' : 'm-pasillo';
  }

  /* ---------- Capas comunes: peligro, esfera y viñeta ---------- */
  function peligro(c) {
    var s = '';
    if (c.vil) s += '<g opacity=".5" class="ces-p">' + fig(c, 'mago', 128, 300, 210, '#0a0208') + fig(c, 'mago', 676, 300, 220, '#0a0208') + '</g>' + pa('M119 112l7 3v3l-7-2zM137 112l-7 3v3l7-2zM667 103l7 3v3l-7-2zM685 103l-7 3v3l7-2z', '#ff4a3a', 'class="ces-g"');
    else s += '<g opacity=".5" class="ces-p">' + fig(c, 'guardia', 120, 312, 236, '#0a0204') + fig(c, 'guardia', 700, 312, 250, '#0a0204') + '</g>';
    var q = '#b3140c';
    return s + '<g class="ces-p">' + re(0, 0, 150, 360, lin(c, [q + '/.6', q + '/0'], false)) + re(650, 0, 150, 360, lin(c, [q + '/0', q + '/.6'], false)) + re(0, 300, 800, 60, lin(c, [q + '/0', q + '/.45'])) + '</g>';
  }
  function bolso(c) { // la esfera va en un morral, en primer plano: el brillo se escapa por la solapa
    return halo(c, 640, 316, 96, 74, '#7a6bff', 0.75, 'ces-p') + halo(c, 640, 304, 40, 34, '#8fe8ff', 0.85, 'ces-g') + tr('M611 314Q616 258 640 258Q664 258 669 314', '#1c1210', 5) +
      ci(640, 306, 15, lin(c, ['#f0fdff', '#8a8cff', '#4a249a'])) + tr('M630 306q6-6 11-1t10-3', '#ffffff', 1.6, 'opacity=".8"') +
      pa('M608 312Q622 304 640 314Q658 304 672 312L678 344Q640 356 602 344Z', '#2a1a14') + pa('M608 312Q622 304 640 314Q658 304 672 312L668 326Q640 334 612 326Z', '#3e281c') + tr('M608 312Q622 304 640 314Q658 304 672 312', '#b8b0ff', 2, 'class="ces-g"') + re(635, 324, 10, 9, '#a88a4a') + motas(c, 4, '#c8f4ff', 622, 660, 270, 300);
  }
  function svg(clave, opciones) {
    if (!Object.prototype.hasOwnProperty.call(A, clave)) clave = String(clave || '').charAt(0) === 'v' ? 'v-cruce' : 'm-pasillo';
    var c = crear(clave, opciones), s = A[clave][1](c), vi;
    if (c.al) s += peligro(c);
    if (c.esf) s += bolso(c);
    vi = c.u + 'v';
    c.defs += '<radialGradient id="' + vi + '" cx=".5" cy=".46" r=".72"><stop offset=".55" stop-color="#02030a" stop-opacity="0"/><stop offset="1" stop-color="#02030a" stop-opacity="' + (c.mom === 'dia' ? 0.5 : 0.72) + '"/></radialGradient>';
    s += re(0, 0, 800, 360, c.L.tinte, 'opacity="' + { noche: 0.1, amanecer: 0.1, dia: 0.07, tarde: 0.13 }[c.mom] + '"') + re(0, 0, 800, 360, 'url(#' + vi + ')');
    var momento = { noche: 'de noche', amanecer: 'al amanecer', dia: 'de día', tarde: 'al atardecer' }[c.mom];
    return '<svg xmlns="http://www.w3.org/2000/svg" class="ces" viewBox="0 0 800 360" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' + A[clave][0] + ', ' + momento + '">' + ESTILO + '<defs>' + c.defs + '</defs>' + s + '</svg>';
  }

  var api = { claveDe: claveDe, svg: svg, claves: Object.keys(A) };
  if (raiz) raiz.CriptaEscenas = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : null);
