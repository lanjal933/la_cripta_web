// Editor de mazmorras: guarda un plano (casillas, paredes, puertas, objetos) y se lo pasa al motor.
'use strict';

const $ = (id) => document.getElementById(id);
const lienzo = $('lienzo'), ctx = lienzo.getContext('2d');
const PX_VISTA = 40, CLAVE = 'cripta-editor-mapas';
const LADO_MIN = 8, LADO_MAX = 120, CASILLAS_MAX = 7500; // más grande que esto el dibujo tarda demasiado
const PIXELES_VISTA = 3.1e6; // tope del dibujo de trabajo: los planos grandes se ven con menos detalle y se afinan al acercarse

const HERRAMIENTAS = [
  ['sala', 'Sala', 'Arrastrá para abrir una sala o un pasillo.'],
  ['cueva', 'Cueva', 'Pintá una cueva de bordes irregulares.'],
  ['piso', 'Piso', 'Pintá el material del piso: madera, pasto, mármol… Con Zona rellenás toda la sala.'],
  ['borrar', 'Borrar', 'Arrastrá un rectángulo para volver a roca.'],
  ['pared', 'Pared', 'Arrastrá sobre las líneas para levantar paredes. Con Alt las quitás.'],
  ['puerta', 'Puerta', 'Tocá una línea: puerta → secreta → reja → nada.'],
  ['terreno', 'Terreno', 'Pintá agua, lava, veneno, barro y más sobre el piso.'],
  ['objeto', 'Objetos', 'Elegí un objeto y tocá el mapa. R gira antes de ponerlo.'],
  ['elegir', 'Elegir', 'Tocá un objeto para moverlo, girarlo, duplicarlo o borrarlo. Las flechas lo corren media casilla.'],
  ['nota', 'Nota', 'Tocá para dejar una nota numerada que solo ve el DM.'],
  ['mano', 'Mover', 'Arrastrá para mover la vista. Con la rueda hacés zoom.']
];

// ───────── Plano ─────────
const vacio = (cols, filas) => ({ v: 1, cols, filas, estilo: 'cripta', semilla: 7, grilla: new Array(cols * filas).fill(0), terreno: new Array(cols * filas).fill(0), piso: new Array(cols * filas).fill(0), tabiques: [], puertas: [], objetos: [], notas: [] });
let plan = vacio(30, 22);
const pasado = [], futuro = [];
const dentroMapa = (i, j) => i >= 0 && j >= 0 && i < plan.cols && j < plan.filas;

/** Valida un plano leído de un archivo o de la memoria del navegador. */
function leer(texto) {
  const p = JSON.parse(texto);
  const n = p.cols * p.filas;
  if (p.v !== 1 || !(p.cols >= 5 && p.cols <= LADO_MAX) || !(p.filas >= 5 && p.filas <= LADO_MAX) || n > CASILLAS_MAX || p.grilla.length !== n || p.terreno.length !== n) throw new Error('No es un plano de este editor.');
  for (const c of ['tabiques', 'puertas', 'objetos', 'notas']) if (!Array.isArray(p[c])) throw new Error('El plano está incompleto.');
  if (!Array.isArray(p.piso) || p.piso.length !== n) p.piso = new Array(n).fill(0); // planos de antes de los materiales
  return p;
}
function recordar() {
  pasado.push(JSON.stringify(plan));
  if (pasado.length > 60) pasado.shift();
  futuro.length = 0;
}
function cambiado() {
  try { localStorage.setItem(CLAVE, JSON.stringify(plan)); } catch { /* sin almacenamiento: se sigue igual */ }
  soltarLupa(); pintar(); pedir(); listarNotas();
}
function viajar(de, a) {
  if (!de.length) return;
  a.push(JSON.stringify(plan));
  const { cols, filas } = plan;
  plan = JSON.parse(de.pop());
  elegido = null; $('aviso').hidden = true; sincronizar(); if (cols !== plan.cols || filas !== plan.filas) encuadrar(); cambiado();
}

// ───────── Motor (en otro hilo, para que el editor no se trabe) ─────────
/** Un hilo de dibujo: pedir(mensaje) → respuesta. */
function taller() {
  const w = new Worker('motor.js'), esperas = new Map(); let serie = 0;
  w.onmessage = ({ data }) => { esperas.get(data.id)?.[0](data); esperas.delete(data.id); };
  w.onerror = (e) => { e.preventDefault(); for (const [, mal] of esperas.values()) mal(new Error(e.message || 'sin memoria')); esperas.clear(); };
  return { pedir: (msj) => new Promise((ok, mal) => { msj.id = ++serie; esperas.set(msj.id, [ok, mal]); w.postMessage(msj); }), cerrar: () => w.terminate() };
}
const motor = taller();

let vista = { antorchas: true, dm: true, cuad: true };
let base = null, hecho = null, pendiente = false, ocupado = false; // hecho: el plano tal como está dibujado en `base`
const copiar = (p) => JSON.parse(JSON.stringify(p));
const pxVista = (p) => Math.min(PX_VISTA, Math.floor(Math.sqrt(PIXELES_VISTA / (p.cols * p.filas))));

