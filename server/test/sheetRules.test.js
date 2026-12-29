const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../lib/sheet/rules');
const C = require('../lib/sheet/catalog');
const r = require('../lib/characterRules');

const clone = (o) => JSON.parse(JSON.stringify(o));

// ─── Fichas legales de referencia ───
const mago = () => ({
  wizardVersion: 2,
  equipment: [{ item: 'Un baston', source: 'Clase' }, { item: 'Un libro de conjuros', source: 'Clase' }],
  build: {
    level: 1, race: 'Alto Elfo', class: 'Mago', background: 'Erudito',
    abilities: { method: 'standard', base: { FUE: 8, DES: 14, CON: 13, INT: 15, SAB: 12, CAR: 10 }, racial: {} },
    skills: { class: ['investigacion', 'medicina'], race: [], background: [], replacement: [], expertise: [] },
    subclass: null, fightingStyle: null,
    spells: {
      cantrips: ['fire-bolt', 'mage-hand', 'light'], racialCantrip: 'prestidigitation', known: [],
      spellbook: ['magic-missile', 'shield', 'sleep', 'detect-magic', 'find-familiar', 'mage-armor'],
      prepared: ['magic-missile', 'shield', 'sleep', 'mage-armor']
    }
  }
});

const clerigo = () => ({
  wizardVersion: 2,
  equipment: [{ item: 'Una maza' }, { item: 'Una cota de malla (si eres competente)' }, { item: 'Un escudo y un simbolo sagrado' }],
  build: {
    level: 1, race: 'Enano de las colinas', class: 'Clerigo', background: 'Acolito',
    abilities: { method: 'pointbuy', base: { FUE: 14, DES: 8, CON: 14, INT: 8, SAB: 15, CAR: 12 }, racial: {} },
    skills: { class: ['historia', 'medicina'], race: [], background: [], replacement: [], expertise: [] },
    subclass: 'vida', fightingStyle: null,
    spells: {
      cantrips: ['guidance', 'sacred-flame', 'spare-the-dying'], known: [], spellbook: [],
      prepared: ['bless', 'guiding-bolt', 'healing-word', 'shield-of-faith', 'command']
    }
  }
});

const brujo = () => ({
  build: {
    level: 1, race: 'Tiefling', class: 'Brujo', background: 'Criminal',
    abilities: { method: 'standard', base: { FUE: 8, DES: 14, CON: 13, INT: 10, SAB: 12, CAR: 15 }, racial: {} },
    skills: { class: ['arcanos', 'intimidacion'], race: [], background: [], replacement: [], expertise: [] },
    subclass: 'infernal', fightingStyle: null,
    spells: { cantrips: ['eldritch-blast', 'minor-illusion'], known: ['burning-hands', 'hellish-rebuke'], spellbook: [], prepared: [] }
  }
});

const picaro = () => ({
  build: {
    level: 1, race: 'Humano', class: 'Picaro', background: 'Criminal',
    abilities: { method: 'pointbuy', base: { FUE: 10, DES: 15, CON: 14, INT: 12, SAB: 10, CAR: 10 }, racial: {} },
    skills: { class: ['acrobacias', 'percepcion', 'juegoDeManos', 'investigacion'], race: [], background: [], replacement: [], expertise: ['sigilo', 'percepcion'] },
    subclass: null, fightingStyle: null,
    spells: { cantrips: [], known: [], spellbook: [], prepared: [] }
  }
});

const barbaro = () => ({
  equipment: [{ item: 'Una hacha a dos manos' }, { item: 'Un paquete de explorador y 4 jabalinas' }],
  build: {
    level: 1, race: 'Semiorco', class: 'Barbaro', background: 'Soldado',
    abilities: { method: 'standard', base: { FUE: 15, DES: 13, CON: 14, INT: 8, SAB: 12, CAR: 10 }, racial: {} },
    skills: { class: ['percepcion', 'supervivencia'], race: [], background: [], replacement: ['medicina'], expertise: [] },
    subclass: null, fightingStyle: null,
    spells: { cantrips: [], known: [], spellbook: [], prepared: [] }
  }
});

const legal = (sheet, extra = {}) => S.validateBuild(sheet, { mode: 'CRIPTA', ...extra });

test('fichas de referencia legales en modo Cripta', () => {
  for (const make of [mago, clerigo, brujo, picaro, barbaro]) assert.deepEqual(legal(make()), [], make.name);
});

