// Apariencia de una campaña (la elige su DM): acento, fondo, recuadros, texto y tipografía.
// La usan la página de la campaña, la mesa y el tablero. Lo que alcanza cada plan lo decide el servidor.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const PLAN = ['Free', 'Plateado', 'Esmeralda'];
  // Acentos de la casa: [nombre, color, nivel]
  const ACCENTS = { violeta: ['Violeta', '#9370ff', 0], carmesi: ['Carmesí', '#e8536e', 1], esmeralda: ['Esmeralda', '#3fc78c', 1], oceano: ['Océano', '#48a6e8', 1], oro: ['Oro', '#e8be5c', 2], abismo: ['Abismo', '#b06eff', 2] };
  const SCENES = { '': ['Sin imagen', 0], taberna: ['Taberna', 1], bosque: ['Bosque', 1], mazmorra: ['Mazmorra', 1], cripta: ['Cripta', 1], puerto: ['Puerto', 1], nieve: ['Paso nevado', 1], pantano: ['Pantano', 1], guarida: ['Guarida', 2], volcan: ['Volcán', 2], trono: ['Trono', 2], biblioteca: ['Biblioteca', 2], ciudad: ['Ciudad', 2] };
  // clave → [nombre, familia CSS, Google Fonts]
  const FONTS = {
    '': ['La del sitio', '', ''], serif: ['Clásica', 'Georgia, serif', ''],
    garamond: ['Libro antiguo', "'EB Garamond', serif", 'EB+Garamond:wght@400;700'],
    cinzel: ['Épica', "'Cinzel', serif", 'Cinzel:wght@400;700'],
    medieval: ['Medieval', "'MedievalSharp', cursive", 'MedievalSharp'],
    mono: ['Máquina de escribir', 'ui-monospace, Consolas, monospace', '']
  };
  const COLORS = [['page', 'Fondo', '#14111f', 1], ['panel', 'Recuadros y ventanas', '#221d33', 2], ['text', 'Texto', '#f2f3f7', 2], ['accentHex', 'Acento a medida', '#9370ff', 2]];
  const HEX = /^#[0-9a-f]{6}$/i;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const light = (hex) => { const [r, g, b] = rgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55; };
  const imageUrl = (v) => (!v ? '' : /^https:\/\/[^\s"'<>\\]+$/i.test(v) ? v : SCENES[v] ? new URL(`../images/escenas/${v}.webp`, location.href).href : '');

  function font(key) {
    const f = FONTS[key];
    if (!f || !f[1]) return '';
    if (f[2] && !document.querySelector(`link[data-camp-font="${key}"]`)) {
      const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${f[2]}&display=swap` });
      link.dataset.campFont = key;
      document.head.append(link);
    }
    return f[1];
  }

  function apply(look = {}) {
    const body = document.body;
    const set = (cls, on, vars) => {
      body.classList.toggle(cls, !!on);
      for (const [k, v] of Object.entries(vars)) if (on && v) body.style.setProperty(k, v); else body.style.removeProperty(k);
    };
    const hex = (k) => (HEX.test(look[k] || '') ? look[k] : '');
    const accent = hex('accentHex') || (look.accent !== 'violeta' && ACCENTS[look.accent]?.[1]) || '';
    const img = imageUrl(look.pageImage);
    const page = hex('page') || (img ? '#0e0f14' : '');
    // Con fondo propio, el texto y los recuadros se eligen solos para que siempre se lea
    const text = hex('text') || (page ? (!img && light(page) ? '#17161d' : '#f2f3f7') : '');
    const panel = hex('panel') || (page ? `color-mix(in srgb, ${page} 90%, ${text})` : '');
    set('cl-accent', accent, { '--cl-accent': accent, '--cl-on-accent': accent && (light(accent) ? '#14101f' : '#ffffff'), '--acc': accent && rgb(accent).join(' ') });
    set('cl-bg', page, { '--cl-page': page, '--cl-img': img ? `url("${img}")` : 'none', '--cl-scrim': img ? `color-mix(in srgb, ${page} 72%, transparent)` : 'transparent' });
    set('cl-text', text, { '--cl-text': text });
    set('cl-panel', panel, { '--cl-panel': panel });
    set('cl-font', font(look.font), { '--cl-font': font(look.font) });
  }

  function locked(tier) {
    const d = document.createElement('dialog');
    d.className = 'cl-modal';
    d.innerHTML = `<h3>🔒 Es parte de ${PLAN[tier]}</h3><p>Con ${PLAN[tier]} del Estudio de la Cripta podés usar esta opción en tus campañas. Tus jugadores la ven sin pagar nada.</p>
      <div class="cl-actions"><a class="camp-btn" href="estudio.html" target="_blank" rel="noopener">Ver planes</a><button type="button" class="camp-btn camp-btn--ghost">Cerrar</button></div>`;
    d.querySelector('button').addEventListener('click', () => d.close());
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.showModal();
  }

  /** Formulario de apariencia. `save(look)` guarda y devuelve el estilo que quedó. */
  async function editor(host, { look = {}, save, toast }) {
    let saved = look, mine = 0;
    try { mine = (await window.CriptaStudio.load()).tier; } catch { /* sin datos del plan: queda como Free */ }
    if (!host.isConnected) return;
    const lock = (tier, keep) => (tier > mine && !keep ? ` cl-opt--locked" data-lock="${tier}` : '');
    const tag = (tier) => (tier > mine ? `<small>🔒 ${PLAN[tier]}</small>` : '');
    const draw = () => {
      const l = saved;
      host.innerHTML = `<form class="cl-form">
        <p class="camp-hint">Cambia cómo ven esta campaña vos y tus jugadores: la página, la mesa y el tablero. Se prueba al instante y se aplica a todos al guardar.</p>
        <fieldset><legend>Acento</legend><div class="cl-grid">${Object.entries(ACCENTS).map(([id, [name, color, tier]]) => `<label class="cl-opt${lock(tier, l.accent === id)}"><input type="radio" name="accent" value="${id}" ${(l.accent || 'violeta') === id ? 'checked' : ''}><span><i style="background:${color}"></i>${name}${tag(tier)}</span></label>`).join('')}</div></fieldset>
        <fieldset><legend>Colores</legend><div class="cl-grid">${COLORS.map(([k, name, def, tier]) => `<label class="cl-color${lock(tier, l[k])}"><input type="checkbox" name="use-${k}" ${l[k] ? 'checked' : ''}><span>${name}${tag(tier)}</span><input type="color" name="${k}" value="${esc(l[k] || def)}" aria-label="${name}"></label>`).join('')}</div></fieldset>
        <fieldset><legend>Imagen de fondo</legend><div class="cl-grid cl-grid--scenes">${Object.entries(SCENES).map(([id, [name, tier]]) => `<label class="cl-opt cl-scene${lock(tier, l.pageImage === id)}"><input type="radio" name="pageImage" value="${id}" ${(l.pageImage || '') === id ? 'checked' : ''}><span ${id ? `style="background-image:url('${imageUrl(id)}')"` : ''}><b>${name}</b>${tag(tier)}</span></label>`).join('')}</div>
          <label class="cl-field${lock(2, /^https:/i.test(l.pageImage || ''))}">O una imagen tuya (enlace https) ${tag(2)}<input name="url" type="url" maxlength="500" placeholder="https://…" value="${esc(/^https:/i.test(l.pageImage || '') ? l.pageImage : '')}"></label></fieldset>
        <fieldset><legend>Tipografía</legend><div class="cl-grid">${Object.entries(FONTS).map(([id, [name]]) => `<label class="cl-opt${lock(id ? 1 : 0, (l.font || '') === id)}"><input type="radio" name="font" value="${id}" ${(l.font || '') === id ? 'checked' : ''}><span style="font-family:${font(id).replace(/"/g, "'") || 'inherit'}">${name}${tag(id ? 1 : 0)}</span></label>`).join('')}</div></fieldset>
        <div class="cl-actions"><button class="camp-btn">Guardar apariencia</button><button type="button" class="camp-btn camp-btn--ghost" data-reset>Volver al original</button></div>
      </form>`;
      const f = host.querySelector('form');
      const read = () => ({
        accent: f.elements.accent.value,
        ...Object.fromEntries(COLORS.map(([k]) => [k, f.elements[`use-${k}`].checked ? f.elements[k].value : ''])),
        pageImage: f.elements.url.value.trim() || f.elements.pageImage.value,
        font: f.elements.font.value
      });
      f.addEventListener('click', (e) => {
        const box = e.target.closest('[data-lock]');
        if (!box) return;
        e.preventDefault();
        locked(Number(box.dataset.lock));
      });
      f.addEventListener('input', (e) => {
        const { name } = e.target;
        if (f.elements[`use-${name}`]) f.elements[`use-${name}`].checked = true;
        if (name === 'pageImage') f.elements.url.value = '';
        apply({ ...saved, ...read() });
      });
      const send = async (next, button, message) => {
        button.disabled = true;
        try { saved = await save(next); apply(saved); draw(); toast(message); }
        catch (e) { button.disabled = false; toast(e?.body?.error || e.message, 'error'); }
      };
      f.addEventListener('submit', (e) => { e.preventDefault(); send(read(), e.submitter, 'Apariencia guardada.'); });
      f.querySelector('[data-reset]').addEventListener('click', (e) => send({ accent: 'violeta', page: '', panel: '', text: '', accentHex: '', pageImage: '', font: '' }, e.target, 'Volvió al estilo original.'));
    };
    draw();
    // Si salen de la pestaña sin guardar, vuelve lo guardado
    document.addEventListener('click', function back(e) {
      if (!host.isConnected) return document.removeEventListener('click', back);
      if (e.target.closest('.camp-tab')) apply(saved);
    });
  }

  window.CampaignLook = { apply, editor };

  // El tablero no carga la campaña por su cuenta: pide el estilo al abrir
  const code = /tablero\.html$/.test(location.pathname) && new URLSearchParams(location.search).get('c');
  if (code && typeof apiClient !== 'undefined') apiClient.get(`/campaigns/${encodeURIComponent(code)}`).then((c) => apply(c.settings?.look)).catch(() => {});
})();
