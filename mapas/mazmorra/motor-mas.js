// Segunda tanda de estilos, pisos, terrenos, paredes y objetos. Mismas reglas que motor-suelos.js y motor-objetos.js.
'use strict';

// ───────── Estilos ─────────
Object.assign(ESTILOS, {
  enano:     { n: 'Fortaleza enana', piso: [[84, 88, 98], [122, 126, 134]], muro: [[78, 82, 94], [118, 122, 132]], junta: [26, 26, 32], musgo: [150, 96, 48], cuanto: .12, fuego: [255, 158, 66], amb: [.32, .34, .42], suelo: 'granito', cueva: 'roca', pared: 'granito' },
  celestial: { n: 'Ciudadela celestial', piso: [[186, 190, 204], [226, 226, 230]], muro: [[190, 184, 180], [236, 230, 218]], junta: [132, 124, 128], musgo: [214, 184, 112], cuanto: .1, fuego: [255, 214, 140], amb: [.5, .52, .62], sol: .4, suelo: 'marmol', cueva: 'nube', fuera: 'nubes', tapar: 0 },
  barco:     { n: 'Barco en alta mar', piso: [[112, 92, 70], [150, 126, 96]], muro: [[92, 58, 34], [138, 92, 54]], junta: [30, 20, 14], musgo: [70, 90, 60], cuanto: 0, fuego: [255, 180, 96], amb: [.4, .42, .5], sol: .55, suelo: 'cubierta', cueva: 'arena', pared: 'madera', fuera: 'mar', tapar: .15, piedra: [138, 134, 128] },
  huesos:    { n: 'Catacumba de huesos', piso: [[108, 98, 82], [150, 138, 116]], muro: [[150, 136, 108], [206, 194, 164]], junta: [30, 24, 20], musgo: [92, 66, 48], cuanto: .4, fuego: [150, 255, 150], amb: [.32, .33, .36], cueva: 'huesera', pared: 'huesos' },
  feerico:   { n: 'Bosque encantado', piso: [[88, 104, 126], [134, 154, 168]], muro: [[86, 92, 122], [142, 148, 172]], junta: [30, 30, 54], musgo: [70, 140, 126], cuanto: 1, fuego: [255, 190, 130], amb: [.38, .4, .6], sol: .55, suelo: 'pasto', cueva: 'pasto', pared: 'follaje', fuera: 'follaje', rustico: .9, tapar: .2, hierba: [[34, 62, 78], [92, 150, 128], [150, 118, 176]], copas: [[30, 22, 62], [22, 52, 74], [132, 84, 176], [70, 160, 160]] },
  astral:    { n: 'Plano astral', piso: [[70, 70, 112], [118, 112, 164]], muro: [[84, 78, 130], [150, 138, 196]], junta: [22, 18, 48], musgo: [110, 190, 220], cuanto: .2, fuego: [170, 160, 255], amb: [.4, .38, .58], suelo: 'estelar', cueva: 'estelar', fuera: 'estrellas', tapar: 0 },
  mecanico:  { n: 'Fortaleza mecánica', piso: [[92, 92, 96], [132, 128, 124]], muro: [[94, 84, 74], [146, 124, 92]], junta: [24, 20, 18], musgo: [132, 72, 36], cuanto: .35, fuego: [255, 170, 84], amb: [.34, .35, .38], suelo: 'metal', cueva: 'hexagonos', pared: 'chapa', fuera: 'chapa', piedra: [124, 120, 116] }
});

