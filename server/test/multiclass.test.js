// Multiclase (SRD 5.1): requisitos, niveles por clase, competencia, espacios de conjuro, PG y Ataque adicional.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../lib/sheet/rules');
const FE = require('../lib/sheet/feats');

// Raza sin bonos a elección para que las características sean las de la base (+1 en todo del humano)
const build = (cls, base, extra = {}) => ({
  level: 1, race: 'Humano', class: cls, background: 'Soldado',
  abilities: { method: 'standard', base, racial: {} },
  skills: { class: [], race: [], background: [], replacement: [], expertise: [] },
  subclass: null, fightingStyle: null, spells: { cantrips: [], known: [], spellbook: [], prepared: [] },
  ...extra
});
// Con el +1 del humano: FUE 15, DES 13, CON 15, INT 15, SAB 13, CAR 9
const BASE = { FUE: 14, DES: 12, CON: 14, INT: 14, SAB: 12, CAR: 8 };
const derive = (b, level) => S.deriveSheet({ level, race: b.race, class: b.class, background: b.background, sheet: { build: b } });

test('ficha antigua (sin multiclass) = una sola clase con todo el nivel', () => {
  const b = build('Guerrero', BASE);
  const list = S.classLevels(b, 7);
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].key, list[0].level, list[0].primary], ['Guerrero', 7, true]);
  assert.equal(S.classLabel(b, 7), 'Guerrero');
  const d = derive(b, 7);
  assert.equal(d.multiclass, false);
  assert.equal(d.hitDice, '7d10');
  assert.equal(d.proficiencyBonus, 3);
  // Lo mismo que antes: sin multiclass no cambia nada aunque la clave exista vacía
  assert.deepEqual(derive({ ...b, multiclass: [] }, 7).hp, d.hp);
  // Huecos de dote: igual que la cuenta de una sola clase
  assert.equal(S.featSlotsFor(b, 8), FE.featSlots(S.findRace('Humano'), 'Guerrero', 8));
});

test('requisitos de 13 en la característica principal (clase actual y nueva)', () => {
  const r = S.meetsRequirement;
  const scores = { FUE: 13, DES: 12, CON: 10, INT: 13, SAB: 12, CAR: 13 };
  assert.equal(r('Barbaro', scores).ok, true);
  assert.equal(r('Guerrero', { ...scores, FUE: 8, DES: 13 }).ok, true, 'guerrero: FUE 13 o DES 13');
  assert.equal(r('Guerrero', { ...scores, FUE: 12, DES: 12 }).ok, false);
  assert.equal(r('Monje', scores).ok, false, 'monje pide DES 13 y SAB 13');
  assert.deepEqual(r('Monje', scores).missing, ['Destreza 13', 'Sabiduría 13']);
  assert.equal(r('Paladin', scores).ok, true, 'paladín: FUE 13 y CAR 13');
  assert.equal(r('Paladin', { ...scores, CAR: 12 }).ok, false);
  assert.equal(r('Mago', { ...scores, INT: 12 }).ok, false);
  assert.equal(r('Clerigo', { ...scores, SAB: 13 }).ok, true);
  assert.equal(r('Explorador', { ...scores, DES: 13, SAB: 13 }).ok, true);

  // Guerrero (FUE 15) con SAB 13 puede entrar en clérigo, pero no en bardo (CAR 9)
  const b = build('Guerrero', BASE);
  const opts = S.multiclassOptions(b, 3).classes;
  assert.equal(opts.find((c) => c.key === 'Clerigo').ok, true);
  const bardo = opts.find((c) => c.key === 'Bardo');
  assert.equal(bardo.ok, false);
  assert.match(bardo.reasons[0], /Carisma 13/);
  // Si la clase inicial no cumple su propio requisito, no puede salir de ella
  const debil = build('Mago', { ...BASE, INT: 12 }); // INT 13 con el humano → cumple
  assert.equal(S.multiclassOptions(debil, 2).classes.find((c) => c.key === 'Guerrero').ok, true);
  const muyDebil = build('Mago', { ...BASE, INT: 10 }); // INT 11
  const g = S.multiclassOptions(muyDebil, 2).classes.find((c) => c.key === 'Guerrero');
  assert.equal(g.ok, false);
  assert.match(g.reasons.join(' '), /salir de Mago/);
});

