// Rutas públicas (sin sesión). Por ahora: la ficha compartida con enlace.
const express = require('express');
const prisma = require('../lib/prisma');
const rules = require('../lib/characterRules');
const contentBooks = require('../lib/contentBooks');
const World = require('../lib/sheet/world');

const router = express.Router();

const TOKEN_RE = /^[A-Za-z0-9_-]{20,40}$/;

// Objeto del catálogo por slug (para los links del bot de Discord). Datos del catálogo, nada privado.
router.get('/items/:slug', async (req, res, next) => {
  try {
    if (!/^[a-z0-9-]{1,80}$/.test(req.params.slug)) return res.status(404).json({ error: 'Objeto no encontrado' });
    const item = await prisma.item.findUnique({
      where: { slug: req.params.slug },
      select: { slug: true, name: true, type: true, rarity: true, weight: true, value: true, description: true, properties: true }
    });
    if (!item) return res.status(404).json({ error: 'Objeto no encontrado' });
    // Solo se expone la ficha del catálogo, no el resto de las propiedades internas
    const { properties, ...pub } = item;
    res.json({ ...pub, ficha: properties?.ficha || null });
  } catch (e) { next(e); }
});

// Ficha de solo lectura por enlace. Sin datos de contacto del dueño ni notas privadas.
router.get('/characters/:token', async (req, res, next) => {
  try {
    if (!TOKEN_RE.test(req.params.token)) return res.status(404).json({ error: 'Enlace no válido o revocado' });
    const c = await prisma.character.findUnique({
      where: { shareToken: req.params.token },
      select: {
        id: true, shortId: true, mode: true, status: true, name: true, race: true, class: true, background: true,
        level: true, xp: true, weeklyTokens: true, portrait: true, pantheonTitle: true, pantheonUntil: true, pantheonCollectibles: true, sheet: true, createdAt: true, updatedAt: true,
        owner: { select: { username: true } },
        inventory: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true, quantity: true, equipped: true, equipSlot: true, origin: true, createdAt: true,
            item: { select: { id: true, slug: true, name: true, type: true, rarity: true, weight: true, value: true, description: true, properties: true } }
          }
        }
      }
    });
    if (!c || ['ARCHIVADO', 'SUSPENDIDO'].includes(c.status)) return res.status(404).json({ error: 'Enlace no válido o revocado' });

    const { inventory, sheet, ...character } = c;
    const narrative = { ...(sheet?.narrative || {}) };
    delete narrative.notas; // las notas son del jugador
    const { legacy, ...publicSheet } = sheet || {};
    res.set('Cache-Control', 'no-store');
    res.json({
      character: {
        ...character,
        sheet: { ...publicSheet, narrative },
        tier: rules.tierOf(c.level),
        levelUp: null,
        shared: true,
        editable: { fields: [], narrativeOnly: false }
      },
      inventory: { entries: inventory, legacy: [] }
    });
  } catch (error) {
    next(error);
  }
});

// Libros de contenido y si están activos (el asistente oculta lo que sale de libros apagados).
router.get('/books', async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await contentBooks.listBooks());
  } catch (error) {
    next(error);
  }
});

// Opciones que un admin movió de libro (el asistente las necesita para filtrar igual que el servidor).
router.get('/content-overrides', async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await contentBooks.loadOverrides());
  } catch (error) {
    next(error);
  }
});

// Vida de una ciudad: personajes Cripta aprobados que viven ahí (y si están alistados) y cuántos NPCs tiene.
// Sin datos de los dueños. Los NPCs se leen con sesión en /api/npcs.
router.get('/cities/:id', async (req, res, next) => {
  try {
    const city = World.CITY[req.params.id];
    if (!city) return res.status(404).json({ error: 'Ciudad no encontrada' });
    const [residents, npcCount] = await Promise.all([
      prisma.character.findMany({
        where: { residenceCity: city.id, mode: 'CRIPTA', status: 'APROBADO' },
        select: { shortId: true, name: true, race: true, class: true, level: true, portrait: true, enlistedCity: true, enlistedAt: true },
        orderBy: [{ level: 'desc' }, { name: 'asc' }],
        take: 200
      }),
      prisma.npc.count({ where: { city: city.id, deletedAt: null, hiddenAt: null } })
    ]);
    res.json({
      id: city.id, name: city.name, force: city.force, forceNote: city.forceNote, enlistMinLevel: World.ENLIST_MIN_LEVEL,
      residents: residents.map(({ enlistedCity, ...r }) => ({ ...r, enlisted: enlistedCity === city.id })),
      npcCount
    });
  } catch (error) {
    next(error);
  }
});

// Etapa 7 · Registro público de fuentes y licencias del contenido (atribuciones CC BY 4.0)
router.get('/content-sources', async (req, res, next) => {
  try {
    const S = require('../lib/creatures/sources');
    const rows = await prisma.contentSource.findMany({ where: { status: 'APPROVED' }, orderBy: { name: 'asc' } });
    const pub = (s) => ({ key: s.key, name: s.name, kind: s.kind, kindLabel: S.KIND_LABEL[s.kind], author: s.author, license: s.license, attribution: s.attribution, url: s.url, version: s.version });
    res.json([...S.BUILTIN_SOURCES.map(pub), ...rows.map(pub)]);
  } catch (e) { next(e); }
});

module.exports = router;
