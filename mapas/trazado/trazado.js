// Creador de ciudades: calles, ríos, murallas, zonas, barrios, edificios y nombres sobre un plano.
'use strict';
const $ = (id) => document.getElementById(id);
const ANCHO = 240, ALTO = 180, CLAVE = 'cripta-editor-ciudad';
const HERRAMIENTAS = [
  ['pieza', 'Edificio', 'Elegí una pieza y tocá el mapa.'], ['barrio', 'Barrio', 'Arrastrá para llenar de casas.'], ['calle', 'Calle', 'Arrastrá para trazar una calle.'],
  ['rio', 'Río', 'Arrastrá para trazar un río.'], ['muralla', 'Muralla', 'Tocá punto por punto; tocá el primero (o Enter) para cerrarla.'], ['zona', 'Zona', 'Arrastrá el contorno de una plaza, parque, lago o campo.'],
  ['nombre', 'Nombre', 'Tocá para escribir un nombre.'], ['elegir', 'Elegir', 'Tocá algo para moverlo o cambiarlo.'], ['mano', 'Mover', 'Arrastrá para mover la vista. La rueda hace zoom.']
];
const ZONAS = { plaza: 'Plaza empedrada', parque: 'Parque', agua: 'Lago o mar', campo: 'Campo de cultivo', arena: 'Arena', foso: 'Pantano' };
const vacia = () => ({ v: 1, tipo: 'ciudad', nombre: 'Ciudad sin nombre', estilo: 'medieval', zonas: [], rios: [], calles: [], murallas: [], piezas: [], nombres: [] });
let plan = vacia(), herramienta = 'pieza', sello = 'casa', elegido = null, trazo = null, cursor = null;
const pasado = [], futuro = [], vista = { x: ANCHO / 2, y: ALTO / 2, z: 5 };
const lienzo = $('lienzo'), ctx = lienzo.getContext('2d');

const azar = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
function leer(texto) {
  const p = JSON.parse(texto);
  if (p.v !== 1 || p.tipo !== 'ciudad' || !['zonas', 'rios', 'calles', 'murallas', 'piezas', 'nombres'].every((k) => Array.isArray(p[k]))) throw new Error('No es un plano de ciudad de este creador.');
  p.piezas = p.piezas.filter((q) => PIEZAS[q.id]); if (!ESTILOS[p.estilo]) p.estilo = 'medieval';
  return p;
}
const autoguardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(plan)); } catch { $('estado').textContent = 'No se pudo autoguardar: usá Guardar.'; } };
function recordar() { pasado.push(JSON.stringify(plan)); if (pasado.length > 60) pasado.shift(); futuro.length = 0; }
function cambiado() { autoguardar(); pintar(); $('estado').textContent = `${plan.piezas.length} piezas`; }
function viajar(de, a) { if (!de.length) return; a.push(JSON.stringify(plan)); plan = JSON.parse(de.pop()); elegir(null); sincronizar(); cambiado(); }

