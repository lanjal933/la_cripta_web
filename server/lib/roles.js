// Etapa 6 · Roles globales de Cripta20 (12.1) y qué habilita cada uno.
// La verificación es siempre del servidor: la web solo esconde botones según lo que esto devuelve.
'use strict';

const { atLeast } = require('./characterRules');
const { HttpError } = require('./httpError');

const CONTENT_TOOLS_FREE = () => process.env.CONTENT_TOOLS_PAID !== '1';

const ROLE_LABEL = { PLAYER: 'Jugador', DM: 'DM CRIPTA', DM_AVANZADO: 'DM CRIPTA AVANZADO', ADMIN: 'ADMIN' };
// Lo que el ADMIN asigna desde Gestión de roles. ADMIN se da aparte y con confirmación explícita.
const ASSIGNABLE = ['PLAYER', 'DM', 'DM_AVANZADO'];

/** Qué puede hacer una cuenta, para el servidor y para mostrar u ocultar herramientas. */
function capabilities(user) {
  return {
    createCampaigns: true, // modo libre: cualquiera crea su campaña
    // DM CRIPTA AVANZADO: objetos, rasgos y criaturas propias; entregarlos y asignarlos; bibliotecas compartidas
    createContent: atLeast(user, 'DM_AVANZADO'),
    // Libros de contenido (razas, clases, rasgos, conjuros, objetos): herramienta pública y gratuita por ahora.
    // Para volverla de pago basta con CONTENT_TOOLS_PAID=1: pasa a pedir DM CRIPTA AVANZADO.
    contentTools: CONTENT_TOOLS_FREE() || atLeast(user, 'DM_AVANZADO'),
    admin: atLeast(user, 'ADMIN')
  };
}

/** Corta con 403 si la cuenta no es DM CRIPTA AVANZADO (o ADMIN). */
function requireAdvanced(user) {
  if (!capabilities(user).createContent) {
    throw new HttpError(403, 'Crear o asignar objetos, rasgos y criaturas propias es del rol DM CRIPTA AVANZADO. Pedíselo a la administración de Cripta20.', { needRole: 'DM_AVANZADO' });
  }
}

/**
 * Valida un cambio de rol. Devuelve el rol nuevo o lanza HttpError.
 * - Solo roles conocidos; ADMIN solo con confirmAdmin.
 * - Nadie se quita a sí mismo el ADMIN (para no dejar la plataforma sin administración).
 * - Hace falta un motivo.
 */
function checkRoleChange({ actor, target, role, reason, confirmAdmin, adminCount }) {
  if (!ASSIGNABLE.includes(role) && role !== 'ADMIN') throw new HttpError(400, 'Rol desconocido.');
  if (role === 'ADMIN' && confirmAdmin !== true) throw new HttpError(400, 'Dar el rol ADMIN necesita una confirmación explícita.');
  if (typeof reason !== 'string' || reason.trim().length < 3) throw new HttpError(400, 'Escribí el motivo del cambio (queda en la auditoría).');
  if (target.id === actor.id && role !== 'ADMIN') throw new HttpError(400, 'No podés quitarte tu propio rol de ADMIN.');
  if (target.role === 'ADMIN' && role !== 'ADMIN' && adminCount <= 1) throw new HttpError(400, 'Es la única cuenta ADMIN: asigná otra antes de quitarle el rol.');
  if (target.role === role) throw new HttpError(409, `Ya tiene el rol ${ROLE_LABEL[role]}.`);
  return role;
}

// Categorías de la auditoría (12.3) → prefijos de acción
const AUDIT_CATEGORIES = {
  roles: { label: 'Cambios de rol', actions: ['user.role.'] },
  personajes: { label: 'Modificaciones de personajes', actions: ['character.', 'table.', 'vtt.rest.', 'campaign.character.', 'inventory.', 'wallet.', 'xp.'] },
  objetos: { label: 'Objetos', actions: ['item.', 'inventory.', 'loot.', 'chest.', 'market.'] },
  rasgos: { label: 'Rasgos', actions: ['trait.'] },
  permisos: { label: 'Configuración y permisos', actions: ['campaign.update', 'campaign.member.', 'campaign.invite.', 'book.'] },
  campanas: { label: 'Campañas', actions: ['campaign.create', 'campaign.delete', 'campaign.restore', 'campaign.join'] },
  criaturas: { label: 'Criaturas', actions: ['campaign.creature.', 'admin.creature.'] },
  recursos: { label: 'Recursos', actions: ['vtt.resources', 'table.', 'vtt.act'] },
  combate: { label: 'Combate', actions: ['vtt.combat.'] },
  tiradas: { label: 'Tiradas Cripta', actions: ['vtt.roll.'] },
  sesiones: { label: 'Sesiones', actions: ['campaign.session.'] },
  contenido: { label: 'Fuentes, licencias y revisión', actions: ['admin.source.', 'admin.creature.review', 'admin.creature.restore', 'campaign.creature.restore', 'book.', 'admin.book.', 'campaign.book.'] }
};

/** Filtro de Prisma para la auditoría a partir de la consulta. */
function auditWhere(q = {}) {
  const and = [];
  const s = (v, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const cat = AUDIT_CATEGORIES[s(q.category)];
  if (cat) and.push({ OR: cat.actions.map((a) => (a.endsWith('.') ? { action: { startsWith: a } } : { action: a })) });
  if (s(q.action)) and.push({ action: { startsWith: s(q.action) } });
  if (s(q.entityType)) and.push({ entityType: s(q.entityType) });
  if (s(q.entityId)) and.push({ entityId: s(q.entityId) });
  if (s(q.actorId)) and.push({ actorId: s(q.actorId) });
  if (s(q.actor)) and.push({ actor: { username: { contains: s(q.actor), mode: 'insensitive' } } });
  if (s(q.campaignRef)) and.push({ campaignRef: s(q.campaignRef) });
  const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(s(v)) ? new Date(`${s(v)}T00:00:00.000Z`) : null);
  const from = day(q.from), to = day(q.to);
  if (from) and.push({ createdAt: { gte: from } });
  if (to) and.push({ createdAt: { lt: new Date(to.getTime() + 86400000) } });
  if (s(q.before) && !Number.isNaN(Date.parse(s(q.before)))) and.push({ createdAt: { lt: new Date(s(q.before)) } });
  return and.length ? { AND: and } : {};
}

/** Herramientas de libros de contenido: cualquier cuenta con sesión mientras sea gratuita. */
function requireContentTools(user) {
  if (!capabilities(user).contentTools) {
    throw new HttpError(403, 'Las herramientas de contenido requieren el rol DM CRIPTA AVANZADO.', { needRole: 'DM_AVANZADO' });
  }
}

module.exports = { requireContentTools, ROLE_LABEL, ASSIGNABLE, capabilities, requireAdvanced, checkRoleChange, AUDIT_CATEGORIES, auditWhere };