/** Imagen del plano, entera o solo la zona [x, y, ancho, alto] (con paredes finas y puertas encima si es pergamino). */
async function render(p, px, op, quien = motor) {
  const r = await quien.pedir({ plan: p, op: { px, ...op } });
  const c = document.createElement('canvas'); c.width = r.W; c.height = r.H;
  const g = c.getContext('2d');
  g.putImageData(new ImageData(r.img, r.W, r.H), 0, 0);
  if (p.estilo === 'tinta') { const [x, y] = op.zona || [0, 0]; g.translate(-x * px, -y * px); simbolos(g, p, px, op.dm); g.setTransform(1, 0, 0, 1, 0, 0); }
  return { lienzo: c, ms: r.ms };
}
/** Agranda una zona `m` casillas para cada lado, sin salirse del plano. */
function agrandar([x, y, w, h], m, p) {
  const a = Math.max(0, x - m), b = Math.max(0, y - m); return [a, b, Math.min(p.cols, x + w + m) - a, Math.min(p.filas, y + h + m) - b];
}
const ALCANCE = 8; // casillas: hasta dónde llegan una antorcha y su sombra
/** Zona que cambió entre dos planos del mismo tamaño y estilo. null = hay que dibujar todo. */
function diferencia(a, b) {
  if (!a || a.cols !== b.cols || a.filas !== b.filas || a.estilo !== b.estilo || a.semilla !== b.semilla) return null;
  let x1 = 1e9, y1 = 1e9, x2 = -1, y2 = -1; const suma = (x, y) => { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); };
  for (let n = 0; n < b.grilla.length; n++) if (a.grilla[n] !== b.grilla[n] || a.terreno[n] !== b.terreno[n] || a.piso[n] !== b.piso[n]) suma(n % b.cols, n / b.cols | 0);
  for (const k of ['tabiques', 'puertas', 'objetos']) {
    const A = new Set(a[k].map((o) => JSON.stringify(o))), B = new Set(b[k].map((o) => JSON.stringify(o)));
    for (const t of A) if (!B.has(t)) { const o = JSON.parse(t); suma(o.x, o.y); }
    for (const t of B) if (!A.has(t)) { const o = JSON.parse(t); suma(o.x, o.y); }
  }
  if (x2 < 0) return [0, 0, 0, 0];
  x1 = Math.floor(x1); y1 = Math.floor(y1); return [x1, y1, Math.floor(x2) - x1 + 1, Math.floor(y2) - y1 + 1];
}
async function pedir() {
  pendiente = true;
  if (ocupado) return;
  ocupado = true;
  try {
    while (pendiente) {
      pendiente = false;
      const p = copiar(plan), px = pxVista(p), como = { antorchas: vista.antorchas, dm: vista.dm }, igual = base && base.como === JSON.stringify([como, px]);
      // en planos grandes se vuelve a dibujar solo el pedazo que cambió
      let zona = igual && p.cols * p.filas > 1000 ? diferencia(hecho, p) : null;
      if (zona && !zona[2]) { hecho = p; continue; }
      const pegar = zona && agrandar(zona, ALCANCE, p), dibujo = zona && agrandar(zona, ALCANCE * 2, p);
      if (zona && dibujo[2] * dibujo[3] > p.cols * p.filas * .7) zona = null;
      $('estado').textContent = 'Dibujando…';
      const r = await render(p, px, zona ? { ...como, zona: dibujo } : como);
      if (zona) { const [x, y, w, h] = pegar; base.getContext('2d').drawImage(r.lienzo, (x - dibujo[0]) * px, (y - dibujo[1]) * px, w * px, h * px, x * px, y * px, w * px, h * px); } else base = r.lienzo;
      base.como = JSON.stringify([como, px]); base.px = px; hecho = p; lupa.foto = null;
      $('estado').textContent = `${plan.cols} × ${plan.filas} · dibujado en ${(r.ms / 1000).toFixed(1)} s`;
      pintar();
    }
  } catch (e) { $('estado').textContent = 'El motor falló: ' + e.message; }
  ocupado = false; afinar();
}

// ───────── Lupa: al acercarse, lo que se ve se redibuja con más detalle en otro hilo ─────────
const lupa = { foto: null, hilo: null, reloj: 0 };
function soltarLupa() { clearTimeout(lupa.reloj); lupa.foto = null; lupa.hilo?.cerrar(); lupa.hilo = null; }
function afinar() { clearTimeout(lupa.reloj); lupa.reloj = setTimeout(enfocar, 350); }
async function enfocar() {
  if (!base || ocupado || gesto || lupa.hilo) return;
  const { width, height } = lienzo.getBoundingClientRect(), x = Math.max(0, Math.floor(-cam.x / cam.z)), y = Math.max(0, Math.floor(-cam.y / cam.z));
  const w = Math.min(plan.cols, Math.ceil((width - cam.x) / cam.z)) - x, h = Math.min(plan.filas, Math.ceil((height - cam.y) / cam.z)) - y; if (w < 1 || h < 1) return;
  const ve = [x, y, w, h], zona = agrandar(ve, ALCANCE, plan), px = Math.min(80, Math.round(cam.z * (window.devicePixelRatio || 1)), Math.floor(Math.sqrt(3.5e6 / (zona[2] * zona[3])))), f = lupa.foto;
  if (px < base.px * 1.25 || f && f.px >= px * .8 && f.x <= x && f.y <= y && f.x + f.w >= x + w && f.y + f.h >= y + h) return;
  const hilo = lupa.hilo = taller();
  try {
    const r = await render(copiar(plan), px, { antorchas: vista.antorchas, dm: vista.dm, zona }, hilo);
    if (lupa.hilo !== hilo) return; // cambió el plano mientras tanto
    const c = document.createElement('canvas'); c.width = w * px; c.height = h * px; c.getContext('2d').drawImage(r.lienzo, (zona[0] - x) * px, (zona[1] - y) * px);
    lupa.foto = { lienzo: c, x, y, w, h, px }; pintar();
  } catch { /* sin memoria para el detalle: queda el dibujo general */ }
  hilo.cerrar(); if (lupa.hilo === hilo) { lupa.hilo = null; afinar(); }
}

function simbolos(g, p, P, dm) {
  g.save(); g.lineWidth = Math.max(1.5, P * .05); g.strokeStyle = '#26190f'; g.fillStyle = '#dcc89e';
  const linea = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1 * P, y1 * P); g.lineTo(x2 * P, y2 * P); g.stroke(); };
  for (const t of p.tabiques) { g.lineWidth = P * .12; linea(t.x, t.y, t.x + (t.v ? 0 : 1), t.y + (t.v ? 1 : 0)); }
  g.lineWidth = Math.max(1.5, P * .05);
  for (const d of p.puertas) {
    g.save(); g.translate(d.x * P, d.y * P); if (!d.v) g.transform(0, 1, 1, 0, 0, 0);
    if (d.tipo === 'secreta') { g.fillStyle = '#26190f'; g.fillRect(-P * .06, 0, P * .12, P); if (dm) { g.fillStyle = '#7a1f6b'; g.font = `bold ${P * .6}px Georgia, serif`; g.fillText('S', -P * .18, P * .72); } }
    else { g.fillRect(-P * .14, P * .08, P * .28, P * .84); g.strokeRect(-P * .14, P * .08, P * .28, P * .84); if (d.tipo === 'reja') for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(-P * .14, P * (.08 + i * .17)); g.lineTo(P * .14, P * (.08 + i * .17)); g.stroke(); } }
    g.restore();
  }
  g.restore();
}

