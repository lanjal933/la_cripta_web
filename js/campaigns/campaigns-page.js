// pages/campanas.html
//   sin parámetros   → mis campañas + crear (cuentas DM Cripta o más)
//   ?invitar=CODIGO  → vista previa de la invitación y botón para entrar
//   ?c=CA-XXXXXX     → la campaña: personajes, miembros, invitaciones y configuración (DM)
(function () {
  const A = window.CampaignsApi;
  const { esc, toast, confirm, getMe } = window.CriptaUI;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const root = () => $('campRoot');

  const MODE = { CRIPTA: 'De la Cripta', LIBRE: 'Libre', CAMPANA: 'De campaña' };
  const LINK_STATUS = { PENDIENTE: 'Esperando al DM', APROBADO: 'Aprobado', RECHAZADO: 'Rechazado', RETIRADO: 'Retirado' };
  const ROLE = { DM: 'DM', CO_DM: 'Co-DM', PLAYER: 'Jugador' };
  const fmt = (d) => (d ? new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const errText = (e) => e?.message || 'Algo salió mal.';
  const busy = async (btn, fn) => {
    btn.disabled = true;
    try { await fn(); } catch (e) { toast(errText(e), 'error'); } finally { btn.disabled = false; }
  };

  function loading(text = 'Cargando…') { root().innerHTML = `<p class="camp-empty" role="status">${esc(text)}</p>`; }
  function fail(e) { root().innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</p>`; }

  // ─────────────── Lista ───────────────

  async function renderList() {
    loading();
    let data;
    try { data = await A.list(); } catch (e) { return fail(e); }
    const cards = data.campaigns.map((c) => `
      <a class="camp-card" href="campanas.html?c=${esc(c.shortId)}">
        <span class="camp-card__name">${esc(c.name)}</span>
        <span class="camp-card__meta">DM ${esc(c.dm)} · ${c.players} ${c.players === 1 ? 'miembro' : 'miembros'} · ${c.characters} PJ</span>
        ${c.membership?.status === 'PENDIENTE' ? '<span class="camp-tag camp-tag--wait">Ingreso pendiente</span>' : c.isDm ? '<span class="camp-tag">Sos el DM</span>' : ''}
        ${c.description ? `<span class="camp-card__desc">${esc(c.description)}</span>` : ''}
      </a>`).join('');
    root().innerHTML = `
      <section class="camp-section">
        <h2 class="camp-h2">Mis campañas</h2>
        ${cards ? `<div class="camp-grid">${cards}</div>` : '<p class="camp-empty">Todavía no estás en ninguna campaña. Pedile a tu DM el enlace de invitación.</p>'}
      </section>
      ${data.canCreate ? `
      <section class="camp-section">
        <h2 class="camp-h2">Crear campaña</h2>
        <form id="campCreate" class="camp-form">
          <label>Nombre<input name="name" required minlength="3" maxlength="80" autocomplete="off"></label>
          <label>Descripción <span class="camp-hint">(opcional)</span><textarea name="description" rows="3" maxlength="1000"></textarea></label>
          <button class="btn-primary" type="submit">Crear campaña</button>
        </form>
      </section>` : '<p class="camp-note">Crear campañas es para cuentas con rol DM Cripta.</p>'}`;
    $('campCreate')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      busy(e.submitter, async () => {
        const c = await A.create({ name: f.get('name'), description: f.get('description') });
        location.href = `campanas.html?c=${c.shortId}`;
      });
    });
  }

  // ─────────────── Invitación ───────────────

  async function renderInvite(code) {
    loading();
    let p;
    try { p = await A.invitePreview(code); } catch (e) { return fail(e); }
    const inside = p.membership && ['ACTIVO', 'PENDIENTE'].includes(p.membership.status);
    root().innerHTML = `
      <section class="camp-invite">
        <p class="camp-eyebrow">Invitación a una campaña</p>
        <h2 class="camp-h2">${esc(p.campaign.name)}</h2>
        <p class="camp-card__meta">DM ${esc(p.campaign.dm)}</p>
        ${p.campaign.description ? `<p class="camp-desc">${esc(p.campaign.description)}</p>` : ''}
        ${inside
          ? `<p class="camp-note">${p.membership.status === 'PENDIENTE' ? 'Ya pediste entrar: falta que el DM te acepte.' : 'Ya sos parte de esta campaña.'}</p>
             <a class="btn-primary" href="campanas.html?c=${esc(p.campaign.shortId)}">Ir a la campaña</a>`
          : p.valid
            ? `<p class="camp-note">${p.autoJoin ? 'Entrás como jugador apenas aceptes.' : 'El DM revisa cada pedido de ingreso.'}</p>
               <button class="btn-primary" id="campJoin" type="button">${p.autoJoin ? 'Unirme a la campaña' : 'Pedir ingreso'}</button>`
            : `<p class="camp-empty camp-empty--error" role="alert">${esc(p.problem)}</p>`}
      </section>`;
    $('campJoin')?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
      const r = await A.join(code);
      if (r.status === 'PENDIENTE') { toast('Pedido enviado: el DM te va a aceptar desde la campaña.'); return renderInvite(code); }
      location.href = `campanas.html?c=${r.campaign}`;
    }));
  }

  // ─────────────── Campaña ───────────────

  let activeClick = null;
  async function renderCampaign(ref) {
    if (activeClick) root().removeEventListener('click', activeClick);
    activeClick = null;
    loading();
    let c, table;
    try { [c, table] = await Promise.all([A.get(ref), A.table(ref)]); } catch (e) { return fail(e); }
    document.title = `${c.name} - La Cripta`;
    const linkUrl = (code) => `${location.origin}${location.pathname}?invitar=${code}`;
    const pending = c.characters.filter((x) => x.status === 'PENDIENTE');
    const approved = c.characters.filter((x) => x.status === 'APROBADO');
    const mineOther = c.characters.filter((x) => x.mine && x.status === 'RECHAZADO');
    const charRow = (x) => `
      <li class="camp-row">
        <span><strong>${esc(x.name)}</strong> <span class="camp-dni">${esc(x.shortId)}</span>
          <span class="camp-row__meta">Nivel ${x.level} · ${esc(x.race || '')} ${esc(x.class || '')} · ${esc(MODE[x.mode] || x.mode)} · ${esc(x.player)}</span></span>
        <span class="camp-row__actions">
          ${x.status !== 'APROBADO' ? `<span class="camp-tag ${x.status === 'PENDIENTE' ? 'camp-tag--wait' : 'camp-tag--no'}">${LINK_STATUS[x.status]}</span>` : ''}
          ${c.isDm && x.status === 'PENDIENTE' ? `<button class="camp-btn" data-review="${x.linkId}" data-status="APROBADO">Aprobar</button><button class="camp-btn camp-btn--ghost" data-review="${x.linkId}" data-status="RECHAZADO">Rechazar</button>` : ''}
          ${(c.isDm || x.mine) && x.status !== 'RECHAZADO' ? `<button class="camp-btn camp-btn--ghost" data-unlink="${x.linkId}" data-name="${esc(x.name)}">Retirar</button>` : ''}
        </span>
      </li>`;
    const s = c.settings;
    const CO = window.CriptaTable?.COMBAT_OPTIONS || {};
    const choice = (key, label) => (CO[key] ? `<label class="camp-choice">${esc(label)}<select data-choice="${key}">${Object.entries(CO[key]).map(([v, l]) => `<option value="${v}" ${s[key] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : '');
    const toggle = (path, label, on, hint = '') => `<label class="camp-switch"><input type="checkbox" data-setting="${path}" ${on ? 'checked' : ''}><span>${esc(label)}${hint ? ` <span class="camp-hint">${esc(hint)}</span>` : ''}</span></label>`;

    root().innerHTML = `
      <section class="camp-head">
        <div>
          <p class="camp-eyebrow"><a href="campanas.html">Campañas</a> · ${esc(c.shortId)}</p>
          <h2 class="camp-title">${esc(c.name)}</h2>
          <p class="camp-card__meta">DM ${esc(c.dm)} · creada el ${fmt(c.createdAt)} · reglas ${esc(c.rules)}</p>
          ${c.description ? `<p class="camp-desc">${esc(c.description)}</p>` : ''}
        </div>
        <a class="btn-primary camp-open" href="mesa.html?c=${esc(c.shortId)}">Abrir la mesa</a>
      </section>

      <section class="camp-section">
        <h2 class="camp-h2">Personajes</h2>
        ${approved.length ? `<ul class="camp-list">${approved.map(charRow).join('')}</ul>` : '<p class="camp-empty">Todavía no hay personajes aprobados.</p>'}
        ${pending.length ? `<h3 class="camp-h3">${c.isDm ? 'Esperando tu aprobación' : 'Esperando al DM'}</h3><ul class="camp-list">${pending.map(charRow).join('')}</ul>` : ''}
        ${mineOther.length ? `<ul class="camp-list">${mineOther.map(charRow).join('')}</ul>` : ''}
        ${table.linkable.length ? `
          <form id="campLink" class="camp-inline">
            <label class="sr-only" for="campLinkSel">Personaje a sumar</label>
            <select id="campLinkSel" name="character">${table.linkable.map((x) => `<option value="${esc(x.shortId)}">${esc(x.name)} · nivel ${x.level} · ${esc(MODE[x.mode] || x.mode)}</option>`).join('')}</select>
            <button class="camp-btn" type="submit">${c.isDm ? 'Sumar a la campaña' : 'Pedir que entre'}</button>
          </form>` : '<p class="camp-note">No tenés otros personajes para sumar (tienen que estar fuera de borrador). <a href="creacion-personaje.html">Crear uno</a></p>'}
      </section>

      <section class="camp-section">
        <h2 class="camp-h2">Miembros</h2>
        <ul class="camp-list">${c.members.map((m) => `
          <li class="camp-row">
            <span><strong>${esc(m.username)}</strong> <span class="camp-row__meta">${ROLE[m.role]} · desde ${fmt(m.joinedAt)}</span></span>
            <span class="camp-row__actions">
              ${m.status === 'PENDIENTE' ? '<span class="camp-tag camp-tag--wait">Pidió entrar</span>' : ''}
              ${c.isDm && m.status === 'PENDIENTE' ? `<button class="camp-btn" data-member="${m.userId}" data-status="ACTIVO">Aceptar</button>` : ''}
              ${c.isDm && m.role !== 'DM' ? `<button class="camp-btn camp-btn--ghost" data-member="${m.userId}" data-status="EXPULSADO" data-name="${esc(m.username)}">${m.status === 'PENDIENTE' ? 'Rechazar' : 'Retirar'}</button>` : ''}
            </span>
          </li>`).join('')}</ul>
      </section>

      ${c.isDm ? `
      <section class="camp-section">
        <h2 class="camp-h2">Invitaciones</h2>
        <p class="camp-note">Un enlace de invitación nunca da permisos de DM: quien entra lo hace como jugador.</p>
        <form id="campInvite" class="camp-inline camp-inline--wrap">
          <label>Vence en <select name="days"><option value="">nunca</option><option value="1">1 día</option><option value="7" selected>7 días</option><option value="30">30 días</option></select></label>
          <label>Usos <input name="uses" type="number" min="1" max="500" placeholder="sin límite"></label>
          <label class="camp-switch"><input type="checkbox" name="autoJoin" checked><span>Entran sin aprobación</span></label>
          <button class="camp-btn" type="submit">Crear enlace</button>
        </form>
        <ul class="camp-list">${c.invites.map((i) => `
          <li class="camp-row ${i.valid ? '' : 'camp-row--off'}">
            <span><code class="camp-code">${esc(i.code)}</code>
              <span class="camp-row__meta">${i.uses}${i.maxUses ? `/${i.maxUses}` : ''} usos · ${i.expiresAt ? `vence ${fmt(i.expiresAt)}` : 'sin vencimiento'} · ${i.autoJoin ? 'ingreso directo' : 'con aprobación'}${i.revoked ? ' · revocada' : !i.valid ? ' · ya no sirve' : ''}</span></span>
            <span class="camp-row__actions">
              ${i.valid ? `<button class="camp-btn" data-copy="${esc(linkUrl(i.code))}">Copiar enlace</button><button class="camp-btn camp-btn--ghost" data-revoke="${i.id}">Revocar</button>` : ''}
            </span>
          </li>`).join('') || '<li class="camp-empty">Sin enlaces todavía.</li>'}</ul>
      </section>

      <section class="camp-section">
        <h2 class="camp-h2">Configuración</h2>
        <h3 class="camp-h3">Auto-gestión: qué pueden cambiar los jugadores de sus propios PJ</h3>
        <div class="camp-switches">
          ${toggle('selfManage.hp', 'Vida actual', s.selfManage.hp, 'daño y curación')}
          ${toggle('selfManage.temp', 'Puntos de golpe temporales', s.selfManage.temp)}
          ${toggle('selfManage.conditions', 'Condiciones', s.selfManage.conditions)}
          ${toggle('selfManage.hands', 'Objetos en las manos', s.selfManage.hands)}
          ${toggle('selfManage.slots', 'Espacios de conjuro', s.selfManage.slots, 'lanzar conjuros con espacio y ajustarlos')}
          ${toggle('selfManage.resources', 'Recursos de clase y usos', s.selfManage.resources, 'furia, ki, cargas, usos de rasgos y descansos')}
        </div>
        <h3 class="camp-h3">Mesa</h3>
        <div class="camp-switches">
          ${toggle('allowPrivateRolls', 'Tiradas privadas (jugador + DM)', s.allowPrivateRolls)}
          ${toggle('multiCharacter', 'Un jugador puede usar varios PJ a la vez', s.multiCharacter)}
        </div>
        <h3 class="camp-h3">Combate</h3>
        <div class="camp-choices">
          ${choice('approval', 'Acciones que necesitan tu aprobación')}
          ${choice('tiebreak', 'Desempate de iniciativa')}
          ${choice('pcInitiative', 'Iniciativa de los personajes')}
          ${choice('creatureInitiative', 'Iniciativa de las criaturas')}
          ${choice('hiddenMode', 'Criaturas ocultas')}
          ${choice('creatureLife', 'Vida de las criaturas para los jugadores')}
        </div>
        <p class="camp-note">Vos siempre podés editar todo; los cambios quedan registrados con quién, cuándo y el valor anterior.</p>
      </section>
      <section class="camp-section" id="campContent"></section>` : ''}`;

    if (c.isDm && $('campContent')) window.CampaignContent?.render($('campContent'), c.shortId);
    const reload = () => renderCampaign(ref);
    root().addEventListener('click', onClick);
    activeClick = onClick;
    async function onClick(e) {
      const b = e.target.closest('button[data-review], button[data-unlink], button[data-member], button[data-copy], button[data-revoke]');
      if (!b) return;
      if (b.dataset.copy) {
        try { await navigator.clipboard.writeText(b.dataset.copy); toast('Enlace copiado.'); } catch { window.prompt('Copiá el enlace:', b.dataset.copy); }
        return;
      }
      if (b.dataset.unlink) {
        const ok = await confirm({ title: 'Retirar personaje', body: `${b.dataset.name} sale de la campaña. Se puede volver a sumar después.`, confirmLabel: 'Retirar', danger: true });
        if (!ok.ok) return;
      }
      if (b.dataset.member && b.dataset.status === 'EXPULSADO') {
        const ok = await confirm({ title: 'Retirar de la campaña', body: `${b.dataset.name} deja de ver la campaña y sus PJ salen de la mesa.`, confirmLabel: 'Retirar', danger: true });
        if (!ok.ok) return;
      }
      busy(b, async () => {
        if (b.dataset.review) await A.review(ref, b.dataset.review, b.dataset.status);
        else if (b.dataset.unlink) await A.unlink(ref, b.dataset.unlink);
        else if (b.dataset.member) await A.setMember(ref, b.dataset.member, b.dataset.status);
        else if (b.dataset.revoke) await A.revokeInvite(ref, b.dataset.revoke);
        reload();
      });
    }
    $('campLink')?.addEventListener('submit', (e) => {
      e.preventDefault();
      busy(e.submitter, async () => {
        const r = await A.link(ref, $('campLinkSel').value);
        toast(r.status === 'APROBADO' ? 'Personaje sumado.' : 'Listo: el DM tiene que aprobarlo.');
        reload();
      });
    });
    $('campInvite')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      busy(e.submitter, async () => {
        const inv = await A.createInvite(ref, { expiresInDays: Number(f.get('days')) || null, maxUses: Number(f.get('uses')) || null, autoJoin: f.get('autoJoin') === 'on' });
        try { await navigator.clipboard.writeText(linkUrl(inv.code)); toast('Enlace creado y copiado.'); } catch { toast('Enlace creado.'); }
        reload();
      });
    });
    root().querySelectorAll('[data-choice]').forEach((sel) => sel.addEventListener('change', async () => {
      const prev = c.settings[sel.dataset.choice];
      sel.disabled = true;
      try { const out = await A.update(ref, { settings: { [sel.dataset.choice]: sel.value } }); c.settings = out.settings; toast('Configuración guardada.'); }
      catch (e) { sel.value = prev; toast(errText(e), 'error'); } finally { sel.disabled = false; }
    }));
    root().querySelectorAll('[data-setting]').forEach((input) => input.addEventListener('change', async () => {
      const [a, b] = input.dataset.setting.split('.');
      const settings = b ? { [a]: { [b]: input.checked } } : { [a]: input.checked };
      input.disabled = true;
      try { await A.update(ref, { settings }); toast('Configuración guardada.'); } catch (e) { input.checked = !input.checked; toast(errText(e), 'error'); } finally { input.disabled = false; }
    }));
  }

  async function start() {
    const me = await getMe();
    if (!me) {
      root().innerHTML = '<div class="camp-empty"><p>Entrá con tu cuenta para ver tus campañas o usar una invitación.</p><button class="btn-primary" id="campLogin" type="button">Entrar</button></div>';
      $('campLogin').addEventListener('click', () => apiClient.goToLogin());
      return;
    }
    if (params.get('invitar')) return renderInvite(params.get('invitar'));
    if (params.get('c')) return renderCampaign(params.get('c'));
    renderList();
  }
  document.addEventListener('DOMContentLoaded', start);
})();
