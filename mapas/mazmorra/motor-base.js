// Ruido, mezclas y formas básicas del motor de mazmorras (lo carga motor.js con importScripts).
'use strict';

// ───────── Ruido (sobre una tabla precalculada: es lo que más se llama) ─────────
const TAB = new Float32Array(65536);
let semilla = -1;
function sembrar(s) {
  if (s === semilla) return;
  semilla = s;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    TAB[y << 8 | x] = ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
}
const hash = (x, y) => TAB[(y & 255) << 8 | (x & 255)];
const suave = t => t * t * (3 - 2 * t);
const lim = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const paso = (a, b, v) => suave(lim((v - a) / (b - a)));
function ruido(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = suave(x - i), v = suave(y - j);
  const f = (j & 255) << 8, g = (j + 1 & 255) << 8, m = i & 255, n = i + 1 & 255;
  const a = TAB[f | m], b = TAB[f | n], c = TAB[g | m], d = TAB[g | n];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, o = 3) => { let s = 0, a = .5; for (let k = 0; k < o; k++) { s += a * ruido(x, y); x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; a *= .5; } return s / (1 - a * 2); };
const mezcla = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const tono = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const parte = (v) => v - Math.floor(v); // parte decimal, también con negativos

/** Piedras irregulares: [distancia al borde, número al azar de la piedra]. */
function celdas(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let d1 = 9, d2 = 9, ia = 0, ib = 0;
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
    const dx = a + .15 + hash(a, b) * .7 - x, dy = b + .15 + hash(b + 91, a) * .7 - y, d = dx * dx + dy * dy;
    if (d < d1) { d2 = d1; d1 = d; ia = a; ib = b; } else if (d < d2) d2 = d;
  }
  return [Math.sqrt(d2) - Math.sqrt(d1), hash(ia + 31, ib + 57)];
}
/** Puntos sueltos: [distancia al más cercano, número al azar]. */
function puntos(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let d1 = 9, id = 0;
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) { const dx = a + .15 + hash(a, b) * .7 - x, dy = b + .15 + hash(b + 91, a) * .7 - y, d = dx * dx + dy * dy; if (d < d1) { d1 = d; id = hash(a + 31, b + 57); } }
  return [Math.sqrt(d1), id];
}
/** Hojas encimadas: [relieve 0..1 (0 = hueco), número al azar, distancia a la nervadura]. */
function hojitas(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let z = -1, q0 = 0, id = 0, n = 0;
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
    const dx = x - a - .1 - hash(a, b) * .8, dy = y - b - .1 - hash(b + 91, a) * .8; if (dx * dx + dy * dy > .61) continue; // lejos: no la toca
    const g = hash(a + 13, b + 77) * 6.283, c = Math.cos(g), s = Math.sin(g);
    const u = (dx * c + dy * s) / .78, v = (dy * c - dx * s) / .42, q = 1 - u * u - Math.abs(v) ** 1.5; if (q <= 0) continue;
    const h = hash(a + 31, b + 57), t = h + q * .25; if (t > z) { z = t; q0 = q; id = h; n = Math.abs(v); }
  }
  return [q0, id, n];
}
/** Hiladas de losas, ladrillos o tablas de largo variable. */
function losas(x, y, alto, ancho, desvio = .6) {
  const f = Math.floor(y / alto), corr = hash(f, 3) * ancho;
  let c = Math.floor((x + corr) / ancho);
  const corte = k => k * ancho + (hash(k, f) - .5) * ancho * desvio;
  if (x + corr < corte(c)) c--; else if (x + corr >= corte(c + 1)) c++;
  return [Math.min(x + corr - corte(c), corte(c + 1) - x - corr, y - f * alto, (f + 1) * alto - y), hash(c + 13, f + 29)];
}

// ───────── Piezas de los objetos: devuelven [color, altura, brillo] o null ─────────
const caja = (u, v, a, b) => Math.min(a - Math.abs(u), b - Math.abs(v)); // >0 adentro
const girar = (u, v, g) => { const c = Math.cos(g), s = Math.sin(g); return [u * c + v * s, -u * s + v * c]; };
const bloque = (u, v, a, b, col, h, g = 0, bisel = 4) => { const d = caja(u, v, a, b); return d > 0 ? [d < .022 ? tono(col, .72) : col, h + paso(0, .06, d) * bisel, g] : null; };
const disco = (u, v, r, col, h, domo = 0, g = 0) => { const q = (u * u + v * v) / (r * r); return q < 1 ? [q > .84 && !domo ? tono(col, .74) : col, h + Math.sqrt(1 - q) * domo, g] : null; };
const ovalo = (u, v, a, b, col, h, domo = 0, g = 0) => { const q = u * u / (a * a) + v * v / (b * b); return q < 1 ? [col, h + Math.sqrt(1 - q) * domo, g] : null; };
/** Barra redondeada de un punto a otro. */
const palo = (u, v, x1, y1, x2, y2, r, col, h, domo = r * 70, g = 0) => {
  const dx = x2 - x1, dy = y2 - y1, t = lim(((u - x1) * dx + (v - y1) * dy) / (dx * dx + dy * dy || 1));
  const q = Math.hypot(u - x1 - dx * t, v - y1 - dy * t) / r;
  return q < 1 ? [col, h + Math.sqrt(1 - q * q) * domo, g] : null;
};
/** La pieza más alta tapa a las demás. */
const apilar = (...piezas) => { let m = null; for (const p of piezas) if (p && (!m || p[1] > m[1])) m = p; return m; };

const madera = (X, Y, base = [128, 86, 46]) => tono(base, .62 + fbm(X * 20, Y * 3.2) * .5 + ruido(X * 46, Y * 5) * .24);
const piedraClara = (e, X, Y, q = 1) => tono(e.piedra || e.muro[1], (.82 + fbm(X * 9, Y * 9) * .4 + ruido(X * 34, Y * 34) * .12) * q);
const hierro = (X, Y, q = 1) => tono([92, 90, 94], (.72 + fbm(X * 12, Y * 12) * .6) * q);
const oro = (X, Y) => tono([196, 150, 62], .8 + fbm(X * 20, Y * 20) * .4);
const tela = (X, Y, c) => tono(c, .66 + fbm(X * 5, Y * 5) * .5 + ruido(X * 44, Y * 44) * .14);
