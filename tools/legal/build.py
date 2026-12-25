"""Genera los Términos y la Privacidad (español e inglés) como páginas de la web y como PDF.

Se edita el texto acá y se corre `python tools/legal/build.py` desde la raíz. Los PDF salen con Edge o Chrome.
"""
import io
import pathlib
import re
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
DISCORD = '<a href="https://discord.gg/gsdHM8fDeB" target="_blank" rel="noopener">https://discord.gg/gsdHM8fDeB</a>'
BROWSERS = (r'C:\Program Files\Google\Chrome\Application\chrome.exe',
            r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')


def p(text):
    return f'<p>{text}</p>'


def ul(*items):
    return '<ul>' + ''.join(f'<li>{i}</li>' for i in items) + '</ul>'


def table(head, *rows):
    cells = lambda tag, row: '<tr>' + ''.join(f'<{tag}>{c}</{tag}>' for c in row) + '</tr>'
    return f'<div class="legal-table"><table><thead>{cells("th", head)}</thead><tbody>' + ''.join(cells('td', r) for r in rows) + '</tbody></table></div>'


def link(url, text):
    return f'<a href="{url}" target="_blank" rel="noopener">{text}</a>'


# ─────────────────────────── Términos ───────────────────────────

TERMS_ES = [
    ('Quiénes somos y qué cubren estos términos', p('Cripta20 (también llamada La Cripta) es una plataforma de Dungeons &amp; Dragons 5e creada por Roko. Estos Términos de Servicio regulan el uso del sitio <a href="https://cripta20.lat">cripta20.lat</a>, del bot de Discord de Cripta20 (el «bot»), incluso cuando está instalado en servidores de otras comunidades, y de los planes pagos (en conjunto, el «Servicio»).') + p(f'El canal de contacto oficial es nuestro servidor de Discord: {DISCORD}.')),
    ('Aceptación', p('Usar el sitio, usar un comando o un botón del bot, o instalar el bot en un servidor implica aceptar estos términos y la <a href="privacidad.html">Política de Privacidad</a>. Si no estás de acuerdo, no uses el Servicio. También rigen los ' + link('https://discord.com/terms', 'Términos de Discord') + ', sus ' + link('https://discord.com/guidelines', 'Normas de la Comunidad') + ' y, si pagás un plan, los ' + link('https://www.patreon.com/policy/legal', 'términos de Patreon') + '.')),
    ('Edad mínima', p('Tenés que tener al menos 13 años, o la edad mínima que exija Discord o la ley de tu país si es mayor. Si sos menor de edad necesitás permiso de una persona adulta responsable para suscribirte o pagar. No dirigimos el Servicio a menores de 13 años.')),
    ('Tu cuenta', p('Sos responsable de lo que se hace con tu cuenta y de cuidar tu contraseña. No la compartas, no uses la cuenta de otra persona y avisanos si creés que alguien entró sin permiso.')),
    ('El bot en tu servidor', p('Quien instala el bot declara que tiene permiso para administrar ese servidor. Esa persona:') + ul(
        'Decide qué comandos y funciones se activan, en qué canales y para qué roles.',
        'Es responsable de cumplir los términos de Discord y la ley dentro de su servidor, y de informar a sus miembros que usan el bot, con un enlace a nuestra Política de Privacidad.',
        'Puede desvincular o expulsar el bot en cualquier momento, y pedirnos el borrado de los datos de su comunidad.') + p('Las comunidades son independientes: no respondemos por sus reglas, su contenido ni las decisiones de sus administradores o Directores de Juego.')),
    ('Uso permitido', p('No podés usar el Servicio para:') + ul(
        'Acosar, amenazar, discriminar o difundir contenido ilegal, sexual que involucre a menores, o que viole las Normas de la Comunidad de Discord.',
        'Suplantar a otras personas o a Cripta20.',
        'Hacer trampa, explotar errores, automatizar acciones (por ejemplo, con cuentas falsas) o eludir límites de un plan.',
        'Intentar acceder sin permiso, sobrecargar, descompilar o interferir con el sitio, el bot o su API.',
        'Recolectar datos de otras personas mediante el Servicio, o usarlos para fines ajenos al juego.',
        'Vender objetos, monedas o personajes virtuales por dinero real.',
        'Subir material que no tengas derecho a compartir.')),
    ('Contenido que creás', p('Lo que escribís o subís (personajes, campañas, mapas, libros, NPCs, reseñas) sigue siendo tuyo. Nos das una licencia no exclusiva, gratuita y limitada para guardarlo, procesarlo y mostrarlo dentro del Servicio con el solo fin de que funcione. Termina cuando lo borrás, salvo las copias técnicas temporales y lo que otras personas ya hayan incorporado a una partida compartida.')),
    ('Bienes virtuales', p('Las monedas, objetos, llaves, títulos, experiencia y demás recompensas son elementos de juego. No tienen valor en dinero real, no son propiedad transferible y no se canjean. Las comunidades y el equipo pueden ajustarlos, corregir errores o retirarlos cuando se obtuvieron incumpliendo las reglas.')),
    ('Planes del Panteón (personajes de La Cripta)', ul(
        'Son Plateado (Líder de Misión, US$3), Dorado (Líder de Ejército, US$4) y Esmeralda (Líder de Región, US$4,99). Su contenido está en <a href="mas-informacion.html">Planes del Panteón</a>.',
        'Cada plan dura un mes y se asigna a un personaje concreto; una copia del personaje no hereda el título.',
        'El título y sus habilidades vencen al mes si no se renueva. Si el pago falla o se revierte, podemos retirarlos antes.',
        'Los blines, la XP, las fichas semanales, las llaves, las pociones y los objetos ya entregados quedan en el personaje. Se entregan una vez por mes pagado.',
        'Los cupos extra de personaje valen mientras el plan esté vigente: lo ya creado se conserva.',
        'No garantizan lugar en una mesa, resultados, recompensas ni la supervivencia del personaje.')),
    ('Planes de comunidad y otros apoyos', p('Algunas funciones para comunidades y para el Estudio de la Cripta requieren un plan pago. El precio, la duración y lo que incluye cada plan se muestran antes de contratar. Un plan de comunidad lo paga quien administra, no cada jugador. Si vence, no se borra ningún dato: las funciones pagas quedan en pausa.')),
    ('Pagos, cancelación y reembolsos', ul(
        'Los pagos los procesa Patreon u otro proveedor indicado al contratar. Cripta20 no recibe ni guarda los datos de tu tarjeta.',
        'El monto final, la moneda, los impuestos, la fecha de cobro y la renovación son los que muestra el proveedor.',
        'Podés cancelar cuando quieras desde tu cuenta del proveedor; la cancelación evita los cobros siguientes.',
        'Los reembolsos se piden al proveedor y se resuelven según su política y la ley que corresponda. Nada en estos términos limita tus derechos como consumidor.')),
    ('Moderación, suspensión y baja', p('Podemos moderar contenido, limitar o suspender cuentas, personajes, comunidades o el uso del bot, y retirar beneficios ante incumplimientos, riesgos de seguridad o pedido de Discord o de una autoridad. Cuando sea posible avisamos el motivo y podés pedir una revisión por el canal de contacto. Podés dejar de usar el Servicio y pedir el borrado de tu cuenta en cualquier momento.')),
    ('Propiedad intelectual', p('El software, el diseño, las marcas y los textos y la ambientación propios de Cripta20 pertenecen a sus autores. Cripta20 es un proyecto independiente: no está afiliado, patrocinado ni aprobado por Wizards of the Coast, Discord ni Nivel20. Dungeons &amp; Dragons y D&amp;D son marcas de sus titulares.') + p('El sitio incluye material del System Reference Document 5.1 y 5.2.1 bajo licencia CC-BY-4.0. Las atribuciones están en <a href="licencias.html">Licencias y créditos</a>. Si creés que algo infringe tus derechos, escribinos con el detalle y la dirección del contenido, y lo revisamos.')),
    ('Disponibilidad y responsabilidad', p('El Servicio se ofrece «tal como está» y «según disponibilidad». Puede haber cortes, errores, cambios o pérdida de datos; no garantizamos disponibilidad continua ni que sirva para un fin particular. Hasta donde la ley lo permite, no respondemos por daños indirectos, lucro cesante ni por fallas de Discord, Patreon u otros terceros, y nuestra responsabilidad total no supera lo que hayas pagado en los últimos tres meses. Estos límites no alcanzan los derechos que la ley no permite limitar.')),
    ('Cambios, ley aplicable y contacto', p('Podemos actualizar estos términos. La fecha indica la versión vigente; si el cambio es importante lo avisamos en Discord antes de que rija. Seguir usando el Servicio implica aceptarlo. Se aplica la ley que corresponda según las normas de protección al consumidor de tu lugar de residencia; antes de reclamar por otra vía, escribinos para intentar resolverlo.') + p(f'Contacto: {DISCORD}.')),
]

TERMS_EN = [
    ('Who we are and what these terms cover', p('Cripta20 (also called La Cripta) is a Dungeons &amp; Dragons 5e platform created by Roko. These Terms of Service govern the website <a href="https://cripta20.lat">cripta20.lat</a>, the Cripta20 Discord bot (the “bot”), including when installed in other communities’ servers, and paid plans (together, the “Service”).') + p(f'Our official contact channel is our Discord server: {DISCORD}.')),
    ('Acceptance', p('By using the website, using a bot command or button, or installing the bot in a server, you accept these terms and the <a href="privacy.html">Privacy Policy</a>. If you do not agree, do not use the Service. ' + link('https://discord.com/terms', 'Discord’s Terms') + ', its ' + link('https://discord.com/guidelines', 'Community Guidelines') + ' and, if you buy a plan, ' + link('https://www.patreon.com/policy/legal', 'Patreon’s terms') + ' also apply.')),
    ('Minimum age', p('You must be at least 13 years old, or the minimum age required by Discord or your country’s law if higher. Minors need permission from a responsible adult to subscribe or pay. The Service is not directed to children under 13.')),
    ('Your account', p('You are responsible for activity on your account and for keeping your password safe. Do not share it or use someone else’s account, and tell us if you suspect unauthorised access.')),
    ('The bot in your server', p('Whoever installs the bot confirms they are allowed to manage that server. That person:') + ul(
        'Chooses which commands and features are enabled, in which channels and for which roles.',
        'Is responsible for complying with Discord’s terms and the law in their server, and for telling members the bot is in use, with a link to our Privacy Policy.',
        'May unlink or remove the bot at any time, and ask us to delete their community’s data.') + p('Communities are independent: we are not responsible for their rules, content, or the decisions of their administrators or Dungeon Masters.')),
    ('Acceptable use', p('You may not use the Service to:') + ul(
        'Harass, threaten or discriminate, or share illegal content, sexual content involving minors, or anything that breaks Discord’s Community Guidelines.',
        'Impersonate others or Cripta20.',
        'Cheat, exploit bugs, automate actions (for example with fake accounts) or bypass plan limits.',
        'Attempt unauthorised access to, overload, reverse engineer or interfere with the website, bot or API.',
        'Harvest other people’s data through the Service, or use it for anything unrelated to the game.',
        'Sell virtual items, currency or characters for real money.',
        'Upload material you have no right to share.')),
    ('Content you create', p('What you write or upload (characters, campaigns, maps, books, NPCs, reviews) remains yours. You grant us a non-exclusive, royalty-free, limited licence to store, process and display it within the Service, solely to operate it. The licence ends when you delete the content, except for temporary technical copies and anything others have already incorporated into a shared game.')),
    ('Virtual goods', p('Currency, items, keys, titles, experience and other rewards are game elements. They have no real-money value, are not transferable property and cannot be redeemed. Communities and our team may adjust them, fix errors or remove those obtained by breaking the rules.')),
    ('Pantheon plans (La Cripta characters)', ul(
        'Silver (US$3), Gold (US$4) and Emerald (US$4.99). Their contents are listed on the <a href="mas-informacion.html">Pantheon plans</a> page.',
        'Each plan lasts one month and is assigned to one character; copies of the character do not inherit the title.',
        'The title and its abilities expire after a month unless renewed, and may be removed earlier if a payment fails or is reversed.',
        'Currency, XP, weekly tokens, keys, potions and items already granted stay with the character and are granted once per paid month.',
        'Extra character slots last while the plan is active; characters already created are kept.',
        'Plans do not guarantee a seat at a table, results, rewards or a character’s survival.')),
    ('Community plans and other support', p('Some community and Studio features require a paid plan. Price, duration and contents are shown before purchase. A community plan is paid by its administrator, not by each player. When it lapses no data is deleted: paid features are paused.')),
    ('Payments, cancellation and refunds', ul(
        'Payments are processed by Patreon or another provider shown at purchase. Cripta20 does not receive or store your card details.',
        'The final amount, currency, taxes, billing date and renewal are those shown by the provider.',
        'You may cancel at any time from your provider account; cancelling stops future charges.',
        'Refunds are requested from the provider and handled under its policy and applicable law. Nothing here limits your consumer rights.')),
    ('Moderation, suspension and termination', p('We may moderate content, limit or suspend accounts, characters, communities or use of the bot, and remove benefits in case of breaches, security risks, or a request from Discord or an authority. Where possible we give the reason, and you may ask for a review through the contact channel. You may stop using the Service and request account deletion at any time.')),
    ('Intellectual property', p('Cripta20’s software, design, marks, and its own texts and setting belong to their authors. Cripta20 is an independent project, not affiliated with, sponsored or endorsed by Wizards of the Coast, Discord or Nivel20. Dungeons &amp; Dragons and D&amp;D are trademarks of their owners.') + p('The website includes System Reference Document 5.1 and 5.2.1 material under CC-BY-4.0; see <a href="licencias.html">Licences and credits</a>. If you believe something infringes your rights, send us the details and location of the content and we will review it.')),
    ('Availability and liability', p('The Service is provided “as is” and “as available”. There may be outages, errors, changes or data loss; we do not guarantee continuous availability or fitness for a particular purpose. To the extent permitted by law we are not liable for indirect damages, lost profits, or failures of Discord, Patreon or other third parties, and our total liability will not exceed what you paid in the previous three months. These limits do not affect rights that cannot be limited by law.')),
    ('Changes, governing law and contact', p('We may update these terms. The date shows the current version; significant changes are announced on Discord before they take effect, and continued use means acceptance. The law applicable under the consumer protection rules of your place of residence governs; please contact us first so we can try to resolve any issue.') + p(f'Contact: {DISCORD}.')),
]

# ─────────────────────────── Privacidad ───────────────────────────

PRIVACY_ES = [
    ('Quién es responsable y a qué se aplica', p('Cripta20 (La Cripta), creada por Roko, es responsable de los datos que trata a través del sitio <a href="https://cripta20.lat">cripta20.lat</a> y del bot de Discord de Cripta20, incluso cuando el bot está en servidores de otras comunidades.') + p(f'Contacto para todo lo relacionado con tus datos: {DISCORD}.')),
    ('Qué datos tratamos y de dónde salen', table(('Categoría', 'Datos', 'Origen'),
        ('Cuenta web', 'Nombre de usuario, correo, contraseña (guardada solo como hash), fecha de alta', 'Vos, al registrarte'),
        ('Cuenta de Discord', 'ID de usuario, nombre, nombre visible y avatar. El inicio de sesión pide solo el permiso <code>identify</code>: no recibimos tu correo de Discord ni tus mensajes', 'Discord, cuando vinculás o usás el bot'),
        ('Servidores donde está el bot', 'ID y nombre del servidor, IDs y nombres de canales y roles, roles de quien usa un comando, configuración elegida', 'Discord'),
        ('Juego', 'Personajes, fichas e inventario, monedas y movimientos, expediciones, inscripciones, campañas, mapas, tiradas, registros y puntajes de DM', 'Vos, tu comunidad o tu DM'),
        ('Perfil y comunidad', 'Disponibilidad horaria, amistades, reseñas y calificaciones', 'Vos y otras personas'),
        ('Pagos', 'ID de Patreon, nivel, estado y fechas de cobro. Nunca datos de tarjeta', 'Patreon, si lo conectás'),
        ('Seguridad y moderación', 'Registro de acciones administrativas, registros técnicos con dirección IP', 'El propio Servicio y sus proveedores'))),
    ('Qué lee el bot de Discord', p('El bot usa los permisos e intenciones de Discord necesarios para sus funciones, incluidas dos intenciones privilegiadas:') + ul(
        '<b>Miembros del servidor:</b> para dar la bienvenida, asignar roles y mostrar nombres.',
        '<b>Contenido de mensajes:</b> para leer las respuestas que le mandás por mensaje privado o en un asistente (por ejemplo, al crear una mesa), los archivos PDF que subís en un hilo de revisión de ficha y para saber si una sesión de juego sigue activa.') + p('No guardamos un historial de las conversaciones de los servidores, no leemos tus mensajes privados con otras personas y no usamos el contenido de mensajes para publicidad ni para entrenar modelos. De un PDF de ficha se guardan los datos del personaje que se extraen de él; el archivo queda en Discord. Lo que escribís en un formulario o asistente del bot (por ejemplo, la descripción de una expedición o tu registro como DM) se guarda porque es parte de esa función.')),
    ('Para qué los usamos y con qué base', ul(
        '<b>Prestar el Servicio</b> que pediste: cuentas, fichas, juego, comandos, anuncios y recordatorios (ejecución de estos términos).',
        '<b>Correos necesarios:</b> verificación y cambio de contraseña.',
        '<b>Seguridad y moderación:</b> prevenir abusos, investigar incidentes y dejar constancia de cambios (interés legítimo).',
        '<b>Planes pagos:</b> activar lo que pagaste y cumplir obligaciones legales.',
        '<b>Vinculaciones opcionales y publicidad</b> (Discord, Patreon, anuncios personalizados): tu consentimiento, que podés retirar.') + p('Los datos obtenidos de la API de Discord se usan únicamente para las funciones del Servicio. No los vendemos, no los licenciamos, no los entregamos a redes publicitarias ni a intermediarios de datos, no los usamos para perfilar personas ni para entrenar modelos de inteligencia artificial.')),
    ('Con quién se comparten', p('Con las personas que ya participan del juego (por ejemplo, tu comunidad y tu DM ven tu personaje según la configuración), y con proveedores que procesan datos por nuestra cuenta:') + table(('Proveedor', 'Para qué'),
        ('Discord', 'Inicio de sesión y funcionamiento del bot'),
        ('Render y Supabase', 'Servidor y base de datos'),
        ('GitHub Pages', 'Alojamiento del sitio'),
        ('Brevo', 'Envío de correos de la cuenta'),
        ('Patreon', 'Cobro de planes'),
        ('Google (AdSense y Google Fonts) y redes de distribución de contenido', 'Anuncios en algunas páginas, tipografías y librerías; reciben tu IP como en cualquier visita')) + p('También podemos entregar datos si una ley o una orden válida lo exige, o para proteger la seguridad de las personas. Algunos proveedores están fuera de tu país; al usar el Servicio tus datos pueden procesarse allí con las garantías que ofrecen.')),
    ('Publicidad y almacenamiento en tu navegador', p('Guardamos en el almacenamiento local tu sesión, el tema y preferencias. Algunas páginas pueden mostrar anuncios de Google AdSense, que usa cookies; a Google no le enviamos datos de Discord ni de tus personajes. El detalle y cómo desactivarlo está en <a href="cookies.html">Cookies</a>.')),
    ('Cuánto tiempo los conservamos', ul(
        '<b>Cuenta y juego:</b> mientras la cuenta o la comunidad exista.',
        '<b>Al pedir el borrado:</b> eliminamos o anonimizamos tus datos dentro de los 30 días.',
        '<b>Bot expulsado o servidor desvinculado:</b> quien administra puede pedir el borrado de los datos de la comunidad, con el mismo plazo.',
        '<b>Registros de seguridad, moderación y pagos:</b> solo el tiempo necesario para prevenir abusos o cumplir la ley, reducidos al mínimo.',
        '<b>Enlaces de verificación y de contraseña:</b> vencen solos.',
        'Las copias de respaldo se sobrescriben según su ciclo normal.')),
    ('Seguridad', p('Las conexiones usan HTTPS, las contraseñas se guardan como hash con bcrypt, la base de datos está alojada en proveedores que cifran en reposo y el acceso está limitado a quienes lo necesitan. Ningún sistema es infalible. Si un incidente afecta tus datos, avisaremos a las personas afectadas, a Discord cuando involucre datos de su API y a las autoridades que corresponda, sin demoras indebidas.')),
    ('Tus derechos', p('Podés pedir acceso y copia, corrección, borrado, portabilidad, oposición o limitación, y retirar un consentimiento. Para hacerlo:') + ul(
        f'Entrá a {DISCORD} y pedilo por privado al equipo, desde la cuenta de Discord vinculada (así verificamos que sos vos).',
        'Respondemos dentro de los 30 días, sin costo.',
        'Podés desconectar la app desde Discord, en Ajustes → Apps autorizadas. Eso corta el acceso nuevo; para borrar lo ya guardado, pedí el borrado.') + p('Si no quedás conforme, podés reclamar ante la autoridad de protección de datos de tu país.')),
    ('Menores de edad', p('El Servicio no está dirigido a menores de 13 años (o de la edad mínima de tu país, si es mayor) y no recolectamos sus datos a sabiendas. Si creés que un menor nos dio datos, escribinos y los borramos.')),
    ('Cambios a esta política', p('Publicamos la versión nueva en esta página con su fecha. Si el cambio es importante, lo avisamos en Discord antes de que rija.')),
]

PRIVACY_EN = [
    ('Who is responsible and scope', p('Cripta20 (La Cripta), created by Roko, is responsible for the data processed through <a href="https://cripta20.lat">cripta20.lat</a> and the Cripta20 Discord bot, including when the bot is in other communities’ servers.') + p(f'Contact for anything about your data: {DISCORD}.')),
    ('What data we process and where it comes from', table(('Category', 'Data', 'Source'),
        ('Web account', 'Username, email, password (stored only as a hash), sign-up date', 'You, when registering'),
        ('Discord account', 'User ID, username, display name and avatar. Sign-in requests only the <code>identify</code> scope: we do not receive your Discord email or messages', 'Discord, when you link it or use the bot'),
        ('Servers where the bot is installed', 'Server ID and name, channel and role IDs and names, roles of the person using a command, chosen settings', 'Discord'),
        ('Gameplay', 'Characters, sheets and inventory, currency and transactions, expeditions, sign-ups, campaigns, maps, dice rolls, DM registrations and ratings', 'You, your community or your DM'),
        ('Profile and community', 'Availability, friendships, reviews and ratings', 'You and others'),
        ('Payments', 'Patreon ID, tier, charge status and dates. Never card details', 'Patreon, if you connect it'),
        ('Security and moderation', 'Administrative action log, technical logs including IP address', 'The Service and its providers'))),
    ('What the Discord bot reads', p('The bot uses the Discord permissions and intents its features need, including two privileged intents:') + ul(
        '<b>Server Members:</b> to welcome members, assign roles and display names.',
        '<b>Message Content:</b> to read the answers you send it by direct message or in a guided flow (for example when creating a game), the PDF files you upload in a sheet review thread, and to tell whether a game session is still active.') + p('We keep no history of server conversations, we do not read your direct messages with other people, and we do not use message content for advertising or to train models. From a sheet PDF we store the character data extracted from it; the file stays on Discord. What you type into a bot form or guided flow (for example an expedition description or a DM registration) is stored because it is part of that feature.')),
    ('Why we use it and on what basis', ul(
        '<b>Providing the Service</b> you asked for: accounts, sheets, gameplay, commands, announcements and reminders (performance of our terms).',
        '<b>Necessary email:</b> verification and password reset.',
        '<b>Security and moderation:</b> preventing abuse, investigating incidents and recording changes (legitimate interest).',
        '<b>Paid plans:</b> activating what you paid for and meeting legal obligations.',
        '<b>Optional links and advertising</b> (Discord, Patreon, personalised ads): your consent, which you may withdraw.') + p('Data obtained from the Discord API is used only to provide the Service’s features. We do not sell or license it, share it with ad networks or data brokers, use it to profile people, or use it to train artificial intelligence models.')),
    ('Who it is shared with', p('With the people taking part in the game (for example, your community and DM see your character according to the settings), and with providers that process data on our behalf:') + table(('Provider', 'Purpose'),
        ('Discord', 'Sign-in and bot operation'),
        ('Render and Supabase', 'Server and database'),
        ('GitHub Pages', 'Website hosting'),
        ('Brevo', 'Account emails'),
        ('Patreon', 'Plan payments'),
        ('Google (AdSense and Google Fonts) and content delivery networks', 'Ads on some pages, fonts and libraries; they receive your IP as with any visit')) + p('We may also disclose data where a law or valid order requires it, or to protect people’s safety. Some providers are outside your country; your data may be processed there under the safeguards they offer.')),
    ('Advertising and browser storage', p('We keep your session, theme and preferences in local storage. Some pages may show Google AdSense ads, which use cookies; we do not send Google any Discord or character data. See <a href="cookies.html">Cookies</a> for details and opt-out.')),
    ('How long we keep it', ul(
        '<b>Account and gameplay:</b> while the account or community exists.',
        '<b>On a deletion request:</b> we delete or anonymise your data within 30 days.',
        '<b>Bot removed or server unlinked:</b> its administrator may request deletion of the community’s data, within the same period.',
        '<b>Security, moderation and payment records:</b> only as long as needed to prevent abuse or comply with law, kept to a minimum.',
        '<b>Verification and password links:</b> expire automatically.',
        'Backups are overwritten on their normal cycle.')),
    ('Security', p('Connections use HTTPS, passwords are stored as bcrypt hashes, the database is hosted with providers that encrypt data at rest, and access is limited to those who need it. No system is infallible. If an incident affects your data we will notify affected people, Discord where its API data is involved, and the relevant authorities, without undue delay.')),
    ('Your rights', p('You may request access and a copy, correction, deletion, portability, objection or restriction, and withdraw consent. To do so:') + ul(
        f'Join {DISCORD} and ask the team privately, from your linked Discord account (so we can verify it is you).',
        'We reply within 30 days, free of charge.',
        'You can disconnect the app in Discord under Settings → Authorized Apps. That stops new access; to erase stored data, request deletion.') + p('If you are not satisfied, you may complain to your country’s data protection authority.')),
    ('Children', p('The Service is not directed to children under 13 (or the higher minimum age in your country) and we do not knowingly collect their data. If you believe a child has given us data, contact us and we will delete it.')),
    ('Changes to this policy', p('New versions are published on this page with their date. Significant changes are announced on Discord before they take effect.')),
]

DOCS = [
    # archivo, idioma, título, bajada, otra lengua, secciones, pdf
    ('legal', 'es', 'Términos de Servicio', 'Las condiciones para usar Cripta20: el sitio, el bot de Discord y los planes.', 'terms', TERMS_ES, 'cripta20-terminos'),
    ('privacidad', 'es', 'Política de Privacidad', 'Qué datos tratan el sitio y el bot de Discord, para qué, con quién y cómo pedir que se borren.', 'privacy', PRIVACY_ES, 'cripta20-privacidad'),
    ('terms', 'en', 'Terms of Service', 'The conditions for using Cripta20: the website, the Discord bot and paid plans.', 'legal', TERMS_EN, 'cripta20-terms'),
    ('privacy', 'en', 'Privacy Policy', 'What data the website and Discord bot process, why, who receives it and how to have it deleted.', 'privacidad', PRIVACY_EN, 'cripta20-privacy'),
]
TEXT = {
    'es': dict(updated='Versión vigente desde el 25 de diciembre de 2026.', view='Ver PDF', down='Descargar PDF', print='Imprimir', other='English version', toc='Contenido'),
    'en': dict(updated='Effective 25 December 2026.', view='View PDF', down='Download PDF', print='Print', other='Versión en español', toc='Contents'),
}

SCREEN_CSS = """<style>
.legal-actions { display: flex; flex-wrap: wrap; gap: .75rem; justify-content: center; margin-top: 1.25rem; }
.legal-doc { max-width: 52rem; margin: 0 auto; }
.legal-doc .camp-section { scroll-margin-top: 6rem; }
.legal-doc p, .legal-doc li { line-height: 1.7; }
.legal-doc ul, .legal-doc ol { list-style: disc; padding-left: 1.25rem; margin: .5rem 0 .75rem; }
.legal-doc ol { list-style: decimal; }
.legal-doc a { text-decoration: underline; overflow-wrap: anywhere; }
.legal-table { overflow-x: auto; margin: .75rem 0; }
.legal-table table { width: 100%; border-collapse: collapse; font-size: .95rem; min-width: 28rem; }
.legal-table th, .legal-table td { text-align: left; vertical-align: top; padding: .6rem .75rem .6rem 0; border-bottom: 1px solid rgba(127,127,127,.3); }
</style>"""

PRINT_CSS = """@page { size: A4; margin: 20mm 18mm; }
body { font: 10.5pt/1.55 Georgia, 'Times New Roman', serif; color: #161320; margin: 0; }
header { border-bottom: 2px solid #4b2e83; padding-bottom: 10px; margin-bottom: 18px; }
header b { font: 700 9pt Arial, sans-serif; letter-spacing: .18em; color: #4b2e83; }
h1 { font: 700 22pt Arial, sans-serif; margin: 6px 0 2px; } h2 { font: 700 12.5pt Arial, sans-serif; margin: 18px 0 6px; break-after: avoid; }
p, li { margin: 0 0 6px; orphans: 3; widows: 3; } a { color: #4b2e83; }
table { width: 100%; border-collapse: collapse; font-size: 9.5pt; margin: 6px 0 10px; } th, td { text-align: left; vertical-align: top; border-bottom: 1px solid #cfc9dc; padding: 5px 8px 5px 0; } tr { break-inside: avoid; }"""


def body(sections):
    return ''.join(f'<section class="camp-section" id="s{n}"><h2>{n}. {title}</h2>{html}</section>\n' for n, (title, html) in enumerate(sections, 1))


def page(template, name, lang, title, lede, other, sections, pdf):
    t = TEXT[lang]
    toc = f'<nav class="camp-section" aria-label="{t["toc"]}"><h2>{t["toc"]}</h2><ol>' + ''.join(f'<li><a href="#s{n}">{s}</a></li>' for n, (s, _) in enumerate(sections, 1)) + '</ol></nav>'
    main = f"""<main class="world-page camp-page">
        <header class="world-hero">
            <h1 class="world-hero__title">{title}</h1>
            <p class="world-hero__lede">{lede} {t['updated']}</p>
            <div class="legal-actions">
                <a class="btn-primary" href="../legal/{pdf}.pdf" target="_blank" rel="noopener">{t['view']}</a>
                <a class="btn-secondary" href="../legal/{pdf}.pdf" download>{t['down']}</a>
                <a class="btn-secondary" href="{other}.html">{t['other']}</a>
            </div>
        </header>
        <div class="camp-root legal-doc">
            {toc}
            {body(sections)}
        </div>
    </main>"""
    out = template.replace('<html lang="es">', f'<html lang="{lang}">')
    out = re.sub(r'<title>.*?</title>', f'<title>{title} - Cripta20</title>', out, flags=re.S)
    out = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m[1] + lede, out)
    out = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda m: m[1] + f'https://cripta20.lat/pages/{name}.html', out)
    out = out.replace('</head>', SCREEN_CSS + '\n</head>') if 'legal-actions {' not in out else out
    return re.sub(r'<main.*?</main>', lambda m: main, out, flags=re.S)


