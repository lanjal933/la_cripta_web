const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');

// Verifica el JWT y adjunta req.user. Rechaza tokens revocados (tokenVersion).
const auth = async (req, res, next) => {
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
    next();
  } catch (error) {
    next(error);
  }
};

// Jerarquía: ADMIN ⊇ DM ⊇ PLAYER
const ROLE_RANK = { PLAYER: 0, DM: 1, ADMIN: 2 };

// Exige un rol mínimo. Usar siempre después de `auth`.
const requireRole = (minRole) => (req, res, next) => {
  if (!req.user || ROLE_RANK[req.user.role] < ROLE_RANK[minRole]) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
};

// ¿Puede el usuario actuar sobre un recurso con dueño? (dueño o rol mínimo)
const isOwnerOr = (user, ownerId, minRole = 'ADMIN') =>
  user.id === ownerId || ROLE_RANK[user.role] >= ROLE_RANK[minRole];

module.exports = auth;
module.exports.auth = auth;
module.exports.requireRole = requireRole;
module.exports.isOwnerOr = isOwnerOr;
