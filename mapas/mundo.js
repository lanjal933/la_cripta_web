// Editor de mundos y regiones: casillas pintadas (suelo, relieve, bosque), ríos, caminos, lugares y nombres.
'use strict';

const $ = (id) => document.getElementById(id);
const lienzo = $('lienzo'), ctx = lienzo.getContext('2d');
let COLS = 200, FILAS = 140, editable = false;
const MIN = 60, MAX = 360;
/** Los mapas grandes se dibujan con menos píxeles por casilla para que sigan siendo fluidos. */
const finura = (tope, pixeles) => Math.min(tope, Math.sqrt(pixeles / (COLS * FILAS)));
const medidas = () => { COLS = plan.cols; FILAS = plan.filas; };

const HERRAMIENTAS = [
  ['tierra', 'Tierra', 'Pintá continentes e islas con el suelo elegido.'],
  ['mar', 'Mar', 'Pintá agua para recortar costas y abrir lagos.'],
  ['montana', 'Montañas', 'Pintá cordilleras sobre la tierra.'],
  ['colina', 'Colinas', 'Pintá lomas y tierras altas.'],
  ['bosque', 'Bosque', 'Pintá bosques. El color depende del suelo.'],
  ['llano', 'Despejar', 'Quita montañas, colinas y bosques.'],
  ['rellenar', 'Rellenar', 'Tocá una zona y cambia entera al suelo elegido. Podés deshacerlo.'],
  ['forma', 'Formas', 'Dibujá una figura, natural o recta, y rellenala con lo que quieras.'],
  ['territorio', 'Territorio', 'Pintá la tierra que es del reino elegido.'],
  ['rio', 'Río', 'Dibujá desde el nacimiento hasta la desembocadura.'],
  ['camino', 'Camino', 'Dibujá un camino entre dos puntos.'],
  ['lugar', 'Lugar', 'Tocá para poner un lugar y escribí su nombre.'],
  ['texto', 'Nombre', 'Tocá para escribir el nombre de una región o un mar.'],
  ['elegir', 'Elegir', 'Tocá un lugar, nombre, río o camino. Arrastrá para mover.'],
  ['medir', 'Medir', 'Tocá el mapa para marcar el recorrido. Con Escape empezás de nuevo.'],
  ['mano', 'Mover', 'Arrastrá para mover la vista. Con la rueda hacés zoom.']
];
const ZONAS = [null, 'Pradera', 'Desierto', 'Nieve', 'Pantano', 'Estepa', 'Tierra quemada', 'Selva', 'Sabana', 'Volcánica con lava', 'Glaciar', 'Cañón rojo', 'Bosque encantado', 'Tierras sombrías', 'Bosque de hongos', 'Salar', 'Bosque otoñal', 'Taiga', 'Brezal', 'Campos de cultivo', 'Costa tropical', 'Campo de cristales', 'Bosque de cerezos', 'Campos de lavanda', 'Yermo de ceniza', 'Bambusal', 'Manglar', 'Pradera florida', 'Tierra corrupta', 'Tundra'];
const COLOR_ZONA = [null, '#8ea24e', '#e2c084', '#eef3f7', '#5c6c3c', '#b09a5c', '#54463f', '#3a8038', '#ca9e54', '#c8481e', '#b8dcee', '#c4683c', '#3c9c84', '#503e62', '#a0506c', '#f0eae0', '#cc7428', '#3e6a50', '#946a88', '#c4b452', '#f4e6b8', '#9488d0', '#e094b0', '#8c78c4', '#8c8886', '#86aa52', '#4c7c5c', '#a8c860', '#6c3c6c', '#a8a07c'];
const GRUPOS_ZONA = { Templadas: [1, 27, 19, 5, 18, 16, 4, 22, 23, 25], Frías: [17, 29, 3, 10], Cálidas: [7, 26, 8, 2, 20, 11, 15], Fantásticas: [12, 14, 21, 9, 6, 13, 28, 24] };
/** Zonas que ya vienen con bosque al pintarlas. */
const BOSCOSAS = new Set([7, 12, 14, 16, 17, 22, 25, 26]);
const LUGARES = {
  Poblaciones: { ciudad: 'Ciudad', pueblo: 'Pueblo', castillo: 'Castillo', puerto: 'Puerto', elfica: 'Ciudad élfica', enana: 'Fortaleza enana', desierto: 'Ciudad del desierto', flotante: 'Ciudad flotante' },
  Construcciones: { torre: 'Torre', templo: 'Templo', faro: 'Faro', molino: 'Molino', posada: 'Posada', monasterio: 'Monasterio', observatorio: 'Observatorio', granja: 'Granja', mercado: 'Feria', obelisco: 'Obelisco', torneo: 'Liza de torneo', puente: 'Puente', mina: 'Mina', campamento: 'Campamento', coloso: 'Coloso', piramide: 'Pirámide', coliseo: 'Coliseo', biblioteca: 'Biblioteca', herreria: 'Herrería', aserradero: 'Aserradero', santuario: 'Santuario' },
  Peligros: { mazmorra: 'Mazmorra', ruinas: 'Ruinas', dragon: 'Guarida de dragón', cueva: 'Cueva', cementerio: 'Cementerio', batalla: 'Campo de batalla', portal: 'Portal', nido: 'Nido de grifo', osamenta: 'Huesos de titán', fortin: 'Fuerte enemigo', aranas: 'Nido de arañas', tumulo: 'Túmulo', bruja: 'Cabaña de bruja', torreoscura: 'Torre oscura' },
  Naturaleza: { volcan: 'Volcán', arbol: 'Árbol gigante', circulo: 'Círculo de piedras', oasis: 'Oasis', cascada: 'Cascada', geiser: 'Géiser', cristal: 'Cristal gigante', crater: 'Cráter', hongo: 'Hongo gigante', termas: 'Aguas termales' },
  Mar: { barco: 'Barco', naufragio: 'Naufragio', serpiente: 'Monstruo marino', kraken: 'Kraken', ballena: 'Ballena', remolino: 'Remolino' }
};
/** Tipo de ciudad 3D que le toca a cada población. */
const CIUDAD_3D = { pueblo: 'aldea', ciudad: 'ciudad', castillo: 'castillo', puerto: 'puerto', elfica: 'elfica', enana: 'enana', desierto: 'desierto', flotante: 'flotante' };

// ───────── Estilos del mapa ─────────
/** Los que van sobre papel llevan ilustraciones (mundo-arte.js). El color es el del fondo mientras se dibuja. */
const ESTILOS = { realista: ['Relieve realista', '#14243c'], invierno: ['Invierno', '#4a6478'], nocturno: ['Nocturno', '#070c1e'], pergamino: ['Pergamino ilustrado', '#cbbf9c', true], tinta: ['Tinta antigua', '#efe7d3', true], acuarela: ['Acuarela', '#eef3f1', true] };
const enPapel = (p) => !!ESTILOS[p.estilo]?.[2];
/** Cambia los colores de un dibujo ya hecho para que pegue con el estilo del mapa. */
const Tono = (() => {
  const tope = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const REGLAS = {
    tinta: (d, i, l) => { const t = tope((l - 46) / 150) ** .8; d[i] = 30 + 216 * t; d[i + 1] = 24 + 212 * t; d[i + 2] = 22 + 194 * t; },
    // más color, y la línea oscura pasa a un gris azulado transparente
    acuarela: (d, i, l) => { const k = tope((110 - l) / 80) * .62; for (let c = 0; c < 3; c++) { const v = l + (d[i + c] - l) * 1.35; d[i + c] = v + ([92, 112, 132][c] - v) * k + 8; } d[i + 3] *= .9; },
    // lo amarillo y naranja vivo queda prendido: son ventanas, faroles y fuego
    nocturno: (d, i, l) => { const r = d[i], v = d[i + 1], b = d[i + 2], luz = tope((r - 205) / 35) * tope((r - b - 70) / 60), n = [l * .34 + r * .2, l * .4 + v * .2, l * .54 + b * .24 + 10]; for (let c = 0; c < 3; c++) d[i + c] = n[c] + (d[i + c] - n[c]) * luz; },
    // nieve sobre todo lo que da a la luz
    nevada: (d, i, l) => { const k = tope((l - 66) / 110, 0, .74); d[i] += (240 - d[i]) * k; d[i + 1] += (246 - d[i + 1]) * k; d[i + 2] += (252 - d[i + 2]) * k; }
  };
  return {
    tiene: (estilo) => estilo in REGLAS,
    virar(c, estilo) {
      const regla = REGLAS[estilo]; if (!regla || !c.width) return c;
      const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]) regla(d, i, d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11);
      g.putImageData(im, 0, 0); return c;
    }
  };
})();

const vacio = () => ({ v: 1, tipo: 'mundo', cols: COLS, filas: FILAS, titulo: 'Tierras sin nombre', estilo: 'realista', rejilla: '', escala: 5, semilla: 1,
  bioma: new Array(COLS * FILAS).fill(0), relieve: new Array(COLS * FILAS).fill(0), bosque: new Array(COLS * FILAS).fill(0), rios: [], caminos: [], lugares: [], textos: [] });
let plan = vacio();
const pasado = [], futuro = [];

function leer(texto) {
  const p = JSON.parse(texto), n = p.cols * p.filas;
  if (p.v !== 1 || p.tipo !== 'mundo' || !(p.cols >= MIN && p.cols <= MAX && p.filas >= MIN && p.filas <= MAX) || p.bioma.length !== n || p.relieve.length !== n || p.bosque.length !== n) throw new Error('No es un plano de mundo de este editor.');
  for (const c of ['rios', 'caminos', 'lugares', 'textos']) if (!Array.isArray(p[c])) throw new Error('El plano está incompleto.');
  return p;
}
function recordar() { pasado.push(JSON.stringify(plan)); if (pasado.length > 40) pasado.shift(); futuro.length = 0; }
function cambiado(terreno = true) { medidas(); llenarIr(); pintar(); if (terreno) pedir(); else reilustrar(); dispatchEvent(new Event('plan:cambio')); }
function viajar(de, a) {
  if (!de.length) return;
  a.push(JSON.stringify(plan)); plan = JSON.parse(de.pop());
  if (plan.cols !== COLS || plan.filas !== FILAS) { base = dibujos = null; camTocada = false; encuadrar(); }
  elegir(null); sincronizar(); cambiado();
}

