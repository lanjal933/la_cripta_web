const { test } = require('node:test');
const assert = require('node:assert');
const { planFrom } = require('../scripts/import-bot-characters');

test('importación del bot: XP mínima del nivel solo si venía en 0', () => {
  const { plan } = planFrom({ '100000000000000001': { personajes: {
    a: { nombre: 'A', nivel: 7, xp: 0 },
    b: { nombre: 'B', nivel: 4, xp: 5400 },
    c: { nombre: 'C', nivel: 1 },
    d: { nombre: 'D', nivel: 20 }
  } } });
  assert.deepStrictEqual(plan.map((p) => p.character.xp), [23000, 5400, 0, 355000]);
});