// ─── Características ───
test('compra de puntos: 27 exactos vale, 28 no', () => {
  assert.equal(S.pointBuyCost(clerigo().build.abilities.base), 27);
  const s = clerigo();
  s.build.abilities.base.CAR = 13; // 28 puntos
  assert.match(legal(s).join(' '), /gastaste 28 de 27/);
});

test('compra de puntos: nada por encima de 15 ni por debajo de 8 antes de bonos', () => {
  const s = clerigo();
  s.build.abilities.base = { FUE: 16, DES: 8, CON: 8, INT: 8, SAB: 8, CAR: 8 };
  assert.match(legal(s).join(' '), /de 8 a 15/);
});

test('arreglo estándar: solo 15/14/13/12/10/8', () => {
  const s = mago();
  s.build.abilities.base.FUE = 15; // dos 15
  assert.match(legal(s).join(' '), /Arreglo estándar/);
});

test('4d6 no vale en Cripta pero sí en Libre', () => {
  const s = mago();
  s.build.abilities.method = 'roll';
  s.build.abilities.base = { FUE: 18, DES: 17, CON: 16, INT: 16, SAB: 9, CAR: 6 };
  assert.match(legal(s).join(' '), /no se tiran dados/);
  assert.deepEqual(S.validateBuild(s, { mode: 'LIBRE' }), []);
});

test('bonos raciales: parseo de los textos del asistente', () => {
  assert.deepEqual(S.parseRaceBonuses('+2Des/+1Int'), { fixed: { DES: 2, INT: 1 }, choices: [] });
  assert.deepEqual(S.parseRaceBonuses('+2/+1'), { fixed: {}, choices: [2, 1] });
  assert.deepEqual(S.parseRaceBonuses('+2Car/+1'), { fixed: { CAR: 2 }, choices: [1] });
  assert.deepEqual(S.parseRaceBonuses('+1 en dos caracteristicas'), { fixed: {}, choices: [1, 1] });
  assert.equal(Object.values(S.parseRaceBonuses('+1 en todo').fixed).length, 6);
});

test('bonos raciales a elección: distintos, completos y sin pisar los fijos', () => {
  const s = mago();
  s.build.race = 'Aasimar'; // +2/+1 a elección
  s.build.spells.racialCantrip = null;
  assert.match(legal(s).join(' '), /repartir los bonos raciales \+2, \+1/);
  s.build.abilities.racial = { CAR: 2, SAB: 1 };
  s.build.spells.prepared = ['magic-missile', 'shield', 'sleep']; // Int 15 sin bono: prepara 3
  assert.deepEqual(legal(s), []);
  s.build.abilities.racial = { CAR: 2, SAB: 2 };
  assert.match(legal(s).join(' '), /repartir/);

  const semi = mago();
  semi.build.race = 'Semielfo'; // +2Car fijo y +1 a elección
  semi.build.spells.racialCantrip = null;
  semi.build.skills.race = ['sigilo', 'percepcion'];
  semi.build.abilities.racial = { CAR: 1 };
  assert.match(legal(semi).join(' '), /bono fijo/);
});

// ─── Competencias ───
test('habilidades de clase: cantidad y lista', () => {
  const s = mago();
  s.build.skills.class = ['investigacion'];
  assert.match(legal(s).join(' '), /Habilidades de clase: elegí 2/);
  s.build.skills.class = ['investigacion', 'sigilo'];
  assert.match(legal(s).join(' '), /no están en su lista/);
});

test('habilidades: no se repiten; una competencia fija duplicada da un reemplazo', () => {
  const s = mago();
  s.build.skills.class = ['investigacion', 'historia']; // historia ya la da Erudito
  assert.match(legal(s).join(' '), /repetidas/);

  const b = barbaro(); // Semiorco y Soldado dan Intimidación los dos
  assert.equal(S.skillSources('Semiorco', 'Soldado', 'Barbaro').replacements, 1);
  b.build.skills.replacement = [];
  assert.match(legal(b).join(' '), /reemplazo: elegí 1/);
});

test('pericia del pícaro: dos habilidades en las que es competente', () => {
  const s = picaro();
  s.build.skills.expertise = ['sigilo'];
  assert.match(legal(s).join(' '), /Pericia: elegí 2/);
  s.build.skills.expertise = ['sigilo', 'arcanos'];
  assert.match(legal(s).join(' '), /solo en habilidades en las que seas competente/);
});

