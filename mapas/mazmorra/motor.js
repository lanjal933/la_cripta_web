// Motor de dibujo del editor de mazmorras. Corre en un Worker: recibe el plano y devuelve los píxeles.
// Todo (piedra, madera, agua, objetos, sombras) se calcula acá, sin imágenes.
'use strict';
importScripts('motor-base.js', 'motor-suelos.js', 'motor-objetos.js', 'motor-mas.js');

// ───────── Buffers (se recrean en cada dibujo) ─────────
// OX, OY: esquina del recorte que se dibuja, en píxeles del plano entero (0, 0 si se dibuja todo)
let P, k, W, H, N, OX = 0, OY = 0, alto, alb, brillo, dentro, marca;
const poner = (i, c, h, s = 0) => { alb[i * 3] = c[0]; alb[i * 3 + 1] = c[1]; alb[i * 3 + 2] = c[2]; alto[i] = h * k; brillo[i] = s; };

// ───────── Suelo y muros ─────────
function suelo(plan, e) {
  const { cols, filas, grilla, terreno, piso = [] } = plan;
  const en = (lista, i, j) => i < 0 || j < 0 || i >= cols || j >= filas ? 0 : lista[j * cols + i] || 0;
  const celda = (i, j) => en(grilla, i, j);
  // los bordes irregulares se quedan quietos al lado de puertas y paredes, para que calcen
  const suelta = new Float32Array((cols + 1) * (filas + 1)).fill(1);
  for (const p of [...plan.puertas, ...plan.tabiques]) for (const [a, b] of [[0, 0], p.v ? [0, 1] : [1, 0]]) { const i = p.x + a, j = p.y + b; if (i >= 0 && j >= 0 && i <= cols && j <= filas) suelta[j * (cols + 1) + i] = 0; }
  const cuevas = new Float32Array((cols + 2) * (filas + 2)), anchoC = cols + 2; // por casilla, con un margen de una
  for (let j = -1; j <= filas; j++) for (let i = -1; i <= cols; i++) cuevas[(j + 1) * anchoC + i + 1] = celda(i, j) === 2 ? 1 : e.rustico || 0;

  let qx = 0, qy = 0;
  /** Distancia al piso: negativa adentro. Deja en (qx, qy) hacia dónde queda. */
  function forma(x, y) {
    const i = Math.floor(x), j = Math.floor(y), adentro = celda(i, j) > 0, r = adentro ? 1 : 2;
    let d2 = adentro ? 2.25 : 9; qx = qy = 0;
    for (let b = j - r; b <= j + r; b++) for (let a = i - r; a <= i + r; a++) {
      if ((celda(a, b) > 0) === adentro) continue;
      const dx = a > x ? a - x : x > a + 1 ? a + 1 - x : 0, dy = b > y ? b - y : y > b + 1 ? b + 1 - y : 0, q = dx * dx + dy * dy;
      if (q < d2) { d2 = q; qx = dx; qy = dy; }
    }
    return adentro ? -Math.sqrt(d2) : Math.sqrt(d2);
  }
  /** Distancia al borde de la zona pintada con lo mismo (la pared no cuenta como borde). */
  function orla(lista, x, y, tipo) {
    const a = Math.floor(x), b = Math.floor(y), otro = (i, j) => celda(i, j) && en(lista, i, j) !== tipo;
    let o = 1;
    if (otro(a - 1, b)) o = Math.min(o, x - a);
    if (otro(a + 1, b)) o = Math.min(o, a + 1 - x);
    if (otro(a, b - 1)) o = Math.min(o, y - b);
    if (otro(a, b + 1)) o = Math.min(o, b + 1 - y);
    if (o > .25) for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (otro(a + i, b + j)) o = Math.min(o, Math.hypot(i < 0 ? x - a : a + 1 - x, j < 0 ? y - b : b + 1 - y));
    return o;
  }

  const base = MATERIALES[e.suelo || 'losas'], deCueva = MATERIALES[e.cueva || 'roca'];
  const pared = PAREDES[e.pared || 'sillar'], fuera = AFUERA[e.fuera || 'roca'], hojas = e.pared === 'follaje', construida = ['sillar', 'ladrillo', 'madera', 'granito', 'huesos', 'chapa', undefined].includes(e.pared);
  const hayPiso = piso.some(Boolean), hayTerreno = terreno.some(Boolean);
  const c = { e, d: 0, grano: 0, manchas: 0, orla: 1, junta: 0 };

  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const i = py * W + px, x = (px + OX + .5) / P, y = (py + OY + .5) / P;
    const ci = Math.floor(x - .5), cj = Math.floor(y - .5), fx = x - .5 - ci, fy = y - .5 - cj, o = (cj + 1) * anchoC + ci + 1;
    const cueva = (cuevas[o] * (1 - fx) + cuevas[o + 1] * fx) * (1 - fy) + (cuevas[o + anchoC] * (1 - fx) + cuevas[o + anchoC + 1] * fx) * fy;
    let X = x, Y = y, libre = 0;
    if (cueva > 0) {
      const vi = Math.floor(x), vj = Math.floor(y), s = vj * (cols + 1) + vi, u = x - vi, v = y - vj;
      libre = cueva * ((suelta[s] * (1 - u) + suelta[s + 1] * u) * (1 - v) + (suelta[s + cols + 1] * (1 - u) + suelta[s + cols + 2] * u) * v);
      X += (fbm(x * .9, y * .9, 4) - .5) * 1.2 * libre; Y += (fbm(x * .9 + 40, y * .9, 4) - .5) * 1.2 * libre;
    }
    let d = forma(X, Y);
    if (libre > 0) { // en las cuevas las esquinas se redondean: borde donde la mezcla de casillas vecinas llega a la mitad
      const a = Math.floor(X - .5), b = Math.floor(Y - .5), u = suave(X - .5 - a), v = suave(Y - .5 - b), lleno = (i, j) => celda(i, j) > 0 ? 1 : 0;
      const r = .5 - ((lleno(a, b) * (1 - u) + lleno(a + 1, b) * u) * (1 - v) + (lleno(a, b + 1) * (1 - u) + lleno(a + 1, b + 1) * u) * v);
      if (Math.abs(r) < .49) d += (r - d) * Math.min(1, libre * 1.3);
    }
    dentro[i] = d; c.d = d; c.grano = fbm(x * 9, y * 9); c.manchas = fbm(x * .7 + 3, y * .7 + 8); c.junta = 0; c.orla = 1;
    if (d <= 0) {
      if (!celda(Math.floor(X), Math.floor(Y))) { X += qx + Math.sign(qx) * .002; Y += qy + Math.sign(qy) * .002; }
      const mi = Math.floor(X), mj = Math.floor(Y); // casilla de piso a la que pertenece este punto
      let m = celda(mi, mj) === 2 ? deCueva : base;
      if (hayPiso) {
        let tipo = en(piso, mi, mj);
        // los pisos sueltos (pasto, tierra, arena) se desparraman sobre los vecinos
        const ax = X + (fbm(x * 2.4 + 50, y * 2.4) - .5) * .9, ay = Y + (fbm(x * 2.4, y * 2.4 + 50) - .5) * .9, ai = Math.floor(ax), aj = Math.floor(ay);
        if ((ai !== mi || aj !== mj) && celda(ai, aj)) {
          const t2 = en(piso, ai, aj), nat = celda(ai, aj) === 2 ? deCueva : base, m2 = t2 ? MATERIALES[PISOS[t2]] : nat, m1 = tipo ? MATERIALES[PISOS[tipo]] : m;
          if (m2 && m1 && m2 !== m1 && (m2.blando || m1.blando)) { tipo = t2; m = nat; }
        }
        if (tipo && PISOS[tipo]) { m = MATERIALES[PISOS[tipo]]; if (PISOS[tipo].startsWith('alf')) c.orla = orla(piso, X, Y, tipo); }
      }
      let [col, h, g] = m.f(x, y, c);
      if (m.piedra) { // musgo (o nieve, o arena) en las juntas y contra las paredes
        const q = lim(paso(.5, .72, fbm(x * 1.9 + 70, y * 1.9)) * e.cuanto * (paso(-1.4, 0, d) + c.junta * .7) * (.5 + c.grano));
        if (q > .01) { col = mezcla(col, tono(e.musgo, .7 + ruido(x * 26, y * 26) * .5), q); h += q * 4; g *= 1 - q; }
      }
      col = tono(col, 1 - paso(-.5, 0, d) * .22); // mugre al pie de la pared
      poner(i, col, h, g);
      if (hayTerreno) {
        let tx = X + (fbm(x * 2.2 + 5, y * 2.2) - .5) * .7, ty = Y + (fbm(x * 2.2, y * 2.2 + 5) - .5) * .7;
        if (!celda(Math.floor(tx), Math.floor(ty))) { tx = X; ty = Y; }
        const tipo = en(terreno, Math.floor(tx), Math.floor(ty));
        if (tipo && TERRENOS[tipo]) {
          const q = orla(terreno, tx, ty, tipo), r = TERRENOS[tipo].f(c, col, paso(0, .32, q), q, x, y);
          poner(i, r[0], r[1], r[2]);
        }
      }
    } else if (d < .55) {
      const esquina = qx && qy, t = esquina ? Math.round(x + qx) + Math.atan2(qy, qx) * .32 : qx ? y : x;
      let r = (cueva > .45 && construida ? PAREDES.roca : pared)(x, y, d, t, c);
      if (hojas && r[3] < .5 - d * 2.2) { const q = MATERIALES.pasto.f(x, y, c); r = [tono(q[0], .7), q[1], 0]; } // sotobosque entre las copas
      if (!r) r = fuera(x, y, d, c);
      else if (!hojas) {
        const q = lim(paso(.56, .74, fbm(x * 2.3, y * 2.3 + 40)) * e.cuanto * .75);
        if (q > .01) { r[0] = mezcla(r[0], tono(e.musgo, .7 + ruido(x * 26, y * 26) * .5), q); r[1] += q * 4; }
      }
      poner(i, r[0], r[1], r[2]);
    } else { const r = fuera(x, y, d, c); poner(i, r[0], r[1], r[2]); }
  }
}

