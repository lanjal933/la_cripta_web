// Generador de asentamientos: forma, calles, hitos, casas y alrededores. Trabaja sobre `plan` (trazado.js).
'use strict';
const TAMANOS = { aldea: ['Chico', 160, 120], pueblo: ['Mediano', 240, 180], ciudad: ['Grande', 340, 255], urbe: ['Muy grande', 460, 345], metropoli: ['Metrópoli', 600, 450] };
/* r: cuánto del mapa ocupa · malla: cómo son las calles · muro y rio: probabilidad si se deja en "al azar" · dens: qué tan juntas van las casas */
const TIPOS = {
  aldea:      { n: 'Aldea', r: .42, malla: 'organica', muro: 0, rio: .6, salidas: [2, 3], dens: .5, campos: 1.7, plaza: .6, hitos: ['templo', 'taberna', 'granero', 'herreria', 'establo'] },
  pueblo:     { n: 'Pueblo', r: .62, malla: 'organica', muro: .35, rio: .55, salidas: [3, 5], dens: .8, campos: 1.2, plaza: .8, hitos: ['templo', 'mercado', 'taberna', 'herreria', 'posada', 'panaderia', 'aserradero'] },
  ciudad:     { n: 'Ciudad', r: .8, malla: 'mixta', muro: .9, rio: .6, salidas: [4, 7], dens: .96, campos: .8, plaza: 1, hitos: ['catedral', 'mercado', 'castillo', 'gremio', 'biblioteca', 'taberna', 'posada', 'teatro', 'cuartel', 'banco'] },
  capital:    { n: 'Capital', r: .8, malla: 'radial', muro: 1, rio: .5, salidas: [6, 9], dens: 1, campos: .7, plaza: 1, nucleo: true, hitos: ['catedral', 'mercado', 'coliseo', 'academia', 'teatro', 'banco', 'termas', 'biblioteca', 'cuartel', 'gremio', 'posada'] },
  puerto:     { n: 'Puerto', r: .8, malla: 'mixta', muro: .5, rio: .3, salidas: [4, 6], dens: .95, campos: .7, plaza: .9, costa: true, hitos: ['almacen', 'mercado', 'astillero', 'almacen', 'templo', 'posada', 'taberna', 'taberna', 'gremio', 'almacen'] },
  isla:       { n: 'Isla', r: .68, malla: 'mixta', muro: .4, rio: 0, salidas: [4, 6], dens: .9, campos: .5, plaza: .8, isla: true, hitos: ['templo', 'mercado', 'almacen', 'posada', 'taberna', 'torreMago'] },
  ribera:     { n: 'Ciudad sobre el río', r: .8, malla: 'mixta', muro: .6, rio: 1, salidas: [5, 7], dens: .95, campos: .9, plaza: .9, hitos: ['templo', 'mercado', 'noria', 'gremio', 'almacen', 'posada', 'taberna', 'teatro', 'noria'] },
  colonia:    { n: 'Ciudad en damero', r: .76, malla: 'damero', muro: .5, rio: .4, salidas: [4, 4], dens: 1, campos: 1, plaza: 1.2, hitos: ['templo', 'gremio', 'mercado', 'banco', 'taberna', 'termas', 'cuartel', 'posada'] },
  fortaleza:  { n: 'Fortaleza', r: .62, malla: 'radial', muro: 1, rio: .3, salidas: [2, 4], dens: .7, campos: .8, plaza: 1, nucleo: true, foso: true, hitos: ['cuartel', 'patioArmas', 'herreria', 'prision', 'almacen', 'establo', 'templo', 'cuartel'] },
  monasterio: { n: 'Monasterio y aldea', r: .5, malla: 'organica', muro: .3, rio: .5, salidas: [2, 4], dens: .5, campos: 1.8, plaza: .7, centro: 'monasterio', hitos: ['granero', 'jardin', 'posada', 'cementerio', 'panaderia', 'noria'] },
  minera:     { n: 'Pueblo minero', r: .6, malla: 'organica', muro: .25, rio: .4, salidas: [2, 4], dens: .8, campos: .2, plaza: .7, cerros: true, hitos: ['granForja', 'taberna', 'aserradero', 'almacen', 'herreria', 'banco', 'taberna'] },
  campamento: { n: 'Campamento', r: .5, malla: 'organica', muro: .6, rio: .4, salidas: [2, 3], dens: .3, campos: 0, plaza: .9, carpas: true, centro: 'granCarpa', hitos: ['corral', 'patioArmas', 'catapulta', 'catapulta', 'atalaya', 'atalaya'] }
};
const BARRIOS = {
  comun:    ['Casas comunes', ['casa', 'casa', 'casa', 'casa', 'casaL', 'casona', 'hilera']],
  rico:     ['Casas ricas', ['mansion', 'casona', 'casaPatio', 'casaTorre', 'casona', 'casaL']],
  pobre:    ['Casas humildes', ['choza', 'casa', 'casa', 'hilera', 'hilera', 'choza']],
  oficios:  ['Talleres', ['casa', 'casaL', 'almacen', 'herreria', 'panaderia', 'casa', 'hilera', 'alquimista']],
  carpas:   ['Carpas', ['carpa', 'carpa', 'carpa', 'carpa', 'carro', 'hoguera']]
};
/** Lo propio de cada estilo: casas que se mezclan, monumentos, árboles y cosas sueltas en las afueras. */
const SABOR = {
  medieval:     { casas: [], plaza: ['fuente', 'pozo', 'estatua'], arboles: ['arbol', 'arbol', 'bosquete', 'bosquete', 'pino', 'arbusto'], afuera: ['roca', 'molino'], hito: [] },
  gotico:       { casas: ['casaTorre'], plaza: ['estatua', 'obelisco', 'cadalso'], arboles: ['arbol', 'bosquete', 'arbolSeco', 'pino'], afuera: ['cementerio', 'mausoleo', 'ruina'], hito: ['cementerio', 'mausoleo', 'prision'] },
  nordico:      { casas: ['casona', 'casona'], plaza: ['hoguera', 'pozo', 'circulo'], arboles: ['pino', 'pino', 'pino', 'arbusto'], afuera: ['roca', 'nieve', 'circulo'], hito: ['aserradero'] },
  mediterraneo: { casas: ['casaPatio', 'casaPatio'], plaza: ['fuente', 'kiosco', 'relojSol'], arboles: ['arbol', 'arbusto', 'arbusto', 'bosquete'], afuera: ['roca', 'ruina'], hito: ['termas', 'teatro'] },
  oriental:     { casas: ['casaPatio', 'casona'], plaza: ['kiosco', 'estatua', 'fuente'], arboles: ['arbol', 'bosquete', 'arbusto'], afuera: ['roca', 'kiosco'], hito: ['jardin', 'termas'] },
  desierto:     { casas: ['casaPatio', 'casaPatio', 'casa'], plaza: ['pozo', 'obelisco', 'fuente'], arboles: ['palmera', 'palmera', 'roca', 'arbusto'], afuera: ['ruina', 'obelisco', 'roca'], hito: ['zigurat', 'termas'] },
  elfico:       { casas: ['casaArbol', 'casaArbol', 'casaTorre', 'casa'], plaza: ['arbolMayor', 'fuente'], arboles: ['arbol', 'bosquete', 'bosquete', 'sauce', 'arbusto'], afuera: ['circulo', 'arbolMayor', 'cristal'], hito: ['observatorio', 'jardin', 'arbolMayor'] },
  enano:        { casas: ['cueva', 'casaL', 'cueva'], plaza: ['estatua', 'obelisco', 'hoguera'], arboles: ['roca', 'roca', 'arbusto', 'pino'], afuera: ['cerro', 'mina', 'cantera', 'roca'], hito: ['granForja', 'banco'] },
  volcanico:    { casas: ['cueva', 'casaTorre'], plaza: ['obelisco', 'hoguera', 'cristal'], arboles: ['arbolSeco', 'arbolSeco', 'roca'], afuera: ['fumarola', 'fumarola', 'cerro', 'cristal'], hito: ['granForja', 'zigurat'] },
  pantano:      { casas: ['palafito', 'palafito', 'palafito', 'choza'], plaza: ['hoguera', 'pozo', 'estandarte'], arboles: ['sauce', 'sauce', 'juncos', 'juncos', 'arbolSeco', 'hongos'], afuera: ['hongos', 'circulo', 'ruina'], hito: ['alquimista', 'redes'] },
  invierno:     { casas: ['casona', 'casaTorre'], plaza: ['hoguera', 'estatua', 'kiosco'], arboles: ['pino', 'pino', 'pino', 'nieve', 'arbolSeco'], afuera: ['nieve', 'roca', 'cerro'], hito: ['posada', 'observatorio'] },
  arcano:       { casas: ['casaTorre', 'casaL'], plaza: ['portal', 'cristal', 'obelisco'], arboles: ['arbol', 'cristal', 'arbol', 'arbusto'], afuera: ['cristal', 'circulo', 'torreMago'], hito: ['academia', 'torreMago', 'observatorio', 'portal'] },
  pergamino:    { casas: [], plaza: ['fuente', 'estatua', 'relojSol'], arboles: ['arbol', 'arbol', 'bosquete', 'pino'], afuera: ['roca', 'molino', 'ruina'], hito: [] }
};
const NOMBRES = {
  comun: [['Alto', 'Bren', 'Cor', 'Dra', 'Mor', 'Pel', 'Riva', 'Sil', 'Val', 'Zan'], ['dal', 'wen', 'mar', 'heim', 'vel', 'grad', 'mont', 'quel', 'via']],
  elfico: [['Ael', 'Lian', 'Syl', 'Eru', 'Ithil', 'Nae', 'Cala'], ['thir', 'loth', 'driel', 'wen', 'nassë', 'riel', 'lindor']],
  enano: [['Kar', 'Dur', 'Bal', 'Thor', 'Gund', 'Khaz', 'Brom'], ['gar', 'dûm', 'hammer', 'grim', 'duin', 'barak', 'forn']],
  volcanico: [['Ash', 'Kra', 'Vul', 'Igna', 'Pyr', 'Mag', 'Zhar'], ['kor', 'thar', 'rax', 'moth', 'dûn', 'ven', 'gul']],
  pantano: [['Cieno', 'Junco', 'Musgo', 'Bruma', 'Garza', 'Turba'], ['hondo', 'negro', 'bajo', 'viejo', 'quieto', 'largo']],
  invierno: [['Hiel', 'Nev', 'Isk', 'Frost', 'Sno', 'Vinter'], ['gard', 'heim', 'fell', 'holt', 'vik', 'dal']],
  arcano: [['Neo', 'Axi', 'Vex', 'Lumi', 'Ori', 'Zer'], ['nexo', 'tron', 'lux', 'kar', 'vía', 'runa']],
  barrio: { comun: ['Barrio Viejo', 'Santa Lumbre', 'Las Cuatro Esquinas', 'El Bajo', 'Los Tejados', 'La Cruz', 'Barrio Nuevo'], rico: ['Barrio Alto', 'Los Laureles', 'El Mirador', 'Jardines del Duque'], pobre: ['La Hondonada', 'Los Remiendos', 'El Barrial', 'Calle Rota'], oficios: ['Los Herreros', 'La Curtiembre', 'Los Toneleros', 'El Yunque'], rio: ['Río Claro', 'Río Hondo', 'Río de las Garzas', 'Río Pardo', 'Río Sereno'] }
};

