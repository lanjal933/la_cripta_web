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
    prisma: { hue: true, edge: '255,255,255', veins: 'rgba(255,255,255,.45)', power: 1.8, glow: '#ffffff' }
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
    if (skin.stars) {
      ctx.fillStyle = skin.stars;
      for (let i = 0; i < 7; i++) { const [px, py] = at(i); ctx.beginPath(); ctx.arc(px, py, r * (0.01 + noise(seed + i) * 0.025), 0, 7); ctx.fill(); }
    }
    ctx.restore();
  }

  // Partículas: estela, crítico y pifia
  let bits = [], flash = null;
  const TRAIL = { chispas: ['#ffe08a', '#ffb020'], llamas: ['#ff6a2b', '#ffd35c'], nieve: ['#ffffff', '#bfe9ff'], runas: ['#c4a8ff', '#7df0ff'], hojas: ['#8ad060', '#f0c04a', '#d9772b'], petalos: ['#ffb0d0', '#ffffff', '#ff7fb0'], burbujas: ['#bfefff', '#e8fbff'], fenix: ['#ff3b1d', '#ff9a2b', '#ffe38a', '#fff6d8'], vortice: ['#a855f7', '#6d28d9', '#7df0ff'] };
  const GLYPH = { runas: 'rune', hojas: 'leaf', petalos: 'leaf', burbujas: 'bubble' };
  const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹ';
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  function emit(kind, x, y, extra) {
    if (bits.length < 500) bits.push({ kind, x, y, vx: 0, vy: 0, life: 1, fade: 0.03, size: 3, g: 0, ...extra });
  }
  function trail(fx, x, y, r) {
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
    const k = (actor.k += 0.007);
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
    if (kind === 'relampago') flash = { x, y, life: 1, color: crit ? '#fff3a8' : '#ff5d73' };
    const colors = crit ? ['#f4cd70', '#fff3cf', '#c4a8ff', '#7df0ff'] : ['#ff5d73', '#8a1c2c', '#6b6b80'];
    for (let i = 0; i < (kind === 'monedas' || kind === 'corazones' ? 0 : 90); i++) {
      const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * (kind === 'almas' ? 2 : 6);
      emit(kind === 'almas' ? 'soul' : 'dot', x, y, { vx: Math.cos(a) * v, vy: kind === 'almas' ? -Math.random() * 2.4 : Math.sin(a) * v, g: kind === 'fuegos' ? 0.09 : 0, color: pick(colors), size: 2 + Math.random() * 4, fade: 0.012 + Math.random() * 0.012 });
    }
    const half = Math.max(18, d.r * 0.8) * 2.8;
    emit('word', Math.max(half, Math.min(W - half, x)), Math.max(48, y - d.r * 1.3), { vy: -0.5, fade: 0.009, color: crit ? '#ffe08a' : '#ff8a9b', text: crit ? '¡CRÍTICO!' : 'PIFIA', size: Math.max(18, d.r * 0.8) });
  }
  function paintBits() {
    for (const b of bits) {
      b.x += b.vx; b.y += b.vy; b.vy += b.g; b.life -= b.fade;
      ctx.globalAlpha = Math.max(0, Math.min(1, b.life * 1.4));
      ctx.fillStyle = b.color;
      if (b.kind === 'word') { ctx.font = `800 ${b.size}px Sora, system-ui`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#140d1c'; ctx.strokeText(b.text, b.x, b.y); ctx.fillText(b.text, b.x, b.y); }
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
      if ((flash.life -= 0.04) <= 0) flash = null;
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
    const skin = SKINS[look.skin];
    const state = k < 1 ? 'base' : d.tone;
    // Los colores elegidos (gratis) mandan salvo que haya material; crítico y pifia se ven siempre
    const hue = (performance.now() / 14 + d.sides * 23) % 360;
    const own = skin?.hue ? [hsl(hue, 0.22), hsl((hue + 60) % 360, 0.7)] : skin ? skin.tone : look.body ? [rgb(look.body).map((c) => Math.round(c * 0.3)), rgb(look.body)] : TONES.base;
    const tone = state === 'base' ? own : TONES[state];

    // Sombra apoyada en la bandeja
    const sw = r * (1.05 - hop / H);
    ctx.save(); ctx.translate(d.x0 + (d.x - d.x0) * e, d.y + d.r * 1.05); ctx.scale(1, 0.24);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, sw);
    g.addColorStop(0, `rgba(0,0,0,${0.55 - hop / H})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, sw, 0, 7); ctx.fill(); ctx.restore();

    if (skin?.glow && state === 'base') { ctx.save(); ctx.shadowColor = skin.hue ? `hsl(${hue} 90% 65%)` : skin.glow; ctx.shadowBlur = 26; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, 7); ctx.fill(); ctx.restore(); }
    if (landed && !d.sounded && look.sound) { d.sounded = true; if (performance.now() - d.t0 < 6000) window.CriptaFX?.clink(look.skin); }
    if (look.fx && !landed && t > d.delay && !reduce.matches) trail(look.fx, x, y, r);
    if (landed && !d.burst && look.burst && !reduce.matches && (d.tone === 'crit' || d.tone === 'fumble')) { d.burst = true; burst(look.burst, d, d.tone === 'crit'); }
    const V = S.V.map((v) => rot(q, v));
    ctx.save();
    if (landed && d.dropped) ctx.globalAlpha = 0.45;
    if (landed && d.kept) { ctx.shadowColor = '#f4cd70'; ctx.shadowBlur = 22; }
    const project = (p) => [x + p[0] * r, y - p[1] * r];
    for (const f of S.faces) {
      const n = rot(q, f.n);
      if (n[2] <= 0) continue;
      const lit = Math.pow(Math.max(0, dot(n, LIGHT)), (state === 'base' && skin?.power) || 1.4);
      const col = tone[0].map((c, i) => Math.round(c + (tone[1][i] - c) * lit));
      ctx.beginPath();
      const pts = f.ids.map((id) => project(V[id]));
      pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.closePath();
      ctx.fillStyle = `rgb(${col})`; ctx.globalAlpha = (skin?.alpha || 1) * (landed && d.dropped ? 0.45 : 1); ctx.fill();
      if (skin && state === 'base') { paintSkin(skin, pts, S.faces.indexOf(f) + d.sides, r); ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); }
      ctx.globalAlpha = landed && d.dropped ? 0.45 : 1;
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, r * 0.025);
      ctx.strokeStyle = landed && d.kept ? '#f4cd70' : `rgba(${(state === 'base' && skin?.edge) || '230,220,255'},${0.22 + lit * 0.35})`; ctx.stroke();

      // Número pegado a la cara (proyección paralela: basta una transformación afín)
      const c = project(rot(q, f.c)), rx = rot(q, f.right), ry = rot(q, f.up);
      const scale = { 4: 0.34, 6: 0.52, 8: 0.38, 10: 0.3, 12: 0.32, 20: 0.27 }[d.sides] * r;
      ctx.save();
      ctx.translate(c[0], c[1]);
      ctx.transform(rx[0], -rx[1], -ry[0], ry[1], 0, 0);
      const ink = state === 'base' ? skin?.text || (!skin && look.text) : null;
      ctx.fillStyle = ink || `rgba(255,255,255,${0.35 + Math.min(1, n[2]) * 0.65})`;
      ctx.font = `700 ${scale}px Sora, system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const label = d.labels[S.faces.indexOf(f)];
      const emblem = d.sides === 20 && label === '20' && EMBLEMS[look.emblem];
      if (emblem) ctx.font = `700 ${scale * 1.7}px serif`;
      ctx.fillText(emblem || label, 0, scale * 0.05);
      if (label === '6' || label === '9') ctx.fillRect(-scale * 0.25, scale * 0.5, scale * 0.5, scale * 0.08);
      ctx.restore();
    }
    ctx.restore();
    return landed;
  }

  function frame(start, done) {
    const now = performance.now() - start;
    ctx.clearRect(0, 0, W, H);
    paintTray(look.tray, now);
    if (look.mascot) paintMascot(now, false);
    let all = true;
    for (const d of dice) all = draw(d, reduce.matches ? 1e9 : now) && all;
    paintActor();
    paintBits();
    if (all) done();
    // Sigue hasta que se apaguen las partículas; el fondo queda dibujado
    const busy = !all || bits.length || flash || actor || (look.mascot && !reduce.matches && canvas.offsetParent);
    raf = busy ? requestAnimationFrame(() => frame(start, done)) : 0;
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
    ctx.clearRect(0, 0, W, H); paintTray(look.tray, 0);
    if (look.mascot) paintMascot(0);
    for (const d of dice) draw(d, 1e9);
  }

  /** list: [{ sides, value, dropped }] → se resuelve cuando todos frenan. */
  function roll(list, style) {
    size();
    cancelAnimationFrame(raf);
    look = { ...(style || {}) };
    if (look.tray === 'azar') look.tray = `e-${pick(SCENES.filter((id) => window.CriptaStudio.tierOf('tray', `e-${id}`) <= (look.tier ?? 1)))}`;
    bits = []; flash = null; actor = null;
    let finished = false;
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
        sides, labels, x, y, r, t0: performance.now(), kept: !!it.kept, dropped: !!it.dropped, target: facing(S.faces[face]),
        x0: x + (Math.random() < 0.5 ? -1 : 1) * W * (0.25 + Math.random() * 0.2),
        axis: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5], turns: 2.5 + Math.random() * 2,
        dur: 1050 + Math.random() * 350, delay: i * 70,
        tone: it.dropped ? 'drop' : sides === 20 && it.value === 20 ? 'crit' : sides === 20 && it.value === 1 ? 'fumble' : 'base'
      };
    });
    return new Promise((done) => frame(performance.now(), () => { if (!finished) { finished = true; done(); } }));
  }

  // Al cambiar el tamaño se redibujan los mismos dados, recentrados (el resultado no se pierde)
  new ResizeObserver(() => {
    const old = W;
    size();
    if (!old || !W) return;
    const dx = (W - old) / 2;
    for (const d of dice) { d.x += dx; d.x0 += dx; }
    repaint();
  }).observe(canvas);
  window.MesaDados = { roll };
})();