// ───────── Paredes interiores y puertas (sobre las líneas de la cuadrícula) ─────────
function tabique(plan, e, { x, y, v }, medio, fn) {
  const a = v ? x - medio : x - .1, b = v ? y - .1 : y - medio, an = v ? medio * 2 : 1.2, al = v ? 1.2 : medio * 2;
  for (let py = Math.max(0, (b * P | 0) - OY); py < Math.min(H, (b + al) * P - OY); py++)
    for (let px = Math.max(0, (a * P | 0) - OX); px < Math.min(W, (a + an) * P - OX); px++) {
      const X = (px + OX + .5) / P, Y = (py + OY + .5) / P, lado = v ? X - x : Y - y, largo = v ? Y - y : X - x;
      const r = fn(lado, largo, X, Y, v ? Y : X);
      if (r) { const i = py * W + px; if (r[1] * k >= alto[i] || dentro[i] <= 0) { poner(i, r[0], r[1], r[2] || 0); marca[i] = 2; } }
    }
}
const muroFino = (e) => (lado, largo, X, Y, t) => {
  const fin = Math.max(0, -largo, largo - 1), d = .15 - Math.hypot(lado, fin); if (d <= 0) return null;
  const grano = fbm(X * 9, Y * 9);
  if (e.pared === 'madera') { const g = fbm(t * 2, lado * 30 + 5), nudo = Math.min(Math.abs(largo), Math.abs(largo - 1)) < .09; return [tono(mezcla(e.muro[0], e.muro[1], nudo ? .9 : .35 + g * .4), (.6 + g * .7) * (.5 + paso(0, .03, d) * .5)), (nudo ? 48 : 42) + paso(0, .06, d) * 6, .2]; }
  if (e.pared === 'roca' || e.pared === 'carne' || e.pared === 'hielo') { const r = PAREDES[e.pared](X, Y, d, t, { e, grano, manchas: .5 }); return [r[0], r[1] * .9 + paso(0, .08, d) * 8, r[2]]; }
  const [b, id] = losas(t, .5, 1, e.pared === 'ladrillo' ? .26 : .44), junta = Math.min(b, d);
  const c = mezcla(e.junta, tono(mezcla(e.pared === 'follaje' ? e.piso[0] : e.muro[0], e.pared === 'follaje' ? e.piso[1] : e.muro[1], id), .78 + grano * .46), paso(0, .035, junta));
  const q = lim(paso(.56, .74, fbm(X * 2.3, Y * 2.3 + 40)) * e.cuanto * .75);
  return [mezcla(c, e.musgo, q), 36 + paso(0, .06, d) * 8 + paso(.004, .06, b) * 5 + id * 3, .1];
};
function puerta(plan, e, p, dm) {
  // para los jugadores, una puerta secreta es exactamente una pared
  if (p.tipo === 'secreta' && !dm) { tabique(plan, e, p, .17, muroFino(e)); return; }
  tabique(plan, e, p, .2, (lado, largo, X, Y, t) => {
    if (largo < 0 || largo > 1) return null;
    if (p.tipo === 'secreta') { const m = muroFino(e)(lado, largo, X, Y, t); return m && [mezcla(m[0], [150, 70, 160], .55), m[1]]; }
    if (largo < .08 || largo > .92) return Math.abs(lado) < .19 ? [tono(e.piedra || e.muro[1], .85 + fbm(X * 9, Y * 9) * .4), 46 + paso(0, .05, .19 - Math.abs(lado)) * 5] : null;
    if (p.tipo === 'reja') {
      const barrote = Math.hypot(lado, (parte(largo * 6) - .5) / 6);
      return barrote < .042 ? [[128, 122, 120], 40 - barrote * 160, 1.5] : Math.abs(lado) < .024 ? [[78, 74, 74], 26, 1] : null;
    }
    const g = .1 - Math.abs(lado); if (g <= 0) return null;
    if (Math.hypot(Math.abs(lado) - .05, largo - .8) < .035) return [[206, 166, 82], 37, 1.8];
    const banda = Math.abs(Math.abs(largo - .5) - .27) < .035, tabla = Math.abs(parte(largo * 7) - .5) > .44;
    return banda ? [[84, 80, 80], 34, 1.2] : [tono(madera(Y * (p.v ? 1 : 6), X * (p.v ? 6 : 1), [136, 86, 46]), (tabla ? .55 : 1) * (.6 + paso(0, .03, g) * .4)), 30 + paso(0, .03, g) * 3, .3];
  });
}

