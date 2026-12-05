// Sección Cripta: con un personaje aprobado carga la crónica (lore), el mapa y las ubicaciones.
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Los textos viejos usan emojis como íconos: se quitan para leer limpio
  const EMOJI = /(\p{Extended_Pictographic}|\p{Regional_Indicator})️?(‍(\p{Extended_Pictographic})️?)*/gu;
  const clean = (t) => String(t || '').replace(EMOJI, '').replace(/^\s*#+\s*/gm, '').replace(/\s{2,}/g, ' ').trim();

  let loaded = false;

  // Trae el HTML de un contenido y lo deja como texto de libro: sin scripts, estilos, clases ni emojis.
  async function fetchProse(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error('No se pudo cargar');
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
    const root = doc.querySelector('main, article, .container, .max-w-4xl, .max-w-5xl') || doc.body;
    root.querySelectorAll('script, style, link, nav, footer, iframe, button, form').forEach((n) => n.remove());
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach((n) => {
      const raw = n.nodeValue.replace(EMOJI, '');
      // "### Subtítulo" dentro de un párrafo → subtítulo real
      if (/^\s*#{2,}\s+\S/.test(raw) && n.parentNode) {
        const h = doc.createElement('h4');
        h.textContent = raw.replace(/^\s*#+\s*/, '').trim();
        n.parentNode.replaceChild(h, n);
      } else n.nodeValue = raw;
    });
    root.querySelectorAll('*').forEach((el) => {
      [...el.attributes].forEach((a) => { if (a.name !== 'href' && a.name !== 'src' && a.name !== 'alt') el.removeAttribute(a.name); });
      if (el.tagName === 'A' && !/^https?:|^\.\.?\//.test(el.getAttribute('href') || '')) el.removeAttribute('href');
    });
    // El primer título repite el nombre: fuera
    const first = root.querySelector('h1');
    if (first) first.remove();
    // Contenedores vacíos que quedaron de los íconos
    root.querySelectorAll('div, span, p').forEach((el) => { if (!el.textContent.trim() && !el.querySelector('img')) el.remove(); });
    return root.innerHTML;
  }

  function openReader(kind, title, path) {
    $('readerKind').textContent = kind;
    $('readerTitle').textContent = title;
    $('readerContent').innerHTML = '<p class="loading">Abriendo…</p>';
    $('reader').showModal();
    fetchProse(path)
      .then((html) => { $('readerContent').innerHTML = html; $('readerContent').scrollTop = 0; })
      .catch(() => { $('readerContent').innerHTML = '<p>No se pudo abrir este texto. Probá de nuevo en un rato.</p>'; });
  }

  async function loadChronicle() {
    const idx = await (await fetch('../content/guias/index.json')).json();
    const items = idx.items.filter((i) => i.published !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    $('chronicle').innerHTML = items.map((it, i) => `
      <li class="era">
        <span class="era-mark" aria-hidden="true">${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][i] || i + 1}</span>
        <div class="era-body">
          ${it.metadata?.periodo ? `<p class="era-when">${esc(clean(it.metadata.periodo))}</p>` : ''}
          <h3 class="era-title">${esc(clean(it.title))}</h3>
          <p class="era-desc">${esc(clean(it.description))}</p>
          <button type="button" class="era-read" data-kind="Crónica" data-title="${esc(clean(it.title))}" data-path="../content/guias/${esc(it.id)}/${esc(it.content?.file || 'index.html')}">Leer la crónica</button>
        </div>
      </li>`).join('');
  }

  const FACTS = [['gobierno', 'Gobierno'], ['economia', 'Economía'], ['religion', 'Religión'], ['militar', 'Fuerza militar']];

  async function loadPlaces() {
    const idx = await (await fetch('../content/ciudades/index.json')).json();
    const items = idx.items.filter((i) => i.published !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    $('places').innerHTML = items.map((it) => `
      <article class="place">
        <h3 class="place-name">${esc(clean(it.title))}</h3>
        <p class="place-desc">${esc(clean(it.description))}</p>
        <dl class="place-facts">
          ${FACTS.filter(([k]) => it.metadata?.[k]).map(([k, label]) => `<div><dt>${label}</dt><dd>${esc(clean(it.metadata[k]))}</dd></div>`).join('')}
        </dl>
        <button type="button" class="era-read" data-kind="Ubicación" data-title="${esc(clean(it.title))}" data-path="../content/ciudades/${esc(it.id)}/${esc(it.content?.file || 'index.html')}">Leer más</button>
      </article>`).join('');
  }

  function loadWorld() {
    if (loaded) return;
    loaded = true;
    loadChronicle().catch(() => { $('chronicle').innerHTML = '<li class="loading">No se pudo cargar la crónica.</li>'; });
    loadPlaces().catch(() => { $('places').innerHTML = '<p class="loading">No se pudieron cargar las ubicaciones.</p>'; });
  }

  document.addEventListener('cripta:gate', (e) => { if (e.detail.unlocked) loadWorld(); });

  document.addEventListener('DOMContentLoaded', () => {
    if (window.CriptaGate?.isUnlocked() && document.documentElement.classList.contains('gate-ready')) loadWorld();
    document.addEventListener('click', (e) => {
      const b = e.target.closest('.era-read');
      if (b) openReader(b.dataset.kind, b.dataset.title, b.dataset.path);
    });
    $('readerClose').addEventListener('click', () => $('reader').close());
    $('reader').addEventListener('click', (e) => { if (e.target === $('reader')) $('reader').close(); });
    $('mapOpen').addEventListener('click', () => $('mapDialog').showModal());
    $('mapClose').addEventListener('click', () => $('mapDialog').close());
    $('mapDialog').addEventListener('click', (e) => { if (e.target === $('mapDialog')) $('mapDialog').close(); });
  });
})();
