// Editor de la enciclopedia (staff, o DMs de la comunidad con ?c=). La vista previa usa el mismo render que la lectura.
(function () {
  const $ = (id) => document.getElementById(id);
  const { KINDS, kind, com, url, render, template, esc } = window.CriptaWiki;
  let articles = [], current = null, dirty = false, busy = false, suggested = '';
  let form;

  const WRAP = { b: ['**', '**', 'negrita'], i: ['*', '*', 'cursiva'], s: ['~~', '~~', 'tachado'], wiki: ['[[', ']]', 'Título del artículo'], link: ['[', '](https://)', 'texto del enlace'], img: ['![', '](https://)', 'descripción de la imagen'] };
  const BLOCK = { h: '## Título', ul: '- Elemento\n- Elemento', task: '- [ ] Pendiente\n- [x] Hecho', quote: '> Cita', code: '```\ncódigo\n```', table: '| Columna | Columna |\n|---|---|\n| Dato | Dato |', hr: '---' };

  function insert(tool) {
    const ta = form.body;
    const { selectionStart: a, selectionEnd: b, value } = ta;
    const picked = value.slice(a, b);
    let text;
    if (WRAP[tool]) { const [l, r, hint] = WRAP[tool]; text = l + (picked || hint) + r; }
    else {
      const block = picked && ['h', 'ul', 'quote'].includes(tool)
        ? picked.split('\n').map((x) => ({ h: '## ', ul: '- ', quote: '> ' })[tool] + x).join('\n') : BLOCK[tool];
      text = `${a && !value.slice(0, a).endsWith('\n\n') ? '\n\n' : ''}${block}\n`;
    }
    ta.setRangeText(text, a, b, 'end');
    ta.focus();
    changed();
  }

  /** Las secciones típicas del tipo, al final de lo ya escrito. */
  function addTemplate() {
    const ta = form.body;
    const gap = ta.value && !ta.value.endsWith('\n\n') ? '\n\n' : '';
    ta.setRangeText(gap + template(form.kind.value), ta.value.length, ta.value.length, 'end');
    ta.focus();
    changed();
  }

  // Los artículos que ya existen, para enlazarlos sin escribir el título
  function linkOptions() {
    $('linkPick').innerHTML = '<option value="">Enlazar artículo…</option>' + articles.filter((a) => a.id !== current?.id).map((a) => `<option value="${esc(a.title)}">${esc(a.title)}</option>`).join('');
  }

  const preview = () => { $('preview').innerHTML = render(form.body.value, articles, false) || '<p class="blog-note">Acá ves cómo queda.</p>'; };
  function changed() { dirty = true; preview(); $('state').textContent = 'Cambios sin guardar'; }
  const canDiscard = () => !dirty || confirm('Hay cambios sin guardar. ¿Descartarlos?');

  function renderList() {
    $('myPosts').innerHTML = articles.filter((a) => a.canEdit).map((a) => `<li><button type="button" data-id="${esc(a.id)}" aria-current="${a.id === current?.id}">${esc(a.title)}<small>${esc(kind(a.kind)[1])}${a.published ? '' : ' · borrador'}</small></button></li>`).join('');
  }

  // Al elegir tipo en un artículo nuevo, la ficha de datos se ofrece con las preguntas típicas
  function suggest() {
    if (current || (form.facts.value && form.facts.value !== suggested)) return;
    suggested = kind(form.kind.value)[3].map((k) => `${k}: `).join('\n');
    form.facts.value = suggested;
  }

  function fill(post, title = '') {
    current = post;
    form.title.value = post?.title || title;
    form.kind.value = post?.kind || 'LUGAR';
    form.parentId.innerHTML = '<option value="">(Nada)</option>' + articles.filter((a) => a.id !== post?.id).map((a) => `<option value="${esc(a.id)}">${esc(a.title)}</option>`).join('');
    form.parentId.value = post?.parentId || '';
    form.year.value = post?.year ?? '';
    form.excerpt.value = post?.excerpt || '';
    form.cover.value = post?.cover || '';
    form.body.value = post?.body || '';
    form.secret.value = post?.secret || '';
    form.facts.value = (post?.facts || []).map(([k, v]) => `${k}: ${v}`).join('\n');
    suggest();
    dirty = false;
    preview();
    const see = post ? `<a href="${esc(url('blog.html', { p: post.slug }))}">${post.published ? 'verlo' : 'vista completa'}</a>` : '';
    $('state').innerHTML = !post ? 'Artículo nuevo' : `${post.published ? 'Publicado' : 'Borrador'} · ${see}`;
    document.querySelector('[data-save="draft"]').textContent = post?.published ? 'Pasar a borrador' : 'Guardar borrador';
    document.querySelector('[data-save="publish"]').textContent = post?.published ? 'Guardar cambios' : 'Publicar';
    $('deletePost').hidden = !post;
    renderList();
    linkOptions();
  }

  async function open(slug) { fill(await apiClient.get(`/blog/${encodeURIComponent(slug)}`)); }
  async function refresh() {
    const index = await apiClient.get(`/blog/index${com ? `?community=${encodeURIComponent(com)}` : ''}`);
    articles = index.articles;
    renderList();
    return index;
  }

  async function save(publish) {
    if (busy || !form.reportValidity()) return;
    busy = true;
    const data = {
      ...(com ? { community: com } : {}), title: form.title.value, kind: form.kind.value, parentId: form.parentId.value, year: form.year.value,
      excerpt: form.excerpt.value, cover: form.cover.value, body: form.body.value, secret: form.secret.value, published: publish,
      // «Clave: valor», una por línea; las que quedan sin valor no se guardan
      facts: form.facts.value.split('\n').map((l) => { const i = l.indexOf(':'); return i < 1 ? null : [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }).filter((f) => f && f[0] && f[1])
    };
    try {
      const post = current ? await apiClient.put(`/blog/${encodeURIComponent(current.id)}`, data) : await apiClient.post('/blog', data);
      await refresh();
      fill(post);
      CriptaUI.toast(publish ? 'Publicado' : 'Borrador guardado');
    } catch (e) {
      CriptaUI.toast(e.message, 'error');
    } finally { busy = false; }
  }

  async function remove() {
    if (!current || !confirm(`¿Borrar «${current.title}»? No se puede deshacer desde la web.`)) return;
    try {
      await apiClient.delete(`/blog/${encodeURIComponent(current.id)}`);
      await refresh();
      fill(null);
    } catch (e) { CriptaUI.toast(e.message, 'error'); }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    form = $('postForm');
    $('seeAll').href = url('blog.html');
    form.kind.innerHTML = KINDS.map(([k, one]) => `<option value="${k}">${one}</option>`).join('');
    if (!apiClient.isLoggedIn()) { $('status').textContent = 'Iniciá sesión para escribir.'; return; }
    const params = new URLSearchParams(location.search);
    try {
      const index = await refresh();
      if (!index.canWrite) { $('status').textContent = com ? 'Solo los DMs de la comunidad pueden escribir en su enciclopedia.' : 'Solo el staff puede escribir en la enciclopedia.'; return; }
      $('status').hidden = true;
      $('editor').hidden = false;
      fill(null, params.get('nuevo') || '');
      if (params.get('p')) await open(params.get('p'));
    } catch (e) {
      $('status').textContent = e.status === 404 ? 'Ese mundo no existe o no tenés acceso.' : 'No se pudo cargar el editor. Probá de nuevo en un momento.';
      return;
    }
    form.addEventListener('input', changed);
    form.kind.addEventListener('change', suggest);
    $('tplBtn').addEventListener('click', addTemplate);
    $('linkPick').addEventListener('change', (e) => {
      const title = e.target.value;
      if (!title) return;
      const { selectionStart: a, selectionEnd: b, value } = form.body;
      const picked = value.slice(a, b);
      form.body.setRangeText(picked ? `[[${title}|${picked}]]` : `[[${title}]]`, a, b, 'end');
      e.target.value = '';
      form.body.focus();
      changed();
    });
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
      if (b && canDiscard()) open(articles.find((a) => a.id === b.dataset.id).slug).catch((err) => CriptaUI.toast(err.message, 'error'));
    });
    window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  });
})();
