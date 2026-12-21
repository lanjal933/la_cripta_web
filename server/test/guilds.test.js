const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

// Se sustituyen economía y auditoría por versiones en memoria antes de cargar el servicio.
const charged = [];
const stub = (rel, exports) => { const f = require.resolve(rel); require.cache[f] = { id: f, filename: f, loaded: true, exports }; };
stub('../lib/economy', { changeBlines: async (tx, o) => { charged.push(o); return { balance: 0 }; } });
stub('../lib/audit', { audit: async () => {} });

const G = require('../lib/guilds');
const svc = require('../lib/guildService');
const { HttpError } = require('../lib/httpError');

const banner = { pattern: 'cruz', emblem: 'lobo', colors: ['#112233', '#AABBCC'] };

// ───────── Reglas puras ─────────

test('bandera: valida diseño, emblema y 2 a 4 colores', () => {
  assert.deepEqual(G.validateBanner(banner).banner.colors, ['#112233', '#aabbcc']);
  assert.ok(G.validateBanner({ ...banner, pattern: 'x' }).error);
  assert.ok(G.validateBanner({ ...banner, emblem: 'x' }).error);
  assert.ok(G.validateBanner({ ...banner, colors: ['#112233'] }).error);
  assert.ok(G.validateBanner({ ...banner, colors: ['#1', '#2'] }).error);
  assert.ok(G.validateBanner({ ...banner, colors: ['#111111', '#222222', '#333333', '#444444', '#555555'] }).error);
  assert.ok(G.validateBanner(null).error);
});

test('nombre: largo y caracteres', () => {
  assert.equal(G.validateName('  Lobos   del Norte ').name, 'Lobos del Norte');
  assert.ok(G.validateName('ab').error);
  assert.ok(G.validateName('<script>').error);
});

test('mapa: cuadros válidos, mar y ciudades bloqueados', () => {
  assert.ok(G.isCell('a1') && G.isCell('J15'));
  assert.ok(!G.isCell('K1') && !G.isCell('A16') && !G.isCell('A0') && !G.isCell('A01'));
  assert.equal(G.terrainProblem('E8'), null);
  assert.ok(G.terrainProblem('A1'));      // mar
  assert.ok(G.terrainProblem('F5'));      // Mordicuis
  assert.ok(G.terrainProblem('Z9'));
});

test('H.O.: solo se muestra desde el nivel 5', () => {
  for (const level of [1, 2, 3, 4]) assert.equal(G.isRevealed({ level }), false);
  for (const level of [5, 6]) assert.equal(G.isRevealed({ level }), true);
});

test('H.O.: el nivel 6 depende de 2 patrons y si faltan baja a 5', () => {
  assert.equal(G.effectiveLevel(6, 2), 6);
  assert.equal(G.effectiveLevel(6, 1), 5);
  assert.equal(G.effectiveLevel(4, 0), 4);
  assert.equal(G.level6Bonus(1), 0);
  assert.equal(G.level6Bonus(2), 40);
  assert.equal(G.level6Bonus(4), 80);
  assert.equal(G.upgradeCost(1), 500);
  assert.equal(G.upgradeCost(4), 2000);
  assert.equal(G.upgradeCost(5), null); // el 6 no se compra
});

test('fundación: líder y colíder distintos y uno propio', () => {
  const own = new Set(['a']);
  assert.ok(G.validateFoundingPair({ leaderId: 'a', coLeaderId: 'a', ownedByCreator: own }));
  assert.ok(G.validateFoundingPair({ leaderId: 'b', coLeaderId: 'c', ownedByCreator: own }));
  assert.equal(G.validateFoundingPair({ leaderId: 'a', coLeaderId: 'c', ownedByCreator: own }), null);
  assert.ok(G.validateFoundingPair({ leaderId: '', coLeaderId: 'c', ownedByCreator: own }));
});

test('guerra: determinista con la misma semilla y distinta con otra', () => {
  const parts = [{ level: 5 }, { level: 6 }, { level: 7 }];
  const base = { participants: parts, hideout: { level: 5 }, defenderVault: 1000 };
  const a = G.resolveWar({ seed: 's1', ...base });
  const b = G.resolveWar({ seed: 's1', ...base });
  assert.deepEqual(a, b);
  assert.equal(a.rounds.length, 3);
  assert.ok(a.loot === 0 || a.loot === 100);
  const outcomes = new Set();
  for (let i = 0; i < 40; i += 1) outcomes.add(G.resolveWar({ seed: `x${i}`, participants: Array(10).fill({ level: 20 }), hideout: { level: 5 } }).outcome);
  assert.ok(outcomes.has('ATTACKER_WIN'));
});

