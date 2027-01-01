// Terreno de mapas de mundo y región. Corre en un Worker: recibe las casillas pintadas y los ríos
// y devuelve los píxeles. Ciudades, caminos y nombres los dibuja mundo-arte.js encima.
'use strict';

let semilla = 1;
const hash = (x, y) => { let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(semilla, 1442695041)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const suave = t => t * t * (3 - 2 * t);
const lim = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const paso = (a, b, v) => suave(lim((v - a) / (b - a)));
function ruido(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = suave(x - i), v = suave(y - j);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let k = 0; k < o; k++) { s += a * ruido(x, y); x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; a *= .5; } return s / (1 - a * 2); };
/** Ruido con crestas, para cordilleras. */
const crestas = (x, y) => { let s = 0, a = .55, p = 1; for (let k = 0; k < 4; k++) { let n = 1 - Math.abs(ruido(x, y) * 2 - 1); n *= n; s += a * n * p; p = lim(n * 1.6); x = x * 2.1 + 7.7; y = y * 2.1 + 3.1; a *= .5; } return s; };

// ───────── Zonas ─────────
// 0 es mar. El orden coincide con ZONAS de mundo.js.
// a, b, c: suelo oscuro, claro y manchas · arbol: colores de copa · forma: tipo de copa · ralo: árboles
// sueltos aunque no haya bosque · roca: montañas · orilla: playa · tinta: lavado en el estilo pergamino
const arena = [214, 196, 146], ROCA = [[88, 80, 72], [150, 138, 122]];
const ZONAS = [null,
  { a: [92, 124, 52], b: [142, 162, 78], c: [116, 146, 54], arbol: [[46, 84, 38], [66, 102, 44], [86, 112, 50]], forma: 0, ralo: .05, roca: ROCA, nieve: 1, orilla: arena, tinta: [186, 190, 122] }, // 1 pradera
  { a: [206, 170, 106], b: [234, 206, 144], c: [194, 150, 92], arbol: [[104, 120, 62], [128, 132, 70], [90, 110, 60]], forma: 2, ralo: .02, roca: [[150, 108, 70], [206, 164, 112]], nieve: 0, orilla: [232, 210, 156], tinta: [236, 204, 130] }, // 2 desierto
  { a: [206, 217, 228], b: [244, 248, 251], c: [188, 204, 220], arbol: [[56, 84, 76], [74, 102, 92], [46, 72, 68]], forma: 1, ralo: .04, roca: [[104, 112, 124], [168, 176, 186]], nieve: 2, orilla: [214, 224, 232], tinta: [226, 228, 222] }, // 3 nieve
  { a: [66, 80, 50], b: [104, 110, 64], c: [84, 74, 46], arbol: [[46, 66, 40], [64, 82, 46], [78, 88, 52]], forma: 0, ralo: .14, roca: [[70, 72, 60], [118, 118, 96]], nieve: 0, orilla: null, tinta: [158, 168, 118] }, // 4 pantano
  { a: [150, 130, 78], b: [184, 164, 102], c: [132, 128, 72], arbol: [[92, 98, 48], [112, 112, 56], [80, 90, 46]], forma: 0, ralo: .03, roca: ROCA, nieve: 1, orilla: arena, tinta: [214, 194, 132] }, // 5 estepa
  { a: [52, 44, 42], b: [92, 76, 68], c: [72, 54, 46], arbol: [[46, 36, 32], [62, 48, 42], [38, 30, 28]], forma: 4, ralo: .1, roca: [[56, 48, 46], [104, 90, 84]], nieve: 0, orilla: null, tinta: [150, 126, 104] }, // 6 tierra quemada
  { a: [38, 92, 44], b: [72, 128, 52], c: [94, 138, 50], arbol: [[22, 82, 40], [40, 108, 44], [84, 134, 46]], forma: 0, ralo: .3, roca: [[74, 84, 62], [128, 134, 100]], nieve: 0, orilla: [226, 208, 156], tinta: [132, 174, 104] }, // 7 selva
  { a: [186, 148, 72], b: [214, 182, 98], c: [160, 142, 66], arbol: [[104, 116, 44], [126, 130, 54], [92, 104, 42]], forma: 5, ralo: .17, roca: [[140, 104, 70], [190, 152, 106]], nieve: 0, orilla: [226, 200, 142], tinta: [232, 196, 108] }, // 8 sabana
  { a: [42, 36, 38], b: [78, 68, 68], c: [60, 42, 40], arbol: [[40, 30, 28], [54, 42, 38], [34, 28, 28]], forma: 4, ralo: .03, roca: [[44, 38, 40], [98, 84, 82]], nieve: 0, orilla: null, tinta: [158, 112, 92] }, // 9 volcánica
  { a: [168, 204, 226], b: [226, 242, 250], c: [140, 186, 216], arbol: [[120, 160, 180], [150, 188, 204], [180, 210, 222]], forma: 1, ralo: 0, roca: [[112, 146, 176], [196, 220, 236]], nieve: 2, orilla: null, tinta: [198, 218, 224] }, // 10 glaciar
  { a: [164, 82, 48], b: [210, 126, 74], c: [232, 168, 110], arbol: [[104, 108, 58], [122, 116, 60], [88, 96, 54]], forma: 2, ralo: .03, roca: [[138, 66, 42], [214, 134, 84]], nieve: 0, orilla: [222, 160, 108], tinta: [224, 150, 104] }, // 11 cañón rojo
  { a: [44, 110, 88], b: [92, 152, 110], c: [126, 130, 168], arbol: [[34, 122, 104], [90, 96, 170], [168, 98, 168]], forma: 0, ralo: .14, roca: [[78, 88, 104], [150, 158, 174]], nieve: 1, orilla: [206, 204, 178], tinta: [150, 190, 172] }, // 12 bosque encantado
  { a: [50, 42, 62], b: [82, 70, 94], c: [62, 76, 72], arbol: [[40, 30, 50], [58, 44, 68], [30, 26, 40]], forma: 4, ralo: .2, roca: [[46, 40, 56], [100, 88, 116]], nieve: 0, orilla: null, tinta: [150, 130, 156] }, // 13 tierras sombrías
  { a: [88, 72, 92], b: [126, 110, 112], c: [84, 112, 92], arbol: [[196, 74, 72], [202, 138, 82], [128, 92, 182]], forma: 3, ralo: .16, roca: [[84, 74, 88], [144, 130, 142]], nieve: 0, orilla: null, tinta: [196, 166, 176] }, // 14 bosque de hongos
  { a: [222, 216, 206], b: [248, 244, 236], c: [226, 196, 190], arbol: [[140, 130, 90], [150, 140, 100], [130, 120, 84]], forma: 2, ralo: 0, roca: [[150, 140, 130], [212, 202, 190]], nieve: 0, orilla: [238, 232, 220], tinta: [238, 226, 206] }, // 15 salar
  { a: [142, 122, 58], b: [178, 148, 74], c: [188, 112, 52], arbol: [[190, 82, 34], [216, 138, 40], [156, 52, 36]], forma: 0, ralo: .12, roca: ROCA, nieve: 1, orilla: arena, tinta: [226, 172, 102] }, // 16 bosque otoñal
  { a: [82, 104, 72], b: [124, 138, 98], c: [150, 156, 130], arbol: [[30, 66, 54], [44, 84, 62], [58, 96, 72]], forma: 1, ralo: .14, roca: [[88, 90, 92], [152, 154, 154]], nieve: 2, orilla: [180, 176, 156], tinta: [170, 186, 152] }, // 17 taiga
  { a: [108, 104, 68], b: [146, 138, 92], c: [148, 92, 134], arbol: [[62, 84, 48], [78, 98, 56], [94, 80, 92]], forma: 0, ralo: .03, roca: ROCA, nieve: 1, orilla: [190, 180, 150], tinta: [202, 168, 176] }, // 18 brezal
  { a: [126, 146, 60], b: [170, 174, 84], c: [210, 184, 90], arbol: [[56, 92, 42], [72, 108, 46], [88, 116, 52]], forma: 0, ralo: .04, roca: ROCA, nieve: 1, orilla: arena, tinta: [222, 206, 122] }, // 19 campos de cultivo
  { a: [236, 218, 172], b: [250, 240, 208], c: [150, 178, 92], arbol: [[56, 128, 58], [82, 150, 62], [44, 112, 60]], forma: 2, ralo: .13, roca: [[130, 124, 108], [190, 182, 160]], nieve: 0, orilla: [248, 236, 202], tinta: [240, 224, 168] }, // 20 costa tropical
  { a: [92, 90, 128], b: [142, 138, 176], c: [110, 160, 182], arbol: [[120, 110, 180], [90, 160, 196], [170, 120, 190]], forma: 6, ralo: 0, roca: [[90, 84, 130], [170, 164, 214]], nieve: 0, orilla: null, tinta: [184, 180, 210] }, // 21 campo de cristales
  { a: [110, 140, 70], b: [156, 176, 96], c: [214, 150, 170], arbol: [[214, 112, 148], [242, 166, 190], [250, 206, 220]], forma: 0, ralo: .12, roca: ROCA, nieve: 1, orilla: arena, tinta: [232, 178, 192] }, // 22 cerezos
  { a: [104, 96, 142], b: [142, 128, 184], c: [110, 138, 84], arbol: [[70, 96, 56], [90, 112, 66], [128, 104, 168]], forma: 0, ralo: .03, roca: ROCA, nieve: 1, orilla: arena, tinta: [188, 170, 212] }, // 23 lavanda
  { a: [104, 100, 98], b: [150, 146, 142], c: [82, 74, 72], arbol: [[62, 56, 54], [80, 72, 68], [50, 46, 46]], forma: 4, ralo: .09, roca: [[78, 74, 76], [142, 136, 134]], nieve: 0, orilla: null, tinta: [180, 172, 164] }, // 24 ceniza
  { a: [84, 126, 58], b: [142, 176, 84], c: [180, 190, 100], arbol: [[110, 158, 58], [146, 182, 66], [84, 136, 50]], forma: 5, ralo: .28, roca: [[84, 100, 72], [146, 156, 118]], nieve: 0, orilla: arena, tinta: [180, 202, 130] }, // 25 bambusal
  { a: [58, 92, 58], b: [104, 128, 72], c: [70, 96, 84], arbol: [[34, 84, 44], [52, 104, 50], [74, 118, 52]], forma: 0, ralo: .36, roca: [[70, 80, 64], [124, 130, 104]], nieve: 0, orilla: null, tinta: [140, 176, 136] }, // 26 manglar
  { a: [96, 142, 62], b: [148, 182, 88], c: [124, 166, 70], arbol: [[60, 104, 46], [84, 126, 52], [104, 140, 60]], forma: 0, ralo: .05, roca: ROCA, nieve: 1, orilla: arena, tinta: [206, 210, 140] }, // 27 pradera florida
  { a: [58, 40, 66], b: [96, 62, 92], c: [74, 92, 44], arbol: [[74, 36, 74], [100, 48, 86], [48, 60, 36]], forma: 4, ralo: .18, roca: [[52, 38, 60], [112, 84, 116]], nieve: 0, orilla: null, tinta: [172, 126, 160] }, // 28 tierra corrupta
  { a: [128, 124, 92], b: [172, 166, 130], c: [154, 104, 72], arbol: [[84, 96, 66], [100, 108, 74], [70, 86, 62]], forma: 1, ralo: .015, roca: ROCA, nieve: 2, orilla: [180, 180, 164], tinta: [208, 204, 180] } // 29 tundra
];
const PETALOS = [[236, 96, 110], [250, 214, 84], [246, 240, 248], [170, 116, 214], [244, 150, 74]];
/** En invierno los árboles de hoja quedan pelados y toda montaña tiene nieve. */
const INVIERNO = ZONAS.map((z) => z && { ...z, forma: z.forma === 0 ? 4 : z.forma, arbol: z.forma === 0 ? [[92, 80, 72], [112, 98, 88], [78, 70, 66]] : z.arbol, nieve: 2, orilla: z.orilla && z.orilla.map((v, i) => v * .35 + [226, 233, 240][i] * .65) });
/** Estilos dibujados sobre papel: el relieve y los árboles los ilustra mundo-arte.js. */
const PAPEL = ['pergamino', 'tinta', 'acuarela'];
const NZ = ZONAS.length - 1, zona = b => b > NZ ? 1 : b;

