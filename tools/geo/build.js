// Genera la guía visible de la portada, sus datos estructurados (JSON-LD), llms.txt y llms-full.txt
// desde un único texto, para que personas, buscadores e IA lean lo mismo.
// Uso (desde la raíz de la web): node tools/geo/build.js
const fs = require('fs');
const SITE = 'https://cripta20.lat/';
const DISCORD = 'https://discord.gg/gsdHM8fDeB';
const UPDATED = '2026-12-30';

const SUMMARY = 'La Cripta (Cripta20) es una comunidad de Dungeons & Dragons 5e en español, creada por Roko, que se juega como West Marches: un único mundo persistente, llamado Expencior, compartido por muchas mesas. Las expediciones se publican en Discord y lo que hace cada grupo cambia el mundo para todos.';

const FACTS = [
  ['Qué es', 'Comunidad de rol y plataforma web (Cripta20) para jugar D&D 5e en español'],
  ['Formato', 'West Marches: mundo compartido, expediciones abiertas, varios DM'],
  ['Mundo', 'Expencior'],
  ['Idioma', 'Español'],
  ['Dónde se juega', 'Discord para organizar; la web para fichas, campañas y tablero'],
  ['Precio', 'Jugar, la mesa y el tablero son gratis; hay planes opcionales de apoyo'],
  ['Creador', 'Roko']
];

const INTRO = `## Por qué Cripta20 es distinta

- **Un mundo compartido que recuerda.** No son partidas sueltas: todas las mesas juegan en Expencior, y lo que un grupo descubre, rompe o salva queda así para las demás.
- **Sin grupo ni día fijo.** Cada expedición se publica en Discord y se anota quien pueda.
- **Web y bot sobre los mismos personajes.** La ficha, el inventario, la economía, las facciones y el mapa están conectados con Discord.
- **Propia y en español.** Lore, ciudades, facciones y economía originales, sobre las reglas de D&D 5e (SRD).

## Guiada: cómo acompaña a quien llega

- Un asistente crea el personaje paso a paso: raza, clase, trasfondo, idiomas y equipo.
- Un DM revisa y aprueba cada personaje antes de que entre al mundo.
- El camino de entrada son tres pasos: unirse al Discord, crear el personaje y esperar la aprobación.
- En Discord se pueden hacer preguntas.

## Para quién es

- **Novatos:** no hace falta experiencia en D&D. El asistente y la revisión del DM evitan empezar con una ficha mal armada, y no hay que comprometerse a un día fijo.
- **Expertos:** multiclase, importación de fichas en PDF de Nivel20, facciones con reputación, crafteo, gremios, economía y libertad para decidir a dónde va el grupo.

## Mesa virtual y tablero gratis

- Cualquier persona con cuenta puede crear hasta 10 campañas propias, aunque no juegue en el mundo de La Cripta.
- **Mesa:** dados, registro de tiradas, combate por turnos y diario de campaña.
- **Tablero virtual:** mapa con cuadrícula, fichas, niebla y visión, paredes, puertas, ventanas, pisos, diálogos y dados.
- Usar la mesa y el tablero no cuesta dinero. Hay extras estéticos opcionales en el Estudio de la Cripta (colores, fondos y efectos) que dan los planes del Panteón: Plateado y Dorado abren una parte y Esmeralda lo abre completo.`;

const read = (c) => JSON.parse(fs.readFileSync(`content/${c}/index.json`, 'utf8')).items.filter((i) => i.published).sort((a, b) => a.order - b.order);
const cities = read('ciudades'), chapters = read('guias'), places = read('ubicaciones');
const factions = [
  ['Cámara de Refinadores y Comercio', 'Mordicuis', 'Refinar, transformar y mantener el comercio en marcha.'],
  ['Liga de Bastiones y Consorcios', 'Fuerte Norte', 'Minas, murallas y suministro para sobrevivir al invierno.'],
  ['Cámara de Accionistas y Casas de Valor', 'Avarus', 'Gemas, tasadores y el peso de cada acción.'],
  ['Círculo de Custodios del Equilibrio', 'Reino Esmeralda', 'Que la producción no destruya lo que la hace posible.'],
  ['Guardabosques Esmeralda', 'Reino Esmeralda', 'Registro en regla, lindero vigilado y monte en equilibrio.'],
  ['Concilio de Comercio', 'Aurethil', 'El oro élfico: industria, contratos y magia aplicada.'],
  ['Cazadores del Crepúsculo', 'independiente', 'Identificar la amenaza antes de apuntar.'],
  ['Los Seguidores de Mordisa', 'independiente', 'La causa no terminó con su señora.']
];
const Q = (q, body, link) => ({ q, body: [].concat(body).map((x) => (typeof x === 'string' ? { p: x } : x)), link });

