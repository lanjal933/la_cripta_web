// pages/libros.html — Etapa 8 · Libros: los propios, los compartidos por enlace y los de una campaña.
// Los permisos se validan en el servidor; acá solo se muestran las acciones que corresponden.
(function () {
  const { esc, toast, confirm } = window.CriptaUI;
  const MD = (t) => (window.CriptaMarkdown ? window.CriptaMarkdown.render(t) : esc(t));
  const q = new URLSearchParams(location.search);
  const enc = encodeURIComponent;
  const SRD = [
    { code: 'srd51-reglas', title: 'SRD 5.1 · Razas, clases y subclases', hint: '9 razas, 12 clases y sus rasgos por nivel.' },
    { code: 'srd51-conjuros', title: 'SRD 5.1 · Conjuros', hint: 'Los 319 conjuros del SRD.' }
  ];
  const root = () => document.getElementById('bookRoot');
  const camp = (c) => `/campaigns/${enc(c)}/books`;

  // Un solo punto para errores: lo que falla se avisa y no se simula nada
  const run = async (btn, fn) => {
    if (btn) btn.disabled = true;
    try { await fn(); } catch (e) { toast(e?.message || 'No se pudo completar.', 'error'); } finally { if (btn) btn.disabled = false; }
  };
  const on = (sel, ev, fn) => root().querySelectorAll(sel).forEach((el) => el.addEventListener(ev, (e) => { e.preventDefault(); run(el.matches('form') ? el.querySelector('[type=submit]') : el, () => fn(el)); }));
  const link = (url, text) => (url && /^https:\/\//i.test(url) ? `<a class="camp-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : '');
  const meta = (b) => `<p class="camp-hint">De ${esc(b.author || '—')} · ${b.sections ?? b.chapters?.length ?? 0} capítulos${b.creatures != null ? ` · ${b.creatures} criaturas` : ''}${b.status === 'WITHDRAWN' ? ' · <strong>Retirado por la administración</strong>' : ''}</p>`;
  const dmCampaigns = async () => (await apiClient.get('/campaigns')).campaigns.filter((c) => c.isDm || ['DM', 'CO_DM'].includes(c.membership?.role));
  const campaignForm = (list) => (list.length ? `<form class="lib-row" data-addto><label for="libCamp">Sumar a la campaña</label><select id="libCamp" name="c">${list.map((c) => `<option value="${esc(c.shortId || c.id)}">${esc(c.name)}</option>`).join('')}</select><button type="submit" class="btn-primary">Sumar</button></form>` : '<p class="camp-hint">No dirigís ninguna campaña donde sumarlo.</p>');
  const bindAdd = (payload) => on('[data-addto]', 'submit', async (f) => { const c = f.elements.c.value; await apiClient.post(camp(c), payload); location.href = `libros.html?campana=${enc(c)}`; });
  const reading = (b) => `
    ${b.coverUrl && /^https:\/\//i.test(b.coverUrl) ? `<img class="lib-cover" src="${esc(b.coverUrl)}" alt="Portada de ${esc(b.title)}" referrerpolicy="no-referrer">` : ''}
    ${b.description ? `<div class="lib-chapter__body md">${MD(b.description)}</div>` : ''}
    ${link(b.refUrl, 'Enlace de consulta')}
    ${(b.chapters || []).map((s) => `<section class="camp-section"><h3 class="camp-h3">${esc(s.title)}</h3><div class="lib-chapter__body md">${MD(s.body)}</div></section>`).join('') || '<p class="camp-empty">Sin capítulos todavía.</p>'}
    ${b.creatureList?.length ? `<section class="camp-section"><h3 class="camp-h3">Criaturas</h3><ul>${b.creatureList.map((c) => `<li>${esc(c.name)} · VD ${esc(c.cr)}</li>`).join('')}</ul></section>` : ''}`;

  async function mine() {
    const { books, can } = await apiClient.books();
    root().innerHTML = `<div class="lib">
      ${can.contentTools ? `<section class="camp-section"><h2 class="camp-h2">Nuevo libro</h2><form class="lib-row" data-new><label for="libTitle">Título</label><input id="libTitle" name="title" required minlength="2" maxlength="120"><button type="submit" class="btn-primary">Crear</button></form></section>`
    : '<p class="camp-note">Crear libros requiere el rol DM CRIPTA AVANZADO. Podés sumar a tus campañas los que te compartan por enlace.</p>'}
      <section class="camp-section"><h2 class="camp-h2">Mis libros</h2>
      ${books.map((b) => `<article class="adm-review"><h3><a class="camp-link" href="libros.html?libro=${enc(b.id)}">${esc(b.title)}</a></h3>${meta(b)}</article>`).join('') || '<p class="camp-empty">Todavía no armaste ningún libro.</p>'}</section></div>`;
    on('[data-new]', 'submit', async (f) => { const r = await apiClient.post('/books', { title: f.elements.title.value }); location.href = `libros.html?libro=${enc(r.id)}`; });
  }

  async function editor(id) {
    const [b, lib, camps] = await Promise.all([apiClient.book(id), apiClient.books(), dmCampaigns()]);
    const edit = lib.can.contentTools;
    const share = b.shareCode ? `${location.origin}${location.pathname}?compartir=${enc(b.shareCode)}` : '';
    const chapter = (s = { title: '', body: '' }) => `<fieldset class="camp-fieldset" data-chapter><legend>Capítulo</legend><label>Título<input data-t maxlength="120" value="${esc(s.title)}"></label><label>Texto<textarea data-b rows="6" maxlength="20000">${esc(s.body)}</textarea></label><button type="button" class="camp-btn camp-btn--ghost" data-drop>Quitar capítulo</button></fieldset>`;
    root().innerHTML = `<div class="lib">
      <p><a class="camp-link" href="libros.html">← Mis libros</a></p>
      <h2 class="camp-h2">${esc(b.title)}</h2>${meta(b)}
      ${b.statusNote && b.status === 'WITHDRAWN' ? `<p class="camp-note">Motivo del retiro: ${esc(b.statusNote)}</p>` : ''}
      ${!edit ? `${reading(b)}<div data-entries></div>` : `
      <section class="camp-section"><form class="camp-form camp-form--wide" data-meta>
        <label>Título<input name="title" required minlength="2" maxlength="120" value="${esc(b.title)}"></label>
        <label>Descripción<textarea name="description" rows="3" maxlength="2000" placeholder="Admite Markdown: **negrita**, *cursiva*, listas, títulos, tablas…">${esc(b.description || '')}</textarea></label>
        <label>Portada (https)<input name="coverUrl" type="url" value="${esc(b.coverUrl || '')}"></label>
        <label>Enlace de consulta (https, no se importa nada)<input name="refUrl" type="url" value="${esc(b.refUrl || '')}"></label>
        <button type="submit" class="btn-primary">Guardar datos</button></form></section>
      <section class="camp-section"><h3 class="camp-h3">Capítulos</h3><div class="lib" data-chapters>${b.chapters.map(chapter).join('')}</div>
        <div class="lib-row"><button type="button" class="camp-btn" data-more>Agregar capítulo</button><button type="button" class="btn-primary" data-savech>Guardar capítulos</button></div></section>
      <section class="camp-section"><h3 class="camp-h3">Criaturas</h3>
        <ul>${b.creatureList.map((c) => `<li class="lib-row">${esc(c.name)} · VD ${esc(c.cr)} <button type="button" class="camp-btn camp-btn--ghost" data-rm="${esc(c.id)}">Quitar</button></li>`).join('') || '<li class="camp-empty">Sin criaturas.</li>'}</ul>
        <form class="lib-row" data-creature><label for="libCre">Copiar una criatura</label><select id="libCre" name="ref">${lib.creatureOptions.map((c) => `<option value="${esc(c.ref)}">${esc(c.name)} · VD ${esc(c.cr)}${c.mine ? ' (tuya)' : ''}</option>`).join('')}</select><button type="submit" class="camp-btn">Agregar</button></form>
        <p class="camp-hint">Las marcadas "(tuya)" son tus fichas. Para una criatura nueva, creala en la pestaña Criaturas de tu campaña y después copiala acá.</p></section>`}
      <section class="camp-section" data-entries></section>
      <section class="camp-section"><h3 class="camp-h3">Compartir y usar</h3>
        ${share ? `<label for="libShare">Enlace para compartir</label><input id="libShare" readonly value="${esc(share)}">` : '<p class="camp-hint">Es privado: no tiene enlace.</p>'}
        <div class="lib-row">${b.status === 'ACTIVE' ? `<button type="button" class="camp-btn" data-share>${share ? 'Cambiar enlace' : 'Crear enlace'}</button>` : ''}${share ? '<button type="button" class="camp-btn" data-copy>Copiar</button><button type="button" class="camp-btn camp-btn--ghost" data-unshare>Revocar enlace</button>' : ''}</div>
        ${b.status === 'ACTIVE' ? campaignForm(camps) : ''}</section>
      <p><button type="button" class="camp-btn camp-btn--ghost" data-delete>Borrar libro</button></p></div>`;
    const base = `/books/${enc(id)}`;
    if (edit) window.BookEntries.editor(root().querySelector('[data-entries]'), b, () => editor(id));
    else window.BookEntries.reading(root().querySelector('[data-entries]'), b, null);
    const done = async (msg) => { toast(msg); await editor(id); };
    const bindDrop = (el) => el.querySelector('[data-drop]').addEventListener('click', () => el.remove());
    root().querySelectorAll('[data-chapter]').forEach(bindDrop);
    on('[data-meta]', 'submit', async (f) => { await apiClient.request(base, { method: 'PATCH', body: JSON.stringify(Object.fromEntries(new FormData(f))) }); await done('Datos guardados.'); });
    on('[data-more]', 'click', () => { const box = root().querySelector('[data-chapters]'); box.insertAdjacentHTML('beforeend', chapter()); bindDrop(box.lastElementChild); });
    on('[data-savech]', 'click', async () => { await apiClient.put(`${base}/sections`, { sections: [...root().querySelectorAll('[data-chapter]')].map((el) => ({ title: el.querySelector('[data-t]').value, body: el.querySelector('[data-b]').value })) }); await done('Capítulos guardados.'); });
    on('[data-creature]', 'submit', async (f) => { await apiClient.post(`${base}/creatures`, { ref: f.elements.ref.value }); await done('Criatura copiada al libro.'); });
    on('[data-rm]', 'click', async (el) => { if (!(await confirm({ title: 'Quitar la criatura del libro', confirmLabel: 'Quitar', danger: true })).ok) return; await apiClient.delete(`${base}/creatures/${enc(el.dataset.rm)}`); await done('Criatura quitada.'); });
    on('[data-share]', 'click', async () => { await apiClient.post(`${base}/share`, {}); await done('Enlace listo.'); });
    on('[data-unshare]', 'click', async () => { await apiClient.delete(`${base}/share`); await done('Enlace revocado.'); });
    on('[data-copy]', 'click', async () => { await navigator.clipboard.writeText(share); toast('Enlace copiado.'); });
    on('[data-delete]', 'click', async () => { if (!(await confirm({ title: `Borrar «${b.title}»`, body: 'Se quita de todas las campañas.', confirmLabel: 'Borrar', danger: true })).ok) return; await apiClient.delete(base); location.href = 'libros.html'; });
    bindAdd({ bookId: id });
  }

  async function shared(code) {
    const [b, camps] = await Promise.all([apiClient.sharedBook(code), dmCampaigns()]);
    root().innerHTML = `<div class="lib"><section class="camp-section"><h2 class="camp-h2">${esc(b.title)}</h2>${meta(b)}${b.description ? `<div class="lib-chapter__body md">${MD(b.description)}</div>` : ''}${link(b.refUrl, 'Enlace de consulta')}${campaignForm(camps)}</section></div>`;
    bindAdd({ code });
  }

  async function campaign(c, open) {
    const d = await apiClient.get(camp(c));
    if (open) {
      const b = await apiClient.get(`${camp(c)}/${enc(open)}`);
      root().innerHTML = `<div class="lib"><p><a class="camp-link" href="libros.html?campana=${enc(c)}">← Libros de la campaña</a></p><h2 class="camp-h2">${esc(b.title)}</h2>${reading(b)}<div data-entries></div></div>`;
      window.BookEntries.reading(root().querySelector('[data-entries]'), b, { isDm: d.isDm, ref: c });
      return;
    }
    const own = d.isDm ? (await apiClient.books()).books.filter((b) => b.status === 'ACTIVE' && !d.books.some((x) => x.id === b.id)) : [];
    root().innerHTML = `<div class="lib"><p><a class="camp-link" href="campanas.html">← Campañas</a> · <a class="camp-link" href="libros.html">Mis libros</a></p>
      <h2 class="camp-h2">Libros de ${esc(d.campaign)}</h2>
      ${d.books.map((b) => `<article class="adm-review"><h3><a class="camp-link" href="libros.html?campana=${enc(c)}&ver=${enc(b.id)}">${esc(b.title)}</a></h3>${meta(b)}
        ${d.isDm ? `<div class="lib-row"><button type="button" class="camp-btn" data-vis="${esc(b.id)}" data-to="${!b.visibleToPlayers}">${b.visibleToPlayers ? 'Ocultar a jugadores' : 'Mostrar a jugadores'}</button><button type="button" class="camp-btn camp-btn--ghost" data-out="${esc(b.id)}">Sacar de la campaña</button></div>` : ''}</article>`).join('') || `<p class="camp-empty">${d.isDm ? 'Todavía no sumaste libros.' : 'El DM todavía no compartió libros.'}</p>`}
      ${own.length ? `<form class="lib-row" data-own><label for="libOwn">Sumar uno mío</label><select id="libOwn" name="b">${own.map((b) => `<option value="${esc(b.id)}">${esc(b.title)}</option>`).join('')}</select><button type="submit" class="btn-primary">Sumar</button></form>` : ''}
      ${d.isDm ? SRD.filter((x) => !d.books.some((b) => b.title === x.title)).map((x) => `<div class="lib-row"><button type="button" class="camp-btn" data-srd="${x.code}">Sumar «${esc(x.title)}»</button><span class="camp-hint">${esc(x.hint)}</span></div>`).join('') : ''}
      ${d.isDm ? '<form class="lib-row" data-code><label for="libCode">Sumar por enlace</label><input id="libCode" name="l" required placeholder="Pegá el enlace compartido"><button type="submit" class="camp-btn">Sumar</button></form>' : ''}</div>`;
    const redo = () => campaign(c);
    on('[data-vis]', 'click', async (el) => { await apiClient.request(`${camp(c)}/${enc(el.dataset.vis)}`, { method: 'PATCH', body: JSON.stringify({ visibleToPlayers: el.dataset.to === 'true' }) }); await redo(); });
    on('[data-out]', 'click', async (el) => { await apiClient.delete(`${camp(c)}/${enc(el.dataset.out)}`); await redo(); });
    on('[data-own]', 'submit', async (f) => { await apiClient.post(camp(c), { bookId: f.elements.b.value }); await redo(); });
    on('[data-srd]', 'click', async (el) => { el.disabled = true; await apiClient.post(camp(c), { code: el.dataset.srd }); await redo(); });
    on('[data-code]', 'submit', async (f) => { const v = f.elements.l.value.trim(); const code = v.includes('compartir=') ? decodeURIComponent(v.split('compartir=')[1].split('&')[0]) : v; await apiClient.post(camp(c), { code }); await redo(); });
  }

  async function init() {
    try {
      if (q.get('compartir')) await shared(q.get('compartir'));
      else if (q.get('campana')) await campaign(q.get('campana'), q.get('ver'));
      else if (q.get('libro')) await editor(q.get('libro'));
      else await mine();
    } catch (e) {
      root().innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(e?.message || 'No se pudo cargar. ¿Iniciaste sesión?')}</p>`;
    }
  }
  document.addEventListener('DOMContentLoaded', init);
})();