test('guerra: el botín nunca pasa del tope', () => {
  for (let i = 0; i < 30; i += 1) {
    const r = G.resolveWar({ seed: `b${i}`, participants: Array(10).fill({ level: 20 }), hideout: { level: 1 }, defenderVault: 1000000 });
    assert.ok(r.loot <= G.cfg.war.lootCap);
  }
});

test('semana: clave estable', () => {
  assert.equal(G.weekKey(new Date('2026-12-21T12:00:00Z')), G.weekKey(new Date('2026-12-25T12:00:00Z')));
  assert.notEqual(G.weekKey(new Date('2026-12-21T12:00:00Z')), G.weekKey(new Date('2026-12-29T12:00:00Z')));
});

// ───────── Servicio con una base en memoria ─────────

function makeDb() {
  const db = { characters: [], guilds: [], members: [], invites: [], hideouts: [], wars: [], payments: [], units: [], seq: 0 };
  const id = (p) => `${p}${++db.seq}`;
  const match = (row, where = {}) => Object.entries(where).every(([k, v]) => {
    if (k === 'OR') return v.some((w) => match(row, w));
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if ('gt' in v) return row[k] > v.gt;
      if ('gte' in v) return row[k] >= v.gte;
      if ('in' in v) return v.in.includes(row[k]);
      if ('not' in v) return row[k] !== v.not;
      if ('equals' in v) return String(row[k]).toLowerCase() === String(v.equals).toLowerCase();
      return true; // filtros por relación: no se usan en estas pruebas
    }
    return row[k] === v;
  });
  const tx = {
    character: {
      findUnique: async ({ where }) => { const c = db.characters.find((x) => x.id === where.id); return c && { ...c, guildMember: db.members.find((m) => m.characterId === c.id) || null }; },
      findMany: async ({ where }) => db.characters.filter((c) => match(c, where))
    },
    guild: {
      findFirst: async ({ where }) => db.guilds.find((g) => match(g, where)) || null,
      findUnique: async ({ where }) => db.guilds.find((g) => g.id === where.id) || null,
      create: async ({ data }) => { const g = { id: id('g'), vault: 0, disbandedAt: null, ...data }; db.guilds.push(g); return g; },
      update: async ({ where, data }) => { const g = db.guilds.find((x) => x.id === where.id); for (const [k, v] of Object.entries(data)) g[k] = v && v.increment !== undefined ? g[k] + v.increment : v && v.decrement !== undefined ? g[k] - v.decrement : v; return g; },
      updateMany: async ({ where, data }) => { const g = db.guilds.find((x) => x.id === where.id && x.vault >= (where.vault?.gte || 0)); if (!g) return { count: 0 }; g.vault -= data.vault.decrement; return { count: 1 }; }
    },
    guildMember: {
      create: async ({ data }) => { const m = { id: id('m'), joinedAt: new Date(), ...data }; db.members.push(m); return m; },
      findFirst: async ({ where }) => {
        const m = db.members.find((x) => match(x, { guildId: where.guildId, rank: where.rank }) && (!where.character || db.characters.find((c) => c.id === x.characterId)?.ownerId === where.character.ownerId) && (!where.characterId || x.characterId === where.characterId));
        return m ? { ...m, character: db.characters.find((c) => c.id === m.characterId) } : null;
      },
      findMany: async ({ where }) => db.members.filter((m) => m.guildId === where.guildId).map((m) => ({ ...m, character: db.characters.find((c) => c.id === m.characterId) })),
      findUnique: async ({ where }) => db.members.find((m) => m.characterId === where.characterId) || null,
      count: async ({ where }) => db.members.filter((m) => m.guildId === where.guildId).length
    },
    guildInvite: {
      create: async ({ data }) => { const i = { id: id('i'), ...data }; db.invites.push(i); return i; },
      findUnique: async ({ where }) => { const i = db.invites.find((x) => x.id === where.id); return i && { ...i, character: db.characters.find((c) => c.id === i.characterId), guild: db.guilds.find((g) => g.id === i.guildId) }; },
      delete: async ({ where }) => { db.invites = db.invites.filter((i) => i.id !== where.id); },
      count: async ({ where }) => db.invites.filter((i) => i.guildId === where.guildId && i.expiresAt > new Date()).length,
      deleteMany: async ({ where }) => { db.invites = db.invites.filter((i) => !match(i, where)); }
    },
    guildPayment: { create: async ({ data }) => { db.payments.push(data); } },
    hideout: {
      findUnique: async ({ where, include }) => {
        const h = db.hideouts.find((x) => (where.guildId && x.guildId === where.guildId) || (where.mapCell && x.mapCell === where.mapCell) || (where.id && x.id === where.id));
        return h && (include ? { ...h, guild: db.guilds.find((g) => g.id === h.guildId) } : h);
      },
      findMany: async () => db.hideouts.map((h) => ({ ...h, guild: db.guilds.find((g) => g.id === h.guildId) })),
      create: async ({ data }) => { const h = { id: id('h'), shieldUntil: null, ...data }; db.hideouts.push(h); return h; },
      update: async ({ where, data }) => { const h = db.hideouts.find((x) => x.id === where.id); Object.assign(h, data); return h; }
    },
    hideoutUnit: { findMany: async () => db.units },
    guildWar: {
      findFirst: async ({ where }) => db.wars.find((w) => w.attackerGuildId === where.attackerGuildId && w.weekKey === where.weekKey) || null,
      create: async ({ data }) => { const w = { id: id('w'), ...data }; db.wars.push(w); return w; }
    }
  };
  tx.guildMember.findFirst = async ({ where }) => {
    const m = db.members.find((x) => (!where.guildId || x.guildId === where.guildId) && (!where.rank || (where.rank.in ? where.rank.in.includes(x.rank) : x.rank === where.rank))
      && (!where.character || db.characters.find((c) => c.id === x.characterId)?.ownerId === where.character.ownerId) && (!where.characterId || x.characterId === where.characterId));
    return m ? { ...m, character: db.characters.find((c) => c.id === m.characterId) } : null;
  };
  return { db, tx };
}
const char = (db, id, ownerId, extra = {}) => { const c = { id, ownerId, name: id, mode: 'CRIPTA', status: 'APROBADO', level: 5, ...extra }; db.characters.push(c); return c; };
const rejects = (p, status) => assert.rejects(p, (e) => e instanceof HttpError && (!status || e.status === status));

