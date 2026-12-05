const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/sheet/table');

test('fórmulas válidas e inválidas', () => {
  assert.deepEqual(T.parseFormula('1d20 + 4').errors, []);
  assert.deepEqual(T.parseFormula('d8+1d4+2').terms.map((t) => t.kind), ['dice', 'dice', 'mod']);
  assert.equal(T.parseFormula('1d100').terms[0].sides, 100);
  for (const bad of ['', '2d6*3', 'abc', '1d20+', '51d6', '1d1000', '4', '1d20+500', 'Math.random()']) {
    assert.ok(T.parseFormula(bad).errors.length, bad);
  }
});

test('la tirada suma dados y modificadores con signo', () => {
  const r = T.roll('2d6 - 1d4 + 3', (s) => s); // dado "trucado": siempre el máximo
  assert.equal(r.total, 12 - 4 + 3);
  assert.equal(r.modifier, 3);
  assert.equal(r.formula, '2d6 - 1d4 + 3');
  assert.deepEqual(r.terms[0].results, [6, 6]);
});

test('constructor de tiradas', () => {
  assert.equal(T.buildFormula({ 20: 1, 6: 2 }, -2), '1d20 + 2d6 - 2');
  assert.equal(T.buildFormula({ 100: 1 }, 0), '1d100');
});

test('visibilidad de tiradas', () => {
  const settings = T.settingsOf({ allowPrivateRolls: false });
  assert.equal(T.allowedVisibility('DM', { isDm: false, settings }), null);
  assert.equal(T.allowedVisibility('PRIVADA', { isDm: false, settings }), null);
  assert.equal(T.allowedVisibility('DM', { isDm: true, settings }), 'DM');
  const priv = { visibility: 'PRIVADA', userId: 'a' };
  assert.equal(T.canSeeRoll(priv, { userId: 'a', isDm: false }), true);
  assert.equal(T.canSeeRoll(priv, { userId: 'b', isDm: false }), false);
  assert.equal(T.canSeeRoll({ visibility: 'DM', userId: 'a' }, { userId: 'a', isDm: false }), false);
});

test('daño consume temporales y la curación desde 0 reinicia salvaciones', () => {
  let st = T.normState({ hp: 10, temp: 5 }, 20);
  st = T.applyHp(st, { op: 'damage', amount: 8 }).state;
  assert.equal(st.temp, 0); assert.equal(st.hp, 7);
  st = T.applyHp(st, { op: 'damage', amount: 50 }).state;
  assert.equal(st.hp, 0); assert.equal(T.lifeStatus(st).id, 'inconsciente');
  st.deathSaves.fail = 2;
  st = T.applyHp(st, { op: 'heal', amount: 30 }).state;
  assert.equal(st.hp, 20); assert.equal(st.deathSaves.fail, 0);
  assert.ok(T.applyHp(st, { op: 'damage', amount: -3 }).error);
  assert.equal(T.normState({}, 15).hp, 15); // sin estado: vida llena
});
