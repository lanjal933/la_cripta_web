// Páginas del mundo (Lore y Ciudades): leen content/<categoría>/index.json y el HTML de cada entrada,
// lo limpian (sin emojis, estilos ni scripts) y lo muestran como texto de libro dentro de la página.
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const EMOJI = /(\p{Extended_Pictographic}|\p{Regional_Indicator})️?(‍(\p{Extended_Pictographic})️?)*/gu;
  const clean = (t) => String(t || '').replace(EMOJI, '').replace(/^\s*#+\s*/gm, '').replace(/\s{2,}/g, ' ').trim();
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  // Bloques que ya se muestran desde el índice
  const SKIP = /^(descripci[oó]n|per[ií]odo|evento|gobierno|econom[ií]a|religi[oó]n|fuerza militar|militar|informaci[oó]n general)$/i;

  /** Secciones de un contenido: [{ title, html }] a partir de sus bloques con <h4>. */
  async function sectionsOf(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error('No se pudo cargar');
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
    const root = doc.querySelector('.max-w-4xl, main, article') || doc.body;
    root.querySelectorAll('script, style, link, nav, footer, iframe, button, form, img, h1').forEach((n) => n.remove());
    const out = [];
    root.querySelectorAll('h4').forEach((h) => {
      const title = clean(h.textContent);
      const box = h.parentElement;
      h.remove();
      if (!title || SKIP.test(title)) return;
      out.push({ title, html: tidy(doc, box) });
    });
    return out;
  }

  // Deja solo texto con formato básico: párrafos, listas, negritas y subtítulos.
  function tidy(doc, node) {
    const walker = doc.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach((n) => {
      const raw = n.nodeValue.replace(EMOJI, '');
      if (/^\s*#{2,}\s+\S/.test(raw) && n.parentNode) {
        const h = doc.createElement('h5');
        h.textContent = raw.replace(/^\s*#+\s*/, '').trim();
        n.parentNode.replaceChild(h, n);
      } else n.nodeValue = raw;
    });
    node.querySelectorAll('*').forEach((el) => [...el.attributes].forEach((a) => el.removeAttribute(a.name)));
    // Un párrafo que solo tiene un subtítulo pasa a ser el subtítulo
    node.querySelectorAll('p').forEach((p) => { if (p.children.length === 1 && p.firstElementChild.tagName === 'H5' && !p.textContent.replace(p.firstElementChild.textContent, '').trim()) p.replaceWith(p.firstElementChild); });
    node.querySelectorAll('div').forEach((d) => d.replaceWith(...d.childNodes));
    node.querySelectorAll('p, li, span, strong').forEach((el) => { if (!el.textContent.trim()) el.remove(); });
    return node.innerHTML.replace(/\s{2,}/g, ' ').trim();
  }

  // Relato: capítulo en prosa continua (párrafos, citas, cortes de escena y cursivas).
  async function relatoOf(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error('No se pudo cargar');
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
    const root = doc.querySelector('.relato');
    if (!root) return '';
    root.querySelectorAll('*').forEach((el) => [...el.attributes].forEach((a) => el.removeAttribute(a.name)));
    return root.innerHTML.replace(/\s{2,}/g, ' ').trim();
  }

  const sectionsHtml = (sections) => sections.map((s) => `
      <section class="lore-part">
        <h4 class="lore-part__title">${esc(s.title)}</h4>
        <div class="lore-prose">${s.html}</div>
      </section>`).join('');

  const credit = (it) => (it.metadata?.credit ? `<p class="world-credit">${esc(it.metadata.credit)}</p>` : '');

  async function loadIndex(category) {
    const idx = await (await fetch(`../content/${category}/index.json`)).json();
    return idx.items.filter((i) => i.published !== false);
  }

  // ─────────────── Lore ───────────────
  // Orden de la historia (el índice está en orden de carga, no cronológico)
  const CHRONO = ['lo-que-quedo-atras', 'la-travesia', 'la-costa-que-los-recibio', 'la-voz-de-los-guardianes', 'los-anos-largos', 'costa-inicio', 'lo-que-dejaron-los-antiguos', 'lo-que-duerme'];
  const chronoKey = (it) => (CHRONO.includes(it.id) ? CHRONO.indexOf(it.id) : 100 + (it.order ?? 0));

  async function loadLore() {
    const items = (await loadIndex('guias')).sort((a, b) => chronoKey(a) - chronoKey(b));
    $('eraIndex').innerHTML = items.map((it, i) => `
      <li><a href="#era-${esc(it.id)}"><span class="era-index__num">${ROMAN[i] || i + 1}</span>${esc(clean(it.title))}</a></li>`).join('');
    $('eras').innerHTML = items.map((it, i) => `
      <article class="era-folio" id="era-${esc(it.id)}">
        <header class="era-folio__head">
          <span class="era-folio__num" aria-hidden="true">${ROMAN[i] || i + 1}</span>
          <div>
            ${it.metadata?.periodo ? `<p class="era-folio__when">${esc(clean(it.metadata.periodo))}</p>` : ''}
            <h2 class="era-folio__title">${esc(clean(it.title))}</h2>
            ${it.metadata?.evento ? `<p class="era-folio__event">${esc(clean(it.metadata.evento))}</p>` : ''}
          </div>
        </header>
        ${it.metadata?.formato === 'relato' ? '' : `<p class="era-folio__lede">${esc(clean(it.description))}</p>`}
        <div class="era-folio__body${it.metadata?.formato === 'relato' ? ' era-folio__body--relato' : ''}" data-relato="${it.metadata?.formato === 'relato' ? '1' : ''}" data-path="../content/guias/${esc(it.id)}/${esc(it.content?.file || 'index.html')}"><p class="world-loading">Abriendo la crónica…</p></div>
      </article>`).join('');
    document.querySelectorAll('.era-folio__body').forEach((body) => {
      const relato = body.dataset.relato === '1';
      (relato ? relatoOf(body.dataset.path).then((h) => { body.innerHTML = `<div class="lore-prose lore-relato">${h}</div>`; return null; }) : sectionsOf(body.dataset.path).then((s) => { body.innerHTML = s.length ? sectionsHtml(s) : ''; }))
        .catch(() => { body.innerHTML = '<p class="world-loading">No se pudo abrir esta parte de la crónica.</p>'; });
    });
    watchIndex();
  }

  // Marca en el índice la era que se está leyendo
  function watchIndex() {
    if (!window.IntersectionObserver) return;
    const links = [...document.querySelectorAll('#eraIndex a')];
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((a) => a.classList.toggle('is-current', a.getAttribute('href') === `#${e.target.id}`));
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    document.querySelectorAll('.era-folio').forEach((el) => io.observe(el));
  }

  // ─────────────── Ciudades ───────────────
  const FACTS = [
    ['gobierno', 'Gobierno', '<path d="M4 20h16M6 20V10M18 20V10M12 4 3 9h18z"/><path d="M10 20v-6h4v6"/>'],
    ['economia', 'Economía', '<circle cx="12" cy="12" r="8"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1.1 0-2.1-.6-2.5-1.5M12 6.5V8M12 16v1.5"/>'],
    ['religion', 'Religión', '<path d="M12 3v18M7 8h10"/><circle cx="12" cy="8" r="0.5"/>'],
    ['militar', 'Fuerza militar', '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>']
  ];
  const icon = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

  async function loadCities() {
    const items = (await loadIndex('ciudades')).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    $('cityIndex').innerHTML = items.map((it) => `<a href="#ciudad-${esc(it.id)}">${esc(clean(it.title))}</a>`).join('');
    $('cities').innerHTML = items.map((it) => `
      <article class="city-folio" id="ciudad-${esc(it.id)}">
        <header class="city-folio__head">
          <span class="city-folio__seal" aria-hidden="true"><span class="noart noart--crest"></span></span>
          <div>
            <p class="city-folio__kind">Ciudad de Expencior</p>
            <h2 class="city-folio__name">${esc(clean(it.title))}</h2>
            ${credit(it)}
          </div>
        </header>
        <p class="city-folio__lede">${esc(clean(it.description))}</p>
        <dl class="city-facts">
          ${FACTS.filter(([k]) => it.metadata?.[k]).map(([k, label, svg]) => `
            <div class="city-fact">
              <dt>${icon(svg)}${label}</dt>
              <dd>${esc(clean(it.metadata[k]))}</dd>
            </div>`).join('')}
        </dl>
        <details class="city-more" data-path="../content/ciudades/${esc(it.id)}/${esc(it.content?.file || 'index.html')}">
          <summary>Historia y detalles de ${esc(clean(it.title))}</summary>
          <div class="city-more__body"><p class="world-loading">Abriendo…</p></div>
        </details>
        ${window.CriptaWorld?.CITY[it.id] ? `<a class="city-folio__page" href="ciudad.html?c=${encodeURIComponent(it.id)}">Residentes, NPCs y más de ${esc(clean(it.title))} →</a>` : ''}
      </article>`).join('');
    document.querySelectorAll('.city-more').forEach((d) => d.addEventListener('toggle', () => {
      if (!d.open || d.dataset.loaded) return;
      d.dataset.loaded = '1';
      const body = d.querySelector('.city-more__body');
      sectionsOf(d.dataset.path)
        .then((s) => { body.innerHTML = s.length ? sectionsHtml(s) : '<p class="world-loading">No hay más detalles de esta ciudad.</p>'; })
        .catch(() => { body.innerHTML = '<p class="world-loading">No se pudo abrir. Probá de nuevo en un rato.</p>'; });
    }));
  }

  // ─────────────── Página de una ciudad (ciudad.html?c=<id>) ───────────────
  // Sale del registro CriptaWorld.CITIES más su entrada en content/ciudades/index.json.
  async function loadCityPage() {
    const W = window.CriptaWorld;
    const id = new URLSearchParams(location.search).get('c');
    const city = W?.CITY[id];
    const it = city && (await loadIndex('ciudades')).find((x) => x.id === id);
    if (!city) {
      $('cityName').textContent = 'Ciudad desconocida';
      $('cityGeneral').innerHTML = '<p class="world-loading">Esa ciudad no está en el atlas. <a href="ciudades.html">Ver todas</a></p>';
      return;
    }
    document.title = `${city.name} - La Cripta`;
    $('cityName').textContent = city.name;
    $('cityLede').textContent = clean(it?.description || '');
    $('cityGeneral').innerHTML = `
      <dl class="city-facts">
        ${FACTS.filter(([k]) => it?.metadata?.[k]).map(([k, label, svg]) => `
          <div class="city-fact"><dt>${icon(svg)}${label}</dt><dd>${esc(clean(it.metadata[k]))}</dd></div>`).join('')}
      </dl>
      <div class="city-cards">
        <article class="city-card">
          <h3>${esc(city.force)}</h3>
          <p>${esc(city.forceNote)}</p>
          <p class="city-card__note">Los personajes que viven acá pueden alistarse desde nivel ${W.ENLIST_MIN_LEVEL}. La residencia se marca desde la ficha.</p>
        </article>
        <article class="city-card">
          <h3>Oficios propios</h3>
          <ul>${city.jobs.map(([, n]) => `<li>${esc(n)}</li>`).join('')}</ul>
          <p class="city-card__note">Además de los oficios comunes, los NPCs de ${esc(city.name)} pueden tener estos.</p>
        </article>
        <article class="city-card" id="cityPulse"><h3>Vida en la ciudad</h3><p class="world-loading">Contando vecinos…</p></article>
      </div>`;

    // Residentes y cantidad de NPCs (público)
    apiClient.get(`/public/cities/${encodeURIComponent(id)}`).then((r) => {
      const enlisted = r.residents.filter((x) => x.enlisted);
      $('cityPulse').innerHTML = `<h3>Vida en la ciudad</h3>
        <p><strong>${r.residents.length}</strong> ${r.residents.length === 1 ? 'aventurero vive' : 'aventureros viven'} acá, <strong>${enlisted.length}</strong> ${enlisted.length === 1 ? 'alistado' : 'alistados'}.</p>
        <p><strong>${r.npcCount}</strong> NPCs de la comunidad.</p>`;
      $('cityResidents').innerHTML = r.residents.length ? `<ul class="city-residents">${r.residents.map((x) => `
        <li><a href="ficha.html?pj=${encodeURIComponent(x.shortId)}">
          <span class="city-residents__name">${esc(x.name)}</span>
          <span class="city-residents__meta">${esc([x.race, x.class].filter(Boolean).join(' · '))} · nivel ${x.level}</span>
          ${x.enlisted ? `<span class="city-residents__badge">${esc(r.force)}</span>` : ''}
        </a></li>`).join('')}</ul>`
        : `<p class="world-loading">Todavía ningún aventurero vive en ${esc(city.name)}. Marcá la residencia desde la ficha de tu personaje.</p>`;
    }).catch(() => {
      $('cityPulse').innerHTML = '<h3>Vida en la ciudad</h3><p class="world-loading">No se pudo contar a los vecinos.</p>';
      $('cityResidents').innerHTML = '<p class="world-loading">No se pudieron cargar los residentes.</p>';
    });

    // Pestañas: la historia y los NPCs se cargan al abrirlas
    let historyLoaded = false, npcsLoaded = false;
    const show = (tab) => {
      if (!['general', 'historia', 'residentes', 'npcs'].includes(tab)) tab = 'general';
      document.querySelectorAll('[data-tab]').forEach((a) => a.setAttribute('aria-selected', String(a.dataset.tab === tab)));
      document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
      if (tab === 'historia' && !historyLoaded) {
        historyLoaded = true;
        $('cityHistory').innerHTML = '<p class="world-loading">Abriendo la historia…</p>';
        sectionsOf(`../content/ciudades/${encodeURIComponent(id)}/${it?.content?.file || 'index.html'}`)
          .then((s) => { $('cityHistory').innerHTML = s.length ? sectionsHtml(s) : '<p class="world-loading">Todavía no hay historia escrita.</p>'; })
          .catch(() => { $('cityHistory').innerHTML = '<p class="world-loading">No se pudo abrir la historia.</p>'; });
      }
      if (tab === 'npcs' && !npcsLoaded) {
        npcsLoaded = true;
        if (!apiClient.isLoggedIn()) {
          $('cityNpcs').innerHTML = '<p class="world-loading">Entrá con tu cuenta para ver los NPCs de la ciudad.</p>';
        } else {
          $('cityNpcs').innerHTML = `<p class="city-npcs__head">Gente de ${esc(city.name)} creada por la comunidad. <a href="npcs.html#crear">Crear un NPC</a></p><div id="cityNpcList"></div>`;
          window.CriptaUI?.getMe().then((me) => window.CriptaNpcs.setMe(me?.user || me));
          window.CriptaNpcs.mountList($('cityNpcList'), { city: id });
        }
      }
    };
    show(location.hash.slice(1));
    window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  }

  // ─────────────── Ubicaciones ───────────────
  async function loadLocations() {
    const items = (await loadIndex('ubicaciones')).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    $('placeIndex').innerHTML = items.map((it) => `<a href="#lugar-${esc(it.id)}">${esc(clean(it.title))}</a>`).join('');
    $('places').innerHTML = items.map((it) => `
      <article class="city-folio" id="lugar-${esc(it.id)}">
        <header class="city-folio__head">
          <span class="city-folio__seal" aria-hidden="true"><span class="noart noart--crest"></span></span>
          <div>
            <p class="city-folio__kind">${esc(clean(it.metadata?.tipo || 'Ubicación de Expencior'))}</p>
            <h2 class="city-folio__name">${esc(clean(it.title))}</h2>
            ${credit(it)}
          </div>
        </header>
        <p class="city-folio__lede">${esc(clean(it.description))}</p>
        ${it.metadata?.image ? `<figure class="place-map"><a href="${esc(it.metadata.image)}" target="_blank" rel="noopener"><img src="${esc(it.metadata.image)}" alt="${esc(it.metadata.imageAlt || clean(it.title))}" loading="lazy" decoding="async"></a><figcaption>Tocá el mapa para verlo en tamaño completo.</figcaption></figure>` : ''}
        <dl class="city-facts">
          ${[['coordenadas', 'Ubicación'], ['estado', 'Estado actual']].filter(([k]) => it.metadata?.[k]).map(([k, label]) => `
            <div class="city-fact"><dt>${label}</dt><dd>${esc(clean(it.metadata[k]))}</dd></div>`).join('')}
        </dl>
        <details class="city-more" data-path="../content/ubicaciones/${esc(it.id)}/${esc(it.content?.file || 'index.html')}" open>
          <summary>Historia y detalles de ${esc(clean(it.title))}</summary>
          <div class="city-more__body"><p class="world-loading">Abriendo…</p></div>
        </details>
      </article>`).join('');
    document.querySelectorAll('#places .city-more').forEach((d) => {
      const body = d.querySelector('.city-more__body');
      sectionsOf(d.dataset.path)
        .then((s) => { body.innerHTML = s.length ? sectionsHtml(s) : '<p class="world-loading">Todavía no hay más detalles.</p>'; })
        .catch(() => { body.innerHTML = '<p class="world-loading">No se pudo abrir. Probá de nuevo en un rato.</p>'; });
    });
  }

  let started = false;
  function start() {
    if (started) return;
    started = true;
    if ($('eras')) loadLore().catch(() => { $('eras').innerHTML = '<p class="world-loading">No se pudo cargar la crónica.</p>'; });
    if ($('cities')) loadCities().catch(() => { $('cities').innerHTML = '<p class="world-loading">No se pudieron cargar las ciudades.</p>'; });
    if ($('places')) loadLocations().catch(() => { $('places').innerHTML = '<p class="world-loading">No se pudieron cargar las ubicaciones.</p>'; });
    if ($('cityPage')) loadCityPage().catch(() => { $('cityGeneral').innerHTML = '<p class="world-loading">No se pudo abrir la ciudad.</p>'; });
  }
  // Las páginas del mundo están abiertas a todos: no esperan a la compuerta.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
