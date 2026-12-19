// Mercado vivo (estilo Albion Online): cada semana el valor de cada objeto se mueve entre -20% y +20%
// según un poco de azar y la demanda (compras, ventas y cofres que aparecieron). Lógica pura.
const { tuning } = require('./season1Data');

const L = tuning.livingMarket;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/**
 * Presión de la demanda de -1 a +1: más compras que ventas encarece; más ventas o más cofres abaratan.
 * Los cofres que aparecieron suman oferta del objeto (valen menos).
 */
function demandPressure({ bought = 0, sold = 0, chestsFound = 0 }) {
  const flow = bought - sold - chestsFound;
  const volume = bought + sold + chestsFound;
  return volume === 0 ? 0 : clamp(flow / (volume + 5), -1, 1); // +5 evita saltos grandes con poco movimiento
}

/**
 * Nuevo valor del objeto para la semana siguiente. Nunca cambia más de maxWeeklyChangePct respecto del actual.
 * @param {number} current valor actual en blines
 * @returns {{ value:number, changePct:number }}
 */
function nextWeekValue(current, stats = {}, rng = Math.random) {
  const random = rng() * 2 - 1;
  const raw = L.randomShare * random + L.demandShare * demandPressure(stats);
  const changePct = Math.round(clamp(raw, -1, 1) * L.maxWeeklyChangePct * 10) / 10;
  return { value: Math.max(1, Math.round(current * (1 + changePct / 100))), changePct };
}

module.exports = { demandPressure, nextWeekValue };
