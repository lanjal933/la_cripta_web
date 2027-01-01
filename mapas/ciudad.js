/* Ciudades 3D de Cripta20: cámara, panel, rótulos e imagen. */
'use strict';
(function () {
const $ = id => document.getElementById(id), { TIPOS, HORAS, Pintor, genera, lim, mez } = Ciudad;
const q = new URLSearchParams(location.search), quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const nueva = () => Math.floor(Math.random() * 999999) + 1;
const numero = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.abs(n) % 1000000000 : null; };
const S = {
  tipo: Object.hasOwn(TIPOS, q.get('tipo')) ? q.get('tipo') : 'ciudad', semilla: numero(q.get('semilla')) ?? 7, nombre: (q.get('nombre') || '').slice(0, 40),
  tam: Object.hasOwn(Ciudad.TAM, q.get('tam')) ? q.get('tam') : 'mediana', hora: Object.hasOwn(HORAS, q.get('hora')) ? q.get('hora') : 'dia', nombres: q.get('nombres') !== '0', giro: q.get('girar') != null ? q.get('girar') === '1' : !quieto
};
const MUESTRA = { gotica: '#6a4d8c', aldea: '#c9a95c', ciudad: '#b0583a', castillo: '#4a689c', puerto: '#4fa0a8', elfica: '#4f9a7e', enana: '#d9742e', desierto: '#e0bd80', flotante: '#9cc4f0' };
const lienzo = $('lienzo'), caja = $('rotulos');
let P, g = null, botones = [], propio = !!S.nombre;
const falla = t => { $('aviso').hidden = false; $('aviso').textContent = t; };
try { P = new Pintor(lienzo); } catch (e) { if (e.message !== 'sin-webgl2') console.error(e); falla('Tu navegador no puede mostrar la ciudad en 3D. Probá actualizarlo o activar la aceleración por hardware.'); return; }
lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); falla('Se cortó la vista 3D. Recargá la página para volver a verla.'); });