// ───────── Objetos ─────────
const MUESTRAS = [[.25, .25], [.75, .75], [.75, .25], [.25, .75]], DOS = MUESTRAS.slice(0, 2);
function dibujarObjeto(o, e) {
  const def = OBJETOS[o.id]; if (!def) return;
  const esc = o.esc || 1, g = (o.giro || 0) * Math.PI / 180, c = Math.cos(g), s = Math.sin(g), R = Math.hypot(def.r[0], def.r[1]) * esc + .1;
  const cx = lim((o.x * P | 0) - OX, 0, W - 1), cy = lim((o.y * P | 0) - OY, 0, H - 1), corrX = o.x * 3.71 + 5, corrY = o.y * 3.13 + 9;
  const muestras = def.cat === 'Vegetación' && def.r[0] * esc > 1 ? DOS : MUESTRAS; // a las copas grandes les alcanza con dos
  const centro = alto[cy * W + cx] / k, apoyo = centro > 15 && def.cat !== 'Vegetación' && !def.fijo && !def.plano ? centro : 0; // apoyado sobre una mesa o un muro
  for (let py = Math.max(0, ((o.y - R) * P | 0) - OY); py < Math.min(H, (o.y + R) * P - OY); py++)
    for (let px = Math.max(0, ((o.x - R) * P | 0) - OX); px < Math.min(W, (o.x + R) * P - OX); px++) {
      let n = 0, luces = 0, r0 = 0, r1 = 0, r2 = 0, h = 0, b = 0, tipoLuz = -1;
      for (const [mx, my] of muestras) { // varias muestras por píxel: bordes sin dientes
        const dx = (px + OX + mx) / P - o.x, dy = (py + OY + my) / P - o.y, u = (dx * c + dy * s) / esc, v = (-dx * s + dy * c) / esc;
        if (Math.abs(u) > def.r[0] + .08 || Math.abs(v) > def.r[1] + .08) continue;
        const r = def.d(u, v, u + corrX, v + corrY, e);
        if (!r) continue;
        n++; r0 += r[0][0]; r1 += r[0][1]; r2 += r[0][2]; h += r[1];
        if (r[2] < 0) { luces++; tipoLuz = r[2]; } else b += r[2] || 0;
      }
      if (!n) continue;
      h /= n;
      const i = py * W + px, piso = alto[i] / k;
      let z;
      if (def.fijo) z = h;
      else if (h < 0) { if (piso > 25) continue; z = Math.min(piso, 8) + h; }
      else if (def.plano) { if (piso > 25) continue; z = piso + h; }
      else { const t = paso(2, 12, h); z = apoyo ? apoyo + h * esc : Math.min(piso, 12) * (1 - t) + 7 * t + h * esc; if (z < piso - 3) continue; }
      const q = n / muestras.length, j = i * 3;
      alb[j] += (r0 / n - alb[j]) * q; alb[j + 1] += (r1 / n - alb[j + 1]) * q; alb[j + 2] += (r2 / n - alb[j + 2]) * q;
      alto[i] = (piso + (z - piso) * q) * k;
      if (luces * 2 >= muestras.length) brillo[i] = tipoLuz; else if (q > .5 || brillo[i] >= 0) brillo[i] = Math.max(0, brillo[i]) * (1 - q) + b / n * q;
      if (q >= .5) marca[i] = 1;
    }
}

