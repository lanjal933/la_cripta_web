const { test } = require('node:test');
const assert = require('node:assert/strict');
const r = require('../lib/characterRules');

const player = { id: 'u1', role: 'PLAYER' };
const other = { id: 'u2', role: 'PLAYER' };
const dm = { id: 'dm', role: 'DM' };
const admin = { id: 'adm', role: 'ADMIN' };
const char = (over = {}) => ({ ownerId: 'u1', mode: 'CRIPTA', status: 'BORRADOR', sheet: {}, ...over });

// ─── DNI ───
test('DNI Cripta: formato CR-XXXXXX sin caracteres ambiguos', () => {
  for (let i = 0; i < 2000; i++) {
    const id = r.generateShortId();
    assert.match(id, r.SHORT_ID_RE);
    assert.doesNotMatch(id.slice(3), /[01OIL]/);
  }
});

// ─── XP ───
test('tabla del servidor: XP y fichas semanales para subir', () => {
  assert.equal(r.PROGRESSION.length, 12);
  assert.equal(r.MAX_SERVER_LEVEL, 12);
  assert.deepEqual(r.levelUpStatus({ level: 1, xp: 0, weeklyTokens: 0 }).missingXp, 1);
  assert.equal(r.levelUpStatus({ level: 1, xp: 1, weeklyTokens: 0 }).ok, true);
  const four = r.levelUpStatus({ level: 3, xp: 7, weeklyTokens: 0 });
  assert.equal(four.ok, false);
  assert.equal(four.missingTokens, 1);
  assert.match(four.reason, /nivel 4 te falta 1 ficha semanal/);
  assert.equal(r.levelUpStatus({ level: 11, xp: 100, weeklyTokens: 3 }).ok, true);
  assert.equal(r.levelUpStatus({ level: 12, xp: 999, weeklyTokens: 99 }).ok, false);
  assert.equal(r.tierOf(5), 'III');
});

test('semana del loot semanal (lunes 00:00 de Argentina)', () => {
  // Domingo 23:59 ART = lunes 02:59 UTC → todavía es la semana anterior
  assert.equal(r.lootWeek(new Date('2026-12-07T02:59:00Z')), '2026-W49');
  assert.equal(r.lootWeek(new Date('2026-12-07T03:00:00Z')), '2026-W50');
  assert.equal(r.lootWeek(new Date('2027-01-01T12:00:00Z')), '2026-W53');
  assert.equal(r.nextLootReset(new Date('2026-12-04T12:00:00Z')).toISOString(), '2026-12-07T03:00:00.000Z');
});

test('elegir (a) o (b) del equipo inicial', () => {
  const before = [{ item: 'Una daga', source: 'Clase' }, { item: 'A elegir entre: (a) una espada corta o (b) un estoque.', source: 'Clase' }];
  assert.equal(r.validateEquipmentPick(before, [before[0], { item: 'Un estoque', source: 'Clase' }]).ok, true);
  assert.equal(r.validateEquipmentPick(before, [before[0], { item: 'Una espada larga +3', source: 'Clase' }]).ok, false);
  assert.equal(r.validateEquipmentPick(before, [{ item: 'Un hacha', source: 'Clase' }, before[1]]).ok, false);
  assert.equal(r.validateEquipmentPick(before, [before[0]]).ok, false);
});

// ─── Transiciones ───
test('el dueño envía a aprobación un borrador Cripta', () => {
  assert.deepEqual(r.checkTransition('submit', char(), player), { ok: true, to: 'PENDIENTE' });
});

test('una copia SIN_APROBAR también puede enviarse', () => {
  assert.equal(r.checkTransition('submit', char({ status: 'SIN_APROBAR' }), player).ok, true);
});

test('otro jugador no puede enviar mi personaje', () => {
  assert.equal(r.checkTransition('submit', char(), other).status, 403);
});

test('personaje LIBRE no pasa por aprobación', () => {
  assert.equal(r.checkTransition('submit', char({ mode: 'LIBRE' }), player).status, 400);
});

