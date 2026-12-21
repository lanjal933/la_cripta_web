// Gremios (Temporada 1): reglas puras, sin base de datos. Las cifras salen de data/season1/guilds.json.
const crypto = require('node:crypto');
const cfg = require('../data/season1/guilds.json');

const RANKS = Object.keys(cfg.ranks);
const HEX = /^#[0-9a-fA-F]{6}$/;

// ───────── Nombre y bandera ─────────

function validateName(name) {
  const n = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  const [min, max] = cfg.nameLength;
  if (n.length < min || n.length > max) return { error: `El nombre del gremio va de ${min} a ${max} letras` };
  if (!/^[\p{L}\p{N}][\p{L}\p{N} '’.\-]*$/u.test(n)) return { error: 'El nombre tiene caracteres que no se pueden usar' };
  return { name: n };
}

/** Valida y normaliza una bandera: diseño + emblema + 2 a 4 colores. */
function validateBanner(b) {
  const bn = cfg.banner;
  if (!b || typeof b !== 'object') return { error: 'Falta la bandera' };
  if (!bn.patterns.includes(b.pattern)) return { error: `El diseño de la bandera es uno de: ${bn.patterns.join(', ')}` };
  if (!bn.emblems.includes(b.emblem)) return { error: `El emblema es uno de: ${bn.emblems.join(', ')}` };
  const colors = Array.isArray(b.colors) ? b.colors : [];
  if (colors.length < bn.minColors || colors.length > bn.maxColors) return { error: `La bandera lleva de ${bn.minColors} a ${bn.maxColors} colores` };
  if (colors.some((c) => typeof c !== 'string' || !HEX.test(c))) return { error: 'Los colores van como #rrggbb' };
  return { banner: { pattern: b.pattern, emblem: b.emblem, colors: colors.map((c) => c.toLowerCase()) } };
}

const bannerOptions = () => ({ patterns: cfg.banner.patterns, emblems: cfg.banner.emblems, minColors: cfg.banner.minColors, maxColors: cfg.banner.maxColors });

// ───────── Mapa ─────────

const COLS = cfg.map.cols.split('');
const normCell = (c) => (typeof c === 'string' ? c.trim().toUpperCase() : '');

function isCell(cell) {
  const c = normCell(cell);
  const m = /^([A-Z])(\d{1,2})$/.exec(c);
  return !!m && COLS.includes(m[1]) && Number(m[2]) >= 1 && Number(m[2]) <= cfg.map.rows && String(Number(m[2])) === m[2];
}
const allCells = () => { const out = []; for (let r = 1; r <= cfg.map.rows; r += 1) for (const c of COLS) out.push(`${c}${r}`); return out; };
const reservedSet = new Set(Object.values(cfg.map.reserved).flat());
const waterSet = new Set(cfg.map.water);

/** Motivo por el que un cuadro no sirve para un H.O. (null si se puede) sin contar otros H.O. */
function terrainProblem(cell) {
  if (!isCell(cell)) return 'Ese cuadro no existe en el mapa';
  const c = normCell(cell);
  if (waterSet.has(c) || reservedSet.has(c)) return 'Ese cuadro no está disponible';
  return null;
}

// ───────── H.O. ─────────

const tier = (level) => cfg.hideout.tiers[String(level)] || null;
const upgradeCost = (fromLevel) => {
  const next = tier(fromLevel + 1);
  return next && fromLevel + 1 < cfg.hideout.maxLevel ? next.price : null;
};
/** Solo se muestra en el mapa de los demás si llegó al nivel de revelado. */
const isRevealed = (hideout) => !!hideout && hideout.level >= cfg.hideout.revealLevel;

/** Nivel 6: lo abren 2 patrons (Esmeralda+) del gremio. Sin ellos el H.O. baja a 5. */
function effectiveLevel(storedLevel, patronCount) {
  if (storedLevel < cfg.hideout.maxLevel) return storedLevel;
  return patronCount >= tier(6).requiredPatrons ? 6 : 5;
}
const canReachSix = (patronCount) => patronCount >= tier(6).requiredPatrons;
function level6Bonus(patronCount) {
  const t6 = tier(6);
  if (patronCount < t6.requiredPatrons) return 0;
  return t6.memberMonthlyBlines + (patronCount - t6.requiredPatrons) * t6.perExtraPatronBlines;
}

// ───────── Miembros ─────────

const isOfficer = (rank) => rank === 'LEADER' || rank === 'COLEADER';

/** Valida la creación: líder y colíder distintos, y al menos uno es del que crea. */
function validateFoundingPair({ leaderId, coLeaderId, ownedByCreator }) {
  if (!leaderId || !coLeaderId) return 'Elegí un líder y un colíder';
  if (leaderId === coLeaderId) return 'El líder y el colíder tienen que ser personajes distintos';
  if (!ownedByCreator.has(leaderId) && !ownedByCreator.has(coLeaderId)) return 'Uno de los dos tiene que ser un personaje tuyo';
  return null;
}

// ───────── Guerra ─────────

/** Generador determinista a partir de un texto (mulberry32). Sirve para repetir y auditar una guerra. */
function seededRng(seed) {
  let a = crypto.createHash('sha256').update(String(seed)).digest().readUInt32LE(0);
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function attackerPower(participants) {
  const w = cfg.war;
  return participants.reduce((s, p) => s + w.powerBase + (Number(p.level) || 1) * w.powerPerLevel, 0);
}
function defenderPower(hideout, units = []) {
  const w = cfg.war;
  const fromUnits = units.reduce((s, u) => s + (w.unitPower[u.kind] || 0) + Math.floor((u.damage || 0) / 2) + Math.floor((u.hp || 0) / 10), 0);
  return hideout.level * w.defenderPerHideoutLevel + fromUnits;
}

/**
 * Resuelve una guerra sin DM. Cada bando tira su poder × (1 ± varianza) con el mismo generador sembrado.
 * Devuelve ganador y un registro que se puede mostrar (y repetir con la misma semilla).
 */
function resolveWar({ seed, participants, hideout, units = [], defenderVault = 0 }) {
  const w = cfg.war;
  const rng = seededRng(seed);
  const roll = () => 1 - w.variance + rng() * 2 * w.variance;
  const aBase = attackerPower(participants);
  const dBase = defenderPower(hideout, units);
  const rounds = [];
  let a = 0; let d = 0;
  for (let i = 1; i <= 3; i += 1) {
    const ra = Math.round((aBase / 3) * roll());
    const rd = Math.round((dBase / 3) * roll());
    a += ra; d += rd;
    rounds.push({ round: i, attacker: ra, defender: rd, winner: ra > rd ? 'ATTACKER' : 'DEFENDER' });
  }
  const attackerWins = a > d;
  const loot = attackerWins ? Math.min(w.lootCap, Math.floor((defenderVault * w.lootPct) / 100)) : 0;
  return { outcome: attackerWins ? 'ATTACKER_WIN' : 'DEFENDER_WIN', attackerPower: a, defenderPower: d, basePower: { attacker: aBase, defender: dBase }, rounds, loot };
}

/** Clave de semana (lunes, UTC-3 como el resto de la temporada): '2026-W52'. */
function weekKey(date = new Date()) {
  const d = new Date(new Date(date).getTime() - 3 * 3600 * 1000);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const wk = Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(wk).padStart(2, '0')}`;
}

module.exports = {
  cfg, RANKS, validateName, validateBanner, bannerOptions,
  isCell, normCell, allCells, terrainProblem,
  tier, upgradeCost, isRevealed, effectiveLevel, canReachSix, level6Bonus,
  isOfficer, validateFoundingPair,
  seededRng, attackerPower, defenderPower, resolveWar, weekKey
};
