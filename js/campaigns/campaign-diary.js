// Etapa 4 · Diario de campaña (pages/campanas.html?c=…&s=diario).
// Personal (solo el autor), compartido (participantes) y registro oficial (DM). Línea temporal con filtros.
// Quién ve y quién edita lo decide el servidor (server/lib/campaignDiary.js); acá solo se muestra.
(function () {
  const A = window.CampaignsApi;
  const { esc, toast, confirm } = window.CriptaUI;
  const MD = (t) => (window.CriptaMarkdown ? window.CriptaMarkdown.render(t) : esc(t));

  const KIND_ICON = { PERSONAL: '🔒', COMPARTIDO: '👥', OFICIAL: '📜' };
  const KIND_HINT = {
    PERSONAL: 'Solo vos la ves.',
    COMPARTIDO: 'La ven todos los participantes de la campaña.',
    OFICIAL: 'Registro oficial: lo ven todos y los jugadores no lo pueden editar.'
  };
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const dayLabel = (iso) => {
    const t = new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  const errText = (e) => e?.message || 'Algo salió mal.';

  function render(box, ref) {
    const st = { filters: {}, data: null };

    box.innerHTML = `
      <section class="camp-section dia">
        <div class="dia__head">
          <h2 class="camp-h2">Diario de campaña</h2>
          <button class="btn-primary" type="button" data-new>Escribir entrada</button>
        </div>
        <p class="camp-note" data-privacy></p>
        <form class="dia-filters" aria-label="Filtrar la línea temporal">
          <label>Desde<input type="date" name="from"></label>
          <label>Hasta<input type="date" name="to"></label>
          <label>Tipo<select name="kind"><option value="">Todos</option></select></label>
          <label>Autor<select name="author"><option value="">Todos</option></select></label>
          <label>Etiqueta<select name="tag"><option value="">Todas</option></select></label>
          <label>Personaje<select name="character"><option value="">Todos</option></select></label>
          <button class="camp-btn camp-btn--ghost" type="reset">Limpiar</button>
        </form>
        <div class="dia-line" aria-live="polite"></div>
      </section>
      <dialog class="mesa-dlg mesa-dlg--wide dia-dlg" aria-labelledby="diaDlgTitle">
        <form method="dialog" class="dia-form">
          <div class="mesa-dlg__head"><h2 id="diaDlgTitle">Nueva entrada</h2><button class="mesa-dlg__x" type="button" data-close aria-label="Cerrar">✕</button></div>
          <div class="mesa-dlg__body">
            <label>Título<input name="title" required minlength="2" maxlength="120"></label>
            <div class="dia-form__row">
              <label>Fecha<input name="date" type="date" required></label>
              <label>Hora <span class="camp-hint">(opcional)</span><input name="time" type="time"></label>
              <label>Visibilidad<select name="kind"></select></label>
            </div>
            <p class="camp-note" data-kind-hint></p>
            <label>Contenido<textarea name="body" rows="8" required maxlength="20000" placeholder="Admite Markdown: **negrita**, *cursiva*, listas, títulos, tablas…"></textarea></label>
            <div class="dia-form__row">
              <label>Lugar <span class="camp-hint">(opcional)</span><input name="place" maxlength="120" placeholder="Ej.: Puente viejo"></label>
              <label>Etiquetas <span class="camp-hint">(separadas por coma)</span><input name="tags" maxlength="400" placeholder="misión, pista"></label>
            </div>
            <fieldset class="dia-chars"><legend>Personajes relacionados</legend><div data-chars></div></fieldset>
            <p class="res__err" data-err role="alert"></p>
            <div class="dia-form__actions">
              <button class="camp-btn camp-btn--ghost" type="button" data-close>Cancelar</button>
              <button class="btn-primary" type="submit">Guardar</button>
            </div>
          </div>
        </form>
      </dialog>`;

    const $ = (sel) => box.querySelector(sel);
    const form = $('.dia-filters');
    const dlg = $('.dia-dlg');
    const ef = $('.dia-form');
    let editing = null;

    function fillFilters(f) {
      const opts = (sel, list, cur) => {
        const first = sel.options[0].outerHTML;
        sel.innerHTML = first + list.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');
      };
      opts(form.kind, Object.entries(f.kinds), st.filters.kind);
      opts(form.author, f.authors.map((a) => [a.id, a.username]), st.filters.author);
      opts(form.tag, f.tags.map((t) => [t, `#${t}`]), st.filters.tag);
      opts(form.character, f.characters.map((c) => [c.linkId, c.name]), st.filters.character);
    }

    function entryHtml(e) {
      return `
        <article class="dia-entry dia-entry--${e.kind.toLowerCase()}" aria-labelledby="dia-${e.id}">
          <header class="dia-entry__head">
            <h3 class="dia-entry__title" id="dia-${e.id}">${esc(e.title)}</h3>
            <span class="dia-kind" title="${esc(KIND_HINT[e.kind])}"><span aria-hidden="true">${KIND_ICON[e.kind]}</span> ${esc(e.kindLabel)}</span>
          </header>
          <p class="dia-entry__meta">${e.time ? `${esc(e.time)} · ` : ''}${esc(e.author.username)}${e.place ? ` · 📍 ${esc(e.place)}` : ''}</p>
          <div class="dia-entry__body md">${MD(e.body)}</div>
          ${e.characters.length || e.tags.length ? `<p class="dia-entry__links">
            ${e.characters.map((c) => `<button class="dia-chip dia-chip--pj" type="button" data-f-character="${esc(c.linkId)}" title="Ver las entradas de ${esc(c.name)}">${esc(c.name)}</button>`).join('')}
            ${e.tags.map((t) => `<button class="dia-chip" type="button" data-f-tag="${esc(t)}" title="Filtrar por #${esc(t)}">#${esc(t)}</button>`).join('')}
          </p>` : ''}
          ${e.canEdit ? `<p class="dia-entry__actions"><button class="camp-btn camp-btn--ghost" type="button" data-edit="${e.id}">Editar</button><button class="camp-btn camp-btn--ghost" type="button" data-del="${e.id}">Borrar</button></p>` : ''}
        </article>`;
    }

    function renderLine() {
      const d = st.data;
      const line = $('.dia-line');
      const filtered = Object.values(st.filters).some(Boolean);
      if (!d.entries.length) {
        line.innerHTML = `<p class="camp-empty">${filtered ? 'Ninguna entrada coincide con los filtros.' : 'Todavía no hay entradas. Contá lo que pasó en la última sesión.'}</p>`;
        return;
      }
      const days = [];
      for (const e of d.entries) {
        if (!days.length || days[days.length - 1].date !== e.date) days.push({ date: e.date, list: [] });
        days[days.length - 1].list.push(e);
      }
      line.innerHTML = `<ol class="dia-days">${days.map((g) => `
        <li class="dia-day">
          <h3 class="dia-day__date"><time datetime="${g.date}">${esc(dayLabel(g.date))}</time></h3>
          ${g.list.map(entryHtml).join('')}
        </li>`).join('')}</ol>`;
    }

    async function load() {
      $('.dia-line').innerHTML = '<p class="camp-empty" role="status">Cargando…</p>';
      try { st.data = await A.diary(ref, st.filters); }
      catch (e) { $('.dia-line').innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</p>`; return; }
      fillFilters(st.data.filters);
      $('[data-privacy]').textContent = st.data.personalToDm
        ? 'En esta campaña el DM puede leer los diarios personales.'
        : 'Tu diario personal solo lo ves vos; el DM ve el compartido y el registro oficial.';
      renderLine();
    }

    function openForm(entry) {
      editing = entry || null;
      $('#diaDlgTitle').textContent = entry ? 'Editar entrada' : 'Nueva entrada';
      ef.kind.innerHTML = st.data.canWrite.map((k) => `<option value="${k}">${KIND_ICON[k]} ${esc(st.data.filters.kinds[k])}</option>`).join('');
      // Una entrada oficial ya publicada se edita como oficial
      if (entry && !st.data.canWrite.includes(entry.kind)) ef.kind.innerHTML = `<option value="${entry.kind}">${esc(entry.kindLabel)}</option>`;
      ef.title.value = entry?.title || '';
      ef.date.value = entry?.date || today();
      ef.time.value = entry?.time || '';
      ef.kind.value = entry?.kind || 'PERSONAL';
      ef.body.value = entry?.body || '';
      ef.place.value = entry?.place || '';
      ef.tags.value = (entry?.tags || []).join(', ');
      const sel = new Set((entry?.characters || []).map((c) => c.linkId));
      $('[data-chars]').innerHTML = st.data.filters.characters.length
        ? st.data.filters.characters.map((c) => `<label class="condd__opt"><input type="checkbox" name="characterIds" value="${esc(c.linkId)}" ${sel.has(c.linkId) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')
        : '<p class="camp-note">No hay personajes aprobados en la campaña.</p>';
      $('[data-err]').textContent = '';
      kindHint();
      dlg.showModal();
      ef.title.focus();
    }
    const kindHint = () => { $('[data-kind-hint]').textContent = KIND_HINT[ef.kind.value] || ''; };
    ef.kind.addEventListener('change', kindHint);

    ef.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.submitter;
      const f = new FormData(ef);
      const payload = {
        title: f.get('title'), date: f.get('date'), time: f.get('time') || '', kind: f.get('kind'), body: f.get('body'),
        place: f.get('place') || '', tags: f.get('tags') || '', characterIds: f.getAll('characterIds')
      };
      btn.disabled = true;
      try {
        if (editing) await A.diaryUpdate(ref, editing.id, payload);
        else await A.diaryCreate(ref, payload);
        dlg.close();
        toast(editing ? 'Entrada actualizada.' : 'Entrada guardada.');
        await load();
      } catch (err) { $('[data-err]').textContent = errText(err); }
      finally { btn.disabled = false; }
    });

    box.addEventListener('click', async (e) => {
      if (e.target.closest('[data-close]')) return dlg.close();
      if (e.target.closest('[data-new]')) return st.data && openForm(null);
      const ch = e.target.closest('[data-f-character], [data-f-tag]');
      if (ch) {
        if (ch.dataset.fCharacter) st.filters.character = ch.dataset.fCharacter;
        if (ch.dataset.fTag) st.filters.tag = ch.dataset.fTag;
        return load();
      }
      const ed = e.target.closest('[data-edit]');
      if (ed) return openForm(st.data.entries.find((x) => x.id === ed.dataset.edit));
      const del = e.target.closest('[data-del]');
      if (del) {
        const entry = st.data.entries.find((x) => x.id === del.dataset.del);
        const ok = await confirm({ title: 'Borrar entrada', body: `«${entry.title}» deja de verse en el diario.`, confirmLabel: 'Borrar', danger: true });
        if (!ok.ok) return;
        del.disabled = true;
        try { await A.diaryDelete(ref, entry.id); toast('Entrada borrada.'); await load(); }
        catch (err) { toast(errText(err), 'error'); del.disabled = false; }
      }
    });
    form.addEventListener('change', () => {
      const f = new FormData(form);
      st.filters = Object.fromEntries(['from', 'to', 'kind', 'author', 'tag', 'character'].map((k) => [k, f.get(k) || '']));
      load();
    });
    form.addEventListener('reset', () => { st.filters = {}; setTimeout(load, 0); });

    load();
    return { reload: load };
  }

  window.CampaignDiary = { render };
})();
