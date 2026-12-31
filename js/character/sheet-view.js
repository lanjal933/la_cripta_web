// Ficha de personaje: pages/ficha.html?pj=CR-XXXXXX
// Pestañas: Estadísticas, Trasfondo, Rasgos, Equipo, Hechizos (solo si lanza conjuros), Compañeros y Acciones.
// Todo lo derivado (modificadores, CA, PG, CD, ataques) lo calcula CriptaSheet.deriveSheet,
// el mismo módulo que usa el backend para validar.
(function () {
  const { esc, statusBadge, modeBadge, toast } = CriptaUI;
  const R = window.CriptaSheet;
  const C = window.CriptaCatalog;
  const SP = window.CriptaSpells;
  const SD = (window.CriptaSpellDetails && window.CriptaSpellDetails.DETAILS) || {};
  const BOOKS = window.CriptaBooks || null;
  let enabledBooks = null; // libros activos; null = se muestra todo
  // Conjuros de libros apagados no se ofrecen (los que ya tiene la ficha se siguen viendo)
  const spellBookOk = (s) => !BOOKS || !enabledBooks || BOOKS.allowed('spell', s, enabledBooks);
  const MD = window.CriptaMarkdown;
  const ICONS = window.CriptaItemIcons;
  const $ = (id) => document.getElementById(id);
  const sign = R.signed;
  const Panteon = window.CriptaPantheon;
  const feet = (ft) => `${ft} pies`;
  const md = (text) => MD.render(text);

  const ALL_TABS = ['estadisticas', 'trasfondo', 'rasgos', 'equipo', 'hechizos', 'companeros', 'acciones'];
  let TABS = ALL_TABS.slice();
  const SEAL = { APROBADO: '', PENDIENTE: 'pending', BORRADOR: 'draft', SIN_APROBAR: 'draft', ARCHIVADO: 'struck', SUSPENDIDO: 'suspended' };
  const TIME = { action: '1 acción', bonus: '1 acción adicional', reaction: '1 reacción', minute: '1 minuto', '10min': '10 minutos', hour: '1 hora' };
  const KIND = { familiar: 'Familiar', mascota: 'Mascota', montura: 'Montura' };

  let character = null;
  let d = null;
  let inventory = null; // respuesta de /characters/:ref/inventory (null mientras carga, false si falló)
  let effects = [];
  const shareParam = new URLSearchParams(location.search).get('compartido');
  const shared = !!shareParam; // vista pública de solo lectura     // conjuros activos que cambian la CA (se guardan en este navegador)

  // ─────────────── Permisos de edición ───────────────
  const editable = () => character.editable || {};
  const canEditSheet = () => !!editable().fields?.includes('sheet');            // narrativa y equipado
  const canEditBuild = () => canEditSheet() && !editable().narrativeOnly;        // la ficha completa
  const controlled = (m) => m === 'CRIPTA' || m === 'COMUNIDAD';
  const canEditItems = () => canEditBuild() && !controlled(character.mode);      // objetos propios: solo modo libre
  const canPrepare = () => canEditSheet() && !shared;                           // también con el personaje aprobado

  // ─────────────── Derivar y guardar ───────────────
  const fxKey = () => `ficha-efectos:${character.shortId}`;
  function loadEffects() { try { effects = JSON.parse(localStorage.getItem(fxKey())) || []; } catch { effects = []; } }
  function invForDerive() {
    if (!inventory) return [];
    return (inventory.entries || []).map((en) => {
      const it = en.item || {};
      return { id: en.id, name: it.name || it.slug, slug: it.slug, icon: it.icon, type: it.type, rarity: it.rarity, qty: en.quantity || 1, weight: it.weight, description: it.description, properties: it.properties, value: it.value };
    });
  }
  function derive() {
    d = R.deriveSheet(character, { inventory: invForDerive(), effects });
    const title = Panteon.of(character);
    if (title && typeof d.speed === 'number') d.speed += title.speed;
    if (d.traits) d.traits.pantheon = Panteon.traits(title?.id); // las fichas viejas no traen rasgos
  }

  /** Guarda parte de la ficha. Con el personaje aprobado el backend solo acepta narrativa y equipado. */
  async function saveSheet(patch, extra = {}) {
    const sheet = editable().narrativeOnly ? patch : { ...character.sheet, ...patch };
    const updated = await apiClient.updateCharacter(character.shortId, { sheet, ...extra });
    character = { ...character, ...updated, editable: character.editable };
    derive();
  }

  // ─────────────── Tiradas ───────────────
  const rollLog = [];
  const randInt = (n) => 1 + Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * n);

  /** Tira una expresión simple: "d20+5", "1d8+3", "2d6", "7". */
  function roll(label, expr) {
    const m = String(expr).replace(/\s/g, '').match(/^(\d*)d(\d+)([+-]\d+)?$/i);
    let total, detail;
    if (!m) {
      total = Number(expr) || 0;
      detail = String(total);
    } else {
      const n = Number(m[1] || 1), sides = Number(m[2]), bonus = Number(m[3] || 0);
      const dice = Array.from({ length: n }, () => randInt(sides));
      total = dice.reduce((s, x) => s + x, 0) + bonus;
      detail = `${n}d${sides}${m[3] || ''} → [${dice.join(', ')}]${bonus ? ` ${sign(bonus)}` : ''}`;
      if (n === 1 && sides === 20 && dice[0] === 20) detail += ' · ¡20 natural!';
      if (n === 1 && sides === 20 && dice[0] === 1) detail += ' · 1 natural';
    }
    rollLog.unshift({ label, total, detail });
    rollLog.length = Math.min(rollLog.length, 12);
    $('rollList').innerHTML = rollLog.map((r) => `<li><span class="total">${r.total}</span> ${esc(r.label)} <span class="text-xs">${esc(r.detail)}</span></li>`).join('');
    $('rollLog').dataset.empty = 'false';
  }

  const rollBtn = (label, expr, text) =>
    `<button type="button" class="ficha-roll" data-roll="${esc(expr)}" data-label="${esc(label)}" aria-label="Tirar ${esc(label)}: ${esc(expr)}">${esc(text ?? expr)}</button>`;
  const d20 = (label, bonus) => rollBtn(label, `d20${sign(bonus)}`, sign(bonus));

  // ─────────────── "Ver más": textos largos recortados ───────────────
  /** Bloque de Markdown que se recorta si es largo y muestra "Ver más". */
  const clamp = (html, lines = 4) => `<div class="clamp" data-clamp style="--lines:${lines}"><div class="clamp__body md">${html}</div><button type="button" class="clamp__more" data-more hidden aria-expanded="false">Ver más</button></div>`;
  /** Muestra "Ver más" solo donde el texto no entra (hay que medir con el panel visible). */
  function applyClamps(root) {
    if (!root || root.hidden) return;
    for (const el of root.querySelectorAll('[data-clamp]')) {
      if (el.dataset.open === 'true') continue;
      const body = el.firstElementChild;
      el.querySelector('[data-more]').hidden = body.scrollHeight <= body.clientHeight + 2;
      el.dataset.cut = String(body.scrollHeight > body.clientHeight + 2);
    }
  }

  // ─────────────── Encabezado ───────────────
  // ─────────────── Progresión y compartir ───────────────
  const isOwner = () => !shared && character.shareToken !== undefined; // el backend solo manda shareToken al dueño (o DM+)
  function progressHtml() {
    const c = character, up = c.levelUp;
    if (c.mode === 'LIBRE') {
      if (c.level >= 20) return '';
      const goal = R.libreXpFor(c.level + 1);
      const num = (n) => n.toLocaleString('es-AR');
      return `<div class="lvl-progress">
      <div class="lvl-progress__bar" role="progressbar" aria-label="XP para el nivel ${c.level + 1}" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${Math.min(c.xp, goal)}"><span style="width:${Math.min(100, (c.xp / goal) * 100)}%"></span></div>
      <p class="lvl-progress__note"><strong>Nivel actual: ${c.level}</strong> · Para el ${c.level + 1}: ${num(c.xp)}/${num(goal)} XP · podés subir igual aunque no llegues${isOwner() && canEditBuild() ? ' · <button type="button" class="underline text-violet-soft" data-add-xp>Anotar XP</button>' : ''}</p>
    </div>`;
    }
    if (!controlled(c.mode) || !up) return '';
    if (!up.next) return '<p class="lvl-progress__note">Nivel máximo del servidor.</p>';
    const pct = Math.min(100, up.next.xp ? (c.xp / up.next.xp) * 100 : 100);
    const cost = up.next.tokens ? ` y ${up.next.tokens} ${up.next.tokens === 1 ? 'ficha semanal' : 'fichas semanales'}` : ' (sin costo de fichas)';
    const missing = up.ok ? '' : ` · ${up.reason.replace(/^Para el nivel \d+ /, '')}`;
    return `<div class="lvl-progress">
      <div class="lvl-progress__bar" role="progressbar" aria-label="XP para el nivel ${up.next.level}" aria-valuemin="0" aria-valuemax="${up.next.xp}" aria-valuenow="${Math.min(c.xp, up.next.xp)}"><span style="width:${pct}%"></span></div>
      <p class="lvl-progress__note"><strong>Nivel actual: ${c.level}</strong> · Para subir al ${up.next.level} (tier ${esc(up.next.tier)}): ${c.xp}/${up.next.xp} XP${cost}${esc(missing)}</p>
    </div>`;
  }
  // ─────────────── Residencia y alistamiento ───────────────
  const W = window.CriptaWorld;
  function residenceHtml() {
    const c = character;
    if (c.mode !== 'CRIPTA' || !W) return '';
    const city = W.CITY[c.residenceCity];
    const enlisted = city && c.enlistedCity === city.id;
    const place = city
      ? `Vive en <a href="ciudad.html?c=${encodeURIComponent(city.id)}">${esc(city.name)}</a>${enlisted ? ` · alistado en <strong>${esc(city.force)}</strong>` : ''}`
      : 'Sin ciudad de residencia';
    const edit = isOwner() && c.status !== 'ARCHIVADO' ? ' <button type="button" class="residence__edit" data-residence>Cambiar</button>' : '';
    return `<p class="residence">${HOME_ICON}<span>${place}</span>${edit}</p>`;
  }
  const HOME_ICON =
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/></svg>';
  // Hogar y taller (Hogares y Talleres): el servidor guarda en character.hogar el tipo y la bonificación.
  function homeHtml() {
    const h = character.hogar;
    if (!h || (!h.hogar && !h.taller)) return '';
    const line = (x, label) => x && `<p class="residence" title="${esc(x.buffActivo ? 'Bonificación activa (propuesta de reglas)' : x.buffMotivo || 'Sin bonificación')}">${HOME_ICON}<span>${label}: <a href="mapa-interactivo.html">${esc(x.tipoNombre)} (T${x.tier})</a> · ${esc(x.nombre)}, ${esc(x.ciudad)}${x.buff ? ` · ${x.buffActivo ? '' : '<s>'}${esc(x.buff)}${x.buffActivo ? '' : '</s>'}` : ''}</span></p>`;
    return [line(h.hogar, 'Hogar'), line(h.taller, 'Taller')].filter(Boolean).join('');
  }

  function openResidenceDialog() {
    const c = character;
    const can = W.canEnlist(c);
    const dlg = openDialog(`
      <form class="ficha-dialog__form" data-residence-form>
        <header class="ficha-dialog__head"><h2>Residencia de ${esc(c.name)}</h2><button type="button" data-close class="ficha-dialog__x" aria-label="Cerrar">✕</button></header>
        <div class="ficha-dialog__body">
          <label class="residence-field"><span>Ciudad donde vive</span>
            <select name="city">
              <option value="">Ninguna (errante)</option>
              ${W.CITIES.map((x) => `<option value="${esc(x.id)}" ${x.id === c.residenceCity ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
            </select>
          </label>
          <p class="text-sm text-silver-soft">Mudarse a otra ciudad da de baja el alistamiento.</p>
          <fieldset class="residence-enlist">
            <legend>Alistamiento</legend>
            ${c.enlistedCity
              ? `<p>Alistado en <strong>${esc(W.CITY[c.enlistedCity]?.force || '')}</strong>.</p><button type="button" class="btn-secondary !py-1.5 !px-3 text-sm" data-unenlist>Darse de baja</button>`
              : can.ok
                ? `<p>${esc(W.CITY[c.residenceCity].forceNote)}</p><button type="button" class="btn-primary !py-1.5 !px-3 text-sm" data-enlist>Alistarse en ${esc(W.CITY[c.residenceCity].force)}</button>`
                : `<p class="text-sm text-silver-soft">${esc(can.reason)}. Desde nivel ${W.ENLIST_MIN_LEVEL} un personaje aprobado puede alistarse en la fuerza de su ciudad.</p>`}
          </fieldset>
        </div>
        <footer class="ficha-dialog__foot"><button type="button" class="btn-secondary" data-close>Cancelar</button><button type="submit" class="btn-primary">Guardar ciudad</button></footer>
      </form>`);
    const ref = encodeURIComponent(c.shortId);
    const apply = (r) => { character = { ...character, ...r, enlist: W.canEnlist({ ...character, ...r }) }; renderAll(true); };
    dlg.querySelector('[data-residence-form]').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        apply(await apiClient.post(`/characters/${ref}/residence`, { city: e.target.city.value || null }));
        dlg.close();
        toast('Residencia guardada');
      } catch (err) { toast(err.message, 'error'); }
    });
    dlg.querySelector('[data-enlist], [data-unenlist]')?.addEventListener('click', async (e) => {
      const join = e.currentTarget.hasAttribute('data-enlist');
      if (!join && !confirm(`¿Dar de baja a ${c.name} de ${W.CITY[c.enlistedCity]?.force}?`)) return;
      try {
        apply(await apiClient.post(`/characters/${ref}/enlist`, { enlisted: join }));
        dlg.close();
        toast(join ? `${c.name} se alistó` : `${c.name} se dio de baja`);
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  let mineStyle = null;
  CriptaStudio.worn().then((s) => { mineStyle = s; });
  function headActions() {
    if (shared) return '<div class="ficha-head__actions"><span class="ficha-tag">Vista compartida · solo lectura</span></div>';
    if (!isOwner()) return '';
    const c = character;
    const cripta = controlled(c.mode);
    const ready = cripta ? c.status === 'APROBADO' && !!c.levelUp?.ok : !['ARCHIVADO', 'SUSPENDIDO'].includes(c.status) && c.level < 20;
    const why = cripta && c.status !== 'APROBADO' ? 'Solo un personaje Cripta aprobado sube de nivel' : (c.levelUp?.reason || 'No se puede subir más');
    const pickSub = d?.subclassChoice?.pending && !['ARCHIVADO', 'SUSPENDIDO'].includes(c.status)
      ? `<button type="button" class="btn-primary !py-1.5 !px-3 text-sm" data-pick-subclass>Elegir ${esc(d.subclassChoice.label.toLowerCase())}</button>` : '';
    const left = d?.featChoice ? d.featChoice.total - d.featChoice.used : 0;
    const removable = !cripta || c.status === 'BORRADOR';
    const showFeats = !['ARCHIVADO', 'SUSPENDIDO'].includes(c.status) && (left > 0 || (removable && d?.featChoice?.used > 0));
    const featBtn = showFeats
      ? `<button type="button" class="${left > 0 ? 'btn-primary' : 'btn-secondary'} !py-1.5 !px-3 text-sm" data-feats>${left > 0 ? `Elegir dote (${left})` : 'Dotes'}</button>` : '';
    const pending = d?.classChoice?.stylePending;
    const optBtn = d?.classChoice && !['ARCHIVADO', 'SUSPENDIDO'].includes(c.status)
      ? `<button type="button" class="${pending ? 'btn-primary' : 'btn-secondary'} !py-1.5 !px-3 text-sm" data-class-options>${pending ? 'Elegir estilo de combate' : 'Opciones de clase'}</button>` : '';
    const sendBtn = c.mode === 'CRIPTA' && ['BORRADOR', 'SIN_APROBAR', 'PENDIENTE'].includes(c.status)
      ? '<button type="button" class="btn-primary !py-1.5 !px-3 text-sm" data-send-review>Mandar a revisión</button>' : '';
    return `<div class="ficha-head__actions">
      ${sendBtn}
      ${isOwner() ? window.PjEdit.html(c, '!py-1.5 !px-3 text-sm') : ''}
      ${pickSub}
      ${optBtn}
      ${featBtn}
      ${cripta || c.mode === 'LIBRE' ? `<button type="button" class="lvl-up-btn" data-level-up ${ready ? '' : 'aria-disabled="true"'} title="${esc(ready ? `Subir a nivel ${c.level + 1}` : why)}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span>Subir nivel</span></button>` : ''}
      ${c.status !== 'ARCHIVADO' ? '<button type="button" class="btn-secondary !py-1.5 !px-3 text-sm" data-share>Compartir</button>' : ''}
      ${isOwner() && c.level === 1 && c.sheet?.build && (controlled(c.mode) ? ['BORRADOR', 'SIN_APROBAR', 'PENDIENTE'].includes(c.status) : c.mode === 'LIBRE' && !['ARCHIVADO', 'SUSPENDIDO'].includes(c.status)) ? `<a class="btn-primary !py-1.5 !px-3 text-sm" href="creacion-personaje.html?editar=${encodeURIComponent(c.shortId)}">Editar ficha y características</a>` : ''}
    </div>`;
  }

  async function openFeatDialog() {
    const url = `/characters/${encodeURIComponent(character.shortId)}`;
    let data;
    try { data = await apiClient.get(`${url}/feats`); } catch (e) { return toast(e.message, 'error'); }
    const mine = character.sheet?.build?.feats || [];
    const removable = !controlled(character.mode) || character.status === 'BORRADOR';
    const left = data.total - data.used;
    const dlg = openDialog(`
      <form class="ficha-dialog__form" data-feat-form>
        <header class="ficha-dialog__head"><h2>Dotes (${data.used} de ${data.total})</h2><button type="button" data-close class="ficha-dialog__x" aria-label="Cerrar">✕</button></header>
        <div class="ficha-dialog__body">
          ${mine.length ? `<ul class="feat-mine">${mine.map((f, i) => `<li><strong>${esc(f.name)}</strong>${removable ? `<button type="button" class="btn-secondary !py-1 !px-2 text-sm" data-remove="${i}">Quitar</button>` : ''}</li>`).join('')}</ul>` : ''}
          ${left > 0 ? `<p class="text-sm text-silver-soft">${removable ? 'Podés cambiarla después.' : 'En un personaje Cripta aprobado la dote queda fija.'}</p>
          <label class="residence-field"><span>Buscar</span><input type="search" name="q" placeholder="Nombre de la dote"></label>
          <label class="residence-field"><span>Dote</span><select name="feat" size="8"></select></label>
          <p class="text-sm text-silver-soft" data-info></p>
          <label class="residence-field" data-up1 hidden><span>Mejora</span><select name="up1"></select></label>
          <label class="residence-field" data-up2 hidden><span>Segunda mejora (vacía = +2 a la primera)</span><select name="up2"></select></label>` : '<p class="text-sm text-silver-soft">No te quedan dotes por elegir en este nivel.</p>'}
        </div>
        <footer class="ficha-dialog__foot"><button type="button" class="btn-secondary" data-close>Cerrar</button>${left > 0 ? '<button type="submit" class="btn-primary">Elegir dote</button>' : ''}</footer>
      </form>`);
    const form = dlg.querySelector('[data-feat-form]');
    const done = (updated, message) => {
      character = { ...character, ...updated };
      derive();
      dlg.close();
      renderAll(true);
      toast(message);
    };
    form.addEventListener('click', async (e) => {
      const rm = e.target.closest('[data-remove]');
      if (!rm) return;
      try { done(await apiClient.delete(`${url}/feat/${rm.dataset.remove}`), 'Dote quitada'); } catch (err) { toast(err.message, 'error'); }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.feat?.value) return toast('Elegí una dote de la lista', 'error');
      const up = [form.up1.value, form.feat.value === 'asi' ? form.up2.value : ''].filter(Boolean);
      try { done(await apiClient.post(`${url}/feat`, { id: form.feat.value, up }), 'Dote agregada'); } catch (err) { toast(err.message, 'error'); }
    });
    if (left <= 0) return;
    const NAMES = { FUE: 'Fuerza', DES: 'Destreza', CON: 'Constitución', INT: 'Inteligencia', SAB: 'Sabiduría', CAR: 'Carisma' };
    const info = () => {
      const f = data.options.find((x) => x.id === form.feat.value);
      form.querySelector('[data-info]').textContent = f ? `${f.prereq ? `Requisito: ${f.prereq}. ` : ''}${f.summary || 'Los detalles están en el libro.'}` : '';
      const opts = (f?.up || []).map((a) => `<option value="${a}">${NAMES[a]}</option>`).join('');
      form.querySelector('[data-up1]').hidden = !opts;
      form.querySelector('[data-up2]').hidden = f?.id !== 'asi';
      form.up1.innerHTML = opts;
      form.up2.innerHTML = `<option value="">—</option>${opts}`;
    };
    const list = () => {
      const q = R.norm(form.q.value);
      form.feat.innerHTML = data.options.filter((f) => !q || R.norm(f.name).includes(q))
        .map((f) => `<option value="${esc(f.id)}">${esc(f.name)} · ${esc(f.bookName)}</option>`).join('');
      info();
    };
    form.q.addEventListener('input', list);
    form.feat.addEventListener('change', info);
    list();
  }

  async function openSubclassDialog() {
    const choice = d?.subclassChoice;
    if (!choice) return;
    let options = [];
    try { options = (await apiClient.get(`/characters/subclasses/${encodeURIComponent(choice.classKey)}`)).options; }
    catch (e) { return toast(e.message, 'error'); }
    const BOOK = (window.CriptaBooks && window.CriptaBooks.byId) || {};
    const groups = {};
    options.forEach((o) => { (groups[o.book] ||= []).push(o); });
    const opts = Object.entries(groups).map(([book, list]) => `<optgroup label="${esc(BOOK[book]?.name || book)}">${list.map((o) => { const plan = character.mode === 'CRIPTA' && window.CriptaBooks?.PAID_SUBCLASS[o.id]; return `<option value="${esc(o.id)}">${esc(o.name)}${plan ? ` · ${esc(window.CriptaBooks.PLAN_LABEL[plan])}` : ''}</option>`; }).join('')}</optgroup>`).join('');
    const dlg = openDialog(`
      <form class="ficha-dialog__form" data-subclass-form>
        <header class="ficha-dialog__head"><h2>${esc(choice.label)}${d.multiclass ? ` · ${esc(R.findClass(choice.classKey)?.name || choice.classKey)}` : ''}</h2><button type="button" data-close class="ficha-dialog__x" aria-label="Cerrar">✕</button></header>
        <div class="ficha-dialog__body">
          <p class="text-sm text-silver-soft">Se elige una sola vez. Sus rasgos se suman a tu ficha a medida que subís de nivel.</p>
          <label class="residence-field"><span>Subclase</span>
            <select name="subclass" required><option value="">Elegí…</option>${opts}<option value="otra">Otra (subclase propia)</option></select>
          </label>
          <label class="residence-field" data-other hidden><span>Nombre de la subclase</span><input name="subclassName" maxlength="60"></label>
        </div>
        <footer class="ficha-dialog__foot"><button type="button" class="btn-secondary" data-close>Cancelar</button><button type="submit" class="btn-primary">Elegir</button></footer>
      </form>`);
    const form = dlg.querySelector('[data-subclass-form]');
    form.subclass.addEventListener('change', () => { form.querySelector('[data-other]').hidden = form.subclass.value !== 'otra'; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.subclass.value) return;
      try {
        const r = await apiClient.post(`/characters/${encodeURIComponent(character.shortId)}/subclass`, { subclass: form.subclass.value, subclassName: form.subclassName.value, class: choice.classKey });
        character = { ...character, ...r };
        derive();
        dlg.close();
        renderAll(true);
        toast('Subclase elegida');
      } catch (err) { toast(err.message, 'error'); }
    });
    return dlg;
  }

  async function openClassOptionsDialog() {
    const url = `/characters/${encodeURIComponent(character.shortId)}/class-options`;
    let data;
    try { data = await apiClient.get(url); } catch (e) { return toast(e.message, 'error'); }
    const { options, cantrips, skills, current, fixed } = data;
    if (!options) return toast('No hay opciones para elegir en este nivel');
    const lock = (done) => (fixed && done ? 'disabled' : '');
    const check = (type, name, value, on, disabled, title, text) => `<label class="flex gap-2 items-start rounded border border-violet-primary/20 px-3 py-2 cursor-pointer">
      <input type="${type}" name="${name}" value="${esc(value)}" class="mt-1 accent-violet-500" ${on ? 'checked' : ''} ${disabled}>
      <span><span class="block text-white-warm">${esc(title)}</span>${text ? `<span class="block text-sm text-silver-soft">${esc(text)}</span>` : ''}</span></label>`;
    const styles = options.styles.length ? `<fieldset class="space-y-2"><legend class="font-title text-lg text-violet-soft mb-2">Estilo de combate</legend>
      ${options.styles.map((s) => check('radio', 'fightingStyle', s.id, current.fightingStyle === s.id, lock(current.fightingStyle), `${s.name}${s.book === 'tasha' ? ' · Tasha' : ''}`, s.text)).join('')}</fieldset>
      ${Object.entries(cantrips).map(([id, list]) => `<fieldset data-cantrips="${esc(id)}" hidden><legend class="text-violet-soft mb-2">Elegí dos trucos</legend>
        <div class="flex flex-wrap gap-2">${list.map((x) => check('checkbox', `cantrip-${id}`, x.id, current.styleCantrips.includes(x.id), lock(current.styleCantrips.length), x.name)).join('')}</div></fieldset>`).join('')}` : '';
    const optional = options.optional.length ? `<fieldset class="space-y-2"><legend class="font-title text-lg text-violet-soft mb-2">Rasgos opcionales de Tasha</legend>
      ${options.optional.map((f) => check('checkbox', 'optional', f.id, current.optional.includes(f.id), lock(current.optional.includes(f.id)), `${f.name} (en lugar de ${f.replaces})`, f.text)).join('')}
      <label class="residence-field" data-canny hidden><span>Habilidad con pericia (Explorador diestro)</span><select name="canny" ${lock(current.canny)}><option value="">Elegí…</option>${skills.map((s) => `<option value="${esc(s.id)}" ${current.canny === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label></fieldset>` : '';
    const companion = options.companions.length ? `<fieldset class="space-y-2"><legend class="font-title text-lg text-violet-soft mb-2">Compañero primigenio (Tasha)</legend>
      ${check('radio', 'companion', '', !current.companion, lock(current.companion), 'Compañero del Manual', 'Una bestia normal: cargala en la pestaña Compañeros.')}
      ${options.companions.map((c) => check('radio', 'companion', c.id, current.companion === c.id, lock(current.companion), c.name, `Velocidad ${c.speed}. Ataque: ${c.attack}.`)).join('')}</fieldset>` : '';
    const dlg = openDialog(`
      <form class="ficha-dialog__form" data-options-form>
        <header class="ficha-dialog__head"><h2>Opciones de clase</h2><button type="button" data-close class="ficha-dialog__x" aria-label="Cerrar">✕</button></header>
        <div class="ficha-dialog__body space-y-5">
          ${fixed ? '<p class="text-sm text-silver-soft">Personaje de la Cripta: lo que ya elegiste no se puede cambiar.</p>' : ''}
          ${styles}${optional}${companion}
        </div>
        <footer class="ficha-dialog__foot"><button type="button" class="btn-secondary" data-close>Cancelar</button><button type="submit" class="btn-primary">Guardar</button></footer>
      </form>`);
    const form = dlg.querySelector('[data-options-form]');
    const checked = (name) => [...form.querySelectorAll(`[name="${name}"]:checked`)].map((el) => el.value);
    const sync = () => {
      const style = checked('fightingStyle')[0];
      form.querySelectorAll('[data-cantrips]').forEach((f) => { f.hidden = f.dataset.cantrips !== style; });
      const canny = form.querySelector('[data-canny]');
      if (canny) canny.hidden = !checked('optional').includes('exploradorDiestro');
    };
    form.addEventListener('change', sync);
    sync();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const style = checked('fightingStyle')[0] || null;
      try {
        const r = await apiClient.post(url, {
          fightingStyle: style, styleCantrips: style ? checked(`cantrip-${style}`) : [],
          optional: checked('optional'), canny: form.elements.canny?.value || null, companion: checked('companion')[0] || null
        });
        character = { ...character, ...r };
        derive();
        dlg.close();
        renderAll(true);
        toast('Opciones guardadas');
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  async function levelUp(btn) {
    const c = character;
    if (btn.getAttribute('aria-disabled') === 'true') return toast(btn.title || 'Todavía no podés subir de nivel', 'error');
    const cost = c.mode === 'CRIPTA' ? c.levelUp?.next?.tokens || 0 : 0;
    const costText = cost ? `${cost === 1 ? 'Se gasta 1 ficha semanal' : `Se gastan ${cost} fichas semanales`}.` : '';
    // Fichas sin asistente: sin multiclase, se confirma y listo
    if (d.legacy || !c.sheet?.build) {
      if (!confirm(`¿Subir a ${c.name} al nivel ${c.level + 1}? ${costText}`)) return;
      return sendLevelUp(btn, {});
    }
    // Multiclase: elegir en qué clase sube. Las opciones las decide el backend (con los libros activos).
    let opts;
    try { opts = await apiClient.get(`/characters/${encodeURIComponent(c.shortId)}/multiclass-options`); }
    catch { opts = R.multiclassOptions(c.sheet.build, c.level); }
    const mine = opts.classes.filter((x) => x.current).sort((a, b) => Number(b.primary) - Number(a.primary));
    const others = opts.classes.filter((x) => !x.current);
    const radio = (x) => `<label class="lvl-class" data-ok="true">
        <input type="radio" name="where" value="${esc(x.key)}" ${x.primary ? 'checked' : ''}>
        <span><span class="lvl-class__name">Seguir como ${esc(x.name)}</span> <span class="lvl-class__step">nivel ${x.level} → ${x.level + 1}</span>${x.primary ? ' <span class="ficha-tag">clase inicial</span>' : ''}</span>
      </label>`;
    const option = (x) => `<option value="${esc(x.key)}" ${x.ok ? '' : 'disabled'}>${esc(x.name)}${x.ok ? ` · pide ${esc(x.requirement)}` : ` — ${esc(x.reasons[0] || 'no disponible')}`}</option>`;
    const anyOk = others.some((x) => x.ok);
    const dlg = openDialog(`
      <form class="ficha-dialog__form" data-levelup-form>
        <header class="ficha-dialog__head"><h2>Subir a nivel ${c.level + 1}</h2><button type="button" data-close class="ficha-dialog__x" aria-label="Cerrar">✕</button></header>
        <div class="ficha-dialog__body">
          <div class="lvl-now">
            <span class="col-label">tu clase</span>
            <strong>${esc(opts.label || c.class || '')}</strong>
            <span class="ficha-note">nivel total ${c.level} → ${c.level + 1}${costText ? ` · ${esc(costText)}` : ''}</span>
          </div>
          <fieldset>
            <legend>¿Seguís con tu clase o multiclaseás?</legend>
            ${mine.map(radio).join('')}
            <label class="lvl-class" data-ok="${anyOk}">
              <input type="radio" name="where" value="__otra" ${anyOk ? '' : 'disabled'}>
              <span><span class="lvl-class__name">Multiclasear</span> <span class="lvl-class__step">un nivel en otra clase</span></span>
            </label>
            <div class="lvl-multi" data-multi hidden>
              <label class="residence-field"><span>Clase nueva</span>
                <select name="newClass"><option value="">Elegí…</option>${others.map(option).join('')}</select>
              </label>
              <label class="residence-field" data-skill hidden><span data-skill-label>Habilidad que ganás</span><select name="skill"></select></label>
              <p class="text-sm text-silver-soft">Para entrar en otra clase necesitás <strong>13</strong> en la característica principal de cada clase que ya tenés y de la nueva. Al entrar ganás solo parte de sus competencias y ninguna salvación.</p>
            </div>
            ${anyOk ? '' : `<p class="text-sm text-silver-soft">No podés multiclasear todavía: ${esc(others.find((x) => x.reasons.length)?.reasons[0] || 'ninguna clase cumple los requisitos')}.</p>`}
          </fieldset>
        </div>
        <footer class="ficha-dialog__foot"><button type="button" class="btn-secondary" data-close>Cancelar</button><button type="submit" class="btn-primary">Subir de nivel</button></footer>
      </form>`);
    const form = dlg.querySelector('[data-levelup-form]');
    const sync = () => {
      const other = form.where.value === '__otra';
      form.querySelector('[data-multi]').hidden = !other;
      const pick = others.find((x) => x.key === form.newClass.value);
      const needsSkill = other && pick?.skill;
      form.querySelector('[data-skill]').hidden = !needsSkill;
      if (needsSkill) {
        form.querySelector('[data-skill-label]').textContent = `Habilidad que te da ${pick.name}`;
        form.skill.innerHTML = `<option value="">Elegí…</option>${pick.skillOptions.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}`;
      }
    };
    form.addEventListener('change', (e) => { if (e.target.name !== 'skill') sync(); });
    sync();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const other = form.where.value === '__otra';
      const key = other ? form.newClass.value : form.where.value;
      if (!key) return toast('Elegí la clase nueva', 'error');
      const pick = others.find((x) => x.key === key);
      if (other && pick?.skill && !form.skill.value) return toast('Elegí la habilidad que ganás', 'error');
      dlg.close();
      await sendLevelUp(btn, { class: key, ...(other && pick?.skill ? { skill: form.skill.value } : {}) });
    });
  }

  async function sendLevelUp(btn, body) {
    const c = character;
    btn.disabled = true;
    try {
      const updated = await apiClient.post(`/characters/${encodeURIComponent(c.shortId)}/level-up`, body);
      character = { ...character, ...updated };
      derive();
      renderAll(true);
      toast(`¡${c.name} subió a nivel ${character.level}!${d.multiclass ? ` ${d.classLabel}.` : ''}`);
      // Primero la subclase (puede ampliar la lista de conjuros) y después los conjuros nuevos
      if (d?.subclassChoice?.pending) (await openSubclassDialog())?.addEventListener('close', () => openLearnDialog());
      else openLearnDialog();
    } catch (e) {
      toast(e.message, 'error');
      btn.disabled = false;
    }
  }

  async function addXp() {
    const c = character;
    const answer = prompt(`¿Cuánta XP ganó ${c.name}? (con un número negativo la restás)`);
    const gained = Number(String(answer ?? '').trim());
    if (!answer || !Number.isInteger(gained) || !gained) return answer ? toast('Escribí un número entero', 'error') : undefined;
    try {
      const updated = await apiClient.patch(`/characters/${encodeURIComponent(c.shortId)}`, { xp: Math.max(0, c.xp + gained) });
      character = { ...character, xp: updated.xp };
      renderHead();
    } catch (e) { toast(e.message, 'error'); }
  }

  // Cripta → Libre: no tiene vuelta, así que se confirma en un cuadro aparte.
  function openToLibreDialog() {
    const dlg = openDialog(`
      <div class="p-5">
      <h2 class="font-title text-xl text-violet-bright">¿Pasar a ${esc(character.name)} a modo Libre?</h2>
      <p class="mt-2"><strong>Es para siempre: no vas a poder volver a la Cripta con este personaje.</strong></p>
      <ul class="list-disc pl-5 mt-3 space-y-1 text-silver-soft">
        <li>Deja de contar blines y fichas semanales.</li>
        <li>Sale del West Marches: mercado, expediciones, cofres y ciudad.</li>
        <li>La XP pasa a la tabla normal, al mínimo de su nivel ${character.level}.</li>
        <li>Conserva nivel, ficha e inventario, y sube de nivel cuando quieras.</li>
      </ul>
      <div class="flex flex-wrap justify-end gap-2 mt-5">
        <button type="button" class="btn-secondary" data-close>Cancelar</button>
        <button type="button" class="btn-primary" data-confirm-libre>Sí, pasar a Libre para siempre</button>
      </div>
      </div>`);
    dlg.querySelector('[data-confirm-libre]').addEventListener('click', async (e) => {
      e.target.disabled = true;
      try {
        await apiClient.post(`/characters/${encodeURIComponent(character.shortId)}/to-libre`, { confirm: true });
        location.reload();
      } catch (err) {
        toast(err.message, 'error');
        dlg.close();
      }
    });
  }

  function shareUrl(token) {
    const u = new URL(location.href);
    u.search = `?compartido=${encodeURIComponent(token)}`;
    u.hash = '';
    return u.toString();
  }
  async function openShareDialog() {
    let token = character.shareToken;
    try {
      if (!token) token = (await apiClient.post(`/characters/${encodeURIComponent(character.shortId)}/share`, {})).shareToken;
      character.shareToken = token;
    } catch (e) { return toast(e.message, 'error'); }
    const url = shareUrl(token);
    const dlg = openDialog(`
      <div class="ficha-dialog__form">
        <header class="ficha-dialog__head"><h2>Compartir personaje</h2><button type="button" data-close class="ficha-dialog__x" aria-label="Cerrar">✕</button></header>
        <div class="ficha-dialog__body">
          <p class="text-sm text-silver-soft">Cualquiera con este enlace ve la ficha de <strong>${esc(character.name)}</strong> en solo lectura, sin iniciar sesión. Tus notas no se muestran.</p>
          <div class="flex gap-2"><input class="ficha-field grow" id="shareUrl" readonly value="${esc(url)}" aria-label="Enlace para compartir">
            <button type="button" class="btn-primary !py-1.5 !px-3" id="shareCopy">Copiar</button></div>
          <div class="flex flex-wrap gap-2 justify-between items-center">
            <a class="btn-secondary !py-1.5 !px-3 text-sm" href="${esc(url)}" target="_blank" rel="noopener">Ver como lo ven</a>
            <button type="button" class="text-sm text-silver-muted hover:text-red-200 px-2 py-1" id="shareRevoke">Dejar de compartir</button>
          </div>
        </div>
      </div>`);
    const input = dlg.querySelector('#shareUrl');
    input.addEventListener('focus', () => input.select());
    dlg.querySelector('#shareCopy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(url); toast('Enlace copiado'); } catch { input.select(); toast('Copialo con Ctrl+C'); }
    });
    dlg.querySelector('#shareRevoke').addEventListener('click', async () => {
      try {
        await apiClient.delete(`/characters/${encodeURIComponent(character.shortId)}/share`);
        character.shareToken = null;
        dlg.close();
        toast('Listo: el enlace anterior ya no funciona');
      } catch (e) { toast(e.message, 'error'); }
    });
  }

  /** Equipo inicial "(a) X o (b) Y": se queda con la opción elegida. */
  async function pickOption(key, k) {
    const i = Number(String(key).replace('start:', ''));
    const list = (character.sheet.equipment || []).map((e) => (typeof e === 'string' ? { item: e } : { ...e }));
    const opts = R.equipmentOptions(list[i]?.item);
    if (!opts || !opts[k]) return;
    if (!confirm(`¿Quedarte con "${opts[k]}"? Las otras opciones se descartan.`)) return;
    list[i].item = opts[k];
    try {
      await saveSheet({ equipment: list });
      selectedKey = key;
      renderHead(); renderEquipment(); renderActions();
      toast(`Te quedaste con: ${opts[k]}`);
    } catch (e) { toast(e.message, 'error'); }
  }

  // Placa con fondo, título y medallas (plate-panel.js). La vista compartida no la pide.
  function plateHtml() {
    const plate = window.CriptaPlate;
    if (!plate || shared) return '';
    plate.load(character, renderHead);
    return plate.html();
  }

  // Título del Panteón. Los puntos y lo elegido se guardan en el servidor (pantheon-panel.js).
  function pantheonHtml() {
    const t = Panteon.of(character);
    const info = '<a href="mas-informacion.html' + (t ? '#' + t.id : '') + '">' + (t ? 'Ver habilidades' : 'Conocé los planes') + '</a>';
    const got = character.pantheonCollectibles || [];
    const medals = got.length && (shared || !window.CriptaPlate) ? `<p class="pantheon-none">Títulos coleccionados: ${got.map(esc).join(' · ')}</p>` : '';
    if (!t) return `<p class="pantheon-none">${Panteon.NONE} · ${info}</p>${medals}`;
    const panel = window.CriptaPantheonPanel;
    if (!shared) panel.load(character.shortId, renderHead);
    return `<section class="pantheon-banner" data-title="${t.id}" aria-label="Título del Panteón">
      ${Panteon.insignia(t.id)}
      <div class="pantheon-banner__body">
        <strong>${esc(t.name)}</strong>
        <span>Asociado al Panteón · hasta el ${new Date(character.pantheonUntil).toLocaleDateString('es-AR')}</span>
        <span>Velocidad +${t.speed} pies (ya sumada) · ${info}</span>
      </div>
      <div class="pantheon-banner__pp">${shared ? `<span>Puntos del Panteón <b class="tabular">${t.pp}</b></span>` : panel.points(t.pp)}</div>
    </section>${shared ? '' : panel.details(d)}${medals}`;
  }
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-send-review]');
    if (!btn) return;
    if (character.status === 'PENDIENTE') return void window.open(CriptaUI.REVIEW_URL, '_blank', 'noopener');
    btn.disabled = true;
    const tab = CriptaUI.reviewTab();
    try {
      await apiClient.characterAction(character.shortId, 'submit');
      tab.go();
      location.reload();
    } catch (err) {
      tab.close();
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });

  function renderHead() {
    const c = character;
    const seal = SEAL[c.status];
    const sub = d.legacy
      ? [c.race, c.class].filter(Boolean).join(' · ')
      : d.multiclass
        ? `${d.race} · ${d.classLabel}` // multiclase: "Guerrero 3 / Mago 2"
        : `${d.race} · ${d.className}${d.subclass ? ` (${d.subclass})` : ''}`;
    let html = `
      <div class="ficha-head__top">
        <span class="seal" ${seal ? `data-state="${seal}"` : ''} aria-hidden="true"></span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap gap-2 mb-2">${c.mode === 'LIBRE' && !['ARCHIVADO', 'SUSPENDIDO'].includes(c.status) ? '' : statusBadge(c.status, c.mode)} ${modeBadge(c.mode)}</div>
          <h1 id="charName" class="ficha-name">${esc(c.name)}</h1>
          <p class="ficha-sub">${esc(sub)} · ${d.multiclass ? 'nivel total' : 'nivel'} ${c.level}${c.mode === 'CRIPTA' ? ` · tier ${esc(c.tier || R.tierOf(c.level))}` : ''}</p>
          <div class="ficha-meta">
            ${c.background ? `<span>Trasfondo <strong>${esc(c.background)}</strong></span>` : ''}
            <span>DNI <span class="ficha-dni">${esc(c.shortId)}</span></span>
            <span>XP <strong class="tabular">${c.xp.toLocaleString('es-AR')}</strong></span>
            ${c.mode === 'CRIPTA' ? `<span title="Se ganan con /loot_semanal en Discord, una vez por semana">Fichas semanales <strong class="tabular">${c.weeklyTokens ?? 0}</strong></span>` : ''}
            ${c.owner?.username ? `<span>Jugador <strong>${esc(c.owner.username)}</strong></span>` : ''}
          </div>
          ${plateHtml()}
          ${pantheonHtml()}
          ${progressHtml()}
          ${residenceHtml()}
          ${homeHtml()}
          ${c.status === 'PENDIENTE' && c.mode === 'CRIPTA' && isOwner() ? '<p class="ficha-review-note"><a class="review-call" href="https://discord.com/channels/1467738240567083133/1583710536544030770" target="_blank" rel="noopener">Mandar a revisión</a> (canal de Discord). Podés seguir editando con lo que te recomienden.</p>' : ''}
        </div>
        ${headActions()}
      </div>`;
    if (!d.legacy) {
      const cell = (label, value, note, title) => `<div${title ? ` title="${esc(title)}"` : ''}><span class="col-label">${label}</span><span class="ficha-big">${value}</span>${note ? `<span class="ficha-note">${note}</span>` : ''}</div>`;
      const acNote = [d.armorClass.armor || 'sin armadura', d.armorClass.shield ? 'escudo' : ''].filter(Boolean).join(' + ');
      html += `<div class="ficha-ledger">
        ${cell('clase de armadura', d.armorClass.ac, esc(acNote), d.armorClass.detail)}
        ${cell('puntos de golpe', d.hp, `dados ${esc(d.hitDice)}`, d.multiclass ? `Dados de golpe por tipo: ${d.hitDiceByType.map((h) => `${h.count}d${h.die}`).join(', ')}` : '')}
        ${cell('iniciativa', sign(d.initiative))}
        ${cell('velocidad', feet(d.speed))}
        ${cell('competencia', sign(d.proficiencyBonus))}
        ${cell('percepción pasiva', d.passivePerception)}
      </div>`;
    }
    $('sheetHead').innerHTML = html;
  }

  // ─────────────── Estadísticas ───────────────
  function renderStats() {
    const abilities = d.abilities.map((a) => `
      <button type="button" class="ficha-ability" data-roll="d20${sign(a.mod)}" data-label="Prueba de ${esc(a.name)}" aria-label="${esc(a.name)} ${a.score}, modificador ${sign(a.mod)}. Tirar prueba">
        <span class="col-label block">${esc(a.name)}</span>
        <span class="ficha-ability__mod block">${sign(a.mod)}</span>
        <span class="ficha-ability__score">${a.score}</span>
      </button>`).join('');
    const saves = d.saves.map((s) => `
      <li><span class="ficha-pip" data-on="${s.proficient ? 1 : 0}" aria-hidden="true"></span>
        <span class="grow">${esc(s.name)}${s.proficient ? '<span class="sr-only"> (competente)</span>' : ''}</span>
        ${d20(`Salvación de ${s.name}`, s.bonus)}</li>`).join('');
    const skills = d.skills.map((s) => `
      <li><span class="ficha-pip" data-on="${s.expert ? 2 : s.proficient ? 1 : 0}" aria-hidden="true"></span>
        <span class="grow">${esc(s.name)} <span class="dim">${s.ability}</span>${s.expert ? '<span class="sr-only"> (pericia)</span>' : s.proficient ? '<span class="sr-only"> (competente)</span>' : ''}</span>
        ${d20(s.name, s.bonus)}</li>`).join('');
    const p = d.proficiencies;
    const line = (label, items) => `<li><span class="grow"><span class="text-violet-soft">${label}:</span> ${esc(items.length ? items.join(', ') : '—')}</span></li>`;
    $('panel-estadisticas').innerHTML = `
      <div class="ficha-folio">
        <h2>Características</h2>
        <div class="ficha-abilities">${abilities}</div>
        <p class="text-sm text-silver-muted mt-3">${d.method === 'pointbuy' ? 'Compra de puntos' : d.method === 'standard' ? 'Arreglo estándar' : d.method === 'roll' ? 'Tirada 4d6' : ''}${d.method ? ' · ' : ''}tocá una característica, salvación o habilidad para tirarla.</p>
      </div>
      <div class="ficha-grid-2">
        <div class="ficha-folio"><h2>Salvaciones</h2><ul class="ficha-rows">${saves}</ul>
          <h3>Competencias e idiomas</h3>
          <ul class="ficha-rows">
            ${line('Armaduras', p.armor)}${line('Armas', p.weapons)}${line('Herramientas', p.tools)}${line('Idiomas', p.languages)}
          </ul>
        </div>
        <div class="ficha-folio"><h2>Habilidades</h2>
          <p class="text-xs text-silver-muted mb-2"><span class="ficha-pip inline-block" data-on="1"></span> competente · <span class="ficha-pip inline-block" data-on="2"></span> pericia</p>
          <ul class="ficha-rows">${skills}</ul>
        </div>
      </div>`;
  }

  // ─────────────── Rasgos ───────────────
  let traitFilter = 'todos';
  let traitQuery = '';
  const TRAIT_GROUPS = [['race', 'Raza'], ['class', 'Clase'], ['background', 'Trasfondo'], ['feat', 'Dotes'], ['pantheon', 'Panteón']];

  // Ícono de un rasgo según palabras de su nombre: usa los íconos de images/items/game-icons (el primero que coincide gana)
  const TRAIT_ICONS = [
    [/furia|frenesi|represalia|temerario|bestial|berserker/, 'hachaDeBatalla'], [/furtivo|sigilo|esconder|ocultar|desvanec|escurridiz|ladron|embaucador|asesin|emboscad/, 'daga'],
    [/ataque adicional|multiataque|torbellino|rafaga|ataque en|cuchilla|espada|duelo|esgrima/, 'espadaLarga'], [/castigo|golpe divino|golpe de suerte|critico|golpe/, 'martilloDeGuerra'],
    [/curacion|sanador|sanacion|preservar|imposicion|integridad|descanso|recuperacion|tomar aliento|salud/, 'pocion-curacion'], [/aura|santuario|proteccion|defensa|resguardo|esquiv|desviar|evasion|superviviente|resistencia|escudo|guardia/, 'escudo'],
    [/canalizar|expulsar|destruir muertos|rechazar|intervencion|sentido divino|arma sagrada|halo|juramento|divin|bendicion|devocion|paz/, 'simbolo-sagrado'], [/conjuro|magia|arcan|metamagia|hechicer|evocacion|esculpir|truco|invocacion|pacto|patron|tradicion|dominio de|escuela/, 'libro-conjuros'],
    [/forma salvaje|archidruida|druid|naturaleza|tierra|circulo|animal|compan|espiritu|totem/, 'planta'], [/ki|monast|mano abierta|palma|cuerpo|alma de diamante|pureza|artes marciales|aturdidor|mente tranquila|kensei|puno/, 'guantes'],
    [/inspiracion|cancion|colegio|aprendiz|secretos|palabras|contraencanto|musica|actuacion/, 'instrumento'], [/enemigo|presa|cazador|explorador|zancada|consciencia|asesino de|tacticas|arquer|disparo/, 'arcoLargo'],
    [/oleada|indomable|estilo de combate|arquetipo|campeon|fuerza|atleta|superioridad|maniobra/, 'espadon'], [/dragon|draconic|ancestro|alas/, 'dragon'], [/oscuro|infernal|infierno|sombra|noche|crepusculo|luna/, 'luna'],
    [/vision|sentido|ciego|ojo|percep/, 'catalejo'], [/idioma|lengua|druidico|runa|pergamino|escrib/, 'pergamino'], [/velocidad|movimiento|paso|caminante|salto/, 'botas'],
    [/pericia|competencia|talento|herramienta|pincel|artesano/, 'herramientas'], [/puntos de golpe|mejora de caracter|progresion/, 'libro'], [/rasgo|trasfondo|refugio/, 'sello']
  ];
  const traitIcon = (name) => {
    const n = R.norm(name);
    const hit = TRAIT_ICONS.find(([re]) => re.test(n));
    return '../images/items/game-icons/' + (hit ? hit[1] : 'objeto') + '.svg';
  };
  const traitCard = (f, src) => `
    <article class="trait-card${f.wide ? ' trait-card--wide' : ''}">
      <header><span class="trait-ico" aria-hidden="true"><img src="${traitIcon(f.icon || f.name)}" alt="" loading="lazy"></span><h3>${esc(f.name)}</h3><span class="ficha-trait__src">${esc(src)}</span>${f.srd ? '<span class="ficha-tag" title="Rasgo del SRD 5.1">srd</span>' : ''}</header>
      ${clamp(md(f.text), f.wide ? 9 : 4)}
    </article>`;

  function renderTraits() {
    const src = traitSources();
    const total = TRAIT_GROUPS.reduce((n, [k]) => n + d.traits[k].length, 0);
    const chips = [['todos', `Todos · ${total}`], ...TRAIT_GROUPS.filter(([k]) => k !== 'pantheon' || d.traits[k].length).map(([k, l]) => [k, `${l} · ${d.traits[k].length}`])]
      .map(([k, l]) => `<button type="button" class="chip" data-trait-filter="${k}" aria-pressed="${traitFilter === k}">${esc(l)}</button>`).join('');
    $('panel-rasgos').innerHTML = `
      <div class="ficha-folio">
        <div class="flex flex-wrap items-end justify-between gap-3 mb-3">
          <h2 class="!mb-0">Rasgos</h2>
          <label class="search"><span class="sr-only">Buscar rasgo</span><input type="search" id="traitSearch" class="ficha-field" placeholder="Buscar rasgo…" value="${esc(traitQuery)}"></label>
        </div>
        <div class="chips" role="group" aria-label="Filtrar rasgos">${chips}</div>
        <div id="traitList"></div>
      </div>`;
    renderTraitList(src);
  }
  const traitSources = () => ({ race: d.race, class: d.multiclass ? d.classLabel : d.className, background: d.background, feat: '', pantheon: Panteon.of(character)?.name || '' });
  function renderTraitList(src = traitSources()) {
    const q = R.norm(traitQuery);
    const groups = TRAIT_GROUPS.filter(([k]) => traitFilter === 'todos' || traitFilter === k).map(([k, label]) => {
      const list = d.traits[k].filter((t) => !q || R.norm(`${t.name} ${t.text}`).includes(q));
      if (!list.length) return '';
      // Multiclase: los rasgos de clase se agrupan por clase ("Guerrero · nivel 3", "Mago · nivel 2")
      if (k === 'class' && d.multiclass) {
        const lvl = Object.fromEntries((d.classes || []).map((c) => [c.name, c.level]));
        const names = [...new Set(list.map((t) => t.group || ''))];
        return names.map((g) => {
          const part = list.filter((t) => (t.group || '') === g);
          const title = g ? `${esc(g)} <span>nivel ${lvl[g] ?? ''}</span>` : `${label} <span>${esc(d.classLabel)}</span>`;
          return `<section class="trait-group"><h3 class="trait-group__title">${title}</h3><div class="trait-grid">${part.map((t) => traitCard(t, (g || label).toLowerCase())).join('')}</div></section>`;
        }).join('');
      }
      return `<section class="trait-group"><h3 class="trait-group__title">${label} <span>${esc(src[k])}</span></h3><div class="trait-grid">${list.map((t) => traitCard(t, label.toLowerCase())).join('')}</div></section>`;
    }).join('');
    $('traitList').innerHTML = groups || '<p class="text-silver-soft mt-3">Ningún rasgo coincide con la búsqueda.</p>';
    applyClamps($('panel-rasgos'));
  }

  // ─────────────── Trasfondo ───────────────
  const ALIGNMENTS = ['Legal bueno', 'Neutral bueno', 'Caótico bueno', 'Legal neutral', 'Neutral', 'Caótico neutral', 'Legal malvado', 'Neutral malvado', 'Caótico malvado'];
  const DETAILS = [['alineamiento', 'Alineamiento'], ['edad', 'Edad'], ['altura', 'Altura'], ['peso', 'Peso'], ['ojos', 'Ojos'], ['pelo', 'Pelo'], ['piel', 'Piel']];
  const CHARACTER_KEYS = [['personalidad', 'Rasgos de personalidad', 'Cómo te comportás, tus manías y costumbres.'], ['ideales', 'Ideales', 'Lo que te mueve: principios, causas, creencias.'],
    ['vinculos', 'Vínculos', 'Personas, lugares u objetos que te importan.'], ['defectos', 'Defectos', 'Vicios, miedos o debilidades.']];
  const LONG_KEYS = [['apariencia', 'Apariencia'], ['historia', 'Historia'], ['aliados', 'Aliados y organizaciones'], ['notas', 'Notas']];
  const narrative = () => (character.sheet?.narrative && typeof character.sheet.narrative === 'object' ? character.sheet.narrative : {});
  const has = (v) => !!String(v || '').trim();

  function renderBackground() {
    const n = narrative();
    const editBtn = canEditSheet() ? '<button type="button" class="btn-secondary !py-1.5 !px-3 text-sm" data-edit-narrative>Editar</button>' : '';
    const empty = (hint) => `<p class="text-silver-muted text-sm">${hint}${canEditSheet() ? ' Tocá <em>Editar</em> para escribirlo.' : ''}</p>`;
    const details = DETAILS.map(([k, label]) => `<div><dt class="col-label">${label}</dt><dd>${has(n[k]) ? esc(n[k]) : '<span class="text-silver-muted">—</span>'}</dd></div>`).join('');
    const bgFeature = d.traits.background.find((t) => /^Rasgo:/.test(t.name));
    const bgTraits = d.traits.background.filter((t) => t !== bgFeature);
    const longBlock = ([k, label]) => `
      <div class="ficha-folio" id="nar-${k}"><h2>${label}</h2>${has(n[k]) ? clamp(md(n[k]), k === 'historia' ? 14 : 8) : empty(k === 'historia' ? 'Todavía no hay historia.' : 'Sin anotar.')}</div>`;
    $('panel-trasfondo').innerHTML = `
      <div class="bg-layout">
        <div class="bg-main">
          <div class="ficha-folio">
            <div class="flex items-center justify-between gap-2 mb-3"><h2 class="!mb-0">Detalles</h2>${editBtn}</div>
            <dl class="bg-details">${details}
              <div class="bg-details__wide"><dt class="col-label">Idiomas</dt><dd>${esc(d.proficiencies.languages.join(', ') || '—')}</dd></div>
            </dl>
          </div>
          <div class="ficha-folio">
            <h2>Trasfondo: ${esc(d.background)}</h2>
            ${has(n.especialidad) ? `<p class="mb-2"><span class="col-label">especialidad</span> <span class="text-white-warm">${esc(n.especialidad)}</span></p>` : ''}
            ${bgFeature ? `<div class="bg-feature"><h3>${esc(bgFeature.name)}</h3>${clamp(md(bgFeature.text), 4)}</div>` : ''}
            ${has(n.rasgoTrasfondo) ? `<div class="bg-feature"><h3>Rasgo de trasfondo</h3>${clamp(md(n.rasgoTrasfondo), 5)}</div>` : !bgFeature ? `<div class="bg-feature"><h3>Rasgo de trasfondo</h3>${empty('Anotá el rasgo que acordaste con tu DM.')}</div>` : ''}
            ${bgTraits.map((t) => `<div class="ficha-trait"><span class="ficha-trait__name">${esc(t.name)}</span><div class="md">${md(t.text)}</div></div>`).join('')}
          </div>
          <div class="ficha-folio">
            <h2>Características</h2>
            <div class="bg-character">${CHARACTER_KEYS.map(([k, label, hint]) => `<section><h3>${label}</h3>${has(n[k]) ? clamp(md(n[k]), 5) : empty(hint)}</section>`).join('')}</div>
          </div>
          ${LONG_KEYS.map(longBlock).join('')}
        </div>
        <aside class="bg-side">
          <figure class="bg-portrait">${CriptaStudio.portrait(character.portrait, character.shortId, shared ? null : mineStyle)}</figure>
          <div class="ficha-folio">
            <h2 class="!text-xl">Competencias</h2>
            <ul class="ficha-rows text-sm">
              <li><span class="grow"><span class="text-violet-soft">Habilidades:</span> ${esc(d.skills.filter((s) => s.proficient).map((s) => s.name).join(', ') || '—')}</span></li>
              <li><span class="grow"><span class="text-violet-soft">Herramientas:</span> ${esc(d.proficiencies.tools.join(', ') || '—')}</span></li>
              <li><span class="grow"><span class="text-violet-soft">Idiomas:</span> ${esc(d.proficiencies.languages.join(', ') || '—')}</span></li>
            </ul>
          </div>
        </aside>
      </div>`;
    applyClamps($('panel-trasfondo'));
  }

  // Editor de Markdown: barra de formato + vista previa
  const MD_TOOLS = [
    ['bold', 'Negrita', '<b>B</b>'], ['italic', 'Cursiva', '<i>I</i>'], ['strike', 'Tachado', '<s>S</s>'], ['h', 'Título', 'H'],
    ['ul', 'Lista', '•'], ['ol', 'Lista numerada', '1.'], ['task', 'Lista de tareas', '☐'], ['quote', 'Cita', '❝'],
    ['link', 'Enlace', '🔗'], ['code', 'Código', '&lt;/&gt;'], ['table', 'Tabla', '▦'], ['hr', 'Separador', '—']
  ];
  const mdEditor = (name, label, value, rows = 5, hint = '') => `
    <div class="md-editor" data-md-editor>
      <div class="md-editor__head">
        <span class="col-label">${label}</span>
        <div class="md-editor__modes" role="group" aria-label="Modo de ${esc(label)}">
          <button type="button" data-md-mode="write" aria-pressed="true">Escribir</button><button type="button" data-md-mode="preview" aria-pressed="false">Vista previa</button>
        </div>
      </div>
      <div class="md-toolbar" role="toolbar" aria-label="Formato de ${esc(label)}">${MD_TOOLS.map(([k, t, ic]) => `<button type="button" data-md-tool="${k}" title="${t}" aria-label="${t}">${ic}</button>`).join('')}</div>
      <textarea class="ficha-field md-editor__input" name="${name}" rows="${rows}" maxlength="20000" ${hint ? `placeholder="${esc(hint)}"` : ''}>${esc(value || '')}</textarea>
      <div class="md-editor__preview md" hidden></div>
    </div>`;

  function mdTool(ta, tool) {
    const { selectionStart: a, selectionEnd: b, value: v } = ta;
    const sel = v.slice(a, b);
    const lineStart = v.lastIndexOf('\n', a - 1) + 1;
    let insert, from = a, to = b, caret;
    const wrap = (l, r, ph) => { insert = `${l}${sel || ph}${r}`; caret = [a + l.length, a + l.length + (sel || ph).length]; };
    const prefix = (p) => {
      from = lineStart;
      const block = v.slice(lineStart, b) || '';
      insert = block.split('\n').map((ln, i) => (typeof p === 'function' ? p(i) : p) + ln).join('\n');
      caret = [from + insert.length, from + insert.length];
    };
    switch (tool) {
      case 'bold': wrap('**', '**', 'texto'); break;
      case 'italic': wrap('*', '*', 'texto'); break;
      case 'strike': wrap('~~', '~~', 'texto'); break;
      case 'code': sel.includes('\n') ? wrap('```\n', '\n```', '') : wrap('`', '`', 'código'); break;
      case 'link': insert = `[${sel || 'texto'}](https://)`; caret = [a + insert.length - 9, a + insert.length - 1]; break;
      case 'h': prefix('## '); break;
      case 'ul': prefix('- '); break;
      case 'ol': prefix((i) => `${i + 1}. `); break;
      case 'task': prefix('- [ ] '); break;
      case 'quote': prefix('> '); break;
      case 'hr': insert = `${a && v[a - 1] !== '\n' ? '\n' : ''}\n---\n`; caret = [a + insert.length, a + insert.length]; break;
      case 'table': insert = `${a && v[a - 1] !== '\n' ? '\n' : ''}| Columna | Columna |\n| --- | --- |\n| | |\n`; caret = [a + insert.length, a + insert.length]; break;
      default: return;
    }
    ta.setRangeText(insert, from, to, 'end');
    ta.setSelectionRange(caret[0], caret[1]);
    ta.focus();
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** Diálogo modal reutilizable (elemento <dialog> nativo: foco atrapado y Escape). */
  function openDialog(html, { wide = false } = {}) {
    const dlg = document.createElement('dialog');
    dlg.className = `type-up ficha-dialog${wide ? ' ficha-dialog--wide' : ''}`;
    dlg.innerHTML = html;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
      const tool = e.target.closest('[data-md-tool]');
      if (tool) mdTool(tool.closest('[data-md-editor]').querySelector('textarea'), tool.dataset.mdTool);
      const mode = e.target.closest('[data-md-mode]');
      if (mode) {
        const ed = mode.closest('[data-md-editor]');
        const preview = mode.dataset.mdMode === 'preview';
        ed.querySelectorAll('[data-md-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b === mode)));
        const ta = ed.querySelector('textarea'), pv = ed.querySelector('.md-editor__preview');
        pv.innerHTML = preview ? (md(ta.value) || '<p class="text-silver-muted">Nada para mostrar.</p>') : '';
        pv.hidden = !preview; ta.hidden = preview;
        ed.querySelector('.md-toolbar').hidden = preview;
      }
    });
    dlg.showModal();
    return dlg;
  }

  function openNarrativeDialog() {
    const n = narrative();
    const input = (k, label, extra = '') => `<label class="block"><span class="col-label block mb-1">${label}</span><input class="ficha-field" name="${k}" maxlength="300" value="${esc(n[k] || '')}" ${extra}></label>`;
    const dlg = openDialog(`
      <form method="dialog" id="narrativeForm" class="ficha-dialog__form">
        <header class="ficha-dialog__head"><h2>Trasfondo y detalles</h2><button type="button" data-close class="ficha-dialog__x" aria-label="Cerrar">✕</button></header>
        <div class="ficha-dialog__body">
          <p class="text-sm text-silver-muted">Los textos largos aceptan Markdown: **negrita**, *cursiva*, listas, citas, enlaces, tablas y títulos.</p>
          <fieldset><legend>Detalles</legend>
            <div class="grid sm:grid-cols-3 gap-3">
              <label class="block"><span class="col-label block mb-1">Alineamiento</span>
                <input class="ficha-field" name="alineamiento" list="alignList" maxlength="300" value="${esc(n.alineamiento || '')}">
                <datalist id="alignList">${ALIGNMENTS.map((a) => `<option value="${a}">`).join('')}</datalist></label>
              ${input('edad', 'Edad')}${input('altura', 'Altura')}${input('peso', 'Peso')}${input('ojos', 'Ojos')}${input('pelo', 'Pelo')}${input('piel', 'Piel')}
              <label class="block sm:col-span-2"><span class="col-label block mb-1">Retrato (URL https de una imagen)</span><input class="ficha-field" name="portrait" type="url" maxlength="500" inputmode="url" value="${esc(character.portrait || '')}" placeholder="https://…"></label>
            </div>
          </fieldset>
          <fieldset><legend>Trasfondo</legend>
            ${input('especialidad', 'Especialidad', 'placeholder="Ej.: Alquimista, Bibliotecario…"')}
            ${mdEditor('rasgoTrasfondo', 'Rasgo de trasfondo', n.rasgoTrasfondo, 3, 'El beneficio narrativo de tu trasfondo.')}
          </fieldset>
          <fieldset><legend>Características</legend>
            ${CHARACTER_KEYS.map(([k, label, hint]) => mdEditor(k, label, n[k], 3, hint)).join('')}
          </fieldset>
          <fieldset><legend>Relatos</legend>
            ${mdEditor('apariencia', 'Apariencia', n.apariencia, 4)}
            ${mdEditor('historia', 'Historia', n.historia, 10, '# Infancia\n\nContá de dónde venís…')}
            ${mdEditor('aliados', 'Aliados y organizaciones', n.aliados, 4)}
            ${mdEditor('notas', 'Notas', n.notas, 6, '- [ ] Pendiente con el DM')}
          </fieldset>
          <p class="hidden text-red-300 text-sm" role="alert" data-error></p>
        </div>
        <footer class="ficha-dialog__foot"><button type="button" class="btn-secondary" data-close>Cancelar</button><button type="submit" class="btn-primary">Guardar</button></footer>
      </form>`);
    dlg.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target.elements;
      const keys = [...DETAILS.map(([k]) => k), 'especialidad', 'rasgoTrasfondo', ...CHARACTER_KEYS.map(([k]) => k), ...LONG_KEYS.map(([k]) => k)];
      const data = {};
      for (const k of keys) { const v = f[k].value.trim(); if (v) data[k] = v; }
      const portrait = f.portrait.value.trim();
      const err = dlg.querySelector('[data-error]');
      if (portrait && !/^https:\/\//.test(portrait)) { err.textContent = 'El retrato tiene que ser una dirección https.'; err.classList.remove('hidden'); return f.portrait.focus(); }
      const btn = e.target.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await saveSheet({ narrative: data }, portrait !== (character.portrait || '') ? { portrait: portrait || null } : {});
        renderBackground();
        dlg.close();
        toast('Trasfondo guardado');
      } catch (ex) {
        err.textContent = ex.message; err.classList.remove('hidden');
        btn.disabled = false;
      }
    });
  }

  // ─────────────── Hechizos ───────────────
  const slotKey = () => `ficha-slots:${character.shortId}`;
  const usedSlots = () => { try { return JSON.parse(localStorage.getItem(slotKey())) || {}; } catch { return {}; } };
  const SCHOOLS = { 'Abjuración': ['A', '#6fa8dc'], 'Adivinación': ['D', '#b4a7d6'], 'Conjuración': ['C', '#e0a85a'], 'Encantamiento': ['E', '#e57fb0'],
    'Evocación': ['V', '#e06666'], 'Ilusión': ['I', '#8e7cc3'], 'Nigromancia': ['N', '#7fae7a'], 'Transmutación': ['T', '#d9c36a'] };
  const SPELL_VIEWS = [['preparados', 'Preparados'], ['lista', 'Mi lista'], ['disponibles', 'Disponibles'], ['todos', 'Todos']];
  let spellView = 'preparados';
  const spellFilter = { q: '', level: '', school: '', conc: false, ritual: false };

  // Multiclase: cada clase lanzadora tiene sus límites y su lista; `spellClass` es la que se está editando.
  let spellClass = null;
  const casterList = () => {
    const sc = d.spellcasting;
    if (!sc) return [];
    return sc.classes?.length ? sc.classes : [{ classKey: d.classKey, className: d.className, primary: true, index: -1, limits: sc.limits, ability: sc.ability, abilityName: sc.abilityName, dc: sc.dc, attack: sc.attack }];
  };
  const activeCaster = () => casterList().find((c) => c.classKey === spellClass) || casterList()[0];
  const casterOf = (key) => casterList().find((c) => c.classKey === key) || casterList()[0];
  /** Clase a la que pertenece un conjuro de la ficha (los de la clase inicial no llevan castClass). */
  const spellOwner = (s) => (s.mine ? casterOf(s.castClass || casterList().find((c) => c.primary)?.classKey) : activeCaster());
  const buildOf = (cc) => (cc?.primary ? character.sheet?.build : character.sheet?.build?.multiclass?.[cc?.index]) || {};

  /** Conjuros del personaje: los de la ficha (con su estado) y los de su clase. */
  function spellCollections() {
    const sc = d.spellcasting;
    const racial = character.sheet?.build?.spells?.racialCantrip;
    const mine = sc ? sc.byLevel.flatMap((g) => g.spells.map((s) => ({ ...s, mine: true, racial: s.id === racial, prepared: g.level === 0 ? true : s.prepared }))) : [];
    const mineIds = new Set(mine.map((s) => s.id));
    const ac = activeCaster();
    const max = ac?.limits?.maxLevel || 0;
    const classList = sc && ac?.classKey ? R.classSpells(ac.classKey, buildOf(ac).subclass) : [];
    const tashaOn = !enabledBooks || enabledBooks.has('tasha');
    const available = classList.filter((s) => !mineIds.has(s.id) && spellBookOk(s) && (tashaOn || !s.optional) && (s.level === 0 ? (ac.limits.cantrips || 0) > 0 : s.level <= max));
    return {
      preparados: mine.filter((s) => s.prepared),
      lista: mine,
      disponibles: available,
      todos: SP.SPELLS.filter((s) => mineIds.has(s.id) || spellBookOk(s)).map((s) => mine.find((m) => m.id === s.id) || s)
    };
  }

  // ── Conjuros ganados al subir de nivel ──
  // Lo pendiente se calcula (límite de la clase menos lo que ya tiene): si se cierra la ventana no se
  // pierde nada y se pueden elegir después desde "Disponibles".
  const canLearn = () => canPrepare() && !!d.spellcasting && !!character.sheet?.build;

  function pendingPicks(cc) {
    const sp = buildOf(cc).spells || {};
    const lim = cc?.limits || {};
    const free = (max, list) => (canLearn() ? Math.max(0, (max || 0) - (list?.length || 0)) : 0);
    return {
      cantrips: free(lim.cantrips, sp.cantrips),
      spells: lim.spellbook ? free(lim.spellbook, sp.spellbook) : free(lim.known, sp.known)
    };
  }

  /** Lo que esta clase puede elegir gratis ahora mismo. */
  function learnable(cc) {
    const pend = pendingPicks(cc);
    if (!pend.cantrips && !pend.spells) return [];
    const mine = new Set(d.spellcasting.byLevel.flatMap((g) => g.spells.map((s) => s.id)));
    const tashaOn = !enabledBooks || enabledBooks.has('tasha');
    return R.classSpells(cc.classKey, buildOf(cc).subclass).filter((s) => !mine.has(s.id) && spellBookOk(s) && (tashaOn || !s.optional)
      && (s.level === 0 ? pend.cantrips > 0 : pend.spells > 0 && s.level <= cc.limits.maxLevel));
  }

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const pendingText = (p) => [p.cantrips && plural(p.cantrips, 'truco', 'trucos'), p.spells && plural(p.spells, 'conjuro', 'conjuros')].filter(Boolean).join(' y ');

  async function learnSpells(spells, classKey) {
    const updated = await apiClient.post(`/characters/${encodeURIComponent(character.shortId)}/learn`, { spells, classKey });
    character = { ...character, ...updated };
    derive();
    renderAll(true);
    toast(spells.length === 1 ? 'Conjuro aprendido' : `Aprendiste ${spells.length} conjuros`);
  }

  function openLearnDialog(classKey) {
    if (!canLearn()) return;
    const cc = classKey ? casterOf(classKey) : casterList().find((c) => learnable(c).length);
    const options = cc ? learnable(cc) : [];
    if (!options.length) return;
    const pend = pendingPicks(cc);
    const levels = [...new Set(options.map((s) => s.level))].sort((a, b) => a - b);
    const item = (s) => `<label class="flex gap-2 items-start rounded border border-violet-primary/20 px-3 py-2 cursor-pointer" data-name="${esc(R.norm(s.name))}">
        <input type="checkbox" name="spell" value="${esc(s.id)}" data-level="${s.level}" class="mt-1">
        <span><span class="text-white-warm">${esc(s.name)}</span> <span class="text-sm text-silver-muted">${esc(s.school)}</span><span class="block text-sm text-silver-soft">${esc(s.text || '')}</span></span>
      </label>`;
    const dlg = openDialog(`
      <form class="ficha-dialog__form" data-learn-form>
        <header class="ficha-dialog__head"><h2>Conjuros nuevos${casterList().length > 1 ? ` · ${esc(cc.className)}` : ''}</h2><button type="button" data-close class="ficha-dialog__x" aria-label="Cerrar">✕</button></header>
        <div class="ficha-dialog__body">
          <p class="text-sm text-silver-soft">Tenés ${esc(pendingText(pend))} gratis para elegir. Si cerrás esta ventana, los encontrás en Hechizos → Disponibles.</p>
          ${canEditBuild() ? '' : '<p class="text-sm text-silver-muted">Una vez aprendidos no se cambian.</p>'}
          <label class="search"><span class="sr-only">Buscar conjuro</span><input type="search" class="ficha-field" data-learn-q placeholder="Buscar por nombre…"></label>
          ${levels.map((l) => `<fieldset><legend>${l ? `Nivel ${l}` : 'Trucos'}</legend><div class="grid gap-2">${options.filter((s) => s.level === l).sort((a, b) => a.name.localeCompare(b.name, 'es')).map(item).join('')}</div></fieldset>`).join('')}
        </div>
        <footer class="ficha-dialog__foot" style="flex-wrap:wrap"><span class="ficha-note" style="flex-basis:100%" data-learn-count aria-live="polite"></span><button type="button" class="btn-secondary" data-close>Más tarde</button><button type="submit" class="btn-primary" disabled>Aprender</button></footer>
      </form>`);
    const form = dlg.querySelector('[data-learn-form]');
    const boxes = [...form.querySelectorAll('input[name="spell"]')];
    const sync = () => {
      const on = boxes.filter((b) => b.checked);
      const cantrips = on.filter((b) => b.dataset.level === '0').length;
      const spells = on.length - cantrips;
      // Al llegar al cupo se bloquean las demás casillas
      for (const b of boxes) b.disabled = !b.checked && (b.dataset.level === '0' ? cantrips >= pend.cantrips : spells >= pend.spells);
      form.querySelector('[data-learn-count]').textContent = [pend.cantrips && `Trucos ${cantrips}/${pend.cantrips}`, pend.spells && `Conjuros ${spells}/${pend.spells}`].filter(Boolean).join(' · ');
      form.querySelector('[type="submit"]').disabled = !on.length;
    };
    form.addEventListener('change', sync);
    form.addEventListener('input', (e) => {
      if (!e.target.matches('[data-learn-q]')) return;
      const q = R.norm(e.target.value);
      for (const label of form.querySelectorAll('label[data-name]')) label.hidden = !!q && !label.dataset.name.includes(q);
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const picks = boxes.filter((b) => b.checked).map((b) => b.value);
      if (!picks.length) return;
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await learnSpells(picks, cc.classKey);
        dlg.close();
      } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
    });
    sync();
  }

  /** 'prep+' o 'prep-' si el conjuro se puede preparar o despreparar; null si no corresponde. */
  function prepareOp(s) {
    if (!canPrepare() || !d.spellcasting || !s.level || s.always || s.racial || s.racialUnlock) return null;
    const owner = spellOwner(s);
    const lim = owner.limits;
    if (!lim.caster?.prepared) return null;
    if (s.mine && s.prepared) return 'prep-';
    if (lim.spellbook) return s.mine ? 'prep+' : null;
    const inClass = R.classSpells(owner.classKey, buildOf(owner).subclass).some((x) => x.id === s.id && (!x.optional || !enabledBooks || enabledBooks.has('tasha')));
    return s.level <= lim.maxLevel && inClass ? 'prep+' : null;
  }

  /** Acciones de edición posibles para un conjuro, según el tipo de lanzador. */
  function spellOps(s) {
    if (!d.spellcasting || s.always || s.racial) return [];
    const prep = prepareOp(s);
    const prepOps = prep ? [[prep, prep === 'prep-' ? 'Despreparar' : 'Preparar']] : [];
    // Con el personaje aprobado solo se cambian los preparados y se eligen los conjuros pendientes.
    if (!canEditBuild()) {
      const cc = activeCaster();
      return !s.mine && learnable(cc).some((x) => x.id === s.id) ? [...prepOps, ['learn', 'Aprender gratis']] : prepOps;
    }
    const owner = spellOwner(s);
    const lim = owner.limits;
    const inClass = () => R.classSpells(owner.classKey, buildOf(owner).subclass).some((x) => x.id === s.id && (!x.optional || !enabledBooks || enabledBooks.has('tasha')));
    if (s.level === 0) return s.mine ? [['cantrip-', 'Olvidar']] : (lim.cantrips && inClass() ? [['cantrip+', 'Aprender']] : []);
    if (s.mine) {
      if (lim.spellbook) return [...prepOps, ['book-', 'Quitar del libro']];
      if (lim.caster?.known) return [['known-', 'Olvidar']];
      return prepOps;
    }
    if (s.level > lim.maxLevel || !inClass()) return [];
    if (lim.spellbook) return [['book+', 'Copiar al libro']];
    if (lim.caster?.known) return [['known+', 'Aprender']];
    return prepOps;
  }

  async function applySpellOp(id, op) {
    if (op === 'prep+' || op === 'prep-') return setPrepared(id, op === 'prep+');
    if (op === 'learn') return learnSpells([id], activeCaster().classKey).catch((e) => toast(e.message, 'error'));
    const b = character.sheet.build;
    const spell = spellCollections().todos.find((x) => x.id === id) || { id };
    const owner = spellOwner(spell);
    const sp = { ...(buildOf(owner).spells || {}) };
    const list = (k) => (Array.isArray(sp[k]) ? sp[k].slice() : []);
    const add = (k) => { sp[k] = [...new Set([...list(k), id])]; };
    const del = (k) => { sp[k] = list(k).filter((x) => x !== id); };
    ({
      'cantrip+': () => add('cantrips'), 'cantrip-': () => del('cantrips'),
      'book+': () => add('spellbook'), 'book-': () => { del('spellbook'); del('prepared'); },
      'known+': () => add('known'), 'known-': () => del('known')
    })[op]();
    try {
      // Clase inicial: build.spells; clase secundaria: build.multiclass[i].spells
      const nextBuild = owner.primary ? { ...b, spells: sp } : { ...b, multiclass: b.multiclass.map((m, i) => (i === owner.index ? { ...m, spells: sp } : m)) };
      await saveSheet({ build: nextBuild });
      renderAll(true);
      toast('Conjuros actualizados');
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  /** Preparar va por su propia ruta: el servidor controla el límite y sirve con el personaje aprobado. */
  let preparing = false;
  async function setPrepared(id, prepared) {
    if (preparing) return;
    preparing = true;
    const spell = spellCollections().todos.find((x) => x.id === id) || { id };
    const openRows = [...$('panel-hechizos').querySelectorAll('.spell-row[open][data-id]')].map((el) => el.dataset.id);
    try {
      const updated = await apiClient.setPreparedSpell(character.shortId, { spell: id, classKey: spellOwner(spell).classKey, prepared });
      character = { ...character, ...updated, editable: character.editable };
      derive();
      renderAll(true);
      for (const open of openRows) $('panel-hechizos').querySelector(`.spell-row[data-id="${CSS.escape(open)}"]`)?.setAttribute('open', '');
      $('panel-hechizos').querySelector(`[data-spell-mark][data-spell="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
      toast(prepared ? `Preparaste ${spell.name || 'el conjuro'}` : `Despreparaste ${spell.name || 'el conjuro'}`);
    } catch (e) {
      toast(e.message, 'error');
      renderSpellList();
    } finally {
      preparing = false;
    }
  }

  // Ícono del conjuro (images/spells/<id>.svg, game-icons.net CC BY 3.0) pintado con el color de su escuela
  const schoolIcon = (school, id) => {
    const [l, color] = SCHOOLS[school] || ['?', '#978ca8'];
    const img = id && SP.BY_ID && SP.BY_ID[id] && !SP.BY_ID[id].book ? `../images/spells/${encodeURIComponent(id)}.svg` : '';
    return img
      ? `<span class="spell-icon has-img" style="--c:${color};--img:url('${img}')" title="${esc(school)}" aria-hidden="true"><i></i></span>`
      : `<span class="spell-icon" style="--c:${color}" title="${esc(school)}" aria-hidden="true">${l}</span>`;
  };

  function spellRow(s) {
    const det = SD[s.id] || {};
    const act = d.spellActions.find((a) => a.id === s.id);
    const lvl = s.level ? `Nivel ${s.level}` : 'Truco';
    const tags = [
      s.always && '<span class="ficha-tag ficha-tag--seal">siempre preparado</span>',
      s.racial && '<span class="ficha-tag ficha-tag--seal">racial</span>',
      s.racialUnlock && `<span class="ficha-tag">${s.unlocked ? `desde nivel ${s.racialUnlock}` : `se desbloquea en nivel ${s.racialUnlock}`}</span>`,
      s.mine && s.level && s.prepared && !s.always && '<span class="ficha-tag ficha-tag--seal">preparado</span>',
      s.mine && s.level && s.prepared === false && '<span class="ficha-tag">en el libro</span>',
      s.conc && '<span class="ficha-tag">concentración</span>',
      s.ritual && '<span class="ficha-tag">ritual</span>'
    ].filter(Boolean).join(' ');
    const rolls = act ? [
      act.toHit !== undefined ? `<span class="spell-roll"><span class="col-label">ataque</span>${d20(`Ataque: ${s.name}`, act.toHit)}</span>` : '',
      act.save ? `<span class="spell-roll"><span class="col-label">salvación</span><span class="tabular">CD ${act.save.dc} ${esc(act.save.ability)}</span></span>` : '',
      act.damage ? `<span class="spell-roll"><span class="col-label">${esc(act.damageType || 'daño')}</span>${rollBtn(s.name, act.damage)}</span>` : '',
      act.heal ? `<span class="spell-roll"><span class="col-label">${esc(act.note)}</span>${rollBtn(`Curación: ${s.name}`, act.heal)}</span>` : '',
      act.note && !act.heal ? `<span class="text-xs text-silver-muted self-end">${esc(act.note)}</span>` : ''
    ].join('') : '';
    const racialNote = s.uses ? `<p class="text-sm text-silver-soft mb-2"><span class="col-label">uso racial</span> ${esc(s.uses)}. Característica: ${esc(s.castAbilityName)} (CD ${s.dc}, ataque ${sign(s.attack)}).</p>` : '';
    const ops = spellOps(s).map(([op, label]) => `<button type="button" class="btn-secondary !py-1 !px-3 text-sm" data-spell-op="${op}" data-spell="${esc(s.id)}">${label}</button>`).join('');
    const prep = prepareOp(s);
    const mark = prep ? `<button type="button" class="spell-mark" data-spell-mark data-spell-op="${prep}" data-spell="${esc(s.id)}" aria-pressed="${prep === 'prep-'}" aria-label="Preparado: ${esc(s.name)}" title="${prep === 'prep-' ? 'Despreparar' : 'Preparar'}"></button>`
      : s.always && s.level ? '<span class="spell-mark is-fixed" title="Siempre preparado" aria-hidden="true"></span>' : '';
    const row = `<details class="spell-row" data-id="${esc(s.id)}">
      <summary>
        ${schoolIcon(s.school, s.id)}
        <span class="spell-row__name"><span class="text-white-warm">${esc(s.name)}</span> ${tags}</span>
        <span class="spell-row__meta">${lvl} · ${esc(s.school)}</span>
        <span class="spell-row__facts"><span>${esc(TIME[s.time] || s.time)}</span><span>${esc(s.range)}</span><span>${esc(s.duration)}</span><span>${esc(s.components)}</span></span>
      </summary>
      <div class="spell-row__body">
        <dl class="spell-facts">
          <div><dt class="col-label">nivel</dt><dd>${lvl} · ${esc(s.school)}</dd></div>
          <div><dt class="col-label">tiempo</dt><dd>${esc(TIME[s.time] || s.time)}${s.ritual ? ' (ritual)' : ''}</dd></div>
          <div><dt class="col-label">alcance</dt><dd>${esc(s.range)}</dd></div>
          <div><dt class="col-label">componentes</dt><dd>${esc(s.components)}</dd></div>
          <div><dt class="col-label">duración</dt><dd>${s.conc ? 'Concentración, ' : ''}${esc(s.duration)}</dd></div>
          <div><dt class="col-label">clases</dt><dd>${esc(s.classes.join(', '))}</dd></div>
        </dl>
        ${racialNote}${rolls ? `<div class="spell-rolls">${rolls}</div>` : ''}
        <div class="md">${md(det.desc || s.text)}</div>
        ${det.higher ? `<div class="md mt-2"><p><strong>${s.level ? 'A niveles superiores.' : 'Mejora del truco.'}</strong> ${MD.inline(det.higher)}</p></div>` : ''}
        ${det.material ? `<p class="text-sm text-silver-muted mt-2"><span class="col-label">material</span> ${esc(det.material)}</p>` : ''}
        ${ops ? `<div class="flex flex-wrap gap-2 mt-3">${ops}</div>` : ''}
      </div>
    </details>`;
    return mark ? `<div class="spell-item">${mark}${row}</div>` : row;
  }

  // Conjuro racial que todavía no está en el catálogo de conjuros: nombre, nivel de desbloqueo y cómo se lanza
  function racialPlainRow(s) {
    return `<div class="spell-row spell-row--plain"><div class="spell-row__plain">${schoolIcon('', null)}<span class="spell-row__name"><span class="text-white-warm">${esc(s.name)}</span> <span class="ficha-tag ficha-tag--seal">racial</span> ${s.racialUnlock ? `<span class="ficha-tag">${s.unlocked ? `desde nivel ${s.racialUnlock}` : `se desbloquea en nivel ${s.racialUnlock}`}</span>` : '<span class="ficha-tag">truco</span>'}</span><span class="spell-row__meta">${esc(s.uses)} · ${esc(s.castAbilityName)} (CD ${s.dc})</span></div></div>`;
  }

  function renderSpellList() {
    const col = spellCollections()[spellView] || [];
    const q = R.norm(spellFilter.q);
    const list = col.filter((s) =>
      (!q || R.norm(`${s.name} ${s.text} ${s.school}`).includes(q)) &&
      (spellFilter.level === '' || s.level === Number(spellFilter.level)) &&
      (!spellFilter.school || s.school === spellFilter.school) &&
      (!spellFilter.conc || s.conc) && (!spellFilter.ritual || s.ritual)
    ).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'es'));
    const byLevel = [...new Set(list.map((s) => s.level))].map((l) => `
      <h3 class="spell-level">${l ? `Nivel ${l}` : 'Trucos'} <span>${list.filter((s) => s.level === l).length}</span></h3>
      ${list.filter((s) => s.level === l).map(spellRow).join('')}`).join('');
    const emptyMsg = { preparados: 'No tenés conjuros preparados.', lista: 'Tu lista está vacía.', disponibles: 'No quedan conjuros de tu clase para agregar.', todos: '' }[spellView];
    $('spellList').innerHTML = byLevel || `<p class="text-silver-soft py-3">${q || spellFilter.level !== '' || spellFilter.school || spellFilter.conc || spellFilter.ritual ? 'Ningún conjuro coincide con los filtros.' : emptyMsg}</p>`;
    $('spellCount').textContent = `${list.length} conjuro${list.length === 1 ? '' : 's'}`;
  }

  function renderSpells() {
    const sc = d.spellcasting;
    if (!sc && !d.racialSpells) {
      $('panel-hechizos').innerHTML = '<div class="ficha-folio"><h2>Hechizos</h2><p class="text-silver-soft">Este personaje no lanza conjuros.</p></div>';
      return;
    }
    let html = '';
    if (sc) {
      const used = usedSlots();
      const ac = activeCaster();
      const lim = ac.limits;
      const cols = spellCollections();
      // Con multiclase los contadores son los de la clase elegida
      const ofActive = (s) => !sc.classes?.length || (s.castClass || casterList().find((c) => c.primary)?.classKey) === ac.classKey;
      const nCantrips = cols.lista.filter((s) => s.level === 0 && !s.racial && ofActive(s)).length;
      const nPrepared = cols.lista.filter((s) => s.level > 0 && s.prepared && !s.always && ofActive(s)).length;
      const nBook = cols.lista.filter((s) => s.level > 0 && !s.always && ofActive(s)).length;
      const box = (label, value, note) => `<div class="spell-box"><span class="col-label">${label}</span><span class="spell-box__v">${value}</span>${note ? `<span class="ficha-note">${note}</span>` : ''}</div>`;
      const casters = casterList();
      const classChips = casters.length > 1 ? `<div class="spell-classes" role="group" aria-label="Clase lanzadora">${casters.map((c) => `<button type="button" class="chip" data-spell-class="${esc(c.classKey)}" aria-pressed="${c.classKey === ac.classKey}">${esc(c.className)} ${c.level || ''} <span class="chip__n">CD ${c.dc}</span></button>`).join('')}</div>` : '';
      const boxes = [
        box('característica', esc(ac.abilityName || sc.abilityName), casters.length > 1 ? esc(ac.className) : ''),
        box('cd de salvación', ac.dc ?? sc.dc, `8 + ${d.proficiencyBonus} + ${sign((ac.dc ?? sc.dc) - 8 - d.proficiencyBonus)}`),
        box('ataque de conjuro', d20(`Ataque de conjuro${casters.length > 1 ? ` (${ac.className})` : ''}`, ac.attack ?? sc.attack)),
        lim.prepared ? box('preparados', `${nPrepared}<small>/${lim.prepared}</small>`, lim.spellbook ? `${nBook} en el libro` : '') : lim.known ? box('conocidos', `${nBook}<small>/${lim.known}</small>`) : '',
        lim.cantrips ? box('trucos', `${nCantrips}<small>/${lim.cantrips}</small>`) : ''
      ].filter(Boolean).join('');
      const slotCols = Array.from({ length: 9 }, (_, i) => {
        const lvl = i + 1;
        const s = sc.slots.find((x) => x.level === lvl);
        const u = Math.min(used[lvl] || 0, s?.total || 0);
        return `<div class="slot-col" ${s ? '' : 'data-empty="true"'}>
          <span class="col-label">${lvl}</span>
          ${s ? `<span class="ficha-slots">${Array.from({ length: s.total }, (_, j) => `<button type="button" class="ficha-slot" data-slot="${lvl}" data-i="${j}" aria-pressed="${j < u}" aria-label="Espacio de nivel ${lvl} ${j + 1}${j < u ? ', gastado' : ''}"></button>`).join('')}</span><span class="text-xs text-silver-muted tabular">${s.total - u}/${s.total}</span>` : '<span class="text-silver-muted" aria-label="sin espacios">—</span>'}
        </div>`;
      }).join('');
      const schools = [...new Set(SP.SPELLS.map((s) => s.school))].sort((a, b) => a.localeCompare(b, 'es'));
      // Multiclase con brujo: la Magia del pacto se lleva aparte de los espacios de la tabla multiclase
      const pact = sc.pactSlots?.length ? sc.pactSlots.map((p) => {
        const u = Math.min(used[`p${p.level}`] || 0, p.total);
        return `<div class="slot-col"><span class="col-label">${p.level}</span><span class="ficha-slots">${Array.from({ length: p.total }, (_, j) => `<button type="button" class="ficha-slot" data-slot="p${p.level}" data-i="${j}" aria-pressed="${j < u}" aria-label="Espacio de pacto de nivel ${p.level} ${j + 1}${j < u ? ', gastado' : ''}"></button>`).join('')}</span><span class="text-xs text-silver-muted tabular">${p.total - u}/${p.total}</span></div>`;
      }).join('') : '';
      const mcNote = sc.multiclassTable ? `<p class="text-sm text-silver-muted mt-2">Multiclase: nivel de lanzador ${sc.casterLevel} (tabla de lanzador multiclase). Cada clase prepara o conoce sus conjuros según su propio nivel.</p>` : '';
      html += `<div class="ficha-folio">
        <h2>Lanzamiento de conjuros</h2>
        ${classChips}
        <div class="spell-boxes">${boxes}</div>
        <div class="flex flex-wrap items-baseline justify-between gap-2 mt-4">
          <h3 class="!m-0">Espacios de conjuro${sc.pact ? ' (pacto)' : ''}</h3>
          ${sc.slots.length || pact ? `<button type="button" id="longRest" class="text-sm text-silver-soft hover:text-violet-bright px-2 py-1">${sc.pact ? 'Descanso corto o largo' : 'Descanso largo'}: recuperar espacios</button>` : ''}
        </div>
        <div class="slot-row" aria-label="Espacios por nivel; tocá uno para gastarlo">${slotCols}</div>
        ${mcNote}
        ${pact ? `<h3 class="!mb-1 mt-4">Magia del pacto (brujo)</h3><p class="text-sm text-silver-muted mb-2">Se recuperan con un descanso corto o largo.</p><div class="slot-row slot-row--pact" style="--cols:${sc.pactSlots.length}">${pact}</div>` : ''}
      </div>
      <div class="ficha-folio">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 class="!mb-0">Listado de conjuros</h2><span id="spellCount" class="text-sm text-silver-muted"></span>
        </div>
        ${casters.filter((c) => learnable(c).length).map((c) => `<p class="text-sm text-silver-soft mb-2">Te ${pendingPicks(c).cantrips + pendingPicks(c).spells === 1 ? 'queda' : 'quedan'} <strong>${esc(pendingText(pendingPicks(c)))}</strong> gratis${casters.length > 1 ? ` de ${esc(c.className)}` : ''} por elegir. <button type="button" class="btn-primary !py-1 !px-3 text-sm" data-learn="${esc(c.classKey)}">Elegir ahora</button></p>`).join('')}
        <div class="subtabs" role="group" aria-label="Qué conjuros mostrar">${SPELL_VIEWS.map(([k, l]) => `<button type="button" class="chip" data-spell-view="${k}" aria-pressed="${spellView === k}">${l} <span class="chip__n">${cols[k].length}</span></button>`).join('')}</div>
        <div class="spell-filters">
          <label class="search grow"><span class="sr-only">Buscar conjuro</span><input type="search" class="ficha-field" data-spell-filter="q" placeholder="Buscar por nombre o efecto…" value="${esc(spellFilter.q)}"></label>
          <label><span class="sr-only">Nivel</span><select class="ficha-field" data-spell-filter="level"><option value="">Todos los niveles</option>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((l) => SP.SPELLS.some((s) => s.level === l)).map((l) => `<option value="${l}" ${String(spellFilter.level) === String(l) ? 'selected' : ''}>${l ? `Nivel ${l}` : 'Trucos'}</option>`).join('')}</select></label>
          <label><span class="sr-only">Escuela</span><select class="ficha-field" data-spell-filter="school"><option value="">Todas las escuelas</option>${schools.map((s) => `<option ${spellFilter.school === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
          <button type="button" class="chip" data-spell-toggle="conc" aria-pressed="${spellFilter.conc}">Concentración</button>
          <button type="button" class="chip" data-spell-toggle="ritual" aria-pressed="${spellFilter.ritual}">Ritual</button>
        </div>
        ${canPrepare() && lim.prepared ? `<p class="text-sm text-silver-soft mb-2">Tocá el círculo de un conjuro para prepararlo o desprepararlo${lim.spellbook ? ' (solo los de tu libro)' : ' (para sumar otros, mirá en Disponibles)'}. Se cambian después de un descanso largo.</p>` : ''}
        ${canEditBuild() ? '<p class="text-xs text-silver-muted mb-2">Abrí un conjuro para aprenderlo, olvidarlo o copiarlo al libro.</p>' : ''}
        <div id="spellList"></div>
      </div>`;
    }
    if (d.racialSpellList?.length) html += `<div class="ficha-folio"><h2>Conjuros raciales</h2><p class="text-sm text-silver-soft mb-2">Los conjuros de tu raza se lanzan sin gastar espacios: los trucos a voluntad y el resto una vez por descanso largo, desde el nivel indicado.</p>${d.racialSpellList.map((s) => (s.resolved ? spellRow(s) : racialPlainRow(s))).join('')}</div>`;
    else if (d.racialSpells) html += `<div class="ficha-folio"><h2>Conjuros raciales</h2><div class="md">${md(d.traits.race.find((t) => t.name === 'Conjuros raciales')?.text || d.racialSpells)}</div></div>`;
    $('panel-hechizos').innerHTML = html;
    if (sc) renderSpellList();
  }

  // ─────────────── Equipo ───────────────
  const COLS = 9, MIN_ROWS = 4;
  const RARITY = { comun: 'común', infrecuente: 'infrecuente', raro: 'raro', muy_raro: 'muy raro', legendario: 'legendario', artefacto: 'artefacto' };
  const KIND_LABEL = { arma: 'Arma', armadura: 'Armadura', escudo: 'Escudo', proteccion: 'Protección', equipo: 'Equipo' };
  const INV_FILTERS = [['todo', 'Todo'], ['equipado', 'Equipado'], ['transportado', 'Transportado'], ['arma', 'Armas'], ['defensa', 'Armaduras y escudos'], ['equipo', 'Otros']];
  const lbFmt = (n) => (Math.round(n * 100) / 100).toLocaleString('es-AR');
  const kg = (lb) => (Math.round(lb * 0.4536 * 10) / 10).toLocaleString('es-AR');
  let selectedKey = null;
  let invFilter = 'todo';

  const ICON_TYPE = { arma: 'arma', armadura: 'armadura', escudo: 'escudo', proteccion: 'baratija' };
  const iconOf = (it) => ICONS.iconFor({ ...it, icon: it.icon && MD.safeUrl(it.icon) ? it.icon : null, type: it.type && ICONS.DEFAULTS[it.type] ? it.type : ICON_TYPE[it.kind] || 'objeto' });

  /** Todo lo que lleva: lo derivado (con equipado y CA) más lo que vino del bot sin ficha de objeto. */
  function allItems() {
    const list = d.items.map((it) => ({ ...it, origin: it.origin === 'start' ? `Equipo inicial${it.source ? ` · ${it.source}` : ''}` : it.origin === 'inv' ? (character.mode === 'COMUNIDAD' ? 'Entregado por un DM' : 'Inventario de la Cripta') : 'Objeto propio', from: it.origin }));
    if (inventory) {
      (inventory.legacy || []).forEach((l, i) => {
        const name = typeof l === 'string' ? l : l?.nombre || l?.name || '';
        if (name) list.push({ key: `legacy:${i}`, name, qty: Number(l?.cantidad || l?.quantity) || 1, lb: null, kind: 'equipo', equippable: false, equipped: false, origin: 'Del bot (sin ficha de objeto)', from: 'legacy', magic: 0, acBonus: 0 });
      });
    }
    return list;
  }

  const matches = (it, k) => ({
    todo: true, equipado: it.equipped, transportado: !it.equipped, arma: it.kind === 'arma' || !!it.weapon,
    defensa: it.kind === 'armadura' || it.kind === 'escudo' || it.kind === 'proteccion', equipo: it.kind === 'equipo'
  })[k];
  const filterItems = (items) => items.filter((it) => matches(it, invFilter));

  function acPanel() {
    const ac = d.armorClass;
    const parts = ac.parts.map((p) => `<span class="ac-part${p.effect ? ' is-effect' : ''}"><span class="ac-part__v">${p.value < 0 ? `−${-p.value}` : p.value}</span><span class="ac-part__l">${esc(p.label)}</span></span>`).join('<span class="ac-op" aria-hidden="true">+</span>');
    const fx = ac.effects.map((e) => `<button type="button" class="chip" data-effect="${e.id}" aria-pressed="${e.active}" title="${esc(e.text)}">${esc(e.name)}${e.value ? ` <span class="chip__n">+${e.value}</span>` : ''}</button>`).join('');
    return `<div class="ficha-folio">
      <div class="flex flex-wrap items-baseline justify-between gap-2"><h2 class="!mb-0">Defensa</h2>
        ${ac.auto ? '<span class="text-xs text-silver-muted">Se usa sola la mejor combinación que tenés. Equipá algo para elegir vos.</span>'
          : canEditSheet() ? '<button type="button" class="text-sm text-silver-soft hover:text-violet-bright px-2 py-1" data-equip-auto>Volver a elegir automáticamente</button>' : ''}</div>
      <div class="ac-eq" aria-label="Clase de armadura ${ac.ac}: ${esc(ac.detail)}">
        <span class="ac-total"><span class="col-label">ca</span><span class="ficha-big">${ac.ac}</span></span>
        <span class="ac-op" aria-hidden="true">=</span>${parts}
      </div>
      ${ac.warnings.map((w) => `<p class="inv-warn">${esc(w)}</p>`).join('')}
      <div class="mt-3"><span class="col-label">efectos activos</span><div class="chips mt-1">${fx}</div>
        <p class="text-xs text-silver-muted mt-1">Se recuerdan en este navegador; apagalos cuando termine el conjuro.</p></div>
    </div>`;
  }

  // ─────────────── Consumibles: se usan manteniendo apretado y no vuelven ───────────────
  const HOLD_MS = 1500;
  let hold = null; // { btn, timer }

  /** Si este objeto se puede gastar desde acá, el verbo del botón; si no, null. */
  function consumeVerb(sel) {
    if (shared) return null;
    let ok = false;
    if (sel.from === 'inv' && canEditSheet()) {
      const en = (inventory?.entries || []).find((x) => `inv:${x.id}` === sel.key);
      ok = !!en && (en.consumable ?? R.isConsumable(en.item));
    } else if (sel.from === 'item' && canEditItems()) ok = R.isConsumable(sel);
    return ok ? (/^(poci|elixir|ant[ií])/i.test(sel.name) ? 'tomar' : 'usar') : null;
  }

  function consumeBlock(sel) {
    const verb = consumeVerb(sel);
    if (!verb) return '';
    return `<div class="consume">
      <p class="inv-warn" id="consumeWarn">⚠️ Si lo ${verb === 'tomar' ? 'tomás' : 'usás'}, se retira de tu personaje <strong>para siempre</strong>. No suma vida solo: el efecto se resuelve en la mesa.</p>
      <button type="button" class="btn-primary !py-1.5 !px-3 text-sm consume__btn" data-consume="${esc(sel.key)}" aria-describedby="consumeWarn" style="--hold:${HOLD_MS}ms"><span>Mantené apretado para ${verb}</span></button>
    </div>`;
  }

  async function consumeItem(key) {
    try {
      let name, left;
      if (key.startsWith('inv:')) {
        const url = `/characters/${encodeURIComponent(character.shortId)}/inventory`;
        ({ item: name, left } = await apiClient.post(`${url}/${encodeURIComponent(key.slice(4))}/consume`, {}));
        inventory = await apiClient.get(url);
      } else {
        const items = (character.sheet.items || []).map((x) => ({ ...x }));
        const it = items.find((x) => `item:${x.id}` === key);
        if (!it) return;
        name = it.name; left = (Number(it.qty) || 1) - 1;
        it.qty = left;
        await saveSheet({ items: left > 0 ? items : items.filter((x) => x !== it) });
      }
      if (!left) selectedKey = null;
      derive();
      renderHead(); renderEquipment(); renderActions();
      toast(left ? `Usaste ${name}. Te quedan ${left}.` : `Usaste ${name}. Ya no te queda.`);
    } catch (e) {
      toast(e.message, 'error');
      renderEquipment();
    }
  }

  function startHold(btn) {
    if (hold || btn.disabled) return;
    btn.classList.add('is-holding');
    hold = {
      btn,
      timer: setTimeout(() => {
        hold = null;
        btn.classList.remove('is-holding');
        btn.disabled = true;
        consumeItem(btn.dataset.consume);
      }, HOLD_MS)
    };
  }

  function cancelHold() {
    if (!hold) return;
    clearTimeout(hold.timer);
    hold.btn.classList.remove('is-holding');
    hold = null;
  }

  function bindHold() {
    const target = (e) => e.target.closest?.('[data-consume]');
    document.addEventListener('pointerdown', (e) => { const b = target(e); if (b && e.button === 0) startHold(b); });
    ['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, cancelHold));
    document.addEventListener('pointerout', (e) => { if (hold && target(e) === hold.btn && !hold.btn.contains(e.relatedTarget)) cancelHold(); });
    document.addEventListener('keydown', (e) => { const b = target(e); if (b && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) startHold(b); } });
    document.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') cancelHold(); });
    document.addEventListener('focusout', cancelHold);
    document.addEventListener('contextmenu', (e) => { if (target(e)) e.preventDefault(); });
  }
  bindHold();

  function itemDetail(sel) {
    if (!sel) return '<p class="text-sm text-silver-muted mt-3">Tocá un casillero para ver el objeto.</p>';
    const atk = d.attacks.find((a) => a.item === sel.key);
    const facts = [
      KIND_LABEL[sel.kind] + (sel.subcategory ? ` · ${sel.subcategory}` : ''),
      sel.rarity && sel.rarity !== 'comun' ? RARITY[sel.rarity] : '',
      sel.weapon ? `${sel.weapon.dice} ${sel.weapon.type}${sel.weapon.props.length ? ` · ${sel.weapon.props.join(', ')}` : ''}` : '',
      sel.armorInfo ? `CA ${sel.armorInfo.base}${sel.armorInfo.dexMax === 0 ? '' : sel.armorInfo.dexMax ? ' + Des (máx. 2)' : ' + Des'} · ${sel.armorInfo.type}${sel.armorInfo.strength ? ` · Fue ${sel.armorInfo.strength}` : ''}` : '',
      sel.kind === 'escudo' ? '+2 CA' : '', sel.acBonus ? `+${sel.acBonus} CA` : '', sel.magic ? `mágico ${sign(sel.magic)}` : ''
    ].filter(Boolean);
    const buttons = [
      canEditSheet() && !shared && sel.kind !== 'armadura' ? (() => {
        const h = hands();
        return ['main', 'off'].map((hand) => (h[hand]?.key === sel.key
          ? `<button type="button" class="btn-secondary !py-1.5 !px-3 text-sm" data-hand-set="${hand}" data-key="">Sacar de la ${HANDS[hand].toLowerCase()}</button>`
          : `<button type="button" class="btn-secondary !py-1.5 !px-3 text-sm" data-hand-set="${hand}" data-key="${esc(sel.key)}">A la ${HANDS[hand].toLowerCase()}</button>`)).join('');
      })() : '',
      sel.equippable && canEditSheet() && (sel.kind === 'armadura' || !(isWeapon(sel) || sel.kind === 'escudo')) ? `<button type="button" class="btn-primary !py-1.5 !px-3 text-sm" data-equip="${esc(sel.key)}">${sel.equipped ? 'Quitar' : 'Equipar'}</button>` : '',
      atk ? d20(`Ataque: ${atk.name}`, atk.toHit) + rollBtn(`Daño: ${atk.name}`, atk.damage) : '',
      sel.options && canEditSheet() && !shared ? sel.options.map((o, k) => `<button type="button" class="btn-secondary !py-1.5 !px-3 text-sm inv-pick" data-pick="${esc(sel.key)}" data-option="${k}" title="Quedarte con: ${esc(o)}"><span class="inv-pick__letter">${String.fromCharCode(65 + k)}</span> ${esc(o)}</button>`).join('') : '',
      sel.from === 'item' && canEditItems() ? `<button type="button" class="btn-secondary !py-1.5 !px-3 text-sm" data-item-edit="${esc(sel.key)}">Editar</button><button type="button" class="text-sm text-silver-muted hover:text-red-200 px-2 py-1" data-item-del="${esc(sel.key)}">Eliminar</button>` : '',
      sel.from === 'start' && character.adminView && !shared ? `<button type="button" class="btn-secondary !py-1.5 !px-3 text-sm" data-start-del="${esc(sel.key)}">Quitar del equipo inicial</button>` : ''
    ].join('');
    return `<div class="inv-detail" aria-live="polite">
      <span class="inv-detail__icon inv-icon">${iconOf(sel)}</span>
      <div class="min-w-0 grow">
        <p class="text-white-warm text-lg leading-tight">${esc(sel.name)}${sel.equipped ? ' <span class="ficha-tag ficha-tag--seal">equipado</span>' : ''}</p>
        <p class="text-sm text-silver-muted">${facts.map(esc).join(' · ')}</p>
        <p class="text-sm text-silver-soft mt-1">Cantidad ${sel.qty} · Peso ${sel.lb == null ? 'sin dato' : `${lbFmt(sel.lb)} lb c/u (${lbFmt(sel.lb * sel.qty)} lb)`}${sel.price ? ` · Precio ${esc(sel.price)}` : ''}${sel.value ? ` · Valor ${sel.value} blines` : ''}</p>
        ${sel.desc ? `<div class="mt-2">${clamp(md(sel.desc), 5)}</div>` : ''}
        ${sel.options ? `<p class="text-sm text-violet-soft mt-1">${canEditSheet() && !shared ? 'Elegí una opción y te quedás solo con esa:' : `Elección pendiente entre ${sel.options.length} opciones.`}</p>` : ''}
        <p class="text-xs text-silver-muted mt-1">${esc(sel.origin)}</p>
        ${buttons ? `<div class="flex flex-wrap items-center gap-2 mt-2">${buttons}</div>` : ''}
        ${consumeBlock(sel)}
      </div>
    </div>`;
  }

  function renderEquipment() {
    const items = allItems();
    const known = items.filter((i) => i.lb != null);
    const total = known.reduce((sum, i) => sum + i.lb * i.qty, 0);
    const unknown = items.length - known.length;
    const { capacity, pushDragLift } = d.carry;
    const over = total > capacity;
    const pct = Math.min(100, capacity ? (total / capacity) * 100 : 0);
    // Lo que está en las manos sale de la mochila
    const h = hands();
    const inHand = new Set([h.main?.key, h.off?.key].filter(Boolean));
    const shown = filterItems(items).filter((it) => !inHand.has(it.key));
    // Múltiplo de 18 para que la grilla cierre completa con 9 columnas (escritorio) y con 6 (móvil)
    const slotCount = Math.max(COLS * MIN_ROWS, Math.ceil(shown.length / 18) * 18);
    const slots = Array.from({ length: slotCount }, (_, i) => {
      const it = shown[i];
      if (!it) return '<li class="inv-slot" data-empty="true" aria-hidden="true"></li>';
      const label = `${it.name}${it.qty > 1 ? `, ${it.qty} unidades` : ''}${it.equipped ? ', equipado' : ''}`;
      return `<li class="inv-slot" ${it.rarity && it.rarity !== 'comun' ? `data-rarity="${esc(it.rarity)}"` : ''} ${it.equipped ? 'data-equipped="true"' : ''}>
        <button type="button" class="inv-item" data-inv="${esc(it.key)}" aria-pressed="${selectedKey === it.key}" aria-label="${esc(label)}" title="${esc(label)}">
          <span class="inv-icon">${iconOf(it)}</span>
          ${it.qty > 1 ? `<span class="inv-qty">${it.qty}</span>` : ''}
          ${it.equipped ? '<span class="inv-eq" aria-hidden="true"></span>' : ''}
        </button></li>`;
    }).join('');
    const sel = items.find((i) => i.key === selectedKey);
    const status = inventory === null ? '<p class="text-xs text-silver-muted mt-2">Cargando el inventario de la Cripta…</p>'
      : inventory === false ? '<p class="text-xs text-red-200 mt-2">No se pudo cargar el inventario de la Cripta; se muestra solo el equipo de la ficha.</p>' : '';
    const addBtn = canEditItems() ? '<button type="button" class="btn-primary !py-1.5 !px-3 text-sm" data-item-new>Añadir objeto</button>'
      : character.mode === 'CRIPTA' ? '<a href="mercado.html" class="text-sm text-violet-soft hover:text-violet-bright">Conseguir objetos en el Mercado →</a>' : '';
    const chips = INV_FILTERS.map(([k, l]) => `<button type="button" class="chip" data-inv-filter="${k}" aria-pressed="${invFilter === k}">${l} <span class="chip__n">${items.filter((it) => matches(it, k)).length}</span></button>`).join('');
    $('panel-equipo').innerHTML = `
      ${acPanel()}
      <div class="ficha-folio">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="!mb-0">Inventario</h2>
          <div class="flex flex-wrap items-center gap-3">
            ${inventory && character.mode === 'CRIPTA' ? `<span class="text-silver-soft"><span class="col-label">blines</span> <strong class="tabular text-white-warm">${Number(inventory.balance || 0).toLocaleString('es-AR')}</strong></span>` : ''}
            ${addBtn}
          </div>
        </div>
        <div class="inv-carry ${over ? 'is-over' : ''}">
          <div class="flex flex-wrap justify-between gap-2 text-sm">
            <span><span class="col-label">carga</span> <strong class="tabular">${lbFmt(total)}</strong> / ${lbFmt(capacity)} lb <span class="text-silver-muted">(${kg(total)} / ${kg(capacity)} kg)</span></span>
            <span class="text-silver-muted">Empujar, arrastrar o levantar: ${lbFmt(pushDragLift)} lb</span>
          </div>
          <div class="inv-bar" role="meter" aria-label="Carga" aria-valuemin="0" aria-valuemax="${capacity}" aria-valuenow="${Math.round(total)}"><span style="width:${pct}%"></span></div>
          ${over ? `<p class="inv-warn" role="alert">Sobrecargado: llevás ${lbFmt(total - capacity)} lb de más. Con más peso que tu capacidad de carga (Fuerza × 15) solo podés empujar o arrastrar, y tu velocidad baja a 5 pies.</p>` : ''}
          <p class="text-xs text-silver-muted mt-1">Capacidad = Fuerza ${d.abilities.find((a) => a.key === 'FUE').score} × 15 lb.${unknown ? ` ${unknown} objeto${unknown > 1 ? 's' : ''} sin peso cargado no suma${unknown > 1 ? 'n' : ''}.` : ''}</p>
        </div>
        <div class="chips mb-2" role="group" aria-label="Filtrar inventario">${chips}</div>
        <ul class="inv-grid" style="--cols:${COLS}" aria-label="Casilleros de inventario">${slots}</ul>
        ${handsHtml()}
        ${itemDetail(sel)}
        ${status}
        ${character.adminView && !shared ? `<form data-start-add class="flex flex-wrap items-end gap-2 mt-3">
          <label class="grow text-sm text-silver-soft">Administración: agregar al equipo inicial<input name="item" class="ficha-field w-full" minlength="2" maxlength="80" required placeholder="Ej.: Espada larga"></label>
          <button type="submit" class="btn-secondary !py-1.5 !px-3 text-sm">Agregar</button>
        </form>` : ''}
      </div>
      <div class="ficha-folio"><h2>Competencias</h2>
        <ul class="ficha-rows">
          <li><span class="grow"><span class="text-violet-soft">Armaduras:</span> ${esc(d.proficiencies.armor.join(', ') || 'ninguna')}</span></li>
          <li><span class="grow"><span class="text-violet-soft">Armas:</span> ${esc(d.proficiencies.weapons.join(', ') || '—')}</span></li>
        </ul>
      </div>`;
    applyClamps($('panel-equipo'));
    if (!$('panel-equipo').dataset.dragWired) { $('panel-equipo').dataset.dragWired = '1'; wireHandsDrag($('panel-equipo')); }
    else if (canEditSheet() && !shared) $('panel-equipo').querySelectorAll('.inv-grid .inv-item').forEach((b) => { b.draggable = true; b.dataset.drag = b.dataset.inv; });
  }

  async function loadInventory() {
    try {
      inventory = await apiClient.get(`/characters/${encodeURIComponent(character.shortId)}/inventory`);
    } catch {
      inventory = false;
    }
    if (d && !d.legacy) { derive(); renderHead(); renderEquipment(); renderActions(); }
  }

  // Equipo inicial: lo agregan y quitan los admins (la API lo vuelve a comprobar)
  async function changeStartEquipment(body, msg) {
    try {
      const out = await apiClient.post(`/characters/${encodeURIComponent(character.shortId)}/start-equipment`, body);
      character = { ...character, sheet: out.sheet };
      selectedKey = null;
      derive();
      renderHead(); renderEquipment(); renderActions();
      toast(msg);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  document.addEventListener('submit', (e) => {
    const form = e.target.closest?.('[data-start-add]');
    if (!form || !character) return;
    e.preventDefault();
    changeStartEquipment({ add: new FormData(form).get('item') }, 'Objeto agregado');
  });

  async function setEquipped(list, msg) {
    try {
      await saveSheet({ equipped: list });
      renderHead(); renderEquipment(); renderActions();
      toast(msg);
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  // ─────────────── Manos ───────────────
  // sheet.hands = { main, off } con claves de objeto. Sin elegir, se deducen del equipo equipado.
  const HANDS = { main: 'Mano principal', off: 'Mano secundaria' };
  const twoHanded = (it) => !!it?.weapon?.props?.some((p) => /a dos manos/i.test(p));
  const isWeapon = (it) => it?.kind === 'arma' || !!it?.weapon;
  function hands() {
    const byKey = (k) => (k ? d.items.find((i) => i.key === k) : null);
    const h = character.sheet.hands;
    if (h && typeof h === 'object') return { main: byKey(h.main) || null, off: byKey(h.off) || null, explicit: true };
    const eq = d.items.filter((i) => i.equipped);
    const weapons = eq.filter(isWeapon);
    const main = weapons[0] || null;
    const off = eq.find((i) => i.kind === 'escudo') || (main && !twoHanded(main) ? weapons[1] : null) || null;
    return { main, off, explicit: false };
  }

  /** Pone `key` en una mano (null = vaciarla) y ajusta lo equipado. */
  async function setHand(hand, key) {
    const it = key ? d.items.find((i) => i.key === key) : null;
    if (it && it.kind === 'armadura') return toast('La armadura se viste, no va en la mano', 'error');
    const cur = hands();
    const next = { main: cur.main?.key || null, off: cur.off?.key || null };
    const other = hand === 'main' ? 'off' : 'main';
    if (key && next[other] === key) next[other] = next[hand]; // intercambia
    next[hand] = key;
    if (it && twoHanded(it)) { next.main = key; next.off = null; }
    else if (hand === 'off' && key && twoHanded(d.items.find((i) => i.key === next.main))) next.main = null;
    // Equipado: lo que está en las manos (armas y escudo) + lo que ya llevaba puesto fuera de las manos
    const handKind = (i) => isWeapon(i) || i.kind === 'escudo';
    const worn = d.items.filter((i) => i.equipped && !handKind(i)).map((i) => i.key);
    const held = [next.main, next.off].filter(Boolean).filter((k) => { const i = d.items.find((x) => x.key === k); return i && handKind(i) && i.equippable !== false; });
    try {
      await saveSheet({ hands: next, equipped: [...new Set([...worn, ...held])] });
      renderHead(); renderEquipment(); renderActions();
      toast(key ? `${it.name}: ${HANDS[it && twoHanded(it) ? 'main' : hand].toLowerCase()}${it && twoHanded(it) ? ' (a dos manos)' : ''}` : `${HANDS[hand]}: libre`);
    } catch (e) { toast(e.message, 'error'); }
  }

  function handsHtml() {
    const h = hands();
    const edit = canEditSheet() && !shared;
    const slot = (hand) => {
      const it = h[hand];
      const busy = hand === 'off' && !it && twoHanded(h.main);
      const inner = it
        ? `<button type="button" class="inv-item hand__item" data-inv="${esc(it.key)}" ${edit ? `draggable="true" data-drag="${esc(it.key)}" data-from="${hand}"` : ''} aria-label="${esc(`${HANDS[hand]}: ${it.name}`)}" title="${esc(it.name)}"><span class="inv-icon">${iconOf(it)}</span></button>
           <span class="hand__name">${esc(it.name)}${twoHanded(it) ? ' <span class="ficha-tag">a dos manos</span>' : ''}</span>`
        : `<span class="hand__empty">${busy ? 'Ocupada: arma a dos manos' : edit ? 'Arrastrá un objeto acá' : 'Libre'}</span>`;
      return `<div class="hand" data-hand="${hand}" ${busy ? 'data-busy="true"' : ''} aria-label="${HANDS[hand]}">
        <span class="col-label">${HANDS[hand]}</span>
        <div class="hand__slot">${inner}</div>
        ${it && edit ? `<button type="button" class="hand__clear" data-hand-set="${hand}" data-key="" aria-label="Guardar ${esc(it.name)} en el inventario">Guardar</button>` : ''}
      </div>`;
    };
    return `<div class="hands" role="group" aria-label="Manos">${slot('main')}${slot('off')}</div>
      ${edit ? '<p class="text-xs text-silver-muted">Arrastrá entre la mochila y las manos, o tocá un objeto y elegí la mano. Lo que tenés en la mano queda equipado.</p>' : ''}`;
  }

  function wireHandsDrag(root) {
    if (!canEditSheet() || shared) return;
    root.querySelectorAll('.inv-grid .inv-item').forEach((b) => { b.draggable = true; b.dataset.drag = b.dataset.inv; });
    root.addEventListener('dragstart', (e) => {
      const el = e.target.closest('[data-drag]');
      if (!el) return;
      e.dataTransfer.setData('text/plain', JSON.stringify({ key: el.dataset.drag, from: el.dataset.from || 'bag' }));
      e.dataTransfer.effectAllowed = 'move';
      root.classList.add('is-dragging');
    });
    root.addEventListener('dragend', () => { root.classList.remove('is-dragging'); root.querySelectorAll('.is-over').forEach((x) => x.classList.remove('is-over')); });
    const target = (e) => e.target.closest('.hand, .inv-grid');
    root.addEventListener('dragover', (e) => { const t = target(e); if (!t) return; e.preventDefault(); t.classList.add('is-over'); });
    root.addEventListener('dragleave', (e) => { const t = target(e); if (t && !t.contains(e.relatedTarget)) t.classList.remove('is-over'); });
    root.addEventListener('drop', (e) => {
      const t = target(e);
      if (!t) return;
      e.preventDefault();
      t.classList.remove('is-over');
      let data; try { data = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; }
      if (t.classList.contains('hand')) { if (data.from !== t.dataset.hand) setHand(t.dataset.hand, data.key); }
      else if (data.from === 'main' || data.from === 'off') setHand(data.from, null); // de la mano a la mochila
    });
  }

  function toggleEquip(key) {
    const it = d.items.find((i) => i.key === key);
    if (!it) return;
    let on = (d.equippedExplicit ? character.sheet.equipped : d.items.filter((i) => i.equipped).map((i) => i.key)).filter((k) => d.items.some((i) => i.key === k));
    if (on.includes(key)) on = on.filter((k) => k !== key);
    else {
      // Una sola armadura y un solo escudo a la vez
      if (it.kind === 'armadura' || it.kind === 'escudo') on = on.filter((k) => d.items.find((i) => i.key === k)?.kind !== it.kind);
      on.push(key);
    }
    setEquipped(on, it.equipped ? `${it.name}: quitado` : `${it.name}: equipado`);
  }

  // ─── Modal para añadir o editar objetos (modo libre) ───
  const DAMAGE_TYPES = ['contundente', 'cortante', 'perforante', 'ácido', 'frío', 'fuego', 'fuerza', 'necrótico', 'psíquico', 'radiante', 'relámpago', 'trueno', 'veneno'];
  const GEAR_CATS = ['Equipo de aventuras', 'Herramienta', 'Consumible', 'Poción', 'Pergamino', 'Anillo', 'Amuleto', 'Capa', 'Varita o bastón', 'Objeto maravilloso', 'Tesoro', 'Munición', 'Montura o vehículo'];
  const ITEM_TABS = [['arma', 'Armas'], ['armadura', 'Armaduras'], ['equipo', 'Equipo de aventuras']];
  const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  function openItemDialog(existing) {
    const it = existing ? { ...existing } : { id: newId(), category: 'arma', qty: 1, proficiency: 'auto' };
    let tab = it.category === 'escudo' ? 'armadura' : it.category || 'arma';
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
    const weaponOpts = ['simple', 'martial'].map((cat) => `<optgroup label="${cat === 'simple' ? 'Armas sencillas' : 'Armas marciales'}">${C.WEAPONS.filter((w) => w.cat === cat).map((w) => opt(w.id, w.name, it.base)).join('')}</optgroup>`).join('');
    const armorOpts = ['ligera', 'media', 'pesada'].map((t) => `<optgroup label="Armadura ${t}">${C.ARMORS.filter((a) => a.type === t).map((a) => opt(a.id, `${a.name} (CA ${a.base})`, it.base)).join('')}</optgroup>`).join('') + `<optgroup label="Escudo">${opt('escudo', 'Escudo (+2)', it.base)}</optgroup>`;
    const chk = (name, label, on) => `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}> ${label}</label>`;
    const num = (name, label, value, attrs = '') => `<label class="block"><span class="col-label block mb-1">${label}</span><input class="ficha-field" name="${name}" type="number" inputmode="decimal" value="${esc(value ?? '')}" ${attrs}></label>`;
    const dlg = openDialog(`
      <form id="itemForm" class="ficha-dialog__form" novalidate>
        <header class="ficha-dialog__head"><h2>${existing ? 'Editar objeto' : 'Añadir objeto'}</h2><button type="button" data-close class="ficha-dialog__x" aria-label="Cerrar">✕</button></header>
        <div class="subtabs px-5 pt-3" role="tablist" aria-label="Tipo de objeto">${ITEM_TABS.map(([k, l]) => `<button type="button" role="tab" class="chip" data-item-tab="${k}" aria-selected="${tab === k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>
        <div class="ficha-dialog__body">
          <div class="item-top">
            <div class="item-icon" data-icon-preview aria-hidden="true"></div>
            <div class="grid gap-3 grow">
              <div class="grid sm:grid-cols-2 gap-3">
                <label class="block" data-for="arma"><span class="col-label block mb-1">Objeto base</span><select class="ficha-field" name="baseWeapon"><option value="">— Propio —</option>${weaponOpts}</select></label>
                <label class="block" data-for="armadura"><span class="col-label block mb-1">Objeto base</span><select class="ficha-field" name="baseArmor"><option value="">— Propio —</option>${armorOpts}</select></label>
                <label class="block" data-for="equipo"><span class="col-label block mb-1">Categoría</span><select class="ficha-field" name="subcategory">${GEAR_CATS.map((g) => opt(g, g, it.subcategory || GEAR_CATS[0])).join('')}</select></label>
                <label class="block"><span class="col-label block mb-1">Nombre</span><input class="ficha-field" name="name" required maxlength="80" value="${esc(it.name || '')}" placeholder="Ej.: Espada de la Cripta +1"></label>
              </div>
              <label class="block"><span class="col-label block mb-1">Ícono (URL de imagen, opcional)</span><input class="ficha-field" name="icon" maxlength="300" value="${esc(it.icon || '')}" placeholder="https://… o ../images/items/archivo.png"></label>
            </div>
          </div>
          ${mdEditor('desc', 'Descripción', it.desc, 4, 'Qué hace, de dónde salió…')}
          <fieldset data-for="equipo"><legend>Propiedades</legend>
            <div class="flex flex-wrap gap-4">${chk('attack', 'Permite atacar', it.attack)}${chk('protection', 'Proporciona protección', it.protection)}</div>
            <div class="grid sm:grid-cols-3 gap-3 mt-2" data-for="prot">${num('acBonus', 'Bonificador a la CA', it.acBonus ?? 1, 'min="-5" max="10" step="1"')}</div>
          </fieldset>
          <fieldset data-for="weapon"><legend>Ataque</legend>
            <div class="grid sm:grid-cols-4 gap-3">
              <label class="block"><span class="col-label block mb-1">Categoría</span><select class="ficha-field" name="weaponCat">${opt('simple', 'Sencilla', it.weaponCat)}${opt('martial', 'Marcial', it.weaponCat)}</select></label>
              <label class="block"><span class="col-label block mb-1">Daño</span><input class="ficha-field" name="dice" maxlength="10" pattern="\\d+d\\d+" value="${esc(it.dice || '')}" placeholder="1d8"></label>
              <label class="block"><span class="col-label block mb-1">Tipo de daño</span><select class="ficha-field" name="damageType"><option value="">—</option>${DAMAGE_TYPES.map((t) => opt(t, t, it.damageType)).join('')}</select></label>
              <label class="block"><span class="col-label block mb-1">Competencia</span><select class="ficha-field" name="proficiency">${opt('auto', 'Por defecto', it.proficiency)}${opt('si', 'Sí', it.proficiency)}${opt('no', 'No', it.proficiency)}</select></label>
            </div>
            <span class="col-label block mt-3 mb-1">Otras propiedades</span>
            <div class="flex flex-wrap gap-4 items-center">
              ${chk('ranged', 'A distancia', it.ranged)}${chk('finesse', 'Sutil', it.finesse)}${chk('ammo', 'Munición', it.ammo)}${chk('thrown', 'Arrojadiza', it.thrown)}
              <label class="check">Versátil <input class="ficha-field !w-24 !min-h-0 !py-1" name="versatile" maxlength="10" value="${esc(it.versatile || '')}" placeholder="1d10"></label>
            </div>
          </fieldset>
          <fieldset data-for="armadura"><legend>Protección</legend>
            <div class="grid sm:grid-cols-3 gap-3">
              <label class="block"><span class="col-label block mb-1">Tipo</span><select class="ficha-field" name="armorType">${opt('ligera', 'Ligera (+Des)', it.armorType)}${opt('media', 'Media (+Des máx. 2)', it.armorType)}${opt('pesada', 'Pesada (sin Des)', it.armorType)}${opt('escudo', 'Escudo (+2)', it.category === 'escudo' ? 'escudo' : '')}</select></label>
              <span data-for="body-armor">${num('acBase', 'CA base', it.acBase, 'min="0" max="30" step="1"')}</span>
            </div>
          </fieldset>
          <fieldset><legend>Detalles</legend>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
              ${num('magic', 'Bonif. mágico', it.magic || '', 'min="-5" max="5" step="1" placeholder="0"')}
              <label class="block"><span class="col-label block mb-1">Precio</span><input class="ficha-field" name="price" maxlength="40" value="${esc(it.price || '')}" placeholder="15 po"></label>
              ${num('weight', 'Peso (lb)', it.weight ?? '', 'min="0" max="9999" step="0.01"')}
              ${num('qty', 'Cantidad', it.qty || 1, 'min="1" max="9999" step="1"')}
            </div>
            ${existing ? '' : chk('equipNow', 'Equiparlo al guardar', false)}
          </fieldset>
          <p class="hidden text-red-300 text-sm" role="alert" data-error></p>
        </div>
        <footer class="ficha-dialog__foot"><button type="button" class="btn-secondary" data-close>Cancelar</button><button type="submit" class="btn-primary">${existing ? 'Guardar cambios' : 'Añadir'}</button></footer>
      </form>`);
    const form = dlg.querySelector('form');
    const f = form.elements;

    const sync = () => {
      const isShield = f.armorType.value === 'escudo';
      const weapon = tab === 'arma' || (tab === 'equipo' && f.attack.checked);
      const show = { arma: tab === 'arma', armadura: tab === 'armadura', equipo: tab === 'equipo', weapon, prot: tab === 'equipo' && f.protection.checked, 'body-armor': tab === 'armadura' && !isShield };
      form.querySelectorAll('[data-for]').forEach((el) => { el.hidden = !show[el.dataset.for]; });
      form.querySelectorAll('[data-item-tab]').forEach((b) => { const on = b.dataset.itemTab === tab; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-selected', String(on)); });
      const kind = tab === 'armadura' ? (isShield ? 'escudo' : 'armadura') : tab === 'arma' ? 'arma' : f.protection.checked ? 'proteccion' : 'equipo';
      form.querySelector('[data-icon-preview]').innerHTML = iconOf({ name: f.name.value, icon: f.icon.value.trim(), kind });
    };
    let lastBaseName = '';
    const fillFromBase = () => {
      if (tab === 'arma') {
        const w = C.WEAPONS.find((x) => x.id === f.baseWeapon.value);
        if (!w) return;
        f.weaponCat.value = w.cat; f.dice.value = w.dice; f.damageType.value = w.type;
        f.ranged.checked = !!w.ranged; f.finesse.checked = !!w.finesse;
        f.ammo.checked = w.props.some((p) => /munici/.test(p)); f.thrown.checked = w.props.some((p) => /arrojadiza/.test(p));
        const v = w.props.map((p) => p.match(/vers[aá]til \((\d+d\d+)\)/)).find(Boolean); f.versatile.value = v ? v[1] : '';
        if (C.ITEM_WEIGHT[w.id] != null) f.weight.value = C.ITEM_WEIGHT[w.id];
        if (!f.name.value.trim() || f.name.value === lastBaseName) f.name.value = lastBaseName = w.name;
      } else if (tab === 'armadura') {
        const id = f.baseArmor.value;
        if (id === 'escudo') { f.armorType.value = 'escudo'; if (C.ITEM_WEIGHT.escudo != null) f.weight.value = C.ITEM_WEIGHT.escudo; if (!f.name.value.trim() || f.name.value === lastBaseName) f.name.value = lastBaseName = 'Escudo'; return; }
        const a = C.ARMORS.find((x) => x.id === id);
        if (!a) return;
        f.armorType.value = a.type; f.acBase.value = a.base;
        if (C.ITEM_WEIGHT[a.id] != null) f.weight.value = C.ITEM_WEIGHT[a.id];
        if (!f.name.value.trim() || f.name.value === lastBaseName) f.name.value = lastBaseName = a.name;
      }
    };
    if (it.category === 'arma' && it.base) f.baseWeapon.value = it.base;
    if ((it.category === 'armadura' || it.category === 'escudo') && it.base) f.baseArmor.value = it.base;
    sync();

    form.addEventListener('click', (e) => {
      const t = e.target.closest('[data-item-tab]');
      if (t) { tab = t.dataset.itemTab; sync(); }
    });
    form.addEventListener('change', (e) => {
      if (e.target.name === 'baseWeapon' || e.target.name === 'baseArmor') fillFromBase();
      sync();
    });
    form.addEventListener('input', (e) => { if (e.target.name === 'icon' || e.target.name === 'name') sync(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = form.querySelector('[data-error]');
      const fail = (msg, el) => { err.textContent = msg; err.classList.remove('hidden'); el?.focus(); };
      const name = f.name.value.trim();
      if (!name) return fail('Poné un nombre.', f.name);
      const icon = f.icon.value.trim();
      if (icon && !MD.safeUrl(icon)) return fail('El ícono tiene que ser una dirección http(s) o una ruta del sitio.', f.icon);
      const weapon = tab === 'arma' || (tab === 'equipo' && f.attack.checked);
      if (weapon && f.dice.value.trim() && !/^\d+d\d+$/.test(f.dice.value.trim())) return fail('El daño va como 1d8, 2d6…', f.dice);
      if (f.versatile.value.trim() && !/^\d+d\d+$/.test(f.versatile.value.trim())) return fail('Versátil va como 1d10.', f.versatile);
      const n = (el) => (el.value.trim() === '' ? undefined : Number(el.value));
      const shield = tab === 'armadura' && f.armorType.value === 'escudo';
      const item = {
        id: it.id, name, icon: icon || undefined, desc: f.desc.value.trim() || undefined,
        category: tab === 'armadura' ? (shield ? 'escudo' : 'armadura') : tab,
        base: (tab === 'arma' ? f.baseWeapon.value : tab === 'armadura' ? f.baseArmor.value : '') || undefined,
        subcategory: tab === 'equipo' ? f.subcategory.value : undefined,
        magic: n(f.magic), price: f.price.value.trim() || undefined, weight: n(f.weight), qty: n(f.qty) || 1
      };
      if (weapon) Object.assign(item, {
        attack: true, weaponCat: f.weaponCat.value, dice: f.dice.value.trim() || undefined, damageType: f.damageType.value || undefined,
        proficiency: f.proficiency.value, ranged: f.ranged.checked, finesse: f.finesse.checked, ammo: f.ammo.checked, thrown: f.thrown.checked,
        versatile: f.versatile.value.trim() || undefined
      });
      if (tab === 'armadura' && !shield) Object.assign(item, { armorType: f.armorType.value, acBase: n(f.acBase) });
      if (tab === 'equipo' && f.protection.checked) Object.assign(item, { protection: true, acBonus: n(f.acBonus) ?? 1 });
      for (const k of Object.keys(item)) if (item[k] === undefined || Number.isNaN(item[k])) delete item[k];

      const items = Array.isArray(character.sheet.items) ? character.sheet.items.slice() : [];
      const i = items.findIndex((x) => x.id === item.id);
      if (i >= 0) items[i] = item; else items.push(item);
      const patch = { items };
      if (f.equipNow?.checked) {
        const key = `item:${item.id}`;
        let on = (d.equippedExplicit ? character.sheet.equipped : d.items.filter((x) => x.equipped).map((x) => x.key));
        if (item.category === 'armadura' || item.category === 'escudo') on = on.filter((k) => d.items.find((x) => x.key === k)?.kind !== item.category);
        patch.equipped = [...on, key];
      }
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await saveSheet(patch);
        selectedKey = `item:${item.id}`;
        renderHead(); renderEquipment(); renderActions();
        dlg.close();
        toast(existing ? 'Objeto actualizado' : 'Objeto añadido');
      } catch (ex) {
        fail(ex.message);
        btn.disabled = false;
      }
    });
  }

  async function deleteItem(key) {
    const id = key.replace(/^item:/, '');
    const it = (character.sheet.items || []).find((x) => x.id === id);
    if (!it || !confirm(`¿Eliminar "${it.name}" de la ficha?`)) return;
    const patch = { items: character.sheet.items.filter((x) => x.id !== id) };
    if (Array.isArray(character.sheet.equipped)) patch.equipped = character.sheet.equipped.filter((k) => k !== key);
    try {
      await saveSheet(patch);
      selectedKey = null;
      renderHead(); renderEquipment(); renderActions();
      toast('Objeto eliminado');
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  // ─────────────── Compañeros ───────────────
  const canEditCompanions = () => canEditBuild();

  function renderCompanions() {
    const list = d.companions;
    const editableC = canEditCompanions();
    const cards = list.map((c, i) => `
      <div class="ficha-companion">
        <div class="flex items-start justify-between gap-2">
          <div><p class="text-white-warm font-semibold">${esc(c.name)}</p><p class="text-sm text-silver-muted">${esc(KIND[c.kind] || c.kind)}${c.type ? ` · ${esc(c.type)}` : ''}</p></div>
          ${editableC ? `<button type="button" data-remove="${i}" class="text-sm text-silver-muted hover:text-red-200 px-2 py-1" aria-label="Quitar a ${esc(c.name)}">Quitar</button>` : ''}
        </div>
        <dl><div><dt class="col-label">ca</dt><dd>${esc(c.ac ?? '—')}</dd></div><div><dt class="col-label">pg</dt><dd>${esc(c.hp ?? '—')}</dd></div><div><dt class="col-label">velocidad</dt><dd>${esc(c.speed || '—')}</dd></div></dl>
        ${c.notes ? `<p class="text-sm text-silver-soft mt-2">${esc(c.notes)}</p>` : ''}
      </div>`).join('');
    const suggestions = d.companionSuggestions.map((s) => `
      <li class="flex flex-wrap items-center gap-3 justify-between"><span class="text-silver-soft"><strong class="text-white-warm">${esc(s.name)}</strong> · ${esc(s.text)}</span>
        ${editableC ? `<button type="button" class="btn-secondary !py-1.5 !px-3 text-sm" data-suggest="${esc(s.kind)}" data-name="${esc(s.name)}">Agregar</button>` : ''}</li>`).join('');
    $('panel-companeros').innerHTML = `
      <div class="ficha-folio">
        <h2>Compañeros</h2>
        ${list.length ? `<div class="ficha-companions">${cards}</div>` : '<p class="text-silver-soft">Sin familiares, mascotas ni monturas.</p>'}
        ${suggestions ? `<h3>Sugeridos por tu ficha</h3><ul class="space-y-2">${suggestions}</ul>` : ''}
      </div>
      ${editableC ? `<form class="ficha-folio" id="companionForm" novalidate>
        <h2>Agregar compañero</h2>
        <div class="grid sm:grid-cols-2 gap-3">
          <label class="text-sm text-silver-soft">Nombre<input name="name" required maxlength="40" class="ficha-field mt-1"></label>
          <label class="text-sm text-silver-soft">Tipo<select name="kind" class="ficha-field mt-1"><option value="familiar">Familiar</option><option value="mascota">Mascota</option><option value="montura">Montura</option></select></label>
          <label class="text-sm text-silver-soft">Especie<input name="type" maxlength="40" list="familiarList" class="ficha-field mt-1" placeholder="Búho, gato, caballo de monta…"></label>
          <div class="grid grid-cols-3 gap-2">
            <label class="text-sm text-silver-soft">CA<input name="ac" type="number" min="0" max="30" inputmode="numeric" class="ficha-field mt-1"></label>
            <label class="text-sm text-silver-soft">PG<input name="hp" type="number" min="0" max="999" inputmode="numeric" class="ficha-field mt-1"></label>
            <label class="text-sm text-silver-soft">Velocidad<input name="speed" maxlength="20" class="ficha-field mt-1" placeholder="30 pies"></label>
          </div>
          <label class="text-sm text-silver-soft sm:col-span-2">Notas<input name="notes" maxlength="200" class="ficha-field mt-1"></label>
        </div>
        <datalist id="familiarList">${C.FAMILIARS.map((f) => `<option value="${esc(f)}">`).join('')}</datalist>
        <p id="companionError" class="hidden text-red-300 text-sm mt-2" role="alert"></p>
        <button type="submit" class="btn-primary mt-4">Agregar</button>
      </form>` : `<p class="text-sm text-silver-muted">${character.mode === 'CRIPTA' && character.status === 'APROBADO' ? 'En un personaje aprobado los compañeros los anota un DM.' : 'Los compañeros se editan mientras la ficha se puede editar.'}</p>`}`;
  }

  async function saveCompanions(companions) {
    try {
      await saveSheet({ companions });
      renderCompanions();
      toast('Compañeros actualizados');
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    }
  }

  // ─────────────── Acciones ───────────────
  function renderActions() {
    const attackRows = d.attacks.map((a) => `
      <tr>
        <td data-wide><span class="text-white-warm">${esc(a.name)}</span> <span class="text-xs text-silver-muted">${esc(a.kind)}${a.proficient ? '' : ' · sin competencia'}</span></td>
        <td>${d20(`Ataque: ${a.name}`, a.toHit)}</td>
        <td>${rollBtn(`Daño: ${a.name}`, a.damage)}${a.versatile ? ` ${rollBtn(`Daño a dos manos: ${a.name}`, a.versatile)}` : ''}</td>
        <td class="text-sm text-silver-soft">${esc(a.damageType)}${a.props.length ? `<span class="block text-xs text-silver-muted">${esc(a.props.join(', '))}</span>` : ''}</td>
      </tr>`).join('');
    const spellRows = d.spellActions.map((s) => {
      const hit = s.toHit !== undefined ? d20(`Ataque: ${s.name}`, s.toHit)
        : s.save ? `<span class="tabular text-sm">CD ${s.save.dc} ${s.save.ability}</span>` : '<span class="text-silver-muted">—</span>';
      const effect = s.damage ? rollBtn(`${s.name}`, s.damage) : s.heal ? rollBtn(`Curación: ${s.name}`, s.heal) : '—';
      return `<tr>
        <td data-wide><span class="text-white-warm">${esc(s.name)}</span> <span class="text-xs text-silver-muted">${s.level ? `nivel ${s.level}` : 'truco'} · ${esc(TIME[s.time] || s.time)} · ${esc(s.range)}</span></td>
        <td>${hit}</td><td>${effect}</td>
        <td class="text-sm text-silver-soft">${esc(s.damageType || '')}${s.note ? `<span class="block text-xs text-silver-muted">${esc(s.note)}</span>` : ''}</td>
      </tr>`;
    }).join('');
    const listOf = (items) => items.length ? `<ul class="ficha-rows">${items.map((a) => `
      <li class="!items-start"><span class="grow"><span class="text-white-warm">${esc(a.label)}</span>${a.spell ? ' <span class="ficha-tag">conjuro</span>' : ''}<span class="block text-sm text-silver-soft">${esc(a.text)}</span></span>${a.roll ? rollBtn(a.label, a.roll) : ''}</li>`).join('')}</ul>` : '<p class="text-silver-muted text-sm">Ninguna.</p>';
    const actions = [...d.featureActions.filter((a) => a.kind === 'action'), ...d.standardActions];
    const head = '<thead><tr><th scope="col">nombre</th><th scope="col">ataque / cd</th><th scope="col">efecto</th><th scope="col">tipo</th></tr></thead>';
    $('panel-acciones').innerHTML = `
      <div class="ficha-folio"><h2>Ataques</h2>
        <table class="ficha-table ficha-table--stack">${head}<tbody>${attackRows}</tbody></table></div>
      ${spellRows ? `<div class="ficha-folio"><h2>Conjuros con tirada</h2><table class="ficha-table ficha-table--stack">${head}<tbody>${spellRows}</tbody></table></div>` : ''}
      <div class="ficha-grid-2">
        <div class="ficha-folio"><h2>Acciones</h2>${listOf(actions)}</div>
        <div class="ficha-folio"><h2>Acciones adicionales</h2>${listOf(d.bonusActions)}<h3>Reacciones</h3>${listOf(d.reactions)}</div>
      </div>`;
  }

  // ─────────────── Pestañas ───────────────
  function selectTab(name, { focus = false, push = true } = {}) {
    if (!TABS.includes(name)) name = TABS[0];
    for (const t of ALL_TABS) {
      const tab = $(`tab-${t}`), panel = $(`panel-${t}`);
      const on = t === name;
      tab.hidden = !TABS.includes(t);
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      panel.hidden = !on;
    }
    const cur = $(`tab-${name}`);
    const strip = $('tabs'); // solo desplaza la tira de pestañas, nunca la página
    if (strip.scrollWidth > strip.clientWidth) { const a = cur.getBoundingClientRect(), b = strip.getBoundingClientRect(); strip.scrollLeft += (a.left + a.width / 2) - (b.left + b.width / 2); }
    if (focus) cur.focus();
    if (push) history.replaceState(null, '', `${location.pathname}${location.search}#${name}`);
    applyClamps($(`panel-${name}`));
  }

  function renderAll(keepTab = false) {
    renderHead();
    // Al pie de la ficha, solo para el dueño (un DM no puede cambiarle el modo a nadie).
    $('toLibreZone').hidden = !(!shared && character.isMine && character.mode === 'CRIPTA' && !['ARCHIVADO', 'SUSPENDIDO'].includes(character.status));
    if (d.legacy) {
      $('tabs').classList.add('hidden');
      ALL_TABS.forEach((t) => { $(`panel-${t}`).hidden = true; });
      $('panel-estadisticas').hidden = false;
      $('panel-estadisticas').innerHTML = `<div class="ficha-folio">
        <h2>Ficha de una versión anterior del asistente</h2>
        <p class="text-silver-soft">Este personaje se creó antes de que el asistente pidiera características, competencias y conjuros, así que no hay ficha completa para mostrar.</p>
        <p class="text-silver-soft mt-2">Creá uno nuevo con el asistente para tener la ficha completa${character.mode === 'CRIPTA' ? ' (para enviarlo a revisión hace falta una ficha completa y legal)' : ''}.</p>
        <a href="creacion-personaje.html" class="btn-primary inline-block mt-4">Ir al asistente</a></div>`;
      return;
    }
    // Como en las fichas de referencia, la pestaña de conjuros solo aparece si el personaje lanza alguno
    TABS = ALL_TABS.filter((t) => t !== 'hechizos' || d.spellcasting || d.racialSpells);
    renderStats();
    renderBackground();
    renderTraits();
    renderSpells();
    renderEquipment();
    renderCompanions();
    renderActions();
    $('attribution').textContent = SP.ATTRIBUTION;
    if (keepTab) applyClamps(document.querySelector('.ficha-panel:not([hidden])'));
  }

  // ─────────────── Arranque ───────────────
  async function loadShared() {
    try {
      const res = await fetch(`${apiClient.baseURL}/public/characters/${encodeURIComponent(shareParam)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo abrir la ficha');
      character = data.character;
      inventory = data.inventory;
      derive();
      document.title = `${character.name} - Ficha compartida - La Cripta`;
      renderAll();
      $('status').classList.add('hidden');
      $('sheet').classList.remove('hidden');
      if (!d.legacy) selectTab(location.hash.slice(1), { push: false });
    } catch (e) {
      $('status').innerHTML = `<p class="text-red-200 mb-4">${esc(e.message)}</p><a href="../index.html" class="btn-secondary inline-block">Ir al inicio</a>`;
    }
  }

  async function load() {
    const ref = new URLSearchParams(location.search).get('pj');
    if (!ref) {
      $('status').innerHTML = '<p class="text-silver-soft">Falta el personaje. Abrí la ficha desde <a class="text-violet-soft underline" href="mis-personajes.html">Mis personajes</a>.</p>';
      return;
    }
    try {
      const books = BOOKS ? apiClient.get('/public/books').catch(() => null) : null;
      character = await apiClient.getCharacter(ref);
      const list = await books;
      if (Array.isArray(list)) enabledBooks = new Set(list.filter((b) => b.enabled).map((b) => b.id));
      loadEffects();
      derive();
      document.title = `${character.name} - Ficha - La Cripta`;
      renderAll();
      $('status').classList.add('hidden');
      $('sheet').classList.remove('hidden');
      if (!d.legacy) {
        selectTab(location.hash.slice(1), { push: false });
        loadInventory();
      }
    } catch (e) {
      if (e.status === 401) return showLoggedOut();
      $('status').innerHTML = `<p class="text-red-200 mb-4">${esc(e.status === 404 ? 'No encontramos ese personaje (o no tenés permiso para verlo).' : e.message)}</p>
        <a href="mis-personajes.html" class="btn-secondary inline-block">Volver a Mis personajes</a>`;
    }
  }

  function showLoggedOut() {
    $('status').classList.add('hidden');
    $('loggedOut').classList.remove('hidden');
  }

  function wire() {
    // Pestañas: clic y flechas (patrón de tabs de ARIA)
    $('tabs').addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (t) selectTab(t.dataset.tab); });
    $('tabs').addEventListener('keydown', (e) => {
      const i = TABS.indexOf(document.activeElement?.dataset?.tab);
      if (i === -1) return;
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      selectTab(TABS[(next + TABS.length) % TABS.length], { focus: true });
    });
    window.addEventListener('hashchange', () => { if (d && !d.legacy) selectTab(location.hash.slice(1), { push: false }); });
    window.addEventListener('resize', () => { if (d && !d.legacy) applyClamps(document.querySelector('.ficha-panel:not([hidden])')); });

    $('sheet').addEventListener('click', async (e) => {
      const r = e.target.closest('[data-roll]');
      if (r) return roll(r.dataset.label, r.dataset.roll);
      const more = e.target.closest('[data-more]');
      if (more) {
        const box = more.closest('[data-clamp]');
        const open = box.dataset.open !== 'true';
        box.dataset.open = String(open);
        more.setAttribute('aria-expanded', String(open));
        more.textContent = open ? 'Ver menos' : 'Ver más';
        return;
      }
      // Rasgos
      const tf = e.target.closest('[data-trait-filter]');
      if (tf) { traitFilter = tf.dataset.traitFilter; document.querySelectorAll('[data-trait-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b === tf))); return renderTraitList(); }
      // Trasfondo
      if (e.target.closest('[data-edit-narrative]')) return openNarrativeDialog();
      if (e.target.closest('[data-pick-subclass]')) return openSubclassDialog();
      if (e.target.closest('[data-feats]')) return openFeatDialog();
      if (e.target.closest('[data-class-options]')) return openClassOptionsDialog();
      const ln = e.target.closest('[data-learn]');
      if (ln) return openLearnDialog(ln.dataset.learn);
      const lu = e.target.closest('[data-level-up]');
      if (lu) return levelUp(lu);
      if (e.target.closest('[data-share]')) return openShareDialog();
      if (e.target.closest('[data-add-xp]')) return addXp();
      if (e.target.closest('[data-to-libre]')) return openToLibreDialog();
      if (e.target.closest('[data-residence]')) return openResidenceDialog();
      const pk = e.target.closest('[data-pick]');
      if (pk) return pickOption(pk.dataset.pick, Number(pk.dataset.option));
      // Equipo
      const inv = e.target.closest('[data-inv]');
      if (inv) {
        const k = inv.dataset.inv;
        selectedKey = selectedKey === k ? null : k;
        renderEquipment();
        return document.querySelector(`[data-inv="${CSS.escape(k)}"]`)?.focus();
      }
      const hs = e.target.closest('[data-hand-set]');
      if (hs) return setHand(hs.dataset.handSet, hs.dataset.key || null);
      const fl = e.target.closest('[data-inv-filter]');
      if (fl) { invFilter = fl.dataset.invFilter; return renderEquipment(); }
      const eq = e.target.closest('[data-equip]');
      if (eq) return toggleEquip(eq.dataset.equip);
      if (e.target.closest('[data-equip-auto]')) {
        try { await saveSheet({ equipped: null, hands: null }); } catch (ex) { return toast(ex.message, 'error'); }
        renderHead(); renderEquipment(); renderActions();
        return toast('Equipo elegido automáticamente');
      }
      const fx = e.target.closest('[data-effect]');
      if (fx) {
        const id = fx.dataset.effect;
        effects = effects.includes(id) ? effects.filter((x) => x !== id) : [...effects, id];
        localStorage.setItem(fxKey(), JSON.stringify(effects));
        derive();
        renderHead(); renderEquipment();
        return;
      }
      const sd = e.target.closest('[data-start-del]');
      if (sd) {
        const it = d.items.find((x) => x.key === sd.dataset.startDel);
        if (!it || !confirm(`¿Quitar «${it.name}» del equipo inicial de ${character.name}?`)) return;
        return changeStartEquipment({ remove: Number(it.key.split(':')[1]), item: it.name }, 'Objeto quitado');
      }
      if (e.target.closest('[data-item-new]')) return openItemDialog(null);
      const ed = e.target.closest('[data-item-edit]');
      if (ed) return openItemDialog((character.sheet.items || []).find((x) => `item:${x.id}` === ed.dataset.itemEdit));
      const del = e.target.closest('[data-item-del]');
      if (del) return deleteItem(del.dataset.itemDel);
      // Hechizos
      const sv = e.target.closest('[data-spell-view]');
      const scl = e.target.closest('[data-spell-class]');
      if (scl) { spellClass = scl.dataset.spellClass; return renderSpells(); }
      if (sv) { spellView = sv.dataset.spellView; document.querySelectorAll('[data-spell-view]').forEach((b) => b.setAttribute('aria-pressed', String(b === sv))); return renderSpellList(); }
      const st = e.target.closest('[data-spell-toggle]');
      if (st) { const k = st.dataset.spellToggle; spellFilter[k] = !spellFilter[k]; st.setAttribute('aria-pressed', String(spellFilter[k])); return renderSpellList(); }
      const so = e.target.closest('[data-spell-op]');
      if (so) { so.disabled = true; return applySpellOp(so.dataset.spell, so.dataset.spellOp); }
      const slot = e.target.closest('[data-slot]');
      if (slot) {
        const used = usedSlots();
        const lvl = slot.dataset.slot, i = Number(slot.dataset.i);
        used[lvl] = i < (used[lvl] || 0) ? i : i + 1;
        localStorage.setItem(slotKey(), JSON.stringify(used));
        return renderSpells();
      }
      if (e.target.closest('#longRest')) {
        localStorage.removeItem(slotKey());
        toast('Espacios de conjuro recuperados');
        return renderSpells();
      }
      // Compañeros
      const rm = e.target.closest('[data-remove]');
      if (rm) {
        const list = d.companions.filter((_, i) => i !== Number(rm.dataset.remove));
        return saveCompanions(list);
      }
      const sug = e.target.closest('[data-suggest]');
      if (sug) {
        const form = $('companionForm');
        form.elements.kind.value = sug.dataset.suggest;
        form.elements.type.value = sug.dataset.name === 'Familiar' ? '' : sug.dataset.name;
        form.elements.name.focus();
      }
    });
    $('sheet').addEventListener('input', (e) => {
      if (e.target.id === 'traitSearch') { traitQuery = e.target.value; return renderTraitList(); }
      const sf = e.target.closest('[data-spell-filter]');
      if (sf) { spellFilter[sf.dataset.spellFilter] = sf.value; renderSpellList(); }
    });
    $('sheet').addEventListener('submit', async (e) => {
      if (e.target.id !== 'companionForm') return;
      e.preventDefault();
      const f = e.target.elements;
      const name = f.name.value.trim();
      if (!name) {
        $('companionError').textContent = 'Poné un nombre.';
        $('companionError').classList.remove('hidden');
        return f.name.focus();
      }
      const num = (v) => (v === '' ? null : Math.max(0, Math.min(999, parseInt(v, 10) || 0)));
      const companion = { name, kind: f.kind.value, type: f.type.value.trim(), ac: num(f.ac.value), hp: num(f.hp.value), speed: f.speed.value.trim(), notes: f.notes.value.trim() };
      const btn = e.target.querySelector('[type="submit"]');
      btn.disabled = true;
      const ok = await saveCompanions([...d.companions, companion]);
      if (!ok) btn.disabled = false;
    });

    $('rollClear').addEventListener('click', () => { rollLog.length = 0; $('rollList').innerHTML = ''; $('rollLog').dataset.empty = 'true'; });
    $('loginBtn').addEventListener('click', () => apiClient.goToLogin());

    // Las pestañas quedan pegadas justo debajo de la barra de navegación.
    const nav = document.querySelector('nav.fixed');
    if (nav && window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--nav-h', `${nav.offsetHeight}px`)).observe(nav);
  }

  document.addEventListener('DOMContentLoaded', () => {
    wire();
    if (shared) return loadShared();
    if (!apiClient.isLoggedIn()) return showLoggedOut();
    load();
  });
})();