// ───────── Pisos ─────────
/** Panal: [distancia al borde, número al azar]. */
function panal(x, y) {
  const m = (v, n) => v - Math.floor(v / n) * n, a = m(x, 1) - .5, b = m(y, 1.732) - .866, c = m(x - .5, 1) - .5, d = m(y - .866, 1.732) - .866, u = a * a + b * b < c * c + d * d;
  const p = Math.abs(u ? a : c), q = Math.abs(u ? b : d);
  return [.5 - Math.max(p, p * .5 + q * .866), hash(Math.round((x - (u ? a : c)) * 2), Math.round((y - (u ? b : d)) * 1.155) + 40)];
}
Object.assign(MATERIALES, {
  granito: { n: 'Granito con bronce', piedra: true, f(x, y, c) {
    const [b, id] = losas(x, y, 1, 2, 0), { e, grano, manchas } = c, r = Math.abs(Math.abs(parte(x / 4) - .5) * 4 + Math.abs(parte(y / 4) - .5) * 4 - 1.2), cinta = r < .06;
    c.junta = cinta ? 0 : 1 - paso(.01, .05, b);
    if (cinta) return [tono([188, 122, 62], .7 + grano * .6), 7, 1.6];
    const mota = ruido(x * 40, y * 40);
    return [mezcla(e.junta, tono(mezcla(e.piso[0], e.piso[1], lim(id * .7 + (manchas - .5))), .72 + grano * .3 + mota * .24), paso(.004, .03, b)), paso(0, .04, b) * 6 + grano, .7];
  } },
  cubierta: { n: 'Cubierta de barco', f(x, y, c) {
    const [b, id] = losas(x, y, .2, 3.4), g = fbm(x * 1.4 + id * 90, y * 22 + id * 30), a = Math.abs(parte(x + id * 5) - .5) < .012 && Math.abs(parte(y / .2) - .5) < .1;
    return [a ? [60, 54, 50] : tono(mezcla([118, 90, 58], [176, 142, 98], lim(id * .7 + (c.manchas - .5) * .8 + .1)), (.68 + g * .5) * (.28 + paso(.004, .016, b) * .72)), paso(0, .025, b) * 4 + g, .3];
  } },
  huesera: { n: 'Piso de huesos', f(x, y, c) {
    const [p, n] = puntos(x * 2.1, y * 2.1);
    if (n > .72 && p < .34) { // una calavera cada tanto
      const ojo = Math.hypot(Math.abs(parte(x * 21) - .5), 0) < .2 && p > .1 && p < .18;
      return [tono([208, 196, 164], ojo ? .28 : .8 + c.grano * .3), 12 + Math.sqrt(1 - (p / .34) ** 2) * 12, .3];
    }
    const g = Math.floor(fbm(x * .9, y * .9) * 7) * .7, [u, v] = girar(x, y, g), [b, id] = losas(u, v, .13, .7), q = paso(.004, .04, b);
    return [tono(mezcla([128, 112, 84], [204, 192, 160], id), (.34 + q * .66) * (.7 + c.grano * .5)), q * (5 + id * 6), .2];
  } },
  nube: { n: 'Nubes', blando: true, f(x, y, c) {
    const g = fbm(x * 1.1 + fbm(x * 2, y * 2) * .9, y * 1.1, 4);
    return [mezcla([176, 190, 220], [250, 248, 246], lim(g * 1.7 - .35)), g * 34, 0];
  } },
  estelar: { n: 'Cristal estelar', f(x, y, c) {
    const [b, id] = losas(x, y, 1, 1, 0), [p, n] = puntos(x * 3, y * 3), g = fbm(x * .9 + 4, y * .9, 4);
    if (n > .7 && p < .035 + (n - .7) * .1) return [[206, 214, 255], 4, -2];
    if (b < .018) return [[132, 148, 232], 2, .8];
    return [mezcla([40, 38, 84], mezcla([92, 66, 150], [44, 104, 146], id), lim(g * 1.5 - .3)), paso(0, .05, b) * 4, 2.2];
  } },
  hexagonos: { n: 'Hexágonos', piedra: true, f(x, y, c) {
    const [b, id] = panal(x * 1.5, y * 1.5), q = paso(.015, .07, b); c.junta = 1 - q;
    return [mezcla(c.e.junta, tono(mezcla(c.e.piso[0], c.e.piso[1], lim(id * .9 + (c.manchas - .5) * .5)), .74 + c.grano * .46), q), q * 6 + id * 3 + c.grano * 2, .4];
  } },
  ceniza: { n: 'Ceniza', blando: true, f(x, y, c) {
    const g = fbm(x * 2.4, y * 2.4), [p, n] = puntos(x * 3, y * 3);
    if (n > .94 && p < .07) return [[255, 128, 40], 5, -1];
    return [tono(mezcla([62, 58, 60], [134, 128, 126], lim(g * .8 + (c.manchas - .5) * .9)), .74 + c.grano * .5), g * 15 + c.grano * 4, 0];
  } },
  musgo: { n: 'Musgo', blando: true, f(x, y, c) {
    const [b, id] = celdas(x * 2.3, y * 2.3), q = paso(0, .5, b), m = ruido(x * 34, y * 34);
    return [tono(mezcla([44, 76, 38], [122, 152, 62], lim(id * .5 + q * .4 + (c.manchas - .5))), .66 + m * .5), q * 15 + m * 4, 0];
  } },
  terracota: { n: 'Terracota', piedra: true, f(x, y, c) {
    const [b, id] = losas(x, y, .5, .5, 0), q = paso(.008, .04, b); c.junta = 1 - q;
    return [mezcla([96, 78, 64], tono(mezcla([158, 84, 54], [204, 128, 84], id), .74 + c.grano * .46), q), q * 5 + id * 1.5 + c.grano * 2, .25];
  } },
  petalos: { n: 'Pétalos', blando: true, f(x, y, c) {
    const [q, id, n] = hojitas(x * 7, y * 7), pasto = MATERIALES.pasto.f(x, y, c);
    return q && id > .42 ? [tono(mezcla([214, 120, 158], [250, 214, 226], id), .78 + c.grano * .3 + (n < .1 ? .08 : 0)), pasto[1] + 4 + q * 4, 0] : pasto;
  } }
});
PISOS.push('granito', 'cubierta', 'huesera', 'nube', 'estelar', 'hexagonos', 'ceniza', 'musgo', 'terracota', 'petalos');

// ───────── Terrenos ─────────
TERRENOS.push(
  { n: 'Nubes', f(c, p, h, o, x, y) { const r = MATERIALES.nube.f(x, y, c), q = lim(h * 1.5 - .25 + (fbm(x * 3, y * 3) - .5) * .8); return [mezcla(p, r[0], q), r[1] * q, 0]; } },
  { n: 'Aceite', f(c, p, h, o, x, y) { const r = liquido([16, 13, 14], p, h, o, x, y, [120, 110, 130]), g = fbm(x * 1.7, y * 1.7, 2) * 9; return [mezcla(r[0], [70 + Math.sin(g) * 50, 60 + Math.sin(g + 2) * 40, 84 + Math.sin(g + 4) * 50], .22 * h), r[1], 3]; } },
  { n: 'Agua luminosa', luz: [70, 220, 220], f(c, p, h, o, x, y) { const r = liquido([22, 128, 142], p, h, o, x, y, [170, 255, 240]); return [tono(r[0], .5 + fbm(x * 1.6, y * 1.6) * .8), r[1], h > .45 ? -3 : 2]; } }
);