test('fundar: cobra 1000, hace líder y colíder y deja la invitación al personaje de otra cuenta', async () => {
  const { db, tx } = makeDb();
  char(db, 'yo1', 'u1'); char(db, 'yo2', 'u1'); char(db, 'otro', 'u2');
  charged.length = 0;
  const r = await svc.createGuild(tx, { userId: 'u1', name: 'Lobos', banner, leaderId: 'yo1', coLeaderId: 'otro', payerId: 'yo2', actorId: 'u1', source: 'WEB' });
  assert.equal(charged[0].amount, -1000);
  assert.equal(charged[0].characterId, 'yo2');
  assert.equal(db.members.length, 1);
  assert.deepEqual([db.members[0].characterId, db.members[0].rank], ['yo1', 'LEADER']);
  assert.deepEqual(r.invited.map((i) => [i.characterId, i.rank]), [['otro', 'COLEADER']]);
  // El otro acepta y queda de colíder.
  const out = await svc.acceptInvite(tx, { userId: 'u2', inviteId: db.invites[0].id, actorId: 'u2', source: 'WEB' });
  assert.equal(out.rank, 'COLEADER');
  assert.equal(db.members.length, 2);
});

test('fundar: rechaza nombre repetido, pareja inválida y personajes ya en un gremio', async () => {
  const { db, tx } = makeDb();
  char(db, 'a', 'u1'); char(db, 'b', 'u1'); char(db, 'x', 'u3'); char(db, 'y', 'u3');
  const base = { userId: 'u1', banner, payerId: 'a', actorId: 'u1', source: 'WEB' };
  await svc.createGuild(tx, { ...base, name: 'Lobos', leaderId: 'a', coLeaderId: 'b' });
  await rejects(svc.createGuild(tx, { ...base, name: 'lobos', leaderId: 'a', coLeaderId: 'b' }), 409);
  await rejects(svc.createGuild(tx, { ...base, name: 'Otro', leaderId: 'x', coLeaderId: 'y' }), 400); // ninguno es propio
  await rejects(svc.createGuild(tx, { ...base, name: 'Otro', leaderId: 'a', coLeaderId: 'a' }), 400);
});

