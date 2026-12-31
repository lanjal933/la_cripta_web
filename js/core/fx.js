// Efectos del Estudio: sonidos (sintetizados, sin archivos), reacciones, presentaciones y hechizos.
// Lo usan la mesa, el tablero y la vista previa. Los permisos los decide el servidor (POST /campaigns/:ref/fx).
(function () {
  const S = () => window.CriptaStudio;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // ─────────────── Sonido ───────────────
  let audio = null, noise = null;
  const muted = () => localStorage.getItem('criptaSilencio') === '1';
  /** El navegador no deja sonar nada hasta que la persona toca la página. */
  function ctx() {
    if (muted() || !window.AudioContext || !navigator.userActivation?.hasBeenActive) return null;
    if (!audio) {
      audio = new AudioContext();
      noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  function env(node, at, peak, dur, out) {
    const g = audio.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    node.connect(g).connect(out || audio.destination);
    node.start(at); node.stop(at + dur + 0.05);
  }
  function tone(freq, at, peak, dur, type = 'sine', out, to) {
    const o = audio.createOscillator();
    o.type = type; o.frequency.setValueAtTime(freq, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
    env(o, at, peak, dur, out);
  }
  function hiss(freq, at, peak, dur, type = 'bandpass', out) {
    const src = audio.createBufferSource(), f = audio.createBiquadFilter();
    src.buffer = noise; f.type = type; f.frequency.value = freq;
    src.connect(f);
    const g = audio.createGain();
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    f.connect(g).connect(out || audio.destination);
    src.start(at, Math.random()); src.stop(at + dur + 0.05);
  }

  // Timbre de cada material: [frecuencia, onda, cuánto dura, cuánto ruido]
  const TIMBRE = { metal: [1900, 'triangle', 0.35, 0.05], obsidiana: [620, 'sine', 0.18, 0.1], marmol: [900, 'sine', 0.12, 0.14], galaxia: [1320, 'sine', 0.6, 0.02], lava: [240, 'sawtooth', 0.2, 0.2], hielo: [2600, 'sine', 0.25, 0.08], jade: [1100, 'sine', 0.3, 0.06], sangre: [200, 'triangle', 0.18, 0.12], dragon: [150, 'sawtooth', 0.35, 0.18], vacio: [90, 'sine', 0.7, 0.05], prisma: [1600, 'sine', 0.5, 0.03], madera: [420, 'triangle', 0.09, 0.2], ambar: [760, 'sine', 0.2, 0.08], tormenta: [310, 'sawtooth', 0.28, 0.16],
    // Sonidos elegidos aparte del material
    's-madera': [430, 'triangle', 0.09, 0.22], 's-tambor': [82, 'sine', 0.42, 0.1], 's-campana': [1568, 'sine', 0.95, 0.015] };
  /** Golpe de un dado contra la mesa, `delay` en segundos y `vol` de 0 a 1. */
  function clink(skin, delay = 0, vol = 1) {
    if (!ctx()) return;
    const [f, type, dur, grit] = TIMBRE[skin] || [520, 'triangle', 0.12, 0.16];
    const at = audio.currentTime + delay;
    tone(f * (0.92 + Math.random() * 0.16), at, 0.12 * vol, dur, type);
    tone(f * 1.51, at + 0.012, 0.05 * vol, dur * 0.6, type);
    hiss(f * 1.8, at, grit * vol, 0.07);
  }

  // Sonido de fondo de la sala: un colchón de ruido filtrado y detalles sueltos
  const AMBIENT = {
    taberna: { bed: [380, 0.05], every: 1400, detail: (at, out) => (Math.random() < 0.5 ? tone(1700 + Math.random() * 900, at, 0.03, 0.25, 'triangle', out) : hiss(300 + Math.random() * 300, at, 0.09, 0.5, 'bandpass', out)) },
    bosque: { bed: [900, 0.02], every: 2200, detail: (at, out) => { for (let i = 0; i < 3; i++) tone(2200 + Math.random() * 900, at + i * 0.13, 0.025, 0.1, 'sine', out, 3200); } },
    mazmorra: { bed: [120, 0.12], every: 2800, detail: (at, out) => { tone(1500, at, 0.05, 0.14, 'sine', out, 500); tone(70, at, 0.04, 1.8, 'sine', out); } }
  };
  let ambient = null;
  function ambience(kind) {
    const want = AMBIENT[kind] && !muted() ? kind : '';
    if ((ambient?.kind || '') === want) return;
    if (ambient) { clearInterval(ambient.timer); ambient.out.disconnect(); ambient.src.stop(); ambient = null; }
    if (!want || !ctx()) return;
    const a = AMBIENT[want], out = audio.createGain(), src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    src.buffer = noise; src.loop = true; f.type = 'lowpass'; f.frequency.value = a.bed[0]; g.gain.value = a.bed[1];
    src.connect(f).connect(g).connect(out).connect(audio.destination); src.start();
    ambient = { kind: want, out, src, timer: setInterval(() => { if (!document.hidden && Math.random() < 0.7) a.detail(audio.currentTime + 0.02, out); }, a.every) };
  }

  // ─────────────── En pantalla ───────────────
  const REACTIONS = { festejo: ['¡Bien ahí!', 'slime'], risa: ['Ja, ja, ja', 'goblin'], susto: ['¡Ay, no!', 'fantasma'], alerta: ['¡Cuidado!', 'mimico'], epico: ['¡Épico!', 'dragon-rojo'] };
  const SPELLS = { fuego: 'Bola de fuego', rayo: 'Rayo', hielo: 'Estallido de hielo' };
  const face = (id, cls = '') => `<img class="art art--anim ${cls}" src="${S().artUrl(id)}" alt="">`;

  function layer() {
    let el = document.getElementById('fxLayer');
    if (!el) { el = document.createElement('div'); el.id = 'fxLayer'; el.setAttribute('aria-live', 'polite'); document.body.append(el); }
    // Un <dialog> abierto tapa todo: el aviso se mete adentro
    const host = document.querySelector('dialog[open]') || document.body;
    if (el.parentNode !== host) host.append(el);
    return el;
  }
  function show(html, cls, ms) {
    const el = document.createElement('div');
    el.className = cls; el.innerHTML = html;
    el.addEventListener('click', () => el.remove());
    layer().append(el);
    setTimeout(() => el.remove(), ms);
    return el;
  }
  function react(id, by) {
    const r = REACTIONS[id];
    if (!r) return;
    const el = show(`${face(r[1])}<strong>${r[0]}</strong><small>${esc(by)}</small>`, 'fx-react', 2800);
    el.style.setProperty('--x', `${10 + Math.random() * 65}vw`);
    clink('prisma');
  }
  /** Presentación a pantalla completa: un jefe o un personaje que entra en combate. */
  function present({ name, img, title, scene, kind }) {
    const url = String(img || '').startsWith('site:') ? `../${img.slice(5)}` : img;
    const art = /images\/biblio\//.test(url || '') ? 'art art--anim' : '';
    show(`<div class="fx-intro__card">${url ? `<img class="${art}" src="${esc(url)}" alt="">` : ''}<h2>${esc(name)}</h2><p>${esc(title || (kind === 'boss' ? 'Se presenta el enemigo' : 'Entra en combate'))}</p></div>`,
      `fx-intro fx-intro--${kind === 'boss' ? 'boss' : 'hero'}${scene ? ` skin-bg skin-bg--${esc(scene)}` : ''}`, 3200);
    if (ctx()) { const at = audio.currentTime; tone(kind === 'boss' ? 55 : 196, at, 0.25, 1.6, 'sawtooth'); tone(kind === 'boss' ? 82 : 294, at + 0.15, 0.14, 1.4, 'triangle'); hiss(200, at, 0.3, 0.9, 'lowpass'); }
    if (kind === 'boss' && !reduce.matches) document.body.animate([{ translate: '0 0' }, { translate: '-9px 4px' }, { translate: '8px -5px' }, { translate: '-5px -3px' }, { translate: '0 0' }], { duration: 520, iterations: 2 });
  }
  /** Entrada de varios, de a uno. */
  const intro = (list) => list.forEach((who, i) => setTimeout(() => present(who), i * 3000));

  /** Dibuja un hechizo sobre el tablero (coordenadas del mapa). `age` en ms; `u` = una casilla. */
  const SPELL_MS = 1500;
  function paintSpell(c, s, age, u) {
    const k = Math.min(1, age / SPELL_MS), fade = 1 - k;
    const rnd = (n) => { const x = Math.sin(n * 91.7 + s.x) * 43758.5453; return x - Math.floor(x); };
    c.save();
    c.translate(s.x, s.y);
    c.globalAlpha = Math.max(0, Math.min(1, fade * 1.6));
    if (s.kind === 'fuego') {
      const r = u * (0.3 + 2 * Math.sqrt(k));
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, '#fff6c8'); g.addColorStop(0.45, '#ff9a2b'); g.addColorStop(1, 'rgba(200,30,10,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
      for (let i = 0; i < 30; i++) { const a = rnd(i) * 7, d = r * (0.4 + rnd(i + 40)); c.fillStyle = i % 2 ? '#ffd35c' : '#ff5a1f'; c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d - k * u, u * 0.12 * fade, 0, 7); c.fill(); }
    } else if (s.kind === 'rayo') {
      c.strokeStyle = '#fff3a8'; c.shadowColor = '#7db8ff'; c.shadowBlur = 24; c.lineCap = 'round';
      for (let b = 0; b < 3; b++) {
        c.lineWidth = u * (0.14 - b * 0.035);
        let x = (b - 1) * u * 0.7, y = -u * 6;
        c.beginPath(); c.moveTo(x, y);
        for (let i = 1; i <= 9; i++) { x = (b - 1) * u * 0.7 * (1 - i / 9) + (rnd(i + b * 20 + Math.floor(age / 90)) - 0.5) * u * (i < 9 ? 0.9 : 0); y = -u * 6 * (1 - i / 9); c.lineTo(x, y); }
        c.stroke();
      }
      c.strokeStyle = '#bfe0ff'; c.lineWidth = u * 0.08; c.beginPath(); c.ellipse(0, 0, u * (0.2 + k * 1.6), u * (0.1 + k * 0.9), 0, 0, 7); c.stroke();
    } else {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + rnd(i) * 0.3, d = u * (0.2 + Math.min(1, k * 2.5) * (0.8 + rnd(i + 7)));
        c.save(); c.rotate(a); c.translate(d, 0); c.fillStyle = i % 2 ? '#eafaff' : '#8fd6ff';
        c.beginPath(); c.moveTo(u * 0.55, 0); c.lineTo(0, u * 0.14); c.lineTo(-u * 0.25, 0); c.lineTo(0, -u * 0.14); c.closePath(); c.fill(); c.restore();
      }
      c.fillStyle = 'rgba(160,220,255,.28)'; c.beginPath(); c.arc(0, 0, u * 1.6 * Math.min(1, k * 3), 0, 7); c.fill();
    }
    c.restore();
  }
  function spellSound(kind) {
    if (!ctx()) return;
    const at = audio.currentTime;
    if (kind === 'fuego') hiss(500, at, 0.35, 1.1, 'lowpass');
    else if (kind === 'rayo') { hiss(3000, at, 0.3, 0.25, 'highpass'); tone(60, at, 0.3, 0.9, 'sawtooth'); }
    else for (let i = 0; i < 5; i++) tone(1800 + i * 380, at + i * 0.05, 0.06, 0.4, 'sine');
  }

  /** Lo que llega por el socket a toda la mesa (los hechizos los dibuja el tablero). */
  function receive(fx) {
    if (fx.type === 'react') react(fx.id, fx.by);
    else if (fx.type === 'boss') present({ ...fx, kind: 'boss' });
    else if (fx.type === 'spell') spellSound(fx.kind);
  }

  /** El botón «Efectos» de la mesa y del tablero. */
  async function dock({ ref, onSpell, onBoss, onSound }) {
    if (document.getElementById('fxDock')) return;
    const me = await S().load();
    const el = document.createElement('div');
    el.id = 'fxDock';
    const plus = me.tier >= 1;
    const button = (attr, label) => `<button type="button" ${attr}>${label}</button>`;
    el.innerHTML = `<div class="fx-dock__panel" hidden>
        <p>Reacciones${plus ? '' : ' · <a href="estudio.html" target="_blank" rel="noopener">con un plan</a>'}</p>
        <div>${Object.entries(REACTIONS).map(([id, r]) => button(`data-react="${id}" ${plus ? '' : 'disabled'}`, `<img class="art" src="${S().artUrl(r[1])}" alt="">${r[0]}`)).join('')}</div>
        ${onSpell && plus ? `<p>Hechizos: elegí uno y tocá el mapa</p><div>${Object.entries(SPELLS).map(([id, n]) => button(`data-spell="${id}"`, n)).join('')}</div>` : ''}
        ${onBoss && me.tier >= 2 ? `<p>Esmeralda</p><div>${button('data-boss', 'Presentar jefe')}</div>` : ''}
        <label><input type="checkbox" data-mute ${muted() ? '' : 'checked'}> Sonido</label>
        <p class="fx-dock__msg" role="status"></p>
      </div>
      <button type="button" class="fx-dock__open" aria-expanded="false">Efectos</button>`;
    // En la mesa no hay barra abajo: el botón va en la esquina y la página deja lugar para que no tape nada
    if (!onSpell) { el.style.bottom = '12px'; document.body.style.paddingBottom = '4.5rem'; }
    document.body.append(el);
    const panel = el.querySelector('.fx-dock__panel'), open = el.querySelector('.fx-dock__open');
    const close = () => { panel.hidden = true; open.setAttribute('aria-expanded', 'false'); };
    el.addEventListener('click', async (e) => {
      if (e.target.closest('.fx-dock__open')) { panel.hidden = !panel.hidden; open.setAttribute('aria-expanded', !panel.hidden); return; }
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.spell) { close(); onSpell(b.dataset.spell); }
      else if (b.dataset.boss !== undefined) { close(); onBoss(); }
      else if (b.dataset.react) {
        close();
        try { await send(ref, { type: 'react', id: b.dataset.react }); } catch (err) { panel.hidden = false; el.querySelector('.fx-dock__msg').textContent = err.message; }
      }
    });
    el.querySelector('[data-mute]').addEventListener('change', (e) => { localStorage.setItem('criptaSilencio', e.target.checked ? '0' : '1'); onSound?.(); if (!e.target.checked) ambience(''); });
  }
  const send = (ref, fx) => apiClient.post(`/campaigns/${encodeURIComponent(ref)}/fx`, fx);

  window.CriptaFX = { REACTIONS, SPELLS, SPELL_MS, clink, ambience, react, present, intro, paintSpell, receive, dock, send, muted };
})();