test('subir de nivel en otra clase: requisitos, habilidad, suma de niveles', () => {
  const b = build('Guerrero', BASE);
  // Nivel en la clase inicial: no cambia la ficha
  assert.equal(S.applyMulticlassLevel(b, 3, 'Guerrero').build, b);
  // Sin requisito: error
  assert.match(S.applyMulticlassLevel(b, 3, 'Hechicero').error, /Carisma 13/);
  // Entrar en mago
  const r1 = S.applyMulticlassLevel(b, 3, 'Mago');
  assert.equal(r1.entered, true);
  assert.deepEqual(r1.build.multiclass, [{ class: 'Mago', level: 1 }]);
  // El llamador sube Character.level: Guerrero 3 + Mago 1 = 4
  assert.equal(S.classLabel(r1.build, 4), 'Guerrero 3 / Mago 1');
  // Subir otra vez en mago
  const r2 = S.applyMulticlassLevel(r1.build, 4, 'Mago');
  assert.equal(r2.entered, false);
  assert.equal(S.classLabel(r2.build, 5), 'Guerrero 3 / Mago 2');
  // Pícaro pide elegir una habilidad de su lista
  assert.match(S.applyMulticlassLevel(b, 3, 'Picaro').error, /habilidad/);
  const r3 = S.applyMulticlassLevel(b, 3, 'Picaro', { skill: 'sigilo' });
  assert.equal(r3.build.multiclass[0].skill, 'sigilo');
  assert.equal(derive(r3.build, 4).skills.find((s) => s.key === 'sigilo').proficient, true);
  // Nivel 20: no se sube más
  assert.match(S.applyMulticlassLevel(r1.build, 20, 'Mago').error, /20/);
});

test('suma de niveles: los niveles guardados nunca superan el total', () => {
  const b = build('Guerrero', BASE, { multiclass: [{ class: 'Mago', level: 4 }, { class: 'Clerigo', level: 3 }] });
  const list = S.classLevels(b, 5); // el total manda: Guerrero conserva 1
  assert.equal(list.reduce((t, c) => t + c.level, 0), 5);
  assert.equal(list[0].level, 1);
  assert.deepEqual(list.map((c) => c.level), [1, 4]);
  // La validación de la ficha Cripta lo marca como error
  assert.ok(S.multiclassErrors(b, 5).some((e) => /supera/.test(e)));
  assert.deepEqual(S.multiclassErrors(b, 8), []);
  assert.ok(S.multiclassErrors({ ...b, multiclass: [{ class: 'Guerrero', level: 1 }] }, 5).some((e) => /inicial/.test(e)));
  assert.ok(S.multiclassErrors({ ...b, multiclass: [{ class: 'Bardo', level: 1, skill: 'historia' }] }, 5).some((e) => /Carisma 13/.test(e)));
  // Datos rotos se ignoran al derivar
  assert.equal(S.classLevels({ ...b, multiclass: [{ class: 'Nada', level: 2 }, 'x', { class: 'Mago', level: 0 }] }, 5).length, 1);
});

test('bono de competencia por nivel total; salvaciones solo de la clase inicial', () => {
  const b = build('Guerrero', BASE, { multiclass: [{ class: 'Mago', level: 2 }] });
  const d = derive(b, 5); // Guerrero 3 / Mago 2
  assert.equal(d.classLabel, 'Guerrero 3 / Mago 2');
  assert.equal(d.proficiencyBonus, 3);
  assert.deepEqual(d.saves.filter((s) => s.proficient).map((s) => s.ability), ['FUE', 'CON']);
  // Rasgos agrupados por clase, cada uno según su nivel en esa clase
  const mago = d.traits.class.filter((t) => t.group === 'Mago').map((t) => t.name);
  assert.ok(mago.includes('Recuperación arcana'));
  assert.ok(d.traits.class.some((t) => t.group === 'Guerrero' && /Oleada de acción/.test(t.name)), 'guerrero nivel 2');
  assert.ok(!d.traits.class.some((t) => /Ataque adicional/.test(t.name)), 'guerrero 3 no tiene ataque adicional');
  // Mago 2: elige tradición arcana
  assert.equal(d.subclassChoice?.classKey, 'Guerrero', 'primero la del guerrero (nivel 3)');
});

