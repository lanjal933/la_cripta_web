// Estilos, materiales de piso, terrenos y paredes del motor de mazmorras.
'use strict';

// ───────── Estilos ─────────
// suelo/cueva: material de las salas y de las cuevas · pared/fuera: cómo se dibuja el borde y lo que queda afuera
// rustico: cuánto se deforman los bordes · sol: luz de cielo aun con antorchas · tapar: cuánto se oscurece lo de afuera
const ESTILOS = {
  cripta:   { n: 'Cripta', piso: [[90, 89, 90], [132, 127, 118]], muro: [[82, 80, 84], [126, 122, 118]], junta: [28, 26, 26], musgo: [62, 78, 38], cuanto: .5, fuego: [255, 156, 70], amb: [.27, .32, .45] },
  templo:   { n: 'Templo', piso: [[154, 124, 88], [192, 164, 122]], muro: [[136, 104, 76], [186, 152, 112]], junta: [70, 50, 34], musgo: [120, 96, 60], cuanto: .2, fuego: [255, 178, 94], amb: [.38, .35, .36] },
  cloaca:   { n: 'Alcantarilla', piso: [[76, 80, 68], [110, 112, 94]], muro: [[98, 64, 52], [138, 94, 74]], junta: [24, 26, 18], musgo: [74, 100, 40], cuanto: .95, fuego: [255, 164, 76], amb: [.26, .36, .34], pared: 'ladrillo', piedra: [122, 120, 104] },
  hielo:    { n: 'Hielo', piso: [[116, 138, 160], [170, 194, 210]], muro: [[108, 138, 168], [172, 202, 224]], junta: [58, 80, 106], musgo: [226, 238, 248], cuanto: .75, fuego: [255, 180, 110], amb: [.36, .45, .62], cueva: 'nieve', pared: 'hielo', fuera: 'hielo' },
  volcan:   { n: 'Forja volcánica', piso: [[62, 54, 54], [100, 86, 80]], muro: [[58, 48, 48], [98, 80, 74]], junta: [20, 13, 12], musgo: [112, 52, 28], cuanto: .15, fuego: [255, 132, 52], amb: [.34, .25, .27], cueva: 'basalto', fuera: 'basalto' },
  selva:    { n: 'Ruinas en la selva', piso: [[108, 110, 88], [152, 150, 118]], muro: [[104, 108, 88], [152, 150, 120]], junta: [34, 40, 22], musgo: [64, 104, 36], cuanto: 1.15, fuego: [255, 176, 92], amb: [.36, .43, .4], sol: .55, cueva: 'pasto', fuera: 'follaje', tapar: .3 },
  mina:     { n: 'Mina', piso: [[92, 76, 58], [132, 110, 84]], muro: [[86, 72, 58], [130, 108, 84]], junta: [34, 26, 20], musgo: [110, 84, 50], cuanto: .3, fuego: [255, 168, 78], amb: [.42, .39, .42], suelo: 'tierra', cueva: 'tierra', pared: 'roca', rustico: .55 },
  hongos:   { n: 'Gruta de hongos', piso: [[62, 68, 84], [98, 104, 122]], muro: [[62, 62, 84], [104, 104, 132]], junta: [20, 22, 34], musgo: [50, 118, 104], cuanto: .9, fuego: [255, 170, 96], amb: [.27, .34, .52], suelo: 'micelio', cueva: 'micelio', pared: 'roca', rustico: .8 },
  abismo:   { n: 'Abismal', piso: [[64, 52, 74], [102, 84, 112]], muro: [[58, 44, 62], [98, 74, 92]], junta: [18, 10, 22], musgo: [124, 30, 62], cuanto: .6, fuego: [196, 132, 255], amb: [.36, .3, .46], cueva: 'carne', pared: 'carne', fuera: 'carne', piedra: [108, 96, 122] },
  desierto: { n: 'Tumba del desierto', piso: [[172, 144, 100], [212, 184, 134]], muro: [[160, 130, 88], [208, 176, 126]], junta: [96, 70, 42], musgo: [216, 184, 130], cuanto: .9, fuego: [255, 178, 92], amb: [.42, .38, .36], cueva: 'arena', fuera: 'arena', tapar: .6 },
  taberna:  { n: 'Interior de madera', piso: [[104, 92, 80], [142, 128, 110]], muro: [[104, 70, 42], [148, 104, 64]], junta: [34, 22, 14], musgo: [90, 70, 40], cuanto: 0, fuego: [255, 178, 96], amb: [.38, .35, .38], suelo: 'madera', cueva: 'tierra', pared: 'madera', fuera: 'pasto', tapar: .62, piedra: [136, 130, 122] },
  bosque:   { n: 'Claro del bosque', piso: [[104, 104, 92], [146, 144, 126]], muro: [[104, 104, 92], [148, 146, 128]], junta: [36, 40, 26], musgo: [72, 104, 40], cuanto: 1, fuego: [255, 170, 84], amb: [.4, .44, .5], sol: .8, suelo: 'pasto', cueva: 'pasto', pared: 'follaje', fuera: 'follaje', rustico: .9, tapar: .25 },
  sombras:  { n: 'Castillo vampírico', piso: [[58, 52, 66], [96, 86, 106]], muro: [[64, 54, 72], [112, 94, 118]], junta: [14, 10, 18], musgo: [96, 24, 40], cuanto: .25, fuego: [255, 92, 84], amb: [.3, .24, .38] },
  oro:      { n: 'Palacio dorado', piso: [[170, 138, 84], [224, 196, 134]], muro: [[150, 112, 62], [214, 176, 108]], junta: [86, 58, 28], musgo: [196, 150, 60], cuanto: 0, fuego: [255, 196, 110], amb: [.46, .4, .34] },
  coral:    { n: 'Templo sumergido', piso: [[70, 112, 118], [122, 168, 166]], muro: [[64, 100, 112], [128, 170, 172]], junta: [22, 48, 56], musgo: [206, 110, 120], cuanto: .95, fuego: [120, 230, 255], amb: [.26, .42, .52], cueva: 'arena' },
  tinta:    { n: 'Pergamino (para imprimir)', piso: [[92, 90, 88], [128, 122, 112]], muro: [[74, 72, 76], [112, 108, 106]], junta: [30, 27, 25], musgo: [62, 78, 38], cuanto: 0, fuego: [255, 150, 62], amb: [.3, .3, .3] }
};

