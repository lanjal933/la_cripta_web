'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BE = require('../lib/bookEntries');
const S = require('../lib/srdBook');

test('SRD: razas y clases completas y válidas', () => {
  const g = S.buildRules();
  const count = (k) => g.filter((x) => x.kind === k).length;
  assert.equal(count('raza'), 9);
  assert.equal(count('clase'), 12);
  assert.ok(count('subraza') >= 4 && count('subclase') >= 12);
  for (const x of g) {
    assert.doesNotThrow(() => BE.clean(x.kind, x, []), x.name);
    for (const t of x.traits) assert.doesNotThrow(() => BE.clean('rasgo', t, []), `${x.name}: ${t.name}`);
    for (const s of x.spells) assert.doesNotThrow(() => BE.clean('conjuro', s, []), `${x.name}: ${s.name}`);
  }
});

test('SRD: 319 conjuros válidos, únicos y con ícono', () => {
  const sp = S.buildSpells();
  assert.equal(sp.length, 319);
  assert.equal(new Set(sp.map((s) => s.name)).size, 319);
  for (const s of sp) assert.doesNotThrow(() => BE.clean('conjuro', s, []), s.name);
});