// ───────── Luz ─────────
function desenfocar(src, r, w = W, h = H) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h), n = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) { const f = y * w; let s = 0; for (let x = -r; x <= r; x++) s += src[f + lim(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[f + x] = s * n; s += src[f + Math.min(w - 1, x + r + 1)] - src[f + Math.max(0, x - r)]; } }
  const s = new Float32Array(w); // por columnas, pero recorriendo fila por fila: mucho menos salto de memoria
  for (let y = -r; y <= r; y++) { const f = lim(y, 0, h - 1) * w; for (let x = 0; x < w; x++) s[x] += t[f + x]; }
  for (let y = 0; y < h; y++) { const f = y * w, a = Math.min(h - 1, y + r + 1) * w, b = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { o[f + x] = s[x] * n; s[x] += t[a + x] - t[b + x]; } }
  return o;
}
/** La lava, el veneno y la energía arcana alumbran a su alrededor. */
function lucesDeTerreno(plan) {
  const luces = [];
  for (let j = 0; j < plan.filas; j += 2) for (let i = 0; i < plan.cols; i += 2) {
    const suma = new Map();
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      if (i + a >= plan.cols || j + b >= plan.filas) continue;
      const n = (j + b) * plan.cols + i + a, t = plan.terreno[n]; if (!t || !plan.grilla[n] || !TERRENOS[t]?.luz) continue;
      const s = suma.get(t) || [0, 0, 0]; suma.set(t, [s[0] + 1, s[1] + i + a + .5, s[2] + j + b + .5]);
    }
    for (const [t, [n, x, y]] of suma) luces.push({ x: x / n, y: y / n, c: TERRENOS[t].luz, radio: 3.6, alto: 60, sin: true, f: (.25 + n * .12) * (t === 2 ? 1 : .6) });
  }
  return luces;
}
const PROPIA = { '-1': [1.75, 1.3, .9], '-2': [1.4, 1.4, 1.4], '-3': [.8, .95, .72] }; // luz que emite cada tipo de brillo negativo