// ───────── Dibujo ─────────
function linea(g, pts, cerrar) {
  g.beginPath(); g.moveTo(...pts[0]);
  for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  if (pts.length > 1) g.lineTo(...pts[pts.length - 1]); if (cerrar) g.closePath();
}
function dibujar(g, limpio = false) {
  const E = ESTILOS[plan.estilo];
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = E.suelo; g.fillRect(0, 0, ANCHO, ALTO);
  for (let i = 0; i < 2600; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'; g.beginPath(); g.arc(azar(i) * ANCHO, azar(i + .5) * ALTO, .4 + azar(i + 7) * 1.4, 0, 7); g.fill(); }
  for (const z of plan.zonas) {
    linea(g, z.pts, true);
    g.fillStyle = { plaza: E.plaza, parque: tinte(E.hoja[0], 1.25), agua: E.agua, campo: '#c4b060', arena: '#d9bf85', foso: '#5a6644' }[z.t]; g.fill();
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = .5; g.stroke();
    if (z.t === 'campo' || z.t === 'parque' || z.t === 'plaza') {
      g.save(); g.clip(); const xs = z.pts.map((q) => q[0]), ys = z.pts.map((q) => q[1]);
      for (let y = Math.min(...ys); y < Math.max(...ys); y += z.t === 'plaza' ? 2.2 : 3) for (let x = Math.min(...xs), k = 0; x < Math.max(...xs); x += z.t === 'campo' ? 60 : 3, k++) {
        if (z.t === 'campo') { g.fillStyle = 'rgba(90,60,20,.3)'; g.fillRect(x, y, 60, 1); }
        else if (z.t === 'plaza') { g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = .2; g.strokeRect(x + (Math.round(y) % 2), y, 2.4, 1.8); }
        else if (azar(x * 7 + y) > .82) { g.fillStyle = tinte(E.hoja[k % 3], 1.1); g.beginPath(); g.arc(x, y, .9, 0, 7); g.fill(); }
      }
      g.restore();
    }
  }
  const via = (lista, borde, relleno, extra) => { for (const [estira, color] of [[extra, borde], [0, relleno]]) for (const v of lista) { linea(g, v.pts); g.strokeStyle = color; g.lineWidth = v.w + estira; g.stroke(); } };
  via(plan.rios, tinte(E.suelo, .7), E.agua, 2.4);
  for (const r of plan.rios) { linea(g, r.pts); g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = .4; g.setLineDash([3, 5]); g.stroke(); g.setLineDash([]); }
  via(plan.calles, tinte(E.calle, .68), E.calle, 1);
  for (const m of plan.murallas) {
    for (const [w, c] of [[5, 'rgba(0,0,0,.3)'], [3.6, tinte(E.muro, .7)], [2.4, E.muro]]) { g.beginPath(); m.pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); if (m.cerrada) g.closePath(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
    g.setLineDash([1, 1.2]); g.strokeStyle = tinte(E.muro, 1.2); g.lineWidth = .8; g.stroke(); g.setLineDash([]);
    for (const q of m.pts) { g.beginPath(); g.arc(q[0], q[1], 3.2, 0, 7); g.fillStyle = tinte(E.muro, .7); g.fill(); g.beginPath(); g.arc(q[0], q[1], 2.4, 0, 7); g.fillStyle = E.muro; g.fill(); }
  }
  // de norte a sur, para que lo de abajo tape a lo de arriba
  for (const q of [...plan.piezas].sort((a, b) => a.y - b.y)) {
    const P = PIEZAS[q.id];
    g.save(); g.translate(q.x, q.y);
    if (!['cementerio', 'mercado', 'muelle', 'puente', 'ruina'].includes(q.id)) { g.save(); g.translate(1, 1.2); g.rotate(q.g); g.scale(q.s, q.s); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 0, P.w * .52, P.h * .52, 0, 0, 7); g.fill(); g.restore(); }
    g.rotate(q.g); g.scale(q.s, q.s); P.d(g, E, q.a ?? 0); g.restore();
  }
  if (E.noche) for (const q of plan.piezas) if (PIEZAS[q.id].cat !== 'Naturaleza' && (q.a ?? 0) > .6) { const r = g.createRadialGradient(q.x, q.y + 2, 0, q.x, q.y + 2, 4); r.addColorStop(0, 'rgba(255,180,80,.55)'); r.addColorStop(1, 'rgba(255,180,80,0)'); g.fillStyle = r; g.fillRect(q.x - 4, q.y - 2, 8, 8); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const rotulo = (t, x, y, tam) => { g.font = `bold ${tam}px Georgia, serif`; g.lineWidth = tam * .28; g.strokeStyle = 'rgba(245,235,205,.92)'; g.strokeText(t, x, y); g.fillStyle = '#2a1a10'; g.fillText(t, x, y); };
  for (const n of plan.nombres) rotulo(n.t, n.x, n.y, 4.5 * (n.s || 1));
  rotulo(plan.nombre, ANCHO / 2, 9, 9);
  if (limpio) return;
  if (trazo?.pts?.length) { g.beginPath(); trazo.pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); if (cursor && herramienta === 'muralla') g.lineTo(cursor.x, cursor.y); g.strokeStyle = '#7b5ce8'; g.lineWidth = herramienta === 'calle' || herramienta === 'rio' ? +$('ancho').value : 1; g.globalAlpha = .75; g.stroke(); g.globalAlpha = 1; }
  if (herramienta === 'pieza' && cursor) { g.save(); g.globalAlpha = .6; g.translate(cursor.x, cursor.y); PIEZAS[sello].d(g, E, .2); g.restore(); }
  if (elegido) {
    const o = elegido.o; g.strokeStyle = '#7b5ce8'; g.lineWidth = .8; g.setLineDash([2, 1.5]);
    if (o.pts) { linea(g, o.pts); g.stroke(); } else { const r = elegido.k === 'nombres' ? 6 : Math.max(PIEZAS[o.id].w, PIEZAS[o.id].h) * o.s / 2 + 1.5; g.beginPath(); g.arc(o.x, o.y, r, 0, 7); g.stroke(); }
    g.setLineDash([]);
  }
}
function pintar() {
  const w = lienzo.clientWidth, h = lienzo.clientHeight, d = devicePixelRatio || 1;
  if (lienzo.width !== Math.round(w * d) || lienzo.height !== Math.round(h * d)) { lienzo.width = Math.round(w * d); lienzo.height = Math.round(h * d); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, lienzo.width, lienzo.height);
  ctx.setTransform(vista.z * d, 0, 0, vista.z * d, (w / 2 - vista.x * vista.z) * d, (h / 2 - vista.y * vista.z) * d);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, ANCHO, ALTO); ctx.clip(); dibujar(ctx); ctx.restore();
}
const encuadrar = () => { vista.x = ANCHO / 2; vista.y = ALTO / 2; vista.z = Math.min(lienzo.clientWidth / ANCHO, lienzo.clientHeight / ALTO) * .96 || 4; pintar(); };