// ---------- Cámara ----------
const cam = { giro: .5, cab: .4, dist: 300, c: [0, 0, 0] }, meta = { giro: .5, cab: .4, dist: 300, c: [0, 0, 0] };
let tocado = -1e9;
function encuadra(ya) {
  const v = g.vista, asp = lienzo.clientWidth / Math.max(1, lienzo.clientHeight); // en vertical hay que alejarse para que entre a lo ancho
  Object.assign(meta, { giro: cam.giro + Math.atan2(Math.sin(v.giro - cam.giro), Math.cos(v.giro - cam.giro)), cab: v.cabeceo * .88, dist: v.dist * Math.max(1, Math.min(2, 1.25 / asp)), c: g.centro.slice() }); if (ya) Object.assign(cam, meta, { giro: meta.giro - (quieto ? 0 : .35), dist: meta.dist * (quieto ? 1 : 1.18), c: g.centro.slice() });
}
function ojo() {
  const a = cam.giro, c = Math.cos(cam.cab), o = [cam.c[0] + Math.sin(a) * c * cam.dist, cam.c[1] + Math.sin(cam.cab) * cam.dist, cam.c[2] + Math.cos(a) * c * cam.dist];
  if (!g.nubes) o[1] = Math.max(o[1], Math.max(g.H(o[0], o[2]), g.nivel || 0) + 4);
  return { ojo: o, mira: cam.c, dist: cam.dist, fov: .6 };
}
const zoom = f => { meta.dist = lim(meta.dist * f, 28, g.vista.dist * 2.4); tocado = performance.now(); };
function mueve(dx, dy) {
  const e = cam.dist * .6 / lienzo.clientHeight, s = Math.sin(cam.giro), c = Math.cos(cam.giro), k = e / Math.max(.45, Math.sin(cam.cab)), r = g.radio * 1.4;
  meta.c[0] = lim(meta.c[0] - dx * e * c - dy * k * s, -r, r); meta.c[2] = lim(meta.c[2] + dx * e * s - dy * k * c, -r, r);
}
const dedos = new Map(); let pinza = 0;
lienzo.addEventListener('contextmenu', e => e.preventDefault());
lienzo.addEventListener('pointerdown', e => { lienzo.setPointerCapture(e.pointerId); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); pinza = 0; });
lienzo.addEventListener('pointermove', e => {
  const d = dedos.get(e.pointerId); if (!d || !g) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; tocado = performance.now();
  if (dedos.size === 1) { if (d.b === 2 || d.b === 1 || e.shiftKey) mueve(dx, dy); else { meta.giro -= dx * .0062; meta.cab = lim(meta.cab + dy * .0045, .06, 1.5); } }
  else if (dedos.size === 2) { const [a, b] = [...dedos.values()], l = Math.hypot(a.x - b.x, a.y - b.y); mueve(dx / 2, dy / 2); if (pinza) zoom(pinza / Math.max(20, l)); pinza = l; }
});
for (const t of ['pointerup', 'pointercancel']) lienzo.addEventListener(t, e => { dedos.delete(e.pointerId); pinza = 0; });
lienzo.addEventListener('wheel', e => { e.preventDefault(); if (g) zoom(Math.exp(lim(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * .0011)); }, { passive: false });
lienzo.addEventListener('keydown', e => { const k = { ArrowLeft: () => meta.giro -= .15, ArrowRight: () => meta.giro += .15, ArrowUp: () => meta.cab = lim(meta.cab + .08, .06, 1.5), ArrowDown: () => meta.cab = lim(meta.cab - .08, .06, 1.5), '+': () => zoom(.85), '-': () => zoom(1.18) }[e.key]; if (k && g) { k(); tocado = performance.now(); e.preventDefault(); } });

// ---------- Rótulos ----------
function armaRotulos() {
  const vuela = r => { const a = $('lienzo').clientWidth < 500 ? 1.5 : 1; Object.assign(meta, { dist: Math.min(meta.dist, 95 * a), c: [r.p[0], r.p[1] - 9, r.p[2]], cab: lim(meta.cab, .3, .6) }); tocado = performance.now() + 4000; };
  const boton = (r, clase) => { const b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; s.textContent = r.clase; if (clase) b.append(r.nombre, s); else { const n = document.createElement('span'); n.textContent = r.nombre; b.append(n, s); } b.onclick = () => vuela(r); return b; };
  caja.replaceChildren(...(botones = g.rotulos.map(r => boton(r, 1)))); g.rotulos.forEach((r, i) => { r.w = botones[i].offsetWidth; r.h = botones[i].offsetHeight; });
  $('lugares').replaceChildren(...g.rotulos.map(r => boton(r)));
}
function ubica(r, w, h) { const m = P.VP, [x, y, z] = r.p, k = m[3] * x + m[7] * y + m[11] * z + m[15]; return k <= 0 ? null : [((m[0] * x + m[4] * y + m[8] * z + m[12]) / k * .5 + .5) * w, (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / k * .5) * h, k]; }
function rotulosVisibles() {
  const w = lienzo.clientWidth, h = lienzo.clientHeight, T = $('titulo'), puestos = [[0, 0, T.offsetLeft + T.offsetWidth, T.offsetTop + T.offsetHeight]], sale = [];
  g.rotulos.forEach((r, i) => { const p = ubica(r, w, h); let va = !!p && S.nombres, x, y; if (va) { x = p[0] - r.w / 2; y = p[1] - r.h - 12; va = x > -r.w * .3 && y > 0 && x + r.w * .7 < w && y + r.h < h && !puestos.some(q => x < q[2] + 4 && x + r.w > q[0] - 4 && y < q[3] + 3 && y + r.h + 10 > q[1]); } if (va) { puestos.push([x, y, x + r.w, y + r.h + 10]); sale.push([r, x, y]); } const b = botones[i]; b.classList.toggle('fuera', !va); b.tabIndex = va ? 0 : -1; if (x != null) b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; });
  return sale;
}

// ---------- Generar ----------
let turno = 0;
function url() { const u = new URLSearchParams({ tipo: S.tipo, semilla: S.semilla }); if (propio && S.nombre) u.set('nombre', S.nombre); if (S.tam !== 'mediana') u.set('tam', S.tam); if (S.hora !== 'dia') u.set('hora', S.hora); return '?' + u; }
function pinta() {
  for (const [id, v] of [['tipos', S.tipo], ['tamanos', S.tam], ['horas', S.hora]]) for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v);
  $('giro').setAttribute('aria-pressed', S.giro); $('nombres').setAttribute('aria-pressed', S.nombres);
  if (document.activeElement !== $('nombre')) $('nombre').value = S.nombre; $('semilla').value = S.semilla;
  const t = $('titulo'), s = document.createElement('small'); s.textContent = TIPOS[S.tipo][0]; t.replaceChildren(S.nombre, s); document.title = (S.nombre || 'Ciudad') + ' en 3D · Cripta20';
  try { history.replaceState(null, '', url()); } catch { /* abierto como archivo */ }
}
function arma() {
  if (!propio) S.nombre = Ciudad.nombre(S.tipo, S.semilla); pinta(); const t = ++turno; document.body.classList.add('ocupado'); $('estado').textContent = 'Armando la ciudad…';
  setTimeout(() => {
    if (t !== turno) return;
    try { g = genera(S.tipo, S.semilla, S.tam); P.escena(g); g.malla = null; g.agua = null; g.piezas = []; g.occ = null; armaRotulos(); encuadra(true); $('estado').textContent = `${g.rotulos.length} lugares · semilla ${S.semilla}`; document.body.classList.remove('con-error'); }
    catch (e) { console.error(e); document.body.classList.add('con-error'); $('estado').textContent = 'No se pudo armar esta ciudad. Probá otra variación.'; }
    document.body.classList.remove('ocupado');
  }, 30);
}