test('todas las razas y trasfondos del asistente se leen sin habilidades desconocidas', () => {
  for (const x of [...C.RACES, ...C.BACKGROUNDS]) assert.deepEqual(S.parseSkillGrant(x.skills).unknown, [], x.name);
});

// ─── Conjuros ───
test('límites de nivel 1 por clase', () => {
  const ab = { FUE: 10, DES: 10, CON: 10, INT: 16, SAB: 16, CAR: 16 };
  const lim = (k) => S.spellLimits(k, 1, ab);
  assert.deepEqual([lim('Bardo').cantrips, lim('Bardo').known], [2, 4]);
  assert.deepEqual([lim('Hechicero').cantrips, lim('Hechicero').known], [4, 2]);
  assert.deepEqual([lim('Brujo').cantrips, lim('Brujo').known], [2, 2]);
  assert.deepEqual([lim('Clerigo').cantrips, lim('Clerigo').prepared], [3, 4]);
  assert.deepEqual([lim('Druida').cantrips, lim('Druida').prepared], [2, 4]);
  assert.deepEqual([lim('Mago').cantrips, lim('Mago').spellbook, lim('Mago').prepared], [3, 6, 4]);
  assert.deepEqual([lim('Artifice').cantrips, lim('Artifice').prepared], [2, 3]);
  assert.equal(lim('Paladin').prepared, 0);
  assert.equal(lim('Guerrero').cantrips, 0);
});

test('demasiados trucos o conjuros se rechazan', () => {
  const s = mago();
  s.build.spells.cantrips.push('ray-of-frost');
  assert.match(legal(s).join(' '), /Trucos: elegiste 4 y el máximo es 3/);

  const c = clerigo();
  c.build.spells.prepared.push('sanctuary');
  assert.match(legal(c).join(' '), /preparados: elegiste 5 y el máximo es 4/);

  const w = brujo();
  w.build.spells.known.push('charm-person');
  assert.match(legal(w).join(' '), /conocidos: elegiste 3 y el máximo es 2/);
});

test('conjuros fuera de la lista de la clase se rechazan', () => {
  const s = mago();
  s.build.spells.cantrips[0] = 'sacred-flame'; // de clérigo
  assert.match(legal(s).join(' '), /no está en la lista de tu clase/);

  const s2 = mago();
  s2.build.spells.spellbook[0] = 'cure-wounds';
  assert.match(legal(s2).join(' '), /Libro de conjuros: hay alguno fuera/);

  const s3 = mago();
  s3.build.spells.spellbook[0] = 'conjuro-inventado';
  assert.match(legal(s3).join(' '), /fuera/);
});

test('un mago solo prepara conjuros de su libro', () => {
  const s = mago();
  s.build.spells.prepared = ['burning-hands'];
  assert.match(legal(s).join(' '), /solo prepara conjuros de su libro/);
});

test('subclases SRD: conjuros de dominio y lista ampliada', () => {
  // Bendición es de dominio: no cuenta para el límite de preparados.
  assert.deepEqual(legal(clerigo()), []);
  // Sin la lista ampliada del Infernal, Manos ardientes no es de brujo.
  const w = brujo();
  w.build.subclass = 'otra';
  w.build.subclassName = 'El Archifeérico';
  assert.match(legal(w).join(' '), /Conjuros conocidos: hay alguno fuera/);
});

test('el truco racial del alto elfo es obligatorio y de mago', () => {
  const s = mago();
  s.build.spells.racialCantrip = null;
  assert.match(legal(s).join(' '), /Tu raza te da un truco de mago/);
  s.build.spells.racialCantrip = 'guidance';
  assert.match(legal(s).join(' '), /lista de mago/);
});

test('un personaje sin magia no puede traer conjuros', () => {
  const p = picaro();
  p.build.spells.cantrips = ['fire-bolt'];
  assert.match(legal(p).join(' '), /Trucos: elegiste 1 y el máximo es 0/);
});