// ───────── Paredes y afueras ─────────
Object.assign(PAREDES, {
  granito: (x, y, d, t, c) => {
    if (d > .2 && d < .29) return [tono(Math.abs(parte(t * 2) - .5) < .16 ? [224, 164, 92] : [158, 100, 54], .74 + c.grano * .5), 55, 1.5];
    return sillares(c.e, t, d, .5, 2, 1, 44, c);
  },
  huesos: (x, y, d, t, c) => {
    const f = Math.floor(d / .25), g = t / .25 + f * .5, u = (parte(g) - .5) * .25, v = d - f * .25 - .12, id = hash(Math.floor(g), f + 60), r = Math.hypot(u, v * 1.05);
    if (r > .118) return [tono([58, 46, 36], .6 + c.grano * .6), 36, 0];
    const cara = Math.hypot(Math.abs(u) - .045, v + .02) < .03 || (Math.abs(u) < .012 && v > -.1 && v < -.045);
    return [tono(mezcla(c.e.muro[0], c.e.muro[1], id), cara ? .2 : .78 + c.grano * .36), 42 + Math.sqrt(1 - (r / .12) ** 2) * 12 - (cara ? 9 : 0), .3];
  },
  chapa: (x, y, d, t, c) => {
    const a = parte(t), rem = Math.hypot(Math.min(a, 1 - a) - .1, Math.min(d, .5 - d) - .09) < .035, cano = d > .2 && d < .31, oxido = paso(.55, .72, fbm(x * 1.9 + 60, y * 1.9));
    return [tono(mezcla(cano ? [176, 128, 70] : mezcla(c.e.muro[0], c.e.muro[1], hash(Math.floor(t), 7)), [122, 66, 36], oxido * .6), (.74 + c.grano * .42) * (Math.min(a, 1 - a) < .018 ? .4 : 1)), 44 + paso(0, .05, d) * 4 + (rem ? 5 : 0) + (cano ? Math.sqrt(Math.max(0, .003 - (d - .255) ** 2)) * 180 : 0), 1.3 - oxido];
  }
});
Object.assign(AFUERA, {
  mar(x, y, d, c) {
    const o = fbm(x * .8 + fbm(x * .5, y * .5) * 3, y * 1.6, 4), cresta = lim(1 - Math.abs(o - .56) * 28), casco = lim(1 - Math.abs(d - .72 - fbm(x * 2, y * 2) * .5) * 5);
    const [b] = celdas(x * 1.3 + o * 2, y * 1.3);
    return [mezcla(mezcla([12, 48, 74], [34, 104, 126], lim(o * 1.5 - .25)), [214, 232, 232], lim(cresta * .4 + casco * .6 * fbm(x * 7, y * 7) + lim(1 - b / .07) * .1)), 8 + o * 16, 2.2];
  },
  estrellas(x, y) {
    const [p, n] = puntos(x * 2.2, y * 2.2), g = fbm(x * .35 + 7, y * .35, 4), v = fbm(x * .8 + g * 4, y * .8, 4);
    if (n > .45 && p < .012 + (n - .45) * .075) return [n > .9 ? [255, 226, 186] : [206, 218, 255], 0, -2];
    return [mezcla([10, 8, 26], mezcla([104, 44, 148], [32, 92, 156], lim(g * 3 - 1)), lim(v * 2.4 - .85) * .9), 0, 0];
  },
  nubes(x, y, d, c) { const r = MATERIALES.nube.f(x * .7, y * .7, c), q = lim(fbm(x * .5 + 30, y * .5, 4) * 3.4 - 1.05); return [mezcla([104, 158, 214], r[0], q), r[1] * q * .6, 0]; },
  chapa(x, y, d, c) { const r = MATERIALES.metal.f(x / 2, y / 2, c); return [tono(r[0], .6), 30 + r[1], .5]; }
});

// ───────── Objetos ─────────
const calavera = (u, v, a, b, s, g, h) => {
  const [x, y] = girar((u - a) / s, (v - b) / s, g), q = 1 - Math.hypot(x / .5, (y + .08) / .48), m = caja(x, y - .36, .24, .16); if (q <= 0 && m <= 0) return null;
  const ojo = Math.hypot((Math.abs(x) - .2) / .13, (y - .12) / .12) < 1 || (Math.abs(x) < .05 && y > .24 && y < .34) || (y > .4 && Math.abs(parte(x * 9) - .5) < .13);
  return [ojo ? [44, 34, 28] : [214, 202, 172], h + (q > 0 ? Math.sqrt(q) * 26 * s : 5 * s) - (ojo ? 6 * s : 0), .3];
};
const anillo = (u, v, r, g, col, h, b = 1) => { const q = Math.abs(Math.hypot(u, v) - r) / g; return q < 1 ? [col, h + Math.sqrt(1 - q * q) * g * 70, b] : null; };
const bronce = (X, Y, q = 1) => tono([178, 118, 62], (.76 + fbm(X * 14, Y * 14) * .44) * q);
const BRUJULA = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => i * Math.PI / 4);

