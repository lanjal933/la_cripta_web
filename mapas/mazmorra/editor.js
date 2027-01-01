// Editor de mazmorras: guarda un plano (casillas, paredes, puertas, objetos) y se lo pasa al motor.
'use strict';

const $ = (id) => document.getElementById(id);
const lienzo = $('lienzo'), ctx = lienzo.getContext('2d');
const PX_VISTA = 40, CLAVE = 'cripta-editor-mapas';

const HERRAMIENTAS = [
  ['sala', 'Sala', 'Arrastrá para abrir una sala o un pasillo.'],
  ['cueva', 'Cueva', 'Pintá una cueva de bordes irregulares.'],
  ['piso', 'Piso', 'Pintá el material del piso: madera, pasto, mármol… Con Zona rellenás toda la sala.'],
  ['borrar', 'Borrar', 'Arrastrá un rectángulo para volver a roca.'],
  ['pared', 'Pared', 'Arrastrá sobre las líneas para levantar paredes. Con Alt las quitás.'],
  ['puerta', 'Puerta', 'Tocá una línea: puerta → secreta → reja → nada.'],
  ['terreno', 'Terreno', 'Pintá agua, lava, veneno, barro y más sobre el piso.'],
  ['objeto', 'Objetos', 'Elegí un objeto y tocá el mapa. R gira antes de ponerlo.'],
  ['elegir', 'Elegir', 'Tocá un objeto para moverlo, girarlo o borrarlo.'],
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
  if (p.v !== 1 || !(p.cols >= 5 && p.cols <= 60) || !(p.filas >= 5 && p.filas <= 60) || p.grilla.length !== n || p.terreno.length !== n) throw new Error('No es un plano de este editor.');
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
  pintar(); pedir(); listarNotas();
}
function viajar(de, a) {
  if (!de.length) return;
  a.push(JSON.stringify(plan));
  plan = JSON.parse(de.pop());
  elegido = null; sincronizar(); cambiado();
}

// ───────── Motor (en otro hilo, para que el editor no se trabe) ─────────
const motor = new Worker('motor.js');
const esperas = new Map();
let serie = 0;
motor.onmessage = ({ data }) => { esperas.get(data.id)?.(data); esperas.delete(data.id); };
motor.onerror = (e) => { $('estado').textContent = 'El motor falló: ' + e.message; };
const alMotor = (msj) => new Promise((ok) => { msj.id = ++serie; esperas.set(msj.id, ok); motor.postMessage(msj); });

let vista = { antorchas: true, dm: true, cuad: true };
let base = null, hecho = null, pendiente = false, ocupado = false;

