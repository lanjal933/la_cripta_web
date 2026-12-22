// Facciones (Temporada 1, primera tanda). Lógica pura: sin base de datos.
const { tuning, factionBySlug } = require('./season1Data');
const { rewardsFor } = require('./factionRewards');

const T = tuning.factions;
const rint = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));

/** ¿Puede afiliarse? Nivel 3+, personaje Cripta aprobado y sin estar ya en otra facción. */
function canJoin(character, current, now = new Date()) {
  if (character.mode !== 'CRIPTA' || character.status !== 'APROBADO') return 'Solo los personajes Cripta aprobados se afilian';
  if (character.level < T.minLevel) return `Las facciones se abren desde el nivel ${T.minLevel}`;
  if (current && !current.leftAt) return 'Ya pertenecés a una facción: dejala antes de afiliarte a otra';
  if (current?.rejoinAfter && current.rejoinAfter > now) return `Podés afiliarte de nuevo el ${current.rejoinAfter.toLocaleDateString('es-AR')}`;
  return null;
}

/** Puntos por partida jugada: al azar entre 250 y 500, así 10.000 PF salen en 20 a 40 partidas. */
const rollGamePoints = (rng = Math.random) => rint(rng, ...T.pointsPerGame);

/** Suma puntos sin pasar del máximo. Devuelve cuántos se aplicaron realmente y los umbrales cruzados. */
function addPoints(before, add) {
  const after = Math.min(T.maxPoints, before + Math.max(0, add));
  const step = T.minorEvery;
  const crossed = [];
  for (let p = Math.floor(before / step) * step + step; p <= after; p += step) crossed.push(p);
  return { before, after, applied: after - before, crossed, maxed: after >= T.maxPoints };
}

/** Recompensas que alcanzó y todavía no retiró. `claimed` es el conjunto de PF ya retirados. */
function pendingRewards(factionSlug, points, claimed = new Set()) {
  return rewardsFor(factionSlug).filter((r) => r.points <= points && !claimed.has(r.points));
}

/** Valida la elección en un cofre de facción (índice de 0 a 2). Las menores no se eligen. */
function pickChoice(reward, choiceIndex) {
  if (reward.tier !== 'chest') return { items: reward.items, blines: reward.blines || 0 };
  const c = reward.choices[choiceIndex];
  if (!c) throw new Error('Elegí una de las opciones del cofre');
  return { items: c.items, blines: c.blines || 0 };
}

/**
 * Pago al vender un objeto a una facción: entre -5% y +30% del valor (puede ser pérdida, para que no sea basurero).
 * Si la facción es especialista en el tipo de materia prima, el rango sube. Si no es tu facción se paga un arancel de 50 a 200.
 * @returns {{ pct:number, gross:number, tariff:number, net:number, linked:boolean, specialty:string|null }}
 */
function salePayout({ value, group, factionSlug, ownFactionSlug = null, rng = Math.random }) {
  const f = factionBySlug.get(factionSlug);
  if (!f) throw new Error('Facción desconocida');
  const { payoutPctRange: [lo, hi], tariffRange, specialtyBonusPct } = tuning.factionSale;
  const specialty = (group && f.specialties[group]) || null;
  const bonus = specialty ? specialtyBonusPct[specialty] : 0;
  const pct = rint(rng, lo + bonus, hi + bonus);
  const gross = Math.round((value * pct) / 100);
  const linked = ownFactionSlug === factionSlug;
  const tariff = linked ? 0 : rint(rng, ...tariffRange);
  return { pct, gross, tariff, net: gross - tariff, linked, specialty };
}

/** El rango posible que se muestra antes de vender (sin tirar el azar). */
function salePreviewRange({ value, group, factionSlug, ownFactionSlug = null }) {
  const lo = salePayout({ value, group, factionSlug, ownFactionSlug, rng: () => 0 });
  const hi = salePayout({ value, group, factionSlug, ownFactionSlug, rng: () => 0.999999 });
  return { min: lo.gross - hi.tariff, max: hi.gross - lo.tariff, specialty: lo.specialty, linked: lo.linked };
}

module.exports = { canJoin, rollGamePoints, addPoints, pendingRewards, pickChoice, salePayout, salePreviewRange };