// ───────── Materiales de piso: f(x, y, c) → [color, altura, brillo] ─────────
// c: { e estilo, d distancia a la pared (negativa), grano, manchas, orla: distancia al borde de la zona pintada }
const HIERBA = [[42, 60, 30], [100, 116, 54], [132, 116, 62]], COPAS = [[18, 32, 18], [34, 52, 24], [70, 104, 44], [122, 130, 56]]; // un estilo puede traer los suyos: hierba, copas
const MATERIALES = {
  losas: { n: 'Losas', piedra: true, f(x, y, c) {
    const wx = x + (fbm(x * 2.5, y * 2.5, 2) - .5) * .1, wy = y + (fbm(x * 2.5 + 9, y * 2.5, 2) - .5) * .1, { e, grano, manchas } = c;
    const [b, id] = losas(wx, wy, 1, 1.35), borde = b - paso(.52, .72, fbm(x * 5, y * 5, 2)) * .028, piedra = paso(.01, .085, borde); // esquinas gastadas
    let col = tono(mezcla(e.piso[0], e.piso[1], lim(id * .8 + (manchas - .5) * .9)), .74 + grano * .5);
    col = mezcla(e.junta, col, paso(0, .04, borde));
    let h = piedra * (6 + id * 2.5) + grano * 2.4 + fbm(x * 3, y * 3, 2) * 3;
    if (id > .84) { const g = 1 - paso(.002, .014, Math.abs(fbm(x * 1.3 + 20, y * 1.3, 3) - .5)); col = mezcla(col, e.junta, g * .7); h -= g * 3; }
    c.junta = 1 - piedra;
    return [col, h, .12];
  } },
  roca: { n: 'Roca', piedra: true, f(x, y, c) {
    const { e, grano, manchas } = c, wx = x + (fbm(x * 2.5, y * 2.5, 2) - .5) * .3, wy = y + (fbm(x * 2.5 + 9, y * 2.5, 2) - .5) * .3;
    const [borde, id] = celdas(wx * 1.5, wy * 1.5), piedra = paso(.01, .3, borde);
    let col = tono(mezcla(e.piso[0], e.piso[1], lim(id * .6 + (manchas - .5) * .9 + .1)), .66 + grano * .6);
    col = mezcla(tono(col, .5), col, .35 + piedra * .65);
    let h = piedra * (5 + id * 6) + grano * 4 + fbm(x * 3, y * 3, 2) * 4;
    const t = paso(.42, .6, fbm(x * .85 + 17, y * .85 + 4));
    col = mezcla(col, tono(mezcla(tono(e.piso[0], .8), [122, 101, 76], .5), .6 + fbm(x * 14, y * 14, 2) * .7), t * .9);
    c.junta = 1 - piedra;
    return [col, h * (1 - t * .75) + t * (2 + fbm(x * 6, y * 6, 2) * 3), 0];
  } },
  madera: { n: 'Madera', f(x, y, c) {
    const [borde, id] = losas(x, y, .25, 2.6), g = fbm(x * 1.6 + id * 90, y * 17 + id * 40), veta = ruido(x * 3 + id * 60, y * 46);
    let col = tono(mezcla([84, 56, 35], [140, 98, 61], lim(id * .9 + (c.manchas - .5) * .6)), .62 + g * .5 + veta * .2);
    const nudo = Math.hypot((parte(x * .9 + id * 7) - .5) * 1.1, (parte(y / .25) - .5) * .25); // un nudo cada tanto
    if (id > .62 && nudo < .05) col = tono(col, .5 + nudo * 8);
    col = tono(col, .42 + paso(.002, .022, borde) * .58);
    return [col, paso(0, .03, borde) * 5 + g * 1.6, .35];
  } },
  parquet: { n: 'Parqué', f(x, y) {
    const a = Math.floor(x), b = Math.floor(y), gira = (a + b) & 1, u = gira ? y : x, v = gira ? x : y;
    const t = Math.floor(v * 5), id = hash(t, a * 7 + b * 13), borde = Math.min(parte(v * 5) / 5, (1 - parte(v * 5)) / 5, parte(u), 1 - parte(u));
    return [tono(tono(mezcla([112, 66, 34], [164, 108, 60], id), .7 + fbm(u * 2 + id * 50, v * 24) * .5), .5 + paso(0, .014, borde) * .5), paso(0, .02, borde) * 3, .7];
  } },
  pasto: { n: 'Pasto', blando: true, f(x, y, c) {
    const mata = fbm(x * 3.2, y * 3.2), hoja = ruido(x * 30 + mata * 9, y * 13), fino = ruido(x * 15, y * 38 + mata * 9);
    const hierba = c.e.hierba || HIERBA; let col = mezcla(hierba[0], hierba[1], lim(mata * .55 + hoja * .3 + fino * .25 + (c.manchas - .5) * .9));
    const seco = paso(.56, .74, fbm(x * .8 + 50, y * .8 + 20)); col = mezcla(col, hierba[2], seco * .55);
    const [b, id] = puntos(x * 2.4, y * 2.4);
    if (id > .93 && b < .13) return [b < .045 ? [222, 176, 70] : id > .965 ? [226, 218, 190] : [196, 128, 172], 12, 0]; // florcitas
    return [tono(col, .8 + hoja * .35), mata * 9 + hoja * 5 + fino * 4, 0];
  } },
  tierra: { n: 'Tierra', blando: true, f(x, y, c) {
    const g = fbm(x * 5, y * 5), [b, id] = celdas(x * 4.5, y * 4.5);
    const col = tono(mezcla([86, 66, 48], [134, 108, 80], lim(c.manchas * 1.1 + (g - .5) * .5)), .66 + c.grano * .66);
    const q = id > .8 ? paso(.1, .42, b) : 0; // piedritas
    return [q > .05 ? mezcla(col, tono([142, 130, 114], .7 + id * .3), q) : col, g * 7 + q * 7 + c.grano * 3, 0];
  } },
  arena: { n: 'Arena', blando: true, f(x, y, c) {
    const o = Math.sin(y * 15 + x * 3 + fbm(x * 1.3, y * 1.3) * 16), g = ruido(x * 42, y * 42);
    return [tono(mezcla([184, 150, 100], [222, 192, 140], lim(c.manchas + o * .12)), .84 + g * .18), o * 1.5 + c.manchas * 8 + g, 0];
  } },
  adoquin: { n: 'Adoquín', piedra: true, f(x, y, c) {
    const [b, id] = celdas(x * 3.1, y * 3.1), q = paso(.02, .36, b);
    c.junta = 1 - q;
    return [mezcla([44, 40, 36], tono(mezcla([104, 102, 102], [146, 138, 128], id), .72 + c.grano * .5), paso(0, .12, b)), q * 9 + c.grano * 2, .15];
  } },
  ladrillo: { n: 'Ladrillo', piedra: true, f(x, y, c) {
    const [b, id] = losas(x, y, .25, .5, .06), q = paso(.004, .03, b);
    c.junta = 1 - q;
    return [mezcla([72, 62, 54], tono(mezcla([126, 66, 48], [172, 102, 74], id), .72 + c.grano * .5), q), q * 5 + c.grano * 2, .05];
  } },
  marmol: { n: 'Mármol', f(x, y, c) {
    const a = Math.floor(x), b = Math.floor(y), id = hash(a + 5, b + 9), borde = Math.min(x - a, a + 1 - x, y - b, b + 1 - y);
    const v1 = Math.abs(fbm(x * 1.3 + id * 30, y * 1.3, 4) - .5), v2 = Math.abs(fbm(x * 2.6 + id * 60, y * 2.6 + 9, 4) - .5);
    let col = mezcla([172, 167, 160], [204, 198, 189], lim(id * .7 + (c.manchas - .5)));
    col = mezcla(col, [128, 124, 130], lim(.75 - v1 * 26) * .8 + lim(.5 - v2 * 30) * .5);
    const rombo = Math.abs(parte(x + .5) - .5) + Math.abs(parte(y + .5) - .5); // taco oscuro en cada cruce
    if (rombo < .15) return [tono([66, 56, 62], .8 + c.grano * .4), 4, 1.1];
    return [tono(col, .55 + paso(0, .016, Math.min(borde, (rombo - .15) * .7)) * .45), 4, 1];
  } },
  damero: { n: 'Damero', f(x, y, c) {
    const a = Math.floor(x * 2), b = Math.floor(y * 2), id = hash(a, b), borde = Math.min(parte(x * 2), 1 - parte(x * 2), parte(y * 2), 1 - parte(y * 2));
    const veta = lim(.6 - Math.abs(fbm(x * 2 + id * 30, y * 2, 4) - .5) * 24);
    const col = (a + b) & 1 ? mezcla([50, 46, 54], [110, 104, 112], veta * .7) : mezcla([204, 196, 182], [150, 142, 138], veta * .7);
    return [tono(col, (.86 + id * .16) * (.5 + paso(0, .04, borde) * .5)), paso(0, .05, borde) * 2.5 + c.grano, 1];
  } },
  alfombra: { n: 'Alfombra roja', f: (x, y, c) => alfombra(x, y, c, [124, 26, 34], [188, 146, 66]) },
  alfombraAzul: { n: 'Alfombra azul', f: (x, y, c) => alfombra(x, y, c, [34, 50, 104], [178, 168, 132]) },
  nieve: { n: 'Nieve', blando: true, f(x, y, c) {
    const g = fbm(x * 1.6, y * 1.6), brillito = ruido(x * 60, y * 60) > .93 ? 1 : 0;
    return [tono(mezcla([150, 170, 196], [204, 214, 228], lim(g * .9 + c.manchas * .3)), .94 + brillito * .15), g * 22 + c.grano * 2, brillito * 2];
  } },
  hielo: { n: 'Hielo', f(x, y, c) {
    const g = Math.abs(fbm(x * 1.1 + 4, y * 1.1, 4) - .5), g2 = Math.abs(fbm(x * 2.2 + 30, y * 2.2, 4) - .5);
    let col = mezcla([104, 150, 186], [170, 208, 228], lim(c.manchas * 1.1));
    col = mezcla(col, [232, 246, 255], lim(.8 - g * 60) * .9 + lim(.45 - g2 * 60));
    return [col, fbm(x * 2, y * 2, 2) * 3, 2];
  } },
  basalto: { n: 'Roca volcánica', f(x, y, c) {
    const [b, id] = celdas(x * 2.1, y * 2.1), q = paso(.02, .2, b), vivo = paso(.6, .72, fbm(x * .8 + 33, y * .8 + 12));
    if (vivo > .2 && b < .07) return [mezcla([255, 120, 26], [150, 34, 8], b / .07 + (1 - vivo) * .6), -2, -1];
    return [tono(mezcla([42, 36, 38], [84, 72, 70], id), (.66 + c.grano * .6) * (.5 + q * .5)), q * (7 + id * 7) + c.grano * 4, .4];
  } },
  micelio: { n: 'Suelo de hongos', blando: true, f(x, y, c) {
    const g = fbm(x * 4, y * 4), hilo = Math.abs(fbm(x * 2.6, y * 2.6, 4) - .5), [b, id] = puntos(x * 2.6, y * 2.6);
    let col = tono(mezcla([56, 54, 74], [86, 98, 110], lim(c.manchas + (g - .5))), .7 + c.grano * .55);
    col = mezcla(col, [128, 168, 168], lim(.7 - hilo * 34) * .5);
    if (id > .9 && b < .15) return [mezcla([170, 255, 232], [40, 140, 136], b / .15), 9 + (.15 - b) * 60, b < .11 ? -2 : .8]; // honguitos que brillan
    return [col, g * 9 + c.grano * 2, .2];
  } },
  carne: { n: 'Corrupción', blando: true, f(x, y, c) {
    const [b, id] = celdas(x * 1.5 + fbm(x * 2, y * 2) * .8, y * 1.5), vena = Math.abs(fbm(x * 2.4, y * 2.4, 4) - .5), q = paso(0, .4, b);
    let col = tono(mezcla([56, 30, 44], [112, 58, 70], lim(id * .6 + c.manchas * .6)), (.6 + c.grano * .6) * (.55 + q * .45));
    col = mezcla(col, [44, 12, 50], lim(.85 - vena * 26));
    const [p, n] = puntos(x * 1.3, y * 1.3); if (n > .975 && p < .13) return [p < .045 ? [16, 6, 12] : p < .08 ? [214, 150, 40] : [226, 206, 178], 16 - p * 30, 2.4]; // ojitos
    return [col, q * 11 + lim(.9 - vena * 26) * 5, 1.1];
  } },
  metal: { n: 'Chapa', f(x, y, c) {
    const a = parte(x), b = parte(y), borde = Math.min(a, 1 - a, b, 1 - b), rem = Math.hypot(Math.min(a, 1 - a) - .1, Math.min(b, 1 - b) - .1) < .03;
    const [u, v] = girar(x * 5, y * 5, (Math.floor(x * 5) + Math.floor(y * 5)) & 1 ? .78 : -.78), raya = Math.abs(parte(u) - .5) < .12 && borde > .16;
    const oxido = paso(.56, .72, fbm(x * 1.7 + 60, y * 1.7));
    return [tono(mezcla([92, 94, 100], [128, 74, 44], oxido * .7), (.74 + c.grano * .5) * (borde < .02 ? .45 : 1)), paso(0, .03, borde) * 3 + (rem ? 4 : raya ? 2 : 0), 1.1 - oxido * .7];
  } },
  paja: { n: 'Paja', blando: true, f(x, y, c) {
    const a = ruido(x * 7 + fbm(x * 3, y * 3) * 6, y * 42), b = ruido(x * 42, y * 7 + fbm(x * 3 + 9, y * 3) * 6), m = Math.max(a, b);
    return [tono(mezcla([136, 106, 50], [214, 182, 98], m), .62 + m * .45), m * 9 + c.manchas * 4, 0];
  } },
  hojas: { n: 'Hojarasca', blando: true, f(x, y, c) {
    const [q, id, n] = hojitas(x * 3.6, y * 3.6), cs = [[126, 74, 36], [150, 104, 48], [96, 68, 42], [110, 100, 52], [134, 60, 34]];
    return [q ? tono(cs[id * 40 % 5 | 0], .6 + c.grano * .5 + (n < .08 ? .2 : 0)) : [52, 40, 28], q * 5 + id * 5 + c.grano * 2, 0];
  } }
};
function alfombra(x, y, c, base, hilo) {
  const o = c.orla, trama = ruido(x * 40, y * 40) * .2 + Math.sin(x * 90) * Math.sin(y * 90) * .06;
  const rombo = Math.abs(parte(x) - .5) + Math.abs(parte(y) - .5);
  const dorado = (o > .07 && o < .13) || (o > .2 && o < .23) || (o > .3 && (Math.abs(rombo - .36) < .03 || rombo < .09));
  const col = dorado ? hilo : o < .23 ? tono(base, .72) : base;
  return [tono(col, .68 + trama + fbm(x * 1.7, y * 1.7) * .42), 7 + paso(0, .03, o) * 2, 0];
}
MATERIALES.mosaico = { n: 'Mosaico', f(x, y, c) {
  const i = Math.floor(x * 5), j = Math.floor(y * 5), borde = Math.min(parte(x * 5), 1 - parte(x * 5), parte(y * 5), 1 - parte(y * 5));
  const cs = [[60, 104, 128], [190, 150, 74], [154, 62, 54], [214, 204, 178]], anillo = Math.floor(Math.hypot(parte(x / 2) - .5, parte(y / 2) - .5) * 9);
  return [tono(cs[(anillo + (hash(i, j) > .85 ? 1 : 0)) & 3], (.74 + hash(i, j) * .3 + c.grano * .14) * (.6 + paso(0, .12, borde) * .4)), paso(0, .15, borde) * 3, .8];
} };
MATERIALES.obsidiana = { n: 'Obsidiana', f(x, y, c) {
  const [b, id] = losas(x, y, 1, 1), veta = 1 - paso(.004, .03, Math.abs(fbm(x * 1.4, y * 1.4, 3) - .5));
  return [mezcla(tono([34, 28, 44], .7 + id * .5 + c.grano * .25), [150, 96, 210], veta * .6), paso(0, .04, b) * 4, 2.2];
} };

