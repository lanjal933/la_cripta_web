// Descripción de los conjuros del catálogo (SRD 5.1, de trucos a nivel 9).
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
    },

    // ─────────────── Nivel 2 ───────────────
    'enlarge-reduce': {
      desc: 'Una criatura u objeto duplica o reduce a la mitad su tamaño. Agrandar suma 1d4 al daño de arma; reducir lo resta.',
      material: 'una pizca de polvo de hierro'
    },
    'alter-self': {
      desc: 'Cambiás tu cuerpo: adaptarte al agua (branquias y nado), cambiar tu apariencia, o desarrollar armas naturales mágicas de 1d6.'
    },
    'knock': {
      desc: 'Abrís una cerradura, traba o candado, o suspendés una Cerradura arcana por 10 minutos. Hace un ruido fuerte que se oye a 300 pies.'
    },
    'spiritual-weapon': {
      desc: 'Un arma espectral flotante ataca como acción adicional y hace 1d8 + tu modificador de fuerza.',
      higher: 'El daño aumenta 1d8 por cada dos niveles de espacio por encima de 2.'
    },
    'magic-weapon': {
      desc: 'Un arma no mágica se vuelve mágica con +1 al ataque y al daño.',
      higher: 'El bono sube a +2 con espacio de nivel 4 y a +3 con nivel 6 o más.'
    },
    'augury': {
      desc: 'Recibís un presagio sobre una acción que planeás hacer en los próximos 30 minutos: dicha, desgracia, ambas o nada.',
      material: 'palillos, huesos o fichas con marcas, por valor de 25 po'
    },
    'arcanists-magic-aura': {
      desc: 'Hacés que un objeto o criatura parezca tener (o no tener) un aura mágica distinta ante los conjuros de adivinación.',
      material: 'un pequeño cuadrado de seda'
    },
    'aid': {
      desc: 'Hasta tres criaturas ganan 5 PG máximos y actuales mientras dure el conjuro.',
      higher: 'Los PG aumentan 5 más por cada nivel de espacio por encima de 2.',
      material: 'una tira de tela blanca'
    },
    'magic-mouth': {
      desc: 'Un objeto repite un mensaje de hasta 25 palabras cuando se cumple la condición que definas.',
      material: 'panal y polvo de jade de 10 po, que se consumen'
    },
    'heat-metal': {
      desc: 'Un objeto de metal se pone al rojo: quien lo toque recibe 2d8 de fuego y puede tener que soltarlo. Repetís el daño como acción adicional.',
      higher: 'El daño aumenta 1d8 por cada nivel de espacio por encima de 2.',
      material: 'un trozo de hierro y una llama'
    },
    'calm-emotions': {
      desc: 'Las criaturas humanoides en un radio de 20 pies que fallen Carisma pierden el encantamiento o el miedo, o dejan de ser hostiles.'
    },
    'branding-smite': {
      desc: 'Tu próximo ataque con arma suma 2d6 radiante y el objetivo emite luz y no puede volverse invisible.',
      higher: 'El daño extra aumenta 1d6 por cada nivel de espacio por encima de 2.'
    },
    'blindness-deafness': {
      desc: 'Una criatura debe superar Constitución o queda cegada o ensordecida (a tu elección). Repite la salvación al final de cada turno.',
      higher: 'Afectás una criatura más por cada nivel de espacio por encima de 2.'
    },
    'arcane-lock': {
      desc: 'Cerrás mágicamente una puerta, ventana o cofre. Solo vos y quienes designes pueden abrirlo; la CD para forzarlo aumenta en 10.',
      material: 'polvo de oro de 25 po, que se consume'
    },
    'spike-growth': {
      desc: 'El suelo en 20 pies de radio se llena de espinas: terreno difícil y 2d4 perforante por cada 5 pies recorridos.',
      material: 'siete espinas afiladas'
    },
    'gentle-repose': {
      desc: 'Un cadáver queda protegido de la descomposición y no puede convertirse en muerto viviente durante 10 días.',
      material: 'sal y una moneda de cobre en cada ojo'
    },
    'blur': {
      desc: 'Tu cuerpo se vuelve borroso: quien te ataque tiene desventaja, salvo que no dependa de la vista.'
    },
    'detect-thoughts': {
      desc: 'Leés los pensamientos superficiales de una criatura a 30 pies, y podés intentar sondear más hondo (Sabiduría para resistir).',
      material: 'una pieza de cobre'
    },
    'enthrall': {
      desc: 'Tus palabras cautivan: quien falle Sabiduría tiene desventaja en Percepción para notar a otros mientras le hablás.'
    },
    'find-steed': {
      desc: 'Invocás un espíritu con forma de montura leal (caballo, poni, camello, alce o mastín) con el que te comunicás telepáticamente.'
    },
    'find-traps': {
      desc: 'Sentís la presencia de trampas a la vista dentro de 120 pies, aunque no su ubicación exacta.'
    },
    'flaming-sphere': {
      desc: 'Una esfera de fuego de 5 pies que podés mover como acción adicional. Quien termine su turno al lado debe superar Destreza o recibe 2d6 de fuego.',
      higher: 'El daño aumenta 1d6 por cada nivel de espacio por encima de 2.',
      material: 'sebo, azufre y polvo de hierro'
    },
    'flame-blade': {
      desc: 'Una hoja de fuego surge en tu mano. Con un ataque de conjuro cuerpo a cuerpo hace 3d6 de fuego y da luz.',
      higher: 'El daño aumenta 1d6 por cada dos niveles de espacio por encima de 2.',
      material: 'una hoja de zumaque'
    },
    'acid-arrow': {
      desc: 'Una flecha verdosa vuela hacia un objetivo. Si impacta hace 4d4 de ácido y 2d4 más al final de su próximo turno; si falla, hace la mitad del daño inicial.',
      higher: 'El daño inicial y el posterior aumentan 1d4 por cada nivel de espacio por encima de 2.',
      material: 'hoja de ruibarbo en polvo y el estómago de una víbora'
    },
    'mirror-image': {
      desc: 'Tres copias ilusorias te rodean. Cuando te atacan, podés desviar el golpe a una copia, que se desvanece si recibe un impacto.'
    },
    'hold-person': {
      desc: 'Un humanoide debe superar Sabiduría o queda paralizado. Repite la salvación al final de cada turno.',
      higher: 'Afectás un humanoide más por cada nivel de espacio por encima de 2.',
      material: 'un trozo de hierro recto'
    },
    'invisibility': {
      desc: 'Una criatura se vuelve invisible hasta que ataque o lance un conjuro.',
      higher: 'Afectás una criatura más por cada nivel de espacio por encima de 2.',
      material: 'una pestaña dentro de goma arábiga'
    },
    'levitate': {
      desc: 'Una criatura u objeto se eleva hasta 20 pies y flota. Una criatura que no quiera debe superar Constitución.',
      material: 'un lazo de cuero o un alambre de oro doblado'
    },
    'continual-flame': {
      desc: 'Una llama sin calor, como una antorcha, arde en un objeto para siempre. Se puede cubrir pero no apagar.',
      material: 'polvo de rubí de 50 po, que se consume'
    },
    'locate-animals-or-plants': {
      desc: 'Sabés la dirección y distancia del ejemplar más cercano del tipo de bestia o planta que nombres, a 5 millas.',
      material: 'pelo de un sabueso'
    },
    'locate-object': {
      desc: 'Sentís la dirección de un objeto que conozcas, a 1.000 pies. El plomo bloquea el conjuro.',
      material: 'una rama bifurcada'
    },
    'animal-messenger': {
      desc: 'Una bestia Diminuta lleva un mensaje de hasta 25 palabras a un lugar que describas, viajando hasta 50 millas por día.',
      higher: 'La duración aumenta 48 horas por cada nivel de espacio por encima de 2.',
      material: 'un poco de comida'
    },
    'darkness': {
      desc: 'Una oscuridad mágica de 15 pies de radio. Ni la visión en la oscuridad ni la luz no mágica la atraviesan.',
      material: 'pelo de murciélago y una gota de brea'
    },
    'pass-without-trace': {
      desc: 'Vos y los aliados a 30 pies tienen +10 a Sigilo y no dejan huellas.',
      material: 'cenizas de una hoja de muérdago quemada y una ramita de abeto'
    },
    'misty-step': {
      desc: 'Te teletransportás hasta 30 pies a un lugar que veas, envuelto en niebla plateada.'
    },
    'barkskin': {
      desc: 'La piel de una criatura se vuelve dura como la corteza: su CA no puede ser menor que 16.',
      material: 'un puñado de corteza de roble'
    },
    'prayer-of-healing': {
      desc: 'Hasta seis criaturas recuperan 2d8 + tu modificador de lanzamiento. Tarda 10 minutos.',
      higher: 'La curación aumenta 1d8 por cada nivel de espacio por encima de 2.'
    },
    'enhance-ability': {
      desc: 'Una criatura recibe una bendición: ventaja en pruebas de una característica, con un efecto extra (PG temporales, carga doble, sin daño por caída, etc.).',
      higher: 'Afectás una criatura más por cada nivel de espacio por encima de 2.',
      material: 'pelo o pluma de una bestia'
    },
    'protection-from-poison': {
      desc: 'Neutralizás un veneno en una criatura; durante 1 hora tiene ventaja contra veneno y resistencia a su daño.'
    },
    'gust-of-wind': {
      desc: 'Una línea de viento de 60 pies; quien falle Fuerza es empujado 15 pies. También dispersa gases y apaga llamas.',
      material: 'una semilla de legumbre'
    },
    'scorching-ray': {
      desc: 'Lanzás tres rayos de fuego, cada uno con su propio ataque de conjuro a distancia, que hacen 2d6 de fuego.',
      higher: 'Creás un rayo más por cada nivel de espacio por encima de 2.'
    },
    'ray-of-enfeeblement': {
      desc: 'Un rayo negro: si impacta, el objetivo hace la mitad de daño con armas de Fuerza. Repite Constitución al final de cada turno.'
    },
    'moonbeam': {
      desc: 'Un cilindro de luz plateada de 5 pies de radio. Quien entre o empiece su turno ahí debe superar Constitución o recibe 2d10 radiante. Podés moverlo.',
      higher: 'El daño aumenta 1d10 por cada nivel de espacio por encima de 2.',
      material: 'semillas de enredadera lunar y un trozo de feldespato'
    },
    'lesser-restoration': {
      desc: 'Terminás una enfermedad o una condición: cegado, ensordecido, paralizado o envenenado.'
    },
    'shatter': {
      desc: 'Un estruendo en una esfera de 10 pies: quien falle Constitución recibe 3d8 de trueno (mitad si la supera).',
      higher: 'El daño aumenta 1d8 por cada nivel de espacio por encima de 2.',
      material: 'un fragmento de mica'
    },
    'silence': {
      desc: 'Una esfera de 20 pies sin sonido: nadie puede lanzar conjuros con componente verbal ni recibir daño de trueno dentro.'
    },
    'suggestion': {
      desc: 'Sugerís un curso de acción razonable a una criatura, que debe superar Sabiduría o seguirlo.',
      material: 'lengua de serpiente y un poco de miel'
    },
    'web': {
      desc: 'Telarañas en un cubo de 20 pies: terreno difícil y quien falle Destreza queda apresado. Son inflamables.',
      material: 'un poco de tela de araña'
    },
    'spider-climb': {
      desc: 'Una criatura puede trepar por paredes y techos con las manos libres, con velocidad de trepar igual a su velocidad.',
      material: 'una gota de betún y una araña'
    },
    'rope-trick': {
      desc: 'Una cuerda se eleva hasta un espacio extradimensional invisible donde caben ocho criaturas.',
      material: 'polvo de maíz y un lazo de pergamino'
    },
    'see-invisibility': {
      desc: 'Ves criaturas y objetos invisibles y hacia el Plano Etéreo.',
      material: 'talco y polvo de plata'
    },
    'warding-bond': {
      desc: 'Una criatura gana +1 a la CA y a las salvaciones y resistencia a todo daño; vos recibís el mismo daño que ella.',
      material: 'dos anillos de platino de 50 po'
    },
    'darkvision': {
      desc: 'Una criatura gana visión en la oscuridad a 60 pies.',
      material: 'una pizca de zanahoria seca o un ágata'
    },
    'zone-of-truth': {
      desc: 'Quien falle Carisma dentro de 15 pies no puede mentir deliberadamente.'
    },

    // ─────────────── Nivel 3 ───────────────
    'haste': {
      desc: 'Una criatura duplica su velocidad, gana +2 a la CA, ventaja en Destreza y una acción extra limitada. Al terminar queda aletargada un turno.',
      material: 'una viruta de raíz de regaliz'
    },
    'animate-dead': {
      desc: 'Convertís un cadáver o un montón de huesos en un zombi o esqueleto bajo tu control durante 24 horas.',
      higher: 'Animás o reafirmás el control de dos criaturas más por cada nivel de espacio por encima de 3.',
      material: 'una gota de sangre, un trozo de carne y una pizca de polvo de hueso'
    },
    'fireball': {
      desc: 'Una explosión de fuego en una esfera de 20 pies de radio: 8d6 de fuego (Destreza mitad). Enciende objetos inflamables.',
      higher: 'El daño aumenta 1d6 por cada nivel de espacio por encima de 3.',
      material: 'una bolita de guano de murciélago y azufre'
    },
    'water-walk': {
      desc: 'Hasta diez criaturas pueden caminar sobre agua, ácido, lodo o lava como si fuera tierra firme.',
      material: 'un trozo de corcho'
    },
    'magic-circle': {
      desc: 'Un cilindro que impide a un tipo de criatura (celestial, elemental, feérico, infernal o muerto viviente) entrar o salir, o afectar a quien está dentro.',
      higher: 'La duración aumenta 1 hora por cada nivel de espacio por encima de 3.',
      material: 'agua bendita o polvo de plata y hierro de 100 po, que se consumen'
    },
    'clairvoyance': {
      desc: 'Creás un sensor invisible en un lugar conocido a 1 milla, por el que podés ver u oír.',
      material: 'un foco de 100 po: un cuerno enjoyado o un ojo de vidrio'
    },
    'conjure-animals': {
      desc: 'Invocás espíritus feéricos con forma de bestias (por ejemplo, una de VD 2 u ocho de VD 1/4) que te obedecen.',
      higher: 'Con espacios más altos invocás más criaturas.'
    },
    'counterspell': {
      desc: 'Interrumpís un conjuro mientras se lanza. Si es de nivel 3 o menos falla; si es mayor, hacés una prueba de característica.',
      higher: 'Con espacios más altos anulás automáticamente conjuros de ese nivel o menor.'
    },
    'phantom-steed': {
      desc: 'Aparece un caballo casi real que corre a 100 pies por turno.'
    },
    'create-food-and-water': {
      desc: 'Creás comida y agua para alimentar a quince humanoides o cinco monturas por 24 horas.'
    },
    'plant-growth': {
      desc: 'Las plantas en 100 pies se enmarañan (moverse cuesta cuatro veces más), o en 8 horas enriquecés la tierra para el año.'
    },
    'dispel-magic': {
      desc: 'Terminás los conjuros de nivel 3 o menos sobre una criatura, objeto o efecto. Para los mayores hacés una prueba de característica.',
      higher: 'Con espacios más altos terminás automáticamente conjuros de ese nivel o menor.'
    },
    'tongues': {
      desc: 'Una criatura entiende cualquier idioma hablado y todos la entienden a ella.',
      material: 'un zigurat de arcilla'
    },
    'spirit-guardians': {
      desc: 'Espíritus te rodean en 15 pies: el área es terreno difícil para tus enemigos y quien falle Sabiduría recibe 3d8 radiante o necrótico.',
      higher: 'El daño aumenta 1d8 por cada nivel de espacio por encima de 3.',
      material: 'un símbolo sagrado'
    },
    'beacon-of-hope': {
      desc: 'Las criaturas que elijas tienen ventaja en salvaciones de Sabiduría y contra muerte, y recuperan el máximo posible al curarse.'
    },
    'gaseous-form': {
      desc: 'Una criatura voluntaria se vuelve niebla: vuela a 10 pies, tiene resistencia al daño no mágico y pasa por rendijas.',
      material: 'gasa y una voluta de humo'
    },
    'meld-into-stone': {
      desc: 'Entrás en un bloque de piedra lo bastante grande y quedás oculto dentro durante 8 horas.'
    },
    'glyph-of-warding': {
      desc: 'Inscribís un glifo que se activa con la condición que fijes: explota (5d8 del tipo que elijas) o lanza un conjuro guardado.',
      higher: 'El daño o el conjuro guardado mejoran con espacios más altos.',
      material: 'incienso y polvo de diamante de 200 po, que se consumen'
    },
    'speak-with-plants': {
      desc: 'Las plantas cercanas te entienden, te cuentan lo que vieron y pueden abrirte paso.'
    },
    'speak-with-dead': {
      desc: 'Un cadáver responde hasta cinco preguntas con lo que sabía en vida.',
      material: 'incienso encendido'
    },
    'major-image': {
      desc: 'Una ilusión de hasta un cubo de 20 pies con sonido, olor y temperatura.',
      higher: 'Con espacio de nivel 6 o más dura hasta que se disipa, sin concentración.',
      material: 'un poco de vellón'
    },
    'bestow-curse': {
      desc: 'Una criatura que toques debe superar Sabiduría o sufre una maldición a tu elección: desventaja con una característica, perder turnos, 1d8 necrótico extra de tus ataques, etc.',
      higher: 'Con espacios más altos la duración aumenta y deja de requerir concentración.'
    },
    'nondetection': {
      desc: 'Una criatura u objeto no puede ser localizado ni percibido por la magia de adivinación.',
      material: 'polvo de diamante de 25 po, que se consume'
    },
    'blink': {
      desc: 'Al final de cada turno tirás 1d20: con 11 o más pasás al Plano Etéreo hasta tu próximo turno.'
    },
    'remove-curse': {
      desc: 'Terminás todas las maldiciones sobre una criatura u objeto. Un objeto maldito deja de atar a su portador.'
    },
    'call-lightning': {
      desc: 'Una nube de tormenta sobre vos: cada turno podés hacer caer un rayo de 3d10 relámpago en un radio de 5 pies (Destreza mitad).',
      higher: 'El daño aumenta 1d10 por cada nivel de espacio por encima de 3.'
    },
    'daylight': {
      desc: 'Una esfera de 60 pies de luz brillante que disipa la oscuridad mágica de nivel 3 o menor.'
    },
    'fear': {
      desc: 'Un cono de 30 pies: quien falle Sabiduría suelta lo que tenga en las manos, queda asustado y huye de vos.',
      material: 'una pluma blanca o el corazón de una gallina'
    },
    'wind-wall': {
      desc: 'Un muro de viento de 50 pies que hace 3d8 contundente al aparecer (Fuerza mitad) y desvía flechas, gases y criaturas pequeñas que vuelan.',
      material: 'un abanico pequeño y una pluma exótica'
    },
    'stinking-cloud': {
      desc: 'Una nube de gas de 20 pies: quien falle Constitución pierde su acción del turno, tosiendo.',
      material: 'un huevo podrido o hojas de col de mofeta'
    },
    'mass-healing-word': {
      desc: 'Hasta seis criaturas que veas recuperan 1d4 + tu modificador de lanzamiento.',
      higher: 'La curación aumenta 1d4 por cada nivel de espacio por encima de 3.'
    },
    'hypnotic-pattern': {
      desc: 'Un patrón de colores en un cubo de 30 pies: quien falle Sabiduría queda hechizado e incapacitado.',
      material: 'una varilla de incienso o un frasco de cristal con material fosforescente'
    },
    'tiny-hut': {
      desc: 'Una cúpula de fuerza de 10 pies te protege a vos y a tus aliados durante 8 horas; no deja pasar nada de afuera.',
      material: 'una cuenta de cristal'
    },
    'protection-from-energy': {
      desc: 'Una criatura gana resistencia a ácido, frío, fuego, relámpago o trueno.'
    },
    'slow': {
      desc: 'Hasta seis criaturas que fallen Sabiduría pierden velocidad, reacciones, CA y salvaciones de Destreza, y apenas pueden actuar.',
      material: 'una gota de melaza'
    },
    'sending': {
      desc: 'Enviás un mensaje de hasta 25 palabras a una criatura que conozcas, en cualquier lugar; puede responder.',
      material: 'un hilo corto de cobre'
    },
    'lightning-bolt': {
      desc: 'Un rayo en línea de 100 pies: 8d6 de relámpago (Destreza mitad).',
      higher: 'El daño aumenta 1d6 por cada nivel de espacio por encima de 3.',
      material: 'un poco de pelaje y una vara de ámbar, cristal o vidrio'
    },
    'water-breathing': {
      desc: 'Hasta diez criaturas pueden respirar bajo el agua durante 24 horas.',
      material: 'un junco o una paja'
    },
    'revivify': {
      desc: 'Devolvés la vida con 1 PG a una criatura que murió hace menos de un minuto.',
      material: 'diamantes de 300 po, que se consumen'
    },
    'vampiric-touch': {
      desc: 'Tu toque hace 3d6 necrótico y recuperás la mitad como PG. Podés repetirlo cada turno.',
      higher: 'El daño aumenta 1d6 por cada nivel de espacio por encima de 3.'
    },
    'sleet-storm': {
      desc: 'Aguanieve en un cilindro de 40 pies: terreno difícil y oscurecido, y quien falle Destreza cae al suelo.',
      material: 'polvo y unas gotas de agua'
    },
    'fly': {
      desc: 'Una criatura gana velocidad de vuelo de 60 pies.',
      higher: 'Afectás una criatura más por cada nivel de espacio por encima de 3.',
      material: 'una pluma de ala'
    },

    // ─────────────── Nivel 4 ───────────────
    'divination': {
      desc: 'Hacés una pregunta a tu dios sobre algo que pasará en los próximos 7 días y recibís una respuesta veraz, a veces críptica.',
      material: 'incienso y una ofrenda de 25 po, que se consumen'
    },
    'phantasmal-killer': {
      desc: 'Una criatura que falle Sabiduría ve a su peor miedo: queda asustada y recibe 4d10 psíquico cada turno que falle.',
      higher: 'El daño aumenta 1d10 por cada nivel de espacio por encima de 4.'
    },
    'secret-chest': {
      desc: 'Escondés un cofre en el Plano Etéreo y lo traés con la réplica en miniatura cuando quieras.',
      material: 'un cofre de 5.000 po y su réplica de 50 po'
    },
    'compulsion': {
      desc: 'Las criaturas que fallen Sabiduría deben moverse en la dirección que indiques cada turno.'
    },
    'confusion': {
      desc: 'En una esfera de 10 pies, quien falle Sabiduría actúa al azar cada turno: se queda quieto, se mueve sin rumbo o ataca a quien tenga cerca.',
      higher: 'El radio aumenta 5 pies por cada nivel de espacio por encima de 4.',
      material: 'tres cáscaras de nuez'
    },
    'conjure-minor-elementals': {
      desc: 'Invocás elementales que te obedecen (por ejemplo, uno de VD 2 u ocho de VD 1/4).',
      higher: 'Con espacios más altos invocás más criaturas.'
    },
    'conjure-woodland-beings': {
      desc: 'Invocás criaturas feéricas que te obedecen (por ejemplo, una de VD 2 u ocho de VD 1/4).',
      higher: 'Con espacios más altos invocás más criaturas.',
      material: 'una baya de acebo por criatura'
    },
    'control-water': {
      desc: 'Controlás el agua en un cubo de 100 pies: inundar, abrir un paso, desviar una corriente o crear un remolino.',
      material: 'una gota de agua y una pizca de polvo'
    },
    'death-ward': {
      desc: 'La primera vez que la criatura caería a 0 PG queda en 1 PG, y se anulan efectos de muerte instantánea.'
    },
    'banishment': {
      desc: 'Una criatura que falle Carisma es enviada a un semiplano inofensivo. Si es de otro plano y el conjuro dura entero, no vuelve.',
      higher: 'Afectás una criatura más por cada nivel de espacio por encima de 4.',
      material: 'un objeto que desagrade al objetivo'
    },
    'dominate-beast': {
      desc: 'Una bestia que falle Sabiduría queda hechizada y te obedece; repite la salvación si recibe daño.',
      higher: 'La duración aumenta con espacios de nivel 5 o más.'
    },
    'fire-shield': {
      desc: 'Llamas te rodean y te dan resistencia a frío o fuego. Quien te golpee cuerpo a cuerpo recibe 2d8 de fuego o frío.',
      material: 'fósforo o una luciérnaga'
    },
    'resilient-sphere': {
      desc: 'Una esfera de fuerza encierra a una criatura (Destreza para evitarlo). Nada entra ni sale.',
      material: 'un trozo de cristal semiesférico y otro de goma arábiga'
    },
    'fabricate': {
      desc: 'Transformás materias primas en productos terminados del mismo material: un puente de madera, una cuerda, ropa.'
    },
    'guardian-of-faith': {
      desc: 'Un guardián espectral vigila un lugar: quien se acerque a 10 pies debe superar Destreza o recibe 20 radiante. Desaparece tras hacer 60.'
    },
    'giant-insect': {
      desc: 'Transformás hasta diez ciempiés, tres arañas, cinco avispas o un escorpión en versiones gigantes que te obedecen.'
    },
    'greater-invisibility': {
      desc: 'Una criatura se vuelve invisible y sigue siéndolo aunque ataque o lance conjuros.'
    },
    'freedom-of-movement': {
      desc: 'Una criatura ignora el terreno difícil y la magia no puede paralizarla ni frenarla; puede liberarse de ataduras fácilmente.',
      material: 'una correa de cuero'
    },
    'locate-creature': {
      desc: 'Sentís la dirección de una criatura conocida o de un tipo que nombres, a 1.000 pies.',
      material: 'pelo de un sabueso'
    },
    'blight': {
      desc: 'Drenás la vida de una criatura: 8d8 necrótico (Constitución mitad). Las plantas lo sufren con desventaja.',
      higher: 'El daño aumenta 1d8 por cada nivel de espacio por encima de 4.'
    },
    'stone-shape': {
      desc: 'Le das la forma que quieras a un trozo de piedra de hasta 5 pies cúbicos: armas, puertas, pasajes.',
      material: 'arcilla blanda'
    },
    'wall-of-fire': {
      desc: 'Un muro de fuego de hasta 60 pies: 5d8 de fuego al aparecer (Destreza mitad) y a quien termine su turno cerca o lo atraviese.',
      higher: 'El daño aumenta 1d8 por cada nivel de espacio por encima de 4.',
      material: 'un trozo de fósforo'
    },
    'arcane-eye': {
      desc: 'Un ojo mágico invisible que flota, ve en la oscuridad y se mueve 30 pies por turno mientras te transmite lo que ve.',
      material: 'pelo de murciélago'
    },
    'stoneskin': {
      desc: 'Una criatura gana resistencia al daño contundente, cortante y perforante no mágico.',
      material: 'polvo de diamante de 100 po, que se consume'
    },
    'polymorph': {
      desc: 'Transformás a una criatura (Sabiduría para evitarlo) en una bestia de VD igual o menor a su nivel. Vuelve a su forma al caer a 0 PG.',
      material: 'un capullo de oruga'
    },
    'dimension-door': {
      desc: 'Te teletransportás hasta 500 pies, y podés llevar a una criatura voluntaria a tu lado.'
    },
    'faithful-hound': {
      desc: 'Un perro guardián invisible vigila un área, ladra ante intrusos y muerde (4d8 perforante) a los hostiles.',
      material: 'un silbato de plata, un hueso y un hilo'
    },
    'private-sanctum': {
      desc: 'Protegés un área de hasta 100 pies: bloqueás la teletransportación, la adivinación, el sonido o la vista desde afuera.',
      higher: 'Podés cubrir un área mayor por cada nivel de espacio por encima de 4.',
      material: 'una lámina de plomo, vidrio opaco y algodón'
    },
    'black-tentacles': {
      desc: 'Tentáculos en un cuadrado de 20 pies: terreno difícil, y quien falle Destreza recibe 3d6 contundente y queda apresado.',
      material: 'un trozo de tentáculo de pulpo o calamar'
    },
    'hallucinatory-terrain': {
      desc: 'Hacés que un terreno natural de 150 pies parezca otro (un campo como un pantano, un camino como un barranco).',
      material: 'una piedra, una rama y un brote de planta'
    },
    'ice-storm': {
      desc: 'Granizo en un cilindro de 20 pies: 2d8 contundente y 4d6 frío (Destreza mitad). El área queda como terreno difícil.',
      higher: 'El daño contundente aumenta 1d8 por cada nivel de espacio por encima de 4.',
      material: 'una pizca de polvo y unas gotas de agua'
    },

    // ─────────────── Nivel 5 ───────────────
    'raise-dead': {
      desc: 'Devolvés la vida a una criatura que murió hace menos de 10 días, con 1 PG y penalizadores que se van con los descansos.',
      material: 'un diamante de 500 po, que se consume'
    },
    'animate-objects': {
      desc: 'Hasta diez objetos no sujetos cobran vida y atacan según tus órdenes; su tamaño define su fuerza.',
      higher: 'Animás dos objetos más por cada nivel de espacio por encima de 5.'
    },
    'seeming': {
      desc: 'Cambiás el aspecto de las criaturas que elijas a 30 pies, incluida su ropa.'
    },
    'planar-binding': {
      desc: 'Atás a un celestial, elemental, feérico o infernal a tu servicio durante 24 horas si falla Carisma.',
      higher: 'La duración aumenta con espacios más altos.',
      material: 'una joya de 1.000 po, que se consume'
    },
    'teleportation-circle': {
      desc: 'Abrís un portal hacia un círculo de teletransportación permanente cuyo sello conozcas.',
      material: 'tizas y tintas con gemas de 50 po, que se consumen'
    },
    'commune': {
      desc: 'Contactás a tu deidad y le hacés hasta tres preguntas de sí o no.',
      material: 'incienso y un vial de agua bendita'
    },
    'commune-with-nature': {
      desc: 'Conocés el terreno, las aguas, las plantas, los animales y las criaturas en 3 millas a tu alrededor.'
    },
    'conjure-elemental': {
      desc: 'Invocás un elemental de VD 5 o menos que te obedece mientras mantengas la concentración.',
      higher: 'El VD aumenta 1 por cada nivel de espacio por encima de 5.',
      material: 'incienso, arcilla, azufre o agua según el elemento'
    },
    'cone-of-cold': {
      desc: 'Un cono de aire helado de 60 pies: 8d8 de frío (Constitución mitad). Quien muere queda congelado.',
      higher: 'El daño aumenta 1d8 por cada nivel de espacio por encima de 5.',
      material: 'un pequeño cono de cristal o vidrio'
    },
    'legend-lore': {
      desc: 'Conocés las leyendas sobre una persona, lugar u objeto importante.',
      material: 'incienso de 250 po y cuatro tiras de marfil de 50 po'
    },
    'contact-other-plane': {
      desc: 'Hacés cinco preguntas a una entidad de otro plano. Si fallás Inteligencia recibís 6d6 psíquico y quedás aturdido.'
    },
    'contagion': {
      desc: 'Tu toque transmite una enfermedad mágica que, tras tres salvaciones fallidas, aflige al objetivo durante 7 días.'
    },
    'creation': {
      desc: 'Creás un objeto de materia vegetal o mineral de hasta un cubo de 5 pies. Su duración depende del material.',
      higher: 'El cubo crece 5 pies por cada nivel de espacio por encima de 5.',
      material: 'un trocito del material a crear'
    },
    'mass-cure-wounds': {
      desc: 'Hasta seis criaturas en una esfera de 30 pies recuperan 3d8 + tu modificador de lanzamiento.',
      higher: 'La curación aumenta 1d8 por cada nivel de espacio por encima de 5.'
    },
    'flame-strike': {
      desc: 'Una columna de fuego divino de 10 pies: 4d6 de fuego y 4d6 radiante (Destreza mitad).',
      higher: 'El daño de fuego o radiante aumenta 1d6 por cada nivel de espacio por encima de 5.',
      material: 'una pizca de azufre'
    },
    'awaken': {
      desc: 'Una bestia o planta gana Inteligencia 10, habla un idioma y queda hechizada por vos 30 días.',
      material: 'un ágata de 1.000 po, que se consume'
    },
    'dispel-evil-and-good': {
      desc: 'Te protege de celestiales, elementales, feéricos, infernales y muertos vivientes, y podés expulsarlos o romper sus hechizos.',
      material: 'agua bendita o polvo de plata y hierro'
    },
    'dominate-person': {
      desc: 'Un humanoide que falle Sabiduría queda hechizado y te obedece; repite la salvación si recibe daño.',
      higher: 'La duración aumenta con espacios de nivel 6 o más.'
    },
    'mislead': {
      desc: 'Te volvés invisible y aparece un doble ilusorio tuyo que podés controlar y a través del cual ves y oís.'
    },
    'antilife-shell': {
      desc: 'Una barrera de 10 pies a tu alrededor que ninguna criatura viva (salvo muertos vivientes y constructos) puede atravesar.'
    },
    'scrying': {
      desc: 'Ves y oís a una criatura en cualquier lugar del mismo plano, si falla Sabiduría.',
      material: 'un foco de 1.000 po: una bola de cristal, un espejo de plata o una pila de agua bendita'
    },
    'geas': {
      desc: 'Una criatura que falle Sabiduría debe cumplir una orden tuya o recibe 5d10 psíquico cada día que la desobedezca.',
      higher: 'Con espacios de nivel 7 o más la duración se extiende mucho.'
    },
    'hold-monster': {
      desc: 'Una criatura que falle Sabiduría queda paralizada; repite la salvación al final de cada turno.',
      higher: 'Afectás una criatura más por cada nivel de espacio por encima de 5.',
      material: 'un trozo de hierro recto'
    },
    'arcane-hand': {
      desc: 'Una mano de fuerza Grande golpea (4d8 de fuerza), empuja, apresa o te cubre según lo que ordenes.',
      higher: 'El daño aumenta con espacios más altos.',
      material: 'una cáscara de huevo y un guante de piel de serpiente'
    },
    'modify-memory': {
      desc: 'Una criatura que falle Sabiduría queda hechizada y podés cambiar recuerdos de las últimas 24 horas.',
      higher: 'Con espacios más altos podés alterar recuerdos más antiguos.'
    },
    'wall-of-force': {
      desc: 'Un muro invisible e indestructible de fuerza que nada atraviesa físicamente.',
      material: 'una pizca de polvo de gema transparente'
    },
    'wall-of-stone': {
      desc: 'Un muro de piedra sólida de hasta diez paneles de 10 pies; tras 10 minutos de concentración queda permanente.',
      material: 'un pequeño bloque de granito'
    },
    'cloudkill': {
      desc: 'Una niebla venenosa de 20 pies que avanza: 5d8 de veneno (Constitución mitad) a quien entre o empiece su turno dentro.',
      higher: 'El daño aumenta 1d8 por cada nivel de espacio por encima de 5.'
    },
    'passwall': {
      desc: 'Abrís un pasaje de hasta 20 pies de profundidad en una pared de madera, yeso o piedra.',
      material: 'una pizca de semillas de sésamo'
    },
    'tree-stride': {
      desc: 'Entrás en un árbol y salís de otro de la misma especie a 500 pies.'
    },
    'insect-plague': {
      desc: 'Una nube de langostas de 20 pies: 4d10 perforante (Constitución mitad) y terreno difícil.',
      higher: 'El daño aumenta 1d10 por cada nivel de espacio por encima de 5.',
      material: 'algunos granos de azúcar y migas de pan'
    },
    'reincarnate': {
      desc: 'Devolvés la vida a un humanoide muerto hace menos de 10 días en un cuerpo nuevo de raza al azar.',
      material: 'aceites y ungüentos raros de 1.000 po, que se consumen'
    },
    'greater-restoration': {
      desc: 'Terminás un efecto que reduzca características o PG máximos, un nivel de agotamiento, un hechizo, una petrificación o una maldición.',
      material: 'polvo de diamante de 100 po, que se consume'
    },
    'hallow': {
      desc: 'Consagrás un área de hasta 60 pies: los seres de otros planos no pueden entrar y podés sumar un efecto (valor, oscuridad, silencio…).',
      material: 'hierbas, aceites e incienso de 1.000 po, que se consumen'
    },
    'dream': {
      desc: 'Entrás en los sueños de una criatura para hablarle, o le das pesadillas que le hacen 3d6 psíquico y le impiden descansar.',
      material: 'arena, tinta y una pluma de ave arrancada'
    },
    'telekinesis': {
      desc: 'Movés criaturas u objetos de hasta 500 kilos con la mente.'
    },
    'telepathic-bond': {
      desc: 'Hasta ocho criaturas quedan conectadas y pueden comunicarse telepáticamente durante 1 hora.',
      material: 'cáscaras de huevo de dos animales distintos'
    },

    // ─────────────── Nivel 6 ───────────────
    'planar-ally': {
      desc: 'Pedís ayuda a tu deidad, que envía un celestial, elemental o infernal que puede pedir pago por sus servicios.'
    },
    'blade-barrier': {
      desc: 'Un muro de cuchillas giratorias: 6d10 cortante (Destreza mitad) a quien lo atraviese o empiece ahí, y da tres cuartos de cobertura.'
    },
    'chain-lightning': {
      desc: 'Un rayo golpea a un objetivo y salta a otros tres: 10d8 de relámpago a cada uno (Destreza mitad).',
      higher: 'El rayo salta a un objetivo más por cada nivel de espacio por encima de 6.',
      material: 'pelaje, ámbar o vidrio y tres alfileres de plata'
    },
    'wind-walk': {
      desc: 'Vos y hasta diez criaturas se vuelven nubes que vuelan a 300 pies por turno.',
      material: 'fuego y agua bendita'
    },
    'circle-of-death': {
      desc: 'Una esfera de energía negativa de 60 pies: 8d6 necrótico (Constitución mitad).',
      higher: 'El daño aumenta 2d6 por cada nivel de espacio por encima de 6.',
      material: 'polvo de perla negra de 500 po'
    },
    'conjure-fey': {
      desc: 'Invocás un feérico o bestia de VD 6 o menos que te obedece mientras mantengas la concentración.',
      higher: 'El VD aumenta 1 por cada nivel de espacio por encima de 6.'
    },
    'contingency': {
      desc: 'Guardás un conjuro de nivel 5 o menos que se lanza solo cuando se cumple una condición que definas.',
      material: 'una estatuilla tuya de marfil de 1.500 po'
    },
    'instant-summons': {
      desc: 'Marcás un objeto con una gema: al romperla, el objeto aparece en tu mano.',
      material: 'un zafiro de 1.000 po'
    },
    'create-undead': {
      desc: 'De noche, convertís hasta tres cadáveres en gules bajo tu control.',
      higher: 'Con espacios más altos creás más o más poderosos (necrófagos, tumularios, momias).',
      material: 'una vasija de barro con tierra de tumba y ónices de 150 po'
    },
    'heal': {
      desc: 'Una criatura recupera 70 PG y se curan la ceguera, la sordera y las enfermedades.',
      higher: 'La curación aumenta 10 por cada nivel de espacio por encima de 6.'
    },
    'irresistible-dance': {
      desc: 'Una criatura empieza a bailar sin control: desventaja en ataques y Destreza, y quien la ataque tiene ventaja.'
    },
    'harm': {
      desc: 'Una enfermedad virulenta: 14d6 necrótico (Constitución mitad) y reduce sus PG máximos.'
    },
    'flesh-to-stone': {
      desc: 'Una criatura queda apresada y, tras tres salvaciones de Constitución fallidas, petrificada.',
      material: 'cal, agua y tierra'
    },
    'disintegrate': {
      desc: 'Un rayo verde: 10d6 + 40 de fuerza (Destreza para evitarlo). Si cae a 0 PG, el objetivo queda reducido a polvo.',
      higher: 'El daño aumenta 3d6 por cada nivel de espacio por encima de 6.',
      material: 'un imán y polvo'
    },
    'find-the-path': {
      desc: 'Conocés el camino más corto y directo hacia un lugar fijo que conozcas en el mismo plano.',
      material: 'instrumentos de adivinación de 100 po'
    },
    'freezing-sphere': {
      desc: 'Un globo de frío que explota en 60 pies: 10d6 de frío (Constitución mitad) y congela el agua.',
      higher: 'El daño aumenta 1d6 por cada nivel de espacio por encima de 6.',
      material: 'una pequeña esfera de cristal'
    },
    'heroes-feast': {
      desc: 'Un banquete para doce criaturas: curan enfermedades, ganan inmunidad al veneno y al miedo y 2d10 PG máximos por 24 horas.',
      material: 'un cuenco enjoyado de 1.000 po, que se consume'
    },
    'globe-of-invulnerability': {
      desc: 'Una barrera de 10 pies que bloquea los conjuros de nivel 5 o menos lanzados desde afuera.',
      higher: 'Bloquea un nivel más de conjuro por cada nivel de espacio por encima de 6.',
      material: 'una cuenta de vidrio o cristal'
    },
    'guards-and-wards': {
      desc: 'Protegés un edificio con niebla, telarañas, puertas ilusorias y otros efectos que confunden a los intrusos.',
      material: 'incienso, azufre, aceite y una varita de plata de 10 po'
    },
    'programmed-illusion': {
      desc: 'Una ilusión de hasta 30 pies que se activa ante una condición y sigue un guion.',
      material: 'vellón y polvo de jade de 25 po'
    },
    'eyebite': {
      desc: 'Cada turno, una criatura que mires debe superar Sabiduría o se duerme, entra en pánico o enferma.'
    },
    'move-earth': {
      desc: 'Remodelás la tierra en un área de 40 pies: cavar, levantar o aplanar el terreno.',
      material: 'una pala de hierro y un saquito de tierra'
    },
    'wall-of-thorns': {
      desc: 'Un muro de espinas: 7d8 perforante al aparecer (Destreza mitad) y daño cortante a quien lo atraviese.',
      higher: 'El daño aumenta 1d8 por cada nivel de espacio por encima de 6.',
      material: 'un puñado de espinas'
    },
    'wall-of-ice': {
      desc: 'Un muro de hielo: 10d6 de frío al aparecer (Destreza mitad) y deja aire helado donde se rompe.',
      higher: 'El daño aumenta 2d6 por cada nivel de espacio por encima de 6.',
      material: 'un trozo de cuarzo'
    },
    'word-of-recall': {
      desc: 'Vos y hasta cinco criaturas se teletransportan a un santuario que hayas designado.'
    },
    'forbiddance': {
      desc: 'Protegés un área contra la teletransportación y los viajes planares; los tipos de criatura que elijas reciben 5d10 al entrar.',
      material: 'agua bendita, incienso y polvo de rubí de 1.000 po'
    },
    'sunbeam': {
      desc: 'Un rayo de luz en línea de 60 pies: 6d8 radiante (Constitución mitad) y ceguera. Podés repetirlo cada turno.',
      material: 'una lupa'
    },
    'magic-jar': {
      desc: 'Tu alma pasa a un recipiente y desde ahí podés poseer el cuerpo de otra criatura.',
      material: 'una gema o relicario de 500 po'
    },
    'mass-suggestion': {
      desc: 'Hasta doce criaturas que fallen Sabiduría siguen una sugerencia tuya durante 24 horas.',
      higher: 'Con espacios más altos la duración aumenta.',
      material: 'lengua de serpiente y un poco de miel'
    },
    'transport-via-plants': {
      desc: 'Un portal une una planta grande cerca tuyo con otra que conozcas en el mismo plano.'
    },
    'true-seeing': {
      desc: 'Una criatura ve las cosas como son: oscuridad, invisibilidad, ilusiones, cambiaformas y el Plano Etéreo, a 120 pies.',
      material: 'un ungüento de 25 po, que se consume'
    },

    // ─────────────── Nivel 7 ───────────────
    'delayed-blast-fireball': {
      desc: 'Una perla de fuego que explota cuando termina el conjuro: 12d6 de fuego más 1d6 por cada turno que esperaste (Destreza mitad).',
      higher: 'El daño base aumenta 1d6 por cada nivel de espacio por encima de 7.',
      material: 'una bolita de guano y azufre'
    },
    'conjure-celestial': {
      desc: 'Invocás un celestial de VD 4 o menos que te obedece mientras mantengas la concentración.',
      higher: 'Con espacio de nivel 9 el VD sube a 5.'
    },
    'finger-of-death': {
      desc: 'Energía negativa: 7d8 + 30 necrótico (Constitución mitad). Un humanoide que muera se alza como zombi bajo tu control.'
    },
    'plane-shift': {
      desc: 'Vos y hasta ocho criaturas viajan a otro plano, o mandás a una criatura que falle Carisma.',
      material: 'una vara de metal de 250 po sintonizada con el plano'
    },
    'arcane-sword': {
      desc: 'Una espada de fuerza flotante ataca como acción adicional y hace 3d10 de fuerza.',
      material: 'una espada de platino de 250 po'
    },
    'mirage-arcane': {
      desc: 'Hacés que un terreno de 1 milla se vea, se oiga y se sienta como otro, durante 10 días.'
    },
    'etherealness': {
      desc: 'Entrás al Plano Etéreo y te movés por él, invisible para el plano material.',
      higher: 'Llevás tres criaturas más por cada nivel de espacio por encima de 7.'
    },
    'reverse-gravity': {
      desc: 'En un cilindro de 50 pies la gravedad se invierte y todo cae hacia arriba.',
      material: 'un imán y limaduras de hierro'
    },
    'forcecage': {
      desc: 'Una prisión invisible de fuerza encierra un área; para salir con magia hay que superar Carisma.',
      material: 'polvo de rubí de 1.500 po, que se consume'
    },
    'magnificent-mansion': {
      desc: 'Una morada extradimensional con sirvientes y un banquete para cien personas durante 24 horas.',
      material: 'un portal en miniatura, madera pulida y una cucharita de plata de 15 po'
    },
    'divine-word': {
      desc: 'Una palabra de poder ensordece, ciega, aturde o mata a las criaturas según sus PG, y expulsa a seres de otros planos.'
    },
    'project-image': {
      desc: 'Creás una copia ilusoria tuya, a cualquier distancia en el plano, a través de la cual ves, oís y hablás.',
      material: 'una estatuilla tuya de 5 po'
    },
    'sequester': {
      desc: 'Una criatura u objeto queda oculto e indetectable; las criaturas quedan en animación suspendida.',
      material: 'polvo de diamante, esmeralda, rubí y zafiro de 5.000 po, que se consume'
    },
    'regenerate': {
      desc: 'Una criatura recupera 4d8 + 15 PG y 1 PG por turno durante 1 hora; los miembros perdidos vuelven a crecer.',
      material: 'una rueda de oración y agua bendita'
    },
    'resurrection': {
      desc: 'Devolvés la vida a una criatura muerta hace menos de un siglo, con todos sus PG.',
      material: 'un diamante de 1.000 po, que se consume'
    },
    'prismatic-spray': {
      desc: 'Ocho rayos de colores en un cono de 60 pies: cada criatura recibe un efecto al azar (fuego, ácido, relámpago, veneno, frío, petrificación, destierro…).'
    },
    'symbol': {
      desc: 'Inscribís un glifo que se activa al cumplirse una condición: muerte, discordia, miedo, desesperanza, locura, dolor, sueño o aturdimiento.',
      material: 'mercurio, fósforo y polvo de diamante y ópalo de 1.000 po'
    },
    'simulacrum': {
      desc: 'Creás un duplicado de una bestia o humanoide hecho de nieve, con la mitad de sus PG, que te obedece.',
      material: 'nieve, un trozo del ser a copiar y polvo de rubí de 1.500 po'
    },
    'teleport': {
      desc: 'Vos y hasta ocho criaturas (o un objeto) viajan a un destino en el mismo plano; cuanto mejor lo conozcas, más preciso.'
    },
    'fire-storm': {
      desc: 'Hasta diez cubos de fuego de 10 pies: 7d10 de fuego (Destreza mitad). Podés no afectar a las plantas.'
    },

    // ─────────────── Nivel 8 ───────────────
    'antipathy-sympathy': {
      desc: 'Un objeto o lugar atrae o repele a un tipo de criatura que elijas durante 10 días.',
      material: 'un trozo de alumbre o una gota de miel'
    },
    'holy-aura': {
      desc: 'Los aliados en 30 pies tienen ventaja en salvaciones y los enemigos desventaja al atacarlos; los infernales y muertos vivientes que los golpeen quedan cegados.',
      material: 'un relicario de 1.000 po'
    },
    'antimagic-field': {
      desc: 'Una esfera de 10 pies a tu alrededor donde la magia no funciona: conjuros, objetos mágicos y criaturas invocadas.',
      material: 'polvo de hierro o limaduras'
    },
    'clone': {
      desc: 'Creás un clon inerte de un humanoide; si el original muere, su alma pasa al clon.',
      material: 'un diamante de 1.000 po y un recipiente sellable de 2.000 po'
    },
    'control-weather': {
      desc: 'Cambiás el clima en 5 millas: precipitación, temperatura y viento.',
      material: 'incienso y tierra y madera en agua'
    },
    'feeblemind': {
      desc: 'Una criatura recibe 4d6 psíquico y, si falla Inteligencia, su Inteligencia y Carisma bajan a 1.',
      material: 'esferas de arcilla, cristal, vidrio o minerales'
    },
    'dominate-monster': {
      desc: 'Una criatura que falle Sabiduría queda hechizada y te obedece; repite la salvación si recibe daño.',
      higher: 'Con espacio de nivel 9 la duración sube a 8 horas.'
    },
    'sunburst': {
      desc: 'Luz solar en 60 pies: 12d6 radiante y ceguera (Constitución mitad, sin ceguera). Disipa la oscuridad mágica.',
      material: 'fuego y un trozo de piedra del sol'
    },
    'animal-shapes': {
      desc: 'Transformás a las criaturas que quieran en bestias de VD 4 o menos durante 24 horas.'
    },
    'maze': {
      desc: 'Desterrás a una criatura a un semiplano laberíntico; puede escapar con una prueba de Inteligencia (CD 20).'
    },
    'glibness': {
      desc: 'Tus pruebas de Carisma no pueden dar menos de 15 y la magia no detecta tus mentiras.'
    },
    'mind-blank': {
      desc: 'Una criatura queda inmune al daño psíquico, a la lectura de mente, a la adivinación y a los hechizos durante 24 horas.'
    },
    'incendiary-cloud': {
      desc: 'Una nube de humo y brasas de 20 pies que avanza: 10d8 de fuego (Destreza mitad).'
    },
    'power-word-stun': {
      desc: 'Una criatura con 150 PG o menos queda aturdida hasta superar Constitución.'
    },
    'demiplane': {
      desc: 'Creás una puerta a un espacio vacío de 30 pies de lado al que podés volver.'
    },
    'earthquake': {
      desc: 'Un temblor de 100 pies: las criaturas caen (Destreza), se abren grietas y los edificios se derrumban.',
      material: 'una pizca de tierra, una piedra y un trozo de arcilla'
    },

    // ─────────────── Nivel 9 ───────────────
    'shapechange': {
      desc: 'Te transformás en una criatura de VD igual o menor a tu nivel y podés cambiar de forma como acción.',
      material: 'una diadema de jade de 1.500 po'
    },
    'mass-heal': {
      desc: 'Repartís hasta 700 PG entre las criaturas que elijas y se curan enfermedades, ceguera y sordera.'
    },
    'wish': {
      desc: 'El conjuro más poderoso: duplica cualquier conjuro de nivel 8 o menos o altera la realidad, con riesgo de no poder lanzarlo nunca más.'
    },
    'time-stop': {
      desc: 'El tiempo se detiene para todos menos vos durante 1d4 + 1 turnos, mientras no afectes a otros.'
    },
    'imprisonment': {
      desc: 'Una criatura que falle Sabiduría queda atrapada para siempre: enterrada, encadenada, en una gema o dormida.',
      material: 'una figurilla o pieza de 500 po por DG del objetivo'
    },
    'meteor-swarm': {
      desc: 'Cuatro meteoritos caen en esferas de 40 pies: 20d6 de fuego y 20d6 contundente (Destreza mitad).'
    },
    'prismatic-wall': {
      desc: 'Un muro de siete capas de luz, cada una con un efecto distinto, que hay que destruir una por una.'
    },
    'power-word-kill': {
      desc: 'Una criatura con 100 PG o menos muere al instante.'
    },
    'weird': {
      desc: 'Hacés que varias criaturas vean sus peores miedos: quedan asustadas y reciben 4d10 psíquico cada turno.'
    },
    'true-polymorph': {
      desc: 'Transformás una criatura u objeto en otra criatura u objeto; puede volverse permanente.',
      material: 'mercurio, goma arábiga y humo'
    },
    'gate': {
      desc: 'Abrís un portal hacia otro plano; si nombrás a una criatura, podés traerla.',
      material: 'un diamante de 5.000 po'
    },
    'foresight': {
      desc: 'Una criatura no puede ser sorprendida, tiene ventaja en todo y quien la ataca tiene desventaja, durante 8 horas.',
      material: 'una pluma de colibrí'
    },
    'astral-projection': {
      desc: 'Vos y hasta ocho criaturas proyectan su cuerpo astral al Plano Astral, unidos al cuerpo por un cordón plateado.',
      material: 'un jacinto de 1.000 po y una barra de plata de 100 po por criatura'
    },
    'true-resurrection': {
      desc: 'Devolvés la vida a una criatura muerta hace menos de 200 años, incluso sin cuerpo.',
      material: 'agua bendita y diamantes de 25.000 po, que se consumen'
    },
    'storm-of-vengeance': {
      desc: 'Una tormenta de 360 pies que golpea con truenos, ácido, rayos, granizo y viento ronda tras ronda.'
    }
  };

  return { DETAILS };
});