async function guildWithHideoutLevel(level, extraMembers = 3) {
  const { db, tx } = makeDb();
  char(db, 'l', 'u1'); char(db, 'c', 'u1');
  await svc.createGuild(tx, { userId: 'u1', name: `Gremio ${db.seq}`, banner, leaderId: 'l', coLeaderId: 'c', payerId: 'l', actorId: 'u1', source: 'WEB' });
  const guild = db.guilds[0];
  for (let i = 0; i < extraMembers; i += 1) { char(db, `m${i}`, `um${i}`); db.members.push({ id: `mm${i}`, guildId: guild.id, characterId: `m${i}`, rank: 'MEMBER' }); }
  guild.vault = 100000;
  await svc.placeHideout(tx, { userId: 'u1', guildId: guild.id, cell: 'D8', actorId: 'u1', source: 'WEB' });
  for (let l = 1; l < level; l += 1) await svc.upgradeHideout(tx, { userId: 'u1', guildId: guild.id, actorId: 'u1', source: 'WEB' });
  return { db, tx, guild };
}

test('H.O.: cuadro ocupado, mar y ciudad dan error y no se revela quién lo ocupa', async () => {
  const { db, tx, guild } = await guildWithHideoutLevel(1);
  char(db, 'z1', 'u9'); char(db, 'z2', 'u9');
  await svc.createGuild(tx, { userId: 'u9', name: 'Rivales', banner, leaderId: 'z1', coLeaderId: 'z2', payerId: 'z1', actorId: 'u9', source: 'WEB' });
  const rival = db.guilds[1]; rival.vault = 5000;
  const place = (cell) => svc.placeHideout(tx, { userId: 'u9', guildId: rival.id, cell, actorId: 'u9', source: 'WEB' });
  const e1 = await place('D8').catch((e) => e); // ocupado por el otro gremio
  const e2 = await place('F5').catch((e) => e); // ciudad
  assert.equal(e1.status, 409); assert.equal(e1.message, e2.message);
  await rejects(place('A1'), 409);
  await rejects(place('ZZ'), 409);
  await place('E8');
  assert.equal(db.hideouts.length, 2);
  void guild;
});

test('H.O.: costos salen de la bóveda y no alcanza si está vacía', async () => {
  const { db, tx } = makeDb();
  char(db, 'l', 'u1'); char(db, 'c', 'u1');
  await svc.createGuild(tx, { userId: 'u1', name: 'Pobres', banner, leaderId: 'l', coLeaderId: 'c', payerId: 'l', actorId: 'u1', source: 'WEB' });
  await rejects(svc.placeHideout(tx, { userId: 'u1', guildId: db.guilds[0].id, cell: 'D8', actorId: 'u1', source: 'WEB' }), 409);
  db.guilds[0].vault = 2500;
  await svc.placeHideout(tx, { userId: 'u1', guildId: db.guilds[0].id, cell: 'D8', actorId: 'u1', source: 'WEB' });
  assert.equal(db.guilds[0].vault, 500);
});

test('mapa: el H.O. no aparece hasta el nivel 5 (salvo para su propio gremio)', async () => {
  for (const level of [1, 4]) {
    const { tx } = await guildWithHideoutLevel(level);
    assert.equal((await svc.mapView(tx, { userId: null })).hideouts.length, 0, `nivel ${level} oculto`);
    assert.equal((await svc.mapView(tx, { userId: 'u9' })).hideouts.length, 0);
    const own = await svc.mapView(tx, { userId: 'u1' });
    assert.equal(own.hideouts.length, 1);
    assert.equal(own.hideouts[0].own, true);
  }
  const { tx } = await guildWithHideoutLevel(5);
  const m = await svc.mapView(tx, { userId: null });
  assert.equal(m.hideouts.length, 1);
  assert.equal(m.hideouts[0].cell, 'D8');
  assert.ok(m.blocked.includes('A1') && m.blocked.includes('F5'));
});

test('nivel 6: se rechaza sin 2 patrons Esmeralda', async () => {
  const { tx, guild } = await guildWithHideoutLevel(5);
  await rejects(svc.upgradeHideout(tx, { userId: 'u1', guildId: guild.id, actorId: 'u1', source: 'WEB' }), 409);
});