// ───────── Cámara y pintado en pantalla ─────────
// colores provisorios de lo recién pintado, hasta que el motor lo dibuja
const COLOR_TERRENO = [null, '#2b5d6c', '#c95213', '#050406', '#5f8a24', '#5a4029', '#a5cfe0', '#465230', '#7a1418', '#6a3fc0', '#e4e8f2', '#1b161c', '#2fb3b0'];
const COLOR_PISO = { losas: '#8f8a84', roca: '#6f6a64', madera: '#7d5533', parquet: '#8a5832', pasto: '#55702f', tierra: '#6d5640', arena: '#c9a972', adoquin: '#7b7672', ladrillo: '#8f5a42', marmol: '#c9c2b8', damero: '#8a847c', alfombra: '#7c1f27', alfombraAzul: '#2b3c74', mosaico: '#8c7a5a', obsidiana: '#332a42', nieve: '#dbe5ef', hielo: '#9fcbe0', basalto: '#3f3638', micelio: '#4f6170', carne: '#6a2c42', metal: '#62666e', paja: '#b6954c', hojas: '#83552a', granito: '#767a84', cubierta: '#a88558', huesera: '#b5a784', nube: '#e6eaf4', estelar: '#3c3a78', hexagonos: '#8b8782', ceniza: '#6d6866', musgo: '#5f8038', terracota: '#b8693f', petalos: '#dd9cb8' };
const cam = { x: 0, y: 0, z: 30 }; // z = píxeles de pantalla por casilla
function encuadrar() {
  const { width: w, height: h } = lienzo.getBoundingClientRect();
  cam.z = Math.max(2, Math.min(w / (plan.cols + 1), h / (plan.filas + 1)));
  cam.x = (w - plan.cols * cam.z) / 2; cam.y = (h - plan.filas * cam.z) / 2;
}
function medir() {
  const r = lienzo.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  lienzo.width = r.width * d; lienzo.height = r.height * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  pintar();
}

let puntero = null, gesto = null, elegido = null, sello = 'columna', giroSello = 0, herramienta = 'sala';

function pintar() {
  const { width, height } = lienzo.getBoundingClientRect();
  ctx.clearRect(0, 0, width, height);
  ctx.save(); ctx.translate(cam.x, cam.y); ctx.scale(cam.z, cam.z);
  const px = 1 / cam.z;
  ctx.fillStyle = '#17141a'; ctx.fillRect(0, 0, plan.cols, plan.filas);
  if (base && hecho) {
    const igual = hecho.cols === plan.cols && hecho.filas === plan.filas, f = igual && lupa.foto;
    if (igual) ctx.drawImage(base, 0, 0, plan.cols, plan.filas);
    if (f) ctx.drawImage(f.lienzo, f.x, f.y, f.w, f.h);
    // lo que cambió y todavía no se dibujó (todo, si el plano es de otro tamaño)
    plan.grilla.forEach((v, n) => {
      if (igual ? v === hecho.grilla[n] && plan.terreno[n] === hecho.terreno[n] && plan.piso[n] === hecho.piso[n] : !v) return;
      ctx.fillStyle = !v ? '#17141a' : COLOR_TERRENO[plan.terreno[n]] || COLOR_PISO[pisos.find((p) => p.n === plan.piso[n])?.id] || (v === 2 ? '#6d5a46' : '#77726c');
      ctx.fillRect(n % plan.cols, n / plan.cols | 0, 1, 1);
    });
  }
  if (vista.cuad) {
    ctx.lineWidth = px; ctx.strokeStyle = plan.estilo === 'tinta' ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.09)'; ctx.beginPath();
    for (let x = 0; x <= plan.cols; x++) { ctx.moveTo(x, 0); ctx.lineTo(x, plan.filas); }
    for (let y = 0; y <= plan.filas; y++) { ctx.moveTo(0, y); ctx.lineTo(plan.cols, y); }
    ctx.stroke();
  }
  // paredes y puertas recién puestas
  ctx.lineWidth = .14; ctx.strokeStyle = '#e8c877';
  const nuevas = (lista, vieja) => { const ya = new Set((vieja || []).map((a) => JSON.stringify(a))); return lista.filter((a) => !ya.has(JSON.stringify(a))); };
  for (const t of [...nuevas(plan.tabiques, hecho?.tabiques), ...nuevas(plan.puertas, hecho?.puertas)]) {
    ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + (t.v ? 0 : 1), t.y + (t.v ? 1 : 0)); ctx.stroke();
  }
  for (const o of nuevas(plan.objetos, hecho?.objetos)) marco(o, 'rgba(232,200,119,.7)');
  if (vista.dm) {
    for (const o of plan.objetos) if (o.oculto) marco(o, '#c45ab8');
    plan.notas.forEach((n, i) => {
      ctx.fillStyle = '#7a1f6b'; ctx.beginPath(); ctx.arc(n.x, n.y, .38, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold .45px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(i + 1, n.x, n.y + .02);
    });
  }
  if (elegido) marco(elegido, '#ffd76a');
  // vista previa de la herramienta
  ctx.lineWidth = 2 * px; ctx.strokeStyle = '#ffd76a';
  if (gesto?.rect) { const [x, y, w, h] = rectangulo(gesto.rect, puntero); ctx.fillStyle = herramienta === 'borrar' ? 'rgba(200,60,60,.25)' : 'rgba(255,215,106,.22)'; ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h); }
  else if (puntero && dentroMapa(Math.floor(puntero.x), Math.floor(puntero.y))) {
    if (DE_PINCEL.includes(herramienta) && !isNaN($('radio').value)) { const r = +$('radio').value; ctx.beginPath(); ctx.arc(Math.floor(puntero.x) + .5, Math.floor(puntero.y) + .5, r + .6, 0, 7); ctx.stroke(); }
    else if (herramienta === 'puerta' || herramienta === 'pared') { const a = arista(puntero); ctx.lineWidth = .18; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(a.x + (a.v ? 0 : 1), a.y + (a.v ? 1 : 0)); ctx.stroke(); }
    else if (herramienta === 'objeto') marco({ id: sello, ...imantar(puntero), giro: giroSello }, '#ffd76a');
    else if (['sala', 'borrar', ...DE_PINCEL].includes(herramienta)) ctx.strokeRect(Math.floor(puntero.x), Math.floor(puntero.y), 1, 1);
  }
  ctx.restore();
}
function marco(o, color) {
  const def = catalogo.find((c) => c.id === o.id); if (!def) return;
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate((o.giro || 0) * Math.PI / 180);
  ctx.strokeStyle = color; ctx.lineWidth = 2 / cam.z;
  const e = o.esc || 1; ctx.strokeRect(-def.r[0] * e, -def.r[1] * e, def.r[0] * e * 2, def.r[1] * e * 2);
  ctx.restore();
}

