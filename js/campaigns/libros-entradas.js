// Libros de contenido: rasgos, conjuros, objetos, razas, subrazas, clases y subclases.
// Todo se crea y edita en un modal; el servidor valida. Lo entregado a un personaje es un Rasgo/Objeto de la
// campaña, así que aparece en la consola según su activación (acción, adicional, reacción, pasivo…).
(function () {
  const { esc, toast, confirm } = window.CriptaUI;
  const MD = (t) => (window.CriptaMarkdown ? window.CriptaMarkdown.render(t) : esc(t));
  const enc = encodeURIComponent;
  const KINDS = [['rasgo', 'Rasgo'], ['dote', 'Dote'], ['conjuro', 'Conjuro'], ['objeto', 'Objeto'], ['raza', 'Raza'], ['subraza', 'Subraza'], ['clase', 'Clase'], ['subclase', 'Subclase']];
  const LABEL = Object.fromEntries(KINDS);
  const FEM = ['dote', 'raza', 'subraza', 'clase', 'subclase'];
  const PLURAL = { raza: 'Razas', subraza: 'Subrazas', clase: 'Clases', subclase: 'Subclases', rasgo: 'Rasgos', dote: 'Dotes', conjuro: 'Conjuros', objeto: 'Objetos' };
  const ABOUT = { raza: 'Especies jugables con sus rasgos y conjuros por nivel.', subraza: 'Variantes de una raza.', clase: 'Clases con dado de golpe, competencias y rasgos por nivel.', subclase: 'Arquetipos y caminos de una clase.', rasgo: 'Rasgos sueltos para dar a un personaje.', dote: 'Dotes propias, con requisitos y mejoras de característica.', conjuro: 'Trucos y conjuros propios.', objeto: 'Armas, armaduras y objetos mágicos.' };
  const GROUPS = ['raza', 'subraza', 'clase', 'subclase'];
  const ACT = { PASIVO: 'Pasivo', ACCION: 'Acción', ADICIONAL: 'Acción adicional', REACCION: 'Reacción', ESPECIAL: 'Especial' };
  const TIME = { action: 'Acción', bonus: 'Acción adicional', reaction: 'Reacción', special: 'Especial' };
  const REC = { corto: 'Descanso corto o largo', largo: 'Descanso largo', dia: 'Al amanecer', ninguna: 'No se recupera' };
  const BY = { '': 'Número fijo', prof: 'Bono de competencia', level: 'Nivel del personaje', 'mod:FUE': 'Modificador de FUE', 'mod:DES': 'Modificador de DES', 'mod:CON': 'Modificador de CON', 'mod:INT': 'Modificador de INT', 'mod:SAB': 'Modificador de SAB', 'mod:CAR': 'Modificador de CAR' };
  const SCHOOLS = ['Abjuración', 'Adivinación', 'Conjuración', 'Encantamiento', 'Evocación', 'Ilusión', 'Nigromancia', 'Transmutación'];
  const ITEM_TYPES = { arma: 'Arma', armadura: 'Armadura', escudo: 'Escudo', consumible: 'Consumible', herramienta: 'Herramienta', 'objeto-magico': 'Objeto mágico', otro: 'Otro' };
  const RARITY = { comun: 'Común', 'poco-comun': 'Poco común', rara: 'Rara', 'muy-rara': 'Muy rara', legendaria: 'Legendaria', artefacto: 'Artefacto' };
  const opts = (map, sel) => Object.entries(map).map(([k, v]) => `<option value="${esc(k)}" ${k === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
  const listOpts = (arr, sel) => arr.map((v) => `<option ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
  const CLASSES = ['Artífice', 'Bárbaro', 'Bardo', 'Brujo', 'Clérigo', 'Druida', 'Explorador', 'Guerrero', 'Hechicero', 'Mago', 'Monje', 'Paladín', 'Pícaro'];
  // Cuánto tarda en lanzarse: [valor, activación en la consola, texto]
  const CASTS = { action: ['action', '', '1 acción'], bonus: ['bonus', '', '1 acción adicional'], reaction: ['reaction', '', '1 reacción'],
    m1: ['special', '1 minuto', '1 minuto'], m10: ['special', '10 minutos', '10 minutos'], h1: ['special', '1 hora', '1 hora'], h8: ['special', '8 horas', '8 horas'], h24: ['special', '24 horas', '24 horas'], otro: ['special', null, 'Otro (escribirlo)'] };
  const castOf = (d) => (d.castTime ? Object.keys(CASTS).find((k) => CASTS[k][1] === d.castTime) || 'otro' : CASTS[d.time] ? d.time : d.time === 'special' ? 'otro' : 'action');
  const classFields = (list = []) => `<fieldset class="le-fs"><legend>Qué clases lo pueden aprender</legend>
      <div class="le-classes">${CLASSES.map((c) => `<label><input type="checkbox" data-cls value="${c}" ${list.includes(c) ? 'checked' : ''}> ${c}</label>`).join('')}</div>
      ${fld('Otras clases (propias de tu libro, separadas por coma)', `<input data-clsx maxlength="120" value="${esc(list.filter((c) => !CLASSES.includes(c)).join(', '))}">`)}</fieldset>`;
  const ICON_RE = /^[a-z0-9-]+\/[a-z0-9-]+$/;
  const iconSrc = (p) => `../images/icons/${p}.svg`;
  // Ícono de cada tipo cuando todavía no se eligió uno
  const DEFAULT_ICON = { rasgo: 'lorc/justice-star', dote: 'lorc/justice-star', conjuro: 'lorc/crystal-wand', objeto: 'lorc/swap-bag', raza: 'delapouite/elf-ear', subraza: 'delapouite/elf-ear', clase: 'lorc/crossed-swords', subclase: 'lorc/crossed-swords' };
  const ico = (p, kind, size = 28) => `<img class="le-ico" src="${iconSrc(ICON_RE.test(p || '') ? p : DEFAULT_ICON[kind] || 'lorc/justice-star')}" alt="" width="${size}" height="${size}" loading="lazy" onerror="this.style.visibility='hidden'">`;

  // ───────── Selector de íconos (modal) ─────────
  let manifest = null;
  const SYN = { fuego: 'fire flame', hielo: 'ice frost snow', rayo: 'lightning bolt', trueno: 'thunder', agua: 'water', tierra: 'earth rock', viento: 'wind air', espada: 'sword', hacha: 'axe', arco: 'bow', escudo: 'shield', armadura: 'armor', casco: 'helm', calavera: 'skull', muerte: 'death skull', curar: 'heal health', cura: 'heal health', corazon: 'heart', ojo: 'eye', mano: 'hand', garra: 'claw', colmillo: 'fangs', dragon: 'dragon', lobo: 'wolf', oso: 'bear', pajaro: 'bird', serpiente: 'snake', arana: 'spider', luz: 'light sun', sol: 'sun', luna: 'moon', estrella: 'star', sombra: 'shadow', oscuridad: 'dark', magia: 'magic spell', hechizo: 'spell magic', libro: 'book', pergamino: 'scroll', pocion: 'potion bottle', oro: 'gold coin', moneda: 'coin', llave: 'key', puerta: 'door', martillo: 'hammer', daga: 'dagger', baston: 'staff', varita: 'wand', cetro: 'scepter', corona: 'crown', gema: 'gem', anillo: 'ring', capa: 'cloak', botas: 'boots', guantes: 'gloves', alas: 'wings', cuerno: 'horn', fantasma: 'ghost', demonio: 'demon', angel: 'angel', elfo: 'elf', enano: 'dwarf', orco: 'orc', humano: 'person', musica: 'music', rezar: 'pray', escudo2: 'shield', veneno: 'poison', sangre: 'blood', furia: 'rage', fuerza: 'strong muscle', velocidad: 'speed run', salto: 'jump', vuelo: 'fly wing' };
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  async function loadManifest() {
    if (!manifest) manifest = await (await fetch('../images/icons/manifest.json')).json();
    return manifest;
  }

  /** Abre el selector y devuelve la ruta elegida ('' = sin ícono, undefined = cancelado). */
  async function pickIcon(current) {
    const m = await loadManifest();
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'le-dlg le-dlg--icons';
      d.innerHTML = `<div class="le-dlg__head"><h3>Elegí un ícono</h3><button type="button" class="le-x" data-close aria-label="Cerrar">✕</button></div>
        <div class="le-dlg__tools"><input type="search" data-q placeholder="Buscar: fuego, espada, dragon, sword…" aria-label="Buscar ícono"><select data-cat aria-label="Categoría"><option value="">Todas las categorías</option>${m.cats.map((c, i) => `<option value="${i}">${esc(c)}</option>`).join('')}</select><button type="button" class="camp-btn camp-btn--ghost" data-none>Sin ícono</button></div>
        <div class="le-icons" data-grid></div><p class="camp-hint" data-count></p>
        <p class="camp-hint le-credit">Íconos de game-icons.net (CC BY 3.0): Lorc, Delapouite, Skoll, Carl Olsen y otros autores.</p>`;
      document.body.appendChild(d);
      let shown = 0, list = [];
      const grid = d.querySelector('[data-grid]');
      const done = (v) => { d.close(); d.remove(); resolve(v); };
      const draw = (more) => {
        if (!more) { grid.innerHTML = ''; shown = 0; }
        const next = list.slice(shown, shown + 150);
        grid.insertAdjacentHTML('beforeend', next.map((i) => `<button type="button" class="le-icon ${i[0] === current ? 'is-on' : ''}" data-p="${esc(i[0])}" title="${esc(i[0].split('/')[1].replace(/-/g, ' '))}"><img src="${iconSrc(i[0])}" alt="${esc(i[0].split('/')[1].replace(/-/g, ' '))}" width="36" height="36" loading="lazy"></button>`).join(''));
        shown += next.length;
        d.querySelector('[data-count]').textContent = list.length ? `${shown} de ${list.length}` : 'Ningún ícono coincide.';
        grid.querySelector('[data-more]')?.remove();
        if (shown < list.length) grid.insertAdjacentHTML('beforeend', '<button type="button" class="camp-btn le-more" data-more>Ver más</button>');
      };
      const filter = () => {
        const words = norm(d.querySelector('[data-q]').value).split(/\s+/).filter(Boolean).flatMap((w) => (SYN[w] ? SYN[w].split(' ') : [w]));
        const cat = d.querySelector('[data-cat]').value;
        list = m.icons.filter((i) => (cat === '' || i.slice(1).includes(Number(cat))) && (!words.length || words.some((w) => i[0].includes(w))));
        draw(false);
      };
      d.querySelector('[data-q]').addEventListener('input', filter);
      d.querySelector('[data-cat]').addEventListener('change', filter);
      d.querySelector('[data-none]').addEventListener('click', () => done(''));
      d.querySelector('[data-close]').addEventListener('click', () => done(undefined));
      d.addEventListener('cancel', (e) => { e.preventDefault(); done(undefined); });
      grid.addEventListener('click', (e) => {
        if (e.target.closest('[data-more]')) return draw(true);
        const b = e.target.closest('[data-p]'); if (b) done(b.dataset.p);
      });
      filter(); d.showModal(); d.querySelector('[data-q]').focus();
    });
  }

  // ───────── Campos de cada tipo (se usan sueltos y dentro de un grupo) ─────────
  const fld = (label, inner, cls = '') => `<label class="le-f ${cls}">${label}${inner}</label>`;
  const inp = (f, v, a = '') => `<input data-f="${f}" value="${esc(v ?? '')}" ${a}>`;

  /** Usos: número fijo o según el personaje, y cómo se recuperan */
  const usesFields = (d) => `
    <div class="le-grid le-grid--3">
      ${fld('Usos según', `<select data-f="usesBy">${opts(BY, d.usesBy || '')}</select>`)}
      ${fld('Cantidad (vacío = sin límite)', inp('uses', d.uses, 'type="number" min="1" max="99"'))}
      ${fld('Se recupera con', `<select data-f="recovery">${opts(REC, d.recovery || 'largo')}</select>`)}
    </div>
    <p class="camp-hint">«Bono de competencia» da tantos usos como tu bono (2 a 6), «Nivel» tantos como tu nivel y «Modificador» el de esa característica (mínimo 1).</p>`;

  const traitFields = (d = {}) => `
    <div class="le-grid">
      ${fld('Nombre', inp('name', d.name, 'maxlength="80" required'))}
      ${fld('Se activa como', `<select data-f="activation">${opts(ACT, d.activation || 'PASIVO')}</select>`)}
      ${fld('Nivel en que se obtiene', inp('level', d.level, 'type="number" min="1" max="20" placeholder="vacío = siempre"'))}
      ${fld('Categoría', inp('kindLabel', d.kind && d.kind !== 'Rasgo de libro' ? d.kind : '', 'maxlength="60" placeholder="Rasgo de clase, de especie…"'))}
    </div>
    ${fld('Descripción', `<textarea data-f="description" rows="3" maxlength="4000" placeholder="Admite Markdown: **negrita**, *cursiva*, listas, títulos, tablas…">${esc(d.description || '')}</textarea>`)}
    ${fld('Efecto en juego', `<textarea data-f="effect" rows="2" maxlength="2000">${esc(d.effect || '')}</textarea>`)}
    ${usesFields(d)}
    <div class="le-grid">
      ${fld('Costo', inp('cost', d.cost, 'maxlength="120" placeholder="1 punto de ki"'))}
      ${fld('Tirada', inp('roll', d.roll, 'maxlength="60" placeholder="2d6+3"'))}
      ${fld('Requisitos', inp('requirements', d.requirements, 'maxlength="300"'))}
      ${fld('Restricciones', inp('restrictions', d.restrictions, 'maxlength="300"'))}
    </div>`;

  const UPS = ['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
  const featFields = (d = {}) => `${traitFields(d)}
    <fieldset class="le-fs"><legend>Mejora de característica (+1 a una de las marcadas)</legend>
      <div class="le-classes">${UPS.map((a) => `<label><input type="checkbox" data-up value="${a}" ${(d.up || []).includes(a) ? 'checked' : ''}> ${a}</label>`).join('')}</div></fieldset>`;

  const spellFields = (d = {}) => `
    <div class="le-grid">
      ${fld('Nombre', inp('name', d.name, 'maxlength="80" required'))}
      ${fld('Nivel del conjuro (0 = truco)', inp('spellLevel', d.spellLevel ?? 1, 'type="number" min="0" max="9"'))}
      ${fld('Escuela', `<select data-f="school">${listOpts(SCHOOLS, d.school || 'Evocación')}</select>`)}
      ${fld('Cuánto tarda en lanzarse', `<select data-f="cast">${opts(Object.fromEntries(Object.entries(CASTS).map(([k, v]) => [k, v[2]])), castOf(d))}</select>`)}
      ${fld('Si elegiste «Otro»: cuánto tarda', inp('castOther', castOf(d) === 'otro' ? d.castTime : '', 'maxlength="40" placeholder="Un ritual de 3 días"'))}
      ${fld('Alcance', inp('range', d.range, 'maxlength="60" placeholder="18 m"'))}
      ${fld('Componentes', inp('components', d.components, 'maxlength="200" placeholder="V, S, M (un trozo de azufre)"'))}
      ${fld('Cuánto dura', inp('duration', d.duration, 'maxlength="60" placeholder="Instantánea, 1 minuto, hasta disiparse"'))}
      ${fld('Cómo se mantiene', inp('upkeep', d.upkeep, 'maxlength="200" placeholder="Concentración, gastar la acción adicional…"'))}
      ${fld('Tirada', inp('roll', d.roll, 'maxlength="60" placeholder="8d6"'))}
      ${fld('Se obtiene en el nivel', inp('from', d.from, 'type="number" min="1" max="20" placeholder="vacío = siempre"'))}
    </div>
    ${classFields(d.classes || [])}
    <div class="le-checks"><label><input type="checkbox" data-f="conc" ${d.conc ? 'checked' : ''}> Concentración</label><label><input type="checkbox" data-f="ritual" ${d.ritual ? 'checked' : ''}> Ritual</label></div>
    ${fld('Descripción', `<textarea data-f="description" rows="3" maxlength="4000" placeholder="Admite Markdown: **negrita**, *cursiva*, listas, títulos, tablas…">${esc(d.description || '')}</textarea>`)}
    <p class="camp-hint">Los conjuros añadidos se lanzan sin gastar espacios. Si limitás los usos, también aparecen en Recursos.</p>
    ${usesFields(d)}`;

  const itemFields = (d = {}) => {
    const p = d.properties || {};
    const acts = (p.actions || []).concat([{}, {}, {}]).slice(0, 3);
    return `
    <div class="le-grid">
      ${fld('Nombre', inp('name', d.name, 'maxlength="80" required'))}
      ${fld('Tipo', `<select data-f="itemType">${opts(ITEM_TYPES, d.type || 'otro')}</select>`)}
      ${fld('Rareza', `<select data-f="rarity">${opts(RARITY, d.rarity || 'comun')}</select>`)}
      ${fld('Peso', inp('weight', d.weight ?? 0, 'type="number" min="0" step="0.1"'))}
      ${fld('Daño (1d8)', inp('damage', p.damage, 'maxlength="10"'))}
      ${fld('Tipo de daño', inp('damageType', p.damageType, 'maxlength="30"'))}
      ${fld('Bono mágico', inp('magic', p.magic || 0, 'type="number" min="-5" max="5"'))}
      ${fld('Bono a la CA', inp('acBonus', p.acBonus || 0, 'type="number" min="-5" max="10"'))}
      ${fld('Cargas', inp('charges', p.charges || 0, 'type="number" min="0" max="99"'))}
      ${fld('Cargas se recuperan', `<select data-f="recovery">${opts(REC, p.recovery || 'dia')}</select>`)}
    </div>
    ${fld('Descripción', `<textarea data-f="description" rows="3" maxlength="4000" placeholder="Admite Markdown: **negrita**, *cursiva*, listas, títulos, tablas…">${esc(d.description || '')}</textarea>`)}
    ${fld('Efectos', `<textarea data-f="effects" rows="2" maxlength="2000">${esc(p.effects || '')}</textarea>`)}
    <fieldset class="le-fs"><legend>Acciones del objeto (aparecen en la consola)</legend>
      ${acts.map((a) => `<div class="le-grid le-grid--act" data-act>
        <input data-a="name" placeholder="Nombre" maxlength="60" value="${esc(a.name || '')}"><select data-a="activation">${opts(ACT, a.activation || 'ACCION')}</select>
        <input data-a="roll" placeholder="Tirada" maxlength="60" value="${esc(a.roll || '')}"><input data-a="charges" type="number" min="0" max="20" placeholder="Cargas" value="${a.charges || ''}">
        <input data-a="text" placeholder="Texto" maxlength="1000" value="${esc(a.text || '')}"></div>`).join('')}
    </fieldset>`;
  };

  const RULE_FIELDS = [['abilities', 'Aumentos de característica', 'FUE +2, CAR +1'], ['speed', 'Velocidad (pies)', '30', 'number'], ['size', 'Tamaño', 'Mediano'], ['darkvision', 'Visión en la oscuridad (pies)', '60', 'number'],
    ['hitDie', 'Dado de golpe', 'd8'], ['saves', 'Salvaciones', 'FUE, CON'], ['languages', 'Idiomas', 'Común, Élfico'], ['resistances', 'Resistencias', 'fuego'], ['proficiencies', 'Competencias', 'armas simples, Percepción'], ['notes', 'Otras reglas', '']];

  const groupFields = (kind, e, all) => {
    const d = e?.data || {};
    const r = d.rules || {};
    const kids = e ? all.filter((x) => x.data?.owner === e.id) : [];
    const loose = all.filter((x) => (x.kind === 'objeto' || (x.kind !== 'objeto' && LEAVES_OK(x) && !x.data?.owner)) && x.id !== e?.id);
    const granted = Object.fromEntries((d.grants || []).map((g) => [g.entry, g.level ?? '']));
    return `
      <div class="le-grid">
        ${fld('Nombre', inp('name', e?.name, 'maxlength="80" required'))}
        ${kind === 'subraza' || kind === 'subclase' ? fld(kind === 'subraza' ? 'De qué raza viene' : 'De qué clase viene', inp('parent', d.parent, 'maxlength="80"')) : ''}
      </div>
      ${fld('Descripción', `<textarea data-f="description" rows="3" maxlength="4000" placeholder="Admite Markdown: **negrita**, *cursiva*, listas, títulos, tablas…">${esc(d.description || '')}</textarea>`)}
      <details class="le-sec" ${Object.values(r).some((v) => v != null) ? 'open' : ''}><summary>Reglas de ${LABEL[kind].toLowerCase()}</summary>
        <div class="le-grid">${RULE_FIELDS.filter(([k]) => (kind === 'clase' || kind === 'subclase') ? !['size', 'darkvision', 'speed', 'resistances'].includes(k) || kind === 'subclase' : k !== 'hitDie' && k !== 'saves').map(([k, l, ph, t]) => fld(l, inp(`rules.${k}`, r[k], `placeholder="${esc(ph)}" ${t ? `type="${t}" min="0"` : 'maxlength="400"'}`))).join('')}</div>
        <p class="camp-hint">Estas reglas se entregan como un rasgo pasivo con el resumen; la ficha no las aplica sola.</p></details>
      <section class="le-sec"><h4>Rasgos propios <small>(se obtienen al nivel que indiques)</small></h4>
        <div data-kids="rasgo">${kids.filter((k) => k.kind === 'rasgo').map((k) => kidCard('rasgo', k)).join('')}</div>
        <button type="button" class="camp-btn" data-addkid="rasgo">+ Agregar rasgo</button></section>
      <section class="le-sec"><h4>Conjuros añadidos</h4>
        <div data-kids="conjuro">${kids.filter((k) => k.kind === 'conjuro').map((k) => kidCard('conjuro', k)).join('')}</div>
        <button type="button" class="camp-btn" data-addkid="conjuro">+ Agregar conjuro</button></section>
      <section class="le-sec"><h4>Objetos y contenido ya creado</h4>
        ${loose.map((x) => `<label class="le-pick"><input type="checkbox" data-grant="${esc(x.id)}" ${x.id in granted ? 'checked' : ''}> ${ico(x.data?.icon, x.kind, 20)} ${esc(x.name)} <small>${LABEL[x.kind]}</small> nivel <input type="number" min="1" max="20" data-glevel="${esc(x.id)}" value="${granted[x.id] ?? ''}"></label>`).join('') || '<p class="camp-empty">No hay otros rasgos, conjuros u objetos sueltos en este libro.</p>'}
      </section>`;
  };
  const LEAVES_OK = (x) => x.kind === 'rasgo' || x.kind === 'dote' || x.kind === 'conjuro';

  /** Tarjeta plegable de un rasgo o conjuro propio de un grupo */
  const kidCard = (kind, k = null) => {
    const d = k?.data || {};
    return `<details class="le-kid" data-kid="${kind}" data-id="${esc(k?.id || '')}" data-icon="${esc(d.icon || '')}" ${k ? '' : 'open'}>
      <summary><span class="le-kid__ico">${ico(d.icon, kind, 22)}</span><span class="le-kid__name">${esc(k?.name || `Nuevo ${LABEL[kind].toLowerCase()}`)}</span>
        <span class="le-kid__lv">${kind === 'rasgo' ? (d.level ? `nivel ${d.level}` : '') : (d.from ? `nivel ${d.from}` : '')}</span></summary>
      <div class="le-kid__body">
        <div class="le-row"><button type="button" class="camp-btn" data-kidicon>Cambiar ícono</button><button type="button" class="camp-btn camp-btn--ghost" data-kiddel>Quitar</button></div>
        ${kind === 'rasgo' ? traitFields({ ...d, name: k?.name }) : spellFields({ ...d, name: k?.name })}</div></details>`;
  };

  // ───────── Lectura del formulario ─────────
  const val = (el) => (el.type === 'checkbox' ? el.checked : el.value);
  /** Lee todos los [data-f] de un contenedor (ignorando los de tarjetas anidadas) */
  function read(root, skipKids) {
    const o = {};
    root.querySelectorAll('[data-f]').forEach((el) => {
      if (skipKids && el.closest('[data-kid]')) return;
      const k = el.dataset.f;
      if (k.startsWith('rules.')) (o.rules = o.rules || {})[k.slice(6)] = val(el);
      else o[k] = val(el);
    });
    if (o.cast) {
      const [time, text] = CASTS[o.cast];
      o.time = time;
      o.castTime = text === null ? o.castOther : text;
      delete o.cast; delete o.castOther;
    }
    const mine = (el) => !(skipKids && el.closest('[data-kid]'));
    const extra = [...root.querySelectorAll('[data-clsx]')].find(mine);
    if (extra) o.classes = [...[...root.querySelectorAll('[data-cls]:checked')].filter(mine).map((el) => el.value), ...extra.value.split(',').map((c) => c.trim()).filter(Boolean)];
    return o;
  }
  function readItem(root) {
    const o = read(root);
    o.actions = [...root.querySelectorAll('[data-act]')].map((r) => Object.fromEntries([...r.querySelectorAll('[data-a]')].map((x) => [x.dataset.a, x.value]))).filter((a) => a.name.trim());
    return o;
  }

  // ───────── Modal de creación / edición ─────────
  function open(book, entry, kind, redo) {
    const all = book.entries;
    const base = `/books/${enc(book.id)}/entries`;
    const k = entry?.kind || kind;
    const e = entry || null, d = e?.data || {};
    let iconPath = d.icon || '';
    const dlg = document.createElement('dialog');
    dlg.className = 'le-dlg le-dlg--form';
    // El nombre vive en la entrada, no en sus datos: sin esto el formulario de editar salía vacío
    const full = { ...d, name: e?.name };
    const body = k === 'rasgo' ? traitFields(full) : k === 'dote' ? featFields(full) : k === 'conjuro' ? spellFields(full) : k === 'objeto' ? itemFields({ ...d, name: e?.name }) : groupFields(k, e, all);
    dlg.innerHTML = `<form class="le-form" novalidate>
      <div class="le-dlg__head"><h3>${e ? 'Editar' : (FEM.includes(k) ? 'Nueva' : 'Nuevo')} ${LABEL[k].toLowerCase()}</h3><button type="button" class="le-x" data-close aria-label="Cerrar">✕</button></div>
      <div class="le-dlg__body">
        <div class="le-iconrow"><button type="button" class="le-iconbtn" data-icon aria-label="Elegir ícono"><span data-iconview>${ico(iconPath, k, 44)}</span></button>
          <div><strong>Ícono</strong><p class="camp-hint">Se muestra en la consola y en el libro.</p></div></div>
        ${body}
        <p class="le-err" data-err role="alert"></p>
      </div>
      <div class="le-dlg__foot"><button type="button" class="camp-btn camp-btn--ghost" data-close>Cancelar</button><button type="submit" class="btn-primary">${e ? 'Guardar' : 'Crear'}</button></div></form>`;
    document.body.appendChild(dlg);
    const form = dlg.querySelector('form');
    const close = () => { dlg.close(); dlg.remove(); };
    dlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); close(); });

    dlg.querySelector('[data-icon]').addEventListener('click', async () => {
      const p = await pickIcon(iconPath);
      if (p === undefined) return;
      iconPath = p; dlg.querySelector('[data-iconview]').innerHTML = ico(iconPath, k, 44);
    });

    // Rasgos y conjuros propios del grupo
    form.addEventListener('click', async (ev) => {
      const add = ev.target.closest('[data-addkid]');
      if (add) {
        const host = form.querySelector(`[data-kids="${add.dataset.addkid}"]`);
        host.insertAdjacentHTML('beforeend', kidCard(add.dataset.addkid));
        host.lastElementChild.scrollIntoView({ block: 'nearest' });
        return;
      }
      const card = ev.target.closest('[data-kid]');
      if (!card) return;
      if (ev.target.closest('[data-kiddel]')) { card.remove(); return; }
      if (ev.target.closest('[data-kidicon]')) {
        const p = await pickIcon(card.dataset.icon);
        if (p === undefined) return;
        card.dataset.icon = p; card.querySelector('.le-kid__ico').innerHTML = ico(p, card.dataset.kid, 22);
      }
    });
    form.addEventListener('input', (ev) => {
      const card = ev.target.closest('[data-kid]');
      if (card && ev.target.dataset.f === 'name') card.querySelector('.le-kid__name').textContent = ev.target.value || 'Sin nombre';
    });

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const btn = form.querySelector('[type=submit]'); btn.disabled = true;
      const err = form.querySelector('[data-err]'); err.textContent = '';
      try {
        const payload = { kind: k, icon: iconPath };
        if (k === 'objeto') Object.assign(payload, readItem(form));
        else Object.assign(payload, read(form, true));
        if (k === 'dote') { payload.up = [...form.querySelectorAll('[data-up]:checked')].map((c) => c.value); delete payload.kindLabel; }
        if (GROUPS.includes(k)) {
          const kid = (card) => ({ id: card.dataset.id || undefined, icon: card.dataset.icon, ...read(card) });
          payload.traits = [...form.querySelectorAll('[data-kid="rasgo"]')].map(kid);
          payload.spells = [...form.querySelectorAll('[data-kid="conjuro"]')].map(kid);
          payload.grants = [...form.querySelectorAll('[data-grant]:checked')].map((c) => ({ entry: c.dataset.grant, level: form.querySelector(`[data-glevel="${CSS.escape(c.dataset.grant)}"]`).value }));
        }
        if (e) await apiClient.request(`${base}/${enc(e.id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
        else await apiClient.post(base, payload);
        toast(e ? 'Guardado.' : 'Creado.');
        close(); await redo();
      } catch (x) { err.textContent = x?.message || 'No se pudo guardar.'; btn.disabled = false; }
    });
    dlg.showModal();
    form.querySelector('[data-f="name"]')?.focus();
  }

  // ───────── Resumen de una entrada ─────────
  const summary = (e) => {
    const d = e.data || {};
    if (e.kind === 'dote') return [d.requirements ? `Requiere ${d.requirements}` : 'Sin requisitos', d.up?.length ? `+1 ${d.up.join(' o ')}` : '', d.level ? `nivel ${d.level}` : ''].filter(Boolean).join(' · ');
    if (e.kind === 'rasgo') return [ACT[d.activation], d.level ? `nivel ${d.level}` : '', d.usesBy ? `usos: ${BY[d.usesBy]?.toLowerCase()}` : d.uses ? `${d.uses} usos` : ''].filter(Boolean).join(' · ');
    if (e.kind === 'conjuro') return [d.spellLevel ? `Nivel ${d.spellLevel}` : 'Truco', d.school, d.castTime || TIME[d.time], d.conc ? `Concentración, ${d.duration}` : d.duration, d.upkeep ? `Se mantiene: ${d.upkeep}` : '', (d.classes || []).join(', ')].filter(Boolean).join(' · ');
    if (e.kind === 'objeto') return [ITEM_TYPES[d.type] || 'Objeto', RARITY[d.rarity], d.properties?.actions?.length ? 'con acciones' : ''].filter(Boolean).join(' · ');
    return [d.parent ? `de ${d.parent}` : '', `${(d.grants || []).length} elementos`].filter(Boolean).join(' · ');
  };

  const kidsOf = (all, e) => all.filter((x) => x.data?.owner === e.id);

  // ───────── Vista previa: la entrada completa, como la va a leer quien juegue ─────────
  const signed = (n) => (n > 0 ? `+${n}` : String(n));
  const facts = (rows) => `<dl class="pv-facts">${rows.filter((r) => r[1] != null && r[1] !== '' && r[1] !== false).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  const usesText = (d) => (d.uses || d.usesBy ? `${d.usesBy ? BY[d.usesBy] : d.uses} · ${REC[d.recovery] || ''}` : '');
  function sheet(e, all, depth = 0) {
    const d = e.data || {};
    const p = d.properties || {};
    let rows = [], extra = '';
    let sub = LABEL[e.kind];
    if (e.kind === 'conjuro') {
      sub = d.spellLevel ? `${d.school} de nivel ${d.spellLevel}${d.ritual ? ' (ritual)' : ''}` : `Truco de ${String(d.school || '').toLowerCase()}`;
      rows = [['Tarda en lanzarse', d.castTime || TIME[d.time]], ['Alcance', d.range], ['Componentes', d.components], ['Duración', d.conc ? `Concentración, ${d.duration}` : d.duration],
        ['Cómo se mantiene', d.upkeep], ['Clases', (d.classes || []).join(', ')], ['Tirada', d.roll], ['Usos', usesText(d)], ['Se obtiene en el nivel', d.from]];
    } else if (e.kind === 'rasgo' || e.kind === 'dote') {
      rows = [['Mejora', d.up?.length ? `+1 ${d.up.join(' o ')}` : ''], ['Activación', ACT[d.activation]], ['Nivel', d.level], ['Usos', usesText(d)], ['Costo', d.cost], ['Tirada', d.roll], ['Requisitos', d.requirements], ['Restricciones', d.restrictions]];
      if (d.effect) extra = `<div class="md">${MD(d.effect)}</div>`;
    } else if (e.kind === 'objeto') {
      sub = `${ITEM_TYPES[d.type] || 'Objeto'} · ${RARITY[d.rarity] || ''}`;
      rows = [['Daño', p.damage ? `${p.damage} ${p.damageType || ''}` : ''], ['Bono mágico', p.magic ? signed(p.magic) : ''], ['Bono a la CA', p.acBonus ? signed(p.acBonus) : ''], ['Cargas', p.charges || ''], ['Peso', d.weight || '']];
      extra = `${p.effects ? `<div class="md">${MD(p.effects)}</div>` : ''}${(p.actions || []).map((a) => `<p><strong>${esc(a.name)}</strong> (${esc(ACT[a.activation] || '')}${a.roll ? `, ${esc(a.roll)}` : ''}). ${esc(a.text || '')}</p>`).join('')}`;
    } else {
      const r = d.rules || {};
      if (d.parent) sub = `${LABEL[e.kind]} de ${d.parent}`;
      rows = [...RULE_FIELDS.map(([k, label]) => [label, r[k]]), ['Notas', r.notes]];
      const granted = (d.grants || []).map((g) => ({ g, x: all.find((x) => x.id === g.entry) })).filter((o) => o.x).sort((a, b) => (a.g.level || 0) - (b.g.level || 0));
      extra = granted.length && depth === 0 ? `<h4>Lo que otorga</h4>${granted.map(({ g, x }) => `<section class="pv-grant">${g.level ? `<p class="pv-level">Nivel ${g.level}</p>` : ''}${sheet(x, all, 1)}</section>`).join('')}` : '';
    }
    return `<div class="pv"><div class="pv-head">${ico(d.icon, e.kind, depth ? 26 : 44)}<div><h3>${esc(e.name)}</h3><p class="pv-sub">${esc(sub)}</p></div></div>
      ${facts(rows)}${d.description ? `<div class="md">${MD(d.description)}</div>` : ''}${extra}</div>`;
  }
  /** Ventana con cualquier contenido ya armado como HTML */
  function show(title, html) {
    const d = document.createElement('dialog');
    d.className = 'le-dlg le-dlg--form';
    d.innerHTML = `<div class="le-form"><div class="le-dlg__head"><h3>${esc(title)}</h3><button type="button" class="le-x" data-x aria-label="Cerrar">✕</button></div><div class="le-dlg__body">${html}</div></div>`;
    document.body.appendChild(d);
    const close = () => { d.close(); d.remove(); };
    d.querySelector('[data-x]').addEventListener('click', close);
    d.addEventListener('cancel', (ev) => { ev.preventDefault(); close(); });
    d.showModal();
  }
  const preview = (e, all) => show('Vista previa', sheet(e, all));
  const card = (e, all, withActions) => {
    const kids = GROUPS.includes(e.kind) ? kidsOf(all, e) : [];
    return `<article class="le-card">
      <div class="le-card__head">${ico(e.data?.icon, e.kind, 40)}<div class="le-card__title"><h4>${esc(e.name)}</h4><span class="le-tag">${LABEL[e.kind]}</span></div></div>
      <p class="le-card__sum">${esc(summary(e))}</p>
      ${kids.length ? `<ul class="le-chips">${kids.map((x) => `<li>${ico(x.data?.icon, x.kind, 16)}${esc(x.name)}</li>`).join('')}</ul>` : ''}
      ${e.data?.description ? `<div class="le-card__desc md">${MD(e.data.description)}</div>` : ''}
      <div class="le-card__actions"><button type="button" class="camp-btn" data-preview="${esc(e.id)}">Vista previa</button>${withActions ? withActions(e) : ''}</div>
    </article>`;
  };

  const bindPreview = (host, book) => host.querySelectorAll('[data-preview]').forEach((b) => b.addEventListener('click', () => preview(book.entries.find((e) => e.id === b.dataset.preview), book.entries)));

  /** Filtrar los conjuros por la clase que los aprende. Las tarjetas salen en el mismo orden que `list`. */
  function classFilter(host, list) {
    const names = [...new Set(list.flatMap((e) => e.data?.classes || []))].sort((a, b) => a.localeCompare(b, 'es'));
    const grid = host.querySelector('.le-grid-cards');
    if (!names.length || !grid) return;
    grid.insertAdjacentHTML('beforebegin', `<label class="le-f le-filter">Clase<select><option value="">Todas</option>${listOpts(names)}</select></label>`);
    host.querySelector('.le-filter select').addEventListener('change', (ev) => {
      grid.querySelectorAll(':scope > .le-card').forEach((c, i) => { c.hidden = !!ev.target.value && !list[i].data?.classes?.includes(ev.target.value); });
    });
  }

  /** Sección de edición dentro del editor del libro. `redo` vuelve a dibujar la página. */
  function editor(host, book, redo, only) {
    const top = book.entries.filter((e) => !e.data?.owner && (!only || e.kind === only));
    const kinds = KINDS.filter(([k]) => !only || k === only);
    host.innerHTML = `<div class="le-head"><div><h3 class="camp-h3">${only ? PLURAL[only] : 'Contenido de reglas'}</h3>
      <p class="camp-hint">${only ? ABOUT[only] : 'Razas, subrazas, clases, subclases, rasgos, dotes, conjuros y objetos.'}</p></div>
      <div class="le-new">${kinds.map(([k, v]) => `<button type="button" class="btn-primary" data-new="${k}">+ ${FEM.includes(k) ? 'Nueva' : 'Nuevo'} ${v.toLowerCase()}</button>`).join('')}</div></div>
      <div class="le-grid-cards">${top.map((e) => card(e, book.entries, () => `<button type="button" class="camp-btn" data-edit="${esc(e.id)}">Editar</button><button type="button" class="camp-btn camp-btn--ghost" data-del="${esc(e.id)}">Quitar</button>`)).join('') || '<p class="camp-empty">Todavía no creaste contenido.</p>'}</div>`;
    if (only === 'conjuro') classFilter(host, top);
    bindPreview(host, book);
    host.querySelectorAll('[data-new]').forEach((b) => b.addEventListener('click', () => open(book, null, b.dataset.new, redo)));
    host.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => open(book, book.entries.find((e) => e.id === b.dataset.edit), null, redo)));
    host.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const e = book.entries.find((x) => x.id === b.dataset.del);
      const n = GROUPS.includes(e.kind) ? kidsOf(book.entries, e).length : 0;
      if (!(await confirm({ title: `Quitar «${e.name}»`, body: `${n ? `También se borran sus ${n} rasgos y conjuros propios. ` : ''}Lo ya entregado a personajes no se toca.`, confirmLabel: 'Quitar', danger: true })).ok) return;
      try { await apiClient.delete(`/books/${enc(book.id)}/entries/${enc(e.id)}`); await redo(); } catch (x) { toast(x?.message || 'No se pudo quitar.', 'error'); }
    }));
  }

  /** Lista de contenido para leer; el DM de la campaña puede entregarlo a un personaje. */
  function reading(host, book, camp, only) {
    const top = (book.entries || []).filter((e) => !e.data?.owner && (!only || e.kind === only));
    if (!top.length) { host.innerHTML = ''; return; }
    host.innerHTML = `<section class="camp-section"><h3 class="camp-h3">${only ? PLURAL[only] : 'Contenido de reglas'}</h3>
      ${camp?.isDm ? '<p class="camp-hint">Lo que des aparece en la consola del personaje según su activación; una raza o clase reparte sus rasgos y conjuros según el nivel.</p>' : ''}
      <div class="le-grid-cards">${top.map((e) => card(e, book.entries, camp?.isDm ? () => `<button type="button" class="camp-btn" data-give="${esc(e.id)}">Dar a un personaje</button>` : null)).join('')}</div></section>`;
    if (only === 'conjuro') classFilter(host, top);
    bindPreview(host, book);
    if (!camp?.isDm) return;
    host.querySelectorAll('[data-give]').forEach((b) => b.addEventListener('click', async () => {
      try {
        const { characters } = await apiClient.get(`/campaigns/${enc(camp.ref)}/content`);
        if (!characters.length) { toast('No hay personajes aprobados en la campaña.', 'error'); return; }
        const e = book.entries.find((x) => x.id === b.dataset.give);
        const d = document.createElement('dialog');
        d.className = 'le-dlg le-dlg--small';
        d.innerHTML = `<form class="le-form"><div class="le-dlg__head"><h3>Dar «${esc(e.name)}»</h3><button type="button" class="le-x" data-x aria-label="Cerrar">✕</button></div>
          <div class="le-dlg__body">
            ${fld('Personaje', `<select name="linkId" required>${characters.map((c) => `<option value="${esc(c.linkId)}">${esc(c.name)} · ${esc(c.shortId)}</option>`).join('')}</select>`)}
            ${e.kind === 'objeto' ? fld('Cantidad', '<input name="qty" type="number" min="1" max="99" value="1">') : ''}
            <p class="le-err" data-err role="alert"></p></div>
          <div class="le-dlg__foot"><button type="button" class="camp-btn camp-btn--ghost" data-x>Cancelar</button><button type="submit" class="btn-primary">Dar</button></div></form>`;
        document.body.appendChild(d); d.showModal();
        const close = () => { d.close(); d.remove(); };
        d.querySelectorAll('[data-x]').forEach((x) => x.addEventListener('click', close));
        d.addEventListener('cancel', (ev) => { ev.preventDefault(); close(); });
        d.querySelector('form').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const f = ev.target, sub = ev.submitter; sub.disabled = true;
          try {
            const r = await apiClient.post(`/campaigns/${enc(camp.ref)}/books/${enc(book.id)}/entries/${enc(e.id)}/grant`, { linkId: f.elements.linkId.value, qty: Number(f.elements.qty?.value) || 1 });
            const got = [...r.traits, ...r.items];
            toast(got.length ? `Entregado: ${got.join(', ')}.` : 'No había nada nuevo para entregar.');
            close();
          } catch (x) { d.querySelector('[data-err]').textContent = x?.message || 'No se pudo entregar.'; sub.disabled = false; }
        });
      } catch (x) { toast(x?.message || 'No se pudo abrir.', 'error'); }
    }));
  }

  window.BookEntries = { editor, reading, pickIcon, preview, show, PLURAL, LABEL };
})();
