// Etapa 5 · Ficha de criatura (bloque de estadísticas) y su editor.
// La usan la mesa (con botones de tirada para el DM) y la Biblioteca de la campaña.
// Solo dibuja: las tiradas y los permisos los resuelve el servidor.
(function () {
  const { esc } = window.CriptaUI;

  const ABILITIES = { fue: 'FUE', des: 'DES', con: 'CON', int: 'INT', sab: 'SAB', car: 'CAR' };
  const ABILITY_NAMES = { fue: 'Fuerza', des: 'Destreza', con: 'Constitución', int: 'Inteligencia', sab: 'Sabiduría', car: 'Carisma' };
  const SKILLS = {
    acrobacias: ['Acrobacias', 'des'], arcanos: ['Arcanos', 'int'], atletismo: ['Atletismo', 'fue'], engano: ['Engaño', 'car'],
    historia: ['Historia', 'int'], interpretacion: ['Interpretación', 'car'], intimidacion: ['Intimidación', 'car'], investigacion: ['Investigación', 'int'],
    juego: ['Juego de manos', 'des'], medicina: ['Medicina', 'sab'], naturaleza: ['Naturaleza', 'int'], percepcion: ['Percepción', 'sab'],
    perspicacia: ['Perspicacia', 'sab'], persuasion: ['Persuasión', 'car'], religion: ['Religión', 'int'], sigilo: ['Sigilo', 'des'],
    supervivencia: ['Supervivencia', 'sab'], trato: ['Trato con animales', 'sab']
  };
  const SIZES = ['Diminuto', 'Pequeño', 'Mediano', 'Grande', 'Enorme', 'Gargantuesco'];
  const TYPES = ['aberración', 'bestia', 'celestial', 'constructo', 'dragón', 'elemental', 'feérico', 'infernal', 'gigante', 'humanoide', 'monstruosidad', 'cieno', 'planta', 'muerto viviente'];
  const ENVIRONMENTS = {
    artico: 'Ártico', bosque: 'Bosque', colinas: 'Colinas', costa: 'Costa', desierto: 'Desierto', montana: 'Montaña',
    pantano: 'Pantano', pradera: 'Pradera', subterraneo: 'Subterráneo', urbano: 'Urbano', mazmorra: 'Mazmorra', submarino: 'Submarino', planar: 'Otros planos'
  };
  const CRS = ['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, i) => String(i + 1))];
  const SPEEDS = [['walk', 'Caminar'], ['fly', 'Volar'], ['swim', 'Nadar'], ['climb', 'Trepar'], ['burrow', 'Excavar']];
  const SECTIONS = [['traits', 'Rasgos'], ['actions', 'Acciones'], ['bonusActions', 'Acciones adicionales'], ['reactions', 'Reacciones']];
  const KIND = { melee: 'Ataque cuerpo a cuerpo', ranged: 'Ataque a distancia', spell: 'Ataque de conjuro' };

  const mod = (s) => Math.floor(((Number(s) || 10) - 10) / 2);
  const signed = (n) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
  const avg = (f) => {
    const m = /^(\d+)d(\d+)(?:([+-])(\d+))?$/.exec(String(f || '').replace(/\s+/g, ''));
    return m ? Math.floor(Number(m[1]) * (Number(m[2]) + 1) / 2) + (m[3] === '-' ? -1 : 1) * Number(m[4] || 0) : null;
  };
  const speedText = (sp = {}) => SPEEDS.filter(([k]) => sp[k] || k === 'walk').map(([k, l]) => `${k === 'walk' ? '' : `${l.toLowerCase()} `}${sp[k] || 0} pies`).join(', ') + (sp.hover ? ' (levitar)' : '');
  const join = (list) => (list || []).join(', ');

  /** Botón de tirada (solo si la ficha es tirable). */
  const rb = (on, spec, label, title) => (on ? `<button type="button" class="crs__roll" data-cr-roll='${esc(JSON.stringify(spec))}' title="${esc(title || 'Tirar')}">${esc(label)}</button>` : esc(label));

  function blockHtml(b, section, i, roll) {
    const parts = [];
    if (b.attack) {
      parts.push(`<em>${KIND[b.attack.kind] || 'Ataque'}:</em> ${rb(roll, { kind: 'attack', section, index: i }, `${signed(b.attack.bonus)} al ataque`, `Tirar ${b.name} (ataque y daño)`)}, alcance ${esc(b.attack.reach || '5 pies')}, ${esc(b.attack.target)}.`);
    }
    if (b.damage?.length) {
      const dmgTxt = b.damage.map((d) => `${avg(d.dice) ?? '?'} (${d.dice}) de daño ${d.type}`).join(' más ');
      parts.push(`<em>Impacto:</em> ${rb(roll, { kind: 'damage', section, index: i }, dmgTxt, `Tirar el daño de ${b.name}`)}.`);
    }
    if (b.save) parts.push(`<em>Salvación:</em> ${ABILITY_NAMES[b.save.ability]} CD ${b.save.dc}${b.save.half ? ', mitad de daño si la supera' : ''}.`);
    const tags = [b.recharge ? `Recarga ${b.recharge}` : '', b.uses || '', b.cost > 1 ? `cuesta ${b.cost} acciones` : ''].filter(Boolean).join('; ');
    return `<p class="crs__block"><strong class="crs__bname">${esc(b.name)}${tags ? ` (${esc(tags)})` : ''}.</strong> ${parts.join(' ')} ${esc(b.text || '')}</p>`;
  }

  /**
   * Bloque de estadísticas. entry: { data, source, license, attribution }.
   * opts.roll: muestra botones de tirada (solo el DM en la mesa).
   */
  function html(entry, opts = {}) {
    const d = entry.data;
    const roll = !!opts.roll;
    const saves = Object.entries(d.saves || {}).map(([k, v]) => rb(roll, { kind: 'save', ability: k }, `${ABILITY_NAMES[k].slice(0, 3)} ${signed(v)}`, `Salvación de ${ABILITY_NAMES[k]}`)).join(', ');
    const skills = Object.entries(d.skills || {}).map(([k, v]) => rb(roll, { kind: 'skill', skill: k }, `${SKILLS[k]?.[0] || k} ${signed(v)}`, `Tirar ${SKILLS[k]?.[0] || k}`)).join(', ');
    const line = (label, val) => (val ? `<p class="crs__line"><strong>${label}</strong> ${val}</p>` : '');
    const sect = (title, list, key) => (list?.length ? `<h4 class="crs__h">${title}</h4>${list.map((b, i) => blockHtml(b, key, i, roll)).join('')}` : '');
    return `
      <article class="crs" aria-label="Ficha de ${esc(d.name)}">
        <header class="crs__head">
          ${d.image ? `<img class="crs__img" src="${esc(d.image)}" alt="">` : ''}
          <div>
            <h3 class="crs__name">${esc(d.name)}</h3>
            <p class="crs__meta">${esc(d.type.charAt(0).toUpperCase() + d.type.slice(1))} ${esc(d.size.toLowerCase())}${d.subtype ? ` (${esc(d.subtype)})` : ''}, ${esc(d.alignment)}</p>
          </div>
        </header>
        <div class="crs__rule"></div>
        ${line('Clase de armadura', `${d.ac}${d.acNote ? ` (${esc(d.acNote)})` : ''}`)}
        ${line('Puntos de golpe', `${d.hp}${d.hpDice ? ` (${esc(d.hpDice)})` : ''}`)}
        ${line('Velocidad', esc(speedText(d.speed)))}
        <div class="crs__rule"></div>
        <dl class="crs__abs">${Object.keys(ABILITIES).map((k) => `<div><dt>${ABILITIES[k]}</dt><dd>${d.abilities[k]} ${rb(roll, { kind: 'check', ability: k }, `(${signed(mod(d.abilities[k]))})`, `Prueba de ${ABILITY_NAMES[k]}`)}</dd></div>`).join('')}</dl>
        <div class="crs__rule"></div>
        ${line('Tiradas de salvación', saves)}
        ${line('Habilidades', skills)}
        ${line('Vulnerabilidades al daño', esc(join(d.vulnerable)))}
        ${line('Resistencias al daño', esc(join(d.resist)))}
        ${line('Inmunidades al daño', esc(join(d.immune)))}
        ${line('Inmunidades a condiciones', esc(join(d.conditionImmune)))}
        ${line('Sentidos', esc([d.senses, `Percepción pasiva ${d.passive}`].filter(Boolean).join(', ')))}
        ${line('Idiomas', esc(d.languages))}
        ${line('Desafío', `${esc(d.cr)} (${Number(d.xp).toLocaleString('es-AR')} PX) <span class="crs__pb">Bonificador de competencia ${signed(d.pb)}</span>`)}
        ${roll ? `<p class="crs__line">${rb(true, { kind: 'initiative' }, `Iniciativa ${signed(mod(d.abilities.des))}`, 'Tirar iniciativa (solo la tirada, no cambia el orden)')}</p>` : ''}
        <div class="crs__rule"></div>
        ${(d.traits || []).map((b, i) => blockHtml(b, 'traits', i, roll)).join('')}
        ${sect('Acciones', d.actions, 'actions')}
        ${sect('Acciones adicionales', d.bonusActions, 'bonusActions')}
        ${sect('Reacciones', d.reactions, 'reactions')}
        ${d.legendary ? `<h4 class="crs__h">Acciones legendarias</h4><p class="crs__block">${esc(d.legendary.intro || `Puede hacer ${d.legendary.count} acciones legendarias.`)}</p>${d.legendary.actions.map((b, i) => blockHtml(b, 'legendary', i, roll)).join('')}` : ''}
        ${d.description || d.behavior || d.habitat?.length || d.loot ? `
          <h4 class="crs__h">Ambientación</h4>
          ${d.description ? `<p class="crs__block">${esc(d.description)}</p>` : ''}
          ${line('Comportamiento', esc(d.behavior || ''))}
          ${line('Hábitat', esc((d.habitat || []).map((h) => ENVIRONMENTS[h] || h).join(', ')))}
          ${line('Botín', esc(d.loot || ''))}` : ''}
        <footer class="crs__foot">
          <span>Fuente: ${esc(entry.source || 'Propia')}${entry.license ? ` · Licencia: ${esc(entry.license)}` : ''}</span>
          ${entry.attribution ? `<details><summary>Atribución</summary><p>${esc(entry.attribution)}</p></details>` : ''}
        </footer>
      </article>`;
  }

  // ─────────────── Editor ───────────────

  const dmgText = (list) => (list || []).map((d) => `${d.dice} ${d.type}`).join('; ');
  const parseDmg = (txt) => String(txt || '').split(/[;\n]/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const m = /^(\d+d\d+(?:\s*[+-]\s*\d+)?)\s*(.*)$/i.exec(p);
    return m ? { dice: m[1].replace(/\s+/g, ''), type: m[2].trim() } : null;
  }).filter(Boolean);

  function blockRow(b = {}, legendary = false) {
    const a = b.attack || {};
    return `
      <fieldset class="cre-block">
        <div class="cre-row">
          <label class="cre-grow">Nombre<input data-b="name" maxlength="80" value="${esc(b.name || '')}"></label>
          <label>Recarga<input data-b="recharge" maxlength="20" placeholder="5-6" value="${esc(b.recharge || '')}"></label>
          <label>Usos<input data-b="uses" maxlength="30" placeholder="3/día" value="${esc(b.uses || '')}"></label>
          ${legendary ? `<label>Costo<input data-b="cost" type="number" min="1" max="3" value="${b.cost || 1}"></label>` : ''}
          <button type="button" class="camp-btn camp-btn--ghost" data-cre-del aria-label="Quitar">✕</button>
        </div>
        <div class="cre-row">
          <label>Ataque<select data-b="kind"><option value="">Sin tirada de ataque</option>${Object.entries(KIND).map(([k, l]) => `<option value="${k}" ${a.kind === k && b.attack ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Bonif.<input data-b="bonus" type="number" min="-5" max="30" value="${b.attack ? a.bonus : ''}"></label>
          <label>Alcance<input data-b="reach" maxlength="40" placeholder="5 pies" value="${esc(a.reach || '')}"></label>
          <label class="cre-grow">Daño <span class="camp-hint">(«2d6+3 cortante; 1d6 fuego»)</span><input data-b="damage" maxlength="120" value="${esc(dmgText(b.damage))}"></label>
        </div>
        <div class="cre-row">
          <label>Salvación<select data-b="saveAb"><option value="">Ninguna</option>${Object.entries(ABILITY_NAMES).map(([k, l]) => `<option value="${k}" ${b.save?.ability === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>CD<input data-b="dc" type="number" min="1" max="40" value="${b.save?.dc ?? ''}"></label>
          <label class="camp-switch"><input type="checkbox" data-b="half" ${b.save?.half ? 'checked' : ''}><span>Mitad si la supera</span></label>
        </div>
        <label>Descripción<textarea data-b="text" rows="2" maxlength="2000">${esc(b.text || '')}</textarea></label>
      </fieldset>`;
  }

  function readBlock(fs) {
    const v = (k) => fs.querySelector(`[data-b="${k}"]`);
    const b = { name: v('name').value.trim(), text: v('text').value.trim() };
    if (!b.name) return null;
    if (v('kind').value) b.attack = { kind: v('kind').value, bonus: Number(v('bonus').value) || 0, reach: v('reach').value.trim() || null, target: 'un objetivo' };
    const dmg = parseDmg(v('damage').value);
    if (dmg.length) b.damage = dmg;
    if (v('saveAb').value) b.save = { ability: v('saveAb').value, dc: Number(v('dc').value) || 10, half: v('half').checked };
    if (v('recharge').value.trim()) b.recharge = v('recharge').value.trim();
    if (v('uses').value.trim()) b.uses = v('uses').value.trim();
    if (v('cost')) b.cost = Number(v('cost').value) || 1;
    return b;
  }

  const opts = (list, cur) => list.map((x) => { const [v, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`; }).join('');

  /** Formulario completo de la ficha (crear o editar). */
  function editorHtml(d = {}) {
    const ab = d.abilities || {};
    const sp = d.speed || { walk: 30 };
    return `
      <div class="cre">
        <fieldset class="cre-sec"><legend>Identidad</legend>
          <div class="cre-row">
            <label class="cre-grow">Nombre<input name="name" required minlength="2" maxlength="80" value="${esc(d.name || '')}"></label>
            <label>Tamaño<select name="size">${opts(SIZES, d.size || 'Mediano')}</select></label>
            <label>Tipo<select name="type">${opts(TYPES, d.type || 'monstruosidad')}</select></label>
          </div>
          <div class="cre-row">
            <label>Subtipo<input name="subtype" maxlength="40" value="${esc(d.subtype || '')}"></label>
            <label class="cre-grow">Alineamiento<input name="alignment" maxlength="40" value="${esc(d.alignment || 'sin alineamiento')}"></label>
            <label>Desafío<select name="cr">${opts(CRS, d.cr || '1')}</select></label>
          </div>
          <label>Imagen <span class="camp-hint">(enlace https, opcional)</span><input name="image" type="url" maxlength="500" value="${esc(d.image || '')}"></label>
        </fieldset>
        <fieldset class="cre-sec"><legend>Defensa y movimiento</legend>
          <div class="cre-row">
            <label>CA<input name="ac" type="number" min="0" max="40" value="${d.ac ?? 12}"></label>
            <label class="cre-grow">Origen de la CA<input name="acNote" maxlength="80" placeholder="armadura natural" value="${esc(d.acNote || '')}"></label>
            <label>PG<input name="hp" type="number" min="1" max="9999" value="${d.hp ?? 10}"></label>
            <label>Dados de golpe<input name="hpDice" maxlength="20" placeholder="3d8+3" value="${esc(d.hpDice || '')}"></label>
          </div>
          <div class="cre-row">${SPEEDS.map(([k, l]) => `<label>${l}<input name="sp_${k}" type="number" min="0" max="300" step="5" value="${sp[k] || (k === 'walk' ? 0 : '')}"></label>`).join('')}
            <label class="camp-switch"><input type="checkbox" name="hover" ${sp.hover ? 'checked' : ''}><span>Levita</span></label></div>
        </fieldset>
        <fieldset class="cre-sec"><legend>Características y salvaciones</legend>
          <div class="cre-abs">${Object.keys(ABILITIES).map((k) => `
            <div class="cre-ab"><span>${ABILITIES[k]}</span>
              <label>Puntuación<input name="ab_${k}" type="number" min="1" max="30" value="${ab[k] ?? 10}"></label>
              <label>Salvación<input name="sv_${k}" type="number" min="-5" max="30" placeholder="—" value="${d.saves?.[k] ?? ''}"></label>
            </div>`).join('')}</div>
        </fieldset>
        <fieldset class="cre-sec"><legend>Habilidades <span class="camp-hint">(bonificador total; vacío = no la tiene)</span></legend>
          <div class="cre-skills">${Object.entries(SKILLS).map(([k, [l]]) => `<label>${l}<input name="sk_${k}" type="number" min="-5" max="30" placeholder="—" value="${d.skills?.[k] ?? ''}"></label>`).join('')}</div>
        </fieldset>
        <fieldset class="cre-sec"><legend>Daño, condiciones y sentidos <span class="camp-hint">(listas separadas por coma)</span></legend>
          <div class="cre-row">
            <label class="cre-grow">Vulnerabilidades<input name="vulnerable" maxlength="400" value="${esc(join(d.vulnerable))}"></label>
            <label class="cre-grow">Resistencias<input name="resist" maxlength="400" value="${esc(join(d.resist))}"></label>
          </div>
          <div class="cre-row">
            <label class="cre-grow">Inmunidades al daño<input name="immune" maxlength="400" value="${esc(join(d.immune))}"></label>
            <label class="cre-grow">Inmunidades a condiciones<input name="conditionImmune" maxlength="400" value="${esc(join(d.conditionImmune))}"></label>
          </div>
          <div class="cre-row">
            <label class="cre-grow">Sentidos<input name="senses" maxlength="160" placeholder="visión en la oscuridad 60 pies" value="${esc(d.senses || '')}"></label>
            <label>Percepción pasiva<input name="passive" type="number" min="0" max="40" value="${d.passive ?? ''}"></label>
            <label class="cre-grow">Idiomas<input name="languages" maxlength="200" value="${esc(d.languages && d.languages !== '—' ? d.languages : '')}"></label>
          </div>
        </fieldset>
        ${SECTIONS.map(([k, l]) => `
          <fieldset class="cre-sec"><legend>${l}</legend>
            <div data-blocks="${k}">${(d[k] || []).map((b) => blockRow(b)).join('')}</div>
            <button type="button" class="camp-btn camp-btn--ghost" data-cre-add="${k}">+ Agregar</button>
          </fieldset>`).join('')}
        <fieldset class="cre-sec"><legend>Acciones legendarias</legend>
          <div class="cre-row"><label>Cantidad por ronda<input name="legCount" type="number" min="1" max="5" value="${d.legendary?.count || 3}"></label>
          <label class="cre-grow">Introducción<input name="legIntro" maxlength="600" value="${esc(d.legendary?.intro || '')}"></label></div>
          <div data-blocks="legendary">${(d.legendary?.actions || []).map((b) => blockRow(b, true)).join('')}</div>
          <button type="button" class="camp-btn camp-btn--ghost" data-cre-add="legendary">+ Agregar</button>
        </fieldset>
        <fieldset class="cre-sec"><legend>Ambientación</legend>
          <label>Descripción<textarea name="description" rows="3" maxlength="3000">${esc(d.description || '')}</textarea></label>
          <label>Comportamiento<textarea name="behavior" rows="2" maxlength="1500">${esc(d.behavior || '')}</textarea></label>
          <div class="cre-env">${Object.entries(ENVIRONMENTS).map(([k, l]) => `<label class="condd__opt"><input type="checkbox" name="habitat" value="${k}" ${(d.habitat || []).includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}</div>
          <label>Botín<textarea name="loot" rows="2" maxlength="600">${esc(d.loot || '')}</textarea></label>
        </fieldset>
      </div>`;
  }

  /** Activa los botones de agregar/quitar bloques del editor. */
  function bindEditor(root) {
    root.addEventListener('click', (e) => {
      const add = e.target.closest('[data-cre-add]');
      if (add) {
        const box = root.querySelector(`[data-blocks="${add.dataset.creAdd}"]`);
        box.insertAdjacentHTML('beforeend', blockRow({}, add.dataset.creAdd === 'legendary'));
        box.lastElementChild.querySelector('[data-b="name"]').focus();
      }
      const del = e.target.closest('[data-cre-del]');
      if (del) del.closest('.cre-block').remove();
    });
  }

  /** Lee el formulario y arma la ficha cruda (el servidor la valida y normaliza). */
  function readEditor(form) {
    const f = new FormData(form);
    const g = (k) => String(f.get(k) ?? '').trim();
    const num = (k) => (g(k) === '' ? undefined : Number(g(k)));
    const list = (k) => g(k).split(',').map((x) => x.trim()).filter(Boolean);
    const blocks = (k) => [...form.querySelectorAll(`[data-blocks="${k}"] > .cre-block`)].map(readBlock).filter(Boolean);
    const speed = {};
    for (const [k] of SPEEDS) if (num(`sp_${k}`)) speed[k] = num(`sp_${k}`);
    if (!speed.walk) speed.walk = 0;
    if (f.get('hover')) speed.hover = true;
    const leg = blocks('legendary');
    return {
      name: g('name'), size: g('size'), type: g('type'), subtype: g('subtype'), alignment: g('alignment'), cr: g('cr'), image: g('image'),
      ac: num('ac'), acNote: g('acNote'), hp: num('hp'), hpDice: g('hpDice'), speed,
      abilities: Object.fromEntries(Object.keys(ABILITIES).map((k) => [k, num(`ab_${k}`) ?? 10])),
      saves: Object.fromEntries(Object.keys(ABILITIES).filter((k) => num(`sv_${k}`) !== undefined).map((k) => [k, num(`sv_${k}`)])),
      skills: Object.fromEntries(Object.keys(SKILLS).filter((k) => num(`sk_${k}`) !== undefined).map((k) => [k, num(`sk_${k}`)])),
      vulnerable: list('vulnerable'), resist: list('resist'), immune: list('immune'), conditionImmune: list('conditionImmune'),
      senses: g('senses'), passive: num('passive'), languages: g('languages'),
      traits: blocks('traits'), actions: blocks('actions'), bonusActions: blocks('bonusActions'), reactions: blocks('reactions'),
      legendary: leg.length ? { count: num('legCount') || 3, intro: g('legIntro'), actions: leg } : null,
      description: g('description'), behavior: g('behavior'), habitat: f.getAll('habitat'), loot: g('loot')
    };
  }

  window.CreatureSheet = { html, editorHtml, bindEditor, readEditor, TYPES, SIZES, ENVIRONMENTS, CRS, signed, mod };
})();
