// Creador de ciudades: calles, ríos, murallas, zonas, barrios, edificios y nombres sobre un plano.
'use strict';
const $ = (id) => document.getElementById(id);
const CLAVE = 'cripta-editor-ciudad';
const HERRAMIENTAS = [
  ['pieza', 'Edificio', 'Elegí una pieza y tocá el mapa. R la gira, + y − cambian el tamaño.'], ['regar', 'Esparcir', 'Arrastrá para sembrar la pieza elegida: árboles, rocas, carpas.'], ['barrio', 'Barrio', 'Arrastrá para llenar de casas.'],
  ['calle', 'Calle', 'Arrastrá para trazar una calle.'], ['rio', 'Río', 'Arrastrá para trazar un río.'], ['muralla', 'Muralla', 'Tocá punto por punto; tocá el primero (o Enter) para cerrarla.'],
  ['zona', 'Zona', 'Arrastrá el contorno de una plaza, parque, lago o campo.'], ['nombre', 'Nombre', 'Tocá para escribir un nombre.'], ['elegir', 'Elegir', 'Tocá algo para moverlo o cambiarlo.'],
  ['goma', 'Borrar', 'Arrastrá para borrar edificios y objetos. Con un toque también borra calles, zonas y murallas.'], ['mano', 'Mover', 'Arrastrá para mover la vista. La rueda hace zoom.']
];
const MURALLAS = { '': 'Según el estilo', piedra: 'Piedra', empalizada: 'Empalizada', nevada: 'Piedra nevada', seto: 'Seto vivo', enana: 'Muro enano', obsidiana: 'Obsidiana', energia: 'Barrera de energía' };
const LUCES = { '': 'Luz del estilo', dia: 'Día', atardecer: 'Atardecer', noche: 'Noche', niebla: 'Niebla' };
const vacia = (ancho = 240, alto = 180) => ({ v: 1, tipo: 'ciudad', nombre: 'Ciudad sin nombre', estilo: 'medieval', ancho, alto, luz: '', ver: { titulo: true, rosa: true, rejilla: false }, zonas: [], rios: [], calles: [], murallas: [], piezas: [], nombres: [] });
let plan = vacia(), herramienta = 'pieza', sello = 'casa', selloG = 0, selloS = 1, elegido = null, trazo = null, cursor = null;
const pasado = [], futuro = [], vista = { x: 120, y: 90, z: 5 };
const lienzo = $('lienzo'), ctx = lienzo.getContext('2d');

/** Abre un plano. Los de antes no traen medidas: eran todos de 240 × 180. */
function leer(texto) {
  const p = JSON.parse(texto), num = (v) => typeof v === 'number' && Number.isFinite(v), conPts = (o) => Array.isArray(o.pts) && o.pts.length > 1 && o.pts.every((q) => Array.isArray(q) && num(q[0]) && num(q[1]));
  if (p.v !== 1 || p.tipo !== 'ciudad' || !['zonas', 'rios', 'calles', 'murallas', 'piezas', 'nombres'].every((k) => Array.isArray(p[k]))) throw new Error('No es un plano de ciudad de este creador.');
  p.ancho = num(p.ancho) ? Math.max(80, Math.min(800, p.ancho)) : 240; p.alto = num(p.alto) ? Math.max(60, Math.min(800, p.alto)) : 180;
  for (const k of ['zonas', 'rios', 'calles', 'murallas']) p[k] = p[k].filter(conPts);
  for (const o of [...p.rios, ...p.calles]) if (!num(o.w)) o.w = 3;
  p.piezas = p.piezas.filter((q) => Object.hasOwn(PIEZAS, q.id) && num(q.x) && num(q.y)); for (const q of p.piezas) { if (!num(q.g)) q.g = 0; if (!num(q.s)) q.s = 1; }
  p.nombres = p.nombres.filter((n) => typeof n.t === 'string' && num(n.x) && num(n.y)); p.nombre = String(p.nombre ?? '');
  if (!Object.hasOwn(ESTILOS, p.estilo)) p.estilo = 'medieval'; if (!Object.hasOwn(LUCES, p.luz ?? '')) p.luz = ''; p.ver = { titulo: true, rosa: false, rejilla: false, ...p.ver };
  return p;
}
const autoguardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(plan)); } catch { $('estado').textContent = 'No se pudo autoguardar: usá Guardar.'; } };
function recordar() { pasado.push(JSON.stringify(plan)); if (pasado.length > 60) pasado.shift(); futuro.length = 0; }
/** sumado: lo nuevo ya se dibujó sobre la foto, no hace falta rehacerla. */
function cambiado(sumado = false) { if (sumado) general.sucia = true; else { indice = null; ensuciar(); } autoguardar(); pintar(); $('estado').textContent = `${plan.piezas.length} piezas · ${plan.ancho} × ${plan.alto}`; }
/** Se rearma solo cuando hace falta: después de cada cambio queda vacío. */
let indice = null;
const elIndice = () => indice ||= new Indice(plan);
function viajar(de, a) { if (!de.length) return; a.push(JSON.stringify(plan)); const antes = plan; plan = JSON.parse(de.pop()); elegir(null); sincronizar(); cambiado(); if (antes.ancho !== plan.ancho || antes.alto !== plan.alto) encuadrar(); }