// ───────── Buscar y elegir ─────────
const aSegmento = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - a[0] - dx * t, p.y - a[1] - dy * t); };
const adentro = (p, pts) => { let si = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > p.y) !== (pts[j][1] > p.y) && p.x < (pts[j][0] - pts[i][0]) * (p.y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) si = !si; return si; };
function buscar(p) {
  for (const o of [...plan.nombres].reverse()) if (Math.abs(p.x - o.x) < o.t.length * 1.4 * (o.s || 1) && Math.abs(p.y - o.y) < 3.5 * (o.s || 1)) return { k: 'nombres', o };
  for (const o of [...plan.piezas].sort((a, b) => b.y - a.y)) { const P = PIEZAS[o.id], c = Math.cos(-o.g), s = Math.sin(-o.g), x = p.x - o.x, y = p.y - o.y; if (Math.abs(x * c - y * s) < P.w * o.s / 2 && Math.abs(x * s + y * c) < P.h * o.s / 2) return { k: 'piezas', o }; }
  for (const k of ['murallas', 'calles', 'rios']) for (const o of plan[k]) { const pts = o.cerrada ? [...o.pts, o.pts[0]] : o.pts; if (pts.some((a, i) => i && aSegmento(p, pts[i - 1], a) < (o.w || 4) / 2 + 1)) return { k, o }; }
  for (const o of [...plan.zonas].reverse()) if (adentro(p, o.pts)) return { k: 'zonas', o };
  return null;
}
function elegir(e) {
  elegido = e; $('op-elegido').hidden = !e;
  if (e) { $('rotulo').hidden = e.k !== 'nombres'; $('rotulo').value = e.o.t || ''; }
}
function accion(a) {
  if (!elegido) return; recordar(); const { k, o } = elegido;
  if (a === 'borrar') { plan[k].splice(plan[k].indexOf(o), 1); elegir(null); }
  else if (a === 'copiar') { const c = structuredClone(o); if (c.pts) c.pts = c.pts.map(([x, y]) => [x + 5, y + 5]); else { c.x += 5; c.y += 5; } plan[k].push(c); elegir({ k, o: c }); }
  else if (a === 'girar') { if (o.pts) { const cx = o.pts.reduce((s, q) => s + q[0], 0) / o.pts.length, cy = o.pts.reduce((s, q) => s + q[1], 0) / o.pts.length, c = Math.cos(Math.PI / 12), s = Math.sin(Math.PI / 12); o.pts = o.pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); } else o.g = (o.g || 0) + Math.PI / 12; }
  else { const f = a === 'mas' ? 1.15 : 1 / 1.15; if (o.pts) { if (o.w) o.w = Math.max(1, Math.min(30, o.w * f)); else if (k === 'zonas') { const cx = o.pts.reduce((s, q) => s + q[0], 0) / o.pts.length, cy = o.pts.reduce((s, q) => s + q[1], 0) / o.pts.length; o.pts = o.pts.map(([x, y]) => [cx + (x - cx) * f, cy + (y - cy) * f]); } } else o.s = Math.max(.4, Math.min(4, (o.s || 1) * f)); }
  cambiado();
}

