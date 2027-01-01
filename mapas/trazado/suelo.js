// Terreno, zonas, ríos, calles y murallas del creador de ciudades. Cada estilo elige su forma de dibujarlos.
'use strict';
const ZONAS = {
  plaza: 'Plaza empedrada', patio: 'Patio de piedra', parque: 'Parque', jardin: 'Jardín con canteros', bosque: 'Bosque', agua: 'Lago o mar', hielo: 'Hielo', lava: 'Lava', foso: 'Pantano',
  campo: 'Campo de cultivo', huerta: 'Huerta', vinedo: 'Viñedo', arena: 'Arena', nieve: 'Nieve', barro: 'Barro', roca: 'Roca', colina: 'Colina', tierra: 'Tierra firme (islas)'
};
/** Sobre estas zonas se puede construir; las demás espantan a las casas. */
const EDIFICABLES = new Set(['colina', 'nieve', 'roca', 'tierra', 'barro', 'patio', 'arena']);
const MOJADAS = new Set(['agua', 'lava', 'foso', 'hielo']);

/** Curva suave que pasa cerca de los puntos. No abre el trazo: sirve para sumar varias formas. */
function trazar(g, pts, cerrar) {
  g.moveTo(...pts[0]);
  for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  if (pts.length > 1) g.lineTo(...pts[pts.length - 1]); if (cerrar) g.closePath();
}
function linea(g, pts, cerrar) { g.beginPath(); trazar(g, pts, cerrar); }
/** La misma curva, pero en tramos rectos: con esto se calculan choques y distancias. */
function aplanar(pts) {
  if (pts.length < 3) return pts;
  const r = [pts[0]]; let a = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const c = pts[i], b = [(c[0] + pts[i + 1][0]) / 2, (c[1] + pts[i + 1][1]) / 2];
    for (let t = .25; t <= 1; t += .25) r.push([(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1]]);
    a = b;
  }
  r.push(pts[pts.length - 1]); return r;
}
const cajaDe = (pts) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of pts) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; };

