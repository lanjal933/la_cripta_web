const test = require('node:test');
const assert = require('node:assert');
const R = require('../lib/sheet/rules');
const T = require('../lib/sheet/table');
const A = require('../lib/vttActions');

const mago = {
  level: 1,
  sheet: {
    equipment: [{ item: 'Un baston' }],
    build: {
      level: 1, race: 'Alto Elfo', class: 'Mago', background: 'Erudito',
      abilities: { method: 'standard', base: { FUE: 8, DES: 14, CON: 13, INT: 15, SAB: 12, CAR: 10 }, racial: {} },
      skills: { class: ['investigacion', 'medicina'], race: [], background: [], replacement: [], expertise: [] },
      spells: { cantrips: ['fire-bolt', 'mage-hand', 'light'], racialCantrip: 'prestidigitation', known: [],
        spellbook: ['magic-missile', 'shield', 'detect-magic', 'mage-armor'], prepared: ['magic-missile', 'shield', 'mage-armor', 'detect-magic'] }
    }
  }
};
const barbaro = {
  level: 3,
  sheet: {
    equipment: [{ item: 'Una hacha a dos manos' }],
    build: {
      level: 3, race: 'Semiorco', class: 'Barbaro', background: 'Soldado',
      abilities: { method: 'standard', base: { FUE: 15, DES: 13, CON: 14, INT: 8, SAB: 12, CAR: 10 }, racial: {} },
      skills: { class: ['percepcion', 'supervivencia'], race: [], background: [], replacement: ['medicina'], expertise: [] }
    }
  }
};

const consoleFor = (ch, state = {}, ctx = {}) => {
  const d = R.deriveSheet(ch, ctx.inventory ? { inventory: ctx.inventory } : undefined);
  const st = T.normState(state, d.hp);
  return { d, st, con: A.buildConsole(d, st, ctx) };
};

test('la consola separa acciones, adicionales y reacciones', () => {
  const { con } = consoleFor(mago);
  const cats = (c) => con.entries.filter((e) => e.cat === c).map((e) => e.name);
  assert.ok(cats('action').includes('Esquivar'));
  assert.ok(cats('action').some((n) => n.startsWith('Atacar:')));
  assert.ok(cats('reaction').includes('Escudo'), 'el conjuro de reacción va en reacciones');
  assert.ok(!cats('bonus').includes('Escudo'));
  for (const e of con.entries) assert.ok(e.catLabel, e.id);
  const fire = con.entries.find((e) => e.id === 'spell:fire-bolt');
  assert.ok(fire.rolls.some((r) => r.kind === 'attack'));
  assert.equal(fire.cost, null, 'los trucos no gastan espacio');
});

test('lanzar un conjuro gasta el espacio elegido y avisa si no hay', () => {
  const { con, st } = consoleFor(mago);
  const mm = con.entries.find((e) => e.id === 'spell:magic-missile');
  assert.deepEqual(con.spells.slots, [{ level: 1, total: 2, used: 0, available: 2 }]);
  const r1 = A.spend(con, st, mm, {});
  assert.equal(r1.state.slots[1], 1);
  const after = consoleFor(mago, r1.state);
  const r2 = A.spend(after.con, after.st, mm, {});
  const full = consoleFor(mago, r2.state);
  assert.match(A.spend(full.con, full.st, mm, {}).error, /No te quedan espacios de nivel 1/);
  assert.match(A.spend(con, st, mm, { slotLevel: 2 }).error, /No tenés espacios de nivel 2/);
  const dm = con.entries.find((e) => e.id === 'spell:detect-magic');
  assert.ok(!A.spend(full.con, full.st, dm, { ritual: true }).error, 'como ritual no gasta espacio');
  assert.match(A.spend(con, st, mm, { ritual: true }).error, /ritual/);
  const rested = A.rest(full.con, full.st, 'largo');
  assert.deepEqual(rested.state.slots, {});
});

test('furia del bárbaro: recurso de clase con usos por nivel', () => {
  const { con, st } = consoleFor(barbaro);
  const furia = con.resources.find((r) => r.id === 'furia');
  assert.equal(furia.max, 3);
  const entry = con.entries.find((e) => e.cost?.resource === 'furia');
  assert.equal(entry.cat, 'bonus');
  const r = A.spend(con, st, entry);
  assert.equal(r.state.res.furia, 1);
  const short = A.rest(consoleFor(barbaro, r.state).con, r.state, 'corto');
  assert.equal(short.state.res.furia, 1, 'la furia vuelve con descanso largo, no corto');
  assert.equal(A.rest(consoleFor(barbaro, r.state).con, r.state, 'largo').state.res.furia, undefined);
});

test('rasgos y objetos del DM aparecen en la consola', () => {
  const traits = [
    { id: 't1', name: 'Grito de guerra', description: 'Aliados ganan 1d4.', activation: 'ADICIONAL', uses: 2, recovery: 'corto', roll: '1d4' },
    { id: 't2', name: 'Piel de piedra', description: 'Resistencia al frío.', activation: 'PASIVO' }
  ];
  const inventory = [{ id: 'e1', name: 'Hoja del Ocaso', qty: 1, properties: { campaign: true, itemType: 'arma', damage: '1d8', damageType: 'necrótico', magic: 1, charges: 3,
    actions: [{ activation: 'ACCION', name: 'Drenar', text: 'Robás vida.', roll: '2d6', charges: 1 }] } }];
  const { con, st } = consoleFor(barbaro, {}, { traits, inventory });
  const grito = con.entries.find((e) => e.id === 'trait:t1');
  assert.equal(grito.cat, 'bonus');
  assert.ok(!con.entries.some((e) => e.id === 'trait:t2'), 'el rasgo pasivo no es un botón');
  assert.ok(con.traits.some((t) => t.dbId === 't2' && t.activation === 'passive'));
  assert.equal(con.resources.find((r) => r.id === 'trait:t1').max, 2);
  const hoja = con.items.find((i) => i.key === 'inv:e1');
  assert.equal(hoja.origin, 'Creado por el DM de la campaña');
  assert.ok(con.entries.some((e) => e.name === 'Atacar: Hoja del Ocaso' && e.rolls[0].formula === '1d20+6'), 'FUE +2, comp +2, mágica +1');
  const drenar = con.entries.find((e) => e.id === 'itemact:inv:e1:0');
  const r = A.spend(con, st, drenar);
  assert.equal(r.state.res['item:inv:e1'], 1);
});

test('el estado guarda espacios y recursos sin perder la vida', () => {
  const st = T.normState({ hp: 3, slots: { 1: 2, x: 4 }, res: { furia: 1, 'mal clave!': 2 }, reactionAt: '2026-01-01T00:00:00Z' }, 10);
  assert.deepEqual(st.slots, { 1: 2 });
  assert.deepEqual(st.res, { furia: 1 });
  assert.equal(st.hp, 3);
});