// ───────── Barrios y generador ─────────
const radioDe = (q) => (PIEZAS[q.id].w + PIEZAS[q.id].h) / 4 * q.s;
const libre = (x, y, r) => plan.piezas.every((q) => Math.hypot(q.x - x, q.y - y) > (radioDe(q) + r) * .98)
  && plan.calles.every((c) => c.pts.every((a, i) => !i || aSegmento({ x, y }, c.pts[i - 1], a) > c.w / 2 + r * .75))
  && plan.rios.every((c) => c.pts.every((a, i) => !i || aSegmento({ x, y }, c.pts[i - 1], a) > c.w / 2 + r))
  && plan.zonas.every((z) => !adentro({ x, y }, z.pts));
/** Ángulo de la calle más cercana, para que las casas la miren. */
function rumbo(x, y) {
  let mejor = 1e9, g = 0;
  for (const c of plan.calles) for (let i = 1; i < c.pts.length; i++) { const d = aSegmento({ x, y }, c.pts[i - 1], c.pts[i]); if (d < mejor) { mejor = d; g = Math.atan2(c.pts[i][1] - c.pts[i - 1][1], c.pts[i][0] - c.pts[i - 1][0]); } }
  return mejor < 25 ? g : 0;
}
const CASAS = ['casa', 'casa', 'casa', 'casa', 'casaL', 'casona'];
function poner(id, x, y, g = 0, s = 1) { plan.piezas.push({ id, x, y, g, s, a: Math.random() }); }
function barrio(x, y, r = 12) {
  for (let i = 0; i < 24; i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, id = CASAS[Math.floor(Math.random() * CASAS.length)], q = { id, s: 1 }; if (libre(px, py, radioDe(q))) poner(id, px, py, rumbo(px, py) + (Math.random() - .5) * .12); }
}
function generar() {
  recordar();
  const { estilo } = plan; plan = { ...vacia(), estilo };
  const al = (l) => l[Math.floor(Math.random() * l.length)], cx = ANCHO / 2, cy = ALTO / 2 + 4;
  plan.nombre = al(['Alto', 'Bren', 'Cor', 'Dra', 'Mor', 'Pel', 'Riva', 'Sil', 'Val', 'Zan']) + al(['dor', 'wen', 'mar', 'heim', 'vel', 'grad', 'mont', 'quel', 'via']);
  const n = 7 + Math.floor(Math.random() * 5), largo = 1 + Math.random() * .35, giro = Math.random() * 6.283;
  const muro = Array.from({ length: n }, (_, i) => { const a = giro + i / n * 6.283, r = 58 + Math.random() * 16; return [cx + Math.cos(a) * r * largo, cy + Math.sin(a) * r * .94]; });
  if (Math.random() < .65) { const y0 = Math.random() < .5 ? 24 : ALTO - 24; plan.rios.push({ w: 9, pts: Array.from({ length: 7 }, (_, i) => [i * ANCHO / 6, y0 + (Math.random() - .5) * 22]) }); }
  plan.zonas.push({ t: 'plaza', pts: Array.from({ length: 8 }, (_, i) => [cx + Math.cos(i * .785) * 17, cy + Math.sin(i * .785) * 14]) });
  const puertas = [];
  for (let i = 0; i < n; i += 2) {
    const a = muro[i], b = muro[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], medio = [(cx + m[0]) / 2 + (Math.random() - .5) * 12, (cy + m[1]) / 2 + (Math.random() - .5) * 12];
    plan.calles.push({ w: 4, pts: [[cx, cy], medio, m, [m[0] + (m[0] - cx) * .9, m[1] + (m[1] - cy) * .9]] }); puertas.push(m);
  }
  plan.calles.push({ w: 2.6, pts: [...muro, muro[0], muro[1]].map(([x, y]) => [cx + (x - cx) * .58, cy + (y - cy) * .58]) });
  plan.murallas.push({ pts: muro, cerrada: true });
  for (const [x, y] of puertas) poner('puerta', x, y, Math.atan2(y - cy, x - cx) + Math.PI / 2);
  poner('fuente', cx, cy + 5); poner(estilo === 'gotico' ? 'catedral' : 'templo', cx, cy - 5, 0, estilo === 'gotico' ? .85 : 1);
  const grande = (id) => { for (let i = 0; i < 200; i++) { const a = Math.random() * 6.283, d = 22 + Math.random() * 30, x = cx + Math.cos(a) * d * largo, y = cy + Math.sin(a) * d, q = { id, s: 1 }; if (adentro({ x, y }, muro) && libre(x, y, radioDe(q))) return poner(id, x, y, rumbo(x, y)); } };
  for (const id of [al(['castillo', 'gremio', 'coliseo']), 'mercado', 'taberna', 'taberna', 'herreria', estilo === 'gotico' ? 'cementerio' : 'biblioteca', 'establo']) grande(id);
  const denso = (x, y) => { const p = { x, y }; return adentro(p, muro) && muro.every((a, i) => aSegmento(p, a, muro[(i + 1) % n]) > 5); };
  for (let i = 0; i < 2600; i++) { const x = cx + (Math.random() - .5) * 190, y = cy + (Math.random() - .5) * 160, id = al(CASAS); if (denso(x, y) && libre(x, y, radioDe({ id, s: 1 }))) poner(id, x, y, rumbo(x, y)); }
  for (const r of plan.rios) for (const c of plan.calles) for (let i = 1; i < c.pts.length; i++) for (let t = 0; t < 1; t += .04) { const x = c.pts[i - 1][0] + (c.pts[i][0] - c.pts[i - 1][0]) * t, y = c.pts[i - 1][1] + (c.pts[i][1] - c.pts[i - 1][1]) * t; if (r.pts.some((a, k) => k && aSegmento({ x, y }, r.pts[k - 1], a) < 1.5) && !plan.piezas.some((q) => q.id === 'puente' && Math.hypot(q.x - x, q.y - y) < 20)) poner('puente', x, y, Math.atan2(c.pts[i][1] - c.pts[i - 1][1], c.pts[i][0] - c.pts[i - 1][0]) + Math.PI / 2); }
  const arboles = estilo === 'desierto' ? ['palmera', 'palmera', 'roca'] : estilo === 'nordico' ? ['pino'] : ['arbol', 'arbol', 'bosquete', 'pino'];
  for (let i = 0; i < 700; i++) { const x = Math.random() * ANCHO, y = 16 + Math.random() * (ALTO - 16), id = al(arboles); if (!adentro({ x, y }, muro) && libre(x, y, 4) && muro.every((a, k) => aSegmento({ x, y }, a, muro[(k + 1) % n]) > 7)) poner(id, x, y); }
  sincronizar(); elegir(null); cambiado();
}

