// Un único PrismaClient para todo el proceso (evita agotar conexiones).
const { PrismaClient } = require('@prisma/client');

module.exports = new PrismaClient();
