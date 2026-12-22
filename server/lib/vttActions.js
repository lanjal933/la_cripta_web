// Mesa virtual, Etapa 2: consola de acciones de un PJ.
// Toma la ficha calculada (rules.deriveSheet), el estado de juego de la campaña (table.normState)
// y el contenido del DM (rasgos y objetos de campaña) y arma las categorías de la consola:
// acciones, adicionales, reacciones, objetos, conjuros, rasgos y recursos.
// No decide si una acción es narrativamente válida: describe qué cuesta y qué se tira.
const SP = require('./sheet/spells');
const SD = require('./sheet/spell-details');
const T = require('./sheet/table');

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'x';
const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);
const arr = (v) => (Array.isArray(v) ? v : []);

const CATS = { action: 'Acción', bonus: 'Acción adicional', reaction: 'Reacción', passive: 'Pasivo', special: 'Especial', free: 'Sin acción' };
const ACTIVATIONS = { PASIVO: 'passive', ACCION: 'action', ADICIONAL: 'bonus', REACCION: 'reaction', ESPECIAL: 'special' };
const RECOVERY = { corto: 'Descanso corto o largo', largo: 'Descanso largo', dia: 'Al amanecer', ninguna: 'No se recupera' };
const SCHOOLS = ['Abjuración', 'Adivinación', 'Conjuración', 'Encantamiento', 'Evocación', 'Ilusión', 'Nigromancia', 'Transmutación'];
const ACTIVATIONS_BY_TIME = { action: 'action', bonus: 'bonus', reaction: 'reaction', special: 'special' };
const TIMES = { action: '1 acción', bonus: '1 acción adicional', reaction: '1 reacción' };

/** Recursos de clase del SRD 5.1. max(nivel, modificadores) y cómo se recuperan. */
const CLASS_RESOURCES = [
  { id: 'furia', name: 'Furia', cls: 'barbaro', from: 1, max: (l) => (l >= 20 ? 99 : l >= 17 ? 6 : l >= 12 ? 5 : l >= 6 ? 4 : l >= 3 ? 3 : 2), rec: () => 'largo' },
  { id: 'inspiracion', name: 'Inspiración bárdica', cls: 'bardo', from: 1, max: (l, m) => Math.max(1, m.CAR), rec: (l) => (l >= 5 ? 'corto' : 'largo') },
  { id: 'canalizar', name: 'Canalizar divinidad', cls: 'clerigo', from: 2, max: (l) => (l >= 18 ? 3 : l >= 6 ? 2 : 1), rec: () => 'corto' },
  { id: 'forma-salvaje', name: 'Forma salvaje', cls: 'druida', from: 2, max: () => 2, rec: () => 'corto' },
  { id: 'tomar-aliento', name: 'Tomar aliento', cls: 'guerrero', from: 1, max: () => 1, rec: () => 'corto' },
  { id: 'oleada', name: 'Oleada de acción', cls: 'guerrero', from: 2, max: (l) => (l >= 17 ? 2 : 1), rec: () => 'corto' },
  { id: 'indomable', name: 'Indomable', cls: 'guerrero', from: 9, max: (l) => (l >= 17 ? 3 : l >= 13 ? 2 : 1), rec: () => 'largo' },
  { id: 'hechiceria', name: 'Puntos de hechicería', cls: 'hechicero', from: 2, max: (l) => l, rec: () => 'largo' },
  { id: 'ki', name: 'Puntos de ki', cls: 'monje', from: 2, max: (l) => l, rec: () => 'corto' },
  { id: 'imposicion', name: 'Imposición de manos', cls: 'paladin', from: 1, max: (l) => 5 * l, rec: () => 'largo', pool: true },
  { id: 'sentido-divino', name: 'Sentido divino', cls: 'paladin', from: 1, max: (l, m) => 1 + Math.max(0, m.CAR), rec: () => 'largo' },
  { id: 'canalizar-pal', name: 'Canalizar divinidad', cls: 'paladin', from: 3, max: () => 1, rec: () => 'corto' },
  { id: 'recuperacion-arcana', name: 'Recuperación arcana', cls: 'mago', from: 1, max: () => 1, rec: () => 'largo' }
];

