// Mesa virtual · Etapa 5: formato de la ficha de criatura (11.2) y su validación.
// Lo usan el bestiario SRD (srd-bestiary.js), las criaturas del DM (tabla Creature) y el combate.
'use strict';

const ABILITIES = { fue: 'Fuerza', des: 'Destreza', con: 'Constitución', int: 'Inteligencia', sab: 'Sabiduría', car: 'Carisma' };
const SIZES = ['Diminuto', 'Pequeño', 'Mediano', 'Grande', 'Enorme', 'Gargantuesco'];
const TYPES = ['aberración', 'bestia', 'celestial', 'constructo', 'dragón', 'elemental', 'feérico', 'infernal', 'gigante', 'humanoide', 'monstruosidad', 'cieno', 'planta', 'muerto viviente'];
const ENVIRONMENTS = {
  artico: 'Ártico', bosque: 'Bosque', colinas: 'Colinas', costa: 'Costa', desierto: 'Desierto', montana: 'Montaña',
  pantano: 'Pantano', pradera: 'Pradera', subterraneo: 'Subterráneo', urbano: 'Urbano', mazmorra: 'Mazmorra', submarino: 'Submarino', planar: 'Otros planos'
};
const SPEEDS = { walk: '', burrow: 'excavar', climb: 'trepar', fly: 'volar', swim: 'nadar' };
const SKILLS = {
  acrobacias: ['Acrobacias', 'des'], arcanos: ['Arcanos', 'int'], atletismo: ['Atletismo', 'fue'], engano: ['Engaño', 'car'],
  historia: ['Historia', 'int'], interpretacion: ['Interpretación', 'car'], intimidacion: ['Intimidación', 'car'], investigacion: ['Investigación', 'int'],
  juego: ['Juego de manos', 'des'], medicina: ['Medicina', 'sab'], naturaleza: ['Naturaleza', 'int'], percepcion: ['Percepción', 'sab'],
  perspicacia: ['Perspicacia', 'sab'], persuasion: ['Persuasión', 'car'], religion: ['Religión', 'int'], sigilo: ['Sigilo', 'des'],
  supervivencia: ['Supervivencia', 'sab'], trato: ['Trato con animales', 'sab']
};
// XP por desafío (SRD 5.1)
const XP_BY_CR = {
  '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800, '6': 2300, '7': 2900, '8': 3900, '9': 5000,
  '10': 5900, '11': 7200, '12': 8400, '13': 10000, '14': 11500, '15': 13000, '16': 15000, '17': 18000, '18': 20000, '19': 22000, '20': 25000,
  '21': 33000, '22': 41000, '23': 50000, '24': 62000, '25': 75000, '26': 90000, '27': 105000, '28': 120000, '29': 135000, '30': 155000
};

const mod = (score) => Math.floor(((Number(score) || 10) - 10) / 2);
const crValue = (cr) => { const s = String(cr); if (s.includes('/')) { const [a, b] = s.split('/').map(Number); return a / b; } return Number(s) || 0; };
const pbOf = (cr) => Math.max(2, Math.ceil(Math.max(1, crValue(cr)) / 4) + 1);
const signed = (n) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
/** Promedio de una fórmula «2d6+3». */
function average(formula) {
  const m = /^\s*(\d+)d(\d+)\s*(?:([+-])\s*(\d+))?\s*$/.exec(String(formula || ''));
  if (!m) return null;
  const base = Math.floor(Number(m[1]) * (Number(m[2]) + 1) / 2);
  return base + (m[3] === '-' ? -1 : 1) * Number(m[4] || 0);
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const int = (v, min, max, def) => { const x = Math.trunc(Number(v)); return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : def; };
const list = (v, max = 20, len = 60) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []).map((x) => str(String(x), len)).filter(Boolean).slice(0, max);
const DICE_RE = /^\d{1,2}d(4|6|8|10|12|20|100)(\s*[+-]\s*\d{1,3})?$/;

/** Bloque de acción/rasgo: { name, text, attack?, damage?, save?, recharge?, uses?, cost? } */
function cleanBlock(b, { legendary = false } = {}) {
  if (!b || typeof b !== 'object') return null;
  const name = str(b.name, 80);
  const text = str(b.text, 2000);
  if (!name) return null;
  const out = { name, text };
  if (b.attack && typeof b.attack === 'object') {
    out.attack = {
      kind: b.attack.kind === 'ranged' ? 'ranged' : b.attack.kind === 'spell' ? 'spell' : 'melee',
      bonus: int(b.attack.bonus, -5, 30, 0),
      reach: str(b.attack.reach, 40) || null,
      target: str(b.attack.target, 60) || 'un objetivo'
    };
  }
  if (Array.isArray(b.damage)) {
    out.damage = b.damage.map((d) => ({ dice: str(d?.dice, 20).replace(/\s+/g, ''), type: str(d?.type, 30) })).filter((d) => DICE_RE.test(d.dice)).slice(0, 4);
    if (!out.damage.length) delete out.damage;
  }
  if (b.save && typeof b.save === 'object' && ABILITIES[b.save.ability]) out.save = { ability: b.save.ability, dc: int(b.save.dc, 1, 40, 10), half: !!b.save.half };
  if (b.recharge) out.recharge = str(String(b.recharge), 20);
  if (b.uses) out.uses = str(String(b.uses), 30);
  if (legendary) out.cost = int(b.cost, 1, 3, 1);
  return out;
}
const blocks = (v, opt) => (Array.isArray(v) ? v.map((b) => cleanBlock(b, opt)).filter(Boolean).slice(0, 30) : []);

