# Mapa interactivo · capa de Hogares y Talleres (v3, conectada a la API)

> Reglas, cifras, API y despliegue: **[HOGARES-Y-TALLERES.md](HOGARES-Y-TALLERES.md)**. Este documento solo explica
> dónde vive cada cosa en la página.

Página: `pages/mapa-interactivo.html` (un solo archivo; las ilustraciones de cada ciudad van incrustadas). Al tocar la
ilustración de una ciudad se abre su vista de detalle; el botón **Mostrar hogares y talleres** dibuja las parcelas
(verde libre, ámbar en venta, azul reservada, rojo ocupada, dorado = tuya).

**Ya no hay modo demo ni `?props=demo`.** Todo se lee y se guarda en el servidor, ligado a la cuenta web:

- Sin sesión: se ve todo, y comprar dice «Inicia sesión para comprar».
- Con sesión: elegís PJ verificado y tipo de casa/oficio, comprás, reformás, mejorás la seguridad, guardás y sacás
  objetos del almacén, contratás la póliza, pausás el pago automático, reparás o vendés.
- Si el servidor todavía no tiene las rutas (`/api/properties` responde 404), la página muestra «Los hogares y talleres
  de esta ciudad se abren pronto» en vez de un error. Si no hay conexión, muestra el error con «Reintentar».

## Dónde está cada cosa en el HTML

- `CITY` y `R` — posición, imagen y textos de cada ciudad y sus lugares de interés.
- `PROPERTY_ART` — filas de parcelas (id, nombre y `area` del hotspot). **Los ids son los mismos que usa el servidor**
  (`server/lib/housingCatalog.js` se generó desde estas filas): si agregás una parcela, agregala en los dos lados.
- `MapaPropiedades` — cliente de la API (`config`, `load`, `loadMe`, `buy`, `sell`, `repair`, `insure`, `autopay`,
  `reform`, `security`, `store`, `retrieve`, `recover`). **Las cifras no están en la página**: se leen de
  `GET /api/properties/config`.
- `CM` — modal de la ciudad: zoom/pan, marcadores, capa de parcelas, ficha de la propiedad (con comparación de tiers)
  y el panel **Mis propiedades** (almacén, seguridad, tipo, venta).

## Probarla sin el servidor real

Hay una API falsa de revisión en `C:\Users\Usuario\AppData\Local\Temp\claude\s\343776106247\scratchpad\mock-api.js`
(puerto 3000, no toca ninguna base). Pon cualquier valor en `localStorage.token` para simular sesión iniciada.
La API real vive en la rama `hogares-hilos` del repo `backend` y **no está desplegada**.
