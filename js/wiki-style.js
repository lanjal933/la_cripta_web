// Estilo de la enciclopedia: se aplica por capas (toda → categoría → artículo) y se edita en un panel lateral.
(function () {
  const { kind, com, esc } = window.CriptaWiki;
  // clave → [nombre, familia CSS, parámetro de Google Fonts]. Las claves son las que acepta la API.
  const FONTS = {
    atkinson: ['Atkinson (la del sitio)', "'Atkinson Hyperlegible Next', sans-serif", ''],
    inter: ['Inter', "'Inter', sans-serif", 'Inter:wght@400;700'],
    spectral: ['Spectral', "'Spectral', serif", 'Spectral:ital,wght@0,400;0,700;1,400'],
    lora: ['Lora', "'Lora', serif", 'Lora:ital,wght@0,400;0,700;1,400'],
    garamond: ['EB Garamond', "'EB Garamond', serif", 'EB+Garamond:ital,wght@0,400;0,700;1,400'],
    cormorant: ['Cormorant', "'Cormorant Garamond', serif", 'Cormorant+Garamond:ital,wght@0,500;0,700;1,500'],
    merriweather: ['Merriweather', "'Merriweather', serif", 'Merriweather:ital,wght@0,400;0,700;1,400'],
    cinzel: ['Cinzel (épica)', "'Cinzel', serif", 'Cinzel:wght@400;700'],
    fell: ['IM Fell (libro antiguo)', "'IM Fell English', serif", 'IM+Fell+English:ital@0;1'],
    medieval: ['MedievalSharp', "'MedievalSharp', cursive", 'MedievalSharp'],
    pirata: ['Pirata One (gótica)', "'Pirata One', cursive", 'Pirata+One']
  };
  const COLORS = [['bg', 'Fondo', '#0f0d18'], ['panel', 'Recuadros y ventanas', '#191622'], ['accent', 'Acento', '#9b7ff0'], ['text', 'Texto', '#f0f1f3']];
  const PRESETS = {
    'Pergamino': { bg: '#cdbb94', panel: '#f1e6cc', accent: '#8a3b12', text: '#2b2117', font: 'garamond', headFont: 'fell' },
    'Abismo': { bg: '#050408', panel: '#12101c', accent: '#b89dff', text: '#e8e9eb', headFont: 'cinzel' },
    'Bosque': { bg: '#0c140f', panel: '#152219', accent: '#7cc48a', text: '#e6efe4', font: 'lora', headFont: 'cormorant' },
    'Sangre': { bg: '#100607', panel: '#1d0d10', accent: '#e0606a', text: '#f3e6e4', headFont: 'pirata' },
    'Escarcha': { bg: '#dfe7ee', panel: '#ffffff', accent: '#1f5f8b', text: '#14222e', font: 'lora', headFont: 'spectral' }
  };
  const safeImage = (u) => /^https:\/\/[^\s"'()<>\\]+$/i.test(u || '');

  function font(key) {
    const f = FONTS[key];
    if (!f) return '';
    if (f[2] && !document.querySelector(`link[data-wiki-font="${key}"]`)) {
      const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${f[2]}&display=swap` });
      link.dataset.wikiFont = key;
      document.head.append(link);
    }
    return f[1];
  }

  /** Pone el estilo en la página. `base`: color de la comunidad, si no eligieron acento. */
  function apply(style = {}, base) {
    const main = document.querySelector('main');
    const set = (prop, value) => (value ? main.style.setProperty(prop, value) : main.style.removeProperty(prop));
    const mix = (pct) => (style.text ? `color-mix(in srgb, ${style.text} ${pct}%, transparent)` : '');
    const accent = style.accent || (/^#[0-9a-f]{6}$/i.test(base || '') ? base : '');
    set('--folio', style.panel);
    set('--ink', style.text);
    set('--ink-2', mix(85));
    set('--ink-3', mix(68));
    set('--rule', mix(20));
    set('color', style.text);
    set('--wiki-accent', accent);
    set('--seal-ink', accent);
    set('--wiki-head', font(style.headFont));
    set('font-family', font(style.font));
    main.classList.toggle('wa-custom-head', !!style.headFont);
    main.classList.toggle('wa-custom-text', !!style.text);

    let bg = document.querySelector('.wa-bg');
    const image = safeImage(style.bgImage) ? style.bgImage : '';
    // styles.css pinta el body; con fondo propio tiene que dejar ver la capa de atrás
    document.body.classList.toggle('wa-has-bg', !!(style.bg || image));
    if (!style.bg && !image) return bg?.remove();
    if (!bg) { bg = Object.assign(document.createElement('div'), { className: 'wa-bg' }); document.body.append(bg); }
    bg.style.backgroundColor = style.bg || '#0f0d18';
    // Con imagen y color a la vez, el color la tiñe para que el texto se siga leyendo
    bg.style.backgroundImage = !image ? 'none' : style.bg ? `linear-gradient(${style.bg}b3, ${style.bg}b3), url("${image}")` : `url("${image}")`;
  }

  const scopeName = (scope, title) => (!scope ? 'Toda la enciclopedia' : scope.startsWith('k:') ? `Categoría: ${kind(scope.slice(2))[2]}` : `Artículo: ${title || 'sin título'}`);

  /**
   * Panel «Personalizar». scopes: [[scope, etiqueta]] que se pueden editar aquí, el primero es el elegido.
   * saved: estilos guardados del mundo (se actualiza al guardar). redraw(prueba): vuelve a pintar.
   */
  function panel({ scopes, saved, redraw }) {
    document.querySelector('.wa-style')?.remove();
    let scope = scopes[0][0], dirty = false;
    const el = document.createElement('aside');
    el.className = 'wa-style';
    el.id = 'waStyle';
    el.setAttribute('aria-label', 'Personalizar el estilo');
    const options = Object.entries(FONTS).map(([k, [name]]) => `<option value="${k}">${name}</option>`).join('');
    el.innerHTML = `<header><h2>Personalizar</h2><button type="button" class="wa-btn" data-close>Cerrar</button></header>
      <label>Aplicar a<select name="scope">${scopes.map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join('')}</select></label>
      <label>Copiar estilo de<select name="copy"><option value="">Elegir…</option><optgroup label="Plantillas">${Object.keys(PRESETS).map((n) => `<option value="p:${n}">${n}</option>`).join('')}</optgroup></select></label>
      <fieldset><legend>Colores</legend>${COLORS.map(([k, label, def]) => `<div class="wa-color"><label><input type="checkbox" name="on_${k}"> ${label}</label><input type="color" name="${k}" value="${def}" aria-label="Color: ${label}"></div>`).join('')}</fieldset>
      <label>Imagen de fondo (enlace https://)<input name="bgImage" type="url" maxlength="500" placeholder="https://"></label>
      <label>Tipografía de los títulos<select name="headFont"><option value="">La de siempre</option>${options}</select></label>
      <label>Tipografía del texto<select name="font"><option value="">La de siempre</option>${options}</select></label>
      <p class="blog-note" role="status"></p>
      <div class="wa-style__actions"><button type="button" class="wa-btn wa-btn--main" data-save>Guardar</button><button type="button" class="wa-btn" data-reset>Quitar estilo</button></div>`;
    document.querySelector('.blog-root').append(el);
    const f = (name) => el.querySelector(`[name="${name}"]`);
    const say = (t) => { el.querySelector('[role="status"]').textContent = t; };
    const copies = new Map(Object.entries(PRESETS).map(([n, s]) => [`p:${n}`, s]));

    const read = () => {
      const out = {};
      for (const [k] of COLORS) if (f(`on_${k}`).checked) out[k] = f(k).value;
      for (const k of ['font', 'headFont']) if (f(k).value) out[k] = f(k).value;
      const image = f('bgImage').value.trim();
      if (image) out.bgImage = image;
      return out;
    };
    const fill = (s = {}) => {
      for (const [k, , def] of COLORS) { f(`on_${k}`).checked = !!s[k]; f(k).value = s[k] || def; }
      for (const k of ['font', 'headFont', 'bgImage']) f(k).value = s[k] || '';
    };
    const preview = () => {
      dirty = true;
      const image = f('bgImage').value.trim();
      say(image && !safeImage(image) ? 'La imagen tiene que ser un enlace https:// sin espacios ni paréntesis.' : 'Vista previa: todavía sin guardar.');
      redraw({ scope, style: read() });
    };

    async function send(style) {
      try {
        const res = await apiClient.put('/blog/style', { ...(com ? { community: com } : {}), scope, style });
        if (Object.keys(res.style).length) saved[scope] = res.style; else delete saved[scope];
        dirty = false;
        fill(saved[scope]);
        redraw();
        say('Guardado.');
      } catch (e) { say(e.message); }
    }

    el.addEventListener('input', (e) => {
      const { name } = e.target;
      if (name === 'scope' || name === 'copy') return;
      if (COLORS.some(([k]) => k === name)) f(`on_${name}`).checked = true;
      preview();
    });
    f('scope').addEventListener('change', (e) => { scope = e.target.value; dirty = false; fill(saved[scope]); redraw(); say(''); });
    f('copy').addEventListener('change', (e) => {
      const s = copies.get(e.target.value);
      e.target.value = '';
      if (s) { fill(s); preview(); }
    });
    el.querySelector('[data-save]').addEventListener('click', () => send(read()));
    el.querySelector('[data-reset]').addEventListener('click', () => send({}));
    el.querySelector('[data-close]').addEventListener('click', () => {
      if (dirty && !confirm('Hay cambios sin guardar. ¿Descartarlos?')) return;
      el.remove();
      redraw();
    });
    fill(saved[scope]);

    apiClient.get('/blog/styles').then(({ styles }) => {
      if (!styles.length) return;
      const group = document.createElement('optgroup');
      group.label = 'De otros apartados';
      styles.forEach((s, i) => {
        copies.set(`s:${i}`, s.style);
        group.append(new Option(`${s.world} · ${scopeName(s.scope, s.title)}`, `s:${i}`));
      });
      f('copy').append(group);
    }).catch(() => { /* sin la lista quedan las plantillas */ });
    f('scope').focus();
  }

  window.CriptaWikiStyle = { apply, panel, scopeName };
})();
