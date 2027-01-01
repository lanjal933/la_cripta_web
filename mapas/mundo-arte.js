// Dibujo de los mapas de mundo sobre el terreno: ilustraciones del pergamino, lugares, nombres,
// título, rosa de los vientos y marco. Todo en unidades de casilla. Lo carga mundo.js.
'use strict';

const Arte = (() => {
  const TINTA = '#35230f', HUESO = '#f0e2bf', LETRA = "'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif";
  const azar = (a, b) => { let n = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const TAU = Math.PI * 2;

  // ───────── Trazos básicos ─────────
  let g, pluma = TINTA;
  const camino = (pts, cerrar) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (cerrar) g.closePath(); };
  const forma = (color, pts, borde = true) => { camino(pts, true); g.fillStyle = color; g.fill(); if (borde) { g.strokeStyle = pluma; g.stroke(); } };
  const linea = (pts, ancho, color) => { const w = g.lineWidth; if (ancho) g.lineWidth = ancho; g.strokeStyle = color || pluma; camino(pts); g.stroke(); g.lineWidth = w; };
  const curva = (x0, y0, cx, cy, x1, y1, color) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.strokeStyle = color || pluma; g.stroke(); };
  const ovalo = (x, y, a, b, color, borde = true, de = 0, hasta = TAU) => { g.beginPath(); g.ellipse(x, y, a, b, 0, de, hasta); if (color) { g.fillStyle = color; g.fill(); } if (borde) { g.strokeStyle = pluma; g.stroke(); } };

  // ───────── Ilustraciones del estilo pergamino ─────────
  // forma: tipo de árbol · hojas: colores · ralo: árboles sueltos · monte: [luz, sombra, cumbre] · suelo: detalles sin bosque
  const M0 = ['#e2cb9c', '#a07f56', null], M1 = ['#e2cb9c', '#96795a', '#f8f2e2'];
  const T = [null,
    { forma: 'copa', hojas: ['#8fa058', '#a3ac62', '#7d9450'], ralo: .05, monte: M1, suelo: 'pasto' },
    { forma: 'palma', hojas: ['#96a05a'], ralo: .02, monte: ['#ecc98c', '#b88550', null], suelo: 'duna' },
    { forma: 'pino', hojas: ['#7f9a8a', '#93aa98'], ralo: .05, monte: ['#eee8da', '#9aa0a4', '#ffffff'], suelo: 'nieve' },
    { forma: 'copa', hojas: ['#7c8a52', '#8b9158'], ralo: .1, monte: M0, suelo: 'junco' },
    { forma: 'copa', hojas: ['#a9a45c', '#b5a862'], ralo: .03, monte: M0, suelo: 'pasto' },
    { forma: 'seco', hojas: ['#5d4636'], ralo: .1, monte: ['#a68c74', '#5c463a', null], suelo: 'grieta' },
    { forma: 'selva', hojas: ['#5f9350', '#79a552', '#4b8449'], ralo: .3, monte: ['#c4c08a', '#6f7c50', null], suelo: 'pasto' },
    { forma: 'acacia', hojas: ['#9a9a48', '#8a9040'], ralo: .16, monte: ['#e8c888', '#b08050', null], suelo: 'pasto' },
    { forma: 'seco', hojas: ['#4a362c'], ralo: .04, monte: ['#9a7a6a', '#4a3630', 'lava'], suelo: 'lava' },
    { forma: 'pino', hojas: ['#a9c4c8'], ralo: 0, monte: ['#eef4f4', '#8fb0c0', '#ffffff'], suelo: 'hielo' },
    { forma: 'palma', hojas: ['#96924e'], ralo: .02, monte: 'mesa', suelo: 'canon' },
    { forma: 'copa', hojas: ['#6fae9c', '#9a94c4', '#c490b8'], ralo: .12, monte: ['#d0d0c0', '#7c8498', '#f2f0f4'], suelo: 'magia' },
    { forma: 'seco', hojas: ['#4c3c56'], ralo: .22, monte: ['#a294a8', '#4e4058', null], suelo: 'sombra' },
    { forma: 'hongo', hojas: ['#c4584c', '#d09a58', '#9070b0'], ralo: .2, monte: ['#cfb8b8', '#85687c', null], suelo: 'magia' },
    { forma: 'seco', hojas: ['#8c7a5c'], ralo: 0, monte: ['#f0e6d2', '#b8a68e', null], suelo: 'sal' },
    { forma: 'copa', hojas: ['#cc7434', '#dd9c40', '#b04e34'], ralo: .14, monte: M1, suelo: 'pasto' },
    { forma: 'pino', hojas: ['#56805c', '#6c9068', '#48705a'], ralo: .12, monte: ['#dcd2b4', '#84806c', '#fbf7ec'], suelo: 'pasto' },
    { forma: 'copa', hojas: ['#87944e', '#a07c86'], ralo: .03, monte: M0, suelo: 'brezo' },
    { forma: 'copa', hojas: ['#8ca050', '#789448'], ralo: .05, monte: M0, suelo: 'campo' },
    { forma: 'palma', hojas: ['#79a458', '#8cae5a'], ralo: .16, monte: M0, suelo: 'playa' },
    { forma: 'cristal', hojas: ['#a89cd8', '#8cc4d8', '#c8a0d8'], ralo: .16, monte: ['#d2cce6', '#7c74a8', '#f4f0ff'], suelo: 'cristal' },
    { forma: 'copa', hojas: ['#e89ab4', '#f2b8cc', '#dc82a2'], ralo: .14, monte: M1, suelo: 'pasto' },
    { forma: 'copa', hojas: ['#8fa058', '#a08cc0'], ralo: .04, monte: M0, suelo: 'lavanda' },
    { forma: 'seco', hojas: ['#6a5c54'], ralo: .08, monte: ['#bcb0a4', '#6a5f5a', null], suelo: 'grieta' },
    { forma: 'bambu', hojas: ['#8cae4e', '#a4c05c', '#749a46'], ralo: .26, monte: M0, suelo: 'pasto' },
    { forma: 'selva', hojas: ['#62906a', '#78a070', '#4e8060'], ralo: .3, monte: M0, suelo: 'junco' },
    { forma: 'copa', hojas: ['#94ac58', '#a8b866'], ralo: .05, monte: M1, suelo: 'flores' },
    { forma: 'seco', hojas: ['#6a3a66'], ralo: .2, monte: ['#a888a4', '#54405c', null], suelo: 'corrupto' },
    { forma: 'pino', hojas: ['#8c946a'], ralo: .02, monte: ['#dcd2b4', '#8c8674', '#fbf7ec'], suelo: 'tundra' }];

  function montana(x, y, s, est, a) {
    if (est === 'mesa') {
      const w = 2.3 * s, h = 2.5 * s, t = w * .62;
      forma('#e3a070', [[x - w, y], [x - t, y - h], [x + t * .9, y - h], [x + w, y]]);
      forma('#a85a3a', [[x + t * .25, y], [x + t * .35, y - h], [x + t * .9, y - h], [x + w, y]], false);
      for (const k of [.25, .5, .76]) linea([[x - w + (w - t) * k, y - h * k], [x - w * .2, y - h * k + .12], [x + w - (w - t) * k, y - h * k]], .13, 'rgba(90,40,20,.7)');
      linea([[x - w, y], [x - t, y - h], [x + t * .9, y - h], [x + w, y]]); return;
    }
    const [luz, som, cima] = est, w = 2.55 * s, h = (3.5 + a * 1.3) * s, px = x + (a - .5) * w * .5, J = (k) => (azar(x * 31 + k, y * 17) - .5) * .5 * s;
    const izq = [[x - w, y + .1], [x - w * .62 + J(1), y - h * .34], [px - w * .24, y - h * .66 + J(2)], [px, y - h]], der = [[px + w * .2, y - h * .7 + J(3)], [x + w * .58 + J(4), y - h * .32], [x + w, y + .1]];
    const quiebre = [[px + w * .12, y - h * .62], [px - w * .05, y - h * .38], [px + w * .2, y - h * .18], [px + w * .06, y + .15]];
    forma(luz, [...izq, ...der], false); forma(som, [[px, y - h], ...der, ...[...quiebre].reverse()], false);
    if (cima === 'lava') { forma('#d8542c', [[px - w * .13, y - h * .86], [px, y - h * .98], [px + w * .12, y - h * .86], [px + w * .04, y - h * .62], [px + w * .1, y - h * .4], [px - w * .04, y - h * .6]], false); g.save(); g.globalAlpha = .45; for (let k = 0; k < 3; k++) ovalo(px + .25 * k * s, y - h - (.5 + k * .7) * s, (.35 + k * .2) * s, (.3 + k * .14) * s, '#7c6a5c', false); g.restore(); }
    else if (cima) forma(cima, [[px, y - h], [px - w * .24, y - h * .66 + J(2)], [px - w * .12, y - h * .7], [px - w * .03, y - h * .56], [px + w * .09, y - h * .7], [px + w * .2, y - h * .6], der[0]], false);
    for (let k = 0; k < 4; k++) { const u = .2 + k * .2, X = px + (x + w - px) * u, Y = y - h + h * u; linea([[X - w * .04, Y + h * .07], [X - w * .13, Y + h * (.24 - u * .08)]], .11); }
    for (let k = 0; k < 2; k++) { const u = .5 + k * .24, X = px + (x - w - px) * u, Y = y - h + h * u; linea([[X + w * .16, Y + h * .05], [X + w * .1, Y + h * .17]], .1); }
    linea([...izq, ...der]); linea(quiebre.slice(0, 3), .12);
  }
  function colina(x, y, s, est) {
    const [luz, som] = est === 'mesa' ? ['#e3a070', '#a85a3a'] : est;
    g.beginPath(); g.moveTo(x - 1.7 * s, y + .4); g.quadraticCurveTo(x - .5 * s, y - 2.3 * s, x + 1.7 * s, y + .4); g.fillStyle = luz; g.fill();
    g.save(); g.globalAlpha = .55; g.beginPath(); g.moveTo(x + .1 * s, y - .88 * s); g.quadraticCurveTo(x + .9 * s, y - .6 * s, x + 1.7 * s, y + .4); g.lineTo(x + .5 * s, y + .4); g.fillStyle = som; g.fill(); g.restore();
    curva(x - 1.7 * s, y + .4, x - .5 * s, y - 2.3 * s, x + 1.7 * s, y + .4);
    const w = g.lineWidth; g.lineWidth = .1; curva(x + .7 * s, y - .3 * s, x + .8 * s, y, x + .7 * s, y + .3); curva(x + 1.05 * s, y - .05 * s, x + 1.1 * s, y + .1, x + 1 * s, y + .35); g.lineWidth = w;
  }
  function arbol(x, y, s, tipo, color, a) {
    const tronco = (h, w = .16) => linea([[x, y + .5 * s], [x + (a - .5) * .15, y + (.5 - h) * s]], w);
    if (tipo === 'pino') {
      tronco(.5); for (const [b, w, h] of [[.25, .72, .95], [-.35, .56, .85], [-.9, .38, .75]]) forma(color, [[x - w * s, y + b * s], [x, y + (b - h) * s], [x + w * s, y + b * s]]);
      g.save(); g.globalAlpha = .28; forma(pluma, [[x + .05, y - 1.5 * s], [x + .7 * s, y + .25 * s], [x + .12 * s, y + .25 * s]], false); g.restore();
    } else if (tipo === 'palma') {
      g.beginPath(); g.moveTo(x, y + .6 * s); g.quadraticCurveTo(x + .3 * s, y - .2 * s, x + .1 * s, y - .9 * s); g.strokeStyle = pluma; g.lineWidth = .2; g.stroke(); g.lineWidth = .24;
      for (const [u, v] of [[-.95, -.55], [-.8, -1.25], [.1, -1.75], [.95, -1.2], [1.1, -.5]]) curva(x + .1 * s, y - .9 * s, x + u * .6 * s, y + (v - .35) * s, x + u * s, y + v * s, color);
      g.lineWidth = .15;
    } else if (tipo === 'hongo') {
      forma('#f0e2c8', [[x - .17 * s, y + .6 * s], [x - .12 * s, y - .3 * s], [x + .12 * s, y - .3 * s], [x + .2 * s, y + .6 * s]]);
      g.beginPath(); g.ellipse(x, y - .25 * s, .85 * s, .95 * s, 0, Math.PI, 0); g.quadraticCurveTo(x, y + .02 * s, x - .85 * s, y - .25 * s); g.fillStyle = color; g.fill(); g.strokeStyle = pluma; g.stroke();
      for (const [u, v] of [[-.4, -.55], [.1, -.85], [.42, -.45]]) ovalo(x + u * s, y + v * s, .13 * s, .1 * s, '#fbeede', false);
    } else if (tipo === 'seco') {
      g.lineWidth = .17; linea([[x, y + .6 * s], [x + .05, y - .9 * s]], 0, color); g.lineWidth = .12; linea([[x, y - .1 * s], [x - .6 * s, y - .8 * s]], 0, color); linea([[x, y - .35 * s], [x + .55 * s, y - 1 * s]], 0, color); linea([[x - .35 * s, y - .5 * s], [x - .35 * s, y - .95 * s]], 0, color); g.lineWidth = .15;
    } else if (tipo === 'bambu') {
      for (const [u, h] of [[-.5, 1.5], [-.1, 2], [.35, 1.7], [.65, 1.2]]) { linea([[x + u * s, y + .5 * s], [x + (u + .06) * s, y + (.5 - h) * s]], .22); linea([[x + u * s, y + .5 * s], [x + (u + .06) * s, y + (.5 - h) * s]], .12, color); for (const d of [-1, 1]) forma(color, [[x + u * s, y + (.5 - h * .8) * s], [x + (u + d * .38) * s, y + (.4 - h * .95) * s], [x + (u + d * .1) * s, y + (.5 - h * .95) * s]], false); }
    } else if (tipo === 'acacia') {
      linea([[x, y + .6 * s], [x, y], [x - .45 * s, y - .55 * s]], .15); linea([[x, y], [x + .45 * s, y - .6 * s]], .15);
      ovalo(x, y - .75 * s, 1.1 * s, .36 * s, color);
    } else if (tipo === 'cristal') {
      for (const [u, h, w] of [[-.5, 1, .28], [.5, 1.2, .28], [0, 1.9, .36]]) { forma(color, [[x + (u - w) * s, y + .5 * s], [x + (u - w) * s, y + (.5 - h * .72) * s], [x + u * s, y + (.5 - h) * s], [x + (u + w) * s, y + (.5 - h * .72) * s], [x + (u + w) * s, y + .5 * s]]); linea([[x + u * s, y + (.5 - h) * s], [x + (u + .05) * s, y + .5 * s]], .09); }
    } else {
      const R = tipo === 'selva' ? 1.12 : 1; tronco(.5);
      g.beginPath(); g.moveTo(x - .72 * s * R, y + .1 * s); g.bezierCurveTo(x - 1.15 * s * R, y - .55 * s, x - .6 * s * R, y - 1.1 * s, x - .3 * s, y - 1 * s * R); g.bezierCurveTo(x - .1 * s, y - 1.5 * s * R, x + .6 * s * R, y - 1.3 * s, x + .5 * s * R, y - .85 * s); g.bezierCurveTo(x + 1.1 * s * R, y - .7 * s, x + .95 * s * R, y + .1 * s, x + .55 * s * R, y + .12 * s); g.quadraticCurveTo(x, y + .35 * s, x - .72 * s * R, y + .1 * s);
      g.fillStyle = color; g.fill(); g.strokeStyle = pluma; g.stroke();
      g.save(); g.globalAlpha = .22; ovalo(x + .38 * s, y - .25 * s, .42 * s, .4 * s, pluma, false); g.restore();
      const w = g.lineWidth; g.lineWidth = .1; curva(x - .35 * s, y - .35 * s, x - .15 * s, y - .15 * s, x + .1 * s, y - .35 * s); g.lineWidth = w;
    }
  }
  const SUELOS = {
    pasto(x, y, a) { if (a > .22) return; g.lineWidth = .11; for (const d of [-.45, 0, .45]) curva(x + d, y, x + d * 1.2, y - .4, x + d * 1.7, y - .75, 'rgba(70,64,24,.75)'); },
    duna(x, y, a) { if (a < .3) { g.lineWidth = .14; curva(x - 1.5, y + .2, x - .2, y - 1.2, x + .5, y - .1, '#a87c44'); curva(x - .2, y - .5, x + .9, y - .3, x + 1.6, y + .25, '#a87c44'); } else if (a > .965) { g.lineWidth = .42; linea([[x, y + .7], [x, y - 1.1]], 0, '#6f8a4a'); g.lineWidth = .3; linea([[x - .7, y - .6], [x - .7, y], [x, y]], 0, '#6f8a4a'); linea([[x + .65, y - .8], [x + .65, y - .25], [x, y - .25]], 0, '#6f8a4a'); } },
    nieve(x, y, a) { if (a < .2) { g.lineWidth = .11; curva(x - .9, y, x - .2, y - .5, x + .8, y, 'rgba(90,110,130,.7)'); } },
    hielo(x, y, a) { if (a < .28) forma('#f4fafa', [[x - .7, y + .5], [x - .35, y - .9 - a * 2], [x + .1, y - .3], [x + .4, y - .8], [x + .8, y + .5]]); else if (a > .7) linea([[x - 1.1, y - .2], [x - .3, y + .2], [x + .3, y - .2], [x + 1, y + .3]], .11, '#6c98ac'); },
    junco(x, y, a) { if (a > .5) return; g.lineWidth = .11; linea([[x - .9, y], [x + .9, y]], 0, '#4c6a62'); linea([[x - .5, y + .28], [x + .6, y + .28]], 0, '#4c6a62'); for (const d of [-.45, 0, .4]) { linea([[x + d, y], [x + d * 1.3, y - 1]], 0, '#4a4a22'); ovalo(x + d * 1.3, y - 1, .09, .22, '#6a4426', false); } },
    grieta(x, y, a) { if (a < .4) linea([[x - 1, y - .3], [x - .3, y + .1], [x, y - .3], [x + .6, y + .2], [x + 1.1, y]], .13, '#4a3226'); },
    lava(x, y, a) { if (a < .5) { const p = [[x - 1.2, y - .3], [x - .3, y + .2], [x + .1, y - .3], [x + .7, y + .3], [x + 1.3, y]]; linea(p, .42, '#40261c'); linea(p, .22, '#e0602c'); } else if (a > .9) { ovalo(x, y, 1, .5, '#40261c', false); ovalo(x, y, .75, .32, '#e87838', false); } },
    canon(x, y, a) { if (a < .22) montana(x, y + .4, .36 + a, 'mesa', a); else if (a < .5) linea([[x - 1.2, y], [x - .4, y - .12], [x + .3, y + .1], [x + 1.2, y]], .13, '#9a4a2c'); },
    magia(x, y, a) { if (a > .22) return; g.fillStyle = a < .11 ? '#3c9c90' : '#8a5cae'; g.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? .13 : .5, t = k * TAU / 8; g.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); } g.fill(); },
    sombra(x, y, a) { if (a < .35) { g.lineWidth = .12; curva(x - 1, y, x - .4, y - .9, x, y - .1, '#5c4a6c'); curva(x, y - .1, x + .5, y + .6, x + 1, y - .2, '#5c4a6c'); } else if (a > .95) { linea([[x, y + .6], [x, y - .7]], .2, '#4c3c56'); linea([[x - .45, y - .25], [x + .45, y - .25]], .2, '#4c3c56'); } },
    sal(x, y, a) { if (a < .55) { const p = []; for (let k = 0; k < 7; k++) p.push([x + Math.cos(k * TAU / 6 + a) * .95, y + Math.sin(k * TAU / 6 + a) * .6]); linea(p, .09, '#a08a78'); } },
    brezo(x, y, a) { if (a > .5) return; for (const [u, v] of [[-.5, 0], [0, -.35], [.5, .05], [.1, .3]]) ovalo(x + u, y + v, .17, .15, a > .25 ? '#a85c90' : '#7f8a48', false); },
    campo(x, y, a) { if (a > .55) return; g.save(); g.translate(x, y); g.rotate(a < .28 ? -.25 : .2); g.fillStyle = a < .18 ? '#d9b854' : a < .36 ? '#a8ae58' : '#c89a5c'; g.fillRect(-1.1, -.7, 2.2, 1.4); g.strokeStyle = pluma; g.lineWidth = .1; g.strokeRect(-1.1, -.7, 2.2, 1.4); g.lineWidth = .08; for (let k = -.8; k < 1; k += .4) linea([[k, -.7], [k, .7]]); g.restore(); },
    lavanda(x, y, a) { if (a > .6) return; for (const d of [-.6, 0, .6]) { linea([[x + d, y + .3], [x + d, y - .2]], .1, '#6c7a44'); ovalo(x + d, y - .45, .15, .34, '#8c70c0', false); } },
    flores(x, y, a) { if (a > .6) return; for (const [u, v, c] of [[-.55, 0, '#d8584a'], [.05, -.4, '#e8b83c'], [.55, .1, '#f6efe0'], [0, .35, '#a070c8']]) { linea([[x + u, y + v], [x + u, y + v + .4]], .08, '#6c7a34'); ovalo(x + u, y + v, .17, .15, c, false); } },
    corrupto(x, y, a) { if (a < .3) { ovalo(x, y, 1, .48, '#4c2c50', false); ovalo(x, y, .78, .32, '#9cc04c', false); ovalo(x + .2, y - .08, .14, .09, '#e0f0a0', false); } else if (a < .55) linea([[x - 1, y - .3], [x - .3, y + .1], [x, y - .3], [x + .6, y + .2], [x + 1.1, y]], .14, '#5a2c5c'); },
    tundra(x, y, a) { if (a < .25) ovalo(x, y, 1, .35, '#f6f8f8', false); else if (a < .5) SUELOS.pasto(x, y, 0); },
    playa(x, y, a) { if (a < .3) for (const d of [-.6, 0, .55]) ovalo(x + d, y + d * .3, .09, .07, '#b08c54', false); },
    cristal(x, y, a) { if (a < .25) arbol(x, y, .55, 'cristal', '#a8b8e0', a); }
  };

  /** Montañas, colinas, árboles y detalles del pergamino. Se dibuja una vez por terreno, no en cada cuadro. */
  function ilustrar(ctx, p) {
    if (!Tono.tiene(p.estilo)) return dibujarTierra(ctx, p);
    // los demás estilos de papel son las mismas ilustraciones, viradas a su paleta en un lienzo aparte
    const c = document.createElement('canvas'), d = c.getContext('2d'); c.width = ctx.canvas.width; c.height = ctx.canvas.height;
    d.setTransform(ctx.getTransform()); dibujarTierra(d, p); Tono.virar(c, p.estilo);
    ctx.save(); ctx.resetTransform(); ctx.drawImage(c, 0, 0); ctx.restore();
  }
  function dibujarTierra(ctx, p) {
    g = ctx; pluma = TINTA; g.lineJoin = g.lineCap = 'round';
    const C = p.cols, F = p.filas, lleno = new Uint8Array(C * F);
    const tapar = (x, y, r, v) => { for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(F - 1, y + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(C - 1, x + r); i++) if (Math.hypot(i + .5 - x, j + .5 - y) <= r && lleno[j * C + i] < v) lleno[j * C + i] = v; };
    for (const l of p.lugares) if (!l.oculto) { tapar(l.x, l.y, 3.4, 2); tapar(l.x - 2.5, l.y + 4, 1.8, 2); tapar(l.x + 2.5, l.y + 4, 1.8, 2); tapar(l.x, l.y + 4, 1.8, 2); }
    for (const t of p.textos) { const tam = t.tam || 5.2, w = t.nombre.length * tam * .46, c = (t.curva || 0) * w * .5; for (let u = -1; u <= 1; u += .08) tapar(t.x + u * w, t.y + c * (u * u - .5), tam * .62, 2); }
    for (const [lista, r] of [[p.rios, 1.5], [p.caminos, 1.2]]) for (const c of lista) for (let i = 1; i < c.length; i++) for (let t = 0; t < 1; t += .2) tapar(c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t, r, 1);
    const en = (x, y) => Math.floor(y) * C + Math.floor(x), tierra = (x, y) => x >= 0 && y >= 0 && x < C && y < F && p.bioma[en(x, y)];
    for (let f = 1; f < F - 1; f++) for (let c = 1; c < C - 1; c++) {
      const a = azar(c, f * 7 + 1), b = azar(f + 99, c), x = c + (a - .5) * .9 + .5, y = f + (b - .5) * .7 + .5, n = en(x, y), bio = p.bioma[n];
      if (!bio || lleno[n] === 2) continue;
      const t = T[bio] || T[1], r = p.relieve[n], s = .82 + azar(c + 7, f) * .42; g.lineWidth = .17;
      if (r === 2) { if (f % 2 === 0 && (c + (f / 2 % 2) * 2) % 4 === 0 && !(lleno[n] && a < .5) && tierra(x - 2, y) && tierra(x + 2, y)) { g.lineWidth = .2; montana(x, y + .6, s * (.8 + a * .35), t.monte, a); } continue; }
      if (lleno[n]) continue;
      if (r === 1 && f % 2 === 0 && (c + (f / 2 % 2) * 2) % 4 === 0 && b < .75 && tierra(x - 1.9, y) && tierra(x + 1.9, y)) { colina(x, y, s * .95, t.monte); continue; }
      const grande = t.forma === 'hongo' || t.forma === 'palma' || t.forma === 'acacia', paso = p.bosque[n] && !grande ? (c + f) % 2 === 0 : f % 2 === 0 && (c + f / 2 % 2) % 2 === 0;
      if (paso && (p.bosque[n] ? a < (grande ? .85 : .78) : a < t.ralo * .6) && tierra(x - .9, y) && tierra(x + .9, y)) { g.lineWidth = .14; arbol(x, y, s * (grande ? 1.05 : .88), t.forma, t.hojas[b * t.hojas.length | 0], a); continue; }
      if (!p.bosque[n] && !r && f % 3 === 0 && (c + f / 3 % 2 * 2) % 4 === 0 && tierra(x - 1.3, y) && tierra(x + 1.3, y)) { g.lineWidth = .15; SUELOS[t.suelo](x, y, azar(c * 3 + 1, f + 40)); }
    }
    // el mar: olitas, y un barco y una serpiente en los dos huecos de agua más abiertos
    for (let f = 4; f < F - 3; f += 5) for (let c = 4; c < C - 4; c += 7) {
      const a = azar(c + 3, f * 5), x = c + a * 4, y = f + azar(f, c) * 3; if (a > .55) continue;
      let libre = true; for (let d = -4; d <= 4 && libre; d += 2) if (tierra(x + d, y) || tierra(x, y + d)) libre = false;
      if (!libre) continue;
      g.lineWidth = .13; g.globalAlpha = .55; curva(x - 1, y, x - .5, y - .5, x, y, '#3f5c62'); curva(x, y, x + .5, y - .5, x + 1, y, '#3f5c62'); g.globalAlpha = 1;
    }
    const huecos = [];
    for (let f = 20; f < F - 24; f += 4) for (let c = 14; c < C - 24; c += 4) { let d = 0; busca: for (d = 2; d < 14; d += 2) for (let k = 0; k < 12; k++) if (tierra(c + Math.cos(k * TAU / 12) * d, f + Math.sin(k * TAU / 12) * d)) break busca; if (d > 6 && [...p.lugares, ...p.textos].every((l) => Math.hypot(l.x - c, l.y - f) > 13)) huecos.push([d + azar(c, f + (p.semilla || 1)), c, f]); }
    huecos.sort((a, b) => b[0] - a[0]);
    const h1 = huecos[0], h2 = h1 && huecos.find((h) => Math.hypot(h[1] - h1[1], h[2] - h1[2]) > 50);
    for (const [h, tipo] of h1 ? [[h1, 'barco'], [h2, 'serpiente']] : []) if (h) { g.save(); g.globalAlpha = .8; g.translate(h[1], h[2]); g.scale(1.9, 1.9); ICONOS[tipo](); g.restore(); }
  }

  // ───────── Lugares ─────────
  const PIEDRA = '#d8ccb2', PIEDRA2 = '#a3947a', TEJA = '#b0452f', PIZARRA = '#4c5c8c', CAL = '#f0e4c6';
  /** Torre redonda con sombra a la derecha; con techo cónico o almenas. */
  function torre(x, y, a, h, techo, luz = PIEDRA, som = PIEDRA2) {
    forma(luz, [[x - a, y], [x - a, y - h], [x + a, y - h], [x + a, y]]); forma(som, [[x + a * .25, y - .05], [x + a * .25, y - h], [x + a * .93, y - h], [x + a * .93, y - .05]], false);
    if (techo) { forma(techo, [[x - a * 1.35, y - h], [x, y - h - a * 2.9], [x + a * 1.35, y - h]]); g.save(); g.globalAlpha = .3; forma('#1a0e06', [[x + a * .2, y - h], [x, y - h - a * 2.9], [x + a * 1.35, y - h]], false); g.restore(); }
    else forma(luz, [[x - a * 1.2, y - h], [x - a * 1.2, y - h - .42], [x - a * .6, y - h - .42], [x - a * .6, y - h - .18], [x - a * .25, y - h - .18], [x - a * .25, y - h - .42], [x + a * .3, y - h - .42], [x + a * .3, y - h - .18], [x + a * .65, y - h - .18], [x + a * .65, y - h - .42], [x + a * 1.2, y - h - .42], [x + a * 1.2, y - h]]);
    g.fillStyle = '#2a1a10'; g.fillRect(x - a * .3, y - h * .72, a * .28, .32);
  }
  /** Casa en tres cuartos: frente claro, costado y techo a dos aguas. */
  function casa(x, y, s, techo = TEJA, pared = CAL) {
    forma(pared, [[x - s, y], [x - s, y - s * .9], [x - s * .45, y - s * 1.7], [x + s * .1, y - s * .9], [x + s * .1, y]]); forma('#c9b894', [[x + s * .1, y], [x + s * .1, y - s * .9], [x + s * 1.1, y - s * .9], [x + s * 1.1, y]]);
    forma(techo, [[x - s * .45, y - s * 1.8], [x + s * .65, y - s * 1.8], [x + s * 1.3, y - s * .8], [x + s * .2, y - s * .8]]);
    g.fillStyle = '#3a2414'; g.fillRect(x - s * .62, y - s * .55, s * .32, s * .55);
  }
  const muro = (x0, x1, y, h, luz = PIEDRA) => { const p = [[x0, y], [x0, y - h]]; for (let x = x0; x < x1 - .01; x += .5) p.push([x, y - h - .28], [x + .25, y - h - .28], [x + .25, y - h], [x + .5, y - h]); p.push([x1, y]); forma(luz, p); };
  const puerta = (x, y, a, h) => { g.beginPath(); g.moveTo(x - a, y); g.lineTo(x - a, y - h); g.arc(x, y - h, a, Math.PI, 0); g.lineTo(x + a, y); g.closePath(); g.fillStyle = '#20140c'; g.fill(); g.strokeStyle = pluma; g.stroke(); };
  const bandera = (x, y, color = '#c2342c') => { linea([[x, y], [x, y - .95]], .12); forma(color, [[x, y - .95], [x + .75, y - .72], [x, y - .48]]); };
  const cupula = (x, y, a, color) => { g.beginPath(); g.moveTo(x - a, y); g.bezierCurveTo(x - a * 1.35, y - a * 1.1, x - a * .2, y - a * 1.3, x, y - a * 2); g.bezierCurveTo(x + a * .2, y - a * 1.3, x + a * 1.35, y - a * 1.1, x + a, y); g.closePath(); g.fillStyle = color; g.fill(); g.strokeStyle = pluma; g.stroke(); };
  const agua = (x, y, a) => { g.lineWidth = .16; for (const [d, w] of [[0, 1], [.4, .7]]) curva(x - a * w, y + d, x, y + d + .35, x + a * w, y + d, '#e6f2f0'); g.lineWidth = .18; };

  const ICONOS = {
    ciudad() { casa(-1.5, -.3, .5); casa(1.3, -.3, .5, PIZARRA); casa(-.7, -.75, .5, PIZARRA); torre(.45, .2, .42, 2.5, TEJA); torre(-.35, .3, .5, 1.7); casa(1.1, .45, .45); casa(-1.4, .5, .45, '#c27a3a'); muro(-2.2, 2.3, 1.35, .75); torre(-2.2, 1.45, .4, 1.3, TEJA); torre(2.25, 1.45, .4, 1.3, TEJA); puerta(0, 1.35, .28, .35); bandera(.45, -3.45); },
    pueblo() { casa(-.95, -.05, .58, '#c27a3a'); casa(.9, -.1, .52); casa(-.15, 1, .66, '#a8552f'); casa(1.5, 1, .46, '#c27a3a'); linea([[-2, 1.1], [-1.1, 1.1]], .1); linea([[-1.8, .8], [-1.8, 1.25]], .1); linea([[-1.4, .8], [-1.4, 1.25]], .1); },
    castillo() { torre(-1.05, .1, .42, 2.3, PIZARRA); torre(1.05, .1, .42, 2.3, PIZARRA); torre(0, .3, .72, 2.5); muro(-1.8, 1.7, 1.3, 1.05); torre(-1.9, 1.4, .46, 1.75, PIZARRA); torre(1.9, 1.4, .46, 1.75, PIZARRA); puerta(0, 1.3, .36, .42); bandera(0, -2.6); },
    puerto() { forma('#8a6138', [[-2.3, 1], [2.3, 1], [2.3, 1.35], [-2.3, 1.35]]); for (const x of [-1.9, -.7, .6, 1.9]) linea([[x, 1.35], [x, 1.85]], .2); casa(-1.45, .95, .6); casa(-.25, .8, .5, PIZARRA); torre(1.05, .95, .32, 2.2, TEJA, CAL); ovalo(1.05, -1.45, .2, .2, '#ffe08a', false); agua(0, 1.95, 2); linea([[2.1, 1], [2.1, -.6]], .13); forma('#f4ead2', [[2.1, -.55], [2.1, .55], [1.45, .5]]); },
    elfica() { const B = '#f2f0e6', S = '#b4c4b8', V = '#3f9c86'; for (const [x, y, a, h] of [[-1.5, .6, .32, 2], [1.5, .6, .32, 2.2], [-.7, .8, .36, 2.9], [.75, .8, .36, 2.7]]) torre(x, y, a, h, V, B, S); torre(0, 1, .46, 3.3, V, B, S); g.lineWidth = .15; curva(-1.5, -.6, -1.1, -1.1, -.7, -.6); curva(.75, -.5, 1.1, -1, 1.5, -.5); g.lineWidth = .18; for (const [x, c] of [[-1.9, '#5fa068'], [1.95, '#6bac70'], [-1, '#4f9462'], [1.05, '#5fa068']]) arbol(x, 1, .62, 'copa', c, .5); puerta(0, 1, .2, .35); },
    enana() { const R = '#8d857c', O = '#5e574f'; forma(R, [[-2.5, 1.4], [-1.7, -.8], [-.9, -1.5], [-.2, -3], [.7, -1.9], [1.5, -1], [2.5, 1.4]]); forma(O, [[-.2, -3], [.7, -1.9], [1.5, -1], [2.5, 1.4], [.9, 1.4], [.6, -.6]], false); forma('#f4f0e6', [[-.2, -3], [-.55, -2.2], [-.15, -2.35], [.15, -2], [.35, -2.35]], false); for (const x of [-1.15, 1.15]) { forma('#b9ab92', [[x - .3, 1.4], [x - .3, -.5], [x + .3, -.5], [x + .3, 1.4]]); forma('#c99a3c', [[x - .42, -.5], [x, -.95], [x + .42, -.5]]); } forma('#cabb9f', [[-.85, 1.4], [-.85, -.2], [-.5, -.65], [.5, -.65], [.85, -.2], [.85, 1.4]]); forma('#241812', [[-.5, 1.4], [-.5, 0], [-.25, -.25], [.25, -.25], [.5, 0], [.5, 1.4]]); ovalo(0, .6, .22, .3, '#f0a03c', false); },
    desierto() { const A = '#ecd09a', S = '#c39a62'; torre(-1.75, .9, .2, 2.9, 0, A, S); cupula(-1.75, -2.3, .26, '#3c94a0'); torre(1.75, .9, .2, 2.5, 0, A, S); cupula(1.75, -1.9, .26, '#3c94a0'); forma(A, [[-1, .9], [-1, -.5], [1, -.5], [1, .9]]); forma(S, [[.35, .85], [.35, -.5], [.95, -.5], [.95, .85]], false); cupula(0, -.5, .85, '#d9a23c'); forma(A, [[-2.2, 1.4], [-2.2, .5], [2.2, .5], [2.2, 1.4]]); puerta(0, 1.4, .32, .4); for (const x of [-1.5, -.9, .9, 1.5]) { g.fillStyle = '#5c3c20'; g.fillRect(x - .1, .8, .2, .28); } },
    flotante() { g.save(); g.globalAlpha = .3; ovalo(0, 2, 1.8, .4, '#1a1206', false); g.restore(); forma('#8c7862', [[-2.2, .3], [-1.3, 1], [-.9, .95], [-.3, 1.9], [.3, 1.2], [.9, 1.5], [1.3, .8], [2.2, .3]]); forma('#64523f', [[.2, .5], [.3, 1.2], [.9, 1.5], [1.3, .8], [2.1, .35]], false); ovalo(0, .25, 2.25, .5, '#8fb05a'); torre(-.95, .2, .34, 1.4, '#7a5cb0', CAL); torre(.95, .2, .34, 1.3, '#7a5cb0', CAL); torre(0, .35, .45, 2, '#7a5cb0', CAL); casa(-.4, .5, .3); casa(.75, .5, .3); g.fillStyle = 'rgba(255,255,255,.85)'; for (const [x, y, a] of [[-2.3, 1, .5], [-1.8, 1.15, .6], [1.8, 1.15, .55], [2.3, 1.05, .45]]) { g.beginPath(); g.ellipse(x, y, a, a * .5, 0, 0, TAU); g.fill(); } },
    torre() { ovalo(0, 1.25, 1.3, .4, '#8b9a5c'); torre(0, 1.3, .6, 3, '#54428c'); ovalo(0, -.9, .2, .24, '#ffd76a'); ovalo(0, -3.55, .16, .16, '#8ce0f0'); forma(PIEDRA2, [[.55, -.2], [1.15, -.2], [1.15, -.9], [.55, -.9]]); forma('#54428c', [[.5, -.9], [.85, -1.6], [1.25, -.9]]); puerta(0, 1.3, .2, .3); },
    templo() { forma('#cbbd9e', [[-2, 1.3], [-1.75, .95], [1.75, .95], [2, 1.3]]); forma('#4a3626', [[-1.5, .95], [-1.5, -.5], [1.5, -.5], [1.5, .95]]); for (const x of [-1.4, -.5, .4, 1.3]) { forma(CAL, [[x - .18, .95], [x - .18, -.5], [x + .24, -.5], [x + .24, .95]]); linea([[x + .1, .9], [x + .1, -.45]], .1, '#b5a585'); } forma('#e0cf9f', [[-1.85, -.5], [0, -1.7], [1.85, -.5]]); ovalo(0, -.9, .25, .22, '#d2a23a'); },
    ruinas() { forma(PIEDRA, [[-1.9, 1.2], [-1.9, -1.5], [-1.5, -1.8], [-1.3, -1.2], [-1, -1.4], [-1, 1.2]]); g.beginPath(); g.moveTo(-1, 1.2); g.lineTo(-1, -.2); g.quadraticCurveTo(-.1, -1.5, .7, -.3); g.lineTo(.7, 1.2); g.lineTo(.35, 1.2); g.lineTo(.35, 0); g.quadraticCurveTo(-.1, -.8, -.6, .1); g.lineTo(-.6, 1.2); g.closePath(); g.fillStyle = PIEDRA2; g.fill(); g.stroke(); forma(PIEDRA, [[1.1, 1.2], [1.1, -.3], [1.4, -.6], [1.55, 0], [1.8, .1], [1.8, 1.2]]); forma(PIEDRA2, [[-.3, 1.3], [-.1, .95], [.25, 1], [.3, 1.3]]); ovalo(-1.7, .8, .35, .25, '#7d9450', false); ovalo(1.5, 1.1, .4, .2, '#7d9450', false); },
    mazmorra() { forma('#8d8272', [[-2.1, 1.3], [-1.7, -.5], [-.8, -1.5], [.3, -1.8], [1.4, -1], [2.1, 1.3]]); forma('#62594c', [[.3, -1.8], [1.4, -1], [2.1, 1.3], [1.1, 1.3], [.9, -.4]], false); forma(PIEDRA, [[-1, 1.3], [-1, -.2], [-.6, -.8], [.6, -.8], [1, -.2], [1, 1.3]]); puerta(0, 1.3, .62, .7); ovalo(0, .35, .3, .28, '#e8dcc0', false); g.fillStyle = '#e8dcc0'; g.fillRect(-.16, .55, .32, .25); g.fillStyle = '#20140c'; g.fillRect(-.17, .28, .12, .14); g.fillRect(.06, .28, .12, .14); for (const x of [-1.35, 1.35]) { linea([[x, .9], [x, .2]], .16); ovalo(x, 0, .15, .24, '#f4a23c', false); } },
    campamento() { forma('#d09a54', [[-1.9, 1], [-.9, -.9], [.1, 1]]); forma('#a86c34', [[-.9, -.9], [.1, 1], [.55, .7], [-.4, -1]], false); forma('#b0603c', [[.5, .7], [1.3, -.8], [2.1, .7]]); forma('#2c1c10', [[-1.2, 1], [-.9, .1], [-.6, 1]]); linea([[.15, 1.4], [.85, 1.15]], .2, '#5c3a1c'); linea([[.15, 1.15], [.85, 1.4]], .2, '#5c3a1c'); forma('#f09030', [[.25, 1.2], [.5, .45], [.75, 1.2]], false); forma('#ffe070', [[.38, 1.2], [.5, .8], [.62, 1.2]], false); },
    volcan() { g.save(); g.globalAlpha = .6; for (const [x, y, a] of [[.1, -2.7, .5], [.5, -3.4, .7], [1.2, -4, .85]]) ovalo(x, y, a, a * .75, '#6e625c', false); g.restore(); forma('#6e5a54', [[-2.7, 1.5], [-1.5, -.5], [-.7, -2], [-.3, -1.8], [.2, -1.85], [.7, -2], [1.5, -.4], [2.7, 1.5]]); forma('#40302e', [[.2, -1.85], [.7, -2], [1.5, -.4], [2.7, 1.5], [.9, 1.5], [.5, -.2]], false); forma('#f06a28', [[-.65, -1.95], [-.3, -1.75], [.2, -1.8], [.66, -1.95], [.4, -1.2], [.65, -.3], [.35, .7], [.2, -.2], [-.1, -.9], [-.4, .1], [-.75, 1], [-.6, -.3]], false); forma('#ffc850', [[-.3, -1.7], [.15, -1.75], [.15, -1], [.4, -.2], [.05, -.9]], false); },
    arbol() { forma('#7c5a38', [[-1, 1.6], [-.4, .9], [-.4, -.6], [.5, -.6], [.5, .9], [1.15, 1.6], [.4, 1.35], [0, 1.7], [-.4, 1.35]]); linea([[.15, 1.2], [.2, -.4]], .1); for (const [x, y, a, c] of [[-1.5, -1, 1.1, '#4f8c44'], [1.5, -1, 1.1, '#3f7a3e'], [0, -.9, 1.1, '#4a8442'], [-.8, -2.2, 1.15, '#68a450'], [.9, -2.2, 1.1, '#56944a'], [0, -3, .95, '#7ab858']]) { ovalo(x, y, a, a * .8, c); } for (const [x, y] of [[-1.3, -1.3], [.2, -2.4], [1.3, -1.5], [-.5, -3]]) ovalo(x, y, .14, .14, '#ffe48a', false); },
    dragon() { forma('#7a6c60', [[-2.4, 1.4], [-1.8, -.3], [-.8, -1.2], [.5, -1.3], [1.7, -.3], [2.4, 1.4]]); g.beginPath(); g.ellipse(0, 1.4, 1.3, 1.5, 0, Math.PI, 0); g.closePath(); g.fillStyle = '#1c100c'; g.fill(); g.stroke(); forma('#a82c24', [[.1, -.9], [-1, -3.1], [-1.5, -2], [-2.1, -2.2], [-1.9, -1.2], [-.6, -.7]]); forma('#c23c2c', [[.3, -.9], [1.2, -3.3], [1.7, -2.1], [2.3, -2.3], [2.1, -1.2], [1, -.7]]); g.lineWidth = .62; curva(.2, -.6, -.5, -1.9, .3, -2.5, '#35130f'); g.lineWidth = .4; curva(.2, -.6, -.5, -1.9, .3, -2.5, '#c8402e'); g.lineWidth = .18; forma('#c8402e', [[0, -2.7], [.5, -3], [1.2, -2.5], [.4, -2.2]]); forma('#ffb13c', [[1.2, -2.6], [2, -2.9], [1.8, -2.5], [2.1, -2.2], [1.2, -2.4]], false); for (const [x, y] of [[-.5, 1.2], [0, 1.1], [.5, 1.25], [.2, 1.3], [-.2, 1.3]]) ovalo(x, y, .2, .13, '#f0c040', false); },
    puente() { forma(PIEDRA, [[-2.4, .2], [-1.2, -.5], [1.2, -.5], [2.4, .2], [2.4, 1.1], [1.9, 1.1], [1.3, .35], [.5, .35], [.2, 1.1], [-.2, 1.1], [-.5, .35], [-1.3, .35], [-1.9, 1.1], [-2.4, 1.1]]); linea([[-2.4, .1], [-1.2, -.75], [1.2, -.75], [2.4, .1]], .22, PIEDRA2); linea([[-2.4, 0], [-1.2, -.88], [1.2, -.88], [2.4, 0]], .12); agua(-.9, 1.25, .6); agua(.95, 1.25, .6); },
    faro() { forma('#85796a', [[-1.4, 1.5], [-1, .8], [1, .7], [1.5, 1.5]]); forma('#fff0b0', [[.2, -2], [2.6, -2.8], [2.6, -1.3]], false); forma('#f4ead6', [[-.55, .9], [-.36, -1.6], [.36, -1.6], [.55, .9]]); forma('#c23c2c', [[-.5, .2], [-.45, -.4], [.45, -.4], [.5, .2]], false); forma('#c23c2c', [[-.42, -.95], [-.38, -1.4], [.38, -1.4], [.42, -.95]], false); forma('#ffe070', [[-.28, -1.6], [-.28, -2.2], [.28, -2.2], [.28, -1.6]]); forma('#7c2c22', [[-.42, -2.2], [0, -2.8], [.42, -2.2]]); },
    molino() { ovalo(0, 1.25, 1.4, .35, '#a9ac5c'); forma(CAL, [[-.7, 1.2], [-.45, -1], [.45, -1], [.7, 1.2]]); forma(TEJA, [[-.6, -1], [0, -1.9], [.6, -1]]); puerta(0, 1.2, .2, .35); g.save(); g.translate(0, -1); g.rotate(.4); for (let k = 0; k < 4; k++) { g.rotate(TAU / 4); forma('#f7efda', [[.1, -.2], [.55, -.3], [.55, -1.8], [.1, -1.8]]); linea([[0, 0], [.08, -1.9]], .13); } g.restore(); ovalo(0, -1, .14, .14, '#5c3a1c'); },
    mina() { forma('#8c7c68', [[-2.1, 1.3], [-1.3, -.7], [-.2, -1.6], [1.1, -.9], [2.1, 1.3]]); forma('#62553f', [[-.2, -1.6], [1.1, -.9], [2.1, 1.3], [1.1, 1.3], [.8, -.2]], false); forma('#20140c', [[-.7, 1.3], [-.55, -.2], [.55, -.2], [.7, 1.3]]); linea([[-.72, 1.3], [-.55, -.25], [.55, -.25], [.72, 1.3]], .26, '#7c5430'); forma('#8c8c90', [[.5, 1.2], [.35, .6], [1.5, .6], [1.35, 1.2]]); ovalo(.95, .55, .4, .2, '#e8b83c'); ovalo(.65, 1.3, .15, .15, '#40342c'); ovalo(1.2, 1.3, .15, .15, '#40342c'); },
    circulo() { ovalo(0, .5, 2.1, .95, '#93a862', false); const p = (x, y, h) => { forma('#b4ac9c', [[x - .24, y], [x - .2, y - h], [x + .16, y - h - .08], [x + .24, y]]); forma('#7c7466', [[x + .04, y - .03], [x + .05, y - h], [x + .15, y - h], [x + .22, y - .03]], false); }; p(-.8, 0, 1.2); p(0, -.1, 1.25); p(.8, 0, 1.2); forma('#a39b8b', [[-1.05, -1.2], [-1.05, -1.5], [.15, -1.55], [.15, -1.3]]); p(-1.7, .6, 1.1); p(1.7, .6, 1); p(-.95, 1.2, 1); p(.95, 1.2, .8); ovalo(0, .5, .4, .18, '#8ce8dc', false); },
    portal() { ovalo(0, 1.3, 1.5, .4, '#8c8476'); ovalo(0, -.2, 1.3, 1.6, '#9c94a4'); ovalo(0, -.2, .95, 1.25, '#6c3cc0'); g.lineWidth = .16; curva(-.5, -.2, 0, -1.3, .5, -.4, '#d8b0ff'); curva(.5, -.1, 0, .9, -.45, .1, '#9ce8ff'); g.lineWidth = .18; ovalo(0, -.2, .2, .28, '#f4e4ff', false); for (let k = 0; k < 7; k++) { const t = Math.PI * (1.05 + k * .15); ovalo(Math.cos(t) * 1.13, -.2 + Math.sin(t) * 1.43, .1, .1, '#ffe08a', false); } },
    piramide() { forma('#ecc884', [[-2.4, 1.2], [-.2, -1.9], [.6, 1.4]]); forma('#b08448', [[-.2, -1.9], [.6, 1.4], [2.2, .9]]); for (const k of [.3, .55, .8]) { linea([[-.2 - 2.2 * k, -1.9 + 3.1 * k], [-.2 + .8 * k, -1.9 + 3.3 * k]], .1, '#a87c40'); } forma('#20140c', [[-.95, 1.3], [-.8, .6], [-.45, .62], [-.3, 1.34]]); },
    oasis() { ovalo(0, .8, 2, .75, '#9cb45c'); ovalo(.1, .85, 1.4, .45, '#4ca4b0'); agua(.1, .8, .7); arbol(-1.2, .1, 1.15, 'palma', '#4f8c40', .4); arbol(1.2, .2, 1, 'palma', '#5c9a48', .6); },
    cementerio() { ovalo(0, .9, 2.1, .6, '#8a9468', false); casa(.9, .2, .62, '#5a5464', '#c8c0b4'); const t = (x, y) => { g.beginPath(); g.moveTo(x - .3, y); g.lineTo(x - .3, y - .6); g.arc(x, y - .6, .3, Math.PI, 0); g.lineTo(x + .3, y); g.closePath(); g.fillStyle = '#b8b0a4'; g.fill(); g.strokeStyle = pluma; g.stroke(); }; t(-1.4, .5); t(-.5, .3); t(-.9, 1.2); t(.2, 1.2); linea([[1.3, 1.25], [1.3, .3]], .2); linea([[1, .6], [1.6, .6]], .2); arbol(-1.9, .1, .9, 'seco', '#40342c', .5); },
    naufragio() { g.save(); g.rotate(-.28); forma('#7c5430', [[-1.9, .2], [1.8, .2], [1.3, 1.1], [-1.2, 1.1]]); linea([[-1.7, .5], [1.6, .5]], .1); linea([[-.3, .2], [-.3, -1.9]], .2, '#5c3a1c'); linea([[-1.1, -1.2], [.5, -1.2]], .14, '#5c3a1c'); forma('#d8ccb0', [[-1, -1.15], [-.1, -1.15], [-.3, -.3], [-.7, -.5], [-.9, -.2]]); ovalo(.8, .7, .22, .18, '#20140c', false); g.restore(); agua(-.6, 1.1, 1.1); agua(1, 1, .9); },
    barco() { forma('#8a5a30', [[-1.9, .2], [-1.6, -.25], [-1.1, -.1], [1.1, -.1], [1.7, -.4], [1.4, .8], [-1.3, .8]]); linea([[-1.6, .3], [1.5, .3]], .1); for (const [x, h] of [[-.7, 2], [.5, 2.4]]) { linea([[x, -.1], [x, -h - .3]], .15, '#5c3a1c'); g.beginPath(); g.moveTo(x - .6, -h); g.quadraticCurveTo(x + .25, -h * .6, x - .6, -.45); g.lineTo(x + .5, -.45); g.quadraticCurveTo(x + 1.1, -h * .6, x + .5, -h); g.closePath(); g.fillStyle = '#f4ead0'; g.fill(); g.strokeStyle = pluma; g.stroke(); } forma('#c23c2c', [[.5, -2.7], [1.1, -2.9], [.5, -3.1]]); agua(-.4, .95, 1.5); },
    serpiente() { const C = '#4f8c78'; for (const [x, a] of [[1.7, .5], [.5, .7]]) { g.beginPath(); g.arc(x, .8, a, Math.PI, 0); g.strokeStyle = pluma; g.lineWidth = .62; g.stroke(); g.strokeStyle = C; g.lineWidth = .36; g.stroke(); } g.beginPath(); g.moveTo(-1, .8); g.bezierCurveTo(-.5, -.6, -1.9, -.7, -1.3, -1.7); g.strokeStyle = pluma; g.lineWidth = .68; g.stroke(); g.strokeStyle = C; g.lineWidth = .42; g.stroke(); g.lineWidth = .18; forma(C, [[-1, -2.1], [-1.5, -2.2], [-2.3, -1.6], [-1.5, -1.3], [-1, -1.5]]); ovalo(-1.5, -1.85, .1, .1, '#ffe070', false); forma('#c2584c', [[-1, -2.1], [-.5, -2.3], [-.75, -1.7], [-.5, -1.3], [-1, -1.5]]); agua(-1, 1, .7); agua(.9, 1, 1); },
    coloso() { forma('#a39a88', [[-1, 1.5], [-1, 1], [1, 1], [1, 1.5]]); forma('#c4baa4', [[-.6, 1], [-.5, -.4], [-.75, -1.3], [.7, -1.3], [.5, -.4], [.6, 1], [.15, 1], [0, 0], [-.15, 1]]); ovalo(0, -1.8, .38, .44, '#c4baa4'); linea([[.7, -1.25], [1.15, -2.4]], .42, pluma); linea([[.7, -1.25], [1.15, -2.4]], .22, '#c4baa4'); ovalo(1.2, -2.75, .25, .35, '#f4a23c'); linea([[-.7, -1.2], [-.95, .2]], .36, pluma); linea([[-.7, -1.2], [-.95, .2]], .18, '#c4baa4'); },
    monasterio() { muro(-2.1, 2.1, 1.3, .7, CAL); casa(-1.2, .5, .7, PIZARRA); torre(.6, .6, .45, 2.2, TEJA, CAL); cupula(.6, -1.6, .1, '#e8c66a'); linea([[.6, -2.7], [.6, -3.3]], .12); linea([[.35, -3.05], [.85, -3.05]], .12); casa(1.5, .8, .5, PIZARRA); puerta(0, 1.3, .25, .3); },
    observatorio() { torre(0, 1.3, .9, 1.8, 0); cupula(0, -.9, .85, '#4c7c94'); linea([[.1, -1.7], [1.5, -2.8]], .45, '#8a6a3a'); ovalo(1.55, -2.85, .24, .24, '#bfe8ff'); ovalo(-1.5, -2.3, .12, .12, '#fff0a0'); ovalo(-1, -3, .08, .08, '#fff0a0'); },
    granja() { ovalo(0, 1.1, 2.3, .6, '#c9b45c', false); casa(-1, .6, .8, '#a8432f'); forma('#9a4a30', [[.4, 1], [.4, -.5], [1.2, -1.2], [2, -.5], [2, 1]]); puerta(1.2, 1, .3, .35); for (const x of [-2, -1.4, -.8]) linea([[x, 1.5], [x + .2, 1.2]], .12); },
    mercado() { for (const [x, y, c] of [[-1.3, .3, '#c23c2c'], [1.2, .1, '#2f6aa8'], [0, 1.2, '#d8a62a']]) { linea([[x - .65, y], [x - .65, y - .7]], .12); linea([[x + .65, y], [x + .65, y - .7]], .12); forma(c, [[x - .85, y - .65], [x - .5, y - 1.35], [x + .5, y - 1.35], [x + .85, y - .65]]); forma('#8a5a30', [[x - .65, y + .05], [x - .65, y - .25], [x + .65, y - .25], [x + .65, y + .05]]); } bandera(0, -.9, '#3f8a52'); },
    obelisco() { ovalo(0, 1.4, 1.3, .35, '#8c8476'); forma(PIEDRA, [[-.55, 1.3], [-.35, -2.2], [0, -2.9], [.35, -2.2], [.55, 1.3]]); forma(PIEDRA2, [[0, -2.9], [.35, -2.2], [.55, 1.3], [.1, 1.3]], false); for (const y of [-1.5, -.7, .1]) ovalo(0, y, .12, .12, '#7ce8ff'); },
    torneo() { ovalo(0, .6, 2.3, 1.1, '#c9a972'); linea([[-1.7, .6], [1.7, .6]], .14, '#6a4326'); for (const s of [-1, 1]) { torre(s * 2, 1, .15, 1.6, 0, '#8a5a30', '#6a4326'); bandera(s * 2, -.6, s < 0 ? '#c23c2c' : '#2f6aa8'); } forma('#c23c2c', [[-1, -.5], [0, -1.3], [1, -.5]]); forma(CAL, [[-.8, -.5], [.8, -.5], [.8, -.1], [-.8, -.1]]); },
    nido() { forma('#8c7c68', [[-1.6, 1.5], [-.9, -.6], [.9, -.6], [1.6, 1.5]]); forma('#62553f', [[.2, -.6], [.9, -.6], [1.6, 1.5], [.8, 1.5]], false); ovalo(0, -.8, 1.35, .55, '#8a6a34'); ovalo(0, -.95, .9, .3, '#5a4020'); for (const x of [-.35, .3]) ovalo(x, -1.15, .26, .34, '#f0e6c8'); curva(-2.2, -2.4, -1.3, -3.4, -.4, -2.3, '#3a2414'); curva(-.4, -2.3, .5, -3.4, 1.4, -2.4, '#3a2414'); },
    osamenta() { ovalo(0, 1.2, 2.4, .5, '#a89a72', false); for (const [x, h] of [[-1.5, 1.6], [-.7, 2.3], [.1, 2.4], [.9, 1.8]]) { curva(x, 1.1, x - .5, 1.1 - h, x + .45, 1 - h * .85, '#2a190c'); curva(x + .02, 1.1, x - .45, 1.14 - h, x + .45, 1.03 - h * .85, '#efe6cc'); } ovalo(1.9, .6, .6, .5, '#efe6cc'); ovalo(2.05, .55, .14, .16, '#2a190c'); },
    fortin() { muro(-2, 2, 1.3, .9, '#7a5a3c'); torre(-1.9, 1.4, .45, 1.9, '#5a2424', '#8a6a44', '#6a4c30'); torre(1.9, 1.4, .45, 1.9, '#5a2424', '#8a6a44', '#6a4c30'); torre(0, .4, .6, 1.9, '#3a2430', '#6a5a50', '#4c403a'); puerta(0, 1.3, .4, .4); bandera(0, -2.9, '#2a1a1a'); },
    cascada() { forma('#8c7c68', [[-2.3, .9], [-1.8, -1.9], [-.6, -2.2], [-.5, .9]]); forma('#6e604e', [[.5, .9], [.6, -2.2], [1.8, -1.8], [2.3, .9]]); forma('#7cc4dc', [[-.6, -2.1], [.6, -2.1], [.8, .9], [-.8, .9]]); for (const x of [-.35, 0, .35]) linea([[x, -1.9], [x * 1.4, .7]], .12, '#f2fcff'); ovalo(0, 1.1, 1.7, .55, '#4ca4c0'); agua(0, 1.1, 1); arbol(-1.4, -2.2, .7, 'copa', '#4f8c44'); },
    geiser() { ovalo(0, 1.1, 1.8, .55, '#c8b8a0'); ovalo(0, 1.05, .9, .28, '#6cc0d0'); forma('#eefaff', [[-.25, 1], [-.5, -1.4], [-1.1, -2], [-.3, -2.1], [0, -3], [.35, -2.1], [1.1, -1.9], [.5, -1.3], [.25, 1]]); for (const [x, y] of [[-1.3, -1.2], [1.35, -1], [-.8, -2.8]]) ovalo(x, y, .16, .2, '#eefaff'); },
    cristal() { ovalo(0, 1.3, 1.9, .45, '#6a6478'); for (const [x, h, a, c, s] of [[-1, 2, .4, '#8ce0d0', '#4ca498'], [1.1, 1.7, .36, '#c49cf0', '#8c64c4'], [0, 3.6, .6, '#9cd4ff', '#5c98d8']]) { forma(c, [[x - a, 1.2], [x - a, 1.2 - h * .75], [x, 1.2 - h], [x + a, 1.2 - h * .75], [x + a, 1.2]]); forma(s, [[x, 1.2 - h], [x + a, 1.2 - h * .75], [x + a, 1.2], [x, 1.2]], false); } },
    posada() { casa(-.1, 1, 1.05, '#a8552f'); forma(PIEDRA2, [[.5, -.8], [.5, -1.6], [.85, -1.6], [.85, -.8]]); g.save(); g.globalAlpha = .6; ovalo(.8, -2, .25, .2, '#d8d0c4', false); ovalo(1.05, -2.45, .32, .24, '#d8d0c4', false); g.restore(); linea([[-1.9, 1.1], [-1.9, -.6], [-1.2, -.6]], .16); forma('#e0b048', [[-1.7, -.5], [-1.7, .15], [-1.25, .15], [-1.25, -.5]]); g.fillStyle = '#ffd76a'; g.fillRect(.3, .2, .25, .3); g.fillRect(.7, .2, .25, .3); },
    batalla() { g.save(); for (const s of [1, -1]) { g.save(); g.scale(s, 1); g.rotate(.72); forma('#dcdcd8', [[-.17, .8], [-.17, -1.9], [0, -2.3], [.17, -1.9], [.17, .8]]); forma('#c99a3c', [[-.6, .8], [.6, .8], [.6, 1.05], [-.6, 1.05]]); forma('#5c3a1c', [[-.12, 1.05], [.12, 1.05], [.12, 1.65], [-.12, 1.65]]); g.restore(); } g.restore(); },
    cueva() { forma('#90836f', [[-2, 1.2], [-1.6, -.2], [-.6, -1.2], [.7, -1.1], [1.6, -.1], [2, 1.2]]); forma('#665a48', [[.7, -1.1], [1.6, -.1], [2, 1.2], [1.1, 1.2], [1, .1]], false); g.beginPath(); g.ellipse(-.05, 1.2, .95, 1.35, 0, Math.PI, 0); g.closePath(); g.fillStyle = '#1c120c'; g.fill(); g.strokeStyle = pluma; g.stroke(); for (const x of [-.45, .05, .4]) forma('#90836f', [[x - .13, .1 + Math.abs(x) * .3], [x, .55], [x + .13, .1 + Math.abs(x) * .3]], false); },
    coliseo() { ovalo(0, .9, 2.3, 1, '#c9b083'); forma(PIEDRA, [[-2.2, .6], [-2.2, -.9], [-1.5, -1.5], [.3, -1.7], [1.3, -1.2], [1.3, -.6], [2.2, -.3], [2.2, .6], [1.2, 1.3], [-1.2, 1.3]]); ovalo(-.1, -.7, 1.7, .55, '#8a7a5c'); ovalo(-.1, -.6, 1.2, .34, '#dcc48c'); for (const y of [.15, .85]) for (const x of [-1.6, -.95, -.3, .35, 1, 1.6]) { const k = y + .3 - Math.abs(x) * .14; g.fillStyle = '#4a3626'; g.beginPath(); g.arc(x, k - .25, .17, Math.PI, 0); g.lineTo(x + .17, k + .05); g.lineTo(x - .17, k + .05); g.fill(); } bandera(-1.5, -1.5); },
    biblioteca() { forma('#cbbd9e', [[-2, 1.3], [-1.8, 1], [1.8, 1], [2, 1.3]]); forma(CAL, [[-1.6, 1], [-1.6, -.6], [1.6, -.6], [1.6, 1]]); cupula(0, -.6, .95, '#3f7a6c'); for (const x of [-1.2, -.6, .6, 1.2]) { forma('#3a4c6c', [[x - .17, .7], [x - .17, -.2], [x + .17, -.2], [x + .17, .7]]); } puerta(0, 1, .28, .5); forma('#f6efdc', [[-.75, -2.9], [0, -2.65], [.75, -2.9], [.75, -3.5], [0, -3.25], [-.75, -3.5]]); linea([[0, -2.65], [0, -3.25]], .12); },
    herreria() { casa(-.6, 1, 1, PIZARRA, '#b8a88c'); forma(PIEDRA2, [[.1, -.7], [.1, -2.1], [.6, -2.1], [.6, -.7]]); g.save(); g.globalAlpha = .6; ovalo(.5, -2.5, .3, .25, '#5c5450', false); ovalo(.85, -3, .42, .32, '#5c5450', false); g.restore(); ovalo(-.1, .5, .35, .35, '#f48a2c'); forma('#5a5f68', [[.75, .75], [2.2, .75], [1.75, 1], [1.7, 1.25], [2, 1.5], [1, 1.5], [1.3, 1.25], [1.25, 1]]); linea([[1.2, .5], [2, -.1]], .15, '#6a4326'); forma('#8c8c90', [[1.75, -.3], [2.1, .15], [2.35, -.05], [2, -.5]]); },
    aserradero() { casa(-1, .7, .85, '#8a5a30', '#b98c5a'); for (const [x, y] of [[.5, 1.3], [1.1, 1.3], [1.7, 1.3], [.8, .85], [1.4, .85], [1.1, .4]]) { ovalo(x, y, .29, .27, '#c9975c'); ovalo(x, y, .12, .11, '#8a5a30', false); } ovalo(-.3, 1, .6, .6, '#c8ccd0'); for (let k = 0; k < 10; k++) { const a = k * TAU / 10; linea([[-.3 + Math.cos(a) * .58, 1 + Math.sin(a) * .58], [-.3 + Math.cos(a + .2) * .78, 1 + Math.sin(a + .2) * .78]], .12); } ovalo(-.3, 1, .12, .12, '#4a4a50', false); arbol(1.9, -.6, .9, 'pino', '#4f7a54', .5); },
    santuario() { ovalo(0, 1.2, 1.9, .5, '#93a862', false); for (const x of [-1.3, 1.3]) forma('#b8402c', [[x - .2, 1.2], [x - .15, -1.2], [x + .15, -1.2], [x + .2, 1.2]]); forma('#b8402c', [[-1.7, -.5], [-1.7, -.8], [1.7, -.8], [1.7, -.5]]); forma('#8a2a20', [[-2.2, -1.5], [-1.9, -1.1], [1.9, -1.1], [2.2, -1.5], [0, -1.35]]); forma(PIEDRA, [[-.4, 1.2], [-.3, .5], [.3, .5], [.4, 1.2]]); ovalo(0, .2, .25, .3, '#ffd76a'); },
    aranas() { ovalo(0, .2, 2, 1.9, 'rgba(232,228,236,.55)', false); for (let k = 0; k < 8; k++) { const a = k * TAU / 8; linea([[0, 0], [Math.cos(a) * 2.2, .1 + Math.sin(a) * 1.9]], .1, '#6a6474'); } for (const q of [.7, 1.3, 1.9]) { const p = []; for (let k = 0; k <= 8; k++) p.push([Math.cos(k * TAU / 8) * q, .1 + Math.sin(k * TAU / 8) * q * .9]); linea(p, .1, '#6a6474'); } for (const s of [-1, 1]) for (const [u, v] of [[-.9, -1.1], [-.25, -1.3], [.45, -1.2], [1, -.8]]) linea([[0, u * .35], [s * .8, u * .6 - .45], [s * 1.35, u * .8 + .25]], .15, '#2a1c28'); ovalo(0, .45, .55, .65, '#4a2c48'); ovalo(0, -.35, .35, .32, '#3a2238'); ovalo(0, .5, .17, .26, '#d83c3c', false); },
    tumulo() { g.beginPath(); g.moveTo(-2.3, 1.3); g.bezierCurveTo(-1.6, -1.3, 1.6, -1.3, 2.3, 1.3); g.closePath(); g.fillStyle = '#8a9a58'; g.fill(); g.stroke(); forma(PIEDRA2, [[-.75, 1.3], [-.75, .2], [-.4, .2], [-.4, 1.3]]); forma(PIEDRA2, [[.4, 1.3], [.4, .2], [.75, .2], [.75, 1.3]]); forma(PIEDRA, [[-1, .25], [-1, -.15], [1, -.15], [1, .25]]); g.fillStyle = '#20140c'; g.fillRect(-.4, .25, .8, 1.05); ovalo(0, .8, .13, .13, '#8ce8dc', false); for (const x of [-1.6, 1.6]) forma('#b4ac9c', [[x - .17, 1.3], [x - .1, .6], [x + .1, .55], [x + .17, 1.3]]); },
    bruja() { arbol(-1.6, .4, 1.3, 'seco', '#40342c', .5); for (const x of [-.3, .5]) { linea([[x, .6], [x - .15, 1.2]], .18, '#c9973c'); linea([[x - .45, 1.35], [x - .15, 1.2], [x + .15, 1.35]], .14, '#c9973c'); } casa(0, .6, .95, '#4c3a5c', '#8a7458'); forma('#4c3a5c', [[-.5, -1], [-.2, -2.4], [.5, -1]]); g.fillStyle = '#b8f05c'; g.fillRect(.35, -.05, .3, .3); ovalo(1.75, 1, .45, .35, '#33302e'); ovalo(1.75, .8, .4, .14, '#8ee05c'); ovalo(1.6, .4, .1, .1, '#8ee05c', false); ovalo(1.9, .15, .08, .08, '#8ee05c', false); },
    torreoscura() { forma('#4a4450', [[-1.6, 1.5], [-.9, .6], [.9, .6], [1.6, 1.5]]); forma('#3a3444', [[-.65, 1], [-.4, -2.2], [-.75, -3.4], [-.25, -2.7], [0, -3.9], [.25, -2.7], [.75, -3.4], [.4, -2.2], [.65, 1]]); forma('#221e2c', [[.1, 1], [.1, -2.6], [.25, -2.7], [.75, -3.4], [.4, -2.2], [.65, 1]], false); ovalo(0, -1.9, .26, .3, '#e0402c'); ovalo(0, -1.9, .08, .24, '#1a0c10', false); puerta(0, 1, .2, .35); for (const x of [-1.2, 1.2]) forma('#3a3444', [[x - .2, 1.3], [x, -.2], [x + .2, 1.3]]); },
    crater() { ovalo(0, .5, 2.4, 1.3, '#9c8468'); ovalo(0, .45, 1.8, .9, '#6a5442'); ovalo(.1, .6, 1.3, .6, '#40302a'); forma('#6c7ca0', [[-.5, .9], [-.6, .3], [-.1, -.1], [.45, .1], [.6, .7], [.2, 1]]); ovalo(-.05, .35, .2, .15, '#a8e0ff', false); for (const [x, y] of [[-1.9, -.5], [1.9, -.4], [.6, -1]]) forma('#8a745c', [[x - .25, y + .15], [x, y - .25], [x + .25, y + .1]]); g.save(); g.globalAlpha = .55; linea([[.5, -.2], [2.2, -2.9]], .5, '#ffb45c'); g.restore(); },
    hongo() { forma('#f0e2c8', [[-.5, 1.4], [-.35, -.7], [.35, -.7], [.55, 1.4]]); g.beginPath(); g.ellipse(0, -.7, 2, 2, 0, Math.PI, 0); g.quadraticCurveTo(0, -.2, -2, -.7); g.fillStyle = '#c4483c'; g.fill(); g.stroke(); for (const [x, y, a] of [[-1.2, -1.2, .25], [-.3, -2, .32], [.7, -1.4, .28], [1.4, -1, .2], [-.3, -1.1, .2]]) ovalo(x, y, a, a * .8, '#fbeede', false); arbol(-1.4, 1, .7, 'hongo', '#9070b0', .5); arbol(1.5, 1.1, .6, 'hongo', '#d09a58', .5); puerta(.02, 1.4, .18, .35); },
    termas() { ovalo(0, .8, 2.2, .95, '#a89a86'); ovalo(0, .8, 1.7, .65, '#5cc0c4'); agua(0, .75, .9); for (const [x, y, a] of [[-2, .5, .35], [-1.2, 1.5, .4], [1.3, 1.45, .38], [2.1, .7, .33]]) ovalo(x, y, a, a * .7, '#8c8070'); g.lineWidth = .2; for (const x of [-.9, 0, .9]) { curva(x, .3, x - .5, -.5, x, -1.1, '#eef6f6'); curva(x, -1.1, x + .45, -1.7, x, -2.3, '#eef6f6'); } g.lineWidth = .18; },
    remolino() { ovalo(0, .3, 2.4, 1.5, '#2f7288', false); for (const [a, b, c] of [[2.1, 1.3, '#bfe4e8'], [1.5, .92, '#7cc0cc'], [.95, .56, '#d8f0f0']]) { g.beginPath(); g.ellipse(0, .3, a, b, 0, a * 2, a * 2 + 4.9); g.strokeStyle = c; g.lineWidth = .24; g.stroke(); } g.lineWidth = .18; ovalo(0, .35, .45, .26, '#0c2430'); },
    kraken() { const C = '#a8485c'; for (const [x, k] of [[-2, -1], [-1.3, 1], [1.3, -1], [2, 1]]) { for (const [w, c] of [[.6, pluma], [.36, C]]) { g.lineWidth = w; g.beginPath(); g.moveTo(x, 1); g.bezierCurveTo(x - .5 * k, -.2, x + .9 * k, -.9, x + .15 * k, -1.7); g.strokeStyle = c; g.stroke(); } } g.lineWidth = .18; g.beginPath(); g.moveTo(-.9, 1); g.bezierCurveTo(-1.3, -1.6, -.6, -2.6, 0, -2.7); g.bezierCurveTo(.6, -2.6, 1.3, -1.6, .9, 1); g.closePath(); g.fillStyle = C; g.fill(); g.stroke(); for (const x of [-.4, .4]) { ovalo(x, -.2, .24, .28, '#ffe070'); ovalo(x, -.2, .08, .2, '#20140c', false); } agua(-1.3, 1.1, .9); agua(1.2, 1.1, .9); },
    ballena() { g.beginPath(); g.moveTo(-2.2, .8); g.bezierCurveTo(-2.3, -.9, -.4, -1.2, .9, -.2); g.quadraticCurveTo(1.5, .2, 1.9, -.6); g.lineTo(1.5, -1.4); g.lineTo(2.1, -1.1); g.lineTo(2.8, -1.5); g.lineTo(2.4, -.5); g.quadraticCurveTo(2, .9, .9, .9); g.closePath(); g.fillStyle = '#4c6c88'; g.fill(); g.stroke(); forma('#dce6e8', [[-2.15, .5], [-1, .75], [.6, .6], [.9, .9], [-2.2, .9]], false); ovalo(-1.5, .1, .1, .1, '#1a1410', false); g.lineWidth = .2; curva(-1, -.9, -1.1, -1.9, -1.8, -1.9, '#bfe4f0'); curva(-1, -.9, -.9, -2, -.2, -1.9, '#bfe4f0'); g.lineWidth = .18; agua(-.8, 1.1, 1.3); agua(1.2, 1.1, .8); }
  };
  const GRANDE = { ciudad: 1.75, castillo: 1.55, elfica: 1.6, enana: 1.6, desierto: 1.6, flotante: 1.6, puerto: 1.6, pueblo: 1.5, volcan: 1.7, arbol: 1.6, dragon: 1.5, coloso: 1.4, puente: 1.05, cueva: 1.25 };
  const tamano = (tipo) => GRANDE[tipo] || 1.5;

  // Cada ícono se dibuja una vez, con su sombra, y después se copia.
  const hechos = new Map(), LADO = 9, FINO = 40;
  function sello(tipo, estilo = '') {
    const clave = `${tipo}|${Tono.tiene(estilo) ? estilo : ''}`; let c = hechos.get(clave);
    if (!c) {
      const limpio = document.createElement('canvas'); limpio.width = limpio.height = LADO * FINO;
      g = limpio.getContext('2d'); g.scale(FINO, FINO); g.translate(LADO / 2, LADO / 2 + .9); g.lineJoin = g.lineCap = 'round'; g.lineWidth = .18; g.strokeStyle = pluma = '#2a190c';
      (ICONOS[tipo] || ICONOS.ruinas)();
      c = document.createElement('canvas'); c.width = c.height = LADO * FINO; const d = c.getContext('2d');
      d.shadowColor = 'rgba(20,10,0,.55)'; d.shadowBlur = 12; d.shadowOffsetX = 7; d.shadowOffsetY = 7; d.drawImage(limpio, 0, 0);
      hechos.set(clave, Tono.virar(c, estilo));
    }
    return c;
  }
  function icono(ctx, tipo, x, y, esc = tamano(tipo), estilo) { const l = LADO * esc; ctx.drawImage(sello(tipo, estilo), x - l / 2, y - l / 2 - .9 * esc, l, l); }

  // ───────── Nombres ─────────
  function rotulo(g, texto, x, y, tam, estilo, color, borde) {
    g.font = `${estilo} ${tam}px ${LETRA}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = tam * .26; g.strokeStyle = borde; g.strokeText(texto, x, y); g.fillStyle = color; g.fillText(texto, x, y);
  }
  /** Nombre de región: letras separadas sobre un arco. `curva` va de -1 a 1. */
  function region(g, t, color, borde) {
    const tam = t.tam || 5.2, c = t.curva || 0, letras = [...t.nombre.toUpperCase()];
    g.font = `italic bold ${tam}px ${LETRA}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = tam * .2;
    const aire = tam * .22, anchos = letras.map((l) => g.measureText(l).width + aire), total = anchos.reduce((a, b) => a + b, 0), lugar = [];
    let s = -total / 2;
    for (let i = 0; i < letras.length; i++) {
      const m = s + anchos[i] / 2; s += anchos[i];
      if (Math.abs(c) < .02) lugar.push([m, 0, 0]); else { const R = total / (c * 2), an = m / R; lugar.push([Math.sin(an) * R, R - Math.cos(an) * R - R * (1 - Math.cos(total / 2 / R)) / 2, an]); }
    }
    for (const pasada of [0, 1]) letras.forEach((l, i) => { const [x, y, an] = lugar[i]; g.save(); g.translate(t.x + x, t.y + y); g.rotate(an); if (pasada) { g.fillStyle = color; g.fillText(l, 0, 0); } else { g.strokeStyle = borde; g.strokeText(l, 0, 0); } g.restore(); });
  }

  /** Traza una línea suave por los puntos. */
  function trazar(g, puntos) {
    g.beginPath(); g.moveTo(...puntos[0]);
    for (let i = 1; i < puntos.length - 1; i++) g.quadraticCurveTo(...puntos[i], (puntos[i][0] + puntos[i + 1][0]) / 2, (puntos[i][1] + puntos[i + 1][1]) / 2);
    g.lineTo(...puntos[puntos.length - 1]);
  }

  /** Colores de lo que va encima del terreno en cada estilo. texto y region: [letra, halo] · camino: [[color, ancho, guiones]] */
  const VISTA = {
    realista: { texto: ['#fff4dc', 'rgba(20,12,6,.88)'], region: '#fbe7b4', rejilla: 'rgba(8,10,14,.32)', cuadrilla: 'rgba(240,226,191,.26)', letras: ['#f0e2bf', 'rgba(14,10,6,.85)'], camino: [['rgba(46,30,14,.55)', 1.05], ['#c9a873', .66], ['rgba(110,80,44,.55)', .14]] },
    pergamino: { texto: ['#2c1a0c', 'rgba(240,224,186,.94)'], region: '#6a2416', rejilla: 'rgba(60,40,20,.28)', cuadrilla: 'rgba(60,40,20,.34)', letras: ['#3a2410', 'rgba(240,224,186,.9)'], camino: [['rgba(240,222,180,.85)', .95], ['#8a2f1c', .4, [1.15, .95]]] },
    tinta: { texto: ['#1a1412', 'rgba(247,240,224,.95)'], region: '#8e1f18', rejilla: 'rgba(30,24,20,.26)', cuadrilla: 'rgba(30,24,20,.36)', letras: ['#1a1412', 'rgba(247,240,224,.92)'], camino: [['rgba(247,240,224,.9)', 1], ['#8e1f18', .36, [.9, .8]]] },
    acuarela: { texto: ['#22343f', 'rgba(255,253,248,.92)'], region: '#1d5f7c', rejilla: 'rgba(40,70,90,.22)', cuadrilla: 'rgba(40,70,90,.3)', letras: ['#22343f', 'rgba(255,253,248,.9)'], camino: [['rgba(255,252,244,.85)', 1.1], ['#b4623c', .5]] },
    nocturno: { texto: ['#ffe6ae', 'rgba(5,8,22,.92)'], region: '#a9c6ff', rejilla: 'rgba(150,180,255,.16)', cuadrilla: 'rgba(160,190,255,.24)', letras: ['#bcd2ff', 'rgba(5,8,22,.9)'], camino: [['rgba(4,6,18,.6)', 1.05], ['#75799a', .6]] },
    invierno: { texto: ['#14293d', 'rgba(250,253,255,.94)'], region: '#1c4f7c', rejilla: 'rgba(20,40,70,.26)', cuadrilla: 'rgba(20,50,90,.3)', letras: ['#14293d', 'rgba(250,253,255,.9)'], camino: [['rgba(70,80,100,.45)', 1.05], ['#a68f78', .66], ['rgba(245,250,255,.8)', .16]] }
  };
  const vista = (p) => VISTA[p.estilo] || VISTA.realista;
  /** Cuadrillas A–J por 1–15, para jugar dando coordenadas. */
  function cuadrillas(g, C, F, V) {
    const m = 6, w = (C - m * 2) / 10, h = (F - m * 2) / 15;
    g.strokeStyle = V.cuadrilla; g.lineWidth = .18; g.beginPath();
    for (let i = 0; i <= 10; i++) { g.moveTo(m + i * w, m); g.lineTo(m + i * w, F - m); }
    for (let j = 0; j <= 15; j++) { g.moveTo(m, m + j * h); g.lineTo(C - m, m + j * h); }
    g.stroke();
    const [color, borde] = V.letras, tam = Math.min(3, w * .42, h * .62); // en mapas chicos las letras se achican
    for (let i = 0; i < 10; i++) rotulo(g, 'ABCDEFGHIJ'[i], m + (i + .5) * w, 4, tam, 'bold', color, borde);
    for (let j = 0; j < 15; j++) rotulo(g, String(j + 1), 4.2, m + (j + .5) * h, tam, 'bold', color, borde);
  }

  /** Todo lo que va sobre el terreno: rejilla, caminos, lugares y nombres. */
  function capa(g, p, dm) {
    const V = vista(p), C = p.cols, F = p.filas, chico = Math.max(.6, Math.min(1, C / 150, F / 100)); // nombres más chicos en mapas chicos
    if (p.rejilla === 'letras') cuadrillas(g, C, F, V);
    else if (p.rejilla) {
      g.strokeStyle = V.rejilla; g.lineWidth = .14; g.beginPath();
      if (p.rejilla === 'cuad') {
        for (let x = 0; x <= C; x += 8) { g.moveTo(x, 0); g.lineTo(x, F); }
        for (let y = 0; y <= F; y += 8) { g.moveTo(0, y); g.lineTo(C, y); }
      } else {
        const R = 5, h = Math.sqrt(3) * R;
        for (let c = 0; c * R * 1.5 <= C + R; c++) for (let f = 0; f * h <= F + h; f++) {
          const cx = c * R * 1.5, cy = f * h + (c % 2 ? h / 2 : 0);
          for (let a = 0; a < 3; a++) { const u = a * Math.PI / 3, v = (a + 1) * Math.PI / 3; g.moveTo(cx + Math.cos(u) * R, cy + Math.sin(u) * R); g.lineTo(cx + Math.cos(v) * R, cy + Math.sin(v) * R); }
        }
      }
      g.stroke();
    }
    if (typeof Politica !== 'undefined') Politica.dibujar(g, p, dm);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const c of p.caminos) {
      if (c.length < 2) continue;
      trazar(g, c);
      for (const [color, ancho, guiones] of V.camino) { g.strokeStyle = color; g.lineWidth = ancho; g.setLineDash(guiones || []); g.stroke(); }
      g.setLineDash([]);
    }
    const vistos = p.lugares.filter((l) => dm || !l.oculto).sort((a, b) => a.y - b.y);
    for (const l of vistos) {
      g.globalAlpha = l.oculto ? .6 : 1;
      if (p.estilo === 'nocturno' && Pueblos.es(l)) { const R = Pueblos.radio(l) * 1.7, h = g.createRadialGradient(l.x, l.y, R * .2, l.x, l.y, R); h.addColorStop(0, 'rgba(255,186,96,.3)'); h.addColorStop(1, 'rgba(255,160,70,0)'); g.fillStyle = h; g.fillRect(l.x - R, l.y - R, R * 2, R * 2); }
      if (Pueblos.es(l)) Pueblos.dibujar(g, l, p, l.semilla3d || 1 + Math.floor(azar(Math.round(l.x * 10) + p.semilla * 7919, Math.round(l.y * 10)) * 999998));
      else {
        if (p.estilo === 'nocturno') { const R = 3.6 * tamano(l.tipo) * (l.esc || 1), h = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, R); h.addColorStop(0, 'rgba(150,180,255,.62)'); h.addColorStop(.5, 'rgba(130,160,250,.3)'); h.addColorStop(1, 'rgba(120,150,240,0)'); g.fillStyle = h; g.fillRect(l.x - R, l.y - R, R * 2, R * 2); } // claro de luna, para que no se pierda
        icono(g, l.tipo, l.x, l.y, tamano(l.tipo) * (l.esc || 1), p.estilo);
      }
    }
    g.globalAlpha = 1;
    const claro = V.texto;
    for (const t of p.textos) region(g, t, V.region, claro[1]);
    // cada nombre busca un costado libre: abajo, arriba, derecha o izquierda del ícono
    const borde = (l) => { if (Pueblos.es(l)) { const r = Pueblos.radio(l); return [r, r, r]; } const e = tamano(l.tipo) * (l.esc || 1); return [1.9 * e, 2 * e, 1.3 * e]; };
    const cajas = vistos.map((l) => { const [a, ar, ab] = borde(l); return [l.x - a * .8, l.y - ar * .8, l.x + a * .8, l.y + ab * .8, l]; });
    for (const l of vistos) {
      const nombre = l.oculto ? `${l.nombre} (secreto)` : l.nombre; if (!nombre) continue;
      const e = tamano(l.tipo), tam = (l.tipo === 'ciudad' ? 3.7 : e > 1.5 ? 3.2 : 2.8) * chico; g.font = `bold ${tam}px ${LETRA}`;
      const w = g.measureText(nombre).width / 2, al = tam * .55; let mejor = null, costo = Infinity;
      const [a, ar, ab] = borde(l);
      for (const [x, y, c] of [[l.x, l.y + ab + tam * .62, 0], [l.x, l.y - ar - tam * .5, 1], [l.x + a + w + .4, l.y, 1.5], [l.x - a - w - .4, l.y, 1.6]]) {
        let k = c; if (x - w < 2 || x + w > C - 2 || y - al < 2 || y + al > F - 3) k += 50;
        for (const b of cajas) if (b[4] !== l) { const sx = Math.min(x + w, b[2]) - Math.max(x - w, b[0]), sy = Math.min(y + al, b[3]) - Math.max(y - al, b[1]); if (sx > 0 && sy > 0) k += 4 + sx * sy; }
        if (k < costo) { costo = k; mejor = [x, y]; }
      }
      const [x, y] = mejor; cajas.push([x - w, y - al, x + w, y + al, null]);
      rotulo(g, nombre, x, y, tam, 'bold', ...claro);
    }
  }

  // ───────── Marco, título, rosa de los vientos y escala ─────────
  /** Colores del marco, la cinta del título y la rosa de los vientos. Lo que no figura sale del común. */
  const COMUN = { marco: '#2a180c', banda: '#dcc48c', filete: '#b08a48', esquina: '#3a2210', joya: '#d2a95a', cinta: ['#f8edcc', '#eedbae', '#cfb27c'], cola: '#c9a86e', pliegue: '#6c4a24', hilo: '#8a5c30', letra: '#4a1e10', rombo: '#9c3b2a', carta: 'rgba(240,226,191,.9)', claro: '#f8edcc', disco: ['rgba(250,240,212,.95)', 'rgba(228,208,160,.9)'], tinta: TINTA, puntas: ['#b8975a', '#6c4c28', '#e8d3a0', '#8a5c34', '#f6e9c8', '#4c2e18', '#d8563e', '#7e2418'], punto: HUESO, regla: TINTA, halo: TINTA, brillo: 'rgba(255,255,255,.6)' };
  const ADORNO = {
    tinta: { marco: '#1a1412', banda: '#f4ecd8', filete: '#1a1412', esquina: '#1a1412', joya: '#f4ecd8', cinta: ['#fbf6e8', '#f6eedb', '#ddd2b8'], cola: '#d8ccb0', pliegue: '#1a1412', hilo: '#1a1412', letra: '#1a1412', rombo: '#8e1f18', carta: 'rgba(250,244,230,.94)', claro: '#fbf6e8', disco: ['rgba(252,247,234,.96)', 'rgba(240,231,210,.94)'], tinta: '#1a1412', puntas: ['#cfc4aa', '#4a423a', '#f4ecd8', '#3a322c', '#fbf6e8', '#1a1412', '#b43428', '#5e1410'], punto: '#fbf6e8', regla: '#1a1412', halo: '#1a1412' },
    acuarela: { marco: '#f7f4ec', banda: '#7fb0c4', filete: '#9cc0cc', esquina: '#6fa4ba', joya: '#f6e0b0', cinta: ['#fffdf8', '#f4f1e8', '#d6e4e6'], cola: '#a4c8d2', pliegue: '#5c8fa4', hilo: '#7fb0c4', letra: '#1d4e66', rombo: '#d8825c', carta: 'rgba(255,253,248,.92)', claro: '#fffdf8', disco: ['rgba(255,253,248,.95)', 'rgba(222,236,238,.92)'], tinta: '#3a5a6a', puntas: ['#a8ccd6', '#6c9cb0', '#f2dcae', '#c89a64', '#fffdf8', '#5c8fa4', '#e88c68', '#a8502f'], punto: '#fffdf8', regla: '#5c8fa4', halo: '#3a5a6a' },
    nocturno: { marco: '#080c1e', banda: '#5c6ca4', filete: '#7c8cc4', esquina: '#101838', joya: '#c8b878', cinta: ['#2c3868', '#222c56', '#161d3e'], cola: '#1a2246', pliegue: '#0a0e22', hilo: '#8c9cd4', letra: '#ffe6ae', rombo: '#c8b878', carta: 'rgba(20,28,60,.9)', claro: '#c4d0f4', disco: ['rgba(40,52,100,.95)', 'rgba(18,24,54,.92)'], tinta: '#a4b4e8', puntas: ['#5c6ca4', '#2c3868', '#8c9cd4', '#3c4a84', '#dce4ff', '#4c5c98', '#ffd884', '#a87c30'], punto: '#dce4ff', regla: '#0a0e22', halo: '#080c1e', brillo: 'rgba(0,0,0,.6)' },
    invierno: { marco: '#24405c', banda: '#dcecf6', filete: '#a4c8e0', esquina: '#1c3650', joya: '#dcecf6', cinta: ['#ffffff', '#ebf4fa', '#bcd4e6'], cola: '#9cbcd4', pliegue: '#34587a', hilo: '#6c9cc0', letra: '#163a5c', rombo: '#3c80b4', carta: 'rgba(246,251,254,.92)', claro: '#ffffff', disco: ['rgba(252,254,255,.95)', 'rgba(208,228,242,.92)'], tinta: '#1c3650', puntas: ['#a4c4dc', '#5c84a4', '#dcecf6', '#4c7ca4', '#ffffff', '#34587a', '#4ca0d8', '#1c5484'], punto: '#ffffff', regla: '#34587a', halo: '#1c3650' }
  };
  let A = COMUN;
  function rosa(g, x, y, R) {
    g.save(); g.translate(x, y);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, R); f.addColorStop(0, A.disco[0]); f.addColorStop(1, A.disco[1]);
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 8; g.fillStyle = f; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = A.tinta; for (const [r, w] of [[R, .45], [R * .9, .14], [R * .78, .14], [R * .4, .14]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
    g.lineWidth = .14; g.beginPath(); for (let i = 0; i < 72; i++) { const a = i * TAU / 72, r = i % 6 ? R * .84 : R * .78; g.moveTo(Math.cos(a) * R * .9, Math.sin(a) * R * .9); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke();
    const punta = (a, l, w, c1, c2) => { g.save(); g.rotate(a); for (const [s, c] of [[-1, c1], [1, c2]]) { g.beginPath(); g.moveTo(0, -l); g.lineTo(s * w, -w * 1.1); g.lineTo(0, 0); g.closePath(); g.fillStyle = c; g.fill(); g.lineWidth = .12; g.stroke(); } g.restore(); };
    for (let i = 0; i < 8; i++) punta((i + .5) * TAU / 8, R * .5, R * .07, A.puntas[0], A.puntas[1]);
    for (let i = 0; i < 4; i++) punta((i + .5) * TAU / 4, R * .7, R * .12, A.puntas[2], A.puntas[3]);
    for (let i = 0; i < 4; i++) punta(i * TAU / 4, R * (i ? 1 : 1.12), R * .17, A.puntas[i ? 4 : 6], A.puntas[i ? 5 : 7]);
    g.fillStyle = '#d2a23a'; g.beginPath(); g.arc(0, 0, R * .09, 0, TAU); g.fill(); g.stroke();
    g.restore();
    for (const [l, dx, dy] of [['N', 0, -1.34], ['S', 0, 1.24], ['E', 1.24, 0], ['O', -1.26, 0]]) rotulo(g, l, x + dx * R, y + dy * R, l === 'N' ? R * .46 : R * .32, 'bold', A.punto, A.halo);
  }
  function cartela(g, titulo, cx, y) {
    let tam = 6; g.font = `bold ${tam}px ${LETRA}`; let w = g.measureText(titulo).width; if (w > 120) { tam *= 120 / w; w = 120; }
    const a = w / 2 + 7, h = 10, cinta = g.createLinearGradient(0, y, 0, y + h); cinta.addColorStop(0, A.cinta[0]); cinta.addColorStop(.55, A.cinta[1]); cinta.addColorStop(1, A.cinta[2]);
    g.lineJoin = 'round'; g.strokeStyle = A.tinta; g.lineWidth = .35;
    g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 10; g.shadowOffsetY = 3;
    for (const s of [-1, 1]) { // colas de la cinta
      g.beginPath(); g.moveTo(cx + s * (a - 3), y + 2.6); g.lineTo(cx + s * (a + 9), y + 3.4); g.lineTo(cx + s * (a + 5.5), y + 7.6); g.lineTo(cx + s * (a + 9), y + 12); g.lineTo(cx + s * (a - 3), y + 11.6); g.closePath(); g.fillStyle = A.cola; g.fill();
    }
    g.restore();
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(cx + s * (a - 3), y + 2.6); g.lineTo(cx + s * (a + 9), y + 3.4); g.lineTo(cx + s * (a + 5.5), y + 7.6); g.lineTo(cx + s * (a + 9), y + 12); g.lineTo(cx + s * (a - 3), y + 11.6); g.stroke();
      g.beginPath(); g.moveTo(cx + s * a, y + h); g.lineTo(cx + s * (a - 3.2), y + h + 1.7); g.lineTo(cx + s * (a - 3.2), y + h - .4); g.closePath(); g.fillStyle = A.pliegue; g.fill(); g.stroke();
    }
    const banda = (m) => { g.beginPath(); g.moveTo(cx - a + m, y + m); g.quadraticCurveTo(cx, y + m - 1.6, cx + a - m, y + m); g.lineTo(cx + a - m, y + h - m); g.quadraticCurveTo(cx, y + h - m - 1.6, cx - a + m, y + h - m); g.closePath(); };
    banda(0); g.fillStyle = cinta; g.fill(); g.stroke(); banda(.9); g.lineWidth = .14; g.strokeStyle = A.hilo; g.stroke();
    g.font = `bold ${tam}px ${LETRA}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = A.brillo; g.fillText(titulo, cx + .15, y + h / 2 - .35); g.fillStyle = A.letra; g.fillText(titulo, cx, y + h / 2 - .55);
    for (const s of [-1, 1]) { const x = cx + s * (w / 2 + 3.2), v = y + h / 2 - .4; g.fillStyle = A.rombo; g.beginPath(); g.moveTo(x, v - 1); g.lineTo(x + .75, v); g.lineTo(x, v + 1); g.lineTo(x - .75, v); g.closePath(); g.fill(); }
  }
  function adornos(g, p) {
    // en los mapas chicos el título, la rosa y la escala se achican para no tapar todo
    const C = p.cols, F = p.filas, k = Math.min(1, C / 150, F / 100); A = { ...COMUN, ...ADORNO[p.estilo] };
    g.save(); g.lineJoin = 'miter'; g.setLineDash([]);
    // marco: bandas claras y oscuras como las de los mapas antiguos
    g.strokeStyle = A.marco; g.lineWidth = 2.8; g.strokeRect(1.4, 1.4, C - 2.8, F - 2.8);
    g.fillStyle = A.banda; for (let x = 4, i = 0; x < C - 4; x += 8, i++) { const w = Math.min(8, C - 4 - x); if (i % 2) g.fillRect(x, 1.05, w, .75); else g.fillRect(x, F - 1.8, w, .75); }
    for (let y = 4, i = 0; y < F - 4; y += 8, i++) { const h = Math.min(8, F - 4 - y); if (i % 2) g.fillRect(1.05, y, .75, h); else g.fillRect(C - 1.8, y, .75, h); }
    g.strokeStyle = A.filete; g.lineWidth = .28; g.strokeRect(.3, .3, C - .6, F - .6); g.strokeRect(2.9, 2.9, C - 5.8, F - 5.8);
    for (const [x, y, sx, sy] of [[0, 0, 1, 1], [C, 0, -1, 1], [0, F, 1, -1], [C, F, -1, -1]]) { // cantoneras
      g.save(); g.translate(x, y); g.scale(sx, sy); if (k < 1) g.scale(.4 + .6 * k, .4 + .6 * k); g.fillStyle = A.esquina; g.strokeStyle = A.joya; g.lineWidth = .3; g.beginPath(); g.moveTo(.2, .2); g.lineTo(10, .2); g.quadraticCurveTo(8.5, 3.4, 5.4, 3.6); g.quadraticCurveTo(3.6, 3.6, 3.6, 5.4); g.quadraticCurveTo(3.4, 8.5, .2, 10); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = A.joya; g.beginPath(); g.moveTo(2.4, .9); g.lineTo(3.9, 2.4); g.lineTo(2.4, 3.9); g.lineTo(.9, 2.4); g.closePath(); g.fill(); g.restore();
    }
    if (p.titulo) { g.save(); g.translate(C / 2, 3 + 2 * k); g.scale(k, k); cartela(g, p.titulo, 0, 0); g.restore(); }
    rosa(g, C - 3 - 14 * k, F - 3 - 15 * k, 8.4 * k);
    // escala
    const ke = k === 1 ? 1 : k > .6 ? 2 / 3 : .4, largo = 30, x = 10, y = F - 11; // la barra mide 30, 20 o 12 casillas
    if (ke < 1) { g.translate(3, F - 3); g.scale(ke, ke); g.translate(-3, 3 - F); }
    g.fillStyle = A.carta; g.strokeStyle = A.tinta; g.lineWidth = .28; g.beginPath(); g.rect(x - 3, y - 5.2, largo + 8, 8.6); g.fill(); g.stroke();
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? A.claro : A.regla; g.fillRect(x + i * 5, y, 5, .7); g.fillStyle = i % 2 ? A.regla : A.claro; g.fillRect(x + i * 5, y + .7, 5, .7); }
    g.lineWidth = .2; g.strokeRect(x, y, largo, 1.4); g.fillStyle = A.tinta; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `bold 2.5px ${LETRA}`;
    for (const k of [0, .5, 1]) g.fillText(k ? `${Math.round(largo * ke * p.escala * k)}${k === 1 ? ' km' : ''}` : '0', x + largo * k - (k === 1 ? 1.4 : 0), y - 2);
    g.restore();
  }
  return { ilustrar, capa, adornos, trazar, icono, tipos: Object.keys(ICONOS) };
})();
