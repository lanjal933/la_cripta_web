// Editor del blog (staff). Borradores y publicación; la vista previa usa el mismo render que la lectura.
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let posts = [], current = null, dirty = false, busy = false;
  let form;

  const WRAP = { b: ['**', '**', 'negrita'], i: ['*', '*', 'cursiva'], s: ['~~', '~~', 'tachado'], link: ['[', '](https://)', 'texto del enlace'], img: ['![', '](https://)', 'descripción de la imagen'] };
  const BLOCK = { h: '## Título', ul: '- Elemento\n- Elemento', task: '- [ ] Pendiente\n- [x] Hecho', quote: '> Cita', code: '```\ncódigo\n```', table: '| Columna | Columna |\n|---|---|\n| Dato | Dato |', hr: '---' };

  function insert(kind) {
    const ta = form.body;
    const { selectionStart: a, selectionEnd: b, value } = ta;
    const picked = value.slice(a, b);
    let text;
    if (WRAP[kind]) { const [l, r, hint] = WRAP[kind]; text = l + (picked || hint) + r; }
    else {
      const block = picked && ['h', 'ul', 'quote'].includes(kind)
        ? picked.split('\n').map((x) => ({ h: '## ', ul: '- ', quote: '> ' })[kind] + x).join('\n') : BLOCK[kind];
      text = `${a && !value.slice(0, a).endsWith('\n\n') ? '\n\n' : ''}${block}\n`;
    }
    ta.setRangeText(text, a, b, 'end');
    ta.focus();
    changed();
  }

  const preview = () => { $('preview').innerHTML = CriptaMarkdown.render(form.body.value, 2) || '<p class="blog-note">Acá ves cómo queda.</p>'; };
  function changed() { dirty = true; preview(); $('state').textContent = 'Cambios sin guardar'; }
  const canDiscard = () => !dirty || confirm('Hay cambios sin guardar. ¿Descartarlos?');

  function renderList() {
    $('myPosts').innerHTML = posts.map((p) => `<li><button type="button" data-id="${esc(p.id)}" aria-current="${p.id === current?.id}">${esc(p.title)}<small>${p.published ? 'Publicada' : 'Borrador'} · ${esc(p.author)}</small></button></li>`).join('');
  }

  function fill(post) {
    current = post;
    form.title.value = post?.title || '';
    form.excerpt.value = post?.excerpt || '';
    form.cover.value = post?.cover || '';
    form.body.value = post?.body || '';
    dirty = false;
    preview();
    $('state').innerHTML = !post ? 'Entrada nueva' : post.published ? `Publicada · <a href="blog.html?p=${encodeURIComponent(post.slug)}">verla</a>` : `Borrador · <a href="blog.html?p=${encodeURIComponent(post.slug)}">vista completa</a>`;
    document.querySelector('[data-save="draft"]').textContent = post?.published ? 'Pasar a borrador' : 'Guardar borrador';
    document.querySelector('[data-save="publish"]').textContent = post?.published ? 'Guardar cambios' : 'Publicar';
    $('deletePost').hidden = !post;
    renderList();
  }

  async function open(slug) { fill(await apiClient.get(`/blog/${encodeURIComponent(slug)}`)); }
  async function refresh() { posts = (await apiClient.get('/blog/manage')).posts; renderList(); }

  async function save(publish) {
    if (busy || !form.reportValidity()) return;
    busy = true;
    const data = { title: form.title.value, excerpt: form.excerpt.value, cover: form.cover.value, body: form.body.value, published: publish };
    try {
      const post = current ? await apiClient.put(`/blog/${encodeURIComponent(current.id)}`, data) : await apiClient.post('/blog', data);
      fill(post);
      await refresh();
      CriptaUI.toast(publish ? 'Publicada' : 'Borrador guardado');
    } catch (e) {
      CriptaUI.toast(e.message, 'error');
    } finally { busy = false; }
  }

  async function remove() {
    if (!current || !confirm(`¿Borrar «${current.title}»? No se puede deshacer desde la web.`)) return;
    try {
      await apiClient.delete(`/blog/${encodeURIComponent(current.id)}`);
      fill(null);
      await refresh();
    } catch (e) { CriptaUI.toast(e.message, 'error'); }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    form = $('postForm');
    if (!apiClient.isLoggedIn()) { $('status').textContent = 'Iniciá sesión para escribir en el blog.'; return; }
    try {
      await refresh(); // 403 si no es staff
      $('status').hidden = true;
      $('editor').hidden = false;
      fill(null);
      const slug = new URLSearchParams(location.search).get('p');
      if (slug) await open(slug);
    } catch (e) {
      $('status').textContent = e.status === 403 ? 'Solo el staff puede escribir en el blog.' : 'No se pudo cargar el editor. Probá de nuevo en un momento.';
      return;
    }
    form.addEventListener('input', changed);
    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('click', (e) => {
      const md = e.target.closest('[data-md]');
      if (md) return insert(md.dataset.md);
      const s = e.target.closest('[data-save]');
      if (s) return save(s.dataset.save === 'publish');
    });
    $('deletePost').addEventListener('click', remove);
    $('newPost').addEventListener('click', () => { if (canDiscard()) fill(null); });
    $('myPosts').addEventListener('click', (e) => {
      const b = e.target.closest('[data-id]');
      if (b && canDiscard()) open(posts.find((p) => p.id === b.dataset.id).slug).catch((err) => CriptaUI.toast(err.message, 'error'));
    });
    window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  });
})();