test('espacios de conjuro por tipo de lanzador', () => {
  const C2 = require('../lib/sheet/catalog');
  assert.deepEqual(S.spellSlots(C2.CLASSES.Mago.caster, 1).slots, [{ level: 1, total: 2 }]);
  assert.deepEqual(S.spellSlots(C2.CLASSES.Mago.caster, 3).slots.map((x) => x.total), [4, 2]);
  assert.deepEqual(S.spellSlots(C2.CLASSES.Paladin.caster, 1).slots, []);
  assert.deepEqual(S.spellSlots(C2.CLASSES.Paladin.caster, 5).slots.map((x) => x.total), [4, 2]);
  assert.deepEqual(S.spellSlots(C2.CLASSES.Brujo.caster, 3), { slots: [{ level: 2, total: 2 }], pact: true });
  assert.deepEqual(S.spellSlots(C2.CLASSES.Artifice.caster, 1).slots, [{ level: 1, total: 2 }]);
});

// ─── Otras reglas de entrada ───
test('Cripta: nivel 1, guerrero con estilo, clase y subclase coherentes', () => {
  const s = mago();
  s.build.level = 3;
  assert.match(legal(s).join(' '), /empieza en nivel 1/);

  const g = picaro();
  g.build.class = 'Guerrero';
  g.build.skills = { class: ['atletismo', 'percepcion'], race: [], background: [], replacement: [], expertise: [] };
  assert.match(legal(g).join(' '), /estilo de combate/);
  g.build.fightingStyle = 'defensa';
  assert.deepEqual(legal(g), []);

  const c = clerigo();
  c.build.subclass = 'draconico';
  assert.match(legal(c).join(' '), /Subclase inválida/);
});

test('una ficha sin build (asistente viejo) no es legal en Cripta', () => {
  assert.match(legal({ wizardVersion: 1, race: {} }).join(' '), /Creala de nuevo/);
});

test('validateCriptaSheet: la ficha tiene que coincidir con raza, clase y trasfondo del personaje', () => {
  assert.deepEqual(r.validateCriptaSheet(mago(), { race: 'Alto Elfo', class: 'Mago', background: 'Erudito' }), { ok: true });
  const bad = r.validateCriptaSheet(mago(), { race: 'Alto Elfo', class: 'Guerrero', background: 'Erudito' });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /^Ficha Cripta no válida: /);
  assert.ok(bad.errors.some((e) => /no coinciden/.test(e)));
  assert.equal(r.validateCriptaSheet(undefined).ok, false);
});

// ─── Valores derivados ───
test('ficha derivada del mago: atributos, salvaciones, PG, CA y conjuros', () => {
  const d = S.deriveSheet({ level: 1, sheet: mago() });
  const score = (k) => d.abilities.find((a) => a.key === k);
  assert.equal(score('DES').score, 16);
  assert.equal(score('INT').score, 16);
  assert.equal(score('INT').mod, 3);
  assert.equal(d.proficiencyBonus, 2);
  assert.equal(d.saves.find((x) => x.ability === 'INT').bonus, 5);
  assert.equal(d.saves.find((x) => x.ability === 'FUE').bonus, -1);
  assert.equal(d.skills.find((x) => x.key === 'percepcion').bonus, 3); // Sab +1, competente (raza)
  assert.equal(d.passivePerception, 13);
  assert.equal(d.hp, 7); // d6 + Con 1
  assert.equal(d.armorClass.ac, 13); // 10 + Des 3
  assert.equal(d.initiative, 3);
  assert.equal(d.spellcasting.dc, 13);
  assert.equal(d.spellcasting.attack, 5);
  assert.deepEqual(d.spellcasting.slots, [{ level: 1, total: 2 }]);
  assert.equal(d.spellcasting.byLevel[0].spells.length, 4); // 3 trucos + racial
  const bolt = d.spellActions.find((x) => x.id === 'fire-bolt');
  assert.deepEqual([bolt.toHit, bolt.damage], [5, '1d10']);
  assert.ok(d.attacks.some((a) => a.name === 'Bastón'));
  assert.ok(d.companionSuggestions.some((c) => c.kind === 'familiar'));
});

test('ficha derivada del clérigo de la Vida: armadura pesada, escudo y enano de las colinas', () => {
  const d = S.deriveSheet({ level: 1, sheet: clerigo() });
  assert.equal(d.armorClass.ac, 18); // cota de mallas 16 + escudo 2
  assert.equal(d.hp, 12); // d8 + Con 3 + dureza enana 1
  assert.ok(d.spellcasting.byLevel[1].spells.some((s) => s.id === 'bless' && s.always));
  const maza = d.attacks.find((a) => a.name === 'Maza');
  assert.deepEqual([maza.toHit, maza.damage], [4, '1d6+2']);
});

