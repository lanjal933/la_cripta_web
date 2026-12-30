// pages/mi-plan.html — planes del Panteón por Patreon: términos, conexión, personaje y lo que se elige cada mes.
(function () {
  const { esc, toast, confirm } = window.CriptaUI;
  const root = () => document.getElementById('planRoot');
  const day = (d) => new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  const gained = (g) => [[g.blines, 'blines'], [g.xp, 'XP'], [g.tokens, 'fichas semanales'], [g.vaultKeys, g.vaultKeys === 1 ? 'llave de bóveda' : 'llaves de bóveda']]
    .filter(([n]) => n > 0).map(([n, label]) => `+${n} ${label}`).join(' · ');
  const card = (title, body) => `<section class="camp-section"><h2>${title}</h2>${body}</section>`;
  const picker = (id, label, options, action) => `<p><label for="${id}">${label}</label><br><select id="${id}" class="plan-select">${options}</select>
    <button type="button" class="btn-primary !py-2 !px-4" data-do="${action}">Elegir</button></p>`;
  let s = null;

  function paint() {
    const d = s.delivery;
    const terms = s.termsAccepted
      ? '<p>✔ Aceptados. <a href="terminos-planes.html">Volver a leerlos</a></p>'
      : `<p><label><input type="checkbox" id="accept"> Leí y acepto los <a href="terminos-planes.html" target="_blank" rel="noopener">términos de los planes</a>.</label></p>
         <button type="button" class="btn-primary" data-do="terms">Aceptar</button>`;
    const patreon = `<p>${!s.linked ? 'Todavía no conectaste tu cuenta.' : s.plan ? `✔ <strong>${esc(s.planName)}</strong>, pagado hasta el ${day(s.until)}.` : 'Conectado, sin un plan pagado hoy.'}</p>
      <button type="button" class="btn-secondary" data-do="connect">${s.linked ? 'Actualizar desde Patreon' : 'Conectar Patreon'}</button>
      ${s.plan ? '' : '<a class="btn-secondary" href="https://www.patreon.com/c/criptarol/membership" target="_blank" rel="noopener">Ver planes en Patreon</a>'}`;
    const character = s.characters.length
      ? picker('character', 'El plan va en', `<option value="">Elegí un personaje</option>${s.characters.map((c) => `<option value="${esc(c.id)}" ${c.id === s.characterId ? 'selected' : ''}>${esc(c.name)} (${esc(c.shortId)})</option>`).join('')}`, 'character')
        + '<p class="camp-hint">Si lo cambiás después de la entrega, el cambio vale desde el próximo mes.</p>'
      : '<p>Necesitás un personaje modo Cripta aprobado. <a href="personajes.html">Ir a mis personajes</a></p>';
    const month = !d ? '<p>Todavía no hay una entrega este mes. Se hace sola cuando están los tres pasos.</p>' : `
      <p><strong>${esc(d.planName)}</strong> en ${esc(d.character)}, hasta el ${day(d.until)}.</p>
      ${gained(d.grant) ? `<p>Entregado: ${gained(d.grant)}</p>` : '<p>Este mes ya te lo había entregado el equipo.</p>'}
      ${d.potionDue ? picker('potion', 'Tu poción del mes', s.potions.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join(''), 'potion') : d.potion ? `<p>Poción: ${esc(d.potion)}</p>` : ''}
      ${d.giftDue && s.gifts.length ? picker('gift', 'Tu objeto a elección', s.gifts.map((i) => `<option value="${esc(i.slug)}">${esc(i.name)} (${i.value} blines)</option>`).join(''), 'gift') : d.gift ? `<p>Objeto elegido: ${esc(d.gift)}</p>` : ''}
      ${d.manual.length ? `<h3>Lo entrega el equipo · ${d.manualDone ? 'entregado' : 'pendiente'}</h3><ul>${d.manual.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}`;
    root().innerHTML = card('1. Términos', terms) + card('2. Patreon', patreon) + card('3. Personaje', character) + card('Este mes', month);
  }

  async function load() {
    try { s = await apiClient.get('/patreon/plan'); paint(); }
    catch (e) { root().innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(e.message)}</p>`; }
  }

  const value = (id) => document.getElementById(id)?.value;
  const chosen = (id) => document.getElementById(id)?.selectedOptions[0]?.textContent || '';
  const ACTIONS = {
    async terms() {
      if (!document.getElementById('accept').checked) return toast('Marcá la casilla para aceptar.', 'error');
      await apiClient.post('/patreon/plan/terms', { version: s.termsVersion });
    },
    async connect() { location.href = (await apiClient.get('/patreon/connect?back=plan')).url; },
    async character() {
      if (!value('character')) return toast('Elegí un personaje.', 'error');
      await apiClient.post('/patreon/plan/character', { characterId: value('character') });
      toast('Personaje guardado.');
    },
    async potion() {
      if (!await confirm({ title: '¿Elegir esta poción?', body: `${chosen('potion')}. Es una por mes y no se puede cambiar.` })) return;
      await apiClient.post('/patreon/plan/potion', { potion: value('potion') });
      toast('Ya está en tu inventario.');
    },
    async gift() {
      if (!await confirm({ title: '¿Elegir este objeto?', body: `${chosen('gift')}. Es uno por mes y no se puede cambiar.` })) return;
      await apiClient.post('/patreon/plan/gift', { gift: value('gift') });
      toast('Elegido.');
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    if (!apiClient.isLoggedIn()) {
      root().innerHTML = '<div class="camp-invite"><p>Entrá con tu cuenta para ver tu plan.</p><button class="btn-primary" type="button" id="login">Entrar</button></div>';
      document.getElementById('login').addEventListener('click', () => apiClient.goToLogin());
      return;
    }
    root().addEventListener('click', async (e) => {
      const button = e.target.closest('[data-do]');
      if (!button) return;
      button.disabled = true;
      try { await ACTIONS[button.dataset.do](); if (!['connect'].includes(button.dataset.do)) await load(); }
      catch (err) { toast(err.message, 'error'); button.disabled = false; }
    });
    load();
  });
})();