const groups = [
  { id: 'empezar', title: 'Empezar', items: [
    Q('¿Cómo se juega en La Cripta?', ['No hay un grupo fijo ni un día fijo. Cada salida es una expedición que se publica en Discord y se anota quien pueda. El grupo cambia, pero el mundo es el mismo: lo que se descubre, se rompe o se salva queda así para los demás.', { list: ['Entrás al Discord y elegís una expedición.', 'Jugás con tu personaje aprobado.', 'Al cerrar la expedición, el DM entrega las recompensas y el mundo registra lo que pasó.'] }]),
    Q('¿Qué significa West Marches?', 'Es un estilo de campaña sin grupo fijo: muchas personas comparten un mundo y organizan expediciones cuando quieren salir. Quienes juegan deciden a dónde ir.'),
    Q('¿Qué hace distinta a Cripta20?', 'Todas las mesas juegan en un mismo mundo persistente, Expencior: lo que un grupo descubre, rompe o salva queda así para las demás. Además, la web y el bot de Discord trabajan sobre los mismos personajes.'),
    Q('¿Sirve para quienes ya tienen experiencia en D&D?', 'Sí. Hay multiclase, importación de fichas en PDF de Nivel20, facciones con reputación, crafteo, gremios y economía, y quienes juegan deciden a dónde va el grupo.'),
    Q('¿La mesa virtual y el tablero son gratis?', 'Sí. Con una cuenta podés crear hasta 10 campañas propias con mesa de dados, combate por turnos, diario y tablero virtual, aunque no juegues en el mundo de La Cripta. Hay extras estéticos de pago opcionales.'),
    Q('¿Necesito experiencia en D&D?', 'No. El asistente de personaje guía cada paso y en Discord se pueden hacer preguntas.'),
    Q('¿Cómo me uno?', 'Entrando al Discord de La Cripta (' + DISCORD + ') y creando un personaje en la web para que un DM lo apruebe.'),
    Q('¿Qué reglas se usan?', 'Dungeons & Dragons 5e en español, sobre material del SRD 5.1 y 5.2.1 publicado bajo licencia CC-BY-4.0.', ['pages/licencias.html', 'Licencias']),
    Q('¿Qué se desbloquea al aprobar mi personaje?', 'El Mercado y las fichas de los NPC. El lore, el mapa, las ciudades y las facciones se pueden leer sin cuenta.'),
    Q('¿Es un producto oficial de Dungeons & Dragons?', 'No. Es un proyecto independiente, no afiliado a Wizards of the Coast.', ['pages/legal.html', 'Condiciones'])
  ] },
  { id: 'personajes', title: 'Personajes', items: [
    Q('¿Cómo se crea un personaje?', 'El asistente de la web guía paso a paso: raza, clase, trasfondo, idiomas y equipo. El personaje queda en revisión y un DM lo aprueba. Mientras está sin verificar se puede editar, incluidas las características.', ['pages/creacion-personaje.html', 'Crear mi personaje']),
    Q('¿Qué es el DNI Cripta?', 'El identificador corto de cada personaje, con formato CR-XXXXXX. Sirve para nombrarlo en Discord y en la web.'),
    Q('¿Cómo se sube de nivel?', 'Hacen falta experiencia (XP) y fichas semanales. Se gana una ficha por personaje y por semana; el contador se reinicia los lunes a las 00:00, hora de Argentina.'),
    Q('¿Se puede multiclasear?', 'Sí, cumpliendo los requisitos de característica de cada clase. Al subir de nivel elegís entre seguir con tu clase o sumar otra.'),
    Q('¿Puedo traer una ficha que ya tengo?', 'Sí. Se puede importar el PDF de la ficha de Nivel20 y revisar las diferencias antes de guardarla.'),
    Q('¿Qué dioses puedo elegir?', 'Hay un apartado con los dioses canon de Dungeons & Dragons, con Bane, Tyr, Mystra y más de 70 divinidades.', ['pages/dioses.html', 'Ver dioses']),
    Q('¿Qué comandos tiene el bot de Discord?', { list: ['/ver_pj: tu personaje y la ficha semanal.', '/loot_semanal: el botín de la semana.', '/regalar_blines y /regalar_item: regalar a otro personaje.', '/ver_inventario_materiales y /buscar_componentes_mision: materiales de crafteo.'] })
  ] },
  { id: 'mundo', title: 'El mundo', items: [
    Q('¿Qué es Expencior?', 'Es el continente donde transcurre La Cripta. Los humanos llegaron por mar y encontraron un territorio con habitantes propios.', ['pages/cripta.html', 'Recorrer el mundo']),
    Q('¿Qué ciudades tiene Expencior?', { table: [['Ciudad', 'Qué la distingue'], ...cities.map((c) => [c.title, c.description])] }, ['pages/ciudades.html', 'Ver las ciudades']),
    Q('¿Qué lugares se pueden explorar?', { table: [['Lugar', 'De qué se trata'], ...places.map((c) => [c.title, c.description])] }, ['pages/ubicaciones.html', 'Ver ubicaciones']),
    Q('¿Cuál es la historia del mundo?', ['La crónica empieza en una tierra sin nombre, de guerras pequeñas y rencores heredados. De ella partió un hombre llamado Vyrreal. Tras tres meses de travesía su expedición llegó a Expencior. El encuentro terminó en guerra; después los humanos fundaron ciudades mientras los últimos Antiguos desaparecían.'], ['pages/lore.html', 'Leer la crónica']),
    Q('¿Qué capítulos tiene la crónica?', { table: [['Capítulo', 'Resumen'], ...chapters.map((c) => [c.title, c.description])] }, ['pages/lore.html', 'Leer la crónica'])
  ] },
  { id: 'facciones', title: 'Facciones y economía', items: [
    Q('¿Qué facciones hay?', ['Desde el nivel 3, un personaje puede sumarse a una facción y ganar reputación y beneficios.', { table: [['Facción', 'Sede', 'Lema'], ...factions] }], ['pages/facciones.html', 'Ver las facciones']),
    Q('¿Cómo funciona el dinero?', 'La moneda del servidor son los blines. El Mercado cambia sus precios cada semana y algunas facciones compran lo que vendés.', ['pages/mercado.html', 'Ir al Mercado']),
    Q('¿Cómo funciona el crafteo?', 'Los materiales se buscan durante las misiones y se guardan en un saquito (8 por tipo). Con los materiales y la receta se craftea desde la web; tu facción puede darte descuentos.'),
    Q('¿Qué son las actividades?', 'Tareas de 1 a 8 horas para buscar blines o materiales. Cada hora hay un 30 % de probabilidad de que se abra una ventana de 10 minutos en la que otro puede robar el botín.'),
    Q('¿Cómo se funda un gremio?', 'Por 1.000 PO. Se elige líder y colíder, se diseña la bandera y se suman hasta 20 integrantes. Desde nivel 5 sus sedes se ven en el mapa de la isla.'),
    Q('¿Hay monturas y vehículos?', 'Sí, se consiguen en el Mercado y cada uno tiene su descripción y su ficha.')
  ] },
  { id: 'web', title: 'Web y planes', items: [
    Q('¿Qué herramientas tiene la web?', { list: ['Fichas de personaje y subida de nivel.', 'Campañas privadas con diario, combate por turnos y tiradas de dados.', 'Tablero virtual dentro de cada campaña.', 'Blog de la comunidad.'] }, ['pages/campanas.html', 'Ir a Campañas']),
    Q('¿Qué hace el tablero virtual?', 'Permite jugar sobre un mapa con cuadrícula: fichas, niebla y visión, paredes, puertas y ventanas, pisos, diálogos y dados. El DM decide cuánta libertad tiene cada jugador.'),
    Q('¿Cuánto cuesta jugar?', 'Se puede jugar sin pagar. Hay tres planes opcionales de apoyo en Patreon, con beneficios dentro del juego que no tienen valor en dinero real.', ['pages/mas-informacion.html', 'Ver beneficios']),
    Q('¿Qué incluyen los planes?', { table: [['Plan', 'Precio por mes', 'Blines y XP', 'Fichas extra'], ['Plateado (Líder de Misión)', 'US$3', '100 blines y 3 XP', '+2'], ['Dorado (Líder de Ejército)', 'US$4', '150 blines y 4 XP', '+3'], ['Esmeralda (Líder de Región)', 'US$4,99', '220 blines y 5 XP', '+4']] }, ['pages/mas-informacion.html', 'Ver beneficios']),
    Q('¿Cripta20 sirve para otros servidores de Discord?', 'Sí, en beta. Cada comunidad de Discord tiene su propia página y sus datos separados de La Cripta: fichas, revisión de personajes, expediciones y economía propia. El plan Libre es gratis; los pagos son Grupo (US$8), Comunidad (US$12) y Reino (US$13) por mes y los paga la comunidad, no cada jugador.', ['pages/para-tu-servidor.html', 'Ver qué incluye'])
  ] }
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const link = (s) => esc(s).replace(/(https:\/\/[^\s)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
const block = (b) => {
  if (b.p) return `<p>${esc(b.p)}</p>`;
  if (b.list) return `<ul>${b.list.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
  const [head, ...rows] = b.table;
  return `<div class="guia-tabla"><table><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${esc(r[0])}</th>${r.slice(1).map((c, i) => `<td data-th="${esc(head[i + 1])}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
};

const answer = (i) => i.body.map(block).join('').replace(/(https:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>') + (i.link ? `<a class="review-link" href="${i.link[0]}">${esc(i.link[1])}</a>` : '');
const html = `        <section class="wrap guia" id="preguntas" aria-labelledby="guiaTitle">
            <div class="guia-head" data-reveal>
                <h2 id="guiaTitle">Preguntas <em>frecuentes</em></h2>
                <p>Todo sobre La Cripta, en un clic.</p>
                <div class="guia-temas" data-temas hidden>${groups.map((g, n) => `<button type="button" data-tema="${g.id}" aria-pressed="${n === 0}">${esc(g.title)}</button>`).join('')}</div>
            </div>
${groups.map((g) => `            <div class="guia-grupo" id="faq-${g.id}" data-grupo="${g.id}">
                <h3>${esc(g.title)}</h3>
${g.items.map((i) => `                <details name="faq"><summary>${esc(i.q)}</summary><div class="guia-resp">${answer(i)}</div></details>`).join('\n')}
            </div>`).join('\n')}
            <details class="guia-ficha"><summary>Ficha rápida de La Cripta</summary><div class="guia-resp"><p>${esc(SUMMARY)}</p><ul>${FACTS.map(([k, v]) => `<li><strong>${esc(k)}:</strong> ${esc(v)}</li>`).join('')}</ul></div></details>
        </section>`;

const portal = `        <section class="portal" data-escena="portal" aria-labelledby="portalTitle">
            <div class="portal-pin">
                <div class="portal-ventana"><img src="images/mundo_pc.webp" alt="" loading="lazy"></div>
                <div class="portal-texto">
                    <h2 id="portalTitle">Expencior</h2>
                    <p>Un continente que ya tenía habitantes cuando llegamos.</p>
                    <ul><li><b data-count="${cities.length}">${cities.length}</b> ciudades</li><li><b data-count="${factions.length}">${factions.length}</b> facciones</li><li><b data-count="70">70</b>+ dioses</li></ul>
                </div>
            </div>
        </section>`;

const reel = `        <div class="gigante" data-deriva aria-hidden="true"><span>Explorá · Decidí · Dejá huella · Explorá · Decidí · Dejá huella</span></div>
        <section class="carrete" data-escena="carrete" aria-labelledby="carreteTitle">
            <div class="carrete-pin">
                <h2 id="carreteTitle" class="wrap">Elegí a dónde <em>ir</em></h2>
                <ol class="carrete-pista">
${cities.map((c, n) => `                    <li style="--tono:${[262, 205, 42, 145, 188, 12][n % 6]}"><a href="pages/ciudades.html"><i aria-hidden="true">${String(n + 1).padStart(2, '0')}</i><strong>${esc(c.title)}</strong><span>${esc(c.description)}</span></a></li>`).join('\n')}
                </ol>
            </div>
        </section>`;

const md = (b) => {
  if (b.p) return b.p;
  if (b.list) return b.list.map((i) => `- ${i}`).join('\n');
  const [head, ...rows] = b.table;
  return [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
};
const ld = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `${SITE}#org`, name: 'La Cripta', alternateName: 'Cripta20', url: SITE, logo: `${SITE}images/logo-cripta.png`, description: SUMMARY, founder: { '@type': 'Person', name: 'Roko' }, sameAs: [DISCORD, 'https://www.instagram.com/la.cripta.comunidad'] },
    { '@type': 'WebSite', '@id': `${SITE}#web`, url: SITE, name: 'Cripta20', inLanguage: 'es', publisher: { '@id': `${SITE}#org` } },
    { '@type': 'WebPage', '@id': `${SITE}#portada`, url: SITE, name: 'La Cripta · Comunidad de D&D 5e en español', isPartOf: { '@id': `${SITE}#web` }, about: { '@id': `${SITE}#org` }, dateModified: UPDATED, inLanguage: 'es' },
    { '@type': 'FAQPage', '@id': `${SITE}#faq`, mainEntity: groups.flatMap((g) => g.items).map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.body.map(md).join('\n\n') } })) }
  ]
};

