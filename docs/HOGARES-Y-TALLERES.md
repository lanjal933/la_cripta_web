# Hogares y Talleres · diseño del sistema (v3, aprobado)

> **Estado (21/12/2026):** backend y bot escritos en la rama **`hogares-hilos`** del repo `backend` (sin desplegar).
> La web (`pages/mapa-interactivo.html`) ya usa la API real: no hay modo demo ni estado en memoria.
>
> - Reglas y cifras (**fuente única de verdad**): `server/lib/housingRules.js`. La web las lee de `GET /api/properties/config`.
> - Operaciones contra la base: `server/lib/housingService.js` · rutas: `server/routes/properties.js`.
> - Bot: `bot/cogs/dnd/hogares.py` (hilos privados, informes y asaltos).
> - Catálogo (nombres, tiers, ciudades, mismos ids que el mapa): `server/lib/housingCatalog.js`, generado desde las
>   filas de `PROPERTY_ART` del mapa.

---

## 1. Las reglas en pocas líneas

1. **Un hogar y un taller por PJ verificado** (Cripta + aprobado). Se comprueba en el servidor.
2. **Todo vive en la cuenta de la web**: propiedades, almacén, depósito y bonificaciones se guardan en la base,
   ligados al usuario. Sin sesión, el mapa es de solo lectura y pide iniciar sesión.
3. **Ninguna propiedad cuesta menos de 600 Blines** (suelo duro, también después del multiplicador de ciudad).
4. **Al comprar se elige el tipo**: casa (Santuario, Teatro, Biblioteca…) u oficio del taller. Se puede cambiar
   pagando una reforma (10 % del precio base).
5. **La bonificación se marca en el PJ** (`Character.hogar`) y se ve en su hoja. Solo vale si la propiedad está
   intacta y al día con los impuestos. Son **propuestas de reglas**.
6. **Almacén real**: se guardan objetos del inventario del PJ (no Blines declarados). Capacidad por tier.
7. **Seguridad real**: cada tier tiene seguridad 0-100; en robos y asaltos cada montón del almacén se salva solo
   si el d100 sale ≤ seguridad. Se puede mejorar pagando (cerradura, guardia).
8. **Todo automático**: cada mes el impuesto se cobra solo de la cartera y el servidor tira 1d100 contra la CD.
   Cada semana, cada ciudad sufre un asalto (1d10 de motivo y 1d100 por propiedad). Nadie decide ni fuerza tiradas:
   **no hay herramientas de DM**.
9. **Vender es un botón** (mapa y hilo de Discord): 50 % a la ciudad (70 % en garantía), ×0,7 si está dañada;
   los objetos del almacén vuelven al inventario. Luego, 7 días sin poder comprar en esa ranura.
10. **Garantía de 3 meses**: se tira igual y se ve, pero lo peor es un daño leve (y no hay embargo).

## 2. Tiers y precios

Precio e impuesto base (× multiplicador de ciudad, redondeo a 10, **mínimo 600**). El T0 (choza de 120) y el
alquiler de cuarto se eliminaron; las antiguas chozas de Puerto Inicio son ahora casuchas T1.

### Hogares

| Tier | Nombre | Precio | Impuesto/mes | Seguridad | Almacén | Bonificación |
|---|---|---|---|---|---|---|
| T1 | Casucha / cabaña humilde | 600 | 24 | 10 | 4 objetos | ninguna |
| T2 | Casa | 2.500 | 90 | 35 | 12 | del tipo (menor) |
| T3 | Casa grande | 8.000 | 240 | 55 | 25 | del tipo (menor) |
| T4 | Mansión / torre | 25.000 | 750 | 75 | 50 | del tipo (mejorada) |
| T5 | Finca / palacete | 60.000 | 1.500 | 90 | 100 | del tipo (mejorada) |

### Talleres

| Tier | Nombre | Precio | Impuesto/mes | Seguridad | Almacén | Descuento de oficio |
|---|---|---|---|---|---|---|
| T1 | Puesto / banco de trabajo | 600 | 20 | 10 | 4 | ninguno |
| T2 | Taller básico | 1.800 | 65 | 30 | 10 | −5 % |
| T3 | Taller equipado | 6.000 | 180 | 50 | 20 | −10 % |
| T4 | Gran taller / forja / laboratorio | 20.000 | 600 | 70 | 40 | −15 % |

