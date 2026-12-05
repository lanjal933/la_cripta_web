#!/usr/bin/env node
// Carga o actualiza el catálogo del Mercado: npm run seed:market
require('dotenv').config();
const prisma = require('../lib/prisma');
const { seedMarket } = require('../lib/marketSeed');

seedMarket(prisma)
  .then((counts) => console.log('Catálogo cargado:', JSON.stringify(counts)))
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
