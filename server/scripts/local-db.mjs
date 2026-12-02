// Postgres local para desarrollo, sin Docker: `npm run db:local` (dejar la terminal abierta).
// Coincide con DATABASE_URL de .env: postgresql://cripta:cripta_local@localhost:5432/la_cripta
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.local-db');
const pg = new EmbeddedPostgres({
  databaseDir: dir,
  user: 'cripta',
  password: 'cripta_local',
  port: 5432,
  persistent: true,
  // UTF-8 siempre (en Windows initdb toma WIN1252 por defecto y rompe acentos y el ✦)
  initdbFlags: ['--encoding=UTF8', '--locale=C']
});

if (!existsSync(path.join(dir, 'PG_VERSION'))) await pg.initialise();
await pg.start();
try { await pg.createDatabase('la_cripta'); } catch { /* ya existe */ }
console.log('Postgres local listo en localhost:5432 (base la_cripta). Ctrl+C para detenerlo.');

const stop = async () => { await pg.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