/** Qué recurso gasta una acción de rasgo (por su etiqueta). */
const FEATURE_RESOURCE = [
  [/^furia/, 'furia'], [/inspiracion bardica/, 'inspiracion'], [/tomar aliento/, 'tomar-aliento'],
  [/imposicion de manos/, 'imposicion'], [/sentido divino/, 'sentido-divino'], [/aliento/, 'aliento']
];

/** Separa una fórmula de daño "1d8+3" en tirada; "1" (daño fijo) no se tira. */
function rollable(formula) {
  return !T.parseFormula(formula).errors.length;
}

function rollsOf(list) {
  return list.filter((r) => r && r.formula).map((r) => ({ ...r, fixed: !rollable(r.formula) }));
}

function spellInfo(s) {
  const det = SD.DETAILS[s.id] || {};
  return {
    id: s.id, name: s.name, level: s.level, school: s.school, time: s.time, timeLabel: TIMES[s.time] || s.time,
    range: s.range, components: s.components, material: det.material || null, duration: s.duration,
    conc: !!s.conc, ritual: !!s.ritual, text: s.text, desc: det.desc || s.text, higher: det.higher || null
  };
}

/**
 * Consola completa.
 * @param d   ficha calculada (deriveSheet)
 * @param st  estado normalizado (table.normState)
 * @param ctx { traits: Trait[] de la campaña para este PJ, level, mods }
 */