Object.assign(OBJETOS, {
  arana:      { n: 'Araña de techo', cat: 'Luces', r: [.8, .8], luz: { radio: 7.5, alto: 130, f: .9 }, d: (u, v, X, Y) => apilar(...BRUJULA.map((g) => vela(u, v, Math.cos(g) * .66, Math.sin(g) * .66, 86)), anillo(u, v, .66, .05, oro(X, Y), 80), anillo(u, v, .34, .035, oro(X, Y), 82), Math.abs(u) < .025 && Math.abs(v) < .64 || Math.abs(v) < .025 && Math.abs(u) < .64 ? [oro(X, Y), 80, 1] : null, disco(u, v, .11, oro(X, Y), 84, 10, 1.4)) },
  orbe:       { n: 'Orbe de sol', cat: 'Luces', r: [.45, .45], luz: { c: [255, 220, 130], radio: 7, alto: 100 }, d: (u, v, X, Y, e) => { const r = Math.hypot(u, v); return r < .24 ? [mezcla([255, 250, 214], [255, 190, 70], r / .24), 50 + Math.sqrt(.058 - r * r) * 60, -2] : anillo(u, v, .31, .045, oro(X, Y), 40, 1.5) || disco(u, v, .44, piedraClara(e, X, Y, .9), 16); } },
  bobina:     { n: 'Bobina de rayos', cat: 'Luces', r: [.65, .65], luz: { c: [120, 200, 255], radio: 5.5, alto: 100, f: .8 }, d: (u, v, X, Y) => { const r = Math.hypot(u, v), a = Math.atan2(v, u), rayo = Math.abs(parte(a * .955 + (fbm(r * 12 + 3, Math.floor(a * .955) * 5) - .5) * .5) - .5) * r; if (r > .24 && r < .62 && rayo < .016) return [[190, 232, 255], 52, -2]; return r < .12 ? [[224, 244, 255], 74, -2] : r < .27 ? [bronce(X, Y, parte(r * 22) < .5 ? .65 : 1.15), 64 - r * 60, 1.6] : disco(u, v, .46, hierro(X, Y, .8), 14, 0, 1); } },
  cirios:     { n: 'Hilera de cirios', cat: 'Luces', r: [.95, .2], luz: { radio: 4.5, alto: 60, f: .8 }, d: (u, v, X, Y) => { for (let i = -3; i <= 3; i++) { const c = vela(u, v, i * .26, hash(i + 9, 4) * .1 - .05, 14 + hash(i + 9, 2) * 18); if (c) return c; } return bloque(u, v, .93, .16, hierro(X, Y, .8), 9, .9, 2); } },

  angel:      { n: 'Ángel de piedra', cat: 'Cripta y templo', r: [1, .65], d: (u, v, X, Y, e) => { const a = Math.abs(u), p = (q) => piedraClara(e, X, Y, q), ala = a > .1 && a < .96 && v > -.46 + a * .2 && v < .12 - (a - .5) ** 2 * .7 + Math.abs(parte(a * 6) - .5) * .12; return apilar(disco(u, v - .04, .14, p(1.35), 66, 14), ovalo(u, v, .27, .2, p(1.15), 48, 12), ala ? [p(parte(a * 6) < .16 ? .72 : 1.2), 50 + (.96 - a) * 14] : null, palo(a, v, .2, .08, .05, .36, .06, p(1.2), 44), bloque(u, v, .46, .46, p(.74), 14)); } },
  sarcofagoA: { n: 'Sarcófago abierto', cat: 'Cripta y templo', r: [1, 1.22], d: (u, v, X, Y, e) => { const [p, q] = girar(u - .52, v - .1, .16); const tapa = bloque(p, q, .36, 1, piedraClara(e, X, Y, Math.hypot(p, q + .5) < .14 ? 1.35 : 1), 32, 0, 6); if (tapa) return tapa; const d = caja(u + .36, v, .6, 1.2); if (d <= 0) return null; if (d < .14) return [piedraClara(e, X, Y, .9), 24 + paso(0, .05, d) * 4]; return calavera(u, v, -.36, -.72, .36, 3.14, 6) || hueso(u, v, -.36, -.3, 1.57) || hueso(u, v, -.46, .3, 1.5) || hueso(u, v, -.24, .35, 1.7) || (Math.abs(u + .36) < .2 && v > -.5 && v < .05 && parte(v * 9) < .4 ? [[196, 184, 154], 8] : [[30, 25, 24], 2]); } },
  fosa:       { n: 'Fosa abierta', cat: 'Cripta y templo', r: [.9, 1.25], d: (u, v, X, Y) => { const d = caja(u + .25, v, .5, 1.1) + (fbm(X * 5, Y * 5) - .5) * .12; if (d > 0) return [tono([62, 46, 34], .9 - lim(d * 3) * .72), -lim(d * 6) * 60]; const q = 1 - Math.hypot((u - .58) / .34, v / 1.05) + (fbm(X * 6, Y * 6) - .5) * .5; return q > 0 ? [tono([104, 80, 56], .6 + fbm(X * 12, Y * 12) * .7), 5 + Math.sqrt(q) * 26] : null; } },
  menhir:     { n: 'Menhir rúnico', cat: 'Cripta y templo', r: [.5, .4], luz: { c: [110, 220, 255], radio: 3, alto: 70, sin: true, f: .45 }, d: (u, v, X, Y, e) => { const q = 1 - Math.hypot(u / .46, v / .34) + (fbm(X * 4, Y * 4) - .5) * .35; if (q <= 0) return null; const runa = q > .35 && hash(Math.floor(X * 12), Math.floor(Y * 12)) > .62 && Math.abs(parte(X * 12) - .5) < .26; return runa ? [[140, 232, 255], 66, -2] : [piedraClara(e, X, Y, .8), 24 + Math.sqrt(q) * 48]; } },
  gong:       { n: 'Gong', cat: 'Cripta y templo', r: [.75, .3], d: (u, v, X, Y) => apilar(palo(u, v, -.66, 0, .66, 0, .06, madera(Y, X, [120, 44, 34]), 60), bloque(Math.abs(u) - .64, v, .08, .24, madera(X, Y, [120, 44, 34]), 40), ovalo(u, v - .1, .46, .1, bronce(X, Y, 1.25), 44, 8, 2)) },

  mesaGuerra: { n: 'Mesa de mapas', cat: 'Muebles', r: [1.25, .85], d: (u, v, X, Y) => { const d = caja(u, v, 1.22, .82); if (d <= 0) return null; const m = caja(u, v, 1, .62); if (m > 0) { const ficha = [[-.5, -.2, 190, 50, 44], [-.3, .15, 190, 50, 44], [.35, -.1, 60, 90, 170], [.6, .25, 60, 90, 170], [.1, -.38, 60, 90, 170]].find(([a, b]) => Math.hypot(u - a, v - b) < .06); if (ficha) return [ficha.slice(2), 46, 1]; const g = fbm(u * 2.3 + 7, v * 2.3 + 4, 4); return [Math.abs(g - .5) < .012 ? [92, 66, 44] : tono(g > .5 ? [206, 186, 136] : [150, 172, 166], .86 + fbm(X * 9, Y * 9) * .2), 34, .1]; } return [tono(madera(Y, X, [120, 76, 42]), d < .05 ? 1.2 : 1), 31 + paso(0, .05, d) * 3, .5]; } },
  divan:      { n: 'Diván', cat: 'Muebles', r: [1, .48], d: (u, v, X, Y) => caja(u, v, .98, .46) <= 0 ? null : v < -.24 || Math.abs(u) > .8 ? [tela(X, Y, [92, 30, 48]), 34 - Math.abs(Math.abs(u) > .8 ? Math.abs(u) - .89 : v + .35) * 60, .2] : [tono(tela(X, Y, [122, 40, 62]), Math.abs(Math.abs(u) - .27) < .012 ? .6 : 1), 20 + fbm(X * 3, Y * 3) * 5] },
  arpa:       { n: 'Arpa', cat: 'Muebles', r: [.5, .7], d: (u, v, X, Y) => apilar(palo(u, v, -.36, .58, -.3, -.58, .06, oro(X, Y), 40, 6, 1.4), palo(u, v, -.3, -.58, .36, -.3, .05, oro(X, Y), 46, 6, 1.4), palo(u, v, .36, -.3, -.34, .58, .08, madera(X, Y, [150, 98, 50]), 32, 6), v > -.5 + (u + .3) * .42 && v < .5 - (u + .34) * 1.22 && u > -.3 && Math.abs(parte(u * 13) - .5) < .12 ? [[226, 220, 200], 30, 1.5] : null) },
  espejo:     { n: 'Espejo de pie', cat: 'Muebles', r: [.5, .28], luz: { c: [170, 200, 255], radio: 2.2, alto: 50, sin: true, f: .35 }, d: (u, v, X, Y) => ovalo(u, v, .36, .09, mezcla([150, 186, 220], [236, 246, 255], lim(u * 2 + .5)), 52, 3, 3) || ovalo(u, v, .46, .17, oro(X, Y), 48, 6, 1.5) || bloque(u, v, .2, .25, madera(Y, X, [92, 58, 34]), 10) },
  banera:     { n: 'Bañera', cat: 'Muebles', r: [.6, 1], d: (u, v, X, Y) => { const q = Math.hypot(u / .56, v / .96); return q > 1 ? null : q > .8 ? [bronce(X, Y, 1.15), 30 + (1 - Math.abs(q - .9) * 10) * 5, 1.6] : hash(Math.floor(X * 6), Math.floor(Y * 6)) > .66 && Math.hypot(parte(X * 6) - .5, parte(Y * 6) - .5) < .4 ? [[236, 240, 244], 24, .6] : [[112, 170, 184], 20 + fbm(X * 6, Y * 6) * 3, 2.4]; } },
  atlas:      { n: 'Estante de pergaminos', cat: 'Muebles', r: [1, .3], d: (u, v, X, Y) => { if (caja(u, v, .98, .28) <= 0) return null; const a = parte(u * 5), b = parte((v + .28) * 3.57), q = Math.hypot(a - .5, (b - .5) * 1.1), id = hash(Math.floor(u * 5) + 20, Math.floor((v + .28) * 3.57)); return caja(u, v, .94, .24) <= 0 || a < .09 || b < .09 ? [madera(Y, X, [112, 72, 40]), 56] : id > .2 && q < .36 ? [tono([214, 198, 156], q < .1 ? .45 : .82 + id * .2), 50 - q * 12] : [[40, 28, 20], 30]; } },

  estanteria: { n: 'Estante con frascos', cat: 'Depósito', r: [1, .28], d: (u, v, X, Y) => { if (caja(u, v, .98, .26) <= 0) return null; const s = Math.floor(u * 5), a = (parte(u * 5) - .5) / 5, r = Math.hypot(a, v), id = hash(s + 30, 6); return r < .075 && id > .15 ? r < .03 ? [[92, 66, 42], 58] : [[[90, 180, 120], [190, 80, 90], [90, 120, 200], [214, 170, 70]][id * 40 & 3], 46 + Math.sqrt(.0057 - r * r) * 60, 2.2] : [tono(madera(Y, X, [118, 78, 46]), caja(u, v, .98, .26) < .04 ? 1.2 : .7), 40]; } },
  anforas:    { n: 'Ánforas', cat: 'Depósito', r: [.65, .55], d: (u, v, X, Y) => { for (const [a, b, r, c] of [[-.32, -.18, .25, 1], [.22, -.24, .22, .85], [-.05, .24, .24, 1.1], [.44, .18, .18, .95]]) { const q = Math.hypot(u - a, v - b) / r; if (q < 1) return q < .32 ? [[36, 24, 18], 32] : q < .46 ? [tono([196, 122, 76], c), 46, .4] : [tono([178, 100, 60], c * (Math.abs(q - .74) < .06 ? .5 : .85 + fbm(X * 8, Y * 8) * .3)), 20 + Math.sqrt(1 - q * q) * 24, .5]; } return null; } },
  lingotes:   { n: 'Lingotes de oro', cat: 'Depósito', r: [.6, .45], d: (u, v, X, Y) => { const f = caja(u, v, .28, .2); if (f > 0) return [tono(oro(X, Y), parte(u * 3.6 + .5) < .08 ? .55 : 1.25), 26 + paso(0, .05, f) * 4, 2]; const d = caja(u, v, .56, .42); return d > 0 ? [tono(oro(X, Y), parte(u * 3.6) < .08 || parte(v * 2.4) < .06 ? .5 : 1.05), 13 + paso(0, .05, d) * 4, 2] : null; } },

  dama:       { n: 'Dama de hierro', cat: 'Mazmorra', r: [.75, .5], d: (u, v, X, Y) => { const d = caja(u, v + .1, .36, .32); if (d > 0) return d < .06 ? [hierro(X, Y, .9), 62, 1] : Math.hypot(parte(u * 9) - .5, parte(v * 9) - .5) < .2 ? [[196, 190, 186], 44, 1.5] : [[52, 18, 18], 14]; for (const l of [-1, 1]) { const [p, q] = girar(u - l * .5, v - .24, l * .6), b = bloque(p, q, .06, .24, hierro(X, Y, 1.1), 60, 1); if (b) return b; } return null; } },
  sierra:     { n: 'Sierra oculta', cat: 'Mazmorra', r: [1, .4], oculto: true, d: (u, v, X, Y) => { const r = Math.hypot(u - .2, v), a = Math.atan2(v, u - .2); return r < .3 + Math.abs(parte(a * 2.55) - .5) * .12 && Math.abs(v) < .36 ? [r < .07 ? [60, 54, 50] : tono([184, 186, 192], .8 + parte(a * 2.55) * .3), 16 - r * 8, 2] : Math.abs(v) < .05 && Math.abs(u) < .96 ? [[16, 13, 13], -8] : null; } },
  dardos:     { n: 'Trampa de dardos', cat: 'Mazmorra', r: [.5, .5], oculto: true, d: (u, v, X, Y, e) => { const y = v + .38, hueco = Math.hypot((parte(u * 3.2) - .5) / 3.2, y) < .07; if (caja(u, y, .48, .11) > 0) return hueco ? [[14, 12, 12], 20] : [piedraClara(e, X, Y, .8), 34]; for (const [a, b] of [[-.3, .02], [.02, .2], [.3, -.04]]) { const q = palo(u, v, a, b - .16, a, b + .18, .018, [120, 90, 56], 6, 3) || (Math.abs(u - a) < .035 - (v - b - .18) * .35 && v > b + .18 && v < b + .28 ? [[200, 204, 210], 8, 1.6] : Math.abs(u - a) < .05 && v > b - .2 && v < b - .11 ? [[170, 40, 40], 7] : null); if (q) return q; } return null; } },
  trampilla:  { n: 'Trampilla', cat: 'Mazmorra', r: [.5, .5], plano: true, d: (u, v, X, Y) => { const d = caja(u, v, .48, .48); return d <= 0 ? null : Math.abs(Math.hypot(u, v - .28) - .075) < .02 ? [[190, 190, 194], 9, 1.6] : Math.abs(Math.abs(v) - .3) < .04 ? [hierro(X, Y), 7, 1] : [tono(madera(X, Y, [120, 80, 46]), d < .03 || Math.abs(parte(u * 5) - .5) > .46 ? .45 : 1), 4, .2]; } },

  canon:      { n: 'Cañón', cat: 'Barco', r: [.5, .95], d: (u, v, X, Y) => { const a = Math.abs(u); return apilar(v > -.92 && v < .5 && a < .17 + (v + .9) * .05 ? [hierro(X, Y, Math.abs(parte(v * 2.6) - .5) > .42 ? 1.3 : .7), 26 + Math.sqrt(Math.max(0, .06 - u * u)) * 90, 1.6] : null, v < -.84 && a < .09 && v > -.94 ? [[12, 10, 10], 56] : null, disco(u, v - .56, .09, hierro(X, Y, .8), 32, 10, 1.4), bloque(u, v - .2, .3, .5, madera(X, Y, [128, 62, 40]), 16), ...[-.1, .5].map((b) => bloque(a - .38, v - b, .07, .16, madera(X, Y, [74, 46, 28]), 20))); } },
  balas:      { n: 'Balas de cañón', cat: 'Barco', r: [.42, .42], d: (u, v, X, Y) => apilar(...[[-.24, -.24], [0, -.24], [.24, -.24], [-.24, 0], [0, 0], [.24, 0], [-.24, .24], [0, .24], [.24, .24]].map(([a, b]) => disco(u - a, v - b, .125, hierro(X, Y, .62), 8, 14, 2)), ...[[-.12, -.12], [.12, -.12], [-.12, .12], [.12, .12]].map(([a, b]) => disco(u - a, v - b, .125, hierro(X, Y, .75), 20, 14, 2))) },
  timon:      { n: 'Timón', cat: 'Barco', r: [.65, .45], d: (u, v, X, Y) => { const y = v * 1.55, a = Math.atan2(y, u), r = Math.hypot(u, y), rayo = Math.abs(parte(a * 1.273 + .5) - .5) * r < .045 && r < .62; return apilar(anillo(u, y, .44, .05, madera(X, Y, [150, 94, 48]), 50, .6), rayo ? [madera(X, Y, [126, 78, 40]), 49, .6] : null, disco(u, y, .12, oro(X, Y), 54, 6, 1.5), bloque(u, v, .2, .16, madera(Y, X, [96, 60, 34]), 30)); } },
  mastil:     { n: 'Mástil con vela', cat: 'Barco', r: [.5, 2.4], d: (u, v, X, Y) => apilar(disco(u, v, .24, madera(X, Y, [150, 104, 60]), 100, 10, .3), palo(u, v, 0, -2.3, 0, 2.3, .08, madera(X, Y, [122, 82, 46]), 84, 8), Math.abs(v) < 2.1 && u > -.1 && u < .36 + Math.sin((v + 2.1) * .75) * .06 ? [tono([222, 212, 184], .74 + Math.abs(parte(v * 1.9) - .5) * .5 + fbm(X * 4, Y * 4) * .14), 66 + Math.sin((u + .1) * 6.6) * 12] : null) },
  ancla:      { n: 'Ancla', cat: 'Barco', r: [.6, .75], d: (u, v, X, Y) => { const h = hierro(X, Y, .85), arco = v > .12 && Math.abs(Math.hypot(u, v - .12) - .48) < .06; return apilar(palo(u, v, 0, -.5, 0, .58, .06, h, 9, 4, 1.4), palo(u, v, -.3, -.34, .3, -.34, .05, h, 10, 4, 1.4), anillo(u, v + .6, .1, .035, h, 10, 1.4), arco ? [h, 12, 1.4] : null, Math.abs(Math.abs(u) - .47) < .12 - Math.abs(v - .14) * .7 ? [h, 13, 1.4] : null); } },
  cabrestante:{ n: 'Cabrestante', cat: 'Barco', r: [.95, .95], d: (u, v, X, Y) => { const r = Math.hypot(u, v); return apilar(disco(u, v, .24, madera(X, Y, [140, 92, 52]), 46, 4, .4), r < .38 ? [tono([180, 152, 104], parte(r * 15) < .3 ? .6 : 1), 30] : null, ...[0, 1, 2].map((i) => palo(u, v, -Math.cos(i * 1.047) * .9, -Math.sin(i * 1.047) * .9, Math.cos(i * 1.047) * .9, Math.sin(i * 1.047) * .9, .045, madera(X, Y, [112, 72, 40]), 38))); } },
  hamaca:     { n: 'Hamaca', cat: 'Barco', r: [.45, 1.1], d: (u, v, X, Y) => { const w = .36 * (1 - (v / .86) ** 4); return Math.abs(v) < .86 && Math.abs(u) < w ? [tono(tela(X, Y, parte(v * 3) < .5 ? [196, 180, 140] : [84, 112, 140]), .7 + Math.abs(u) * .9), 24 + Math.abs(u) * 34] : Math.abs(v) >= .84 && Math.abs(v) < 1.08 && Math.abs(u) < (1.08 - Math.abs(v)) * .5 && parte(u * 16) < .4 ? [[170, 144, 98], 34] : disco(u, Math.abs(v) - 1.06, .045, [70, 62, 56], 40); } },
  soga:       { n: 'Rollo de soga', cat: 'Barco', r: [.42, .42], d: (u, v, X, Y) => { const r = Math.hypot(u, v); return r > .4 || r < .1 ? null : [tono([184, 154, 104], (parte(r * 14) < .22 ? .5 : .85) + ruido(Math.atan2(v, u) * 12, r * 30) * .3), 8 + (1 - Math.abs(parte(r * 14) - .6)) * 7]; } },

  caldera:    { n: 'Caldera', cat: 'Máquinas', r: [1.1, .8], luz: { radio: 4, alto: 50, f: .7 }, d: (u, v, X, Y) => { if (caja(u, v - .6, .22, .14) > 0) return [tono([255, 130, 40], .7 + fbm(X * 9, Y * 9) * .6), 18, -1]; const a = Math.abs(u), q = 1 - (v / .6) ** 2; return apilar(a < 1.04 && q > 0 ? [bronce(X, Y, Math.abs(a - .52) < .05 || a > .97 ? .62 : 1), 24 + Math.sqrt(q) * 40, 1.6] : null, disco(u - .6, v, .17, hierro(X, Y, 1), 78, 0, 1), disco(u - .6, v, .11, [22, 20, 20], 79), disco(u + .5, v + .05, .15, [226, 222, 206], 68, 0, 1.5), bloque(u, v, .9, .74, hierro(X, Y, .6), 14)); } },
  tuberias:   { n: 'Tuberías', cat: 'Máquinas', r: [1, .4], d: (u, v, X, Y) => { for (const b of [-.24, 0, .24]) { const q = Math.abs(v - b) / .095; if (q < 1 && Math.abs(u) < .99) return [bronce(X, Y, Math.abs(Math.abs(u + b) - .55) < .05 ? 1.35 : b ? .9 : .7), 16 + Math.sqrt(1 - q * q) * 9 + (Math.abs(Math.abs(u + b) - .55) < .05 ? 4 : 0), 1.7]; } return bloque(Math.abs(u) - .8, v, .05, .38, hierro(X, Y, .6), 10); } },
  automata:   { n: 'Autómata', cat: 'Máquinas', r: [.65, .5], luz: { c: [255, 190, 90], radio: 2, alto: 60, sin: true, f: .4 }, d: (u, v, X, Y) => { const a = Math.abs(u); return apilar(Math.hypot(a - .06, v - .13) < .03 ? [[255, 220, 130], 76, -1] : null, bloque(u, v - .02, .15, .16, bronce(X, Y, 1.2), 66, 1.6), bloque(u, v + .04, .36, .22, hierro(X, Y, 1.1), 48, 1.3), disco(a - .46, v + .02, .15, bronce(X, Y), 44, 12, 1.6), palo(a, v, .48, .05, .42, .38, .08, hierro(X, Y, .9), 34, 5, 1.3)); } },
  tablero:    { n: 'Tablero de control', cat: 'Máquinas', r: [1, .4], luz: { c: [120, 255, 190], radio: 2.4, alto: 50, sin: true, f: .4 }, d: (u, v, X, Y) => { const d = caja(u, v, .98, .38); if (d <= 0) return null; const s = Math.floor(u * 4), a = parte(u * 4) - .5, id = hash(s + 12, 5), r = Math.hypot(a / 4, v + .12); if (id > .5 && r < .09) return r < .07 ? [Math.abs(a / 4 * .8 + v + .12) < .012 ? [150, 30, 30] : [228, 224, 208], 39, 1] : [oro(X, Y), 42, 1.5]; if (id <= .5 && r < .05) return [id > .25 ? [120, 255, 190] : [255, 120, 80], 42, -2]; return palo(u, v, (s + .5) / 4, .08, (s + .5) / 4 + (id - .5) * .1, .25, .025, [200, 190, 176], 44, 4, 1.6) || [tono(hierro(X, Y, .8), d < .04 ? 1.3 : 1), 34, .9]; } },

  craneoG:    { n: 'Cráneo de dragón', cat: 'Restos y marcas', r: [.95, 1.3], d: (u, v, X, Y) => { const a = Math.abs(u), t = .85 + fbm(X * 7, Y * 7) * .3, q = Math.max(1 - Math.hypot(a / .52, (v + .3) / .52), Math.min(.3 - a - Math.max(0, v - .5) * .2, v + .3, 1.18 - v) * 1.6); const cuerno = palo(a, v, .34, -.6, .8, -1.2, .1 - lim(-v - .6) * .09, tono([170, 152, 116], t), 30, 9); if (q <= 0) return cuerno; const ojo = Math.hypot((a - .27) / .13, (v + .08) / .19) < 1, nariz = Math.hypot((a - .1) / .045, (v - .92) / .09) < 1, diente = a > .2 && v > .25 && parte(v * 7) < .45 && q < .14; return ojo || nariz ? [[34, 26, 22], 14] : [diente ? [240, 234, 214] : tono([212, 198, 164], t), 22 + Math.sqrt(q) * 42, .3]; } },
  calaveras:  { n: 'Pila de calaveras', cat: 'Restos y marcas', r: [.65, .6], d: (u, v) => apilar(...[[-.4, .2, .3, .3, 4], [0, .32, .32, -.2, 4], [.4, .18, .3, -.6, 4], [-.3, -.2, .3, .8, 6], [.28, -.22, .3, 2.6, 6], [-.14, .04, .34, .1, 18], [.18, .06, .32, -.4, 17], [.02, -.08, .32, .2, 30]].map(([a, b, s, g, h]) => calavera(u, v, a, b, s, g, h))) },
  tronoHuesos:{ n: 'Trono de huesos', cat: 'Restos y marcas', r: [.8, .75], d: (u, v, X, Y) => apilar(calavera(u, v, 0, -.42, .4, 0, 62), calavera(u, v, -.5, .3, .28, 0, 40), calavera(u, v, .5, .3, .28, 0, 40), ...[-.62, -.4, .4, .62].map((a) => palo(u, v, a * .5, -.3, a * 1.15, -.7, .05, [202, 190, 158], 50, 6)), caja(Math.abs(u) - .5, v, .09, .4) > 0 ? [tono([196, 184, 152], parte(v * 7) < .2 ? .55 : 1), 34] : null, caja(u, v - .06, .42, .4) > 0 ? [tela(X, Y, [70, 20, 34]), 22] : null) },

  arbolF:     { n: 'Árbol feérico', cat: 'Vegetación', r: [1.5, 1.5], luz: { c: [190, 120, 255], radio: 3.6, alto: 90, sin: true, f: .5 }, d: (u, v, X, Y) => { const [p, id] = puntos(X * 3.2, Y * 3.2); return Math.hypot(u, v) < 1.2 && id > .72 && p < .09 ? [[216, 255, 240], 100, -2] : copa(u, v, X, Y, 1.4, [62, 42, 128], [120, 190, 210], 9, 58, .4); } },
  enredFlor:  { n: 'Arco de flores', cat: 'Vegetación', r: [1, .35], d: (u, v, X, Y) => { const [q, id] = hojitas(X * 9, Y * 9), b = Math.abs(v) < .2 + fbm(X * 4, Y * 4) * .16 && Math.abs(u) < .97; return !b ? null : id > .7 && q > .2 ? [[[236, 130, 170], [250, 232, 240], [214, 150, 240]][id * 50 % 3 | 0], 62 + q * 5] : [tono([66, 112, 54], .6 + q * .6), 54 + q * 6]; } },
  coral:      { n: 'Coral', cat: 'Naturaleza', r: [.7, .7], d: (u, v, X, Y) => { const r = Math.hypot(u, v), a = Math.atan2(v, u) + (fbm(X * 4, Y * 4) - .5) * 1.6, n = 5 + Math.floor(r * 9); return r < .68 && Math.abs(parte(a * n / 6.283) - .5) < .27 - r * .12 ? [tono(mezcla([196, 66, 88], [255, 178, 150], r * 1.4), .8 + fbm(X * 14, Y * 14) * .4), 12 + (.7 - r) * 34, .5] : null; } },
  capullo:    { n: 'Capullo', cat: 'Naturaleza', r: [.5, .85], d: (u, v, X, Y) => { const q = 1 - Math.hypot(u / .4, v / .76); return q > 0 ? [tono([204, 200, 186], .62 + Math.abs(parte(v * 6 + u * 2 + fbm(X * 3, Y * 3) * 2) - .5) * .6), 14 + Math.sqrt(q) * 32, .3] : Math.abs(u * v) < .006 + fbm(X * 9, Y * 9) * .006 && Math.hypot(u / .5, v / .85) < 1 ? [[190, 188, 180], 6] : null; } }
});