// ───────── Herramientas ─────────
const DE_PINCEL = ['cueva', 'terreno', 'piso'];
const aMapa = (e) => { const r = lienzo.getBoundingClientRect(); return { x: (e.clientX - r.left - cam.x) / cam.z, y: (e.clientY - r.top - cam.y) / cam.z }; };
const imantar = (p) => ({ x: Math.round(p.x * 2) / 2, y: Math.round(p.y * 2) / 2 });
/** Línea de la cuadrícula más cercana al punto. */
function arista(p) {
  const i = Math.floor(p.x), j = Math.floor(p.y), fx = p.x - i, fy = p.y - j, m = Math.min(fx, 1 - fx, fy, 1 - fy);
  if (m === fx) return { x: i, y: j, v: true };
  if (m === 1 - fx) return { x: i + 1, y: j, v: true };
  return { x: i, y: m === fy ? j : j + 1, v: false };
}
const misma = (a, b) => a.x === b.x && a.y === b.y && a.v === b.v;
function rectangulo(a, b) {
  const x1 = Math.max(0, Math.min(Math.floor(a.x), Math.floor(b.x))), y1 = Math.max(0, Math.min(Math.floor(a.y), Math.floor(b.y)));
  const x2 = Math.min(plan.cols, Math.max(Math.floor(a.x), Math.floor(b.x)) + 1), y2 = Math.min(plan.filas, Math.max(Math.floor(a.y), Math.floor(b.y)) + 1);
  return [x1, y1, Math.max(0, x2 - x1), Math.max(0, y2 - y1)];
}
function rellenar([x, y, w, h], valor) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { plan.grilla[j * plan.cols + i] = valor; if (!valor) plan.terreno[j * plan.cols + i] = plan.piso[j * plan.cols + i] = 0; }
  if (valor) return;
  const en = (o) => o.x >= x && o.x <= x + w && o.y >= y && o.y <= y + h;
  plan.objetos = plan.objetos.filter((o) => !en(o));
  plan.notas = plan.notas.filter((o) => !en(o));
  const linea = (t) => en({ x: t.x + (t.v ? 0 : .5), y: t.y + (t.v ? .5 : 0) });
  plan.tabiques = plan.tabiques.filter((t) => !linea(t));
  plan.puertas = plan.puertas.filter((t) => !linea(t));
}
function pincel(p) {
  const r = +$('radio').value, ci = Math.floor(p.x), cj = Math.floor(p.y);
  for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
    if (!dentroMapa(i, j) || Math.hypot(i - ci, j - cj) > r + .3) continue;
    const n = j * plan.cols + i;
    if (herramienta === 'cueva') plan.grilla[n] = 2; else pintarCasilla(n);
  }
}
function pintarCasilla(n) {
  if (!plan.grilla[n]) return;
  if (herramienta === 'piso') plan.piso[n] = +$('tipoPiso').value; else plan.terreno[n] = +$('tipoTerreno').value;
}
/** Pinta toda la zona unida a la casilla, sin cruzar paredes ni puertas. */
function balde(p) {
  const i0 = Math.floor(p.x), j0 = Math.floor(p.y); if (!esPiso(i0, j0)) return;
  const cortes = new Set([...plan.tabiques, ...plan.puertas].map((t) => `${t.x},${t.y},${t.v}`)), vistas = new Set([j0 * plan.cols + i0]);
  for (const n of vistas) {
    const i = n % plan.cols, j = n / plan.cols | 0; pintarCasilla(n);
    for (const [a, b, c] of [[i + 1, j, `${i + 1},${j},true`], [i - 1, j, `${i},${j},true`], [i, j + 1, `${i},${j + 1},false`], [i, j - 1, `${i},${j},false`]]) if (esPiso(a, b) && !cortes.has(c)) vistas.add(b * plan.cols + a);
  }
}
function pared(p, quitar) {
  const a = arista(p), i = plan.tabiques.findIndex((t) => misma(t, a));
  if (quitar && i >= 0) plan.tabiques.splice(i, 1);
  if (!quitar && i < 0) plan.tabiques.push(a);
}
/** El puntero salta entre eventos: se recorre el tramo para no dejar huecos. */
function entre(a, b, fn) {
  const pasos = Math.max(1, Math.ceil(Math.hypot(b.x - (a || b).x, b.y - (a || b).y) * 3));
  for (let i = 1; i <= pasos; i++) { const t = i / pasos; fn({ x: (a || b).x + (b.x - (a || b).x) * t, y: (a || b).y + (b.y - (a || b).y) * t }); }
}
function ciclarPuerta(p) {
  const a = arista(p), i = plan.puertas.findIndex((t) => misma(t, a));
  plan.tabiques = plan.tabiques.filter((t) => !misma(t, a));
  if (i < 0) plan.puertas.push({ ...a, tipo: 'normal' });
  else {
    const sigue = { normal: 'secreta', secreta: 'reja' }[plan.puertas[i].tipo];
    if (sigue) plan.puertas[i] = { ...a, tipo: sigue }; else plan.puertas.splice(i, 1);
  }
}
function objetoEn(p) {
  for (let i = plan.objetos.length - 1; i >= 0; i--) {
    const o = plan.objetos[i], def = catalogo.find((c) => c.id === o.id); if (!def) continue;
    const g = -(o.giro || 0) * Math.PI / 180, dx = p.x - o.x, dy = p.y - o.y, e = o.esc || 1;
    if (Math.abs(dx * Math.cos(g) - dy * Math.sin(g)) <= Math.max(.3, def.r[0] * e) && Math.abs(dx * Math.sin(g) + dy * Math.cos(g)) <= Math.max(.3, def.r[1] * e)) return o;
  }
  return null;
}
const PASOS = { arrowleft: [-.5, 0], arrowright: [.5, 0], arrowup: [0, -.5], arrowdown: [0, .5] };
function accion(a) {
  if (!elegido) return;
  recordar();
  if (a === 'girar') elegido.giro = ((elegido.giro || 0) + 45) % 360;
  if (a === 'mas') elegido.esc = Math.min(2.5, +((elegido.esc || 1) + .2).toFixed(1));
  if (a === 'menos') elegido.esc = Math.max(.4, +((elegido.esc || 1) - .2).toFixed(1));
  if (a === 'oculto') elegido.oculto = !elegido.oculto;
  if (a === 'duplicar') { const o = { ...elegido, x: Math.min(plan.cols - .5, elegido.x + 1) }; plan.objetos.push(o); elegir(o); }
  if (a in PASOS) { const [x, y] = PASOS[a]; elegido.x = Math.max(0, Math.min(plan.cols, elegido.x + x)); elegido.y = Math.max(0, Math.min(plan.filas, elegido.y + y)); }
  if (a === 'borrar') { plan.objetos.splice(plan.objetos.indexOf(elegido), 1); elegir(null); }
  cambiado();
}
function elegir(o) { elegido = o; $('op-elegido').hidden = !o; pintar(); }