function buildConsole(d, st, ctx = {}) {
  if (!d || d.legacy) return { legacy: true, entries: [], items: [], spells: null, traits: [], resources: [] };
  const level = d.level || 1;
  const mods = Object.fromEntries(arr(d.abilities).map((a) => [a.key, a.mod]));
  const used = st.res || {};
  const entries = [];
  const add = (e) => { entries.push({ requirements: null, cost: null, rolls: [], source: 'Reglas básicas', ...e, rolls: rollsOf(e.rolls || []) }); return e.id; };

  // ── Pruebas, salvaciones e iniciativa (tiradas libres: no gastan turno) ──
  const checks = [
    ...(d.initiative != null ? [{ group: 'Iniciativa', label: 'Iniciativa', mod: d.initiative }] : []),
    ...arr(d.abilities).map((a) => ({ group: 'Características', label: a.name, mod: a.mod, ability: a.key })),
    ...arr(d.saves).map((s) => ({ group: 'Salvaciones', label: `Salvación de ${s.name}`, mod: s.bonus, ability: s.ability, proficient: !!s.proficient })),
    ...arr(d.skills).map((s) => ({ group: 'Habilidades', label: s.name, mod: s.bonus, proficient: !!s.proficient }))
  ].filter((x) => x.label && Number.isFinite(Number(x.mod)));

  // ── Recursos ──
  const resources = [];
  const addRes = (r) => {
    const max = Math.max(0, Math.trunc(r.max));
    const u = Math.min(max, Math.max(0, Math.trunc(used[r.id] || 0)));
    resources.push({ id: r.id, name: r.name, max, used: u, current: max - u, recovery: r.recovery, recoveryLabel: RECOVERY[r.recovery] || r.recovery, source: r.source, pool: !!r.pool });
  };
  const clsKey = norm(d.className);
  for (const r of CLASS_RESOURCES) {
    if (r.cls === clsKey && level >= r.from) addRes({ id: r.id, name: r.name, max: r.max(level, mods), recovery: r.rec(level), source: `Clase: ${d.className}`, pool: r.pool });
  }
  for (const a of arr(d.featureActions)) {
    if (/aliento de dragon/.test(norm(a.label))) addRes({ id: 'aliento', name: 'Aliento de dragón', max: 1, recovery: 'corto', source: `Especie: ${d.race}` });
    else if (/ataque de aliento/.test(norm(a.label))) addRes({ id: 'aliento', name: 'Ataque de aliento', max: d.proficiencyBonus || 2, recovery: 'largo', source: `Especie: ${d.race}` });
  }
  const resourceFor = (label) => {
    const n = norm(label);
    const hit = FEATURE_RESOURCE.find(([re]) => re.test(n));
    return hit && resources.some((r) => r.id === hit[1]) ? hit[1] : null;
  };

  // ── Acciones estándar ──
  const skill = (key) => arr(d.skills).find((s) => s.key === key);
  for (const a of arr(d.standardActions)) {
    const n = norm(a.label);
    const rolls = [];
    if (n === 'esconderse' && skill('sigilo')) rolls.push({ label: 'Sigilo', formula: `1d20${signed(skill('sigilo').bonus)}`, kind: 'check' });
    if (n === 'buscar' && skill('percepcion')) rolls.push({ label: 'Percepción', formula: `1d20${signed(skill('percepcion').bonus)}`, kind: 'check' });
    add({ id: `std:${slug(a.label)}`, cat: 'action', name: a.label, text: a.text, rolls,
      opens: n === 'atacar' ? 'items' : n === 'lanzar un conjuro' ? 'spells' : null });
  }

  // ── Ataques (armas equipadas, golpe sin armas, armas naturales) ──
  const attackIds = new Map();
  arr(d.attacks).forEach((a, i) => {
    const rolls = [
      { label: 'Ataque', formula: `1d20${signed(a.toHit)}`, kind: 'attack' },
      { label: `Daño (${a.damageType})`, formula: a.damage, kind: 'damage' }
    ];
    if (a.versatile) rolls.push({ label: 'Daño a dos manos', formula: a.versatile, kind: 'damage', optional: true });
    const id = add({
      id: `atk:${i}:${slug(a.name)}`, cat: 'action', name: `Atacar: ${a.name}`, weapon: a.name,
      text: `${a.kind}. ${signed(a.toHit)} para impactar (${a.ability}${a.proficient ? ', con competencia' : ', sin competencia'}). Daño ${a.damage} ${a.damageType}.${a.props?.length ? ` Propiedades: ${a.props.join(', ')}.` : ''}`,
      requirements: a.item ? 'Tener el arma en la mano.' : null, rolls, target: true, source: a.item ? 'Arma' : 'Reglas básicas', itemKey: a.item || null
    });
    if (a.item) attackIds.set(a.item, [...(attackIds.get(a.item) || []), id]);
  });

  // ── Reacciones ──
  for (const r of arr(d.reactions).filter((x) => !x.spell)) add({ id: `rea:${slug(r.label)}`, cat: 'reaction', name: r.label, text: r.text,
    rolls: /oportunidad/.test(norm(r.label)) && d.attacks?.[0] ? [{ label: 'Ataque', formula: `1d20${signed(d.attacks[0].toHit)}`, kind: 'attack' }, { label: 'Daño', formula: d.attacks[0].damage, kind: 'damage' }] : [],
    target: true });

  // ── Rasgos con activación (clase, especie) ──
  for (const a of arr(d.featureActions)) {
    const res = resourceFor(a.label);
    const cat = a.kind === 'bonus' ? 'bonus' : a.kind === 'reaction' ? 'reaction' : 'action';
    add({
      id: `feat:${slug(a.label)}`, cat, name: a.label.replace(/\s*\([^)]*descanso[^)]*\)/i, ''), text: a.text,
      cost: res ? { resource: res, amount: 1, pool: res === 'imposicion' } : null,
      rolls: a.roll ? [{ label: /aliento/i.test(a.label) ? 'Daño' : 'Tirada', formula: a.roll, kind: /aliento/i.test(a.label) ? 'damage' : 'heal' }] : [],
      source: /aliento/i.test(a.label) ? `Especie: ${d.race}` : `Clase: ${d.className}`
    });
  }
  if (resources.some((r) => r.id === 'oleada')) add({ id: 'feat:oleada', cat: 'free', name: 'Oleada de acción', text: 'En tu turno, una acción extra además de tu acción y tu posible acción adicional.', cost: { resource: 'oleada', amount: 1 }, source: `Clase: ${d.className}` });
  if (resources.some((r) => r.id === 'canalizar')) add({ id: 'feat:canalizar', cat: 'action', name: 'Canalizar divinidad', text: 'Usás uno de tus efectos de Canalizar divinidad (Expulsar muertos vivientes u otro de tu dominio).', cost: { resource: 'canalizar', amount: 1 }, source: `Clase: ${d.className}` });
  if (resources.some((r) => r.id === 'canalizar-pal')) add({ id: 'feat:canalizar-pal', cat: 'action', name: 'Canalizar divinidad', text: 'Usás una de las opciones de Canalizar divinidad de tu juramento.', cost: { resource: 'canalizar-pal', amount: 1 }, source: `Clase: ${d.className}` });
  if (resources.some((r) => r.id === 'forma-salvaje')) add({ id: 'feat:forma-salvaje', cat: 'action', name: 'Forma salvaje', text: 'Adoptás la forma de una bestia que hayas visto, según los límites de tu nivel de druida.', cost: { resource: 'forma-salvaje', amount: 1 }, source: `Clase: ${d.className}` });
  if (resources.some((r) => r.id === 'indomable')) add({ id: 'feat:indomable', cat: 'free', name: 'Indomable', text: 'Repetís una tirada de salvación fallida; tenés que usar la nueva tirada.', cost: { resource: 'indomable', amount: 1 }, source: `Clase: ${d.className}` });

  // ── Conjuros ──
  let spells = null;
  if (d.spellcasting) {
    const sc = d.spellcasting;
    const pact = !!sc.pact;
    const slots = arr(sc.slots).map((s) => {
      const u = Math.min(s.total, Math.max(0, Math.trunc((st.slots || {})[s.level] || 0)));
      return { level: s.level, total: s.total, used: u, available: s.total - u };
    });
    const actionsById = Object.fromEntries(arr(d.spellActions).map((a) => [a.id, a]));
    const list = [];
    for (const group of arr(sc.byLevel)) {
      for (const s of group.spells) {
        const info = spellInfo(SP.BY_ID[s.id] || s);
        const prepared = s.level === 0 || s.prepared !== false;
        const sa = actionsById[s.id];
        const rolls = [];
        if (sa?.toHit != null) rolls.push({ label: 'Ataque de conjuro', formula: `1d20${signed(sa.toHit)}`, kind: 'attack' });
        if (sa?.damage) rolls.push({ label: `Daño${sa.damageType ? ` (${sa.damageType})` : ''}${/dardos|rayos/.test(sa.note || '') ? ` · por ${/rayos/.test(sa.note) ? 'rayo' : 'dardo'} (${sa.note})` : ''}`, formula: sa.damage, kind: 'damage' });
        if (sa?.heal) rolls.push({ label: sa.note === 'PG temporales' ? 'PG temporales' : 'Curación', formula: sa.heal, kind: 'heal' });
        const cat = s.time === 'bonus' ? 'bonus' : s.time === 'reaction' ? 'reaction' : s.time === 'action' ? 'action' : 'special';
        const id = add({
          id: `spell:${s.id}`, cat, spell: true, name: s.name, text: info.text, spellLevel: s.level,
          requirements: [info.components ? `Componentes: ${info.components}${info.material ? ` (${info.material})` : ''}` : '', info.conc ? 'Concentración' : ''].filter(Boolean).join('. ') || null,
          cost: s.level > 0 ? { slot: s.level } : null, rolls, target: true, source: s.level === 0 ? 'Truco' : `Conjuro de nivel ${s.level}`,
          save: sa?.save ? { ability: sa.save.ability, dc: sa.save.dc, note: sa.note } : null,
          hidden: cat === 'action' || cat === 'special' // los de 1 acción viven en la pestaña Conjuros
        });
        list.push({ ...info, prepared, always: !!s.always, castable: prepared, entryId: id,
          attack: sa?.toHit != null, save: sa?.save || null, note: sa?.note || null });
      }
    }
    spells = { ability: sc.abilityName, dc: sc.dc, attack: sc.attack, pact, slots, list, schools: SCHOOLS.filter((x) => list.some((s) => s.school === x)) };
  }

  // ── Objetos ──
  const handKeys = new Set([st.hands?.main, st.hands?.off].filter(Boolean));
  const items = arr(d.items).map((it) => {
    const dm = it.dm || null;
    const actions = [];
    for (const [i, a] of arr(dm?.actions).entries()) {
      const cat = ACTIVATIONS[a.activation] || 'action';
      if (cat === 'passive') continue;
      const charges = dm?.charges ? `item:${it.key}` : null;
      actions.push(add({
        id: `itemact:${it.key}:${i}`, cat, name: `${it.name}: ${a.name || 'Usar'}`, text: a.text || dm?.effects || it.desc || '',
        cost: charges && a.charges ? { resource: charges, amount: Math.max(1, Math.trunc(a.charges)) } : null,
        rolls: a.roll ? [{ label: a.name || 'Tirada', formula: a.roll, kind: 'other' }] : [], source: 'Objeto', itemKey: it.key
      }));
    }
    if (dm?.charges) addRes({ id: `item:${it.key}`, name: `Cargas: ${it.name}`, max: dm.charges, recovery: dm.recovery || 'dia', source: `Objeto: ${it.name}` });
    if (it.kind === 'equipo' && /consumible|pocion|poción/i.test(`${it.type || ''} ${it.name}`) && !actions.length) {
      actions.push(add({ id: `itemuse:${it.key}`, cat: 'action', name: `Usar: ${it.name}`, text: it.desc || 'Usás el objeto.', source: 'Objeto', itemKey: it.key,
        rolls: /curaci/i.test(it.name) ? [{ label: 'Curación', formula: /superior/i.test(it.name) ? '4d4+4' : /suprema/i.test(it.name) ? '10d4+20' : /mayor/i.test(it.name) ? '8d4+8' : '2d4+2', kind: 'heal' }] : [] }));
    }
    return {
      key: it.key, name: it.name, kind: it.kind, type: it.type || it.kind, slug: it.slug || null, icon: dm?.image || it.icon || null,
      desc: it.desc || '', rarity: it.rarity || dm?.rarity || null, weight: it.lb ?? null, qty: it.qty || 1,
      damage: it.weapon ? `${it.weapon.dice} ${it.weapon.type}` : null, props: it.weapon?.props || [],
      magic: it.magic || 0, acBonus: it.acBonus || 0, equipped: !!it.equipped, inHand: handKeys.has(it.key),
      requirements: dm?.requirements || null, restrictions: dm?.restrictions || null, effects: dm?.effects || null,
      bonuses: dm?.bonuses || null,
      origin: dm ? 'Creado por el DM de la campaña' : it.origin === 'inv' ? 'Inventario' : it.origin === 'item' ? 'Objeto propio' : 'Equipo inicial',
      author: dm?.author || null,
      actions: [...(attackIds.get(it.key) || []), ...actions]
    };
  });

  // ── Rasgos ──
  const traits = [];
  const group = (name) => (/\(([^)]+)\)$/.test(name) && !/descanso|d\d/.test(name) ? 'Subclase' : 'Clase');
  const activationOf = (name) => {
    const fa = arr(d.featureActions).find((a) => norm(a.label).startsWith(norm(name).slice(0, 10)));
    return fa ? (fa.kind === 'bonus' ? 'bonus' : fa.kind === 'reaction' ? 'reaction' : 'action') : 'passive';
  };
  for (const t of arr(d.traits?.race)) traits.push({ id: `race:${slug(t.name)}`, name: t.name, text: t.text, group: 'Especie', activation: /aliento/i.test(t.name) ? 'action' : 'passive' });
  for (const t of arr(d.traits?.class)) if (!t.wide) traits.push({ id: `class:${slug(t.name)}`, name: t.name, text: t.text, group: group(t.name), activation: activationOf(t.name) });
  for (const t of arr(d.traits?.background)) traits.push({ id: `bg:${slug(t.name)}`, name: t.name, text: t.text, group: 'Trasfondo', activation: 'passive' });
  // Usos que dependen del personaje (bono de competencia, nivel o modificador), con mínimo 1
  const usesOf = (by, fixed) => (by === 'prof' ? d.proficiencyBonus || 2 : by === 'level' ? level : /^mod:/.test(by || '') ? Math.max(1, mods[by.slice(4)] || 0) : fixed);
  const ICON_RE = /^[a-z0-9-]{1,40}\/[a-z0-9-]{1,60}$/;
  const iconOf = (t) => (ICON_RE.test(t.data?.icon || '') ? t.data.icon : null);
  for (const t of arr(ctx.traits)) {
    const cat = ACTIVATIONS[t.activation] || 'passive';
    const max = usesOf(t.data?.usesBy, t.uses);
    const resId = max ? `trait:${t.id}` : null;
    if (resId) addRes({ id: resId, name: t.name, max, recovery: t.recovery || 'largo', source: 'Rasgo del DM' });
    // Conjuros añadidos por el rasgo: se lanzan sin espacio y pueden tener usos propios
    for (const [i, s] of arr(t.data?.spells).entries()) {
      if (!spells) spells = { ability: null, dc: null, attack: null, pact: false, slots: [], list: [], schools: [] };
      const sId = `tspell:${t.id}:${i}`;
      const sMax = usesOf(s.usesBy, s.uses);
      if (sMax) addRes({ id: sId, name: s.name, max: sMax, recovery: s.recovery || 'largo', source: `Conjuro añadido: ${t.name}` });
      const sCat = ACTIVATIONS_BY_TIME[s.time] || 'action';
      const entry = add({ id: sId, cat: sCat, spell: true, name: s.name, text: s.text || '', spellLevel: s.level, cost: sMax ? { resource: sId, amount: 1 } : null,
        rolls: s.roll ? [{ label: 'Tirada', formula: s.roll, kind: 'other' }] : [], target: true, source: `Conjuro añadido: ${t.name}`, hidden: sCat === 'action' || sCat === 'special' });
      spells.list.push({ id: sId, name: s.name, level: s.level, school: s.school, time: s.time, timeLabel: TIMES[s.time] || s.time, range: s.range, components: s.components, material: null,
        duration: s.duration, conc: !!s.conc, ritual: !!s.ritual, text: s.text || '', desc: s.text || '', higher: null, prepared: true, always: true, castable: true, entryId: entry,
        attack: false, save: null, note: null, granted: true, icon: iconOf(t), uses: sMax ? resources.find((r) => r.id === sId) : null });
      if (s.school && !spells.schools.includes(s.school)) spells.schools.push(s.school);
    }
    let entryId = null;
    if (cat !== 'passive') {
      entryId = add({ id: `trait:${t.id}`, cat, name: t.name, text: [t.description, t.effect].filter(Boolean).join(' '), requirements: t.requirements || null,
        cost: resId ? { resource: resId, amount: 1 } : null, rolls: t.roll ? [{ label: 'Tirada', formula: t.roll, kind: 'other' }] : [],
        source: 'Rasgo del DM' });
    }
    traits.push({ id: `dm:${t.id}`, dbId: t.id, name: t.name, text: t.description || '', effect: t.effect || null, group: t.kind || 'Rasgo del DM', dm: true,
      activation: cat, requirements: t.requirements || null, restrictions: t.restrictions || null, cost: t.cost || null, icon: iconOf(t),
      uses: resId ? resources.find((r) => r.id === resId) : null, recovery: t.recovery ? RECOVERY[t.recovery] : null, entryId,
      author: t.author?.username || null, updatedAt: t.updatedAt || null });
  }
  for (const t of traits) { t.activationLabel = CATS[t.activation] || t.activation; }

  for (const e of entries) e.catLabel = CATS[e.cat];
  return {
    legacy: false, entries, items, spells, traits, resources, checks,
    reactionUsedAt: st.reactionAt || null,
    counts: {
      action: entries.filter((e) => e.cat === 'action' && !e.hidden).length,
      bonus: entries.filter((e) => e.cat === 'bonus').length,
      reaction: entries.filter((e) => e.cat === 'reaction').length
    }
  };
}

