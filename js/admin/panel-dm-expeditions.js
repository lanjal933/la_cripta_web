// Panel DM → pestaña "Cierres detallados". Las expediciones se crean y gestionan en Discord
// (/expedicion_crear); acá solo se cierran repartiendo XP y blines distintos por jugador.
window.DMExpeditions = (function () {
  const { esc, expStatusBadge, signupBadge, fmtDateTime, toast } = CriptaUI;
  const $ = (id) => document.getElementById(id);
  let me = null;
  let list = [];
  let wired = false;

  const INPUT = 'w-full bg-bg-card border border-violet-primary/30 rounded-lg px-3 py-2 text-white-warm placeholder-silver-muted focus:outline-none focus:border-violet-soft focus:ring-2 focus:ring-violet-primary/40';
  const LABEL = 'block text-sm text-violet-soft mb-1';

  // ─────────────── Listado ───────────────

  const CLOSABLE = ['ABIERTA', 'CERRADA', 'EN_CURSO'];

  function signupRow(e, s) {
    return `
      <li class="flex flex-wrap items-center gap-3 py-3 border-b border-violet-primary/10 last:border-0">
        <div class="min-w-0 flex-1">
          <p class="text-white-warm">${esc(s.character.name)} <span class="text-xs text-silver-muted">Nv ${s.character.level} · ${esc(s.character.class || '')} · <span class="font-mono">${esc(s.character.shortId)}</span></span></p>
          <p class="text-xs text-silver-soft">de ${esc(s.user.username)}${s.note ? ` — “${esc(s.note)}”` : ''}</p>
          ${s.xpAwarded || s.blinesAwarded ? `<p class="text-xs text-amber-200">Recibió ${[s.xpAwarded && `${s.xpAwarded} XP`, s.blinesAwarded && `${s.blinesAwarded} blines`].filter(Boolean).join(' y ')}</p>` : ''}
        </div>
        ${signupBadge(s.status)}
      </li>`;
  }

  function card(e) {
    const active = e.signups.filter((s) => !['RETIRADO'].includes(s.status));
    const actions = CLOSABLE.includes(e.status)
      ? `<button type="button" data-act="finish" data-id="${esc(e.id)}" class="btn-primary !py-2 !px-4 text-sm">Finalizar con detalle</button>`
      : '';
    return `
      <article id="exp-${esc(e.id)}" class="card scroll-mt-48" aria-labelledby="et-${esc(e.id)}">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="min-w-0">
            <div class="flex flex-wrap gap-2 mb-2">${expStatusBadge(e.status)}
              ${e.pendingCount ? `<span class="text-xs px-2.5 py-1 rounded-full border border-amber-400/40 text-amber-200">${e.pendingCount} por revisar</span>` : ''}</div>
            <h3 id="et-${esc(e.id)}" class="font-title text-2xl text-white-warm">${esc(e.title)}</h3>
            <p class="text-sm text-silver-soft">${esc(fmtDateTime(e.startsAt))} · ${e.durationMin / 60} h · niveles ${e.minLevel}–${e.maxLevel}${e.region ? ` · ${esc(e.region)}` : ''}${me.role === 'ADMIN' && e.dm?.id !== me.id ? ` · DM ${esc(e.dm?.username)}` : ''}</p>
            <p class="text-sm text-silver-soft mt-1"><strong class="text-white-warm">${e.confirmedCount}/${e.slots}</strong> confirmados${e.waitlistCount ? ` · ${e.waitlistCount} en espera` : ''} · ${e.selectionMode === 'MANUAL' ? 'selección manual' : 'por orden de llegada'}</p>
          </div>
          <div class="flex flex-wrap gap-2">${actions}</div>
        </div>
        ${active.length ? `
          <details class="mt-4 border-t border-violet-primary/15 pt-3" ${e.pendingCount || location.hash === `#exp-${e.id}` ? 'open' : ''}>
            <summary class="cursor-pointer text-sm text-violet-soft hover:text-violet-bright">Inscripciones (${active.length})</summary>
            <ul class="mt-2">${active.map((s) => signupRow(e, s)).join('')}</ul>
          </details>` : `<p class="text-sm text-silver-muted mt-4">Sin inscripciones todavía.</p>`}
        ${e.status === 'FINALIZADA' && e.summary ? `<p class="text-sm text-silver-soft mt-3 whitespace-pre-line"><span class="text-violet-soft">Crónica:</span> ${esc(e.summary)}</p>` : ''}
      </article>`;
  }

  async function load() {
    $('expList').innerHTML = `<div class="card animate-pulse h-40" aria-hidden="true"></div>`;
    try {
      list = (await apiClient.listExpeditions({ scope: 'dm', ...($('allExp').checked ? { all: '1' } : {}) }))
        .filter((e) => e.status !== 'BORRADOR');
      $('expList').innerHTML = list.length ? list.map(card).join('') : `
        <div class="card text-center py-12">
          <div class="text-5xl mb-3" aria-hidden="true">🗺</div>
          <p class="font-title text-xl text-violet-bright">No tenés expediciones</p>
          <p class="text-silver-soft mt-1">Publicá una en Discord con <code class="text-violet-bright">/expedicion_crear</code>.</p>
        </div>`;
      // Llegada desde el tablón (#exp-<id>): llevar la tarjeta justo debajo de la barra fija
      const target = location.hash.startsWith('#exp-') && document.getElementById(location.hash.slice(1));
      if (target) {
        const navH = document.querySelector('nav.fixed')?.offsetHeight || 0;
        requestAnimationFrame(() => window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - navH - 16 }));
      }
    } catch (e) {
      $('expList').innerHTML = `<div class="card text-center"><p class="text-red-200">${esc(e.message)}</p></div>`;
    }
  }

  // ─────────────── Cierre con recompensas ───────────────

  function openFinish(e) {
    const confirmed = e.signups.filter((s) => s.status === 'CONFIRMADO');
    const dlg = document.createElement('dialog');
    dlg.className = 'rounded-xl border border-violet-primary/40 bg-bg-panel text-white-warm p-0 w-[min(94vw,46rem)] backdrop:bg-black/70 backdrop:backdrop-blur-sm';
    const num = 'w-24 bg-bg-card border border-violet-primary/30 rounded-lg px-2 py-1.5 text-white-warm text-right focus:outline-none focus:ring-2 focus:ring-violet-primary/40 disabled:opacity-40';
    dlg.innerHTML = `
      <form class="p-6 space-y-5" novalidate>
        <div>
          <h2 class="font-title text-2xl text-violet-bright">Cerrar “${esc(e.title)}”</h2>
          <p class="text-sm text-silver-soft">Marcá quién vino y qué recibió cada uno. Las recompensas se aplican una sola vez y quedan auditadas.</p>
        </div>

        ${confirmed.length ? `
          <div class="flex flex-wrap items-end gap-3 rounded-lg bg-bg-card/60 p-3">
            <span class="text-sm text-silver-soft mr-auto">Repartir a todos los presentes:</span>
            <label class="text-xs text-silver-muted">XP <input type="number" min="0" id="allXp" class="${num} block mt-1"></label>
            <label class="text-xs text-silver-muted">Blines <input type="number" min="0" id="allBl" class="${num} block mt-1"></label>
            <button type="button" id="applyAll" class="btn-secondary !py-1.5 !px-3 text-sm">Aplicar</button>
          </div>
          <table class="w-full text-sm">
            <thead><tr class="text-left text-xs uppercase tracking-wider text-silver-muted">
              <th scope="col" class="py-2">Personaje</th><th scope="col" class="py-2">Asistió</th><th scope="col" class="py-2 text-right">XP</th><th scope="col" class="py-2 text-right">Blines</th>
            </tr></thead>
            <tbody>
              ${confirmed.map((s) => `
                <tr class="border-t border-violet-primary/10" data-signup="${esc(s.id)}">
                  <td class="py-2"><span class="text-white-warm">${esc(s.character.name)}</span><span class="block text-xs text-silver-muted">${esc(s.user.username)}</span></td>
                  <td class="py-2"><input type="checkbox" checked class="att accent-violet-500 w-5 h-5" aria-label="${esc(s.character.name)} asistió"></td>
                  <td class="py-2 text-right"><input type="number" min="0" max="50000" value="0" class="xp ${num}" aria-label="XP para ${esc(s.character.name)}"></td>
                  <td class="py-2 text-right"><input type="number" min="0" max="100000" value="0" class="bl ${num}" aria-label="Blines para ${esc(s.character.name)}"></td>
                </tr>`).join('')}
            </tbody>
          </table>` : `<p class="text-silver-soft">No hay confirmados: se cierra sin recompensas.</p>`}

        <div><label class="${LABEL}" for="fSum">Crónica de la sesión *</label><textarea id="fSum" rows="4" maxlength="4000" class="${INPUT}" placeholder="Qué pasó, qué descubrieron, quién cayó…"></textarea></div>
        <div><label class="${LABEL}" for="fWorld">Cambios en el mundo</label><textarea id="fWorld" rows="2" maxlength="4000" class="${INPUT}" placeholder="Ej.: la ruta del norte quedó despejada"></textarea></div>
        <p id="finErr" class="hidden text-red-300 text-sm" role="alert"></p>
        <div class="flex justify-end gap-3">
          <button type="button" data-close class="btn-secondary !py-2 !px-5">Cancelar</button>
          <button type="submit" class="btn-primary !py-2 !px-5">Revisar y cerrar</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    const form = dlg.querySelector('form');
    const err = (m) => { const p = dlg.querySelector('#finErr'); p.textContent = m; p.classList.toggle('hidden', !m); };
    dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => dlg.remove());

    // Ausente: sin recompensa
    form.addEventListener('change', (ev) => {
      if (!ev.target.classList.contains('att')) return;
      const row = ev.target.closest('tr');
      row.querySelectorAll('.xp, .bl').forEach((i) => { i.disabled = !ev.target.checked; if (!ev.target.checked) i.value = 0; });
    });
    dlg.querySelector('#applyAll')?.addEventListener('click', () => {
      const xp = dlg.querySelector('#allXp').value;
      const bl = dlg.querySelector('#allBl').value;
      form.querySelectorAll('tbody tr').forEach((row) => {
        if (!row.querySelector('.att').checked) return;
        if (xp !== '') row.querySelector('.xp').value = xp;
        if (bl !== '') row.querySelector('.bl').value = bl;
      });
    });

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const summary = dlg.querySelector('#fSum').value.trim();
      if (!summary) { err('Escribí la crónica de la sesión.'); return dlg.querySelector('#fSum').focus(); }
      const attendees = [...form.querySelectorAll('tbody tr')].map((row) => {
        const attended = row.querySelector('.att').checked;
        return {
          signupId: row.dataset.signup,
          attended,
          xp: attended ? Number(row.querySelector('.xp').value || 0) : 0,
          blines: attended ? Number(row.querySelector('.bl').value || 0) : 0
        };
      });
      if (attendees.some((a) => !Number.isInteger(a.xp) || !Number.isInteger(a.blines) || a.xp < 0 || a.blines < 0)) {
        return err('XP y blines tienen que ser números enteros positivos.');
      }
      const present = attendees.filter((a) => a.attended).length;
      const totXp = attendees.reduce((n, a) => n + a.xp, 0);
      const totBl = attendees.reduce((n, a) => n + a.blines, 0);

      dlg.close();
      const ok = await CriptaUI.confirm({
        title: 'Confirmar cierre',
        body: `${present} de ${attendees.length} presentes. Se entregan ${totXp.toLocaleString('es-AR')} XP y ${totBl.toLocaleString('es-AR')} blines en total. Esto no se puede deshacer.`,
        confirmLabel: 'Cerrar expedición'
      });
      if (!ok.ok) return;
      try {
        await apiClient.finishExpedition(e.id, { summary, worldChanges: dlg.querySelector('#fWorld').value.trim() || null, attendees });
        toast('Expedición cerrada y recompensas entregadas.');
        load();
      } catch (er) {
        toast(er.message, 'error');
      }
    });
    dlg.showModal();
  }

  // ─────────────── Acciones ───────────────

  function onClick(ev) {
    const b = ev.target.closest('[data-act="finish"]');
    if (b) openFinish(list.find((x) => x.id === b.dataset.id));
  }

  function open(user) {
    me = user;
    if (!wired) {
      wired = true;
      $('expList').addEventListener('click', onClick);
      $('allExp').addEventListener('change', load);
      if (me.role === 'ADMIN') { $('allExpWrap').classList.remove('hidden'); $('allExpWrap').classList.add('flex'); }
    }
    load();
  }

  return { open };
})();
