const { test } = require('node:test');
const assert = require('node:assert');
const { planFrom } = require('../scripts/import-bot-characters');

test('importación del bot: XP según la tabla del servidor (nivel máx. 12)', () => {
  const { plan } = planFrom({ '100000000000000001': { personajes: {
    a: { nombre: 'A', nivel: 7, xp: 0 },
    b: { nombre: 'B', nivel: 4, xp: 5400 },
    c: { nombre: 'C', nivel: 1 },
    d: { nombre: 'D', nivel: 20 }
  } } });
  assert.deepStrictEqual(plan.map((p) => p.character.xp), [31, 7, 0, 100]);
});
