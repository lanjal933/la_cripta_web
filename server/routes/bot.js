const express = require('express');
const prisma = require('../lib/prisma');
const crypto = require('crypto');
const { audit } = require('../lib/audit');
const { optionalAuth, requireBot } = require('../middleware/auth');
const rules = require('../lib/characterRules');
const pantheon = require('../lib/pantheon');
const { HttpError } = require('../lib/httpError');
const { changeBlines, addItem } = require('../lib/economy');
const { grantKeys } = require('../lib/vault');

/**
 * Rutas solo para el bot de Discord (X-Bot-Key).
 * - GET /ranks: nivel más alto de cada jugador con personaje Cripta aprobado (para los roles de rango).
 * - POST /link {code}: vincula la cuenta web que generó el código con el Discord de quien escribe (ver más abajo).
 * - POST /sync-dm: el bot ya comprobó que la persona tiene el rol de DM en Discord; acá se refleja
 *   en la cuenta (solo PLAYER → DM; nunca baja ni toca DM avanzado o admin) y queda en la auditoría.
 */
const TX_OPTS = { timeout: 20000 };
const router = express.Router();
router.use(optionalAuth, requireBot);

// Plan del Panteón. El bot ya comprobó que quien ejecuta /titulo_panteon tiene el rol que los entrega.
// title = null lo quita (el mes pagado se recuerda, así volver a ponerlo no entrega premios otra vez).
router.post('/title', async (req, res, next) => {
  try {
    if (!req.user) return res.status(400).json({ error: 'X-Discord-User required' });
    const title = req.body?.title ?? null;
    if (title !== null && !pantheon.isTitle(title)) return res.status(400).json({ error: 'Título inválido' });
    const collectible = String(req.body?.collectible || '').trim();
    if (collectible.length > 40) return res.status(400).json({ error: 'El título coleccionable tiene como máximo 40 caracteres' });
    const potion = req.body?.potion ?? null;
    if (potion !== null) {
      if (!title) return res.status(400).json({ error: 'La poción va con un plan' });
      if (!pantheon.isPotion(potion)) return res.status(400).json({ error: 'Poción inválida' });
      if (!pantheon.potionAllowed(title, potion)) return res.status(400).json({ error: `${pantheon.POTIONS[potion].name} es de un plan superior` });
    }
    // Objeto, montura o plano de la tienda a elección (solo Líder de Región; uno por mes pagado).
    const gift = req.body?.gift ?? null;
    if (gift !== null) {
      if (title !== 'region') return res.status(400).json({ error: 'El objeto a elección es del plan Esmeralda (Líder de Región)' });
      if (typeof gift !== 'string' || gift.length > 120) return res.status(400).json({ error: 'Objeto inválido' });
    }
    const giftItem = gift && await prisma.item.findUnique({ where: { slug: gift } });
    if (gift && (!giftItem || !giftItem.forSale || !giftItem.active)) return res.status(404).json({ error: 'Ese objeto no está en la tienda' });
    const ref = String(req.body?.character || '');
    const where = rules.SHORT_ID_RE.test(ref.toUpperCase()) ? { shortId: ref.toUpperCase() } : { id: ref };

    const out = await prisma.$transaction(async (tx) => {
      const c = ref && await tx.character.findUnique({ where, include: { owner: { select: { discordId: true, username: true } } } });
      if (!c || c.status === 'ARCHIVADO') throw new HttpError(404, 'Personaje no encontrado');
      if (title && (c.mode !== 'CRIPTA' || c.status !== 'APROBADO')) throw new HttpError(409, 'Los planes se asignan a personajes Cripta aprobados');

      const plan = title ? pantheon.assign(c, title) : null;
      const collectibles = plan && collectible && !c.pantheonCollectibles.includes(collectible)
        ? [...c.pantheonCollectibles, collectible] : c.pantheonCollectibles;
      // Condicionado a lo que se leyó: dos comandos a la vez no entregan premios dobles.
      // La poción se entrega una vez por mes pagado; si hoy no se eligió, queda pendiente.
      const potionDue = !!plan && c.pantheonPotionUntil?.getTime() !== plan.until.getTime();
      const potionGiven = potionDue && potion !== null;
      const giftDue = !!plan && c.pantheonGiftUntil?.getTime() !== plan.until.getTime();
      const giftGiven = giftDue && !!giftItem;
      const changed = await tx.character.updateMany({
        where: { id: c.id, pantheonUntil: c.pantheonUntil, pantheonPaid: c.pantheonPaid, pantheonPotionUntil: c.pantheonPotionUntil, pantheonGiftUntil: c.pantheonGiftUntil },
        data: {
          pantheonTitle: title,
          ...(plan ? {
            pantheonUntil: plan.until, pantheonPaid: plan.paid, pantheonCollectibles: collectibles,
            xp: { increment: plan.grant.xp }, weeklyTokens: { increment: plan.grant.tokens },
            ...(potionGiven ? { pantheonPotionUntil: plan.until } : {}),
            ...(giftGiven ? { pantheonGiftUntil: plan.until } : {})
          } : {})
        }
      });
      if (!changed.count) throw new HttpError(409, 'El personaje cambió mientras tanto. Probá de nuevo.');

      const reason = title ? `${pantheon.PLANS[title].name} (plan del Panteón)` : 'Plan del Panteón quitado';
      if (plan?.grant.blines) {
        await changeBlines(tx, { characterId: c.id, amount: plan.grant.blines, type: 'REWARD', reason, actorId: req.user.id, source: 'BOT' });
      }
      if (plan?.grant.vaultKeys) await grantKeys(tx, { characterId: c.id, count: plan.grant.vaultKeys, reason, actorId: req.user.id, source: 'BOT' });
      if (potionGiven) {
        await addItem(tx, { characterId: c.id, item: { slug: `pocion-${potion}`, name: pantheon.POTIONS[potion].name, category: 'pocion' },
          origin: 'REWARD', actorId: req.user.id, source: 'BOT', reason });
      }
      if (giftGiven && giftItem.kind !== 'service') {
        await addItem(tx, { characterId: c.id, item: { slug: giftItem.slug, name: giftItem.name, category: giftItem.kind }, origin: 'REWARD',
          actorId: req.user.id, source: 'BOT', reason });
      }
      await audit({ actorId: req.user.id, action: 'character.title', entityType: 'Character', entityId: c.id, source: 'BOT', reason,
        before: { pantheonTitle: c.pantheonTitle, pantheonUntil: c.pantheonUntil, xp: c.xp, weeklyTokens: c.weeklyTokens },
        after: { pantheonTitle: title, pantheonUntil: plan?.until ?? c.pantheonUntil, grant: plan?.grant ?? null, potion: potionGiven ? potion : null, gift: giftGiven ? giftItem.slug : null } }, tx);

      return {
        character: { id: c.id, shortId: c.shortId, name: c.name, owner: c.owner, pantheonTitle: title,
          pantheonUntil: plan?.until ?? c.pantheonUntil, pantheonCollectibles: collectibles },
        previous: c.pantheonTitle, grant: plan?.grant ?? null, manual: plan?.manual ?? [], newMonth: plan?.newMonth ?? false,
        potion: potionGiven ? pantheon.POTIONS[potion].name : null, potionPending: potionDue && !potionGiven,
        gift: giftGiven ? giftItem.name : null, giftPending: giftDue && !giftGiven, giftService: giftGiven && giftItem.kind === 'service'
      };
    }, TX_OPTS);
    res.json(out);
  } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message });
    next(e);
  }
});

