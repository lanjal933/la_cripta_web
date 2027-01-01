// Formas (naturales o rectas) y política del mapa de mundo: reinos, territorios y fronteras.
// Usa las globales de mundo.js y se engancha a las herramientas por EXTRA.
'use strict';

const Politica = (() => {
  const GOBIERNOS = ['Reino', 'Imperio', 'Ducado', 'República', 'Teocracia', 'Magocracia', 'Ciudad libre', 'Clan o tribu', 'Territorio sin ley'];
  const RELACIONES = { '': 'Sin relación', alianza: 'Aliados', comercio: 'Comercian', vasallo: 'Vasallaje', tension: 'Paz tensa', guerra: 'En guerra' };
  const COLORES = ['#c0392b', '#2471a3', '#1e8449', '#b9770e', '#7d3c98', '#117a65', '#a04000', '#2e4053', '#c2185b', '#5d6d1e'];
  const $i = (id) => document.getElementById(id);
  const crear = (tag, props, ...hijos) => { const n = Object.assign(document.createElement(tag), props); n.append(...hijos); return n; };

  const reinos = (p = plan) => p.reinos || [];
  const reinoDe = (id, p = plan) => reinos(p).find((r) => r.id === id);
  const en = (x, y) => {
    const r = plan.politica && x >= 0 && y >= 0 && x < COLS && y < FILAS ? reinoDe(plan.politica[Math.floor(y) * COLS + Math.floor(x)]) : null;
    return r && (verDM || !r.oculto) ? r : null;
  };
  const capa = (nombre) => (plan[nombre]?.length === COLS * FILAS ? plan[nombre] : (plan[nombre] = new Array(COLS * FILAS).fill(0)));
  const claveRel = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  let activo = 0;

  // ───────── Geometría ─────────
  const azar = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  /** Quiebra cada tramo por la mitad, una y otra vez: de un trazo liso sale una costa o una sierra. */
  function natural(pts, cerrado, semilla) {
    const r = azar(semilla), sale = [];
    const partir = (a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], largo = Math.hypot(dx, dy);
      if (largo < 2) return sale.push(a);
      const k = (r() - .5) * .42, m = [(a[0] + b[0]) / 2 - dy * k, (a[1] + b[1]) / 2 + dx * k];
      partir(a, m); partir(m, b);
    };
    for (let i = 0; i < pts.length - (cerrado ? 0 : 1); i++) partir(pts[i], pts[(i + 1) % pts.length]);
    if (!cerrado) sale.push(pts[pts.length - 1]);
    return sale;
  }
  function poligono(pts) {
    const celdas = [];
    for (let j = 0; j < FILAS; j++) {
      const y = j + .5, cortes = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= y) !== (by <= y)) cortes.push(ax + (bx - ax) * (y - ay) / (by - ay));
      }
      cortes.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cortes.length; k += 2) for (let i = Math.max(0, Math.ceil(cortes[k] - .5)); i <= Math.min(COLS - 1, Math.floor(cortes[k + 1] - .5)); i++) celdas.push(j * COLS + i);
    }
    return celdas;
  }
  function banda(pts, ancho) {
    const celdas = new Set(), m = ancho / 2;
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
      for (let j = Math.max(0, Math.floor(Math.min(ay, by) - m)); j < Math.min(FILAS, Math.max(ay, by) + m + 1); j++)
        for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - m)); i < Math.min(COLS, Math.max(ax, bx) + m + 1); i++) {
          const t = Math.max(0, Math.min(1, ((i + .5 - ax) * dx + (j + .5 - ay) * dy) / l));
          if (Math.hypot(i + .5 - ax - dx * t, j + .5 - ay - dy * t) <= m) celdas.add(j * COLS + i);
        }
    }
    return [...celdas];
  }

  // ───────── Herramienta «Forma» ─────────
  let trazo = null; // { pts, arrastre } mientras se arma la forma
  const figura = () => $i('forma-figura').value;
  function contornoDe(pts) {
    const f = figura();
    if (f === 'poligono' || f === 'libre' || f === 'linea') return pts;
    const [a, b] = [pts[0], pts[pts.length - 1]], cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2;
    if (f === 'rect') return [[cx - rx, cy - ry], [cx + rx, cy - ry], [cx + rx, cy + ry], [cx - rx, cy + ry]];
    const n = f === 'hex' ? 6 : f === 'oct' ? 8 : 32, giro = f === 'oct' ? Math.PI / 8 : 0;
    return Array.from({ length: n }, (_, k) => { const t = giro + k / n * Math.PI * 2; return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]; });
  }
  function aplicar(pts) {
    const linea = figura() === 'linea', recta = $i('forma-borde').value === 'recto', que = $i('forma-que').value;
    if (pts.length < (linea ? 2 : 3)) return;
    if (que === 'territorio' && !reinoDe(activo)) { $('ayuda').textContent = 'Primero creá un reino en «Reinos y fronteras».'; return; }
    const semilla = 1 + Math.floor(Math.random() * 1e9), final = recta ? pts : natural(pts, !linea, semilla);
    const celdas = linea ? banda(final, +$i('forma-ancho').value) : poligono(final);
    if (!celdas.length) return;
    recordar();
    const suelo = +$('bioma').value;
    if (que === 'territorio') {
      const t = capa('politica');
      for (const n of celdas) if (plan.bioma[n]) t[n] = activo;
    } else {
      const recto = recta ? capa('recto') : plan.recto;
      for (const n of celdas) {
        if (que === 'mar') plan.bioma[n] = plan.relieve[n] = plan.bosque[n] = 0;
        else {
          if (que === 'tierra' || !plan.bioma[n]) { plan.bioma[n] = suelo; plan.bosque[n] = BOSCOSAS.has(suelo) ? 1 : 0; }
          if (que === 'tierra') plan.relieve[n] = 0;
          else if (que === 'montana') { plan.relieve[n] = 2; plan.bosque[n] = 0; }
          else if (que === 'colina') plan.relieve[n] = 1;
          else { plan.bosque[n] = 1; if (plan.relieve[n] === 2) plan.relieve[n] = 0; }
        }
        if (recto) recto[n] = recta ? 1 : 0;
      }
    }
    cambiado(que !== 'territorio');
  }
  const cerrar = () => { if (trazo) { const pts = trazo.pts; trazo = null; aplicar(contornoDe(pts)); } verForma(); pintar(); };
  const descartar = () => { trazo = null; verForma(); pintar(); };
  const guia = (g, pts, cerrado) => {
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); if (cerrado) g.closePath();
    g.lineJoin = g.lineCap = 'round';
    if (figura() === 'linea') { g.strokeStyle = 'rgba(255,215,106,.35)'; g.lineWidth = +$i('forma-ancho').value; g.stroke(); }
    g.strokeStyle = '#ffd76a'; g.lineWidth = 2 / cam.z; g.setLineDash([8 / cam.z, 6 / cam.z]); g.stroke(); g.setLineDash([]);
  };
  EXTRA.forma = {
    abajo(p) {
      const q = redondo(p);
      if (figura() === 'poligono') {
        if (trazo && trazo.pts.length > 2 && Math.hypot(q[0] - trazo.pts[0][0], q[1] - trazo.pts[0][1]) < 10 / cam.z) return cerrar();
        if (trazo) trazo.pts.push(q); else trazo = { pts: [q] };
        verForma();
      } else trazo = { pts: [q], arrastre: true };
    },
    mover(p) {
      if (!trazo?.arrastre) return;
      const q = redondo(p), f = figura(), u = trazo.pts[trazo.pts.length - 1];
      if (f === 'libre' || f === 'linea') { if (Math.hypot(q[0] - u[0], q[1] - u[1]) > 2) trazo.pts.push(q); }
      else trazo.pts[1] = q;
    },
    soltar(p, bien) {
      if (!trazo?.arrastre) return;
      if (!bien) return descartar();
      EXTRA.forma.mover(p);
      // con el borde recto, la línea trazada a mano va derecha de punta a punta
      if (figura() === 'linea' && $i('forma-borde').value === 'recto') trazo.pts = [trazo.pts[0], redondo(p)];
      cerrar();
    },
    pintar(g) {
      if (!trazo || trazo.pts.length < 1) return;
      const libre = ['poligono', 'libre', 'linea'].includes(figura());
      if (trazo.pts.length > 1) guia(g, libre ? trazo.pts : contornoDe(trazo.pts), !libre);
      if (figura() === 'poligono') for (const p of trazo.pts) { g.beginPath(); g.arc(...p, 4 / cam.z, 0, 7); g.fillStyle = '#ffd76a'; g.fill(); }
    },
  };

  // ───────── Herramienta «Territorio» ─────────
  let trazando = false, ultimo = null;
  function untar(p) {
    const t = capa('politica'), r = +$i('territorio-radio').value, id = $i('territorio-quitar').checked ? 0 : activo;
    const de = ultimo || p, pasos = Math.max(1, Math.ceil(Math.hypot(p.x - de.x, p.y - de.y) / Math.max(1, r / 2)));
    for (let k = 1; k <= pasos; k++) {
      const x = de.x + (p.x - de.x) * k / pasos, y = de.y + (p.y - de.y) * k / pasos;
      for (let j = Math.max(0, Math.floor(y - r)); j < Math.min(FILAS, y + r + 1); j++)
        for (let i = Math.max(0, Math.floor(x - r)); i < Math.min(COLS, x + r + 1); i++)
          if (Math.hypot(i + .5 - x, j + .5 - y) <= r && plan.bioma[j * COLS + i]) t[j * COLS + i] = id;
    }
    ultimo = p;
  }
  EXTRA.territorio = {
    abajo(p) {
      if (!$i('territorio-quitar').checked && !reinoDe(activo)) { $('ayuda').textContent = 'Primero creá un reino en «Reinos y fronteras».'; return; }
      recordar(); trazando = true; ultimo = null; untar(p);
    },
    mover(p) { if (trazando) untar(p); },
    soltar() { if (trazando) { trazando = false; cambiado(false); } },
    pintar(g) {
      if (!puntero) return;
      g.strokeStyle = reinoDe(activo)?.color || '#ffd76a'; g.lineWidth = 2 / cam.z; g.beginPath(); g.arc(puntero.x, puntero.y, +$i('territorio-radio').value, 0, 7); g.stroke();
    },
  };

  /** Crece cada reino desde su capital; montañas y ríos frenan, así las fronteras caen donde tiene sentido. */
  function repartir() {
    const poblados = plan.lugares.filter((l) => CIUDAD_3D[l.tipo] && !l.oculto);
    const capitales = reinos().map((r) => [r, plan.lugares.find((l) => l.nombre === r.capital)]).filter(([, l]) => l);
    if (!capitales.length && !poblados.length) { $('ayuda').textContent = 'Poné alguna ciudad para usarla de capital.'; return; }
    recordar();
    if (!capitales.length) {
      const elegidas = [];
      const lejos = Math.min(COLS, FILAS) / 5;
      for (const l of [...poblados].sort((a, b) => (b.tam || Pueblos.radio(b)) - (a.tam || Pueblos.radio(a)))) if (elegidas.length < 6 && elegidas.every((o) => Math.hypot(o.x - l.x, o.y - l.y) > lejos)) elegidas.push(l);
      for (const l of elegidas) {
        const r = reinos().find((x) => !capitales.some(([y]) => y === x)) || nuevoReino(/^(reino|imperio|ducado)\b/i.test(l.nombre) ? l.nombre : `Reino de ${l.nombre}`);
        if (!r) break;
        r.capital = l.nombre; capitales.push([r, l]);
      }
    }
    const t = capa('politica').fill(0), agua = new Uint8Array(COLS * FILAS), costo = new Float32Array(COLS * FILAS).fill(Infinity), cola = monticulo();
    for (const rio of plan.rios) for (let i = 1; i < rio.length; i++) for (const n of banda([rio[i - 1], rio[i]], 1.5)) agua[n] = 1;
    for (const [r, l] of capitales) { const n = Math.floor(l.y) * COLS + Math.floor(l.x); costo[n] = 0; t[n] = r.id; cola.meter([0, n]); }
    const tope = $i('repartir-todo').checked ? Infinity : Math.min(COLS, FILAS) * .45;
    while (cola.hay()) {
      const [c, n] = cola.sacar();
      if (c > costo[n]) continue;
      const i = n % COLS, j = n / COLS | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const x = i + dx, y = j + dy, m = y * COLS + x;
        if (x < 0 || y < 0 || x >= COLS || y >= FILAS || !plan.bioma[m]) continue;
        const terreno = (plan.relieve[m] === 2 ? 5 : plan.relieve[m] ? 2 : plan.bosque[m] ? 1.5 : 1) + (agua[m] && !agua[n] ? 9 : 0);
        const nuevo = c + Math.hypot(dx, dy) * terreno * (.6 + hash(x >> 2, y >> 2) * .9);
        if (nuevo < costo[m] && nuevo <= tope) { costo[m] = nuevo; t[m] = t[n]; cola.meter([nuevo, m]); }
      }
    }
    plan.fronteras = undefined; refrescar(); cambiado(false);
  }

  // ───────── Dibujo de fronteras ─────────
  const hechos = new WeakMap();
  /** Contornos de cada reino, suavizados. Los tramos de costa se marcan para no rayarlos. */
  function contornos(p) {
    const t = p.politica, C = p.cols, F = p.filas;
    let clave = C;
    for (let n = 0; n < t.length; n++) if (t[n] && p.bioma[n]) clave = Math.imul(clave ^ (n * 64 + t[n]), 16777619);
    const antes = hechos.get(t);
    if (antes?.clave === clave) return antes.lista;
    const lados = new Map(), areas = new Map();
    for (let j = 0; j < F; j++) for (let i = 0; i < C; i++) {
      const n = j * C + i, id = t[n];
      if (!id || !p.bioma[n]) continue;
      let a = areas.get(id); if (!a) areas.set(id, a = { x: 0, y: 0, n: 0, celdas: [] });
      a.x += i + .5; a.y += j + .5; a.n++; a.celdas.push(n);
      for (const [vale, m, x0, y0, x1, y1] of [[j > 0, n - C, i, j, i + 1, j], [i < C - 1, n + 1, i + 1, j, i + 1, j + 1], [j < F - 1, n + C, i + 1, j + 1, i, j + 1], [i > 0, n - 1, i, j + 1, i, j]]) {
        if (vale && t[m] === id && p.bioma[m]) continue;
        let de = lados.get(id); if (!de) lados.set(id, de = new Map());
        const k = y0 * (C + 1) + x0; if (!de.has(k)) de.set(k, []);
        de.get(k).push([x0, y0, x1, y1, !vale || !p.bioma[m]]);
      }
    }
    const lista = [];
    for (const [id, de] of lados) {
      const lleno = new Path2D(), borde = new Path2D();
      for (const salidas of de.values()) while (salidas.length) {
        const vuelta = []; let l = salidas.pop();
        while (l) { vuelta.push([(l[0] + l[2]) / 2, (l[1] + l[3]) / 2, l[4]]); l = de.get(l[3] * (C + 1) + l[2])?.pop(); }
        const pts = [];
        for (let i = 0; i < vuelta.length; i++) {
          const a = vuelta[i], b = vuelta[(i + 1) % vuelta.length];
          pts.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25, a[2]], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75, b[2]]);
        }
        pts.forEach((q, i) => (i ? lleno.lineTo(q[0], q[1]) : lleno.moveTo(q[0], q[1]))); lleno.closePath();
        for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (!a[2] && !b[2]) { borde.moveTo(a[0], a[1]); borde.lineTo(b[0], b[1]); } }
      }
      // el nombre va en el centro; si el centro cae afuera, en la casilla propia más cercana
      const a = areas.get(id); let x = a.x / a.n, y = a.y / a.n;
      if (t[Math.floor(y) * C + Math.floor(x)] !== id) { let m = Infinity, cx = x, cy = y; for (const n of a.celdas) { const d = Math.hypot(n % C + .5 - x, (n / C | 0) + .5 - y); if (d < m) { m = d; cx = n % C + .5; cy = (n / C | 0) + .5; } } x = cx; y = cy; }
      lista.push({ id, lleno, borde, x, y, area: a.n });
    }
    hechos.set(t, { clave, lista });
    return lista;
  }
  function dibujar(g, p, dm) {
    if (p.fronteras === false || !p.politica || p.politica.length !== p.cols * p.filas) return;
    const lista = contornos(p).filter((c) => { const r = reinoDe(c.id, p); return r && (dm || !r.oculto); });
    g.save(); g.lineJoin = g.lineCap = 'round';
    for (const c of lista) {
      const color = reinoDe(c.id, p).color;
      g.globalAlpha = .2; g.fillStyle = color; g.fill(c.lleno);
      g.save(); g.clip(c.lleno); g.globalAlpha = .75; g.strokeStyle = color; g.lineWidth = 2.4; g.stroke(c.borde); g.restore();
      g.globalAlpha = .9; g.strokeStyle = '#1c1008'; g.lineWidth = .35; g.setLineDash([1.6, .9]); g.stroke(c.borde); g.setLineDash([]);
    }
    g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const c of lista) {
      const r = reinoDe(c.id, p), tam = Math.max(2.2, Math.min(5, Math.sqrt(c.area) / 12)), texto = r.nombre.toUpperCase();
      g.font = `bold ${tam}px Georgia, serif`;
      // busca un renglón que no tape las poblaciones y que no se salga del mapa
      const ancho = g.measureText(texto).width, x = Math.max(ancho / 2 + 4, Math.min(p.cols - ancho / 2 - 4, c.x));
      const estorbo = (y) => p.lugares.reduce((s, l) => s + (Math.abs(l.x - x) < ancho / 2 + (Pueblos.es(l) ? Pueblos.radio(l) : 3) && Math.abs(l.y - y) < (Pueblos.es(l) ? Pueblos.radio(l) : 4) + tam ? 1 : 0), 0);
      let y = c.y, menos = Infinity;
      for (const salto of [0, -2, 2, -3.5, 3.5, -5, 5, -7, 7]) {
        const prueba = Math.max(18, Math.min(p.filas - 6, c.y + salto * tam)), costo = estorbo(prueba) * 10 + Math.abs(salto);
        if (costo < menos) { menos = costo; y = prueba; }
      }
      g.lineWidth = tam * .22; g.strokeStyle = 'rgba(255,248,230,.85)'; g.fillStyle = r.color;
      g.strokeText(texto, x, y); g.fillText(texto, x, y);
    }
    g.restore();
  }

  /** Lo que ve un jugador al tocar un territorio. */
  function datos(r) {
    const otros = reinos().filter((o) => o !== r && (verDM || !o.oculto)).map((o) => [o, plan.relaciones?.[claveRel(r.id, o.id)]]).filter(([, v]) => v);
    return {
      nombre: r.nombre, cita: r.gobierno, desc: r.desc,
      datos: [...(r.gobernante ? [['Gobierna', r.gobernante]] : []), ...(r.capital ? [['Capital', r.capital]] : []), ...otros.map(([o, v]) => [RELACIONES[v], o.nombre])],
    };
  }

  // ───────── Panel ─────────
  function nuevoReino(nombre) {
    plan.reinos ||= [];
    const id = Array.from({ length: 60 }, (_, k) => k + 1).find((k) => !reinoDe(k));
    if (!id) return null;
    const r = { id, nombre: nombre || `Reino ${id}`, color: COLORES[(id - 1) % COLORES.length], gobierno: 'Reino' };
    plan.reinos.push(r); activo = id;
    return r;
  }
  const panel = document.querySelector('.panel'), lista = crear('div', { className: 'lista-reinos' }), ficha = crear('div', { className: 'campo' }), relaciones = crear('div', { className: 'campo' });
  const campo = (etiqueta, control) => crear('label', {}, etiqueta, control);
  const nombre = crear('input', { maxLength: 40 }), color = crear('input', { type: 'color' }), gobierno = crear('select'), gobernante = crear('input', { maxLength: 60 }), capital = crear('select'), desc = crear('textarea', { rows: 3, maxLength: 600, placeholder: 'Lo que saben los jugadores' });
  gobierno.append(...GOBIERNOS.map((x) => new Option(x)));
  for (const [control, clave] of [[nombre, 'nombre'], [color, 'color'], [gobierno, 'gobierno'], [gobernante, 'gobernante'], [capital, 'capital'], [desc, 'desc']]) {
    control.addEventListener('focus', recordar);
    control.addEventListener('input', () => { const r = reinoDe(activo); if (!r) return; r[clave] = control.value; if (clave === 'nombre' || clave === 'color') { verLista(); llenarSelectores(); } cambiado(false); });
  }
  const borrar = crear('button', { type: 'button', className: 'peligro', textContent: 'Borrar reino' });
  borrar.onclick = () => {
    const r = reinoDe(activo); if (!r) return;
    recordar();
    plan.reinos.splice(plan.reinos.indexOf(r), 1);
    if (plan.politica) plan.politica = plan.politica.map((v) => (v === r.id ? 0 : v));
    for (const k of Object.keys(plan.relaciones || {})) if (k.split('-').includes(String(r.id))) delete plan.relaciones[k];
    activo = reinos()[0]?.id || 0; refrescar(); cambiado(false);
  };
  const secreto = crear('input', { type: 'checkbox' });
  secreto.onchange = () => { const r = reinoDe(activo); if (!r) return; recordar(); r.oculto = secreto.checked || undefined; cambiado(false); };
  ficha.append(crear('label', { className: 'linea' }, secreto, 'Secreto (solo el DM)'), campo('Nombre', nombre), campo('Color', color), campo('Gobierno', gobierno), campo('Gobierna', gobernante), campo('Capital', capital), campo('Descripción', desc), relaciones, borrar);
  function verLista() {
    lista.replaceChildren(...reinos().map((r) => {
      const b = crear('button', { type: 'button', textContent: r.nombre }, );
      const punto = crear('span', { className: 'punto' }); punto.style.background = r.color; b.prepend(punto);
      b.setAttribute('aria-pressed', r.id === activo);
      b.onclick = () => { activo = r.id; refrescar(); pintar(); };
      return b;
    }));
  }
  function refrescar() {
    if (!reinoDe(activo)) activo = reinos()[0]?.id || 0;
    verLista(); llenarSelectores();
    const r = reinoDe(activo);
    ficha.hidden = !r;
    ver.checked = plan.fronteras !== false;
    if (!r) return;
    capital.replaceChildren(new Option('Sin capital', ''), ...plan.lugares.filter((l) => l.nombre).map((l) => new Option(l.nombre)));
    secreto.checked = !!r.oculto;
    nombre.value = r.nombre; color.value = r.color; gobierno.value = r.gobierno || 'Reino'; gobernante.value = r.gobernante || ''; capital.value = r.capital || ''; desc.value = r.desc || '';
    relaciones.replaceChildren(...reinos().filter((o) => o !== r).map((o) => {
      const s = crear('select'); s.append(...Object.entries(RELACIONES).map(([v, t]) => new Option(t, v)));
      s.value = plan.relaciones?.[claveRel(r.id, o.id)] || '';
      s.onchange = () => { recordar(); plan.relaciones ||= {}; if (s.value) plan.relaciones[claveRel(r.id, o.id)] = s.value; else delete plan.relaciones[claveRel(r.id, o.id)]; cambiado(false); };
      return campo(`Con ${o.nombre}`, s);
    }));
  }

  const ver = crear('input', { type: 'checkbox', checked: true });
  ver.onchange = () => { recordar(); plan.fronteras = ver.checked ? undefined : false; cambiado(false); };
  const agregar = crear('button', { type: 'button', textContent: 'Nuevo reino' });
  agregar.onclick = () => { recordar(); nuevoReino(); refrescar(); cambiado(false); usar('territorio'); };
  const auto = crear('button', { type: 'button', className: 'primario', textContent: 'Repartir desde las capitales', title: 'Reparte la tierra entre los reinos según su capital. Si no hay reinos, crea uno por cada ciudad grande. Podés deshacerlo.' });
  auto.onclick = repartir;
  const todo = crear('input', { type: 'checkbox', id: 'repartir-todo' });
  const seccion = crear('details', { className: 'seccion', id: 'op-politica' },
    crear('summary', { textContent: 'Reinos y fronteras' }),
    crear('label', { className: 'linea' }, ver, 'Mostrar fronteras'),
    lista, crear('div', { className: 'grupo' }, agregar), auto, crear('label', { className: 'linea' }, todo, 'Sin tierras libres'), ficha);

  // opciones de las herramientas, debajo de la grilla de herramientas
  const opciones = (id, lista2) => { const s = crear('select', { id }); s.append(...lista2.map(([v, t]) => new Option(t, v))); return s; };
  const que = opciones('forma-que', [['tierra', 'Tierra (suelo elegido)'], ['mar', 'Agua'], ['montana', 'Montañas'], ['colina', 'Colinas'], ['bosque', 'Bosque'], ['territorio', 'Territorio del reino']]);
  const fig = opciones('forma-figura', [['ovalo', 'Óvalo'], ['rect', 'Rectángulo'], ['hex', 'Hexágono'], ['oct', 'Octógono'], ['poligono', 'Punto por punto'], ['libre', 'A mano alzada'], ['linea', 'Franja (canal, sierra)']]);
  const borde = opciones('forma-borde', [['natural', 'Natural'], ['recto', 'Recto (artificial)']]);
  const ancho = crear('input', { type: 'range', id: 'forma-ancho', min: 2, max: 30, value: 6 }), anchoCampo = campo('Ancho de la franja', ancho);
  const cerrarB = crear('button', { type: 'button', textContent: 'Cerrar forma' }), descartarB = crear('button', { type: 'button', textContent: 'Descartar' });
  cerrarB.onclick = cerrar; descartarB.onclick = descartar;
  const botones = crear('div', { className: 'grupo' }, cerrarB, descartarB);
  const opForma = crear('div', { className: 'seccion', id: 'op-forma', hidden: true }, crear('h2', { textContent: 'Forma' }), campo('Rellenar con', que), campo('Figura', fig), campo('Borde', borde), anchoCampo, botones);
  const radio = crear('input', { type: 'range', id: 'territorio-radio', min: 1, max: 20, value: 6 }), quitar = crear('input', { type: 'checkbox', id: 'territorio-quitar' });
  const opTerritorio = crear('div', { className: 'seccion', id: 'op-territorio', hidden: true }, crear('h2', { textContent: 'Territorio' }), campo('Tamaño del pincel', radio), crear('label', { className: 'linea' }, quitar, 'Quitar territorio'));
  const recto = crear('input', { type: 'checkbox', id: 'camino-recto' });
  const opCamino = crear('div', { className: 'seccion', id: 'op-camino', hidden: true }, crear('label', { className: 'linea' }, recto, 'Trazo recto, de punta a punta'));
  // el reino que se pinta se elige al lado de la herramienta, no solo en la lista de abajo
  const selectores = [crear('select'), crear('select')];
  for (const s of selectores) s.addEventListener('change', () => { activo = +s.value; refrescar(); pintar(); });
  const elegirReino = selectores.map((s) => campo('Reino', s));
  const otroReino = () => {
    const b = crear('button', { type: 'button', textContent: 'Nuevo reino' });
    b.onclick = () => { recordar(); nuevoReino(); refrescar(); cambiado(false); };
    return b;
  };
  const dibujarContorno = (como) => {
    usar('forma');
    for (const [s, v] of [[que, 'territorio'], [fig, como], [borde, 'recto']]) { s.value = v; s.dispatchEvent(new Event('change')); }
    $('ayuda').textContent = como === 'poligono' ? 'Tocá cada punto de la frontera y cerrá en el primero (o Enter).' : 'Arrastrá siguiendo la frontera; al soltar se cierra sola.';
  };
  const porPuntos = crear('button', { type: 'button', textContent: 'Punto por punto' }), aMano = crear('button', { type: 'button', textContent: 'A mano alzada' });
  porPuntos.onclick = () => dibujarContorno('poligono'); aMano.onclick = () => dibujarContorno('libre');
  opTerritorio.querySelector('h2').after(elegirReino[0], otroReino());
  opTerritorio.append(crear('span', { textContent: 'O dibujá el contorno de la frontera:' }), crear('div', { className: 'grupo' }, porPuntos, aMano));
  opForma.querySelector('h2').after(elegirReino[1]);
  function llenarSelectores() {
    for (const s of selectores) {
      s.replaceChildren(...(reinos().length ? reinos().map((r) => new Option(r.nombre, r.id)) : [new Option('Todavía no hay reinos', 0)]));
      s.value = activo;
    }
  }
  function verForma() {
    elegirReino[1].hidden = que.value !== 'territorio';
    anchoCampo.hidden = figura() !== 'linea';
    botones.hidden = figura() !== 'poligono' || !trazo;
  }
  for (const s of [que, fig, borde]) s.addEventListener('change', () => { if (s === fig) trazo = null; verForma(); mostrarSuelo(); pintar(); });
  function mostrarSuelo() {
    if (herramienta !== 'forma') return;
    const suelo = que.value !== 'mar' && que.value !== 'territorio';
    $('op-pincel').hidden = !suelo; $('bioma').hidden = !suelo;
  }
  $i('op-pincel').before(opForma, opTerritorio, opCamino);
  panel.append(seccion);

  function herramientaElegida(id) {
    if (id !== 'forma') trazo = null;
    opForma.hidden = id !== 'forma'; opTerritorio.hidden = id !== 'territorio'; opCamino.hidden = id !== 'camino' && id !== 'rio';
    document.body.classList.toggle('forma-activa', id === 'forma');
    // las opciones de estas herramientas quedan debajo de la grilla: se traen a la vista
    const opciones2 = { forma: opForma, territorio: opTerritorio }[id];
    if (opciones2) requestAnimationFrame(() => { const sobra = opciones2.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom; if (sobra > 0) panel.scrollTop += sobra; });
    verForma(); mostrarSuelo();
  }
  addEventListener('keydown', (e) => {
    if (herramienta !== 'forma' || !trazo || e.target.matches('input, select, textarea')) return;
    if (e.key === 'Enter') { e.preventDefault(); cerrar(); } else if (e.key === 'Escape') descartar();
  });

  return { dibujar, refrescar, herramientaElegida, en, datos };
})();
