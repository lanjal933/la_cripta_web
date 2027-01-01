// Poblaciones vistas desde arriba: murallas, calles, techos, muelles. Todo en unidades de casilla.
// Cada una se dibuja una vez en su propio lienzo (según tipo, semilla, tamaño y costa) y después se copia.
'use strict';

const Pueblos = (() => {
  const RADIO = { ciudad: 9, castillo: 7.5, puerto: 8, pueblo: 5.5, elfica: 8, enana: 8, desierto: 8, flotante: 7 };
  const ESTILO = {
    ciudad: { suelo: '#b7a281', calle: '#d9c9a4', techos: ['#a8452f', '#b95a37', '#8f3b2c', '#c06b3e', '#5d6b86'], muro: '#d6d0c2', torre: '#8f3b2c', paso: 1.05 },
    castillo: { suelo: '#a99a7c', calle: '#cfc09c', techos: ['#7d5a44', '#8f4a34', '#6b6258', '#9a6a45'], muro: '#cfcabb', torre: '#4d6aa0', paso: 1.1 },
    puerto: { suelo: '#b9a684', calle: '#d8c8a2', techos: ['#a8552f', '#47708a', '#8f4a34', '#5b7f74'], muro: '#c9c2b2', torre: '#47708a', paso: 1.1 },
    pueblo: { suelo: '#a89a6c', calle: '#cdbb8c', techos: ['#b08a4a', '#9a7740', '#a8552f', '#c19c58'], muro: null, torre: '#8f3b2c', paso: 1.3 },
    elfica: { suelo: '#9fb59a', calle: '#e8ead8', techos: ['#dfe8e4', '#6fb0a0', '#9cc8c0', '#c9d8b0'], muro: null, torre: '#4f9a8c', paso: 1.2 },
    enana: { suelo: '#77716a', calle: '#a49d92', techos: ['#4d4a48', '#6a625a', '#7a4a34', '#5a5f66'], muro: '#9a948a', torre: '#b0632c', paso: 1.15 },
    desierto: { suelo: '#d8bc86', calle: '#eedcb0', techos: ['#e9d3a4', '#dcbd84', '#f1e1ba', '#c99c66'], muro: '#d9b77c', torre: '#3f8f9c', paso: 1.1 },
    flotante: { suelo: '#b9bfc6', calle: '#e2e4e6', techos: ['#6a78b0', '#8a6ab0', '#5d8fb0', '#d8d4cc'], muro: '#e4e0d6', torre: '#6a4fa8', paso: 1.1 }
  };
  /** Estilos que se pueden elegir encima del tipo de población. */
  const ASPECTOS = {
    gotico: { suelo: '#55525c', calle: '#807c88', techos: ['#2b2733', '#352c40', '#22252f', '#3d2430', '#2f3440'], muro: '#6d6a76', torre: '#251f30', paso: .98 },
    nordico: { suelo: '#b9bdb6', calle: '#8f8675', techos: ['#6b4a30', '#7a5636', '#55402c', '#dfe5e8', '#cfd8dc'], muro: '#7d5a3a', torre: '#dfe5e8', paso: 1.35 },
    mediterraneo: { suelo: '#d9c9a6', calle: '#efe4c8', techos: ['#c8643c', '#d57a48', '#f3ede0', '#f7f2e8', '#b9532f'], muro: '#efe8d8', torre: '#2f6fa8', paso: 1.1 },
    oriental: { suelo: '#a7a583', calle: '#d6ccab', techos: ['#9c2f28', '#b33b2e', '#2f6b5c', '#35474f'], muro: '#d9d2c0', torre: '#2f6b5c', paso: 1.35 },
    ruinas: { suelo: '#8d8a6c', calle: '#a8a287', techos: ['#7c7466', '#8a8272', '#6b6a5c', '#7a6450'], muro: '#9b9684', torre: '#6f6a58', paso: 1.15 },
    imperial: { suelo: '#cfc3a6', calle: '#efe8d6', techos: ['#c06a45', '#b85c3c', '#c97a52', '#e4dac4'], muro: '#efe9da', torre: '#b84a3a', paso: 1.25 },
    infernal: { suelo: '#3a2a2b', calle: '#c2501e', techos: ['#2c1e24', '#3c2228', '#4e2622', '#261e28'], muro: '#564246', torre: '#9a2018', paso: 1.1 },
    helada: { suelo: '#cbdde8', calle: '#eff7fb', techos: ['#8fc0dc', '#b4d9ea', '#74abd0', '#dceef6'], muro: '#b6d8ea', torre: '#4f90c4', paso: 1.15 },
    tribal: { suelo: '#a98f62', calle: '#cdb488', techos: ['#b08d4f', '#9a7a40', '#8a6a38', '#c4a05c'], muro: '#7a5a36', torre: '#9a4a2c', paso: 1.35 },
    arcana: { suelo: '#6d6894', calle: '#bdb6e4', techos: ['#4a4a9a', '#6a4ab0', '#3a6aa8', '#8a5ac0'], muro: '#d0cce6', torre: '#4a2f9a', paso: 1.15 }
  };
  const TAU = Math.PI * 2;
  const azar = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  const es = (l) => !!RADIO[l.tipo] && l.vista !== 'icono';
  const radio = (l) => Math.max(3, Math.min(30, l.tam || RADIO[l.tipo] || 6));

  const enAgua = (p, x, y) => {
    const i = Math.floor(x), j = Math.floor(y);
    return i < 0 || j < 0 || i >= p.cols || j >= p.filas || !p.bioma[j * p.cols + i];
  };
  /** Hacia dónde queda el mar más cercano; null si no hay agua a mano. */
  function rumboAlMar(p, l, r) {
    let sx = 0, sy = 0, n = 0;
    for (let k = 0; k < 24; k++) for (const d of [r * .9, r * 1.3, r * 1.8]) {
      const a = k / 24 * TAU;
      if (enAgua(p, l.x + Math.cos(a) * d, l.y + Math.sin(a) * d)) { const w = 3 - d / r; sx += Math.cos(a) * w; sy += Math.sin(a) * w; n++; }
    }
    return n > 2 ? Math.atan2(sy, sx) : null;
  }
  /** Resumen de la costa alrededor, para saber cuándo hay que volver a dibujar. */
  function huella(p, l, r) {
    let h = '';
    for (let y = -2; y <= 2; y++) { let b = 0; for (let x = -2; x <= 2; x++) b = b * 2 + (enAgua(p, l.x + x * r / 2, l.y + y * r / 2) ? 1 : 0); h += b.toString(32); }
    return h;
  }

  // ───────── Piezas ─────────
  const poli = (g, pts, color) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = color; g.fill(); };
  const disco = (g, x, y, r, color) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = color; g.fill(); };
  const tono = (hex, k) => { const n = parseInt(hex.slice(1), 16), c = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${c(n >> 16)},${c(n >> 8 & 255)},${c(n & 255)})`; };

  /** Casa a dos aguas vista desde arriba: sombra, faldón en luz, faldón en sombra y cumbrera. */
  function techo(g, x, y, a, b, giro, color) {
    g.save(); g.translate(x + .22, y + .26); g.rotate(giro); g.fillStyle = 'rgba(20,12,5,.38)'; g.fillRect(-a / 2, -b / 2, a, b); g.restore();
    g.save(); g.translate(x, y); g.rotate(giro);
    g.fillStyle = tono(color, .14); g.fillRect(-a / 2, -b / 2, a, b / 2);
    g.fillStyle = tono(color, -.22); g.fillRect(-a / 2, 0, a, b / 2);
    g.strokeStyle = tono(color, -.5); g.lineWidth = .07; g.strokeRect(-a / 2, -b / 2, a, b);
    g.beginPath(); g.moveTo(-a / 2, 0); g.lineTo(a / 2, 0); g.strokeStyle = tono(color, .35); g.lineWidth = .08; g.stroke();
    g.restore();
  }
  function cupula(g, x, y, r, color) {
    disco(g, x + r * .35, y + r * .4, r, 'rgba(20,12,5,.35)');
    const d = g.createRadialGradient(x - r * .35, y - r * .35, r * .1, x, y, r); d.addColorStop(0, tono(color, .5)); d.addColorStop(1, tono(color, -.25));
    disco(g, x, y, r, d);
  }
  /** Torre redonda con techo cónico. */
  function torre(g, x, y, r, muro, color) {
    disco(g, x + r * .45, y + r * .55, r, 'rgba(20,12,5,.4)');
    disco(g, x, y, r, muro); g.lineWidth = .09; g.strokeStyle = tono(muro, -.5); g.stroke();
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * TAU, luz = -Math.cos(a - .8) * .35;
      g.beginPath(); g.moveTo(x, y); g.arc(x, y, r * .78, a, a + TAU / 8); g.closePath(); g.fillStyle = tono(color, luz); g.fill();
    }
    disco(g, x, y, r * .14, '#e8c66a');
  }
  function muralla(g, pts, E, grosor, puertas) {
    g.lineJoin = 'round'; g.lineCap = 'butt';
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if (!a || !b) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const tramos = puertas.has(i) ? [[0, .36], [.64, 1]] : [[0, 1]];
      for (const [t0, t1] of tramos) for (const [off, w, c] of [[.3, grosor, 'rgba(20,12,5,.35)'], [0, grosor, tono(E.muro, -.5)], [0, grosor * .72, E.muro], [0, grosor * .22, tono(E.muro, -.18)]]) {
        g.beginPath(); g.moveTo(a[0] + dx * t0 + off, a[1] + dy * t0 + off); g.lineTo(a[0] + dx * t1 + off, a[1] + dy * t1 + off); g.strokeStyle = c; g.lineWidth = w; g.stroke();
      }
      if (puertas.has(i)) for (const t of [.35, .65]) torre(g, a[0] + dx * t, a[1] + dy * t, grosor * .85, E.muro, E.torre);
    }
    for (const p of pts) if (p) torre(g, p[0], p[1], grosor * 1.15, E.muro, E.torre);
  }
  function copa(g, x, y, r, color) {
    disco(g, x + r * .4, y + r * .45, r, 'rgba(15,25,8,.35)');
    disco(g, x, y, r, tono(color, -.2)); disco(g, x - r * .18, y - r * .2, r * .72, color); disco(g, x - r * .32, y - r * .36, r * .34, tono(color, .28));
  }
  function barco(g, x, y, giro, esc) {
    g.save(); g.translate(x, y); g.rotate(giro); g.scale(esc, esc);
    g.beginPath(); g.ellipse(.15, .25, 1.35, .48, 0, 0, TAU); g.fillStyle = 'rgba(8,20,30,.35)'; g.fill();
    g.beginPath(); g.moveTo(-1.2, -.38); g.quadraticCurveTo(.5, -.6, 1.4, 0); g.quadraticCurveTo(.5, .6, -1.2, .38); g.closePath(); g.fillStyle = '#6e4a2a'; g.fill(); g.strokeStyle = '#2e1c0c'; g.lineWidth = .08; g.stroke();
    for (const [m, h] of [[-.5, .65], [.3, .78]]) { g.beginPath(); g.moveTo(m, -h); g.quadraticCurveTo(m + .5, 0, m, h); g.quadraticCurveTo(m + .18, 0, m, -h); g.fillStyle = '#f2ead6'; g.fill(); g.stroke(); disco(g, m, 0, .09, '#3a2410'); }
    g.restore();
  }

  // ───────── Formas ─────────
  const FORMAS = ['redonda', 'irregular', 'alargada', 'cuadrada', 'estrella', 'doble', 'triangular', 'hexagonal', 'ovalada', 'cruz', 'trebol', 'medialuna'];
  /** Al azar salen solo las siete primeras: si se agranda esta lista, cambian las ciudades ya guardadas sin forma. */
  const AL_AZAR = 7;
  /** La elegida o, si no, una que sale de la semilla: «Otro trazado» también la cambia. */
  const formaDe = (l, semilla) => FORMAS.includes(l.forma) ? l.forma : FORMAS[Math.floor(azar(semilla * 7 + 5)() * AL_AZAR)];
  /** Puntos de la muralla alrededor del centro. */
  function contorno(F, T, R, fase, r) {
    const polar = (n, d) => Array.from({ length: n }, (_, k) => { const a = fase + k / n * TAU, q = R * d(k, a); return [Math.cos(a) * q, Math.sin(a) * q]; });
    const girar = (pts) => pts.map(([x, y]) => [x * Math.cos(fase) - y * Math.sin(fase), x * Math.sin(fase) + y * Math.cos(fase)]);
    // cada lado se parte en tramos para que haya torres intermedias
    const lados = (pts, n, ruido) => girar(pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length]; return Array.from({ length: n }, (_, k) => [(p[0] + (q[0] - p[0]) * k / n) * R * (1 + (r() - .5) * ruido), (p[1] + (q[1] - p[1]) * k / n) * R * (1 + (r() - .5) * ruido)]); }));
    if (F === 'irregular') return polar(12, () => .6 + r() * .62);
    if (F === 'cuadrada') return lados([[.9, .9], [-.9, .9], [-.9, -.9], [.9, -.9]], 3, .02);
    if (F === 'alargada') return lados([[1.45, .34], [.9, .66], [-.9, .66], [-1.45, .34], [-1.45, -.34], [-.9, -.66], [.9, -.66], [1.45, -.34]], 1, .08);
    if (F === 'triangular') return lados([[1.35, 0], [-.68, 1.17], [-.68, -1.17]], 3, .06);
    if (F === 'hexagonal') return lados(Array.from({ length: 6 }, (_, k) => [Math.cos(k / 6 * TAU) * 1.12, Math.sin(k / 6 * TAU) * 1.12]), 2, .02);
    if (F === 'ovalada') return polar(14, (k) => { const a = k / 14 * TAU; return 1 / Math.hypot(Math.cos(a) / 1.38, Math.sin(a) / .76) * (.97 + r() * .06); });
    if (F === 'cruz') return lados([[1.35, .5], [.5, .5], [.5, 1.35], [-.5, 1.35], [-.5, .5], [-1.35, .5], [-1.35, -.5], [-.5, -.5], [-.5, -1.35], [.5, -1.35], [.5, -.5], [1.35, -.5]], 1, .02);
    if (F === 'trebol') return polar(24, (k) => .66 + .62 * Math.abs(Math.cos(k / 24 * TAU * 1.5)));
    if (F === 'medialuna') return girar([...Array.from({ length: 10 }, (_, k) => { const a = -Math.PI / 2 + k / 9 * Math.PI; return [(Math.cos(a) * 1.5 - .5) * R, Math.sin(a) * 1.28 * R]; }), [-.5 * R, .62 * R], [-.34 * R, 0], [-.5 * R, -.62 * R]]);
    if (F === 'estrella') { const n = T === 'enana' ? 5 : 5 + Math.floor(r() * 2); return polar(n * 2, (k) => k % 2 ? .8 : 1.32); }
    if (F === 'doble') return polar(22, (k) => { const a = k / 22 * TAU; return Math.max(...[-.66, .66].map((c) => { const u = c * Math.cos(a); return u + Math.sqrt(Math.max(0, u * u - c * c + .74 * .74)); })); });
    return polar(T === 'enana' ? 8 : T === 'castillo' ? 7 : 11, () => T === 'enana' ? 1 : .9 + r() * .18);
  }
  /** Hasta dónde llega el contorno en cada dirección. */
  function radial(pts) {
    return (a) => {
      const dx = Math.cos(a), dy = Math.sin(a); let lejos = 0;
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length], ex = x2 - x1, ey = y2 - y1, den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = (x1 * ey - y1 * ex) / den, u = (x1 * dy - y1 * dx) / den;
        if (t > lejos && u >= -1e-6 && u <= 1 + 1e-6) lejos = t;
      }
      return lejos;
    };
  }

  // ───────── Piezas de cada estilo ─────────
  /** Techo a dos aguas muy empinado: cumbrera marcada y sombra larga. */
  function empinado(g, x, y, a, b, giro, color) {
    g.save(); g.translate(x + .34, y + .42); g.rotate(giro); poli(g, [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]], 'rgba(8,6,14,.5)'); g.restore();
    g.save(); g.translate(x, y); g.rotate(giro);
    g.fillStyle = tono(color, .26); g.fillRect(-a / 2, -b / 2, a, b / 2); g.fillStyle = tono(color, -.4); g.fillRect(-a / 2, 0, a, b / 2);
    g.strokeStyle = '#100d16'; g.lineWidth = .08; g.strokeRect(-a / 2, -b / 2, a, b);
    g.beginPath(); g.moveTo(-a / 2 - .08, 0); g.lineTo(a / 2 + .08, 0); g.strokeStyle = '#a9a3b8'; g.lineWidth = .07; g.stroke();
    g.restore();
  }
  /** Aguja vista desde arriba: pirámide de cuatro caras con sombra muy larga. */
  function aguja(g, x, y, r, E) {
    poli(g, [[x - r * .5, y + r * .5], [x + r * 2.4, y + r * 2.8], [x + r * .5, y - r * .5]], 'rgba(8,6,14,.42)');
    const p = [[x - r, y], [x, y - r], [x + r, y], [x, y + r]];
    p.forEach((q, i) => poli(g, [[x, y], q, p[(i + 1) % 4]], tono(E.torre, [.38, .1, -.4, -.12][i])));
    disco(g, x, y, r * .13, '#d9c98f');
  }
  /** La catedral de la plaza, el cementerio y los faroles. */
  function gotica(g, r, R, plaza, E, rad) {
    const s = Math.max(.7, plaza / 1.75), piedra = '#b4afc0';
    g.save(); g.scale(s, s);
    g.fillStyle = 'rgba(8,6,14,.5)'; g.fillRect(-1, -1.9, 2.9, 5); g.fillRect(-2, -.5, 5, 1.7);
    // contrafuertes
    g.strokeStyle = piedra; g.lineWidth = .2; for (const y of [-1.7, -1.2, .9, 1.5, 2.1]) { g.beginPath(); g.moveTo(-1.35, y); g.lineTo(1.35, y); g.stroke(); }
    empinado(g, 0, .25, 4.4, 1.5, Math.PI / 2, '#584a78'); empinado(g, 0, -.15, 3.8, 1.2, 0, '#584a78');
    disco(g, 0, -2.2, .72, '#584a78');
    for (const x of [-.85, .85]) aguja(g, x, 2.35, .62, E);
    aguja(g, 0, -.15, .55, E);
    disco(g, 0, 1.75, .36, '#1a1522'); disco(g, 0, 1.75, .26, '#b0446c'); disco(g, 0, 1.75, .1, '#f0d597');
    g.restore();
    // cementerio, fuera de las calles del centro
    const a = r() * TAU, cx = Math.cos(a) * rad(a) * .68, cy = Math.sin(a) * rad(a) * .68;
    disco(g, cx, cy, R * .17, '#454c3e');
    g.fillStyle = '#c3bfc9'; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x * x + y * y <= 5 && r() < .8) { const px = cx + x * R * .055, py = cy + y * R * .06; g.fillRect(px - .06, py - .18, .12, .36); g.fillRect(px - .14, py - .1, .28, .1); }
    for (let k = 0; k < 16; k++) { const b = r() * TAU, d = rad(b) * (.4 + r() * .45), x = Math.cos(b) * d, y = Math.sin(b) * d, luz = g.createRadialGradient(x, y, 0, x, y, .75); luz.addColorStop(0, 'rgba(255,196,96,.95)'); luz.addColorStop(1, 'rgba(255,150,40,0)'); disco(g, x, y, .55, luz); }
  }
  /** Techo de pagoda: cuadrado a cuatro aguas con las puntas levantadas, en uno o varios pisos. */
  function pagoda(g, x, y, a, giro, color, pisos) {
    g.save(); g.translate(x + .3, y + .36); g.rotate(giro); g.fillStyle = 'rgba(20,12,5,.38)'; g.fillRect(-a / 2, -a / 2, a, a); g.restore();
    g.save(); g.translate(x, y); g.rotate(giro);
    for (let n = 0; n < pisos; n++) {
      const m = a / 2 * (1 - n * .24), p = [[-m, -m], [m, -m], [m, m], [-m, m]];
      p.forEach((q, i) => poli(g, [[0, 0], q, p[(i + 1) % 4]], tono(color, [.24, -.1, -.3, .04][i])));
      g.strokeStyle = '#e0c070'; g.lineWidth = .06 + a * .012; g.beginPath(); for (const [u, v] of p) { g.moveTo(0, 0); g.lineTo(u * 1.14, v * 1.14); } g.stroke();
    }
    disco(g, 0, 0, a * .07, '#e8c66a'); g.restore();
  }
  /** Casa sin techo: paredes rotas y escombro adentro. */
  function derruida(g, x, y, a, b, giro, color, k) {
    g.save(); g.translate(x, y); g.rotate(giro);
    g.fillStyle = 'rgba(30,24,16,.45)'; g.fillRect(-a / 2, -b / 2, a, b);
    if (k > .6) { g.fillStyle = color; g.fillRect(-a / 2, -b / 2, a * .55, b / 2); }
    g.strokeStyle = '#b6b09c'; g.lineWidth = .13; g.beginPath(); g.moveTo(-a / 2, b / 2); g.lineTo(-a / 2, -b / 2); g.lineTo(a / 2 * k, -b / 2); g.moveTo(a / 2, -b / 4); g.lineTo(a / 2, b / 2); g.lineTo(-a / 4, b / 2); g.stroke();
    disco(g, a * (k - .5) * .6, b * .1, .1, '#8d8776'); g.restore();
  }

  /** Casa romana: techo en anillo alrededor de un patio con estanque. */
  function domus(g, x, y, a, giro, color) {
    techo(g, x, y, a, a * .84, giro, color);
    g.save(); g.translate(x, y); g.rotate(giro); g.fillStyle = '#e9dfc6'; g.fillRect(-a * .2, -a * .17, a * .4, a * .34); g.fillStyle = '#5fa3b4'; g.fillRect(-a * .09, -a * .07, a * .18, a * .14); g.restore();
  }
  /** Choza redonda con techo de paja. */
  function choza(g, x, y, r, color) {
    disco(g, x + r * .4, y + r * .45, r, 'rgba(20,12,5,.38)'); disco(g, x, y, r, tono(color, -.2)); disco(g, x - r * .12, y - r * .14, r * .8, tono(color, .14));
    g.strokeStyle = tono(color, -.45); g.lineWidth = .05; g.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; g.moveTo(x + Math.cos(a) * r * .22, y + Math.sin(a) * r * .22); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.stroke(); disco(g, x, y, r * .17, '#3c2814');
  }
  /** Prisma de hielo visto desde arriba. */
  function prisma(g, x, y, r, giro, color) {
    const p = Array.from({ length: 6 }, (_, k) => [x + Math.cos(giro + k / 6 * TAU) * r, y + Math.sin(giro + k / 6 * TAU) * r]);
    poli(g, p.map(([u, v]) => [u + r * .5, v + r * .6]), 'rgba(20,50,80,.3)');
    p.forEach((q, i) => poli(g, [[x, y], q, p[(i + 1) % 6]], tono(color, [.45, -.05, -.25, -.12, .2, .6][i])));
  }
  /** Edificio principal de los estilos imperial, infernal, helada, tribal y arcana. */
  function principal(g, G, plaza, fase, E) {
    const vuelta = (n, fn) => { for (let k = 0; k < n; k++) { const a = fase + k / n * TAU; fn(Math.cos(a), Math.sin(a), a, k); } };
    if (G === 'imperial') { // anfiteatro con gradas
      g.save(); g.rotate(fase); for (const [k, c] of [[1, 'rgba(20,12,5,.35)'], [1, '#d9cfb8'], [.86, '#b7a98a'], [.76, '#e8dfca'], [.64, '#b7a98a'], [.54, '#dcc48c']]) { const s = c[0] === 'r' ? .35 : 0; g.beginPath(); g.ellipse(s, s, plaza * k, plaza * k * .78, 0, 0, TAU); g.fillStyle = c; g.fill(); }
      g.strokeStyle = '#8f8062'; g.lineWidth = .06; g.beginPath(); for (let k = 0; k < 28; k++) { const a = k / 28 * TAU; g.moveTo(Math.cos(a) * plaza * .56, Math.sin(a) * plaza * .44); g.lineTo(Math.cos(a) * plaza, Math.sin(a) * plaza * .78); } g.stroke(); g.restore();
    } else if (G === 'infernal') { // pozo de lava con púas
      const l = g.createRadialGradient(0, 0, 0, 0, 0, plaza); l.addColorStop(0, '#fff0a0'); l.addColorStop(.35, '#ffb02c'); l.addColorStop(.75, '#e2481a'); l.addColorStop(1, '#4a1a14'); disco(g, 0, 0, plaza * .95, '#1c1216'); disco(g, 0, 0, plaza * .78, l);
      vuelta(8, (c, s) => aguja(g, c * plaza * .95, s * plaza * .95, plaza * .24, E));
    } else if (G === 'helada') { // palacio de cristal
      vuelta(6, (c, s, a) => prisma(g, c * plaza * .68, s * plaza * .68, plaza * .27, a, '#8fc8e6')); prisma(g, 0, 0, plaza * .55, fase, '#5fa8d8'); disco(g, 0, 0, plaza * .09, '#ffffff');
    } else if (G === 'tribal') { // fogata, tótems y casa larga
      techo(g, 0, -plaza * .62, plaza * 1.5, plaza * .5, 0, '#9a7a40'); vuelta(7, (c, s, a, k) => { const x = c * plaza * .62, y = plaza * .3 + s * plaza * .5; disco(g, x + .1, y + .12, .2, 'rgba(20,12,5,.4)'); disco(g, x, y, .18, ['#b8402c', '#e0b040', '#3f8a7a'][k % 3]); });
      const f = g.createRadialGradient(0, plaza * .3, 0, 0, plaza * .3, plaza * .42); f.addColorStop(0, '#fff2b0'); f.addColorStop(.35, '#ff9a30'); f.addColorStop(1, 'rgba(255,90,20,0)'); disco(g, 0, plaza * .3, plaza * .42, f);
    } else { // círculo mágico y torre
      const h = g.createRadialGradient(0, 0, 0, 0, 0, plaza); h.addColorStop(0, 'rgba(160,240,255,.85)'); h.addColorStop(1, 'rgba(120,90,230,.25)'); disco(g, 0, 0, plaza * .98, '#3a3270'); disco(g, 0, 0, plaza * .95, h);
      g.strokeStyle = '#e8dcff'; g.lineWidth = .1; for (const k of [.92, .74]) { g.beginPath(); g.arc(0, 0, plaza * k, 0, TAU); g.stroke(); }
      g.beginPath(); for (let k = 0; k <= 5; k++) { const a = fase + k * 2 / 5 * TAU; g.lineTo(Math.cos(a) * plaza * .74, Math.sin(a) * plaza * .74); } g.stroke(); vuelta(5, (c, s) => cupula(g, c * plaza * .83, s * plaza * .83, plaza * .13, '#8fe0f0')); torre(g, 0, 0, plaza * .32, E.muro, E.torre);
    }
  }

  // ───────── Una población entera, centrada en (0,0) ─────────
  function armar(g, l, p, R, semilla) {
    // opciones de cada ciudad (l.op): lo que no está puesto queda como lo decide el tipo y el estilo
    const op = l.op || {}, cuantas = op.casas == null ? 1 : Math.max(0, Math.min(200, op.casas)) / 100;
    const extra = azar(semilla * 17 + 5); // azar aparte, para que un cambio no desordene todo lo demás
    const oculto = (si, dibujo) => { g.save(); if (si) g.globalAlpha = 0; dibujo(); g.restore(); };
    const r = azar(semilla * 31 + l.tipo.length), G = ASPECTOS[l.estilo] ? l.estilo : '', E = ASPECTOS[G] || ESTILO[l.tipo], T = l.tipo;
    const mar = T === 'flotante' ? null : rumboAlMar(p, l, R);
    const mojado = (x, y) => T !== 'flotante' && enAgua(p, l.x + x, l.y + y);
    const F = formaDe(l, semilla), fase = r() * TAU, borde = contorno(F, T, R, fase, r), rad = radial(borde);
    const damero = op.calles === 'damero' || op.calles !== 'radial' && (F === 'cuadrada' || F === 'alargada' || F === 'cruz');
    const calles = damero ? [0, 1, 2, 3].map((k) => fase + k * TAU / 4) : Array.from({ length: 4 + Math.floor(r() * 2) }, (_, k) => fase + k / 5 * TAU + (r() - .5) * .35);

    // chacras alrededor: por defecto solo en pueblos y ciudades
    const chacra = (az, pintar) => {
      const a = az() * TAU, d = Math.min(R * 1.72, rad(a) + R * (.18 + az() * .4)), x = Math.cos(a) * d, y = Math.sin(a) * d, w = 2 + az() * 1.8, h = 1.4 + az() * 1.2;
      if (mojado(x, y) || mojado(x + w / 2, y + h / 2) || mojado(x - w / 2, y - h / 2)) return;
      const c = ['#c9b04e', '#a8a244', '#8f7a3c', '#b9c060'][Math.floor(az() * 4)];
      if (!pintar) return;
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.fillRect(-w / 2, -h / 2, w, h); g.strokeStyle = tono(c, -.3); g.lineWidth = .09;
      for (let s = -h / 2 + .25; s < h / 2; s += .32) { g.beginPath(); g.moveTo(-w / 2, s); g.lineTo(w / 2, s); g.stroke(); }
      g.strokeStyle = '#6a5428'; g.strokeRect(-w / 2, -h / 2, w, h); g.restore();
    };
    const deCampo = T === 'pueblo' || T === 'ciudad';
    if (deCampo) for (let k = 0; k < 14; k++) chacra(r, op.campos !== 'no');
    if (T !== 'flotante' && op.campos && op.campos !== 'no') {
      const mas = op.campos === 'muchos' ? Math.round(R * 4) : deCampo ? 0 : 14;
      for (let k = 0; k < mas; k++) chacra(extra, true);
    }

    if (T === 'flotante') {
      const roca = borde.map(([x, y]) => [x * 1.14, y * 1.14]);
      poli(g, roca.map(([x, y]) => [x + 2.2, y + 2.8]), 'rgba(6,12,22,.3)');
      poli(g, roca, '#6d6258'); poli(g, borde.map(([x, y]) => [x * 1.05, y * 1.05]), '#93a670');
    }
    poli(g, borde.map(([x, y]) => [x * 1.02, y * 1.02]), E.suelo);
    // el suelo no pisa el mar
    if (T !== 'flotante') {
      g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
      for (let y = Math.floor(-R * 1.6); y <= R * 1.6; y++) for (let x = Math.floor(-R * 1.6); x <= R * 1.6; x++)
        if (Math.hypot(x, y) < R * 1.6 && mojado(x + .5, y + .5)) disco(g, x + .5, y + .5, .72, '#000');
      g.restore();
    }

    // calles: desde la plaza hacia afuera y, adentro, anillo o damero según la forma
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = E.calle;
    const plaza = G === 'gotico' ? R * .32 : T === 'pueblo' ? R * .2 : R * .22;
    for (const a of calles) {
      const fin = rad(a) * 1.1;
      g.lineWidth = .7; g.beginPath(); g.moveTo(0, 0);
      if (!mojado(Math.cos(a) * fin, Math.sin(a) * fin)) { g.lineTo(Math.cos(a) * fin, Math.sin(a) * fin); g.stroke(); }
    }
    const paso = E.paso / Math.sqrt(Math.max(1, cuantas)), cf = Math.cos(fase), sf = Math.sin(fase), manzana = paso * 3;
    const dentro = (x, y, k) => Math.hypot(x, y) < rad(Math.atan2(y, x)) * k;
    if (damero) {
      g.lineWidth = .4;
      g.save(); g.beginPath(); borde.forEach(([x, y], i) => i ? g.lineTo(x * .93, y * .93) : g.moveTo(x * .93, y * .93)); g.closePath(); g.clip(); g.rotate(fase);
      for (let k = -R * 2; k <= R * 2; k += manzana) { g.beginPath(); g.moveTo(-R * 2, k + manzana / 2); g.lineTo(R * 2, k + manzana / 2); g.moveTo(k + manzana / 2, -R * 2); g.lineTo(k + manzana / 2, R * 2); g.stroke(); }
      g.restore();
    } else if (T !== 'pueblo') {
      g.lineWidth = .45; g.beginPath(); borde.forEach(([x, y], i) => i ? g.lineTo(x * .58, y * .58) : g.moveTo(x * .58, y * .58)); g.closePath(); g.stroke();
    }
    disco(g, 0, 0, plaza, E.calle);
    // foso de la ciudad gótica
    if ((op.foso ? op.foso === 'si' : G === 'gotico') && T !== 'flotante') {
      g.lineJoin = 'round'; g.beginPath(); borde.forEach(([x, y], i) => i ? g.lineTo(x * 1.1, y * 1.1) : g.moveTo(x * 1.1, y * 1.1)); g.closePath();
      g.strokeStyle = 'rgba(18,22,34,.75)'; g.lineWidth = .9; g.stroke();
      for (const a of calles) { g.strokeStyle = E.calle; g.lineWidth = .7; g.beginPath(); g.moveTo(Math.cos(a) * rad(a) * .9, Math.sin(a) * rad(a) * .9); const fin = rad(a) * 1.22; if (!mojado(Math.cos(a) * fin, Math.sin(a) * fin)) { g.lineTo(Math.cos(a) * fin, Math.sin(a) * fin); g.stroke(); } }
    }

    // casas
    const poner = (x, y, orientacion) => {
        if (mojado(x, y)) return;
        // las casas que sobran se dibujan invisibles: las que quedan no cambian de lugar ni de color
        const falta = cuantas < 1 && extra() >= cuantas;
        g.globalAlpha = falta ? 0 : 1;
        if (r() < (T === 'pueblo' ? .45 : T === 'elfica' ? .3 : .06) / Math.max(1, cuantas)) {
          if (op.arboles === 'no') g.globalAlpha = 0; if (T === 'elfica' || r() < .35) copa(g, x, y, .35 + r() * .35, T === 'elfica' ? ['#5f9a54', '#7fae62', '#a8bc6a'][Math.floor(r() * 3)] : '#5c8a3e'); return; }
        const color = E.techos[Math.floor(r() * E.techos.length)], giro = orientacion + (r() - .5) * .2;
        if (G === 'gotico') { if (r() < .05) aguja(g, x, y, .42, E); else empinado(g, x, y, .85 + r() * .35, .46 + r() * .12, giro + (r() < .3 ? Math.PI / 2 : 0), color); }
        else if (G === 'nordico') techo(g, x, y, 1.15 + r() * .35, .55, giro, color);
        else if (G === 'mediterraneo') { if (r() < .14) cupula(g, x, y, .34 + r() * .18, '#2f6fa8'); else techo(g, x, y, .75 + r() * .35, .6 + r() * .2, giro, color); }
        else if (G === 'oriental') pagoda(g, x, y, .82 + r() * .25, giro, color, 1);
        else if (G === 'imperial') { if (r() < .5) domus(g, x, y, 1 + r() * .2, giro, color); else techo(g, x, y, .8 + r() * .3, .55 + r() * .15, giro, color); }
        else if (G === 'infernal') { if (r() < .1) aguja(g, x, y, .5, E); else empinado(g, x, y, .8 + r() * .35, .55 + r() * .15, giro + (r() < .3 ? Math.PI / 2 : 0), color); }
        else if (G === 'helada') { if (r() < .4) prisma(g, x, y, .42 + r() * .2, r() * 3, color); else cupula(g, x, y, .36 + r() * .18, '#eaf5fa'); }
        else if (G === 'tribal') choza(g, x, y, .42 + r() * .2, color);
        else if (G === 'arcana') { if (r() < .3) cupula(g, x, y, .36 + r() * .2, color); else if (r() < .15) torre(g, x, y, .38, E.muro, color); else techo(g, x, y, .75 + r() * .3, .55 + r() * .15, giro, color); }
        else if (G === 'ruinas') { if (r() < .25) copa(g, x, y, .3 + r() * .35, '#5f7a42'); else derruida(g, x, y, .75 + r() * .3, .55 + r() * .2, giro, color, r()); }
        else if (T === 'elfica') { if (r() < .55) cupula(g, x, y, .38 + r() * .22, color); else techo(g, x, y, .95, .5, giro, color); }
        else if (T === 'desierto') { if (r() < .22) cupula(g, x, y, .36 + r() * .2, color); else techo(g, x, y, .75 + r() * .3, .65 + r() * .2, giro, color); }
        else techo(g, x, y, .7 + r() * .35, .52 + r() * .2, giro, color);
    };
    g.save();
    if (damero) {
      // manzanas: casas alineadas, dejando libres las calles y la plaza
      const libre = (v) => Math.abs((((v - manzana / 2) % manzana) + manzana) % manzana - manzana / 2) > manzana / 2 - .4;
      for (let v = -R * 1.6; v <= R * 1.6; v += paso * .66) for (let u = -R * 1.6; u <= R * 1.6; u += paso * .8) {
        if (libre(u) || libre(v) || Math.abs(u) < .55 || Math.abs(v) < .55) continue;
        const x = u * cf - v * sf, y = u * sf + v * cf;
        if (Math.hypot(x, y) > plaza + .5 && dentro(x, y, .9)) poner(x, y, fase);
      }
    } else {
      // anillos que siguen la forma del contorno
      for (let d = plaza + paso * .6; d < R * .87; d += paso) {
        const f = d / R, n = Math.floor(TAU * d / (paso * 1.08));
        for (let k = 0; k < n; k++) {
          const a = k / n * TAU + d, q = Math.max(plaza + paso * .6, f * rad(a)), x = Math.cos(a) * q + (r() - .5) * .25, y = Math.sin(a) * q + (r() - .5) * .25;
          if (calles.some((c) => Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) * q < .8)) continue;
          if (T !== 'pueblo' && Math.abs(q - rad(a) * .58) < .55) continue;
          poner(x, y, a + Math.PI / 2);
        }
      }
    }

    g.restore();
    if (op.arboles === 'muchos') for (let k = 0; k < R * R * .9; k++) {
      const a = extra() * TAU, d = Math.sqrt(extra()) * R * 1.25, x = Math.cos(a) * d, y = Math.sin(a) * d;
      if (d > plaza + .6 && !mojado(x, y)) copa(g, x, y, .25 + extra() * .4, ['#4f8a48', '#6fa055', '#8aa84e'][k % 3]);
    }

    // el edificio principal
    if (op.centro === 'no') { /* solo la plaza */ }
    else if (G === 'gotico') gotica(g, r, R, plaza, E, rad);
    else if (G === 'oriental') { disco(g, 0, 0, plaza * .95, E.calle); pagoda(g, 0, 0, plaza * 1.15, 0, '#9c2f28', 3); for (let k = 0; k < 6; k++) { const a = fase + k / 6 * TAU; copa(g, Math.cos(a) * plaza, Math.sin(a) * plaza, .4, '#d98aa6'); } }
    else if (G === 'nordico') { techo(g, 0, 0, plaza * 1.9, plaza * .8, .15, '#6b4a30'); techo(g, 0, 0, plaza * 1.7, plaza * .18, .15, '#dfe5e8'); disco(g, plaza * .2, plaza * .75, .35, 'rgba(255,150,50,.9)'); }
    else if (G === 'mediterraneo') { g.fillStyle = '#f3ede0'; g.fillRect(-plaza * .55, -plaza * .45, plaza * 1.1, plaza * .9); cupula(g, 0, 0, plaza * .42, '#2f6fa8'); torre(g, plaza * .65, -plaza * .5, .5, '#f3ede0', '#2f6fa8'); }
    else if (G === 'ruinas') { for (let k = 0; k < 9; k++) { const a = fase + k / 9 * TAU; if (r() < .75) torre(g, Math.cos(a) * plaza * .8, Math.sin(a) * plaza * .8, .3, '#b0ab98', '#8d8a78'); } copa(g, 0, 0, plaza * .35, '#55703c'); }
    else if (['imperial', 'infernal', 'helada', 'tribal', 'arcana'].includes(G)) principal(g, G, plaza, fase, E);
    else if (T === 'castillo' || T === 'enana') {
      const s = R * .26;
      g.fillStyle = 'rgba(20,12,5,.4)'; g.fillRect(-s + .5, -s + .6, s * 2, s * 2);
      g.fillStyle = E.muro; g.fillRect(-s, -s, s * 2, s * 2); g.strokeStyle = tono(E.muro, -.5); g.lineWidth = .18; g.strokeRect(-s, -s, s * 2, s * 2);
      techo(g, 0, 0, s * 1.35, s * 1.1, 0, T === 'enana' ? '#7a4a34' : '#4d6aa0');
      for (const [x, y] of [[-s, -s], [s, -s], [s, s], [-s, s]]) torre(g, x, y, s * .36, E.muro, E.torre);
      if (T === 'enana') for (let k = 0; k < 5; k++) { const a = r() * TAU, d = R * (.4 + r() * .3), x = Math.cos(a) * d, y = Math.sin(a) * d, br = g.createRadialGradient(x, y, 0, x, y, .9); br.addColorStop(0, 'rgba(255,190,80,.95)'); br.addColorStop(1, 'rgba(255,120,30,0)'); disco(g, x, y, .9, br); }
    } else if (T === 'ciudad' || T === 'pueblo' || T === 'puerto') {
      const s = T === 'ciudad' ? 1.25 : .85;
      techo(g, 0, -plaza * .15, 2.4 * s, 1 * s, 0, E.techos[0]); techo(g, .3 * s, -plaza * .15, 2 * s, .8 * s, Math.PI / 2, E.techos[0]);
      torre(g, -1.35 * s, -plaza * .15, .48 * s, '#d6d0c2', E.torre);
      for (let k = 0; k < 7; k++) { const x = (r() - .5) * plaza * 1.5, y = plaza * .3 + r() * plaza * .45; g.fillStyle = ['#d8584a', '#e4b84a', '#4d8fb0', '#f0e6cc'][k % 4]; g.fillRect(x, y, .45, .35); }
      disco(g, plaza * .55, -plaza * .5, .28, '#6fb0c8');
    } else if (T === 'elfica') {
      disco(g, 0, 0, plaza * .95, '#dfe8d8'); copa(g, 0, 0, plaza * .75, '#6fae6a');
      for (let k = 0; k < 5; k++) { const a = fase + k / 5 * TAU; torre(g, Math.cos(a) * plaza, Math.sin(a) * plaza, .45, '#f2f4ee', E.torre); }
    } else if (T === 'desierto') {
      g.beginPath(); g.ellipse(0, plaza * .25, plaza * .65, plaza * .45, .4, 0, TAU); g.fillStyle = '#4fa6b0'; g.fill();
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + r(); copa(g, Math.cos(a) * plaza * .85, plaza * .25 + Math.sin(a) * plaza * .65, .34, '#6f9a3e'); }
      cupula(g, 0, -plaza * .7, plaza * .55, '#3f8f9c');
    } else if (T === 'flotante') {
      torre(g, 0, 0, R * .17, '#e4e0d6', E.torre);
      for (let k = 0; k < 4; k++) { const a = fase + k / 4 * TAU, x = Math.cos(a) * plaza, y = Math.sin(a) * plaza; cupula(g, x, y, .55, '#8fd8e8'); }
    }

    const conMuro = op.muralla === 'no' ? false : op.muralla === 'si' || !!E.muro;
    const M = E.muro ? E : { ...E, muro: '#cfc8b8', torre: E.torre || '#8d5a3c' };
    if (conMuro && T !== 'flotante') {
      const pts = borde.map(([x, y]) => (mojado(x, y) || G === 'ruinas' && r() < .3 ? null : [x, y])), puertas = new Set();
      for (const a of calles) { let mejor = 0, dif = 9; borde.forEach((q, i) => { const s = borde[(i + 1) % borde.length], m = Math.atan2(q[1] + s[1], q[0] + s[0]), d = Math.abs(Math.atan2(Math.sin(a - m), Math.cos(a - m))); if (d < dif) { dif = d; mejor = i; } }); puertas.add(mejor); }
      muralla(g, pts, M, T === 'enana' || G === 'gotico' ? .95 : .7, puertas);
      if (G === 'gotico') for (const q of pts) if (q) aguja(g, q[0], q[1], 1.05, M);
    } else if (conMuro) muralla(g, borde, M, .55, new Set());

    // muelles y barcos hacia el mar
    if (mar !== null && op.muelles !== 'no' && (op.muelles === 'si' || T === 'puerto' || T === 'ciudad' && R > 6)) {
      for (const [lado, n] of [[-.32, 0], [0, 1], [.32, 2]]) {
        if (T !== 'puerto' && n !== 1) continue;
        const a = mar + lado, ux = Math.cos(a), uy = Math.sin(a);
        let d = R * .45; while (d < R * 1.9 && !mojado(ux * d, uy * d)) d += .25;
        if (d >= R * 1.9) continue;
        const largo = T === 'puerto' ? 3.4 + r() * 1.4 : 2.2, x0 = ux * (d - .9), y0 = uy * (d - .9), x1 = ux * (d + largo), y1 = uy * (d + largo);
        g.lineCap = 'butt';
        for (const [off, w, c] of [[.3, .9, 'rgba(8,20,30,.4)'], [0, .9, '#5a3c20'], [0, .62, '#a87d4e']]) { g.beginPath(); g.moveTo(x0 + off, y0 + off); g.lineTo(x1 + off, y1 + off); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
        g.strokeStyle = 'rgba(60,36,14,.6)'; g.lineWidth = .06;
        for (let s = .3; s < largo + .9; s += .35) { const x = x0 + ux * s, y = y0 + uy * s; g.beginPath(); g.moveTo(x - uy * .3, y + ux * .3); g.lineTo(x + uy * .3, y - ux * .3); g.stroke(); }
        barco(g, x1 - ux * .4 - uy * 1.15, y1 - uy * .4 + ux * 1.15, a, T === 'puerto' ? .9 + r() * .3 : .75);
      }
    }
  }

  const hechos = new Map(), FINO = 24;
  function sello(l, p, semilla) {
    const R = radio(l), clave = [l.tipo, l.estilo || '', l.forma || '', semilla, R, JSON.stringify(l.op || ''), p.estilo, huella(p, l, R), Math.round(l.x), Math.round(l.y)].join('|');
    let c = hechos.get(clave);
    if (c) return c;
    const lado = Math.ceil(R * 3.6 + 6), q = Math.min(FINO, 1100 / lado);
    c = document.createElement('canvas'); c.width = c.height = Math.round(lado * q);
    const g = c.getContext('2d'); g.scale(q, q); g.translate(lado / 2, lado / 2);
    armar(g, l, p, R, semilla);
    if (p.estilo === 'pergamino') {
      const s = document.createElement('canvas'); s.width = s.height = c.width;
      const d = s.getContext('2d'); d.filter = 'sepia(.75) saturate(.85) brightness(1.04)'; d.drawImage(c, 0, 0); c = s;
    } else Tono.virar(c, p.estilo === 'invierno' ? 'nevada' : p.estilo);
    if (p.estilo === 'nocturno') { // ventanas encendidas, solo donde hay algo construido
      const r = azar(semilla + 9); g.globalCompositeOperation = 'source-atop';
      for (let k = 0; k < R * R * .9; k++) {
        const a = r() * TAU, d = Math.sqrt(r()) * R * .95, x = Math.cos(a) * d, y = Math.sin(a) * d, t = .45 + r() * .5;
        if (l.tipo !== 'flotante' && enAgua(p, l.x + x, l.y + y)) continue;
        const h = g.createRadialGradient(x, y, 0, x, y, t); h.addColorStop(0, 'rgba(255,226,150,.95)'); h.addColorStop(.3, 'rgba(255,176,84,.5)'); h.addColorStop(1, 'rgba(255,140,50,0)'); disco(g, x, y, t, h);
      }
    }
    c.lado = lado;
    if (hechos.size > 80) hechos.delete(hechos.keys().next().value);
    hechos.set(clave, c);
    return c;
  }
  function dibujar(g, l, p, semilla) { const c = sello(l, p, semilla); g.drawImage(c, l.x - c.lado / 2, l.y - c.lado / 2, c.lado, c.lado); }

  return { es, radio, dibujar, ASPECTOS: Object.keys(ASPECTOS), FORMAS };
})();