function desenfocar(src, w, h, r) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += src[y * w + lim(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[y * w + x] = s / n; s += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[lim(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return o;
}
/** Valor interpolado de un campo de casillas (centros en i + 0.5). */
function campo(a, cols, filas, x, y) {
  x = lim(x - .5, 0, cols - 1.001); y = lim(y - .5, 0, filas - 1.001);
  const i = x | 0, j = y | 0, u = x - i, v = y - j, n = j * cols + i;
  return (a[n] * (1 - u) + a[n + 1] * u) * (1 - v) + (a[n + cols] * (1 - u) + a[n + cols + 1] * u) * v;
}
/** Retorcido suave de los ríos, para que no se vean rectos. */
const torcer = (x, y) => [x + (fbm(x * .35, y * .35) - .5) * 1.6, y + (fbm(x * .35 + 31, y * .35) - .5) * 1.6];

// Voronoi: deja en V1 y V2 las distancias a los dos puntos más cercanos y en VI el número del primero.
let V1 = 0, V2 = 0, VI = 0, VX = 0, VY = 0;
function voronoi(x, y) {
  const ci = Math.floor(x), cj = Math.floor(y); let d1 = 9, d2 = 9, a1 = 0, b1 = 0;
  for (let b = cj - 1; b <= cj + 1; b++) for (let a = ci - 1; a <= ci + 1; a++) {
    const dx = a + .1 + hash(a, b) * .8 - x, dy = b + .1 + hash(b + 91, a) * .8 - y, d = dx * dx + dy * dy;
    if (d < d1) { d2 = d1; d1 = d; a1 = a; b1 = b; VX = dx; VY = dy; } else if (d < d2) d2 = d;
  }
  V1 = Math.sqrt(d1); V2 = Math.sqrt(d2); VI = hash(a1 + 31, b1 + 57);
}
/** Gema de cinco caras: distancia al centro medida contra cada cara. FC queda con el brillo de la cara. */
let FC = 1;
function gema(dx, dy, giro) {
  const c = Math.PI * 2 / 5, a = Math.atan2(dy, dx) + giro + 20, cara = Math.floor(a / c);
  FC = .74 + (cara * 7 % 5) * .13; return Math.sqrt(dx * dx + dy * dy) * Math.cos(a - cara * c - c / 2) * 1.15;
}
/** Picos sueltos: el cono más alto de los cercanos. PD y PI quedan con la distancia al centro y su número. */
let PD = 0, PI = 0;
function picos(x, y) {
  const ci = Math.floor(x), cj = Math.floor(y); let m = 0;
  for (let b = cj - 1; b <= cj + 1; b++) for (let a = ci - 1; a <= ci + 1; a++) {
    const dx = a + .15 + hash(a + 17, b) * .7 - x, dy = b + .15 + hash(b, a + 53) * .7 - y, id = hash(a + 5, b + 77), d = Math.sqrt(dx * dx + dy * dy);
    const v = (.62 + id * .5) * (1 - d / .98);
    if (v > m) { m = v; PD = d; PI = id; }
  }
  return m;
}

/** Distancia (en píxeles) de cada píxel a la línea de costa. */
function distancias(agua, W, H) {
  const d = new Float32Array(W * H).fill(1e6), D = 1.4142;
  for (let y = 0, n = 0; y < H; y++) for (let x = 0; x < W; x++, n++) {
    const a = agua[n];
    if ((x && agua[n - 1] !== a) || (x + 1 < W && agua[n + 1] !== a) || (y && agua[n - W] !== a) || (y + 1 < H && agua[n + W] !== a)) d[n] = .5;
  }
  for (let y = 0, n = 0; y < H; y++) for (let x = 0; x < W; x++, n++) {
    let v = d[n];
    if (x && d[n - 1] + 1 < v) v = d[n - 1] + 1;
    if (y) { if (d[n - W] + 1 < v) v = d[n - W] + 1; if (x && d[n - W - 1] + D < v) v = d[n - W - 1] + D; if (x + 1 < W && d[n - W + 1] + D < v) v = d[n - W + 1] + D; }
    d[n] = v;
  }
  for (let y = H - 1, n = W * H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--, n--) {
    let v = d[n];
    if (x + 1 < W && d[n + 1] + 1 < v) v = d[n + 1] + 1;
    if (y + 1 < H) { if (d[n + W] + 1 < v) v = d[n + W] + 1; if (x + 1 < W && d[n + W + 1] + D < v) v = d[n + W + 1] + D; if (x && d[n + W - 1] + D < v) v = d[n + W - 1] + D; }
    d[n] = v;
  }
  return d;
}

const CULTIVO = [[196, 176, 84], [128, 150, 62], [214, 192, 106], [148, 118, 70], [98, 132, 56]];

function dibujar(plan, S) {
  semilla = plan.semilla || 1;
  const { cols, filas, relieve, bosque } = plan, bioma = Uint8Array.from(plan.bioma, zona);
  const W = Math.round(cols * S), H = Math.round(filas * S), N = W * H, q = S / 8;
  const noche = plan.estilo === 'nocturno', helado = plan.estilo === 'invierno', Z = helado ? INVIERNO : ZONAS;
  const mascara = (fn) => Float32Array.from(bioma, (b, n) => b && fn(b, n) ? 1 : 0);
  const tierra = mascara(() => true), lejos = desenfocar(desenfocar(tierra, cols, filas, 6), cols, filas, 6);
  const alza = desenfocar(mascara((b, n) => relieve[n] === 2), cols, filas, 2);
  const loma = desenfocar(mascara((b, n) => relieve[n] === 1), cols, filas, 2);
  const monte = desenfocar(mascara((b, n) => bosque[n]), cols, filas, 1);
  const frio = desenfocar(mascara((b) => b === 3 || b === 10), cols, filas, 5);
  const calido = desenfocar(mascara((b) => b === 20 || b === 7 || b === 2), cols, filas, 5);
  const turbio = desenfocar(mascara((b) => b === 13 || b === 9 || b === 4 || b === 6 || b === 28), cols, filas, 4);

  // Los ruidos lentos se calculan cada media casilla y después se interpolan.
  const rw = cols * 2 + 2, rh = filas * 2 + 2, R = new Float32Array(rw * rh * 5);
  for (let j = 0, k = 0; j < rh; j++) for (let i = 0; i < rw; i++, k += 5) {
    const x = i / 2, y = j / 2;
    R[k] = (fbm(x * .16, y * .16) - .5) * 5 + (fbm(x * .7, y * .7, 2) - .5) * 1.6;
    R[k + 1] = (fbm(x * .16 + 40, y * .16) - .5) * 5 + (fbm(x * .7 + 40, y * .7, 2) - .5) * 1.6;
    R[k + 2] = (fbm(x * .45, y * .45, 2) - .5) * 3;
    R[k + 3] = (fbm(x * .45 + 9, y * .45, 2) - .5) * 3;
    R[k + 4] = fbm(x * .3 + 70, y * .3, 3);
  }
  // donde hay una forma artificial no se retuerce el terreno: así los bordes quedan derechos
  const RECTO = plan.recto?.length === cols * filas && plan.recto.some((v) => v) ? desenfocar(Float32Array.from(plan.recto), cols, filas, 3).map((v) => Math.min(1, v * 5)) : null;
  let r0 = 0, r1 = 0, r2 = 0, r3 = 0, r4 = 0, tal = 1;
  const lento = (x, y) => {
    const X = x * 2, Y = y * 2, i = X | 0, j = Y | 0, u = X - i, v = Y - j, k = (j * rw + i) * 5, d = rw * 5;
    const a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, e = u * v;
    r0 = R[k] * a + R[k + 5] * b + R[k + d] * c + R[k + d + 5] * e;
    r1 = R[k + 1] * a + R[k + 6] * b + R[k + d + 1] * c + R[k + d + 6] * e;
    r2 = R[k + 2] * a + R[k + 7] * b + R[k + d + 2] * c + R[k + d + 7] * e;
    r3 = R[k + 3] * a + R[k + 8] * b + R[k + d + 3] * c + R[k + d + 8] * e;
    r4 = R[k + 4] * a + R[k + 9] * b + R[k + d + 4] * c + R[k + d + 9] * e;
    if (RECTO) { tal = 1 - campo(RECTO, cols, filas, x, y); r0 *= tal; r1 *= tal; r2 *= tal; r3 *= tal; }
  };

  // 1. qué es agua y qué es tierra
  const agua = new Uint8Array(N);
  for (let py = 0, n = 0; py < H; py++) for (let px = 0; px < W; px++, n++) {
    const x = px / S, y = py / S; lento(x, y);
    let t = campo(tierra, cols, filas, x + r0, y + r1);
    if (t > .3 && t < .7) t += (fbm(x * 1.7, y * 1.7) - .5) * .35 * tal;
    if (t <= .5) agua[n] = 1;
  }
  const dist = distancias(agua, W, H);

  // 2. ríos: se ensanchan desde el nacimiento hasta la desembocadura. 1 en el centro, 0 en la orilla.
  const rio = new Float32Array(N);
  for (const r of plan.rios) {
    let largo = 0; const pts = [];
    for (let i = 1; i < r.length; i++) {
      const [ax, ay] = r[i - 1], [bx, by] = r[i], d = Math.hypot(bx - ax, by - ay), pasos = Math.ceil(d * 4) || 1;
      for (let s = 0; s < pasos; s++) pts.push([ax + (bx - ax) * s / pasos, ay + (by - ay) * s / pasos, largo + d * s / pasos]);
      largo += d;
    }
    for (const [x, y, l] of pts) {
      const [tx, ty] = torcer(x, y), radio = (.2 + .46 * (l / (largo || 1))) * S, cx = tx * S, cy = ty * S;
      for (let py = Math.max(0, Math.floor(cy - radio)); py <= Math.min(H - 1, Math.ceil(cy + radio)); py++)
        for (let px = Math.max(0, Math.floor(cx - radio)); px <= Math.min(W - 1, Math.ceil(cx + radio)); px++) {
          const v = 1 - Math.hypot(px - cx, py - cy) / radio, n = py * W + px;
          if (v > rio[n]) rio[n] = v;
        }
    }
  }

  const img = new Uint8ClampedArray(N * 4);
  // pesos de las cuatro casillas vecinas: dejan el color mezclado en mr, mg, mb y la zona dominante en dom
  let dom = 1, fuerza = 1, mr = 0, mg = 0, mb = 0;
  const mezclarZonas = (gx, gy, deColor) => {
    gx = lim(gx - .5, 0, cols - 1.001); gy = lim(gy - .5, 0, filas - 1.001);
    const i = gx | 0, j = gy | 0, u = gx - i, v = gy - j, n = j * cols + i; let peso = 0, mejor = 0; mr = mg = mb = 0; dom = 1;
    { const t = bioma[n]; if (t && t === bioma[n + 1] && t === bioma[n + cols] && t === bioma[n + cols + 1]) { dom = t; fuerza = 1; deColor(Z[t], 1); return; } }
    for (let k = 0; k < 4; k++) {
      const tipo = bioma[n + (k & 1) + (k >> 1) * cols], p = (k & 1 ? u : 1 - u) * (k >> 1 ? v : 1 - v);
      if (!tipo) continue;
      deColor(Z[tipo], p); peso += p;
      if (p > mejor) { mejor = p; dom = tipo; }
    }
    if (!peso) { dom = 1; for (let r = 1; r < 5 && !peso; r++) for (const d of [r, -r, r * cols, -r * cols]) { const b = bioma[n + d]; if (b) { dom = b; break; } } deColor(Z[dom], 1); peso = 1; mejor = 1; }
    mr /= peso; mg /= peso; mb /= peso; fuerza = paso(.3, .62, mejor / peso);
  };

  if (PAPEL.includes(plan.estilo)) { ({ pergamino, tinta: tintaAntigua, acuarela })[plan.estilo](); return { img, W, H }; }

  // 3. color y altura de la tierra
  const alto = new Float32Array(N), color = new Float32Array(N * 3), zonas = new Uint8Array(N);
  const gw = Math.ceil(W / 4) + 1, gh = Math.ceil(H / 4) + 1, brillo = [0, 1, 2].map(() => new Float32Array(gw * gh)), propio = new Float32Array(N);
  let hayBrillo = false, pm = 0, pg = 0, r = 0, v = 0, b = 0;
  const tenir = (R2, G2, B2, k) => { r += (R2 - r) * k; v += (G2 - v) * k; b += (B2 - b) * k; };
  const suelo = (z, p) => {
    const m = pm, k = pg, e = 1 - k;
    mr += ((z.a[0] + (z.b[0] - z.a[0]) * m) * e + z.c[0] * k) * p;
    mg += ((z.a[1] + (z.b[1] - z.a[1]) * m) * e + z.c[1] * k) * p;
    mb += ((z.a[2] + (z.b[2] - z.a[2]) * m) * e + z.c[2] * k) * p;
  };
  for (let py = 0, n = 0; py < H; py++) for (let px = 0; px < W; px++, n++) {
    if (agua[n]) continue;
    const x = px / S, y = py / S; lento(x, y);
    const wx = x + r0, wy = y + r1, m0 = r4, grano = fbm(x * 3.1, y * 3.1, 3), fino = hash(px, py), medio = ruido(x * 1.1 + 5, y * 1.1);
    pm = lim(m0 * 1.3 - .35 + medio * .4); pg = paso(.56, .74, m0 * .55 + medio * .25 + grano * .25) * .55;
    mezclarZonas(wx + r2 + (grano - .5) * 1.5, wy + r3 + (medio - .5), suelo);
    const z = Z[dom], g = .82 + grano * .3 + fino * .06;
    let er = 0, eg = 0, eb = 0; r = mr * g; v = mg * g; b = mb * g;
    zonas[n] = dom;
    const al = campo(alza, cols, filas, wx, wy), lo = campo(loma, cols, filas, wx, wy), interior = campo(lejos, cols, filas, wx, wy), bq = campo(monte, cols, filas, wx, wy), d = dist[n] / S;
    let h = paso(0, 1.4, d) * 1.6 + paso(.5, 1, interior) * 3 + m0 * 3 + grano * .9, sinArbol = false;
    const f = fuerza * (1 - paso(.2, .5, al));

    // textura propia de cada zona
    if (f > 0) switch (dom) {
      case 1: case 5: case 18: { const t = ruido(x * 7, y * 5); if (t > .7) { h += .5 * f; const k = (t - .7) * 1.1 * f; tenir(z.a[0] * .8, z.a[1] * .8, z.a[2] * .8, k); } if (dom === 18 && grano > .56) tenir(168, 98, 150, .45 * f); break; }
      case 2: case 20: { const o = x * .55 + y * .95 + m0 * 7 + medio * .5, u = o - Math.floor(o), duna = u < .72 ? u / .72 : (1 - u) / .28; h += duna * (dom === 2 ? 2.7 : 1) * f * (.4 + m0); break; }
      case 3: h += ruido(x * .8 + y * .3, y * .9 - x * .3) * 2.6 * f; break;
      case 4: case 26: { const p = fbm(x * .62 + 20, y * .8, 3), k = paso(.5, .535, p) * f; if (k > 0) { tenir(50 + grano * 34, 86 + grano * 40, 84 + grano * 22, k); h -= k * 1.6; if (k > .6) { sinArbol = true; if (grano > .6) tenir(112, 138, 62, .6); } } break; }
      case 6: case 9: case 13: {
        voronoi(x * .5 + grano * .5, y * .5 + medio * .4); const e = V2 - V1, calor = paso(dom === 9 ? .4 : .52, .66, m0 * .6 + medio * .4);
        const grieta = 1 - paso(.02, dom === 9 ? .15 : .1, e);
        h += (VI * 1.6 - grieta * 1.8) * f; tenir(18, 12, 14, grieta * .75 * f);
        if (calor > 0 && grieta > .25) {
          const k = calor * paso(.25, .9, grieta) * f;
          if (dom === 13) { eb = 190 * k; er = 110 * k; eg = 30 * k; } else { const w = dom === 9 ? 1 : .55; er = 255 * k * w; eg = (70 + 130 * k * k) * k * w; eb = 20 * k * w; }
        }
        if (dom === 9) { const lago = paso(.62, .67, m0 + medio * .06) * f; if (lago > 0) { const t = .55 + grano * .7; er = Math.max(er, 250 * lago); eg = Math.max(eg, 110 * t * lago); eb = Math.max(eb, 24 * lago); h -= lago * 2; sinArbol = true; } }
        break;
      }
      case 10: { voronoi(x * .42 + medio * .5, y * .3 + grano * .3); const k = (1 - paso(.01, .11, V2 - V1)) * f; h += (VI * 3.4 - k * 3) * f; tenir(52, 118, 168, k * .7); break; }
      case 11: {
        const e = fbm(x * .15 + 3, y * .15, 3) * 9 + (grano - .5) * .5, piso = Math.floor(e), u = e - piso, t = piso + paso(.78, 1, u); h += t * 5 * f;
        const banda = Math.sin(t * 2.4); tenir(banda > 0 ? 236 : 128, banda > 0 ? 176 : 58, banda > 0 ? 118 : 38, Math.abs(banda) * .3 * f); if (u > .78) tenir(112, 50, 34, .5 * f);
        break;
      }
      case 12: case 14: { if (fino > .5) { const cx = Math.floor(x * 1.7), cy = Math.floor(y * 1.7), id = hash(cx + 7, cy); if (id > .72) { const u = x * 1.7 - cx - .5, w = y * 1.7 - cy - .5, k = 1 - Math.hypot(u, w) / .2; if (k > 0) { if (dom === 12) { er = 110 * k; eg = 240 * k; eb = 220 * k; } else { er = 120 * k; eg = 250 * k; eb = 150 * k; } } } } break; }
      case 15: { voronoi(x * 1.05 + medio * .25, y * 1.05 + grano * .2); const k = (1 - paso(.03, .13, V2 - V1)) * f; h += k * .9; tenir(188, 172, 160, k * .6); const s = paso(.56, .6, m0 + medio * .08) * f; if (s > 0) tenir(VI > .5 ? 150 : 214, VI > .5 ? 212 : 162, VI > .5 ? 210 : 168, s * .7); break; }
      case 19: {
        voronoi(x * .34, y * .34); const id = VI, seto = (1 - paso(.03, .07, V2 - V1)) * f, c = CULTIVO[id * 5 | 0], an = Math.floor(id * 37) * .7, s = Math.sin((x * Math.cos(an) + y * Math.sin(an)) * 9.5);
        tenir(c[0] * g, c[1] * g, c[2] * g, .8 * f); h += s * .28 * f; tenir(c[0] * .7, c[1] * .72, c[2] * .6, (s > 0 ? .3 : 0) * f); if (seto > 0) { tenir(62, 88, 42, seto * .85); h += seto * 1.7; }
        break;
      }
      case 27: { const cx = Math.floor(x * 3.4), cy = Math.floor(y * 3.4), id = hash(cx + 17, cy); if (id > .97 - paso(.35, .7, m0 * .5 + medio * .5) * .5) { const k = 1 - Math.hypot(x * 3.4 - cx - .5, y * 3.4 - cy - .5) / .44; if (k > 0) { const c = PETALOS[(hash(Math.floor(x * .35), Math.floor(y * .35)) * 3 + id * 97 % 1 * 2.99) % 5 | 0]; tenir(c[0], c[1], c[2], Math.min(1, k * 2.4) * .9 * f); h += .4 * f; } } break; }
      case 28: { // charcos que brillan y venas oscuras
        voronoi(x * .6 + grano * .6, y * .6 + medio * .5); const vena = (1 - paso(.02, .12, V2 - V1)) * f, charco = paso(.56, .61, fbm(x * .5 + 60, y * .6, 3)) * f; h += (VI - vena * 1.4) * f; tenir(34, 16, 40, vena * .8);
        if (charco > 0) { const s = .55 + grano * .7; er = 110 * s * charco; eg = 205 * s * charco; eb = 50 * charco; h -= charco * 1.6; sinArbol = true; }
        break;
      }
      case 29: { const nieve = paso(.54, .6, fbm(x * .5 + 12, y * .55, 3)) * f, charca = paso(.64, .67, fbm(x * .7 + 90, y * .8, 3)) * f; tenir(238, 243, 247, nieve * .9); h += nieve * .8; if (charca > 0) { tenir(96, 136, 156, charca); h -= charca; sinArbol = true; } break; }
      case 21: {
        voronoi(x * .8 + 4, y * .8); if (VI > .5) { const k = lim(1 - gema(VX, VY, VI * 9) / (.22 + VI * .3)) * f; if (k > 0) { h += k * 9 * VI; const t = VI > .75; tenir((t ? 186 : 116) * FC, (t ? 136 : 204) * FC, 244 * FC, Math.min(1, k * 6)); const e = k * k * .5; er = (t ? 150 : 50) * e; eg = (t ? 70 : 150) * e; eb = 210 * e; sinArbol = true; } }
        break;
      }
    }

    // manto de nieve: deja ver algo del suelo y respeta la lava
    if (helado && dom !== 3 && dom !== 10) tenir(226 + grano * 20, 236 + grano * 14, 250, (dom === 9 ? .3 : .78 + .2 * paso(.25, .55, m0 * .6 + medio * .4)) * (er + eg + eb > 12 ? .2 : 1));
    if (lo > .01) { h += lo * fbm(x * .42, y * .42, 3) * 14; tenir(z.roca[1][0], z.roca[1][1], z.roca[1][2], lo * .14); }
    if (al > .01) {
      const k = paso(.02, .7, al), ox = wx * .25 + (grano - .5) * .12, oy = wy * .25 + (medio - .5) * .12;
      const cr = crestas(wx * .23, wy * .23); let p = picos(ox, oy), lava = 0;
      if (dom === 11) { const e = (p * .8 + cr * .3) * 6, c = Math.floor(e); p = (c + paso(.65, 1, e - c)) / 6; }
      else if (dom === 9 && PI > .45 && PD < .17) { lava = paso(.17, .09, PD); p -= (.17 - PD) * 2.4; }
      h += k * (3 + p * 34 + cr * 15);
      const roca = paso(.1, .42, al * (.45 + cr + p * .5)), [o, c] = z.roca, w = lim(grano * .8 + cr * .25);
      tenir(o[0] + (c[0] - o[0]) * w, o[1] + (c[1] - o[1]) * w, o[2] + (c[2] - o[2]) * w, roca);
      if (dom === 11) { const s = Math.sin(h * 1.25); tenir(s > 0 ? 238 : 120, s > 0 ? 176 : 54, s > 0 ? 120 : 38, Math.abs(s) * .28 * roca); }
      if (z.nieve) { const c0 = z.nieve === 2 ? 17 : 33, s = paso(c0, c0 + 7, h + (grano - .5) * 11) * k; tenir(242, 246, 250, s); }
      if (lava > 0) { er = 255 * lava; eg = 120 * lava; eb = 30 * lava; }
    }

    // árboles: copas sueltas, más juntas cuanto más bosque hay
    const dens = Math.max(bq * 1.3, z.ralo * fuerza * (.15 + 2 * paso(.4, .68, m0 * .6 + medio * .4)));
    if (dens > .03 && al < .42 && !sinArbol && d > .5) {
      const esc = z.forma === 1 ? 1.45 : z.forma === 3 ? 1 : 1.2, ax = x * esc, ay = y * esc, ci = Math.floor(ax), cj = Math.floor(ay); let copa = 0, id = 0, tx = 0, ty = 0, cara = 1;
      for (let bb = cj - 1; bb <= cj + 1; bb++) for (let aa = ci - 1; aa <= ci + 1; aa++) {
        const e = hash(aa + 31, bb + 57); if (e >= dens) continue;
        const dx = aa + .12 + hash(aa, bb) * .76 - ax, dy = bb + .12 + hash(bb + 91, aa) * .76 - ay, i2 = hash(aa + 3, bb + 11);
        let rr = .52 + i2 * .32;
        if (z.forma === 2) rr *= .5 + .6 * Math.abs(Math.cos(Math.atan2(dy, dx) * 3.5 + i2 * 6)); else if (z.forma === 4) rr *= .22 + .85 * Math.abs(Math.cos(Math.atan2(dy, dx) * 2.5 + i2 * 6)) ** 5;
        const c = 1 - (z.forma === 6 ? gema(dx, dy, i2 * 9) : Math.sqrt(dx * dx + dy * dy)) / rr;
        if (c > copa) { copa = c; cara = FC; id = i2; tx = dx; ty = dy; }
      }
      if (copa > 0) {
        const c = z.arbol[id * 2.999 | 0], k = .74 + (id * 7 % 1) * .34 + (grano - .5) * (z.forma === 3 ? .15 : .75) + (fino - .5) * .12, borde = .62 + .38 * paso(0, .35, copa);
        r = c[0] * k * borde; v = c[1] * k * borde; b = c[2] * k * borde; er = eg = eb = 0;
        if (z.forma === 1) { h += copa * 7.5; if (z.nieve === 2 && dom !== 17 && copa > .3 + grano * .3) tenir(232, 240, 246, .75); }
        else if (z.forma === 3) { h += Math.sqrt(1 - (1 - copa) ** 2) * 5.5; const s = ruido(tx * 6 + id * 50, ty * 6); if (s > .72) tenir(248, 236, 214, .8); }
        else if (z.forma === 6) { h += copa * 8; r *= cara * 1.15; v *= cara * 1.15; b *= cara * 1.15; }
        else if (z.forma === 5) h += Math.min(copa * 9, 3.2); else if (z.forma === 2 || z.forma === 4) h += 1.2 + copa * 3; else h += Math.sqrt(copa) * 5 + grano;
        if (helado && z.forma !== 1 && copa > .25 + grano * .35) tenir(236, 242, 248, .6);
      } else if (bq > .1) { const c = z.arbol[0]; tenir(c[0] * .8, c[1] * .8, c[2] * .8, (helado ? .2 : .45) * bq); }
    }
    // playa: arena seca y una franja húmeda contra el agua
    if (z.orilla && al < .25) { const ancho = .55 + medio * .9, k = 1 - paso(ancho * .6, ancho, d); if (k > 0) { const s = (.9 + grano * .18) * (d < .22 ? .84 : 1); tenir(z.orilla[0] * s, z.orilla[1] * s, z.orilla[2] * s, k); h *= 1 - k * .7; er = eg = eb = 0; } }
    else if (d < .3) tenir(r * .6, v * .6, b * .6, .6);

    // ríos
    if (rio[n] > 0) {
      const k = paso(0, .3, rio[n]), hondo = paso(.2, .9, rio[n]); er = eg = eb = 0;
      if (dom === 9) { er = 255 * k; eg = (80 + 110 * hondo) * k; eb = 25 * k; tenir(60, 30, 24, k); }
      else if (helado || dom === 10 || dom === 3) tenir(150 - hondo * 40, 196 - hondo * 30, 222 - hondo * 16, k);
      else if (dom === 13) tenir(54, 50, 84, k); else if (dom === 28) tenir(92, 128, 52, k); else if (dom === 4) tenir(58, 84, 74, k);
      else tenir(74 - hondo * 30, 140 - hondo * 36, 158 - hondo * 22, k);
      h = h * (1 - k * .55) - k * 1.2;
    }
    alto[n] = h * q;
    color[n * 3] = r; color[n * 3 + 1] = v; color[n * 3 + 2] = b;
    if (er + eg + eb > 12) {
      hayBrillo = true; const o = n * 4, k = Math.floor(py / H * (gh - 1)) * gw + Math.floor(px / W * (gw - 1));
      img[o] = er; img[o + 1] = eg; img[o + 2] = eb; propio[n] = Math.min(1, Math.max(er, eg, eb) / 200);
      const s = 16 * q * q || 1; brillo[0][k] += er / s; brillo[1][k] += eg / s; brillo[2][k] += eb / s;
    }
  }
  if (hayBrillo) for (let k = 0; k < 3; k++) brillo[k] = desenfocar(desenfocar(brillo[k], gw, gh, Math.max(1, Math.round(1.5 * q))), gw, gh, Math.max(1, Math.round(1.5 * q)));

  // 4. luz, sombras y agua
  const fondo0 = (x, y) => helado ? fbm(x * .13 + 31, y * .13, 2) : 0;
  const medioAlto = desenfocar(alto, W, H, Math.round(5 * q)), sombraPaso = Math.max(1, 2 * q);
  for (let py = 0, n = 0; py < H; py++) for (let px = 0; px < W; px++, n++) {
    const o = n * 4, x = px / S, y = py / S;
    if (agua[n]) {
      const d = dist[n] / S, f = campo(lejos, cols, filas, x, y), fr = Math.max(campo(frio, cols, filas, x, y), helado ? .34 * (1 - paso(.5, 4.5, d + (fondo0(x, y) - .5) * 7)) + .06 : 0), ca = campo(calido, cols, filas, x, y), tu = campo(turbio, cols, filas, x, y);
      const fondo = fbm(x * .11 + 9, y * .11, 3), grano = fbm(x * .9, y * 2.1, 3), dd = d + (fondo - .5) * 2.4;
      const prof = lim(f * 2.2 + (fondo - .5) * .3), bajo = 1 - paso(0, 4.6, dd), orilla = 1 - paso(0, 1.5, d + (grano - .5) * .8);
      r = 17 + prof * 18; v = 44 + prof * 38; b = 76 + prof * 36;
      r += (52 + ca * 26 - r) * bajo * .75; v += (128 + ca * 60 - v) * bajo * .75; b += (146 + ca * 34 - b) * bajo * .75;
      r += (122 - r) * orilla * .6; v += (188 - v) * orilla * .6; b += (180 - b) * orilla * .6;
      if (fr > .03) { const k = Math.min(.5, fr * 1.3); r += (128 - r) * k; v += (172 - v) * k; b += (196 - b) * k; }
      if (tu > .04) { const k = Math.min(.55, tu * 1.4); r += (46 - r) * k; v += (54 - v) * k; b += (58 - b) * k; }
      const ola = (grano - .5) * 20 + (ruido(x * 3.2 + grano * 2, y * 7) - .5) * 9; r += ola * .8; v += ola; b += ola;
      const chispa = ruido(x * 2.2 + fondo * 9, y * 6.5); if (chispa > .86) { const k = (chispa - .86) * 190; r += k; v += k; b += k; }
      // rompientes: espuma contra la orilla y dos líneas de olas que llegan
      const rot = ruido(x * 1.3, y * 1.3); let e = (1 - paso(.06, .34, d)) * (.55 + grano * .6);
      for (let k = 0; k < 2; k++) { const c = .8 + k * .85 + (rot - .5) * .5, l = 1 - Math.abs(d - c) / .1; if (l > 0) e = Math.max(e, l * paso(.42, .6, ruido(x * .8 + k * 9, y * .8)) * (.62 - k * .22)); }
      r += (232 - r) * e; v += (244 - v) * e; b += (240 - b) * e;
      // témpanos en aguas frías
      if (fr > .1 && d > .7) { voronoi(x * .75, y * .75); if (VI < fr * 1.1 && V2 - V1 > .16 && V1 < .42) { const s = V2 - V1 < .24 ? .8 : 1; r = 226 * s; v = 238 * s; b = 246 * s; } }
      // sombra de la costa sobre el agua
      const sx = px - 2 * q | 0, sy = py - 2 * q | 0; if (sx >= 0 && sy >= 0 && !agua[sy * W + sx]) { r *= .74; v *= .78; b *= .82; }
    } else {
      const h = alto[n];
      let nx = alto[px ? n - 1 : n] - alto[px + 1 < W ? n + 1 : n], ny = alto[py ? n - W : n] - alto[py + 1 < H ? n + W : n];
      const m = Math.sqrt(nx * nx + ny * ny + 5.5); nx /= m; ny /= m;
      const inc = Math.max(0, nx * -.56 + ny * -.62 + 2.35 / m * .55);
      let tapa = 0;
      for (let t = sombraPaso; t < 30 * q; t += sombraPaso) {
        const sx = px - t * .67 | 0, sy = py - t * .74 | 0; if (sx < 0 || sy < 0) break;
        const e = alto[sy * W + sx] - h - t * .8; if (e > tapa) { tapa = e; if (tapa > 2 * q) break; }
      }
      const sol = 1 - .42 * lim(tapa / (1.6 * q)), hueco = lim(1 + (h - medioAlto[n]) / (q * 15), .68, 1.16), luz = (.4 + inc * .98 * sol) * hueco, c = n * 3;
      // la luz es tibia y la sombra, azulada
      r = color[c] * luz * (.96 + .08 * sol); v = color[c + 1] * luz; b = color[c + 2] * luz * (1.16 - .2 * sol);
      const e = propio[n]; if (e > 0) { r += (img[o] * 1.05 - r) * e; v += (img[o + 1] * 1.05 - v) * e; b += (img[o + 2] - b) * e; }
      else if (rio[n] > .35 && zonas[n] !== 9) { const s = ruido(x * 5, y * 5); if (s > .78) { r += 26; v += 30; b += 30; } }
    }
    if (noche) { // luz de luna: todo azul y apagado, salvo lo que brilla solo
      const l = r * .3 + v * .59 + b * .11, e = 1 - propio[n] * .9; let R1 = l * .31 + r * .15, G1 = l * .38 + v * .2, B1 = l * .52 + b * .22 + 9;
      if (agua[n]) { const reflejo = Math.max(0, ruido(x * 1.6, y * 6) - .6) * (1 - paso(.02, .2, Math.abs(x / cols - .74 + (ruido(y * .5, 3) - .5) * .06))) * 130; R1 += reflejo * .8; G1 += reflejo * .9; B1 += reflejo; }
      r += (R1 - r) * e; v += (G1 - v) * e; b += (B1 - b) * e;
    }
    if (hayBrillo) {
      const k = Math.floor(py / H * (gh - 1)) * gw + Math.floor(px / W * (gw - 1));
      if (brillo[0][k] + brillo[2][k] > .3) {
        const u = px / W * (gw - 1) % 1, w = py / H * (gh - 1) % 1, A = (1 - u) * (1 - w) * .8, B = u * (1 - w) * .8, C = (1 - u) * w * .8, D = u * w * .8, [R1, G1, B1] = brillo;
        r += R1[k] * A + R1[k + 1] * B + R1[k + gw] * C + R1[k + gw + 1] * D; v += G1[k] * A + G1[k + 1] * B + G1[k + gw] * C + G1[k + gw + 1] * D; b += B1[k] * A + B1[k + 1] * B + B1[k + gw] * C + B1[k + gw + 1] * D;
      }
    }
    const ex = px / W * 2 - 1, ey = py / H * 2 - 1, vin = 1 - .2 * paso(.7, 1.5, Math.sqrt(ex * ex + ey * ey));
    img[o] = r * vin; img[o + 1] = v * vin; img[o + 2] = b * vin; img[o + 3] = 255;
  }
  return { img, W, H };

  // ───────── Estilo pergamino ─────────
  function pergamino() {
    const lavado = (z, p) => { mr += z.tinta[0] * p; mg += z.tinta[1] * p; mb += z.tinta[2] * p; };
    for (let py = 0, n = 0; py < H; py++) for (let px = 0; px < W; px++, n++) {
      const o = n * 4, x = px / S, y = py / S; lento(x, y);
      const d = dist[n] / S, mancha = fbm(x * .07 + 3, y * .07, 4), fibra = ruido(x * 1.1, y * 6) * .5 + ruido(x * 5, y * 1.3) * .5, fino = hash(px, py);
      let papel = .87 + mancha * .2 + (fibra - .5) * .055 + (fino - .5) * .03, r, v, b, k = 0;
      if (agua[n]) {
        // mar: lavado azul que se aclara lejos de la costa y líneas de agua paralelas a la orilla
        const t = .34 + .46 * (1 - paso(0, 9, d + (mancha - .5) * 6)) + (r4 - .5) * .25;
        r = 216 + (122 - 216) * t; v = 206 + (160 - 206) * t; b = 172 + (160 - 172) * t;
        const dd = d + (r4 - .5) * .5;
        for (let i = 0, c = .62; i < 5; i++) { const l = 1 - Math.abs(dd - c) / (.085 + .02 * i); if (l > 0 && ruido(x * .5 + i * 13, y * .5) > .16 + i * .09) k = Math.max(k, Math.min(1, l * 1.6) * (.5 - i * .085)); c += .55 + i * .22; }
      } else {
        mezclarZonas(x + r0 + r2, y + r1 + r3, lavado);
        // acuarela: manchada adentro y más cargada en el borde
        const borde = 1 - paso(0, 1.6, d), t = lim(.5 + (r4 - .5) * .9 + (mancha - .5) * .4, .2, .85);
        r = 234 + (mr - 234) * t; v = 214 + (mg - 214) * t; b = 168 + (mb - 168) * t;
        const s = 1 - borde * .15; r *= s; v *= s * .985; b *= s * .96;
        const al = campo(alza, cols, filas, x + r0, y + r1); if (al > .02) { const a = al * .2; r += (128 - r) * a; v += (98 - v) * a; b += (66 - b) * a; }
        if (rio[n] > 0) {
          const lava = dom === 9, fila = rio[n] * S * .4; // distancia aproximada a la orilla, en píxeles
          if (fila < 1.15 * q) k = .78; else { const a = .85; r += ((lava ? 214 : 118) - r) * a; v += ((lava ? 92 : 160) - v) * a; b += ((lava ? 48 : 166) - b) * a; }
        }
      }
      if (d < .15) k = .92; // línea de costa
      // dobleces del papel y borde tostado
      for (const c of [W / 4, W / 2, W * 3 / 4]) { const e = (px - c) / q; if (e > -1.5 && e < 1.5) papel += e < 0 ? .045 : -.05; }
      { const e = (py - H / 2) / q; if (e > -1.5 && e < 1.5) papel += e < 0 ? .045 : -.05; }
      const m = Math.min(x, y, cols - x, filas - y) + (mancha - .5) * 9, quemado = 1 - paso(-1, 9, m);
      r = r * papel * (1 - quemado * .22); v = v * papel * (1 - quemado * .32); b = b * papel * (1 - quemado * .42);
      img[o] = r + (54 - r) * k; img[o + 1] = v + (36 - v) * k; img[o + 2] = b + (22 - b) * k; img[o + 3] = 255;
    }
  }

  // ───────── Estilo tinta antigua: grabado en negro sobre papel marfil ─────────
  function tintaAntigua() {
    const lavado = (z, p) => { mr += (z.tinta[0] * .3 + z.tinta[1] * .59 + z.tinta[2] * .11) * p; }, trama = Math.max(.72, 5 / S);
    for (let py = 0, n = 0; py < H; py++) for (let px = 0; px < W; px++, n++) {
      const o = n * 4, x = px / S, y = py / S; lento(x, y);
      const d = dist[n] / S, mancha = fbm(x * .06 + 3, y * .06, 4), fino = hash(px, py); let luz = .95 + mancha * .09 + (fino - .5) * .035, k = 0;
      luz -= paso(.6, .72, fbm(x * .2 + 7, y * .2, 4)) * .045;
      if (agua[n]) { // rayado horizontal que se abre al alejarse de la costa
        const u = (y + (r4 - .5) * .5) / trama, c = Math.abs(u - Math.floor(u) - .5) * trama * S, cerca = 1 - paso(.6, 6.5, d + (ruido(x * .8, Math.floor(u) * 3.7) - .5) * 5);
        k = lim(1.25 * Math.max(1, q) - c) * cerca * .72;
      } else {
        mezclarZonas(x + r0 + r2, y + r1 + r3, lavado); luz *= .8 + .2 * lim((mr - 105) / 90); luz -= campo(alza, cols, filas, x + r0, y + r1) * .05;
        if (Math.abs(d - .5) < .06) k = .4; // segunda línea, hacia adentro
        if (rio[n] > 0) { if (rio[n] * S * .4 < 1.15 * q) k = .82; else luz = .99; }
      }
      if (d < .19) k = .96;
      const m = Math.min(x, y, cols - x, filas - y) + (mancha - .5) * 9, viejo = 1 - paso(-1, 8, m);
      const r = 246 * luz * (1 - viejo * .12), v = 238 * luz * (1 - viejo * .16), b = 218 * luz * (1 - viejo * .24);
      img[o] = r + (28 - r) * k; img[o + 1] = v + (22 - v) * k; img[o + 2] = b + (20 - b) * k; img[o + 3] = 255;
    }
  }

  // ───────── Estilo acuarela: pigmento transparente sobre papel blanco ─────────
  function acuarela() {
    const pigmento = (z, p) => { mr += (z.tinta[0] + z.b[0]) * .5 * p; mg += (z.tinta[1] + z.b[1]) * .5 * p; mb += (z.tinta[2] + z.b[2]) * .5 * p; };
    for (let py = 0, n = 0; py < H; py++) for (let px = 0; px < W; px++, n++) {
      const o = n * 4, x = px / S, y = py / S; lento(x, y);
      const d = dist[n] / S, mancha = fbm(x * .09 + 3, y * .09, 4), flor = fbm(x * .22 + 50, y * .22, 3), fino = hash(px, py), grano = ruido(x * 5.5, y * 5.5) * .6 + fino * .4;
      let R2, G2, B2, p; // color del pigmento y cuánta carga tiene
      const filo = 1 - paso(.05, .6, Math.abs(d - .3)); // el pigmento se junta en el borde de la pincelada
      if (agua[n]) {
        const t = 1 - paso(0, 11, d + (mancha - .5) * 9); R2 = 74 + 34 * t; G2 = 142 + 40 * t; B2 = 186 + 8 * t;
        p = .3 + .36 * t + (flor - .5) * .75 + filo * .24;
      } else {
        mezclarZonas(x + r0 + r2, y + r1 + r3, pigmento); const l = (mr + mg + mb) / 3; R2 = lim(l + (mr - l) * 1.3, 0, 255); G2 = lim(l + (mg - l) * 1.3, 0, 255); B2 = lim(l + (mb - l) * 1.3, 0, 255);
        p = .74 + (flor - .5) * .9 + (mancha - .5) * .5 + filo * .22 + (1 - fuerza) * .14;
        const al = campo(alza, cols, filas, x + r0, y + r1) * .42; R2 += (126 - R2) * al; G2 += (118 - G2) * al; B2 += (158 - B2) * al;
        if (rio[n] > 0) { const a = paso(0, .3, rio[n]), lava = dom === 9; R2 += ((lava ? 226 : 74) - R2) * a; G2 += ((lava ? 96 : 146) - G2) * a; B2 += ((lava ? 48 : 192) - B2) * a; p += (.85 - p) * a; }
      }
      p = lim(p + (grano - .5) * .13, .06, 1.12);
      p *= paso(.03, .16, d); // entre la tierra y el mar queda papel sin pintar
      p *= paso(1.5, 7, Math.min(x, y, cols - x, filas - y) + (flor - .5) * 9); // y el borde de la hoja también
      const papel = .985 + (grano - .5) * .03;
      img[o] = (253 + (R2 - 253) * p) * papel; img[o + 1] = (251 + (G2 - 251) * p) * papel; img[o + 2] = (245 + (B2 - 245) * p) * papel; img[o + 3] = 255;
    }
  }
}

self.onmessage = ({ data }) => {
  const t = performance.now(), r = dibujar(data.plan, data.px);
  self.postMessage({ id: data.id, ...r, ms: performance.now() - t }, [r.img.buffer]);
};