// ───────── Terreno: un mosaico por estilo que se repite sin costuras ─────────
const LADO = 72, FINO = 9, mosaicos = new Map();
function mosaico(E) {
  if (mosaicos.has(E)) return mosaicos.get(E);
  const c = document.createElement('canvas'); c.width = c.height = LADO * FINO; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(FINO, FINO);
  g.fillStyle = E.suelo; g.fillRect(0, 0, LADO, LADO); g.lineCap = g.lineJoin = 'round';
  let n = 0;
  /** Repite cada mancha en los bordes opuestos para que el mosaico empalme. */
  const regar = (cuantos, r, d) => { for (let i = 0; i < cuantos; i++) { n += 3; const x = azar(n) * LADO, y = azar(n + 1) * LADO, k = azar(n + 2); for (const dx of [-LADO, 0, LADO]) for (const dy of [-LADO, 0, LADO]) { const X = x + dx, Y = y + dy; if (X < -r || Y < -r || X > LADO + r || Y > LADO + r) continue; g.save(); g.translate(X, Y); d(k, n); g.restore(); } } };
  const punto = (x, y, r, c2) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c2; g.fill(); };
  const tira = (pts, c2, w) => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.strokeStyle = c2; g.lineWidth = w; g.stroke(); };
  const grieta = (k, m, largo, c2, w) => { let x = 0, y = 0, a = k * 6.283; const p = [[0, 0]]; for (let i = 0; i < 6; i++) { a += (azar(m + i) - .5) * 1.5; x += Math.cos(a) * largo / 6; y += Math.sin(a) * largo / 6; p.push([x, y]); } tira(p, c2, w); };
  regar(26, 14, (k) => { const r = 6 + k * 8, d = g.createRadialGradient(0, 0, 0, 0, 0, r), o = k > .5 ? '255,255,255' : '0,0,0'; d.addColorStop(0, `rgba(${o},.05)`); d.addColorStop(1, `rgba(${o},0)`); g.fillStyle = d; g.fillRect(-r, -r, r * 2, r * 2); });
  const T = {
    pasto() { regar(520, 1, (k) => tira([[-.25, 0], [0, -.5 - k * .4], [.25, 0]], k > .5 ? tinte(E.suelo, 1.16) : tinte(E.suelo, .82), .14)); regar(40, 1, (k) => punto(0, 0, .2, k > .6 ? '#f4ecc0' : k > .3 ? '#e8b8c0' : tinte(E.suelo, .7))); },
    bosque() { regar(420, 1, (k, m) => { g.rotate(k * 6); g.beginPath(); g.ellipse(0, 0, .5, .22, 0, 0, 7); g.fillStyle = tinte(E.suelo, .8 + azar(m) * .5); g.fill(); }); regar(90, 1, (k) => { const c2 = k > .6 ? '#fff4c0' : k > .3 ? '#c8b0f0' : '#a8e8d8'; for (let i = 0; i < 4; i++) punto(Math.cos(i * 1.57) * .28, Math.sin(i * 1.57) * .28, .17, c2); punto(0, 0, .14, '#e8b040'); }); regar(14, 3, (k, m) => grieta(k, m, 5, 'rgba(235,230,180,.16)', .3)); },
    tierra() { regar(300, 1, (k) => punto(0, 0, .15 + k * .3, k > .5 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.06)')); regar(34, 6, (k, m) => grieta(k, m, 7, 'rgba(0,0,0,.2)', .18)); regar(120, 1, (k) => tira([[-.2, 0], [0, -.6], [.2, 0]], k > .5 ? '#55604a' : '#3c463a', .15)); },
    arena() { regar(70, 9, (k) => { g.beginPath(); g.moveTo(-5, 0); g.bezierCurveTo(-2, -1.6 - k, 2, 1 + k, 5, -.4); g.strokeStyle = k > .5 ? 'rgba(255,240,195,.4)' : 'rgba(140,95,40,.16)'; g.lineWidth = .35; g.stroke(); }); regar(140, 1, (k) => punto(0, 0, .12 + k * .2, 'rgba(130,90,40,.28)')); },
    nieve() { regar(46, 8, (k) => { g.beginPath(); g.ellipse(0, 0, 3 + k * 4, 1 + k * 1.3, .2, 0, 7); g.fillStyle = k > .5 ? 'rgba(255,255,255,.2)' : 'rgba(70,95,150,.07)'; g.fill(); }); regar(200, 1, (k) => punto(0, 0, .1 + k * .12, 'rgba(255,255,255,.75)')); regar(30, 1, (k) => tira([[-.2, 0], [0, -.6 - k * .4], [.2, 0]], 'rgba(90,100,90,.5)', .14)); },
    roca() { regar(60, 6, (k, m) => { const p = Array.from({ length: 6 }, (_, i) => [Math.cos(i * 1.047) * (1.4 + azar(m + i) * 2.4), Math.sin(i * 1.047) * (1.1 + azar(m + i + 9) * 2)]); g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.fillStyle = k > .5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.08)'; g.fill(); g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = .16; g.stroke(); }); regar(160, 1, (k) => punto(0, 0, .14 + k * .25, k > .5 ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.14)')); regar(26, 1, (k) => punto(0, 0, .5 + k * .5, 'rgba(100,120,70,.4)')); },
    ceniza() { regar(240, 1, (k) => punto(0, 0, .15 + k * .4, k > .6 ? 'rgba(190,175,165,.13)' : 'rgba(0,0,0,.2)')); regar(26, 7, (k, m) => grieta(k, m, 8, 'rgba(0,0,0,.4)', .3)); regar(11, 8, (k, m) => { grieta(k, m, 9, 'rgba(255,90,20,.3)', .7); grieta(k, m, 9, '#ff9a3a', .18); }); },
    cieno() { regar(18, 6, (k) => { g.beginPath(); g.ellipse(0, 0, 1.6 + k * 3, .8 + k * 1.5, k, 0, 7); g.fillStyle = 'rgba(45,70,58,.5)'; g.fill(); g.strokeStyle = 'rgba(190,210,140,.18)'; g.lineWidth = .25; g.stroke(); }); regar(300, 1, (k) => tira([[0, 0], [(k - .5) * .6, -.7 - k * .6]], k > .5 ? '#7f8c50' : '#46522f', .17)); regar(70, 1, (k) => punto(0, 0, .3 + k * .5, 'rgba(40,55,30,.25)')); },
    circuito() { g.strokeStyle = 'rgba(110,100,220,.17)'; g.lineWidth = .14; for (let i = 0; i <= LADO; i += 6) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, LADO); g.moveTo(0, i); g.lineTo(LADO, i); g.stroke(); } regar(42, 13, (k) => { const a = 2 + Math.floor(k * 4) * 2, s = k > .5 ? 1 : -1, c2 = k > .66 ? 'rgba(92,240,255,.34)' : k > .33 ? 'rgba(138,92,255,.4)' : 'rgba(224,74,168,.28)'; tira([[0, 0], [a, 0], [a + 2, 2 * s], [a + 5, 2 * s]], c2, .18); punto(0, 0, .32, c2); punto(a + 5, 2 * s, .32, c2); }); },
    papel() { regar(260, 2, (k) => { g.rotate(k * 6); tira([[-.8, 0], [.8, .1]], 'rgba(120,85,40,.13)', .1); }); regar(9, 8, (k) => { g.beginPath(); g.arc(0, 0, 3 + k * 4, 0, 7); g.fillStyle = 'rgba(150,105,50,.05)'; g.fill(); g.strokeStyle = 'rgba(150,105,50,.06)'; g.lineWidth = .5; g.stroke(); }); regar(60, 1, () => tira([[-.25, 0], [0, -.5], [.25, 0]], 'rgba(90,70,35,.4)', .13)); }
  };
  T[E.terreno](); mosaicos.set(E, c); return c;
}
function terreno(g, E) { const p = g.createPattern(mosaico(E), 'repeat'); p.setTransform(new DOMMatrix().scale(1 / FINO)); return p; }

