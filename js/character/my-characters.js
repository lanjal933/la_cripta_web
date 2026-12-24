// Página "Mis personajes"
(function () {
  const { esc, statusBadge, modeBadge, toast } = CriptaUI;
  const $ = (id) => document.getElementById(id);
  let view = 'active';
  let characters = [];

  // ─────────────── Render ───────────────

  const skeleton = () =>
    Array.from({ length: 2 }, () => `
      <div class="card animate-pulse" aria-hidden="true">
        <div class="h-6 w-2/3 bg-white/10 rounded mb-3"></div>
        <div class="h-4 w-1/3 bg-white/10 rounded mb-6"></div>
        <div class="h-4 w-full bg-white/5 rounded"></div>
      </div>`).join('');

  function emptyState() {
    if (view === 'archived') {
      return `<p class="md:col-span-2 text-center text-silver-soft py-12">No tenés personajes archivados.</p>`;
    }
    return `
      <div class="md:col-span-2 card text-center py-12">
        <h2 class="font-title text-2xl text-violet-bright mb-2">Todavía no tenés personajes</h2>
        <p class="text-silver-soft mb-6">Creá el primero con el asistente: raza, clase, trasfondo, idiomas y equipo, paso a paso.</p>
        <a href="creacion-personaje.html" class="btn-primary inline-block">Crear mi primer personaje</a>
      </div>`;
  }

  // Reabrir el asistente: solo sin verificar (Cripta) y en nivel 1
  const controlled = (c) => c.mode === 'CRIPTA' || c.mode === 'COMUNIDAD';
  const canRebuild = (c) => c.level === 1 && !!c.sheet?.build && (controlled(c)
    ? ['BORRADOR', 'SIN_APROBAR', 'PENDIENTE'].includes(c.status)
    : c.mode === 'LIBRE' && !['ARCHIVADO', 'SUSPENDIDO'].includes(c.status));

  // Qué puede hacer el dueño según modo y estado (espejo de las reglas del backend)
  function actionsFor(c) {
    const a = [];
    if (c.mode === 'CRIPTA' && ['BORRADOR', 'SIN_APROBAR'].includes(c.status)) a.push(['submit', 'Mandar a revisión', 'primary']);
    if (c.mode === 'CRIPTA' && c.status === 'PENDIENTE') a.push(['review', 'Mandar a revisión', 'primary']);
    // Las demás comunidades revisan en su propia página, sin el canal de La Cripta
    if (c.mode === 'COMUNIDAD' && ['BORRADOR', 'SIN_APROBAR'].includes(c.status)) a.push(['submit', 'Enviar a revisión', 'primary']);
    if (c.status === 'PENDIENTE') a.push(['withdraw', 'Retirar de revisión', 'secondary']);
    if (c.status === 'ARCHIVADO') a.push(['unarchive', 'Restaurar', 'secondary']);
    if (c.status !== 'ARCHIVADO' && c.mode !== 'CAMPANA') a.push(['copy', 'Duplicar', 'ghost']);
    if (c.status !== 'ARCHIVADO') a.push(['archive', 'Archivar', 'ghost']);
    return a;
  }

  const STATUS_HINT = {
    BORRADOR: 'Tocá «Mandar a revisión»: se abre el canal de Discord donde lo revisan.',
    PENDIENTE: 'Si todavía no lo publicaste en el canal de Discord, tocá «Mandar a revisión». Podés seguir editándolo con lo que te recomienden.',
    SIN_APROBAR: 'Es una copia: tocá «Mandar a revisión» para que la aprueben.',
    SUSPENDIDO: 'Está suspendido. Hablá con la administración.'
  };

  function sheetDetails(c) {
    const s = c.sheet || {};
    const langs = (s.languages || []).map((l) => `<li class="bg-bg-panel rounded px-2 py-1">${esc(l)}</li>`).join('');
    const equip = (s.equipment || []).map((e) => `<li>${esc(e.item)}</li>`).join('');
    return `
      <details class="group mt-5 border-t border-violet-primary/20 pt-4" data-ref="${esc(c.shortId)}">
        <summary class="cursor-pointer text-sm text-violet-soft hover:text-violet-bright select-none list-none flex items-center gap-2">
          <span class="transition-transform group-open:rotate-90" aria-hidden="true">›</span> Ver ficha e historial
        </summary>
        <div class="mt-4 space-y-4 text-sm">
          ${s.race?.bonuses ? `<p class="text-silver-soft"><span class="text-violet-soft">Bonos raciales:</span> ${esc(s.race.bonuses)}</p>` : ''}
          ${s.class?.hitDie ? `<p class="text-silver-soft"><span class="text-violet-soft">Dado de golpe:</span> ${esc(s.class.hitDie)}</p>` : ''}
          ${langs ? `<div><p class="text-violet-soft mb-2">Idiomas</p><ul class="flex flex-wrap gap-2 text-silver-soft">${langs}</ul></div>` : ''}
          ${equip ? `<div><p class="text-violet-soft mb-2">Equipo inicial</p><ul class="list-disc list-inside text-silver-soft space-y-1">${equip}</ul></div>` : ''}
          <div>
            <p class="text-violet-soft mb-2">Historial</p>
            <ol class="history space-y-1 text-silver-muted"><li>Cargando…</li></ol>
          </div>
        </div>
      </details>`;
  }

  // Fila compacta de la lista: lo esencial de un vistazo; el resto sale al tocarla
  function stats(c) {
    let d = null;
    try { d = window.CriptaSheet?.deriveSheet(c); } catch { /* ficha vieja o incompleta */ }
    if (!d || d.legacy) return null;
    return d;
  }

  const signed = (n) => (n > 0 ? `+${n}` : String(n));
  const stat = (label, value, extra = '') => `<span class="pj-stat ${extra}"><small>${label}</small><b>${value}</b></span>`;

  function row(c) {
    const d = stats(c);
    const meta = [c.race, c.classLabel || c.class, c.community?.name].filter(Boolean).map(esc).join(' · ');
    const initial = esc((c.name || '?').trim().charAt(0).toUpperCase());
    return `
      <button type="button" class="pj-row" data-open="${esc(c.shortId)}" aria-haspopup="dialog">
        ${c.portrait ? `<img src="${esc(c.portrait)}" alt="" class="pj-face">` : `<span class="pj-face" aria-hidden="true">${initial}</span>`}
        <span class="pj-id"><strong>${esc(c.name)}</strong><span>Nivel ${c.level}${meta ? ` · ${meta}` : ''}</span>${window.CriptaPantheon.chip(c)}</span>
        <span class="pj-state">${c.mode === 'LIBRE' && !['ARCHIVADO', 'SUSPENDIDO'].includes(c.status) ? '' : statusBadge(c.status, c.mode)}</span>
        <span class="pj-stats">
          ${d ? d.abilities.map((a) => stat(esc(a.key), `${a.score} <i>${signed(a.mod)}</i>`, 'pj-ability')).join('') : ''}
          ${d ? stat('PG', esc(d.hp)) + stat('CA', esc(d.armorClass.ac)) + stat('Inic.', signed(d.initiative)) : ''}
          ${c.mode === 'CRIPTA' ? stat('Blines', (c.wallet?.balance ?? 0).toLocaleString('es-AR'), 'pj-money') : stat('XP', c.xp.toLocaleString('es-AR'))}
        </span>
      </button>`;
  }

  function openDetail(ref) {
    const c = characters.find((x) => x.shortId === ref);
    if (!c) return;
    const dlg = $('pjDetail');
    dlg.innerHTML = `<button type="button" class="pj-close" data-close aria-label="Cerrar">✕</button>${card(c)}`;
    dlg.showModal();
  }

  function card(c) {
    const isNew = new URLSearchParams(location.search).get('nuevo') === c.shortId;
    const btnClass = { primary: 'btn-primary', secondary: 'btn-secondary', ghost: 'text-silver-soft hover:text-violet-bright px-3' };
    const actions = actionsFor(c)
      .map(([act, label, kind]) => `<button type="button" data-act="${act}" data-ref="${esc(c.shortId)}" class="${btnClass[kind]} !py-2 !px-4 text-sm">${label}</button>`)
      .join('');
    const meta = [c.race, c.classLabel || c.class, c.background, c.community?.name].filter(Boolean).map(esc).join(' · ');
    const initial = esc((c.name || '?').trim().charAt(0).toUpperCase());

    return `
      <article class="card ${isNew ? 'ring-2 ring-violet-soft/60' : ''}" aria-labelledby="n-${esc(c.shortId)}">
        <div class="flex gap-4 items-start">
          ${c.portrait
            ? `<img src="${esc(c.portrait)}" alt="" class="w-16 h-16 rounded-full object-cover border border-violet-primary/40 shrink-0">`
            : `<div class="w-16 h-16 rounded-full shrink-0 grid place-items-center font-title text-2xl text-violet-bright bg-violet-primary/10 border border-violet-primary/40" aria-hidden="true">${initial}</div>`}
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2 mb-1">${c.mode === 'LIBRE' && !['ARCHIVADO', 'SUSPENDIDO'].includes(c.status) ? '' : statusBadge(c.status, c.mode)} ${modeBadge(c.mode)}</div>
            <h2 id="n-${esc(c.shortId)}" class="font-title text-2xl text-white-warm">${esc(c.name)}</h2>
            <p class="text-silver-soft text-sm">Nivel ${c.level}${meta ? ` · ${meta}` : ''}</p>
            ${window.CriptaPantheon.chip(c)}
          </div>
        </div>

        <dl class="grid grid-cols-2 gap-3 mt-5 text-sm">
          <div class="rounded-lg bg-bg-panel/70 px-3 py-2">
            <dt class="text-silver-muted text-xs uppercase tracking-wider">DNI Cripta</dt>
            <dd class="flex items-center gap-2 font-mono text-violet-bright">
              ${esc(c.shortId)}
              <button type="button" data-copy="${esc(c.shortId)}" class="text-xs text-silver-muted hover:text-violet-soft" aria-label="Copiar DNI ${esc(c.shortId)}">Copiar</button>
            </dd>
          </div>
          ${c.mode === 'CRIPTA'
            ? `<div class="rounded-lg bg-bg-panel/70 px-3 py-2">
                 <dt class="text-silver-muted text-xs uppercase tracking-wider">Blines</dt>
                 <dd class="text-amber-200">◈ ${(c.wallet?.balance ?? 0).toLocaleString('es-AR')}</dd>
               </div>`
            : `<div class="rounded-lg bg-bg-panel/70 px-3 py-2">
                 <dt class="text-silver-muted text-xs uppercase tracking-wider">XP</dt>
                 <dd class="text-silver-soft">${c.xp.toLocaleString('es-AR')}</dd>
               </div>`}
        </dl>

        ${c.copiedFrom ? `<p class="text-xs text-silver-muted mt-3">Copia de ${esc(c.copiedFrom.name)} (${esc(c.copiedFrom.shortId)})</p>` : ''}
        ${STATUS_HINT[c.status] && c.mode === 'CRIPTA' ? `<p class="text-sm text-silver-soft mt-4">${STATUS_HINT[c.status]}</p>` : ''}

        <div class="flex flex-wrap items-center gap-2 mt-5"><a href="ficha.html?pj=${encodeURIComponent(c.shortId)}" class="btn-secondary !py-2 !px-4 text-sm">Ver ficha</a>${canRebuild(c) ? `<a href="creacion-personaje.html?editar=${encodeURIComponent(c.shortId)}" class="btn-secondary !py-2 !px-4 text-sm">Editar</a>` : ''}${actions}</div>
        ${sheetDetails(c)}
      </article>`;
  }

  function render() {
    $('list').innerHTML = characters.length ? characters.map(row).join('') : emptyState();
    if (characters.some((c) => c.mode === 'CRIPTA' && c.status === 'PENDIENTE')) {
      $('list').insertAdjacentHTML('afterbegin', '<p class="review-banner"><a class="review-call" href="https://discord.com/channels/1467738240567083133/1583710536544030770" target="_blank" rel="noopener">Mandar a revisión</a> (canal de Discord).</p>');
    }
  }

  function renderTabs() {
    document.querySelectorAll('.view-tab').forEach((t) => {
      const on = t.dataset.view === view;
      t.setAttribute('aria-selected', String(on));
      t.className = `view-tab px-4 py-2 rounded-md text-sm font-semibold transition-colors ${on ? 'bg-violet-primary/25 text-violet-bright' : 'text-silver-soft hover:text-white-warm'}`;
    });
  }

  // ─────────────── Datos ───────────────

  async function load() {
    renderTabs();
    $('list').innerHTML = skeleton();
    try {
      characters = await apiClient.listCharacters(view === 'archived' ? { status: 'ARCHIVADO' } : {});
      render();
    } catch (e) {
      if (e.status === 401) return showLoggedOut();
      $('list').innerHTML = `
        <div class="md:col-span-2 card text-center">
          <p class="text-red-200 mb-4">${esc(e.message)}</p>
          <button type="button" id="retryBtn" class="btn-secondary">Reintentar</button>
        </div>`;
      $('retryBtn').addEventListener('click', load);
    }
  }

  async function loadHistory(details) {
    const ol = details.querySelector('.history');
    if (ol.dataset.loaded) return;
    try {
      const versions = await apiClient.characterVersions(details.dataset.ref);
      ol.innerHTML = versions.map((v) => `
        <li class="flex gap-3"><time class="shrink-0 tabular-nums" datetime="${esc(v.createdAt)}">${new Date(v.createdAt).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })}</time>
        <span class="text-silver-soft">${esc(v.reason || `Versión ${v.version}`)}</span></li>`).join('') || '<li>Sin cambios registrados.</li>';
      ol.dataset.loaded = '1';
    } catch (e) {
      ol.innerHTML = `<li class="text-red-200">${esc(e.message)}</li>`;
    }
  }

  async function loadNotices() {
    try {
      const all = await apiClient.getNotifications();
      const unread = all.filter((n) => !n.isRead && n.type.startsWith('character.')).slice(0, 5);
      $('notices').innerHTML = unread.map((n) => `
        <div class="flex items-start gap-4 rounded-xl border px-5 py-4 ${n.type.includes('approve') || n.type.includes('reactivate') ? 'border-emerald-400/40 bg-emerald-400/5' : 'border-amber-400/40 bg-amber-400/5'}">
          <div class="flex-1">
            <p class="font-semibold text-white-warm">${esc(n.title)}</p>
            <p class="text-sm text-silver-soft">${esc(n.message)}</p>
          </div>
          <button type="button" data-notice="${esc(n.id)}" class="text-sm text-silver-muted hover:text-violet-soft">Entendido</button>
        </div>`).join('');
    } catch { /* las notificaciones no son críticas */ }
  }

  // ─────────────── Acciones ───────────────

  const CONFIRM = {
    archive: { title: 'Archivar personaje', body: 'Deja de aparecer en tu lista y no puede jugar. Podés restaurarlo después, pero vuelve a borrador y tendrá que revisarse de nuevo.', confirmLabel: 'Archivar', danger: true },
    copy: { title: 'Duplicar personaje', body: 'Se crea una copia con DNI nuevo y sin inventario. Si es de la Cripta, queda sin aprobar y sin blines.', confirmLabel: 'Duplicar' },
    withdraw: { title: 'Retirar de revisión', body: 'Vuelve a borrador para que puedas editarlo.', confirmLabel: 'Retirar' },
    unarchive: { title: 'Restaurar personaje', body: 'Vuelve como borrador. Si era Cripta, tendrá que pasar otra revisión.', confirmLabel: 'Restaurar' }
  };
  const DONE = {
    submit: 'Listo. Publicalo en el canal de revisión que se abrió.',
    withdraw: 'Retirado de revisión.',
    archive: 'Personaje archivado.',
    unarchive: 'Personaje restaurado como borrador.',
    copy: 'Copia creada.'
  };

  async function runAction(btn) {
    const { act, ref } = btn.dataset;
    if (act === 'review') return void window.open(CriptaUI.REVIEW_URL, '_blank', 'noopener');
    if (CONFIRM[act] && !(await CriptaUI.confirm(CONFIRM[act])).ok) return;
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = '…';
    const tab = act === 'submit' && characters.find((c) => c.shortId === ref)?.mode === 'CRIPTA' ? CriptaUI.reviewTab() : null;
    try {
      if (act === 'copy') await apiClient.copyCharacter(ref);
      else await apiClient.characterAction(ref, act);
      tab?.go();
      toast(DONE[act]);
      await load();
    } catch (e) {
      tab?.close();
      toast(e.message, 'error');
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  function showLoggedOut() {
    $('app').classList.add('hidden');
    $('loggedOut').classList.remove('hidden');
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('loginBtn').addEventListener('click', () => apiClient.goToLogin());
    if (!apiClient.isLoggedIn()) return showLoggedOut();
    $('app').classList.remove('hidden');

    const qs = new URLSearchParams(location.search);
    if (qs.get('nuevo')) {
      toast(qs.get('enviado') ? '¡Personaje guardado! Publicalo en el canal de revisión.' : '¡Personaje guardado!');
    }

    document.querySelectorAll('.view-tab').forEach((t) =>
      t.addEventListener('click', () => { view = t.dataset.view; load(); }));

    const dlg = $('pjDetail');
    $('list').addEventListener('click', (e) => {
      const r = e.target.closest('[data-open]');
      if (r) openDetail(r.dataset.open);
    });
    dlg.addEventListener('click', async (e) => {
      // Fuera del panel (el fondo) o la cruz
      if (e.target === dlg || e.target.closest('[data-close]')) return dlg.close();
      const act = e.target.closest('[data-act]');
      if (act) { dlg.close(); return runAction(act); }
      const copy = e.target.closest('[data-copy]');
      if (copy) {
        try { await navigator.clipboard.writeText(copy.dataset.copy); toast(`DNI ${copy.dataset.copy} copiado`); }
        catch { toast('No se pudo copiar', 'error'); }
      }
    });
    dlg.addEventListener('toggle', (e) => { if (e.target !== dlg && e.target.open) loadHistory(e.target); }, true);
    $('notices').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-notice]');
      if (!b) return;
      b.closest('div.flex').remove();
      try { await apiClient.markNotificationAsRead(b.dataset.notice); } catch { /* no crítico */ }
    });

    load();
    loadNotices();
  });
})();
