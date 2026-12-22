// Mesa virtual · Etapa 3: combate por turnos (encuentro, iniciativa, turnos, aprobación del DM, condiciones).
// Se monta sobre el router de campañas (routes/campaigns.js), que le pasa sus ayudantes.
'use strict';

const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const T = require('../lib/sheet/table');
const C = require('../lib/vttCombat');
const { HttpError } = require('../lib/httpError');
const F = require('../lib/creatures/format');
const CR = require('../lib/creatures/rolls');

const UNKNOWN = 'Participante no identificado';
const LIVE = { in: ['PREPARANDO', 'ACTIVO'] };
// Un combate guardado para después es un PREPARANDO con ronda -1: no está en la mesa ni lo ven los jugadores.
const SAVED = -1;
const PARTS = { combatants: { where: { removedAt: null }, orderBy: { order: 'asc' } } };

module.exports = function mountCombat(router, h) {
  const { handle, access, loadLink, card, LINK_SELECT, saveState, emitRoll, presentRoll, str, rng, cleanConditions, criptaMode, auditCriptaRoll } = h;

  const combatChanged = (req, c) => h.io(req)?.to(`campaign:${c.id}`).emit('combat:update', { campaign: c.shortId });

  async function live(c) {
    return prisma.encounter.findFirst({
      where: { campaignId: c.id, status: LIVE, round: { gte: 0 } },
      include: PARTS,
      orderBy: { createdAt: 'desc' }
    });
  }
  async function mustSaved(c, id) {
    const enc = await prisma.encounter.findFirst({ where: { id: String(id), campaignId: c.id, status: 'PREPARANDO', round: SAVED }, include: PARTS });
    if (!enc) throw new HttpError(404, 'Ese combate guardado ya no está.');
    return enc;
  }
  /** El combate sobre el que se agrega o saca gente: el guardado que se indique o el de la mesa. */
  const target = (c, id) => (id ? mustSaved(c, id) : mustLive(c));
  async function savedList(c) {
    const rows = await prisma.encounter.findMany({ where: { campaignId: c.id, status: 'PREPARANDO', round: SAVED }, include: PARTS, orderBy: { createdAt: 'asc' } });
    return rows.map((e) => ({ id: e.id, name: e.name, combatants: e.combatants.map((x) => ({ id: x.id, name: x.name, kind: x.kind, linkId: x.campaignCharacterId, hp: x.state?.hpMax || null })) }));
  }
  async function mustLive(c) {
    const enc = await live(c);
    if (!enc) throw new HttpError(404, 'No hay un combate en preparación ni en curso.');
    return enc;
  }
  function combatantOf(enc, id) {
    const cb = enc.combatants.find((x) => x.id === String(id));
    if (!cb) throw new HttpError(404, 'Ese participante no está en el combate.');
    return cb;
  }

  /** Tarjetas de los PJ del encuentro, por linkId. */
  async function cardsFor(enc, viewer) {
    const ids = enc.combatants.filter((x) => x.campaignCharacterId).map((x) => x.campaignCharacterId);
    if (!ids.length) return new Map();
    const links = await prisma.campaignCharacter.findMany({ where: { id: { in: ids } }, select: LINK_SELECT });
    return new Map(links.map((l) => [l.id, { link: l, card: T.redactCard(card(l, viewer), viewer) }]));
  }

  /** Registro en el historial de la mesa (sin dados). */
  async function logEvent(req, c, label, { visibility = 'PUBLICA', extra = {}, tx = prisma } = {}) {
    const row = await tx.diceRoll.create({
      data: { campaignId: c.id, userId: req.user.id, formula: '', terms: [], total: 0, visibility, label: label.slice(0, 120), context: { kind: 'evento', ...extra } },
      include: { user: { select: { username: true } } }
    });
    return presentRoll(row);
  }
  const emitAll = async (req, c, rows) => { for (const r of rows) await emitRoll(req, c, r); };

  /** Nombre que ve el público (los ocultos, según la campaña). */
  const publicName = (cb, settings) => (cb.hidden ? (settings.hiddenMode === 'oculto' ? null : UNKNOWN) : cb.name);

  // ─────────────── Vista ───────────────

  async function present(enc, ctx, userId) {
    const viewer = { userId, isDm: ctx.isDm, settings: ctx.settings };
    const cards = await cardsFor(enc, viewer);
    const s = ctx.settings;
    const list = [];
    let currentHidden = false;
    for (const cb of enc.combatants) {
      const pc = cb.campaignCharacterId ? cards.get(cb.campaignCharacterId) : null;
      const mine = !!pc && pc.link.userId === userId;
      const current = enc.status === 'ACTIVO' && enc.currentId === cb.id;
      const st = cb.state || {};
      const turn = C.turnOf(st.turn);
      if (!ctx.isDm && cb.hidden && s.hiddenMode === 'oculto') { if (current) currentHidden = true; continue; }
      const anon = !ctx.isDm && cb.hidden;
      const initVisible = ctx.isDm || mine || (cb.kind === 'PJ' ? s.pcInitiative === 'PUBLICA' : (!cb.hidden && s.creatureInitiative === 'PUBLICA'));
      const row = {
        id: cb.id, kind: cb.kind, current, mine, order: cb.order,
        name: anon ? UNKNOWN : cb.name,
        hidden: ctx.isDm ? cb.hidden : undefined, unknown: anon,
        linkId: pc ? pc.link.id : null,
        portrait: pc ? pc.card.character.portrait : null,
        player: pc ? pc.card.player : null,
        initiative: initVisible ? cb.initiative : null,
        rolled: cb.initiative != null,
        initRoll: initVisible ? cb.initRoll : null,
        initMod: ctx.isDm || mine ? cb.initMod : undefined,
        turn: ctx.isDm || mine || current ? turn : undefined
      };
      if (pc) {
        if (!pc.card.hp.hidden) row.hp = { current: pc.card.hp.current, max: pc.card.hp.max, temp: pc.card.hp.temp };
        row.life = pc.card.hp.band ? { id: pc.card.life.id, label: pc.card.hp.band } : pc.card.life;
        row.conditions = pc.card.conditions;
        row.ac = pc.card.character.ac;
        row.speed = pc.card.character.speed || 30;
      } else {
        const cs = C.creatureState(st);
        row.data = ctx.isDm ? cb.data : undefined;
        row.speed = Number(cb.data?.speed) || 30;
        if (ctx.isDm) { row.hp = { current: cs.hp, max: cs.hpMax, temp: cs.temp }; row.ac = cs.ac; row.creatureRef = cb.creatureRef; }
        else if (!anon && s.creatureLife === 'numeros') row.hp = { current: cs.hp, max: cs.hpMax, temp: cs.temp };
        row.life = anon || s.creatureLife === 'oculta' ? null : { id: cs.hp > 0 ? 'vivo' : 'caido', label: C.lifeBand(cs.hp, cs.hpMax) };
        row.conditions = anon ? [] : cs.conditions.map((x) => ({ ...x, name: T.CONDITIONS[x.id] || x.name || x.id }));
      }
      row.warnings = row.conditions ? T.conditionWarnings(row.conditions) : [];
      list.push(row);
    }
    const actions = await prisma.turnAction.findMany({
      where: { encounterId: enc.id, ...(ctx.isDm ? { status: { in: ['PENDIENTE', 'CORREGIR'] } } : { userId }) },
      include: { user: { select: { username: true } }, combatant: { select: { name: true } } },
      orderBy: { createdAt: 'desc' }, take: 30
    });
    const out = {
      id: enc.id, name: enc.name, status: enc.status, round: enc.round, currentId: enc.currentId, currentHidden,
      tiebreak: enc.tiebreak, combatants: list,
      actions: actions.map((a) => ({
        id: a.id, status: a.status, category: a.category, label: a.label, round: a.round, player: a.user.username,
        character: a.combatant.name, payload: a.payload, dmNote: a.dmNote, at: a.createdAt, reviewedAt: a.reviewedAt
      }))
    };
    if (ctx.isDm) {
      const inIt = new Set(enc.combatants.map((x) => x.campaignCharacterId).filter(Boolean));
      const links = await prisma.campaignCharacter.findMany({ where: { campaignId: ctx.c.id, status: 'APROBADO' }, select: { id: true, character: { select: { name: true } }, user: { select: { username: true } } } });
      out.available = links.filter((l) => !inIt.has(l.id)).map((l) => ({ linkId: l.id, name: l.character.name, player: l.user.username }));
    }
    return out;
  }

  const options = () => ({ conditions: T.CONDITIONS, effects: T.CONDITION_EFFECTS, removals: T.REMOVALS, settings: T.COMBAT_OPTIONS });

  router.get('/:ref/combat', handle(async (req, res) => {
    const ctx = await access(req);
    const enc = await live(ctx.c);
    res.json({ combat: enc ? await present(enc, ctx, req.user.id) : null, isDm: ctx.isDm, settings: ctx.settings, options: options(), saved: ctx.isDm ? await savedList(ctx.c) : [] });
  }));

  async function reply(req, res, ctx, status = 200) {
    combatChanged(req, ctx.c);
    const enc = await live(ctx.c);
    res.status(status).json({ combat: enc ? await present(enc, ctx, req.user.id) : null });
  }

  // ─────────────── Preparación ───────────────

  router.post('/:ref/combat', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const draft = !!req.body?.draft;
    if (!draft && await live(ctx.c)) throw new HttpError(409, 'Ya hay un combate abierto: terminalo antes de empezar otro.');
    const name = str(req.body?.name, 80) || 'Combate';
    // Entran todos los aprobados. Si un jugador marcó uno «en uso», de ese jugador entra solo ese.
    const all = await prisma.campaignCharacter.findMany({ where: { campaignId: ctx.c.id, status: 'APROBADO' }, select: LINK_SELECT, orderBy: { createdAt: 'asc' } });
    const chose = new Set(all.filter((l) => l.active).map((l) => l.userId));
    const links = all.filter((l) => l.active || (!req.body?.onlyActive && !chose.has(l.userId)));
    // rollAll: «Iniciar combate» tira la iniciativa de todos los personajes de una vez (los turnos siguen sin activarse).
    const rollAll = !!req.body?.rollAll && !draft;
    let savedId = null;
    const rolls = [];
    await prisma.$transaction(async (tx) => {
      const enc = await tx.encounter.create({ data: { campaignId: ctx.c.id, name, tiebreak: ctx.settings.tiebreak, createdById: req.user.id, ...(draft ? { round: SAVED } : {}) } });
      if (draft) savedId = enc.id;
      let order = 0;
      const made = [];
      for (const l of links) {
        const cd = card(l, { userId: req.user.id, isDm: true });
        made.push([l, await tx.combatant.create({ data: { encounterId: enc.id, kind: 'PJ', campaignCharacterId: l.id, name: l.character.name, initMod: Number(cd.character.initiative) || 0, order: order++, state: { turn: C.freshTurn() } } })]);
      }
      if (rollAll) {
        for (const [l, cb] of made) rolls.push((await rollFor(req, ctx, enc, cb, tx, l)).roll);
        await sortAll(tx, enc.id, ctx.settings.tiebreak);
      }
      await audit({ actorId: req.user.id, action: 'vtt.combat.create', entityType: 'Encounter', entityId: enc.id, source: 'VTT', campaignRef: ctx.c.id, after: { name, rollAll, participants: links.map((l) => l.character.name) } }, tx);
    });
    await emitAll(req, ctx.c, rolls);
    if (draft) return res.status(201).json({ id: savedId });
    await reply(req, res, ctx, 201);
  }));

  // Usar un combate guardado: pasa a la mesa en preparación (todavía sin turnos).
  router.post('/:ref/combat/saved/:id/use', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const enc = await mustSaved(ctx.c, req.params.id);
    if (await live(ctx.c)) throw new HttpError(409, 'Terminá el combate actual antes de usar otro.');
    await prisma.encounter.update({ where: { id: enc.id }, data: { round: 0 } });
    await reply(req, res, ctx);
  }));

  router.delete('/:ref/combat/saved/:id', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const enc = await mustSaved(ctx.c, req.params.id);
    await prisma.$transaction(async (tx) => {
      await tx.encounter.update({ where: { id: enc.id }, data: { status: 'TERMINADO', endedAt: new Date() } });
      await audit({ actorId: req.user.id, action: 'vtt.combat.discard', entityType: 'Encounter', entityId: enc.id, source: 'VTT', campaignRef: ctx.c.id, before: { name: enc.name } }, tx);
    });
    await reply(req, res, ctx);
  }));

  /**
   * Datos de la criatura a agregar. Con `creatureRef` la ficha sale de la biblioteca (resuelta acá, en el servidor)
   * y se copia al participante: lo que se cambie en el combate no toca la plantilla.
   * Las criaturas entran ocultas salvo que el DM diga lo contrario.
   */
  async function creatureInput(c, b) {
    const n = (v, min, max, def) => { const x = Math.trunc(Number(v)); return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : def; };
    const has = (k) => b?.[k] !== undefined && b[k] !== '' && b[k] !== null;
    let sheet = null, lib = null;
    if (b?.creatureRef) { lib = await h.resolveCreature(c, String(b.creatureRef)); sheet = lib.data; }
    const name = str(b?.name, 60) || sheet?.name || '';
    if (name.length < 2) throw new HttpError(400, 'La criatura necesita un nombre.');
    return {
      name, sheet, rollHp: !!b?.rollHp && !!sheet?.hpDice,
      hpMax: n(has('hpMax') ? b.hpMax : sheet?.hp, 1, 9999, 1), ac: n(has('ac') ? b.ac : sheet?.ac, 0, 40, 10),
      initMod: n(has('initMod') ? b.initMod : sheet ? F.mod(sheet.abilities.des) : 0, -10, 20, 0),
      speed: n(has('speed') ? b.speed : sheet?.speed?.walk, 0, 300, 30),
      count: n(b?.count, 1, 20, 1), hidden: b?.hidden === undefined ? true : !!b.hidden,
      creatureRef: lib ? lib.ref : null,
      source: lib ? lib.source : str(b?.source, 40) || 'dm', license: lib ? lib.license : str(b?.license, 80) || null,
      attribution: lib?.attribution || null, notes: str(b?.notes, 500) || null
    };
  }

  /** Inserta un participante nuevo en el orden según su iniciativa (sin reordenar a los demás). */
  async function insertInOrder(tx, enc, created) {
    const rows = [...enc.combatants];
    let at = rows.length;
    if (created.initiative != null) {
      const i = rows.findIndex((x) => x.initiative == null || x.initiative < created.initiative);
      if (i >= 0) at = i;
    }
    rows.splice(at, 0, created);
    for (let i = 0; i < rows.length; i++) if (rows[i].order !== i || rows[i].id === created.id) await tx.combatant.update({ where: { id: rows[i].id }, data: { order: i } });
  }

  /** Tira la iniciativa de un participante y la guarda (con su tirada en el historial). */
  async function rollFor(req, ctx, enc, cb, tx, pcLink) {
    const r = C.rollInitiative(cb.initMod, rng);
    const visibility = cb.kind === 'PJ' ? ctx.settings.pcInitiative : (cb.hidden || ctx.settings.creatureInitiative !== 'PUBLICA' ? 'DM' : 'PUBLICA');
    const character = pcLink ? { linkId: pcLink.id, shortId: pcLink.character.shortId, name: pcLink.character.name } : null;
    const row = await tx.diceRoll.create({
      data: {
        campaignId: ctx.c.id, userId: req.user.id, characterId: pcLink ? pcLink.character.id : null,
        formula: `1d20 ${r.mod < 0 ? '-' : '+'} ${Math.abs(r.mod)}`, terms: [{ kind: 'dice', count: 1, sides: 20, sign: 1, results: [r.die], sum: r.die }, { kind: 'mod', value: r.mod }],
        total: r.total, visibility, label: `Iniciativa · ${cb.name}`.slice(0, 120),
        context: { kind: 'accion', character, rollKind: 'iniciativa', action: { name: 'Iniciativa', cat: 'special', catLabel: 'Iniciativa' }, combatant: { id: cb.id, name: cb.name }, modifier: r.mod, ...(criptaMode(req) ? { cripta: true } : {}) }
      },
      include: { user: { select: { username: true } } }
    });
    if (criptaMode(req)) await auditCriptaRoll(tx, req, ctx, row);
    const initRoll = { die: r.die, mod: r.mod, total: r.total, rollId: row.id, by: req.user.username };
    await tx.combatant.update({ where: { id: cb.id }, data: { initiative: r.total, initRoll } });
    return { cb: { ...cb, initiative: r.total, initRoll }, roll: presentRoll({ ...row, character }) };
  }

  router.post('/:ref/combat/combatants', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const enc = await target(ctx.c, req.body?.encounterId);
    const rolls = [];
    await prisma.$transaction(async (tx) => {
      if (req.body?.kind === 'PJ') {
        const link = await loadLink(ctx.c, req.body.linkId);
        if (link.status !== 'APROBADO') throw new HttpError(400, 'El personaje no está aprobado en la campaña.');
        if (enc.combatants.some((x) => x.campaignCharacterId === link.id)) throw new HttpError(409, 'Ese personaje ya está en el combate.');
        const cd = card(link, { userId: req.user.id, isDm: true });
        let cb = await tx.combatant.create({ data: { encounterId: enc.id, kind: 'PJ', campaignCharacterId: link.id, name: link.character.name, initMod: Number(cd.character.initiative) || 0, order: enc.combatants.length, state: { turn: C.freshTurn() } } });
        if (enc.status === 'ACTIVO') { const r = await rollFor(req, ctx, enc, cb, tx, link); cb = r.cb; rolls.push(r.roll); }
        await insertInOrder(tx, enc, cb);
        await audit({ actorId: req.user.id, action: 'vtt.combat.add', entityType: 'Encounter', entityId: enc.id, source: 'VTT', campaignRef: ctx.c.id, after: { name: cb.name, kind: 'PJ' } }, tx);
        return;
      }
      const x = await creatureInput(ctx.c, req.body);
      const taken = enc.combatants.filter((c) => c.kind === 'CRIATURA').map((c) => c.name);
      let cur = { ...enc, combatants: [...enc.combatants] };
      for (let i = 1; i <= x.count; i++) {
        const base = x.count > 1 ? `${x.name} ${i}` : x.name;
        let name = base;
        for (let k = 2; taken.includes(name); k++) name = `${base} (${k})`;
        taken.push(name);
        const hp = x.rollHp ? Math.max(1, T.roll(x.sheet.hpDice, rng).total) : x.hpMax;
        let cb = await tx.combatant.create({
          data: {
            encounterId: enc.id, kind: 'CRIATURA', creatureRef: x.creatureRef, name, hidden: x.hidden, initMod: x.initMod, order: cur.combatants.length,
            state: { hp, hpMax: hp, ac: x.ac, conditions: [], turn: C.freshTurn() },
            data: { speed: x.speed, source: x.source, license: x.license, attribution: x.attribution, notes: x.notes, sheet: x.sheet }
          }
        });
        if (enc.status === 'ACTIVO') { const r = await rollFor(req, ctx, cur, cb, tx, null); cb = r.cb; rolls.push(r.roll); }
        await insertInOrder(tx, cur, cb);
        cur = { ...cur, combatants: await tx.combatant.findMany({ where: { encounterId: enc.id, removedAt: null }, orderBy: { order: 'asc' } }) };
      }
      await audit({ actorId: req.user.id, action: 'vtt.combat.add', entityType: 'Encounter', entityId: enc.id, source: 'VTT', campaignRef: ctx.c.id, after: { name: x.name, kind: 'CRIATURA', count: x.count, hidden: x.hidden, hpMax: x.hpMax, ac: x.ac, source: x.source } }, tx);
    });
    await emitAll(req, ctx.c, rolls);
    await reply(req, res, ctx, 201);
  }));

  /**
   * Tirada del DM desde la ficha de una criatura: ataque (+ daño), daño, salvación, prueba o habilidad.
   * Por defecto la ve solo el DM; si la hace pública y la criatura está oculta, el resto no ve su nombre.
   */
  router.post('/:ref/combat/combatants/:id/roll', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const enc = await mustLive(ctx.c);
    const cb = combatantOf(enc, req.params.id);
    const sheet = cb.data?.sheet;
    if (cb.kind !== 'CRIATURA' || !sheet) throw new HttpError(400, 'Este participante no tiene ficha de criatura.');
    let plan;
    try { plan = CR.plan(sheet, req.body, rng); } catch (e) { throw new HttpError(400, e.message); }
    const visibility = req.body?.visibility === 'PUBLICA' ? 'PUBLICA' : 'DM';
    const shown = visibility === 'PUBLICA' ? (publicName(cb, ctx.settings) || UNKNOWN) : cb.name;
    const rows = [];
    await prisma.$transaction(async (tx) => {
      for (const p of plan) {
        const row = await tx.diceRoll.create({
          data: {
            campaignId: ctx.c.id, userId: req.user.id, formula: p.formula, terms: p.terms, total: p.total, visibility,
            label: `${shown} · ${p.label}`.slice(0, 120),
            context: { kind: 'accion', rollKind: p.rollKind, combatant: visibility === 'PUBLICA' && cb.hidden ? null : { id: cb.id, name: cb.name }, modifier: p.modifier, ...(p.extra || {}), ...(criptaMode(req) ? { cripta: true } : {}) }
          },
          include: { user: { select: { username: true } } }
        });
        if (criptaMode(req)) await auditCriptaRoll(tx, req, ctx, row);
        rows.push(presentRoll(row));
      }
    });
    await emitAll(req, ctx.c, rows);
    res.status(201).json({ rolls: rows });
  }));

  router.patch('/:ref/combat/combatants/:id', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const enc = await mustLive(ctx.c);
    const cb = combatantOf(enc, req.params.id);
    const data = {};
    const b = req.body || {};
    const before = { name: cb.name, hidden: cb.hidden, initiative: cb.initiative, initMod: cb.initMod };
    if (b.name !== undefined && cb.kind === 'CRIATURA') { data.name = str(b.name, 60); if (data.name.length < 2) throw new HttpError(400, 'Nombre demasiado corto.'); }
    if (b.hidden !== undefined && cb.kind === 'CRIATURA') data.hidden = !!b.hidden;
    if (b.initMod !== undefined) { const v = Math.trunc(Number(b.initMod)); if (!(v >= -10 && v <= 20)) throw new HttpError(400, 'El modificador va de −10 a +20.'); data.initMod = v; }
    if (b.initiative !== undefined) {
      const v = Math.trunc(Number(b.initiative));
      if (!(v >= -10 && v <= 50)) throw new HttpError(400, 'La iniciativa va de −10 a 50.');
      data.initiative = v; data.initRoll = { ...(cb.initRoll || {}), total: v, manual: true, by: req.user.username };
    }
    if (cb.kind === 'CRIATURA' && (b.ac !== undefined || b.hpMax !== undefined)) {
      const cs = C.creatureState(cb.state);
      if (b.ac !== undefined) cs.ac = Math.min(40, Math.max(0, Math.trunc(Number(b.ac)) || 0));
      if (b.hpMax !== undefined) { cs.hpMax = Math.min(9999, Math.max(1, Math.trunc(Number(b.hpMax)) || 1)); cs.hp = Math.min(cs.hp, cs.hpMax); }
      data.state = cs;
    }
    await prisma.$transaction(async (tx) => {
      await tx.combatant.update({ where: { id: cb.id }, data });
      await audit({ actorId: req.user.id, action: 'vtt.combat.edit', entityType: 'Combatant', entityId: cb.id, source: 'VTT', campaignRef: ctx.c.id, before, after: { ...before, ...data, state: undefined, initRoll: undefined } }, tx);
    });
    const rows = [];
    if (b.hidden === false && cb.hidden) rows.push(await logEvent(req, ctx.c, `${data.name || cb.name} se revela en el combate`));
    await emitAll(req, ctx.c, rows);
    await reply(req, res, ctx);
  }));

  router.delete('/:ref/combat/combatants/:id', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const enc = await target(ctx.c, req.query?.encounter);
    const cb = combatantOf(enc, req.params.id);
    const ids = enc.combatants.map((x) => x.id);
    const next = enc.currentId === cb.id ? C.step(ids.filter((i) => i !== cb.id), ids[ids.indexOf(cb.id) + 1] || ids[0], enc.round, 0) : null;
    await prisma.$transaction(async (tx) => {
      await tx.combatant.update({ where: { id: cb.id }, data: { removedAt: new Date() } });
      if (next) await tx.encounter.update({ where: { id: enc.id }, data: { currentId: next.currentId } });
      await audit({ actorId: req.user.id, action: 'vtt.combat.remove', entityType: 'Combatant', entityId: cb.id, source: 'VTT', campaignRef: ctx.c.id, before: { name: cb.name }, reason: str(req.body?.reason, 200) || null }, tx);
    });
    await reply(req, res, ctx);
  }));

  // ─────────────── Iniciativa ───────────────

  router.post('/:ref/combat/combatants/:id/initiative', handle(async (req, res) => {
    const ctx = await access(req);
    const enc = await mustLive(ctx.c);
    const cb = combatantOf(enc, req.params.id);
    let link = null;
    if (cb.kind === 'PJ') {
      link = await loadLink(ctx.c, cb.campaignCharacterId);
      if (!ctx.isDm && link.userId !== req.user.id) throw new HttpError(403, 'Solo podés tirar la iniciativa de tus personajes.');
    } else if (!ctx.isDm) throw new HttpError(403, 'Las criaturas las maneja el DM.');
    if (cb.initiative != null && !ctx.isDm) throw new HttpError(409, 'Ya tiraste la iniciativa en este combate.');
    let roll;
    await prisma.$transaction(async (tx) => {
      const r = await rollFor(req, ctx, enc, cb, tx, link);
      roll = r.roll;
      if (enc.status === 'ACTIVO') await insertInOrder(tx, { ...enc, combatants: enc.combatants.filter((x) => x.id !== cb.id) }, r.cb);
      else await sortAll(tx, enc.id, ctx.settings.tiebreak);
    });
    await emitRoll(req, ctx.c, roll);
    await reply(req, res, ctx);
  }));

  /** Ordena a todos por iniciativa con el desempate de la campaña (antes de empezar). */
  async function sortAll(tx, encId, tiebreak) {
    const all = await tx.combatant.findMany({ where: { encounterId: encId, removedAt: null }, orderBy: { order: 'asc' } });
    const out = C.orderCombatants(all.map((x) => ({ id: x.id, kind: x.kind, initiative: x.initiative, initMod: x.initMod, order: x.order, tie: x.initRoll?.tie })), tiebreak, rng);
    for (const o of out) {
      const x = all.find((y) => y.id === o.id);
      const data = { order: o.order };
      if (x.initRoll) data.initRoll = { ...x.initRoll, tie: o.tie };
      await tx.combatant.update({ where: { id: o.id }, data });
    }
    return out;
  }

  /** ACTIVAR TURNOS: tira lo que falte, ordena, ronda 1 y turno del primero. */
  router.post('/:ref/combat/start', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const enc = await mustLive(ctx.c);
    if (enc.status !== 'PREPARANDO') throw new HttpError(409, 'El combate ya empezó.');
    if (!enc.combatants.length) throw new HttpError(400, 'Agregá al menos un participante.');
    const rolls = [];
    let first;
    await prisma.$transaction(async (tx) => {
      for (const cb of enc.combatants.filter((x) => x.initiative == null)) {
        const link = cb.campaignCharacterId ? await loadLink(ctx.c, cb.campaignCharacterId) : null;
        rolls.push((await rollFor(req, ctx, enc, cb, tx, link)).roll);
      }
      const out = await sortAll(tx, enc.id, ctx.settings.tiebreak);
      first = enc.combatants.find((x) => x.id === out[0].id);
      for (const cb of enc.combatants) await tx.combatant.update({ where: { id: cb.id }, data: { state: { ...(cb.state || {}), turn: C.freshTurn() } } });
      await tx.encounter.update({ where: { id: enc.id }, data: { status: 'ACTIVO', round: 1, currentId: first.id, startedAt: new Date(), tiebreak: ctx.settings.tiebreak } });
      await audit({ actorId: req.user.id, action: 'vtt.combat.start', entityType: 'Encounter', entityId: enc.id, source: 'VTT', campaignRef: ctx.c.id, after: { order: out.map((o) => enc.combatants.find((x) => x.id === o.id).name), tiebreak: ctx.settings.tiebreak } }, tx);
    });
    rolls.push(await logEvent(req, ctx.c, `Comienza el combate «${enc.name}» · ronda 1`, { extra: { combat: 'start' } }));
    rolls.push(...await turnEvents(req, ctx, first, 1));
    await emitAll(req, ctx.c, rolls);
    await reply(req, res, ctx);
  }));

  /** Aviso de cambio de turno (los ocultos, anónimos o solo para el DM). */
  async function turnEvents(req, ctx, cb, round) {
    const name = publicName(cb, ctx.settings);
    const out = [];
    if (name) out.push(await logEvent(req, ctx.c, `Turno de ${name} · ronda ${round}`, { extra: { combat: 'turn', combatantId: name === cb.name ? cb.id : null } }));
    if (name !== cb.name) out.push(await logEvent(req, ctx.c, `Turno de ${cb.name} · ronda ${round}`, { visibility: 'DM', extra: { combat: 'turn', combatantId: cb.id } }));
    return out;
  }

  /** El DM resuelve un empate o cambia el orden: { ids } en el orden nuevo. */
  router.post('/:ref/combat/order', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const enc = await mustLive(ctx.c);
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    const cur = enc.combatants.map((x) => x.id);
    if (ids.length !== cur.length || !cur.every((i) => ids.includes(i))) throw new HttpError(400, 'El orden tiene que incluir a todos los participantes una vez.');
    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < ids.length; i++) {
        const x = enc.combatants.find((y) => y.id === ids[i]);
        if (x.order === i) continue;
        const data = { order: i };
        if (x.initRoll) data.initRoll = { ...x.initRoll, tie: { by: 'manual', value: null } };
        await tx.combatant.update({ where: { id: x.id }, data });
      }
      await audit({ actorId: req.user.id, action: 'vtt.combat.order', entityType: 'Encounter', entityId: enc.id, source: 'VTT', campaignRef: ctx.c.id, before: { order: enc.combatants.map((x) => x.name) }, after: { order: ids.map((i) => enc.combatants.find((x) => x.id === i).name) } }, tx);
    });
    await reply(req, res, ctx);
  }));

  // ─────────────── Turnos ───────────────

  /** Fin del turno de `cb`: vencen las condiciones por rondas (en el PJ o en la criatura). */
  async function endOfTurn(req, ctx, cb, tx) {
    const notes = [];
    if (cb.kind === 'PJ') {
      const link = await loadLink(ctx.c, cb.campaignCharacterId);
      const cd = card(link, { userId: req.user.id, isDm: true });
      const before = T.normState(link.state, cd.hp.max);
      const t = C.tickConditions(before.conditions);
      if (JSON.stringify(t.conditions) !== JSON.stringify(before.conditions)) {
        const { hpMax, ...plain } = { ...before, conditions: t.conditions };
        await tx.campaignCharacter.update({ where: { id: link.id }, data: { state: plain } });
        await audit({ actorId: req.user.id, action: 'vtt.combat.conditions', entityType: 'CampaignCharacter', entityId: link.id, source: 'VTT', campaignRef: ctx.c.id, reason: 'Fin de turno', before: { conditions: before.conditions.map((x) => x.id) }, after: { conditions: t.conditions.map((x) => x.id) } }, tx);
      }
      notes.push(...t.expired.map((n) => `${cb.name}: terminó ${n}`), ...t.reminders.map((r) => `${cb.name} · ${r}`));
    } else {
      const cs = C.creatureState(cb.state);
      const t = C.tickConditions(cs.conditions);
      if (t.expired.length || t.conditions.length !== cs.conditions.length || JSON.stringify(t.conditions) !== JSON.stringify(cs.conditions)) {
        await tx.combatant.update({ where: { id: cb.id }, data: { state: { ...cs, conditions: t.conditions } } });
      }
      const name = publicName(cb, ctx.settings);
      notes.push(...t.expired.map((n) => ({ dm: !name || name !== cb.name, text: `${cb.name}: terminó ${n}` })), ...t.reminders.map((r) => ({ dm: true, text: `${cb.name} · ${r}` })));
    }
    return notes.map((n) => (typeof n === 'string' ? { dm: false, text: n } : n));
  }

  /**
   * { op: end | next | prev | skip | goto, id?, confirm? }.
   * end: el jugador del turno (o el DM); avisa lo que quedó sin usar salvo confirm. next = end del DM.
   * skip: pasa sin procesar el fin de turno. prev / goto: el DM mueve el turno a mano.
   */
  router.post('/:ref/combat/turn', handle(async (req, res) => {
    const ctx = await access(req);
    const enc = await mustLive(ctx.c);
    if (enc.status !== 'ACTIVO') throw new HttpError(409, 'El combate todavía no empezó.');
    const op = String(req.body?.op || '');
    if (!['end', 'next', 'prev', 'skip', 'goto'].includes(op)) throw new HttpError(400, 'Operación de turno desconocida.');
    const cur = enc.combatants.find((x) => x.id === enc.currentId) || enc.combatants[0];
    if (!cur) throw new HttpError(409, 'No quedan participantes.');
    if (op !== 'end' && !ctx.isDm) throw new HttpError(403, 'Solo el DM puede mover los turnos a mano.');
    if (op === 'end' && !ctx.isDm) {
      const owner = cur.campaignCharacterId ? (await loadLink(ctx.c, cur.campaignCharacterId)).userId : null;
      if (owner !== req.user.id) throw new HttpError(403, 'No es tu turno.');
    }
    if (op === 'end' && !req.body?.confirm) {
      const turn = C.turnOf(cur.state?.turn);
      let speed = Number(cur.data?.speed) || 0;
      if (cur.kind === 'PJ') speed = Number(card(await loadLink(ctx.c, cur.campaignCharacterId), { userId: req.user.id, isDm: ctx.isDm }).character.speed) || 30;
      const pending = await prisma.turnAction.count({ where: { encounterId: enc.id, combatantId: cur.id, round: enc.round, status: 'PENDIENTE' } });
      const left = C.leftovers(turn, speed);
      if (left.length || pending) throw new HttpError(409, 'Antes de terminar, revisá tu turno.', { needsConfirm: true, leftovers: left, pending });
    }
    const ids = enc.combatants.map((x) => x.id);
    let target;
    if (op === 'goto') {
      target = { currentId: combatantOf(enc, req.body?.id).id, round: enc.round };
    } else {
      // Las criaturas caídas no tienen turno (el DM igual puede dárselo con «Darle el turno»)
      const down = new Set(enc.combatants.filter((x) => x.kind === 'CRIATURA' && C.creatureState(x.state).hp <= 0).map((x) => x.id));
      target = C.stepActive(ids, cur.id, enc.round, op === 'prev' ? -1 : 1, (id) => down.has(id));
    }
    const nextCb = enc.combatants.find((x) => x.id === target.currentId);
    const rows = [];
    let notes = [];
    await prisma.$transaction(async (tx) => {
      if (op === 'end' || op === 'next') notes = await endOfTurn(req, ctx, cur, tx);
      // Empieza el turno de alguien: recupera acción, adicional, movimiento y reacción (no al retroceder)
      if (op !== 'prev') await tx.combatant.update({ where: { id: nextCb.id }, data: { state: { ...(nextCb.state || {}), turn: C.freshTurn() } } });
      await tx.encounter.update({ where: { id: enc.id }, data: { currentId: nextCb.id, round: target.round } });
      await audit({ actorId: req.user.id, action: `vtt.combat.turn.${op}`, entityType: 'Encounter', entityId: enc.id, source: 'VTT', campaignRef: ctx.c.id, before: { round: enc.round, current: cur.name }, after: { round: target.round, current: nextCb.name } }, tx);
    });
    const label = { end: 'terminó su turno', next: 'terminó su turno', skip: 'pierde el turno (lo saltó el DM)' }[op];
    const curName = publicName(cur, ctx.settings);
    if (label && curName) rows.push(await logEvent(req, ctx.c, `${curName} ${label}`, { extra: { combat: op } }));
    for (const n of notes) rows.push(await logEvent(req, ctx.c, n.text, { visibility: n.dm ? 'DM' : 'PUBLICA', extra: { combat: 'condition' } }));
    if (target.round !== enc.round && op !== 'prev') rows.push(await logEvent(req, ctx.c, `Comienza la ronda ${target.round}`, { extra: { combat: 'round' } }));
    if (op === 'prev' || op === 'goto') rows.push(await logEvent(req, ctx.c, `El DM movió el turno a ${publicName(nextCb, ctx.settings) || 'un participante oculto'}`, { extra: { combat: op } }));
    else rows.push(...await turnEvents(req, ctx, nextCb, target.round));
    await emitAll(req, ctx.c, rows);
    await reply(req, res, ctx);
  }));

  /** Movimiento usado o, para el DM, cualquier casillero del turno: { move?, action?, bonus?, reaction? }. */
  router.put('/:ref/combat/combatants/:id/turn', handle(async (req, res) => {
    const ctx = await access(req);
    const enc = await mustLive(ctx.c);
    const cb = combatantOf(enc, req.params.id);
    let speed = Number(cb.data?.speed) || 30;
    if (cb.kind === 'PJ') {
      const link = await loadLink(ctx.c, cb.campaignCharacterId);
      if (!ctx.isDm && link.userId !== req.user.id) throw new HttpError(403, 'Solo podés tocar el turno de tus personajes.');
      speed = Number(card(link, { userId: req.user.id, isDm: ctx.isDm }).character.speed) || 30;
    } else if (!ctx.isDm) throw new HttpError(403, 'Las criaturas las maneja el DM.');
    const turn = C.turnOf(cb.state?.turn);
    const b = req.body || {};
    if (b.move !== undefined) {
      const v = Math.trunc(Number(b.move));
      if (!(v >= 0 && v <= speed * 2)) throw new HttpError(400, `El movimiento va de 0 a ${speed * 2} pies (con Correr).`);
      turn.move = v;
    }
    for (const k of ['action', 'bonus', 'reaction']) if (b[k] !== undefined) {
      if (!ctx.isDm) throw new HttpError(403, 'Las acciones se consumen al usarlas; solo el DM las corrige a mano.');
      turn[k] = !!b[k];
    }
    await prisma.combatant.update({ where: { id: cb.id }, data: { state: { ...(cb.state || {}), turn } } });
    if (ctx.isDm && ['action', 'bonus', 'reaction'].some((k) => b[k] !== undefined)) {
      await audit({ actorId: req.user.id, action: 'vtt.combat.turnfix', entityType: 'Combatant', entityId: cb.id, source: 'VTT', campaignRef: ctx.c.id, before: C.turnOf(cb.state?.turn), after: turn });
    }
    await reply(req, res, ctx);
  }));

  // ─────────────── Criaturas: vida y condiciones ───────────────

  router.post('/:ref/combat/combatants/:id/hp', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const enc = await mustLive(ctx.c);
    const cb = combatantOf(enc, req.params.id);
    if (cb.kind !== 'CRIATURA') throw new HttpError(400, 'La vida de los PJ se cambia desde su tarjeta.');
    const cs = C.creatureState(cb.state);
    const r = T.applyHp({ hp: cs.hp, hpMax: cs.hpMax, temp: cs.temp, deathSaves: { ok: 0, fail: 0, dead: false } }, { op: req.body?.op, amount: req.body?.amount });
    if (r.error) throw new HttpError(400, r.error);
    const next = { ...cs, hp: r.state.hp, temp: r.state.temp };
    await prisma.$transaction(async (tx) => {
      await tx.combatant.update({ where: { id: cb.id }, data: { state: next } });
      await audit({ actorId: req.user.id, action: `vtt.combat.hp.${req.body?.op}`, entityType: 'Combatant', entityId: cb.id, source: 'VTT', campaignRef: ctx.c.id, before: { hp: cs.hp, temp: cs.temp }, after: { hp: next.hp, temp: next.temp }, reason: str(req.body?.reason, 200) || null }, tx);
    });
    const rows = [];
    const name = publicName(cb, ctx.settings);
    if (cs.hp > 0 && next.hp <= 0) rows.push(await logEvent(req, ctx.c, `${name || cb.name} cae`, { visibility: name ? 'PUBLICA' : 'DM', extra: { combat: 'down' } }));
    await emitAll(req, ctx.c, rows);
    await reply(req, res, ctx);
  }));

  router.put('/:ref/combat/combatants/:id/conditions', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const enc = await mustLive(ctx.c);
    const cb = combatantOf(enc, req.params.id);
    if (cb.kind !== 'CRIATURA') throw new HttpError(400, 'Las condiciones de los PJ se cambian desde su tarjeta.');
    const cs = C.creatureState(cb.state);
    const conditions = cleanConditions(req.body?.conditions);
    await prisma.$transaction(async (tx) => {
      await tx.combatant.update({ where: { id: cb.id }, data: { state: { ...cs, conditions } } });
      await audit({ actorId: req.user.id, action: 'vtt.combat.conditions', entityType: 'Combatant', entityId: cb.id, source: 'VTT', campaignRef: ctx.c.id, before: { conditions: cs.conditions.map((x) => x.id) }, after: { conditions: conditions.map((x) => x.id) } }, tx);
    });
    await reply(req, res, ctx);
  }));

  // ─────────────── Aprobación del DM ───────────────

  /**
   * { decision: APROBADA | RECHAZADA | CORREGIR, note?, total? }.
   * Rechazar o pedir corrección devuelve los recursos gastados y libera el casillero del turno.
   * `total` corrige el resultado (queda la tirada original y la corrección en el historial).
   */
  router.post('/:ref/combat/actions/:id/review', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const a = await prisma.turnAction.findFirst({ where: { id: String(req.params.id), encounter: { campaignId: ctx.c.id } }, include: { combatant: true, encounter: true } });
    if (!a) throw new HttpError(404, 'Esa acción no existe.');
    const decision = String(req.body?.decision || '');
    if (!['APROBADA', 'RECHAZADA', 'CORREGIR'].includes(decision)) throw new HttpError(400, 'Decisión desconocida.');
    if (['APROBADA', 'RECHAZADA'].includes(a.status)) throw new HttpError(409, 'Esa acción ya fue revisada.');
    const note = str(req.body?.note, 300) || null;
    const payload = { ...(a.payload || {}) };
    let corrected = null;
    if (req.body?.total !== undefined && req.body.total !== null && req.body.total !== '') {
      const v = Math.trunc(Number(req.body.total));
      if (!(v >= -999 && v <= 9999)) throw new HttpError(400, 'El resultado corregido va de −999 a 9999.');
      const first = (payload.results || [])[0];
      corrected = { from: first ? first.total : null, to: v, by: req.user.username };
      payload.corrected = corrected;
    }
    const refund = decision !== 'APROBADA' && !payload.refunded;
    let cardOut = null;
    await prisma.$transaction(async (tx) => {
      if (refund) {
        payload.refunded = true;
        const r = payload.refund || {};
        if (a.combatant.campaignCharacterId && (Object.keys(r.slots || {}).length || Object.keys(r.res || {}).length)) {
          const link = await loadLink(ctx.c, a.combatant.campaignCharacterId);
          const cd = card(link, { userId: req.user.id, isDm: true });
          const before = T.normState(link.state, cd.hp.max);
          const next = JSON.parse(JSON.stringify(before));
          for (const [k, n] of Object.entries(r.slots || {})) next.slots[k] = Math.max(0, (next.slots[k] || 0) - n);
          for (const [k, n] of Object.entries(r.res || {})) next.res[k] = Math.max(0, (next.res[k] || 0) - n);
          const { hpMax, ...plain } = T.normState(next, before.hpMax);
          await tx.campaignCharacter.update({ where: { id: link.id }, data: { state: plain } });
          await audit({ actorId: req.user.id, action: 'vtt.combat.refund', entityType: 'CampaignCharacter', entityId: link.id, source: 'VTT', campaignRef: ctx.c.id, reason: `${a.label}: ${decision === 'RECHAZADA' ? 'rechazada' : 'a corregir'}`, before: { slots: before.slots, res: before.res }, after: { slots: plain.slots, res: plain.res } }, tx);
          cardOut = link.id;
        }
        const slot = C.slotOf(a.category);
        if (slot && a.round === a.encounter.round) {
          const turn = C.turnOf(a.combatant.state?.turn);
          turn[slot] = false;
          await tx.combatant.update({ where: { id: a.combatantId }, data: { state: { ...(a.combatant.state || {}), turn } } });
        }
      }
      await tx.turnAction.update({ where: { id: a.id }, data: { status: decision, dmNote: note, reviewedById: req.user.id, reviewedAt: new Date(), payload } });
      await audit({ actorId: req.user.id, action: 'vtt.combat.review', entityType: 'TurnAction', entityId: a.id, source: 'VTT', campaignRef: ctx.c.id, reason: note, before: { status: a.status }, after: { status: decision, corrected } }, tx);
    });
    const words = { APROBADA: 'aprobó', RECHAZADA: 'rechazó', CORREGIR: 'pidió corregir' };
    const rows = [await logEvent(req, ctx.c, `El DM ${words[decision]} «${a.label}» de ${a.combatant.name}${corrected ? ` · resultado ${corrected.from ?? '—'} → ${corrected.to}` : ''}${note ? ` · ${note}` : ''}`, { extra: { combat: 'review', actionId: a.id } })];
    await emitAll(req, ctx.c, rows);
    if (cardOut) h.tableChanged(req, ctx.c, { linkId: cardOut });
    await reply(req, res, ctx);
  }));

  router.post('/:ref/combat/end', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const enc = await mustLive(ctx.c);
    await prisma.$transaction(async (tx) => {
      await tx.encounter.update({ where: { id: enc.id }, data: { status: 'TERMINADO', endedAt: new Date(), currentId: null } });
      await audit({ actorId: req.user.id, action: 'vtt.combat.end', entityType: 'Encounter', entityId: enc.id, source: 'VTT', campaignRef: ctx.c.id, after: { rounds: enc.round } }, tx);
    });
    const rows = [await logEvent(req, ctx.c, enc.status === 'ACTIVO' ? `Termina el combate «${enc.name}» tras ${enc.round} ${enc.round === 1 ? 'ronda' : 'rondas'}` : `Se descartó el combate «${enc.name}»`, { extra: { combat: 'end' } })];
    await emitAll(req, ctx.c, rows);
    await reply(req, res, ctx);
  }));

  // ─────────────── Enganche con la consola de acciones (Etapa 2) ───────────────

  /**
   * Si el PJ está en un combate activo: { enc, cb, turn, isTurn } (si no, null).
   * La consola lo usa para avisar y para controlar acción / adicional / reacción.
   */
  async function gate(c, link) {
    const enc = await prisma.encounter.findFirst({ where: { campaignId: c.id, status: 'ACTIVO' }, include: { combatants: { where: { removedAt: null, campaignCharacterId: link.id } } } });
    const cb = enc?.combatants[0];
    if (!cb) return null;
    return { enc, cb, turn: C.turnOf(cb.state?.turn), isTurn: enc.currentId === cb.id, round: enc.round };
  }

  /** Lo que la consola muestra del combate. */
  function consoleInfo(g, st) {
    if (!g) return { inCombat: false };
    return {
      inCombat: true, isTurn: g.isTurn, round: g.round, turn: g.turn, encounter: g.enc.name,
      warnings: { action: T.conditionWarnings(st.conditions, 'action'), bonus: T.conditionWarnings(st.conditions, 'bonus'), reaction: T.conditionWarnings(st.conditions, 'reaction'), move: T.conditionWarnings(st.conditions, 'move') }
    };
  }

  /** Recursos que devolvería un rechazo: diferencia de espacios y usos entre antes y después. */
  function refundOf(before, after) {
    const diff = (a, b) => Object.fromEntries(Object.keys(b).filter((k) => (b[k] || 0) > (a[k] || 0)).map((k) => [k, b[k] - (a[k] || 0)]));
    return { slots: diff(before.slots || {}, after.slots || {}), res: diff(before.res || {}, after.res || {}) };
  }

  /** Dentro de la transacción de /act: consume el casillero del turno y registra la acción del combate. */
  async function record(tx, { g, ctx, req, entry, spent, before, after, target, results, rollIds }) {
    const slot = C.slotOf(entry.cat);
    if (slot) {
      const fresh = await tx.combatant.findUnique({ where: { id: g.cb.id } });
      const turn = C.turnOf(fresh.state?.turn);
      turn[slot] = true;
      await tx.combatant.update({ where: { id: g.cb.id }, data: { state: { ...(fresh.state || {}), turn } } });
    }
    const status = C.needsApproval(ctx.settings.approval, { spent }) ? 'PENDIENTE' : 'AUTOMATICA';
    return tx.turnAction.create({
      data: {
        encounterId: g.enc.id, combatantId: g.cb.id, userId: req.user.id, round: g.round, category: entry.cat || 'special', entryId: entry.id,
        label: entry.name.slice(0, 120), rollIds, status,
        payload: { target, spent: spent.map((x) => x.label), results, refund: refundOf(before, after), warnings: T.conditionWarnings(before.conditions, entry.cat).map((w) => w.name) }
      }
    });
  }

  return { gate, consoleInfo, record, combatChanged };
};