/**
 * Normaliza una ficha de criatura. Devuelve { data, errors }.
 * Todo lo numérico se acota; lo que falta toma un valor razonable para que la ficha siempre se pueda mostrar.
 */
function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const errors = [];
  const name = str(r.name, 80);
  if (name.length < 2) errors.push('La criatura necesita un nombre.');
  const abilities = Object.fromEntries(Object.keys(ABILITIES).map((k) => [k, int(r.abilities?.[k], 1, 30, 10)]));
  const cr = XP_BY_CR[String(r.cr)] !== undefined ? String(r.cr) : '0';
  const speed = {};
  for (const k of Object.keys(SPEEDS)) { const v = int(r.speed?.[k], 0, 300, 0); if (v || k === 'walk') speed[k] = v; }
  if (r.speed?.hover) speed.hover = true;
  const saves = {};
  for (const k of Object.keys(ABILITIES)) if (r.saves?.[k] != null && r.saves[k] !== '') saves[k] = int(r.saves[k], -5, 30, 0);
  const skills = {};
  for (const k of Object.keys(SKILLS)) if (r.skills?.[k] != null && r.skills[k] !== '') skills[k] = int(r.skills[k], -5, 30, 0);
  const hpDice = str(r.hpDice, 20).replace(/\s+/g, '');
  if (hpDice && !DICE_RE.test(hpDice)) errors.push('Los dados de golpe tienen que ser una fórmula como 4d8+4.');
  const hp = int(r.hp, 1, 9999, average(hpDice) || 1);
  const data = {
    name,
    size: SIZES.includes(r.size) ? r.size : 'Mediano',
    type: TYPES.includes(r.type) ? r.type : 'monstruosidad',
    subtype: str(r.subtype, 40) || null,
    alignment: str(r.alignment, 40) || 'sin alineamiento',
    ac: int(r.ac, 0, 40, 10), acNote: str(r.acNote, 80) || null,
    hp, hpDice: hpDice || null,
    speed, abilities, saves, skills,
    vulnerable: list(r.vulnerable), resist: list(r.resist), immune: list(r.immune), conditionImmune: list(r.conditionImmune),
    senses: str(r.senses, 160) || null,
    passive: int(r.passive, 0, 40, 10 + (skills.percepcion ?? mod(abilities.sab))),
    languages: str(r.languages, 200) || '—',
    cr, xp: XP_BY_CR[cr], pb: pbOf(cr),
    traits: blocks(r.traits), actions: blocks(r.actions), bonusActions: blocks(r.bonusActions), reactions: blocks(r.reactions),
    legendary: r.legendary && Array.isArray(r.legendary.actions) && r.legendary.actions.length
      ? { count: int(r.legendary.count, 1, 5, 3), intro: str(r.legendary.intro, 600), actions: blocks(r.legendary.actions, { legendary: true }) }
      : null,
    description: str(r.description, 3000) || null,
    behavior: str(r.behavior, 1500) || null,
    habitat: list(r.habitat, 8, 20).filter((h) => ENVIRONMENTS[h]),
    loot: str(r.loot, 600) || null,
    image: /^https:\/\/[^\s"'<>]+$/i.test(String(r.image || '')) ? String(r.image).slice(0, 500) : null
  };
  return { data, errors };
}

/** Línea de velocidad legible: «30 pies, trepar 30 pies, volar 60 pies (levitar)». */
function speedText(speed) {
  return Object.keys(SPEEDS).filter((k) => speed[k]).map((k) => `${SPEEDS[k] ? `${SPEEDS[k]} ` : ''}${speed[k]} pies`).join(', ') + (speed.hover ? ' (levitar)' : '') || '0 pies';
}

/** Resumen para listas y filtros. */
function summary(ref, data, extra = {}) {
  return {
    ref, name: data.name, size: data.size, type: data.type, cr: data.cr, crValue: crValue(data.cr), xp: data.xp,
    ac: data.ac, hp: data.hp, habitat: data.habitat, initMod: mod(data.abilities.des), image: data.image, ...extra
  };
}

module.exports = { ABILITIES, SIZES, TYPES, ENVIRONMENTS, SPEEDS, SKILLS, XP_BY_CR, mod, crValue, pbOf, signed, average, normalize, speedText, summary, DICE_RE };