El T1 es la opción pobre y **abismalmente peor**: cerrojo de madera (seguridad 10), almacén de 4 objetos, sin
bonificación y la CD de pérdida más alta (8 base, contra 3 del T2).

### Precio final por ciudad (hogar; los talleres siguen la misma proporción)

| Ciudad | × | T1 | T2 | T3 | T4 | T5 |
|---|---|---|---|---|---|---|
| Puerto Inicio | 1 | 600 | 2.500 | 8.000 | 25.000 | 60.000 |
| Fuerte Norte | 1,05 | 630 | 2.630 | 8.400 | 26.250 | 63.000 |
| Avarus | 1,3 | 780 | 3.250 | 10.400 | 32.500 | 78.000 |
| Mordicuis | 1,15 | 690 | 2.880 | 9.200 | 28.750 | 69.000 |
| Reino Esmeralda | 1 | 600 | 2.500 | 8.000 | 25.000 | 60.000 |
| Ariana | 0,95 | **600** (suelo) | 2.380 | 7.600 | 23.750 | 57.000 |
| Thalassil | 1,2 | 720 | 3.000 | 9.600 | 30.000 | 72.000 |

Bastión Críptico: no se vende nada.

## 3. Tipos de casa y bonificaciones (propuesta de reglas)

Solo tiers 2 a 5. Columna «T2-T3» y «T4-T5». Se aplican si la casa está **intacta y sin mora**.

| Tipo | T2-T3 | T4-T5 |
|---|---|---|
| Santuario | Tras un descanso largo en casa: ventaja en la próxima salvación contra miedo | … y 1 dado de inspiración (d4) |
| Teatro | El día después de descansar en casa: +1 a Interpretación | Ventaja en Interpretación y +1 a Persuasión |
| Biblioteca | Una vez por sesión: +1 a una prueba de Arcanos, Historia, Naturaleza o Religión | +2 |
| Cuartel / sala de armas | Una vez por sesión: +1 a una tirada de iniciativa | +2 |
| Invernadero / jardín | Cada semana: 1 poción de curación menor casera (1d4+1, caduca en 7 días) | Poción de curación (2d4+2) |
| Observatorio | Una vez por sesión: +1 a Percepción o Supervivencia de noche | Ventaja en una de esas pruebas |
| Taberna privada | Al empezar la sesión: 1 rumor del DM sobre la ciudad | 1 rumor y +1 a Perspicacia ese día |
| Cámara del tesoro | Sin bonificación para el PJ: **seguridad +10 y almacén ×1,5** (efecto del sistema) | igual |

Talleres (oficio): Herrería, Botica / alquimia, Carpintería, Joyería, Estudio arcano, Cocina, Peletería, Cuerdas y
velas. Descuento al fabricar los objetos de ese oficio: −5 % (T2), −10 % (T3), −15 % (T4).

Reforma (cambiar tipo u oficio): 10 % del precio base. Si el nuevo tipo tiene menos almacén, hay que sacar objetos antes.

La hoja del PJ (`js/character/sheet-view.js`) muestra «Hogar: <tipo> (T<n>) · <propiedad>, <ciudad> · <bonificación>»
(tachada si está inactiva). El servidor actualiza `Character.hogar` en cada compra, venta, reforma, daño, reparación,
mes y asalto.

## 4. Almacén, seguridad y robos

- **Guardar**: desde «Mis propiedades» se mueve un objeto (o parte de un montón) del inventario del PJ dueño al
  almacén. No se pueden guardar objetos equipados, contenedores con cosas dentro ni servicios. Capacidad en
  unidades (ver tablas).
- **Sacar**: vuelve al inventario con su procedencia original.
- **Robo**: en un saqueo del mes o en un asalto que roba, cada montón tira 1d100: si sale **> seguridad**, se
  llevan `ceil(cantidad × (100 − seguridad) / 100)` unidades (el doble si el asalto además daña la casa). Los objetos
  robados **desaparecen** del almacén. La Póliza del Gremio **no devuelve objetos**, solo Blines.