// ───────── Mouse y teclado ─────────
const punto = (e) => { const r = lienzo.getBoundingClientRect(); return { x: vista.x + (e.clientX - r.left - r.width / 2) / vista.z, y: vista.y + (e.clientY - r.top - r.height / 2) / vista.z }; };
let gesto = null;
const dedos = new Map();
function cerrarMuralla(cerrada) { if (trazo?.pts.length > 1) { recordar(); plan.murallas.push({ pts: trazo.pts, cerrada: cerrada && trazo.pts.length > 2 }); } trazo = null; cambiado(); }
lienzo.onpointerdown = (e) => {
  lienzo.setPointerCapture(e.pointerId); dedos.set(e.pointerId, e);
  if (dedos.size > 1) { gesto = { tipo: 'pellizco' }; trazo = null; return; }
  const p = punto(e);
  if (herramienta === 'mano' || e.button === 1 || e.button === 2) { gesto = { tipo: 'mover', x: e.clientX, y: e.clientY }; return; }
  if (herramienta === 'pieza') { recordar(); const recta = ['casa', 'casaL', 'casona'].includes(sello); poner(sello, p.x, p.y, recta ? rumbo(p.x, p.y) : 0); cambiado(); }
  else if (herramienta === 'barrio') { recordar(); barrio(p.x, p.y); gesto = { tipo: 'barrio', p }; cambiado(); }
  else if (herramienta === 'muralla') {
    if (!trazo) trazo = { pts: [] };
    if (trazo.pts.length > 2 && Math.hypot(trazo.pts[0][0] - p.x, trazo.pts[0][1] - p.y) < 5) cerrarMuralla(true); else { trazo.pts.push([p.x, p.y]); pintar(); }
  } else if (herramienta === 'nombre') {
    const t = prompt('Nombre:')?.trim(); if (t) { recordar(); plan.nombres.push({ t: t.slice(0, 40), x: p.x, y: p.y, s: 1 }); cambiado(); }
  } else if (herramienta === 'elegir') {
    const q = buscar(p); elegir(q); if (q) { recordar(); gesto = { tipo: 'arrastrar', p, movido: false }; } else gesto = { tipo: 'mover', x: e.clientX, y: e.clientY }; pintar();
  } else { trazo = { pts: [[p.x, p.y]] }; gesto = { tipo: 'trazo' }; }
};
lienzo.onpointermove = (e) => {
  const antes = dedos.get(e.pointerId); if (antes) dedos.set(e.pointerId, e);
  cursor = punto(e);
  if (gesto?.tipo === 'pellizco' && dedos.size > 1) { const [a, b] = [...dedos.values()], otro = a.pointerId === e.pointerId ? b : a; if (antes) vista.z = Math.max(1, Math.min(30, vista.z * Math.hypot(e.clientX - otro.clientX, e.clientY - otro.clientY) / (Math.hypot(antes.clientX - otro.clientX, antes.clientY - otro.clientY) || 1))); }
  else if (gesto?.tipo === 'mover') { vista.x -= (e.clientX - gesto.x) / vista.z; vista.y -= (e.clientY - gesto.y) / vista.z; gesto.x = e.clientX; gesto.y = e.clientY; }
  else if (gesto?.tipo === 'trazo') { const u = trazo.pts.at(-1); if (Math.hypot(cursor.x - u[0], cursor.y - u[1]) > 4) trazo.pts.push([cursor.x, cursor.y]); }
  else if (gesto?.tipo === 'barrio') { if (Math.hypot(cursor.x - gesto.p.x, cursor.y - gesto.p.y) > 7) { barrio(cursor.x, cursor.y); gesto.p = cursor; autoguardar(); } }
  else if (gesto?.tipo === 'arrastrar') { const dx = cursor.x - gesto.p.x, dy = cursor.y - gesto.p.y, o = elegido.o; if (o.pts) o.pts = o.pts.map(([x, y]) => [x + dx, y + dy]); else { o.x += dx; o.y += dy; } gesto.p = cursor; gesto.movido = true; }
  pintar();
};
lienzo.onpointerup = lienzo.onpointercancel = (e) => {
  dedos.delete(e.pointerId);
  if (gesto?.tipo === 'trazo' && trazo) {
    const p = punto(e); trazo.pts.push([p.x, p.y]);
    if (trazo.pts.length > 2 || Math.hypot(p.x - trazo.pts[0][0], p.y - trazo.pts[0][1]) > 3) {
      recordar();
      if (herramienta === 'zona') { if (trazo.pts.length > 2) plan.zonas.push({ t: $('zona').value, pts: trazo.pts }); else pasado.pop(); }
      else plan[herramienta === 'rio' ? 'rios' : 'calles'].push({ w: +$('ancho').value, pts: trazo.pts });
    }
    trazo = null; cambiado();
  } else if (gesto?.tipo === 'arrastrar') { if (gesto.movido) cambiado(); else pasado.pop(); }
  else if (gesto?.tipo === 'barrio') cambiado();
  gesto = null; pintar();
};
lienzo.onpointerleave = () => { cursor = null; pintar(); };
lienzo.oncontextmenu = (e) => e.preventDefault();
lienzo.addEventListener('wheel', (e) => { e.preventDefault(); const a = punto(e); vista.z = Math.max(1, Math.min(30, vista.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); const b = punto(e); vista.x += a.x - b.x; vista.y += a.y - b.y; pintar(); }, { passive: false });
addEventListener('keydown', (e) => {
  if (/^(INPUT|SELECT)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase();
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
  $('op-ancho').hidden = id !== 'calle' && id !== 'rio'; $('op-zona').hidden = id !== 'zona'; $('op-piezas').hidden = id !== 'pieza';
  if (id === 'rio') $('ancho').value = 9; if (id === 'calle') $('ancho').value = 3;
  $('ayuda').textContent = HERRAMIENTAS.find((h) => h[0] === id)[2]; pintar();
}
const sincronizar = () => { $('nombre').value = plan.nombre; $('estilo').value = plan.estilo; muestras(); };
function muestras() {
  for (const b of $('piezas').querySelectorAll('button')) {
    const P = PIEZAS[b.dataset.id], c = b.firstChild, g = c.getContext('2d'), k = 92 / Math.max(P.w, P.h, 5);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 104, 104); g.setTransform(k, 0, 0, k, 52, 52); P.d(g, ESTILOS[plan.estilo], .2);
  }
}
for (const [id, n] of HERRAMIENTAS) { const b = document.createElement('button'); b.textContent = n; b.dataset.id = id; b.onclick = () => usar(id); $('herramientas').append(b); }
for (const [cat, lista] of Object.entries(Object.groupBy(Object.entries(PIEZAS), ([, p]) => p.cat))) {
  const h = document.createElement('h3'); h.textContent = cat; const caja = document.createElement('div'); caja.className = 'piezas';
  for (const [id, P] of lista) { const b = document.createElement('button'), c = document.createElement('canvas'); c.width = c.height = 104; b.dataset.id = id; b.append(c, P.n); b.setAttribute('aria-pressed', id === sello); b.onclick = () => { sello = id; for (const o of $('piezas').querySelectorAll('button')) o.setAttribute('aria-pressed', o === b); }; caja.append(b); }
  $('piezas').append(h, caja);
}
for (const [id, e] of Object.entries(ESTILOS)) $('estilo').append(new Option(e.n, id));
for (const [id, n] of Object.entries(ZONAS)) $('zona').append(new Option(n, id));
$('estilo').onchange = () => { recordar(); plan.estilo = $('estilo').value; muestras(); cambiado(); };
$('nombre').onfocus = recordar; $('nombre').oninput = () => { plan.nombre = $('nombre').value; cambiado(); };
$('rotulo').onfocus = recordar; $('rotulo').oninput = () => { if (elegido?.k === 'nombres') { elegido.o.t = $('rotulo').value; cambiado(); } };
$('ancho').oninput = pintar;
for (const b of document.querySelectorAll('[data-a]')) b.onclick = () => accion(b.dataset.a);
$('generar').onclick = generar;
$('deshacer').onclick = () => viajar(pasado, futuro);
$('rehacer').onclick = () => viajar(futuro, pasado);
$('vaciar').onclick = () => { recordar(); plan = { ...vacia(), estilo: plan.estilo }; elegir(null); sincronizar(); cambiado(); };
const bajar = (nombre, url) => { const a = document.createElement('a'); a.href = url; a.download = nombre; a.click(); };
const archivoDe = (ext) => (plan.nombre.replace(/[^\p{L}\p{N}]+/gu, '-') || 'ciudad') + ext;
$('guardar').onclick = () => { const url = URL.createObjectURL(new Blob([JSON.stringify(plan)], { type: 'application/json' })); bajar(archivoDe('.ciudad.json'), url); setTimeout(() => URL.revokeObjectURL(url), 1000); };
$('abrir').onclick = () => $('archivo').click();
$('archivo').onchange = async () => { try { const p = leer(await $('archivo').files[0].text()); recordar(); plan = p; elegir(null); sincronizar(); cambiado(); } catch (e) { $('estado').textContent = e.message; } $('archivo').value = ''; };
$('exportar').onclick = () => { const c = document.createElement('canvas'); c.width = ANCHO * 12; c.height = ALTO * 12; const g = c.getContext('2d'); g.scale(12, 12); dibujar(g, true); bajar(archivoDe('.png'), c.toDataURL('image/png')); };

let guardado = null; try { const t = localStorage.getItem(CLAVE); if (t) guardado = leer(t); } catch { /* se empieza de cero */ }
if (guardado) plan = guardado;
sincronizar(); usar('pieza');
new ResizeObserver(() => encuadrar()).observe(lienzo);
if (!guardado) { generar(); pasado.length = 0; }
