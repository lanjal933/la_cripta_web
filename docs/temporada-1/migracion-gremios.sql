-- Gremios (Temporada 1). NO aplicar antes del lanzamiento y solo con el OK del dueño.
-- Las tablas Guild, GuildMember, GuildPayment, Hideout, HideoutTier y GuildWar ya están en migracion-borrador.sql.
-- Esto agrega lo que el sistema de gremios necesita encima.
ALTER TYPE "TransactionType" ADD VALUE IF NOT EXISTS 'GUILD';

-- Rango: LEADER | COLEADER | MEMBER (antes decía GENERAL).
UPDATE "GuildMember" SET "rank" = 'COLEADER' WHERE "rank" = 'GENERAL';

CREATE TABLE IF NOT EXISTS "GuildInvite" (
  "id"          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "guildId"     text NOT NULL REFERENCES "Guild"("id") ON DELETE CASCADE,
  "characterId" text NOT NULL REFERENCES "Character"("id") ON DELETE CASCADE,
  "rank"        text NOT NULL DEFAULT 'MEMBER' CHECK ("rank" IN ('LEADER','COLEADER','MEMBER')),
  "invitedById" text NOT NULL,
  "expiresAt"   timestamptz NOT NULL,
  "createdAt"   timestamptz NOT NULL DEFAULT now(),
  UNIQUE ("guildId","characterId")
);
CREATE INDEX IF NOT EXISTS "GuildInvite_characterId_idx" ON "GuildInvite"("characterId");

-- Una sola cabeza por gremio, y a lo sumo un colíder.
CREATE UNIQUE INDEX IF NOT EXISTS "GuildMember_one_leader" ON "GuildMember"("guildId") WHERE "rank" = 'LEADER';
CREATE UNIQUE INDEX IF NOT EXISTS "GuildMember_one_coleader" ON "GuildMember"("guildId") WHERE "rank" = 'COLEADER';

-- Los niveles del H.O. se leen de server/data/season1/guilds.json (la tabla HideoutTier del borrador queda como referencia).
