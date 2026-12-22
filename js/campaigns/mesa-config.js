// pages/mesa.html — Configuración de la mesa (solo DM). Cada cambio se guarda solo; el servidor valida y aplica las reglas.
(function () {
  const A = window.CampaignsApi;
  const T = window.CriptaTable;
  const { esc } = window.CriptaUI;

  const toggle = (path, label, on, help) => `<label class="cfg-row"><span><strong>${esc(label)}</strong>${help ? `<small>${esc(help)}</small>` : ''}</span><input type="checkbox" role="switch" name="${path}" ${on ? 'checked' : ''}></label>`;
  const select = (path, label, options, value, help) => `<label class="cfg-row"><span><strong>${esc(label)}</strong>${help ? `<small>${esc(help)}</small>` : ''}</span><select name="${path}">${Object.entries(options).map(([v, l]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const section = (title, body, open) => `<details class="cfg-sec" ${open ? 'open' : ''}><summary>${title}</summary><div>${body}</div></details>`;

  function body(s) {
    const C = T.COMBAT_OPTIONS;
    return `
      ${section('Qué ven los jugadores', [
    select('partyLife', 'Vida de los demás personajes', T.PARTY_LIFE, s.partyLife),
    toggle('partyDetails', 'Ficha resumida de los demás', s.partyDetails, 'CA, XP, Blines, lo que tienen en las manos y sus condiciones'),
    toggle('partyRolls', 'Tiradas de otros jugadores', s.partyRolls, 'Las tuyas como DM públicas las ven igual'),
    select('creatureLife', 'Vida de las criaturas', C.creatureLife, s.creatureLife),
    select('hiddenMode', 'Criaturas ocultas en combate', C.hiddenMode, s.hiddenMode),
    select('creatureInitiative', 'Iniciativa de las criaturas', C.creatureInitiative, s.creatureInitiative),
    select('pcInitiative', 'Iniciativa de los personajes', C.pcInitiative, s.pcInitiative),
    toggle('diaryPersonalToDm', 'Podés leer los diarios personales', s.diaryPersonalToDm)
  ].join(''), true)}
      ${section('Qué pueden cambiar en su personaje', Object.entries(T.SELF_FIELDS).map(([k, l]) => toggle(`selfManage.${k}`, l, s.selfManage[k])).join('') + toggle('multiCharacter', 'Varios personajes por jugador', s.multiCharacter))}
      ${section('Tiradas', [
    toggle('freeRolls', 'Dados libres', s.freeRolls, 'Si lo apagás, solo tiran pruebas y acciones de su ficha'),
    toggle('allowPrivateRolls', 'Tiradas privadas', s.allowPrivateRolls, 'Entre el jugador y vos'),
    toggle('playerVoid', 'Los jugadores anulan sus tiradas', s.playerVoid, 'Apagado, solo vos podés anular una tirada'),
    select('defaultVisibility', 'Visibilidad al empezar', { PUBLICA: 'Pública', PRIVADA: 'Privada' }, s.defaultVisibility),
    toggle('dice3d', 'Dados animados', s.dice3d)
  ].join(''))}
      ${section('Combate', select('approval', 'Qué acciones tenés que aprobar', C.approval, s.approval) + select('tiebreak', 'Empates de iniciativa', C.tiebreak, s.tiebreak))}
      ${section('Paneles de los jugadores y ayuda', Object.entries(T.PANELS).map(([k, l]) => toggle(`panels.${k}`, l, s.panels[k])).join('') + toggle('guide', 'Guía para principiantes', s.guide, 'Cada uno puede apagarla en su pantalla') + '<p class="mesa-note">Ocultar un panel ordena la pantalla. Para impedir que algo se vea o se cambie, usá las dos primeras secciones.</p>')}`;
  }

  let shared = null;

  function open() {
    if (!shared?.isDm()) return;
    const d = shared.dialog('Configuración de la mesa', `<form class="cfg">${body(shared.settings())}<p class="cfg-status" role="status"></p></form>`);
    d.classList.add('mesa-dlg--drawer');
    const status = d.querySelector('.cfg-status');
    d.querySelector('form').addEventListener('submit', (e) => e.preventDefault());
    d.querySelector('form').addEventListener('change', async (e) => {
      const el = e.target;
      if (!el.name) return;
      const value = el.type === 'checkbox' ? el.checked : el.value;
      const [a, b] = el.name.split('.');
      status.textContent = 'Guardando…';
      try {
        await A.update(shared.ref, { settings: b ? { [a]: { [b]: value } } : { [a]: value } });
        await shared.reload();
        status.textContent = 'Guardado. Ya vale para toda la mesa.';
      } catch (ex) {
        status.textContent = ex?.message || 'No se pudo guardar.';
        if (el.type === 'checkbox') el.checked = !el.checked;
      }
    });
  }

  window.MesaConfig = { init: (s) => { shared = s; }, open };
})();
