-- ============================================================================
-- TEMPORADA 1 "La Plaga Mortífera"  (lanzamiento: 03/01/2027 00:00 hora Argentina)
-- BORRADOR. NO APLICAR todavía: no está en schema.prisma ni en prisma/migrations
-- a propósito, porque el build de Render corre `prisma db push` y lo aplicaría.
-- Convenciones = las del esquema actual: tablas entre comillas con el nombre del
-- modelo Prisma, ids de texto, saldos en blines (Int) por personaje ("Wallet").
-- ============================================================================

-- ─── Temporada y puerta de fecha ────────────────────────────────────────────
CREATE TABLE "Season" (
  "id"        text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "slug"      text NOT NULL UNIQUE,
  "name"      text NOT NULL,
  "startsAt"  timestamptz NOT NULL,
  "endsAt"    timestamptz,
  "lore"      jsonb NOT NULL DEFAULT '{}',   -- nombre, concepto, narrativa
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
INSERT INTO "Season" ("slug","name","startsAt","lore") VALUES
 ('t1-plaga-mortifera','La Plaga Mortífera','2027-01-03T00:00:00-03:00',
  '{"mundo":"Expencior","concepto":"Apocalipsis zombie","enemigo":"Los Rompe Almas","fechaEnElMundo":"3/1/227","ciudadesAtacadas":["Avarus","Fuerte Norte","Adriana","Reino Esmeralda"]}');

-- ─── Facciones y reputación (nivel 3+, se reinicia por temporada) ───────────
CREATE TABLE "Faction" (
  "id"   text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "slug" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "kind" text NOT NULL CHECK ("kind" IN ('CITY','INDEPENDENT')),
  "city" text,
  "active" boolean NOT NULL DEFAULT true
);
CREATE TABLE "FactionLevel" (               -- qué se obtiene en cada nivel
  "factionId" text NOT NULL REFERENCES "Faction"("id") ON DELETE CASCADE,
  "level"     int  NOT NULL CHECK ("level" >= 1),
  "pointsRequired" int NOT NULL,
  "rewardItemId" text REFERENCES "Item"("id"),
  "rewardText"   text,
  PRIMARY KEY ("factionId","level")
);
CREATE TABLE "FactionMembership" (
  "id"          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "seasonId"    text NOT NULL REFERENCES "Season"("id"),
  "characterId" text NOT NULL REFERENCES "Character"("id") ON DELETE CASCADE,
  "factionId"   text NOT NULL REFERENCES "Faction"("id"),
  "points"      int  NOT NULL DEFAULT 0 CHECK ("points" >= 0),
  "joinedAt"    timestamptz NOT NULL DEFAULT now(),
  "leftAt"      timestamptz,
  "rejoinAfter" timestamptz                  -- salir = perder puntos + 3 días de espera
);
-- una sola facción activa por personaje y temporada
CREATE UNIQUE INDEX "FactionMembership_active" ON "FactionMembership"("seasonId","characterId") WHERE "leftAt" IS NULL;
CREATE TABLE "ReputationEvent" (
  "id"          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "seasonId"    text NOT NULL REFERENCES "Season"("id"),
  "characterId" text NOT NULL REFERENCES "Character"("id") ON DELETE CASCADE,
  "factionId"   text NOT NULL REFERENCES "Faction"("id"),
  "points"      int  NOT NULL,
  "source"      text NOT NULL,               -- expedicion_global | mision_faccion | admin
  "expeditionId" text REFERENCES "Expedition"("id"),
  "idempotencyKey" text UNIQUE,
  "createdAt"   timestamptz NOT NULL DEFAULT now()
);
-- Marca de misión de temporada / de facción en expediciones existentes
ALTER TABLE "Expedition"
  ADD COLUMN "seasonId" text REFERENCES "Season"("id"),
  ADD COLUMN "isSeasonal" boolean NOT NULL DEFAULT false,
  ADD COLUMN "factionId" text REFERENCES "Faction"("id"),   -- misión de facción
  ADD COLUMN "guildId"   text;                              -- partida gremial (FK abajo)

-- ─── Gremios ────────────────────────────────────────────────────────────────
CREATE TABLE "Guild" (
  "id"        text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "name"      text NOT NULL UNIQUE,
  "banner"    jsonb NOT NULL DEFAULT '{}',   -- estandarte
  "ideals"    text,
  "maxMembers" int NOT NULL DEFAULT 20 CHECK ("maxMembers" = 20),  -- confirmado: 20 miembros
  "vault"     int NOT NULL DEFAULT 0 CHECK ("vault" >= 0),
  "discordRoleId" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "disbandedAt" timestamptz
);
CREATE TABLE "GuildMember" (
  "id"          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "guildId"     text NOT NULL REFERENCES "Guild"("id") ON DELETE CASCADE,
  "characterId" text NOT NULL UNIQUE REFERENCES "Character"("id") ON DELETE CASCADE, -- un gremio por PJ
  "rank"        text NOT NULL DEFAULT 'MEMBER' CHECK ("rank" IN ('LEADER','GENERAL','MEMBER')),
  "paidUntil"   timestamptz NOT NULL,        -- cuota mensual (mín. 70 blines)
  "joinedAt"    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE "GuildPayment" (                -- fundación 700, ingreso ≥100, cuotas ≥70
  "id"          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "guildId"     text NOT NULL REFERENCES "Guild"("id") ON DELETE CASCADE,
  "characterId" text REFERENCES "Character"("id"),
  "kind"        text NOT NULL CHECK ("kind" IN ('FOUNDING','ENTRY','DUES','TRIBUTE')),
  "amount"      int  NOT NULL CHECK ("amount" >= 0),
  "idempotencyKey" text UNIQUE,
  "createdAt"   timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE "GuildThread" (                 -- foro propio del gremio
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "guildId" text NOT NULL REFERENCES "Guild"("id") ON DELETE CASCADE,
  "authorId" text NOT NULL REFERENCES "User"("id"),
  "title" text NOT NULL, "body" text NOT NULL,
  "parentId" text REFERENCES "GuildThread"("id") ON DELETE CASCADE,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE "Expedition" ADD CONSTRAINT "Expedition_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id");

-- ─── Propiedades: hogares y talleres ────────────────────────────────────────
CREATE TABLE "Property" (
  "id"          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "characterId" text NOT NULL REFERENCES "Character"("id") ON DELETE CASCADE,
  "kind"        text NOT NULL CHECK ("kind" IN ('HOME','WORKSHOP')),
  "subtype"     text,        -- taller: LABORATORIO|FORJA|PARQUE|ASERRADERO|SAGRARIO|ENCANTADOR
  "city"        text NOT NULL,
  "plot"        int,         -- "cuadro" disponible en la ciudad
  "level"       int  NOT NULL DEFAULT 1 CHECK ("level" BETWEEN 1 AND 4),
  "rooms"       jsonb NOT NULL DEFAULT '[]', -- habitaciones elegidas (santuario, bóveda, biblioteca…)
  "paidUntil"   timestamptz NOT NULL,        -- mantenimiento mensual
  "status"      text NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE','LAPSED','SOLD')),
  "createdAt"   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX "Property_plot" ON "Property"("city","plot") WHERE "plot" IS NOT NULL AND "status" <> 'SOLD';
CREATE TABLE "PropertyTier" (                -- tabla de precios (editable sin deploy)
  "kind" text NOT NULL, "subtype" text NOT NULL DEFAULT '', "level" int NOT NULL,
  "price" int NOT NULL, "monthly" int NOT NULL, "assaultProtection" int NOT NULL DEFAULT 0,
  PRIMARY KEY ("kind","subtype","level")
);
INSERT INTO "PropertyTier" VALUES
 ('HOME','',1,3000,200,40),('HOME','',2,4000,300,5),('HOME','',3,6000,600,5),('HOME','',4,0,600,5),
 ('WORKSHOP','LABORATORIO',1,6000,450,0),('WORKSHOP','FORJA',1,5000,400,0),
 ('WORKSHOP','PARQUE',1,5000,400,0),('WORKSHOP','ASERRADERO',1,3500,200,0),
 ('WORKSHOP','SAGRARIO',1,5000,400,0),('WORKSHOP','ENCANTADOR',1,8000,500,0);
CREATE TABLE "PropertyBuff" (                -- buffs temporales de "Santuario de Descanso", ingresos pasivos
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "propertyId" text NOT NULL REFERENCES "Property"("id") ON DELETE CASCADE,
  "kind" text NOT NULL, "payload" jsonb NOT NULL DEFAULT '{}',
  "grantedAt" timestamptz NOT NULL DEFAULT now(), "consumedAt" timestamptz,
  "weekKey" text, UNIQUE ("propertyId","kind","weekKey")
);

-- ─── Escondites (H.O.) y guerras gremiales ──────────────────────────────────
CREATE TABLE "Hideout" (
  "id"       text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "guildId"  text NOT NULL UNIQUE REFERENCES "Guild"("id") ON DELETE CASCADE,
  "mapCell"  text NOT NULL UNIQUE,             -- un cuadro, un gremio
  "level"    int  NOT NULL DEFAULT 1 CHECK ("level" BETWEEN 1 AND 6),
  "vaultBlines" int NOT NULL DEFAULT 0 CHECK ("vaultBlines" >= 0),
  "shieldUntil" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE "HideoutTier" (
  "level" int PRIMARY KEY, "rooms" int NOT NULL, "maxTroops" int NOT NULL, "maxTraps" int NOT NULL,
  "storageSlots" int NOT NULL, "price" int NOT NULL, "unlocksWars" boolean NOT NULL DEFAULT false,
  "isMiniFaction" boolean NOT NULL DEFAULT false,
  "requiredPatrons" int NOT NULL DEFAULT 0,        -- nivel 6: 2 patrons Esmeralda o superior en el gremio
  "memberMonthlyBlines" int NOT NULL DEFAULT 0,    -- nivel 6: 40 a todos...
  "perExtraPatronBlines" int NOT NULL DEFAULT 0    -- ...+20 por cada patron adicional
);
-- Valores del documento. Salas: 2 (N1-2), 3 (N3-4), 4 (N5), 5 (N6: "+1 sala").
-- Almacén: la fila "?" son PROPUESTAS mías (el doc tenía un error de tipeo; debe crecer): confirmar.
INSERT INTO "HideoutTier" ("level","rooms","maxTroops","maxTraps","storageSlots","price","unlocksWars","isMiniFaction","requiredPatrons","memberMonthlyBlines","perExtraPatronBlines") VALUES
 (1,2,10,5,20,2000,false,false,0,0,0),
 (2,2,25,10,30,500,true,false,0,0,0),
 (3,3,40,15,40,1000,true,false,0,0,0),
 (4,3,60,20,50,1500,true,false,0,0,0),
 (5,4,80,30,60,2000,true,true,0,0,0),   -- slots 60 = ?
 (6,5,100,40,70,0,true,true,2,40,20);   -- slots 70 = ?; se desbloquea con 2 patrons, no con blines
CREATE TABLE "HideoutStorage" (
  "hideoutId" text NOT NULL REFERENCES "Hideout"("id") ON DELETE CASCADE,
  "itemId" text NOT NULL REFERENCES "Item"("id"), "quantity" int NOT NULL CHECK ("quantity" > 0),
  PRIMARY KEY ("hideoutId","itemId")
);
CREATE TABLE "HideoutProduction" (            -- una elección por semana
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "hideoutId" text NOT NULL REFERENCES "Hideout"("id") ON DELETE CASCADE,
  "weekKey" text NOT NULL,
  "choice" text NOT NULL CHECK ("choice" IN ('EXTRACCION','PEAJE','ENFERMERIA','RECLUTAMIENTO')),
  "result" jsonb NOT NULL DEFAULT '{}', "settledAt" timestamptz,
  UNIQUE ("hideoutId","weekKey")
);
CREATE TABLE "HideoutUnit" (                  -- tropas y defensas asignadas a salas
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "hideoutId" text NOT NULL REFERENCES "Hideout"("id") ON DELETE CASCADE,
  "kind" text NOT NULL CHECK ("kind" IN ('MELE','RANGO','CONJURADOR','TRAMPA','TORRETA')),
  "damage" int NOT NULL, "range" int NOT NULL, "hp" int NOT NULL,
  "room" int CHECK ("room" BETWEEN 1 AND 5)   -- máx. 5 por sala (se valida en la transacción)
);
CREATE TABLE "GuildWar" (
  "id"           text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "attackerGuildId" text NOT NULL REFERENCES "Guild"("id"),
  "defenderHideoutId" text NOT NULL REFERENCES "Hideout"("id"),
  "generalId"    text NOT NULL REFERENCES "Character"("id"),
  "participants" text[] NOT NULL,              -- mín. 3 conectados
  "formation"    jsonb NOT NULL,               -- hasta 10 unidades
  "weekKey"      text NOT NULL,                -- tope 2 ataques/semana por gremio
  "status"       text NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING','RESOLVED','CANCELLED')),
  "outcome"      text CHECK ("outcome" IN ('ATTACKER_WIN','DEFENDER_WIN')),
  "log"          jsonb,                         -- registro privado sala por sala
  "seed"         text NOT NULL,                 -- semilla de dados: resultado reproducible/auditable
  "createdAt"    timestamptz NOT NULL DEFAULT now(), "resolvedAt" timestamptz
);

-- ─── Mercado vivo y fabricación ─────────────────────────────────────────────
CREATE TABLE "CityTrade" (
  "city" text PRIMARY KEY, "specialty" text NOT NULL,   -- Esmeralda=Monturas, Fuerte Norte=Forjados…
  "tariffPct" int NOT NULL DEFAULT 10
);
CREATE TABLE "MarketPrice" (
  "itemId" text NOT NULL REFERENCES "Item"("id"), "city" text NOT NULL REFERENCES "CityTrade"("city"),
  "weekKey" text NOT NULL,
  "minPct" int NOT NULL DEFAULT 70, "maxPct" int NOT NULL DEFAULT 95,  -- venta a NPC: 70–95% del base
  "currentPct" int NOT NULL, "volumeSold" int NOT NULL DEFAULT 0, "volumeBought" int NOT NULL DEFAULT 0,
  PRIMARY KEY ("itemId","city","weekKey")
);
CREATE TABLE "Material" (
  "itemId" text PRIMARY KEY REFERENCES "Item"("id"),
  "category" text NOT NULL CHECK ("category" IN ('MINERAL','HIERBA','ANIMAL','MAGIA_TANGIBLE','ESPECIAL'))
);
CREATE TABLE "Recipe" (
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "resultItemId" text NOT NULL REFERENCES "Item"("id"),
  "workshop" text NOT NULL,                     -- LABORATORIO|FORJA|…
  "blinesCost" int NOT NULL DEFAULT 0,          -- 0 con taller propio
  "craftMinutes" int NOT NULL DEFAULT 0, "active" boolean NOT NULL DEFAULT true
);
CREATE TABLE "RecipeIngredient" (
  "recipeId" text NOT NULL REFERENCES "Recipe"("id") ON DELETE CASCADE,
  "itemId" text NOT NULL REFERENCES "Item"("id"), "quantity" int NOT NULL CHECK ("quantity" > 0),
  PRIMARY KEY ("recipeId","itemId")
);
CREATE TABLE "CraftJob" (
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "characterId" text NOT NULL REFERENCES "Character"("id") ON DELETE CASCADE,
  "recipeId" text NOT NULL REFERENCES "Recipe"("id"),
  "propertyId" text REFERENCES "Property"("id"),
  "status" text NOT NULL DEFAULT 'RUNNING' CHECK ("status" IN ('RUNNING','DONE','CLAIMED')),
  "finishesAt" timestamptz NOT NULL, "idempotencyKey" text UNIQUE,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

-- ─── Índices ────────────────────────────────────────────────────────────────
CREATE INDEX ON "FactionMembership"("characterId");
CREATE INDEX ON "ReputationEvent"("characterId","seasonId");
CREATE INDEX ON "GuildMember"("guildId");
CREATE INDEX ON "GuildPayment"("guildId","createdAt");
CREATE INDEX ON "Property"("characterId");
CREATE INDEX ON "GuildWar"("attackerGuildId","weekKey");
CREATE INDEX ON "GuildWar"("defenderHideoutId");
CREATE INDEX ON "CraftJob"("characterId","status");
CREATE INDEX ON "Expedition"("seasonId");

-- Los valores de 2 patrons "Esmeralda o más" se leen de Character.pantheonTitle/pantheonUntil
-- (plan activo). Regla en el backend, no acá: Hideout nivel 6 solo si el conteo se mantiene.
-- (Mercado Negro: eliminado del alcance, no hay tabla.)

-- ─── Seguridad: RLS en TODO lo nuevo, sin políticas = denegado vía Data API ─
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['Season','Faction','FactionLevel','FactionMembership','ReputationEvent',
    'Guild','GuildMember','GuildPayment','GuildThread','Property','PropertyTier','PropertyBuff',
    'Hideout','HideoutTier','HideoutStorage','HideoutProduction','HideoutUnit','GuildWar',
    'CityTrade','MarketPrice','Material','Recipe','RecipeIngredient','CraftJob']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM anon, authenticated', t);
  END LOOP;
END $$;
