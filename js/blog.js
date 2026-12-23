// Blog: lista de entradas, o una sola con ?p=<slug>. Lo escrito se muestra con markdown.js (sin HTML crudo).
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = window.CriptaMarkdown && ((s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));
  const date = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Borrador');
  const cover = (url) => (url ? `<img class="blog-cover" src="${esc(url)}" alt="" loading="lazy">` : '');
  const card = (p) => `<li><a href="blog.html?p=${encodeURIComponent(p.slug)}">${cover(p.cover)}<span class="blog-meta">${esc(date(p.publishedAt))} · ${esc(p.author)}</span><strong>${esc(p.title)}</strong>${p.excerpt ? `<span>${esc(p.excerpt)}</span>` : ''}</a></li>`;

  async function list(page) {
    const { posts, more } = await apiClient.get(`/blog?page=${page}`);
    if (page === 1) $('blog').innerHTML = posts.length ? '<ul class="blog-cards" id="cards"></ul>' : '<p class="blog-note">Todavía no hay entradas.</p>';
    $('cards')?.insertAdjacentHTML('beforeend', posts.map(card).join(''));
    $('moreBtn')?.remove();
    if (!more) return;
    $('blog').insertAdjacentHTML('beforeend', '<button type="button" class="btn-secondary" id="moreBtn">Ver más</button>');
    $('moreBtn').addEventListener('click', () => list(page + 1).catch(fail));
  }

  async function one(slug) {
    const p = await apiClient.get(`/blog/${encodeURIComponent(slug)}`);
    document.title = `${p.title} - La Cripta`;
    $('blogHero').hidden = true;
    $('blog').innerHTML = `<article class="blog-article">
        <a class="blog-back" href="blog.html">← Blog</a>
        <h1>${esc(p.title)}</h1>
        <p class="blog-meta">${esc(date(p.publishedAt))} · ${esc(p.author)}${p.published ? '' : ' · borrador'}${p.canEdit ? ` · <a href="blog-editor.html?p=${encodeURIComponent(p.slug)}">Editar</a>` : ''}</p>
        ${cover(p.cover)}
        <div class="blog-prose">${CriptaMarkdown.render(p.body, 2)}</div>
      </article>`;
  }

  function fail(e) {
    $('blog').innerHTML = `<p class="blog-note">${esc(e.status === 404 ? 'Esa entrada no existe.' : 'No se pudo cargar el blog. Probá de nuevo en un momento.')}</p>`;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const slug = new URLSearchParams(location.search).get('p');
    (slug ? one(slug) : list(1)).catch(fail);
    // El botón "Escribir" solo aparece para el staff (el backend igual lo valida)
    if (apiClient.isLoggedIn()) apiClient.getCurrentUser().then((r) => { $('blogWrite').hidden = !['DM', 'DM_AVANZADO', 'ADMIN'].includes((r.user || r).role); }).catch(() => {});
  });
})();
