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

test('ventaja y desventaja se quedan con el mejor o el peor d20', () => {
  const seq = (...v) => () => v.shift();
  const adv = T.rollMode('1d20+3', 'ventaja', seq(4, 17));
  assert.equal(adv.total, 20);
  assert.deepEqual(adv.terms[0].results, [17]);
  assert.deepEqual(adv.terms[0].dropped, [4]);
  assert.equal(T.rollMode('1d20+3', 'desventaja', seq(4, 17)).total, 7);
  assert.equal(T.rollMode('1d20+3', 'normal', seq(4)).total, 7);
  assert.equal(T.rollMode('2d6', 'ventaja', seq(2, 3)).total, 5); // sin d20 no cambia nada
});

test('salvaciones de muerte', () => {
  const down = () => T.normState({ hp: 0 }, 20);
  assert.ok(T.deathSave(T.normState({ hp: 5 }, 20), 10).error);
  assert.equal(T.deathSave(down(), 20).state.hp, 1);
  assert.equal(T.deathSave(down(), 1).state.deathSaves.fail, 2);
  let st = down();
  for (let i = 0; i < 3; i++) st = T.deathSave(st, 12).state;
  assert.equal(st.deathSaves.ok, 3);
  assert.ok(T.deathSave(st, 12).error);
  st = T.deathSave(T.deathSave(down(), 1).state, 2).state;
  assert.equal(st.deathSaves.dead, true);
});

test('anular tiradas: por defecto solo el DM; el jugador solo las suyas si se habilita', () => {
  const def = T.settingsOf({});
  assert.equal(def.playerVoid, false);
  assert.equal(T.canVoidRoll({ isDm: true, own: false, settings: def }), true);
  assert.equal(T.canVoidRoll({ isDm: false, own: true, settings: def }), false);
  const on = T.settingsOf({ playerVoid: true });
  assert.equal(T.canVoidRoll({ isDm: false, own: true, settings: on }), true);
  assert.equal(T.canVoidRoll({ isDm: false, own: false, settings: on }), false);
});
test('configuración de la mesa: valores por defecto y entradas raras', () => {
  const d = T.settingsOf({});
  assert.equal(d.partyLife, 'numeros');
  assert.equal(d.freeRolls, true);
  assert.equal(d.panels.history, true);
  const s = T.settingsOf({ partyLife: 'x', freeRolls: 'no', guide: false, panels: { spells: false, otro: false } });
  assert.equal(s.partyLife, 'numeros');
  assert.equal(s.freeRolls, true);
  assert.equal(s.guide, false);
  assert.equal(s.panels.spells, false);
  assert.equal('otro' in s.panels, false);
});

test('el jugador solo recibe de otro PJ lo que el DM permite', () => {
  const card = { mine: false, hp: { current: 4, max: 17, temp: 0 }, life: { id: 'vivo', label: 'Vivo' }, deathSaves: { ok: 1, fail: 0 }, character: { name: 'Borin', ac: 15, xp: 9, blines: 3 }, hands: { main: { name: 'Hacha' }, off: null, options: [] }, conditions: [{ id: 'derribado' }] };
  const view = (extra, isDm = false) => T.redactCard(card, { isDm, settings: T.settingsOf(extra) });
  assert.equal(view({}), card);
  assert.equal(view({ partyLife: 'oculta', partyDetails: false }, true), card);
  assert.deepEqual(view({ partyLife: 'banda' }).hp, { hidden: true, band: 'Malherido' });
  assert.equal(view({ partyLife: 'oculta' }).life, null);
  const limited = view({ partyDetails: false });
  assert.equal(limited.character.ac, null);
  assert.equal(limited.character.name, 'Borin');
  assert.deepEqual(limited.conditions, []);
  assert.equal(limited.hands.main, null);
  assert.equal(T.redactCard({ ...card, mine: true }, { isDm: false, settings: T.settingsOf({ partyLife: 'oculta' }) }).hp.current, 4);
});

test('comandos: kh y kl se quedan con los mejores o los peores', () => {
  const seq = [2, 6, 4, 1];
  let i = 0;
  const r = T.roll('4d6kh3+2', () => seq[i++]);
  assert.deepStrictEqual(r.terms[0].results, [6, 4, 2]);
  assert.deepStrictEqual(r.terms[0].dropped, [1]);
  assert.strictEqual(r.total, 14);
  assert.strictEqual(r.formula, '4d6kh3 + 2');
  i = 0;
  assert.strictEqual(T.roll('2d20kl1', () => seq[i++]).total, 2);
  assert.ok(T.parseFormula('2d6kh3').errors.length);
});
