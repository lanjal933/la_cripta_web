# Multiclase

Reglas del SRD 5.1 («Multiclassing»), adaptadas a la ficha de La Cripta. La lógica vive en
`server/lib/sheet/rules.js` y se copia a `js/character/sheet/` con `node server/scripts/sync-sheet.js`
(el test `sheetRules.test.js` falla si las dos copias no son iguales).

## Datos

- `Character.class` **no cambia**: sigue siendo la clave de la clase inicial (la del nivel 1). El bot,
  los listados y la validación (`build.class === Character.class`) la siguen leyendo igual.
- Las otras clases van en `sheet.build.multiclass`:
  `[{ class: 'Mago', level: 2, subclass?, subclassName?, skill?, spells?: { cantrips, known, prepared, spellbook } }]`.
- El nivel de la clase inicial **no se guarda**: es `Character.level` menos la suma de las secundarias.
  Así la suma siempre coincide con el nivel total, aunque un admin cambie el nivel a mano.
  Si los niveles guardados no entran, se recortan (la clase inicial conserva al menos 1).
- Ficha sin `multiclass` = una sola clase con todo el nivel. Las fichas viejas no cambian
  (se comparó `deriveSheet` antes y después en 115 fichas de una clase: salida idéntica).
- No hay columnas nuevas ni migración de Prisma: todo va en el JSON `sheet`.
- La API agrega `classLabel` ("Guerrero 3 / Mago 2", o el nombre de la clase si es una sola).

## Cómo se multiclasea

Solo al subir de nivel, con el mismo costo de XP y fichas semanales de siempre:

- `GET /api/characters/:ref/multiclass-options`: clases posibles para el próximo nivel, con el motivo si no se puede.
- `POST /api/characters/:ref/level-up` con `{ class: 'Mago', skill? }`. Sin `class` (o con la inicial) sube
  en la clase inicial, como antes. La ficha y el nivel se escriben en la misma transacción con bloqueo optimista.
- `POST /api/characters/:ref/subclass` acepta `{ class }` para elegir la subclase de una clase secundaria
  cuando llega al nivel de esa clase en que se elige.
- Las dotes por Mejora de característica se cuentan por el nivel en cada clase (`featSlotsFor`).

## Reglas aplicadas

| Regla | Cómo quedó |
|---|---|
| Requisitos | 13 en la característica principal de **todas** las clases que ya tiene y de la nueva. Bárbaro FUE; bardo CAR; brujo CAR; clérigo SAB; druida SAB; explorador DES y SAB; guerrero FUE o DES; hechicero CAR; mago INT; monje DES y SAB; paladín FUE y CAR; pícaro DES. Se usan las características finales (raza y dotes). Subir en una clase que ya tiene no pide requisitos. |
| Nivel máximo | 20 total en modo Libre; en Cripta manda la tabla del servidor (hoy nivel 12). |
| Bono de competencia | Por nivel total. |
| Salvaciones | Solo las de la clase inicial. |
| Competencias al entrar | Tabla del SRD: bárbaro escudos y armas; bardo armadura ligera, 1 habilidad cualquiera, 1 instrumento; brujo armadura ligera y armas sencillas; clérigo y druida armadura ligera, media y escudos; explorador armadura ligera, media, escudos, armas y 1 habilidad de su lista; guerrero y paladín armadura ligera, media, escudos y armas; monje armas sencillas y espada corta; pícaro armadura ligera, 1 habilidad de su lista y herramientas de ladrón; hechicero y mago nada. |
| Puntos de golpe | Máximo del dado solo en el nivel 1 de la clase inicial; cada nivel siguiente, el promedio del dado de la clase en la que se sube + CON. Los PG extra de subclase (Resistencia dracónica) van por nivel de esa clase. |
| Dados de golpe | Por tipo: "3d10 + 2d6" (`hitDiceByType`). |
| Rasgos | Cada clase da sus rasgos según su nivel en esa clase; en la ficha se agrupan por clase. |
| Ataque adicional | No se acumula: vale el mayor (`attacksPerAction`; guerrero 11 y 20 siguen dando 3 y 4). El rasgo se muestra una vez. |
| Defensa sin armadura | Si dos clases la dan, vale la de la primera. |
| Espacios de conjuro | Con una sola clase con «Lanzamiento de conjuros», su propia tabla. Con varias: tabla de lanzador multiclase con nivel = clases completas (bardo, clérigo, druida, hechicero, mago) + mitad **hacia abajo** de paladín y explorador (SRD 5.1) + tercio hacia abajo de guerrero Caballero sobrenatural y pícaro Embaucador arcano. Ej.: Mago 3 + Clérigo 2 = 5 → 4/3/2. |
| Magia del pacto | El brujo va aparte (`pactSlots`), se recupera con descanso corto. |
| Conjuros | Cada clase prepara o conoce los suyos según su nivel en esa clase y con su característica (CD y ataque propios). Los trucos escalan por nivel total. |

## Avisos (simplificaciones y cosas fuera del SRD)

- **Artífice y Pugilista** son clases propias, no están en el SRD. Se decidió: artífice pide INT 13 y da
  armadura ligera, media, escudos y herramientas de ladrón y de hojalatero (como en Tasha) y su nivel de lanzador
  cuenta la mitad **hacia arriba**; pugilista pide FUE 13 o DES 13 y da armas sencillas. Revisarlo con los DMs.
- **Caballero sobrenatural / Embaucador arcano**: el catálogo no tiene sus listas ni su progresión de conjuros, así
  que solo suman su tercio a la tabla multiclase; no eligen conjuros desde la ficha.
- **Estilo de combate y rasgos opcionales de Tasha** de una clase secundaria (p. ej. Mago 1 / Guerrero 1) no se
  eligen desde la ficha: el botón «Opciones de clase» sigue siendo de la clase inicial. Anotarlo en Notas.
- **Pericia, Invocaciones, Metamagia y otros elementos a elegir** de clases secundarias tampoco tienen selector
  (igual que hoy pasa con varios de la clase inicial).
- **Canalizar divinidad** de dos clases no se combina automáticamente (el SRD dice que los usos no se suman).
- **Herramientas e instrumentos** que da entrar en una clase se muestran como texto, no se eligen.
- **Personajes Cripta aprobados no pueden editar conjuros** desde la web (regla anterior a la multiclase: con el
  PJ aprobado solo se edita narrativa y equipo). Vale igual para los de una clase secundaria; en modo Libre sí se editan.
- La tabla «Progresión de …» de una clase secundaria muestra la columna de competencia por nivel de esa clase,
  no por nivel total (es la tabla de referencia de la clase).
- El bot de Discord muestra `class` (la clase inicial). Para mostrar "Guerrero 3 / Mago 2" puede usar `classLabel`.