test('espacios de conjuro de multiclase: Mago 3 + Clérigo 2 = lanzador 5 → 4/3/2', () => {
  const b = build('Mago', BASE, { multiclass: [{ class: 'Clerigo', level: 2 }] });
  const d = derive(b, 5);
  assert.equal(d.spellcasting.casterLevel, 5);
  assert.deepEqual(d.spellcasting.slots.map((s) => s.total), [4, 3, 2]);
  assert.equal(d.spellcasting.multiclassTable, true);
  // Cada clase con sus límites por su propio nivel
  const [mago, clerigo] = d.spellcasting.classes;
  assert.equal(mago.classKey, 'Mago');
  assert.equal(mago.limits.maxLevel, 2);
  assert.equal(clerigo.limits.maxLevel, 1);
  assert.equal(clerigo.ability, 'SAB');

  // Paladín y explorador cuentan la mitad redondeando hacia abajo (SRD 5.1)
  const pal = build('Paladin', { ...BASE, CAR: 12 }, { multiclass: [{ class: 'Mago', level: 1 }] });
  assert.deepEqual(derive(pal, 5).spellcasting.slots.map((s) => s.total), [4, 2], 'Paladín 4 (2) + Mago 1 (1) = 3');
  assert.deepEqual(S.combinedSlots([{ key: 'Paladin', level: 3 }, { key: 'Explorador', level: 3 }]).slots.map((s) => s.total), [3], '1 + 1 = 2');
  // Con una sola clase lanzadora se usa su propia tabla (Paladín 3 + Guerrero 2 → tabla de paladín 3)
  assert.deepEqual(S.combinedSlots([{ key: 'Paladin', level: 3 }, { key: 'Guerrero', level: 2 }]).slots.map((s) => s.total), [3]);
  // Tercio: Caballero sobrenatural cuenta un tercio (hacia abajo)
  assert.equal(S.combinedSlots([{ key: 'Guerrero', level: 7, subclass: 'caballero-sobrenatural' }, { key: 'Mago', level: 2 }]).casterLevel, 4);
  // Magia del pacto del brujo va aparte
  const bru = S.combinedSlots([{ key: 'Brujo', level: 2 }, { key: 'Mago', level: 3 }]);
  assert.deepEqual(bru.slots.map((s) => s.total), [4, 2]);
  assert.deepEqual(bru.pactSlots, [{ level: 1, total: 2 }]);
});

test('puntos de golpe: el máximo del dado solo en el nivel 1 de la clase inicial', () => {
  // CON 15 → +2
  const gm = derive(build('Guerrero', BASE, { multiclass: [{ class: 'Mago', level: 2 }] }), 3);
  assert.equal(gm.hp, (10 + 2) + 2 * (4 + 2)); // d10 máx + 2 niveles de mago (promedio 4)
  assert.equal(gm.hitDice, '1d10 + 2d6');
  assert.deepEqual(gm.hitDiceByType, [{ die: 10, count: 1 }, { die: 6, count: 2 }]);
  const mg = derive(build('Mago', BASE, { multiclass: [{ class: 'Guerrero', level: 2 }] }), 3);
  assert.equal(mg.hp, (6 + 2) + 2 * (6 + 2)); // d6 máx + 2 niveles de guerrero (promedio 6)
});

test('competencias limitadas al entrar como clase secundaria', () => {
  const d = derive(build('Mago', BASE, { multiclass: [{ class: 'Guerrero', level: 1 }] }), 2);
  assert.ok(d.proficiencies.armor.includes('media'));
  assert.ok(!d.proficiencies.armor.includes('pesada'), 'guerrero secundario no da armadura pesada');
  assert.ok(d.proficiencies.weapons.includes('armas marciales'));
});

test('Ataque adicional no se acumula entre clases', () => {
  const b = build('Guerrero', { ...BASE, CAR: 12 }, { multiclass: [{ class: 'Paladin', level: 5 }] });
  const d = derive(b, 10); // Guerrero 5 / Paladín 5
  assert.equal(d.attacksPerAction, 2);
  assert.equal(d.traits.class.filter((t) => /^Ataque adicional/.test(t.name)).length, 1);
  assert.equal(derive(b, 16).attacksPerAction, 3, 'Guerrero 11: tres ataques');
  assert.equal(S.attacksPerAction([{ key: 'Barbaro', level: 5 }, { key: 'Monje', level: 5 }]), 2);
});

test('Defensa sin armadura: vale la de la primera clase', () => {
  const b = build('Barbaro', { ...BASE, DES: 12, SAB: 14 }, { multiclass: [{ class: 'Monje', level: 1 }] });
  const d = derive(b, 2);
  assert.ok(d.armorClass.parts.some((p) => p.label === 'Constitución'));
  assert.equal(d.traits.class.filter((t) => /^Defensa sin armadura/.test(t.name)).length, 1);
});