// ---------- Luz del día, con transición ----------
let luz = copia(HORAS[S.hora]), desde = null, t0 = 0; P.luz = luz;
function copia(h) { return Object.fromEntries(Object.entries(h).map(([k, v]) => [k, Array.isArray(v) ? v.slice() : v])); }
function cambiaLuz(t) {
  if (!desde) return; const a = lim((t - t0) / 900, 0, 1), e = a * a * (3 - 2 * a), b = HORAS[S.hora]; for (const k in b) if (Array.isArray(b[k])) b[k].forEach((v, i) => luz[k][i] = mez(desde[k][i], v, e)); else luz[k] = mez(desde[k], b[k], e);
  const l = Math.hypot(...luz.sol); luz.sol = luz.sol.map(v => v / l); P.sombraVieja = true; if (a >= 1) desde = null;
}

// ---------- Bucle ----------
let ant = 0, lento = 0, cuadro = 0;
function cuadroNuevo(t) {
  requestAnimationFrame(cuadroNuevo); if (!g || lienzo.clientWidth < 2) return; cuadro++;
  const activo = S.giro || dedos.size || desde || t - tocado < 2500; if (!activo && cuadro % 2) return; // en reposo alcanza con la mitad de cuadros
  const dt = Math.min(.1, (t - ant) / 1000); ant = t;
  if (activo && dt < .1) { lento = lento * .95 + dt * .05; if (lento > .036 && P.escala > .55) { P.escala = Math.max(.55, P.escala * .85); lento = .016; } }
  dibuja(t, dt);
}
function dibuja(t, dt) {
  if (S.giro && !dedos.size && t - tocado > 2500) meta.giro += dt * .07;
  const k = quieto ? 1 : 1 - Math.exp(-dt * 7); for (const q of ['giro', 'cab', 'dist']) cam[q] += (meta[q] - cam[q]) * k; for (let i = 0; i < 3; i++) cam.c[i] += (meta.c[i] - cam.c[i]) * k;
  cambiaLuz(t); P.dibuja(ojo(), quieto ? 12 : t / 1000); return rotulosVisibles();
}

