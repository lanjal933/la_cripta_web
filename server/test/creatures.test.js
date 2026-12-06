const test = require('node:test');
const assert = require('node:assert');
const F = require('../lib/creatures/format');
const L = require('../lib/creatures/library');
const R = require('../lib/creatures/rolls');

const seq = (values) => { let i = 0; return () => values[i++ % values.length]; };

test('todo el bestiario normaliza sin errores y conserva el daño de cada ataque', () => {
  assert.ok(L.BUILTIN.length >= 45);
  for (const e of L.BUILTIN) {
    assert.ok(e.data.name.length >= 2, e.ref);
    assert.ok(e.data.actions.length, `${e.ref} sin acciones`);
    for (const a of e.data.actions) if (a.attack) assert.ok(a.damage?.length || a.text, `${e.ref}: ${a.name}`);
    if (e.origin === 'srd') { assert.equal(e.license, 'CC BY 4.0'); assert.match(e.attribution, /System Reference Document 5\.1/); }
    assert.ok(e.data.description && e.data.behavior && e.data.habitat.length, `${e.ref} sin ambientación`);
  }
  assert.ok(L.BY_REF.get('srd:dragonRojoAdulto').data.legendary.actions.length === 3);
});

test('normalize acota valores y rechaza fórmulas inválidas', () => {
  const { data, errors } = F.normalize({ name: 'X', abilities: { fue: 99 }, hpDice: '2d7', cr: '99', image: 'javascript:alert(1)', habitat: ['bosque', 'luna'] });
  assert.equal(errors.length, 2);
  assert.equal(data.abilities.fue, 30);
  assert.equal(data.cr, '0');
  assert.equal(data.image, null);
  assert.deepEqual(data.habitat, ['bosque']);
  const ok = F.normalize({ name: 'Lobo', hpDice: '2d8+2', skills: { percepcion: 3 }, actions: [{ name: 'Mordisco', attack: { kind: 'melee', bonus: 4 }, damage: [{ dice: '2d4 + 2', type: 'perforante' }, { dice: 'mucho', type: 'x' }] }] });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.data.hp, 11, 'sin PG toma el promedio de los dados');
  assert.equal(ok.data.passive, 13);
  assert.deepEqual(ok.data.actions[0].damage, [{ dice: '2d4+2', type: 'perforante' }]);
});

test('filtros de la biblioteca', () => {
  const f = L.cleanFilters({ q: 'DRAGON', crMin: '5' });
  const hits = L.BUILTIN.filter((e) => L.matches(e, f)).map((e) => e.ref);
  assert.ok(hits.includes('srd:dragonRojoAdulto') && hits.includes('srd:dragon_azul_3'));
  assert.ok(hits.every((r) => /dragon/i.test(r)), 'el filtro no trae otra cosa');
  assert.ok(!hits.includes('srd:dragon_azul_0'), 'una cría de VD 3 queda fuera con VD mínimo 5');
  assert.ok(L.BUILTIN.filter((e) => L.matches(e, L.cleanFilters({ env: 'mazmorra', type: 'muerto viviente' }))).length >= 5);
  assert.equal(L.cleanFilters({ type: 'robot', origin: 'x' }).type, null);
});

test('tiradas desde la ficha: ataque con crítico, salvación, habilidad', () => {
  const sheet = L.BY_REF.get('srd:osgo').data;
  const crit = R.plan(sheet, { kind: 'attack', section: 'actions', index: 0 }, seq([20, 3, 4, 5, 6]));
  assert.equal(crit.length, 2);
  assert.equal(crit[0].total, 24);
  assert.equal(crit[1].terms[0].count, 4, 'el crítico duplica los dados');
  const fumble = R.plan(sheet, { kind: 'attack', section: 'actions', index: 0 }, seq([1]));
  assert.equal(fumble.length, 1, 'la pifia no tira daño');
  const adv = R.plan(sheet, { kind: 'save', ability: 'des', mode: 'ventaja' }, seq([5, 15]));
  assert.equal(adv[0].total, 17);
  assert.equal(R.plan(sheet, { kind: 'skill', skill: 'sigilo' }, seq([10]))[0].total, 16);
  assert.throws(() => R.plan(sheet, { kind: 'attack', section: 'traits', index: 0 }, seq([10])), /no tiene tirada de ataque/);
  assert.throws(() => R.plan(sheet, { kind: 'damage', section: 'actions', index: 99 }, seq([10])), /no está en la ficha/);
});