// ───────── Puntero y teclado ─────────
const dedos = new Map();
lienzo.addEventListener('pointerdown', (e) => {
  lienzo.setPointerCapture(e.pointerId);
  dedos.set(e.pointerId, [e.clientX, e.clientY]);
  if (dedos.size === 2) { // segundo dedo: zoom y desplazamiento, sin terminar el trazo
    gesto = { pinza: true }; return;
  }
  const p = aMapa(e); puntero = p;
  if (herramienta === 'mano' || e.button === 1 || espacio) { gesto = { mover: [e.clientX - cam.x, e.clientY - cam.y] }; return; }
  if (e.button !== 0) return;
  if (herramienta === 'sala' || herramienta === 'borrar') gesto = { rect: p };
  else if (DE_PINCEL.includes(herramienta) && $('radio').value === 'rect') gesto = { rect: p };
  else if (DE_PINCEL.includes(herramienta) && $('radio').value === 'zona') { recordar(); balde(p); cambiado(); }
  else if (DE_PINCEL.includes(herramienta)) { recordar(); gesto = { trazo: true }; pincel(p); }
  else if (herramienta === 'pared') { recordar(); gesto = { pared: e.altKey }; pared(p, e.altKey); }
  else if (herramienta === 'puerta') { recordar(); ciclarPuerta(p); cambiado(); }
  else if (herramienta === 'objeto') {
    const q = imantar(p);
    if (dentroMapa(Math.floor(p.x), Math.floor(p.y))) { recordar(); plan.objetos.push({ id: sello, x: q.x, y: q.y, giro: giroSello, esc: 1, oculto: !!catalogo.find((c) => c.id === sello)?.oculto }); cambiado(); }
  } else if (herramienta === 'elegir') {
    const o = objetoEn(p); elegir(o);
    if (o) gesto = { arrastrar: o, dx: o.x - p.x, dy: o.y - p.y, antes: JSON.stringify(plan), movido: false };
  } else if (herramienta === 'nota' && dentroMapa(Math.floor(p.x), Math.floor(p.y))) {
    recordar(); plan.notas.push({ x: p.x, y: p.y, texto: '' }); cambiado();
    $('notas').lastElementChild?.querySelector('input').focus();
    e.preventDefault();
  }
  pintar();
});
lienzo.addEventListener('pointermove', (e) => {
  if (dedos.has(e.pointerId)) {
    const antes = [...dedos.values()];
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
    if (dedos.size === 2) {
      const ahora = [...dedos.values()], centro = (d) => [(d[0][0] + d[1][0]) / 2, (d[0][1] + d[1][1]) / 2], largo = (d) => Math.hypot(d[0][0] - d[1][0], d[0][1] - d[1][1]);
      const a = centro(antes), b = centro(ahora);
      cam.x += b[0] - a[0]; cam.y += b[1] - a[1];
      zoom(largo(ahora) / (largo(antes) || 1), b[0], b[1]);
      return;
    }
  }
  const antes = puntero;
  puntero = aMapa(e);
  if (gesto?.mover) { cam.x = e.clientX - gesto.mover[0]; cam.y = e.clientY - gesto.mover[1]; }
  else if (gesto?.trazo) entre(antes, puntero, pincel);
  else if (gesto && 'pared' in gesto) entre(antes, puntero, (q) => pared(q, gesto.pared));
  else if (gesto?.arrastrar) {
    const q = imantar({ x: puntero.x + gesto.dx, y: puntero.y + gesto.dy }), o = gesto.arrastrar;
    if (q.x !== o.x || q.y !== o.y) { o.x = q.x; o.y = q.y; gesto.movido = true; }
  }
  pintar();
});
function soltar(e) {
  dedos.delete(e.pointerId);
  const g = gesto; gesto = null; if (g?.mover || g?.pinza) afinar();
  if (!g || e.type === 'pointercancel') { pintar(); return; }
  if (g.rect) {
    const r = rectangulo(g.rect, aMapa(e));
    if (r[2] && r[3]) { recordar(); if (DE_PINCEL.includes(herramienta)) { for (let j = r[1]; j < r[1] + r[3]; j++) for (let i = r[0]; i < r[0] + r[2]; i++) pintarCasilla(j * plan.cols + i); } else rellenar(r, herramienta === 'sala' ? 1 : 0); cambiado(); }
  } else if (g.trazo || 'pared' in g) cambiado();
  else if (g.movido) { pasado.push(g.antes); futuro.length = 0; cambiado(); }
  if (e.pointerType === 'touch') puntero = null;
  pintar();
}
lienzo.addEventListener('pointerup', soltar);
lienzo.addEventListener('pointercancel', soltar);
lienzo.addEventListener('pointerleave', () => { if (!gesto) { puntero = null; pintar(); } });
function zoom(f, cx, cy) {
  const r = lienzo.getBoundingClientRect(), z = Math.max(2, Math.min(140, cam.z * f)), k = z / cam.z;
  cam.x = cx - r.left - (cx - r.left - cam.x) * k; cam.y = cy - r.top - (cy - r.top - cam.y) * k; cam.z = z;
  pintar(); afinar();
}
lienzo.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });

let espacio = false;
addEventListener('keyup', (e) => { if (e.code === 'Space') espacio = false; });
addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  const t = e.key.toLowerCase();
  if (e.code === 'Space') { espacio = true; e.preventDefault(); }
  else if ((e.ctrlKey || e.metaKey) && t === 'z') { e.preventDefault(); e.shiftKey ? viajar(futuro, pasado) : viajar(pasado, futuro); }
  else if ((e.ctrlKey || e.metaKey) && t === 'y') { e.preventDefault(); viajar(futuro, pasado); }
  else if (t === 'r') { if (herramienta === 'objeto') { giroSello = (giroSello + 45) % 360; pintar(); } else accion('girar'); }
  else if (t === 'd' && !e.ctrlKey && !e.metaKey) accion('duplicar');
  else if (t in PASOS && elegido) { e.preventDefault(); accion(t); }
  else if (t === '+') accion('mas');
  else if (t === '-') accion('menos');
  else if (t === 'delete' || t === 'backspace') accion('borrar');
  else if (t === 'escape') elegir(null);
});

// ───────── Generador (las recetas y los armadores están en generador.js) ─────────
function generar() {
  const [, , t] = TEMAS.find((q) => q[0] === $('tema').value) || TEMAS[0];
  recordar();
  armar(t);
  $('estilo').value = plan.estilo;
  elegir(null); cambiado();
}

