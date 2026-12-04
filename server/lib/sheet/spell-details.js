// Descripción completa de los conjuros del catálogo (trucos y nivel 1 del SRD 5.1).
// Contiene material del System Reference Document 5.1 de Wizards of the Coast LLC,
// disponible bajo Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/).
// Traducción y adaptación de La Cripta.
// desc: efecto completo · higher: "a niveles superiores" o mejora del truco · material: componente M
// Módulo compartido (backend y navegador). La copia de js/character/sheet/ se genera con
// `node server/scripts/sync-sheet.js`; no la edites a mano.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaSpellDetails = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CANTRIP = (dice) => `El daño aumenta en ${dice} al llegar a nivel 5 (2${dice}), 11 (3${dice}) y 17 (4${dice}).`;
  const SLOT = (text) => `Con un espacio de nivel 2 o superior, ${text}`;

  const DETAILS = {
    // ─────────────── Trucos ───────────────
    'acid-splash': {
      desc: 'Lanzás una burbuja de ácido. Elegí una criatura a tu alcance, o dos que estén a 5 pies o menos una de la otra. Cada objetivo debe superar una tirada de salvación de Destreza o recibe 1d6 de daño de ácido.',
      higher: CANTRIP('1d6')
    },
    'chill-touch': {
      desc: 'Creás una mano esquelética y espectral en el espacio de una criatura a tu alcance. Hacé un ataque de conjuro a distancia: si impacta, el objetivo recibe 1d8 de daño necrótico y no puede recuperar puntos de golpe hasta el inicio de tu próximo turno, mientras la mano se aferra a él.\n\nSi el objetivo es un muerto viviente, además tiene desventaja en sus tiradas de ataque contra vos hasta el final de tu próximo turno.',
      higher: CANTRIP('1d8')
    },
    'dancing-lights': {
      desc: 'Creás hasta cuatro luces del tamaño de una antorcha dentro del alcance, que parecen antorchas, faroles u orbes brillantes, y flotan en el aire mientras dure el conjuro. También podés combinarlas en una forma vagamente humanoide de tamaño Mediano. Cada luz da luz tenue en un radio de 10 pies.\n\nComo acción adicional en tu turno podés mover las luces hasta 60 pies a un nuevo lugar dentro del alcance. Cada luz debe quedar a 20 pies o menos de otra, y se apaga si sale del alcance.',
      material: 'un poco de fósforo o de musgo, o una luciérnaga'
    },
    druidcraft: {
      desc: 'Susurrándole a los espíritus de la naturaleza creás uno de estos efectos dentro del alcance:\n\n- Un pequeño efecto sensorial inofensivo que predice el clima en tu ubicación durante las próximas 24 horas (dura 1 asalto).\n- Hacés que una flor se abra, que una vaina de semillas se abra o que un brote de hoja florezca al instante.\n- Un efecto sensorial inofensivo, como hojas que caen, una brisa suave, el sonido de un animal pequeño o el leve olor a mofeta, en un cubo de 5 pies.\n- Encendés o apagás al instante una vela, una antorcha o una pequeña fogata.'
    },
    'eldritch-blast': {
      desc: 'Un rayo de energía crepitante sale disparado hacia una criatura dentro del alcance. Hacé un ataque de conjuro a distancia contra el objetivo: si impacta, recibe 1d10 de daño de fuerza.',
      higher: 'Al llegar a nivel 5 creás dos rayos, a nivel 11 tres y a nivel 17 cuatro. Podés dirigirlos al mismo objetivo o a varios, y hacés una tirada de ataque por cada rayo.'
    },
    'fire-bolt': {
      desc: 'Arrojás una mota de fuego a una criatura u objeto dentro del alcance. Hacé un ataque de conjuro a distancia: si impacta, el objetivo recibe 1d10 de daño de fuego. Un objeto inflamable alcanzado que nadie lleve puesto ni cargue se prende fuego.',
      higher: CANTRIP('1d10')
    },
    guidance: {
      desc: 'Tocás a una criatura voluntaria. Una vez, antes de que termine el conjuro, puede tirar un d4 y sumar el resultado a una prueba de característica que elija. Puede tirar el dado antes o después de la prueba. Luego el conjuro termina.'
    },
    light: {
      desc: 'Tocás un objeto que no mida más de 10 pies en ninguna dimensión. Hasta que el conjuro termine, el objeto da luz brillante en un radio de 20 pies y luz tenue 20 pies más. La luz puede ser del color que quieras. Cubrir el objeto con algo opaco bloquea la luz. El conjuro termina si lo volvés a lanzar o si lo terminás como acción.\n\nSi el objeto lo lleva o lo sostiene una criatura hostil, esa criatura debe superar una salvación de Destreza para evitar el conjuro.',
      material: 'una luciérnaga o un poco de musgo fosforescente'
    },
    'mage-hand': {
      desc: 'Una mano espectral y flotante aparece en un punto que elijas dentro del alcance. Dura hasta que termine el conjuro o la descartes como acción. La mano se desvanece si queda a más de 30 pies de vos o si volvés a lanzar el conjuro.\n\nComo acción podés controlarla para manipular un objeto, abrir una puerta o un recipiente sin cerrojo, guardar o sacar algo de un recipiente abierto o verter el contenido de un vial. Podés moverla hasta 30 pies cada vez que la usás. No puede atacar, activar objetos mágicos ni cargar más de 5 kg.'
    },
    mending: {
      desc: 'Reparás una única rotura o desgarro en un objeto que toques, como un eslabón roto, las dos mitades de una llave quebrada, una capa rasgada o un odre con una pérdida. Mientras la rotura no mida más de 30 cm en ninguna dimensión, la arreglás sin dejar rastro del daño.\n\nPuede reparar físicamente un objeto mágico o un constructo, pero no le devuelve la magia a un objeto.',
      material: 'dos imanes'
    },
    message: {
      desc: 'Apuntás con el dedo a una criatura dentro del alcance y susurrás un mensaje. Solo el objetivo (y únicamente él) lo oye y puede responderte en un susurro que solo vos escuchás.\n\nPodés lanzarlo a través de objetos sólidos si conocés al objetivo y sabés que está detrás de la barrera. El silencio mágico, 30 cm de piedra, 2,5 cm de metal común, una lámina fina de plomo o 90 cm de madera bloquean el conjuro. No necesita seguir una línea recta.',
      material: 'un trozo corto de alambre de cobre'
    },
    'minor-illusion': {
      desc: 'Creás un sonido o la imagen de un objeto dentro del alcance que dura lo que el conjuro. La ilusión termina si la descartás como acción o si volvés a lanzar el conjuro.\n\n- **Sonido:** puede ir de un susurro a un grito, ser tu voz, la de otro, el rugido de un león, tambores o lo que elijas. Puede sonar seguido o en distintos momentos.\n- **Imagen:** un objeto (una silla, huellas de barro, un cofre pequeño) que no puede superar un cubo de 5 pies. No puede crear sonido, luz, olor ni otro efecto sensorial. La interacción física revela que es una ilusión, porque las cosas la atraviesan.\n\nUna criatura que use su acción para examinarla descubre que es una ilusión si supera una prueba de Inteligencia (Investigación) contra tu CD de conjuros. Para ella, la ilusión se vuelve tenue.',
      material: 'un poco de vellón'
    },
    'poison-spray': {
      desc: 'Extendés la mano hacia una criatura que puedas ver dentro del alcance y proyectás una nube de gas tóxico desde la palma. La criatura debe superar una salvación de Constitución o recibe 1d12 de daño de veneno.',
      higher: CANTRIP('1d12')
    },
    prestidigitation: {
      desc: 'Un truco mágico menor que los aprendices usan para practicar. Creás uno de estos efectos dentro del alcance:\n\n- Un efecto sensorial inofensivo e instantáneo: una lluvia de chispas, una ráfaga de viento, notas musicales suaves o un olor extraño.\n- Encendés o apagás al instante una vela, una antorcha o una fogata pequeña.\n- Limpiás o ensuciás al instante un objeto de no más de 30 cm cúbicos.\n- Enfriás, calentás o le das sabor hasta a 30 cm cúbicos de material inerte durante 1 hora.\n- Hacés aparecer un color, una pequeña marca o un símbolo en un objeto o superficie durante 1 hora.\n- Creás una baratija no mágica o una imagen ilusoria que cabe en tu mano y dura hasta el final de tu próximo turno.\n\nSi lo lanzás varias veces, podés tener hasta tres efectos no instantáneos activos a la vez, y podés terminar uno como acción.'
    },
    'produce-flame': {
      desc: 'Una llama parpadeante aparece en tu mano. Se queda ahí mientras dure el conjuro y no te daña ni daña tu equipo. Da luz brillante en un radio de 10 pies y luz tenue 10 pies más. El conjuro termina si lo descartás como acción o si lo volvés a lanzar.\n\nTambién podés atacar con la llama, aunque eso termina el conjuro. Al lanzarlo, o como acción en un turno posterior, podés arrojarla a una criatura a 30 pies o menos: hacé un ataque de conjuro a distancia y, si impacta, el objetivo recibe 1d8 de daño de fuego.',
      higher: CANTRIP('1d8')
    },
    'ray-of-frost': {
      desc: 'Un rayo helado de luz blanco azulada sale disparado hacia una criatura dentro del alcance. Hacé un ataque de conjuro a distancia: si impacta, recibe 1d8 de daño de frío y su velocidad baja 10 pies hasta el inicio de tu próximo turno.',
      higher: CANTRIP('1d8')
    },
    resistance: {
      desc: 'Tocás a una criatura voluntaria. Una vez, antes de que termine el conjuro, puede tirar un d4 y sumar el resultado a una tirada de salvación que elija. Puede tirar el dado antes o después de la salvación. Luego el conjuro termina.',
      material: 'una capa en miniatura'
    },
    'sacred-flame': {
      desc: 'Una radiación similar a una llama desciende sobre una criatura que puedas ver dentro del alcance. Debe superar una salvación de Destreza o recibe 1d8 de daño radiante. El objetivo no gana ningún beneficio por cobertura para esta salvación.',
      higher: CANTRIP('1d8')
    },
    shillelagh: {
      desc: 'La madera de un garrote o un bastón que sostengas se llena del poder de la naturaleza. Mientras dure el conjuro podés usar tu característica para lanzar conjuros en vez de Fuerza para las tiradas de ataque y de daño cuerpo a cuerpo con esa arma, y el dado de daño del arma pasa a ser un d8. El arma también se vuelve mágica, si no lo era ya. El conjuro termina si lo volvés a lanzar o si soltás el arma.',
      material: 'muérdago, una hoja de trébol y un garrote o bastón'
    },
    'shocking-grasp': {
      desc: 'Un relámpago salta de tu mano y da una descarga a la criatura que intentás tocar. Hacé un ataque de conjuro cuerpo a cuerpo: tenés ventaja si el objetivo lleva armadura de metal. Si impacta, recibe 1d8 de daño de relámpago y no puede usar reacciones hasta el inicio de su próximo turno.',
      higher: CANTRIP('1d8')
    },
    'spare-the-dying': {
      desc: 'Tocás a una criatura viva que tenga 0 puntos de golpe. La criatura queda estabilizada. Este conjuro no tiene efecto sobre muertos vivientes ni constructos.'
    },
    thaumaturgy: {
      desc: 'Manifestás un prodigio menor, una señal de poder sobrenatural, dentro del alcance. Creás uno de estos efectos:\n\n- Tu voz suena hasta tres veces más fuerte durante 1 minuto.\n- Las llamas parpadean, se avivan, se atenúan o cambian de color durante 1 minuto.\n- Causás temblores inofensivos en el suelo durante 1 minuto.\n- Un sonido instantáneo que sale de un punto que elijas: un trueno, el graznido de un cuervo o susurros siniestros.\n- Hacés que una puerta o ventana sin cerrojo se abra o se cierre de golpe.\n- Alterás el aspecto de tus ojos durante 1 minuto.\n\nSi lo lanzás varias veces, podés tener hasta tres efectos de 1 minuto activos a la vez, y podés terminar uno como acción.'
    },
    'true-strike': {
      desc: 'Extendés la mano y apuntás con el dedo a un objetivo dentro del alcance. Tu magia te da una breve visión de sus defensas. En tu próximo turno tenés ventaja en tu primera tirada de ataque contra ese objetivo, si este conjuro no terminó antes.'
    },
    'vicious-mockery': {
      desc: 'Lanzás una serie de insultos cargados de hechizos sutiles a una criatura que puedas ver dentro del alcance. Si te oye (aunque no tiene que entenderte), debe superar una salvación de Sabiduría o recibe 1d4 de daño psíquico y tiene desventaja en la próxima tirada de ataque que haga antes del final de su próximo turno.',
      higher: CANTRIP('1d4')
    },

    // ─────────────── Nivel 1 ───────────────
    alarm: {
      desc: 'Ponés una alarma contra intrusiones. Elegí una puerta, una ventana o un área dentro del alcance que no supere un cubo de 20 pies. Hasta que el conjuro termine, una alarma te avisa cada vez que una criatura Diminuta o más grande toca o entra en el área. Al lanzarlo podés indicar qué criaturas no la activan. También elegís si la alarma es mental o audible.\n\n- **Mental:** te llega un aviso mental si estás a 1 milla o menos del área. Te despierta si estás dormido.\n- **Audible:** suena una campanilla durante 10 segundos que se oye a 60 pies.',
      material: 'una campanilla diminuta y un trozo de alambre de plata fina'
    },
    'animal-friendship': {
      desc: 'Este conjuro te permite convencer a una bestia de que no le querés hacer daño. Elegí una bestia que puedas ver dentro del alcance. Tiene que verte y oírte. Si su Inteligencia es 4 o más, el conjuro falla. Si no, debe superar una salvación de Sabiduría o queda hechizada por vos mientras dure el conjuro. Si vos o un compañero le hacen daño, el conjuro termina.',
      higher: SLOT('podés afectar a una bestia adicional por cada nivel de espacio por encima del 1.'),
      material: 'un poco de comida'
    },
    bane: {
      desc: 'Hasta tres criaturas que elijas y puedas ver dentro del alcance deben hacer salvaciones de Carisma. Mientras dure el conjuro, cada objetivo que falle resta 1d4 a cada tirada de ataque y de salvación que haga.',
      higher: SLOT('podés elegir una criatura adicional por cada nivel de espacio por encima del 1.'),
      material: 'una gota de sangre'
    },
    bless: {
      desc: 'Bendecís hasta a tres criaturas que elijas dentro del alcance. Mientras dure el conjuro, cada vez que un objetivo haga una tirada de ataque o de salvación, tira un d4 y suma el resultado.',
      higher: SLOT('podés elegir una criatura adicional por cada nivel de espacio por encima del 1.'),
      material: 'un rociado de agua bendita'
    },
    'burning-hands': {
      desc: 'Con los pulgares juntos y los dedos extendidos, un abanico de llamas sale de tus manos. Cada criatura en un cono de 15 pies hace una salvación de Destreza: recibe 3d6 de daño de fuego si falla, o la mitad si la supera. El fuego enciende los objetos inflamables del área que nadie lleve puestos ni cargue.',
      higher: SLOT('el daño aumenta en 1d6 por cada nivel de espacio por encima del 1.')
    },
    'charm-person': {
      desc: 'Intentás hechizar a un humanoide que puedas ver dentro del alcance. Debe hacer una salvación de Sabiduría, y la hace con ventaja si vos o tus compañeros están peleando contra él. Si falla, queda hechizado por vos hasta que el conjuro termine o vos o tus compañeros le hagan algún daño. La criatura hechizada te considera un conocido amistoso. Cuando el conjuro termina, sabe que la hechizaste.',
      higher: SLOT('podés elegir una criatura adicional por cada nivel de espacio por encima del 1. Tienen que estar a 30 pies o menos entre sí.')
    },
    'color-spray': {
      desc: 'Un despliegue deslumbrante de luces de colores sale de tu mano. Tirá 6d10: el total es cuántos puntos de golpe de criaturas afecta el conjuro. Las criaturas en un cono de 15 pies que salen de vos se afectan en orden ascendente según sus puntos de golpe actuales (se ignoran las inconscientes y las que no pueden ver).\n\nEmpezando por la de menos PG, cada criatura afectada queda cegada hasta el final de tu próximo turno. Restá sus PG del total antes de pasar a la siguiente. Para que una criatura quede afectada, sus PG deben ser iguales o menores que lo que queda del total.',
      higher: SLOT('tirás 2d35 piesás por cada nivel de espacio por encima del 1.'),
      material: 'una pizca de polvo o arena de colores rojo, amarillo y azul'
    },
    command: {
      desc: 'Pronunciás una orden de una palabra a una criatura que puedas ver dentro del alcance. Debe superar una salvación de Sabiduría o seguir la orden en su próximo turno. El conjuro no tiene efecto si el objetivo es un muerto viviente, si no entiende tu idioma o si la orden le haría daño directamente.\n\nAlgunas órdenes típicas:\n\n- **Acercate:** se mueve hacia vos por la ruta más corta y directa, y termina su turno si llega a 5 pies de vos.\n- **Soltá:** suelta lo que tenga en las manos y termina su turno.\n- **Huí:** usa su turno para alejarse de vos de la forma más rápida posible.\n- **Al suelo:** se tira al suelo, queda derribado y termina su turno.\n- **Quieto:** no se mueve ni hace ninguna acción. Una criatura voladora sigue en el aire si puede.\n\nSi la orden es otra, el DM decide cómo actúa el objetivo.',
      higher: SLOT('podés afectar a una criatura adicional por cada nivel de espacio por encima del 1. Tienen que estar a 30 pies o menos entre sí.')
    },
    'comprehend-languages': {
      desc: 'Mientras dure el conjuro entendés el significado literal de cualquier idioma hablado que oigas. También entendés cualquier idioma escrito que veas, pero tenés que tocar la superficie donde está escrito. Leés una página de texto en alrededor de 1 minuto. No descifra mensajes secretos de un texto ni glifos que no sean parte de un idioma escrito, como un sigilo arcano.',
      material: 'una pizca de hollín y sal'
    },
    'create-or-destroy-water': {
      desc: 'Creás o destruís agua.\n\n- **Crear agua:** creás hasta 40 litros de agua limpia dentro del alcance, en un recipiente abierto. También podés hacerla caer como lluvia en un cubo de 30 pies dentro del alcance, lo que apaga las llamas expuestas de la zona.\n- **Destruir agua:** destruís hasta 40 litros de agua en un recipiente abierto dentro del alcance. También podés destruir la niebla en un cubo de 30 pies dentro del alcance.',
      higher: SLOT('creás o destruís 40 litros más de agua, o el tamaño del cubo aumenta 5 pies, por cada nivel de espacio por encima del 1.'),
      material: 'una gota de agua si la creás, o unos granos de arena si la destruís'
    },
    'cure-wounds': {
      desc: 'Una criatura que toques recupera 1d8 + tu modificador de característica para lanzar conjuros en puntos de golpe. Este conjuro no tiene efecto sobre muertos vivientes ni constructos.',
      higher: SLOT('la curación aumenta en 1d8 por cada nivel de espacio por encima del 1.')
    },
    'detect-evil-and-good': {
      desc: 'Mientras dure el conjuro sabés si hay una aberración, un celestial, un elemental, un feérico, un infernal o un muerto viviente a 30 pies o menos de vos, y dónde está. También sabés si hay un lugar o un objeto a 30 pies o menos que haya sido consagrado o profanado mágicamente.\n\nEl conjuro atraviesa la mayoría de las barreras, pero lo bloquean 30 cm de piedra, 2,5 cm de metal común, una lámina fina de plomo o 90 cm de madera o tierra.'
    },
    'detect-magic': {
      desc: 'Mientras dure el conjuro sentís la presencia de magia a 30 pies o menos de vos. Si sentís magia de este modo, podés usar tu acción para ver un aura tenue alrededor de cualquier criatura u objeto visible de la zona que tenga magia, y conocés su escuela de magia, si tiene.\n\nEl conjuro atraviesa la mayoría de las barreras, pero lo bloquean 30 cm de piedra, 2,5 cm de metal común, una lámina fina de plomo o 90 cm de madera o tierra.'
    },
    'detect-poison-and-disease': {
      desc: 'Mientras dure el conjuro sentís la presencia y la ubicación de venenos, criaturas venenosas y enfermedades a 30 pies o menos de vos. También reconocés el tipo de veneno, de criatura venenosa o de enfermedad en cada caso.\n\nEl conjuro atraviesa la mayoría de las barreras, pero lo bloquean 30 cm de piedra, 2,5 cm de metal común, una lámina fina de plomo o 90 cm de madera o tierra.',
      material: 'una hoja de tejo'
    },
    'disguise-self': {
      desc: 'Hacés que vos, tu ropa, tu armadura, tus armas y demás pertenencias se vean distintos hasta que termine el conjuro o uses tu acción para terminarlo. Podés parecer 30 cm más alto o más bajo, y más delgado, más gordo o algo intermedio. No podés cambiar tu tipo de cuerpo: tenés que adoptar una forma con la misma disposición básica de extremidades. Por lo demás, el detalle de la ilusión depende de vos.\n\nLos cambios no resisten una inspección física: si agregás un sombrero, los objetos lo atraviesan, y quien toque tu cara notará si es distinta. Una criatura puede usar su acción para examinarte y, si supera una prueba de Inteligencia (Investigación) contra tu CD de conjuros, descubre que estás disfrazado.'
    },
    'divine-favor': {
      desc: 'Tu plegaria te llena de un resplandor divino. Hasta que termine el conjuro, tus ataques con arma hacen 1d4 de daño radiante adicional al impactar.'
    },
    entangle: {
      desc: 'Hierbas y enredaderas que agarran brotan del suelo en un cuadrado de 20 pies que empieza en un punto dentro del alcance. Mientras dure el conjuro, esas plantas convierten el suelo del área en terreno difícil.\n\nCada criatura que esté en el área cuando lanzás el conjuro debe superar una salvación de Fuerza o queda apresada por las plantas hasta que termine el conjuro. Una criatura apresada puede usar su acción para hacer una prueba de Fuerza contra tu CD de conjuros. Si la supera, se libera.\n\nCuando el conjuro termina, las plantas conjuradas se marchitan.'
    },
    'expeditious-retreat': {
      desc: 'Este conjuro te permite moverte a una velocidad increíble. Al lanzarlo, y luego como acción adicional en cada uno de tus turnos hasta que termine, podés hacer la acción Correr.'
    },
    'faerie-fire': {
      desc: 'Cada objeto en un cubo de 20 pies dentro del alcance queda rodeado de una luz azul, verde o violeta (a tu elección). Cada criatura del cubo también queda rodeada si falla una salvación de Destreza. Mientras dure el conjuro, los objetos y las criaturas afectados dan luz tenue en un radio de 10 pies.\n\nCualquier tirada de ataque contra una criatura u objeto afectado tiene ventaja si el atacante puede verlo, y la criatura u objeto afectado no puede beneficiarse de ser invisible.'
    },
    'false-life': {
      desc: 'Te reforzás con una imitación nigromántica de vida y ganás 1d4 + 4 puntos de golpe temporales mientras dure el conjuro.',
      higher: SLOT('ganás 5 puntos de golpe temporales más por cada nivel de espacio por encima del 1.'),
      material: 'una pequeña cantidad de alcohol o licor destilado'
    },
    'feather-fall': {
      desc: 'Elegí hasta cinco criaturas que estén cayendo dentro del alcance. Mientras dure el conjuro, la velocidad de caída de cada una baja a 60 pies por asalto. Si una criatura toca el suelo antes de que termine el conjuro, no recibe daño por la caída, puede caer de pie y el conjuro termina para ella.',
      material: 'una pluma pequeña o un poco de plumón'
    },
    'find-familiar': {
      desc: 'Conseguís el servicio de un familiar, un espíritu que toma la forma de un animal que elijas: búho, cangrejo, caballito de mar, comadreja, cuervo, gato, halcón, lagarto, murciélago, pulpo, rana, rata, araña o serpiente venenosa. Aparece en un espacio libre dentro del alcance y tiene las estadísticas de esa forma, aunque es un celestial, un feérico o un infernal (a tu elección) en vez de una bestia.\n\nActúa por su cuenta, pero siempre obedece tus órdenes. En combate tira su propia iniciativa y actúa en su turno. No puede atacar, pero puede hacer otras acciones. Si llega a 0 PG desaparece; vuelve si lanzás el conjuro otra vez.\n\nMientras esté a 100 pies o menos, podés comunicarte telepáticamente con él. Como acción podés ver lo que ve y oír lo que oye hasta el inicio de tu próximo turno, con sus sentidos especiales, aunque durante ese tiempo quedás ciego y sordo para tus propios sentidos. Cuando lanzás un conjuro con alcance de toque, tu familiar puede transmitirlo como si fuera quien lo lanza (tiene que estar a 100 pies o menos y usar su reacción).',
      material: 'carbón, incienso y hierbas por valor de 10 po, que se consumen al quemarse en un brasero de latón'
    },
    'floating-disk': {
      desc: 'Creás un plano de fuerza circular y horizontal de 90 cm de diámetro y 2,5 cm de espesor que flota a 90 cm del suelo en un espacio libre que elijas dentro del alcance. Dura lo que el conjuro y puede cargar hasta 225 kg. Si le ponés más peso, el conjuro termina y todo lo que había encima cae al suelo.\n\nEl disco queda inmóvil mientras estés a 20 pies o menos. Si te alejás más, te sigue y se mantiene a 20 pies. Puede atravesar terreno irregular, subir o bajar escaleras y pendientes, pero no puede superar un desnivel de 10 pies o más. Si te alejás más de 100 pies, el conjuro termina.',
      material: 'una gota de mercurio'
    },
    'fog-cloud': {
      desc: 'Creás una esfera de niebla de 20 pies de radio centrada en un punto dentro del alcance. La esfera se extiende rodeando esquinas y su área está muy oscurecida. Dura lo que el conjuro o hasta que un viento moderado o más fuerte (al menos 10 millas/h) la disperse.',
      higher: SLOT('el radio de la niebla aumenta 20 pies por cada nivel de espacio por encima del 1.')
    },
    goodberry: {
      desc: 'En tu mano aparecen hasta diez bayas cargadas de magia durante el tiempo que dura el conjuro. Una criatura puede usar su acción para comer una baya: recupera 1 punto de golpe y la baya la alimenta lo suficiente para todo un día. Las bayas pierden su poder si no se consumen en 24 horas.',
      material: 'una ramita de muérdago'
    },
    grease: {
      desc: 'Una grasa resbaladiza cubre el suelo en un cuadrado de 10 pies centrado en un punto dentro del alcance y lo convierte en terreno difícil mientras dure el conjuro. Cuando aparece la grasa, cada criatura de pie en el área debe superar una salvación de Destreza o queda derribada. Una criatura que entra en el área o termina su turno allí también debe superar esa salvación o quedar derribada.',
      material: 'un poco de piel de cerdo o de manteca'
    },
    'guiding-bolt': {
      desc: 'Un destello de luz sale disparado hacia una criatura que elijas dentro del alcance. Hacé un ataque de conjuro a distancia: si impacta, el objetivo recibe 4d6 de daño radiante, y la próxima tirada de ataque contra él antes del final de tu próximo turno tiene ventaja, gracias a una luz mística que lo hace brillar hasta entonces.',
      higher: SLOT('el daño aumenta en 1d6 por cada nivel de espacio por encima del 1.')
    },
    'healing-word': {
      desc: 'Una criatura que elijas y puedas ver dentro del alcance recupera 1d4 + tu modificador de característica para lanzar conjuros en puntos de golpe. Este conjuro no tiene efecto sobre muertos vivientes ni constructos.',
      higher: SLOT('la curación aumenta en 1d4 por cada nivel de espacio por encima del 1.')
    },
    'hellish-rebuke': {
      desc: 'Lo lanzás como reacción cuando una criatura a 60 pies o menos que puedas ver te hace daño. Señalás a esa criatura y quedás envuelto por un momento en llamas infernales. La criatura hace una salvación de Destreza: recibe 2d10 de daño de fuego si falla, o la mitad si la supera.',
      higher: SLOT('el daño aumenta en 1d10 por cada nivel de espacio por encima del 1.')
    },
    heroism: {
      desc: 'Una criatura voluntaria que toques se llena de valor. Hasta que termine el conjuro, la criatura es inmune a quedar asustada y, al inicio de cada uno de sus turnos, gana puntos de golpe temporales iguales a tu modificador de característica para lanzar conjuros. Cuando el conjuro termina, pierde los puntos de golpe temporales que le queden de este conjuro.',
      higher: SLOT('podés elegir una criatura adicional por cada nivel de espacio por encima del 1.')
    },
    'hideous-laughter': {
      desc: 'Una criatura que elijas y puedas ver dentro del alcance encuentra todo terriblemente gracioso y se tienta de risa si el conjuro la afecta. Debe superar una salvación de Sabiduría o cae derribada, queda incapacitada y no puede levantarse mientras dure el conjuro. Una criatura con Inteligencia 4 o menos no se ve afectada.\n\nAl final de cada uno de sus turnos, y cada vez que recibe daño, el objetivo puede hacer otra salvación de Sabiduría, con ventaja si la provoca el daño. Si la supera, el conjuro termina.',
      material: 'pequeñas tartas y una pluma que se agita en el aire'
    },
    'hunters-mark': {
      desc: 'Elegís una criatura que puedas ver dentro del alcance y la marcás místicamente como tu presa. Hasta que termine el conjuro, le hacés 1d6 de daño adicional cada vez que la impactás con un ataque con arma, y tenés ventaja en las pruebas de Sabiduría (Percepción) o (Supervivencia) para encontrarla. Si el objetivo llega a 0 puntos de golpe antes de que termine el conjuro, en un turno posterior podés usar una acción adicional para marcar a otra criatura.',
      higher: 'Con un espacio de nivel 3 o 4 podés mantener la concentración hasta 8 horas; con uno de nivel 5 o superior, hasta 24 horas.'
    },
    identify: {
      desc: 'Elegís un objeto que tenés que tocar durante todo el lanzamiento. Si es un objeto mágico u otro objeto imbuido de magia, conocés sus propiedades y cómo se usan, si requiere sintonización y cuántas cargas tiene, si tiene. Sabés si hay conjuros que lo afecten y cuáles son. Si lo creó un conjuro, sabés cuál.\n\nSi en cambio tocás a una criatura durante todo el lanzamiento, sabés qué conjuros la afectan en ese momento, si hay alguno.',
      material: 'una perla de al menos 100 po y una pluma de búho'
    },
    'illusory-script': {
      desc: 'Escribís sobre un pergamino, un papel u otro material adecuado y lo imbuís de una ilusión poderosa que dura lo que el conjuro. Para vos y para las criaturas que designes al lanzarlo, el texto se ve normal, escrito con tu letra, y transmite el mensaje que quisiste al escribirlo. Para los demás, el texto parece escrito en un idioma desconocido o mágico ininteligible. También podés hacer que parezca un mensaje totalmente distinto, con otra letra y otro idioma, aunque tiene que ser un idioma que conozcas.\n\nSi se disipa el conjuro, desaparecen el texto original y la ilusión. Una criatura con visión verdadera puede leer el mensaje oculto.',
      material: 'una tinta con base de plomo de al menos 10 po, que el conjuro consume'
    },
    'inflict-wounds': {
      desc: 'Hacé un ataque de conjuro cuerpo a cuerpo contra una criatura a tu alcance. Si impacta, el objetivo recibe 3d10 de daño necrótico.',
      higher: SLOT('el daño aumenta en 1d10 por cada nivel de espacio por encima del 1.')
    },
    jump: {
      desc: 'Tocás a una criatura. La distancia de salto de la criatura se triplica hasta que termine el conjuro.',
      material: 'la pata trasera de un saltamontes'
    },
    longstrider: {
      desc: 'Tocás a una criatura. Su velocidad aumenta 10 pies hasta que termine el conjuro.',
      higher: SLOT('podés elegir una criatura adicional por cada nivel de espacio por encima del 1.'),
      material: 'una pizca de tierra'
    },
    'mage-armor': {
      desc: 'Tocás a una criatura voluntaria que no lleve armadura, y una fuerza mágica protectora la rodea hasta que termine el conjuro. Su CA base pasa a ser 13 + su modificador de Destreza. El conjuro termina si el objetivo se pone una armadura o si lo terminás como acción.',
      material: 'un trozo de cuero curtido'
    },
    'magic-missile': {
      desc: 'Creás tres dardos brillantes de fuerza mágica. Cada dardo impacta a una criatura que elijas y puedas ver dentro del alcance, y le hace 1d4 + 1 de daño de fuerza. Los dardos impactan todos a la vez y podés dirigirlos a una sola criatura o a varias.',
      higher: SLOT('el conjuro crea un dardo más por cada nivel de espacio por encima del 1.')
    },
    'protection-from-evil-and-good': {
      desc: 'Hasta que termine el conjuro, una criatura voluntaria que toques queda protegida contra ciertos tipos de criaturas: aberraciones, celestiales, elementales, feéricos, infernales y muertos vivientes.\n\nLa protección da varios beneficios. Las criaturas de esos tipos tienen desventaja en sus tiradas de ataque contra el objetivo. Además, el objetivo no puede quedar hechizado, asustado ni poseído por ellas. Si ya está hechizado, asustado o poseído por una de esas criaturas, tiene ventaja en cualquier nueva salvación contra ese efecto.',
      material: 'agua bendita o polvo de plata y hierro, que el conjuro consume'
    },
    'purify-food-and-drink': {
      desc: 'Toda la comida y la bebida no mágica en una esfera de 5 pies de radio centrada en un punto dentro del alcance queda purificada y libre de veneno y enfermedad.'
    },
    sanctuary: {
      desc: 'Protegés a una criatura dentro del alcance de los ataques. Hasta que termine el conjuro, cualquier criatura que quiera atacarla o lanzarle un conjuro dañino primero debe hacer una salvación de Sabiduría. Si falla, tiene que elegir otro objetivo o pierde el ataque o el conjuro. El conjuro no protege de efectos de área, como la explosión de una bola de fuego.\n\nSi la criatura protegida ataca, lanza un conjuro que afecta a una criatura enemiga o hace daño a otra criatura, el conjuro termina.',
      material: 'un pequeño espejo de plata'
    },
    shield: {
      desc: 'Lo lanzás como reacción cuando te impacta un ataque o cuando sos objetivo de proyectil mágico. Aparece una barrera invisible de fuerza mágica que te protege. Hasta el inicio de tu próximo turno tenés +5 a la CA, también contra el ataque que lo provocó, y no recibís daño de proyectil mágico.'
    },
    'shield-of-faith': {
      desc: 'Un campo brillante aparece alrededor de una criatura que elijas dentro del alcance y le da +2 a la CA mientras dure el conjuro.',
      material: 'un pequeño pergamino con un fragmento de texto sagrado'
    },
    'silent-image': {
      desc: 'Creás la imagen de un objeto, una criatura u otro fenómeno visible que no supere un cubo de 15 pies. Aparece en un punto dentro del alcance y dura lo que el conjuro. Es solo visual: no va acompañada de sonido, olor ni otros efectos sensoriales.\n\nComo acción podés mover la imagen a cualquier punto dentro del alcance. Mientras se mueve, podés cambiar su aspecto para que el movimiento parezca natural. Por ejemplo, si creás una criatura, podés hacer que parezca caminar.\n\nLa interacción física revela que es una ilusión, porque las cosas la atraviesan. Una criatura que use su acción para examinarla descubre que es una ilusión si supera una prueba de Inteligencia (Investigación) contra tu CD de conjuros. Si la descubre, ve a través de ella.',
      material: 'un poco de vellón'
    },
    sleep: {
      desc: 'Este conjuro sume a las criaturas en un sopor mágico. Tirá 5d8: el total es cuántos puntos de golpe de criaturas afecta. Las criaturas a 20 pies o menos de un punto que elijas dentro del alcance se afectan en orden ascendente según sus puntos de golpe actuales (se ignoran las inconscientes).\n\nEmpezando por la de menos PG, cada criatura afectada cae inconsciente hasta que termine el conjuro, reciba daño o alguien use su acción para sacudirla o abofetearla. Restá sus PG del total antes de pasar a la siguiente. Para que una criatura quede afectada, sus PG deben ser iguales o menores que lo que queda del total. No afecta a muertos vivientes ni a criaturas inmunes a quedar hechizadas.',
      higher: SLOT('tirás 2d25 piesás por cada nivel de espacio por encima del 1.'),
      material: 'una pizca de arena fina, pétalos de rosa o un grillo'
    },
    'speak-with-animals': {
      desc: 'Obtenés la capacidad de entender a las bestias y de comunicarte verbalmente con ellas mientras dure el conjuro. El conocimiento y la conciencia de muchas bestias es limitado por su inteligencia, pero como mínimo pueden darte información sobre lugares y monstruos cercanos, incluido lo que percibieron en el último día. Con la aprobación del DM, podés intentar convencer a una bestia de que te haga un pequeño favor.'
    },
    thunderwave: {
      desc: 'Una ola de fuerza atronadora sale de vos. Cada criatura en un cubo de 15 pies que parte de vos hace una salvación de Constitución. Si falla, recibe 2d8 de daño de trueno y es empujada 10 pies lejos de vos. Si la supera, recibe la mitad del daño y no es empujada.\n\nAdemás, los objetos sueltos que estén por completo dentro del área son empujados 10 pies lejos de vos. El conjuro hace un estruendo que se oye a 300 pies.',
      higher: SLOT('el daño aumenta en 1d8 por cada nivel de espacio por encima del 1.')
    },
    'unseen-servant': {
      desc: 'Creás una fuerza invisible, sin mente ni forma, que hace tareas simples cuando se lo pedís hasta que termine el conjuro. Aparece en un espacio libre del suelo dentro del alcance. Tiene CA 10, 1 punto de golpe y Fuerza 2, y no puede atacar. Si llega a 0 PG, el conjuro termina.\n\nUna vez en cada uno de tus turnos, como acción adicional, podés ordenarle mentalmente que se mueva hasta 15 pies e interactúe con un objeto. Puede hacer tareas simples como lo haría un sirviente humano: buscar cosas, limpiar, remendar, doblar ropa, encender fuegos, servir comida o servir vino. Cuando le das una orden, hace la tarea lo mejor que puede hasta terminarla y después espera tu próxima orden. Si le ordenás una tarea que lo llevaría a más de 60 pies de vos, el conjuro termina.',
      material: 'un trozo de cuerda y un poco de madera'
    }
  };

  return { DETAILS };
});
