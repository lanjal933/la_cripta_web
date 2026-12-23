// Diálogos para la mesa: con markdown, guardados y en varios estilos.
(function () {
  const { esc, toast } = window.BoardUI;
  const $ = (id) => document.getElementById(id);
  const STYLES = [['bottom', 'Caja de juego (abajo)'], ['center', 'Escena (centro, fondo oscuro)'], ['banner', 'Narrador (arriba)'], ['side', 'Panel lateral'], ['letter', 'Carta o pergamino']];
  const md = (text) => (window.CriptaMarkdown ? window.CriptaMarkdown.render(text, 3) : esc(text));
  let api, shown = '', gone = '', timer = 0, finish = null, draft = null;

  // ─────────────── En pantalla ───────────────

  /** Escribe de a poco el HTML ya armado, sin romper las etiquetas. */
  function typewrite(box) {
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    const parts = [];
    while (walker.nextNode()) parts.push([walker.currentNode, walker.currentNode.data]);
    parts.forEach(([node]) => { node.data = ''; });
    let i = 0, n = 0;
    finish = () => { clearTimeout(timer); finish = null; parts.forEach(([node, text]) => { node.data = text; }); };
    const step = () => {
      if (i >= parts.length) { finish = null; return; }
      const [node, text] = parts[i];
      n += 3;
      node.data = text.slice(0, n);
      if (n >= text.length) { i += 1; n = 0; }
      timer = setTimeout(step, 22);
    };
    step();
  }

  function render() {
    const box = $('dialog');
    const d = api.view().dialog;
    const key = d ? `${d.id}:${d.at}` : '';
    if (!d || key === gone) { box.hidden = true; document.body.classList.remove('dialog-center'); clearTimeout(timer); shown = ''; return; }
    const fresh = key !== shown;
    // Si el cartel no cambió solo hace falta completar el retrato cuando termina de cargar
    const face = d.img && window.BoardRender.img(d.img, () => api.redraw());
    if (!fresh) { const img = box.querySelector('img.dialog__face'); if (img && face && img.getAttribute('src') !== face.src) img.src = face.src; return; }
    shown = key;
    clearTimeout(timer);
    const style = STYLES.some(([id]) => id === d.style) ? d.style : 'bottom';
    box.className = `dialog dialog--${style}`;
    document.body.classList.toggle('dialog-center', style === 'center');
    box.innerHTML = `${d.img ? `<img class="dialog__face" src="${esc(face?.src || (d.img.startsWith('https') ? d.img : ''))}" alt="" referrerpolicy="no-referrer">` : ''}
      <div class="dialog__body">${d.name ? `<h3>${esc(d.name)}</h3>` : ''}<div class="md" aria-live="polite">${md(d.text)}</div>
      <div class="btns"><button type="button" class="btn" data-dialog="hide">Ocultar para mí</button>${api.dm() ? `<button type="button" class="btn" data-do="dclose">Cerrar para todos</button><button type="button" class="btn btn--main" data-do="dnext">${d.more ? `Siguiente (${d.more})` : 'Terminar'}</button>` : ''}</div></div>`;
    box.hidden = false;
    if (d.typing !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches) typewrite(box.querySelector('.md'));
  }

  // ─────────────── Guardados y editor ───────────────

  const cards = (text) => text.split(/^[ \t]*---[ \t]*$/m).map((s) => s.trim()).filter(Boolean);
  const showOp = (d) => ({ t: 'dialog.show', name: d.name, img: d.img, style: d.style, typing: d.typing, lines: cards(d.text) });

  function open() {
    const modal = $('modal');
    const saved = api.view().saved || [];
    modal.onclose = null;
    modal.innerHTML = `<form method="dialog"><h2>Diálogos</h2>
      <ul class="saved">${saved.map((d) => `<li><span><b>${esc(d.title)}</b><small>${esc(STYLES.find(([id]) => id === d.style)?.[1] || '')}</small></span>
        <button type="button" class="btn btn--main" data-act="show" data-id="${esc(d.id)}">Mostrar</button><button type="button" class="btn" data-act="edit" data-id="${esc(d.id)}">Editar</button><button type="button" class="btn btn--danger" data-act="del" data-id="${esc(d.id)}" aria-label="Borrar ${esc(d.title)}">✕</button></li>`).join('') || '<li><span><small>Todavía no guardaste ninguno.</small></span></li>'}</ul>
      <div class="btns"><button type="button" class="btn btn--main" data-act="new">Nuevo diálogo</button><button class="btn">Cerrar</button></div></form>`;
    if (!modal.open) modal.showModal();
    modal.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const item = saved.find((d) => d.id === b.dataset.id);
      if (b.dataset.act === 'new') return edit(draft || { title: '', name: '', img: '', text: '', style: 'bottom', typing: true });
      if (b.dataset.act === 'edit') return edit({ ...item });
      if (b.dataset.act === 'show') { modal.close(); return api.send(showOp(item)); }
      if (await api.send({ t: 'dialog.delete', id: item.id })) { toast('Borrado. Ctrl+Z lo recupera.'); open(); }
    }));
  }

  function edit(d) {
    const modal = $('modal');
    modal.innerHTML = `<form method="dialog" class="editor"><h2>${d.id ? 'Editar diálogo' : 'Nuevo diálogo'}</h2>
      <label class="field">Título (solo para encontrarlo)<input name="title" maxlength="60" value="${esc(d.title)}"></label>
      <div class="grid2"><label class="field">Quién habla<input name="name" maxlength="60" value="${esc(d.name)}"></label><label class="field">Forma de mostrarlo<select name="style">${STYLES.map(([id, n]) => `<option value="${id}"${id === d.style ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <label class="field">Retrato (enlace https, opcional)<input name="img" value="${esc(d.img)}"></label>
      <div class="md-bar" role="toolbar" aria-label="Formato"><button type="button" class="btn" data-md="b" title="Negrita (Ctrl+B)"><b>N</b></button><button type="button" class="btn" data-md="i" title="Cursiva (Ctrl+I)"><i>C</i></button><button type="button" class="btn" data-md="k" title="Enlace (Ctrl+K)">Enlace</button></div>
      <label class="field">Texto (markdown). Una línea con --- empieza otro cartel.<textarea name="text" rows="6" maxlength="8000">${esc(d.text)}</textarea></label>
      <label class="check"><input type="checkbox" name="typing"${d.typing !== false ? ' checked' : ''}> Escribirlo de a poco</label>
      <div class="md preview" aria-label="Vista previa"></div>
      <div class="btns"><button type="button" class="btn btn--main" data-act="show">Mostrar</button><button type="button" class="btn" data-act="save">Guardar</button><button type="button" class="btn" data-act="both">Guardar y mostrar</button><button type="button" class="btn" data-act="back">Volver</button></div></form>`;
    const form = modal.querySelector('form'), area = form.elements.text, preview = form.querySelector('.preview');
    const read = () => ({ id: d.id, title: form.elements.title.value.trim(), name: form.elements.name.value.trim(), img: form.elements.img.value.trim(), style: form.elements.style.value, typing: form.elements.typing.checked, text: area.value.trim() });
    const paint = () => { preview.innerHTML = cards(area.value).map((c) => `<div>${md(c)}</div>`).join('') || '<div><small>Acá ves cómo queda.</small></div>'; if (!d.id) draft = read(); };
    form.addEventListener('input', paint);
    form.addEventListener('submit', (e) => e.preventDefault()); // Enter en un campo no cierra el editor
    form.querySelectorAll('[data-md]').forEach((b) => b.addEventListener('click', () => {
      area.focus();
      area.dispatchEvent(new KeyboardEvent('keydown', { key: b.dataset.md, ctrlKey: true, bubbles: true }));
      paint();
    }));
    form.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const act = b.dataset.act, v = read();
      if (act === 'back') return open();
      if (!v.text) return toast('Escribí el texto del diálogo.');
      if (act !== 'show') {
        const res = await api.send({ t: 'dialog.save', ...v });
        if (!res) return;
        d.id = res.saved; draft = null; toast('Diálogo guardado.');
      }
      if (act !== 'save') { if (await api.send(showOp(v))) { draft = null; modal.close(); } }
    }));
    paint();
  }

  window.BoardDialogs = {
    init(options) {
      api = options;
      $('dialog').addEventListener('click', (e) => {
        if (e.target.closest('[data-dialog="hide"]')) { gone = shown; return render(); }
        if (!e.target.closest('button, a') && finish) finish(); // un toque completa el texto
      });
    },
    render, open, md
  };
})();
