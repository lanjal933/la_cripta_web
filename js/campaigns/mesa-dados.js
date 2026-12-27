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
      // En el d10 el «arriba» de la cara apunta a su polo; en el d6, a un lado (así apoya plano); en el resto, a un vértice
      const tip = s === 10 ? ids.find((q) => q < 2) : ids[0];
      const top = s === 6 ? V[ids.find((q) => q !== tip && Math.abs(dot(V[q], V[tip]) - 1 / 3) < 1e-3)].map((x, a) => (x + V[tip][a]) / 2) : V[tip];
      const up = unit(sub(top, c)), right = cross(up, n);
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

  // ── Estilo de quien tira (js/core/studio.js). Sin estilo, los dados violetas de siempre. ──
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const SKINS = {
    metal: { tone: [[60, 62, 74], [235, 238, 250]], edge: '255,255,255', power: 3.2 },
    obsidiana: { tone: [[8, 6, 14], [70, 52, 110]], edge: '190,140,255', power: 2 },
    marmol: { tone: [[150, 146, 160], [250, 248, 244]], edge: '120,110,130', text: '#3a2f45', veins: 'rgba(90,80,110,.45)' },
    galaxia: { tone: [[12, 10, 48], [96, 58, 190]], edge: '150,200,255', stars: '#ffffff' },
    lava: { tone: [[40, 8, 4], [255, 122, 30]], edge: '255,210,90', veins: 'rgba(255,190,60,.75)' },
    hielo: { tone: [[40, 100, 150], [228, 250, 255]], edge: '255,255,255', text: '#0e3550', alpha: .86, veins: 'rgba(255,255,255,.5)' },
    jade: { tone: [[8, 60, 44], [120, 224, 170]], edge: '200,255,225', veins: 'rgba(220,255,230,.4)', power: 2 },
    sangre: { tone: [[36, 2, 10], [190, 22, 48]], edge: '255,120,130', veins: 'rgba(20,0,0,.55)', power: 2 },
    dragon: { tone: [[46, 10, 8], [214, 70, 34]], edge: '255,214,110', scales: 'rgba(255,205,90,.55)', power: 2.2 },
    vacio: { tone: [[2, 0, 6], [34, 8, 66]], edge: '214,120,255', stars: '#d9a6ff', glow: '#a855f7' },
    prisma: { hue: true, edge: '255,255,255', veins: 'rgba(255,255,255,.45)', power: 1.8, glow: '#ffffff' },
    madera: { tone: [[62, 32, 15], [204, 142, 84]], edge: '255,226,180', grain: 'rgba(58,26,8,.42)', power: 1.6, dull: true },
    ambar: { tone: [[116, 46, 2], [255, 190, 66]], edge: '255,242,196', text: '#331602', alpha: .84, veins: 'rgba(255,244,205,.4)', stars: '#5a2600' },
    tormenta: { tone: [[9, 14, 36], [78, 110, 164]], edge: '190,225,255', bolts: '#e4f3ff', power: 1.8, glow: '#6fb0ff' }
  };
  const EMBLEMS = { espada: '⚔\uFE0E', calavera: '☠\uFE0E', corona: '♛', estrella: '★', luna: '☾' };
  const hsl = (h, l) => [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - 0.85 * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); });
  /** Azar repetible por cara, para que las vetas y estrellas no titilen. */
  const noise = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

  function paintSkin(skin, pts, seed, r) {
    ctx.save(); ctx.clip();
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const at = (n) => [x0 + noise(seed * 31 + n) * w, y0 + noise(seed * 57 + n * 3) * h];
    if (skin.veins) {
      ctx.strokeStyle = skin.veins; ctx.lineWidth = Math.max(1, r * 0.03);
      for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(...at(i)); ctx.quadraticCurveTo(...at(i + 9), ...at(i + 17)); ctx.stroke(); }
    }
    if (skin.scales) {
      ctx.strokeStyle = skin.scales; ctx.lineWidth = Math.max(1, r * 0.025);
      const step = Math.max(6, r * 0.2);
      for (let row = 0, y = y0; y < y0 + h + step; row++, y += step * 0.7) for (let x = x0 + (row % 2) * step / 2; x < x0 + w + step; x += step) { ctx.beginPath(); ctx.arc(x, y, step / 2, 0, Math.PI); ctx.stroke(); }
    }
    if (skin.grain) { // anillos de la madera, casi paralelos
      ctx.strokeStyle = skin.grain; ctx.lineWidth = Math.max(0.8, r * 0.022);
      for (let i = 0; i < 6; i++) { const gy = y0 + h * (i + noise(seed + i)) / 6, bend = (noise(seed * 3) - 0.5) * h * 0.5; ctx.beginPath(); ctx.moveTo(x0, gy); ctx.quadraticCurveTo(x0 + w / 2, gy + bend, x0 + w, gy + bend * 0.4); ctx.stroke(); }
    }
    if (skin.bolts) { // relámpagos que cambian mientras rueda
      const beat = seed * 13 + (raf ? Math.floor(performance.now() / 110) : 0);
      if (noise(beat) > 0.35) {
        const [ax, ay] = [x0 + noise(beat + 1) * w, y0], [bx, by] = [x0 + noise(beat + 2) * w, y0 + h];
        ctx.beginPath(); ctx.moveTo(ax, ay);
        for (let i = 1; i < 6; i++) ctx.lineTo(ax + (bx - ax) * i / 5 + (noise(beat + i * 7) - 0.5) * w * 0.35, ay + (by - ay) * i / 5);
        ctx.strokeStyle = 'rgba(110,170,255,.35)'; ctx.lineWidth = r * 0.11; ctx.stroke();
        ctx.strokeStyle = skin.bolts; ctx.lineWidth = Math.max(0.8, r * 0.022); ctx.stroke();
      }
    }
    if (skin.stars) {
      ctx.fillStyle = skin.stars;
      for (let i = 0; i < 7; i++) { const [px, py] = at(i); ctx.beginPath(); ctx.arc(px, py, r * (0.01 + noise(seed + i) * 0.025), 0, 7); ctx.fill(); }
    }
    ctx.restore();
  }

  // Partículas: estela, crítico y pifia
  let bits = [], flash = null, step = 1; // step: cuadros de 60 Hz que pasaron, para que a 120 Hz no vaya al doble
  const TRAIL = { chispas: ['#ffe08a', '#ffb020'], llamas: ['#ff6a2b', '#ffd35c'], nieve: ['#ffffff', '#bfe9ff'], runas: ['#c4a8ff', '#7df0ff'], hojas: ['#8ad060', '#f0c04a', '#d9772b'], petalos: ['#ffb0d0', '#ffffff', '#ff7fb0'], burbujas: ['#bfefff', '#e8fbff'], fenix: ['#ff3b1d', '#ff9a2b', '#ffe38a', '#fff6d8'], vortice: ['#a855f7', '#6d28d9', '#7df0ff'] };
  const GLYPH = { runas: 'rune', hojas: 'leaf', petalos: 'leaf', burbujas: 'bubble' };
  const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹ';
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  function emit(kind, x, y, extra) {
    if (bits.length < (W < 420 ? 260 : 500)) bits.push({ kind, x, y, vx: 0, vy: 0, life: 1, fade: 0.03, size: 3, g: 0, ...extra });
  }
  function trail(fx, x, y, r) {
    if (!TRAIL[fx] || Math.random() > step) return;
    const up = fx === 'llamas' || fx === 'fenix' || fx === 'burbujas' ? -1.4 : fx === 'nieve' || GLYPH[fx] === 'leaf' ? 0.8 : 0;
    if (fx === 'fenix') for (let i = 0; i < 3; i++) emit('dot', x + (Math.random() - 0.5) * r * 1.6, y + (Math.random() - 0.5) * r, { vx: (Math.random() - 0.5) * 2.4, vy: -Math.random() * 2.6, color: pick(TRAIL.fenix), size: 3 + Math.random() * r * 0.22, fade: 0.025 });
    if (fx === 'vortice') for (let i = 0; i < 3; i++) { const a = Math.random() * 7; emit('dot', x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5, { vx: Math.sin(a) * 2.6 - Math.cos(a), vy: -Math.cos(a) * 2.6 - Math.sin(a), color: pick(TRAIL.vortice), size: 2 + Math.random() * 4, fade: 0.028 }); }
    emit(GLYPH[fx] || 'dot', x + (Math.random() - 0.5) * r, y + (Math.random() - 0.5) * r,
      { vx: (Math.random() - 0.5) * 1.2, vy: up + (Math.random() - 0.5), color: pick(TRAIL[fx]), size: fx === 'runas' ? r * 0.3 : 1.5 + Math.random() * 3, text: pick(RUNES) });
  }
  const imgs = {};
  /** Imagen en caché; cuando carga se vuelve a pintar si la mesa está quieta. */
  function pic(src) {
    if (!imgs[src]) { imgs[src] = new Image(); imgs[src].onload = () => repaint(); imgs[src].src = src; }
    return imgs[src].complete && imgs[src].naturalWidth ? imgs[src] : null;
  }
  const beast = (id) => `../images/biblio/${id}.webp`;
  /** Un cuadro de la hoja de 12, apoyado en (x, y). */
  function sprite(id, x, y, size, t, flip) {
    const img = pic(beast(id));
    if (!img) return;
    const f = reduce.matches ? 0 : Math.floor(t / 110) % 12;
    ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -1 : 1, 1);
    ctx.drawImage(img, f * 256, 0, 256, 256, -size / 2, -size, size, size);
    ctx.restore();
  }
  let actor = null;
  function paintActor() {
    if (!actor) return;
    const size = Math.min(W * 0.75, H * 0.95);
    const k = (actor.k += 0.007 * step);
    if (actor.crit) { // el dragón cruza volando
      sprite('dragon-rojo', -size / 2 + k * (W + size), H + size * 0.16 - Math.sin(k * Math.PI) * size * 0.14, size, k * 9000);
      for (let i = 0; i < 4; i++) emit('dot', -size / 2 + k * (W + size) + size * 0.25, H * 0.82 - size * 0.55, { vx: 3 + Math.random() * 4, vy: (Math.random() - 0.3) * 3, color: pick(TRAIL.fenix), size: 3 + Math.random() * 8, fade: 0.03 });
    } else sprite('mimico', W / 2, H + size * 0.75 - Math.sin(Math.min(1, k) * Math.PI) * size * 0.8, size * 0.8, k * 9000); // el mímico asoma
    if (k >= 1) actor = null;
  }
  function burst(kind, d, crit) {
    const x = d.x, y = d.y;
    if (kind === 'bestia') { pic(beast(crit ? 'dragon-rojo' : 'mimico')); actor = { crit, k: 0 }; }
    if (kind === 'meteoro') {
      for (let i = 0; i < 70; i++) emit('dot', x - 220 + Math.random() * 40 - i * 2, y - 260 - i * 3, { vx: 7, vy: 8.4, color: pick(crit ? TRAIL.fenix : TRAIL.vortice), size: 4 + Math.random() * 9, fade: 0.018 });
      flash = { x, y, life: 0.9, color: crit ? '#ffb020' : '#a855f7' };
    }
    if (kind === 'monedas' || kind === 'corazones') {
      for (let i = 0; i < 70; i++) emit(kind === 'monedas' ? 'coin' : 'heart', Math.random() * W, -20 - Math.random() * H, { vy: 2 + Math.random() * 3, g: 0.03, color: kind === 'monedas' ? (crit ? '#f4cd70' : '#7b7b8c') : crit ? '#ff6f9f' : '#5a4a6a', size: 6 + Math.random() * 7, fade: 0.006 });
    }
    if (kind === 'runico') {
      ground.push({ kind: 'runic', x, y: d.y + d.r * 0.95, r: d.r * 2.1, life: 1, fade: 0.0095, color: crit ? '#ffd976' : '#ff4f66', crit });
      for (let i = 0; i < 34; i++) { const a = Math.random() * 7; emit(i % 4 ? 'dot' : 'rune', x + Math.cos(a) * d.r * 2, d.y + d.r * 0.95 + Math.sin(a) * d.r * 0.6, { vy: crit ? -0.8 - Math.random() * 2.2 : -0.3 - Math.random() * 0.6, g: crit ? 0 : 0.03, color: pick(crit ? ['#ffd976', '#fff3cf'] : ['#ff4f66', '#7a1626']), size: i % 4 ? 1.5 + Math.random() * 2.5 : d.r * 0.32, text: pick(RUNES), fade: 0.013 + Math.random() * 0.01 }); }
    }
    if (kind === 'relampago') flash = { x, y, life: 1, color: crit ? '#fff3a8' : '#ff5d73' };
    const colors = crit ? ['#f4cd70', '#fff3cf', '#c4a8ff', '#7df0ff'] : ['#ff5d73', '#8a1c2c', '#6b6b80'];
    for (let i = 0; i < (kind === 'monedas' || kind === 'corazones' || kind === 'runico' ? 0 : 90); i++) {
      const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * (kind === 'almas' ? 2 : 6);
      emit(kind === 'almas' ? 'soul' : 'dot', x, y, { vx: Math.cos(a) * v, vy: kind === 'almas' ? -Math.random() * 2.4 : Math.sin(a) * v, g: kind === 'fuegos' ? 0.09 : 0, color: pick(colors), size: 2 + Math.random() * 4, fade: 0.012 + Math.random() * 0.012 });
    }
    const size = Math.max(18, Math.min(d.r * 0.8, W * 0.08)), half = size * 2.8;
    emit('word', Math.max(half, Math.min(W - half, x)), Math.max(size * 1.1, y - d.r * 1.15), { vy: -0.5, fade: 0.009, color: crit ? '#ffe08a' : '#ff8a9b', text: crit ? '¡CRÍTICO!' : 'PIFIA', size });
  }
  function paintBits() {
    for (const b of bits) {
      b.x += b.vx * step; b.y += b.vy * step; b.vy += b.g * step; b.life -= b.fade * step;
      ctx.globalAlpha = Math.max(0, Math.min(1, b.life * 1.4));
      ctx.fillStyle = b.color;
      if (b.kind === 'dust') { b.vx *= 1 - 0.06 * step; const z = b.size * (2.2 - b.life * 1.2); halo(b.x, b.y, z, z * 0.72, b.color, b.life * b.life * 0.34); }
      else if (b.kind === 'word') { const a = Math.min(1, (1 - b.life) / 0.1), pop = 1 + 2.2 * Math.pow(a - 1, 3) + 1.2 * Math.pow(a - 1, 2); ctx.font = `800 ${Math.max(1, b.size * pop)}px Sora, system-ui`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#140d1c'; ctx.strokeText(b.text, b.x, b.y); ctx.fillText(b.text, b.x, b.y); }
      else if (b.kind === 'leaf') { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.life * 9 + b.x / 20); ctx.beginPath(); ctx.ellipse(0, 0, b.size * 1.9, b.size * 0.8, 0, 0, 7); ctx.fill(); ctx.restore(); }
      else if (b.kind === 'bubble') { ctx.strokeStyle = b.color; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(b.x, b.y, b.size * 2, 0, 7); ctx.stroke(); }
      else if (b.kind === 'coin') { ctx.save(); ctx.translate(b.x, b.y); ctx.scale(Math.abs(Math.cos(b.y / 22)) + 0.15, 1); ctx.beginPath(); ctx.arc(0, 0, b.size, 0, 7); ctx.fill(); ctx.strokeStyle = '#140d1c'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore(); }
      else if (b.kind === 'heart') { const z = b.size; ctx.beginPath(); ctx.moveTo(b.x, b.y + z); ctx.bezierCurveTo(b.x - z * 1.8, b.y - z * 0.2, b.x - z * 0.7, b.y - z * 1.3, b.x, b.y - z * 0.4); ctx.bezierCurveTo(b.x + z * 0.7, b.y - z * 1.3, b.x + z * 1.8, b.y - z * 0.2, b.x, b.y + z); ctx.fill(); }
      else if (b.kind === 'rune') { ctx.font = `700 ${b.size}px serif`; ctx.fillText(b.text, b.x, b.y); }
      else { ctx.beginPath(); ctx.arc(b.x, b.y, b.size * (b.kind === 'soul' ? 1.6 : 1) * Math.max(0, b.life), 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    bits = bits.filter((b) => b.life > 0);
    if (flash) {
      ctx.strokeStyle = flash.color; ctx.lineWidth = 3; ctx.globalAlpha = Math.max(0, flash.life);
      for (let k = 0; k < 3; k++) {
        let x = flash.x + (k - 1) * 60, y = 0;
        ctx.beginPath(); ctx.moveTo(x, y);
        while (y < flash.y) { y += 18; x += (Math.random() - 0.5) * 34; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if ((flash.life -= 0.04 * step) <= 0) flash = null;
    }
  }

  const TRAYS = {
    fieltro: ['#0f3d2b', '#06170f'], piedra: ['#3a3846', '#17161d'], lava: ['#3a0d06', '#120302'],
    estrellas: ['#151050', '#05041a'], bosque: ['#16301c', '#07100a']
  };
  const SCENES = ['bosque', 'taberna', 'mazmorra', 'cripta', 'guarida', 'volcan', 'trono', 'puerto', 'nieve', 'biblioteca', 'ciudad', 'pantano'];
  /** Momento del escenario: un velo de color sobre el dibujo. */
  const MOODS = { atardecer: [['multiply', '#ffb27a'], ['screen', '#2a0c1c']], noche: [['multiply', '#5566c4']], luna: [['multiply', '#d2485a'], ['screen', '#1c0206']], aurora: [['screen', 'aurora']] };
  function paintScene(id, t) {
    const img = pic(`../images/escenas/${id}.webp`);
    ctx.fillStyle = '#0d0a17'; ctx.fillRect(0, 0, W, H);
    if (!img) return;
    const k = Math.max(W / img.width, H / img.height);
    ctx.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) * 0.68, img.width * k, img.height * k);
    for (const [mode, color] of MOODS[look.mood] || []) {
      ctx.globalCompositeOperation = mode;
      if (color === 'aurora') {
        const g = ctx.createLinearGradient(0, 0, W, H * 0.7), turn = t / 40;
        g.addColorStop(0, `hsl(${150 + Math.sin(turn / 30) * 50} 80% 18%)`); g.addColorStop(1, `hsl(${270 + Math.cos(turn / 40) * 40} 80% 20%)`);
        ctx.fillStyle = g;
      } else ctx.fillStyle = color;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.fillStyle = 'rgba(8,5,16,.28)'; ctx.fillRect(0, 0, W, H); // los dados se leen encima
  }
  function paintTray(tray, t) {
    if (tray?.startsWith('e-')) return paintScene(tray.slice(2), t);
    const colors = TRAYS[tray];
    if (!colors) return;
    const g = ctx.createRadialGradient(W / 2, H * 0.4, 10, W / 2, H * 0.4, Math.max(W, H) * 0.75);
    g.addColorStop(0, colors[0]); g.addColorStop(1, colors[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (tray === 'lava') {
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = `rgba(255,${90 + i * 30},20,${0.22 + 0.1 * Math.sin(t / 420 + i)})`; ctx.lineWidth = 9 - i;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 24) ctx.lineTo(x, H * (0.2 + i * 0.22) + Math.sin(x / 55 + t / 600 + i * 2) * 12);
        ctx.stroke();
      }
    } else {
      const n = tray === 'estrellas' ? 90 : 45;
      for (let i = 0; i < n; i++) {
        const x = noise(i) * W, drift = tray === 'bosque' ? (t / 90 + i * 37) % H : 0;
        const y = (noise(i + 99) * H + drift) % H;
        const a = tray === 'estrellas' ? 0.3 + 0.7 * Math.abs(Math.sin(t / 700 + i)) : 0.16;
        ctx.fillStyle = tray === 'bosque' ? `rgba(150,220,110,${a + 0.15})` : tray === 'fieltro' ? 'rgba(180,255,220,.07)' : `rgba(225,225,255,${a})`;
        ctx.beginPath(); ctx.arc(x, y, tray === 'piedra' ? 3 + noise(i * 7) * 5 : 0.8 + noise(i * 5) * 1.6, 0, 7); ctx.fill();
      }
    }
  }
  let look = {};

  // ─────────────── Curvas ───────────────
  const seg = (k, a, b) => Math.min(1, Math.max(0, (k - a) / (b - a)));
  const mix = (a, b, k) => a + (b - a) * k;
  const soft = (k) => k * k * (3 - 2 * k);
  /** Valor en `k` de una lista de puntos [momento, valor]. En el aire el giro es parejo: solo cambia en los golpes. */
  const track = (k, list) => { for (let i = 1; i < list.length; i++) if (k < list[i][0]) return mix(list[i - 1][1], list[i][1], seg(k, list[i - 1][0], list[i][0])); return list.at(-1)[1]; };
  /** Altura de algo que cae desde Z en `T` y rebota: cada rebote dura lo que dice `jumps` y sube lo que le toca por gravedad. */
  function drop(k, at, T, Z, jumps) {
    if (k < at + T) return Z * (1 - Math.pow(seg(k, at, at + T), 2));
    let a = at + T;
    for (const b of jumps) { if (k < a + b) { const u = (k - a) / b; return Z * Math.pow(b / 2 / T, 2) * 4 * u * (1 - u); } a += b; }
    return 0;
  }
  const dropHits = (at, T, jumps, force) => jumps.reduce((acc, b) => [...acc, [acc.at(-1)[0] + b, force * b / 2 / T]], [[at + T, force]]);
  /** Cabeceo del dado al asentarse: termina siempre en cero. */
  const rock = (k, from, amp) => { const u = seg(k, from, 1); return Math.sin(u * Math.PI * 3) * Math.pow(1 - u, 2) * amp; };

  // ─────────────── Cómo caen los dados ───────────────
  // Cada caída: cuánto dura, cuándo golpea [momento, fuerza] y dónde está el dado en `k` (0 a 1).
  // p.x y p.gy = punto de apoyo; p.z = altura sobre la mesa; p.ang = giro que falta (0 = el resultado de frente).
  const SKY = (d) => d.y + d.r * 1.15; // justo afuera de la bandeja
  const HOPS = [[0, 0.24, 0.72], [0.29, 0.51, 0.55], [0.56, 0.73, 0.32], [0.77, 0.87, 0.1]];
  const TWICE = [0.2, 0.12, 0.06];
  const FALLS = {
    normal: {
      dur: [1050, 350], hits: [[1 / 3, 0.5], [2 / 3, 0.3], [1, 0.12]],
      pose(d, k, p) {
        const e = 1 - Math.pow(1 - k, 3);
        p.x = mix(d.x0, d.x, e);
        p.z = Math.abs(Math.sin(k * Math.PI * 3)) * Math.pow(1 - k, 1.6) * H * 0.32;
        p.ang = (1 - e) * d.turns * Math.PI * 2;
        p.a = seg(k, 0, 0.07);
        p.s = mix(0.7, 1, soft(seg(k, 0, 0.12))) * (1 + 0.08 * Math.sin(seg(k, 0.92, 1) * Math.PI));
      }
    },
    // Asoma, se retira para tomar envión y cae
    arriba: {
      dur: [1200, 120], hits: dropHits(0.2, 0.24, TWICE, 1),
      pose(d, k, p) {
        p.z = drop(k, 0.2, 0.24, SKY(d), TWICE) - Math.sin(seg(k, 0, 0.2) * Math.PI) * d.r * 0.85;
        p.x = d.x + track(k, [[0, d.lean], [0.44, d.lean * 0.7], [0.64, d.lean * 0.15], [0.76, 0]]) * d.r;
        p.ang = track(k, [[0, d.turns * 6.28], [0.2, d.turns * 5.6], [0.44, d.turns * 2.6], [0.64, 1.7], [0.76, 0.3], [0.82, 0]]) + rock(k, 0.82, 0.16);
      }
    },
    // Entra a los saltos: se agacha, se estira en el aire y se aplasta al caer
    saltos: {
      side: true, gap: 150, dur: [1400, 0], hits: HOPS.map(([, b, h]) => [b, 0.25 + h]),
      pose(d, k, p) {
        const from = d.dir > 0 ? -d.r * 1.4 : W + d.r * 1.4;
        p.x = mix(from, d.x, track(k, [[0, 0], [0.24, 0.4], [0.29, 0.4], [0.51, 0.74], [0.56, 0.74], [0.73, 0.93], [0.77, 0.93], [0.87, 1]]));
        p.ang = track(k, [[0, 11], [0.24, 6.6], [0.29, 6.6], [0.51, 3.1], [0.56, 3.1], [0.73, 0.8], [0.77, 0.8], [0.87, 0]]) * d.dir + rock(k, 0.87, 0.12);
        HOPS.forEach(([a, b, h], i) => {
          const u = seg(k, a, b);
          if (u > 0 && u < 1) { p.z = 4 * u * (1 - u) * h * d.y; p.sy = 1 + 0.16 * Math.pow(Math.abs(2 * u - 1), 2) * h; }
          const c = seg(k, b, HOPS[i + 1]?.[0] ?? 0.93);
          if (c > 0 && c < 1) p.sy = 1 - 0.34 * h * Math.sin(c * Math.PI) - 0.04 * Math.sin(c * Math.PI);
        });
      }
    },
    // Gira lo que avanza (no patina), se pasa un poco y vuelve
    rodando: {
      side: true, gap: 110, dur: [1400, 0], hits: [[0.34, 0.35], [0.47, 0.28], [0.62, 0.2], [0.98, 0.12]],
      pose(d, k, p) {
        const from = d.dir > 0 ? -d.r * 1.3 : W + d.r * 1.3, past = d.x + d.dir * d.r * 0.32;
        const u = seg(k, 0.2, 0.86);
        p.x = k < 0.2 ? from + Math.sin(k / 0.2 * Math.PI) * d.r * 0.9 * d.dir : k < 0.86 ? mix(from, past, 1 - Math.pow(1 - u, 2.5)) : mix(past, d.x, soft(seg(k, 0.86, 1)));
        p.axis = [0, 1, -0.45];
        p.ang = -(d.x - p.x) / d.r;
        p.z = Math.abs(Math.sin(p.ang * 1.5)) * Math.pow(1 - u, 1.5) * d.r * 0.3;
        if (u > 0 && u < 0.5 && Math.random() < 0.35 * step * d.load) dust(p.x - d.dir * d.r * 0.6, p.gy + d.r * 0.95, 1, 0.3);
      }
    },
    // Salen del cubilete en arco (el cubilete se dibuja en paintCup)
    cubilete: {
      side: true, dur: [1500, 0], hits: [[0.6, 0.8], [0.78, 0.35], [0.88, 0.15]],
      pose(d, k, p) {
        const u = seg(k, CUP / 1500, 0.6), m = cupMouth(1);
        p.a = u > 0 ? 1 : 0;
        p.s = mix(0.55, 1, soft(seg(u, 0, 0.55)));
        const short = d.x - d.dir * d.r * 0.55;
        p.x = u < 1 ? mix(m[0], short, u) : mix(short, d.x, seg(k, 0.6, 0.88));
        const lip = p.gy + d.r * 0.95 - m[1];
        p.z = u < 1 ? Math.max(0, lip * (1 - u) + 4 * u * (1 - u) * d.y * 0.62) : drop(k, 0.42, 0.18, d.y * 0.8, [0.18, 0.1]);
        p.ang = track(k, [[0, 13], [0.32, 13], [0.6, 4.2], [0.78, 0.9], [0.88, 0]]) * d.dir + rock(k, 0.88, 0.16);
      }
    },
    // Lento arriba, un golpe seco abajo: casi no rebota
    plomo: {
      dur: [1250, 60], hits: [[0.56, 1.7], [0.63, 0.25]],
      pose(d, k, p) {
        const sky = SKY(d), hang = sky - d.r * 1.25;
        p.z = k < 0.3 ? mix(sky, hang, 1 - Math.pow(1 - k / 0.3, 2)) : k < 0.45 ? hang + soft(seg(k, 0.3, 0.45)) * d.r * 0.3 : k < 0.56 ? (hang + d.r * 0.3) * (1 - Math.pow(seg(k, 0.45, 0.56), 2)) : Math.sin(seg(k, 0.56, 0.63) * Math.PI) * d.r * 0.1;
        p.ang = track(k, [[0, 5.6], [0.3, 4.2], [0.45, 3.7], [0.56, 0.22], [0.63, 0]]) + rock(k, 0.63, 0.09);
      },
      boom(d, p) { ground.push({ kind: 'crack', x: p.x, y: p.floor, r: d.r * 2.3, life: 1, fade: 0.011, seed: d.seed }); }
    },
    // Un destello avisa, cae encendido en diagonal y se enfría sobre la mesa
    meteoro: {
      dur: [1400, 80], hits: [[0.48, 1.6], [0.66, 0.4], [0.76, 0.18]],
      pose(d, k, p) {
        const u = seg(k, 0.28, 0.48), far = Math.min(W * 0.55, 300) * d.dir;
        p.a = u > 0 ? 1 : 0;
        p.x = d.x - far * (1 - Math.pow(u, 1.5)) - d.dir * d.r * 0.3 * (1 - seg(k, 0.48, 0.76));
        p.z = u < 1 ? (SKY(d) + d.r) * (1 - Math.pow(u, 1.9)) : drop(k, 0.28, 0.2, SKY(d) * 0.7, [0.18, 0.1]);
        p.ang = track(k, [[0, 16], [0.28, 16], [0.48, 6], [0.66, 1.3], [0.76, 0]]) * d.dir + rock(k, 0.76, 0.18);
        p.heat = 1 - soft(seg(k, 0.5, 0.96));
        p.warn = k < 0.48 ? soft(seg(k, 0, 0.44)) : 0;
      },
      boom(d, p) {
        const fire = heatOf();
        ground.push({ kind: 'scorch', x: p.x, y: p.floor, r: d.r * 2.2, life: 1, fade: 0.0095, color: fire[1] }, { kind: 'crack', x: p.x, y: p.floor, r: d.r * 1.8, life: 1, fade: 0.012, seed: d.seed, color: fire[2] });
        for (let i = 0; i < 26 * d.load; i++) { const a = -Math.random() * Math.PI, v = 2 + Math.random() * 5; emit('dot', p.x, p.floor - d.r * 0.2, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.16, color: pick(fire), size: 1.5 + Math.random() * 3.5, fade: 0.018 + Math.random() * 0.014 }); }
      }
    },
    // El viento los levanta, giran en ronda cada vez más cerrada y caen en su lugar
    remolino: {
      dur: [1650, 0], flat: true, hits: [[0.83, 0.7], [0.91, 0.25]],
      pose(d, k, p) {
        const u = seg(k, 0.1, 0.76), m = soft(seg(k, 0.46, 0.74));
        const a = d.phase + d.dir * (-0.4 * Math.sin(seg(k, 0, 0.16) * Math.PI) + 10 * (0.35 * u * u + 0.65 * soft(u)));
        const R = mix(1.05, 0.55, u), rx = Math.min(W * 0.34, H * 1.05) * R, ry = H * 0.17 * R;
        p.a = seg(k, 0, 0.1);
        p.x = mix(W / 2 + Math.cos(a) * rx, d.x, m);
        p.gy = mix(H * 0.42 + Math.sin(a) * ry, d.y, m);
        const lift = d.r * 1.1;
        p.z = k < 0.74 ? lift * soft(seg(k, 0.04, 0.4)) : drop(k, 0.74, 0.09, lift, [0.08]);
        p.deep = Math.sin(a) * (1 - m);
        p.s = 1 + 0.2 * p.deep;
        p.axis = [0.25, 1, 0.15];
        p.ang = track(k, [[0, 15], [0.74, 1.6], [0.83, 0.5], [0.91, 0]]) * d.dir + rock(k, 0.91, 0.12);
        if (k > 0.05 && k < 0.7 && Math.random() < 0.5 * step * d.load) emit('dot', p.x, p.gy + d.r * (0.9 - Math.random() * 1.6), { vx: -Math.sin(a) * 3 * d.dir, vy: Math.cos(a) * 1.2 * d.dir - 0.5, color: pick(['#e6f4ff', '#b9d4ff', look.edge || '#c4a8ff']), size: 1 + Math.random() * 2.2, fade: 0.03 });
      }
    }
  };
  /** Color del fuego del meteoro según el material: hielo azul, vacío violeta… */
  const HEAT = { hielo: ['#e9fbff', '#5fc8ff', '#a8e6ff'], tormenta: ['#eef6ff', '#5b9dff', '#bcdcff'], vacio: ['#f6e6ff', '#a855f7', '#d9a6ff'], galaxia: ['#eef0ff', '#7a5cff', '#96c8ff'], jade: ['#efffe9', '#35d08a', '#a6f5cb'] };
  const heatOf = () => HEAT[look.skin] || ['#fff3c4', '#ff6a1f', '#ffb84a'];

  // ─────────────── Suelo: luces, polvo, ondas y grietas ───────────────
  let ground = [], shake = null;
  const puffs = {};
  /** Mancha suave ya dibujada: mucho más barata que un desenfoque por cuadro. */
  function halo(x, y, rx, ry, color, alpha) {
    if (alpha <= 0.01 || rx <= 0) return;
    if (!puffs[color]) {
      const c = puffs[color] = document.createElement('canvas'), g = c.getContext('2d');
      c.width = c.height = 64;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, color); grad.addColorStop(0.45, `${color}88`); grad.addColorStop(1, `${color}00`);
      g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    }
    const old = ctx.globalAlpha;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(puffs[color], x - rx, y - ry, rx * 2, ry * 2);
    ctx.globalAlpha = old;
  }
  const DUST = { fieltro: '#9fd8b8', lava: '#ff9a4a', 'e-volcan': '#ff9a4a', 'e-nieve': '#f2f9ff', 'e-puerto': '#bfe0ea', 'e-pantano': '#b9cf8e', 'e-bosque': '#b9d79a', bosque: '#b9d79a' };
  function dust(x, y, n, force) {
    for (let i = 0; i < n; i++) emit('dust', x + (Math.random() - 0.5) * 12, y - Math.random() * 3, { vx: (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 3) * (0.5 + force), vy: -Math.random() * 0.9 * force, color: look.fall === 'meteoro' ? '#8f6a58' : DUST[look.tray] || '#cfc6e6', size: 8 + Math.random() * 12 * (0.5 + force), fade: 0.028 + Math.random() * 0.02 });
  }
  let lastClink = 0;
  function sound(force) {
    const now = performance.now();
    if (!look.sound || now - lastClink < 32) return;
    lastClink = now;
    window.CriptaFX?.clink(look.sound === 'material' ? look.skin : `s-${look.sound}`, 0, Math.min(1, 0.25 + force * 0.75));
  }
  /** El dado toca la mesa. `first` = el golpe principal de la caída. */
  function impact(d, force, first) {
    const f = FALLS[d.fall], p = place(d, d.delay + d.dur * d.hits[d.hit][0]);
    sound(force);
    dust(p.x, p.floor, Math.round((2 + force * 9) * d.load), force);
    if (force >= 0.8) ground.push({ kind: 'ring', x: p.x, y: p.floor, r: d.r * (1.3 + force), life: 1, fade: 0.05, color: d.fall === 'meteoro' ? heatOf()[2] : '#ffffff' });
    if (force >= 0.9) shake = { at: performance.now(), amp: Math.min(6, force * d.r * 0.07 * Math.max(0.5, d.load)) };
    if (first) f.boom?.(d, p);
  }

  function paintGround() {
    for (const m of ground) {
      m.life -= m.fade * step;
      const a = Math.max(0, m.life), grow = 1 - Math.pow(1 - Math.min(1, (1 - a) * (m.kind === 'ring' ? 1 : 9)), 3);
      ctx.save(); ctx.translate(m.x, m.y);
      if (m.kind === 'scorch') { halo(0, 0, m.r * 1.15, m.r * 0.36, '#0a0508', Math.min(0.75, a * 2)); ctx.globalCompositeOperation = 'lighter'; halo(0, 0, m.r * grow, m.r * 0.3 * grow, m.color, a * a * 0.9); }
      ctx.scale(1, 0.3);
      if (m.kind === 'ring') { ctx.globalAlpha = a * 0.55; ctx.strokeStyle = m.color; ctx.lineWidth = 1 + a * 6; ctx.beginPath(); ctx.arc(0, 0, m.r * (0.4 + grow * 0.8), 0, 7); ctx.stroke(); }
      if (m.kind === 'crack') {
        ctx.globalAlpha = Math.min(1, a * 1.8); ctx.lineJoin = 'round';
        for (const [color, w] of [['rgba(4,2,8,.9)', 4.5], [m.color || 'rgba(235,228,255,.55)', 1.5]]) {
          ctx.strokeStyle = color; ctx.lineWidth = w;
          ctx.beginPath();
          for (let i = 0; i < 9; i++) {
            const ang = i * 0.698 + noise(m.seed + i) * 0.5, len = m.r * (0.5 + noise(m.seed + i * 3) * 0.6) * grow;
            ctx.moveTo(Math.cos(ang) * m.r * 0.15, Math.sin(ang) * m.r * 0.15);
            for (let j = 1; j < 4; j++) { const b = ang + (noise(m.seed + i * 5 + j) - 0.5) * 0.5; ctx.lineTo(Math.cos(b) * len * j / 3, Math.sin(b) * len * j / 3); }
          }
          ctx.stroke();
        }
      }
      if (m.kind === 'runic') {
        const turn = (1 - a) * (m.crit ? 3 : -1.2), R = m.r * grow;
        ctx.globalAlpha = Math.min(1, a * 2.2) * (m.crit ? 1 : 0.55 + 0.45 * noise(Math.floor(a * 40)));
        halo(0, 0, R * 1.35, R * 1.35, m.color, ctx.globalAlpha * 0.35);
        ctx.strokeStyle = ctx.fillStyle = m.color; ctx.lineWidth = 2.5;
        for (const z of [1, 0.74]) { ctx.beginPath(); ctx.arc(0, 0, R * z, m.crit ? 0 : 0.5, m.crit ? 7 : 5.6); ctx.stroke(); }
        ctx.beginPath(); for (let i = 0; i <= 5; i++) { const g = turn + i * 2.513; ctx.lineTo(Math.cos(g) * R * 0.74, Math.sin(g) * R * 0.74); } ctx.stroke();
        ctx.font = `700 ${R * 0.22}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let i = 0; i < 12; i++) { ctx.save(); ctx.rotate(-turn * 0.6 + i * 0.5236); ctx.fillText(RUNES[i % 8], 0, -R * 0.87); ctx.restore(); }
      }
      ctx.restore();
    }
    ground = ground.filter((m) => m.life > 0);
  }

  // ─────────────── Cubilete y viento ───────────────
  const CUP = 480; // ms hasta que se vuelca
  let cupDir = 1, cupEnd = 0;
  const cupBox = () => { const h = Math.min(H * 0.56, 120); return { h, x: W / 2 - cupDir * Math.min(W * 0.36, 250), y: H - h * 0.5 }; };
  const cupTilt = (v) => cupDir * (-0.28 * Math.sin(seg(v, 0, 0.45) * Math.PI) + 1.2 * soft(seg(v, 0.3, 1)));
  function cupMouth(v) { const c = cupBox(), a = cupTilt(v); return [c.x + Math.sin(a) * c.h * 0.4, c.y - Math.cos(a) * c.h * 0.4]; }
  /** Entra, se agita, toma envión para atrás, se vuelca y se va. */
  function paintCup(t) {
    if (look.fall !== 'cubilete' || t > cupEnd + 260) return;
    const { h, x, y } = cupBox(), inn = seg(t, 0, 130), out = seg(t, cupEnd, cupEnd + 260);
    const jig = seg(t, 90, 150) * (1 - seg(t, CUP - 130, CUP - 60));
    const w = h * 0.4;
    ctx.save();
    ctx.translate(x + Math.sin(t / 26) * h * 0.06 * jig, y + h * 1.2 * (Math.pow(1 - inn, 2) + out * out) - Math.abs(Math.sin(t / 32)) * h * 0.1 * jig);
    ctx.rotate(cupTilt(seg(t, CUP - 150, CUP + 60)) + Math.sin(t / 30) * 0.12 * jig);
    const g = ctx.createLinearGradient(-w, 0, w, 0);
    g.addColorStop(0, '#2a120a'); g.addColorStop(0.3, '#8a4a26'); g.addColorStop(0.45, '#b06a3a'); g.addColorStop(1, '#2e150c');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-w, -h * 0.4); ctx.lineTo(-w * 0.78, h * 0.4); ctx.quadraticCurveTo(0, h * 0.54, w * 0.78, h * 0.4); ctx.lineTo(w, -h * 0.4); ctx.closePath(); ctx.fill();
    ctx.lineWidth = h * 0.05; ctx.strokeStyle = '#d3a85a';
    for (const v of [-0.22, 0.28]) { const z = w * (0.89 - v * 0.27); ctx.beginPath(); ctx.moveTo(-z, h * v); ctx.quadraticCurveTo(0, h * (v + 0.12), z, h * v); ctx.stroke(); }
    ctx.fillStyle = '#120806'; ctx.beginPath(); ctx.ellipse(0, -h * 0.4, w, w * 0.26, 0, 0, 7); ctx.fill();
    ctx.lineWidth = h * 0.035; ctx.strokeStyle = '#c98a55'; ctx.stroke();
    ctx.restore();
    if (jig > 0.5 && !reduce.matches && Math.floor(t / 85) !== Math.floor((t - 16.7 * step) / 85)) sound(0.15);
  }
  /** Ráfagas en ronda, por debajo de los dados. */
  function paintWind(t) {
    if (look.fall !== 'remolino' || t > 1500) return;
    const a = seg(t, 0, 250) * (1 - seg(t, 1000, 1500)), k = t / 1650;
    ctx.save(); ctx.translate(W / 2, H * 0.42 + (dice[0]?.r || 30) * 0.95); ctx.scale(1, 0.42); ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const R = Math.min(W * 0.36, H * 1.1) * (0.3 + 0.1 * i) * mix(1.1, 0.75, k), at = cupDir * (k * 13 * (1.3 - i * 0.06)) + i * 2.4;
      ctx.strokeStyle = `rgba(215,232,255,${a * (0.12 + noise(i) * 0.22)})`; ctx.lineWidth = 1.5 + noise(i + 5) * 3;
      ctx.beginPath(); ctx.arc(0, 0, R, at, at + 0.9 + noise(i + 9)); ctx.stroke();
    }
    ctx.restore();
  }
  /** Cinta que sigue al dado: la estela «cinta» y la cola del meteoro. */
  function paintRibbon(path, width, colors, now, ms) {
    while (path.length && now - path[0][2] > ms) path.shift();
    if (path.length < 3) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    colors.forEach((color, c) => {
      const a = [], b = [];
      path.forEach(([x, y], i) => {
        const [x0, y0] = path[Math.max(0, i - 1)], [x1, y1] = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(x1 - x0, y1 - y0) || 1;
        const w = width * (1 - c * 0.36) * i / path.length / l;
        a.push([x - (y1 - y0) * w, y + (x1 - x0) * w]); b.unshift([x + (y1 - y0) * w, y - (x1 - x0) * w]);
      });
      ctx.globalAlpha = 0.3 + c * 0.14; ctx.fillStyle = color;
      ctx.beginPath(); for (const pt of [...a, ...b]) ctx.lineTo(...pt); ctx.fill();
    });
    ctx.restore();
  }

  // ─────────────── El dado ───────────────
  const HALF = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]); // dirección del brillo
  const hex = (c) => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
  const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const MOMENT = 1150; // lo que dura el festejo de un crítico o una pifia

  /** Dónde está y cómo está girado el dado en el momento `t`. Siempre apoya su vértice más bajo. */
  function place(d, t) {
    const k = Math.min(1, Math.max(0, (t - d.delay) / d.dur));
    const p = { k, x: d.x, gy: d.y, z: 0, ang: 0, axis: d.axis, sy: 1, s: 1, a: t < d.delay ? 0 : 1, heat: 0, deep: 0, since: t - d.delay - d.dur };
    if (k < 1) { const a = p.a; FALLS[d.fall].pose(d, k, p); p.a *= a; }
    p.landed = k >= 1;
    p.done = p.landed ? soft(seg(p.since, 0, 170)) : 0; // pasa al color de crítico, pifia o descartado
    let q = qm(qa(p.axis, p.ang), d.target);
    if (p.landed && d.tone === 'crit') p.s *= 1 - 0.07 * Math.sin(seg(p.since, 0, 90) * Math.PI) + 0.24 * Math.sin(soft(seg(p.since, 80, 420)) * Math.PI); // se encoge y estalla
    if (p.landed && d.tone === 'fumble') { // tiembla y se vence hacia un costado
      p.x += Math.sin(p.since / 14) * (1 - seg(p.since, 0, 340)) * d.r * 0.08;
      q = qm(qa([0, 0, 1], -0.17 * soft(seg(p.since, 220, 520))), q);
    }
    if (d.dropped) p.s *= 1 - 0.18 * p.done;
    p.V = get(d.sides).V.map((v) => rot(q, v));
    p.q = q; p.r = d.r * p.s; p.sx = 1 / Math.sqrt(p.sy);
    p.floor = p.gy + d.r * 0.95;
    p.y = p.floor - p.z + Math.min(...p.V.map((v) => v[1])) * p.r * p.sy;
    return p;
  }

  /** Sombra: chica y difusa en el aire, ancha y con contacto oscuro al apoyar. */
  function paintShadow(d, p, tint) {
    if (p.warn) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; halo(p.gx ?? d.x, p.floor, d.r * (0.5 + p.warn * 1.1), d.r * (0.14 + p.warn * 0.24), heatOf()[1], p.warn * 0.7); ctx.restore(); }
    const near = 1 - Math.min(1, p.z / (H * 0.6)), a = p.a * (d.dropped ? 1 - 0.5 * p.done : 1);
    halo(p.x + p.z * 0.12, p.floor, p.r * (0.55 + near * 0.8), p.r * (0.13 + near * 0.18), '#000000', a * (0.18 + near * 0.6));
    halo(p.x, p.floor, p.r * 0.72, p.r * 0.13, '#000000', a * Math.pow(near, 6) * 0.9);
    if (tint) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; halo(p.x, p.floor + p.r * 0.08, p.r * 1.25, p.r * 0.3, tint, a * near * 0.3); ctx.restore(); } // la luz del dado sobre la mesa
  }

  /** Rayos y resplandor detrás del dado que sacó 20 o 1. */
  function paintMoment(d, p) {
    const crit = d.tone === 'crit', on = seg(p.since, 60, 200) * (1 - seg(p.since, 650, MOMENT));
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    halo(p.x, p.y, d.r * 1.9, d.r * 1.9, crit ? '#f4cd70' : '#c0283c', p.done * 0.34 + on * 0.4);
    if (crit && on > 0) {
      ctx.translate(p.x, p.y); ctx.rotate(p.since / 1500);
      const R = d.r * (1.6 + 1.5 * soft(seg(p.since, 60, 420))), g = ctx.createRadialGradient(0, 0, d.r * 0.5, 0, 0, R);
      g.addColorStop(0, 'rgba(255,226,150,.75)'); g.addColorStop(1, 'rgba(255,200,90,0)');
      ctx.fillStyle = g; ctx.globalAlpha = on;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, w = i % 2 ? 0.05 : 0.11, z = i % 2 ? R * 0.72 : R; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a - w) * z, Math.sin(a - w) * z); ctx.lineTo(Math.cos(a + w) * z, Math.sin(a + w) * z); }
      ctx.fill();
    }
    ctx.restore();
  }

  function draw(d, p) {
    if (p.a <= 0) return;
    const S = get(d.sides), skin = SKINS[look.skin], { x, y, r, q, V, sx, sy } = p;
    const fine = dice.length <= 10; // con muchos dados, caras lisas
    // Los colores elegidos (gratis) mandan salvo que haya material; crítico y pifia se ven siempre
    const hue = (performance.now() / 14 + d.sides * 23) % 360;
    const own = skin?.hue ? [hsl(hue, 0.22), hsl((hue + 60) % 360, 0.7)] : skin ? skin.tone : look.body ? [rgb(look.body).map((c) => Math.round(c * 0.3)), rgb(look.body)] : TONES.base;
    const special = d.tone !== 'base', done = special ? p.done : 0, base = done < 1;
    const neon = look.finish === 'neon' && !(special && p.landed);
    let edge = look.edge ? rgb(look.edge) : skin?.edge ? skin.edge.split(',').map(Number) : neon ? blend(own[1], [255, 255, 255], 0.35) : [230, 220, 255];
    let tone = neon ? [blend(own[0], [4, 3, 10], 0.8), blend(own[0], own[1], 0.22)] : own;
    if (done) { tone = [blend(tone[0], TONES[d.tone][0], done), blend(tone[1], TONES[d.tone][1], done)]; edge = blend(edge, [255, 240, 225], done); }
    if (p.heat) { const fire = heatOf(); tone = [blend(tone[0], rgb(fire[1]).map((c) => c * 0.55), p.heat * 0.9), blend(tone[1], blend(rgb(fire[1]), rgb(fire[2]), 0.55), p.heat)]; }
    const gloss = look.finish === 'mate' || (skin?.dull && !look.finish) ? 0.06 : look.finish === 'cristal' ? 0.85 : 0.5;
    const power = (base && skin?.power) || (look.finish === 'mate' ? 1 : 1.4);
    const alpha = p.a * (d.dropped ? 1 - 0.55 * p.done : 1), solidity = look.finish === 'cristal' ? 0.5 : skin?.alpha || 1;
    const project = (v) => [x + v[0] * r * sx, y - v[1] * r * sy];
    const path = (pts) => { pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); };

    ctx.save();
    ctx.lineJoin = 'round';
    if (p.heat > 0.05 || (skin?.glow && base) || neon) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; halo(x, y, r * 1.75, r * 1.75, p.heat > 0.05 ? heatOf()[1] : neon ? hex(edge) : skin.hue ? hex(hsl(Math.round(hue / 24) * 24, 0.65)) : skin.glow, alpha * (1 - done) * (p.heat > 0.05 ? 0.3 + p.heat * 0.5 : 0.42)); ctx.restore(); }
    if (p.landed && d.kept) halo(x, y, r * 1.6, r * 1.6, '#f4cd70', 0.75 * p.done);

    const seen = S.faces.map((f, i) => ({ f, i, n: rot(q, f.n) }));
    if (solidity < 0.7) { // cristal: se ven las aristas del fondo
      ctx.globalAlpha = alpha * 0.8; ctx.strokeStyle = `rgba(${edge.map(Math.round)},.3)`; ctx.lineWidth = Math.max(0.8, r * 0.02);
      for (const { f, n } of seen) if (n[2] <= 0) { ctx.beginPath(); path(f.ids.map((id) => project(V[id]))); ctx.fillStyle = `rgba(${tone[0].map(Math.round)},.55)`; ctx.fill(); ctx.stroke(); }
      halo(x + r * 0.22, y + r * 0.3, r * 0.6, r * 0.6, hex(tone[1]), alpha * 0.7); // la luz que lo atraviesa sale del otro lado
    }
    const front = seen.filter((s) => s.n[2] > 0);
    for (const s of front) {
      const { f, n, i } = s;
      s.pts = f.ids.map((id) => project(V[id])); s.c = project(rot(q, f.c));
      const lit = Math.pow(Math.max(0, dot(n, LIGHT)), power), shine = gloss * Math.pow(Math.max(0, dot(n, HALF)), 26);
      let col = blend(tone[0], tone[1], Math.min(1, lit + Math.max(0, -n[1]) * 0.07)); // un poco de luz que rebota en la mesa
      if (look.finish === 'nacar' && !done) col = blend(col, hsl((((n[0] * 150 + n[1] * 110 + 200) % 360) + 360) % 360, 0.78), 0.42);
      col = blend(col, [255, 255, 255], shine * (1 - done * 0.4));
      const rim = blend(col, edge, neon ? 1 : (look.finish === 'mate' ? 0.12 : 0.24) + lit * 0.3);
      // Bisel: la cara completa en color de borde y encima la cara un poco más chica (con muchos dados no se nota)
      const inner = fine ? s.pts.map(([px, py]) => [mix(s.c[0], px, 0.93), mix(s.c[1], py, 0.93)]) : s.pts;
      if (fine) { ctx.globalAlpha = alpha * (solidity < 0.7 ? 0.34 : solidity); ctx.beginPath(); path(s.pts); ctx.fillStyle = hex(rim); ctx.fill(); }
      ctx.beginPath(); path(inner);
      if (fine) {
        const g = ctx.createLinearGradient(s.c[0] - r * 0.32, s.c[1] - r * 0.45, s.c[0] + r * 0.32, s.c[1] + r * 0.45);
        g.addColorStop(0, hex(blend(col, [255, 255, 255], 0.1))); g.addColorStop(1, hex(blend(col, tone[0], 0.3)));
        ctx.fillStyle = g;
      } else ctx.fillStyle = hex(col);
      ctx.globalAlpha = alpha * (solidity < 1 ? solidity * 0.75 : 1); ctx.fill();
      if (skin && base) { ctx.globalAlpha = alpha * (1 - done) * (neon ? 0.4 : 1); paintSkin(skin, inner, i + d.sides, r); }
      ctx.globalAlpha = alpha;
      ctx.beginPath(); path(s.pts);
      if (neon) { ctx.strokeStyle = `rgba(${edge.map(Math.round)},.28)`; ctx.lineWidth = r * 0.12; ctx.stroke(); }
      ctx.lineWidth = Math.max(1, r * 0.025);
      ctx.strokeStyle = p.landed && d.kept ? '#f4cd70' : `rgba(${edge.map(Math.round)},${neon ? 1 : (look.edge ? 0.6 : 0.2) + lit * 0.35})`; ctx.stroke();
    }
    // Oclusión: el dado se oscurece hacia la mesa
    ctx.beginPath(); for (const s of front) path(s.pts);
    const ao = ctx.createLinearGradient(0, y - r * 0.2, 0, y + r);
    ao.addColorStop(0, 'rgba(6,3,16,0)'); ao.addColorStop(1, `rgba(6,3,16,${neon ? 0.15 : 0.42 * (1 - p.heat)})`);
    ctx.fillStyle = ao; ctx.fill();
    if (p.shade) { ctx.fillStyle = `rgba(5,2,14,${p.shade})`; ctx.fill(); }

    const scale = { 4: 0.34, 6: 0.52, 8: 0.38, 10: 0.3, 12: 0.32, 20: 0.27 }[d.sides] * r;
    const ink = done < 0.5 ? (neon && !look.text ? hex(edge) : skin?.text || (!skin && look.text)) : null;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const { f, i, n, c } of front) {
      if (n[2] < (fine ? 0.12 : 0.5)) continue; // de canto no se lee
      // Número pegado a la cara (proyección paralela: basta una transformación afín)
      const rx = rot(q, f.right), ry = rot(q, f.up), label = d.labels[i];
      const emblem = d.sides === 20 && label === '20' && EMBLEMS[look.emblem];
      ctx.save();
      ctx.translate(c[0], c[1]);
      ctx.transform(rx[0] * sx, -rx[1] * sy, -ry[0] * sx, ry[1] * sy, 0, 0);
      ctx.font = emblem ? `700 ${scale * 1.7}px serif` : `700 ${scale}px Sora, system-ui`;
      const write = (o) => { ctx.fillText(emblem || label, o, scale * 0.05 + o); if (label === '6' || label === '9') ctx.fillRect(-scale * 0.25 + o, scale * 0.5 + o, scale * 0.5, scale * 0.08); };
      if (fine && !skin?.text) { ctx.fillStyle = 'rgba(5,2,14,.5)'; write(-scale * 0.05); } // grabado
      ctx.fillStyle = ink || `rgba(255,255,255,${0.35 + Math.min(1, n[2]) * 0.65})`;
      write(0);
      ctx.restore();
    }
    ctx.restore();
  }

  let last = 0;
  function frame(start, done) {
    const clock = performance.now(), now = clock - start, t = reduce.matches ? 1e9 : now;
    step = Math.min(3, (clock - last) / 16.67); last = clock;
    // Golpes contra la mesa: polvo, onda, sacudida y sonido
    for (const d of dice) while (d.hit < d.hits.length && t >= d.delay + d.dur * d.hits[d.hit][0]) {
      const [at, force] = d.hits[d.hit];
      if (reduce.matches) sound(force); else if (t - d.delay - d.dur * at < 250) impact(d, force, d.hit === 0);
      d.hit++;
    }
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    const jolt = shake ? shake.amp * Math.pow(1 - seg(clock - shake.at, 0, 280), 2) : 0;
    if (jolt > 0.05) { const z = 1 + jolt * 3 / Math.min(W, H); ctx.translate(W / 2 + Math.sin(clock / 13) * jolt, H / 2 + Math.cos(clock / 10) * jolt); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2); } else shake = null;
    const all = scene(t, now);
    paintCup(t);
    paintActor();
    paintBits();
    ctx.restore();
    if (all) done();
    // Sigue hasta que se apaguen las partículas; el fondo queda dibujado
    const busy = !all || t < restAt || shake || ground.length || bits.length || flash || actor || (look.mascot && !reduce.matches && canvas.offsetParent);
    raf = busy ? requestAnimationFrame(() => frame(start, done)) : 0;
  }

  /** Fondo, sombras y dados, de atrás para adelante. Devuelve si todos frenaron. */
  function scene(t, now) {
    paintTray(look.tray, now);
    paintGround();
    if (look.mascot) paintMascot(now);
    paintWind(t);
    const still = t >= 1e9, clock = performance.now(), tint = SKINS[look.skin]?.glow || (look.finish === 'cristal' || look.finish === 'neon' ? look.edge || look.body || '#9674ff' : '');
    const list = dice.map((d) => ({ d, p: place(d, t) }));
    if (FALLS[dice[0]?.fall]?.flat) list.sort((a, b) => a.p.deep - b.p.deep);
    for (const { d, p } of list) paintShadow(d, p, tint);
    for (const { d, p } of list) {
      if (still || p.a <= 0) continue;
      if (!p.landed && !(d.fall === 'meteoro' && p.k > 0.48)) d.path.push([p.x, p.floor - p.z - d.r * 0.85, clock]);
      if (d.fall === 'meteoro') paintRibbon(d.path, d.r * 1.5, [heatOf()[1], heatOf()[2], heatOf()[0]], clock, 170);
      else if (look.fx === 'cinta') paintRibbon(d.path, d.r * 0.42, [look.edge || SKINS[look.skin]?.glow || look.body || '#9674ff', '#ffffff'], clock, 300);
      else d.path.length = 0;
      if (look.fx && !p.landed) trail(look.fx, p.x, p.y, d.r);
      if (d.fall === 'meteoro' && p.k < 0.48 && Math.random() < step * d.load) emit('dot', p.x + (Math.random() - 0.5) * d.r, p.y + (Math.random() - 0.5) * d.r, { vx: -d.dir * Math.random() * 2, vy: -Math.random() * 1.6, color: pick(heatOf()), size: 2 + Math.random() * 5, fade: 0.04 });
      if (p.landed && !d.burst && (d.tone === 'crit' || d.tone === 'fumble')) {
        d.burst = true;
        if (look.burst) burst(look.burst, d, d.tone === 'crit');
        if (d.tone === 'crit') ground.push({ kind: 'ring', x: p.x, y: p.floor, r: d.r * 2.8, life: 1, fade: 0.03, color: '#ffe08a' });
        else for (let i = 0; i < 9; i++) emit('dust', p.x + (Math.random() - 0.5) * d.r, p.floor - d.r * Math.random(), { vx: (Math.random() - 0.5) * 0.8, vy: -0.4 - Math.random() * 0.9, color: '#4a2430', size: d.r * (0.2 + Math.random() * 0.3), fade: 0.014 });
      }
    }
    // Un solo foco: con un 20 o un 1 el resto se oscurece un momento
    const star = ({ d, p }) => p.landed && (d.tone === 'crit' || d.tone === 'fumble');
    const dim = Math.max(0, ...list.filter(star).map(({ p }) => seg(p.since, 0, 130) * (1 - seg(p.since, 700, MOMENT))));
    if (dim) { ctx.fillStyle = `rgba(5,2,14,${dim * 0.42})`; ctx.fillRect(-10, -10, W + 20, H + 20); }
    for (const it of list) if (star(it)) paintMoment(it.d, it.p);
    for (const it of list) if (!star(it)) { it.p.shade = dim * 0.45; draw(it.d, it.p); }
    for (const it of list) if (star(it)) draw(it.d, it.p);
    if (!still) for (const { d, p } of list) if (p.warn && !p.a) spark(p.x, d.r * 0.5, d.r * p.warn); // el destello que avisa
    return list.every(({ p }) => p.landed);
  }
  function spark(x, y, r) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    x = Math.max(r * 0.6, Math.min(W - r * 0.6, x));
    halo(x, y, r, r, heatOf()[1], 0.8);
    ctx.fillStyle = heatOf()[0]; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + r / 40, z = i % 2 ? r * 0.12 : r * 0.75; ctx.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z); }
    ctx.fill(); ctx.restore();
  }

  /** El compañero mira desde la esquina y salta con los críticos. */
  function paintMascot(t) {
    const size = Math.min(H * 0.42, W * 0.26, 130);
    const cheer = dice.some((d) => d.tone === 'crit' && t > d.delay + d.dur) && !reduce.matches ? Math.abs(Math.sin(t / 140)) * size * 0.25 : 0;
    sprite(look.mascot, size * 0.55, H - 4 - cheer, size, t);
  }
  /** Vuelve a pintar la mesa quieta (cargó una imagen o cambió el tamaño). */
  function repaint() {
    if (raf || !W) return;
    ctx.clearRect(0, 0, W, H);
    scene(1e9, 0);
  }

  let release = null, restAt = 0;
  /** list: [{ sides, value, dropped }] → se resuelve cuando todos frenan (o si otra tirada la interrumpe). */
  function roll(list, style) {
    size();
    cancelAnimationFrame(raf);
    release?.();
    look = { ...(style || {}) };
    if (look.tray === 'azar') look.tray = `e-${pick(SCENES.filter((id) => window.CriptaStudio.tierOf('tray', `e-${id}`) <= (look.tier ?? 1)))}`;
    bits = []; ground = []; flash = null; actor = null; shake = null;
    const items = list.slice(0, 24);
    const perRow = items.length > 8 ? (W < 420 ? 5 : 6) : W < 420 ? 3 : 4;
    const rows = Math.ceil(items.length / perRow);
    const r = Math.max(14, Math.min(W / (Math.min(items.length, perRow) * 2.6), H / (rows * 3.6), 56));
    const fall = Object.hasOwn(FALLS, look.fall || '') ? look.fall : 'normal', F = FALLS[fall];
    const dir = cupDir = Math.random() < 0.5 ? -1 : 1; // de qué lado entran, igual para todos
    const gap = fall === 'remolino' ? 0 : Math.min(F.gap || 70, (fall === 'cubilete' ? 380 : 600) / items.length); // con muchos dados no se alarga
    dice = items.map((it, i) => {
      const sides = it.sides === 100 ? 10 : it.sides;
      const S = get(sides);
      const inRow = Math.min(perRow, items.length - Math.floor(i / perRow) * perRow), col = i % perRow;
      const x = W / 2 + (col - (inRow - 1) / 2) * r * 2.45;
      const y = H * 0.38 + (Math.floor(i / perRow) - (rows - 1) / 2) * r * 2.3;
      const face = Math.floor(Math.random() * S.faces.length);
      const others = Array.from({ length: sides }, (_, n) => n + 1).filter((n) => n !== it.value).sort(() => Math.random() - 0.5);
      const labels = S.faces.map((_, n) => String(n === face ? it.value : others.pop()));
      // Los que entran de costado van primero al lugar más lejano, así nadie atraviesa a nadie
      const turn = F.side && dir > 0 ? i - col + inRow - 1 - col : i;
      return {
        sides, labels, x, y, r, kept: !!it.kept, dropped: !!it.dropped, target: facing(S.faces[face]),
        fall, dir, hits: F.hits, hit: 0, path: [], seed: i * 17 + 3, phase: i / items.length * Math.PI * 2, lean: (Math.random() - 0.5) * 1.2,
        load: Math.min(1, 5 / items.length), // cuánto efecto le toca a cada uno
        x0: x + (Math.random() < 0.5 ? -1 : 1) * W * (0.25 + Math.random() * 0.2),
        axis: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5], turns: 2.5 + Math.random() * 2,
        dur: F.dur[0] + Math.random() * F.dur[1], delay: turn * gap,
        tone: it.dropped ? 'drop' : sides === 20 && it.value === 20 ? 'crit' : sides === 20 && it.value === 1 ? 'fumble' : 'base'
      };
    });
    cupEnd = CUP + Math.max(0, ...dice.map((d) => d.delay)) + 130;
    // Hasta cuándo hay algo que mover después de frenar: festejo o cambio de color
    restAt = Math.max(0, ...dice.map((d) => d.delay + d.dur + (d.tone === 'crit' || d.tone === 'fumble' ? MOMENT : 200)));
    last = performance.now();
    return new Promise((done) => {
      release = () => { release = null; done(); };
      const mine = release;
      frame(last, () => { if (release === mine) mine(); });
    });
  }

  // Al cambiar el tamaño se redibujan los mismos dados, recentrados (el resultado no se pierde)
  new ResizeObserver(() => {
    const old = W;
    size();
    if (!old || !W) return;
    const dx = (W - old) / 2;
    for (const d of dice) { d.x += dx; d.x0 += dx; }
    for (const m of ground) m.x += dx;
    repaint();
  }).observe(canvas);
  window.MesaDados = { roll };
})();
