// Dibujo del tablero en canvas. No decide nada: recibe la vista del servidor y la cámara.
(function () {
  const G = window.BoardGeo;
  const images = new Map();
  /** Imagen cargada o null (avisa con `redraw` cuando llega). Acepta enlaces y subidas (asset:<id>). */
  /** Los dibujos vectoriales del pack se pasan a píxeles una sola vez: redibujar el SVG en cada cuadro es lento. */
  function flat(el) {
    const w = el.naturalWidth || 0, h = el.naturalHeight || 0;
    if (!w || !h) return el;
    const k = Math.min(1, 1024 / Math.max(w, h));
    const out = document.createElement('canvas');
    out.width = Math.round(w * k); out.height = Math.round(h * k);
    out.getContext('2d').drawImage(el, 0, 0, out.width, out.height);
    return Object.assign(out, { naturalWidth: out.width, naturalHeight: out.height });
  }

  function img(ref, redraw) {
    if (!ref) return null;
    const url = ref.startsWith('asset:') ? window.BoardAssets.data(ref.slice(6), redraw) : ref.replace(/^site:/, '../');
    if (!url) return null;
    let it = images.get(url);
    if (!it) {
      it = { el: new Image(), ok: false, failed: false };
      it.el.referrerPolicy = 'no-referrer';
      it.el.onload = () => { it.ok = true; if (/\/vtt\/.*\.svg$/.test(url)) it.el = flat(it.el); redraw(); };
      // Un corte pasajero no deja la imagen rota para siempre: a los pocos segundos se vuelve a intentar
      it.el.onerror = () => { it.failed = true; setTimeout(() => { images.delete(url); redraw(); }, 8000); redraw(); };
      it.el.src = url;
      images.set(url, it);
    }
    return it.ok ? it.el : null;
  }

  const layers = {};
  const layer = (name, w, h) => {
    const cv = layers[name] || (layers[name] = document.createElement('canvas'));
    const c = cv.getContext('2d');
    // Cambiar el tamaño vuelve a reservar toda la memoria del lienzo: solo si de verdad cambió
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    else { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h); }
    return c;
  };

  // Lo que ve cada ficha solo se recalcula si ella se mueve o cambian las paredes
  const seen = new Map();
  let seenWalls = '';
  function sightOf(x, y, r, walls, sig) {
    if (sig !== seenWalls || seen.size > 400) { seen.clear(); seenWalls = sig; }
    const key = `${x},${y},${r}`;
    let poly = seen.get(key);
    if (!poly) seen.set(key, (poly = G.visibility([x, y], walls, r)));
    return poly;
  }

  const path = (c, pts, close) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); };
  const segment = (c, a, b) => { path(c, [a, b]); c.stroke(); };
  const rounded = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
  const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); };

  /** Etiqueta redondeada; el tamaño no cambia con el zoom. */
  function pill(c, text, x, y, zoom, { bg = 'rgba(18,14,30,.72)', fg = '#fff', size = 11, border } = {}) {
    const s = 1 / zoom;
    c.font = `600 ${size * s}px Inter, system-ui, sans-serif`;
    const w = c.measureText(text).width + 12 * s, h = (size + 7) * s;
    c.fillStyle = bg;
    rounded(c, x - w / 2, y, w, h, h / 2);
    c.fill();
    if (border) { c.strokeStyle = border; c.lineWidth = 1 * s; c.stroke(); }
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, x, y + h / 2 + 0.5 * s);
  }

  const tokenRadius = (grid, t) => (t.w ? t.w / 2 : (grid.size * t.size) / 2 - (t.prop ? 0 : 4));
  /** Tamaño dibujado en píxeles del mapa: las fichas son redondas; los objetos pueden ser rectangulares. */
  const dims = (grid, t) => { const d = tokenRadius(grid, t) * 2; return { w: d, h: t.prop ? t.h || d : d }; };
  const RANK = { map: 0, attach: 1, status: 2, token: 3, note: 4 };
  const layerOf = (t) => RANK[t.layer || (t.prop ? 'attach' : 'token')];
  /** Imagen recortada: llena el cuadro y se centra donde diga el recorte (para enfocar la cabeza). */
  // ¿La imagen ya viene recortada (PNG/WebP con fondo transparente)? Entonces se dibuja tal cual, sin círculo.
  const shapes = new WeakMap();
  function isCutout(face) {
    let known = shapes.get(face);
    if (known !== undefined) return known;
    known = false;
    try {
      const n = 32;
      const cv = document.createElement('canvas');
      const sheet = face.naturalWidth === face.naturalHeight * 12;
      cv.width = cv.height = n;
      const x = cv.getContext('2d', { willReadFrequently: true });
      x.drawImage(face, 0, 0, sheet ? face.naturalHeight : face.naturalWidth || n, face.naturalHeight || n, 0, 0, n, n);
      const px = x.getImageData(0, 0, n, n).data;
      const clear = (cx, cy) => px[(cy * n + cx) * 4 + 3] < 40;
      // Alcanza con que la mayoría de las esquinas sean transparentes
      known = [[1, 1], [n - 2, 1], [1, n - 2], [n - 2, n - 2]].filter(([a, b]) => clear(a, b)).length >= 3;
    } catch { /* imagen de otra web que no se deja leer: se trata como retrato */ }
    shapes.set(face, known);
    return known;
  }

  /** Vida: una barra recta debajo de la ficha. */
  function lifeBar(c, t, r) {
    const ratio = Math.max(0, Math.min(1, t.hp / t.hpMax));
    const w = Math.max(24, r * 1.7), h = Math.max(5, r * 0.17), x = t.x - w / 2, y = t.y + r + 2;
    c.fillStyle = 'rgba(12,8,20,.75)'; rounded(c, x - 1.5, y - 1.5, w + 3, h + 3, (h + 3) / 2); c.fill();
    if (ratio > 0) {
      c.fillStyle = ratio > 0.5 ? '#63d69a' : ratio > 0.2 ? '#f0b74a' : '#ff6b6b';
      rounded(c, x, y, Math.max(h, w * ratio), h, h / 2); c.fill();
    }
    return h + 4;
  }

  function cropped(c, face, x, y, d, crop, frame = 0) {
    let iw = face.naturalWidth || d;
    const ih = face.naturalHeight || d;
    // Los dibujos de la biblioteca son tiras de 12 cuadros
    const sheet = iw === ih * 12;
    if (sheet) iw = ih;
    const k = Math.max(d / iw, d / ih) * (crop?.z || 1);
    const left = x - (0.5 + (crop?.x || 0)) * iw * k, top = y - (0.5 + (crop?.y || 0)) * ih * k;
    if (sheet) c.drawImage(face, frame * ih, 0, ih, ih, left, top, iw * k, ih * k);
    else c.drawImage(face, left, top, iw * k, ih * k);
  }
  const nameStyle = (t) => ({ size: t.label?.size || 10, fg: t.label?.color || '#fff' });

  const plain = (s) => String(s || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|~~|`|^#{1,6}\s+|^>\s?)/gm, '').replace(/(^|\s)\*(\S[^*]*)\*/g, '$1$2');
  function sticky(c, t, z, active) {
    const w = t.w || 150, lines = [];
    c.save();
    c.font = '13px Inter, system-ui, sans-serif';
    for (const para of (plain(t.text) || 'Nota').split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        if (line && c.measureText(`${line} ${word}`).width > w - 20) { lines.push(line); line = word; } else line = line ? `${line} ${word}` : word;
      }
      lines.push(line);
    }
    const h = Math.max(t.h || 0, lines.length * 17 + 20);
    c.translate(t.x, t.y);
    c.rotate(((t.rot || 0) * Math.PI) / 180);
    c.globalAlpha = t.hidden ? 0.5 : 1;
    c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 10; c.shadowOffsetY = 3;
    c.fillStyle = '#ffe9a3'; rounded(c, -w / 2, -h / 2, w, h, 6); c.fill();
    c.shadowColor = 'transparent';
    if (active) { c.strokeStyle = '#a48bff'; c.lineWidth = 2.5 / z; c.stroke(); }
    c.fillStyle = '#3a2e05'; c.textAlign = 'left'; c.textBaseline = 'top';
    lines.forEach((l, i) => c.fillText(l, -w / 2 + 10, -h / 2 + 10 + i * 17));
    c.restore();
  }

  // ── Puertas y ventanas ──
  function door(c, w, z, glow) {
    const [ax, ay] = w.a, len = Math.hypot(w.b[0] - ax, w.b[1] - ay), angle = Math.atan2(w.b[1] - ay, w.b[0] - ax);
    const t = Math.min(12, Math.max(8, len * 0.16));
    c.save();
    c.translate(ax, ay);
    c.rotate(angle);
    if (glow) { c.shadowColor = '#c0abff'; c.shadowBlur = 18; }
    if (w.open) { // arco de apertura
      c.strokeStyle = 'rgba(120,90,60,.55)'; c.lineWidth = 1.5 / z; c.setLineDash([5 / z, 5 / z]);
      c.beginPath(); c.arc(0, 0, len, 0, Math.PI * 0.42); c.stroke(); c.setLineDash([]);
    }
    c.save();
    if (w.open) c.rotate(Math.PI * 0.42);
    const wood = c.createLinearGradient(0, -t / 2, 0, t / 2);
    wood.addColorStop(0, '#b9804a'); wood.addColorStop(1, '#6f4520');
    c.fillStyle = wood;
    rounded(c, 2, -t / 2, len - 4, t, 3); c.fill();
    c.strokeStyle = '#3b2410'; c.lineWidth = 1.5; c.stroke();
    c.strokeStyle = 'rgba(40,22,8,.55)';
    for (let i = 1; i < 4; i++) segment(c, [(len * i) / 4, -t / 2 + 1], [(len * i) / 4, t / 2 - 1]);
    c.fillStyle = '#f2cf6b'; dot(c, len * 0.82, 0, 2.6); c.fill();
    c.restore();
    for (const x of [0, len]) { c.fillStyle = '#4a4458'; rounded(c, x - 5, -t / 2 - 2, 10, t + 4, 3); c.fill(); } // jambas
    if (w.locked) {
      c.fillStyle = '#d9534f'; rounded(c, len / 2 - 6, -4, 12, 10, 2); c.fill();
      c.strokeStyle = '#d9534f'; c.lineWidth = 2; c.beginPath(); c.arc(len / 2, -4, 4, Math.PI, 0); c.stroke();
    }
    c.restore();
  }

  function windowPane(c, w, glow) {
    if (w.open) { // abierta: quedan las hojas a los costados
      c.save(); c.lineCap = 'round'; c.strokeStyle = '#9fdcf5'; c.lineWidth = 5;
      const at = (k) => [w.a[0] + (w.b[0] - w.a[0]) * k, w.a[1] + (w.b[1] - w.a[1]) * k];
      segment(c, w.a, at(0.2)); segment(c, at(0.8), w.b);
      c.strokeStyle = 'rgba(159,220,245,.45)'; c.setLineDash([3, 6]); c.lineWidth = 2; segment(c, at(0.2), at(0.8));
      c.restore();
      return;
    }
    c.save();
    c.lineCap = 'round';
    if (glow) { c.shadowColor = '#c0abff'; c.shadowBlur = 18; }
    c.strokeStyle = '#4a4458'; c.lineWidth = 11; segment(c, w.a, w.b);
    c.strokeStyle = '#9fdcf5'; c.lineWidth = 6; segment(c, w.a, w.b);
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.5; segment(c, w.a, w.b);
    const mid = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
    c.fillStyle = '#4a4458'; dot(c, mid[0], mid[1], 4.5); c.fill();
    c.restore();
  }


  /** Un dibujo de mapa o techo en su caja, girado de a cuartos de vuelta. */
  function turned(c, art, x, y, w, h, rot) {
    if (!rot) return c.drawImage(art, x, y, w, h);
    const side = rot % 180 !== 0, iw = side ? h : w, ih = side ? w : h;
    c.save();
    c.translate(x + w / 2, y + h / 2);
    c.rotate((rot * Math.PI) / 180);
    c.drawImage(art, -iw / 2, -ih / 2, iw, ih);
    c.restore();
  }

  // ── Dibujos ──
  function drawing(c, d, z, glow) {
    const a = d.pts[0], b = d.pts[d.pts.length - 1];
    if (d.text) return pill(c, d.text, a[0], a[1], z, { size: 14, border: d.color });
    const poly = ['diamond', 'triangle', 'hex', 'star'].includes(d.shape);
    c.save();
    c.strokeStyle = d.color; c.lineWidth = d.width || 4; c.lineJoin = c.lineCap = 'round';
    c.shadowColor = glow ? '#fff' : 'rgba(0,0,0,.35)'; c.shadowBlur = glow ? 16 : 4;
    const shape = d.shape || 'free';
    c.beginPath();
    if (shape === 'rect') rounded(c, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 8);
    else if (shape === 'circle') c.arc(a[0], a[1], Math.hypot(b[0] - a[0], b[1] - a[1]), 0, Math.PI * 2);
    else if (shape === 'line' || shape === 'arrow') { c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
    else if (poly) { window.BoardExtras.shapePoints(d.shape, a, b).forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); }
    else { // trazo libre suavizado
      c.moveTo(a[0], a[1]);
      for (let i = 1; i < d.pts.length - 1; i++) c.quadraticCurveTo(d.pts[i][0], d.pts[i][1], (d.pts[i][0] + d.pts[i + 1][0]) / 2, (d.pts[i][1] + d.pts[i + 1][1]) / 2);
      c.lineTo(b[0], b[1]);
    }
    if (d.fill && (shape === 'rect' || shape === 'circle' || poly)) { c.fillStyle = d.color; c.globalAlpha = 0.22; c.fill(); c.globalAlpha = 1; }
    c.stroke();
    if (shape === 'arrow') {
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]), size = (d.width || 4) * 3.5;
      c.fillStyle = d.color;
      path(c, [[b[0] + Math.cos(angle) * size * 0.5, b[1] + Math.sin(angle) * size * 0.5], [b[0] - Math.cos(angle - 0.55) * size, b[1] - Math.sin(angle - 0.55) * size], [b[0] - Math.cos(angle + 0.55) * size, b[1] - Math.sin(angle + 0.55) * size]], true);
      c.fill();
    }
    c.restore();
  }

  // ── Fichas ──
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const AURAS = { fuego: 'rgba(255,106,43,.9)', sombra: 'rgba(110,50,170,.95)', luz: 'rgba(255,233,160,.9)' };
  const RINGS = { dorado: ['#8a5a12', '#f4c869', '#fff3cf'], arcano: ['#3b1d8f', '#8b5cf6', '#e2d6ff'], fuego: ['#8f1d0c', '#ff6a2b', '#ffd35c'], escarcha: ['#0f4c75', '#58b8e8', '#eafaff'], veneno: ['#14532d', '#4ade80', '#e5ffd0'], sangre: ['#3f0610', '#c81e3a', '#ff8a9b'], sombra: ['#050308', '#4b2a6b', '#9a7bb8'], arcoiris: ['#ff5d73', '#4ade80', '#58b8e8'], real: ['#b8860b', '#fff1b8', '#ffffff'] };
  /** Marco animado del dueño de la ficha. */
  function cosmeticRing(c, name, x, y, r) {
    const [a, b, d] = RINGS[name];
    let paint = b;
    if (c.createConicGradient) {
      paint = c.createConicGradient(still ? 0 : (Date.now() / 900) % (Math.PI * 2), x, y);
      [a, b, d, b, a].forEach((col, i) => paint.addColorStop(i / 4, col));
    }
    c.save();
    c.shadowColor = b; c.shadowBlur = 12; c.strokeStyle = paint; c.lineWidth = Math.max(3, r * 0.13);
    dot(c, x, y, r - 1); c.stroke();
    c.restore();
  }

  function weather(c, kind, w, h, dpr) {
    const t = still ? 0 : Date.now();
    const rand = (n) => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x); };
    c.save();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (kind === 'niebla') {
      for (let i = 0; i < 9; i++) {
        const x = ((rand(i) * w + (t / 60) * (0.3 + rand(i + 1))) % (w + 500)) - 250, y = rand(i + 2) * h;
        const g = c.createRadialGradient(x, y, 0, x, y, 250);
        g.addColorStop(0, 'rgba(200,200,220,.16)'); g.addColorStop(1, 'rgba(200,200,220,0)');
        c.fillStyle = g; c.fillRect(x - 250, y - 250, 500, 500);
      }
    } else {
      const rain = kind === 'lluvia', up = kind === 'brasas';
      const n = Math.min(260, Math.round((w * h) / (rain ? 4500 : 7000)));
      for (let i = 0; i < n; i++) {
        const speed = (rain ? 0.7 : up ? 0.05 : 0.04) * (0.6 + rand(i + 3));
        const fall = (rand(i + 1) * h + t * speed) % h;
        const y = up ? h - fall : fall;
        const x = (rand(i) * w + (rain ? fall * 0.18 : Math.sin(t / 900 + i) * 14) + w) % w;
        if (rain) { c.strokeStyle = 'rgba(160,190,255,.45)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3, y - 16); c.stroke(); continue; }
        c.fillStyle = up ? `rgba(255,${110 + Math.round(rand(i) * 110)},40,${0.4 + rand(i + 5) * 0.5})` : `rgba(255,255,255,${0.35 + rand(i + 5) * 0.5})`;
        dot(c, x, y, 1 + rand(i + 7) * 2.4); c.fill();
      }
    }
    c.restore();
  }

  function token(c, state, t, floor, z) {
    const g = state.scene.grid, r = tokenRadius(g, t);
    const active = state.selected === t.id || !!state.group?.has(t.id), over = state.hover === t.id;
    const face = img(t.img, state.redraw);
    // Al DM le llegan los dueños; al jugador, el dueño viene en «by» (para él, «by» no es quien creó la ficha)
    const ownerId = t.owners?.[0] || (state.dm ? null : t.by);
    if (t.layer === 'note') return sticky(c, t, z, active);
    const turn = ((t.rot || 0) * Math.PI) / 180;
    c.save();
    c.globalAlpha = t.hidden ? 0.5 : 1;
    if (t.prop) {
      const size = dims(g, t);
      c.translate(t.x, t.y);
      c.rotate(turn);
      c.scale(t.flip ? -1 : 1, 1);
      if (face) c.drawImage(face, -size.w / 2, -size.h / 2, size.w, size.h);
      else { c.fillStyle = 'rgba(120,110,150,.5)'; rounded(c, -size.w / 2, -size.h / 2, size.w, size.h, 8); c.fill(); }
      if (active || over) { c.strokeStyle = '#a48bff'; c.lineWidth = 2 / z; c.setLineDash([6 / z, 4 / z]); c.strokeRect(-size.w / 2, -size.h / 2, size.w, size.h); }
      c.restore();
      return;
    }
    if (t.fly > 0) { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(t.x + 9, t.y + r * 0.85, r * 0.75, r * 0.28, 0, 0, Math.PI * 2); c.fill(); }
    const aura = AURAS[state.styles?.[ownerId]?.aura];
    if (aura) {
      const reach = r * (1.75 + (still ? 0 : Math.sin(Date.now() / 320) * 0.18));
      const halo = c.createRadialGradient(t.x, t.y, r * 0.8, t.x, t.y, reach);
      halo.addColorStop(0, aura); halo.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = halo; dot(c, t.x, t.y, reach); c.fill();
      if (!still) state.moving = true;
    }
    // Lo del jugador que lo eligió se anima; las criaturas, si el DM tiene el Estudio
    const animate = !!face && !still && face.naturalWidth === face.naturalHeight * 12 && (ownerId ? !!state.styles?.[ownerId]?.animated : !!state.animate);
    if (animate) state.moving = true;
    const frameNo = animate ? Math.floor(Date.now() / 200) % 12 : 0;
    const paint = () => {
      c.save();
      c.translate(t.x, t.y); c.rotate(turn); c.scale(t.flip ? -1 : 1, 1); c.translate(-t.x, -t.y);
      cropped(c, face, t.x, t.y, r * 2, t.crop, frameNo);
      c.restore();
    };
    const cutout = !!face && isCutout(face);
    // Elegida o señalada: un óvalo de luz bajo los pies, sin tapar el dibujo
    if (active || over) {
      c.save();
      c.fillStyle = active ? 'rgba(164,139,255,.32)' : 'rgba(255,255,255,.14)';
      c.strokeStyle = active ? '#d9ccff' : 'rgba(255,255,255,.6)'; c.lineWidth = 2 / z;
      c.beginPath(); c.ellipse(t.x, t.y + r * (cutout ? 0.62 : 0), r * 1.08, r * (cutout ? 0.5 : 1.08), 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.restore();
    }
    c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 9; c.shadowOffsetY = 3;
    if (cutout) paint(); // la sombra sigue la silueta
    else if (face) {
      // Un retrato cuadrado se recorta redondo; no se le pone color de fondo
      c.fillStyle = 'rgba(0,0,0,.55)'; dot(c, t.x, t.y, r - 2); c.fill();
      c.shadowColor = 'transparent'; c.shadowOffsetY = 0;
      c.save(); dot(c, t.x, t.y, r - 2); c.clip(); paint(); c.restore();
      c.strokeStyle = active ? '#fff' : 'rgba(255,255,255,.6)'; c.lineWidth = active ? 2.2 : 1; dot(c, t.x, t.y, r - 2); c.stroke();
    } else {
      // Sin imagen: ficha de color con una silueta
      c.fillStyle = t.color; dot(c, t.x, t.y, r - 2); c.fill();
      c.shadowColor = 'transparent'; c.shadowOffsetY = 0;
      const silhouette = img('site:images/icons/lorc/cowled.svg', state.redraw);
      if (silhouette) c.drawImage(silhouette, t.x - r * 0.68, t.y - r * 0.68, r * 1.36, r * 1.36);
    }
    c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
    const frameRing = state.styles?.[ownerId]?.ring;
    if (frameRing && RINGS[frameRing]) { cosmeticRing(c, frameRing, t.x, t.y, r); if (!still) state.moving = true; }
    // Estados: un anillo de color por cada uno
    (t.status || []).forEach((x, i) => { c.strokeStyle = x.color; c.lineWidth = 3; dot(c, t.x, t.y, r + 2 + i * 5); c.stroke(); });
    const bar = t.hp !== undefined && t.hpMax > 0 ? lifeBar(c, t, r + (t.status?.length || 0) * 5) : 0;
    c.restore();
    const under = t.y + r + 9 + bar + (t.status?.length || 0) * 5;
    if (t.name && state.show.names) pill(c, t.name, t.x, under, z, nameStyle(t));
    if ((active || over) && t.status?.length) pill(c, t.status.map((x) => x.name).join(' · '), t.x, under + (nameStyle(t).size + 11) / z, z, { size: 10 });
    // Los números solo al pasar por encima o al elegirla
    if ((active || over) && state.show.hp) {
      const info = [t.hp !== undefined ? `♥ ${t.hp}/${t.hpMax}` : '', t.ac !== undefined ? `⛨ ${t.ac}` : ''].filter(Boolean).join('   ');
      if (info) pill(c, info, t.x, t.y - r - (active ? 46 : 24) / z, z, { border: 'rgba(192,171,255,.6)' });
    }
    const up = G.groundAt([t.x, t.y], floor.zones) + t.fly;
    if (up && state.show.height) pill(c, `${up > 0 ? '▲' : '▼'} ${Math.abs(up)}`, t.x + r * 0.9, t.y - r, z, { size: 10, bg: t.fly ? '#5a3fb0' : '#7a5a1e' });
  }

  /** Techos: el dibujo de la casa con agujeros donde se puede mirar. */
  function roofs(c, floor, dm, redraw, glow) {
    for (const r of floor.roofs || []) {
      if (r.gone) continue;
      const m = r.margin || 0, x = r.x - m, y = r.y - m, w = r.w + m * 2, h = r.h + m * 2;
      // Sin huecos no hace falta componer aparte: se dibuja directo
      const whole = !r.holes?.length && r.img && img(r.img, redraw);
      if (whole) {
        c.save(); c.globalAlpha = dm ? 0.45 : 1; turned(c, whole, x, y, w, h, r.rot); c.restore();
        if (dm && glow(r.id)) { c.strokeStyle = '#a48bff'; c.lineWidth = 4; c.strokeRect(r.x, r.y, r.w, r.h); }
        continue;
      }
      const k = Math.min(1.5, 1200 / Math.max(w, h));
      const off = layer('roof', Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
      off.globalCompositeOperation = 'source-over';
      off.clearRect(0, 0, off.canvas.width, off.canvas.height);
      off.setTransform(k, 0, 0, k, -x * k, -y * k);
      const art = r.img && img(r.img, redraw);
      if (art) turned(off, art, x, y, w, h, r.rot);
      else {
        off.fillStyle = '#6b3f3a'; off.fillRect(x, y, w, h);
        off.strokeStyle = 'rgba(0,0,0,.25)'; off.lineWidth = 3;
        for (let row = y + 18; row < y + h; row += 18) { off.beginPath(); off.moveTo(x, row); off.lineTo(x + w, row); off.stroke(); }
      }
      off.globalCompositeOperation = 'destination-out';
      for (const hole of r.holes || []) { path(off, hole, true); off.fillStyle = '#000'; off.fill(); }
      off.globalCompositeOperation = 'source-over';
      // El DM ve a través para saber qué hay debajo
      c.save(); c.globalAlpha = dm ? 0.45 : 1; c.drawImage(off.canvas, x, y, w, h); c.restore();
      if (dm && glow(r.id)) { c.strokeStyle = '#a48bff'; c.lineWidth = 4; c.strokeRect(r.x, r.y, r.w, r.h); }
    }
  }

  /** Portales, cofres y carteles con imagen propia: se ven como una ficha. */
  function medal(c, face, x, y, r, ring, glow) {
    c.save();
    c.shadowColor = glow ? '#fff' : 'rgba(0,0,0,.45)'; c.shadowBlur = glow ? 18 : 9;
    c.fillStyle = ring; dot(c, x, y, r); c.fill();
    c.shadowBlur = 0;
    dot(c, x, y, r - 3); c.clip();
    cropped(c, face, x, y, (r - 3) * 2);
    c.restore();
  }

  // ── Niebla y luces ──
  function drawFog(main, state, w, h, dpr) {
    const { floor, scene, camera, dm } = state;
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    const world = (c) => c.setTransform(dpr * camera.zoom, 0, 0, dpr * camera.zoom, dpr * (w / 2 - camera.x * camera.zoom), dpr * (h / 2 - camera.y * camera.zoom));
    const c = layer('fog', W, H);
    c.fillStyle = '#07050c';
    c.fillRect(0, 0, W, H);
    world(c);
    /** Recorta un área visible; con bordes degradados se apaga hacia el final del alcance. */
    const reveal = (ctx, poly, x, y, r, soft) => {
      ctx.save();
      path(ctx, poly, true);
      ctx.clip();
      let fill = '#000';
      if (soft) {
        fill = ctx.createRadialGradient(x, y, 0, x, y, r);
        fill.addColorStop(0, 'rgba(0,0,0,1)'); fill.addColorStop(0.55, 'rgba(0,0,0,1)'); fill.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.fillStyle = fill;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.restore();
    };
    // El DM calcula acá lo que ven los jugadores; al jugador ya se lo manda el servidor.
    const walls = floor.sight ? '' : floor.walls.map((q) => `${q.kind}${q.open ? 1 : 0}:${q.a}:${q.b}`).join(';');
    const sight = floor.sight || scene.tokens.filter((t) => t.floor === floor.id && t.owners?.length && t.vision > 0 && !t.hidden && !t.prop)
      .map((t) => { const r = (t.vision / scene.grid.feet) * scene.grid.size; return { x: t.x, y: t.y, r, soft: t.soft, poly: sightOf(t.x, t.y, r, floor.walls, walls) }; });
    c.globalCompositeOperation = 'destination-out';
    for (const e of sight) reveal(c, e.poly, e.x, e.y, e.r, e.soft ?? scene.soft);
    if (floor.lights.length) {
      const lit = layer('lit', W, H);
      world(lit);
      for (const l of floor.lights) reveal(lit, l.poly, l.x, l.y, l.r, l.soft);
      if (!dm && floor.los?.length) { // solo lo iluminado que además está a la vista
        const los = layer('los', W, H);
        world(los);
        for (const poly of floor.los) { path(los, poly, true); los.fill(); }
        lit.setTransform(1, 0, 0, 1, 0, 0);
        lit.globalCompositeOperation = 'destination-in';
        lit.drawImage(layers.los, 0, 0);
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(layers.lit, 0, 0);
      world(c);
    }
    for (const s of floor.fog.shapes) {
      c.globalCompositeOperation = s.show ? 'destination-out' : 'source-over';
      c.fillStyle = '#07050c';
      c.fillRect(s.x, s.y, s.w, s.h);
    }
    main.setTransform(1, 0, 0, 1, 0, 0);
    main.globalAlpha = dm ? 0.55 : 1;
    main.drawImage(layers.fog, 0, 0);
    main.globalAlpha = 1;
  }

  /** Tinte cálido de cada luz sobre el mapa. */
  function glows(c, floor) {
    for (const l of floor.lights) {
      c.save();
      path(c, l.poly, true);
      c.clip();
      const g = c.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
      g.addColorStop(0, `${l.color}66`); g.addColorStop(l.soft ? 0.5 : 0.98, `${l.color}33`); g.addColorStop(1, `${l.color}00`);
      c.fillStyle = g;
      c.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
      c.restore();
    }
  }

  function ruler(c, a, b, text, z) {
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(18,14,30,.75)'; c.lineWidth = 7 / z; segment(c, a, b);
    c.strokeStyle = '#ffd35c'; c.lineWidth = 3 / z; c.setLineDash([10 / z, 7 / z]); segment(c, a, b); c.setLineDash([]);
    for (const p of [a, b]) { c.fillStyle = '#ffd35c'; dot(c, p[0], p[1], 6 / z); c.fill(); c.strokeStyle = '#171024'; c.lineWidth = 2 / z; c.stroke(); }
    pill(c, text, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 26 / z, z, { size: 14, bg: '#ffd35c', fg: '#241a02' });
    c.restore();
  }

  function laser(c, l, z) {
    const now = Date.now();
    c.save();
    c.lineCap = 'round';
    for (let i = 1; i < l.pts.length; i++) {
      const life = Math.max(0, 1 - (now - l.pts[i].at) / 700);
      if (!life) continue;
      c.strokeStyle = l.color; c.globalAlpha = life; c.lineWidth = (2 + 7 * life) / z; c.shadowColor = l.color; c.shadowBlur = 12;
      segment(c, [l.pts[i - 1].x, l.pts[i - 1].y], [l.pts[i].x, l.pts[i].y]);
    }
    const head = l.pts[l.pts.length - 1];
    if (head && now - head.at < 700) {
      c.globalAlpha = 1; c.fillStyle = l.color; c.shadowColor = l.color; c.shadowBlur = 16;
      const tip = l.tip || 'punto';
      if (tip === 'punto') { dot(c, head.x, head.y, 6 / z); c.fill(); c.shadowBlur = 0; c.fillStyle = '#fff'; dot(c, head.x, head.y, 2.5 / z); c.fill(); }
      else {
        const k = 1 / z;
        const shapes = { flecha: [[0, 0], [0, 18], [5, 13], [9, 21], [13, 19], [9, 12], [15, 12]], mano: [[0, 0], [4, 0], [4, 9], [13, 11], [12, 21], [2, 21], [-5, 13], [-2, 11], [0, 13]], rombo: [[0, -10], [8, 0], [0, 10], [-8, 0]], estrella: window.BoardExtras.shapePoints('star', [0, 0], [11, 0]) };
        path(c, (shapes[tip] || shapes.rombo).map(([x, y]) => [head.x + x * k, head.y + y * k]), true);
        c.fill(); c.shadowBlur = 0; c.strokeStyle = '#fff'; c.lineWidth = 1.5 / z; c.stroke();
      }
      pill(c, l.by || 'DM', head.x, head.y + 12 / z, z, { size: 10 });
    }
    c.restore();
  }

  /**
   * state: { scene, floor, camera, dm, selected, hover, highlight, preview, measure, pings, lasers, drag, mode, redraw }
   */
  function draw(canvas, state) {
    // Calidad elegida en Ajustes; en teléfonos 3x dibujar de más solo gasta batería
    const dpr = Math.min(window.devicePixelRatio || 1, { alta: 2, media: 1.25, baja: 0.75 }[state.quality] || 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const c = canvas.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    const { scene, floor, camera, dm, redraw, highlight } = state;
    if (!floor) return;
    const world = () => c.setTransform(dpr * camera.zoom, 0, 0, dpr * camera.zoom, dpr * (w / 2 - camera.x * camera.zoom), dpr * (h / 2 - camera.y * camera.zoom));
    world();
    const z = camera.zoom;
    const view = { x0: camera.x - w / 2 / z, y0: camera.y - h / 2 / z, x1: camera.x + w / 2 / z, y1: camera.y + h / 2 / z };
    const g = scene.grid;
    const glow = (id) => highlight === id || state.selected === id || !!state.group?.has(id);

    // Fondo: mapa o cuadro blanco
    const m = floor.map;
    const picture = m && img(m.url, redraw);
    if (picture) turned(c, picture, m.x, m.y, m.w, m.h, m.rot);
    else {
      c.fillStyle = '#e9e7ee';
      c.fillRect(0, 0, m?.w || g.size * 24, m?.h || g.size * 16);
      if (m && images.get(m.url)?.failed) pill(c, 'No se pudo cargar la imagen del mapa', m.w / 2, 20, z, { bg: '#8a2430' });
    }

    // Cuadros de mapa sueltos: se suman al mapa principal del piso
    for (const s of floor.maps || []) {
      const art = s.url && img(s.url, redraw);
      if (art) turned(c, art, s.x, s.y, s.w, s.h, s.rot);
      else { c.fillStyle = '#e9e7ee'; c.fillRect(s.x, s.y, s.w, s.h); }
      if (dm && glow(s.id)) { c.strokeStyle = '#a48bff'; c.lineWidth = 4 / z; c.strokeRect(s.x, s.y, s.w, s.h); }
    }

    // El mapa elegido con doble clic
    const chosen = dm && state.mapSel && (state.mapSel === 'main' ? floor.map : (floor.maps || []).find((s) => s.id === state.mapSel));
    if (chosen) {
      c.save();
      c.strokeStyle = chosen.locked ? '#ffb454' : '#a48bff'; c.lineWidth = 5 / z; c.setLineDash([12 / z, 7 / z]);
      c.strokeRect(chosen.x, chosen.y, chosen.w, chosen.h);
      c.restore();
    }

    if (g.show) {
      c.strokeStyle = picture ? g.color : '#3b3550';
      c.globalAlpha = picture ? g.alpha : Math.max(g.alpha, 0.25);
      c.lineWidth = 1 / z;
      c.beginPath();
      for (let x = Math.floor((view.x0 - g.ox) / g.size) * g.size + g.ox; x <= view.x1; x += g.size) { c.moveTo(x, view.y0); c.lineTo(x, view.y1); }
      for (let y = Math.floor((view.y0 - g.oy) / g.size) * g.size + g.oy; y <= view.y1; y += g.size) { c.moveTo(view.x0, y); c.lineTo(view.x1, y); }
      if ((view.x1 - view.x0) / g.size < 200) c.stroke();
      c.globalAlpha = 1;
    }

    // Elevaciones
    for (const zone of state.show.height ? floor.zones : []) {
      const up = zone.feet >= 0;
      c.fillStyle = up ? 'rgba(245,200,90,.16)' : 'rgba(70,130,220,.18)';
      rounded(c, zone.x, zone.y, zone.w, zone.h, 10); c.fill();
      c.strokeStyle = up ? '#c8952b' : '#4682dc';
      c.lineWidth = (glow(zone.id) ? 4 : 1.5) / z;
      c.setLineDash([8 / z, 5 / z]); c.stroke(); c.setLineDash([]);
      // Las invisibles solo las ve el DM, y lo dice
      pill(c, `${zone.label ? `${zone.label} · ` : ''}${up ? '▲' : '▼'} ${Math.abs(zone.feet)} pies${zone.hidden ? ' · invisible' : ''}`, zone.x + zone.w / 2, zone.y + 5 / z, z, { size: 10, bg: up ? '#7a5a1e' : '#2b4f8a' });
    }

    // Capa Mapa: va debajo de todo lo demás
    const onFloor = scene.tokens.filter((t) => t.floor === floor.id);
    onFloor.sort((p, q) => layerOf(p) - layerOf(q));
    for (const t of onFloor) if (layerOf(t) === 0) token(c, state, t, floor, z);

    const lights = [...floor.lights, ...(floor.tokenLights || [])];
    glows(c, { lights });
    for (const d of floor.drawings) drawing(c, d, z, glow(d.id));
    for (const d of state.liveDrawings || []) if (d.floor === floor.id) drawing(c, d, z, false);

    // Paredes (solo el DM las ve como líneas), puertas y ventanas
    for (const wall of floor.walls) {
      if (wall.kind === 'door') door(c, wall, z, glow(wall.id));
      else if (wall.kind === 'window') windowPane(c, wall, glow(wall.id));
      // Los muebles ya se ven dibujados: sus bordes solo aparecen al editar paredes
      else if (wall.draw) continue; // la pared de un dibujo tangible: ya se ve el dibujo
      else if ((wall.prop || wall.kind === 'low') && state.mode !== 'wall' && !glow(wall.id)) continue;
      else {
        c.save();
        c.lineCap = 'round';
        c.strokeStyle = 'rgba(20,12,30,.55)'; c.lineWidth = (glow(wall.id) ? 10 : 6) / z; segment(c, wall.a, wall.b);
        c.strokeStyle = glow(wall.id) ? '#fff' : '#ff6f8b'; c.lineWidth = 2.5 / z; segment(c, wall.a, wall.b);
        if (state.mode === 'wall' || glow(wall.id)) for (const p of [wall.a, wall.b]) { c.fillStyle = '#fff'; dot(c, p[0], p[1], 3.5 / z); c.fill(); }
        c.restore();
      }
    }

    // Teleports, interacciones y marcas de luz
    for (const p of floor.pads) {
      if (p.stairs) {
        const k = g.size * 0.36, up = p.stairs === 'up';
        c.save(); c.shadowColor = glow(p.id) ? '#fff' : 'rgba(0,0,0,.4)'; c.shadowBlur = glow(p.id) ? 22 : 8;
        c.fillStyle = '#3b2f66'; rounded(c, p.x - k, p.y - k, k * 2, k * 2, 8); c.fill(); c.shadowBlur = 0;
        c.fillStyle = '#d9ccff';
        for (let i = 0; i < 4; i++) { const h = ((up ? i : 3 - i) + 1) * k * 0.36; c.fillRect(p.x - k * 0.8 + i * k * 0.42, p.y + k * 0.75 - h, k * 0.34, h); }
        c.restore();
        state.show.names && pill(c, p.name, p.x, p.y + g.size * 0.45, z, { size: 10 });
        continue;
      }
      const face = img(p.img, redraw);
      if (face) { medal(c, face, p.x, p.y, g.size * 0.42, '#a48bff', glow(p.id)); state.show.names && pill(c, p.name, p.x, p.y + g.size * 0.47, z, { size: 10 }); continue; }
      c.save();
      c.shadowColor = '#a48bff'; c.shadowBlur = glow(p.id) ? 30 : 14;
      c.strokeStyle = '#a48bff'; c.lineWidth = 2.5;
      c.fillStyle = 'rgba(164,139,255,.18)';
      dot(c, p.x, p.y, g.size * 0.4); c.fill(); c.stroke();
      c.lineWidth = 1.5; c.setLineDash([6, 6]); dot(c, p.x, p.y, g.size * 0.27); c.stroke();
      c.restore();
      state.show.names && pill(c, p.name, p.x, p.y + g.size * 0.45, z, { size: 10 });
    }
    const glyph = { loot: 'lorc/locked-chest', text: 'lorc/scroll-unfurled', lever: null, poi: 'delapouite/position-marker' };
    for (const th of floor.things) {
      if (th.kind === 'deco' && !th.img) {
        const art = window.BoardExtras.DECOS[th.deco] || window.BoardExtras.DECOS.silla;
        const k = (g.size * 0.8) / 24;
        c.save(); c.globalAlpha = th.hidden ? 0.45 : 1;
        c.translate(th.x, th.y); c.rotate(((th.rot || 0) * Math.PI) / 180); c.scale(k, k); c.translate(-12, -12);
        c.lineCap = c.lineJoin = 'round';
        const shape = new Path2D(art[1]);
        c.strokeStyle = glow(th.id) ? '#fff' : '#1b1330'; c.lineWidth = 4.4; c.stroke(shape);
        c.strokeStyle = th.color || '#d6a96a'; c.lineWidth = 2; c.stroke(shape);
        c.restore();
        continue;
      }
      const s = g.size * 0.27;
      const face = img(th.img, redraw);
      if (face) {
        c.globalAlpha = th.hidden ? 0.45 : 1;
        medal(c, face, th.x, th.y, g.size * 0.42, th.kind === 'poi' ? th.color || '#38bdf8' : th.kind === 'loot' ? '#c8952b' : th.kind === 'lever' ? '#4f8a63' : '#8d86a8', glow(th.id));
        c.globalAlpha = 1;
        if (th.name && state.show.names) pill(c, th.name, th.x, th.y + g.size * 0.47, z, { size: 10 });
        continue;
      }
      c.save();
      c.globalAlpha = th.hidden ? 0.45 : 1;
      c.shadowColor = glow(th.id) ? '#fff' : 'rgba(0,0,0,.4)'; c.shadowBlur = 8;
      c.fillStyle = th.kind === 'poi' ? th.color || '#38bdf8' : th.kind === 'loot' ? '#c8952b' : th.kind === 'lever' ? '#4f8a63' : '#5b5478';
      if (th.kind === 'poi') { dot(c, th.x, th.y, s); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); } else { rounded(c, th.x - s, th.y - s, s * 2, s * 2, 9); c.fill(); }
      c.shadowBlur = 0;
      const mark = glyph[th.kind] && img(`site:images/icons/${glyph[th.kind]}.svg`, redraw);
      if (mark) c.drawImage(mark, th.x - s * 0.75, th.y - s * 0.75, s * 1.5, s * 1.5);
      else if (th.kind === 'lever') {
        c.strokeStyle = '#fff'; c.lineWidth = s * 0.22; c.lineCap = 'round';
        c.beginPath(); c.moveTo(th.x - s * 0.55, th.y + s * 0.55); c.lineTo(th.x + s * 0.55, th.y + s * 0.55); c.moveTo(th.x, th.y + s * 0.55); c.lineTo(th.x + s * 0.4, th.y - s * 0.4); c.stroke();
        c.fillStyle = '#fff'; dot(c, th.x + s * 0.42, th.y - s * 0.43, s * 0.2); c.fill();
      }
      c.restore();
      if (th.name && state.show.names) pill(c, th.name, th.x, th.y + s + 4, z, { size: 10 });
    }
    if (dm) for (const l of floor.lights) {
      c.fillStyle = l.color; dot(c, l.x, l.y, (glow(l.id) ? 13 : 9) / z); c.fill();
      c.strokeStyle = '#171024'; c.lineWidth = 2 / z; c.stroke();
      if (state.mode === 'light' || glow(l.id)) { c.strokeStyle = l.color; c.setLineDash([6 / z, 6 / z]); dot(c, l.x, l.y, l.r); c.stroke(); c.setLineDash([]); }
    }

    // Fichas: auras, y después por capas (las notas, arriba de todo)
    // Lo que queda fuera de la pantalla no se dibuja
    const pad_ = g.size * 8;
    const tokens = onFloor.filter((t) => layerOf(t) > 0 && t.x > view.x0 - pad_ && t.x < view.x1 + pad_ && t.y > view.y0 - pad_ && t.y < view.y1 + pad_);
    for (const t of tokens) {
      for (const a of t.auras || []) {
        dot(c, t.x, t.y, tokenRadius(g, t) + (a.feet / g.feet) * g.size);
        const grad = c.createRadialGradient(t.x, t.y, 0, t.x, t.y, tokenRadius(g, t) + (a.feet / g.feet) * g.size);
        grad.addColorStop(0.4, `${a.color}08`); grad.addColorStop(1, `${a.color}40`);
        c.fillStyle = grad; c.fill();
        c.strokeStyle = a.color; c.lineWidth = 1.5 / z; c.stroke();
      }
    }
    for (const t of tokens) token(c, state, t, floor, z);
    roofs(c, floor, dm, redraw, glow);
    // Las aberturas de la fachada van encima del techo, para ubicarse
    if (state.roofDoors) {
      const tol = scene.grid.size * 0.3;
      for (const r of floor.roofs || []) {
        if (r.gone) continue;
        for (const w of floor.walls) {
          if (w.kind !== 'door' && w.kind !== 'window') continue;
          const x = (w.a[0] + w.b[0]) / 2, y = (w.a[1] + w.b[1]) / 2;
          const inBox = x >= r.x - tol && x <= r.x + r.w + tol && y >= r.y - tol && y <= r.y + r.h + tol;
          if (!inBox || Math.min(Math.abs(x - r.x), Math.abs(x - r.x - r.w), Math.abs(y - r.y), Math.abs(y - r.y - r.h)) > tol) continue;
          (w.kind === 'door' ? door : windowPane)(c, w, glow(w.id));
        }
      }
    }

    if (floor.fog.on) { drawFog(c, { ...state, floor: { ...floor, lights } }, w, h, dpr); world(); }

    // Encima de la niebla: recorrido, vistas previas, regla, señales y punteros
    if (state.drag?.path?.length > 1) {
      const t = scene.tokens.find((x) => x.id === state.drag.id);
      const from = state.drag.path[0], to = [state.drag.x, state.drag.y];
      c.strokeStyle = 'rgba(164,139,255,.8)'; c.lineWidth = 3 / z; c.setLineDash([8 / z, 6 / z]);
      path(c, [...state.drag.path, to]); c.stroke(); c.setLineDash([]);
      pill(c, `${G.feetBetween(from, to, G.groundAt(from, floor.zones), G.groundAt(to, floor.zones), g.size, g.feet)} pies`, to[0], to[1] - tokenRadius(g, t) - 46 / z, z, { size: 13, bg: '#a48bff', fg: '#170f33' });
    }
    const p = state.preview;
    if (p) {
      c.strokeStyle = '#a48bff'; c.lineWidth = 3 / z;
      if (p.rect) { c.fillStyle = 'rgba(164,139,255,.22)'; c.fillRect(p.rect.x, p.rect.y, p.rect.w, p.rect.h); c.strokeRect(p.rect.x, p.rect.y, p.rect.w, p.rect.h); }
      if (p.line) { path(c, p.line); c.stroke(); for (const q of p.line) { c.fillStyle = '#fff'; dot(c, q[0], q[1], 4 / z); c.fill(); c.stroke(); } }
      if (p.dot) { dot(c, p.dot[0], p.dot[1], 7 / z); c.stroke(); }
      if (p.drawing) drawing(c, p.drawing, z);
    }
    if (state.measure) {
      const { a, b } = state.measure;
      const za = G.groundAt(a, floor.zones) + (state.measure.fa || 0), zb = G.groundAt(b, floor.zones) + (state.measure.fb || 0);
      ruler(c, a, b, `${G.feetBetween(a, b, za, zb, g.size, g.feet)} pies${za !== zb ? ` · desnivel ${Math.abs(zb - za)}` : ''}`, z);
    }
    for (const s of state.spells || []) if (s.floor === floor.id) window.CriptaFX.paintSpell(c, s, Date.now() - s.at, scene.grid.size);
    for (const ping of state.pings) {
      if (ping.floor !== floor.id) continue;
      const age = (Date.now() - ping.at) / 1500;
      c.strokeStyle = '#ffd35c'; c.globalAlpha = Math.max(0, 1 - age);
      for (const k of [0, 0.3]) { c.lineWidth = 4 / z; dot(c, ping.x, ping.y, (8 + Math.max(0, age - k) * 60) / z); c.stroke(); }
      pill(c, ping.by, ping.x, ping.y + 16 / z, z);
      c.globalAlpha = 1;
    }
    for (const l of state.lasers) if (l.floor === floor.id) laser(c, l, z);
    if (scene.weather && !state.calm) { weather(c, scene.weather, w, h, dpr); if (!still) state.moving = true; }
    return !state.calm && !!state.moving;
  }

  window.BoardRender = { draw, tokenRadius, dims, layerOf, img };
})();
