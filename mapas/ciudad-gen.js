/* Ciudades 3D de Cripta20: piezas de construcción (casas, torres, árboles, barcos) y reparto de calles. */
'use strict';
(function () {
const { azar, hash2, fbm, ruido, Malla, M4 } = Ciudad;
const PI = Math.PI, TAU = PI * 2;
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), mez = (a, b, t) => a + (b - a) * t, suav = (a, b, v) => { v = lim((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const css = c => '#' + c.toString(16).padStart(6, '0');
const rgb = (r, g, b) => (lim(r, 0, 255) << 16) | (lim(g, 0, 255) << 8) | lim(b, 0, 255);
const mezCol = (a, b, t) => rgb(mez(a >> 16, b >> 16, t), mez(a >> 8 & 255, b >> 8 & 255, t), mez(a & 255, b & 255, t));

class Gen {
  constructor(tipo, semilla, k) {
    this.tipo = tipo; this.k = k; this.r = azar(hash2(semilla | 0, tipo.length * 31 + tipo.charCodeAt(0) * 7 + tipo.charCodeAt(1), Math.round(k * 100)) * 4294967296);
    this.s = Math.floor(this.r() * 9999); this.malla = new Malla(1 << 18); this.piezas = []; this.rotulos = []; this.vias = [];
    this.G = 200; this.celdas = this.G * 4; this.occ = new Uint8Array(this.celdas * this.celdas);
    const cv = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
    this.suelo = cv(2048); this.cs = this.suelo.getContext('2d'); this.ps = 2048 / (2 * this.G); this.cs.setTransform(this.ps, 0, 0, this.ps, 1024, 1024); this.cs.lineCap = this.cs.lineJoin = 'round';
    this.luces = cv(512); this.cl = this.luces.getContext('2d'); this.cl.fillStyle = '#000'; this.cl.fillRect(0, 0, 512, 512); this.cl.globalCompositeOperation = 'lighter'; const q = 512 / (2 * this.G); this.cl.setTransform(q, 0, 0, q, 256, 256);
    this.H = () => 0; this.nivel = null; this.niebla = .00055; this.roca = [.2, .185, .17]; this.hondo = [.015, .1, .17]; this.claro = [.1, .34, .36]; this.centro = [0, 4, 0]; this.radio = 110 * k;
    this.vista = { giro: .55, cabeceo: .44, dist: 300 * k };
  }
  rnd(a, b) { return a + (b - a) * this.r(); }
  ent(a, b) { return Math.floor(this.rnd(a, b + 1)); }
  uno(l) { return l[Math.floor(this.r() * l.length)]; }
  si(p) { return this.r() < p; }
  tono(c, a = .08) { const f = 1 + this.rnd(-a, a), h = this.rnd(-a, a) * 40; return rgb((c >> 16) * f + h, (c >> 8 & 255) * f, (c & 255) * f - h); }

  // ---------- Ocupación del suelo ----------
  cel(x, z) { const i = Math.floor((x + this.G) * 2), j = Math.floor((z + this.G) * 2); return i < 0 || j < 0 || i >= this.celdas || j >= this.celdas ? -1 : j * this.celdas + i; }
  recorre(x, z, w, d, rot, f) { const c = Math.cos(rot), s = Math.sin(rot), nx = Math.ceil(w / .42), nz = Math.ceil(d / .42); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const a = (i / nx - .5) * w, b = (j / nz - .5) * d; if (f(this.cel(x + a * c + b * s, z + b * c - a * s)) === false) return false; } return true; }
  libre(x, z, w, d, rot) { return this.recorre(x, z, w, d, rot, i => i >= 0 && !this.occ[i]); }
  marca(x, z, w, d, rot, v = 1) { this.recorre(x, z, w, d, rot, i => { if (i >= 0) this.occ[i] = v; }); }
  disco(x, z, r, v = 1) { const a = Math.ceil(r); for (let i = -a; i <= a; i += .5) for (let j = -a; j <= a; j += .5) if (i * i + j * j <= r * r) { const c = this.cel(x + i, z + j); if (c >= 0) this.occ[c] = v; } }
  marcaSi(f, v = 1) { for (let j = 0; j < this.celdas; j++) for (let i = 0; i < this.celdas; i++) if (f((i + .5) / 2 - this.G, (j + .5) / 2 - this.G)) this.occ[j * this.celdas + i] = v; }
  alturas(x, z, w, d, rot) { const c = Math.cos(rot), s = Math.sin(rot); let a = 1e9, b = -1e9; for (const i of [-.5, 0, .5]) for (const j of [-.5, 0, .5]) { const h = this.H(x + i * w * c + j * d * s, z + j * d * c - i * w * s); a = Math.min(a, h); b = Math.max(b, h); } return [a, b]; }

  // ---------- Pintura del suelo ----------
  mancha(x, z, r, col, a = 1, borde = .5) { const c = this.cs, g = c.createRadialGradient(x, z, r * borde, x, z, r); const n = parseInt(css(col).slice(1), 16), q = `${n >> 16},${n >> 8 & 255},${n & 255}`; g.addColorStop(0, `rgba(${q},${a})`); g.addColorStop(1, `rgba(${q},0)`); c.fillStyle = g; c.beginPath(); c.arc(x, z, r, 0, TAU); c.fill(); }
  parche(x, z, w, d, rot, col, a = 1) { const c = this.cs; c.save(); c.translate(x, z); c.rotate(-rot); c.globalAlpha = a; c.fillStyle = css(col); c.fillRect(-w / 2, -d / 2, w, d); c.restore(); }
  pisa(x, z, w, d, rot, col = 0x8a7a5e) { const c = this.cs; c.save(); c.translate(x, z); c.rotate(-rot); c.globalAlpha = .55; c.fillStyle = css(col); c.filter = 'blur(4px)'; c.fillRect(-w / 2 - .8, -d / 2 - .8, w + 1.6, d + 1.6); c.restore(); }
  luz(x, z, r, a = .8, col = '255,160,70') { const c = this.cl, g = c.createRadialGradient(x, z, 0, x, z, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(.35, `rgba(${col},${a * .42})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.beginPath(); c.arc(x, z, r, 0, TAU); c.fill(); }

  // ---------- Calles ----------
  via(pts, ancho, o = {}) {
    const col = o.col || 0x9c9282, c = this.cs, P = []; let L = 0;
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, n = Math.max(1, Math.round(l / .6)); for (let k = 0; k < n; k++) { const t = k / n; P.push([mez(a[0], b[0], t), mez(a[1], b[1], t), (b[0] - a[0]) / l, (b[1] - a[1]) / l, L + l * t]); } L += l; }
    const u = pts[pts.length - 1], q = P[P.length - 1]; P.push([u[0], u[1], q[2], q[3], L]);
    const traza = (w, co, al) => { c.globalAlpha = al; c.strokeStyle = css(co); c.lineWidth = w; c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.globalAlpha = 1; };
    traza(ancho + 1.3, mezCol(col, 0x2a2018, .5), .5); traza(ancho, col, 1); traza(ancho * .45, mezCol(col, 0xffffff, .12), .45);
    for (const p of P) { const n = Math.ceil(ancho / .42); for (let i = 0; i <= n; i++) { const t = (i / n - .5) * (ancho - .5), k = this.cel(p[0] - p[3] * t, p[1] + p[2] * t); if (k >= 0 && !this.occ[k]) this.occ[k] = 2; } }
    const v = { P, L, ancho, sin: o.sin }; this.vias.push(v); return v;
  }
  enVia(v, s) { const i = lim(Math.round(s / v.L * (v.P.length - 1)), 0, v.P.length - 1); return v.P[i]; }
  // Casas a los dos lados de una calle
  hilera(v, o, f) {
    for (const lado of o.lados || [1, -1]) {
      let s = this.rnd(0, 2);
      while (s < v.L - 3) {
        const w = this.rnd(...o.w), d = this.rnd(...o.d), p = this.enVia(v, s + w / 2), q = v.ancho / 2 + d / 2 + (o.sep || .35), nx = -p[3] * lado, nz = p[2] * lado, x = p[0] + nx * q, z = p[1] + nz * q, rot = Math.atan2(-nx, -nz);
        if (this.r() < (o.prob || 1) && (!o.ok || o.ok(x, z, w, d)) && this.libre(x, z, w - .3, d - .2, rot)) { this.marca(x, z, w, d, rot); f(x, z, rot, w, d); s += w + this.rnd(...(o.hueco || [.05, .7])); } else s += 1.7;
      }
    }
  }
  // Mejor lugar libre sobre una calle cerca de (tx,tz)
  sitio(tx, tz, w, d, ok) {
    let m = null;
    for (const v of this.vias) if (!v.sin) for (let i = 0; i < v.P.length; i += 4) { const p = v.P[i]; for (const l of [1, -1]) {
      const q = v.ancho / 2 + d / 2 + .5, nx = -p[3] * l, nz = p[2] * l, x = p[0] + nx * q, z = p[1] + nz * q, e = Math.hypot(x - tx, z - tz); if (m && e >= m.e) continue;
      const rot = Math.atan2(-nx, -nz); if ((!ok || ok(x, z)) && this.libre(x, z, w, d, rot)) m = { x, z, rot, e };
    } }
    if (m) { this.marca(m.x, m.z, w, d, rot0(m.rot)); m.w = w; m.d = d; } return m;
    function rot0(r) { return r; }
  }
  rotulo(nombre, clase, x, y, z) { this.rotulos.push({ nombre, clase, p: [x, y, z] }); }

  // ---------- Detalles de fachada ----------
  cara(f, hw, hd) { return f === 0 ? (u, v, o) => [u, v, hd + o] : f === 1 ? (u, v, o) => [hw + o, v, -u] : f === 2 ? (u, v, o) => [-u, v, -hd - o] : (u, v, o) => [-hw - o, v, u]; }
  panel(C, u, v, w, h, o, col, mat = 0) { const a = u - w / 2, b = u + w / 2; this.malla.quad(C(a, v, o), C(b, v, o), C(b, v + h, o), C(a, v + h, o), col, mat); }
  ventana(C, u, v, w, h, marco = 0x4a3626, post) {
    const m = this.malla; this.panel(C, u, v - .12, w + .3, h + .26, .06, marco); if (post) { this.panel(C, u - w * .82, v - .05, w * .5, h + .1, .1, post, 4); this.panel(C, u + w * .82, v - .05, w * .5, h + .1, .1, post, 4); }
    m.sem = this.ent(0, 255); this.panel(C, u, v, w, h, .12, 0x6f8ea3, 6); m.sem = 0;
  }
  puerta(C, u, w, h, col = 0x5a3b22) { this.panel(C, u, 0, w + .4, h + .25, .06, 0x3a2a1c); this.panel(C, u, 0, w, h, .12, col, 4); }
  arco(C, u, v, w, h, o, col, mat = 0) { const P = [C(u - w / 2, v, o), C(u + w / 2, v, o)], e = h - w / 2; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI; P.push(C(u + Math.cos(a) * w / 2, v + e + Math.sin(a) * w / 2 * 1.15, o)); } for (let i = 1; i + 1 < P.length; i++) this.malla.tri(P[0], P[i], P[i + 1], col, mat); }

  // ---------- Techos (en coordenadas locales) ----------
  dosAguas(y, w, d, h, al, col, mat, muro, mm = 3) { // cumbrera sobre x
    const m = this.malla, a = w / 2 + al, b = d / 2 + al, c = y - al * h / (d / 2), t = y + h, g = .28, ao = m.ao; m.ao = .95;
    m.quad([-a, c, b], [a, c, b], [a, t, 0], [-a, t, 0], col, mat); m.quad([a, c, -b], [-a, c, -b], [-a, t, 0], [a, t, 0], col, mat);
    const o = mezCol(col, 0x1c120a, .45); m.quad([-a, c - g, b], [a, c - g, b], [a, c, b], [-a, c, b], o, 0); m.quad([a, c - g, -b], [-a, c - g, -b], [-a, c, -b], [a, c, -b], o, 0);
    for (const s of [1, -1]) { m.quad([s * a, c - g, b], [s * a, c, b], [s * a, t, 0], [s * a, t - g * 1.3, 0], o, 4); m.quad([s * a, c - g, -b], [s * a, c, -b], [s * a, t, 0], [s * a, t - g * 1.3, 0], o, 4); }
    m.ao = .9; for (const s of [1, -1]) m.tri([s * w / 2, y, d / 2], [s * w / 2, y, -d / 2], [s * w / 2, t - .1, 0], muro, mm); m.ao = ao;
  }
  cuatroAguas(y, w, d, h, al, col, mat) {
    const m = this.malla, a = w / 2 + al, b = d / 2 + al, r = Math.max(0, (w - d) / 2), q = Math.max(0, (d - w) / 2), c = y - .15, t = y + h, ao = m.ao; m.ao = .95;
    m.quad([-a, c, b], [a, c, b], [r, t, q], [-r, t, q], col, mat); m.quad([a, c, -b], [-a, c, -b], [-r, t, -q], [r, t, -q], col, mat);
    m.quad([a, c, b], [a, c, -b], [r, t, -q], [r, t, q], col, mat); m.quad([-a, c, -b], [-a, c, b], [-r, t, q], [-r, t, -q], col, mat);
    const o = mezCol(col, 0x1c120a, .5); m.caja(0, c - .25, 0, a * 2, .25, b * 2, o); m.ao = ao;
  }
  cupula(x, y, z, r, col, clase = 'media', mat = 10) {
    const P = clase === 'cebolla' ? [[.9, 0], [1.08, .25], [1.13, .52], [1.03, .88], [.76, 1.22], [.42, 1.52], [.17, 1.86], [.06, 2.3], [0, 2.6]] : clase === 'aguja' ? [[1.1, 0], [1.0, .5], [.7, 1.3], [.38, 2.3], [.14, 3.5], [0, 4.6]] : [[1, 0], [.97, .25], [.87, .5], [.7, .72], [.48, .88], [.22, .98], [0, 1.02]];
    const ao = this.malla.ao; this.malla.ao = .95; this.malla.torno(x, y, z, P.map(p => [p[0] * r, p[1] * r]), 16, col, mat, true); this.malla.ao = ao;
  }
  bandera(x, y, z, h, col, l = 2.6) {
    const m = this.malla; m.viga([x, y, z], [x, y + h, z], .16, 0x5a4632); const a = l * .42, N = 5;
    for (let i = 0; i < N; i++) { const q = [[i, 0], [i + 1, 0], [i + 1, 1], [i, 1]].map(([k, j]) => [m.mundo(x + k / N * l, y + h - .1 - j * a - k / N * .25 * (j ? -1 : 1), z), k / N * 255]); for (const t of [0, 1, 2, 0, 2, 3]) m.vert(q[t][0][0], q[t][0][1], q[t][0][2], m.s, 0, m.c, col, 12, 1, q[t][1]); }
  }
  farol(x, z, col = 0xffb55a) { const y = this.H(x, z), m = this.malla; m.pos(x, y, z); m.caja(0, -.5, 0, .22, 3.7, .22, 0x2b2623); m.caja(0, 3.2, 0, .55, .7, .55, col, 8); m.torno(0, 3.9, 0, [[.5, 0], [0, .5]], 4, 0x2b2623); this.luz(x, z, 9, .75); }

  // ---------- Edificios ----------
  planta(x, z, rot, w, d, col = 0x8c857a, mat = 1) { const [a, b] = this.alturas(x, z, w, d, rot), m = this.malla.pos(x, b, z, rot); m.caja(0, a - b - .8, 0, w + .3, b - a + 1.05, d + .3, col, mat); this.pisa(x, z, w, d, rot); m.base = b; return m; }
  casa(x, z, rot, w, d, o = {}) {
    const m = this.planta(x, z, rot, w, d), p = o.pisos || this.ent(1, 3), h = o.h || 2.75, v1 = this.tono(o.muro1 || 0x9a9082, .05), v2 = this.tono(o.muro || 0xd9c8a4, .05), vg = o.vigas, te = this.tono(o.techo, .09);
    let y = .2, W = w, D = d;
    for (let i = 0; i < p; i++) {
      const col = i ? v2 : v1, mat = i ? 3 : (o.m1 == null ? 1 : o.m1); if (i && vg) { W += .45; D += .45; m.caja(0, y - .18, 0, W + .1, .3, D + .1, vg, 4); }
      m.caja(0, y, 0, W, h, D, col, mat);
      for (let f = 0; f < 4; f++) {
        const lar = f % 2 ? D : W, C = this.cara(f, W / 2, D / 2), C2 = (u, v, q) => C(u, v + y, q), n = Math.max(1, Math.floor(lar / 2.3));
        if (i && vg) { for (let k = 0; k <= n; k++) this.panel(C2, (k / n - .5) * (lar - .3), 0, .28, h, .05, vg); this.panel(C2, 0, h - .3, lar, .3, .055, vg); if (n > 1) for (const s of [-1, 1]) { const a = (.5 - 1 / n) * (lar - .3) * s, b = .5 * (lar - .3) * s; m.quad(C2(b, .1, .05), C2(b - .3 * s, .1, .05), C2(a, h * .45, .05), C2(a + .3 * s, h * .45, .05), vg); } }
        if (f === 2 && this.si(.3)) continue;
        for (let k = 0; k < n; k++) { const u = ((k + .5) / n - .5) * (lar - .3); if (!i && f === 0 && k === (n >> 1)) { this.puerta(C2, u, 1.15, 2.05, this.uno([0x5a3b22, 0x6a4526, 0x3f5a4a, 0x6b3026])); continue; } if (this.si(i ? .82 : .5)) this.ventana(C2, u, i ? .95 : 1.05, .8, 1.15, vg || 0x54402c, o.postigos && this.si(.7) ? o.postigos : 0); }
      }
      y += h;
    }
    const al = o.alero || .5, mt = o.mt || 2, pe = o.pend || .95;
    if (o.hip) this.cuatroAguas(y, W, D, Math.min(W, D) * .5 * pe, al, te, mt);
    else if (W >= D ? this.si(.8) : this.si(.15)) this.dosAguas(y, W, D, D / 2 * pe, al, te, mt, v2);
    else { const g = m.dentro(0, 0, 0, PI / 2); this.dosAguas(y, D, W, W / 2 * pe, al, te, mt, v2); m.sem = this.ent(0, 255); this.ventana(this.cara(1, D / 2, W / 2), 0, y + .5, .7, .9, vg || 0x54402c); m.sem = 0; m.vuelve(g); }
    if (o.chim !== 0 && this.si(.7)) { const cx = this.rnd(-.3, .3) * W, t = y + Math.min(W, D) / 2 * pe; m.caja(cx, y - .3, D * .2, .8, t - y + 1.1, .8, 0x80756a, 1); m.caja(cx, t + .8, D * .2, 1, .25, 1, 0x5d544b); }
    if (this.si(.55)) { const q = m.mundo(0, 0, d / 2 + 1); this.luz(q[0], q[2], 6.5, .5); }
    return y;
  }
  torre(x, z, r, h, o = {}) {
    const y = o.y == null ? this.H(x, z) : o.y, m = this.malla.pos(x, y, z, o.rot || 0), n = o.n || 12, col = o.col || 0xa59c8e, mat = o.mat == null ? 1 : o.mat;
    m.torno(0, 0, 0, [[r * 1.15, -(o.pie || 3)], [r * 1.1, 1.2], [r, 2.4], [r, h], [r * 1.2, h + .9], [r * 1.2, h + 1.7], [0, h + 1.7]], n, col, mat);
    const nv = Math.floor(h / 4.6); for (let i = 1; i < nv + 1; i++) for (let k = 0; k < 3; k++) { const a = (k / 3 + i * .17) * TAU, g = m.dentro(0, 0, 0, a); this.ventana(this.cara(0, r, r * Math.cos(PI / n)), 0, i * 4.2 - .6, .55, 1.3, 0x4a443c); m.vuelve(g); }
    const R = r * 1.2, t = h + 1.7;
    if (o.cono) { m.ao = .95; m.torno(0, t, 0, [[R * 1.12, -.1], [R * .62, o.cono * .42], [0, o.cono]], n, o.cono2 || 0x4a5f86, 2); m.ao = null; if (o.ban) this.bandera(0, t + o.cono - .3, 0, 2.6, o.ban); else m.torno(0, t + o.cono - .5, 0, [[.14, 0], [.1, 1.2], [.3, 1.5], [0, 1.9]], 6, 0xd9b25a, 10); }
    else { const q = Math.max(6, Math.round(R * TAU / 2)); for (let i = 0; i < q; i++) { const a = i / q * TAU, g = m.dentro(Math.sin(a) * (R - .3), t, Math.cos(a) * (R - .3), a); m.caja(0, 0, 0, 1, 1, .55, col, mat); m.vuelve(g); } if (o.ban) this.bandera(0, t, 0, 5, o.ban, 3.2); }
    return y + t;
  }
  muralla(a, b, h, g, col = 0xa59c8e, o = {}) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), rot = Math.atan2(dx, dz) - PI / 2, n = Math.max(1, Math.round(l / 9));
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n, x = a[0] + dx * t, z = a[1] + dz * t, L = l / n + .05, Y = o.y == null ? Math.max(this.H(a[0] + dx * i / n, a[1] + dz * i / n), this.H(a[0] + dx * (i + 1) / n, a[1] + dz * (i + 1) / n)) : o.y, m = this.malla.pos(x, Y, z, rot);
      m.caja(0, -5, 0, L, 5 + h, g, col, o.mat == null ? 1 : o.mat); m.caja(0, h - .55, 0, L, .35, g + .5, mezCol(col, 0xffffff, .1), 0);
      const q = Math.max(1, Math.round(L / 2)); for (const s of [1, -1]) for (let k = 0; k < q; k++) m.caja(((k + .5) / q - .5) * L, h - .2, s * (g / 2), L / q * .55, 1.15, .5, col, o.mat == null ? 1 : o.mat);
      this.marca(x, z, L, g + 1.5, rot);
    }
  }
  puertaMuralla(x, z, rot, o = {}) { // mira hacia afuera en +z local
    const col = o.col || 0xa59c8e, c2 = o.cono, y = this.H(x, z), w = 6.5, c = Math.cos(rot), s = Math.sin(rot);
    for (const l of [-1, 1]) this.torre(x + c * l * w, z - s * l * w, 2.9, o.h || 12, { col, cono: c2 ? 6.5 : 0, cono2: c2, ban: o.ban, mat: o.mat, y });
    const m = this.malla.pos(x, y, z, rot), h = (o.h || 12) - 2.5; for (const l of [-1, 1]) m.caja(l * 4.2, -3, 0, 3.4, h + 3, 4.6, col, o.mat == null ? 1 : o.mat); m.caja(0, 5.4, 0, 5.4, h - 5.4, 4.6, col, o.mat == null ? 1 : o.mat);
    for (const f of [0, 2]) { const C = this.cara(f, 0, 2.3); this.arco(C, 0, 0, 5.2, 6.4, .05, 0x1a1411); for (let i = -2; i <= 2; i++) this.panel(C, i, 3.2, .16, 2.6, .12, 0x4a4038); }
    for (let i = -2; i <= 2; i++) for (const q of [-2, 2]) m.caja(i * 1.5, h, q, .9, 1, .5, col, 1);
    this.marca(x, z, 19, 7, rot); this.occDisco = 0; this.luz(x, z, 15, .8);
  }
  templo(x, z, rot, w, d, o) { // nave con torres; frente +z
    const m = this.planta(x, z, rot, w, d), col = o.col || 0xc9bfae, te = o.techo || 0x4d5d72, h = o.h || 9, nw = w * .52;
    m.caja(0, 0, 0, nw, h, d * .94, col, 1); for (const s of [-1, 1]) m.caja(s * (nw / 2 + w * .11), 0, -.5, w * .22, h * .55, d * .78, col, 1);
    let g = m.dentro(0, 0, 0, PI / 2); this.dosAguas(h, d * .94, nw, nw * .62, .5, te, 2, col, 1); m.vuelve(g);
    for (const s of [-1, 1]) { const a = s * nw / 2, b = s * (nw / 2 + w * .22 + .4), q = d * .39; m.ao = .95; m.quad([b, h * .55 - .1, q], [b, h * .55 - .1, -q - 1], [a, h * .8, -q - 1], [a, h * .8, q], te, 2); m.quad([b, h * .55 - .1, q], [a, h * .8, q], [a, h * .5, q], [b, h * .5, q], col); m.quad([b, h * .55 - .1, -q - 1], [a, h * .8, -q - 1], [a, h * .5, -q - 1], [b, h * .5, -q - 1], col); m.ao = null; }
    const tr = d * .1; m.caja(0, 0, -tr, w, h * .96, w * .32, col, 1); g = m.dentro(0, 0, -tr); this.dosAguas(h * .96, w, w * .32, w * .22, .4, te, 2, col, 1); m.vuelve(g);
    const C = this.cara(0, nw / 2, d * .47); this.arco(C, 0, 0, 2.6, 4.2, .1, 0x3a2617, 4); m.sem = 5; { const P = []; for (let i = 0; i < 12; i++) P.push(C(Math.cos(i / 12 * TAU) * 1.5, h * .72 + Math.sin(i / 12 * TAU) * 1.5, .14)); for (let i = 1; i < 11; i++) m.tri(P[0], P[i], P[i + 1], 0x8a5fa8, 6); } m.sem = 0;
    for (const f of [1, 3]) { const L = this.cara(f, nw / 2 + w * .22, d / 2); for (let i = 0; i < 5; i++) { m.sem = 20 + i * 10; this.arco(L, (i - 2) * d * .145 - .5 * (f === 1 ? -1 : 1), 1.1, 1, h * .34, .1, 0x7a86b0, 6); } m.sem = 0; }
    const th = o.torres || h * 1.5; for (const s of o.unaTorre ? [0] : [-1, 1]) { const tx = s * (nw / 2 + .6), tz = d * .4, a = w * .25; m.caja(tx, 0, tz, a, th, a, col, 1); m.caja(tx, th, tz, a + .5, .5, a + .5, mezCol(col, 0xffffff, .2)); for (let f = 0; f < 4; f++) { const K = this.cara(f, a / 2, a / 2), Q = (u, v, q) => { const p = K(u, v, q); return [p[0] + tx, p[1], p[2] + tz]; }; this.arco(Q, 0, th - 3.6, a * .42, 2.9, .08, 0x241d1a); this.arco(Q, 0, th * .45, a * .25, 2.2, .08, 0x241d1a); } const k = m.dentro(tx, 0, tz); this.cuatroAguas(th + .5, a, a, a * 2.1, .2, te, 2); m.caja(0, th + a * 2.1, 0, .18, 1.9, .18, 0xd9b25a, 10); m.caja(0, th + a * 2.1 + 1.1, 0, 1, .18, .18, 0xd9b25a, 10); m.vuelve(k); }
    const q = m.mundo(0, 0, d / 2 + 2); this.luz(q[0], q[2], 14, .9); return m.base + th + w * .5;
  }
  puesto(x, z, rot, col) { const y = this.H(x, z), m = this.malla.pos(x, y, z, rot); for (const i of [-1.3, 1.3]) for (const j of [-.9, .9]) m.caja(i, 0, j, .14, j > 0 ? 2.1 : 2.6, .14, 0x6b4c30); m.caja(0, 0, .2, 2.5, .95, 1.1, 0x8a6238, 4); for (let i = 0; i < 4; i++) { m.ao = .95; const a = -1.6 + i * .8; m.quad([a, 2.05, 1.5], [a + .8, 2.05, 1.5], [a + .8, 2.75, -1.1], [a, 2.75, -1.1], i % 2 ? 0xe9dfc8 : col, 12); m.ao = null; } for (let i = 0; i < 3; i++) m.caja(-.8 + i * .8, .95, .25, .55, .28, .7, this.uno([0xc8452e, 0xd99a2b, 0x6f9a3c, 0xa05a8a, 0xe0c98a])); this.marca(x, z, 3.4, 3, rot); }
  fuente(x, z, r = 3.2, col = 0xb9b1a2, oro) { const m = this.malla.pos(x, this.H(x, z), z); m.torno(0, -.5, 0, [[r, 0], [r, 1.4], [r - .5, 1.4], [r - .5, .9]], 14, col, 1); m.torno(0, 1, 0, [[r - .5, 0], [0, 0]], 14, 0x3f8fa8, 15); m.torno(0, .3, 0, [[.7, 0], [.45, 1.8], [1.5, 2.4], [1.4, 2.5], [.3, 2.5], [.3, 3.6], [.55, 4], [0, 4.5]], 10, oro || col, oro ? 10 : 0); this.disco(x, z, r + 1); }
  pozo(x, z) { const m = this.malla.pos(x, this.H(x, z), z); m.torno(0, -.4, 0, [[1.3, 0], [1.3, 1.4], [.95, 1.4], [.95, .8]], 10, 0x9a9184, 1); m.torno(0, .5, 0, [[1, 0], [0, 0]], 10, 0x1c3a48, 15); for (const s of [-1, 1]) m.caja(s * 1.15, .5, 0, .2, 2.5, .2, 0x6b4c30); this.dosAguas(3, 3, 1.8, .9, .2, 0x7d5a38, 4, 0x7d5a38, 4); this.disco(x, z, 2); }
  molino(x, z, rot, o = {}) {
    const y = this.H(x, z), m = this.malla.pos(x, y, z, rot); this.disco(x, z, 5); this.pisa(x, z, 8, 8, 0);
    m.torno(0, 0, 0, [[4, -2], [3.9, 2], [3.5, 2.2, o.muro || 0xe6dcc6, 3], [2.5, 12, o.muro || 0xe6dcc6, 3]], 12, 0x9a9184, 1); m.ao = .95; m.torno(0, 12, 0, [[2.95, -.2], [2.2, 1.6], [0, 3.6]], 12, o.techo || 0x8a4b32, 2); m.ao = null;
    this.puerta(this.cara(0, 4, 3.85), 0, 1.4, 2.3); this.ventana(this.cara(0, 3, 2.95), 0, 6, .8, 1.2); m.viga([0, 12.2, 1], [0, 12.2, 3.9], .4, 0x5a4230);
    const a = new Malla(2048), p = m.mundo(0, 12.2, 3.7); a.ao = 1; for (let i = 0; i < 4; i++) { const t = i * PI / 2 + .3, c = Math.cos(t), s = Math.sin(t), P = (l, q, z = 0) => [c * l - s * q, s * l + c * q, z]; a.viga(P(0, 0), P(8.6, 0), .28, 0x5a4230); a.quad(P(1.6, .15, .1), P(8.4, .15, .1), P(8.4, 1.75, .3), P(1.6, 1.75, .3), 0xeee4cc, 12); for (let k = 0; k < 6; k++) a.viga(P(1.6 + k * 1.36, 0, .2), P(1.6 + k * 1.36, 1.8, .35), .1, 0x6a5138); }
    this.piezas.push({ malla: a, mat: t => M4.pieza(p[0], p[1], p[2], rot, -t * .55) }); return y + 15;
  }

  // ---------- Vegetación y campo ----------
  arbol(x, z, clase, e = 1, y0) {
    const m = this.malla.pos(x, y0 == null ? this.H(x, z) : y0, z, this.rnd(0, TAU), e * this.rnd(.82, 1.2)), s = this.ent(0, 999); m.base -= 3;
    if (clase === 'pino') { const c = this.tono(0x35573a, .14); m.caja(0, -.6, 0, .5, 2.6, .5, 0x5a4130); m.ao = .8; for (let i = 0; i < 3; i++) m.torno(0, 1.5 + i * 1.9, 0, [[2.1 - i * .5, 0], [0, 3.1 - i * .25]], 7, mezCol(c, 0x7fa05a, i * .12), 5, false, i); m.ao = null; }
    else if (clase === 'cipres') { m.ao = .85; m.torno(0, -.3, 0, [[.25, 0], [.9, 1.2], [1, 3], [.6, 6], [0, 8]], 7, this.tono(0x3b5a38, .1), 5); m.ao = null; }
    else if (clase === 'palmera') { const q = this.rnd(-1, 1); let p = [0, -.4, 0]; for (let i = 1; i <= 5; i++) { const n = [q * i * i * .06, i * 1.35 - .4, 0]; m.viga(p, n, .42 - i * .03, i % 2 ? 0x8b6b45 : 0x7d5f3d); p = n; } const c = this.tono(0x5f8a3a, .12); m.ao = .9; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2, u = Math.cos(a), v = Math.sin(a), P = (l, h, w) => [p[0] + u * l - v * w, p[1] + h, v * l + u * w]; m.quad(P(0, .1, 0), P(1.5, .6, -.45), P(1.5, .75, 0), P(0, .2, 0), c, 5); m.quad(P(0, .1, 0), P(1.5, .6, .45), P(1.5, .75, 0), P(0, .2, 0), c, 5); m.tri(P(1.5, .6, -.45), P(1.5, .75, 0), P(3.2, -.7, 0), c, 5); m.tri(P(1.5, .6, .45), P(1.5, .75, 0), P(3.2, -.7, 0), c, 5); } m.ao = null; }
    else if (clase === 'seco') { m.viga([0, -.4, 0], [.2, 2.6, 0], .4, 0x6e5a48); m.viga([.2, 2.3, 0], [1.3, 4, .5], .2, 0x6e5a48); m.viga([.2, 2, 0], [-1, 3.6, -.5], .2, 0x6e5a48); }
    else if (clase === 'mata') m.bola(0, .35, 0, 1, .75, 1, this.tono(0x58783c, .14), 5, .35, s);
    else { const c = this.tono(clase === 'otono' ? this.uno([0xb5792f, 0xa9552b, 0xc09a3c]) : clase === 'plata' ? this.uno([0x8fb39a, 0xa8c4a2, 0x76a58f]) : clase === 'rosa' ? this.uno([0xd79ab0, 0xc987a8, 0xe3b3bf]) : this.uno([0x5c8236, 0x4f7433, 0x6d8f3f]), .1); m.viga([0, -.5, 0], [0, 2.6, 0], .55, 0x66503a); m.bola(0, 4.1, 0, 2.3, 2, 2.3, c, 5, .35, s); if (Math.hypot(x, z) < this.radio * 1.9) { m.bola(1.1, 3.3, .6, 1.5, 1.3, 1.5, mezCol(c, 0x20351a, .18), 5, .35, s + 3); if (this.si(.6)) m.bola(-.9, 3.5, -.7, 1.6, 1.4, 1.6, c, 5, .35, s + 5); } }
  }
  piedra(x, z, e, col = 0x8d867b) { const m = this.malla.pos(x, this.H(x, z), z, this.rnd(0, TAU)); m.bola(0, e * .15, 0, e, e * this.rnd(.6, 1), e * this.rnd(.7, 1.1), this.tono(col, .08), 0, .5, this.ent(0, 999), .1); }
  bosque(n, r0, r1, clases, o = {}) {
    n = Math.round(n * 2.3); let c = 0; for (let i = 0; i < n * 5 && c < n; i++) { const a = this.r() * TAU, r = Math.sqrt(mez(r0 * r0, r1 * r1, this.r())), x = Math.cos(a) * r, z = Math.sin(a) * r; if (fbm(x * .018, z * .018, this.s + 50, 3) < (o.dens == null ? .48 : o.dens)) continue; const h = this.H(x, z); if (this.nivel != null && h < this.nivel + .6) continue; if (o.ok && !o.ok(x, z, h)) continue; const k = this.cel(x, z); if (k >= 0 && this.occ[k]) continue; if (Math.abs(this.H(x + 1.5, z) - h) > 1.9 || Math.abs(this.H(x, z + 1.5) - h) > 1.9) continue; this.arbol(x, z, this.uno(clases), (o.e || 1) * this.rnd(.85, 1.35)); if (r < 190) this.mancha(x, z, 3, 0x1c2a12, .4, .1); c++; }
  }
  jardines(n, R, clases, e = .62) { let c = 0; for (let i = 0; i < n * 12 && c < n; i++) { const a = this.r() * TAU, r = Math.sqrt(this.r()) * R, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!this.libre(x, z, 2.4, 2.4, 0)) continue; this.disco(x, z, 1); this.arbol(x, z, this.uno(clases), e); this.mancha(x, z, 3, 0x55683a, .8); c++; } }
  campo(x, z, w, d, rot) {
    if (!this.libre(x, z, w, d, rot)) return false; const [a, b] = this.alturas(x, z, w, d, rot); if (b - a > 5 || (this.nivel != null && a < this.nivel + .7)) return false; this.marca(x, z, w + 1, d + 1, rot, 3);
    const t = this.uno([[0xc9a94e, 0xb4923c], [0x7f9a45, 0x5f7c34], [0x8a6a45, 0x735536], [0xd2bb68, 0xbda352]]); this.parche(x, z, w, d, rot, t[0]); for (let i = .9; i < w; i += 1.8) { const c = Math.cos(rot), s = Math.sin(rot), q = i - w / 2; this.parche(x + q * c, z - q * s, .8, d, rot, t[1]); }
    const m = this.malla, c = Math.cos(rot), s = Math.sin(rot), P = (u, v) => [x + u * c + v * s, z + v * c - u * s]; if (this.si(.7)) this.valla([P(-w / 2, -d / 2), P(w / 2, -d / 2), P(w / 2, d / 2), P(-w / 2, d / 2), P(-w / 2, -d / 2)]);
    if (t[0] === 0xc9a94e || t[0] === 0xd2bb68) for (let i = 0; i < 5; i++) { const q = P(this.rnd(-.4, .4) * w, this.rnd(-.4, .4) * d); m.pos(q[0], this.H(q[0], q[1]), q[1]); m.torno(0, -.2, 0, [[1.1, 0], [1.2, .8], [.7, 1.7], [0, 2.2]], 8, 0xd6b45a, 13); } return true;
  }
  valla(P) { const m = this.malla; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2.6)); let u = null; for (let k = 0; k <= n; k++) { const x = mez(a[0], b[0], k / n), z = mez(a[1], b[1], k / n), y = this.H(x, z); m.pos(0, 0, 0); m.base = y - 2; m.caja(x, y - .3, z, .2, 1.35, .2, 0x7a5f42); if (u) for (const h of [.4, .8]) m.viga([u[0], u[1] + h, u[2]], [x, y + h, z], .12, 0x8a6d4c); u = [x, y, z]; } } }
  puente(a, b, w, y, o = {}) { // arco entre dos puntos [x,z]; y = altura de los extremos
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), rot = Math.atan2(dx, dz) - PI / 2, m = this.malla.pos((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, rot), col = o.col || 0xa59c8e, mat = o.mat == null ? 1 : o.mat, N = 12, f = o.flecha == null ? 1.6 : o.flecha, y2 = o.y2 == null ? y : o.y2; m.base = y - 4;
    const al = t => mez(y, y2, t) + f * Math.sin(t * PI); for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, x0 = (t0 - .5) * l, x1 = (t1 - .5) * l, h0 = al(t0), h1 = al(t1), g = o.g || .6, W = w / 2;
      m.quad([x0, h0, W], [x1, h1, W], [x1, h1, -W], [x0, h0, -W], o.piso || mezCol(col, 0xffffff, .08), o.mp || 14); for (const s of [1, -1]) { m.quad([x0, h0 - g, s * W], [x1, h1 - g, s * W], [x1, h1 + .1, s * W], [x0, h0 + .1, s * W], col, mat); if (o.baranda !== 0) { m.viga([x0, h0 + .9, s * W], [x1, h1 + .9, s * W], .28, col, 0); m.caja(x0, h0, s * W, .22, .9, .22, col); } } m.quad([x0, h0 - g, W], [x1, h1 - g, W], [x1, h1 - g, -W], [x0, h0 - g, -W], mezCol(col, 0, .3), 0); }
    if (o.pilas) for (let i = 1; i < o.pilas; i++) { const t = i / o.pilas, x = (t - .5) * l, q = m.mundo(x, 0, 0), s = Math.min(this.H(q[0], q[2]), y) - 1; m.caja(x, s, 0, 1.8, al(t) - s - .5, w * .8, col, mat); }
  }
  rocaAgua(x, z, e, y) { const m = this.malla.pos(x, y, z, this.rnd(0, TAU)); m.bola(0, 0, 0, e, e * .8, e, this.tono(0x7d776e, .08), 0, .5, this.ent(0, 999), .1); }

  // ---------- Barcos ----------
  barco(e, velas, o = {}) {
    const m = new Malla(4096); m.pos(0, 0, 0, 0, e); m.ao = .9; const E = [[-5.6, 1.5, 1.5], [-4, 1.9, .8], [-1, 2.15, .3], [2, 2, .35], [4.4, 1.25, .8], [6.4, .08, 1.6]], ca = o.casco || 0x6b4428, fr = o.franja || 0xb08a4a;
    for (let i = 0; i + 1 < E.length; i++) { const [x0, w0, s0] = E[i], [x1, w1, s1] = E[i + 1]; for (const s of [1, -1]) { m.quad([x0, -1.1, 0], [x1, -1.1, 0], [x1, .3, s * w1 * .85], [x0, .3, s * w0 * .85], mezCol(ca, 0, .3), 4); m.quad([x0, .3, s * w0 * .85], [x1, .3, s * w1 * .85], [x1, 1.1 + s1, s * w1], [x0, 1.1 + s0, s * w0], ca, 4); m.quad([x0, 1 + s0, s * (w0 + .05)], [x1, 1 + s1, s * (w1 + .05)], [x1, 1.3 + s1, s * (w1 + .05)], [x0, 1.3 + s0, s * (w0 + .05)], fr); } m.quad([x0, .85, w0 * .93], [x1, .85, w1 * .93], [x1, .85, -w1 * .93], [x0, .85, -w0 * .93], 0xa9814f, 4); }
    m.quad([-5.6, -1.1, 0], [-5.6, .3, 1.28], [-5.6, 2.6, 1.5], [-5.6, 2.6, -1.5], ca, 4); m.tri([-5.6, -1.1, 0], [-5.6, 2.6, -1.5], [-5.6, .3, -1.28], ca, 4);
    if (velas) { m.caja(-4.6, .85, 0, 2, 1.5, 2.7, ca, 4, 0xa9814f); const C = (u, v, q) => [-5.62 - q, v, u]; m.sem = 30; for (const u of [-.6, .6]) m.quad(C(u - .3, 1.5, .05), C(u + .3, 1.5, .05), C(u + .3, 2.1, .05), C(u - .3, 2.1, .05), 0x88aabb, 6); m.sem = 0; m.viga([5.6, 2, 0], [8.4, 3.3, 0], .16, 0x6a4c30); m.caja(-5.5, 2.8, 0, .4, .5, .4, 0xffb55a, 8); }
    const V = o.vela || 0xefe6d0; (velas === 2 ? [[2.3, 8.2], [-1.8, 9.6]] : velas ? [[.4, 8.5]] : []).forEach(([x, h]) => { m.viga([x, .8, 0], [x, h + 1, 0], .26, 0x6a4c30); for (const [b, t, w] of [[1.9, h * .58, 2.9], [h * .62, h * .95, 2]]) { m.viga([x, t, -w], [x, t, w], .16, 0x6a4c30); if (o.plegada) { m.viga([x + .1, t - .2, -w * .9], [x + .1, t - .2, w * .9], .5, V); continue; } for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const P = (i, j) => { const u = i / 4, v = j / 3; return [x + .15 + Math.sin(v * PI) * Math.sin(u * PI) * 1.1, mez(t, b, v), (u - .5) * 2 * w * (1 + .1 * v)]; }; m.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), i === 1 || i === 2 ? V : (o.vela2 || V), 12); } } for (const s of [-1, 1]) m.viga([x, h, 0], [x - .6, 1.2, s * 2], .06, 0x3a2c20); });
    if (velas) { const g = this.malla; this.malla = m; this.bandera(velas === 2 ? -1.8 : .4, velas === 2 ? 10.4 : 9.2, 0, 1.2, o.ban || 0xb5332e, 1.8); this.malla = g; } else { m.caja(-1, .9, 0, .5, .15, 3, 0x8a6238); m.caja(1.6, .9, 0, .5, .15, 3, 0x8a6238); }
    return m;
  }
  flota(m, x, z, rot, y, f = 1) { const q = this.r() * 9; this.piezas.push({ malla: m, mat: t => M4.pieza(x, y + Math.sin(t * .9 + q) * .18 * f, z, rot + Math.sin(t * .23 + q) * .02, Math.sin(t * .7 + q) * .022 * f) }); }

  // ---------- Terreno y agua ----------
  terreno(color, N = 200) {
    const m = this.malla, E = i => { const s = i / N * 2 - 1; return 190 * s + 760 * s * s * s * s * s; }, V = []; m.pos(0, -1e4, 0);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = E(i), z = E(j), h = this.H(x, z), e = Math.max(1, Math.abs(E(Math.min(N, i + 1)) - x) * .5), nx = this.H(x - e, z) - this.H(x + e, z), nz = this.H(x, z - e) - this.H(x, z + e), l = Math.hypot(nx, 2 * e, nz); V.push([x, h, z, nx / l, 2 * e / l, nz / l, color(x, z, h, 2 * e / l)]); }
    const W = this.nivel != null ? new Malla(1 << 15) : null; if (W) W.pos(0, -1e4, 0);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = V[j * (N + 1) + i], b = V[j * (N + 1) + i + 1], c = V[(j + 1) * (N + 1) + i + 1], d = V[(j + 1) * (N + 1) + i]; for (const p of [a, d, c, a, c, b]) m.vert(p[0], p[1], p[2], p[3], p[4], p[5], p[6], 7, 1, 1); if (W && (!this.conAgua || this.conAgua(a[0], a[2])) && Math.min(a[1], b[1], c[1], d[1]) < this.nivel) for (const p of [a, d, c, a, c, b]) W.vert(p[0], this.nivel, p[2], 0, 1, 0, 0, 0, lim((this.nivel - p[1]) / 12, 0, 1), 1); }
    this.agua = W && W.n ? W : null;
  }
}

// Calles radiales y anillos de una ciudad; devuelve ángulos de las puertas
Gen.prototype.trama = function (R, o = {}) {
  const f = a => 1 + .07 * Math.sin(2 * a + this.s) + .045 * Math.sin(3 * a + this.s * 2), n = o.puertas || 4, a0 = PI / 2, P = (a, r) => [Math.cos(a) * r * f(a), Math.sin(a) * r * f(a)], col = o.col, ps = [], pl = o.plaza || 14, ok = o.ok || (() => true);
  const anillo = (r, w) => { let Q = []; for (let i = 0; i <= 72; i++) { const p = P(i / 72 * TAU, r); if (ok(p[0], p[1])) Q.push(p); else { if (Q.length > 3) this.via(Q, w, { col }); Q = []; } } if (Q.length > 3) this.via(Q, w, { col }); };
  const radial = (a, r0, r1, w, cv) => { let Q = []; for (let i = 0; i <= 14; i++) { const t = i / 14, p = P(a + cv * Math.sin(t * PI), mez(r0, r1, t)); if (ok(p[0], p[1])) Q.push(p); else if (Q.length) break; } if (Q.length > 2) this.via(Q, w, { col }); };
  for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n + (i ? this.rnd(-.18, .18) : 0); ps.push(a); radial(a, pl * .8, R * (o.hasta || 1), 5, this.rnd(-.1, .1)); }
  const an = o.anillos || [.4, .68, .9]; an.forEach((r, i) => anillo(R * r, i === an.length - 1 ? 3 : 3.6));
  for (let i = 0; i < n; i++) { const a = ps[i] + TAU / n / 2 + this.rnd(-.1, .1); radial(a, R * an[0], R * .95, 3.4, this.rnd(-.06, .06)); if (an.length > 2) for (const s of [-1, 1]) radial(a + s * TAU / n / 4, R * an[1], R * .95, 2.8, 0); }
  this.forma = f; return ps;
};
Object.assign(Ciudad, { Gen, lim, mez, suav, mezCol, css, rgb });
})();