test('ficha derivada: defensa sin armadura del bárbaro y cantrips que escalan', () => {
  const d = S.deriveSheet({ level: 1, sheet: barbaro() });
  assert.equal(d.armorClass.ac, 13); // 10 + Des 1 + Con 2
  const hacha = d.attacks.find((a) => a.name === 'Hacha a dos manos');
  assert.deepEqual([hacha.toHit, hacha.damage], [5, '1d12+3']); // Fue 17
  assert.ok(d.attacks.some((a) => a.name === 'Jabalina'));
  const w = S.deriveSheet({ level: 5, sheet: brujo() });
  assert.equal(w.spellActions.find((x) => x.id === 'eldritch-blast').note, '2 rayos');
  assert.equal(S.deriveSheet({ level: 5, sheet: mago() }).spellActions.find((x) => x.id === 'fire-bolt').damage, '2d10');
});

test('la pericia duplica la competencia', () => {
  const d = S.deriveSheet({ level: 1, sheet: picaro() });
  assert.equal(d.skills.find((x) => x.key === 'sigilo').bonus, 3 + 4); // Des 16 → +3, pericia +4
});

test('ficha de una versión vieja: se marca como legacy', () => {
  assert.deepEqual(S.deriveSheet({ level: 1, sheet: { wizardVersion: 1 } }), { legacy: true });
});

// ─── Copia para la web ───
test('la copia de js/character/sheet está sincronizada con server/lib/sheet', () => {
  const src = path.join(__dirname, '..', 'lib', 'sheet');
  const dest = path.join(__dirname, '..', '..', 'js', 'character', 'sheet');
  for (const f of ['catalog.js', 'spells.js', 'spell-details.js', 'rules.js']) {
    assert.equal(fs.readFileSync(path.join(dest, f), 'utf8'), fs.readFileSync(path.join(src, f), 'utf8'),
      `${f} desincronizado: corré node server/scripts/sync-sheet.js`);
  }
});

test('peso del equipo inicial y capacidad de carga (SRD: FUE × 15, empujar × 30)', () => {
  assert.deepEqual(S.gearWeight('una daga'), { qty: 1, lb: 1 });
  assert.deepEqual(S.gearWeight('dos hachas de mano'), { qty: 2, lb: 2 });
  assert.deepEqual(S.gearWeight('20 flechas'), { qty: 20, lb: 0.05 });
  assert.deepEqual(S.gearWeight('Un paquete de explorador'), { qty: 1, lb: 59 });
  assert.deepEqual(S.gearWeight('Cota de mallas'), { qty: 1, lb: 55 });
  assert.equal(S.gearWeight('un objeto misterioso').lb, null);
  assert.deepEqual(S.carrying(15), { capacity: 225, pushDragLift: 450 });
});

// ─── CA que se suma sola ───
const guerrero = (equipment, extra = {}) => ({
  build: { wizardVersion: 2, race: 'Humano', class: 'Guerrero', background: 'Soldado', abilities: { method: 'standard', base: { FUE: 15, DES: 14, CON: 13, INT: 8, SAB: 12, CAR: 10 } } },
  equipment: equipment.map((item) => ({ item })), ...extra
});

test('CA automática: mejor armadura con competencia + escudo', () => {
  const d = S.deriveSheet({ level: 1, sheet: guerrero(['Cota de mallas', 'Escudo', 'Espada larga']) });
  assert.equal(d.armorClass.ac, 18); // 16 + escudo 2 (Destreza no suma en pesada)
  assert.equal(d.armorClass.auto, true);
  assert.deepEqual(d.armorClass.parts.map((p) => p.value), [16, 2]);
});

test('CA con equipado elegido, objetos de protección y conjuros activos', () => {
  const sheet = guerrero(['Cota de mallas', 'Escudo', 'Espada larga'], {
    items: [{ id: 'a1', name: 'Anillo de protección', category: 'equipo', protection: true, acBonus: 1 }],
    equipped: ['start:1', 'item:a1']
  });
  const d = S.deriveSheet({ level: 1, sheet }, { effects: ['shield-of-faith'] });
  // sin armadura 10 + Des 2 (Humano 14+1 → 15) + escudo 2 + anillo 1 + Escudo de fe 2
  assert.equal(d.armorClass.ac, 17);
  assert.equal(d.items.find((i) => i.key === 'start:0').equipped, false);
  // la espada no está equipada: no aparece como ataque
  assert.ok(!d.attacks.some((a) => a.name === 'Espada larga'));
});