router.get('/ranks', async (req, res, next) => {
  try {
    const chars = await prisma.character.findMany({
      where: { mode: 'CRIPTA', status: 'APROBADO', owner: { discordId: { not: null } } },
      select: { level: true, owner: { select: { discordId: true } } }
    });
    const byOwner = new Map();
    for (const c of chars) {
      const id = c.owner.discordId;
      if (!byOwner.has(id)) byOwner.set(id, []);
      byOwner.get(id).push(c.level);
    }
    // levels: todos los niveles de sus personajes (el bot da un rol por cada rango distinto); level: el más alto
    res.json([...byOwner].map(([discordId, levels]) => ({
      discordId, level: Math.max(...levels), levels: [...new Set(levels)].sort((a, b) => a - b), characters: levels.length
    })));
  } catch (e) { next(e); }
});

router.post('/sync-dm', async (req, res, next) => {
  try {
    if (!req.user) return res.status(400).json({ error: 'X-Discord-User required' });
    if (req.user.role !== 'PLAYER') return res.json({ role: req.user.role, promoted: false });
    const r = await prisma.user.updateMany({ where: { id: req.user.id, role: 'PLAYER' }, data: { role: 'DM' } });
    if (r.count) {
      await audit({ actorId: req.user.id, action: 'user.role.sync', entityType: 'User', entityId: req.user.id, source: 'BOT',
        before: { role: 'PLAYER' }, after: { role: 'DM' }, reason: 'Tiene el rol de DM en Discord' });
    }
    res.json({ role: 'DM', promoted: r.count > 0 });
  } catch (e) { next(e); }
});