/**
 * Valida un uso y devuelve el estado nuevo: { state, spent: [{label}], error }.
 * opts: { slotLevel, ritual, amount }
 */
function spend(con, st, entry, opts = {}) {
  const next = JSON.parse(JSON.stringify(st));
  next.slots = { ...(st.slots || {}) };
  next.res = { ...(st.res || {}) };
  const spent = [];
  if (entry.cost?.slot) {
    if (opts.ritual) {
      const info = con.spells?.list.find((s) => s.entryId === entry.id);
      if (!info?.ritual) return { error: 'Ese conjuro no se puede lanzar como ritual.' };
      spent.push({ label: 'Lanzado como ritual (sin espacio, +10 minutos)' });
    } else {
      const lvl = Math.trunc(Number(opts.slotLevel) || entry.cost.slot);
      if (lvl < entry.cost.slot) return { error: `${entry.name} necesita un espacio de nivel ${entry.cost.slot} o superior.` };
      const slot = con.spells?.slots.find((s) => s.level === lvl);
      if (!slot) return { error: `No tenés espacios de nivel ${lvl}.` };
      if (slot.available < 1) return { error: `No te quedan espacios de nivel ${lvl}.` };
      next.slots[lvl] = slot.used + 1;
      spent.push({ label: `Espacio de nivel ${lvl}`, slot: lvl });
    }
  }
  if (entry.cost?.resource) {
    const r = con.resources.find((x) => x.id === entry.cost.resource);
    if (!r) return { error: 'Ese recurso no está disponible.' };
    const amount = entry.cost.pool ? Math.trunc(Number(opts.amount) || 0) : entry.cost.amount;
    if (amount < 1) return { error: `Indicá cuántos puntos de ${r.name} usás.` };
    if (r.current < amount) return { error: `No te alcanza: ${r.name} ${r.current}/${r.max}.` };
    next.res[r.id] = r.used + amount;
    spent.push({ label: `${r.name}: −${amount} (quedan ${r.current - amount}/${r.max})`, resource: r.id, amount });
  }
  if (entry.cat === 'reaction') next.reactionAt = new Date().toISOString();
  return { state: next, spent };
}

/** Descanso: corto recupera recursos "corto" y espacios de pacto; largo recupera todo. */
function rest(con, st, type) {
  const next = JSON.parse(JSON.stringify(st));
  next.res = { ...(st.res || {}) };
  next.slots = { ...(st.slots || {}) };
  const restored = [];
  for (const r of con.resources) {
    if (r.used && (type === 'largo' || r.recovery === 'corto')) { delete next.res[r.id]; restored.push(r.name); }
  }
  if (type === 'largo' || con.spells?.pact) {
    if (Object.values(next.slots).some((n) => n > 0)) restored.push(con.spells?.pact ? 'Espacios de pacto' : 'Espacios de conjuro');
    next.slots = {};
  }
  next.reactionAt = null;
  return { state: next, restored };
}

module.exports = { CATS, ACTIVATIONS, RECOVERY, CLASS_RESOURCES, buildConsole, spend, rest, slug };