// ───────── Terreno (en otro hilo) ─────────
// la página puede estar en otra carpeta (pages/atlas.html): los archivos se piden junto a este script
const RAIZ = document.currentScript.src.replace(/[^/]*$/, '');
const motor = new Worker(RAIZ + 'mundo-motor.js');
const esperas = new Map();
let serie = 0;
motor.onmessage = ({ data }) => { esperas.get(data.id)?.(data); esperas.delete(data.id); };
motor.onerror = (e) => { $('estado').textContent = 'El motor falló: ' + e.message; };

async function render(p, px) {
  const r = await new Promise((ok) => { const id = ++serie; esperas.set(id, ok); motor.postMessage({ id, plan: p, px }); });
  const c = document.createElement('canvas'); c.width = r.W; c.height = r.H;
  c.getContext('2d').putImageData(new ImageData(r.img, r.W, r.H), 0, 0);
  return { lienzo: c, ms: r.ms };
}
let base = null, hecho = null, pendiente = false, ocupado = false;
async function pedir() {
  pendiente = true;
  if (ocupado) return;
  ocupado = true;
  while (pendiente) {
    pendiente = false;
    $('estado').textContent = 'Dibujando…';
    const p = JSON.parse(JSON.stringify(plan));
    const [r] = await Promise.all([render(p, finura(COLS * FILAS < 18000 ? 14 : 8, 4e6)), arteListo]);
    ilustrar(p); base = r.lienzo; hecho = p;
    $('estado').textContent = `${COLS * plan.escala} × ${FILAS * plan.escala} km · dibujado en ${(r.ms / 1000).toFixed(1)} s`;
    pintar();
  }
  ocupado = false;
}