- **Mejoras de seguridad** (una vez cada una, en orden): Cerradura reforzada +15 (10 % del precio base) y Guardia
  contratada +20 (20 %). Máximo 95.
- **Pérdida de la propiedad**: lo que quede en el almacén pasa al **Depósito municipal**; se recupera desde la web
  pagando el 10 % del valor de los objetos.
- **Venta**: el almacén vuelve entero al inventario, sin coste.

## 5. El mes, automático

Fecha: cada 30 días desde la compra. Lo resuelve la API cuando el bot llama a `POST /api/properties/bot/tick`
(cada hora). Es idempotente: cada mes es una fila única (`CicloMensual`) y su número se reserva antes de tirar.

1. **Cobro**: si el **pago automático** está activo (por defecto) y el saldo alcanza, se cobra impuesto + deuda +
   cuota de la póliza (no se cobra la cuota el mes en que se contrató). Si no alcanza o el pago está pausado,
   cuenta como **no pagado**: deuda, mora +1, se cancela la póliza y la CD sube +15.
2. **Embargo**: 2 meses seguidos sin pagar (fuera de la garantía) → se pierde sin tirada.
3. **Tirada**: 1d100. ≤ CD → evento grave (se pierde) · ≤ CD + banda → evento leve (dañada; si ya estaba dañada,
   se pierde) · más alto → mes tranquilo. Si hay evento, un 2.º d100 elige cuál según la ciudad.
4. **Garantía** (meses 1 a 3): una pérdida queda en daño leve, reparación a mitad de precio.
5. **Informe**: el bot lo publica en el hilo privado del dueño (dado, CD, evento, efectos, objetos robados, saldo y
   próxima fecha).

CD = `cdBase[tier] × riesgo de la ciudad` (mín. 1, máx. 95). cdBase: T1 8 · T2 3 · T3 2 · T4 2 · T5 1.
Banda de daño: T1 20 · T2 8 · T3 6 · T4 5 · T5 4. Riesgo: Puerto ×1,1 · Fuerte ×0,9 · Avarus ×1,1 · Mordicuis ×1,2
· Esmeralda ×1 · Ariana ×0,9 · Thalassil ×0,8.

**CD mensual resultante** (pagado / se daña hasta / *sin pagar*):

| Tier | Puerto | Fuerte | Avarus | Mordicuis | Esmeralda | Ariana | Thalassil |
|---|---|---|---|---|---|---|---|
| T1 | 9 / 31 / *24* | 7 / 25 / *22* | 9 / 31 / *24* | 10 / 34 / *25* | 8 / 28 / *23* | 7 / 25 / *22* | 6 / 22 / *21* |
| T2 | 3 / 12 / *18* | 3 / 10 / *18* | 3 / 12 / *18* | 4 / 14 / *19* | 3 / 11 / *18* | 3 / 10 / *18* | 2 / 8 / *17* |
| T3 | 2 / 9 / *17* | 2 / 7 / *17* | 2 / 9 / *17* | 2 / 9 / *17* | 2 / 8 / *17* | 2 / 7 / *17* | 2 / 7 / *17* |
| T4 | 2 / 8 / *17* | 2 / 7 / *17* | 2 / 8 / *17* | 2 / 8 / *17* | 2 / 7 / *17* | 2 / 7 / *17* | 2 / 6 / *17* |
| T5 | 1 / 5 / *16* | — | 1 / 5 / *16* | — | — | — | — |

Eventos del mes (2.º d100, pesos × peso de la ciudad): incendio 25, saqueo 30 (roba objetos), plaga 15, deuda 10, y
el propio de la ciudad 25: marea (Puerto, Ariana, Thalassil), nieve/derrumbe (Fuerte), expropiación (Mordicuis),
robo de joyas/auditoría (Avarus, roba objetos), el bosque reclama (Esmeralda).

## 6. Asaltos semanales

