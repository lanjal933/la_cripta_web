// Validación del contenido que arma un DM (rasgos y objetos): la usan las campañas y los libros.
'use strict';
const A = require('./vttActions');
const T = require('./sheet/table');
const { HttpError } = require('./httpError');

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const RARITIES = ['comun', 'poco-comun', 'rara', 'muy-rara', 'legendaria', 'artefacto'];
const ITEM_TYPES = ['arma', 'armadura', 'escudo', 'consumible', 'herramienta', 'objeto-magico', 'otro'];
const RECOVERIES = Object.keys(A.RECOVERY);
const intIn = (v, min, max) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const formulaOk = (f) => !f || !T.parseFormula(f).errors.length;


function traitData(b) {
  const name = str(b?.name, 80);
  if (!name) throw new HttpError(400, 'El rasgo necesita un nombre.');
  if (!(b?.activation in A.ACTIVATIONS)) throw new HttpError(400, 'Elegí la activación: pasivo, acción, acción adicional, reacción o especial.');
  const uses = b?.uses === '' || b?.uses == null ? null : intIn(b.uses, 1, 99);
  if (b?.uses !== '' && b?.uses != null && uses == null) throw new HttpError(400, 'Los usos van de 1 a 99 (vacío = sin límite).');
  const recovery = uses ? (RECOVERIES.includes(b?.recovery) ? b.recovery : 'largo') : null;
  const roll = str(b?.roll, 60);
  if (!formulaOk(roll)) throw new HttpError(400, 'La tirada del rasgo no es una fórmula válida (por ejemplo 2d6+3).');
  return {
    name, description: str(b?.description, 4000) || null, kind: str(b?.kind, 60) || 'Rasgo del DM', activation: b.activation,
    effect: str(b?.effect, 2000) || null, requirements: str(b?.requirements, 300) || null, restrictions: str(b?.restrictions, 300) || null,
    uses, recovery, cost: str(b?.cost, 120) || null, roll: roll || null
  };
}

function itemData(b) {
  const name = str(b?.name, 80);
  if (!name) throw new HttpError(400, 'El objeto necesita un nombre.');
  const itemType = ITEM_TYPES.includes(b?.itemType) ? b.itemType : 'otro';
  const damage = str(b?.damage, 10);
  if (damage && !/^\d{1,2}d\d{1,3}$/.test(damage)) throw new HttpError(400, 'El daño va como dado, por ejemplo 1d8.');
  if (itemType === 'arma' && !damage) throw new HttpError(400, 'Un arma necesita su dado de daño.');
  const image = str(b?.image, 300);
  if (image && !/^https:\/\//.test(image)) throw new HttpError(400, 'La imagen tiene que ser un enlace https.');
  const actions = (Array.isArray(b?.actions) ? b.actions : []).slice(0, 5).map((a) => {
    const roll = str(a?.roll, 60);
    if (!formulaOk(roll)) throw new HttpError(400, `La tirada de «${str(a?.name, 60) || 'acción'}» no es válida.`);
    return { activation: a?.activation in A.ACTIVATIONS ? a.activation : 'ACCION', name: str(a?.name, 60) || 'Usar', text: str(a?.text, 1000), roll, charges: intIn(a?.charges, 0, 20) || 0 };
  }).filter((a) => a.name);
  const charges = intIn(b?.charges, 0, 99) || 0;
  const properties = {
    campaign: true, itemType, image: image || null,
    damage: damage || null, damageType: damage ? str(b?.damageType, 30) || 'contundente' : null,
    weaponCat: b?.weaponCat === 'martial' ? 'martial' : 'simple', ranged: !!b?.ranged, finesse: !!b?.finesse,
    weaponProps: str(Array.isArray(b?.weaponProps) ? b.weaponProps.join(', ') : b?.weaponProps, 200).split(',').map((x) => x.trim().toLowerCase()).filter(Boolean).slice(0, 10),
    magic: intIn(b?.magic, -5, 5) || 0, acBonus: intIn(b?.acBonus, -5, 10) || 0,
    bonuses: str(b?.bonuses, 300) || null, charges, recovery: charges ? (RECOVERIES.includes(b?.recovery) ? b.recovery : 'dia') : null,
    requirements: str(b?.requirements, 300) || null, effects: str(b?.effects, 2000) || null, restrictions: str(b?.restrictions, 300) || null,
    rarity: RARITIES.includes(b?.rarity) ? b.rarity : 'comun', actions
  };
  const weight = Number(b?.weight);
  return {
    name, description: str(b?.description, 4000) || null, type: itemType, rarity: properties.rarity,
    weight: Number.isFinite(weight) && weight >= 0 && weight <= 9999 ? weight : 0,
    properties, requirements: properties.requirements ? { text: properties.requirements } : {}
  };
}


module.exports = { str, RARITIES, ITEM_TYPES, RECOVERIES, intIn, formulaOk, traitData, itemData };