function iluminar(plan, e, antorchas) {
  const medio = desenfocar(alto, Math.max(1, Math.round(16 * k))), fino = desenfocar(alto, Math.max(1, Math.round(4 * k)));
  const sol = [-.5, -.62, .6], fuerzaSol = antorchas ? e.sol || 0 : 1;
  const amb = antorchas ? e.amb : e.sol ? [.46, .52, .62] : [.58, .59, .64], colSol = antorchas ? [1, .78, .56] : [1, .95, .84];
  const nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N), L = new Float32Array(N * 3), spec = new Float32Array(N * 3);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const i = py * W + px, h = alto[i];
    let a = alto[px ? i - 1 : i] - alto[px < W - 1 ? i + 1 : i], b = alto[py ? i - W : i] - alto[py < H - 1 ? i + W : i];
    const m = Math.sqrt(a * a + b * b + 16 * k * k * 2); nx[i] = a /= m; ny[i] = b /= m; const c = nz[i] = 5.657 * k / m;
    const ao = lim(1 - Math.max(0, medio[i] - h) * .026 / k - Math.max(0, fino[i] - h) * .045 / k, .2, 1);
    let sombra = 1;
    if (fuerzaSol) for (let t = 3 * k; t < 120 * k; t += 2.5 * k + t * .06) {
      const sx = px - t * .63 | 0, sy = py - t * .78 | 0; if (sx < 0 || sy < 0) break;
      const sobra = alto[sy * W + sx] - h - t * .75;
      if (sobra > 0) { sombra = Math.min(sombra, 1 - sobra / (t * .2 + 2 * k)); if (sombra < .12) { sombra = .12; break; } } // penumbra: más difusa cuanto más lejos
    }
    const cara = Math.max(0, a * sol[0] + b * sol[1] + c * sol[2]);
    const d = cara * fuerzaSol * .88 * sombra, luna = antorchas ? cara * .2 * ao : 0, cielo = .82 + c * .18;
    if (fuerzaSol && brillo[i] > 0) { const q = Math.max(0, a * -.28 + b * -.35 + c * .894) ** 30 * brillo[i] * sombra * .3 * fuerzaSol; spec[i * 3] += q; spec[i * 3 + 1] += q * .95; spec[i * 3 + 2] += q * .85; }
    L[i * 3] = amb[0] * ao * cielo + d * colSol[0] + luna * .55;
    L[i * 3 + 1] = amb[1] * ao * cielo + d * colSol[1] + luna * .7;
    L[i * 3 + 2] = amb[2] * ao * cielo + d * colSol[2] + luna;
  }
  if (antorchas) {
    const luces = lucesDeTerreno(plan);
    for (const o of plan.objetos) { const l = OBJETOS[o.id]?.luz; if (l) luces.push({ x: o.x, y: o.y, c: l.c || e.fuego, radio: l.radio * Math.sqrt(o.esc || 1), alto: l.alto, sin: l.sin, f: (l.f || 1) * (l.sin ? .35 : 1) }); }
    for (const l of luces) {
      const lx = l.x * P - OX, ly = l.y * P - OY, lz = l.alto * k, radio = l.radio * P, r = l.c[0] / 255, g = l.c[1] / 255, b = l.c[2] / 255, n = 1 / radio, lejos = 1 / (P * 3.6);
      for (let py = Math.max(0, ly - radio | 0); py < Math.min(H, ly + radio); py++)
        for (let px = Math.max(0, lx - radio | 0); px < Math.min(W, lx + radio); px++) {
          const dx = lx - px, dy = ly - py, dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > radio) continue;
          const halo = l.sin ? 0 : (1 - dist / (P * 1.1)); if (halo > 0) { const j = (py * W + px) * 3, f = halo * halo * .2 * l.f; spec[j] += f * r; spec[j + 1] += f * g; spec[j + 2] += f * b; } // aire iluminado alrededor de la llama
          const i = py * W + px, h = alto[i], dz = Math.max(6 * k, lz - h), m = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const inc = (nx[i] * dx + ny[i] * dy + nz[i] * dz) / m;
          if (inc <= 0) continue;
          const q = 1 - dist * n, caida = q * q / (1 + dist * lejos);
          if (inc * caida < .006) continue;
          let vis = 1; // sombra: se recorre el relieve hacia la llama
          if (!l.sin) for (let t = 5 * k; t < dist - 10 * k; t += 4 * k + t * .06) {
            const u = t / dist, sy = py + dy * u | 0, sx = px + dx * u | 0; if (sx < 0 || sy < 0 || sx >= W || sy >= H) break; // la llama quedó afuera del recorte
            const sobra = alto[sy * W + sx] - (h + dz * u);
            if (sobra > 0) { vis -= sobra * .09 / k; if (vis <= .05) { vis = .05; break; } }
          }
          const f = inc * caida * vis * 3.7 * l.f, lejano = 1 - dist * n * .28; // la luz se vuelve más rojiza al alejarse
          const j = i * 3; L[j] += f * r; L[j + 1] += f * g * lejano; L[j + 2] += f * b * lejano * lejano;
          if (brillo[i] > .05) {
            const hz = dz / m + 1, hx = dx / m, hy = dy / m, s = Math.max(0, (nx[i] * hx + ny[i] * hy + nz[i] * hz) / Math.sqrt(hx * hx + hy * hy + hz * hz)) ** 40 * caida * vis * brillo[i] * l.f;
            spec[j] += s * r; spec[j + 1] += s * g; spec[j + 2] += s * b;
          }
        }
    }
  }
  // resplandor de lo que emite luz, a un cuarto de tamaño
  const w4 = Math.ceil(W / 4), h4 = Math.ceil(H / 4), resplandor = [0, 1, 2].map(() => new Float32Array(w4 * h4)); let brilla = false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (brillo[i] >= 0) continue; brilla = true; const q = (y >> 2) * w4 + (x >> 2), p = PROPIA[brillo[i]] || PROPIA[-2]; for (let c = 0; c < 3; c++) resplandor[c][q] += alb[i * 3 + c] / 255 * p[c] / 16; }
  const suaves = brilla ? resplandor.map(b => desenfocar(desenfocar(b, Math.max(1, Math.round(P * .045)), w4, h4), Math.max(1, Math.round(P * .07)), w4, h4)) : null;

  const img = new Uint8ClampedArray(N * 4), oscuro = e.tapar ?? .78, v = [0, 0, 0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, tapar = dentro[i] > .55 ? 1 - paso(.5, 2.4, dentro[i]) * oscuro : 1, propia = brillo[i] < 0 ? PROPIA[brillo[i]] || PROPIA[-2] : null;
    for (let c = 0; c < 3; c++) v[c] = (alb[i * 3 + c] / 255 * (propia ? propia[c] : L[i * 3 + c]) * 1.38 + spec[i * 3 + c]) * tapar;
    if (suaves) { // interpolado para que no se vean los cuadraditos
      const gx = lim((x - 1.5) / 4, 0, w4 - 1.001), gy = lim((y - 1.5) / 4, 0, h4 - 1.001), a = gx | 0, b = gy | 0, fx = gx - a, fy = gy - b, q = b * w4 + a;
      for (let c = 0; c < 3; c++) { const s = suaves[c]; v[c] += ((s[q] * (1 - fx) + s[q + 1] * fx) * (1 - fy) + (s[q + w4] * (1 - fx) + s[q + w4 + 1] * fx) * fy) * .55; }
    }
    const gris = v[0] * .3 + v[1] * .59 + v[2] * .11;
    for (let c = 0; c < 3; c++) { const t = Math.max(0, gris + (v[c] - gris) * 1.1); const q = Math.pow(1 - Math.exp(-t * 1.25), .94); img[i * 4 + c] = 255 * (q * .7 + q * q * (3 - 2 * q) * .3); } // las luces fuertes se aplastan en vez de quemarse
    img[i * 4 + 3] = 255;
  }
  return img;
}