// ───────── Dibujo ─────────
const SOMBRA = 'rgba(0,0,0,.25)';
function pintarSombra(g, E, q) {
  const P = PIEZAS[q.id]; if (P.plana) return; const k = (P.alta || 1) * q.s, w = P.w * q.s, h = P.h * q.s;
  g.beginPath();
  if (P.redonda) for (const u of [.35, .7, 1]) { const x = q.x + 1.1 * k * u, y = q.y + 1.3 * k * u; g.moveTo(x + w * .48 * Math.cos(q.g), y + w * .48 * Math.sin(q.g)); g.ellipse(x, y, w * .48, h * .48, q.g, 0, 7); }
  else { // la base y la base corrida, unidas: se recorre el contorno y cada esquina usa la que queda más afuera
    const c = Math.cos(q.g), s = Math.sin(q.g), dx = 1.1 * k, dy = 1.3 * k, e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [q.x + u * w * .48 * c - v * h * .48 * s, q.y + u * w * .48 * s + v * h * .48 * c]);
    const mira = e.map((a, n) => { const b = e[(n + 1) % 4]; return dx * (b[1] - a[1]) - dy * (b[0] - a[0]) > 0; }), pts = []; // ¿ese lado da hacia la sombra?
    for (let n = 0; n < 4; n++) { const a = e[n], antes = mira[(n + 3) % 4], des = mira[n], l = [a[0] + dx, a[1] + dy]; if (antes && des) pts.push(l); else if (antes) pts.push(l, a); else if (des) pts.push(a, l); else pts.push(a); }
    pts.forEach((a, n) => n ? g.lineTo(...a) : g.moveTo(...a)); g.closePath();
  }
  g.fillStyle = E.sombra || SOMBRA; g.fill();
}
function pintarPieza(g, E, q) { pintarSombra(g, E, q); g.save(); g.translate(q.x, q.y); g.rotate(q.g); g.scale(q.s, q.s); PIEZAS[q.id].d(g, E, q.a ?? 0); g.restore(); }
const halos = new Map();
function halo(color) { let c = halos.get(color); if (!c) { c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', { willReadFrequently: true }), n = parseInt(color.slice(1), 16), o = `${n >> 16},${n >> 8 & 255},${n & 255}`, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, `rgba(${o},.6)`); r.addColorStop(.4, `rgba(${o},.22)`); r.addColorStop(1, `rgba(${o},0)`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); halos.set(color, c); } return c; }
/** Todo el plano, recortado a la región ver = [x0, y0, x1, y1]. Lo que queda afuera ni se dibuja. */
function dibujar(g, ver = [0, 0, plan.ancho, plan.alto], oculto = null) {
  const E = ESTILOS[plan.estilo], W = plan.ancho, H = plan.alto, luz = plan.luz || (E.noche ? 'propia' : 'dia');
  const seVe = (x, y, r) => x + r > ver[0] && y + r > ver[1] && x - r < ver[2] && y - r < ver[3], otros = (l) => oculto ? l.filter((o) => o !== oculto) : l;
  const enVista = (o, m) => { const b = cajaDe(o.pts); return b[2] + m > ver[0] && b[3] + m > ver[1] && b[0] - m < ver[2] && b[1] - m < ver[3]; };
  g.lineCap = g.lineJoin = 'round'; g.fillStyle = terreno(g, E); g.fillRect(ver[0], ver[1], ver[2] - ver[0], ver[3] - ver[1]);
  // manchas grandes que no se repiten, para que no se note el mosaico
  for (let i = 0, n = W * H / 1500; i < n; i++) { const x = azar(i * 3.1) * W, y = azar(i * 3.1 + 1) * H, r = 16 + azar(i * 3.1 + 2) * 34; if (!seVe(x, y, r)) continue; const o = i % 2 ? '0,0,0' : '255,255,240', d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, `rgba(${o},.075)`); d.addColorStop(1, `rgba(${o},0)`); g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const zonas = otros(plan.zonas); for (const z of zonas) pintarZona(g, E, z, ver);
  pintarRios(g, E, otros(plan.rios).filter((r) => enVista(r, r.w)), zonas.filter((z) => z.t === 'agua'), [-2000, -2000, 5000, 5000]);
  pintarCalles(g, E, otros(plan.calles).filter((c) => enVista(c, c.w)));
  for (const m of otros(plan.murallas)) if (enVista(m, 8)) pintarMuralla(g, E, m);
  // de norte a sur, para que lo de abajo tape a lo de arriba
  const piezas = otros(plan.piezas).filter((q) => seVe(q.x, q.y, (PIEZAS[q.id].w + PIEZAS[q.id].h) * q.s * .6 + 6)).sort((a, b) => a.y - b.y);
  for (const q of piezas) pintarPieza(g, E, q);
  if (plan.ver.rejilla) { g.beginPath(); for (let x = Math.ceil(ver[0] / 10) * 10; x <= ver[2]; x += 10) { g.moveTo(x, ver[1]); g.lineTo(x, ver[3]); } for (let y = Math.ceil(ver[1] / 10) * 10; y <= ver[3]; y += 10) { g.moveTo(ver[0], y); g.lineTo(ver[2], y); } g.strokeStyle = E.noche ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.22)'; g.lineWidth = .2; g.stroke(); }
  const velo = (c, modo) => { g.globalCompositeOperation = modo; g.fillStyle = c; g.fillRect(ver[0], ver[1], ver[2] - ver[0], ver[3] - ver[1]); g.globalCompositeOperation = 'source-over'; };
  if (luz === 'noche') velo(E.noche ? '#a8aed8' : '#58639c', 'multiply'); else if (luz === 'atardecer') velo('#ffc08a', 'multiply');
  if (luz === 'noche' || luz === 'propia') {
    const h = halo(E.luz || '#ffb450'); g.globalCompositeOperation = 'lighter';
    for (const q of piezas) { const P = PIEZAS[q.id], r = P.luz ? Math.max(P.w, P.h) * q.s * .85 + 3 : P.cat !== 'Naturaleza' && !P.plana && (q.a ?? 0) > .55 ? 4.2 : 0; if (r) g.drawImage(h, q.x - r, q.y + (P.luz ? 0 : 1.6) - r, r * 2, r * 2); }
    g.globalCompositeOperation = 'source-over';
  }
  if (luz === 'niebla') for (let i = 0, n = W * H / 900; i < n; i++) { const x = azar(i * 5.7) * W, y = azar(i * 5.7 + 1) * H, r = 18 + azar(i * 5.7 + 2) * 30; if (!seVe(x, y, r)) continue; const d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, 'rgba(226,232,238,.3)'); d.addColorStop(1, 'rgba(226,232,238,0)'); g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const n of otros(plan.nombres)) rotulo(g, n.t, n.x, n.y, 4.5 * (n.s || 1));
  adornos(g, E);
}
function rotulo(g, t, x, y, tam) { g.font = `bold ${tam}px Georgia, serif`; g.lineWidth = tam * .28; g.strokeStyle = 'rgba(245,235,205,.92)'; g.strokeText(t, x, y); g.fillStyle = '#2a1a10'; g.fillText(t, x, y); }
/** Cinta con el nombre, rosa de los vientos y escala. */
function adornos(g, E) {
  const W = plan.ancho, H = plan.alto, k = Math.max(.7, Math.min(1.7, W / 240)), papel = '#f2e6c6', tinta = '#2a1a10';
  if (plan.ver.titulo && plan.nombre) {
    const tam = 8 * k, y = 9.5 * k; g.font = `bold ${tam}px Georgia, serif`; const a = Math.min(W * .47, g.measureText(plan.nombre).width / 2 + 5 * k), h = 6 * k; g.lineWidth = .5 * k; g.strokeStyle = '#6a4a26';
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(W / 2 + s * (a - 2 * k), y - h + 2.2 * k); g.lineTo(W / 2 + s * (a + 7 * k), y - h + 2.2 * k); g.lineTo(W / 2 + s * (a + 4 * k), y + 1.6 * k); g.lineTo(W / 2 + s * (a + 7 * k), y + h + 1.6 * k); g.lineTo(W / 2 + s * (a - 2 * k), y + h + 1.6 * k); g.closePath(); g.fillStyle = '#d2bd8c'; g.fill(); g.stroke(); }
    g.beginPath(); g.rect(W / 2 - a, y - h, a * 2, h * 2); g.fillStyle = papel; g.fill(); g.stroke(); g.fillStyle = tinta; g.fillText(plan.nombre, W / 2, y + .4 * k, a * 2 - 3 * k);
  }
  if (plan.ver.rosa) {
    const r = 8.5 * k, x = W - r - 7 * k, y = H - r - 7 * k; g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = 'rgba(242,230,198,.88)'; g.fill(); g.strokeStyle = '#6a4a26'; g.lineWidth = .5 * k; g.stroke();
    for (let i = 0; i < 8; i++) { const l = i % 2 ? r * .5 : r * .78; g.save(); g.rotate(i * Math.PI / 4); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -l); g.lineTo(s * r * .15, -r * .15); g.lineTo(0, 0); g.closePath(); g.fillStyle = s > 0 ? tinta : i ? '#c8b080' : '#b03a2c'; g.fill(); } g.restore(); }
    g.font = `bold ${3 * k}px Georgia, serif`; g.lineWidth = .9 * k; g.strokeStyle = papel; g.strokeText('N', 0, -r * .98); g.fillStyle = tinta; g.fillText('N', 0, -r * .98); g.restore();
    const u = W > 300 ? 40 : 20, x0 = 7 * k, y0 = H - 7 * k; g.fillStyle = 'rgba(242,230,198,.88)'; g.fillRect(x0 - 2 * k, y0 - 5.6 * k, u + 4 * k, 8 * k); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? papel : tinta; g.fillRect(x0 + i * u / 4, y0 - .4 * k, u / 4, 1.4 * k); } g.strokeStyle = tinta; g.lineWidth = .25 * k; g.strokeRect(x0, y0 - .4 * k, u, 1.4 * k); g.font = `${2.9 * k}px Georgia, serif`; g.fillStyle = tinta; g.fillText(`${u * 5} pies`, x0 + u / 2, y0 - 2.7 * k, u + 2 * k);
  }
}

