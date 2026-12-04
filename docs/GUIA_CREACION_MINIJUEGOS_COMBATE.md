# Cámaras de combate: cómo crear una

Todos los combates de La Cripta (los minijuegos de Juegos y las cámaras de *El Cetro de Vilmoor*) usan **el mismo motor y la misma pantalla**. Es la maqueta de cómo se va a jugar en el VTT: las reglas de 5e se aplican igual en todos lados y los botones son siempre los mismos.

## Piezas

| Archivo | Qué hace |
|---|---|
| `js/combat/engine.js` | Motor de reglas 5e: iniciativa, acción / acción adicional / movimiento / reacción, ataques de oportunidad, ventaja y desventaja, críticos, salvaciones contra la muerte, concentración, recarga, estados. No toca el DOM: se puede usar en Node. |
| `js/combat/ai.js` | IA de los enemigos. Usa la misma API pública que una persona (mover, actuar, terminar turno), así que no puede hacer trampa. |
| `js/combat/srd.js` | Criaturas y personajes pregenerados. Los monstruos con `srd` salen del SRD 5.1; los marcados como propios son de La Cripta. Incluye el texto de atribución CC-BY-4.0. |
| `js/combat/scenarios.js` | Cada combate: título, texto de entrada, mapa, héroes, enemigos y a dónde volver. |
| `js/combat/ui.js` + `css/combat.css` | La pantalla común, con el estilo del Registro de la Cripta. |
| `tests/combat-engine.test.js` | Tests de las reglas (`npm test`). |

## Reglas que respeta el motor

- **Iniciativa**: d20 + Destreza para todos al empezar; empates por Destreza y después al azar. Las tiradas quedan en el registro.
- **Tu turno**: una acción, una acción adicional (si algo la usa) y el movimiento, repartible antes, entre y después de los ataques. Ataque extra y multiataque se reparten con el movimiento en el medio.
- **Una reacción por ronda**, que se recupera al empezar tu turno. La usan el ataque de oportunidad, Escudo y Esquiva asombrosa.
- **Ataque de oportunidad** solo cuando una criatura **sale** de tu alcance. Moverse dentro del alcance no lo provoca; Destrabarse, teletransportarse o ser empujado tampoco. Si la persona que se mueve lo provocaría, la interfaz avisa antes de confirmar.
- Ventaja y desventaja se anulan; críticos con 20 natural (o el rango del rasgo) duplican los dados.
- A 0 PG los personajes caen inconscientes y hacen salvaciones contra la muerte; los monstruos mueren.

## Crear un combate nuevo

1. **Criaturas.** Si el enemigo existe en el SRD 5.1, agregalo a `MONSTERS` en `js/combat/srd.js` con `srd: 'Nombre en inglés del SRD'`. Si es propio, a `OWN`, sin `srd`. **No uses criaturas, subclases, conjuros ni nombres que no estén en el SRD 5.1** (por ejemplo: azotamentes, contemplador, *flameskull*, *helmed horror*, Cazador de Sangre, Maestro de Batalla, Caballero Arcano): reemplazalos por algo del SRD o por algo propio.
2. **Escenario.** Agregá una entrada en `SCENARIOS` de `js/combat/scenarios.js` con `id`, `title`, `intro`, `victory`, `defeat`, `map` (`w`, `h`, casillas `blocked` y `difficult`), `heroes()`, `enemies()` y `home` (o `back` y `next` si sale de una aventura).
3. **Página.** Copiá cualquier `content/minijuegos/<carpeta>/index.html` y cambiá `data-scenario` del `<body>`. Si la carpeta está a otra profundidad, ajustá los `../`.
4. **Catálogo.** Si es un minijuego suelto, agregá su `metadata.json` y la entrada en `content/minijuegos/index.json`. Las cámaras de aventura se enlazan desde el escenario con `next: "camara-combate-.../index.html"`.
5. **Balance.** Probá el combate IA contra IA unas cientos de veces (el motor acepta `seed`) y revisá que se pueda ganar.
6. `npm test` tiene que pasar.

## Atribución

Los combates que usan contenido del SRD muestran al pie:

> Este trabajo incluye material tomado del System Reference Document 5.1 ("SRD 5.1") de Wizards of the Coast LLC, disponible en https://dnd.wizards.com/resources/systems-reference-document. El SRD 5.1 está licenciado bajo la Licencia Creative Commons Attribution 4.0 International, disponible en https://creativecommons.org/licenses/by/4.0/legalcode.

No uses arte de terceros (imágenes de otros sitios, mapas con marca de agua, ilustraciones oficiales): el tablero se dibuja con CSS.

## Contrahechizo

El Contrahechizo no usa este motor: es un deporte, no un combate. Sus reglas están en `extras/Contraechizo_minijuego.txt` (la página las muestra desde ahí), el motor en `js/adventure/contrahechizo-minigame.js` y la pantalla en `pages/contrahechizo.html` + `js/adventure/contrahechizo-ui.js`. Tests en `tests/contrahechizo.test.js`.
