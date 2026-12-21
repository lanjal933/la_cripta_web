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

/** Mantiene el valor dentro de [minPctOfBase, maxPctOfBase] del valor base del catálogo, para que no derive sin límite. */
function clampToBase(value, base) {
  const lo = Math.max(1, Math.round(base * L.minPctOfBase / 100));
  const hi = Math.max(lo, Math.round(base * L.maxPctOfBase / 100));
  return clamp(value, lo, hi);
}

/** De la razón de una Transaction saca qué objeto se compró o vendió: "Compra en el Mercado: Daga ×2" → { kind:'bought', name:'Daga' }. */
function parseTradeReason(reason) {
  const m = /^(Compra en el Mercado|Venta a [^:]+): (.+?)(?: ×\d+| \(|$)/.exec(reason || '');
  return m ? { kind: m[1].startsWith('Compra') ? 'bought' : 'sold', name: m[2] } : null;
}

/** Cuántas veces apareció cada objeto (por slug) en los cofres: los de tier ('pool') y los viejos ('characters[].items'). */
function chestAppearances(rolls) {
  const out = new Map();
  for (const roll of rolls) {
    const r = roll.results || {};
    const items = Array.isArray(r.pool) ? r.pool : (r.characters || []).flatMap((c) => c.items || []);
    for (const it of items) if (it?.slug) out.set(it.slug, (out.get(it.slug) || 0) + 1);
  }
  return out;
}

module.exports = { demandPressure, nextWeekValue, clampToBase, parseTradeReason, chestAppearances };
