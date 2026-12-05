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

  const sectionsHtml = (sections) => sections.map((s) => `
      <section class="lore-part">
        <h4 class="lore-part__title">${esc(s.title)}</h4>
        <div class="lore-prose">${s.html}</div>
      </section>`).join('');

  async function loadIndex(category) {
    const idx = await (await fetch(`../content/${category}/index.json`)).json();
    return idx.items.filter((i) => i.published !== false);
  }

  // ─────────────── Lore ───────────────
  // Orden de la historia (el índice está en orden de carga, no cronológico)
  const CHRONO = ['el-inicio-de-un-nuevo-mundo', 'la-conquista', 'el-declive', 'la-amenaza-sombría', 'tension-en-expencior'];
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
        <p class="era-folio__lede">${esc(clean(it.description))}</p>
        <div class="era-folio__body" data-path="../content/guias/${esc(it.id)}/${esc(it.content?.file || 'index.html')}"><p class="world-loading">Abriendo la crónica…</p></div>
      </article>`).join('');
    document.querySelectorAll('.era-folio__body').forEach((body) => {
      sectionsOf(body.dataset.path)
        .then((s) => { body.innerHTML = s.length ? sectionsHtml(s) : ''; })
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
          <span class="city-folio__seal" aria-hidden="true">${esc(clean(it.title).charAt(0))}</span>
          <div>
            <p class="city-folio__kind">Ciudad de Expencior</p>
            <h2 class="city-folio__name">${esc(clean(it.title))}</h2>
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

  let started = false;
  function start() {
    if (started) return;
    started = true;
    if ($('eras')) loadLore().catch(() => { $('eras').innerHTML = '<p class="world-loading">No se pudo cargar la crónica.</p>'; });
    if ($('cities')) loadCities().catch(() => { $('cities').innerHTML = '<p class="world-loading">No se pudieron cargar las ciudades.</p>'; });
  }
  document.addEventListener('cripta:gate', (e) => { if (e.detail.unlocked) start(); });
  document.addEventListener('DOMContentLoaded', () => { if (window.CriptaGate?.isUnlocked()) start(); });
})();