/**
 * Vincula una cuenta web (correo) con el Discord de quien usa el bot. Si el bot ya le había creado una
 * cuenta propia a esa persona, se la pasa a la cuenta web: personajes, misiones que dirige, anotaciones,
 * búsquedas, notificaciones y libros; el rol más alto de las dos queda en la cuenta web.
 * La cuenta vieja del bot queda sin Discord (conserva su historial y la auditoría).
 * Dos pasos: sin `confirm: true` solo devuelve a qué cuenta se vincularía (para que la persona lo confirme
 * en Discord: así nadie puede "regalarle" un código a otro para quedarse con sus personajes).
 * Si el Discord ya pertenece a una cuenta con correo, no se mezcla nada.
 */
const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

router.post('/link', async (req, res, next) => {
  try {
    if (!req.user) return res.status(400).json({ error: 'X-Discord-User required' });
    const code = normalizeCode(req.body?.code);
    if (code.length !== 8) return res.status(400).json({ error: 'El código tiene 8 letras y números (ej. ABCD-EFGH).' });
    const tokenHash = crypto.createHash('sha256').update(code).digest('hex');
    const bot = req.user; // la cuenta que el bot (u otra vez la web) tiene para ese Discord

    const result = await prisma.$transaction(async (tx) => {
      const t = await tx.emailToken.findUnique({ where: { tokenHash }, include: { user: true } });
      if (!t || t.purpose !== 'DISCORD_LINK' || t.usedAt || t.expiresAt <= new Date()) {
        return { error: [400, 'Ese código no sirve o venció. Generá uno nuevo en la web.'] };
      }
      const web = t.user;
      if (web.discordId) return { error: [409, 'Esa cuenta web ya está vinculada con un Discord.'] };
      if (bot.id !== web.id && (bot.email || bot.password)) {
        return { error: [409, 'Tu Discord ya está vinculado a otra cuenta de la web. Si querés cambiarlo, pedile ayuda al Staff.'] };
      }
      if (req.body?.confirm !== true) {
        const email = web.email ? web.email.replace(/^(.).*(@.*)$/, '$1***$2') : null;
        const characters = await tx.character.count({ where: { ownerId: bot.id } });
        return { ok: { preview: true, username: web.username, email, botCharacters: bot.id !== web.id ? characters : 0,
          webCharacters: await tx.character.count({ where: { ownerId: web.id } }) } };
      }
      // Marca el código como usado de forma atómica (dos canjes a la vez: gana uno)
      const claimed = await tx.emailToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
      if (claimed.count !== 1) return { error: [400, 'Ese código ya se usó.'] };

      const moved = {};
      let role = web.role;
      if (bot.id !== web.id) {
        const RANK = { PLAYER: 0, DM: 1, DM_AVANZADO: 2, ADMIN: 3 };
        if (RANK[bot.role] > RANK[web.role]) role = bot.role;
        // Libera el Discord de la cuenta vieja antes de dárselo a la web (es único)
        await tx.user.update({ where: { id: bot.id }, data: { discordId: null } });
        moved.characters = (await tx.character.updateMany({ where: { ownerId: bot.id }, data: { ownerId: web.id } })).count;
        moved.expeditions = (await tx.expedition.updateMany({ where: { dmId: bot.id }, data: { dmId: web.id } })).count;
        moved.searches = (await tx.matchmakingSearch.updateMany({ where: { userId: bot.id }, data: { userId: web.id } })).count;
        moved.notifications = (await tx.notification.updateMany({ where: { userId: bot.id }, data: { userId: web.id } })).count;
        moved.books = (await tx.book.updateMany({ where: { ownerId: bot.id }, data: { ownerId: web.id } })).count;
        // Anotaciones: una por expedición y persona; si ya había una de la cuenta web, queda esa
        const mine = new Set((await tx.expeditionSignup.findMany({ where: { userId: web.id }, select: { expeditionId: true } })).map((s) => s.expeditionId));
        const theirs = await tx.expeditionSignup.findMany({ where: { userId: bot.id }, select: { id: true, expeditionId: true } });
        const free = theirs.filter((s) => !mine.has(s.expeditionId)).map((s) => s.id);
        moved.signups = (await tx.expeditionSignup.updateMany({ where: { id: { in: free } }, data: { userId: web.id } })).count;
      }
      await tx.user.update({ where: { id: web.id }, data: { discordId: bot.discordId, role, avatar: web.avatar || bot.avatar } });
      await audit({ actorId: web.id, action: 'user.discord.link', entityType: 'User', entityId: web.id, source: 'BOT',
        before: { discordId: null, role: web.role }, after: { discordId: bot.discordId, role, retiredAccount: bot.id !== web.id ? bot.id : null, moved } }, tx);
      const characters = await tx.character.count({ where: { ownerId: web.id } });
      return { ok: { linked: true, username: web.username, role, characters, moved } };
    });
    if (result.error) return res.status(result.error[0]).json({ error: result.error[1] });
    res.json(result.ok);
  } catch (e) { next(e); }
});

module.exports = router;