Cada semana (empieza el **lunes**, hora de Argentina) cada ciudad con propiedades activas sufre un asalto. Se
resuelve en la primera vuelta del bot de la semana; es idempotente (`AsaltoCiudad` único por ciudad y semana).

1. **1d10 de motivo**:

| d10 | Motivo | Severidad | Roba objetos | Narración |
|---|---|---|---|---|
| 1 | Bandidos del camino | leve | sí | Una banda baja de los caminos al caer la noche y prueba puertas y ventanas. |
| 2 | Culto de Bane | media | no | Encapuchados marcan puertas con el puño negro y prenden fuego a las que se resisten. |
| 3 | Goblinoides hambrientos | media | sí | Una horda de goblins y osgos entra por las alcantarillas buscando comida… y lo que brille. |
| 4 | Piratas de la Bahía | media | sí | Velas negras al amanecer: los piratas desembarcan, saquean y se van con la marea. |
| 5 | Contrabandistas | leve | sí | Usan los sótanos como escondite y se llevan algo «por las molestias». |
| 6 | Gremio de ladrones | leve | sí | Una noche de trabajo fino: cerraduras abiertas sin ruido y almacenes vaciados. |
| 7 | Monstruo del bosque | grave | no | Algo enorme sale de la espesura y arrasa tejados y paredes a su paso. |
| 8 | Mercenarios sin paga | media | sí | Una compañía que nadie pagó decide cobrarse en la ciudad, casa por casa. |
| 9 | Saqueadores de ruinas | leve | sí | Buscadores de tesoros sin escrúpulos confunden la ciudad con una ruina más. |
| 10 | Caos mágico | grave | no | Una tormenta arcana descontrolada: muros que se derriten, puertas que dan a ninguna parte. |

2. **Por cada propiedad**, 1d100 contra la **CD de asalto**:
   `CD = round(cdBase[tier] × severidad × (1 − seguridad/200))` (mín. 1) y
   `banda = round(bandaDano[tier] × severidad × (100 − seguridad)/100)`.
   cdBase: T1 6 · T2 3 · T3 2 · T4 1 · T5 1. bandaDano: T1 25 · T2 12 · T3 8 · T4 6 · T5 4.
   Severidad: leve ×0,5 · media ×1 · grave ×1,5.
   - ≤ CD → **pérdida automática** (en garantía, daño leve) · ≤ CD + banda → **daño** (si ya estaba dañada,
     pérdida) · más alto → sin efecto.
   - Si el motivo roba: robo de objetos según la seguridad (aunque no haya daño).

**CD de asalto con la seguridad base del tier** (pérdida / se daña hasta):

| Tier (seg.) | leve | media | grave |
|---|---|---|---|
| T1 (10) | 3 / 14 | 6 / 29 | 9 / 43 |
| T2 (35) | 1 / 5 | 2 / 10 | 4 / 16 |
| T3 (55) | 1 / 3 | 1 / 5 | 2 / 7 |
| T4 (75) | 1 / 2 | 1 / 3 | 1 / 3 |
| T5 (90) | 1 / 1 | 1 / 1 | 1 / 2 |

3. **Avisos**: un embed por ciudad en el canal público **`ASALTOS_CHANNEL_ID`** (por defecto `1584233531763196027`)
   con el motivo, el d10 y el resumen (solo nombre del PJ, propiedad y resultado; los que no sufrieron nada se
   cuentan, no se nombran). El detalle (dado, CD, seguridad, objetos robados) va al hilo privado de cada dueño.
4. **Mapa**: la vista de cada ciudad muestra «Último asalto» (motivo, d10, semana y resumen), leído de la API.

## 7. Estados, póliza y venta

- **Intacta → Dañada → Perdida.** Dañada: sin bonificación hasta repararla (15-30 % del precio base; mitad en
  garantía), vale un 30 % menos al venderla y otro golpe la pierde.
- **Póliza del Gremio**: 3 % del precio base al mes (la primera cuota al contratar). Si la propiedad se pierde por un
  evento o un asalto (no por embargo), devuelve el 50 % del precio base en Blines. Se cancela si un mes no se paga.