// ───────── Vista: el plano se guarda como foto y mover la vista solo la corre ─────────
// foto: lo visible con un margen, nítido. general: el mapa entero en chico, para no ver huecos mientras se mueve.
const foto = { c: document.createElement('canvas'), ver: null, k: 0, sucia: true }, general = { c: document.createElement('canvas'), ver: null, k: 0, sucia: true };
let oculto = null, pedido = 0, afinar = 0, resumir = 0;
function ensuciar() { foto.sucia = general.sucia = true; }
function sacar(f, ver, k) {
  const w = Math.max(1, Math.ceil((ver[2] - ver[0]) * k)), h = Math.max(1, Math.ceil((ver[3] - ver[1]) * k)); if (f.c.width !== w || f.c.height !== h) { f.c.width = w; f.c.height = h; }
  const g = f.g ||= f.c.getContext('2d', { willReadFrequently: true }); // en memoria: con miles de trazos la placa de video tarda más y a los saltos
  g.setTransform(k, 0, 0, k, -ver[0] * k, -ver[1] * k); dibujar(g, ver, oculto); f.ver = ver; f.k = k; f.sucia = false;
}
/** Rehace solo el pedazo de foto que ocupan esas piezas. Con esto mover, girar o borrar cuesta lo mismo en una aldea que en una metrópoli. */
function retocar(piezas) {
  indice = null; general.sucia = true; if (foto.sucia || !foto.g || !piezas.length) return pintar();
  const { k, ver: f } = foto, r = [1e9, 1e9, -1e9, -1e9];
  for (const q of piezas) { const P = PIEZAS[q.id], m = Math.hypot(P.w, P.h) * q.s * .62 + 4 + (P.alta || 1) * q.s * 1.4 + (P.luz ? Math.max(P.w, P.h) * q.s * .4 : 0) + (q.id === 'faro' ? 9 * q.s : 0); r[0] = Math.min(r[0], q.x - m); r[1] = Math.min(r[1], q.y - m); r[2] = Math.max(r[2], q.x + m); r[3] = Math.max(r[3], q.y + m); }
  // alineado a los puntos de la foto, para que no quede costura
  const ver = [0, 1, 2, 3].map((i) => { const o = f[i % 2], v = ((i < 2 ? Math.max(f[i], r[i]) : Math.min(f[i], r[i])) - o) * k; return o + (i < 2 ? Math.floor(v) : Math.ceil(v)) / k; });
  if (ver[2] > ver[0] && ver[3] > ver[1]) { const g = foto.g; g.save(); g.beginPath(); g.rect(ver[0], ver[1], ver[2] - ver[0], ver[3] - ver[1]); g.clip(); dibujar(g, ver, oculto); g.restore(); }
  pintar();
}
const marco = () => { const w = lienzo.clientWidth / 2 / vista.z, h = lienzo.clientHeight / 2 / vista.z; return [vista.x - w, vista.y - h, vista.x + w, vista.y + h]; };
const recorte = (v, m) => { const a = (v[2] - v[0]) * m, b = (v[3] - v[1]) * m; return [Math.max(0, v[0] - a), Math.max(0, v[1] - b), Math.min(plan.ancho, v[2] + a), Math.min(plan.alto, v[3] + b)]; };
function pintar() { pedido ||= requestAnimationFrame(pintarYa); }
function pintarYa() {
  cancelAnimationFrame(pedido); pedido = 0;
  const w = lienzo.clientWidth, h = lienzo.clientHeight, d = Math.min(devicePixelRatio || 1, 2); if (!w || !h) return;
  if (lienzo.width !== Math.round(w * d) || lienzo.height !== Math.round(h * d)) { lienzo.width = Math.round(w * d); lienzo.height = Math.round(h * d); }
  const k = vista.z * d, v = recorte(marco(), 0), hay = v[2] > v[0] && v[3] > v[1], cubre = foto.ver && v[0] >= foto.ver[0] - .01 && v[1] >= foto.ver[1] - .01 && v[2] <= foto.ver[2] + .01 && v[3] <= foto.ver[3] + .01;
  if (hay && (foto.sucia || !foto.ver)) sacar(foto, recorte(marco(), .2), k);
  else if (hay && (!cubre || Math.abs(foto.k / k - 1) > .01)) { clearTimeout(afinar); afinar = setTimeout(() => { foto.sucia = true; pintar(); }, 110); }
  if (general.sucia && !oculto) { clearTimeout(resumir); resumir = setTimeout(() => { if (!general.sucia || oculto || gesto) return; const todo = [0, 0, plan.ancho, plan.alto], q = Math.min(3, 1400 / Math.max(plan.ancho, plan.alto)); sacar(general, todo, q); }, 700); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, lienzo.width, lienzo.height);
  ctx.setTransform(k, 0, 0, k, (w / 2 - vista.x * vista.z) * d, (h / 2 - vista.y * vista.z) * d);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, plan.ancho, plan.alto); ctx.clip();
  ctx.fillStyle = ESTILOS[plan.estilo].suelo; ctx.fillRect(0, 0, plan.ancho, plan.alto);
  for (const f of cubre ? [foto] : [general, foto]) if (f.ver && !(f === general && f.sucia)) ctx.drawImage(f.c, f.ver[0], f.ver[1], f.c.width / f.k, f.c.height / f.k);
  encima(ctx); ctx.restore();
}
/** Lo que se está haciendo ahora: trazo, pieza en la mano, selección. */
function encima(g) {
  const E = ESTILOS[plan.estilo]; g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (oculto) { const o = oculto, k = elegido.k, todo = [-1e4, -1e4, 1e4, 1e4]; g.save(); if (k === 'piezas') pintarPieza(g, E, o); else if (k === 'nombres') rotulo(g, o.t, o.x, o.y, 4.5 * (o.s || 1)); else { g.globalAlpha = .8; if (k === 'zonas') pintarZona(g, E, o, marco()); else if (k === 'calles') pintarCalles(g, E, [o]); else if (k === 'rios') pintarRios(g, E, [o], [], todo); else pintarMuralla(g, E, o); } g.restore(); }
  if (trazo?.pts?.length) { g.beginPath(); trazo.pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); if (cursor && herramienta === 'muralla') g.lineTo(cursor.x, cursor.y); g.strokeStyle = '#7b5ce8'; g.lineWidth = herramienta === 'calle' || herramienta === 'rio' ? +$('ancho').value : 1; g.globalAlpha = .75; g.stroke(); g.globalAlpha = 1; }
  if (cursor && herramienta === 'pieza') { g.save(); g.globalAlpha = .6; g.translate(cursor.x, cursor.y); g.rotate(giroSello(cursor)); g.scale(selloS, selloS); PIEZAS[sello].d(g, E, .2); g.restore(); }
  const radio = { goma: 4, regar: 9, barrio: 12 }[herramienta]; if (cursor && radio) { g.beginPath(); g.arc(cursor.x, cursor.y, radio, 0, 7); g.strokeStyle = herramienta === 'goma' ? '#d46060' : '#7b5ce8'; g.lineWidth = 2 / vista.z; g.stroke(); }
  if (elegido) {
    const o = elegido.o; g.strokeStyle = '#7b5ce8'; g.lineWidth = .8; g.setLineDash([2, 1.5]);
    if (o.pts) { linea(g, o.pts, elegido.k === 'zonas'); g.stroke(); } else { const r = elegido.k === 'nombres' ? 6 * (o.s || 1) : Math.max(PIEZAS[o.id].w, PIEZAS[o.id].h) * o.s / 2 + 1.5; g.beginPath(); g.arc(o.x, o.y, r, 0, 7); g.stroke(); }
    g.setLineDash([]);
  }
}
const entero = () => Math.min(lienzo.clientWidth / plan.ancho, lienzo.clientHeight / plan.alto) * .96 || 4;
function acercar(f, x = lienzo.clientWidth / 2, y = lienzo.clientHeight / 2) { const r = lienzo.getBoundingClientRect(), e = { clientX: r.left + x, clientY: r.top + y }, a = punto(e); vista.z = Math.max(entero() * .6, Math.min(30, vista.z * f)); const b = punto(e); vista.x += a.x - b.x; vista.y += a.y - b.y; centrar(); pintar(); }
const centrar = () => { vista.x = Math.max(0, Math.min(plan.ancho, vista.x)); vista.y = Math.max(0, Math.min(plan.alto, vista.y)); };
const encuadrar = () => { vista.x = plan.ancho / 2; vista.y = plan.alto / 2; vista.z = entero(); foto.sucia = true; pintar(); };