def printable(name, lang, title, sections):
    # Los enlaces relativos apuntan al sitio publicado, para que funcionen dentro del PDF
    html = re.sub(r'href="(?!https?:|#)', 'href="https://cripta20.lat/pages/', body(sections))
    return f'<!DOCTYPE html><html lang="{lang}"><meta charset="utf-8"><title>{title} - Cripta20</title><style>{PRINT_CSS}</style>' \
           f'<header><b>CRIPTA20</b><h1>{title}</h1>{TEXT[lang]["updated"]} · https://cripta20.lat/pages/{name}.html</header>{html}</html>'


def main():
    template = io.open(ROOT / 'pages' / 'privacidad.html', encoding='utf-8').read()
    template = re.sub(r'<style>\s*\.legal-actions.*?</style>\s*', '', template, flags=re.S)
    (ROOT / 'legal').mkdir(exist_ok=True)
    browser = next(b for b in BROWSERS if pathlib.Path(b).exists())
    with tempfile.TemporaryDirectory() as tmp:
        for name, lang, title, lede, other, sections, pdf in DOCS:
            io.open(ROOT / 'pages' / f'{name}.html', 'w', encoding='utf-8', newline='\n').write(page(template, name, lang, title, lede, other, sections, pdf))
            source = pathlib.Path(tmp) / f'{name}.html'
            source.write_text(printable(name, lang, title, sections), encoding='utf-8')
            target = ROOT / 'legal' / f'{pdf}.pdf'
            subprocess.run([browser, '--headless=new', '--disable-gpu', '--no-pdf-header-footer', f'--user-data-dir={tmp}/perfil',
                            f'--print-to-pdf={target}', source.as_uri()], check=True, capture_output=True, timeout=90)
            print(target.name, target.stat().st_size)


if __name__ == '__main__':
    main()
