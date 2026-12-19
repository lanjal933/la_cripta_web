// Tragaperras de blines: 3 rodillos, se muestran uno por uno. Lógica pura (el bot hace la animación).
const SYMBOLS = [
  { emoji: '💚', weight: 24 }, { emoji: '🦆', weight: 22 }, { emoji: '👁️', weight: 18 },
  { emoji: '👑', weight: 14 }, { emoji: '🗝️', weight: 12 }, { emoji: '🔮', weight: 8 }, { emoji: '7️⃣', weight: 2 }
];
// [PROPUESTA] Premio por 3 iguales (múltiplo del premio base) y por 2 iguales. A confirmar con el equipo.
const TRIPLE = { '💚': 2, '🦆': 3, '👁️': 4, '👑': 8, '🗝️': 10, '🔮': 20, '7️⃣': 100 };
const PAIR = 0.5;

const pick = (rng) => {
  const total = SYMBOLS.reduce((s, x) => s + x.weight, 0);
  let x = rng() * total;
  for (const s of SYMBOLS) { x -= s.weight; if (x < 0) return s.emoji; }
  return SYMBOLS[SYMBOLS.length - 1].emoji;
};

/** @returns {{ reels: string[], kind: 'triple'|'pair'|'none', multiplier: number }} */
function spin(rng = Math.random) {
  const reels = [pick(rng), pick(rng), pick(rng)];
  const [a, b, c] = reels;
  if (a === b && b === c) return { reels, kind: 'triple', multiplier: TRIPLE[a] };
  if (a === b || b === c || a === c) return { reels, kind: 'pair', multiplier: PAIR };
  return { reels, kind: 'none', multiplier: 0 };
}

module.exports = { SYMBOLS, TRIPLE, PAIR, spin };