/** Lo que se guarda en el plano es la posición en esta lista: agregar siempre al final. 0 = el piso del estilo. */
const PISOS = [null, 'losas', 'roca', 'madera', 'parquet', 'pasto', 'tierra', 'arena', 'adoquin', 'ladrillo', 'marmol', 'damero', 'alfombra', 'alfombraAzul', 'nieve', 'hielo', 'basalto', 'micelio', 'carne', 'metal', 'paja', 'hojas', 'mosaico', 'obsidiana'];

// ───────── Terrenos: f(c, color del piso, hondo 0..1, orilla, x, y) → [color, altura, brillo] ─────────
const ondas = (x, y) => fbm(x * 4, y * 4, 2) * 2.4 + Math.sin(x * 7 + fbm(x * 2, y * 2, 2) * 9) * .5;
function liquido(col, piso, hondo, orilla, x, y, claro) {
  const [b] = celdas(x * 1.5 + fbm(x * 2, y * 2, 2) * .9, y * 1.5 + fbm(x * 2 + 7, y * 2, 2) * .9); // reflejos de luz en el agua
  let c = mezcla(tono(piso, .5), col, .3 + hondo * .65);
  c = mezcla(c, claro, lim(1 - b / .09) * .2 * hondo + lim(1 - Math.abs(orilla - .07 - fbm(x * 6, y * 6, 2) * .05) / .022) * .32);
  return [c, -7 * hondo + ondas(x, y), 2.4];
}
const TERRENOS = [null,
  { n: 'Agua', f: (c, p, h, o, x, y) => liquido(c.e === ESTILOS.cloaca ? [54, 68, 30] : [18, 62, 78], p, h, o, x, y, c.e === ESTILOS.cloaca ? [140, 150, 90] : [150, 206, 214]) },
  { n: 'Lava', luz: [255, 96, 20], f(c, p, h, o, x, y) {
    const [g] = celdas(x * 1.9 + fbm(x * 2, y * 2) * .9, y * 1.9), costra = paso(.05, .22, g) * (.35 + paso(.4, .6, fbm(x * 1.3, y * 1.3 + 9)) * .65);
    const q = costra * h;
    return [mezcla(mezcla([255, 206, 76], [222, 66, 10], lim(fbm(x * 3, y * 3) + g * .8)), tono([58, 32, 28], .7 + fbm(x * 9, y * 9, 2) * .6), q), -6 * h + costra * 5, q > .55 ? .3 : -1];
  } },
  { n: 'Abismo', f(c, p, h, o, x, y) { // el borde baja en escalones de roca
    const q = lim(o * 1.7 + (fbm(x * 4, y * 4, 2) - .5) * .35), esc = (Math.floor(q * 4) + paso(.55, 1, parte(q * 4))) / 4;
    return [tono(mezcla(p, c.e.muro[0], .6), .04 + (1 - q) ** 1.6 * .85), -96 * esc, 0];
  } },
  { n: 'Veneno', luz: [120, 255, 70], f(c, p, h, o, x, y) {
    const [b, id] = puntos(x * 2.4, y * 2.4), R = .1 + id * .16, r = liquido([62, 112, 28], p, h, o, x, y, [186, 226, 96]);
    if (id > .55 && b < R && h > .7) return [mezcla([176, 214, 92], [92, 150, 42], b / R), (1 - (b / R) ** 2) * 9, 2.2]; // burbujas
    return [tono(r[0], .7 + fbm(x * 2, y * 2) * .7), r[1], h > .5 ? -3 : 1.6];
  } },
  { n: 'Barro', f(c, p, h, o, x, y) { const g = fbm(x * 2.6, y * 2.6), charco = paso(.55, .6, g); return [mezcla(tono(p, .6), tono([78, 56, 36], .72 + fbm(x * 8, y * 8) * .5 - charco * .22), .2 + h * .8), charco ? -2 * h : g * 10 - 4 * h + fbm(x * 11, y * 11, 2) * 4, .5 + charco * 2] ; } },
  { n: 'Hielo', f(c, p, h, o, x, y) { const r = MATERIALES.hielo.f(x, y, c); return [mezcla([222, 236, 246], r[0], paso(.1, .6, h)), r[1] - 3 * h, 2.2]; } },
  { n: 'Pantano', f(c, p, h, o, x, y) {
    const [b, id] = celdas(x * 2.2, y * 2.2), alga = paso(.5, .58, fbm(x * 1.6 + 8, y * 1.6));
    if (id > .8 && b > .2 && h > .5) return [tono([92, 126, 52], .7 + b * .5), 2, .5];
    const r = liquido([40, 54, 30], p, h, o, x, y, [130, 144, 90]); return [mezcla(r[0], tono([78, 100, 38], .6 + fbm(x * 12, y * 12, 2) * .7), alga * .8 * h), r[1] + alga * 2, 2 - alga * 1.7];
  } },
  { n: 'Sangre', f: (c, p, h, o, x, y) => liquido([92, 8, 14], p, h, o, x, y, [198, 56, 56]) },
  { n: 'Energía arcana', luz: [150, 90, 255], f(c, p, h, o, x, y) {
    const g = fbm(x * 2 + fbm(x * 3, y * 3) * 2.2, y * 2 + fbm(x * 3 + 9, y * 3) * 2.2, 4), v = lim(1 - Math.abs(g - .5) * 9);
    return h < .35 ? [tono(p, .5), -4 * h, 0] : [mezcla(mezcla([24, 10, 62], [84, 44, 168], g), [190, 160, 250], v ** 4 * .9), -10 * h, -2];
  } }
];