// ───────── Índice: qué hay cerca de cada lugar, sin recorrer todo el plano ─────────
const CELDA = 14, clave = (i, j) => (i + 999) * 4099 + j;
function celdas(mapa, [x0, y0, x1, y1], d) { for (let i = Math.floor(x0 / CELDA); i <= Math.floor(x1 / CELDA); i++) for (let j = Math.floor(y0 / CELDA); j <= Math.floor(y1 / CELDA); j++) if (d(mapa.get(clave(i, j)), clave(i, j)) === true) return true; return false; }
const medidas = (q) => { const P = PIEZAS[q.id], c = Math.cos(q.g || 0), s = Math.sin(q.g || 0), w = P.w * (q.s || 1) / 2, h = P.h * (q.s || 1) / 2; return { x: q.x, y: q.y, c, s, w, h, ex: Math.abs(c) * w + Math.abs(s) * h, ey: Math.abs(s) * w + Math.abs(c) * h }; };
const contorno = (m) => [m.x - m.ex, m.y - m.ey, m.x + m.ex, m.y + m.ey];
/** ¿Se pisan dos rectángulos girados? (ejes separadores) */
function choca(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, co = Math.abs(a.c * b.c + a.s * b.s), si = Math.abs(a.c * b.s - a.s * b.c), f = .15;
  return Math.abs(dx * a.c + dy * a.s) < a.w + b.w * co + b.h * si - f && Math.abs(dy * a.c - dx * a.s) < a.h + b.w * si + b.h * co - f
    && Math.abs(dx * b.c + dy * b.s) < b.w + a.w * co + a.h * si - f && Math.abs(dy * b.c - dx * b.s) < b.h + a.w * si + a.h * co - f;
}
const cercano = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return [a[0] + dx * t, a[1] + dy * t]; };
class Indice {
  constructor(p) {
    this.cajas = new Map(); this.tramos = new Map(); this.zonas = [];
    for (const z of p.zonas) this.zona(z); for (const c of p.calles) this.via(c, 'calle'); for (const r of p.rios) this.via(r, 'rio'); for (const m of p.murallas) this.muro(m); for (const q of p.piezas) this.pieza(q);
  }
  meter(mapa, caja, o) { celdas(mapa, caja, (l, k) => { if (l) l.push(o); else mapa.set(k, [o]); }); }
  pieza(q) { const m = medidas(q); this.meter(this.cajas, contorno(m), m); }
  zona(z) { this.zonas.push({ z, b: cajaDe(z.pts) }); }
  via(v, tipo) { const p = tipo === 'muro' ? v.pts : aplanar(v.pts), r = v.w / 2; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i]; this.meter(this.tramos, [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r], { a, b, r, tipo, v }); } }
  muro(m) { this.via({ w: 6, pts: m.cerrada ? [...m.pts, m.pts[0]] : m.pts }, 'muro'); }
  /** La zona de más arriba manda: una isla sobre el mar es tierra. */
  zonaEn(x, y) { for (let i = this.zonas.length - 1; i >= 0; i--) { const { z, b } = this.zonas[i]; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && adentro({ x, y }, z.pts)) return z.t; } return null; }
  mojado(x, y, m = 0) { if (MOJADAS.has(this.zonaEn(x, y))) return true; if (m) for (let k = 0; k < 8; k++) if (MOJADAS.has(this.zonaEn(x + Math.cos(k * .785) * m, y + Math.sin(k * .785) * m))) return true; return false; }
  /** Tramo más cercano a menos de r, saltando los que no interesan. */
  cerca(x, y, r, vale) { let mejor = null, d = r; const vistos = new Set(); celdas(this.tramos, [x - r, y - r, x + r, y + r], (l) => { if (l) for (const t of l) { if (vistos.has(t) || (vale && !vale(t))) continue; vistos.add(t); const q = cercano(x, y, t.a, t.b), e = Math.hypot(q[0] - x, q[1] - y); if (e < d) { d = e; mejor = { t, d: e, p: q }; } } }); return mejor; }
  libre(q, aire = 0, conZonas = true) {
    const m = medidas(q); m.w += aire; m.h += aire; m.ex += aire; m.ey += aire; const caja = contorno(m);
    if (celdas(this.cajas, caja, (l) => l && l.some((o) => choca(m, o)))) return false;
    if (celdas(this.tramos, caja, (l) => l && l.some((t) => { const p = cercano(m.x, m.y, t.a, t.b), dx = p[0] - m.x, dy = p[1] - m.y, d = Math.hypot(dx, dy) || 1e-6, nx = dx / d, ny = dy / d; return d - Math.abs(nx * m.c + ny * m.s) * m.w - Math.abs(ny * m.c - nx * m.s) * m.h < t.r + (t.tipo === 'rio' ? 1.2 : .25); }))) return false;
    if (conZonas && this.zonas.length) for (const [i, j] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const t = this.zonaEn(m.x + i * m.w * m.c - j * m.h * m.s, m.y + i * m.w * m.s + j * m.h * m.c); if (t && !EDIFICABLES.has(t)) return false; }
    return true;
  }
  rumbo(x, y, r = 25) { const c = this.cerca(x, y, r, (t) => t.tipo === 'calle'); return c ? Math.atan2(c.t.b[1] - c.t.a[1], c.t.b[0] - c.t.a[0]) : 0; }
}