// ---------- Imagen ----------
function foto() {
  const r = dibuja(performance.now(), 0), c = document.createElement('canvas'), w = c.width = lienzo.width, h = c.height = lienzo.height, x = c.getContext('2d'), e = w / lienzo.clientWidth; x.drawImage(lienzo, 0, 0); // mismo cuadro: todavía está en memoria
  x.scale(e, e); const serif = '"Palatino Linotype", Palatino, Georgia, serif'; x.textBaseline = 'top'; x.fillStyle = '#fff6df'; x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 10 * e; x.font = `600 30px ${serif}`; x.fillText(S.nombre, 18, 16); x.font = '400 14px system-ui, sans-serif'; x.fillText(TIPOS[S.tipo][0], 18, 52); x.shadowBlur = 0; x.textAlign = 'center';
  for (const [q, a, b] of r) { x.fillStyle = 'rgba(24,19,15,.82)'; x.strokeStyle = 'rgba(200,160,85,.6)'; x.lineWidth = 1; x.beginPath(); x.roundRect(a, b, q.w, q.h, 5); x.fill(); x.stroke(); x.beginPath(); x.moveTo(a + q.w / 2, b + q.h); x.lineTo(a + q.w / 2, b + q.h + 12); x.stroke(); const dos = q.h > 28; x.fillStyle = '#f3e6c8'; x.font = `600 ${dos ? 13 : 12}px ${serif}`; x.fillText(q.nombre, a + q.w / 2, b + 4); if (dos) { x.fillStyle = '#c9b88f'; x.font = '400 11px system-ui, sans-serif'; x.fillText(q.clase, a + q.w / 2, b + 20); } }
  return c;
}
$('imagen').onclick = () => { if (!g) return; foto().toBlob(b => { if (!b) { $('estado').textContent = 'No se pudo guardar la imagen. Probá de nuevo.'; return; } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${(S.nombre || S.tipo).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').toLowerCase()}-${S.semilla}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('estado').textContent = 'Imagen guardada'; }); };
$('enlace').onclick = async () => { const u = new URL(url(), location.href).href; try { await navigator.clipboard.writeText(u); $('estado').textContent = 'Enlace copiado'; } catch { prompt('Copiá este enlace:', u); } };

// ---------- Panel ----------
$('tipos').append(...Object.keys(TIPOS).map(k => { const b = document.createElement('button'), m = document.createElement('span'); b.type = 'button'; b.dataset.v = k; m.className = 'muestra'; m.style.setProperty('--c', MUESTRA[k]); b.append(m, TIPOS[k][0]); b.onclick = () => { if (S.tipo !== k) { S.tipo = k; arma(); } }; return b; }));
for (const b of $('tamanos').children) b.onclick = () => { if (S.tam !== b.dataset.v) { S.tam = b.dataset.v; arma(); } };
for (const b of $('horas').children) b.onclick = () => { if (S.hora === b.dataset.v) return; S.hora = b.dataset.v; desde = copia(luz); t0 = performance.now() - (quieto ? 900 : 0); pinta(); };
$('variacion').onclick = () => { S.semilla = nueva(); arma(); };
$('semilla').onchange = e => { const n = numero(e.target.value); if (n == null) { e.target.value = S.semilla; return; } S.semilla = n; arma(); };
$('nombre').oninput = e => { S.nombre = e.target.value.trim(); propio = !!S.nombre; pinta(); };
$('bautizar').onclick = () => { S.nombre = Ciudad.nombre(S.tipo, nueva()); propio = true; $('nombre').value = S.nombre; pinta(); };
$('nombres').onclick = () => { S.nombres = !S.nombres; pinta(); }; $('giro').onclick = () => { S.giro = !S.giro; tocado = -1e9; pinta(); };
$('acercar').onclick = () => g && zoom(.75); $('alejar').onclick = () => g && zoom(1.33); $('encuadrar').onclick = () => g && encuadra();
if (matchMedia('(pointer: coarse)').matches) $('ayuda').textContent = 'Un dedo gira. Dos dedos mueven y acercan.';
Ciudad.prueba = { foto, dibuja, S, P, cam, meta, listo: () => !document.body.classList.contains('ocupado') && !!g, get g() { return g; } };
arma(); requestAnimationFrame(cuadroNuevo);
})();