// ───────── Pergamino: todo en tinta ─────────
function pergamino(plan) {
  const { cols, filas, grilla, piso = [] } = plan, img = new Uint8ClampedArray(N * 4);
  const esPiso = (i, j) => i >= 0 && j >= 0 && i < cols && j < filas && grilla[j * cols + i] > 0;
  const luz = (i) => alb[i * 3] + alb[i * 3 + 1] + alb[i * 3 + 2];
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const i = py * W + px, x = (px + OX + .5) / P, y = (py + OY + .5) / P, o = i * 4, ci = Math.floor(x), cj = Math.floor(y), adentro = esPiso(ci, cj);
    let papel = .86 + fbm(x * 1.3, y * 1.3, 5) * .2 + fbm(x * 30, y * 30, 2) * .06 - .03;
    let d = 9, t = 0;
    for (let b = cj - 1; b <= cj + 1; b++) for (let a = ci - 1; a <= ci + 1; a++)
      if (esPiso(a, b) !== adentro) d = Math.min(d, Math.hypot(Math.max(a - x, x - a - 1, 0), Math.max(b - y, y - b - 1, 0)));
    if (!adentro && d < .11) t = .95;
    else if (!adentro && d < .75 + fbm(x * 3, y * 3) * .25) {
      const [, id] = celdas(x * 2.6, y * 2.6), a = id * 3.14;
      if (Math.abs(parte((x * Math.cos(a) + y * Math.sin(a)) * 11) - .5) < .14) t = .7;
    } else if (adentro && (Math.abs(x - Math.round(x)) < .012 || Math.abs(y - Math.round(y)) < .012)) t = .28;
    const tr = adentro ? plan.terreno[cj * cols + ci] : 0, mat = adentro ? PISOS[piso[cj * cols + ci] || 0] : null;
    if (mat && !tr && t < .3) {
      const m = MATERIALES[mat];
      if (mat === 'madera' || mat === 'parquet') t = Math.max(t, losas(x, y, .25, 2.6)[0] < .012 ? .4 : 0);
      else if (mat.startsWith('alf')) t = Math.max(t, .16 + (Math.abs(Math.abs(parte(x) - .5) + Math.abs(parte(y) - .5) - .36) < .025 ? .35 : 0));
      else if (m.blando) { const [b, id] = celdas(x * 3.4, y * 3.4); t = Math.max(t, id > .55 && b > .55 ? .45 : 0); }
      else if (mat !== 'losas') t = Math.max(t, celdas(x * 2.6, y * 2.6)[0] < .05 ? .3 : 0);
    }
    if (tr && t < .3) t = tr === 3 ? .82 : Math.abs(parte(y * (tr === 5 ? 3.5 : 7) + Math.sin(x * 9) * .05) - .5) < .1 ? .55 : tr === 2 ? .2 : tr === 4 || tr === 9 ? .14 : .04;
    if (marca[i] === 1 && adentro) { // los objetos salen dibujados por su propio relieve
      const a = px < W - 1 ? i + 1 : i, b = py < H - 1 ? i + W : i, salto = Math.hypot(alto[i] - alto[a], alto[i] - alto[b]) / k, tinte = Math.max(Math.abs(luz(i) - luz(a)), Math.abs(luz(i) - luz(b)));
      const borde = marca[a] !== 1 || marca[b] !== 1 || (px && marca[i - 1] !== 1) || (py && marca[i - W] !== 1);
      t = borde ? .9 : Math.max(paso(5 / k * .55, 12 / k * .55, salto) * .85, paso(130, 260, tinte) * .7);
      papel *= .93 + luz(i) / 765 * .14;
    }
    for (let n = 0; n < 3; n++) img[o + n] = [226, 208, 170][n] * papel * (1 - t) + [38, 26, 16][n] * t;
    img[o + 3] = 255;
  }
  return img;
}