- **Vender** (solo a la ciudad): 70 % en garantía, 50 % después, ×0,7 dañada. Objetos al inventario. 7 días de
  bloqueo en esa ranura. La venta entre jugadores no existe (la API responde 501).

## 8. El hilo privado de Discord

- Uno por jugador con propiedades y Discord vinculado, en el canal **`HOGARES_CHANNEL_ID`** (por defecto
  `1584093316981465138`). Se crea solo; si se archiva se reabre y si se borra se crea otro.
- Recibe el informe de cada mes y el detalle de cada asalto, con botones de acciones **voluntarias**: Vender (con
  confirmación), Reparar, Póliza, Mejorar seguridad y Pausar/activar pago automático. No hay botones para decidir el
  mes ni comandos de DM.
- `/hogar` muestra el estado: CD, seguridad, almacén, bonificación y próximo mes.
- Si un canal no es de texto o faltan permisos, el bot lo registra y avisa en `HOGARES_ADMIN_CHANNEL_ID`.

## 9. API (`/api/properties`)

```
GET  /config                         → { rules }   (cifras para la web)
GET  /?city=<id>                     → { properties:[…], ultimoAsalto }
GET  /raids                          → { raids:[último asalto por ciudad] }
GET  /me                             → { characters, tenencias, inventory, deposit, thread }   (todo de la cuenta)
POST /buy        { characterId, propertyId, tipo }
POST /sell       { tenenciaId }                       POST /repair   { tenenciaId }
POST /insure     { tenenciaId, active }               POST /autopay  { tenenciaId, active }
POST /reform     { tenenciaId, tipo }                 POST /security { tenenciaId }
POST /store      { tenenciaId, entryId, quantity }    POST /retrieve { stackId, quantity }
POST /deposit/recover { depositId }
— bot (X-Bot-Key) —  POST /bot/tick · GET /bot/pending · PUT /bot/threads · POST /bot/ack { kind: cycle|raid|affected }
```

Errores: 400 datos · 402 saldo · 403 PJ no verificado · 404 · 409 ranura ocupada / anti-flip / almacén lleno /
ya vendida · 501 venta a jugador. Todas las escrituras van en una transacción con `changeBlines` (tipo `PROPERTY`)
y `audit`.

Tablas: `Propiedad`, `TenenciaPropiedad` (ranura única con `slotKey`; `tipo`, `mejorasSeguridad`,
`pagoAutomatico`), `AlmacenItem`, `DepositoMunicipal`, `CicloMensual`, `EventoHogar`, `AsaltoCiudad`,
`AsaltoAfectado`, `HiloHogar` y la columna `Character.hogar`. SQL de referencia (sin aplicar):
`server/prisma/sql/2026-12-21_hogares_v3.sql`.

## 10. Despliegue

1. Revisar la rama `hogares-hilos`, mergear a `main` y hacer push (lo hace el dueño).
2. Base de datos: el build de la API en Render ejecuta `npx prisma db push`, que crea las tablas nuevas (cambio solo
   aditivo). Para revisarlo antes, aplicar el SQL de referencia en una base de prueba.
3. Variables del bot (opcionales; tienen valor por defecto): `HOGARES_CHANNEL_ID`, `ASALTOS_CHANNEL_ID`,
   `HOGARES_ADMIN_CHANNEL_ID`, `HOGARES_TICK_MINUTES`.
4. Permisos del bot: en el canal de hogares → Ver canal, Enviar mensajes, Crear hilos privados, Enviar mensajes en
   hilos, Gestionar hilos, Insertar enlaces. En el canal de asaltos → Ver canal, Enviar mensajes, Insertar enlaces.
5. Web: publicar `pages/mapa-interactivo.html` y `js/character/sheet-view.js` cuando la API esté desplegada (antes,
   el mapa muestra «No se pudieron cargar»).

## 11. Pendiente de decisión

- ¿Las bonificaciones propuestas se aplican tal cual en mesa?
- ¿Ranuras por PJ o por cuenta? (hoy: por PJ verificado).
- Venta entre jugadores (hoy no existe).
- ¿Bahía del Campeón tendrá propiedades?
