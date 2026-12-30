// Enciclopedia del mundo, al estilo de un atlas de worldbuilding: portada con categorías e índice,
// categoría (?k=), artículo (?p=) y cronología (?v=cronologia).
// ?c=<comunidad> abre el mundo de esa comunidad. Lo escrito se muestra con markdown.js (sin HTML crudo).
(function () {
  const $ = (id) => document.getElementById(id);
  const { KINDS, kind, com, url, render, esc } = window.CriptaWiki;
  const PAGE = 24;
  const { apply, panel, scopeName } = window.CriptaWikiStyle;
  let world, search = '', shown = PAGE;
  let viewKind = null, viewArticle = null;

  const date = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Borrador');
  const img = (src, cls) => (src ? `<img class="${cls}" src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '');
  const href = (a) => esc(url('blog.html', { p: a.slug }));
  const link = (a) => `<a href="${href(a)}">${esc(a.title)}</a>`;
  const note = (t) => `<p class="blog-note">${t}</p>`;
  const card = (a) => `<li><a class="wa-card" href="${href(a)}">${img(a.cover, 'wa-card__img') || `<span class="wa-card__img wa-card__img--empty" aria-hidden="true">${esc(a.title.trim().charAt(0).toUpperCase())}</span>`}<span class="wa-card__text"><span class="blog-meta">${esc(kind(a.kind)[1])}${a.published ? '' : ' · borrador'}</span><strong>${esc(a.title)}</strong>${a.excerpt ? `<span class="wa-card__excerpt">${esc(a.excerpt)}</span>` : ''}</span></a></li>`;
  const grid = (list) => `<ul class="wa-grid">${list.map(card).join('')}</ul>`;
  const latest = (list) => [...list].sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));

  const icon = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const ICONS = {
    write: 'M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4zM13.5 6.5l4 4',
    time: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    dice: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 3v7m0 0l8 6.5m-8-6.5L4 16.5',
    paint: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5 0-2.5 2 0 4 0 3-1.5 3-3.5c0-5-4-10-9-10zM7.5 11h.01M10 7h.01M15 7.5h.01'
  };
  const styled = () => world.canStyle || !!viewArticle?.canEdit;
  const actions = () => `${world.articles.some((a) => a.year !== null) ? `<a class="wa-btn" href="${esc(url('blog.html', { v: 'cronologia' }))}">${icon(ICONS.time)}Cronología</a>` : ''}
      ${world.articles.length > 1 ? `<button type="button" class="wa-btn" data-random>${icon(ICONS.dice)}Al azar</button>` : ''}
      ${styled() ? `<button type="button" class="wa-btn" data-style>${icon(ICONS.paint)}Personalizar</button>` : ''}
      ${world.canWrite ? `<a class="wa-btn wa-btn--main" href="${esc(url('blog-editor.html'))}">${icon(ICONS.write)}Escribir</a>` : ''}`;

  /** Capas de estilo de lo que se está viendo; `trial` reemplaza una capa mientras se prueba. */
  function paint(trial) {
    const at = (scope) => (trial?.scope === scope ? trial.style : world.styles?.[scope]) || {};
    apply({ ...at(''), ...(viewKind ? at(`k:${viewKind}`) : {}), ...(viewArticle ? at(`a:${viewArticle.id}`) : {}) }, world.community?.color);
  }

  function openPanel() {
    const kinds = viewKind ? [viewKind] : KINDS.map(([k]) => k).filter((k) => world.articles.some((a) => a.kind === k));
    const scopes = [
      ...(viewArticle?.canEdit ? [[`a:${viewArticle.id}`, scopeName(`a:${viewArticle.id}`, viewArticle.title)]] : []),
      ...(world.canStyle && viewKind && !viewArticle ? [[`k:${viewKind}`, scopeName(`k:${viewKind}`)]] : []),
      ...(world.canStyle ? [['', scopeName('')]] : []),
      ...(world.canStyle && (viewArticle || !viewKind) ? kinds.map((k) => [`k:${k}`, scopeName(`k:${k}`)]) : [])
    ];
    panel({ scopes, saved: world.styles, redraw: paint });
  }

  /** Índice del mundo: por tipo, y dentro de cada uno la jerarquía «forma parte de». */
  function tree(current) {
    const byId = new Map(world.articles.map((a) => [a.id, a]));
    const kids = new Map();
    for (const a of world.articles) if (byId.has(a.parentId)) kids.set(a.parentId, [...(kids.get(a.parentId) || []), a]);
    const open = new Set();
    for (let up = current; up && !open.has(up.id); up = byId.get(up.parentId)) open.add(up.id);
    const seen = new Set();
    const node = (a) => {
      if (seen.has(a.id)) return '';
      seen.add(a.id);
      const self = `<a href="${href(a)}"${a.id === current?.id ? ' aria-current="page"' : ''}>${esc(a.title)}</a>`;
      const sub = (kids.get(a.id) || []).map(node).join('');
      return `<li>${sub ? `<details${open.has(a.id) ? ' open' : ''}><summary>${self}</summary><ul>${sub}</ul></details>` : self}</li>`;
    };
    return KINDS.map(([k, , many]) => {
      const roots = world.articles.filter((a) => a.kind === k && !byId.has(a.parentId));
      if (!roots.length) return '';
      const inside = [...open].some((id) => roots.some((r) => r.id === id));
      return `<details class="wa-tree__cat"${inside ? ' open' : ''}><summary>${many} <small>${world.articles.filter((a) => a.kind === k).length}</small></summary><ul>${roots.map(node).join('')}</ul></details>`;
    }).join('') || note('Todavía no hay artículos.');
  }

  const toolbar = () => `<div class="wa-toolbar">
      <input type="search" id="q" placeholder="Buscar en este mundo" aria-label="Buscar en este mundo" value="${esc(search)}">
      ${actions()}
    </div>`;

  function listing(list, empty) {
    $('results').innerHTML = list.length
      ? `${grid(list.slice(0, shown))}${list.length > shown ? '<button type="button" class="wa-btn" id="moreBtn">Ver más</button>' : ''}`
      : note(empty);
    $('moreBtn')?.addEventListener('click', () => { shown += PAGE; listing(list, empty); });
  }

  /** Buscar tapa la vista actual (`#view`) con los resultados. */
  function bindToolbar() {
    const run = () => {
      const q = search.trim().toLocaleLowerCase('es');
      $('view').hidden = !!q;
      $('found').hidden = !q;
      if (!q) return;
      const hits = world.articles.filter((a) => `${a.title} ${a.excerpt || ''}`.toLocaleLowerCase('es').includes(q));
      $('found').innerHTML = hits.length ? grid(hits.slice(0, 60)) : note('Nada coincide.');
    };
    $('q').addEventListener('input', (e) => { search = e.target.value; run(); });
    run();
  }

  function home() {
    if (!world.articles.length) {
      $('blog').innerHTML = `<div class="wa-toolbar">${actions()}</div>${note('Este mundo todavía está en blanco.')}`;
      return;
    }
    const cats = KINDS.map(([k, , many]) => {
      const list = world.articles.filter((a) => a.kind === k);
      if (!list.length) return '';
      const cover = latest(list).find((a) => a.cover)?.cover;
      return `<li><a class="wa-cat" href="${esc(url('blog.html', { k }))}">${img(cover, 'wa-cat__img')}<span><strong>${many}</strong><small>${list.length} artículo${list.length === 1 ? '' : 's'}</small></span></a></li>`;
    }).join('');
    $('blog').innerHTML = `${toolbar()}
      <div id="found" hidden></div>
      <div id="view">
        <h2 class="wa-h">Categorías</h2>
        <ul class="wa-cats">${cats}</ul>
        <div class="wa-home">
          <section><h2 class="wa-h">Lo último</h2>${grid(latest(world.articles).slice(0, 6))}</section>
          <aside class="wa-panel wa-tree"><h2 class="wa-panel__title">Índice del mundo</h2>${tree()}</aside>
        </div>
      </div>`;
    bindToolbar();
  }

  function category(k) {
    const [id, , many] = kind(k);
    viewKind = id;
    const list = world.articles.filter((a) => a.kind === k);
    if (k === 'CRONICA') list.splice(0, list.length, ...latest(list));
    document.title = `${many} - ${world.community?.name || 'La Cripta'}`;
    $('blog').innerHTML = `<p><a class="blog-back" href="${esc(url('blog.html'))}">← Toda la enciclopedia</a></p>
      ${toolbar()}
      <div id="found" hidden></div>
      <div id="view"><h2 class="wa-h">${many} <small class="blog-meta">${list.length}</small></h2><div id="results"></div></div>`;
    listing(list, 'No hay artículos de este tipo todavía.');
    bindToolbar();
  }

  function timeline() {
    const dated = world.articles.filter((a) => a.year !== null).sort((a, b) => a.year - b.year);
    $('blog').innerHTML = `<p><a class="blog-back" href="${esc(url('blog.html'))}">← Toda la enciclopedia</a></p>
      <div class="wa-toolbar">${actions()}</div>
      <section class="wa-sheet"><h2 class="wa-h">Cronología</h2>
      ${dated.length ? `<ol class="wiki-timeline">${dated.map((a) => `<li><b>Año ${a.year}</b>${link(a)}<span class="blog-meta">${esc(kind(a.kind)[1])}${a.excerpt ? ` · ${esc(a.excerpt)}` : ''}</span></li>`).join('')}</ol>` : note('Ningún artículo tiene año todavía.')}</section>`;
  }

  /** Numera los títulos del texto y devuelve su lista para «En este artículo». */
  function contents() {
    const heads = [...document.querySelectorAll('.wa-main > .blog-prose:not(.wiki-secret) :is(h2,h3,h4,h5)')];
    if (heads.length < 2) return;
    const top = Math.min(...heads.map((h) => Number(h.tagName[1])));
    heads.forEach((h, i) => { h.id = `s${i + 1}`; });
    $('toc').innerHTML = `<summary>En este artículo</summary><ol>${heads.map((h) => `<li class="wa-toc--${Math.min(2, Number(h.tagName[1]) - top)}"><a href="#${h.id}">${esc(h.textContent)}</a></li>`).join('')}</ol>`;
    $('toc').hidden = false;
  }

  /** Vista rápida al pasar el mouse (o el foco) por un enlace a otro artículo. */
  function previews() {
    if (!matchMedia('(hover: hover)').matches) return;
    const bySlug = new Map(world.articles.map((a) => [a.slug, a]));
    const tip = document.createElement('div');
    tip.className = 'wa-tip';
    tip.hidden = true;
    document.querySelector('.blog-root').append(tip);
    const hide = () => { tip.hidden = true; };
    const show = (e) => {
      const el = e.target.closest?.('.blog-prose a, .wa-side a');
      const a = el && bySlug.get(new URL(el.href || '', location.href).searchParams.get('p'));
      if (!a) return;
      tip.innerHTML = `${img(a.cover, 'wa-tip__img')}<span class="blog-meta">${esc(kind(a.kind)[1])}</span><strong>${esc(a.title)}</strong>${a.excerpt ? `<p>${esc(a.excerpt)}</p>` : ''}`;
      tip.hidden = false;
      const r = el.getBoundingClientRect();
      const left = Math.max(8, Math.min(r.left, innerWidth - tip.offsetWidth - 8));
      const below = r.bottom + 8;
      tip.style.left = `${left}px`;
      tip.style.top = `${below + tip.offsetHeight > innerHeight ? Math.max(8, r.top - tip.offsetHeight - 8) : below}px`;
    };
    const root = $('blog');
    root.addEventListener('mouseover', show);
    root.addEventListener('focusin', show);
    root.addEventListener('mouseout', hide);
    root.addEventListener('focusout', hide);
    addEventListener('scroll', hide, { passive: true });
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
    const siblings = p.parentId ? world.articles.filter((a) => a.parentId === p.parentId && a.id !== p.id) : [];
    const same = world.articles.filter((a) => a.kind === p.kind);
    const at = same.findIndex((a) => a.id === p.id);
    const prev = at > 0 ? same[at - 1] : null;
    const next = at >= 0 ? same[at + 1] : null;
    const list = (title, items) => (items.length ? `<section class="wa-panel"><h2 class="wa-panel__title">${title}</h2><ul>${items.slice(0, 20).map((a) => `<li>${link(a)}</li>`).join('')}</ul></section>` : '');
    const facts = [
      ['Tipo de artículo', `<a href="${esc(url('blog.html', { k: p.kind }))}">${esc(kind(p.kind)[1])}</a>`],
      ...(p.year === null ? [] : [['Año', esc(String(p.year))]]),
      ...(p.facts || []).map(([k, v]) => [esc(k), render(v, world.articles, p.canEdit).replace(/^<p>|<\/p>$/g, '')])
    ];
    viewKind = p.kind;
    viewArticle = p;
    $('blog').innerHTML = `
      <div class="wa-toolbar wa-toolbar--end">${actions()}</div>
      <header class="wa-head${p.cover ? ' wa-head--cover' : ''}">
        ${img(p.cover, 'wa-head__img')}
        <div class="wa-head__text">
          <nav class="wiki-trail" aria-label="Ubicación"><a href="${esc(url('blog.html'))}">${esc(p.community?.name || 'Enciclopedia')}</a> › <a href="${esc(url('blog.html', { k: p.kind }))}">${kind(p.kind)[2]}</a>${trail.map((a) => ` › ${link(a)}`).join('')}</nav>
          <h1>${esc(p.title)}</h1>
          <p class="blog-meta">${esc(date(p.publishedAt))} · por ${esc(p.author)}${p.published ? '' : ' · borrador'}${p.canEdit ? ` · <a href="${esc(url('blog-editor.html', { p: p.slug }))}">Editar</a>` : ''}</p>
        </div>
      </header>
      <div class="wa-layout">
        <nav class="wa-panel wa-tree wa-nav" aria-label="Índice del mundo"><details id="navTree"><summary class="wa-panel__title">Índice del mundo</summary>${tree(byId.get(p.id))}</details></nav>
        <article class="wa-main">
          ${p.excerpt ? `<p class="wa-lead">${esc(p.excerpt)}</p>` : ''}
          <details class="wa-toc" id="toc" hidden open></details>
          <div class="blog-prose">${render(p.body, world.articles, world.canWrite)}</div>
          ${p.secret ? `<section class="wiki-secret blog-prose"><h2>Secreto · solo lo ven los DMs</h2>${render(p.secret, world.articles, world.canWrite)}</section>` : ''}
          ${prev || next ? `<nav class="wa-turn" aria-label="Más de este tipo">${prev ? `<a href="${href(prev)}"><small>← Anterior</small>${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a href="${href(next)}"><small>Siguiente →</small>${esc(next.title)}</a>` : ''}</nav>` : ''}
        </article>
        <aside class="wa-side">
          <section class="wa-panel wa-info"><h2 class="wa-panel__title">${esc(p.title)}</h2>${img(p.cover, 'wa-info__img')}<dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${p.updatedAt ? `<p class="blog-meta">Actualizado el ${esc(date(p.updatedAt))}</p>` : ''}</section>
          ${list('Contiene', children)}${list('En el mismo lugar', siblings)}${list('Mencionado en', p.mentions || [])}
        </aside>
      </div>`;
    contents();
    // En pantallas anchas el índice va abierto; en el celular no debe tapar el artículo
    $('navTree').open = matchMedia('(min-width: 1180px)').matches;
    previews();
  }

  function fail(e) {
    const msg = e.status === 404 ? (apiClient.isLoggedIn() || !com ? 'Ese artículo no existe o no tenés acceso.' : 'Iniciá sesión para ver este mundo.') : 'No se pudo cargar la enciclopedia. Probá de nuevo en un momento.';
    $('blog').innerHTML = note(esc(msg));
  }

  async function start() {
    const params = new URLSearchParams(location.search);
    world = await apiClient.get(`/blog/index${com ? `?community=${encodeURIComponent(com)}` : ''}`);
    if (world.community) {
      document.title = `Enciclopedia de ${world.community.name}`;
      $('blogTitle').textContent = world.community.name;
      $('blogLede').innerHTML = `La enciclopedia de su mundo. <a href="comunidad.html?c=${encodeURIComponent(com)}">Volver a la comunidad</a>`;
    }
    world.styles ||= {};
    $('blog').addEventListener('click', (e) => {
      if (e.target.closest('[data-style]')) return openPanel();
      if (e.target.closest('[data-random]')) location.href = url('blog.html', { p: world.articles[Math.floor(Math.random() * world.articles.length)].slug });
    });
    if (params.get('p')) await one(params.get('p'));
    else if (params.get('v') === 'cronologia') timeline();
    else if (params.get('k')) category(params.get('k'));
    else home();
    paint();
  }

  document.addEventListener('DOMContentLoaded', () => start().catch(fail));
})();