test('guerra: solo contra H.O. a la vista, una por semana, con escudo y botín', async () => {
  const atk = await guildWithHideoutLevel(2);
  const { db, tx } = atk;
  char(db, 'e1', 'u7'); char(db, 'e2', 'u7');
  await svc.createGuild(tx, { userId: 'u7', name: 'Defensores', banner, leaderId: 'e1', coLeaderId: 'e2', payerId: 'e1', actorId: 'u7', source: 'WEB' });
  const def = db.guilds[1]; def.vault = 100000;
  await svc.placeHideout(tx, { userId: 'u7', guildId: def.id, cell: 'E9', actorId: 'u7', source: 'WEB' });
  const target = db.hideouts[1];
  const war = (extra = {}) => svc.declareWar(tx, { userId: 'u1', guildId: atk.guild.id, defenderHideoutId: target.id, participantIds: ['l', 'c', 'm0'], actorId: 'u1', source: 'WEB', ...extra });

  await rejects(war(), 404); // nivel 1: oculto, no se puede atacar
  for (let l = 1; l < 5; l += 1) await svc.upgradeHideout(tx, { userId: 'u7', guildId: def.id, actorId: 'u7', source: 'WEB' });
  await rejects(war({ participantIds: ['nadie'] }), 400);
  await rejects(war({ participantIds: [] }), 400);
  const out = await war({ generalId: 'l' });
  assert.ok(['ATTACKER_WIN', 'DEFENDER_WIN'].includes(out.outcome));
  assert.equal(out.rounds.length, 3);
  assert.ok(target.shieldUntil > new Date());
  await rejects(war(), 409); // ya declaró esta semana (y el escudo)
});

test('guerra: sin H.O. propio o con muy pocos miembros no se puede declarar', async () => {
  const { db, tx } = makeDb();
  char(db, 'l', 'u1'); char(db, 'c', 'u1');
  await svc.createGuild(tx, { userId: 'u1', name: 'Chicos', banner, leaderId: 'l', coLeaderId: 'c', payerId: 'l', actorId: 'u1', source: 'WEB' });
  await rejects(svc.declareWar(tx, { userId: 'u1', guildId: db.guilds[0].id, defenderHideoutId: 'x', participantIds: ['l'], actorId: 'u1', source: 'WEB' }), 409);
  db.guilds[0].vault = 5000;
  await svc.placeHideout(tx, { userId: 'u1', guildId: db.guilds[0].id, cell: 'D8', actorId: 'u1', source: 'WEB' });
  await rejects(svc.declareWar(tx, { userId: 'u1', guildId: db.guilds[0].id, defenderHideoutId: 'x', participantIds: ['l'], actorId: 'u1', source: 'WEB' }), 409); // nivel 1 y 2 miembros
});

test('invitar: respeta el cupo de 20 y que no estén ya en otro gremio', async () => {
  const { db, tx } = makeDb();
  char(db, 'l', 'u1'); char(db, 'c', 'u1');
  await svc.createGuild(tx, { userId: 'u1', name: 'Grandes', banner, leaderId: 'l', coLeaderId: 'c', payerId: 'l', actorId: 'u1', source: 'WEB' });
  const g = db.guilds[0];
  for (let i = 0; i < 18; i += 1) { char(db, `n${i}`, `un${i}`); await svc.invite(tx, { userId: 'u1', guildId: g.id, characterId: `n${i}`, actorId: 'u1', source: 'WEB' }); }
  char(db, 'extra', 'ux');
  await rejects(svc.invite(tx, { userId: 'u1', guildId: g.id, characterId: 'extra', actorId: 'u1', source: 'WEB' }), 409);
  await rejects(svc.invite(tx, { userId: 'ux', guildId: g.id, characterId: 'extra', actorId: 'ux', source: 'WEB' }), 403);
});

test('bandera: el primer cambio es gratis y los siguientes salen de la bóveda', async () => {
  const { db, tx } = makeDb();
  char(db, 'l', 'u1'); char(db, 'c', 'u1');
  await svc.createGuild(tx, { userId: 'u1', name: 'Colores', banner, leaderId: 'l', coLeaderId: 'c', payerId: 'l', actorId: 'u1', source: 'WEB' });
  const g = db.guilds[0];
  const next = { pattern: 'mitad', emblem: 'sol', colors: ['#ff0000', '#00ff00', '#0000ff'] };
  assert.equal((await svc.updateBanner(tx, { userId: 'u1', guildId: g.id, banner: next, actorId: 'u1', source: 'WEB' })).cost, 0);
  await rejects(svc.updateBanner(tx, { userId: 'u1', guildId: g.id, banner: banner, actorId: 'u1', source: 'WEB' }), 409);
  g.vault = 150;
  assert.equal((await svc.updateBanner(tx, { userId: 'u1', guildId: g.id, banner: banner, actorId: 'u1', source: 'WEB' })).cost, 100);
  assert.equal(g.vault, 50);
});