test('un jugador no puede aprobar', () => {
  assert.equal(r.checkTransition('approve', char({ status: 'PENDIENTE' }), player).status, 403);
});

test('un DM aprueba un pendiente ajeno', () => {
  assert.deepEqual(r.checkTransition('approve', char({ status: 'PENDIENTE' }), dm), { ok: true, to: 'APROBADO' });
});

test('un DM no aprueba su propio personaje; un admin sí', () => {
  assert.equal(r.checkTransition('approve', char({ ownerId: 'dm', status: 'PENDIENTE' }), dm).status, 403);
  assert.equal(r.checkTransition('approve', char({ ownerId: 'adm', status: 'PENDIENTE' }), admin).ok, true);
});

test('no se aprueba algo que no está pendiente (doble aprobación)', () => {
  assert.equal(r.checkTransition('approve', char({ status: 'APROBADO' }), dm).status, 409);
  assert.equal(r.checkTransition('approve', char({ status: 'BORRADOR' }), dm).status, 409);
});

test('rechazar exige motivo', () => {
  const c = char({ status: 'PENDIENTE' });
  assert.equal(r.checkTransition('reject', c, dm).status, 400);
  assert.equal(r.checkTransition('reject', c, dm, 'ok').status, 400);
  assert.deepEqual(r.checkTransition('reject', c, dm, 'Falta trasfondo'), { ok: true, to: 'BORRADOR' });
});

test('suspender: solo admin y con motivo', () => {
  const c = char({ status: 'APROBADO' });
  assert.equal(r.checkTransition('suspend', c, dm, 'Trampa').status, 403);
  assert.equal(r.checkTransition('suspend', c, admin).status, 400);
  assert.deepEqual(r.checkTransition('suspend', c, admin, 'Trampa en mercado'), { ok: true, to: 'SUSPENDIDO' });
});

test('archivar: dueño o admin, no un DM cualquiera', () => {
  const c = char({ status: 'APROBADO' });
  assert.equal(r.checkTransition('archive', c, player).ok, true);
  assert.equal(r.checkTransition('archive', c, admin).ok, true);
  assert.equal(r.checkTransition('archive', c, dm).status, 403);
});

test('desarchivar vuelve a BORRADOR, no recupera la aprobación', () => {
  assert.deepEqual(r.checkTransition('unarchive', char({ status: 'ARCHIVADO' }), player), { ok: true, to: 'BORRADOR' });
});

test('acción desconocida', () => {
  assert.equal(r.checkTransition('hack', char(), admin).status, 400);
});

// ─── Edición ───
test('Cripta en borrador: el dueño edita la ficha pero no nivel ni XP', () => {
  const { fields } = r.editableFields(char(), player);
  assert.ok(fields.includes('sheet'));
  assert.ok(!fields.includes('xp'));
  assert.ok(!fields.includes('level'));
});

test('Cripta en revisión: el dueño puede seguir editando (recomendaciones del DM)', () => {
  const e = r.editableFields(char({ status: 'PENDIENTE' }), player);
  assert.ok(e.fields.includes('sheet'));
  assert.equal(e.narrativeOnly, false);
  assert.ok(!e.fields.includes('level'));
});

test('Cripta suspendido: bloqueado para el dueño', () => {
  assert.deepEqual(r.editableFields(char({ status: 'SUSPENDIDO' }), player).fields, []);
});

test('Cripta aprobado: solo retrato y narrativa', () => {
  const e = r.editableFields(char({ status: 'APROBADO' }), player);
  assert.deepEqual(e.fields, ['portrait', 'sheet']);
  assert.equal(e.narrativeOnly, true);
});

test('LIBRE: el dueño edita todo, incluida la progresión', () => {
  const { fields } = r.editableFields(char({ mode: 'LIBRE', status: 'SIN_APROBAR' }), player);
  assert.ok(fields.includes('xp') && fields.includes('level'));
});