// ───────── Paredes: f(x, y, d, t, c) → [color, altura, brillo]. t = avance a lo largo de la pared ─────────
/** Hilada de bloques tallados, para muros construidos. */
function sillares(e, t, d, ancho, filas, largo, base, c) {
  const alto = ancho / filas, f = Math.min(filas - 1, Math.floor(d / alto)), [b, id] = losas(t + f * 3.7, f * alto + .001 + (d - f * alto) * .999, alto, largo);
  let col = tono(mezcla(e.muro[0], e.muro[1], id), .78 + c.grano * .46);
  col = mezcla(e.junta, col, paso(0, .035, b));
  return [col, base + paso(.004, .07, b) * 7 + id * 4 + c.grano * 3, .1];
}
const PAREDES = {
  sillar: (x, y, d, t, c) => sillares(c.e, t, d, .5, 2, .62, 40, c),
  ladrillo: (x, y, d, t, c) => sillares(c.e, t, d, .5, 4, .3, 42, c),
  madera: (x, y, d, t, c) => {
    if (d > .3) return null;
    const poste = Math.abs(parte(t / 2 + .5) - .5) * 2 < .13, g = fbm(t * 2, d * 30 + 5), b = Math.min(d, .3 - d);
    return [tono(tono(mezcla(c.e.muro[0], c.e.muro[1], poste ? .9 : .4 + g * .4), .6 + g * .7), .45 + paso(0, .03, b) * .55), (poste ? 50 : 42) + paso(0, .06, b) * 7, .25];
  },
  roca: (x, y, d, t, c) => {
    const [b, id] = celdas(x * 1.7 + fbm(x * 3, y * 3, 2) * .8, y * 1.7), q = paso(.01, .34, b);
    return [mezcla(tono(c.e.muro[0], .5), tono(mezcla(c.e.muro[0], c.e.muro[1], id), .66 + c.grano * .62), .25 + q * .75), 26 + paso(0, .14, d) * 16 + q * 10 + c.grano * 7, 0];
  },
  hielo: (x, y, d, t, c) => {
    const [b, id] = celdas(x * 1.5, y * 1.5), faceta = parte(x * (id - .5) * 3 + y * (.8 - id) * 3);
    return [mezcla(mezcla(c.e.muro[0], c.e.muro[1], id * .6 + faceta * .4), [236, 246, 255], lim(1 - b / .07) * .7), 30 + paso(0, .1, d) * 10 + faceta * 14 + c.grano * 2, 1.6];
  },
  carne: (x, y, d, t, c) => { const r = MATERIALES.carne.f(x * .8, y * .8, c); return [tono(r[0], .85), 30 + paso(0, .16, d) * 10 + r[1] * 1.3, 1.1]; },
  follaje: (x, y, d, t, c) => follaje(x, y, d, c)
};
/** Copas de árboles apretadas. */
function follaje(x, y, d, c) {
  const i = Math.floor(x * .8), j = Math.floor(y * .8); let alto = 0, id = 0;
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
    const R = .66 + hash(a + 7, b) * .36, dx = a + hash(a, b) - x * .8, dy = b + hash(b + 91, a) - y * .8, q = 1 - (dx * dx + dy * dy) / (R * R);
    if (q > 0) { const h = Math.sqrt(q) * (.7 + hash(b, a + 3) * .3); if (h > alto) { alto = h; id = hash(a + 31, b + 57); } }
  }
  const [hoja, h, n] = hojitas(x * 6, y * 6), v = lim((alto - .35) * 1.15 + h * .3);
  const q = c.e.copas || COPAS; let col = mezcla(mezcla(q[0], q[1], id), mezcla(q[2], q[3], id), v);
  return [tono(col, hoja ? .78 + hoja * .18 + (n < .09 ? .14 : 0) : .42), 22 + alto * 62 + hoja * 3 + h * 5, 0, alto];
}
const AFUERA = {
  roca(x, y, d, c) { const r = fbm(x * 2, y * 2, 4), v = Math.abs(fbm(x * 1.1 + 8, y * 1.1, 4) - .5); return [tono(c.e.muro[0], (.32 + r * .5) * (.7 + paso(0, .03, v) * .3)), 30 + r * 20, 0]; },
  hielo: (x, y, d, c) => { const r = PAREDES.hielo(x, y, 1, 0, c); return [r[0], r[1] - paso(.55, 1.4, d) * 8, 1]; },
  carne: (x, y, d, c) => { const r = PAREDES.carne(x, y, 1, 0, c); return [r[0], r[1], .9]; },
  basalto: (x, y, d, c) => { const r = MATERIALES.basalto.f(x * .8, y * .8, c); return r[2] < 0 ? [r[0], 26, -1] : [tono(r[0], .8), 30 + r[1], .3]; },
  arena: (x, y, d, c) => { const r = MATERIALES.arena.f(x, y, c); return [r[0], 20 + r[1] + fbm(x * .8, y * .8) * 12, 0]; },
  pasto: (x, y, d, c) => { const r = MATERIALES.pasto.f(x, y, c); return [r[0], r[1], 0]; },
  follaje: (x, y, d, c) => follaje(x, y, d, c)
};
