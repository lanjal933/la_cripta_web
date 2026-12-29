// Enciclopedia del mundo: portada con filtros, artículo (?p=) y cronología (?v=cronologia).
// ?c=<comunidad> abre el mundo de esa comunidad. Lo escrito se muestra con markdown.js (sin HTML crudo).
(function () {
  const $ = (id) => document.getElementById(id);
  const { KINDS, kind, com, url, render, esc } = window.CriptaWiki;
  const PAGE = 24;
  let world, filter = '', search = '', shown = PAGE;

  const date = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Borrador');
  const cover = (src) => (src ? `<img class="blog-cover" src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '');
  const link = (a) => `<a href="${esc(url('blog.html', { p: a.slug }))}">${esc(a.title)}</a>`;
  const card = (a) => `<li><a href="${esc(url('blog.html', { p: a.slug }))}">${cover(a.cover)}<span class="blog-meta">${esc(kind(a.kind)[1])}${a.published ? '' : ' · borrador'}${a.kind === 'CRONICA' && a.publishedAt ? ` · ${esc(date(a.publishedAt))}` : ''}</span><strong>${esc(a.title)}</strong>${a.excerpt ? `<span>${esc(a.excerpt)}</span>` : ''}</a></li>`;

  function matches() {
    const q = search.trim().toLocaleLowerCase('es');
    return world.articles
      .filter((a) => (!filter || a.kind === filter) && (!q || `${a.title} ${a.excerpt || ''}`.toLocaleLowerCase('es').includes(q)))
      // Las crónicas, lo último primero; el resto, por nombre (el índice ya viene así)
      .sort((a, b) => (filter === 'CRONICA' || (!filter && !q) ? String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')) : 0));
  }

  function results() {
    const all = matches();
    $('results').innerHTML = all.length
      ? `<ul class="blog-cards wiki-grid">${all.slice(0, shown).map(card).join('')}</ul>${all.length > shown ? '<button type="button" class="btn-secondary" id="moreBtn">Ver más</button>' : ''}`
      : `<p class="blog-note">${world.articles.length ? 'Nada coincide.' : 'Este mundo todavía está en blanco.'}</p>`;
    $('moreBtn')?.addEventListener('click', () => { shown += PAGE; results(); });
  }

  function home() {
    const count = (k) => world.articles.filter((a) => a.kind === k).length;
    const chips = [['', 'Todo', world.articles.length], ...KINDS.map(([k, , many]) => [k, many, count(k)]).filter(([, , n]) => n)];
    $('blog').innerHTML = `
      <div class="wiki-bar">
        <input type="search" id="q" placeholder="Buscar en este mundo" aria-label="Buscar" value="${esc(search)}">
        ${world.articles.some((a) => a.year !== null) ? `<a class="btn-secondary" href="${esc(url('blog.html', { v: 'cronologia' }))}">Cronología</a>` : ''}
      </div>
      <div class="wiki-chips" role="group" aria-label="Tipo de artículo">${chips.map(([k, label, n]) => `<button type="button" data-kind="${k}" aria-pressed="${k === filter}">${label} <small>${n}</small></button>`).join('')}</div>
      <div id="results"></div>`;
    $('q').addEventListener('input', (e) => { search = e.target.value; shown = PAGE; results(); });
    $('blog').querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
      filter = b.dataset.kind;
      shown = PAGE;
      $('blog').querySelectorAll('[data-kind]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      results();
    }));
    results();
  }

  function timeline() {
    const dated = world.articles.filter((a) => a.year !== null).sort((a, b) => a.year - b.year);
    $('blog').innerHTML = `<p><a class="blog-back" href="${esc(url('blog.html'))}">← Volver</a></p>
      <h2 class="wiki-h">Cronología</h2>
      ${dated.length ? `<ol class="wiki-timeline">${dated.map((a) => `<li><b>Año ${a.year}</b>${link(a)}<span class="blog-meta">${esc(kind(a.kind)[1])}${a.excerpt ? ` · ${esc(a.excerpt)}` : ''}</span></li>`).join('')}</ol>` : '<p class="blog-note">Ningún artículo tiene año todavía.</p>'}`;
  }

  async function one(slug) {
    const p = await apiClient.get(`/blog/${encodeURIComponent(slug)}`);
    // Un enlace viejo o sin ?c= a un artículo de comunidad: se va a su mundo para que los [[enlaces]] resuelvan
    if ((p.community?.slug || '') !== com) {
      return location.replace(`blog.html?${new URLSearchParams({ ...(p.community ? { c: p.community.slug } : {}), p: slug })}`);
    }
    document.title = `${p.title} - ${p.community?.name || 'La Cripta'}`;
    $('blogHero').hidden = true;
    const byId = new Map(world.articles.map((a) => [a.id, a]));
    const trail = [];
    for (let up = byId.get(p.parentId); up && !trail.includes(up); up = byId.get(up.parentId)) trail.unshift(up);
    const children = world.articles.filter((a) => a.parentId === p.id);
    const list = (title, items) => (items.length ? `<h2>${title}</h2><ul>${items.map((a) => `<li>${link(a)}</li>`).join('')}</ul>` : '');
    const facts = [...(p.year === null ? [] : [['Año', String(p.year)]]), ...(p.facts || [])];
    const aside = (facts.length ? `<dl>${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${render(v, world.articles, p.canEdit).replace(/^<p>|<\/p>$/g, '')}</dd>`).join('')}</dl>` : '')
      + list('Contiene', children) + list('Mencionado en', p.mentions || []);
    $('blog').innerHTML = `<article class="blog-article">
        <nav class="wiki-trail" aria-label="Ubicación"><a href="${esc(url('blog.html'))}">${esc(p.community?.name || 'Enciclopedia')}</a>${trail.map((a) => ` › ${link(a)}`).join('')}</nav>
        <h1>${esc(p.title)}</h1>
        <p class="blog-meta">${esc(kind(p.kind)[1])} · ${esc(date(p.publishedAt))} · ${esc(p.author)}${p.published ? '' : ' · borrador'}${p.canEdit ? ` · <a href="${esc(url('blog-editor.html', { p: p.slug }))}">Editar</a>` : ''}</p>
        ${cover(p.cover)}
        <div class="wiki-body${aside ? ' wiki-body--aside' : ''}">
          <div class="blog-prose">${render(p.body, world.articles, world.canWrite)}
            ${p.secret ? `<section class="wiki-secret"><h2>Secreto · solo lo ven los DMs</h2>${render(p.secret, world.articles, world.canWrite)}</section>` : ''}</div>
          ${aside ? `<aside class="wiki-facts">${aside}</aside>` : ''}
        </div>
      </article>`;
  }

  function fail(e) {
    const msg = e.status === 404 ? (apiClient.isLoggedIn() || !com ? 'Ese artículo no existe o no tenés acceso.' : 'Iniciá sesión para ver este mundo.') : 'No se pudo cargar la enciclopedia. Probá de nuevo en un momento.';
    $('blog').innerHTML = `<p class="blog-note">${esc(msg)}</p>`;
  }

  async function start() {
    const params = new URLSearchParams(location.search);
    world = await apiClient.get(`/blog/index${com ? `?community=${encodeURIComponent(com)}` : ''}`);
    if (world.community) {
      document.title = `Enciclopedia de ${world.community.name}`;
      $('blogTitle').textContent = world.community.name;
      $('blogLede').innerHTML = `La enciclopedia de su mundo. <a href="comunidad.html?c=${encodeURIComponent(com)}">Volver a la comunidad</a>`;
    }
    $('blogWrite').href = url('blog-editor.html');
    $('blogWrite').hidden = !world.canWrite;
    if (params.get('p')) return one(params.get('p'));
    if (params.get('v') === 'cronologia') return timeline();
    home();
  }

  document.addEventListener('DOMContentLoaded', () => start().catch(fail));
})();