/** zona: [x, y, ancho, alto] en casillas, para dibujar solo un pedazo del plano. */
function dibujar(plan, { px, antorchas, dm, zona = [0, 0, plan.cols, plan.filas] }) {
  sembrar(plan.semilla || 7);
  P = px; k = P / 80; OX = zona[0] * P; OY = zona[1] * P; W = zona[2] * P; H = zona[3] * P; N = W * H;
  alto = new Float32Array(N); alb = new Float32Array(N * 3); brillo = new Float32Array(N); dentro = new Float32Array(N); marca = new Uint8Array(N);
  const e = ESTILOS[plan.estilo] || ESTILOS.cripta;
  // sin la vista del DM, lo oculto no llega ni al dibujo ni a las luces
  const visibles = dm ? plan : { ...plan, objetos: plan.objetos.filter(o => !o.oculto) };
  const capa = (o) => { const d = OBJETOS[o.id]; return !d ? 0 : d.fijo ? 0 : d.plano ? 1 : d.cat === 'Vegetación' && d.r[0] > 1 ? 3 : 2; };
  const objetos = visibles.objetos.map((o, n) => [capa(o), n, o]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(t => t[2]);
  if (plan.estilo === 'tinta') {
    for (const o of objetos) dibujarObjeto(o, e);
    return { img: pergamino(visibles), W, H };
  }
  suelo(plan, e);
  for (const p of plan.tabiques) tabique(plan, e, p, .17, muroFino(e));
  for (const o of objetos) if (capa(o) < 3) dibujarObjeto(o, e);
  for (const p of plan.puertas) puerta(plan, e, p, dm);
  for (const o of objetos) if (capa(o) === 3) dibujarObjeto(o, e);
  return { img: iluminar(visibles, e, antorchas), W, H };
}

self.onmessage = ({ data }) => {
  if (data.tipo === 'catalogo') {
    self.postMessage({
      id: data.id,
      catalogo: Object.entries(OBJETOS).map(([id, o]) => ({ id, n: o.n, r: o.r, cat: o.cat, oculto: !!o.oculto, luz: o.luz ? { c: o.luz.c || null, radio: o.luz.radio } : null })),
      estilos: Object.entries(ESTILOS).map(([id, o]) => ({ id, n: o.n, fuego: o.fuego })),
      pisos: PISOS.map((id, n) => id && { n, id, nombre: MATERIALES[id].n }).filter(Boolean),
      terrenos: TERRENOS.map((t, n) => t && { n, nombre: t.n }).filter(Boolean)
    });
    return;
  }
  const t = performance.now(), r = dibujar(data.plan, data.op);
  self.postMessage({ id: data.id, ...r, ms: performance.now() - t }, [r.img.buffer]);
};