// ───────── Buscar y elegir ─────────
const aSegmento = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - a[0] - dx * t, p.y - a[1] - dy * t); };
const adentro = (p, pts) => { let si = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > p.y) !== (pts[j][1] > p.y) && p.x < (pts[j][0] - pts[i][0]) * (p.y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) si = !si; return si; };
function buscar(p) {
  for (const o of [...plan.nombres].reverse()) if (Math.abs(p.x - o.x) < o.t.length * 1.4 * (o.s || 1) && Math.abs(p.y - o.y) < 3.5 * (o.s || 1)) return { k: 'nombres', o };
  for (const o of plan.piezas.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < 45 * q.s).sort((a, b) => b.y - a.y)) { const P = PIEZAS[o.id], c = Math.cos(-o.g), s = Math.sin(-o.g), x = p.x - o.x, y = p.y - o.y; if (Math.abs(x * c - y * s) < P.w * o.s / 2 && Math.abs(x * s + y * c) < P.h * o.s / 2) return { k: 'piezas', o }; }
  for (const k of ['murallas', 'calles', 'rios']) for (const o of plan[k]) { const pts = o.cerrada ? [...o.pts, o.pts[0]] : o.pts; if (pts.some((a, i) => i && aSegmento(p, pts[i - 1], a) < (o.w || 4) / 2 + 1)) return { k, o }; }
  for (const o of [...plan.zonas].reverse()) if (adentro(p, o.pts)) return { k: 'zonas', o };
  return null;
}
function elegir(e) {
  elegido = e; $('op-elegido').hidden = !e;
  if (e) { $('rotulo').hidden = e.k !== 'nombres'; $('rotulo').value = e.k === 'nombres' ? e.o.t : ''; $('zona-de').hidden = e.k !== 'zonas'; if (e.k === 'zonas') $('zona-de').value = e.o.t; $('muro-de').hidden = e.k !== 'murallas'; if (e.k === 'murallas') $('muro-de').value = e.o.t || ''; }
}
function accion(a) {
  if (!elegido) return; recordar(); const { k, o } = elegido, tocadas = k === 'piezas' ? [{ ...o }] : null;
  if (a === 'borrar') { plan[k].splice(plan[k].indexOf(o), 1); elegir(null); }
  else if (a === 'copiar') { const c = structuredClone(o); if (c.pts) c.pts = c.pts.map(([x, y]) => [x + 5, y + 5]); else { c.x += 5; c.y += 5; } plan[k].push(c); elegir({ k, o: c }); }
  else if (a === 'girar') { if (o.pts) { const cx = o.pts.reduce((s, q) => s + q[0], 0) / o.pts.length, cy = o.pts.reduce((s, q) => s + q[1], 0) / o.pts.length, c = Math.cos(Math.PI / 12), s = Math.sin(Math.PI / 12); o.pts = o.pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); } else o.g = (o.g || 0) + Math.PI / 12; if (k === 'zonas' && o.g !== undefined) o.g += Math.PI / 12; }
  else { const f = a === 'mas' ? 1.15 : 1 / 1.15; if (o.pts) { if (o.w) o.w = Math.max(1, Math.min(30, o.w * f)); else if (k === 'zonas') { const cx = o.pts.reduce((s, q) => s + q[0], 0) / o.pts.length, cy = o.pts.reduce((s, q) => s + q[1], 0) / o.pts.length; o.pts = o.pts.map(([x, y]) => [cx + (x - cx) * f, cy + (y - cy) * f]); } } else o.s = Math.max(.4, Math.min(4, (o.s || 1) * f)); }
  if (tocadas) { retocar(elegido ? [...tocadas, elegido.o] : tocadas); cambiado(true); } else cambiado();
}