test('nadie edita una ficha ajena salvo admin', () => {
  assert.deepEqual(r.editableFields(char(), other).fields, []);
  assert.deepEqual(r.editableFields(char(), dm).fields, []);
  assert.ok(r.editableFields(char({ status: 'APROBADO' }), admin).fields.includes('xp'));
});

test('archivado: ni el admin edita', () => {
  assert.deepEqual(r.editableFields(char({ status: 'ARCHIVADO' }), admin).fields, []);
});

// ─── Validación ───
test('pickValid rechaza campos no permitidos (oro/XP en Cripta)', () => {
  const res = r.pickValid({ name: 'Aria', xp: 99999 }, ['name', 'sheet']);
  assert.equal(res.ok, false);
  assert.match(res.error, /xp/);
});

test('pickValid ignora campos desconocidos y recorta texto', () => {
  const res = r.pickValid({ name: '  Aria  ', ownerId: 'hack', status: 'APROBADO' }, ['name']);
  assert.deepEqual(res, { ok: true, data: { name: 'Aria' } });
});

test('pickValid valida tipos y límites', () => {
  assert.equal(r.pickValid({ level: 21 }, ['level']).ok, false);
  assert.equal(r.pickValid({ level: 2.5 }, ['level']).ok, false);
  assert.equal(r.pickValid({ name: '' }, ['name']).ok, false);
  assert.equal(r.pickValid({ sheet: [] }, ['sheet']).ok, false);
  assert.equal(r.pickValid({ portrait: 'javascript:alert(1)' }, ['portrait']).ok, false);
  assert.equal(r.pickValid({ portrait: 'https://cdn.example/a.png' }, ['portrait']).ok, true);
  assert.equal(r.pickValid({ sheet: { x: 'a'.repeat(70000) } }, ['sheet']).ok, false);
  assert.equal(r.pickValid(null, ['name']).ok, false);
});

test('explorador: estilo de combate y rasgos opcionales', () => {
  const S = require('../lib/sheet/rules');
  const build = { race: 'Enano', class: 'Explorador', abilities: { base: { FUE: 10, DES: 12, CON: 14, INT: 8, SAB: 16, CAR: 10 } }, skills: { class: ['percepcion'] } };
  assert.equal(S.classOptions(build, 1, null).styles.length, 0);
  assert.ok(S.classOptions(build, 2, null).styles.some((x) => x.id === 'druidico'));
  assert.ok(!S.classOptions(build, 2, new Set()).styles.some((x) => x.id === 'druidico'));
  const bad = S.applyClassOptions(build, 6, { fightingStyle: 'druidico', styleCantrips: ['shillelagh'] }, null, false);
  assert.ok(bad.error);
  const ok = S.applyClassOptions(build, 6, { fightingStyle: 'druidico', styleCantrips: ['shillelagh', 'druidcraft'], optional: ['exploradorDiestro'], canny: 'percepcion' }, null, false);
  assert.equal(ok.error, undefined);
  const d = S.deriveSheet({ level: 6, sheet: { build: ok.build, equipment: [{ item: 'Un bastón' }] } });
  const staff = d.attacks.find((a) => a.name === 'Bastón (Shillelagh)');
  assert.equal(staff.ability, 'SAB');
  assert.ok(d.skills.find((x) => x.key === 'percepcion').expert);
  assert.ok(!d.traits.class.some((t) => t.name.startsWith('Explorador nato')));
  // Cripta ya aprobada: no cambia lo elegido
  assert.equal(S.applyClassOptions(ok.build, 6, { fightingStyle: 'defensa' }, null, true).build.fightingStyle, 'druidico');
});

test('modo libre: XP de la tabla normal, acotada a los niveles 1-20', () => {
  assert.equal(r.libreXpFor(1), 0);
  assert.equal(r.libreXpFor(5), 6500);
  assert.equal(r.libreXpFor(20), 355000);
  assert.equal(r.libreXpFor(99), 355000);
  assert.equal(r.LIBRE_XP.length, 20);
});