test('Armadura de mago y armas propias con bonificador mágico', () => {
  const sheet = guerrero([], { items: [{ id: 'e1', name: 'Espada +1', category: 'arma', base: 'espadaLarga', magic: 1 }] });
  sheet.build.class = 'Mago';
  const d = S.deriveSheet({ level: 1, sheet }, { effects: ['mage-armor'] });
  assert.equal(d.armorClass.ac, 15); // 13 + Des 2
  const atk = d.attacks.find((a) => a.name === 'Espada +1');
  assert.ok(atk, 'el arma propia genera un ataque');
  assert.equal(atk.damage, '1d8+4'); // Fue 16 → +3, +1 mágica
});

test('narrativa, objetos propios y equipado: forma y límites', () => {
  assert.deepEqual(S.sheetExtrasErrors({ narrative: { historia: '# Hola', edad: '30' }, equipped: ['start:0'] }, 'LIBRE'), []);
  assert.ok(S.sheetExtrasErrors({ narrative: { hackeo: 'x' } }, 'LIBRE').length);
  assert.ok(S.sheetExtrasErrors({ narrative: { edad: 'x'.repeat(301) } }, 'LIBRE').length);
  assert.ok(S.sheetExtrasErrors({ equipped: [1] }, 'LIBRE').length);
  assert.ok(S.sheetExtrasErrors({ items: [{ id: 'a', name: 'Anillo' }] }, 'CRIPTA').length, 'en Cripta no se crean objetos');
  assert.deepEqual(S.sheetExtrasErrors({ items: [{ id: 'a', name: 'Anillo', qty: 2 }] }, 'LIBRE'), []);
  assert.ok(S.sheetExtrasErrors({ items: [{ id: 'a', name: 'Anillo', qty: 'muchos' }] }, 'LIBRE').length);
});

test('rasgos raciales del SRD con frases completas', () => {
  const sheet = guerrero([]);
  sheet.build.race = 'Semiorco';
  const names = S.deriveSheet({ level: 1, sheet }).traits.race.map((t) => t.name);
  for (const n of ['Visión en la oscuridad', 'Aguante incansable', 'Ataques salvajes', 'Idiomas']) assert.ok(names.includes(n), n);
});

test('rasgos por nivel y subclases (nivel 2+)', () => {
  const F = require('../lib/sheet/features');
  const R = require('../lib/sheet/rules');
  const ch = (level, subclass) => ({ level, race: 'Humano', class: 'Monje', background: 'Acolito', sheet: { build: {
    race: 'Humano', class: 'Monje', background: 'Acolito', subclass,
    abilities: { method: 'standard', base: { FUE: 10, DES: 15, CON: 14, INT: 8, SAB: 13, CAR: 10 }, racial: {} }, skills: {}, spells: {}, equipment: [] } } });
  const names = (d) => d.traits.class.map((t) => t.name);
  // nivel 1: sin rasgos extra; nivel 5: Ki, Desviar proyectiles, Ataque adicional…
  assert.ok(!names(R.deriveSheet(ch(1, null), {})).some((n) => /Ki \(nivel/.test(n)));
  const n5 = names(R.deriveSheet(ch(5, 'mano-abierta'), {}));
  assert.ok(n5.some((n) => /^Ki \(nivel 2\)/.test(n)) && n5.some((n) => /^Ataque adicional \(nivel 5\)/.test(n)));
  assert.ok(n5.some((n) => /Técnica de la mano abierta/.test(n)));
  assert.equal(R.deriveSheet(ch(5, 'mano-abierta'), {}).subclassChoice, null);
  // subclase pendiente a partir del nivel 3
  assert.equal(R.deriveSheet(ch(2, null), {}).subclassChoice, null);
  assert.equal(R.deriveSheet(ch(3, null), {}).subclassChoice.pending, true);
  // subclase de libro (solo nombre) y libros
  assert.equal(R.deriveSheet(ch(3, 'sombra'), {}).subclass, 'Camino de la Sombra');
  assert.ok(F.subclassesOf('Monje').some((s) => s.book === 'phb') && F.subclassesOf('Monje').some((s) => s.srd));
  assert.ok(Object.values(F.SUBCLASSES).every((s) => ['srd51', 'phb', 'xanathar', 'tasha', 'dmg', 'wildemount', 'gigantes'].includes(s.book)));
});