/** Imagen completa del plano (con paredes finas y puertas encima si es pergamino). */
async function render(p, px, op) {
  const r = await alMotor({ plan: p, op: { px, ...op } });
  const c = document.createElement('canvas'); c.width = r.W; c.height = r.H;
  const g = c.getContext('2d');
  g.putImageData(new ImageData(r.img, r.W, r.H), 0, 0);
  if (p.estilo === 'tinta') simbolos(g, p, px, op.dm);
  return { lienzo: c, ms: r.ms };
}
async function pedir() {
  pendiente = true;
  if (ocupado) return;
  ocupado = true;
  while (pendiente) {
    pendiente = false;
    $('estado').textContent = 'Dibujando…';
    const p = JSON.parse(JSON.stringify(plan));
    const r = await render(p, PX_VISTA, { antorchas: vista.antorchas, dm: vista.dm });
    base = r.lienzo; hecho = p;
    $('estado').textContent = `${plan.cols} × ${plan.filas} · dibujado en ${(r.ms / 1000).toFixed(1)} s`;
    pintar();
  }
  ocupado = false;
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
const COLOR_TERRENO = [null, '#2b5d6c', '#c95213', '#050406', '#5f8a24', '#5a4029', '#a5cfe0', '#465230', '#7a1418', '#6a3fc0'];
const COLOR_PISO = { losas: '#8f8a84', roca: '#6f6a64', madera: '#7d5533', parquet: '#8a5832', pasto: '#55702f', tierra: '#6d5640', arena: '#c9a972', adoquin: '#7b7672', ladrillo: '#8f5a42', marmol: '#c9c2b8', damero: '#8a847c', alfombra: '#7c1f27', alfombraAzul: '#2b3c74', mosaico: '#8c7a5a', obsidiana: '#332a42', nieve: '#dbe5ef', hielo: '#9fcbe0', basalto: '#3f3638', micelio: '#4f6170', carne: '#6a2c42', metal: '#62666e', paja: '#b6954c', hojas: '#83552a' };
const cam = { x: 0, y: 0, z: 30 }; // z = píxeles de pantalla por casilla
function encuadrar() {
  const { width: w, height: h } = lienzo.getBoundingClientRect();
  cam.z = Math.max(6, Math.min(w / (plan.cols + 1), h / (plan.filas + 1)));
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
  if (base && hecho && hecho.cols === plan.cols && hecho.filas === plan.filas) {
    ctx.drawImage(base, 0, 0, plan.cols, plan.filas);
    // lo que cambió y todavía no se dibujó
    plan.grilla.forEach((v, n) => {
      if (v === hecho.grilla[n] && plan.terreno[n] === hecho.terreno[n] && plan.piso[n] === hecho.piso[n]) return;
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
function accion(a) {
  if (!elegido) return;
  recordar();
  if (a === 'girar') elegido.giro = ((elegido.giro || 0) + 45) % 360;
  if (a === 'mas') elegido.esc = Math.min(2.5, +((elegido.esc || 1) + .2).toFixed(1));
  if (a === 'menos') elegido.esc = Math.max(.4, +((elegido.esc || 1) - .2).toFixed(1));
  if (a === 'oculto') elegido.oculto = !elegido.oculto;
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
  const g = gesto; gesto = null;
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
  const r = lienzo.getBoundingClientRect(), z = Math.max(6, Math.min(140, cam.z * f)), k = z / cam.z;
  cam.x = cx - r.left - (cx - r.left - cam.x) * k; cam.y = cy - r.top - (cy - r.top - cam.y) * k; cam.z = z;
  pintar();
}
lienzo.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });

let espacio = false;
addEventListener('keyup', (e) => { if (e.code === 'Space') espacio = false; });
addEventListener('keydown', (e) => {
  if (e.target.matches('input, select')) return;
  const t = e.key.toLowerCase();
  if (e.code === 'Space') { espacio = true; e.preventDefault(); }
  else if ((e.ctrlKey || e.metaKey) && t === 'z') { e.preventDefault(); e.shiftKey ? viajar(futuro, pasado) : viajar(pasado, futuro); }
  else if ((e.ctrlKey || e.metaKey) && t === 'y') { e.preventDefault(); viajar(futuro, pasado); }
  else if (t === 'r') { if (herramienta === 'objeto') { giroSello = (giroSello + 45) % 360; pintar(); } else accion('girar'); }
  else if (t === '+') accion('mas');
  else if (t === '-') accion('menos');
  else if (t === 'delete' || t === 'backspace') accion('borrar');
  else if (t === 'escape') elegir(null);
});

// ───────── Generador ─────────
const azar = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const suerte = (p) => Math.random() < p;
const mezclar = (l) => l.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
const objeto = (id, x, y, giro = 0, esc = 1) => plan.objetos.push({ id, x, y, giro, esc, oculto: !!catalogo.find((c) => c.id === id)?.oculto });
const pisoN = (id) => pisos.find((p) => p.id === id)?.n || 0;
function embaldosar([x, y, w, h], id) { const n = pisoN(id); for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (dentroMapa(i, j)) plan.piso[j * plan.cols + i] = n; }
function inundar([x, y, w, h], tipo) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (dentroMapa(i, j) && plan.grilla[j * plan.cols + i]) plan.terreno[j * plan.cols + i] = tipo; }
const esPiso = (i, j) => dentroMapa(i, j) && plan.grilla[j * plan.cols + i] > 0;

/** Cómo se amuebla cada sala: s = { x, y, w, h }, p(objeto, x, y, giro, escala) redondea a media casilla. */
const RECETAS = {
  cripta: ['Cripta', (s, p) => { for (let x = s.x + 1.5; x <= s.x + s.w - 1.5; x += 2) p(suerte(.75) ? 'sarcofago' : 'ataud', x, s.y + s.h / 2); p('huesos', s.x + .8, s.y + s.h - .8); p('velas', s.x + s.w - .5, s.y + .5); }],
  tesoro: ['Tesoro', (s, p) => { p('cofreA', s.x + s.w / 2, s.y + 1); p('tesoro', s.x + s.w / 2 + 1, s.y + 1); p('tesoro', s.x + s.w / 2 - 1, s.y + 1.5); p('jarron', s.x + .5, s.y + .5); p('estatua', s.x + s.w - 1, s.y + s.h - 1); p('placa', s.x + s.w / 2, s.y + 2.5); }],
  deposito: ['Depósito', (s, p) => { p('barril', s.x + .5, s.y + .5); p('barril', s.x + 1.5, s.y + .5); p('cajones', s.x + s.w - 1, s.y + 1); p('cajon', s.x + .5, s.y + 1.5, 20); p('bolsas', s.x + 1, s.y + s.h - .5); p('barrilA', s.x + s.w - 1, s.y + s.h - .5); }],
  comedor: ['Comedor', (s, p) => { const x = s.x + s.w / 2, y = s.y + s.h / 2; p('mesa', x, y); for (const a of [-.5, .5]) { p('silla', x + a, y - 1); p('silla', x + a, y + 1, 180); } p('candelabro', s.x + .5, s.y + s.h - .5); }],
  santuario: ['Santuario', (s, p) => { embaldosar([s.x + (s.w >> 1) - 1, s.y + 1, s.w & 1 ? 3 : 2, s.h - 1], 'alfombra'); p('altar', s.x + s.w / 2, s.y + 1); p('candelabro', s.x + .5, s.y + .5); p('candelabro', s.x + s.w - .5, s.y + .5); }],
  derrumbe: ['Derrumbe', (s, p) => { p('escombros', s.x + s.w - 1, s.y + 1); p('roca', s.x + s.w - 1, s.y + 1); p('columnaRota', s.x + s.w / 2, s.y + s.h / 2, 45); p('huesos', s.x + 1, s.y + s.h - 1, 90); p('telarana', s.x + .5, s.y + .5); }],
  biblioteca: ['Biblioteca', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'madera'); for (let x = s.x + 1; x <= s.x + s.w - 1; x += 2) p('estante', x, s.y + .25); p('escritorio', s.x + s.w / 2, s.y + s.h - 1.5); p('silla', s.x + s.w / 2, s.y + s.h - .5, 180); p('atril', s.x + .5, s.y + s.h - 1); }],
  trono: ['Salón del trono', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'damero'); embaldosar([s.x + (s.w >> 1) - 1, s.y, s.w & 1 ? 3 : 2, s.h], 'alfombra'); p('trono', s.x + s.w / 2, s.y + 1); p('brasero', s.x + .5, s.y + 1); p('brasero', s.x + s.w - .5, s.y + 1); }],
  prision: ['Prisión', (s, p) => { for (let x = s.x + 1; x <= s.x + s.w - 1; x += 1.5) p('reja', x, s.y + 1); p('cadenas', s.x + s.w - 1, s.y + s.h - .5, 180); p('potro', s.x + 1, s.y + s.h - 1.5, 90); p('sangre', s.x + s.w / 2, s.y + s.h / 2); }],
  armeria: ['Armería', (s, p) => { p('armero', s.x + 1, s.y + .5); p('maniqui', s.x + s.w - .5, s.y + .5); p('maniqui', s.x + s.w - 1.5, s.y + .5); p('yunque', s.x + s.w / 2, s.y + s.h / 2); p('cajon', s.x + .5, s.y + s.h - .5); }],
  forja: ['Fragua', (s, p) => { p('forja', s.x + s.w / 2, s.y + 1); p('yunque', s.x + s.w / 2, s.y + 2.5); p('carbon', s.x + .5, s.y + .5); p('armero', s.x + 1, s.y + s.h - .5); p('barril', s.x + s.w - .5, s.y + s.h - .5); }],
  laboratorio: ['Laboratorio', (s, p) => { p('alquimia', s.x + 1.5, s.y + .5); p('caldero', s.x + s.w / 2, s.y + s.h / 2); p('estante', s.x + s.w - 1, s.y + .25); p('baba', s.x + s.w - 1, s.y + s.h - 1); }],
  ritual: ['Ritual', (s, p) => { const x = s.x + s.w / 2, y = s.y + s.h / 2; p('circulo', x, y); for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) p('velas', x + a, y + b, 0, .8); p('gargola', s.x + 1, s.y + .5); }],
  fuente: ['Fuente', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'marmol'); p('fuente', s.x + s.w / 2, s.y + s.h / 2); p('banco', s.x + 1, s.y + .5); p('banco', s.x + s.w - 1, s.y + .5); }],
  estanque: ['Estanque', (s, p) => { inundar([s.x + 1, s.y + 1, s.w - 2, s.h - 2], 1); p('nenufares', s.x + s.w / 2, s.y + s.h / 2); p('estatua', s.x + .5, s.y + .5); }],
  foso: ['Foso', (s, p) => { const y = s.y + (s.h >> 1) - 1; inundar([s.x, y, s.w, 2], plan.estilo === 'volcan' ? 2 : 3); p('puente', s.x + s.w / 2, y + 1); }],
  lava: ['Pozo de lava', (s, p) => { inundar([s.x + 1, s.y + 1, s.w - 2, s.h - 3], 2); p('obelisco', s.x + .5, s.y + .5); p('cadenas', s.x + s.w - 1, s.y + s.h - .5); }],
  dormitorio: ['Dormitorio', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'madera'); for (let x = s.x + 1; x <= s.x + s.w - 1; x += 2) p('cama', x, s.y + 1); p('cofre', s.x + .5, s.y + s.h - .5); p('alfombraA', s.x + s.w / 2, s.y + s.h - 1, 90, .5); }],
  nido: ['Nido', (s, p) => { p('nido', s.x + s.w / 2, s.y + s.h / 2); p('telarana', s.x + 1, s.y + 1); p('telarana', s.x + s.w - 1, s.y + s.h - 1); p('huesos', s.x + s.w - 1, s.y + 1); p('huesos', s.x + 1, s.y + s.h - 1, 60); }],
  profano: ['Altar profano', (s, p) => { p('altarSangre', s.x + s.w / 2, s.y + 1); p('sangre', s.x + s.w / 2, s.y + 2.5); p('ojo', s.x + 1, s.y + s.h - 1); p('tentaculos', s.x + s.w - 1, s.y + s.h - 1, 0, .8); }],
  portal: ['Portal', (s, p) => { p('portal', s.x + s.w / 2, s.y + s.h / 2); p('obelisco', s.x + .5, s.y + .5); p('obelisco', s.x + s.w - .5, s.y + .5); }],
  jardin: ['Jardín', (s, p) => { embaldosar([s.x + 1, s.y + 1, s.w - 2, s.h - 2], 'pasto'); p('arbol', s.x + s.w / 2, s.y + s.h / 2, 0, .8); p('flores', s.x + 1.5, s.y + 1.5); p('arbustoF', s.x + s.w - 1.5, s.y + s.h - 1.5); p('enredadera', s.x + 1, s.y + s.h - .5); }],
  veta: ['Veta', (s, p) => { p('veta', s.x + .5, s.y + .5); p('veta', s.x + s.w - .5, s.y + 1, 60); p('pico', s.x + 1.5, s.y + 1.5); p('carbon', s.x + s.w - 1, s.y + s.h - 1); p('farol', s.x + s.w / 2, s.y + .5); }],
  campamento: ['Campamento', (s, p) => { p('fogata', s.x + s.w / 2, s.y + s.h / 2); p('bolsa', s.x + 1, s.y + 1.5); p('bolsa', s.x + s.w - 1, s.y + 1.5, 15); p('troncos', s.x + 1, s.y + s.h - .5); }]
};
/** estilo: con qué se dibuja · arma: función que reparte las salas · ancho de pasillo, canal y rieles solo para arma 'salas' */
Object.assign(RECETAS, {
  observatorio: ['Observatorio', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'mosaico'); p('telescopio', s.x + s.w / 2, s.y + 1.5); p('globo', s.x + .7, s.y + s.h - .7); p('lamparaA', s.x + s.w - .6, s.y + .6); p('escritorio', s.x + s.w - 1.5, s.y + s.h - 1); }],
  aposentos: ['Aposentos', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'parquet'); p('camaReal', s.x + s.w / 2, s.y + 1.3); p('piano', s.x + .9, s.y + s.h - 1.1, 90); p('candelabro', s.x + s.w - .5, s.y + .5); p('monedas', s.x + s.w - 1, s.y + s.h - .8); }],
  verdugo: ['Patíbulo', (s, p) => { p('guillotina', s.x + s.w / 2, s.y + 1.3); p('jaula', s.x + .7, s.y + .7); p('jaula', s.x + s.w - .7, s.y + .7); p('sangre', s.x + s.w / 2, s.y + s.h - 1.2); p('cadenas', s.x + .6, s.y + s.h - .6); }],
  osario: ['Osario', (s, p) => { for (let x = s.x + 1.2; x <= s.x + s.w - 1.2; x += 2.2) { p('osario', x, s.y + .6); p('velas', x, s.y + s.h - .6); } p('pentagrama', s.x + s.w / 2, s.y + s.h / 2, 0, .8); }],
  maquinas: ['Sala de máquinas', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'metal'); p('engranaje', s.x + 1, s.y + 1); p('engranaje', s.x + 2.3, s.y + 1.4, 20, .7); p('engranaje', s.x + s.w - 1, s.y + s.h - 1, 0, 1.2); p('palanca', s.x + s.w - .6, s.y + .6); p('cajon', s.x + .6, s.y + s.h - .6); }],
  coloso: ['Sala del coloso', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'obsidiana'); p('estatuaG', s.x + s.w / 2, s.y + 1.4); p('pebetero', s.x + .6, s.y + s.h - .6); p('pebetero', s.x + s.w - .6, s.y + s.h - .6); }]
});
const TEMAS = [
  ['vampiro', 'Castillo vampírico', { estilo: 'sombras', arma: 'salas', salas: ['aposentos', 'comedor', 'biblioteca', 'cripta', 'verdugo', 'osario', 'santuario', 'profano'] }],
  ['palacio', 'Palacio dorado', { estilo: 'oro', arma: 'salas', salas: ['trono', 'aposentos', 'tesoro', 'jardin', 'fuente', 'observatorio', 'comedor', 'coloso'] }],
  ['sumergido', 'Templo sumergido', { estilo: 'coral', arma: 'salas', salas: ['estanque', 'santuario', 'coloso', 'estanque', 'tesoro', 'portal', 'derrumbe'] }],
  ['relojero', 'Torre del artífice', { estilo: 'taberna', arma: 'salas', salas: ['maquinas', 'maquinas', 'observatorio', 'laboratorio', 'biblioteca', 'deposito', 'forja'] }],
  ['libre', 'Mazmorra (estilo elegido)', { arma: 'salas', salas: ['cripta', 'tesoro', 'deposito', 'comedor', 'santuario', 'derrumbe', 'biblioteca', 'armeria', 'prision'] }],
  ['cripta', 'Cripta', { estilo: 'cripta', arma: 'salas', salas: ['cripta', 'cripta', 'ritual', 'santuario', 'derrumbe', 'nido', 'foso', 'tesoro', 'biblioteca'] }],
  ['caverna', 'Caverna', { estilo: 'cripta', arma: 'caverna', charco: 1, cosas: ['estalagmita', 'estalagmita', 'roca', 'rocas', 'cristales', 'hongos', 'huesos', 'charco', 'escombros'], luces: ['cristales', 'fogata'] }],
  ['mina', 'Mina', { estilo: 'mina', arma: 'salas', ancho: 3, rieles: true, salas: ['veta', 'veta', 'deposito', 'campamento', 'forja', 'derrumbe'] }],
  ['templo', 'Templo', { estilo: 'templo', arma: 'templo' }],
  ['taberna', 'Taberna', { estilo: 'taberna', arma: 'taberna' }],
  ['bosque', 'Ruinas en el bosque', { estilo: 'bosque', arma: 'bosque' }],
  ['selva', 'Templo en la selva', { estilo: 'selva', arma: 'salas', salas: ['jardin', 'estanque', 'derrumbe', 'santuario', 'tesoro', 'nido', 'jardin', 'foso'] }],
  ['volcan', 'Forja volcánica', { estilo: 'volcan', arma: 'salas', salas: ['forja', 'lava', 'foso', 'armeria', 'prision', 'tesoro', 'lava', 'trono'] }],
  ['cloaca', 'Alcantarilla', { estilo: 'cloaca', arma: 'salas', ancho: 3, canal: 1, salas: ['laboratorio', 'deposito', 'nido', 'estanque', 'prision'] }],
  ['hongos', 'Gruta de hongos', { estilo: 'hongos', arma: 'caverna', charco: 9, cosas: ['hongoG', 'hongoG', 'hongos', 'hongosL', 'hongosL', 'helecho', 'estalagmita', 'nido', 'raices'], luces: ['hongosL', 'cristalesR'] }],
  ['hielo', 'Caverna de hielo', { estilo: 'hielo', arma: 'caverna', charco: 6, cosas: ['roca', 'estalagmita', 'cristales', 'huesos', 'costillar', 'rocas'], luces: ['cristales', 'fogata'] }],
  ['abismo', 'Santuario abismal', { estilo: 'abismo', arma: 'salas', salas: ['profano', 'ritual', 'portal', 'nido', 'foso', 'prision', 'trono'] }],
  ['desierto', 'Tumba del desierto', { estilo: 'desierto', arma: 'salas', salas: ['cripta', 'tesoro', 'trono', 'derrumbe', 'foso', 'fuente', 'cripta'] }]
];
const redondo = (id, x, y, giro = 0, esc = 1) => objeto(id, Math.round(x * 2) / 2, Math.round(y * 2) / 2, giro, esc);
const nota = (x, y, texto) => plan.notas.push({ x, y, texto });

