// Dados 3D dibujados en canvas, sin librerías. El resultado se decide ANTES (en la mesa real, el servidor):
// la animación solo termina con esa cara de frente.
(function () {
  const P = (1 + Math.sqrt(5)) / 2;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const signs = (v) => v.reduce((acc, x) => acc.flatMap((p) => (x ? [[...p, x], [...p, -x]] : [[...p, 0]])), [[]]);

  function vertices(s) {
    if (s === 4) return [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    if (s === 6) return signs([1, 1, 1]);
    if (s === 8) return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    if (s === 10) {
      const h = 1.15, c = Math.cos(Math.PI / 5), z = h * (1 - c) / (1 + c);
      return [[0, 0, h], [0, 0, -h], ...Array.from({ length: 10 }, (_, i) => [Math.cos(i * Math.PI / 5), Math.sin(i * Math.PI / 5), i % 2 ? -z : z])];
    }
    if (s === 12) return [...signs([1, 1, 1]), ...signs([0, 1 / P, P]), ...signs([1 / P, P, 0]), ...signs([P, 0, 1 / P])];
    return [...signs([0, 1, P]), ...signs([1, P, 0]), ...signs([P, 0, 1])];
  }

  /** Caras por envolvente convexa (alcanza para 20 vértices). */
  function solid(s) {
    const raw = vertices(s);
    const R = Math.max(...raw.map((v) => Math.hypot(...v)));
    const V = raw.map((v) => v.map((x) => x / R));
    const faces = [], seen = new Set();
    for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) for (let k = j + 1; k < V.length; k++) {
      let n = unit(cross(sub(V[j], V[i]), sub(V[k], V[i])));
      let d = dot(n, V[i]);
      if (d < 0) { n = n.map((x) => -x); d = -d; }
      if (V.some((v) => dot(n, v) > d + 1e-4)) continue;
      const ids = V.map((v, q) => q).filter((q) => dot(n, V[q]) > d - 1e-4);
      const key = ids.join();
      if (seen.has(key)) continue;
      seen.add(key);
      const c = [0, 1, 2].map((a) => ids.reduce((t, q) => t + V[q][a], 0) / ids.length);
      // En el d10 el «arriba» de la cara apunta a su polo; en el resto, a un vértice
      const tip = s === 10 ? ids.find((q) => q < 2) : ids[0];
      const up = unit(sub(V[tip], c)), right = cross(up, n);
      ids.sort((a, b) => Math.atan2(dot(sub(V[a], c), up), dot(sub(V[a], c), right)) - Math.atan2(dot(sub(V[b], c), up), dot(sub(V[b], c), right)));
      faces.push({ ids, n, c, up, right });
    }
    return { V, faces };
  }
  const SOLIDS = {};
  const get = (s) => (SOLIDS[s] ||= solid(s));

  // Cuaterniones [w,x,y,z]
  const qm = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
  const qa = (axis, ang) => { const u = unit(axis), s = Math.sin(ang / 2); return [Math.cos(ang / 2), u[0] * s, u[1] * s, u[2] * s]; };
  const rot = (q, v) => { const t = cross([q[1], q[2], q[3]], v).map((x) => 2 * x); const u = cross([q[1], q[2], q[3]], t); return [v[0] + q[0] * t[0] + u[0], v[1] + q[0] * t[1] + u[1], v[2] + q[0] * t[2] + u[2]]; };

  /** Orientación final: la cara `f` mira a la cámara, derecha, con una leve inclinación para que se vea el volumen. */
  function facing(face) {
    const z = [0, 0, 1];
    const axis = cross(face.n, z);
    const align = Math.hypot(...axis) < 1e-6 ? (face.n[2] > 0 ? [1, 0, 0, 0] : qa([1, 0, 0], Math.PI)) : qa(axis, Math.acos(Math.max(-1, Math.min(1, dot(face.n, z)))));
    const u = rot(align, face.up);
    return qm(qa([1, -0.5, 0], 0.22), qm(qa(z, Math.atan2(u[0], u[1])), align));
  }

  const canvas = document.getElementById('mesaCanvas');
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const LIGHT = unit([-0.45, 0.7, 0.75]);
  let dice = [], raf = 0, W = 0, H = 0;

  function size() {
    const r = canvas.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = W * k; canvas.height = H * k;
    ctx.setTransform(k, 0, 0, k, 0, 0);
  }

  const TONES = { base: [[38, 24, 86], [150, 116, 255]], crit: [[92, 66, 18], [244, 205, 112]], fumble: [[74, 22, 28], [214, 108, 104]], drop: [[28, 30, 40], [92, 98, 118]] };

  function draw(d, t) {
    const S = get(d.sides);
    const k = Math.min(1, Math.max(0, (t - d.delay) / d.dur));
    const e = 1 - Math.pow(1 - k, 3);
    const q = qm(qa(d.axis, (1 - e) * d.turns * Math.PI * 2), d.target);
    const x = d.x0 + (d.x - d.x0) * e;
    const hop = Math.abs(Math.sin(k * Math.PI * 3)) * Math.pow(1 - k, 1.6) * H * 0.32;
    const y = d.y - hop;
    const landed = k >= 1;
    const r = d.r * (d.dropped && landed ? 0.82 : 1) * (1 + 0.08 * Math.sin(Math.min(1, Math.max(0, (k - 0.92) / 0.08)) * Math.PI));
    const tone = TONES[k < 1 ? 'base' : d.tone];

    // Sombra apoyada en la bandeja
    const sw = r * (1.05 - hop / H);
    ctx.save(); ctx.translate(d.x0 + (d.x - d.x0) * e, d.y + d.r * 1.05); ctx.scale(1, 0.24);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, sw);
    g.addColorStop(0, `rgba(0,0,0,${0.55 - hop / H})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, sw, 0, 7); ctx.fill(); ctx.restore();

    const V = S.V.map((v) => rot(q, v));
    ctx.save();
    if (landed && d.dropped) ctx.globalAlpha = 0.45;
    if (landed && d.kept) { ctx.shadowColor = '#f4cd70'; ctx.shadowBlur = 22; }
    const project = (p) => [x + p[0] * r, y - p[1] * r];
    for (const f of S.faces) {
      const n = rot(q, f.n);
      if (n[2] <= 0) continue;
      const lit = Math.pow(Math.max(0, dot(n, LIGHT)), 1.4);
      const col = tone[0].map((c, i) => Math.round(c + (tone[1][i] - c) * lit));
      ctx.beginPath();
      f.ids.forEach((id, i) => { const [px, py] = project(V[id]); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
      ctx.closePath();
      ctx.fillStyle = `rgb(${col})`; ctx.fill();
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, r * 0.025);
      ctx.strokeStyle = landed && d.kept ? '#f4cd70' : `rgba(230,220,255,${0.22 + lit * 0.35})`; ctx.stroke();

      // Número pegado a la cara (proyección paralela: basta una transformación afín)
      const c = project(rot(q, f.c)), rx = rot(q, f.right), ry = rot(q, f.up);
      const scale = { 4: 0.34, 6: 0.52, 8: 0.38, 10: 0.3, 12: 0.32, 20: 0.27 }[d.sides] * r;
      ctx.save();
      ctx.translate(c[0], c[1]);
      ctx.transform(rx[0], -rx[1], -ry[0], ry[1], 0, 0);
      ctx.fillStyle = `rgba(255,255,255,${0.35 + Math.min(1, n[2]) * 0.65})`;
      ctx.font = `700 ${scale}px Sora, system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const label = d.labels[S.faces.indexOf(f)];
      ctx.fillText(label, 0, scale * 0.05);
      if (label === '6' || label === '9') ctx.fillRect(-scale * 0.25, scale * 0.5, scale * 0.5, scale * 0.08);
      ctx.restore();
    }
    ctx.restore();
    return landed;
  }

  function frame(start, done) {
    const now = performance.now() - start;
    ctx.clearRect(0, 0, W, H);
    let all = true;
    for (const d of dice) all = draw(d, reduce.matches ? 1e9 : now) && all;
    if (all) { raf = 0; done(); } else raf = requestAnimationFrame(() => frame(start, done));
  }

  /** list: [{ sides, value, dropped }] → se resuelve cuando todos frenan. */
  function roll(list) {
    size();
    cancelAnimationFrame(raf);
    const items = list.slice(0, 24);
    const perRow = items.length > 8 ? (W < 420 ? 5 : 6) : W < 420 ? 3 : 4;
    const rows = Math.ceil(items.length / perRow);
    const r = Math.max(14, Math.min(W / (Math.min(items.length, perRow) * 2.6), H / (rows * 3.6), 56));
    dice = items.map((it, i) => {
      const sides = it.sides === 100 ? 10 : it.sides;
      const S = get(sides);
      const inRow = Math.min(perRow, items.length - Math.floor(i / perRow) * perRow);
      const x = W / 2 + ((i % perRow) - (inRow - 1) / 2) * r * 2.45;
      const y = H * 0.38 + (Math.floor(i / perRow) - (rows - 1) / 2) * r * 2.3;
      const face = Math.floor(Math.random() * S.faces.length);
      const others = Array.from({ length: sides }, (_, n) => n + 1).filter((n) => n !== it.value).sort(() => Math.random() - 0.5);
      const labels = S.faces.map((_, n) => String(n === face ? it.value : others.pop()));
      return {
        sides, labels, x, y, r, kept: !!it.kept, dropped: !!it.dropped, target: facing(S.faces[face]),
        x0: x + (Math.random() < 0.5 ? -1 : 1) * W * (0.25 + Math.random() * 0.2),
        axis: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5], turns: 2.5 + Math.random() * 2,
        dur: 1050 + Math.random() * 350, delay: i * 70,
        tone: it.dropped ? 'drop' : sides === 20 && it.value === 20 ? 'crit' : sides === 20 && it.value === 1 ? 'fumble' : 'base'
      };
    });
    return new Promise((done) => frame(performance.now(), done));
  }

  // Al cambiar el tamaño se redibujan los mismos dados, recentrados (el resultado no se pierde)
  new ResizeObserver(() => {
    const old = W;
    size();
    if (!old || !W) return;
    const dx = (W - old) / 2;
    for (const d of dice) { d.x += dx; d.x0 += dx; }
    if (!raf) { ctx.clearRect(0, 0, W, H); for (const d of dice) draw(d, 1e9); }
  }).observe(canvas);
  window.MesaDados = { roll };
})();