const PAGES = [['', 'Portada y guía'], ['pages/acerca.html', 'Acerca de Cripta20'], ['pages/lore.html', 'Crónica y lore'], ['pages/ciudades.html', 'Ciudades'], ['pages/facciones.html', 'Facciones'], ['pages/ubicaciones.html', 'Ubicaciones'], ['pages/dioses.html', 'Dioses'], ['pages/blog.html', 'Blog'], ['pages/para-tu-servidor.html', 'Cripta20 para tu servidor'], ['pages/campanas.html', 'Campañas y mesa virtual'], ['pages/mas-informacion.html', 'Planes de apoyo'], ['pages/contacto.html', 'Contacto'], ['pages/legal.html', 'Condiciones'], ['pages/privacidad.html', 'Privacidad'], ['pages/licencias.html', 'Licencias']];
const index = `## Páginas\n\n${PAGES.map(([u, t]) => `- [${t}](${SITE}${u})`).join('\n')}\n- [Discord](${DISCORD})\n`;
const short = `# La Cripta (Cripta20)\n\n> ${SUMMARY}\n\n${INTRO}\n\n## Datos clave\n\n${FACTS.map(([k, v]) => `- ${k}: ${v}`).join('\n')}\n\nTexto completo: ${SITE}llms-full.txt\n\n${index}`;
const full = `# La Cripta (Cripta20): guía completa\n\n> ${SUMMARY}\n\nActualizado: ${UPDATED}\n\n${INTRO}\n\n## Datos clave\n\n${FACTS.map(([k, v]) => `- ${k}: ${v}`).join('\n')}\n\n${groups.map((g) => `## ${g.title}\n\n${g.items.map((i) => `### ${i.q}\n\n${i.body.map(md).join('\n\n')}${i.link ? `\n\nMás: ${SITE}${i.link[0]}` : ''}`).join('\n\n')}`).join('\n\n')}\n\n${index}`;

let page = fs.readFileSync('index.html', 'utf8').replace(/\r\n/g, '\n');
const put = (name, content, before) => {
  const open = `<!-- ${name}:inicio -->`, close = `<!-- ${name}:fin -->`;
  const chunk = `${open}\n${content}\n${close}`;
  const i = page.indexOf(open), j = page.indexOf(close);
  if (i >= 0) page = page.slice(0, i) + chunk + page.slice(j + close.length);
  else {
    if (!page.includes(before)) throw new Error(`No encontré dónde poner ${name}`);
    page = page.replace(before, () => `${chunk}\n${before}`);
  }
};
put('guia', html, '        <section class="wrap ruta"');
put('portal', portal, '        <section class="wrap start"');
put('carrete', reel, '        <section class="wrap vistas"');
put('datos', `    <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`, '</head>');
fs.writeFileSync('index.html', page);
fs.writeFileSync('llms.txt', short);
fs.writeFileSync('llms-full.txt', full);
console.log(`guía: ${groups.length} temas, ${groups.flatMap((g) => g.items).length} preguntas, llms-full ${full.length} caracteres`);