// ───────── Azar con semilla ─────────
let rnd = Math.random;
function sorteo(semilla) { let a = 2166136261; for (const c of String(semilla)) a = Math.imul(a ^ c.charCodeAt(0), 16777619); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const uno = (l) => l[Math.floor(rnd() * l.length)], entre = (a, b) => a + rnd() * (b - a), red = (v) => Math.round(v * 100) / 100;
function poner(id, x, y, g = 0, s = 1, ind) { const q = { id, x: red(x), y: red(y), g: red(g), s: red(s), a: red(rnd() * .99) }; plan.piezas.push(q); ind?.pieza(q); return q; }

/** Pinceladas de casas: las que entren alrededor del punto, mirando a la calle. */
function barrio(x, y, tipo, ind, r = 12) {
  const casas = tipo === 'estilo' ? [...BARRIOS.comun[1], ...SABOR[plan.estilo].casas] : (BARRIOS[tipo] || BARRIOS.comun)[1], nuevas = [];
  for (let i = 0; i < 40; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, q = { id: uno(casas), x: px, y: py, g: ind.rumbo(px, py) + (rnd() - .5) * .12, s: entre(.88, 1.1) }; if (ind.libre(q)) nuevas.push(poner(q.id, px, py, q.g, q.s, ind)); }
  return nuevas;
}

/** Arma un asentamiento entero. op: { tipo, muralla, rio, densidad, nombres, semilla }; 'azar' deja elegir al dado. */
function armarCiudad(op) {
  rnd = sorteo(op.semilla);
  const tipo = TIPOS[op.tipo] ? op.tipo : uno(Object.keys(TIPOS)), T = TIPOS[tipo], W = plan.ancho, H = plan.alto, estilo = plan.estilo, sabor = SABOR[estilo];
  const si = (v, p) => { const d = rnd() < p; return v === 'si' || (v !== 'no' && d); };
  const conMuro = si(op.muralla, T.muro), conRio = si(op.rio, T.rio), dens = T.dens * ({ poca: .6, mucha: 1.25 }[op.densidad] || 1);
  const silabas = NOMBRES[estilo] || NOMBRES.comun; plan.nombre = uno(silabas[0]) + uno(silabas[1]);
  const ind = new Indice(plan), esc = Math.min(W, H) / 180, zona = (t, pts, extra) => { const z = { t, pts: pts.map(([x, y]) => [red(x), red(y)]), ...extra }; plan.zonas.push(z); ind.zona(z); return z; };

  // ── Forma: un contorno en coordenadas polares, distinto cada vez
  const medio = Math.min(W / 2, H / 2), base = Math.min(Math.max(medio * T.r, 34), medio * .8);
  const estira = Math.min(W / H, 1) * entre(1, 1 + (W / H - 1) * 1.1), forma = T.foso ? 'estrella' : tipo === 'colonia' ? uno(['cuadrada', 'cuadrada', 'irregular']) : uno(['ovalo', 'irregular', 'irregular', 'cuadrada', 'rinon', 'larga', 'gota']);
  const onda = [2, 3, 4, 5].map((n) => [n, entre(0, 6.283), { irregular: .11, rinon: .05, gota: .04 }[forma] || .03]), giroF = entre(0, 6.283), puntas = Math.round(entre(5, 8));
  const radio = (a) => {
    let k = 1; for (const [n, f, am] of onda) k += Math.cos(a * n + f) * am;
    const b = a - giroF;
    if (forma === 'rinon') k *= 1 - .42 * Math.exp(-(Math.atan2(Math.sin(b), Math.cos(b)) ** 2) / .22);
    if (forma === 'gota') k *= 1 + .22 * Math.cos(b) - .1;
    if (forma === 'larga') k *= 1 / Math.hypot(Math.cos(b) / 1.18, Math.sin(b) / .72);
    if (forma === 'cuadrada') { const c = a - (tipo === 'colonia' ? giroM : giroF); k *= .9 / (Math.abs(Math.cos(c)) ** 5 + Math.abs(Math.sin(c)) ** 5) ** .2; }
    return Math.min(base * k, medio * .88);
  };
  const giroM = rnd() < .4 ? 0 : entre(-.5, .5);
  let cx = W / 2, cy = H / 2 + 5 * esc;
  const costa = T.costa ? uno([0, 1, 2, 3]) * Math.PI / 2 : null; // hacia dónde está el mar
  if (T.costa) { cx -= Math.cos(costa) * W * .07; cy -= Math.sin(costa) * H * .07; }
  const polar = (a, k = 1) => { const r = radio(a) * k; return [cx + Math.cos(a) * r * estira, cy + Math.sin(a) * r]; };

  // ── Agua grande: mar de un lado o todo alrededor
  const lejos = Math.max(W, H) + 400;
  if (T.costa) {
    const nx = Math.round(Math.cos(costa)), ny = Math.round(Math.sin(costa)), largo = nx ? H : W, fondo = (nx ? base * estira : base) * entre(.62, .8), bahia = entre(-.2, .2) * largo, hondo = entre(-.25, .3) * base, f1 = entre(0, 6), f2 = entre(0, 6), pts = [];
    for (let t = -largo / 2 - 430; t <= largo / 2 + 430; t += Math.abs(t) > largo / 2 + 30 ? 25 : 7) { const d = fondo + Math.sin(t / 31 + f1) * 5 * esc + Math.sin(t / 11 + f2) * 1.6 - hondo * Math.exp(-((t - bahia) ** 2) / (2 * (base * .5) ** 2)) + Math.max(0, Math.abs(t) - base * 1.2) * .12; pts.push([cx + nx * d - ny * t, cy + ny * d + nx * t]); }
    const a = pts[0], b = pts[pts.length - 1], mar = [...pts, [b[0] + nx * lejos, b[1] + ny * lejos], [a[0] + nx * lejos, a[1] + ny * lejos]];
    zona('arena', mar.map(([x, y], i) => i < pts.length ? [x - nx * 3.5, y - ny * 3.5] : [x, y])); zona('agua', mar);
  }
  if (T.isla) {
    zona('agua', [[-lejos, -lejos], [W + lejos, -lejos], [W + lejos, H + lejos], [-lejos, H + lejos]]);
    const f = entre(0, 6), borde = (k) => Array.from({ length: 72 }, (_, i) => { const a = i / 72 * 6.283, r = Math.min(radio(a) * 1.16 + 6 + Math.sin(a * 7 + f) * 2.4 + Math.sin(a * 13 + f) * 1.1, medio * .93); return [cx + Math.cos(a) * (r * estira + k), cy + Math.sin(a) * (r + k)]; });
    zona('arena', borde(3.6)); zona('tierra', borde(0));
  }
  // ── Río
  const r0 = T.nucleo ? Math.min(Math.max(base * .36, 21), 44) : 0, rPlaza = (7 + 6 * Math.min(esc, 2)) * T.plaza;
  if (conRio) {
    const w = entre(6, 9) * Math.min(1.9, .6 + esc * .45) * (tipo === 'ribera' ? 1.25 : 1), a = T.costa ? costa + entre(-.25, .25) : T.isla ? entre(0, 6.283) : rnd() < .6 ? entre(-.35, .35) : Math.PI / 2 + entre(-.4, .4);
    const lado = rnd() < .5 ? -1 : 1, corre = T.foso ? base * 1.55 : tipo === 'ribera' ? r0 + rPlaza + w / 2 + 5 : Math.max(r0 + rPlaza + w, base * (conMuro && rnd() < .5 ? 1.16 : entre(.45, .95)));
    const ux = Math.cos(a), uy = Math.sin(a), f = entre(0, 6), amp = Math.min(base * .14, 14), pts = [], L = Math.hypot(W, H) / 2 + 60;
    for (let t = -L; t <= L; t += 13) { const d = lado * (corre + Math.sin(t / (34 * esc) + f) * amp), x = cx + ux * t - uy * d, y = cy + uy * t + ux * d; if ((T.costa || T.isla) && ind.mojado(x, y)) { if (pts.length) { pts.push([x, y]); break; } continue; } if (T.isla && !pts.length && t < -base * .2) continue; pts.push([red(x), red(y)]); }
    if (pts.length > 2) { const r = { w: red(w), pts }; plan.rios.push(r); ind.via(r, 'rio'); }
  }
  const rio = plan.rios[0], enRio = (x, y, m) => ind.cerca(x, y, 14, (t) => t.tipo === 'rio')?.d < (rio?.w || 0) / 2 + m;

  // ── Contorno de la ciudad, corrido hacia adentro donde hay mar
  const nM = Math.max(7, Math.min(30, Math.round(base * 6.283 / 27))), vueltas = T.foso ? puntas * 2 : nM, giroV = entre(0, 6.283);
  const muro = Array.from({ length: vueltas }, (_, i) => { const a = giroV + i / vueltas * 6.283; let k = T.foso ? (i % 2 ? .8 : 1.12) : 1, q = polar(a, k); while (k > .3 && ind.mojado(q[0], q[1], 6)) { k -= .03; q = polar(a, k); } return q.map(red); });
  const dentro = (x, y) => adentro({ x, y }, muro);
  if (T.foso) { const inflar = (d) => muro.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy); return [x + (x - cx) / l * d, y + (y - cy) / l * d]; }), recto = (p) => p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [0, .2, .4, .6, .8].map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }); zona('agua', recto(inflar(12))); zona('tierra', recto(inflar(4))); }
  if (T.cerros) { const a = entre(0, 6.283); for (let i = 0; i < 5 + esc * 4; i++) { const b = a + entre(-1, 1), d = base * entre(1.15, 1.75), x = cx + Math.cos(b) * d * estira, y = cy + Math.sin(b) * d, id = i % 3 === 0 ? 'mina' : uno(['cerro', 'cerro', 'cantera']), q = { id, x, y, g: 0, s: entre(.9, 1.5) }; if (x > 8 && y > 20 && x < W - 8 && y < H - 8 && !ind.mojado(x, y, 6) && ind.libre(q)) poner(id, x, y, 0, q.s, ind); } }

  // ── Centro: plaza o ciudadela
  const redonda = (x, y, r, t, lados, g = 0) => zona(t, Array.from({ length: lados * 4 }, (_, i) => { const k = i / 4, j = Math.floor(k), u = k - j, p = (n) => [x + Math.cos(g + n / lados * 6.283) * r, y + Math.sin(g + n / lados * 6.283) * r * .88], a = p(j), b = p(j + 1); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; }));
  if (T.nucleo) {
    const lados = uno([6, 8, 8, 10]), g = entre(0, 6.283), anillo = Array.from({ length: lados }, (_, i) => [red(cx + Math.cos(g + i / lados * 6.283) * r0), red(cy + Math.sin(g + i / lados * 6.283) * r0 * .92)]);
    redonda(cx, cy, r0 - 2, 'patio', lados, g); const m = { pts: anillo, cerrada: true }; plan.murallas.push(m); ind.muro(m);
    const id = tipo === 'fortaleza' ? 'castillo' : uno(['palacio', 'palacio', 'castillo']); poner(id, cx, cy, 0, (r0 - 5) * 2 / Math.hypot(PIEZAS[id].w, PIEZAS[id].h), ind);
  } else {
    redonda(cx, cy, rPlaza, 'plaza', uno([4, 6, 8, 12]), tipo === 'colonia' ? giroM + .785 : entre(0, 1.5));
    const c = T.centro || uno(sabor.plaza), s = Math.min(1.5, rPlaza * (T.centro ? 1.5 : .8) / Math.max(PIEZAS[c].w, PIEZAS[c].h)); poner(c, cx, cy, 0, Math.max(.7, s), ind);
    if (!T.centro) for (let k = 0; k < 5 * esc; k++) { const a = entre(0, 6.283), d = rPlaza * .68, q = { id: 'puesto', x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * .88, g: a + 1.571, s: 1 }; if (ind.libre(q, .4, false)) poner('puesto', q.x, q.y, q.g, 1, ind); }
  }

  // ── Calles principales: del centro a la puerta y de ahí al borde del mapa (o al muelle)
  const calle = (pts, w) => { const c = { w, pts: pts.map(([x, y]) => [red(x), red(y)]) }; plan.calles.push(c); ind.via(c, 'calle'); return c; };
  const puertas = [], muelles = [], nS = Math.round(entre(...T.salidas) * (esc > 1.7 && T.r > .7 ? 1.3 : 1)), g0 = tipo === 'colonia' ? giroM : entre(0, 6.283), ancha = 3.6 + Math.min(esc, 2.4) * .5;
  const corte = (a) => { const fx = cx + Math.cos(a) * 2000, fy = cy + Math.sin(a) * 2000; let mejor = null, lado = 0; muro.forEach((p, i) => { const q = muro[(i + 1) % muro.length], x = cruce([cx, cy], [fx, fy], p, q); if (x) { mejor = x; lado = Math.atan2(q[1] - p[1], q[0] - p[0]); } }); return mejor && { p: mejor, lado }; };
  for (let i = 0; i < nS; i++) {
    const a = g0 + (i + (tipo === 'colonia' ? 0 : entre(-.22, .22))) / nS * 6.283, c = corte(a); if (!c) continue;
    if (conRio && !T.isla) { const x0 = rio.pts.findIndex((p, j) => j && cruce([cx, cy], c.p, rio.pts[j - 1], p)); if (x0 > 0) { const d = Math.atan2(rio.pts[x0][1] - rio.pts[x0 - 1][1], rio.pts[x0][0] - rio.pts[x0 - 1][0]); if (Math.abs(Math.sin(a - d)) < .42) continue; } }
    const dx = Math.cos(a), dy = Math.sin(a), ini = T.nucleo ? [cx + dx * r0, cy + dy * r0 * .92] : [cx, cy], largo = Math.hypot(c.p[0] - ini[0], c.p[1] - ini[1]), desvio = tipo === 'colonia' ? 0 : entre(-.13, .13) * largo;
    const pts = [ini, [(ini[0] + c.p[0]) / 2 - dy * desvio, (ini[1] + c.p[1]) / 2 + dx * desvio], [c.p[0] - dx * 4, c.p[1] - dy * 4], c.p];
    let x = c.p[0], y = c.p[1], b = a, seco = true; for (let k = 0; k < 60; k++) { x += Math.cos(b) * 12; y += Math.sin(b) * 12; b += entre(-.1, .1); if (rio) { const v = ind.cerca(x, y, rio.w / 2 + 9, (t) => t.tipo === 'rio'); if (v && v.d > .5) { const d = Math.atan2(v.t.b[1] - v.t.a[1], v.t.b[0] - v.t.a[0]); if (Math.abs(Math.sin(b - d)) < .6) { const e = rio.w / 2 + 10 - v.d; x += (x - v.p[0]) / v.d * e; y += (y - v.p[1]) / v.d * e; b = Math.cos(b - d) > 0 ? d : d + Math.PI; } } } if (ind.mojado(x, y) && !(T.foso && k < 2)) { seco = false; x -= Math.cos(b) * 6; y -= Math.sin(b) * 6; if (!ind.mojado(x, y)) pts.push([x, y]); break; } pts.push([x, y]); if (x < -60 || y < -60 || x > W + 60 || y > H + 60) break; }
    calle(pts, red(ancha)); puertas.push({ p: c.p, a, lado: c.lado, seco });
    if (T.nucleo) poner('puerta', ini[0], ini[1], a + Math.PI / 2, .8, ind);
  }
  // ── Muralla
  if (conMuro) { const m = { pts: muro, cerrada: true, ...(T.carpas ? { t: 'empalizada' } : {}) }; plan.murallas.push(m); ind.muro(m); for (const q of puertas) poner('puerta', q.p[0], q.p[1], q.lado, 1, ind); }
  if (T.foso) for (const q of puertas) poner('puenteLevadizo', q.p[0] + Math.cos(q.a) * 9, q.p[1] + Math.sin(q.a) * 9, q.a + Math.PI / 2, 1.05, ind);

  // ── Calles menores
  const sirve = (x, y, aire = 5) => dentro(x, y) && !ind.mojado(x, y, 3) && !enRio(x, y, 2) && !ind.cerca(x, y, aire, (t) => t.tipo === 'muro');
  const porTramos = (pts, w, min = 3) => { let t = []; const sale = () => { if (t.length >= min) calle(t, w); t = []; }; for (const p of pts) if (sirve(p[0], p[1], 4)) t.push(p); else sale(); sale(); };
  const malla = T.malla === 'mixta' ? uno(['organica', 'organica', 'radial', 'damero']) : T.malla;
  if (malla === 'damero') {
    const g = tipo === 'colonia' ? giroM : entre(-.6, .6), paso = entre(22, 31), c = Math.cos(g), s = Math.sin(g), L = base * 2.2;
    for (const eje of [0, 1]) for (let k = -Math.ceil(L / paso); k <= L / paso; k++) { if (!k || rnd() < .08) continue; const pts = []; for (let t = -L; t <= L; t += 5) { const u = eje ? t : k * paso, v = eje ? k * paso : t; pts.push([cx + u * c - v * s, cy + u * s + v * c]); } if (k % 3 === 0 && rio) cruzarRio(pts); else porTramos(pts.filter(([x, y]) => Math.hypot(x - cx, y - cy) > Math.max(r0 + 4, rPlaza * .7)), 2.6); }
    function cruzarRio(pts) { const q = pts.filter(([x, y]) => dentro(x, y) && !ind.mojado(x, y, 3) && !ind.cerca(x, y, 4, (t) => t.tipo === 'muro')); if (q.length > 4) calle(q, 3.2); }
  } else {
    const anillos = malla === 'radial' ? (base > 75 ? (base > 130 ? [.3, .48, .66, .84] : [.4, .62, .84]) : base > 48 ? [.5, .8] : [.66]) : base > 40 && rnd() < .75 ? [entre(.5, .66)] : [];
    for (const k of anillos) { const r = T.nucleo ? Math.max(k, (r0 + 6) / base) : k; if (r > .88) continue; const n = Math.round(base * r * 6.283 / 7), p = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * 6.283, q = polar(a, r), d = Math.hypot(q[0] - cx, q[1] - cy), m = T.nucleo ? r0 + 6 : 0; return d < m ? [cx + Math.cos(a) * m, cy + Math.sin(a) * m] : q; }); porTramos(p, 3); }
    // ramas: salen de las calles que ya están y crecen hasta toparse con otra
    let cola = plan.calles.map((c) => [c, 0]); const tope = malla === 'radial' ? 2 : 3;
    while (cola.length && plan.calles.length < 500) {
      const [madre, nivel] = cola.shift(); if (nivel >= tope) continue;
      const p = aplanar(madre.pts); let falta = entre(12, 22), lado = rnd() < .5 ? 1 : -1;
      for (let i = 1; i < p.length; i++) {
        const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); falta -= l; if (falta > 0) continue; falta = entre(23, 36) * (T.dens < .6 ? 1.4 : 1);
        for (const s of rnd() < .5 ? [lado, -lado] : [lado]) {
          let a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]) + s * (1.571 + entre(-.2, .2)), [x, y] = p[i]; if (!sirve(x, y)) continue;
          const pts = [[x, y]], giro = entre(-.06, .06), max = entre(5, 15); let bien = true, hija;
          for (let k = 0; k < max; k++) { x += Math.cos(a) * 5; y += Math.sin(a) * 5; a += giro + entre(-.07, .07); if (!sirve(x, y, 5.5)) break; const v = ind.cerca(x, y, k < 2 ? 4.5 : 9.5, (t) => t.tipo === 'calle' && (k > 1 || t.v !== madre)); if (v) { if (k < 2) bien = false; else { const d = Math.atan2(v.p[1] - y, v.p[0] - x); if (Math.cos(d - a) > .3) pts.push(v.p); } break; } if (Math.hypot(x - cx, y - cy) < Math.max(r0 + 5, rPlaza + 2)) break; pts.push([x, y]); }
          if (bien && pts.length > 2 && !pts.slice(2, -2).some(([u, v]) => ind.cerca(u, v, 13, (t) => t.tipo === 'calle' && t.v !== madre))) { hija = calle(pts, nivel ? 2 : 2.4); cola.push([hija, nivel + 1]); }
        }
        lado = -lado;
      }
    }
  }
  // ── Puentes donde una calle cruza el río
  if (rio) { const rr = aplanar(rio.pts); for (const c of plan.calles) { const p = aplanar(c.pts); for (let i = 1; i < p.length; i++) for (let j = 1; j < rr.length; j++) { const x = cruce(p[i - 1], p[i], rr[j - 1], rr[j]); if (!x) continue; const a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]), b = Math.atan2(rr[j][1] - rr[j - 1][1], rr[j][0] - rr[j - 1][0]), s = Math.min(2.6, (rio.w / Math.max(.4, Math.abs(Math.sin(a - b))) + 5) / 16); if (!plan.piezas.some((q) => q.id === 'puente' && Math.hypot(q.x - x[0], q.y - x[1]) < 12)) poner('puente', x[0], x[1], a + Math.PI / 2, Math.max(s, .8), ind); } } }

  // ── Barrios: cada uno con su carácter
  const area = base * base * 3.1 * estira, nB = T.carpas || area < 5000 ? 1 : Math.min(9, 2 + Math.floor(area / 9000)), barrios = Array.from({ length: nB }, (_, i) => { const a = g0 + .5 + i / nB * 6.283, [x, y] = polar(a, nB < 3 ? .5 : i % 3 ? .66 : .48); return { x, y, t: T.carpas ? 'carpas' : nB === 1 ? 'comun' : ['comun', 'rico', 'pobre', 'oficios'][(i + Math.floor(Math.abs(g0))) % 4] }; });
  const barrioEn = (x, y) => barrios.reduce((m, b) => { const d = Math.hypot(b.x - x, b.y - y); return d < m[0] ? [d, b] : m; }, [1e9, null])[1];
  const casasDe = (x, y) => { const l = BARRIOS[barrioEn(x, y).t][1]; return !T.carpas && sabor.casas.length && rnd() < .4 ? uno(sabor.casas) : uno(l); };

  // ── Puerto: muelles, barcos y depósitos sobre la orilla
  if (T.costa || T.isla) {
    const orilla = []; for (let a = 0; a < 6.283; a += .035) for (let r = .4; r < 1.7; r += .025) { const q = polar(a, r); if (MOJADAS.has(ind.zonaEn(...q))) { orilla.push([...q, a]); break; } }
    const tope = T.costa ? base * .95 : 1e9; let ultimo = null, n = 0;
    orilla.forEach(([x, y, a], i) => {
      if (x < 6 || y < 16 || x > W - 6 || y > H - 6 || Math.hypot(x - cx, y - cy) > tope * estira) return;
      if (ultimo && Math.hypot(x - ultimo[0], y - ultimo[1]) < (T.isla ? 24 : 13) * Math.max(1, esc * .75)) return;
      const p = orilla[(i + orilla.length - 2) % orilla.length], q = orilla[(i + 2) % orilla.length]; let g = Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.PI / 2; if (Math.cos(g - a) < 0) g += Math.PI; if (T.costa) g = costa + Math.max(-.5, Math.min(.5, Math.atan2(Math.sin(g - costa), Math.cos(g - costa))));
      const s = entre(.9, 1.4), u = Math.cos(g), v = Math.sin(g), m = { id: 'muelle', x: x + u * 6.4 * s, y: y + v * 6.4 * s, g: g + Math.PI / 2, s }; if (!ind.libre(m, 0, false)) return;
      poner('muelle', m.x, m.y, m.g, s, ind); muelles.push([x, y, g]); ultimo = [x, y]; n++;
      for (const l of rnd() < .5 ? [1] : [1, -1]) { const id = esc > 1.2 && rnd() < .3 ? 'galeon' : uno(['barco', 'barco', 'bote', 'bote']), d = 3.2 * s + PIEZAS[id].w / 2, b = { id, x: x + u * 10 * s - v * l * d, y: y + v * 10 * s + u * l * d, g: m.g, s: 1 }; if (ind.libre(b, 0, false) && ind.mojado(b.x, b.y) && ind.mojado(b.x - u * PIEZAS[id].h * .45, b.y - v * PIEZAS[id].h * .45)) poner(id, b.x, b.y, b.g, 1, ind); }
      for (const id of [uno(['almacen', 'almacen', 'grua', 'redes']), 'grua']) for (let k = 7; k < 20; k += 2) { const b = { id, x: x - u * k, y: y - v * k, g: m.g, s: .9 }; if (ind.libre(b)) { poner(id, b.x, b.y, b.g, .9, ind); break; } }
    });
    if (orilla.length) { const fin = orilla.filter(([x, y]) => x > 10 && y > 20 && x < W - 10 && y < H - 10); if (fin.length) { const f = fin[Math.floor(rnd() * fin.length)], d = T.isla ? -5 : -6, q = { id: 'faro', x: f[0] + Math.cos(f[2]) * d, y: f[1] + Math.sin(f[2]) * d, g: f[2], s: 1 }; if (ind.libre(q)) poner('faro', q.x, q.y, q.g, 1, ind); } }
    for (let i = 0; i < 40 * esc; i++) { const id = uno(['barco', 'bote', 'bote', 'islote', 'galeon', 'roca']), q = { id, x: entre(8, W - 8), y: entre(20, H - 8), g: entre(0, 6.283), s: 1 }; if (i % (id === 'islote' ? 3 : 2) === 0 && ind.mojado(q.x, q.y) && [0, 1, 2, 3, 4, 5].every((k) => ind.mojado(q.x + Math.cos(k * 1.047) * 13, q.y + Math.sin(k * 1.047) * 13)) && ind.libre(q, 3, false)) poner(id, q.x, q.y, q.g, 1, ind); }
  }

  // ── Hitos
  const grande = (id, k0 = .12, k1 = .85) => {
    if (id === 'noria') { // va pegada al agua; sin río no hay molino
      if (rio) for (let i = 0; i < 60; i++) { const j = 1 + Math.floor(rnd() * (rio.pts.length - 2)), p = rio.pts[j], n = rio.pts[j + 1], a = Math.atan2(n[1] - p[1], n[0] - p[0]), l = rnd() < .5 ? 1 : -1, d = rio.w / 2 + 6.4, q = { id, x: p[0] - Math.sin(a) * l * d, y: p[1] + Math.cos(a) * l * d, g: a - l * Math.PI / 2, s: 1 }; if (q.x > 8 && q.y > 20 && q.x < W - 8 && q.y < H - 8 && ind.libre(q)) return poner(id, q.x, q.y, q.g, 1, ind); }
      return null;
    }
    for (let i = 0; i < 260; i++) { const a = entre(0, 6.283), [x, y] = polar(a, Math.sqrt(entre(k0 * k0, k1 * k1))), s = i > 180 ? .8 : 1, v = ind.cerca(x, y, 22, (t) => t.tipo === 'calle'); let q = { id, x, y, g: v ? Math.atan2(v.t.b[1] - v.t.a[1], v.t.b[0] - v.t.a[0]) : 0, s };
    if (v) { const P = PIEZAS[id], l = Math.hypot(x - v.p[0], y - v.p[1]) || 1, d = v.t.r + P.h * s / 2 + .6; q.x = v.p[0] + (x - v.p[0]) / l * d; q.y = v.p[1] + (y - v.p[1]) / l * d; if ((x - v.p[0]) * -Math.sin(q.g) + (y - v.p[1]) * Math.cos(q.g) > 0) q.g += Math.PI; }
    if (dentro(q.x, q.y) && ind.libre(q)) return poner(id, q.x, q.y, q.g, s, ind); } return null; };
  const veces = Math.max(1, Math.round(area / 26000)); for (let v = 0; v < veces; v++) for (const id of [...T.hitos, ...(T.r > .45 && !T.carpas ? sabor.hito : [])]) if (!v || !['catedral', 'castillo', 'coliseo', 'academia', 'palacio'].includes(id)) grande(id, v ? .35 : .12);
  if (area > 16000) for (let i = 0; i < area / 9000; i++) { const c = uno(plan.calles), p = uno(c.pts); if (sirve(...p, 9) && Math.hypot(p[0] - cx, p[1] - cy) > rPlaza + 22) { const r = entre(6, 9), q = { id: uno(sabor.plaza.filter((d) => PIEZAS[d].w < 9)), x: p[0], y: p[1], g: 0, s: .9 }; if (q.id && !celdas(ind.cajas, [p[0] - r, p[1] - r, p[0] + r, p[1] + r], (l) => l && l.some((o) => Math.hypot(o.x - p[0], o.y - p[1]) < r + Math.max(o.w, o.h)))) { redonda(p[0], p[1], r, rnd() < .3 ? 'jardin' : 'plaza', uno([4, 6, 8])); poner(q.id, p[0], p[1], 0, .9, ind); } } }

  // ── Casas: primero en fila sobre las calles, después rellenan las manzanas
  const enFila = (c, prob) => { const p = aplanar(c.pts); for (const l of [1, -1]) { let falta = entre(0, 3), i = 1, t = 0; while (i < p.length) { const a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; if (t + falta > L) { falta -= L - t; t = 0; i++; continue; } t += falta; const g = Math.atan2(b[1] - a[1], b[0] - a[0]), x = a[0] + (b[0] - a[0]) * t / L, y = a[1] + (b[1] - a[1]) * t / L, adent = dentro(x, y); falta = 1.4; if (x < -4 || y < -4 || x > W + 4 || y > H + 4) continue; if (rnd() > (adent ? prob : prob * .3 * Math.max(0, 1 - (Math.hypot((x - cx) / estira, y - cy) - base) / (base * .5)))) { falta = entre(3, 7); continue; } const id = casasDe(x, y), P = PIEZAS[id], s = entre(.86, 1.08), d = c.w / 2 + P.h * s / 2 + .5 + rnd() * .5, q = { id, x: x - Math.sin(g) * l * d, y: y + Math.cos(g) * l * d, g: g + (l > 0 ? Math.PI : 0) + entre(-.04, .04), s }; if (ind.libre(q)) { poner(id, q.x, q.y, q.g, s, ind); falta = P.w * s + entre(.1, 1.3); } } } };
  for (const c of plan.calles) enFila(c, Math.min(.98, .55 + dens * .45));
  if (T.carpas) for (let i = 0; i < area / 260; i++) { const a = entre(0, 6.283), [x, y] = polar(a, Math.sqrt(rnd()) * .85), f = { id: 'hoguera', x, y, g: 0, s: 1 }; if (!sirve(x, y, 9) || !ind.libre(f, 5)) continue; poner('hoguera', x, y, 0, 1, ind); const n = Math.round(entre(4, 7)), g = entre(0, 6); for (let k = 0; k < n; k++) { const b = g + k / n * 6.283, q = { id: 'carpa', x: x + Math.cos(b) * 7, y: y + Math.sin(b) * 7, g: b, s: entre(.85, 1) }; if (dentro(q.x, q.y) && ind.libre(q)) poner('carpa', q.x, q.y, q.g, q.s, ind); } }
  for (let i = 0, n = area / 9 * dens; i < n; i++) { const [x, y] = polar(entre(0, 6.283), Math.sqrt(rnd())); if (T.dens < .6 && rnd() < .6) continue; const id = i < n * .8 ? casasDe(x, y) : uno(['casa', 'choza', 'arbol', 'arbusto']), q = { id, x, y, g: ind.rumbo(x, y, 30) + (rnd() < .3 ? 1.571 : 0), s: entre(.8, 1) }; if (dentro(x, y) && ind.libre(q, .25)) poner(id, x, y, q.g, q.s, ind); }
  const arbolChico = sabor.arboles.filter((d) => PIEZAS[d].w < 8); for (let i = 0; i < area / 26; i++) { const [x, y] = polar(entre(0, 6.283), Math.sqrt(rnd())), id = uno(arbolChico), q = { id, x, y, g: 0, s: entre(.45, .8) }; if (dentro(x, y) && ind.libre(q)) poner(id, x, y, 0, q.s, ind); }

  // ── Afueras: parcelas, granjas, bosques y árboles sueltos
  const fuera = (x, y, m = 9) => x > -6 && y > 14 && x < W + 6 && y < H + 6 && !dentro(x, y) && !ind.mojado(x, y, 3) && !ind.cerca(x, y, m, (t) => t.tipo === 'muro');
  const cultivos = estilo === 'pantano' ? ['huerta', 'barro', 'huerta'] : estilo === 'volcanico' ? ['roca', 'huerta', 'barro'] : estilo === 'enano' ? ['roca', 'huerta', 'campo', 'roca'] : estilo === 'arcano' ? ['jardin', 'huerta', 'campo'] : estilo === 'desierto' ? ['huerta', 'vinedo', 'campo'] : estilo === 'invierno' || estilo === 'nordico' ? ['campo', 'nieve', 'huerta'] : ['campo', 'campo', 'huerta', 'vinedo'], resto = W * H - area;
  let parcelas = 0; for (let i = 0; i < resto / 90 && parcelas < resto / 1900 * T.campos; i++) {
    const a = entre(0, 6.283), [x, y] = polar(a, entre(1.1, 2)), g = ind.rumbo(x, y, 60) + entre(-.1, .1), w = entre(7, 14), h = entre(6, 10), c = Math.cos(g), s = Math.sin(g), pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { u *= w * entre(.88, 1.08); v *= h * entre(.88, 1.08); return [x + u * c - v * s, y + u * s + v * c]; });
    const m = { x, y, c, s, w: w + 1, h: h + 1, ex: 0, ey: 0 }; m.ex = Math.abs(c) * m.w + Math.abs(s) * m.h; m.ey = Math.abs(s) * m.w + Math.abs(c) * m.h;
    if (!pts.every(([u, v]) => fuera(u, v, 7) && !ind.zonaEn(u, v)) || !fuera(x, y) || ind.zonaEn(x, y) || celdas(ind.cajas, contorno(m), (l) => l && l.some((o) => choca(m, o)))) continue;
    if (celdas(ind.tramos, contorno(m), (l) => l && l.some((t) => { const p = cercano(x, y, t.a, t.b), dx = p[0] - x, dy = p[1] - y; return Math.abs(dx * c + dy * s) < m.w + t.r && Math.abs(dy * c - dx * s) < m.h + t.r; }))) continue;
    if (pts.some(([u, v]) => ind.zonas.some((z) => z.z.g !== undefined && adentro({ x: u, y: v }, z.z.pts)))) continue;
    // puntos en los lados para que la curva no redondee la parcela
    zona(uno(cultivos), pts.flatMap((p, j) => { const q = pts[(j + 1) % 4]; return [.02, .34, .66, .98].map((t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }), { g: red(g) }); parcelas++;
    if (rnd() < .45) for (const id of [uno(['granero', 'casa', 'casaL', 'establo']), uno(['silo', 'casa', 'corral', 'arbol'])]) for (let k = 0; k < 6; k++) { const b = entre(0, 6.283), q = { id, x: x + Math.cos(b) * (w + 7), y: y + Math.sin(b) * (h + 7), g, s: 1 }; if (fuera(q.x, q.y, 8) && ind.libre(q)) { poner(id, q.x, q.y, g, 1, ind); break; } }
  }
  const nBosques = estilo === 'desierto' || estilo === 'volcanico' ? 0 : Math.round(resto / 9000 * (estilo === 'elfico' ? 1.6 : 1));
  for (let i = 0, k = 0; i < nBosques * 8 && k < nBosques; i++) { const x = entre(0, W), y = entre(20, H), r = entre(9, 17) * Math.min(1.5, .7 + esc * .3), f = entre(0, 6), pts = Array.from({ length: 18 }, (_, j) => { const a = j / 18 * 6.283, q = r * (1 + .2 * Math.sin(a * 3 + f) + .12 * Math.sin(a * 5 + f * 2)); return [x + Math.cos(a) * q * 1.25, y + Math.sin(a) * q]; }); if (!fuera(x, y, 12) || !pts.every(([u, v]) => !dentro(u, v) && !ind.zonaEn(u, v) && !ind.cerca(u, v, 8)) || ind.cerca(x, y, r + 3) || ind.zonaEn(x, y)) continue; if (celdas(ind.cajas, [x - r * 1.3, y - r, x + r * 1.3, y + r], (l) => l && l.some((o) => Math.hypot(o.x - x, o.y - y) < r + o.w))) continue; zona('bosque', pts); k++; }
  // lagunas: de lava, de barro, de hielo o de agua según el lugar
  const charco = { volcanico: 'lava', pantano: 'foso' }[estilo] || 'agua', nCh = { volcanico: 7, pantano: 9, elfico: 3, invierno: 2, nordico: 2, arcano: 2, desierto: 1 }[estilo] ?? 1;
  for (let i = 0, k = 0; i < 60 * esc && k < nCh * esc; i++) { const x = entre(6, W - 6), y = entre(26, H - 6), r = entre(5, 11), f = entre(0, 6), pts = Array.from({ length: 20 }, (_, j) => { const a = j / 20 * 6.283, q = r * (1 + .22 * Math.sin(a * 2 + f) + .12 * Math.sin(a * 5 + f * 3)); return [x + Math.cos(a) * q * 1.35, y + Math.sin(a) * q]; }); if (!fuera(x, y, 14) || ind.cerca(x, y, r + 7) || !pts.every(([u, v]) => !dentro(u, v) && !ind.zonaEn(u, v) && !ind.cerca(u, v, 5)) || ind.zonaEn(x, y) || celdas(ind.cajas, [x - r * 1.6, y - r * 1.3, x + r * 1.6, y + r * 1.3], (l) => l && l.some((o) => Math.hypot(o.x - x, o.y - y) < r * 1.3 + Math.max(o.w, o.h)))) continue; zona(charco, pts); k++; }
  for (const id of sabor.afuera) for (let v = 0; v < Math.max(1, esc); v++) for (let i = 0; i < 30; i++) { const q = { id, x: entre(10, W - 10), y: entre(24, H - 10), g: 0, s: entre(.85, 1.2) }; if (fuera(q.x, q.y, 14) && ind.libre(q, 1)) { poner(id, q.x, q.y, 0, q.s, ind); break; } }
  // los árboles sueltos van en manchones: se siembran donde una onda suave lo permite
  const f1 = entre(0, 9), f2 = entre(0, 9), mancha = (x, y) => Math.sin(x / 23 + f1) + Math.sin(y / 19 + f2) + Math.sin((x + y) / 37 + f1 * f2);
  for (let i = 0; i < resto / 48; i++) { const x = entre(0, W), y = entre(14, H); if (mancha(x, y) < entre(-1.6, 1.2)) continue; const id = uno(sabor.arboles), q = { id, x, y, g: 0, s: entre(.75, 1.15) }; if (fuera(x, y, 6) && ind.libre(q)) poner(id, x, y, 0, q.s, ind); }

  // ── Nombres
  if (op.nombres !== false) {
    const usados = new Set(), dar = (l) => { const q = l.filter((t) => !usados.has(t)); const t = uno(q.length ? q : l); usados.add(t); return t; }, t = Math.min(1.7, Math.max(.85, esc * .72));
    if (nB > 2) for (const b of barrios) if (dentro(b.x, b.y)) plan.nombres.push({ t: dar(NOMBRES.barrio[b.t] || NOMBRES.barrio.comun), x: red(b.x), y: red(b.y), s: red(t) });
    if (rio) { const v = rio.pts.filter(([x, y]) => x > 24 && x < W - 24 && y > 26 && y < H - 12 && !dentro(x, y)); if (v.length) { const p = v[v.length >> 1]; plan.nombres.push({ t: estilo === 'volcanico' ? 'Río de Brasas' : dar(NOMBRES.barrio.rio), x: p[0], y: p[1], s: red(t) }); } }
  }
  rnd = Math.random; return tipo;
}
/** Punto donde se cortan dos segmentos, o null. */
function cruce(a, b, c, d) { const x = b[0] - a[0], y = b[1] - a[1], u = d[0] - c[0], v = d[1] - c[1], k = x * v - y * u; if (Math.abs(k) < 1e-9) return null; const t = ((c[0] - a[0]) * v - (c[1] - a[1]) * u) / k, s = ((c[0] - a[0]) * y - (c[1] - a[1]) * x) / k; return t >= 0 && t <= 1 && s >= 0 && s <= 1 ? [a[0] + x * t, a[1] + y * t] : null; }
