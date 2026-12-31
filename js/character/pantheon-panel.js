// Habilidades del Panteón en la ficha: puntos, conjuros adicionales, montura espectral y Grito de Auxilio.
// Las reglas y lo guardado están en la API (/characters/:ref/pantheon); acá solo se muestra y se pide.
(function (root) {
  const esc = (s) => window.CriptaUI.esc(s);
  let ref = null, data = null, mine = false, rerender = () => {}, open = false, busy = false;

  const url = () => `/characters/${encodeURIComponent(ref)}/pantheon`;

  /** Pide los datos una vez por personaje y vuelve a dibujar cuando llegan. */
  function load(shortId, redraw) {
    rerender = redraw;
    if (ref === shortId) return;
    ref = shortId;
    data = null;
    apiClient.get(url()).then((r) => { data = r.perks; mine = r.mine; rerender(); }).catch(() => { ref = null; });
  }

  async function send(body) {
    if (busy) return;
    busy = true;
    try { data = (await apiClient.post(url(), body)).perks; }
    catch (e) { window.CriptaUI.toast(e.message, 'error'); }
    busy = false;
    rerender();
  }

  const button = (attrs, label, off) => `<button type="button" class="btn-secondary !py-1 !px-3 text-sm" ${attrs} ${off ? 'disabled' : ''}>${label}</button>`;

  function points(max) {
    if (!data) return `<span>Puntos del Panteón <b class="tabular">${max}</b></span>`;
    const { left } = data.pp;
    return `<span>Puntos del Panteón <b class="tabular">${left}/${data.pp.max}</b></span>${mine ? `<span>
      <button type="button" data-pan="spend" ${left ? '' : 'disabled'}>Gastar 1</button>
      <button type="button" data-pan="rest">Descanso largo</button></span>` : ''}`;
  }

  // Misma cuenta que server/lib/pantheonPerks.js (spellNumbers), con la ficha ya calculada
  function numbers(d, ability) {
    const mod = d?.abilities?.find?.((a) => a.key === ability)?.mod;
    if (!Number.isFinite(mod) || !Number.isFinite(d.proficiencyBonus)) return '';
    const attack = d.proficiencyBonus + mod;
    return `<p><strong>CD ${8 + attack}</strong> · <strong>Ataque de conjuro ${attack >= 0 ? '+' : ''}${attack}</strong></p>`;
  }

  function spells(d) {
    const s = data.spells;
    const chosen = s.chosen.map((x) => `<li><strong>${esc(x.name)}</strong>: ${esc(x.text)} ${mine ? button(`data-pan="cast" data-spell="${esc(x.id)}"`, x.used ? 'Usado' : 'Lanzar', x.used) : ''}</li>`).join('');
    const canEdit = mine && (s.canReplace || s.chosen.length < s.max);
    const option = (list, current) => list.map(([v, l]) => `<option value="${esc(v)}" ${v === current ? 'selected' : ''}>${esc(l)}</option>`).join('');
    const form = canEdit ? `<form data-pan-form="spells" class="pantheon-perks__form">
      ${Array.from({ length: s.max }, (_, i) => `<label>Conjuro ${i + 1}<select class="ficha-field" name="spell"><option value="">Sin elegir</option>${option(s.options.map((o) => [o.id, o.name]), s.chosen[i]?.id)}</select></label>`).join('')}
      <label>Característica<select class="ficha-field" name="ability">${option(Object.entries(s.abilities), s.ability)}</select></label>
      ${button('data-pan="save"', 'Guardar conjuros').replace('type="button"', 'type="submit"')}
    </form>` : '';
    return `<h4>Conjuros adicionales (${s.chosen.length}/${s.max})</h4>
      <p>Nivel 1, una vez cada uno por descanso largo y sin gastar espacios${s.ability ? `, con ${esc(s.abilities[s.ability])}` : ''}. Se reemplazan una vez por mes pagado.</p>
      ${numbers(d, s.ability)}
      ${chosen ? `<ul>${chosen}</ul>` : ''}${form}`;
  }

  function mount() {
    const m = data.mount;
    if (!m) return '';
    const form = mine && m.canChange && m.options.length ? `<form data-pan-form="mount" class="pantheon-perks__form">
      <label>Montura especial del Mercado<select class="ficha-field" name="mount">${m.options.map((o) => `<option value="${esc(o.slug)}" ${o.slug === m.chosen?.slug ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>
      ${button('', 'Elegir montura').replace('type="button"', 'type="submit"')}
    </form>` : '';
    return `<h4>Montura espectral</h4><p>${m.chosen ? `Tenés la versión espectral de <strong>${esc(m.chosen.name)}</strong>.` : 'Todavía no elegiste.'} Se cambia una vez por mes pagado.</p>${form}`;
  }

  const allies = () => (data.allies.length ? `<h4>Grito de Auxilio: a quién podés invocar</h4>
    <ul>${data.allies.map((a) => `<li><strong>${esc(a.name)}</strong> · VD ${esc(a.cr)} · CA ${esc(a.ac)} · ${esc(a.hp)} PG</li>`).join('')}</ul>` : '');

  const details = (d) => (data ? `<details class="pantheon-perks" ${open ? 'open' : ''}>
    <summary>Conjuros${data.mount ? ', montura' : ''}${data.allies.length ? ' y aliados' : ''} del Panteón</summary>
    ${spells(d)}${mount()}${allies()}
  </details>` : '');

  document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('pantheon-perks')) open = e.target.open; }, true);
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-pan]');
    if (!b || b.type === 'submit') return;
    send({ action: b.dataset.pan, spell: b.dataset.spell });
  });
  document.addEventListener('submit', (e) => {
    const form = e.target.closest?.('[data-pan-form]');
    if (!form) return;
    e.preventDefault();
    const values = new FormData(form);
    if (form.dataset.panForm === 'mount') return void send({ action: 'mount', mount: values.get('mount') });
    send({ action: 'spells', spells: values.getAll('spell').filter(Boolean), ability: values.get('ability') });
  });

  root.CriptaPantheonPanel = { load, points, details };
})(window);
