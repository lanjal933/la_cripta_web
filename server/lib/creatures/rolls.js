// Mesa virtual · Etapa 5: tiradas del DM desde la ficha de una criatura (ataque, daño, salvación, prueba, habilidad).
// Todo se calcula en el servidor a partir de la ficha guardada en el participante; el navegador solo elige qué tirar.
'use strict';

const F = require('./format');
const T = require('../sheet/table');

const SECTIONS = { actions: 'Acción', bonusActions: 'Acción adicional', reactions: 'Reacción', legendary: 'Acción legendaria', traits: 'Rasgo' };
const MODES = { normal: null, ventaja: 'ventaja', desventaja: 'desventaja' };

function blockOf(sheet, section, index) {
  if (!SECTIONS[section]) return null;
  const list = section === 'legendary' ? sheet.legendary?.actions || [] : sheet[section] || [];
  return list[Math.trunc(Number(index))] || null;
}

/** 1d20 + mod con ventaja/desventaja. Devuelve { formula, terms, total, die, modifier }. */
function d20(mod, mode, rng) {
  const a = rng(20);
  const b = mode ? rng(20) : null;
  const die = mode === 'ventaja' ? Math.max(a, b) : mode === 'desventaja' ? Math.min(a, b) : a;
  const terms = [{ kind: 'dice', count: 1, sides: 20, sign: 1, results: b == null ? [a] : [a, b], sum: die, ...(mode ? { mode } : {}) }];
  if (mod) terms.push({ kind: 'mod', value: mod });
  return { formula: `1d20${mod ? ` ${mod < 0 ? '-' : '+'} ${Math.abs(mod)}` : ''}${mode ? ` (${mode})` : ''}`, terms, total: die + mod, die, modifier: mod };
}

/** Daño de un bloque; con crítico se duplican los dados (no los modificadores). */
function damage(block, crit, rng) {
  const parts = block.damage || [];
  if (!parts.length) return null;
  const formula = parts.map((p) => p.dice).join(' + ');
  const parsed = T.parseFormula(formula);
  if (parsed.errors.length) return null;
  const terms = crit ? parsed.terms.map((t) => (t.kind === 'dice' ? { ...t, count: t.count * 2 } : t)) : parsed.terms;
  const r = T.roll(T.formatTerms(terms), rng);
  if (r.errors.length) return null;
  return { ...r, types: parts.map((p) => `${p.dice}${crit ? ' ×2 dados' : ''} ${p.type}`.trim()) };
}

/**
 * Qué tirar. body: { kind: 'attack'|'damage'|'save'|'check'|'skill', section, index, ability, skill, mode }.
 * Devuelve una lista de tiradas { label, rollKind, formula, terms, total, modifier, extra } o lanza un Error con mensaje para el DM.
 */
function plan(sheet, body, rng) {
  const kind = String(body?.kind || '');
  const mode = MODES[body?.mode] || null;
  if (kind === 'save' || kind === 'check') {
    const ab = String(body?.ability || '');
    if (!F.ABILITIES[ab]) throw new Error('Elegí una característica.');
    const mod = kind === 'save' && sheet.saves?.[ab] != null ? sheet.saves[ab] : F.mod(sheet.abilities[ab]);
    const r = d20(mod, mode, rng);
    return [{ ...r, rollKind: kind === 'save' ? 'salvacion' : 'prueba', label: `${kind === 'save' ? 'Salvación' : 'Prueba'} de ${F.ABILITIES[ab]}` }];
  }
  if (kind === 'skill') {
    const sk = F.SKILLS[body?.skill];
    if (!sk) throw new Error('Esa habilidad no existe.');
    const mod = sheet.skills?.[body.skill] != null ? sheet.skills[body.skill] : F.mod(sheet.abilities[sk[1]]);
    return [{ ...d20(mod, mode, rng), rollKind: 'habilidad', label: `${sk[0]} (${F.ABILITIES[sk[1]]})` }];
  }
  if (kind === 'initiative') return [{ ...d20(F.mod(sheet.abilities.des), mode, rng), rollKind: 'iniciativa', label: 'Iniciativa' }];
  const block = blockOf(sheet, body?.section, body?.index);
  if (!block) throw new Error('Esa acción no está en la ficha.');
  if (kind === 'attack') {
    if (!block.attack) throw new Error(`«${block.name}» no tiene tirada de ataque.`);
    const atk = d20(block.attack.bonus, mode, rng);
    const crit = atk.die === 20;
    const out = [{ ...atk, rollKind: 'ataque', label: `${block.name}: ataque${crit ? ' (¡crítico!)' : atk.die === 1 ? ' (pifia)' : ''}`, extra: { crit, fumble: atk.die === 1 } }];
    const dmg = atk.die === 1 ? null : damage(block, crit, rng);
    if (dmg) out.push({ ...dmg, rollKind: 'dano', label: `${block.name}: daño${crit ? ' crítico' : ''}`, extra: { types: dmg.types } });
    return out;
  }
  if (kind === 'damage') {
    const dmg = damage(block, !!body?.crit, rng);
    if (!dmg) throw new Error(`«${block.name}» no tiene daño para tirar.`);
    const save = block.save ? `${F.ABILITIES[block.save.ability]} CD ${block.save.dc}${block.save.half ? ', mitad si la supera' : ''}` : null;
    return [{ ...dmg, rollKind: 'dano', label: `${block.name}: daño${save ? ` (salvación de ${save})` : ''}`, extra: { types: dmg.types, save: block.save || null } }];
  }
  throw new Error('Tipo de tirada desconocido.');
}

module.exports = { plan, blockOf, d20, SECTIONS };