// ───────── Zonas ─────────
const LIQUIDOS = { agua: (E) => ({ agua: E.agua, lava: '#e8541c', hielo: '#9cc4e4', cieno: '#4a6a52', eter: '#1fa8b8' })[E.liquido] || E.agua, lava: () => '#e8541c', hielo: () => '#b4d6ee', foso: () => '#56664a' };
const clase = (t, E) => t === 'agua' ? E.liquido : t === 'foso' ? 'cieno' : t;
/** Detalle de un líquido dentro del recorte activo. b: caja visible. */
function oleaje(g, tipo, b, E, pincel) {
  const [x0, y0, x1, y1] = b, orilla = (c, ws) => { for (const w of ws) { pincel(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); } };
  const sembrar = (paso, d) => { for (let i = Math.floor(x0 / paso); i <= x1 / paso; i++) for (let j = Math.floor(y0 / paso); j <= y1 / paso; j++) { const n = i * 57 + j * 131, k = azar(n); d((i + azar(n + 1)) * paso, (j + azar(n + 2)) * paso, k, n); } };
  const arco = (x, y, r, c, w) => { g.beginPath(); g.arc(x, y, r, 3.6, 5.8); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
  const disco = (x, y, r, c) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); };
  if (tipo === 'lava') { orilla('rgba(40,10,0,.35)', [5, 2.5]); sembrar(6, (x, y, k, n) => { if (k > .45) { g.beginPath(); for (let i = 0; i < 6; i++) { const r = .7 + azar(n + i) * 1.7, a = i * 1.047; i ? g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.moveTo(x + r, y); } g.closePath(); g.fillStyle = k > .75 ? 'rgba(60,16,6,.6)' : 'rgba(150,40,10,.6)'; g.fill(); } else disco(x, y, .4 + k, '#ffc24a'); }); }
  else if (tipo === 'hielo') { orilla('rgba(255,255,255,.35)', [5, 2]); sembrar(13, (x, y, k, n) => { g.beginPath(); g.moveTo(x, y); let a = k * 6.283, X = x, Y = y; for (let i = 0; i < 4; i++) { a += (azar(n + i) - .5) * 1.6; X += Math.cos(a) * 3.4; Y += Math.sin(a) * 3.4; g.lineTo(X, Y); } g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = .25; g.stroke(); }); }
  else if (tipo === 'cieno') { orilla('rgba(130,150,80,.28)', [5, 2.4]); sembrar(5, (x, y, k, n) => { if (k > .74) { g.beginPath(); g.moveTo(x, y); g.arc(x, y, .8 + azar(n + 4) * .6, k * 6, k * 6 + 5.6); g.fillStyle = '#6c9a4c'; g.fill(); if (k > .95) disco(x, y, .35, '#f0b0cc'); } else if (k < .12) arco(x, y, 1.2, 'rgba(200,220,160,.3)', .2); }); }
  else if (tipo === 'eter') { orilla('rgba(200,255,255,.28)', [5, 2, .8]); sembrar(6, (x, y, k) => { if (k > .7) disco(x, y, .25 + k * .25, 'rgba(235,255,255,.9)'); else if (k < .4) arco(x, y, 1 + k * 4, 'rgba(180,120,255,.55)', .28); }); }
  else { orilla('rgba(255,255,255,.1)', [9, 5, 2]); sembrar(7, (x, y, k) => { if (k > .55) { arco(x, y, 1.1, 'rgba(255,255,255,.28)', .25); arco(x + 1.9, y, 1.1, 'rgba(255,255,255,.28)', .25); } }); }
}
function pintarZona(g, E, z, ver) {
  const b = cajaDe(z.pts), t = z.t; if (b[0] > ver[2] || b[1] > ver[3] || b[2] < ver[0] || b[3] < ver[1]) return;
  const v = [Math.max(b[0], ver[0]), Math.max(b[1], ver[1]), Math.min(b[2], ver[2]), Math.min(b[3], ver[3])];
  const disco = (x, y, r, c) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); };
  linea(g, z.pts, true);
  const liso = { plaza: E.plaza, patio: tinte(E.piedra, .78), parque: tinte(E.hoja[0], 1.25), jardin: tinte(E.hoja[0], 1.3), bosque: tinte(E.hoja[2], .8), campo: E.campo || '#c4b060', huerta: E.noche ? '#4e4438' : '#7c6238', vinedo: '#8c7a4a', arena: '#d9bf85', nieve: '#e8eef6', barro: '#75593c', roca: tinte(E.piedra, .7), colina: tinte(E.suelo, 1.1) }[t];
  g.fillStyle = t === 'tierra' || t === 'colina' ? terreno(g, E) : MOJADAS.has(t) ? LIQUIDOS[t](E) : liso || E.plaza; g.fill();
  if (t === 'tierra') { g.strokeStyle = tinte(E.suelo, .7); g.lineWidth = .7; g.stroke(); return; }
  if (t !== 'nieve') { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = .5; g.stroke(); }
  g.save(); g.clip();
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, R = Math.hypot(b[2] - b[0], b[3] - b[1]) / 2;
  /** Surcos: se giran con z.g para que cada parcela tenga su dirección. */
  const surcos = (paso, d) => { g.translate(cx, cy); g.rotate(z.g || 0); for (let y = -R; y < R; y += paso) d(y); };
  /** Recorre una grilla fija al mapa, solo en lo que se ve. */
  const malla = (px, py, d) => { for (let j = Math.floor(v[1] / py) - 1; j <= v[3] / py + 1; j++) for (let i = Math.floor(v[0] / px) - 1; i <= v[2] / px + 1; i++) d(i * px, j * py, azar(i * 7.3 + j * 31.7), j, i); };
  if (MOJADAS.has(t)) oleaje(g, clase(t, E), v, E, () => linea(g, z.pts, true));
  else if (t === 'plaza' || t === 'patio') { const p = t === 'patio' ? 3.4 : 2.4; malla(p, p * .76, (x, y, k, j) => { const X = x + (j & 1) * p / 2; if (k > .6) { g.fillStyle = k > .8 ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.06)'; g.fillRect(X, y, p, p * .76); } g.strokeStyle = 'rgba(0,0,0,.13)'; g.lineWidth = .2; g.strokeRect(X, y, p, p * .76); }); }
  else if (t === 'parque') malla(3, 3, (x, y, k) => { if (k > .8) { disco(x, y, 1, tinte(E.hoja[2], 1)); disco(x - .25, y - .25, .65, tinte(E.hoja[1], 1.1)); } else if (k < .15) disco(x, y, .3, '#f0e6a8'); });
  else if (t === 'jardin') malla(6, 5, (x, y, k) => { g.fillStyle = tinte(E.hoja[2], .85); g.fillRect(x, y, 4.8, 3.8); g.fillStyle = tinte(E.hoja[0], 1.35); g.fillRect(x + .5, y + .5, 3.8, 2.8); for (let i = 0; i < 6; i++) disco(x + 1.1 + i % 3 * 1.25, y + 1.3 + (i > 2) * 1.2, .42, ['#e05a7a', '#f0d04a', '#c87ae0', '#f4f0e4'][Math.floor(k * 4)]); });
  else if (t === 'bosque') malla(2.9, 2.7, (x, y, k, j, i) => { const r = 1.5 + k * .9, X = x + azar(i + j * 9) * 1.5, Y = y + azar(i * 3 + j) * 1.5; g.save(); g.translate(X, Y); g.scale(r / 2.5, r / 2.5); (k > .72 ? PIEZAS.pino : PIEZAS.arbol).d(g, E, azar(i * 5 + j * 3)); g.restore(); });
  else if (t === 'campo') surcos(1.5, (y) => { const k = Math.round(y / 1.5) & 1; g.fillStyle = k ? 'rgba(90,60,20,.3)' : 'rgba(255,240,170,.16)'; g.fillRect(-R, y, R * 2, .7); });
  else if (t === 'huerta') surcos(2.1, (y) => { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(-R, y + .9, R * 2, .5); for (let x = -R; x < R; x += 1.3) { const k = azar(x * 3 + y); disco(x, y, .5 + k * .2, k > .75 ? '#c8d868' : '#5d9440'); if (k > .9) disco(x, y, .25, '#e0663a'); } });
  else if (t === 'vinedo') surcos(2.8, (y) => { g.fillStyle = 'rgba(60,40,15,.25)'; g.fillRect(-R, y + .5, R * 2, .6); g.fillStyle = '#4f7434'; g.fillRect(-R, y - .5, R * 2, 1.1); for (let x = -R; x < R; x += 1.1) { const k = azar(x + y * 5); disco(x, y, .7, k > .5 ? '#5f8a3e' : '#47692e'); if (k > .8) disco(x + .2, y + .2, .28, '#7a3a8a'); } });
  else if (t === 'arena') malla(5, 3, (x, y, k) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 2, y - .9, x + 4, y + k - .5); g.strokeStyle = k > .5 ? 'rgba(255,240,195,.45)' : 'rgba(130,90,40,.2)'; g.lineWidth = .3; g.stroke(); });
  else if (t === 'nieve') malla(5, 4, (x, y, k) => { g.beginPath(); g.ellipse(x, y, 1.5 + k * 2, .5 + k * .6, 0, 0, 7); g.fillStyle = k > .5 ? 'rgba(255,255,255,.6)' : 'rgba(110,135,190,.14)'; g.fill(); });
  else if (t === 'barro') malla(4, 3.4, (x, y, k) => { g.beginPath(); g.ellipse(x, y, .6 + k * 1.8, .4 + k * .8, k * 3, 0, 7); g.fillStyle = k > .6 ? 'rgba(170,150,120,.3)' : 'rgba(40,24,10,.25)'; g.fill(); });
  else if (t === 'roca') malla(3.6, 3.2, (x, y, k, j, i) => { g.beginPath(); for (let q = 0; q < 6; q++) { const a = q * 1.047, r = 1.1 + azar(i * 9 + j * 5 + q) * 1.2; q ? g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.moveTo(x + r, y); } g.closePath(); g.fillStyle = tinte(E.piedra, .6 + k * .45); g.fill(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = .18; g.stroke(); });
  else if (t === 'colina') for (let n = 0; n < 4; n++) { const k = 1 - n * .22, p = z.pts.map(([x, y]) => [cx + (x - cx) * k - n * .8, cy + (y - cy) * k - n]); linea(g, p, true); g.fillStyle = 'rgba(255,255,230,.07)'; g.fill(); g.strokeStyle = 'rgba(40,30,10,.3)'; g.lineWidth = .35; g.stroke(); g.setLineDash([.3, 1.5]); g.lineCap = 'butt'; g.strokeStyle = 'rgba(40,30,10,.22)'; g.lineWidth = 2.4; g.stroke(); g.setLineDash([]); g.lineCap = 'round'; }
  g.restore();
}

// ───────── Ríos y calles ─────────
function pintarRios(g, E, rios, mares, mapa) {
  if (!rios.length) return;
  const tipo = E.liquido, pinta = (color, ancho) => { for (const r of rios) { linea(g, r.pts); g.strokeStyle = color; g.lineWidth = ancho(r.w); g.stroke(); } };
  // la orilla no se dibuja dentro de un lago o del mar: así el río desemboca sin borde
  g.save(); if (mares.length) { g.beginPath(); g.rect(...mapa); for (const m of mares) trazar(g, m.pts, true); g.clip('evenodd'); }
  pinta(tipo === 'lava' ? '#1c1210' : tipo === 'hielo' ? '#e8f0fa' : tinte(E.suelo, .7), (w) => w + 2.4); g.restore();
  pinta(LIQUIDOS.agua(E), (w) => w);
  const [a, b] = { lava: ['rgba(255,170,50,.55)', 'rgba(255,235,150,.7)'], hielo: ['rgba(255,255,255,.2)', 'rgba(255,255,255,.35)'], cieno: ['rgba(20,40,25,.18)', 'rgba(150,180,100,.2)'], eter: ['rgba(140,90,255,.3)', 'rgba(235,255,255,.5)'] }[tipo] || ['rgba(0,20,40,.1)', 'rgba(0,20,40,.08)'];
  pinta(a, (w) => w * .62); pinta(b, (w) => w * .28);
  const dash = { hielo: [.4, 5, 3, 2], cieno: [0, 4] }[tipo] || [3, 5];
  for (const r of rios) { linea(g, r.pts); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = tipo === 'cieno' ? 1.1 : .4; if (tipo === 'cieno') g.strokeStyle = '#6c9a4c'; g.setLineDash(dash); g.stroke(); g.setLineDash([]); }
}
function pintarCalles(g, E, calles) {
  const pasa = (color, ancho, dash, punta = 'round') => { g.lineCap = punta; g.strokeStyle = color; if (dash) g.setLineDash(dash); for (const c of calles) { linea(g, c.pts); g.lineWidth = ancho(c.w); g.stroke(); } if (dash) g.setLineDash([]); g.lineCap = 'round'; };
  if (E.via === 'neon') pasa('rgba(92,240,255,.22)', (w) => w + 2.2);
  pasa(E.via === 'neon' ? tinte(E.luz, .75) : tinte(E.calle, .68), (w) => w + (E.via === 'neon' ? .7 : 1)); pasa(E.calle, (w) => w);
  if (E.via === 'adoquin' || E.via === 'losas') { const k = E.via === 'losas' ? 2.2 : 1.1; pasa('rgba(0,0,0,.16)', (w) => w * .96, [.16, k], 'butt'); pasa('rgba(0,0,0,.14)', (w) => w * .36); pasa(E.calle, (w) => Math.max(.1, w * .36 - .3)); pasa('rgba(0,0,0,.12)', (w) => w * .3, [.16, k * .8], 'butt'); }
  else if (E.via === 'huella') { pasa('rgba(60,50,60,.17)', (w) => w * .62); pasa(E.calle, (w) => Math.max(.1, w * .62 - .9)); }
  else if (E.via === 'tablas') { pasa('rgba(40,24,8,.5)', (w) => w, [.16, .85], 'butt'); pasa('rgba(40,24,8,.55)', (w) => w * .86); pasa(E.calle, (w) => Math.max(.1, w * .86 - .35)); pasa('rgba(40,24,8,.4)', (w) => w * .8, [.16, .85], 'butt'); }
  else if (E.via === 'senda') { pasa('rgba(255,255,255,.35)', (w) => w * .45); pasa('#8fbf7a', () => .55, [0, 2.6]); }
  else if (E.via === 'neon') { pasa('rgba(138,92,255,.5)', (w) => w * .3); pasa(E.luz, () => .28, [2.4, 1.4]); }
  else { pasa('rgba(0,0,0,.07)', (w) => w * .55); pasa(E.calle, (w) => Math.max(.1, w * .55 - .7)); pasa('rgba(0,0,0,.13)', (w) => w * .5, [0, 3.7]); }
}

// ───────── Murallas ─────────
function pintarMuralla(g, E, m) {
  const t = MUROS[m.t] ? m.t : E.muralla, camino = () => { g.beginPath(); m.pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); if (m.cerrada) g.closePath(); };
  const tira = (c, w, dash, punta = 'round') => { camino(); g.lineCap = punta; if (dash) g.setLineDash(dash); g.strokeStyle = c; g.lineWidth = w; g.stroke(); g.setLineDash([]); g.lineCap = 'round'; };
  const disco = (x, y, r, c) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); };
  const lados = (x, y, r, n, c, giro = .39) => { g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(x + Math.cos(giro + i / n * 6.283) * r, y + Math.sin(giro + i / n * 6.283) * r); g.closePath(); g.fillStyle = c; g.fill(); };
  g.save(); g.translate(.9, 1.1); tira('rgba(0,0,0,.28)', 4.6); for (const q of m.pts) disco(q[0], q[1], 3.4, 'rgba(0,0,0,.28)'); g.restore();
  MUROS[t](tira, disco, lados, m.pts, E);
}
const MUROS = {
  piedra(tira, disco, lados, pts, E) { tira(tinte(E.muro, .65), 3.8); tira(E.muro, 2.5); tira(tinte(E.muro, 1.18), 3.6, [1, 1.2], 'butt'); tira(tinte(E.muro, .92), 1.9); for (const [x, y] of pts) { disco(x, y, 3.3, tinte(E.muro, .65)); disco(x, y, 2.6, tinte(E.muro, 1.1)); disco(x, y, 1.8, tinte(E.muro, .82)); } },
  nevada(tira, disco, lados, pts, E) { MUROS.piedra(tira, disco, lados, pts, E); tira('rgba(238,244,255,.8)', 1.3); for (const [x, y] of pts) disco(x - .4, y - .4, 1.7, '#eef4ff'); },
  empalizada(tira, disco, lados, pts) { tira('#3f2a18', 2.8); tira('#7a5634', 2.1, [0, 1.5]); tira('#a87f52', 1, [0, 1.5]); for (const [x, y] of pts) { lados(x, y, 3.2, 4, '#4a321e', .785); lados(x, y, 2.5, 4, '#8a6440', .785); disco(x, y, .9, '#4a321e'); } },
  seto(tira, disco, lados, pts, E) { tira(tinte(E.hoja[2], .6), 4); tira(tinte(E.hoja[0], 1), 3.2, [0, 2.1]); tira(tinte(E.hoja[0], 1.35), 1.7, [0, 2.9]); tira('#fff4c0', .5, [0, 5.3]); for (const [x, y] of pts) { disco(x, y, 3.2, '#d8dcc4'); disco(x, y, 2.6, '#f6f4e6'); lados(x, y, 2.1, 6, E.techos[0]); disco(x, y, .7, '#f0d88a'); } },
  enana(tira, disco, lados, pts, E) { tira(tinte(E.muro, .55), 5.4, null, 'butt'); tira(tinte(E.muro, 1.1), 4.2, null, 'butt'); tira(tinte(E.muro, .8), 4.2, [.3, 2.6], 'butt'); tira('#b8873c', .9); for (const [x, y] of pts) { lados(x, y, 4.3, 8, tinte(E.muro, .55)); lados(x, y, 3.5, 8, tinte(E.muro, 1.15)); lados(x, y, 2.1, 8, '#9a7234'); lados(x, y, 1.5, 8, '#2c2a2c'); disco(x, y, .7, '#ff9a3a'); } },
  obsidiana(tira, disco, lados, pts, E) { tira('#120d10', 5.2, [1, 1.7], 'butt'); tira('#1c1519', 3.6); tira(tinte(E.muro, 1.3), 2.2); tira('rgba(255,90,20,.5)', 1.1); tira('#ffb04a', .35); for (const [x, y] of pts) { lados(x, y, 4.2, 3, '#120d10', .5); lados(x, y, 4.2, 3, '#1c1519', 1.55); lados(x, y, 2.3, 6, tinte(E.muro, 1.6)); disco(x, y, 1, '#ff6a1f'); disco(x, y, .5, '#ffd070'); } },
  energia(tira, disco, lados, pts, E) { tira('rgba(92,240,255,.2)', 5); tira('#17162e', 2.6); tira(E.luz, 1); tira('#eafcff', .35); for (const [x, y] of pts) { lados(x, y, 3.3, 6, '#17162e', 0); lados(x, y, 2.5, 6, E.techos[0], 0); lados(x, y, 1.9, 6, '#23223f', 0); disco(x, y, .9, '#eafcff'); } }
};