// ───────── Generar y cambiar el tamaño ─────────
const azarSemilla = () => Math.random().toString(36).slice(2, 8);
function generar() {
  recordar(); const fija = $('semilla').value.trim(), op = { tipo: $('g-tipo').value, muralla: $('g-muralla').value, rio: $('g-rio').value, densidad: $('g-densidad').value, nombres: $('g-nombres').checked, semilla: fija || azarSemilla() };
  plan = { ...vacia(plan.ancho, plan.alto), estilo: plan.estilo, luz: plan.luz, ver: plan.ver };
  const tipo = armarCiudad(op); plan.gen = { ...op, tipo };
  sincronizar(); elegir(null); cambiado(); encuadrar(); $('estado').textContent += ` · ${TIPOS[tipo].n} · semilla ${op.semilla}`;
}
/** Cambia las medidas del mapa. Todo se corre junto para quedar centrado; lo que no entra se guarda igual y vuelve al agrandar. */
function redimensionar(ancho, alto) {
  if (ancho === plan.ancho && alto === plan.alto) return; recordar();
  const dx = (ancho - plan.ancho) / 2, dy = (alto - plan.alto) / 2, W = plan.ancho, H = plan.alto, estira = Math.max(dx, dy, 0);
  // los ríos y caminos que salían del mapa siguen hasta el borde nuevo
  if (estira) for (const o of [...plan.rios, ...plan.calles]) for (const punta of [0, 1]) { const p = o.pts, a = punta ? p[p.length - 1] : p[0], b = punta ? p[p.length - 2] : p[1]; if (a[0] > 2 && a[1] > 2 && a[0] < W - 2 && a[1] < H - 2) continue; const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, q = [a[0] + (a[0] - b[0]) / l * (estira * 1.5 + 30), a[1] + (a[1] - b[1]) / l * (estira * 1.5 + 30)]; punta ? p.push(q) : p.unshift(q); }
  for (const k of ['zonas', 'rios', 'calles', 'murallas']) for (const o of plan[k]) o.pts = o.pts.map(([x, y]) => [x + dx, y + dy]);
  for (const o of [...plan.piezas, ...plan.nombres]) { o.x += dx; o.y += dy; }
  plan.ancho = ancho; plan.alto = alto; elegir(null); sincronizar(); cambiado(); encuadrar();
  const fuera = plan.piezas.filter((q) => q.x < 0 || q.y < 0 || q.x > ancho || q.y > alto).length; if (fuera) $('estado').textContent = `${fuera} piezas quedaron fuera del borde: si agrandás el mapa, vuelven.`;
}
const RECTAS = new Set(['Casas', 'Oficios', 'Edificios grandes']);
const giroSello = (p) => selloG + (RECTAS.has(PIEZAS[sello].cat) && !PIEZAS[sello].redonda ? elIndice().rumbo(p.x, p.y) : 0);
function regar(p) { const ind = elIndice(), nuevas = []; for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * 9, q = { id: sello, x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, s: selloS * (.8 + Math.random() * .4) }; q.g = PIEZAS[sello].cat === 'Naturaleza' ? Math.random() * .6 - .3 : giroSello(q); if (ind.libre(q, .2, false)) nuevas.push(poner(q.id, q.x, q.y, q.g, q.s, ind)); } return nuevas; }
/** Suma piezas a la foto sin rehacerla: las pinceladas no se traban aunque el mapa sea enorme. */
function sumar(nuevas) { if (nuevas.length && foto.g && !foto.sucia) for (const q of nuevas) pintarPieza(foto.g, ESTILOS[plan.estilo], q); general.sucia = true; pintar(); }
function borrarCerca(p) { const n = plan.piezas.length, idas = []; plan.piezas = plan.piezas.filter((q) => { const m = medidas(q), dx = p.x - q.x, dy = p.y - q.y, queda = Math.abs(dx * m.c + dy * m.s) > m.w + 2 || Math.abs(dy * m.c - dx * m.s) > m.h + 2; if (!queda) idas.push(q); return queda; }); if (plan.piezas.length !== n) { retocar(idas); return true; } return false; }

