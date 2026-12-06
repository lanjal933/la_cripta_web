const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');

const DISCORD_ID_RE = /^\d{15,21}$/;

function validBotKey(key) {
  const expected = process.env.BOT_API_KEY;
  if (!expected || expected.length < 32 || typeof key !== 'string' || key.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(key), Buffer.from(expected));
}

const adminDiscordIds = () =>
  (process.env.ADMIN_DISCORD_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);

/**
 * El bot de Discord se autentica con X-Bot-Key y actúa en nombre del usuario que
 * tocó el botón (X-Discord-User). Si ese usuario no existe, se crea como PLAYER.
 * Sin X-Discord-User, el bot actúa como sistema (solo lectura: req.user = null).
 * El rol SIEMPRE sale de la base, nunca de los roles de Discord.
 */
async function botAuth(req, res, next) {
  if (!validBotKey(req.header('X-Bot-Key'))) return res.status(401).json({ error: 'Invalid bot key' });
  req.isBot = true;
  req.source = 'BOT';

  const discordId = req.header('X-Discord-User');
  if (!discordId) {
    req.user = null;
    return next();
  }
  if (!DISCORD_ID_RE.test(discordId)) return res.status(400).json({ error: 'Invalid X-Discord-User' });

  try {
    let user = await prisma.user.findUnique({ where: { discordId }, include: { settings: true } });
    if (!user) {
      const raw = req.header('X-Discord-Username');
      const username = (raw ? decodeURIComponent(raw) : `Usuario ${discordId.slice(-4)}`).slice(0, 32);
      user = await prisma.user.create({
        data: {
          discordId,
          username,
          role: adminDiscordIds().includes(discordId) ? 'ADMIN' : 'PLAYER',
          settings: { create: {} }
        },
        include: { settings: true }
      });
      await prisma.auditLog.create({
        data: { actorId: user.id, action: 'user.create', entityType: 'User', entityId: user.id, source: 'BOT', after: { discordId, role: user.role } }
      });
    }
    req.user = user;
    next();
  } catch (error) {
    // Dos clics simultáneos del mismo usuario nuevo: el segundo choca con el unique y reintenta.
    if (error?.code === 'P2002') return botAuth(req, res, next);
    next(error);
  }
}

// Verifica el JWT (web) o la clave del bot y adjunta req.user.
const auth = async (req, res, next) => {
  if (req.header('X-Bot-Key')) {
    return botAuth(req, res, (err) => {
      if (err) return next(err);
      // Las rutas con `auth` exigen un usuario: el bot debe indicar en nombre de quién actúa.
      if (!req.user) return res.status(400).json({ error: 'X-Discord-User required' });
      next();
    });
  }

  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: { settings: true }
    });
    if (!user || user.tokenVersion !== decoded.tv) {
      return res.status(401).json({ error: 'Invalid token' });
    }
    req.user = user;
    req.source = 'WEB';
    next();
  } catch (error) {
    next(error);
  }
};

// Como `auth`, pero sin credenciales (o con un JWT inválido) sigue como anónimo.
// El bot sin X-Discord-User entra como sistema (req.user = null, req.isBot = true).
const optionalAuth = (req, res, next) => {
  if (req.header('X-Bot-Key')) return botAuth(req, res, next);
  if (!req.header('Authorization')) return next();
  auth(req, { status: () => ({ json: () => next() }) }, next);
};

// Solo el bot (con o sin usuario)
const requireBot = (req, res, next) => (req.isBot ? next() : res.status(403).json({ error: 'Bot only' }));

// Jerarquía: ADMIN ⊇ DM_AVANZADO ⊇ DM ⊇ PLAYER
const ROLE_RANK = { PLAYER: 0, DM: 1, DM_AVANZADO: 2, ADMIN: 3 };

// Exige un rol mínimo. Usar siempre después de `auth`.
const requireRole = (minRole) => (req, res, next) => {
  if (!req.user || ROLE_RANK[req.user.role] < ROLE_RANK[minRole]) {
    return res.status(403).json({
      error: minRole === 'DM' ? 'Tu cuenta no tiene rol de DM en Cripta20. Pedile a un admin que te lo asigne.' : 'Forbidden'
    });
  }
  next();
};

// Como requireRole, pero deja pasar al bot de Discord: él ya decidió por canal y rol de Discord quién
// puede crear y manejar misiones (cada ruta sigue exigiendo ser el DM de la expedición o admin).
const requireRoleOrBot = (minRole) => (req, res, next) => (req.isBot ? next() : requireRole(minRole)(req, res, next));

// ¿Puede el usuario actuar sobre un recurso con dueño? (dueño o rol mínimo)
const isOwnerOr = (user, ownerId, minRole = 'ADMIN') =>
  user.id === ownerId || ROLE_RANK[user.role] >= ROLE_RANK[minRole];

module.exports = auth;
module.exports.auth = auth;
module.exports.requireRole = requireRole;
module.exports.requireRoleOrBot = requireRoleOrBot;
module.exports.requireBot = requireBot;
module.exports.isOwnerOr = isOwnerOr;
module.exports.optionalAuth = optionalAuth;
module.exports.validBotKey = validBotKey;