// ───────── Dibujo encima del terreno (mundo-arte.js) ─────────
const hash = (a, b) => { let n = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
let arte = null;
const cargarScript = (src) => new Promise((ok, mal) => {
  const s = document.createElement('script'); s.src = src;
  s.onload = ok; s.onerror = () => { $('estado').textContent = 'No pude cargar los dibujos del mapa.'; mal(new Error(src)); };
  document.head.append(s);
});
const arteListo = cargarScript(RAIZ + 'mundo-pueblos.js').then(() => cargarScript(RAIZ + 'mundo-arte.js')).then(() => { arte = Arte; });
arteListo.then(() => pintar(), () => {});
/** Dibuja un lugar suelto centrado en el origen. Lo usa ui.js para la paleta; si los dibujos no cargaron, espera. */
function icono(g, tipo) { if (arte) arte.icono(g, tipo, 0, .5, .8); else arteListo.then(() => icono(g, tipo), () => {}); }
/** Las ilustraciones del pergamino van en su propio lienzo: son muchas para redibujarlas en cada cuadro. */
let dibujos = null, relojDibujos = 0;
function ilustrar(p) {
  if (!enPapel(p)) { dibujos = null; return; }
  const c = document.createElement('canvas'), k = finura(16, 9e6); c.width = p.cols * k; c.height = p.filas * k;
  const g = c.getContext('2d'); g.scale(k, k); arte.ilustrar(g, p); dibujos = c;
}
/** Un lugar o camino nuevo despeja los dibujitos que tiene debajo. */
function reilustrar() {
  clearTimeout(relojDibujos);
  if (enPapel(plan)) relojDibujos = setTimeout(() => { if (arte && !ocupado && hecho?.estilo === plan.estilo) { ilustrar(plan); pintar(); } }, 250);
}
/** La ciudad 3D de un lugar es siempre la misma: su semilla queda fija aunque después lo muevas. */
const semilla3D = (l) => l.semilla3d || 1 + Math.floor(hash(Math.round(l.x * 10) + plan.semilla * 7919, Math.round(l.y * 10)) * 999998);
const enlace3D = (l) => `${RAIZ}ciudad.html?tipo=${l.estilo === 'gotico' ? 'gotica' : CIUDAD_3D[l.tipo]}&semilla=${semilla3D(l)}&nombre=${encodeURIComponent(l.nombre)}${l.estilo === 'gotico' ? '&hora=noche' : ''}`;
const FORMAS_CIUDAD = { '': 'Forma al azar', redonda: 'Redonda', irregular: 'Irregular', alargada: 'Alargada', cuadrada: 'Cuadrada', estrella: 'Estrella', doble: 'Dos barrios', triangular: 'Triangular', hexagonal: 'Hexagonal', ovalada: 'Ovalada', cruz: 'En cruz', trebol: 'Trébol', medialuna: 'Media luna' };
const ESTILOS_CIUDAD = { '': 'Según el tipo', gotico: 'Gótico', nordico: 'Nórdico', mediterraneo: 'Mediterráneo', oriental: 'Oriental', imperial: 'Imperial', tribal: 'Tribal', helada: 'De hielo', arcana: 'Arcana', infernal: 'Infernal', ruinas: 'En ruinas' };

// ───────── Cámara y pantalla ─────────
const cam = { x: 0, y: 0, z: 4 };
let camTocada = false; // hasta que alguien mueva la vista, el mapa se reencuadra solo
function encuadrar() {
  medidas();
  const { width: w, height: h } = lienzo.getBoundingClientRect();
  cam.z = Math.max(.5, Math.min(w / (COLS + 6), h / (FILAS + 6)));
  cam.x = (w - COLS * cam.z) / 2; cam.y = (h - FILAS * cam.z) / 2;
}
function medir() {
  const r = lienzo.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  lienzo.width = r.width * d; lienzo.height = r.height * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  if (!camTocada) encuadrar();
  pintar();
}
/** Herramientas que viven en otro archivo (mundo-politica.js): { abajo, mover, soltar, pintar }. */
const EXTRA = {};
let herramienta = 'tierra', verDM = true, puntero = null, gesto = null, elegido = null;

function pintar() {
  medidas();
  const { width, height } = lienzo.getBoundingClientRect();
  ctx.clearRect(0, 0, width, height);
  ctx.save(); ctx.translate(cam.x, cam.y); ctx.scale(cam.z, cam.z);
  ctx.beginPath(); ctx.rect(0, 0, COLS, FILAS); ctx.save(); ctx.clip();
  ctx.fillStyle = (ESTILOS[plan.estilo] || ESTILOS.realista)[1]; ctx.fillRect(0, 0, COLS, FILAS);
  if (base) ctx.drawImage(base, 0, 0, COLS, FILAS);
  if (base && dibujos) ctx.drawImage(dibujos, 0, 0, COLS, FILAS);
  // lo pintado que todavía no se dibujó
  if (gesto?.celdas) {
    ctx.globalAlpha = .75; ctx.fillStyle = herramienta === 'tierra' ? COLOR_ZONA[+$('bioma').value] : herramienta === 'mar' ? 'rgba(40,90,130,.7)' : herramienta === 'montana' ? 'rgba(120,105,90,.75)' : herramienta === 'bosque' ? 'rgba(40,80,40,.7)' : 'rgba(255,220,130,.5)';
    for (const n of gesto.celdas) ctx.fillRect(n % COLS, n / COLS | 0, 1, 1);
    ctx.globalAlpha = 1;
  }
  if (arte) arte.capa(ctx, plan, verDM);
  if (arte && gesto?.linea && gesto.linea.length > 1) { arte.trazar(ctx, gesto.linea); ctx.strokeStyle = herramienta === 'rio' ? '#4fa6d8' : '#ffd76a'; ctx.lineWidth = .8; ctx.stroke(); }
  if (arte) arte.adornos(ctx, plan);
  if (editable) EXTRA[herramienta]?.pintar?.(ctx);
  pintarMedida();
  ctx.restore();
  if (elegido && arte) {
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2 / cam.z;
    if (Array.isArray(elegido.obj)) { arte.trazar(ctx, elegido.obj); ctx.lineWidth = 5 / cam.z; ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(elegido.obj.x, elegido.obj.y, elegido.lista === 'lugares' && typeof Pueblos !== 'undefined' && Pueblos.es(elegido.obj) ? Pueblos.radio(elegido.obj) * 1.15 : 4 * (elegido.obj.esc || 1), 0, 7); ctx.stroke(); }
  }
  if (puntero && ['tierra', 'mar', 'montana', 'colina', 'bosque', 'llano'].includes(herramienta)) {
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 1.5 / cam.z; ctx.beginPath(); ctx.arc(puntero.x, puntero.y, +$('radio').value, 0, 7); ctx.stroke();
  }
  ctx.restore();
}

// ───────── Medir un viaje ─────────
/** Recorrido marcado, en casillas. No se guarda con el mapa. */
let recorrido = [];
const PASO = { pie: 38, barco: 77 }; // km por día: 24 millas a ritmo normal, y un velero a 2 millas por hora
const numero = (n) => n.toLocaleString('es-AR', { maximumFractionDigits: n < 10 ? 1 : 0 });
function distanciaRecorrido() { let t = 0; for (let i = 1; i < recorrido.length; i++) t += Math.hypot(recorrido[i][0] - recorrido[i - 1][0], recorrido[i][1] - recorrido[i - 1][1]); return t * plan.escala; }
function pintarMedida() {
  if (!recorrido.length) return;
  const e = 1 / cam.z, pts = recorrido, [x, y] = pts[pts.length - 1];
  ctx.save(); ctx.lineJoin = ctx.lineCap = 'round';
  for (const [color, ancho, guiones] of [['rgba(10,8,18,.75)', 6, []], ['#ffd76a', 3, [9, 7]]]) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.strokeStyle = color; ctx.lineWidth = ancho * e; ctx.setLineDash(guiones.map((g) => g * e)); ctx.stroke(); }
  ctx.setLineDash([]);
  for (const p of pts) { ctx.beginPath(); ctx.arc(...p, 5 * e, 0, 7); ctx.fillStyle = '#ffd76a'; ctx.fill(); ctx.lineWidth = 2 * e; ctx.strokeStyle = '#0a0812'; ctx.stroke(); }
  if (pts.length > 1) {
    const texto = `${numero(distanciaRecorrido())} km`; ctx.font = `bold ${15 * e}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(texto).width + 16 * e, h = 24 * e, cx = Math.max(w / 2, Math.min(COLS - w / 2, x)), cy = y - 24 * e < h ? y + 24 * e : y - 24 * e;
    ctx.fillStyle = 'rgba(15,13,24,.92)'; ctx.beginPath(); ctx.rect(cx - w / 2, cy - h / 2, w, h); ctx.fill(); ctx.fillStyle = '#ffe9b0'; ctx.fillText(texto, cx, cy);
  }
  ctx.restore();
}
function marcar(p) {
  if (!adentro(p)) return;
  const s = buscar(p); recorrido.push(s?.lista === 'lugares' ? [s.obj.x, s.obj.y] : redondo(p)); // engancha en el centro de los lugares
  contarMedida(); pintar();
}
function contarMedida() {
  const km = distanciaRecorrido();
  $('ayuda').textContent = km ? `${numero(km)} km · a pie ${numero(km / PASO.pie)} días · en barco ${numero(km / PASO.barco)} días` : recorrido.length ? 'Tocá el próximo punto del viaje.' : HERRAMIENTAS.find((h) => h[0] === 'medir')[2];
}

// ───────── Ir a un lugar ─────────
function llenarIr() {
  const lista = [...plan.lugares.filter((l) => l.nombre && (editable || !l.oculto)).map((l) => [l.nombre, 'lugares', plan.lugares.indexOf(l)]), ...plan.textos.filter((t) => t.nombre).map((t) => [t.nombre, 'textos', plan.textos.indexOf(t)])].sort((a, b) => a[0].localeCompare(b[0], 'es'));
  const clave = JSON.stringify(lista); if ($('ir').dataset.clave === clave) return;
  $('ir').dataset.clave = clave; $('ir').replaceChildren(new Option('Ir a…', ''), ...lista.map(([n, l, i]) => new Option(n, `${l}:${i}`)));
  $('ir').disabled = !lista.length;
}
function irA(obj) {
  const { width: w, height: h } = lienzo.getBoundingClientRect();
  camTocada = true; cam.z = Math.max(cam.z, Math.min(14, w / 60)); cam.x = w / 2 - obj.x * cam.z; cam.y = h / 2 - obj.y * cam.z; pintar();
}

// ───────── Herramientas ─────────
const aMapa = (e) => { const r = lienzo.getBoundingClientRect(); return { x: (e.clientX - r.left - cam.x) / cam.z, y: (e.clientY - r.top - cam.y) / cam.z }; };
const adentro = (p) => p.x >= 0 && p.y >= 0 && p.x < COLS && p.y < FILAS;
const redondo = (p) => [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10];

function pincel(p) {
  const r = +$('radio').value, suelo = +$('bioma').value;
  for (let j = Math.max(0, Math.floor(p.y - r)); j < Math.min(FILAS, p.y + r + 1); j++)
    for (let i = Math.max(0, Math.floor(p.x - r)); i < Math.min(COLS, p.x + r + 1); i++) {
      if (Math.hypot(i + .5 - p.x, j + .5 - p.y) > r) continue;
      const n = j * COLS + i;
      if (herramienta === 'tierra') { if (BOSCOSAS.has(suelo) !== BOSCOSAS.has(plan.bioma[n])) plan.bosque[n] = BOSCOSAS.has(suelo) && plan.relieve[n] !== 2 ? 1 : 0; plan.bioma[n] = suelo; }
      else if (herramienta === 'mar') plan.bioma[n] = plan.relieve[n] = plan.bosque[n] = 0;
      else if (!plan.bioma[n]) continue;
      else if (herramienta === 'montana') { plan.relieve[n] = 2; plan.bosque[n] = 0; }
      else if (herramienta === 'colina') plan.relieve[n] = 1;
      else if (herramienta === 'bosque') { plan.bosque[n] = 1; if (plan.relieve[n] === 2) plan.relieve[n] = 0; }
      else plan.relieve[n] = plan.bosque[n] = 0;
      if (plan.recto) plan.recto[n] = 0;
      gesto.celdas.add(n);
    }
}
/** Cambia de suelo toda la mancha del mismo tipo que se tocó. */
function rellenar(p) {
  const ini = Math.floor(p.y) * COLS + Math.floor(p.x), viejo = plan.bioma[ini], nuevo = +$('bioma').value;
  if (viejo === nuevo) return;
  recordar();
  const cola = [ini]; plan.bioma[ini] = nuevo;
  while (cola.length) {
    const n = cola.pop(), x = n % COLS;
    if (plan.relieve[n] !== 2 && BOSCOSAS.has(nuevo) !== BOSCOSAS.has(viejo)) plan.bosque[n] = BOSCOSAS.has(nuevo) ? 1 : 0;
    for (const [m, va] of [[n - 1, x > 0], [n + 1, x < COLS - 1], [n - COLS, n >= COLS], [n + COLS, n < COLS * (FILAS - 1)]]) if (va && plan.bioma[m] === viejo) { plan.bioma[m] = nuevo; cola.push(m); }
  }
  cambiado();
}
function entre(a, b, fn) {
  const pasos = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, +$('radio').value / 2)));
  for (let i = 1; i <= pasos; i++) fn({ x: a.x + (b.x - a.x) * i / pasos, y: a.y + (b.y - a.y) * i / pasos });
}
function distancia(p, linea) {
  let m = Infinity;
  for (let i = 1; i < linea.length; i++) {
    const [ax, ay] = linea[i - 1], [bx, by] = linea[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1)));
    m = Math.min(m, Math.hypot(p.x - ax - dx * t, p.y - ay - dy * t));
  }
  return m;
}
function buscar(p) {
  const alcance = (lista, a) => (lista === 'textos' ? 7 : typeof Pueblos !== 'undefined' && Pueblos.es(a) ? Pueblos.radio(a) : 3.6 * (a.esc || 1));
  for (const lista of ['lugares', 'textos']) {
    const d = (a) => Math.hypot(a.x - p.x, a.y - p.y), o = plan[lista].filter((a) => (editable || !a.oculto) && d(a) < alcance(lista, a)).sort((a, b) => d(a) - d(b))[0];
    if (o) return { lista, obj: o };
  }
  for (const lista of ['caminos', 'rios']) { const o = plan[lista].find((a) => distancia(p, a) < 2); if (o) return { lista, obj: o }; }
  return null;
}
function elegir(s) {
  elegido = s;
  $('op-elegido').hidden = !s;
  if (s) {
    const linea = Array.isArray(s.obj);
    $('nombre').hidden = linea; $('oculto').hidden = s.lista !== 'lugares';
    $('nombre').value = linea ? '' : s.obj.nombre;
    $('oculto').setAttribute('aria-pressed', !!s.obj.oculto);
    ver3D.hidden = s.lista !== 'lugares' || !CIUDAD_3D[s.obj.tipo];
    opLugar.hidden = s.lista !== 'lugares';
    if (s.lista === 'lugares') {
      const poblado = !!CIUDAD_3D[s.obj.tipo];
      vistaBoton.hidden = !poblado; vistaBoton.setAttribute('aria-pressed', s.obj.vista !== 'icono');
      tamCiudad.hidden = !poblado || s.obj.vista === 'icono'; tamCiudad.value = s.obj.tam || (typeof Pueblos !== 'undefined' ? Pueblos.radio(s.obj) : 7);
      tamCiudad.dispatchEvent(new CustomEvent('input', { detail: 'codigo' }));
      descripcion.value = s.obj.desc || '';
      tamTitulo.hidden = opCiudad.hidden = !poblado || s.obj.vista === 'icono';
      verOpciones(s.obj.op);
      tamLugar.hidden = lugarTitulo.hidden = poblado && s.obj.vista !== 'icono';
      tamLugar.value = s.obj.esc || 1; lugarTitulo.textContent = `Tamaño: ${Math.round((s.obj.esc || 1) * 100)} %`;
      aspecto.hidden = otra.hidden = !poblado || s.obj.vista === 'icono';
      aspecto.value = s.obj.estilo || '';
      forma.hidden = aspecto.hidden; forma.value = s.obj.forma || '';
    }
    opTexto.hidden = s.lista !== 'textos';
    if (s.lista === 'textos') for (const [i, v] of [[tamTexto, s.obj.tam || 5.2], [curvaTexto, s.obj.curva || 0]]) { i.value = v; i.dispatchEvent(new CustomEvent('input', { detail: 'codigo' })); } // avisa para que se vea el valor
  }
  pintar();
}

const dedos = new Map();
lienzo.addEventListener('pointerdown', (e) => {
  lienzo.setPointerCapture(e.pointerId);
  dedos.set(e.pointerId, [e.clientX, e.clientY]);
  if (dedos.size === 2) { gesto = { pinza: true }; return; }
  const p = aMapa(e); puntero = p;
  if (herramienta === 'medir' && e.button === 0) { gesto = { mover: [e.clientX - cam.x, e.clientY - cam.y], toque: [e.clientX, e.clientY] }; return; }
  if (!editable || herramienta === 'mano' || e.button === 1 || espacio) { gesto = { mover: [e.clientX - cam.x, e.clientY - cam.y] }; return; }
  if (e.button !== 0) return;
  if (EXTRA[herramienta]) { gesto = { extra: true }; EXTRA[herramienta].abajo(p); }
  else if (['tierra', 'mar', 'montana', 'colina', 'bosque', 'llano'].includes(herramienta)) { recordar(); gesto = { celdas: new Set() }; pincel(p); }
  else if (herramienta === 'rellenar') { if (adentro(p)) rellenar(p); }
  else if (herramienta === 'rio' || herramienta === 'camino') gesto = { linea: [redondo(p)] };
  else if ((herramienta === 'lugar' || herramienta === 'texto') && adentro(p)) {
    e.preventDefault(); recordar();
    const lista = herramienta === 'lugar' ? 'lugares' : 'textos', [x, y] = redondo(p);
    const obj = lista === 'lugares' ? { x, y, tipo: $('tipo').value, nombre: nombrar(), oculto: false } : { x, y, nombre: 'Región', tam: 4, curva: 0 };
    if (lista === 'lugares' && CIUDAD_3D[obj.tipo]) { obj.semilla3d = 1 + Math.floor(Math.random() * 999998); if ($('estilo-nuevo').value) obj.estilo = $('estilo-nuevo').value; }
    plan[lista].push(obj); elegir({ lista, obj }); cambiado(false);
    $('nombre').focus(); $('nombre').select();
  } else if (herramienta === 'elegir') {
    const s = buscar(p); elegir(s);
    if (s && !Array.isArray(s.obj)) gesto = { arrastrar: s.obj, antes: JSON.stringify(plan), movido: false, fija: CIUDAD_3D[s.obj.tipo] && semilla3D(s.obj) };
  }
  pintar();
});
lienzo.addEventListener('pointermove', (e) => {
  if (dedos.has(e.pointerId)) {
    const antes = [...dedos.values()];
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
    if (dedos.size === 2) {
      const ahora = [...dedos.values()], centro = (d) => [(d[0][0] + d[1][0]) / 2, (d[0][1] + d[1][1]) / 2], largo = (d) => Math.hypot(d[0][0] - d[1][0], d[0][1] - d[1][1]);
      const a = centro(antes), b = centro(ahora); camTocada = true;
      cam.x += b[0] - a[0]; cam.y += b[1] - a[1];
      zoom(largo(ahora) / (largo(antes) || 1), b[0], b[1]);
      return;
    }
  }
  const antes = puntero;
  puntero = aMapa(e);
  if (gesto?.toque && Math.hypot(e.clientX - gesto.toque[0], e.clientY - gesto.toque[1]) < 6) return; // todavía puede ser un toque
  if (gesto?.mover) { gesto.toque = null; camTocada = true; cam.x = e.clientX - gesto.mover[0]; cam.y = e.clientY - gesto.mover[1]; }
  else if (gesto?.extra) EXTRA[herramienta]?.mover(puntero);
  else if (gesto?.celdas) entre(antes || puntero, puntero, pincel);
  else if (gesto?.linea) {
    const u = gesto.linea[gesto.linea.length - 1];
    if (Math.hypot(puntero.x - u[0], puntero.y - u[1]) > 3) gesto.linea.push(redondo(puntero));
  } else if (gesto?.arrastrar && adentro(puntero)) { if (gesto.fija) gesto.arrastrar.semilla3d = gesto.fija; [gesto.arrastrar.x, gesto.arrastrar.y] = redondo(puntero); gesto.movido = true; }
  pintar();
});
function soltar(e) {
  dedos.delete(e.pointerId);
  const g = gesto; gesto = null;
  if (!g) return;
  if (g.toque && e.type === 'pointerup') marcar(aMapa(e));
  if (g.extra) EXTRA[herramienta]?.soltar(aMapa(e), e.type === 'pointerup');
  else if (g.celdas) cambiado();
  else if (g.linea && e.type === 'pointerup') {
    const fin = redondo(aMapa(e)), u = g.linea[g.linea.length - 1];
    if (Math.hypot(fin[0] - u[0], fin[1] - u[1]) > .5) g.linea.push(fin);
    if ($('camino-recto')?.checked && g.linea.length > 2) g.linea = [g.linea[0], fin];
    if (g.linea.length > 1) { recordar(); plan[herramienta === 'rio' ? 'rios' : 'caminos'].push(g.linea); cambiado(herramienta === 'rio'); }
  } else if (g.movido) { pasado.push(g.antes); futuro.length = 0; cambiado(false); }
  if (e.pointerType === 'touch') puntero = null;
  pintar();
}
lienzo.addEventListener('pointerup', soltar);
lienzo.addEventListener('pointercancel', soltar);
lienzo.addEventListener('pointerleave', () => { if (!gesto) { puntero = null; pintar(); } });
function zoom(f, cx, cy) {
  const r = lienzo.getBoundingClientRect(), z = Math.max(.5, Math.min(40, cam.z * f)), k = z / cam.z;
  camTocada = true; cam.x = cx - r.left - (cx - r.left - cam.x) * k; cam.y = cy - r.top - (cy - r.top - cam.y) * k; cam.z = z;
  pintar();
}
lienzo.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });

function borrarElegido() {
  if (!elegido) return;
  recordar();
  plan[elegido.lista].splice(plan[elegido.lista].indexOf(elegido.obj), 1);
  const rio = elegido.lista === 'rios';
  elegir(null); cambiado(rio);
}
let espacio = false;
addEventListener('keyup', (e) => { if (e.code === 'Space') espacio = false; });
addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  const t = e.key.toLowerCase();
  if (herramienta === 'medir' && (t === 'escape' || t === 'backspace')) { e.preventDefault(); if (t === 'escape') recorrido = []; else recorrido.pop(); contarMedida(); pintar(); return; }
  if (!editable) return;
  if (e.code === 'Space') { espacio = true; e.preventDefault(); }
  else if ((e.ctrlKey || e.metaKey) && t === 'z') { e.preventDefault(); e.shiftKey ? viajar(futuro, pasado) : viajar(pasado, futuro); }
  else if ((e.ctrlKey || e.metaKey) && t === 'y') { e.preventDefault(); viajar(futuro, pasado); }
  else if (t === 'delete' || t === 'backspace') borrarElegido();
  else if (t === 'escape') elegir(null);
  else if (t === '+' || t === '-') { $('radio').value = +$('radio').value + (t === '+' ? 1 : -1); $('radio').dispatchEvent(new Event('input', { bubbles: true })); }
});

// ───────── Generador ─────────
const al = (lista) => lista[Math.floor(Math.random() * lista.length)];
const INICIO = ['Al', 'Bre', 'Cor', 'Dra', 'El', 'Far', 'Gal', 'Hal', 'Kor', 'Lun', 'Mor', 'Nar', 'Or', 'Pel', 'Riv', 'Sil', 'Tar', 'Ul', 'Val', 'Zan'];
const FIN = ['dor', 'wen', 'mar', 'heim', 'ras', 'vel', 'grad', 'lia', 'mont', 'nor', 'quel', 'seth', 'tor', 'via', 'zul', 'dia'];
const nombrar = () => al(INICIO) + (Math.random() < .35 ? al(['a', 'e', 'i', 'o']) : '') + al(FIN);

/** Cómo se llama cada región según su zona, y cada sitio según su tipo. */
const REGION = { 2: 'Desierto', 3: 'Nieves', 4: 'Ciénaga', 5: 'Estepa', 7: 'Selva', 8: 'Sabana', 9: 'Fraguas', 10: 'Glaciar', 11: 'Cañones', 12: 'Bosque', 13: 'Sombras', 14: 'Hongal', 15: 'Salar', 16: 'Arboleda', 17: 'Taiga', 18: 'Brezal', 21: 'Cristales', 22: 'Cerezales', 23: 'Lavandas', 24: 'Cenizas', 25: 'Bambusal', 26: 'Manglares', 27: 'Praderas', 28: 'Plaga', 29: 'Tundra' };
const PREFIJO = { torre: 'Torre', templo: 'Templo', faro: 'Faro', mina: 'Minas', mazmorra: 'Cripta', ruinas: 'Ruinas', dragon: 'Guarida', cementerio: 'Tumbas', portal: 'Portal', volcan: 'Monte', arbol: 'Árbol', circulo: 'Círculo', oasis: 'Oasis', piramide: 'Pirámide', coloso: 'Coloso', posada: 'Posada', naufragio: 'Naufragio', coliseo: 'Coliseo', biblioteca: 'Biblioteca', santuario: 'Santuario', aranas: 'Nido', tumulo: 'Túmulo', bruja: 'Cabaña', torreoscura: 'Torre', crater: 'Cráter', hongo: 'Hongo', termas: 'Termas', kraken: 'Kraken', remolino: 'Remolino', serpiente: 'Aguas', ballena: 'Aguas' };

const TAMANOS = { chico: ['Chico', 100, 70], mediano: ['Mediano', 200, 140], grande: ['Grande', 280, 196], enorme: ['Enorme', 360, 252], cuadrado: ['Cuadrado', 200, 200], alto: ['Vertical', 140, 200], medida: ['A medida'] };
const TIERRAS = { continente: 'Continente', isla: 'Isla', archipielago: 'Archipiélago', dos: 'Dos continentes', mar: 'Mar interior', region: 'Región sin costa' };
const CLIMAS = { variado: 'Variado', frio: 'Frío', templado: 'Templado', calido: 'Cálido', fantastico: 'Fantástico' };
const POBLADO = { poco: ['Salvaje', .5], normal: ['Normal', 1], mucho: ['Muy poblado', 1.7] };
/** Cuánto baja la altura en cada punto (-1 a 1 en los dos ejes) para que el mar quede donde toca. */
const COSTA = {
  continente: (dx, dy) => .42 - (dx * dx * .55 + dy * dy * .65 + Math.max(Math.abs(dx), Math.abs(dy)) ** 6 * .5),
  isla: (dx, dy) => .5 - (dx * dx + dy * dy) * .95 - Math.max(Math.abs(dx), Math.abs(dy)) ** 6 * .4,
  archipielago: (dx, dy) => .02 - Math.max(Math.abs(dx), Math.abs(dy)) ** 6 * .6,
  dos: (dx, dy, o) => { const c = Math.abs(dx + (o - .5) * .5) - .52; return .46 - (c * c * 2.9 + dy * dy * .5 + Math.max(Math.abs(dx), Math.abs(dy)) ** 6 * .5); },
  mar: (dx, dy) => .34 - .62 * Math.exp(-(dx * dx * 4.2 + dy * dy * 5)) - Math.max(Math.abs(dx), Math.abs(dy)) ** 8 * .6,
  region: () => .2
};

/** Arma un mundo al azar. op: { cols, filas, tierra, clima, poblado, estilo, titulo }; lo que falte sale del mapa abierto. */
function generar(op = {}) {
  recordar();
  const { rejilla, escala } = plan, estilo = op.estilo || plan.estilo, tierraTipo = COSTA[op.tierra] ? op.tierra : 'continente', clima = op.clima || 'variado', poblado = (POBLADO[op.poblado] || POBLADO.normal)[1];
  const otroTamano = (op.cols && op.cols !== COLS) || (op.filas && op.filas !== FILAS);
  if (op.cols) { COLS = op.cols; FILAS = op.filas; }
  // todo lo que se cuenta (ríos, ciudades, nombres) crece con la superficie; k achica lo que tapan el título y la rosa
  const area = COLS * FILAS / 28000, cuantos = (n, min = 1) => Math.max(min, Math.round(n * area)), k0 = Math.min(1, COLS / 150, FILAS / 100);
  plan = { ...vacio(), estilo, rejilla, escala, semilla: 1 + Math.floor(Math.random() * 9999) };
  const sem = plan.semilla, { bioma, relieve, bosque } = plan;
  const ruido = (x, y, k) => {
    const i = Math.floor(x), j = Math.floor(y), s = (t) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), h = (a, b) => hash(a + k * 131 + sem, b);
    return h(i, j) * (1 - u) * (1 - v) + h(i + 1, j) * u * (1 - v) + h(i, j + 1) * (1 - u) * v + h(i + 1, j + 1) * u * v;
  };
  const fbm = (x, y, k) => (ruido(x, y, k) * .5 + ruido(x * 2, y * 2, k + 1) * .25 + ruido(x * 4, y * 4, k + 2) * .13 + ruido(x * 8, y * 8, k + 3) * .07) / .95;
  const elev = new Float32Array(COLS * FILAS), calor = new Float32Array(COLS * FILAS);
  for (let j = 0; j < FILAS; j++) for (let i = 0; i < COLS; i++) {
    const n = j * COLS + i, dx = i / COLS * 2 - 1, dy = j / FILAS * 2 - 1;
    const suelto = tierraTipo === 'archipielago', grano = (suelto ? 19 : 38) * Math.max(.5, k0);
    const e = elev[n] = (suelto ? (fbm(i / grano, j / grano, 1) - .5) * 1.35 + .5 : fbm(i / grano, j / grano, 1)) + COSTA[tierraTipo](dx, dy, fbm(i / 45, j / 45, 5)) - (tierraTipo !== 'region' && Math.abs(dx) < .72 ? Math.max(0, 27 * k0 - j) * .016 / k0 : 0); // arriba va el título
    if (e < .47) continue;
    // clima: frío al norte y calor al sur, con la humedad decidiendo entre selva, sabana y desierto
    const lat = j / FILAS, c = calor[n] = (clima === 'frio' ? lat * .42 : clima === 'templado' ? .36 + lat * .3 : clima === 'calido' ? .56 + lat * .44 : lat) + (fbm(i / 25, j / 25, 9) - .5) * .35, hum = fbm(i / 30, j / 30, 17), mata = fbm(i / 11, j / 11, 31);
    bioma[n] = c < .13 ? 10 : c < .22 ? 3 : c < .35 ? (hum > .47 ? 17 : hum < .38 ? 29 : 18)
      : c < .68 ? (hum > .6 && e < .58 ? 4 : hum > .5 && fbm(i / 28, j / 28, 47) > .53 ? 16 : hum < .37 ? (c < .48 ? 18 : 5) : fbm(i / 16, j / 16, 53) > .6 ? 27 : 1)
      : e < .51 && hum > .54 ? 26 : e < .505 ? 20 : hum > .54 ? 7 : hum > .44 ? 8 : 2;
    const cordillera = 1 - Math.abs(fbm(i / 34, j / 34, 23) * 2 - 1);
    relieve[n] = cordillera > .935 && e > .6 ? 2 : cordillera > .84 && e > .54 ? 1 : 0;
    if (relieve[n] < 2 && (BOSCOSAS.has(bioma[n]) ? mata > .4 : ![2, 10, 20, 8].includes(bioma[n]) && hum + (mata - .5) * .7 > .57)) bosque[n] = 1;
  }
  const libre = (i, j) => i >= 0 && j >= 0 && i < COLS && j < FILAS;
  const cerca = (i, j, fn, r) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (libre(i + a, j + b) && fn((j + b) * COLS + i + a)) return true; return false; };
  const lejosDe = (lista, i, j, d) => lista.every((o) => Math.hypot(o.x - i, o.y - j) > d);

  // zonas fantásticas: manchas sueltas, cada una en el clima que le corresponde
  const RARAS = [[9, 0, 1], [11, .5, 1], [12, .3, .78], [13, 0, 1], [14, .35, .85], [15, .55, 1], [21, 0, .7], [28, 0, 1]].sort(() => Math.random() - .5), raras = [];
  const topeRaras = clima === 'fantastico' ? cuantos(9, 3) : cuantos(4);
  for (const [zona, min, max] of clima === 'fantastico' || area > 1.8 ? [...RARAS, ...RARAS] : RARAS) {
    if (raras.length >= topeRaras) break;
    for (let t = 0; t < 120; t++) {
      const i = 20 + Math.floor(Math.random() * (COLS - 40)), j = 20 + Math.floor(Math.random() * (FILAS - 40)), n = j * COLS + i, r = 10 + Math.random() * 5;
      if (!bioma[n] || elev[n] < .53 || calor[n] < min || calor[n] > max || !lejosDe(raras, i, j, clima === 'fantastico' ? 26 : 36)) continue;
      for (let b = Math.max(0, j - 24); b < Math.min(FILAS, j + 24); b++) for (let a = Math.max(0, i - 24); a < Math.min(COLS, i + 24); a++) {
        const m = b * COLS + a, d = Math.hypot(a - i, b - j) / r + (fbm(a / 9, b / 9, 61) - .5) * 1.3;
        if (!bioma[m] || d > 1) continue;
        bioma[m] = zona; bosque[m] = BOSCOSAS.has(zona) && fbm(a / 7, b / 7, 71) > .4 ? 1 : 0;
        relieve[m] = zona === 15 || zona === 21 ? 0 : zona === 9 || zona === 11 ? (fbm(a / 8, b / 8, 81) > .56 && d < .8 ? 2 : 0) : relieve[m];
        if (relieve[m] === 2) bosque[m] = 0;
      }
      raras.push({ x: i, y: j, zona }); break;
    }
  }

  // ríos: se inunda el mapa desde el mar, de lo más bajo a lo más alto; cada casilla recuerda
  // por dónde desagua, así un río nunca da vueltas y siempre termina en la costa
  const desague = new Int32Array(COLS * FILAS).fill(-1), visto = new Uint8Array(COLS * FILAS), cola = monticulo();
  bioma.forEach((b, n) => { if (!b) { visto[n] = 1; cola.meter([0, n]); } });
  if (tierraTipo === 'region') bioma.forEach((b, n) => { const i = n % COLS, j = n / COLS | 0; if (b && (!i || !j || i === COLS - 1 || j === FILAS - 1)) { visto[n] = 1; cola.meter([elev[n], n]); } }); // sin costa, los ríos salen del mapa
  while (cola.hay()) {
    const [nivel, n] = cola.sacar(), i = n % COLS, j = n / COLS | 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = i + a, y = j + b, m = y * COLS + x;
      if (!libre(x, y) || visto[m]) continue;
      visto[m] = 1; desague[m] = n;
      cola.meter([Math.max(nivel, elev[m] + (ruido(x / 5, y / 5, 41) - .5) * .09), m]);
    }
  }
  const fuentes = []; relieve.forEach((r, n) => { if (r) fuentes.push(n); });
  const mojado = new Set();
  for (let t = 0; t < 300 * Math.max(1, area) && plan.rios.length < cuantos(8, 2) && fuentes.length; t++) {
    let n = al(fuentes);
    if ([...mojado].some((m) => Math.hypot(m % COLS - n % COLS, (m / COLS | 0) - (n / COLS | 0)) < 12)) continue;
    const camino = [];
    for (; n >= 0; n = desague[n]) { camino.push([n % COLS, n / COLS | 0]); if (mojado.has(n)) break; }
    if (camino.length < 14) continue;
    camino.forEach(([a, b]) => mojado.add(b * COLS + a));
    plan.rios.push(camino.filter((_, k) => k % 4 === 0 || k === camino.length - 1));
  }

  // nombres de región: las zonas raras, los manchones más grandes, una cordillera y un mar
  const tapado = (i, j) => (j < 23 * k0 && Math.abs(i - COLS / 2) < 72 * k0) || (i > COLS - 33 * k0 && j > FILAS - 36 * k0) || (i < 48 * k0 && j > FILAS - 22 * k0);
  const rotular = (i, j, nombre, tam) => {
    tam = Math.min(tam * Math.max(.6, k0), (COLS - 12) / (nombre.length * .92)); const medio = nombre.length * tam * .46;
    plan.textos.push({ x: Math.max(medio + 5, Math.min(COLS - medio - 5, i)), y: j, nombre, tam, curva: Math.round((Math.random() - .5) * 8) / 10 });
  };
  for (const r of raras) if (r.zona !== 9) rotular(r.x, r.y - 3, `${REGION[r.zona]} de ${nombrar()}`, 2.8);
  const manchon = (es, minimo) => {
    let mejor = null;
    for (let t = 0; t < 400; t++) {
      const i = 14 + Math.floor(Math.random() * (COLS - 28)), j = 14 + Math.floor(Math.random() * (FILAS - 28));
      if (!es(j * COLS + i) || tapado(i, j) || !plan.textos.every((o) => Math.abs(o.x - i) > 44 || Math.abs(o.y - j) > 12)) continue;
      let k = 0; for (let b = -9; b <= 9; b += 3) for (let a = -15; a <= 15; a += 3) if (libre(i + a, j + b) && es((j + b) * COLS + i + a)) k++;
      if (k >= minimo && (!mejor || k > mejor.k)) mejor = { k, i, j };
    }
    return mejor;
  };
  const mar = manchon((n) => !bioma[n], 66); if (mar) rotular(mar.i, mar.j, `Mar de ${nombrar()}`, 4);
  const sierra = manchon((n) => relieve[n] === 2, 16); if (sierra) rotular(sierra.i, sierra.j, `Montes ${nombrar()}`, 2.8);
  for (const z of [7, 2, 17, 16, 3, 4, 29, 8, 27, 18, 5]) { if (plan.textos.length > cuantos(8, 3)) break; const m = manchon((n) => bioma[n] === z, 42); if (m) rotular(m.i, m.j, `${REGION[z]} de ${nombrar()}`, 2.8); }

  // lugares: mejor junto a ríos y costas, separados entre sí y sin tapar los nombres
  const despejado = (i, j) => !tapado(i, j) && plan.textos.every((t) => Math.abs(t.y - j) > 6 || Math.abs(t.x - i) > t.nombre.length * t.tam * .46 + 4);
  const candidatos = [];
  for (let t = 0; t < 3500 * Math.max(.6, area); t++) {
    const i = 10 + Math.floor(Math.random() * (COLS - 20)), j = 12 + Math.floor(Math.random() * (FILAS - 26)), n = j * COLS + i;
    if (!bioma[n] || relieve[n] === 2 || !despejado(i, j) || cerca(i, j, (m) => !bioma[m], 2)) continue;
    const costa = cerca(i, j, (m) => !bioma[m], 5), rio = cerca(i, j, (m) => mojado.has(m), 2), sierra = cerca(i, j, (m) => relieve[m] === 2, 4);
    candidatos.push({ i, j, zona: bioma[n], costa, rio, sierra, puntos: (rio ? 2 : 0) + (costa ? 1.5 : 0) + ([9, 10, 13].includes(bioma[n]) ? -2 : 0) + Math.random() * 1.5 });
  }
  candidatos.sort((a, b) => b.puntos - a.puntos);
  const elegidos = [];
  for (const c of candidatos) if (elegidos.length < Math.max(2, Math.round(10 * area * poblado)) && elegidos.every((o) => Math.hypot(o.i - c.i, o.j - c.j) > (poblado > 1 ? 18 : 22))) elegidos.push(c);
  const suerte = (p) => Math.random() < p;
  elegidos.forEach((c, k) => {
    const tipo = k === 0 ? 'ciudad' : [2, 11, 15].includes(c.zona) ? 'desierto' : c.zona === 12 || (c.zona === 16 && suerte(.4)) ? 'elfica' : c.sierra && suerte(.7) ? 'enana'
      : c.zona === 21 ? 'flotante' : c.costa && suerte(.6) ? 'puerto' : al(['pueblo', 'pueblo', 'castillo', 'pueblo', 'ciudad']);
    // el aspecto acompaña al suelo; casi siempre es el propio del tipo
    const propio = { 3: 'nordico', 10: 'helada', 29: 'tribal', 9: 'infernal', 13: 'gotico', 28: 'gotico', 21: 'arcana', 7: 'tribal', 26: 'tribal', 8: 'tribal', 20: 'mediterraneo', 22: 'oriental', 25: 'oriental' }[c.zona], comun = suerte(.16) && al(['imperial', 'mediterraneo', 'gotico', 'arcana']);
    const aspecto = tipo === 'elfica' || tipo === 'enana' ? '' : propio && suerte(.75) ? propio : comun;
    plan.lugares.push({ x: c.i, y: c.j, tipo, nombre: nombrar(), oculto: false, forma: al(Object.keys(FORMAS_CIUDAD).slice(1)), ...(aspecto && { estilo: aspecto }) });
  });
  const poner = (tipo, es, oculto = false) => {
    const c = candidatos.filter((c) => es(c) && lejosDe(plan.lugares, c.i, c.j, 14)); if (!c.length) return;
    const o = al(c); plan.lugares.push({ x: o.i, y: o.j, tipo, nombre: `${PREFIJO[tipo]} ${nombrar()}`, oculto });
  };
  const volcan = raras.find((r) => r.zona === 9);
  if (volcan && lejosDe(plan.lugares, volcan.x, volcan.y, 9)) plan.lugares.push({ x: volcan.x, y: volcan.y, tipo: 'volcan', nombre: `Monte ${nombrar()}`, oculto: false });
  poner('arbol', (c) => c.zona === 12); poner('dragon', (c) => c.sierra || c.zona === 9); poner('faro', (c) => c.costa); poner('mazmorra', () => true, true);
  poner(al(['piramide', 'oasis']), (c) => c.zona === 2); poner('cementerio', (c) => c.zona === 13); poner('mina', (c) => c.sierra);
  poner('crater', (c) => c.zona === 28 || c.zona === 2); poner('hongo', (c) => c.zona === 14); poner('bruja', (c) => c.zona === 4 || c.zona === 26 || c.zona === 13);
  const SUELTOS = ['ruinas', 'torre', 'templo', 'circulo', 'portal', 'coloso', 'coliseo', 'biblioteca', 'santuario', 'aranas', 'tumulo', 'torreoscura', 'termas', 'mazmorra', 'dragon'], tanda = [];
  while (tanda.length < cuantos(4, 1)) tanda.push(...[...SUELTOS].sort(() => Math.random() - .5));
  for (const tipo of tanda.slice(0, cuantos(4, 1))) poner(tipo, () => true, ['mazmorra', 'aranas'].includes(tipo));
  // peligros y vida en mar abierto
  for (let t = 0, n = 0; t < 400 && n < cuantos(1); t++) {
    const i = 10 + Math.floor(Math.random() * (COLS - 20)), j = 10 + Math.floor(Math.random() * (FILAS - 20));
    if (bioma[j * COLS + i] || !despejado(i, j) || cerca(i, j, (m) => bioma[m], 5) || !lejosDe(plan.lugares, i, j, 16)) continue;
    const tipo = al(['kraken', 'remolino', 'ballena', 'serpiente', 'naufragio']); plan.lugares.push({ x: i, y: j, tipo, nombre: `${PREFIJO[tipo]} de ${nombrar()}`, oculto: false }); n++;
  }

  // campos de cultivo alrededor de los pueblos
  for (const l of plan.lugares) if (['ciudad', 'pueblo', 'castillo'].includes(l.tipo)) for (let b = -7; b <= 7; b++) for (let a = -7; a <= 7; a++) {
    const x = l.x + a, y = l.y + b, m = y * COLS + x;
    if (libre(x, y) && [1, 5, 8, 18, 27].includes(bioma[m]) && relieve[m] !== 2 && Math.hypot(a, b) / (l.tipo === 'ciudad' ? 7 : 5) + (fbm(x / 4, y / 4, 91) - .5) * 1.2 < 1) { bioma[m] = 19; relieve[m] = bosque[m] = 0; }
  }
  // caminos: de cada población a la más cercana ya conectada, esquivando mar y montañas
  const pueblos = plan.lugares.slice(0, elegidos.length), unidos = pueblos.slice(0, 1);
  for (const l of pueblos.slice(1)) {
    const destino = unidos.reduce((a, b) => Math.hypot(b.x - l.x, b.y - l.y) < Math.hypot(a.x - l.x, a.y - l.y) ? b : a);
    const ruta = buscarRuta(l, destino);
    if (ruta) { plan.caminos.push(ruta); unidos.push(l); }
  }
  // puentes donde un camino cruza un río lejos de los poblados
  let puentes = 0;
  for (const c of plan.caminos) for (const [x, y] of c) if (puentes < cuantos(3) && mojado.has(y * COLS + x) && despejado(x, y) && lejosDe(plan.lugares, x, y, 9)) { plan.lugares.push({ x, y, tipo: 'puente', nombre: '', oculto: false }); puentes++; }
  plan.titulo = op.titulo || `${al(tierraTipo === 'archipielago' ? ['Islas', 'Mil Islas', 'Archipiélago'] : tierraTipo === 'isla' ? ['Isla', 'Costas', 'Reino'] : ['Reino', 'Tierras', 'Marca', 'Ducado', 'Confines'])} de ${nombrar()}`;
  recorrido = [];
  if (otroTamano) { base = dibujos = null; camTocada = false; encuadrar(); }
  elegir(null); sincronizar(); cambiado();
}

/** Cola de prioridad mínima de pares [clave, casilla]. */
function monticulo() {
  const v = [];
  return {
    hay: () => v.length > 0,
    meter(x) { let i = v.push(x) - 1; while (i) { const p = (i - 1) >> 1; if (v[p][0] <= x[0]) break; v[i] = v[p]; i = p; } v[i] = x; },
    sacar() {
      const primero = v[0], u = v.pop();
      if (v.length) { let i = 0; for (;;) { let h = i * 2 + 1; if (h >= v.length) break; if (h + 1 < v.length && v[h + 1][0] < v[h][0]) h++; if (v[h][0] >= u[0]) break; v[i] = v[h]; i = h; } v[i] = u; }
      return primero;
    }
  };
}
/** Camino más barato entre dos lugares (A* sobre las casillas). */
function buscarRuta(a, b) {
  const ini = a.y * COLS + a.x, fin = b.y * COLS + b.x, costo = new Map([[ini, 0]]), de = new Map(), cola = monticulo();
  cola.meter([0, ini]);
  while (cola.hay()) {
    const [, n] = cola.sacar();
    if (n === fin) {
      const ruta = []; for (let m = n; m !== undefined; m = de.get(m)) ruta.push([m % COLS, m / COLS | 0]);
      return ruta.filter((_, i) => i % 4 === 0 || i === ruta.length - 1);
    }
    const i = n % COLS, j = n / COLS | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = i + dx, y = j + dy, m = y * COLS + x;
      if (x < 0 || y < 0 || x >= COLS || y >= FILAS || !plan.bioma[m]) continue;
      const c = costo.get(n) + Math.hypot(dx, dy) * (plan.relieve[m] === 2 ? 9 : plan.relieve[m] ? 2.5 : plan.bosque[m] || plan.bioma[m] === 4 ? 1.8 : 1) * (1 + hash(x >> 2, y >> 2) * .6);
      if (c < (costo.get(m) ?? Infinity)) { costo.set(m, c); de.set(m, n); cola.meter([c + Math.hypot(x - b.x, y - b.y), m]); }
    }
  }
  return null;
}

// ───────── Archivos e interfaz ─────────
function bajar(nombre, datos) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(datos); a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function exportar(que) {
  const p = JSON.parse(JSON.stringify(plan)), px = finura(16, 16e6);
  $('estado').textContent = 'Exportando en alta calidad…';
  const [{ lienzo: c }] = await Promise.all([render(p, px), arteListo]);
  const g = c.getContext('2d'); g.scale(px, px);
  if (enPapel(p)) arte.ilustrar(g, p);
  arte.capa(g, p, que === 'dm'); arte.adornos(g, p);
  bajar(`mapa-${que}.png`, await new Promise((ok) => c.toBlob(ok, 'image/png')));
  $('estado').textContent = 'Exportado.';
}
function usar(id) {
  herramienta = id;
  for (const b of $('herramientas').children) b.setAttribute('aria-pressed', b.dataset.id === id);
  $('op-pincel').hidden = !['tierra', 'mar', 'montana', 'colina', 'bosque', 'llano', 'rellenar'].includes(id);
  $('bioma').hidden = id !== 'tierra' && id !== 'rellenar';
  $('op-lugar').hidden = id !== 'lugar';
  if (id !== 'elegir') elegir(null);
  if (id !== 'medir') recorrido = []; else dispatchEvent(new Event('plan:medir'));
  $('medir').setAttribute('aria-pressed', id === 'medir'); document.body.dataset.herramienta = id;
  $('ayuda').textContent = HERRAMIENTAS.find((h) => h[0] === id)[2];
  if (typeof Politica !== 'undefined') Politica.herramientaElegida(id);
  pintar();
}
function sincronizar() {
  medidas();
  for (const k of ['titulo', 'estilo', 'rejilla', 'escala']) $(k).value = plan[k];
  $('medida').textContent = `${COLS} × ${FILAS} casillas`; $('mapa-cols').value = COLS; $('mapa-filas').value = FILAS; $('aviso-tamano').textContent = ''; llenarIr();
  if (typeof Politica !== 'undefined') Politica.refrescar();
}
for (const [id, nombre] of HERRAMIENTAS) {
  const b = document.createElement('button'); b.textContent = nombre; b.dataset.id = id; b.onclick = () => usar(id);
  $('herramientas').append(b);
}
$('estilo').replaceChildren(...Object.entries(ESTILOS).map(([v, [t]]) => new Option(t, v)));
/** Llena un desplegable con grupos: { grupo: [[valor, nombre, color]] }. */
function llenar(sel, grupos) {
  const antes = sel.value; sel.replaceChildren();
  for (const [grupo, opciones] of Object.entries(grupos)) {
    const g = document.createElement('optgroup'); g.label = grupo;
    for (const [valor, nombre, color] of opciones) { const o = new Option(nombre, valor); if (color) o.dataset.color = color; g.append(o); }
    sel.append(g);
  }
  if (antes) sel.value = antes;
}
llenar($('bioma'), Object.fromEntries(Object.entries(GRUPOS_ZONA).map(([g, ids]) => [g, ids.map((i) => [i, ZONAS[i], COLOR_ZONA[i]])])));
llenar($('tipo'), Object.fromEntries(Object.entries(LUGARES).map(([g, t]) => [g, Object.entries(t)])));
// controles propios de lo que está seleccionado
const ver3D = document.createElement('button'); ver3D.id = 'ver3d'; ver3D.textContent = 'Ver en 3D'; ver3D.title = 'Abrí esta población en 3D, en otra pestaña'; ver3D.hidden = true;
ver3D.onclick = () => { if (elegido && CIUDAD_3D[elegido.obj.tipo]) window.open(enlace3D(elegido.obj), '_blank', 'noopener'); };
const opTexto = document.createElement('div'); opTexto.className = 'campo'; opTexto.id = 'op-texto'; opTexto.hidden = true;
const regla = (nombre, id, min, max, paso, clave) => {
  const i = document.createElement('input');
  Object.assign(i, { type: 'range', id, min, max, step: paso, title: nombre }); i.setAttribute('aria-label', nombre); opTexto.append(i);
  i.onpointerdown = recordar; i.oninput = (e) => { if (elegido && e.detail !== 'codigo') { elegido.obj[clave] = +i.value; cambiado(false); } };
  return i;
};
const tamTexto = regla('Tamaño', 'tam-texto', 2, 10, .2, 'tam'), curvaTexto = regla('Curva', 'curva-texto', -1, 1, .05, 'curva');
// población: plano visto desde arriba o ícono, su tamaño y lo que se lee al tocarla
const opLugar = document.createElement('div'); opLugar.className = 'campo'; opLugar.hidden = true;
const vistaBoton = document.createElement('button'); vistaBoton.textContent = 'Vista desde arriba';
vistaBoton.onclick = () => { if (!elegido) return; recordar(); elegido.obj.vista = elegido.obj.vista === 'icono' ? undefined : 'icono'; elegir(elegido); cambiado(false); };
const tamCiudad = document.createElement('input'); Object.assign(tamCiudad, { type: 'range', min: 3, max: 30, step: .5, title: 'Tamaño de la población' }); tamCiudad.setAttribute('aria-label', 'Tamaño de la población');
tamCiudad.onpointerdown = recordar;
tamCiudad.oninput = (e) => { tamTitulo.textContent = `Tamaño: ${tamCiudad.value} casillas`; if (elegido && e.detail !== 'codigo') { elegido.obj.tam = +tamCiudad.value; cambiado(false); } };
const tamTitulo = document.createElement('span');
// opciones de cada ciudad: se guardan en el lugar, y solo las que se apartan de lo normal
const opCiudad = document.createElement('div'); opCiudad.className = 'campo opciones-ciudad';
const ponerOp = (clave, valor) => {
  const op = { ...elegido.obj.op };
  if (valor === '' || valor == null) delete op[clave]; else op[clave] = valor;
  elegido.obj.op = Object.keys(op).length ? op : undefined;
  cambiado(false);
};
const casas = document.createElement('input'); Object.assign(casas, { type: 'range', min: 0, max: 200, step: 10 }); casas.setAttribute('aria-label', 'Cantidad de casas');
const casasTitulo = document.createElement('span');
const verCasas = () => { casasTitulo.textContent = `Casas: ${+casas.value === 0 ? 'ninguna' : casas.value + ' %'}`; };
casas.onpointerdown = casas.onkeydown = recordar;
casas.oninput = () => { verCasas(); if (elegido) ponerOp('casas', +casas.value === 100 ? undefined : +casas.value); };
opCiudad.append(casasTitulo, casas);
const SI_NO = [['', 'Según el estilo'], ['si', 'Sí'], ['no', 'No']];
const elecciones = [
  ['campos', 'Cultivos', [['', 'Según el tipo'], ['si', 'Con cultivos'], ['muchos', 'Muchos cultivos'], ['no', 'Sin cultivos']]],
  ['muralla', 'Muralla', SI_NO], ['foso', 'Foso', SI_NO], ['muelles', 'Muelles (con mar cerca)', SI_NO],
  ['arboles', 'Árboles', [['', 'Normal'], ['muchos', 'Muchos'], ['no', 'Sin árboles entre las casas']]],
  ['calles', 'Calles', [['', 'Según la forma'], ['radial', 'Desde la plaza'], ['damero', 'En cuadrícula']]],
  ['centro', 'Edificio principal', [['', 'Sí'], ['no', 'Solo la plaza']]],
].map(([clave, nombre, lista]) => {
  const etiqueta = document.createElement('label'), s = document.createElement('select');
  s.append(...lista.map(([v, t]) => new Option(t, v)));
  s.onchange = () => { if (!elegido) return; recordar(); ponerOp(clave, s.value); };
  etiqueta.append(nombre, s); opCiudad.append(etiqueta);
  return [clave, s];
});
const verOpciones = (op = {}) => { casas.value = op.casas ?? 100; verCasas(); for (const [clave, s] of elecciones) s.value = op[clave] || ''; };
const descripcion = document.createElement('textarea'); descripcion.rows = 5; descripcion.maxLength = 900; descripcion.placeholder = 'Descripción que ven los jugadores'; descripcion.setAttribute('aria-label', 'Descripción');
descripcion.onfocus = recordar;
descripcion.oninput = () => { if (elegido) { elegido.obj.desc = descripcion.value; cambiado(false); } };
const opciones = () => Object.entries(ESTILOS_CIUDAD).map(([v, t]) => new Option(t, v));
const aspecto = document.createElement('select'); aspecto.setAttribute('aria-label', 'Estilo de la ciudad'); aspecto.append(...opciones());
aspecto.onchange = () => { if (!elegido) return; recordar(); elegido.obj.estilo = aspecto.value || undefined; cambiado(false); };
const otra = document.createElement('button'); otra.textContent = 'Otro trazado'; otra.title = 'Redibuja las calles y las casas de esta ciudad';
otra.onclick = () => { if (!elegido) return; recordar(); elegido.obj.semilla3d = 1 + Math.floor(Math.random() * 999998); cambiado(false); };
const forma = document.createElement('select'); forma.setAttribute('aria-label', 'Forma de la ciudad'); forma.append(...Object.entries(FORMAS_CIUDAD).map(([v, t]) => new Option(t, v)));
forma.onchange = () => { if (!elegido) return; recordar(); elegido.obj.forma = forma.value || undefined; cambiado(false); };
const tamLugar = document.createElement('input'); Object.assign(tamLugar, { type: 'range', min: 0.5, max: 4, step: 0.1 }); tamLugar.setAttribute('aria-label', 'Tamaño del lugar');
const lugarTitulo = document.createElement('span');
tamLugar.onpointerdown = tamLugar.onkeydown = recordar;
tamLugar.oninput = () => { lugarTitulo.textContent = `Tamaño: ${Math.round(tamLugar.value * 100)} %`; if (elegido) { elegido.obj.esc = +tamLugar.value === 1 ? undefined : +tamLugar.value; cambiado(false); } };
opLugar.append(vistaBoton, aspecto, forma, otra, tamTitulo, tamCiudad, lugarTitulo, tamLugar, opCiudad, descripcion);
// atajo: poner una ciudad sin buscarla entre todos los tipos de lugar
$('estilo-nuevo').append(...opciones());
$('agregar-ciudad').onclick = () => {
  if (!CIUDAD_3D[$('tipo').value]) { $('tipo').value = 'ciudad'; $('tipo').dispatchEvent(new Event('change', { bubbles: true })); }
  usar('lugar'); $('ayuda').textContent = 'Tocá el mapa donde va la ciudad. Después ponele nombre, estilo y tamaño.';
};
$('op-elegido').append(ver3D, opTexto, opLugar);
/** Cambia el tamaño del mapa; todo lo dibujado se corre (dx, dy) y lo que queda fuera se descarta. */
function redimensionar(cols, filas, dx, dy) {
  recordar();
  for (const capa of ['bioma', 'relieve', 'bosque', 'politica', 'recto']) {
    if (!plan[capa]) continue;
    const nueva = new Array(cols * filas).fill(0);
    for (let j = 0; j < FILAS; j++) for (let i = 0; i < COLS; i++) {
      const x = i + dx, y = j + dy;
      if (x >= 0 && y >= 0 && x < cols && y < filas) nueva[y * cols + x] = plan[capa][j * COLS + i];
    }
    plan[capa] = nueva;
  }
  const dentro = (x, y) => x >= 0 && y >= 0 && x <= cols && y <= filas;
  for (const clave of ['lugares', 'textos']) plan[clave] = plan[clave].filter((l) => {
    if ((dx || dy) && CIUDAD_3D[l.tipo]) l.semilla3d = semilla3D(l);
    l.x += dx; l.y += dy;
    return dentro(l.x, l.y);
  });
  for (const clave of ['rios', 'caminos']) {
    for (const linea of plan[clave]) for (const q of linea) { q[0] += dx; q[1] += dy; }
    plan[clave] = plan[clave].map((linea) => linea.filter((q) => dentro(q[0], q[1]))).filter((linea) => linea.length > 1);
  }
  plan.cols = cols; plan.filas = filas;
  elegir(null); sincronizar(); camTocada = false; encuadrar(); cambiado();
}
/** Suma mar por un lado del mapa. */
function agrandar(lado) {
  const n = 20, cols = COLS + (lado === 'o' || lado === 'e' ? n : 0), filas = FILAS + (lado === 'n' || lado === 's' ? n : 0);
  if (cols > MAX || filas > MAX) { $('estado').textContent = `El mapa ya está en el tamaño máximo (${MAX} casillas).`; return; }
  redimensionar(cols, filas, lado === 'o' ? n : 0, lado === 'n' ? n : 0);
}
// tamaño exacto: si recorta lugares o nombres, pide un segundo toque
let avisado = '';
$('cambiar-tamano').onclick = () => {
  const medida = (id, antes) => Math.round(Math.max(MIN, Math.min(MAX, +$(id).value || antes)));
  const cols = medida('mapa-cols', COLS), filas = medida('mapa-filas', FILAS);
  $('mapa-cols').value = cols; $('mapa-filas').value = filas;
  if (cols === COLS && filas === FILAS) return;
  const centro = $('mapa-ancla').value === 'centro';
  const dx = centro ? Math.round((cols - COLS) / 2) : 0, dy = centro ? Math.round((filas - FILAS) / 2) : 0;
  const pierde = [...plan.lugares, ...plan.textos].filter((l) => l.x + dx < 0 || l.y + dy < 0 || l.x + dx > cols || l.y + dy > filas).length;
  const pedido = `${cols}x${filas}${$('mapa-ancla').value}`;
  if (pierde && avisado !== pedido) {
    avisado = pedido;
    $('aviso-tamano').textContent = `Quedan fuera ${pierde} lugares o nombres. Tocá de nuevo para recortar (podés deshacer).`;
    return;
  }
  avisado = ''; $('aviso-tamano').textContent = '';
  redimensionar(cols, filas, dx, dy);
};
for (const b of document.querySelectorAll('[data-agrandar]')) b.onclick = () => agrandar(b.dataset.agrandar);
$('deshacer').onclick = () => viajar(pasado, futuro);
$('rehacer').onclick = () => viajar(futuro, pasado);
$('estilo').onchange = (e) => { recordar(); plan.estilo = e.target.value; cambiado(); };
$('rejilla').onchange = (e) => { plan.rejilla = e.target.value; cambiado(false); };
$('escala').onchange = (e) => { plan.escala = +e.target.value; cambiado(false); };
$('titulo').oninput = (e) => { plan.titulo = e.target.value; cambiado(false); };
$('nombre').onfocus = recordar;
$('nombre').oninput = (e) => { if (elegido) { elegido.obj.nombre = e.target.value; cambiado(false); } };
$('oculto').onclick = () => { if (!elegido) return; recordar(); elegido.obj.oculto = !elegido.obj.oculto; elegir(elegido); cambiado(false); };
$('borrar').onclick = borrarElegido;
$('radio').oninput = pintar;
$('dm').onclick = (e) => { verDM = !verDM; e.target.setAttribute('aria-pressed', verDM); pintar(); };
// ───────── Ventana para armar un mapa: la usan «Generar» y «Mapa nuevo» ─────────
const llenarSimple = (id, datos) => $(id).replaceChildren(...Object.entries(datos).map(([v, t]) => new Option(Array.isArray(t) ? t[0] : t, v)));
for (const [v, d] of Object.entries(TAMANOS)) $('crear-tamano').append(new Option(d[1] ? `${d[0]} (${d[1]} × ${d[2]})` : d[0], v));
llenarSimple('crear-tierra', TIERRAS); llenarSimple('crear-clima', CLIMAS); llenarSimple('crear-poblado', POBLADO); llenarSimple('crear-estilo', Object.fromEntries(Object.entries(ESTILOS).map(([v, [t]]) => [v, t])));
$('crear-poblado').value = 'normal';
for (const id of ['crear-cols', 'crear-filas']) Object.assign($(id), { min: MIN, max: MAX });
function verCrear() {
  const t = TAMANOS[$('crear-tamano').value], propia = !t[1];
  if (!propia) { $('crear-cols').value = t[1]; $('crear-filas').value = t[2]; }
  $('crear-medida').hidden = !propia; $('crear-mundo').hidden = $('crear-que').value === 'vacio';
  const c = +$('crear-cols').value, f = +$('crear-filas').value, nuevo = !$('crear-nuevo').hidden, escala = nuevo ? vacio().escala : plan.escala, km = (n) => (n * escala).toLocaleString('es-AR');
  $('crear-nota').textContent = `${c} × ${f} casillas. Son ${km(c)} × ${km(f)} km${nuevo ? '; la escala se cambia después' : ''}.`;
}
$('crear').oninput = verCrear;
/** Devuelve lo elegido, o null si se cierra la ventana. */
function preguntarMapa(nuevo) {
  const igual = Object.entries(TAMANOS).find(([, t]) => t[1] === COLS && t[2] === FILAS);
  $('crear-tamano').value = nuevo ? 'mediano' : igual ? igual[0] : 'medida'; $('crear-cols').value = COLS; $('crear-filas').value = FILAS;
  $('crear-estilo').value = ESTILOS[plan.estilo] ? plan.estilo : 'realista'; $('crear-que').value = 'mundo'; $('crear-nombre').value = '';
  $('crear-nuevo').hidden = !nuevo; $('crear-nombre').required = nuevo; $('crear-aviso').hidden = nuevo;
  $('crear-titulo').textContent = nuevo ? 'Mapa nuevo' : 'Generar mundo'; $('crear-listo').textContent = nuevo ? 'Crear mapa' : 'Generar';
  verCrear(); $('crear').returnValue = ''; $('crear').showModal();
  return new Promise((ok) => $('crear').addEventListener('close', () => ok($('crear').returnValue !== 'si' ? null : {
    nombre: $('crear-nombre').value.trim(), generar: !nuevo || $('crear-que').value === 'mundo', cols: +$('crear-cols').value, filas: +$('crear-filas').value,
    tierra: $('crear-tierra').value, clima: $('crear-clima').value, poblado: $('crear-poblado').value, estilo: $('crear-estilo').value
  }), { once: true }));
}
$('crear-cerrar').onclick = () => $('crear').close();
$('generar').onclick = async () => { const op = await preguntarMapa(false); if (op) generar(op); };
$('medir').onclick = () => usar(herramienta === 'medir' ? (editable ? 'elegir' : 'mano') : 'medir');
$('ir').onchange = (e) => {
  const [lista, i] = e.target.value.split(':'), obj = plan[lista]?.[+i]; e.target.value = ''; if (!obj) return;
  irA(obj); dispatchEvent(new CustomEvent('plan:ir', { detail: { lista, obj } }));
};
$('nuevo').onclick = () => { if (!confirm('Esto borra todo el mapa. Podés deshacerlo. ¿Seguimos?')) return; recordar(); plan = { ...vacio(), estilo: plan.estilo, rejilla: plan.rejilla, escala: plan.escala }; elegir(null); sincronizar(); cambiado(); };
$('guardar').onclick = () => bajar('plano-mundo.json', new Blob([JSON.stringify(plan)], { type: 'application/json' }));
$('abrir').onclick = () => $('archivo').click();
$('archivo').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { const p = leer(await f.text()); recordar(); plan = p; elegir(null); sincronizar(); camTocada = false; encuadrar(); cambiado(); }
  catch (err) { $('estado').textContent = 'No pude abrir el archivo: ' + err.message; }
};
$('exportar').onchange = (e) => { const que = e.target.value; e.target.value = ''; if (que) exportar(que); };

new ResizeObserver(() => medir()).observe(lienzo);
usar('tierra'); sincronizar(); medir();