const ARMADORES = {
  salas(t) {
    const ancho = t.ancho || 1, aire = ancho > 1 ? 3 : 1, salas = [], meta = Math.max(3, Math.round(plan.cols * plan.filas / (ancho > 1 ? 125 : 90)));
    for (let i = 0; i < 600 && salas.length < meta; i++) {
      const w = azar(ancho > 1 ? 5 : 4, 8), h = azar(ancho > 1 ? 5 : 4, 6), x = azar(1, plan.cols - w - 1), y = azar(1, plan.filas - h - 1);
      if (salas.every((s) => x > s.x + s.w + aire || s.x > x + w + aire || y > s.y + s.h + aire || s.y > y + h + aire)) salas.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
    }
    for (const s of salas) rellenar([s.x, s.y, s.w, s.h], 1);
    const deSala = (i, j) => salas.some((s) => i >= s.x && i < s.x + s.w && j >= s.y && j < s.y + s.h);
    const unidas = [salas[0]], canal = new Set(), via = new Map();
    for (const s of salas.slice(1)) { // pasillo hasta la sala ya unida más cercana
      const o = unidas.reduce((a, b) => Math.hypot(b.cx - s.cx, b.cy - s.cy) < Math.hypot(a.cx - s.cx, a.cy - s.cy) ? b : a);
      let i = s.cx, j = s.cy; const camino = [[i, j]];
      for (const eje of suerte(.5) ? [0, 1] : [1, 0]) {
        if (eje === 0) while (i !== o.cx) { i += Math.sign(o.cx - i); camino.push([i, j]); }
        else while (j !== o.cy) { j += Math.sign(o.cy - j); camino.push([i, j]); }
      }
      const m = ancho >> 1;
      for (const [a, b] of camino) for (let q = -m; q <= m; q++) for (let r = -m; r <= m; r++) { const x = a + r, y = b + q; if (x > 0 && y > 0 && x < plan.cols - 1 && y < plan.filas - 1) plan.grilla[y * plan.cols + x] = 1; }
      if (ancho === 1) for (let n = 1; n < camino.length; n++) { // puertas donde el pasillo entra a una sala
        const [a, b] = camino[n - 1], [c, d] = camino[n];
        if (deSala(a, b) === deSala(c, d)) continue;
        const puerta = a !== c ? { x: Math.max(a, c), y: b, v: true } : { x: a, y: Math.max(b, d), v: false };
        const [px, py] = deSala(a, b) ? [c, d] : [a, b];
        const angosto = puerta.v ? !esPiso(px, py - 1) && !esPiso(px, py + 1) : !esPiso(px - 1, py) && !esPiso(px + 1, py);
        if (angosto && !plan.puertas.some((q) => misma(q, puerta))) plan.puertas.push({ ...puerta, tipo: suerte(.1) ? 'secreta' : suerte(.08) ? 'reja' : 'normal' });
      }
      if (t.canal) for (const [a, b] of camino) if (!deSala(a, b)) canal.add(b * plan.cols + a);
      if (t.rieles) camino.forEach(([a, b], n) => { // riel recto o en curva según de dónde viene y adónde va
        const clave = b * plan.cols + a; if (via.has(clave)) return;
        const ant = camino[n - 1] || [2 * a - camino[n + 1][0], 2 * b - camino[n + 1][1]], sig = camino[n + 1] || [2 * a - ant[0], 2 * b - ant[1]];
        if (ant[0] === sig[0]) via.set(clave, ['rieles', 0]);
        else if (ant[1] === sig[1]) via.set(clave, ['rieles', 90]);
        else { const der = ant[0] > a || sig[0] > a, abajo = ant[1] > b || sig[1] > b; via.set(clave, ['rielesC', der ? abajo ? 0 : 270 : abajo ? 90 : 180]); }
      });
      unidas.push(s);
    }
    for (const n of canal) plan.terreno[n] = t.canal;
    for (const [n, [id, giro]] of via) objeto(id, n % plan.cols + .5, (n / plan.cols | 0) + .5, giro);
    const temas = mezclar(t.salas);
    salas.forEach((s, n) => {
      const [nombre, amoblar] = n === 0 ? ['Entrada', (a, p) => p('escalera', a.x + a.w - 1, a.y + 1)] : RECETAS[temas[(n - 1) % temas.length]];
      amoblar(s, redondo);
      // antorchas pegadas a la pared de arriba y de abajo
      const luz = t.rieles ? 'farol' : 'antorcha';
      objeto(luz, s.x + 1, s.y + .15); objeto(luz, s.x + s.w - 1, s.y + s.h - .15);
      if (s.w >= 7 && s.h >= 6 && n && ancho === 1) for (const [x, y] of [[1.5, 1.5], [s.w - 1.5, 1.5], [1.5, s.h - 1.5], [s.w - 1.5, s.h - 1.5]]) if (!plan.objetos.some((o) => Math.hypot(o.x - s.x - x, o.y - s.y - y) < 1.2)) redondo('columna', s.x + x, s.y + y);
      nota(s.x + s.w / 2, s.y + s.h / 2, nombre);
    });
    const pasillos = plan.grilla.map((v, n) => [v, n % plan.cols, n / plan.cols | 0]).filter(([v, i, j]) => v && !deSala(i, j));
    if (ancho === 1) for (const [, i, j] of mezclar(pasillos).slice(0, 1 + plan.cols / 30)) objeto('trampa', i + .5, j + .5);
    else {
      const rectos = pasillos.filter(([, i, j]) => (esPiso(i - 1, j) && esPiso(i + 1, j) && !esPiso(i - 2, j) && !esPiso(i + 2, j)) || (esPiso(i, j - 1) && esPiso(i, j + 1) && !esPiso(i, j - 2) && !esPiso(i, j + 2)));
      let ultimos = [];
      for (const [, i, j] of mezclar(rectos)) {
        if (ultimos.length > 8 || ultimos.some(([a, b]) => Math.hypot(a - i, b - j) < 4)) continue;
        ultimos.push([i, j]);
        const vertical = esPiso(i, j - 1) && esPiso(i, j + 1) && !esPiso(i - 2, j);
        if (t.rieles) { objeto('puntal', i + .5, j + .5, vertical ? 0 : 90); if (suerte(.4) && via.get(j * plan.cols + i)?.[0] === 'rieles') objeto('vagoneta', i + .5 + (vertical ? 0 : 1), j + .5 + (vertical ? 1 : 0), vertical ? 0 : 90); }
        else if (suerte(.5)) objeto('tablones', i + .5, j + .5, vertical ? 90 : 0);
        else objeto('antorcha', i + .5 + (vertical ? -1.35 : 0), j + .5 + (vertical ? 0 : -1.35));
      }
    }
  },

  caverna(t) {
    const { cols, filas } = plan; let g = plan.grilla.map((_, n) => { const i = n % cols, j = n / cols | 0; return i < 2 || j < 2 || i > cols - 3 || j > filas - 3 || suerte(.43) ? 0 : 1; });
    for (let v = 0; v < 5; v++) g = g.map((_, n) => { const i = n % cols, j = n / cols | 0; let s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += i + a >= 0 && i + a < cols && j + b >= 0 && j + b < filas ? g[(j + b) * cols + i + a] : 0; return i < 1 || j < 1 || i > cols - 2 || j > filas - 2 ? 0 : s >= 5 ? 1 : 0; });
    // queda la cueva más grande; las demás se unen con un túnel
    const grupo = new Int32Array(g.length).fill(-1), grupos = [];
    g.forEach((v, n) => { if (!v || grupo[n] >= 0) return; const l = [n]; grupo[n] = grupos.length; for (const q of l) for (const d of [1, -1, cols, -cols]) if (g[q + d] && grupo[q + d] < 0) { grupo[q + d] = grupos.length; l.push(q + d); } grupos.push(l); });
    grupos.sort((a, b) => b.length - a.length);
    if (!grupos.length) grupos.push([(filas >> 1) * cols + (cols >> 1)]);
    const abierta = [...grupos[0]];
    for (const l of grupos.slice(1)) {
      if (l.length < 9) continue;
      const a = l[azar(0, l.length - 1)], b = abierta.reduce((m, q) => { const d = Math.hypot(q % cols - a % cols, (q / cols | 0) - (a / cols | 0)); return d < m[0] ? [d, q] : m; }, [1e9, 0])[1];
      let i = a % cols, j = a / cols | 0; const bi = b % cols, bj = b / cols | 0;
      while (i !== bi || j !== bj) { if (i !== bi && (j === bj || suerte(.5))) i += Math.sign(bi - i); else j += Math.sign(bj - j); abierta.push(j * cols + i); if (i + 1 < cols - 1) abierta.push(j * cols + i + 1); }
      abierta.push(...l);
    }
    for (const n of abierta) plan.grilla[n] = 2;
    const lejos = (i, j) => { let r = 0; while (r < 4) { for (let b = -r - 1; b <= r + 1; b++) for (let a = -r - 1; a <= r + 1; a++) if (!esPiso(i + a, j + b)) return r; r++; } return r; };
    const libres = mezclar([...new Set(abierta)].map((n) => [n % cols, n / cols | 0, 0])).map(([i, j]) => [i, j, lejos(i, j)]);
    for (const [ci, cj] of [...libres].sort((a, b) => b[2] - a[2]).slice(0, 1)) for (const [i, j] of libres) if (Math.hypot((i - ci) / 1.5, j - cj) < 2.2 + Math.sin(i * 2.1 + j) * .7) plan.terreno[j * cols + i] = t.charco;
    const usados = [], cabe = (i, j, d) => !plan.terreno[j * cols + i] && usados.every(([a, b]) => Math.hypot(a - i, b - j) > d);
    const lugar = (id, minimo, d, esc = 1) => { const q = libres.find(([i, j, l]) => l >= minimo && cabe(i, j, d)); if (!q) return null; usados.push(q); objeto(id, q[0] + .5, q[1] + .5, azar(0, 7) * 45, esc); return q; };
    const entrada = lugar('escalera', 1, 3); if (entrada) { plan.objetos.at(-1).giro = 0; nota(entrada[0] + 1.5, entrada[1] + .5, 'Entrada'); }
    for (let n = 0; n < cols * filas / 75; n++) { const q = lugar(t.luces[n % t.luces.length === 1 && n > 2 ? 0 : n % t.luces.length], 1, 4); if (q && n === 1) nota(q[0] + 1.5, q[1] + .5, 'Campamento abandonado'); }
    const cofre = lugar('cofre', 0, 4); if (cofre) nota(cofre[0] + 1.5, cofre[1] + .5, 'Botín escondido');
    for (let n = 0; n < cols * filas / 20; n++) { const id = t.cosas[azar(0, t.cosas.length - 1)], r = Math.max(...catalogo.find((c) => c.id === id).r); lugar(id, r > .9 ? 1 : 0, r > .9 ? 2.5 : 1.5, id === 'costillar' ? 1 : azar(7, 11) / 10); }
  },

  templo() {
    const cx = plan.cols >> 1, nw = plan.cols >= 28 ? 10 : 8, x0 = cx - nw / 2, y0 = plan.filas >= 20 ? 5 : 3, y1 = plan.filas - 4, h = y1 - y0;
    rellenar([x0, y0, nw, h], 1); rellenar([x0 + 1, y0 - 2, nw - 2, 2], 1); rellenar([cx - 2, y1 + 1, 4, 2], 1); rellenar([cx - 1, y1, 2, 1], 1);
    embaldosar([x0, y0 - 2, nw, h + 2], 'marmol'); embaldosar([cx - 1, y0 + 1, 2, h + 2], 'alfombra');
    for (const x of [cx - 1, cx]) plan.puertas.push({ x, y: y1, v: false, tipo: 'normal' });
    redondo('altar', cx, y0 - 1); redondo('candelabro', cx - 2, y0 - 1); redondo('candelabro', cx + 2, y0 - 1);
    nota(cx, y0 + .5, 'Altar mayor'); nota(cx, y1 + 2, 'Atrio'); redondo('escalera', cx - 1.5, y1 + 2, 0, .8);
    for (let y = y0 + 1.5, n = 0; y < y1 - .5; y += 3, n++) for (const l of [-1, 1]) { redondo(n % 2 ? 'estatua' : 'columna', cx + l * (nw / 2 - 1), y); objeto('antorcha', cx + l * (nw / 2 - .15), y + 1.5); }
    for (let y = y0 + 3; y < y1 - 1; y += 1.5) for (const l of [-1, 1]) objeto('banco', cx + l * 2.25, y, 0, .9);
    const cw = Math.min(7, x0 - 3), capillas = mezclar(['cripta', 'biblioteca', 'fuente', 'dormitorio', 'tesoro', 'ritual', 'estanque', 'comedor', 'armeria', 'deposito']);
    if (cw >= 4) for (let y = y0, n = 0; y + 4 <= y1 + 1; y += 5) for (const l of [-1, 1]) {
      const s = { x: l < 0 ? x0 - 1 - cw : x0 + nw + 1, y, w: cw, h: 4 }, paso = l < 0 ? x0 - 1 : x0 + nw, [nombre, amoblar] = RECETAS[capillas[n++ % capillas.length]];
      rellenar([s.x, s.y, s.w, s.h], 1); rellenar([paso, y + 1, 1, 1], 1);
      plan.puertas.push({ x: l < 0 ? x0 : x0 + nw, y: y + 1, v: true, tipo: suerte(.12) ? 'secreta' : 'normal' });
      plan.objetos = plan.objetos.filter((o) => !(o.id === 'antorcha' && Math.abs(o.x - (l < 0 ? x0 : x0 + nw)) < .5 && Math.abs(o.y - y - 1.5) < .8));
      amoblar(s, redondo); objeto('antorcha', s.x + 1, s.y + .15); objeto('antorcha', s.x + s.w - 1, s.y + 3.85); nota(s.x + s.w / 2, s.y + 2, nombre);
    }
  },

  taberna() {
    const w = Math.min(26, plan.cols - 4), h = Math.min(18, plan.filas - 4), x = plan.cols - w >> 1, y = plan.filas - h >> 1, sx = x + Math.round(w * .6), dw = x + w - sx;
    rellenar([x, y, w, h], 1);
    const lineaV = (X, a, b) => { for (let j = a; j < b; j++) plan.tabiques.push({ x: X, y: j, v: true }); }, lineaH = (Y, a, b) => { for (let i = a; i < b; i++) plan.tabiques.push({ x: i, y: Y, v: false }); };
    const puerta = (X, Y, v, tipo = 'normal') => { const a = { x: X, y: Y, v }; plan.tabiques = plan.tabiques.filter((q) => !misma(q, a)); plan.puertas.push({ ...a, tipo }); };
    lineaV(sx, y, y + h);
    const tramos = h >= 14 ? 4 : 3, alto = Math.floor(h / tramos), cuartos = [['Cocina', 'cocina'], ['Despensa', 'despensa'], ['Habitación', 'cuarto'], ['Habitación', 'cuarto']];
    for (let n = 0; n < tramos; n++) {
      const a = y + n * alto, b = n === tramos - 1 ? y + h : a + alto, alt = b - a, der = x + w; if (n) lineaH(a, sx, der);
      const [nombre, tipo] = cuartos[n]; puerta(sx, a + (alt >> 1), true); nota(sx + dw / 2, a + alt / 2 + .5, nombre);
      if (tipo === 'cocina') { embaldosar([sx, a, dw, alt], 'ladrillo'); redondo('cocina', sx + 2, a + .5); redondo('mesa', sx + dw / 2 + 1, a + alt - 1); redondo('barril', der - .5, a + .5); redondo('bolsas', der - 1, a + 1.5); }
      if (tipo === 'despensa') { embaldosar([sx, a, dw, alt], 'adoquin'); redondo('cajones', der - 1, a + 1); for (let i = 0; i < 3; i++) redondo('barrilA', sx + 1.5 + i * 1.5, a + .5, 90); redondo('jarron', der - .5, a + alt - .5); objeto('farol', sx + 1, a + alt - .5); plan.objetos.push({ id: 'cofre', x: der - 2, y: a + alt - .5, giro: 180, esc: 1, oculto: true }); }
      if (tipo === 'cuarto') { redondo(n === 2 ? 'camaDoble' : 'cama', der - 1, a + 1.2); redondo('alfombraA', sx + dw / 2, a + alt / 2, 90, .6); redondo('armario', sx + 1.5, a + .35); redondo('cofre', der - .5, a + alt - .5, 180); objeto('velas', sx + .5, a + alt - .5); }
    }
    const ex = x + Math.round(w * .3); puerta(ex, y + h, false); puerta(ex + 1, y + h, false); nota(ex + 1, y + h - 1, 'Entrada');
    redondo('barra', x + w * .3, y + 2.5); redondo('estante', x + w * .3 - 1, y + .25); redondo('estante', x + w * .3 + 1, y + .25); redondo('barrilA', x + 1, y + .5, 90); redondo('barrilA', x + 2, y + .5, 90); nota(x + w * .3, y + 1.3, 'Barra');
    for (let i = -1; i <= 1; i++) redondo('banqueta', x + w * .3 + i, y + 3.5);
    objeto('chimenea', x + .45, y + h / 2, 270); redondo('piel', x + 2, y + h / 2, 90);
    const hx = sx - x; let n = 0;
    for (let b = y + 5.5; b <= y + h - 2.5; b += 3) for (let a = x + 4; a <= x + hx - 1.5; a += 3.5) {
      if (Math.abs(b - y - h / 2) < 1 && a < x + 4) continue;
      if (n++ % 4 === 2 && a + 1.5 < x + hx - 1) { redondo('mesa', a, b); for (const q of [-.5, .5]) { redondo('silla', a + q, b - 1); redondo('silla', a + q, b + 1, 180); } }
      else { redondo('mesaRedonda', a, b); for (const g of mezclar([0, 90, 180, 270]).slice(0, 3)) redondo('banqueta', a + Math.cos(g / 57.3), b + Math.sin(g / 57.3)); }
    }
    for (const [a, b] of [[x + .15, y + 4], [x + .15, y + h - 2], [sx - .25, y + 4.5], [sx - .25, y + h - 2.5]]) objeto('antorcha', a, b);
    objeto('candelabro', x + hx / 2, y + h / 2 + .5);
  },

  bosque() {
    const { cols, filas } = plan, cx = cols / 2, cy = filas / 2, f = [Math.random() * 6, Math.random() * 6, Math.random() * 6];
    const sendero = (i) => cy + Math.sin(i * .22 + f[0]) * filas * .14, arroyo = (j) => cols * .68 + Math.sin(j * .35 + f[1]) * 2;
    for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
      const a = Math.atan2((j - cy) / filas, (i - cx) / cols), r = Math.hypot((i + .5 - cx) / cols, (j + .5 - cy) / filas) * 2, borde = .8 + Math.sin(a * 3 + f[0]) * .08 + Math.sin(a * 5 + f[1]) * .07;
      const n = j * cols + i, camino = Math.abs(j + .5 - sendero(i)) < 1.1, agua = Math.abs(i + .5 - arroyo(j)) < 1.1;
      if (r < borde || Math.abs(j + .5 - sendero(i)) < 1.6 || Math.abs(i + .5 - arroyo(j)) < 1.6) plan.grilla[n] = 2;
      if (camino) plan.piso[n] = pisoN('tierra');
      if (agua && plan.grilla[n]) plan.terreno[n] = 1;
    }
    const bi = Math.round(arroyo(Math.round(sendero(cols * .68)))), bj = sendero(bi); redondo('puente', bi, bj, 90); nota(bi, bj - 1.5, 'Puente');
    // ruina de piedra, con paredes a medio caer
    const rw = azar(6, 8), rh = azar(5, 6), rx = Math.round(cols * .2), ry = Math.max(2, Math.round(Math.min(sendero(rx), sendero(rx + rw)) - rh - 2));
    for (let j = ry; j < ry + rh; j++) for (let i = rx; i < rx + rw; i++) { plan.grilla[j * cols + i] = 2; plan.terreno[j * cols + i] = 0; if (suerte(.9)) plan.piso[j * cols + i] = pisoN('losas'); }
    for (let i = rx; i < rx + rw; i++) { if (suerte(.8)) plan.tabiques.push({ x: i, y: ry, v: false }); if (suerte(.5) && i !== rx + (rw >> 1)) plan.tabiques.push({ x: i, y: ry + rh, v: false }); }
    for (let j = ry; j < ry + rh; j++) { if (suerte(.8)) plan.tabiques.push({ x: rx, y: j, v: true }); if (suerte(.45)) plan.tabiques.push({ x: rx + rw, y: j, v: true }); }
    redondo('altar', rx + rw / 2, ry + 1); redondo('columnaRota', rx + rw - 1.5, ry + rh - 1.5, 30); redondo('columna', rx + 1, ry + rh - 1); redondo('enredadera', rx + 1, ry + 1); redondo('escombros', rx + rw - 1, ry + 1, 0, .7); nota(rx + rw / 2, ry + rh / 2, 'Ruinas');
    // campamento del otro lado del sendero
    const ax = Math.round(cols * .38), ay = Math.min(filas - 5, Math.round(sendero(ax) + 4.5));
    embaldosar([ax - 1, ay - 1, 2, 2], 'tierra'); redondo('fogata', ax, ay); redondo('carpa', ax - 3, ay - .5, 270); redondo('carpaV', ax + 3, ay, 100); redondo('tronco', ax, ay + 2, 0, .8); redondo('bolsa', ax - 1, ay - 1.5, 80); redondo('troncos', ax + 1.5, ay - 1.5); nota(ax + 1, ay + 1, 'Campamento');
    for (let j = ay - 2; j <= ay + 2; j++) for (let i = ax - 4; i <= ax + 4; i++) if (dentroMapa(i, j) && !plan.grilla[j * cols + i]) plan.grilla[j * cols + i] = 2;
    const libre = (i, j, r) => esPiso(i, j) && plan.piso[j * cols + i] !== pisoN('losas') && !plan.terreno[j * cols + i] && Math.abs(j + .5 - sendero(i)) > 1.2 + r * .7 && plan.objetos.every((o) => Math.hypot(o.x - i - .5, o.y - j - .5) > r + 1);
    const todas = mezclar(plan.grilla.map((_, n) => [n % cols, n / cols | 0]));
    const sembrar = (ids, cuantos, r) => { let n = 0; for (const [i, j] of todas) { if (n >= cuantos) break; if (!libre(i, j, r)) continue; objeto(ids[n++ % ids.length], i + .5, j + .5, azar(0, 7) * 45, azar(8, 12) / 10); } }, area = cols * filas;
    sembrar(['arbol', 'arbol', 'pino', 'arbolO', 'arbolS'], area / 70, 1.3);
    sembrar(['arbusto', 'flores', 'roca', 'helecho', 'pastizal', 'arbustoF', 'tocon', 'hongos', 'rocas'], area / 24, .3);
    for (let j = 2; j < filas - 1; j += 5) if (Math.abs(j - sendero(Math.round(arroyo(j)))) > 2.5) objeto('nenufares', arroyo(j) - .2, j + .5, azar(0, 3) * 90);
  }
};
function generar() {
  const [, , t] = TEMAS.find((q) => q[0] === $('tema').value) || TEMAS[0];
  recordar();
  const estilo = t.estilo || plan.estilo;
  plan = vacio(plan.cols, plan.filas); plan.estilo = estilo; plan.semilla = azar(1, 9999);
  ARMADORES[t.arma](t);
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
async function exportar(que) {
  const dm = que === 'dm';
  const p = JSON.parse(JSON.stringify(plan));
  if (que === 'imprimir') p.estilo = 'tinta';
  if (!dm) p.objetos = p.objetos.filter((o) => !o.oculto); // lo del DM no sale del editor
  // hasta 80 px por casilla sin pasar de 9 millones de píxeles
  const px = Math.min(80, Math.floor(Math.sqrt(9e6 / (p.cols * p.filas))));
  $('estado').textContent = 'Exportando en alta calidad…';
  const { lienzo: c } = await render(p, px, { antorchas: vista.antorchas, dm });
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
  } else bajar(`mazmorra-${que}.png`, await aBlob(c));
  $('estado').textContent = 'Exportado.';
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
  $('tamano').value = `${plan.cols}x${plan.filas}`;
  elegir(null);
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
  const r = await alMotor({ tipo: 'catalogo' });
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
  const taller = new Worker('motor.js'), fondo = { 'Vegetación': 'pasto', 'Campamento': 'pasto', 'Mina y forja': 'tierra', 'Muebles': 'madera' };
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
  const [cols, filas] = e.target.value.split('x').map(Number);
  recordar();
  const n = vacio(cols, filas);
  for (let j = 0; j < Math.min(filas, plan.filas); j++) for (let i = 0; i < Math.min(cols, plan.cols); i++) { n.grilla[j * cols + i] = plan.grilla[j * plan.cols + i]; n.terreno[j * cols + i] = plan.terreno[j * plan.cols + i]; n.piso[j * cols + i] = plan.piso[j * plan.cols + i]; }
  const cabe = (o) => o.x <= cols && o.y <= filas;
  plan = { ...n, estilo: plan.estilo, semilla: plan.semilla, tabiques: plan.tabiques.filter(cabe), puertas: plan.puertas.filter(cabe), objetos: plan.objetos.filter(cabe), notas: plan.notas.filter(cabe) };
  elegir(null); encuadrar(); cambiado();
};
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
new ResizeObserver(() => medir()).observe(lienzo);
prepararCatalogo().then(() => {
  usar('sala'); sincronizar(); medir(); encuadrar();
  if (plan.grilla.some(Boolean)) cambiado(); else { generar(); pasado.length = 0; }
  miniaturas();
});