// ───────── Mouse y teclado ─────────
const punto = (e) => { const r = lienzo.getBoundingClientRect(); return { x: vista.x + (e.clientX - r.left - r.width / 2) / vista.z, y: vista.y + (e.clientY - r.top - r.height / 2) / vista.z }; };
let gesto = null;
const dedos = new Map();
function cerrarMuralla(cerrada) { if (trazo?.pts.length > 1) { recordar(); plan.murallas.push({ pts: trazo.pts, cerrada: cerrada && trazo.pts.length > 2, ...($('muro').value ? { t: $('muro').value } : {}) }); } trazo = null; cambiado(); }
lienzo.onpointerdown = (e) => {
  lienzo.setPointerCapture(e.pointerId); dedos.set(e.pointerId, e);
  if (dedos.size > 1) { if (['barrio', 'regar', 'goma', 'arrastrar'].includes(gesto?.tipo)) { soltar(); cambiado(); } gesto = { tipo: 'pellizco' }; trazo = null; return; }
  const p = punto(e);
  if (herramienta === 'mano' || e.button === 1 || e.button === 2) { gesto = { tipo: 'mover', x: e.clientX, y: e.clientY }; return; }
  if (herramienta === 'pieza') { recordar(); sumar([poner(sello, p.x, p.y, giroSello(p), selloS, elIndice())]); cambiado(true); }
  else if (herramienta === 'regar') { recordar(); sumar(regar(p)); gesto = { tipo: 'regar', p }; }
  else if (herramienta === 'goma') { recordar(); gesto = { tipo: 'goma', p, x: e.clientX, y: e.clientY, algo: borrarCerca(p), toque: true }; }
  else if (herramienta === 'barrio') { recordar(); sumar(barrio(p.x, p.y, $('barrio-de').value, elIndice())); gesto = { tipo: 'barrio', p }; }
  else if (herramienta === 'muralla') {
    if (!trazo) trazo = { pts: [] };
    if (trazo.pts.length > 2 && Math.hypot(trazo.pts[0][0] - p.x, trazo.pts[0][1] - p.y) < 5) cerrarMuralla(true); else { trazo.pts.push([p.x, p.y]); pintar(); }
  } else if (herramienta === 'nombre') {
    const t = prompt('Nombre:')?.trim(); if (t) { recordar(); plan.nombres.push({ t: t.slice(0, 40), x: p.x, y: p.y, s: 1 }); cambiado(); }
  } else if (herramienta === 'elegir') {
    const q = buscar(p); elegir(q); if (q) { recordar(); gesto = { tipo: 'arrastrar', p, x: e.clientX, y: e.clientY, movido: false }; } else gesto = { tipo: 'mover', x: e.clientX, y: e.clientY }; pintar();
  } else { trazo = { pts: [[p.x, p.y]] }; gesto = { tipo: 'trazo' }; }
};
lienzo.onpointermove = (e) => {
  const antes = dedos.get(e.pointerId); if (antes) dedos.set(e.pointerId, e);
  cursor = punto(e);
  if (gesto?.tipo === 'pellizco' && dedos.size > 1) { const [a, b] = [...dedos.values()], otro = a.pointerId === e.pointerId ? b : a; if (antes) { const r = lienzo.getBoundingClientRect(); vista.x -= (e.clientX - antes.clientX) / 2 / vista.z; vista.y -= (e.clientY - antes.clientY) / 2 / vista.z; acercar(Math.hypot(e.clientX - otro.clientX, e.clientY - otro.clientY) / (Math.hypot(antes.clientX - otro.clientX, antes.clientY - otro.clientY) || 1), (e.clientX + otro.clientX) / 2 - r.left, (e.clientY + otro.clientY) / 2 - r.top); } }
  else if (gesto?.tipo === 'mover') { vista.x -= (e.clientX - gesto.x) / vista.z; vista.y -= (e.clientY - gesto.y) / vista.z; gesto.x = e.clientX; gesto.y = e.clientY; centrar(); }
  else if (gesto?.tipo === 'trazo') { const u = trazo.pts.at(-1); if (Math.hypot(cursor.x - u[0], cursor.y - u[1]) > 4) trazo.pts.push([cursor.x, cursor.y]); }
  else if (gesto?.tipo === 'barrio') { if (Math.hypot(cursor.x - gesto.p.x, cursor.y - gesto.p.y) > 7) { sumar(barrio(cursor.x, cursor.y, $('barrio-de').value, elIndice())); gesto.p = cursor; } }
  else if (gesto?.tipo === 'regar') { if (Math.hypot(cursor.x - gesto.p.x, cursor.y - gesto.p.y) > 6) { sumar(regar(cursor)); gesto.p = cursor; } }
  else if (gesto?.tipo === 'goma') { if (Math.hypot(e.clientX - gesto.x, e.clientY - gesto.y) > 4) gesto.toque = false; if (borrarCerca(cursor)) gesto.algo = true; }
  else if (gesto?.tipo === 'arrastrar' && (gesto.movido || Math.hypot(e.clientX - gesto.x, e.clientY - gesto.y) > 3)) { if (!gesto.movido) { oculto = elegido.o; if (elegido.k === 'piezas') retocar([oculto]); else foto.sucia = true; } const dx = cursor.x - gesto.p.x, dy = cursor.y - gesto.p.y, o = elegido.o; if (o.pts) o.pts = o.pts.map(([x, y]) => [x + dx, y + dy]); else { o.x += dx; o.y += dy; } gesto.p = cursor; gesto.movido = true; }
  pintar();
};
/** Termina un arrastre. Devuelve si la foto ya quedó al día. */
const soltar = () => { const o = oculto; oculto = null; if (!o) return false; if (PIEZAS[o.id]) { retocar([o]); return true; } ensuciar(); return false; };
lienzo.onpointerup = lienzo.onpointercancel = (e) => {
  dedos.delete(e.pointerId);
  if (gesto?.tipo === 'trazo' && trazo) {
    const p = punto(e); trazo.pts.push([p.x, p.y]);
    if (trazo.pts.length > 2 || Math.hypot(p.x - trazo.pts[0][0], p.y - trazo.pts[0][1]) > 3) {
      recordar();
      if (herramienta === 'zona') { if (trazo.pts.length > 2) plan.zonas.push({ t: $('zona').value, pts: trazo.pts, ...(['campo', 'huerta', 'vinedo'].includes($('zona').value) ? { g: elIndice().rumbo(p.x, p.y, 40) } : {}) }); else pasado.pop(); }
      else plan[herramienta === 'rio' ? 'rios' : 'calles'].push({ w: +$('ancho').value, pts: trazo.pts });
    }
    trazo = null; cambiado();
  } else if (gesto?.tipo === 'arrastrar') { const listo = soltar(); if (gesto.movido) cambiado(listo); else pasado.pop(); }
  else if (gesto?.tipo === 'barrio' || gesto?.tipo === 'regar') cambiado(true);
  else if (gesto?.tipo === 'goma') {
    // calles, zonas, murallas y nombres solo se borran con un toque: pasar la goma no se lleva puesto el mar
    const q = !gesto.algo && gesto.toque && e.type === 'pointerup' ? buscar(gesto.p) : null; if (q) { plan[q.k].splice(plan[q.k].indexOf(q.o), 1); cambiado(); } else if (gesto.algo) cambiado(true); else pasado.pop();
  }
  gesto = null; pintar();
};
lienzo.onpointerleave = () => { cursor = null; pintar(); };
lienzo.oncontextmenu = (e) => e.preventDefault();
lienzo.addEventListener('wheel', (e) => { e.preventDefault(); const r = lienzo.getBoundingClientRect(); acercar(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
addEventListener('keydown', (e) => {
  if (/^(INPUT|SELECT)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase(), enMano = !elegido && (herramienta === 'pieza' || herramienta === 'regar');
  if (enMano && !e.ctrlKey && !e.metaKey && 'r+-'.includes(k)) { if (k === 'r') selloG += (e.shiftKey ? -1 : 1) * Math.PI / 12; else selloS = Math.max(.4, Math.min(4, selloS * (k === '+' ? 1.15 : 1 / 1.15))); return pintar(); }
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); viajar(e.shiftKey ? futuro : pasado, e.shiftKey ? pasado : futuro); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); viajar(futuro, pasado); }
  else if (e.key === 'Enter' && trazo && herramienta === 'muralla') cerrarMuralla(true);
  else if (e.key === 'Escape') { trazo = null; elegir(null); pintar(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') accion('borrar');
  else if (k === 'r') accion('girar'); else if (k === '+') accion('mas'); else if (k === '-') accion('menos'); else if (k === 'd') accion('copiar');
});

// ───────── Panel ─────────
function usar(id) {
  if (trazo && herramienta === 'muralla') cerrarMuralla(false);
  herramienta = id; trazo = null; elegir(null);
  for (const b of $('herramientas').children) b.setAttribute('aria-pressed', b.dataset.id === id);
  $('op-ancho').hidden = id !== 'calle' && id !== 'rio'; $('op-zona').hidden = id !== 'zona'; $('op-piezas').hidden = id !== 'pieza' && id !== 'regar'; $('op-barrio').hidden = id !== 'barrio'; $('op-muro').hidden = id !== 'muralla'; document.body.dataset.herramienta = id;
  if (id === 'rio') $('ancho').value = 9; if (id === 'calle') $('ancho').value = 3;
  $('ayuda').textContent = HERRAMIENTAS.find((h) => h[0] === id)[2]; pintar();
}
function sincronizar() {
  $('nombre').value = plan.nombre; $('estilo').value = plan.estilo; $('luz').value = plan.luz || ''; for (const k of ['titulo', 'rosa', 'rejilla']) $('ver-' + k).checked = plan.ver[k];
  const t = Object.entries(TAMANOS).find(([, [, w, h]]) => w === plan.ancho && h === plan.alto); $('tamano').value = t ? t[0] : 'medida'; $('medidas').hidden = !!t; $('m-ancho').value = plan.ancho; $('m-alto').value = plan.alto; muestras();
}
function muestras() {
  for (const b of $('piezas').querySelectorAll('button')) {
    const P = PIEZAS[b.dataset.id], c = b.firstChild, g = c.getContext('2d'), k = 92 / Math.max(P.w, P.h, 5);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 104, 104); g.setTransform(k, 0, 0, k, 52, 52); P.d(g, ESTILOS[plan.estilo], .2);
  }
}
for (const [id, n] of HERRAMIENTAS) { const b = document.createElement('button'); b.textContent = n; b.dataset.id = id; b.onclick = () => usar(id); $('herramientas').append(b); }
const porRubro = new Map(); for (const [id, P] of Object.entries(PIEZAS)) porRubro.set(P.cat, [...(porRubro.get(P.cat) || []), [id, P]]);
for (const [cat, lista] of porRubro) {
  const h = document.createElement('details'), s = document.createElement('summary'); h.open = cat === 'Casas'; s.textContent = `${cat} (${lista.length})`; const caja = document.createElement('div'); caja.className = 'piezas';
  for (const [id, P] of lista) { const b = document.createElement('button'), c = document.createElement('canvas'); c.width = c.height = 104; b.dataset.id = id; b.append(c, P.n); b.setAttribute('aria-pressed', id === sello); b.onclick = () => { sello = id; selloG = 0; selloS = 1; for (const o of $('piezas').querySelectorAll('button')) o.setAttribute('aria-pressed', o === b); pintar(); }; caja.append(b); }
  h.append(s, caja); $('piezas').append(h);
}
const llano = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
$('filtro').oninput = () => { const t = llano($('filtro').value.trim()); for (const d of $('piezas').children) { let n = 0; for (const b of d.querySelectorAll('button')) { b.hidden = !!t && !llano(b.textContent).includes(t); n += !b.hidden; } d.hidden = !n; d.open = t ? true : d === $('piezas').firstChild; } };
for (const [id, e] of Object.entries(ESTILOS)) $('estilo').append(new Option(e.n, id));
for (const [id, n] of Object.entries(ZONAS)) for (const k of ['zona', 'zona-de']) $(k).append(new Option(n, id));
for (const [id, n] of Object.entries(MURALLAS)) for (const k of ['muro', 'muro-de']) $(k).append(new Option(n, id));
for (const [id, n] of Object.entries(LUCES)) $('luz').append(new Option(n, id));
$('barrio-de').append(new Option('Propio del estilo', 'estilo')); for (const [id, [n]] of Object.entries(BARRIOS)) $('barrio-de').append(new Option(n, id));
$('g-tipo').append(new Option('Al azar', 'azar')); for (const [id, T] of Object.entries(TIPOS)) $('g-tipo').append(new Option(T.n, id)); $('g-tipo').value = 'ciudad';
for (const [id, [n, w, h]] of Object.entries(TAMANOS)) $('tamano').append(new Option(`${n} (${w} × ${h})`, id)); $('tamano').append(new Option('A medida', 'medida'));
$('tamano').onchange = () => { const t = TAMANOS[$('tamano').value]; $('medidas').hidden = !!t; if (t) redimensionar(t[1], t[2]); };
for (const k of ['m-ancho', 'm-alto']) $(k).onchange = () => { const v = (id, min) => Math.max(min, Math.min(800, Math.round(+$(id).value) || 240)); redimensionar(v('m-ancho', 80), v('m-alto', 60)); };
$('luz').onchange = () => { recordar(); plan.luz = $('luz').value; cambiado(); };
for (const k of ['titulo', 'rosa', 'rejilla']) $('ver-' + k).onchange = () => { recordar(); plan.ver = { ...plan.ver, [k]: $('ver-' + k).checked }; cambiado(); };
$('zona-de').onchange = () => { if (elegido?.k === 'zonas') { recordar(); elegido.o.t = $('zona-de').value; cambiado(); } };
$('muro-de').onchange = () => { if (elegido?.k === 'murallas') { recordar(); elegido.o.t = $('muro-de').value; cambiado(); } };
$('acercar').onclick = () => acercar(1.3); $('alejar').onclick = () => acercar(1 / 1.3); $('todo').onclick = encuadrar;
$('estilo').onchange = () => { recordar(); plan.estilo = $('estilo').value; muestras(); cambiado(); };
$('nombre').onfocus = recordar; $('nombre').oninput = () => { plan.nombre = $('nombre').value; cambiado(); };
$('rotulo').onfocus = recordar; $('rotulo').oninput = () => { if (elegido?.k === 'nombres') { elegido.o.t = $('rotulo').value; cambiado(); } };
$('ancho').oninput = pintar;
for (const b of document.querySelectorAll('[data-a]')) b.onclick = () => accion(b.dataset.a);
$('generar').onclick = generar;
$('deshacer').onclick = () => viajar(pasado, futuro);
$('rehacer').onclick = () => viajar(futuro, pasado);
$('vaciar').onclick = () => { recordar(); plan = { ...vacia(plan.ancho, plan.alto), estilo: plan.estilo, luz: plan.luz, ver: plan.ver }; elegir(null); sincronizar(); cambiado(); };
const bajar = (nombre, url) => { const a = document.createElement('a'); a.href = url; a.download = nombre; a.click(); };
const archivoDe = (ext) => (plan.nombre.replace(/[^\p{L}\p{N}]+/gu, '-') || 'ciudad') + ext;
$('guardar').onclick = () => { const url = URL.createObjectURL(new Blob([JSON.stringify(plan)], { type: 'application/json' })); bajar(archivoDe('.ciudad.json'), url); setTimeout(() => URL.revokeObjectURL(url), 1000); };
$('abrir').onclick = () => $('archivo').click();
$('archivo').onchange = async () => { try { const p = leer(await $('archivo').files[0].text()); recordar(); plan = p; elegir(null); sincronizar(); cambiado(); encuadrar(); } catch (e) { $('estado').textContent = e.message; } $('archivo').value = ''; };
$('exportar').onclick = () => {
  // 12 puntos por unidad; en los mapas grandes baja un poco para que el navegador pueda con la imagen
  const k = Math.min(12, Math.sqrt(3.2e7 / (plan.ancho * plan.alto))), c = document.createElement('canvas'); c.width = Math.round(plan.ancho * k); c.height = Math.round(plan.alto * k); const g = c.getContext('2d'); g.scale(k, k); dibujar(g);
  c.toBlob((b) => { if (!b) { $('estado').textContent = 'El navegador no pudo armar la imagen: probá con un mapa más chico.'; return; } const url = URL.createObjectURL(b); bajar(archivoDe('.png'), url); setTimeout(() => URL.revokeObjectURL(url), 4000); }, 'image/png');
};

let guardado = null; try { const t = localStorage.getItem(CLAVE); if (t) guardado = leer(t); } catch { /* se empieza de cero */ }
if (guardado) plan = guardado;
sincronizar(); usar('pieza'); encuadrar(); $('estado').textContent = `${plan.piezas.length} piezas · ${plan.ancho} × ${plan.alto}`;
new ResizeObserver(() => encuadrar()).observe(lienzo);
if (!guardado) { generar(); pasado.length = 0; }