// ───────── Archivos ─────────
function bajar(nombre, datos) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(datos); a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const aBlob = (c) => new Promise((ok) => c.toBlob(ok, 'image/png'));
/** Paredes como segmentos [x1, y1, x2, y2], igual que las usa el tablero de Cripta20. */
function paredes() {
  const piso = (i, j) => dentroMapa(i, j) && plan.grilla[j * plan.cols + i] > 0;
  const hayPuerta = (a) => plan.puertas.some((t) => misma(t, a));
  const out = [];
  const poner = (x, y, v) => { if (!hayPuerta({ x, y, v })) out.push([x, y, x + (v ? 0 : 1), y + (v ? 1 : 0)]); };
  for (let j = 0; j <= plan.filas; j++) for (let i = 0; i <= plan.cols; i++) {
    if (j < plan.filas && piso(i - 1, j) !== piso(i, j)) poner(i, j, true);
    if (i < plan.cols && piso(i, j - 1) !== piso(i, j)) poner(i, j, false);
  }
  for (const t of plan.tabiques) poner(t.x, t.y, t.v);
  return out;
}
/** Dibuja el plano en alta calidad. Los grandes se arman por partes, en varios hilos, para no agotar la memoria. */
async function enAlta(p, op) {
  const area = p.cols * p.filas, estado = (t) => { $('estado').textContent = t; };
  // hasta 80 px por casilla sin pasar de 9 millones de píxeles; los planos grandes llegan a 16, que es lo que aguantan los celulares
  for (let px = Math.min(80, Math.floor(Math.sqrt((area > 1900 ? 16e6 : 9e6) / area))); px >= 12; px = Math.floor(px * .7)) {
    const hilos = []; estado('Exportando en alta calidad…');
    try {
      if (area * px * px <= 9.01e6) { const r = await render(p, px, op); if (await seVe(r.lienzo)) return { lienzo: r.lienzo, px }; continue; }
      const c = document.createElement('canvas'); c.width = p.cols * px; c.height = p.filas * px; const g = c.getContext('2d'), partes = [], lado = Math.max(12, Math.floor(1700 / px) - ALCANCE);
      for (let y = 0; y < p.filas; y += lado) for (let x = 0; x < p.cols; x += lado) partes.push([x, y, Math.min(lado, p.cols - x), Math.min(lado, p.filas - y)]);
      const total = partes.length; let van = 0; estado(`Exportando en alta calidad… 0 de ${total}`);
      for (let n = Math.min(total, 3, (navigator.deviceMemory || 4) < 4 ? 1 : Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)); n > 0; n--) hilos.push(taller());
      await Promise.all(hilos.map(async (hilo) => {
        for (let q; (q = partes.shift());) {
          const zona = agrandar(q, ALCANCE, p), r = await render(p, px, { ...op, zona }, hilo);
          g.drawImage(r.lienzo, (q[0] - zona[0]) * px, (q[1] - zona[1]) * px, q[2] * px, q[3] * px, q[0] * px, q[1] * px, q[2] * px, q[3] * px);
          estado(`Exportando en alta calidad… ${++van} de ${total}`);
        }
      }));
      if (await seVe(c)) return { lienzo: c, px };
    } catch { /* faltó memoria: se prueba más chico */ } finally { hilos.forEach((h) => h.cerrar()); }
  }
  estado('No pude exportar: el navegador se quedó sin memoria.'); return null;
}
/** Si el lienzo pasa el límite del navegador queda vacío: se mira un píxel. */
const seVe = (c) => { try { return c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3] === 255; } catch { return false; } };
async function exportar(que) {
  const dm = que === 'dm';
  const p = copiar(plan);
  if (que === 'imprimir') p.estilo = 'tinta';
  if (!dm) p.objetos = p.objetos.filter((o) => !o.oculto); // lo del DM no sale del editor
  const c0 = await enAlta(p, { antorchas: vista.antorchas, dm }); if (!c0) return;
  const { lienzo: c, px } = c0;
  if (dm) {
    const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${px * .45}px system-ui`;
    p.notas.forEach((n, i) => { g.fillStyle = '#7a1f6b'; g.beginPath(); g.arc(n.x * px, n.y * px, px * .38, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(i + 1, n.x * px, n.y * px); });
  }
  if (que === 'uvtt') {
    const punto = (x, y) => ({ x, y });
    const datos = {
      format: 0.3,
      resolution: { map_origin: punto(0, 0), map_size: punto(p.cols, p.filas), pixels_per_grid: px },
      // las puertas secretas salen como pared: si no, los jugadores verían el ícono de puerta
      line_of_sight: [...paredes(), ...p.puertas.filter((d) => d.tipo === 'secreta').map((d) => [d.x, d.y, d.x + (d.v ? 0 : 1), d.y + (d.v ? 1 : 0)])].map(([a, b, x, y]) => [punto(a, b), punto(x, y)]),
      portals: p.puertas.filter((d) => d.tipo !== 'secreta').map((d) => ({ position: punto(d.x + (d.v ? 0 : .5), d.y + (d.v ? .5 : 0)), bounds: [punto(d.x, d.y), punto(d.x + (d.v ? 0 : 1), d.y + (d.v ? 1 : 0))], rotation: d.v ? Math.PI / 2 : 0, closed: true, freestanding: false })),
      lights: p.objetos.map((o) => [o, catalogo.find((c) => c.id === o.id)?.luz]).filter(([, l]) => l).map(([o, l]) => ({ position: punto(o.x, o.y), range: +(l.radio * .9).toFixed(1), intensity: 1, color: 'ff' + (l.c || estilos.find((e) => e.id === p.estilo)?.fuego || [255, 150, 62]).map((v) => v.toString(16).padStart(2, '0')).join(''), shadows: true })),
      environment: { baked_lighting: vista.antorchas, ambient_light: 'ffffffff' },
      image: c.toDataURL('image/png').split(',')[1]
    };
    bajar('mazmorra.dd2vtt', new Blob([JSON.stringify(datos)], { type: 'application/json' }));
  } else { const b = await aBlob(c); if (!b) { $('estado').textContent = 'No pude exportar: la imagen es demasiado grande para este navegador.'; return; } bajar(`mazmorra-${que}.png`, b); }
  $('estado').textContent = `Exportado: ${c.width} × ${c.height} px, ${px} px por casilla.`;
}

// ───────── Interfaz ─────────
let catalogo = [], estilos = [], pisos = [];
function usar(id) {
  herramienta = id;
  for (const b of $('herramientas').children) b.setAttribute('aria-pressed', b.dataset.id === id);
  $('op-pincel').hidden = !DE_PINCEL.includes(id);
  $('tipoTerreno').hidden = id !== 'terreno'; $('tipoPiso').hidden = id !== 'piso';
  if (id === 'cueva' && isNaN($('radio').value)) $('radio').value = '1'; // rectángulo y zona son solo para pintar
  $('op-objetos').hidden = id !== 'objeto';
  if (id !== 'elegir') elegir(null);
  $('ayuda').textContent = HERRAMIENTAS.find((h) => h[0] === id)[2];
  pintar();
}
function sincronizar() {
  $('estilo').value = plan.estilo;
  mostrarTamano();
  elegir(null);
}
function mostrarTamano() {
  const s = $('tamano'), v = `${plan.cols}x${plan.filas}`; s.querySelector('[data-propio]')?.remove();
  if (![...s.options].some((o) => o.value === v)) { const o = new Option(`${plan.cols} × ${plan.filas}`, v); o.dataset.propio = ''; s.querySelector('[value="otro"]').before(o); }
  s.value = v; $('medidas').hidden = true;
}
/** Habilita «Aplicar» solo si las medidas entran en los límites. */
function revisarMedidas() {
  const a = +$('ancho').value, b = +$('alto').value, bien = (v) => Number.isInteger(v) && v >= LADO_MIN && v <= LADO_MAX;
  const mal = !bien(a) || !bien(b) ? `De ${LADO_MIN} a ${LADO_MAX} casillas por lado.` : a * b > CASILLAS_MAX ? `Son ${a * b} casillas; el máximo es ${CASILLAS_MAX}.` : '';
  $('medidas-nota').textContent = mal || `${a * b} casillas.`; $('aplicar').disabled = !!mal; return !mal;
}
function avisar(texto, deshacer = false) { $('aviso-texto').textContent = texto; $('aviso-deshacer').hidden = !deshacer; $('aviso').hidden = false; clearTimeout(avisar.reloj); avisar.reloj = setTimeout(() => { $('aviso').hidden = true; }, 12000); }
/** Cambia el tamaño sin perder lo dibujado. corre = [dx, dy] en casillas; si no viene, según el anclaje elegido. */
function cambiarTamano(cols, filas, corre) {
  if (cols === plan.cols && filas === plan.filas && !(corre?.[0] || corre?.[1])) { mostrarTamano(); return; }
  const [dx, dy] = corre || ($('ancla').value === 'centro' ? [cols - plan.cols >> 1, filas - plan.filas >> 1] : [0, 0]), viejo = plan, n = vacio(cols, filas); let perdidas = 0;
  recordar();
  viejo.grilla.forEach((v, q) => {
    const i = q % viejo.cols + dx, j = (q / viejo.cols | 0) + dy;
    if (i < 0 || j < 0 || i >= cols || j >= filas) { if (v) perdidas++; return; }
    const m = j * cols + i; n.grilla[m] = v; n.terreno[m] = viejo.terreno[q]; n.piso[m] = viejo.piso[q];
  });
  const mover = (l) => l.map((o) => ({ ...o, x: o.x + dx, y: o.y + dy })), cabe = (o) => o.x >= 0 && o.y >= 0 && o.x <= cols && o.y <= filas, linea = (o) => cabe(o) && (o.v ? o.y < filas : o.x < cols);
  plan = { ...viejo, ...n, estilo: viejo.estilo, semilla: viejo.semilla, tabiques: mover(viejo.tabiques).filter(linea), puertas: mover(viejo.puertas).filter(linea), objetos: mover(viejo.objetos).filter(cabe), notas: mover(viejo.notas).filter(cabe) };
  const cosas = viejo.objetos.length - plan.objetos.length + viejo.notas.length - plan.notas.length;
  sincronizar(); encuadrar(); cambiado();
  if (perdidas || cosas) avisar(`Al achicar quedaron afuera ${perdidas} ${perdidas === 1 ? 'casilla dibujada' : 'casillas dibujadas'} y ${cosas} ${cosas === 1 ? 'objeto o nota' : 'objetos o notas'}.`, true); else $('aviso').hidden = true;
}
function listarNotas() {
  const caja = $('notas');
  if (caja.contains(document.activeElement)) return;
  caja.replaceChildren(...plan.notas.map((n, i) => {
    const fila = document.createElement('div'); fila.className = 'nota';
    const num = document.createElement('b'); num.textContent = i + 1;
    const txt = document.createElement('input'); txt.value = n.texto; txt.placeholder = 'Qué hay acá'; txt.setAttribute('aria-label', `Nota ${i + 1}`);
    txt.onfocus = recordar;
    txt.oninput = () => { n.texto = txt.value; try { localStorage.setItem(CLAVE, JSON.stringify(plan)); } catch { /* igual queda en pantalla */ } };
    const x = document.createElement('button'); x.textContent = '×'; x.setAttribute('aria-label', `Borrar nota ${i + 1}`);
    x.onclick = () => { recordar(); plan.notas.splice(i, 1); x.blur(); cambiado(); };
    fila.append(num, txt, x); return fila;
  }));
}
/** Selectores que dependen del motor: temas, materiales y tamaños de pincel. Van antes de ui.js, que los viste. */
function armarControles() {
  const opcion = (v, n) => new Option(n, v), elegirDe = (id, nombre, opciones) => { const s = document.createElement('select'); s.id = id; s.setAttribute('aria-label', nombre); s.append(...opciones); return s; };
  if (!$('tema')) {
    const s = elegirDe('tema', 'Qué generar', TEMAS.map(([id, n]) => opcion(id, n))), ajuste = $('estilo').closest('.fila');
    if (ajuste) { const f = document.createElement('div'), l = document.createElement('label'); f.className = 'fila'; l.htmlFor = 'tema'; l.textContent = 'Generar'; f.append(l, s); ajuste.before(f); } else $('generar').after(s);
  }
  if (!$('tipoPiso')) { const s = elegirDe('tipoPiso', 'Material', []); s.dataset.fichas = 'colores'; s.hidden = true; $('tipoTerreno').after(s); }
  for (const [v, n] of [['3', '7 casillas'], ['rect', 'Recuadro'], ['zona', 'Zona']]) if (!$('radio').querySelector(`[value="${v}"]`)) $('radio').append(opcion(v, n));
}
/** Agrega a un select lo que falte, sin tocar lo que ya está. */
function completar(sel, lista) { for (const [v, n] of lista) if (![...sel.options].some((o) => o.value === String(v))) sel.append(new Option(n, v)); }

async function prepararCatalogo() {
  const r = await motor.pedir({ tipo: 'catalogo' });
  ({ catalogo, estilos, pisos } = r);
  completar($('estilo'), estilos.map((e) => [e.id, e.n])); $('estilo').append($('estilo').querySelector('[value="tinta"]'));
  const quitar = $('tipoTerreno').querySelector('[value="0"]');
  completar($('tipoTerreno'), r.terrenos.map((t) => [t.n, t.nombre])); if (quitar) $('tipoTerreno').append(quitar);
  $('tipoPiso').replaceChildren(...pisos.map((p) => new Option(p.nombre, p.n)), new Option('El del estilo', 0));
  for (const o of $('tipoPiso').options) o.dataset.color = COLOR_PISO[pisos.find((p) => p.n === +o.value)?.id] || '#8a8580';
  for (const o of $('tipoTerreno').options) o.dataset.color = COLOR_TERRENO[+o.value] || '#8a8580';
  $('tipoPiso').value = pisos.find((p) => p.id === 'madera').n;
  for (const o of catalogo) {
    const b = document.createElement('button'); b.title = o.n; b.dataset.id = o.id; b.dataset.cat = o.cat; b.setAttribute('aria-pressed', o.id === sello);
    const c = document.createElement('canvas'); c.width = c.height = 96;
    b.append(c, o.n);
    b.onclick = () => { sello = o.id; for (const x of $('objetos').children) x.setAttribute('aria-pressed', x === b); };
    $('objetos').append(b);
  }
}
/** Las miniaturas se dibujan en otro worker para no demorar el mapa. */
function miniaturas() {
  const taller = new Worker('motor.js'), fondo = { 'Vegetación': 'pasto', 'Campamento': 'pasto', 'Mina y forja': 'tierra', 'Muebles': 'madera', 'Barco': 'cubierta', 'Máquinas': 'metal' };
  let faltan = catalogo.length;
  taller.onerror = () => taller.terminate();
  taller.onmessage = ({ data }) => {
    const l = document.createElement('canvas'); l.width = l.height = data.W;
    l.getContext('2d').putImageData(new ImageData(data.img, data.W, data.H), 0, 0);
    $('objetos').querySelector(`[data-id="${data.id}"] canvas`)?.getContext('2d').drawImage(l, 12, 12, 104, 104, 0, 0, 96, 96);
    if (!--faltan) taller.terminate();
  };
  for (const o of catalogo) {
    const m = { ...vacio(4, 4), semilla: 7 }; m.grilla.fill(1); m.piso.fill(pisoN(fondo[o.cat] || 'losas'));
    if (o.cat === 'Puentes y pasos' || o.id === 'nenufares') m.terreno.fill(1);
    m.objetos.push({ id: o.id, x: 2, y: 2, giro: 0, esc: Math.min(1.9, 1.5 / Math.max(...o.r)) });
    taller.postMessage({ id: o.id, plan: m, op: { px: 32, antorchas: false, dm: true } });
  }
}

armarControles();
for (const [id, nombre] of HERRAMIENTAS) {
  const b = document.createElement('button'); b.textContent = nombre; b.dataset.id = id; b.onclick = () => usar(id);
  $('herramientas').append(b);
}
$('op-elegido').addEventListener('click', (e) => { if (e.target.dataset.a) accion(e.target.dataset.a); });
$('deshacer').onclick = () => viajar(pasado, futuro);
$('rehacer').onclick = () => viajar(futuro, pasado);
$('estilo').onchange = (e) => { recordar(); plan.estilo = e.target.value; cambiado(); };
for (const [id, clave] of [['luz', 'antorchas'], ['cuad', 'cuad'], ['dm', 'dm']]) $(id).onclick = (e) => {
  vista[clave] = !vista[clave]; e.target.setAttribute('aria-pressed', vista[clave]);
  if (clave === 'cuad') pintar(); else pedir();
};
$('generar').onclick = generar;
$('tamano').onchange = (e) => {
  if (e.target.value === 'otro') { $('medidas').hidden = false; $('ancho').value = plan.cols; $('alto').value = plan.filas; revisarMedidas(); $('ancho').focus(); $('ancho').select(); return; }
  cambiarTamano(...e.target.value.split('x').map(Number));
};
$('aplicar').onclick = () => cambiarTamano(Math.round(+$('ancho').value), Math.round(+$('alto').value));
for (const id of ['ancho', 'alto']) { $(id).oninput = revisarMedidas; $(id).onkeydown = (e) => { if (e.key === 'Enter' && revisarMedidas()) $('aplicar').click(); }; }
$('ajustar').onclick = () => {
  let x1 = 1e9, y1 = 1e9, x2 = -1, y2 = -1; plan.grilla.forEach((v, n) => { if (v) { const i = n % plan.cols, j = n / plan.cols | 0; x1 = Math.min(x1, i); y1 = Math.min(y1, j); x2 = Math.max(x2, i); y2 = Math.max(y2, j); } });
  if (x2 < 0) { avisar('El plano está vacío: no hay nada que ajustar.'); return; }
  const cols = Math.min(LADO_MAX, Math.max(LADO_MIN, x2 - x1 + 3)), filas = Math.min(LADO_MAX, Math.max(LADO_MIN, y2 - y1 + 3));
  cambiarTamano(cols, filas, [1 - x1, 1 - y1]);
};
$('aviso-deshacer').onclick = () => { $('aviso').hidden = true; viajar(pasado, futuro); };
$('aviso-cerrar').onclick = () => { $('aviso').hidden = true; };
$('nuevo').onclick = () => { recordar(); plan = { ...vacio(plan.cols, plan.filas), estilo: plan.estilo }; elegir(null); cambiado(); };
$('guardar').onclick = () => bajar('plano-mazmorra.json', new Blob([JSON.stringify(plan)], { type: 'application/json' }));
$('abrir').onclick = () => $('archivo').click();
$('archivo').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const p = leer(await f.text());
    recordar(); plan = p; sincronizar(); encuadrar(); cambiado();
  } catch (err) { $('estado').textContent = 'No pude abrir el archivo: ' + err.message; }
};
$('exportar').onchange = (e) => { const que = e.target.value; e.target.value = ''; if (que) exportar(que); };

try { const guardado = localStorage.getItem(CLAVE); if (guardado) plan = leer(guardado); } catch { /* plano guardado ilegible: se arranca de cero */ }
let sinTamano = true; // si al abrir el lienzo no tenía tamaño (pestaña en segundo plano), se encuadra al tenerlo
new ResizeObserver(() => { medir(); if (sinTamano && lienzo.clientWidth && catalogo.length) { sinTamano = false; encuadrar(); pintar(); } }).observe(lienzo);
prepararCatalogo().then(() => {
  usar('sala'); sincronizar(); medir(); encuadrar(); sinTamano = !lienzo.clientWidth;
  if (plan.grilla.some(Boolean)) cambiado(); else { generar(); pasado.length = 0; }
  miniaturas();
});
