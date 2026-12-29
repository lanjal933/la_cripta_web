// Rasgos por nivel y subclases de La Cripta. Módulo compartido: backend (require) y navegador
// (window.CriptaFeatures). La copia de js/character/sheet/ se genera con `node server/scripts/sync-sheet.js`.
//
// Los textos de rasgos y de las subclases marcadas `book: 'srd51'` son mecánicas del SRD 5.1
// (Wizards of the Coast LLC, CC-BY-4.0), resumidas y traducidas por La Cripta. De las subclases de otros
// libros (Manual del jugador, Xanathar, Tasha) se resumen los rasgos con palabras propias (ver BOOK_FEATURES). Si un admin apaga el libro, la subclase deja de poder elegirse.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaFeatures = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MC_TEXT = "Aumentás una característica en 2 o dos características en 1 (máximo 20).";
  /** Texto de cada rasgo de clase por nombre (sin paréntesis), por clave de clase del catálogo. */
  const FEATURE_TEXT = {
  "Barbaro": {
    "Ataque temerario": "Al hacer tu primer ataque del turno podés atacar con temeridad: ventaja en tus ataques cuerpo a cuerpo con Fuerza este turno, pero los ataques contra vos tienen ventaja hasta tu próximo turno.",
    "Sentido del peligro": "Ventaja en las salvaciones de Destreza contra efectos que podés ver (trampas, conjuros), si no estás cegado, ensordecido ni incapacitado.",
    "Ataque adicional": "Atacás dos veces, en lugar de una, cuando usás la acción de Atacar.",
    "Movimiento rápido": "Tu velocidad aumenta 10 pies mientras no lleves armadura pesada.",
    "Instinto salvaje": "Ventaja en las tiradas de iniciativa. Si te sorprenden pero no estás incapacitado, podés actuar con normalidad en tu primer turno si entrás en furia.",
    "Crítico brutal": "En un golpe crítico cuerpo a cuerpo tirás un dado de daño extra del arma (más dados a mayor nivel).",
    "Furia implacable": "Si caés a 0 PG en furia, hacés una salvación de Constitución CD 10: con éxito quedás en 1 PG. La CD sube 5 cada vez que lo usás hasta un descanso."
  },
  "Bardo": {
    "Aprendiz de mucho": "Sumás la mitad de tu bonificador de competencia (hacia abajo) a las pruebas de característica en las que no seas competente.",
    "Canción de descanso": "En un descanso corto, si cantás o tocás, vos y los aliados que te oigan recuperan PG extra al gastar dados de golpe (d6; d8 desde el nivel 9, d10 desde el 13, d12 desde el 17).",
    "Pericia": "Elegís dos habilidades en las que seas competente: duplicás tu bonificador de competencia en ellas.",
    "Fuente de inspiración": "Recuperás todos tus usos de Inspiración bárdica también con un descanso corto.",
    "Contraencanto": "Como acción, hasta el final de tu próximo turno vos y los aliados a 30 pies tienen ventaja en las salvaciones contra ser asustados o hechizados.",
    "Secretos mágicos": "Aprendés dos conjuros de cualquier clase (de un nivel que puedas lanzar); cuentan como conjuros de bardo."
  },
  "Brujo": {
    "Invocaciones sobrenaturales": "Elegís dos invocaciones sobrenaturales (más a mayor nivel); podés cambiar una cada vez que subís de nivel.",
    "Don del pacto": "Tu patrono te da un don según tu pacto: Pacto de la Hoja (arma de pacto), de la Cadena (familiar especial) o del Tomo (Libro de las Sombras con tres trucos).",
    "Arcano místico": "Elegís un conjuro de nivel 6 (7, 8 y 9 a mayores niveles) que lanzás una vez por descanso largo sin gastar espacio."
  },
  "Clerigo": {
    "Canalizar divinidad": "Canalizás energía divina una vez por descanso corto o largo (dos desde el nivel 6, tres desde el 18) para Expulsar muertos vivientes y para la opción de tu dominio.",
    "Destruir muertos vivientes": "Cuando un muerto viviente falla su salvación contra tu Expulsar, queda destruido si su VD es igual o menor al que indica tu nivel (1/2 en 5, 1 en 8, 2 en 11).",
    "Intervención divina": "Una vez por semana pedís ayuda a tu deidad: tirás d100 y, si sacás tu nivel de clérigo o menos, el DM decide la intervención."
  },
  "Druida": {
    "Forma salvaje": "Como acción te transformás en una bestia que hayas visto (VD y movimiento limitados por tu nivel), dos veces por descanso, durante horas igual a la mitad de tu nivel.",
    "Mejora de Forma salvaje": "El VD máximo de las bestias en que te transformás sube (1/2 en nivel 4, 1 en nivel 8) y podés tomar formas con nado y vuelo."
  },
  "Explorador": {
    "Estilo de combate": "Elegís un estilo: Combate a distancia, Defensa, Duelo o Combate con dos armas.",
    "Lanzamiento de conjuros": "Aprendés conjuros de explorador usando Sabiduría como característica de lanzamiento.",
    "Consciencia primigenia": "Gastando un espacio de conjuro sentís aberraciones, celestiales, dragones, elementales, feéricos, infernales y muertos vivientes a 1 milla (6 millas en tu terreno predilecto).",
    "Ataque adicional": "Atacás dos veces, en lugar de una, cuando usás la acción de Atacar.",
    "Mejoras de Enemigo predilecto y Explorador nato": "Elegís otro tipo de enemigo predilecto, un idioma adicional y otro tipo de terreno predilecto.",
    "Zancada por la tierra": "El terreno difícil no mágico no te cuesta movimiento extra y tenés ventaja contra plantas mágicas que te estorban.",
    "Mejora de Explorador nato": "Elegís otro tipo de terreno predilecto.",
    "Ocultarse a plena vista": "Tras 1 minuto camuflándote con barro y plantas, ganás +10 a Sigilo mientras no te muevas ni actúes."
  },
  "Guerrero": {
    "Oleada de acción": "Una vez por descanso corto o largo podés realizar una acción adicional en tu turno.",
    "Ataque adicional": "Atacás dos veces (tres desde el nivel 11) cuando usás la acción de Atacar.",
    "Indomable": "Una vez por descanso largo podés repetir una salvación fallida y quedarte con el nuevo resultado."
  },
  "Hechicero": {
    "Fuente de magia": "Tenés puntos de hechicería (igual a tu nivel) que se convierten en espacios de conjuro y al revés.",
    "Metamagia": "Elegís dos opciones para modificar tus conjuros: Cuidadoso, Distante, Potenciado, Extendido, Intensificado, Rápido, Sutil o Gemelo."
  },
  "Mago": {},
  "Monje": {
    "Ki": "Tenés puntos de ki (igual a tu nivel) para Ráfaga de golpes, Defensa paciente y Paso del viento; se recuperan con un descanso corto o largo.",
    "Movimiento sin armadura": "Tu velocidad aumenta 10 pies (más a mayor nivel) mientras no uses armadura ni escudo.",
    "Desviar proyectiles": "Como reacción reducís el daño de un ataque a distancia en 1d10 + Destreza + nivel de monje; si lo bajás a 0, podés devolverlo gastando 1 ki.",
    "Caída lenta": "Como reacción reducís el daño por caída en 5 × tu nivel de monje.",
    "Ataque adicional": "Atacás dos veces, en lugar de una, cuando usás la acción de Atacar.",
    "Golpe aturdidor": "Al impactar cuerpo a cuerpo gastás 1 ki: el objetivo supera una salvación de Constitución o queda aturdido hasta el final de tu próximo turno.",
    "Golpes potenciados con ki": "Tus ataques sin armas cuentan como mágicos para superar resistencias e inmunidades.",
    "Evasión": "En salvaciones de Destreza por mitad de daño: si tenés éxito no recibís daño y si fallás recibís la mitad.",
    "Mente tranquila": "Como acción terminás un efecto que te tenga hechizado o asustado.",
    "Mejora de Movimiento sin armadura": "Podés moverte por superficies verticales y sobre líquidos durante tu turno sin caerte.",
    "Pureza corporal": "Sos inmune a las enfermedades y al veneno."
  },
  "Paladin": {
    "Estilo de combate": "Elegís un estilo: Defensa, Duelo, Armas a dos manos o Protección.",
    "Lanzamiento de conjuros": "Preparás conjuros de paladín usando Carisma; tu lista y tus espacios crecen con el nivel.",
    "Castigo divino": "Al impactar con un arma cuerpo a cuerpo gastás un espacio de conjuro: +2d8 de daño radiante (+1d8 por nivel de espacio sobre el 1.º, máx. 5d8; +1d8 contra infernales y muertos vivientes).",
    "Salud divina": "Sos inmune a las enfermedades.",
    "Ataque adicional": "Atacás dos veces, en lugar de una, cuando usás la acción de Atacar.",
    "Aura de protección": "Vos y tus aliados a 10 pies suman tu modificador de Carisma (mín. +1) a las salvaciones mientras estés consciente.",
    "Aura de valor": "Vos y tus aliados a 10 pies no podéis ser asustados mientras estés consciente.",
    "Castigo divino mejorado": "Todos tus golpes con arma cuerpo a cuerpo causan 1d8 de daño radiante adicional."
  },
  "Picaro": {
    "Pericia": "Elegís dos habilidades en las que seas competente: duplicás tu bonificador de competencia en ellas.",
    "Acción astuta": "Podés usar la acción adicional para Correr, Destrabarte o Esconderte.",
    "Esquiva asombrosa": "Como reacción reducís a la mitad el daño de un ataque de un enemigo que puedas ver.",
    "Evasión": "En salvaciones de Destreza por mitad de daño: si tenés éxito no recibís daño y si fallás recibís la mitad.",
    "Talento fiable": "En una prueba con una habilidad o herramienta en la que seas competente, un d20 de 9 o menos cuenta como 10."
  }
};
  /** Nivel en que se elige subclase y cómo se llama la elección. */
  const CHOICE = Object.fromEntries(Object.entries({"Barbaro": [3, "Senda primaria"], "Bardo": [3, "Colegio de bardo"], "Brujo": [1, "Patrón de otro mundo"], "Clerigo": [1, "Dominio divino"], "Druida": [2, "Círculo druídico"], "Explorador": [3, "Arquetipo de explorador"], "Guerrero": [3, "Arquetipo marcial"], "Hechicero": [1, "Origen hechicero"], "Mago": [2, "Tradición arcana"], "Monje": [3, "Tradición monástica"], "Paladin": [3, "Juramento sagrado"], "Picaro": [3, "Arquetipo de pícaro"]}).map(([k, [level, label]]) => [k, { level, label }]));
  /** Subclases por id (el orden de cada clase es el de la lista). */
  const SUBCLASSES = {
  "berserker": {
    "id": "berserker",
    "name": "Senda del Berserker",
    "classKey": "Barbaro",
    "book": "srd51",
    "features": [
      {
        "level": 3,
        "name": "Frenesí",
        "text": "Mientras estás en furia podés hacer un ataque cuerpo a cuerpo adicional como acción adicional en cada turno; al terminar la furia sufrís un nivel de agotamiento."
      },
      {
        "level": 6,
        "name": "Furia irracional",
        "text": "Mientras estás en furia no podés ser hechizado ni asustado."
      },
      {
        "level": 10,
        "name": "Presencia intimidante",
        "text": "Como acción asustás a una criatura a 30 pies que te vea (salvación de Sabiduría CD 8 + competencia + Carisma)."
      }
    ]
  },
  "totemico": {
    "id": "totemico",
    "name": "Senda del Guerrero Totémico",
    "classKey": "Barbaro",
    "book": "phb",
    "features": []
  },
  "fanatico": {
    "id": "fanatico",
    "name": "Senda del Fanático",
    "classKey": "Barbaro",
    "book": "xanathar",
    "features": []
  },
  "ancestral": {
    "id": "ancestral",
    "name": "Senda del Guardián Ancestral",
    "classKey": "Barbaro",
    "book": "xanathar",
    "features": []
  },
  "tormenta": {
    "id": "tormenta",
    "name": "Senda del Heraldo de la Tormenta",
    "classKey": "Barbaro",
    "book": "xanathar",
    "features": []
  },
  "bestia": {
    "id": "bestia",
    "name": "Senda de la Bestia",
    "classKey": "Barbaro",
    "book": "tasha",
    "features": []
  },
  "magia-salvaje-b": {
    "id": "magia-salvaje-b",
    "name": "Senda de la Magia Salvaje",
    "classKey": "Barbaro",
    "book": "tasha",
    "features": []
  },
  "conocimiento-b": {
    "id": "conocimiento-b",
    "name": "Colegio del Conocimiento",
    "classKey": "Bardo",
    "book": "srd51",
    "features": [
      {
        "level": 3,
        "name": "Competencias adicionales",
        "text": "Ganás competencia en tres habilidades a elección."
      },
      {
        "level": 3,
        "name": "Palabras hirientes",
        "text": "Como reacción gastás una Inspiración bárdica para restar el dado a una tirada de ataque, prueba o daño de una criatura a 60 pies."
      },
      {
        "level": 6,
        "name": "Secretos mágicos adicionales",
        "text": "Aprendés dos conjuros de cualquier clase (de un nivel que puedas lanzar); cuentan como de bardo."
      }
    ]
  },
  "valor": {
    "id": "valor",
    "name": "Colegio del Valor",
    "classKey": "Bardo",
    "book": "phb",
    "features": []
  },
  "glamour": {
    "id": "glamour",
    "name": "Colegio del Glamour",
    "classKey": "Bardo",
    "book": "xanathar",
    "features": []
  },
  "espadas": {
    "id": "espadas",
    "name": "Colegio de las Espadas",
    "classKey": "Bardo",
    "book": "xanathar",
    "features": []
  },
  "susurros": {
    "id": "susurros",
    "name": "Colegio de los Susurros",
    "classKey": "Bardo",
    "book": "xanathar",
    "features": []
  },
  "creacion": {
    "id": "creacion",
    "name": "Colegio de la Creación",
    "classKey": "Bardo",
    "book": "tasha",
    "features": []
  },
  "elocuencia": {
    "id": "elocuencia",
    "name": "Colegio de la Elocuencia",
    "classKey": "Bardo",
    "book": "tasha",
    "features": []
  },
  "infernal": {
    "id": "infernal",
    "name": "El Infernal",
    "classKey": "Brujo",
    "book": "srd51",
    "features": [
      {
        "level": 6,
        "name": "Suerte del oscuro",
        "text": "Una vez por descanso, al hacer una prueba de característica o salvación, sumás 1d10 al resultado."
      },
      {
        "level": 10,
        "name": "Resiliencia infernal",
        "text": "Elegís un tipo de daño tras un descanso: tenés resistencia a ese tipo hasta el próximo descanso (no sirve contra armas mágicas o de plata)."
      }
    ]
  },
  "archihada": {
    "id": "archihada",
    "name": "El Archihada",
    "classKey": "Brujo",
    "book": "phb",
    "features": []
  },
  "gran-antiguo": {
    "id": "gran-antiguo",
    "name": "El Gran Antiguo",
    "classKey": "Brujo",
    "book": "phb",
    "features": []
  },
  "celestial": {
    "id": "celestial",
    "name": "El Celestial",
    "classKey": "Brujo",
    "book": "xanathar",
    "features": []
  },
  "hexblade": {
    "id": "hexblade",
    "name": "El Hexblade",
    "classKey": "Brujo",
    "book": "xanathar",
    "features": []
  },
  "genio": {
    "id": "genio",
    "name": "El Genio",
    "classKey": "Brujo",
    "book": "tasha",
    "features": []
  },
  "insondable": {
    "id": "insondable",
    "name": "El Insondable",
    "classKey": "Brujo",
    "book": "tasha",
    "features": []
  },
  "vida": {
    "id": "vida",
    "name": "Dominio de la Vida",
    "classKey": "Clerigo",
    "book": "srd51",
    "features": [
      {
        "level": 2,
        "name": "Canalizar divinidad: Preservar vida",
        "text": "Con tu Canalizar divinidad repartís 5 × tu nivel en PG entre criaturas a 30 pies, sin pasar de la mitad de sus PG máximos."
      },
      {
        "level": 6,
        "name": "Sanador bendito",
        "text": "Cuando curás a otra criatura con un conjuro, vos recuperás 2 + el nivel del conjuro en PG."
      },
      {
        "level": 8,
        "name": "Golpe divino",
        "text": "Una vez por turno, al impactar con un arma, sumás 1d8 de daño radiante."
      }
    ]
  },
  "conocimiento": {
    "id": "conocimiento",
    "name": "Dominio del Conocimiento",
    "classKey": "Clerigo",
    "book": "phb",
    "features": []
  },
  "engano": {
    "id": "engano",
    "name": "Dominio del Engaño",
    "classKey": "Clerigo",
    "book": "phb",
    "features": []
  },
  "guerra": {
    "id": "guerra",
    "name": "Dominio de la Guerra",
    "classKey": "Clerigo",
    "book": "phb",
    "features": []
  },
  "luz": {
    "id": "luz",
    "name": "Dominio de la Luz",
    "classKey": "Clerigo",
    "book": "phb",
    "features": []
  },
  "naturaleza": {
    "id": "naturaleza",
    "name": "Dominio de la Naturaleza",
    "classKey": "Clerigo",
    "book": "phb",
    "features": []
  },
  "tempestad": {
    "id": "tempestad",
    "name": "Dominio de la Tempestad",
    "classKey": "Clerigo",
    "book": "phb",
    "features": []
  },
  "forja": {
    "id": "forja",
    "name": "Dominio de la Forja",
    "classKey": "Clerigo",
    "book": "xanathar",
    "features": []
  },
  "tumba": {
    "id": "tumba",
    "name": "Dominio de la Tumba",
    "classKey": "Clerigo",
    "book": "xanathar",
    "features": []
  },
  "crepusculo": {
    "id": "crepusculo",
    "name": "Dominio del Crepúsculo",
    "classKey": "Clerigo",
    "book": "tasha",
    "features": []
  },
  "orden": {
    "id": "orden",
    "name": "Dominio del Orden",
    "classKey": "Clerigo",
    "book": "tasha",
    "features": []
  },
  "paz": {
    "id": "paz",
    "name": "Dominio de la Paz",
    "classKey": "Clerigo",
    "book": "tasha",
    "features": []
  },
  "tierra": {
    "id": "tierra",
    "name": "Círculo de la Tierra",
    "classKey": "Druida",
    "book": "srd51",
    "features": [
      {
        "level": 2,
        "name": "Truco adicional",
        "text": "Aprendés un truco de druida adicional."
      },
      {
        "level": 2,
        "name": "Recuperación natural",
        "text": "En un descanso corto recuperás espacios de conjuro (niveles combinados hasta la mitad de tu nivel de druida, redondeado hacia arriba, ninguno de nivel 6+) una vez por descanso largo."
      },
      {
        "level": 3,
        "name": "Conjuros del círculo",
        "text": "Según el terreno que elijas (ártico, costa, desierto, bosque, pradera, montaña, pantano, Infraoscuridad) tenés siempre preparados conjuros adicionales."
      },
      {
        "level": 6,
        "name": "Zancada por la tierra",
        "text": "El terreno difícil no mágico no te cuesta movimiento extra; ventaja contra plantas mágicas que te estorban."
      },
      {
        "level": 10,
        "name": "Protección de la naturaleza",
        "text": "No podés ser hechizado ni asustado por elementales ni feéricos, y sos inmune a veneno y enfermedad."
      }
    ]
  },
  "luna": {
    "id": "luna",
    "name": "Círculo de la Luna",
    "classKey": "Druida",
    "book": "phb",
    "features": []
  },
  "suenos": {
    "id": "suenos",
    "name": "Círculo de los Sueños",
    "classKey": "Druida",
    "book": "xanathar",
    "features": []
  },
  "pastor": {
    "id": "pastor",
    "name": "Círculo del Pastor",
    "classKey": "Druida",
    "book": "xanathar",
    "features": []
  },
  "esporas": {
    "id": "esporas",
    "name": "Círculo de las Esporas",
    "classKey": "Druida",
    "book": "tasha",
    "features": []
  },
  "estrellas": {
    "id": "estrellas",
    "name": "Círculo de las Estrellas",
    "classKey": "Druida",
    "book": "tasha",
    "features": []
  },
  "fuego-salvaje": {
    "id": "fuego-salvaje",
    "name": "Círculo del Fuego Salvaje",
    "classKey": "Druida",
    "book": "tasha",
    "features": []
  },
  "cazador": {
    "id": "cazador",
    "name": "Cazador",
    "classKey": "Explorador",
    "book": "srd51",
    "features": [
      {
        "level": 3,
        "name": "Presa del cazador",
        "text": "Elegís una opción: Asesino de colosos (+1d8 a criaturas heridas), Matagigantes (reacción contra Grandes o mayores) o Azote de hordas (ataque adicional a otra criatura cercana)."
      },
      {
        "level": 7,
        "name": "Tácticas defensivas",
        "text": "Elegís: Escapar de la horda, Defensa contra multiataque o Voluntad de acero."
      },
      {
        "level": 11,
        "name": "Multiataque",
        "text": "Elegís: Descarga (ataque a distancia a todas las criaturas en un radio de 10 pies) o Ataque torbellino (cuerpo a cuerpo a todas las adyacentes)."
      }
    ]
  },
  "senor-bestias": {
    "id": "senor-bestias",
    "name": "Señor de las Bestias",
    "classKey": "Explorador",
    "book": "phb",
    "features": [
      { "level": 3, "name": "Compañero del explorador", "text": "Una bestia pelea a tu lado y actúa en tu turno según tus órdenes; mejora con tu bonificador de competencia." },
      { "level": 7, "name": "Entrenamiento excepcional", "text": "Con tu acción adicional podés ordenarle Destrabarse, Correr o Ayudar, y sus ataques cuentan como mágicos." },
      { "level": 11, "name": "Furia bestial", "text": "Cuando le ordenás atacar, tu compañero ataca dos veces." },
      { "level": 15, "name": "Compartir conjuros", "text": "Los conjuros que lanzás sobre vos también afectan a tu compañero si está a 30 pies." }
    ]
  },
  "caminante": {
    "id": "caminante",
    "name": "Caminante del Horizonte",
    "classKey": "Explorador",
    "book": "xanathar",
    "features": []
  },
  "cazador-monstruos": {
    "id": "cazador-monstruos",
    "name": "Cazador de Monstruos",
    "classKey": "Explorador",
    "book": "xanathar",
    "features": []
  },
  "acechador": {
    "id": "acechador",
    "name": "Acechador de la Penumbra",
    "classKey": "Explorador",
    "book": "xanathar",
    "features": []
  },
  "guardian-feerico": {
    "id": "guardian-feerico",
    "name": "Vagabundo Feérico",
    "classKey": "Explorador",
    "book": "tasha",
    "features": []
  },
  "enjambre": {
    "id": "enjambre",
    "name": "Domador de Enjambres",
    "classKey": "Explorador",
    "book": "tasha",
    "features": []
  },
  "campeon": {
    "id": "campeon",
    "name": "Campeón",
    "classKey": "Guerrero",
    "book": "srd51",
    "features": [
      {
        "level": 3,
        "name": "Crítico mejorado",
        "text": "Tus ataques con arma son críticos con 19 o 20 en el d20."
      },
      {
        "level": 7,
        "name": "Atleta extraordinario",
        "text": "Sumás la mitad de tu bonificador de competencia (hacia arriba) a las pruebas de Fuerza, Destreza y Constitución en las que no seas competente, y tu salto largo mejora."
      },
      {
        "level": 10,
        "name": "Estilo de combate adicional",
        "text": "Elegís un segundo estilo de combate."
      }
    ]
  },
  "maestro-batalla": {
    "id": "maestro-batalla",
    "name": "Maestro de Batalla",
    "classKey": "Guerrero",
    "book": "phb",
    "features": []
  },
  "caballero-sobrenatural": {
    "id": "caballero-sobrenatural",
    "name": "Caballero Sobrenatural",
    "classKey": "Guerrero",
    "book": "phb",
    "features": []
  },
  "arquero-arcano": {
    "id": "arquero-arcano",
    "name": "Arquero Arcano",
    "classKey": "Guerrero",
    "book": "xanathar",
    "features": []
  },
  "caballero": {
    "id": "caballero",
    "name": "Caballero",
    "classKey": "Guerrero",
    "book": "xanathar",
    "features": []
  },
  "samurai": {
    "id": "samurai",
    "name": "Samurái",
    "classKey": "Guerrero",
    "book": "xanathar",
    "features": []
  },
  "psiquico": {
    "id": "psiquico",
    "name": "Guerrero Psíquico",
    "classKey": "Guerrero",
    "book": "tasha",
    "features": []
  },
  "runico": {
    "id": "runico",
    "name": "Caballero Rúnico",
    "classKey": "Guerrero",
    "book": "tasha",
    "features": []
  },
  "draconico": {
    "id": "draconico",
    "name": "Linaje dracónico",
    "classKey": "Hechicero",
    "book": "srd51",
    "features": [
      {
        "level": 6,
        "name": "Afinidad elemental",
        "text": "Al lanzar un conjuro que cause el tipo de daño de tu ancestro dragón sumás tu modificador de Carisma al daño, y podés gastar 1 punto de hechicería para tener resistencia a ese tipo por 1 hora."
      }
    ]
  },
  "magia-salvaje": {
    "id": "magia-salvaje",
    "name": "Magia Salvaje",
    "classKey": "Hechicero",
    "book": "phb",
    "features": []
  },
  "alma-divina": {
    "id": "alma-divina",
    "name": "Alma Divina",
    "classKey": "Hechicero",
    "book": "xanathar",
    "features": []
  },
  "magia-sombras": {
    "id": "magia-sombras",
    "name": "Magia de las Sombras",
    "classKey": "Hechicero",
    "book": "xanathar",
    "features": []
  },
  "tormenta-h": {
    "id": "tormenta-h",
    "name": "Hechicería de Tormenta",
    "classKey": "Hechicero",
    "book": "xanathar",
    "features": []
  },
  "mente-aberrante": {
    "id": "mente-aberrante",
    "name": "Mente Aberrante",
    "classKey": "Hechicero",
    "book": "tasha",
    "features": []
  },
  "alma-mecanica": {
    "id": "alma-mecanica",
    "name": "Alma Mecánica",
    "classKey": "Hechicero",
    "book": "tasha",
    "features": []
  },
  "evocacion": {
    "id": "evocacion",
    "name": "Escuela de Evocación",
    "classKey": "Mago",
    "book": "srd51",
    "features": [
      {
        "level": 2,
        "name": "Erudito de evocación",
        "text": "Copiar conjuros de evocación a tu libro cuesta la mitad de tiempo y oro."
      },
      {
        "level": 2,
        "name": "Esculpir conjuros",
        "text": "Al lanzar un conjuro de evocación que afecte a otras criaturas, protegés a 1 + el nivel del conjuro de ellas: superan la salvación y no reciben daño."
      },
      {
        "level": 6,
        "name": "Truco potente",
        "text": "Tus trucos dañinos hacen la mitad del daño aunque la criatura supere la salvación."
      }
    ]
  },
  "abjuracion": {
    "id": "abjuracion",
    "name": "Escuela de Abjuración",
    "classKey": "Mago",
    "book": "phb",
    "features": []
  },
  "adivinacion": {
    "id": "adivinacion",
    "name": "Escuela de Adivinación",
    "classKey": "Mago",
    "book": "phb",
    "features": []
  },
  "conjuracion": {
    "id": "conjuracion",
    "name": "Escuela de Conjuración",
    "classKey": "Mago",
    "book": "phb",
    "features": []
  },
  "encantamiento": {
    "id": "encantamiento",
    "name": "Escuela de Encantamiento",
    "classKey": "Mago",
    "book": "phb",
    "features": []
  },
  "ilusion": {
    "id": "ilusion",
    "name": "Escuela de Ilusión",
    "classKey": "Mago",
    "book": "phb",
    "features": []
  },
  "nigromancia": {
    "id": "nigromancia",
    "name": "Escuela de Nigromancia",
    "classKey": "Mago",
    "book": "phb",
    "features": []
  },
  "transmutacion": {
    "id": "transmutacion",
    "name": "Escuela de Transmutación",
    "classKey": "Mago",
    "book": "phb",
    "features": []
  },
  "magia-guerra": {
    "id": "magia-guerra",
    "name": "Magia de Guerra",
    "classKey": "Mago",
    "book": "xanathar",
    "features": []
  },
  "canto-espada": {
    "id": "canto-espada",
    "name": "Canto de la Espada",
    "classKey": "Mago",
    "book": "tasha",
    "features": []
  },
  "escribas": {
    "id": "escribas",
    "name": "Orden de los Escribas",
    "classKey": "Mago",
    "book": "tasha",
    "features": []
  },
  "mano-abierta": {
    "id": "mano-abierta",
    "name": "Camino de la Mano Abierta",
    "classKey": "Monje",
    "book": "srd51",
    "features": [
      {
        "level": 3,
        "name": "Técnica de la mano abierta",
        "text": "Al impactar con la Ráfaga de golpes, imponés a la criatura una de estas opciones: salvación de Destreza o cae derribada, salvación de Fuerza o la empujás 15 pies, o no puede usar reacciones hasta tu próximo turno."
      },
      {
        "level": 6,
        "name": "Integridad corporal",
        "text": "Como acción recuperás PG iguales a 3 × tu nivel de monje, una vez por descanso largo."
      }
    ]
  },
  "sombra": {
    "id": "sombra",
    "name": "Camino de la Sombra",
    "classKey": "Monje",
    "book": "phb",
    "features": []
  },
  "cuatro-elementos": {
    "id": "cuatro-elementos",
    "name": "Camino de los Cuatro Elementos",
    "classKey": "Monje",
    "book": "phb",
    "features": []
  },
  "maestro-borracho": {
    "id": "maestro-borracho",
    "name": "Camino del Maestro Borracho",
    "classKey": "Monje",
    "book": "xanathar",
    "features": []
  },
  "kensei": {
    "id": "kensei",
    "name": "Camino del Kensei",
    "classKey": "Monje",
    "book": "xanathar",
    "features": []
  },
  "alma-solar": {
    "id": "alma-solar",
    "name": "Camino del Alma Solar",
    "classKey": "Monje",
    "book": "xanathar",
    "features": []
  },
  "misericordia": {
    "id": "misericordia",
    "name": "Camino de la Misericordia",
    "classKey": "Monje",
    "book": "tasha",
    "features": []
  },
  "yo-astral": {
    "id": "yo-astral",
    "name": "Camino del Yo Astral",
    "classKey": "Monje",
    "book": "tasha",
    "features": []
  },
  "devocion": {
    "id": "devocion",
    "name": "Juramento de Devoción",
    "classKey": "Paladin",
    "book": "srd51",
    "features": [
      {
        "level": 3,
        "name": "Canalizar divinidad",
        "text": "Con Canalizar divinidad podés usar Arma sagrada (+Carisma a los ataques por 1 minuto, el arma brilla) o Expulsar a los impíos (infernales y muertos vivientes cercanos huyen)."
      },
      {
        "level": 7,
        "name": "Aura de devoción",
        "text": "Vos y tus aliados a 10 pies no podéis ser hechizados mientras estés consciente."
      }
    ]
  },
  "antiguos": {
    "id": "antiguos",
    "name": "Juramento de los Antiguos",
    "classKey": "Paladin",
    "book": "phb",
    "features": []
  },
  "venganza": {
    "id": "venganza",
    "name": "Juramento de Venganza",
    "classKey": "Paladin",
    "book": "phb",
    "features": []
  },
  "corona": {
    "id": "corona",
    "name": "Juramento de la Corona",
    "classKey": "Paladin",
    "book": "xanathar",
    "features": []
  },
  "conquista": {
    "id": "conquista",
    "name": "Juramento de Conquista",
    "classKey": "Paladin",
    "book": "xanathar",
    "features": []
  },
  "redencion": {
    "id": "redencion",
    "name": "Juramento de Redención",
    "classKey": "Paladin",
    "book": "xanathar",
    "features": []
  },
  "gloria": {
    "id": "gloria",
    "name": "Juramento de Gloria",
    "classKey": "Paladin",
    "book": "tasha",
    "features": []
  },
  "vigilantes": {
    "id": "vigilantes",
    "name": "Juramento de los Vigilantes",
    "classKey": "Paladin",
    "book": "tasha",
    "features": []
  },
  "ladron": {
    "id": "ladron",
    "name": "Ladrón",
    "classKey": "Picaro",
    "book": "srd51",
    "features": [
      {
        "level": 3,
        "name": "Manos rápidas",
        "text": "Con tu acción adicional (Acción astuta) podés además usar un objeto o hacer una prueba de Prestidigitación o usar herramientas de ladrón."
      },
      {
        "level": 3,
        "name": "Trabajo de pisos",
        "text": "Trepás sin gastar movimiento extra y tu salto aumenta con tu Destreza."
      },
      {
        "level": 9,
        "name": "Sigilo supremo",
        "text": "Tenés ventaja en Sigilo si no te movés más de la mitad de tu velocidad en ese turno."
      }
    ]
  },
  "asesino": {
    "id": "asesino",
    "name": "Asesino",
    "classKey": "Picaro",
    "book": "phb",
    "features": []
  },
  "embaucador-arcano": {
    "id": "embaucador-arcano",
    "name": "Embaucador Arcano",
    "classKey": "Picaro",
    "book": "phb",
    "features": []
  },
  "inquisitivo": {
    "id": "inquisitivo",
    "name": "Inquisitivo",
    "classKey": "Picaro",
    "book": "xanathar",
    "features": []
  },
  "mente-maestra": {
    "id": "mente-maestra",
    "name": "Mente Maestra",
    "classKey": "Picaro",
    "book": "xanathar",
    "features": []
  },
  "explorador-p": {
    "id": "explorador-p",
    "name": "Explorador",
    "classKey": "Picaro",
    "book": "xanathar",
    "features": []
  },
  "espadachin": {
    "id": "espadachin",
    "name": "Espadachín",
    "classKey": "Picaro",
    "book": "xanathar",
    "features": []
  },
  "fantasma": {
    "id": "fantasma",
    "name": "Fantasma",
    "classKey": "Picaro",
    "book": "tasha",
    "features": []
  },
  "hoja-alma": {
    "id": "hoja-alma",
    "name": "Hoja del Alma",
    "classKey": "Picaro",
    "book": "tasha",
    "features": []
  }
};
  // Rasgos de las subclases de libros (Manual del jugador, Xanathar, Tasha), resumidos con palabras de La Cripta,
  // y niveles altos de las subclases del SRD que faltaban. Se suman a SUBCLASSES al cargar.
  const BOOK_FEATURES = {
    "totemico": [
      {
        "level": 3,
        "name": "Buscador espiritual",
        "text": "Aprendés Hablar con los animales y Sentido bestial como rituales. Tu conexión con la naturaleza te da acceso a magia espiritual sin gastar espacios."
      },
      {
        "level": 3,
        "name": "Espíritu totémico",
        "text": "Al entrar en furia elegís un espíritu (oso, águila o lobo) que te da un beneficio: resistencia casi total al daño, desventaja para quienes te rodean o ventaja para tus aliados al atacar."
      },
      {
        "level": 6,
        "name": "Aspecto de la bestia",
        "text": "Obtenés un poder pasivo según tu tótem: cargar el doble, vista de águila o rastreo y cacería de lobo."
      },
      {
        "level": 10,
        "name": "Caminante espiritual",
        "text": "Podés lanzar Comunión con la naturaleza como ritual, consultando a los espíritus del mundo."
      },
      {
        "level": 14,
        "name": "Sintonía totémica",
        "text": "Ganás un poder de combate según tu tótem: oso que provoca a los enemigos, águila que vuela al correr o lobo que derriba a los enemigos."
      }
    ],
    "fanatico": [
      {
        "level": 3,
        "name": "Furia divina",
        "text": "Mientras estás en furia, una vez por turno infligís 1d6 + la mitad de tu nivel de bárbaro de daño radiante o necrótico adicional."
      },
      {
        "level": 3,
        "name": "Guerrero de los dioses",
        "text": "Un grupo de conjuros de curación y de revivir se puede lanzar sobre vos sin necesidad de componentes materiales, como si fueras un recurso de tu deidad."
      },
      {
        "level": 6,
        "name": "Concentración fanática",
        "text": "Una vez por furia podés repetir una salvación fallida con un bonificador igual al daño de tu furia."
      },
      {
        "level": 10,
        "name": "Presencia zelosa",
        "text": "Acción adicional: hasta diez aliados que te oigan tienen ventaja en ataques y salvaciones hasta tu próximo turno. Una vez por descanso largo."
      },
      {
        "level": 14,
        "name": "Furia de los dioses",
        "text": "Al entrar en furia podés asumir una forma divina: resistís casi todo el daño y volás a velocidad de vuelo. Si caés a 0 PG tu furia continúa."
      }
    ],
    "ancestral": [
      {
        "level": 3,
        "name": "Protectores ancestrales",
        "text": "Mientras estás en furia, el primer enemigo al que impactes tiene desventaja al atacar a cualquiera que no seas vos, y la resistencia de los demás aumenta."
      },
      {
        "level": 3,
        "name": "Espíritus guardianes",
        "text": "Mientras estás en furia, los espíritus de tus ancestros te dan un escudo de espíritus que te protege: los aliados que ataque el enemigo resisten parte del daño."
      },
      {
        "level": 6,
        "name": "Escudo espiritual",
        "text": "Reacción: los espíritus reducen el daño que recibe un aliado a 30 pies. Aumenta con el nivel."
      },
      {
        "level": 10,
        "name": "Consultar a los espíritus",
        "text": "Podés lanzar Adivinación o Clarividencia como ritual, consultando a los espíritus de tus ancestros."
      },
      {
        "level": 14,
        "name": "Venganza de los ancestros",
        "text": "Cuando un aliado a 30 pies es herido por un enemigo, tu furia envía al espíritu a golpearlo: el atacante recibe daño de fuerza."
      }
    ],
    "tormenta": [
      {
        "level": 3,
        "name": "Aura de la tormenta",
        "text": "Al entrar en furia emanás un aura de tormenta (desierto, mar o tundra) que daña, protege o debilita a quienes te rodean."
      },
      {
        "level": 3,
        "name": "Alma tormentosa",
        "text": "Ganás resistencia al daño de un tipo según tu entorno elemental y un poder pasivo extra (calentar, respirar bajo el agua o soportar el frío)."
      },
      {
        "level": 6,
        "name": "Escudo tormentoso",
        "text": "Ganás resistencia a otros tipos de daño según tu entorno elemental y repartís parte de esa protección a tus aliados cercanos."
      },
      {
        "level": 10,
        "name": "Sobrecarga de la tormenta",
        "text": "Tu aura de tormenta se vuelve más intensa y daña con más fuerza a tus enemigos."
      },
      {
        "level": 14,
        "name": "Furia de la tormenta",
        "text": "Tu aura se desata como un estallido: al recibir daño cuerpo a cuerpo, el atacante sufre daño elemental con una salvación."
      }
    ],
    "bestia": [
      {
        "level": 3,
        "name": "Forma de la bestia",
        "text": "Al entrar en furia te transformás parcialmente en bestia y obtenés un arma natural (mordisco, garras o cola) con la que podés atacar."
      },
      {
        "level": 3,
        "name": "Arma natural",
        "text": "Tu forma bestial te da mordisco (regenera PG), garras (ataque extra) o cola (reacción para reducir daño y aumentar tu CA)."
      },
      {
        "level": 6,
        "name": "Alma bestial",
        "text": "Tus armas naturales se vuelven mágicas y te dan un movimiento especial: nadar, trepar o saltar más lejos. Además podés adaptar tu cuerpo a distintos entornos."
      },
      {
        "level": 10,
        "name": "Furia infecciosa",
        "text": "Cuando impactás con un arma natural, el objetivo debe superar una salvación de Sabiduría o sufre daño psíquico y queda forzado a atacar al aliado que elijas."
      },
      {
        "level": 14,
        "name": "Llamada de la cacería",
        "text": "Al entrar en furia elegís aliados cercanos que ganan un bonificador de daño y se benefician de tus armas naturales durante la furia."
      }
    ],
    "magia-salvaje-b": [
      {
        "level": 3,
        "name": "Conciencia mágica",
        "text": "Acción: durante un instante sabés dónde hay magia cercana y de qué escuela es. Usos limitados por descanso largo."
      },
      {
        "level": 3,
        "name": "Oleada de magia salvaje",
        "text": "Al entrar en furia tirás en una tabla de efectos mágicos aleatorios (luz, curación, teletransporte, explosión y más) que surgen de tu interior."
      },
      {
        "level": 6,
        "name": "Furia magnetizada",
        "text": "Al entrar en furia un aliado puede ganar el efecto de la oleada o beneficiarse de tu magia, reforzando a todo el grupo."
      },
      {
        "level": 10,
        "name": "Magia vengadora",
        "text": "Al recibir daño en furia lanzás una chispa de magia que daña al atacante o fortalece a un aliado."
      },
      {
        "level": 14,
        "name": "Oleada controlada",
        "text": "Cuando entrás en furia podés elegir el efecto de la oleada en lugar de tirarlo, con total control sobre la magia salvaje."
      }
    ],
    "valor": [
      {
        "level": 3,
        "name": "Competencias adicionales",
        "text": "Ganás competencia con armadura media, escudos y armas marciales."
      },
      {
        "level": 3,
        "name": "Inspiración en combate",
        "text": "Un aliado que haya recibido tu Inspiración bárdica puede gastar el dado para sumarlo al daño de un ataque o a su CA como reacción."
      },
      {
        "level": 6,
        "name": "Ataque adicional",
        "text": "Podés atacar dos veces en vez de una cuando usás la acción Atacar."
      },
      {
        "level": 14,
        "name": "Magia de batalla",
        "text": "Después de lanzar un conjuro con tu acción, podés hacer un ataque con arma como acción adicional."
      }
    ],
    "glamour": [
      {
        "level": 3,
        "name": "Magia cautivadora",
        "text": "Acción adicional: hechizás a criaturas cercanas con tu presencia o las asustás con furia feérica. Se recupera con descanso largo."
      },
      {
        "level": 3,
        "name": "Manto de inspiración",
        "text": "Acción adicional: gastás una Inspiración bárdica para dar PG temporales a aliados cercanos y moverlos sin provocar ataques de oportunidad."
      },
      {
        "level": 6,
        "name": "Manto de majestad",
        "text": "Como acción adicional lanzás Orden imperiosa a un objetivo durante 1 minuto sin gastar espacio; no hace falta concentrarte y no se rompe por daño."
      },
      {
        "level": 14,
        "name": "Majestad inquebrantable",
        "text": "Acción adicional: tomás una forma de aura tan imponente que quien quiera atacarte debe superar una salvación o perder su ataque."
      }
    ],
    "espadas": [
      {
        "level": 3,
        "name": "Competencias adicionales",
        "text": "Ganás competencia con armadura media y con la cimitarra. Usás un arma de la que seas competente como canalizador de tus conjuros."
      },
      {
        "level": 3,
        "name": "Floreo de combate",
        "text": "Al atacar con un arma podés gastar una Inspiración bárdica para añadir daño, defenderte con un floreo defensivo o moverte con un floreo móvil que desplaza a un enemigo."
      },
      {
        "level": 6,
        "name": "Ataque adicional",
        "text": "Podés atacar dos veces en vez de una cuando usás la acción Atacar."
      },
      {
        "level": 14,
        "name": "Floreo maestro",
        "text": "Tus floreos de combate no gastan Inspiración bárdica: tirás un d6 en su lugar."
      }
    ],
    "susurros": [
      {
        "level": 3,
        "name": "Palabras de terror",
        "text": "Acción: susurrás una palabra perturbadora a una criatura; si falla una salvación de Sabiduría queda asustada hasta que se aleje."
      },
      {
        "level": 3,
        "name": "Puñal psíquico",
        "text": "Cuando impactás con un ataque con arma, gastás una Inspiración bárdica para añadir daño psíquico (2d6 desde nivel 1, mayor luego)."
      },
      {
        "level": 6,
        "name": "Manto de susurros",
        "text": "Al terminar un descanso largo robás la apariencia de un humanoide recién muerto durante una hora."
      },
      {
        "level": 14,
        "name": "Sombra del miedo",
        "text": "Podés enviar un impulso de terror a otra criatura. Si falla la salvación recibe daño psíquico y queda asustada."
      }
    ],
    "creacion": [
      {
        "level": 3,
        "name": "Nota de potencial",
        "text": "Cuando una criatura usa tu Inspiración bárdica, también gana PG temporales o una nota de potencial: un efecto mágico menor."
      },
      {
        "level": 3,
        "name": "Actuación de creación",
        "text": "Acción: creás un objeto no mágico (hasta de cierto valor) con la forma de tu música. Dura hasta que termine tu concentración."
      },
      {
        "level": 6,
        "name": "Animar actuación",
        "text": "Podés dar vida a un objeto creado como una criatura animada con ataques y ayuda en combate. Se recupera con descanso largo."
      },
      {
        "level": 14,
        "name": "Crescendo creativo",
        "text": "Tu Actuación de creación puede producir más objetos a la vez, de mayor tamaño y valor."
      }
    ],
    "elocuencia": [
      {
        "level": 3,
        "name": "Elocuencia suprema",
        "text": "Tu música y tus palabras seducen: tus conjuros de encantamiento imponen desventaja en las salvaciones de sus objetivos."
      },
      {
        "level": 3,
        "name": "Palabras de persuasión",
        "text": "Sumás tu bonificador de Carisma a pruebas de Persuasión y Engaño para convencer o distraer a otros."
      },
      {
        "level": 6,
        "name": "Capacidad de inspiración",
        "text": "Ganás dos usos más de Inspiración bárdica por descanso. Además, podés aprender un conjuro de encantamiento adicional."
      },
      {
        "level": 14,
        "name": "Pericia absoluta",
        "text": "Una vez por descanso corto puede lograr un efecto sobre una criatura: la forzás a revelar sus intenciones o a obedecer una orden breve."
      }
    ],
    "archihada": [
      {
        "level": 1,
        "name": "Lista de conjuros ampliada",
        "text": "Podés elegir conjuros de hada (como Fuego feérico, Dormir, Calmar emociones o Polimorfar) además de la lista de brujo."
      },
      {
        "level": 1,
        "name": "Pasos feéricos",
        "text": "Reacción: te teletransportás hasta 30 pies cuando te impactan o fallan un ataque contra vos. Usos según tu Carisma por descanso largo."
      },
      {
        "level": 6,
        "name": "Presencia del feérico",
        "text": "Acción: asustás o hechizás a criaturas cercanas con una presencia sobrenatural. Una vez por descanso corto o largo."
      },
      {
        "level": 10,
        "name": "Escape en la niebla",
        "text": "Cuando recibís daño, desaparecés en una nube de niebla y reaparecés lejos sin gastar acción."
      },
      {
        "level": 14,
        "name": "Escudo del feérico",
        "text": "Podés lanzar Resguardo a los aliados y hechizos de protección sin gastar espacio una vez por descanso."
      }
    ],
    "gran-antiguo": [
      {
        "level": 1,
        "name": "Lista de conjuros ampliada",
        "text": "Podés elegir conjuros de mente y dominación (como Risa horrible de Tasha, Detectar pensamientos o Dominar bestia) además de tu lista de brujo."
      },
      {
        "level": 1,
        "name": "Mente despierta",
        "text": "Podés comunicarte telepáticamente con una criatura a 30 pies que veas, sin importar su idioma."
      },
      {
        "level": 6,
        "name": "Barrera entrópica",
        "text": "Reacción: cuando fallás un ataque, o un enemigo falla uno contra vos, podés darle la vuelta a la situación: él sufre desventaja y vos ganás ventaja."
      },
      {
        "level": 10,
        "name": "Escudo de pensamientos",
        "text": "Tus pensamientos no pueden ser leídos a menos que lo permitas y ganás resistencia al daño psíquico, devolviéndolo al atacante."
      },
      {
        "level": 14,
        "name": "Crear esclavo",
        "text": "Acción: hechizás a una criatura humanoide que domines y la mantenés como esclavo mental. Una vez por descanso largo."
      }
    ],
    "celestial": [
      {
        "level": 1,
        "name": "Lista de conjuros ampliada",
        "text": "Podés elegir conjuros de sanación y luz (como Curar heridas, Restauración menor o Luz del día) además de la lista de brujo."
      },
      {
        "level": 1,
        "name": "Luz curativa",
        "text": "Acción adicional: curás a una criatura que veas usando una reserva de dados de d6 según tu nivel. Se recupera con descanso largo."
      },
      {
        "level": 6,
        "name": "Alma radiante",
        "text": "Ganás resistencia al daño radiante y sumás tu Carisma al daño radiante o de fuego de tus conjuros."
      },
      {
        "level": 10,
        "name": "Resistencia celestial",
        "text": "Al terminar un descanso corto o largo, vos y hasta cinco aliados ganáis PG temporales."
      },
      {
        "level": 14,
        "name": "Venganza abrasadora",
        "text": "Cuando vos o un aliado cae a 0 PG podés lanzar un destello radiante que hiere a los enemigos y levanta al caído."
      }
    ],
    "hexblade": [
      {
        "level": 1,
        "name": "Lista de conjuros ampliada",
        "text": "Podés elegir conjuros marciales (como Escudo, Cólera ardiente o Marca punitiva) además de la lista de brujo."
      },
      {
        "level": 1,
        "name": "Maldición del hexblade",
        "text": "Acción adicional: maldecís a un objetivo. Sumás tu bonificador de competencia al daño, tus críticos mejoran y recuperás PG si muere."
      },
      {
        "level": 1,
        "name": "Guerrero del hexblade",
        "text": "Ganás competencia con armadura media, escudos y armas marciales. Podés usar Carisma para atacar con un arma de pacto."
      },
      {
        "level": 6,
        "name": "Espectro maldito",
        "text": "Cuando matás a una humanoide con la maldición, su espíritu se levanta como espectro aliado con tus rasgos."
      },
      {
        "level": 10,
        "name": "Armadura de hexblade",
        "text": "Si usás un escudo o una armadura que te dé la maldición de hexblade, ganás un bonificador a tu CA y a tus ataques."
      },
      {
        "level": 14,
        "name": "Maestro de las maldiciones",
        "text": "Podés extender tu maldición a un segundo objetivo cercano y volver al combate tras la muerte del primero."
      }
    ],
    "genio": [
      {
        "level": 1,
        "name": "Lista de conjuros ampliada",
        "text": "Podés elegir conjuros según el tipo de genio (agua, aire, fuego o tierra) además de la lista de brujo, incluyendo Deseo limitado."
      },
      {
        "level": 1,
        "name": "Vaso del genio",
        "text": "Recibís un recipiente mágico en el que podés refugiarte una hora y desde el que ganás beneficios; también te da un canalizador y un lugar de descanso."
      },
      {
        "level": 6,
        "name": "Furia elemental",
        "text": "Una vez por turno infligís daño adicional del tipo de tu genio al impactar con un ataque o conjuro."
      },
      {
        "level": 10,
        "name": "Huida del genio",
        "text": "Acción adicional: tus movimientos se vuelven fluidos como los de un genio y te teletransportás, volás o te fundís según tu tipo."
      },
      {
        "level": 14,
        "name": "Deseo limitado",
        "text": "Una vez por descanso largo podés pedir a tu patrón que cumpla un deseo menor, con la magia limitada de un genio."
      }
    ],
    "insondable": [
      {
        "level": 1,
        "name": "Lista de conjuros ampliada",
        "text": "Podés elegir conjuros marinos y de tormenta (como Ola atronadora, Crear o destruir agua o Tentáculos negros de Evard) además de la lista de brujo."
      },
      {
        "level": 1,
        "name": "Tentáculo de las profundidades",
        "text": "Acción adicional: creás un tentáculo mágico que ataca a una criatura, le inflige daño frío y reduce su velocidad."
      },
      {
        "level": 1,
        "name": "Don del mar",
        "text": "Ganás velocidad de nado de 40 pies y podés respirar bajo el agua."
      },
      {
        "level": 6,
        "name": "Oráculo oceánico",
        "text": "Ganás resistencia al daño frío y una reacción que protege a aliados cercanos."
      },
      {
        "level": 10,
        "name": "Mente abisal",
        "text": "Conseguís resistir los efectos que te harían perder el control, ganando ventaja en salvaciones contra miedo."
      },
      {
        "level": 14,
        "name": "Aliento del abismo",
        "text": "Podés hacer que tus tentáculos agarren y arrastren a las criaturas cercanas hacia las profundidades."
      }
    ],
    "conocimiento": [
      {
        "level": 1,
        "name": "Bendiciones del conocimiento",
        "text": "Aprendés dos idiomas a tu elección y ganás competencia en dos habilidades de Inteligencia (Arcanos, Historia, Naturaleza o Religión) con pericia."
      },
      {
        "level": 2,
        "name": "Canalizar divinidad: Conocimiento de las eras",
        "text": "Acción: ganás competencia en una habilidad o herramienta durante 10 minutos como si tu deidad te la enseñara."
      },
      {
        "level": 6,
        "name": "Canalizar divinidad: Leer pensamientos",
        "text": "Acción: leés los pensamientos superficiales de una criatura y podés sugerirle una acción como el conjuro Sugestión."
      },
      {
        "level": 8,
        "name": "Lanzamiento de conjuros potente",
        "text": "Sumás tu modificador de Sabiduría al daño de tus trucos de clérigo."
      },
      {
        "level": 17,
        "name": "Visiones del pasado",
        "text": "Podés lanzar visiones del pasado de un objeto o lugar que toques, viendo eventos de las últimas horas o días."
      }
    ],
    "engano": [
      {
        "level": 1,
        "name": "Bendición del embaucador",
        "text": "Acción: tocás a una criatura voluntaria y le das ventaja en pruebas de Sigilo durante 1 hora. Se mantiene hasta que lo cambies."
      },
      {
        "level": 2,
        "name": "Canalizar divinidad: Invocar duplicado",
        "text": "Acción: creás una ilusión que imita tu aspecto durante 1 minuto. Podés lanzar conjuros desde ella y ganás ventaja en ataques cuerpo a cuerpo cuando ambos estén cerca de un enemigo."
      },
      {
        "level": 6,
        "name": "Canalizar divinidad: Capa de sombras",
        "text": "Acción: te volvés invisible hasta el final de tu próximo turno."
      },
      {
        "level": 8,
        "name": "Golpe divino",
        "text": "Una vez por turno, infligís 1d8 de daño de veneno adicional con un ataque con arma (2d8 en nivel 14)."
      },
      {
        "level": 17,
        "name": "Duplicado mejorado",
        "text": "Tu duplicado de engaño puede crear hasta cuatro ilusiones y actuar en múltiples lugares al mismo tiempo."
      }
    ],
    "guerra": [
      {
        "level": 1,
        "name": "Competencias adicionales",
        "text": "Ganás competencia con armas marciales y armadura pesada."
      },
      {
        "level": 1,
        "name": "Sacerdote de la guerra",
        "text": "Cuando usás la acción Atacar, podés hacer un ataque con arma como acción adicional. Usos según tu Sabiduría por descanso largo."
      },
      {
        "level": 2,
        "name": "Canalizar divinidad: Ataque dirigido",
        "text": "Cuando atacás, ganás un bonificador de +10 a la tirada de ataque."
      },
      {
        "level": 6,
        "name": "Canalizar divinidad: Bendición del dios de la guerra",
        "text": "Reacción: un aliado a 30 pies gana un bonificador +10 a un ataque."
      },
      {
        "level": 8,
        "name": "Golpe divino",
        "text": "Una vez por turno, infligís 1d8 de daño adicional del tipo del arma al impactar (2d8 en nivel 14)."
      },
      {
        "level": 17,
        "name": "Avatar de guerra",
        "text": "Ganás resistencia al daño contundente, cortante y perforante de armas no mágicas."
      }
    ],
    "luz": [
      {
        "level": 1,
        "name": "Fulgor protector",
        "text": "Reacción: cuando una criatura te ataca, imponés desventaja en esa tirada. Usos según tu Sabiduría por descanso largo."
      },
      {
        "level": 1,
        "name": "Truco adicional",
        "text": "Aprendés el truco Luz si no lo conocías, y Llama sagrada como truco de clérigo adicional."
      },
      {
        "level": 2,
        "name": "Canalizar divinidad: Fulgor del amanecer",
        "text": "Acción: liberás luz radiante que disipa la oscuridad mágica y daña a las criaturas hostiles cercanas."
      },
      {
        "level": 6,
        "name": "Fulgor mejorado",
        "text": "Tu Fulgor protector protege también a aliados cercanos contra ataques."
      },
      {
        "level": 8,
        "name": "Lanzamiento de conjuros potente",
        "text": "Sumás tu modificador de Sabiduría al daño de tus trucos de clérigo."
      },
      {
        "level": 17,
        "name": "Corona de luz",
        "text": "Acción: emitís luz solar a 60 pies durante 1 minuto; tus enemigos en ella tienen desventaja en salvaciones contra tus conjuros de fuego y radiante."
      }
    ],
    "naturaleza": [
      {
        "level": 1,
        "name": "Acólito de la naturaleza",
        "text": "Aprendés un truco de druida y ganás competencia en una habilidad (Trato con animales, Naturaleza o Supervivencia)."
      },
      {
        "level": 1,
        "name": "Competencia con armadura pesada",
        "text": "Ganás competencia con armadura pesada."
      },
      {
        "level": 2,
        "name": "Canalizar divinidad: Encantar animales y plantas",
        "text": "Acción: tus palabras hechizan a bestias y plantas cercanas que fallen una salvación."
      },
      {
        "level": 6,
        "name": "Amortiguar elementos",
        "text": "Reacción: concedés a un aliado resistencia al daño de ácido, frío, fuego, relámpago o trueno."
      },
      {
        "level": 8,
        "name": "Golpe divino",
        "text": "Una vez por turno, infligís 1d8 de daño de frío, fuego o relámpago adicional con un ataque con arma (2d8 en nivel 14)."
      },
      {
        "level": 17,
        "name": "Maestro de la naturaleza",
        "text": "Podés controlar a bestias y plantas hechizadas con una orden simple como acción adicional."
      }
    ],
    "tempestad": [
      {
        "level": 1,
        "name": "Competencias adicionales",
        "text": "Ganás competencia con armas marciales y armadura pesada."
      },
      {
        "level": 1,
        "name": "Ira del tormento",
        "text": "Reacción: cuando un enemigo te impacta, le infligís 2d8 de daño de relámpago o trueno si falla una salvación de Destreza. Usos según tu Sabiduría."
      },
      {
        "level": 2,
        "name": "Canalizar divinidad: Ira destructiva",
        "text": "Cuando infligís daño de relámpago o trueno, lo maximizás en lugar de tirarlo."
      },
      {
        "level": 6,
        "name": "Golpe de trueno",
        "text": "Cuando infligís daño de relámpago, podés empujar a una criatura Grande o menor hasta 10 pies."
      },
      {
        "level": 8,
        "name": "Golpe divino",
        "text": "Una vez por turno, infligís 1d8 de daño de trueno adicional con un ataque con arma (2d8 en nivel 14)."
      },
      {
        "level": 17,
        "name": "Hijo de la tormenta",
        "text": "Ganás velocidad de vuelo igual a tu velocidad a pie al aire libre."
      }
    ],
    "forja": [
      {
        "level": 1,
        "name": "Competencias adicionales",
        "text": "Ganás competencia con armadura pesada y con herramientas de herrero."
      },
      {
        "level": 1,
        "name": "Bendición de la forja",
        "text": "Al terminar un descanso largo, imbuís un arma o armadura no mágica con +1 al ataque/daño o a la CA."
      },
      {
        "level": 2,
        "name": "Canalizar divinidad: Bendición del artesano",
        "text": "Con una hora de trabajo creás un objeto de metal de calidad mágica con tu poder divino."
      },
      {
        "level": 6,
        "name": "Alma de la forja",
        "text": "Ganás resistencia al daño de fuego y +1 a tu CA mientras llevás armadura pesada."
      },
      {
        "level": 8,
        "name": "Golpe divino",
        "text": "Una vez por turno, infligís 1d8 de daño de fuego adicional con un ataque con arma (2d8 en nivel 14)."
      },
      {
        "level": 17,
        "name": "Santo de la forja y el fuego",
        "text": "Ganás inmunidad al fuego y resistencia al daño de armas no mágicas mientras llevés armadura pesada."
      }
    ],
    "tumba": [
      {
        "level": 1,
        "name": "Círculo de mortalidad",
        "text": "Cuando curás a una criatura a 0 PG, tirás el máximo de los dados de curación. Además aprendés el truco Toque necrótico."
      },
      {
        "level": 1,
        "name": "Ojos de la tumba",
        "text": "Acción: percibís dónde hay muertos vivientes a 60 pies durante 1 minuto. Usos según tu Sabiduría por descanso largo."
      },
      {
        "level": 2,
        "name": "Canalizar divinidad: Camino a la tumba",
        "text": "Acción: maldecís a una criatura; el próximo ataque contra ella impacta con ventaja y le inflige daño adicional."
      },
      {
        "level": 6,
        "name": "Centinela en el umbral de la muerte",
        "text": "Cuando una criatura a 30 pies hace un ataque crítico, podés reaccionar y convertirlo en impacto normal."
      },
      {
        "level": 8,
        "name": "Golpe divino",
        "text": "Una vez por turno, infligís 1d8 de daño necrótico adicional con un ataque con arma (2d8 en nivel 14)."
      },
      {
        "level": 17,
        "name": "Guardián de las almas",
        "text": "Cuando una criatura cercana muere, podés recuperar PG a vos o a otro aliado."
      }
    ],
    "crepusculo": [
      {
        "level": 1,
        "name": "Competencias adicionales",
        "text": "Ganás competencia con armas marciales y armadura pesada."
      },
      {
        "level": 1,
        "name": "Ojos de la noche",
        "text": "Ganás visión en la oscuridad a 300 pies y podés compartir ese don con tus aliados durante una hora."
      },
      {
        "level": 1,
        "name": "Bendición vigilante",
        "text": "Acción: un aliado gana +10 a su iniciativa hasta su siguiente iniciativa."
      },
      {
        "level": 2,
        "name": "Canalizar divinidad: Santuario crepuscular",
        "text": "Acción: una esfera de crepúsculo da PG temporales y cuenta como fin de ciertos efectos sobre tus aliados."
      },
      {
        "level": 6,
        "name": "Pasos de la noche",
        "text": "Acción adicional: volás a tu velocidad en la oscuridad o la penumbra durante 1 minuto."
      },
      {
        "level": 17,
        "name": "Manto crepuscular",
        "text": "El crepúsculo te rodea: tus aliados cercanos son protegidos de ataques de criaturas sin un manto similar."
      }
    ],
    "orden": [
      {
        "level": 1,
        "name": "Competencias adicionales",
        "text": "Ganás competencia con armadura pesada y competencia en Intimidación o Persuasión."
      },
      {
        "level": 1,
        "name": "Voz de la autoridad",
        "text": "Cuando lanzás un conjuro sobre un aliado, ese aliado puede atacar como reacción con ventaja."
      },
      {
        "level": 2,
        "name": "Canalizar divinidad: Orden de lealtad",
        "text": "Acción: tus aliados cercanos y vos podéis atacar o moverse como parte de una orden de obediencia divina."
      },
      {
        "level": 6,
        "name": "Embate disciplinado",
        "text": "Cuando impactás con un ataque con arma, podés infligir daño psíquico y forzar al enemigo a ser empujado."
      },
      {
        "level": 8,
        "name": "Golpe divino",
        "text": "Una vez por turno, infligís 1d8 de daño del arma adicional (2d8 en nivel 14)."
      },
      {
        "level": 17,
        "name": "Ira del orden",
        "text": "Acción: durante 1 minuto, quienes te rodean sufren desventaja en ataques y quedan ahuyentados al fallar una salvación."
      }
    ],
    "paz": [
      {
        "level": 1,
        "name": "Implemento de paz",
        "text": "Ganás un vínculo con aliados cercanos que te permite reducir daño o ayudarles con sus pruebas mediante una reacción."
      },
      {
        "level": 2,
        "name": "Canalizar divinidad: Equilibrio de paz",
        "text": "Acción: curás a aliados cercanos y reducís el daño que reciben mientras sean pacíficos."
      },
      {
        "level": 6,
        "name": "Vínculo protector",
        "text": "Reacción: cuando un aliado vinculado recibe daño, vos lo compartís o lo reducís con un vínculo mágico."
      },
      {
        "level": 8,
        "name": "Aliento de paz",
        "text": "Una vez por turno, al impactar con un ataque, ganás más PG temporales cuando alguien duda en pelear."
      },
      {
        "level": 17,
        "name": "Expansión del vínculo",
        "text": "Tu vínculo con aliados se vuelve más fuerte: pueden teletransportarse a tu lado a voluntad."
      }
    ],
    "luna": [
      {
        "level": 2,
        "name": "Forma salvaje de combate",
        "text": "Podés usar Forma salvaje como acción adicional y transformarte en bestias más fuertes (VD 1 desde nivel 2)."
      },
      {
        "level": 2,
        "name": "Pasos primigenios",
        "text": "Mientras estás en forma de bestia, tus ataques cuentan como mágicos para superar resistencias y ganás más movimiento."
      },
      {
        "level": 6,
        "name": "Ataque primigenio",
        "text": "Tus ataques naturales cuentan como mágicos para superar resistencias."
      },
      {
        "level": 10,
        "name": "Forma salvaje elemental",
        "text": "Gastás dos usos de Forma salvaje para tomar la forma de un elemental (aire, agua, fuego o tierra)."
      },
      {
        "level": 14,
        "name": "Mil formas",
        "text": "Podés lanzar Alterar el propio aspecto a voluntad, cambiando tu apariencia sin costo."
      }
    ],
    "suenos": [
      {
        "level": 2,
        "name": "Equilibrio del Crepúsculo",
        "text": "Acción adicional: curás o das PG temporales a una criatura con la magia de los sueños, usando una reserva de dados."
      },
      {
        "level": 2,
        "name": "Heraldo de las Hadas",
        "text": "Podés lanzar Ver lo invisible, Dormir y Hablar con animales, y te rodeás de una niebla feérica."
      },
      {
        "level": 6,
        "name": "Sendero oculto",
        "text": "Acción: te teletransportás a ti o a un aliado hasta 30 pies. Usos según tu Sabiduría por descanso largo."
      },
      {
        "level": 10,
        "name": "Paso de ensueño",
        "text": "Cuando estás en la oscuridad o la penumbra, puedes pasar de un lugar a otro como un sueño."
      },
      {
        "level": 14,
        "name": "Caminar por los sueños",
        "text": "Al terminar un descanso largo, podés lanzar Sueño sin gastar espacio y dar a un aliado una visión de la noche."
      }
    ],
    "pastor": [
      {
        "level": 2,
        "name": "Hablar con las bestias",
        "text": "Aprendés Hablar con los animales como ritual y obtenés un espíritu totémico que fortalece a tus aliados."
      },
      {
        "level": 2,
        "name": "Espíritu totémico",
        "text": "Acción adicional: invocás un espíritu (oso, halcón o unicornio) que da un beneficio a todos los aliados a 30 pies."
      },
      {
        "level": 6,
        "name": "Espíritu poderoso",
        "text": "Tus bestias y aliados cercanos ganan más PG, ataques mágicos y una mayor defensa contra el daño."
      },
      {
        "level": 10,
        "name": "Espíritu protector",
        "text": "Cuando un aliado a 30 pies cae a 0 PG, tu espíritu lo cura y lo protege."
      },
      {
        "level": 14,
        "name": "Invocación fiel",
        "text": "Si te dejan fuera de combate, tus aliados bestias aparecen para protegerte y se activan automáticamente."
      }
    ],
    "esporas": [
      {
        "level": 2,
        "name": "Conjuros del círculo",
        "text": "Siempre tenés preparados conjuros ligados a los hongos y la descomposición según tu nivel, como Rayo enfermizo y Mancha de colores."
      },
      {
        "level": 2,
        "name": "Halo de esporas",
        "text": "Reacción: cuando una criatura se acerca a 10 pies, le infligís daño necrótico si falla una salvación de Constitución."
      },
      {
        "level": 2,
        "name": "Entidad simbiótica",
        "text": "Acción: ganás PG temporales y tus ataques de Halo de esporas infligen más daño mientras dure."
      },
      {
        "level": 6,
        "name": "Infestación fúngica",
        "text": "Cuando matás a una bestia o humanoide con tu halo, su cadáver se levanta como un zombi de hongos temporal."
      },
      {
        "level": 10,
        "name": "Cuerpo propagador",
        "text": "Cuando usás tu Halo de esporas, ganás más daño o área según el hongo que cultivás."
      },
      {
        "level": 14,
        "name": "Extensión fúngica",
        "text": "Tus conjuros de hongos y esporas ganan alcance y poder. Los hongos pueden extenderse para controlar a criaturas."
      }
    ],
    "estrellas": [
      {
        "level": 2,
        "name": "Mapa estelar",
        "text": "Aprendés el truco Guía y siempre tenés preparado Rayo guiado. Podés lanzar Rayo guiado sin gastar espacio varias veces por descanso largo."
      },
      {
        "level": 2,
        "name": "Forma estrellada",
        "text": "Acción adicional: tomás una constelación (arquero, cáliz o dragón) que te da un beneficio: ataque a distancia, curación o concentración sin perder el conjuro."
      },
      {
        "level": 6,
        "name": "Presagio cósmico",
        "text": "Al terminar un descanso largo, tirás un d20 por cada presagio y los usas como suerte o desgracia para ti o para otros."
      },
      {
        "level": 10,
        "name": "Estrellas fugaces",
        "text": "Tus constelaciones brillan más: el dragón sin penalización, el arquero con más daño y el cáliz con más curación."
      },
      {
        "level": 14,
        "name": "Estrella radiante",
        "text": "Tomás la forma de una estrella mientras dura tu forma estrellada y ganás resistencia a varios tipos de daño."
      }
    ],
    "fuego-salvaje": [
      {
        "level": 2,
        "name": "Conjuros del círculo",
        "text": "Siempre tenés preparados conjuros de fuego y renovación según tu nivel, como Manos ardientes y Curar heridas."
      },
      {
        "level": 2,
        "name": "Invocar espíritu de fuego salvaje",
        "text": "Acción: gastás un uso de Forma salvaje para invocar a un espíritu de fuego que lucha a tu lado y puede teletransportarse."
      },
      {
        "level": 6,
        "name": "Llamas reforzantes",
        "text": "Cuando lanzás un conjuro de fuego o curación a través del espíritu, el efecto crece y cura o daña más."
      },
      {
        "level": 10,
        "name": "Llamas de respuesta",
        "text": "Cuando tu espíritu cae a 0 PG, explota y daña a los enemigos cercanos, aliados cercanos se curan."
      },
      {
        "level": 14,
        "name": "Renacer en llamas",
        "text": "Cuando caés a 0 PG, podés gastar tu espíritu para renacer de las llamas con parte de tus PG."
      }
    ],
    "senor-bestias": [
      {
        "level": 3,
        "name": "Compañero del explorador",
        "text": "Ganás un compañero animal (bestia de VD 1/4 o menor) que obedece tus órdenes y gana tus bonificadores de competencia."
      },
      {
        "level": 7,
        "name": "Entrenamiento excepcional",
        "text": "Con una acción adicional ordenás a tu compañero Correr, Destrabarse, Esquivar o Ayudar."
      },
      {
        "level": 11,
        "name": "Furia bestial",
        "text": "Tu compañero puede atacar dos veces cuando usa la acción Atacar."
      },
      {
        "level": 15,
        "name": "Compartir conjuros",
        "text": "Cuando lanzás un conjuro sobre vos, podés afectar también a tu compañero si está cerca."
      }
    ],
    "caminante": [
      {
        "level": 3,
        "name": "Magia del caminante",
        "text": "Aprendés Alarma, Cuerda o Ayuda y otros conjuros del explorador del horizonte, que siempre tenés preparados."
      },
      {
        "level": 3,
        "name": "Ataque detector",
        "text": "Una vez por turno, al impactar con un ataque, causás daño de fuerza adicional y detectás a criaturas de otros planos."
      },
      {
        "level": 7,
        "name": "Paso del caminante",
        "text": "Podés lanzar Paso brumoso o saltar a otra posición cercana sin gastar espacio varias veces por descanso largo."
      },
      {
        "level": 11,
        "name": "Esquiva distante",
        "text": "Cuando un ataque te falla, ganás un movimiento libre para alejarte sin provocar ataques de oportunidad."
      },
      {
        "level": 15,
        "name": "Esquiva espectral",
        "text": "Reacción: cuando una criatura te ataca, te teletransportás o te hacés intangible y evitás todo daño del ataque."
      }
    ],
    "cazador-monstruos": [
      {
        "level": 3,
        "name": "Magia del cazador de monstruos",
        "text": "Siempre tenés preparados conjuros contra criaturas sobrenaturales, como Protección contra el bien y el mal."
      },
      {
        "level": 3,
        "name": "Conocimiento del cazador",
        "text": "Ganás competencia en una habilidad (Arcanos, Historia o Naturaleza) y descubrís vulnerabilidades de tus presas."
      },
      {
        "level": 7,
        "name": "Defensa mental",
        "text": "Ganás competencia en las salvaciones de Sabiduría y podés repetir salvaciones contra efectos mentales."
      },
      {
        "level": 11,
        "name": "Sentidos del cazador",
        "text": "Cuando una criatura te hace daño, tu próximo ataque tiene ventaja y no puede ser repetido."
      },
      {
        "level": 15,
        "name": "Contraataque sobrenatural",
        "text": "Reacción: cuando un enemigo te ataca, hacés un ataque cuerpo a cuerpo contra él con ventaja."
      }
    ],
    "acechador": [
      {
        "level": 3,
        "name": "Magia del acechador",
        "text": "Siempre tenés preparados conjuros de sombra como Disfrazarse o Invisibilidad según tu nivel."
      },
      {
        "level": 3,
        "name": "Emboscador",
        "text": "Sumás tu Sabiduría a tu iniciativa y en el primer turno ganás un ataque adicional con más daño."
      },
      {
        "level": 7,
        "name": "Escape de la bruma",
        "text": "Cuando un enemigo te impacta, podés desaparecer en una nube de bruma y moverte sin provocar ataques."
      },
      {
        "level": 11,
        "name": "Golpe de sorpresa",
        "text": "Cuando un ataque tuyo golpea a una criatura sorprendida, infligís daño adicional y no puede reaccionar."
      },
      {
        "level": 15,
        "name": "Resistente a la oscuridad",
        "text": "Ganás resistencia al daño psíquico y, bajo la oscuridad, tus ataques tienen ventaja."
      }
    ],
    "guardian-feerico": [
      {
        "level": 3,
        "name": "Magia del guardián feérico",
        "text": "Siempre tenés preparados conjuros feéricos (como Fuego feérico o Paso brumoso) según tu nivel."
      },
      {
        "level": 3,
        "name": "Golpe de miedo",
        "text": "Cuando impactás con un ataque, podés infligir daño psíquico y dejar asustado al objetivo."
      },
      {
        "level": 7,
        "name": "Paso brumoso",
        "text": "Cuando recibís un ataque, te teletransportás 30 pies hasta un espacio libre. Usos según tu modificador de Sabiduría."
      },
      {
        "level": 11,
        "name": "Bruma feérica",
        "text": "Acción adicional: cubrís el campo con niebla; las criaturas hostiles tienen desventaja al atacar a tus aliados."
      },
      {
        "level": 15,
        "name": "Destello cegador",
        "text": "Una vez por descanso corto, tu ataque deslumbra con luz de hada y deja cegado al objetivo."
      }
    ],
    "enjambre": [
      {
        "level": 3,
        "name": "Magia del enjambre",
        "text": "Siempre tenés preparados conjuros de enjambre (como Aliento de la serpiente o Enredar) según tu nivel."
      },
      {
        "level": 3,
        "name": "Enjambre agrupado",
        "text": "Cuando impactás con un ataque, el enjambre inflige daño extra, mueve al objetivo o te desplaza."
      },
      {
        "level": 7,
        "name": "Cuerpo de enjambre",
        "text": "Ganás resistencia al daño contundente, cortante y perforante de armas no mágicas mientras tu enjambre te rodea."
      },
      {
        "level": 11,
        "name": "Cuerpo liviano",
        "text": "Tu enjambre te permite volar a tu velocidad de caminata o disolverte en una nube de insectos para esquivar."
      },
      {
        "level": 15,
        "name": "Cuerpos protectores",
        "text": "Cuando alguien te daña, el enjambre reduce el daño a la mitad y desorienta al atacante."
      }
    ],
    "maestro-batalla": [
      {
        "level": 3,
        "name": "Superioridad en combate",
        "text": "Obtenés dados de superioridad (d8) y maniobras que te dan control sobre el combate: empujar, desarmar, provocar o instruir a aliados."
      },
      {
        "level": 3,
        "name": "Estudiante de la guerra",
        "text": "Ganás competencia con un tipo de herramientas de artesano a tu elección."
      },
      {
        "level": 7,
        "name": "Conoce a tu enemigo",
        "text": "Con 1 minuto de observación aprendés capacidades de combate de otra criatura y cómo comparan con las tuyas."
      },
      {
        "level": 10,
        "name": "Superioridad mejorada",
        "text": "Tus dados de superioridad pasan a d10 y ganás más dados y maniobras."
      },
      {
        "level": 15,
        "name": "Implacable",
        "text": "Al tirar iniciativa, si no te quedan dados de superioridad, recuperás uno."
      }
    ],
    "caballero-sobrenatural": [
      {
        "level": 3,
        "name": "Lanzamiento de conjuros",
        "text": "Aprendés conjuros de mago (sobre todo de abjuración y evocación) y los lanzás con Inteligencia."
      },
      {
        "level": 3,
        "name": "Vínculo con el arma",
        "text": "Ritual de una hora para vincular un arma a vos: no pueden desarmarte y la invocás a tu mano como acción adicional."
      },
      {
        "level": 7,
        "name": "Magia de guerra",
        "text": "Después de lanzar un truco con tu acción, podés hacer un ataque con arma como acción adicional."
      },
      {
        "level": 10,
        "name": "Golpe sobrenatural",
        "text": "Cuando impactás con un arma, el objetivo tiene desventaja en su siguiente salvación contra uno de tus conjuros."
      },
      {
        "level": 15,
        "name": "Carga arcana",
        "text": "Cuando usás tu Oleada de acción, también te teletransportás hasta 30 pies a un espacio libre."
      }
    ],
    "arquero-arcano": [
      {
        "level": 3,
        "name": "Conocimiento del arquero arcano",
        "text": "Aprendés los trucos Prestidigitación o Druidismo y ganás competencia en Arcanos o Naturaleza."
      },
      {
        "level": 3,
        "name": "Disparo arcano",
        "text": "Elegís dos opciones de disparo arcano (agarrar, aturdidor, debilitante, empujón, perforante, seductor, buscador o de sombra) y las usás con arco una vez por descanso corto o largo."
      },
      {
        "level": 7,
        "name": "Disparo curvo",
        "text": "Cuando fallás con un ataque de Disparo arcano, podés redirigirlo hacia otro objetivo cercano."
      },
      {
        "level": 10,
        "name": "Disparo versátil",
        "text": "Ganás una opción adicional de Disparo arcano y la usás con más frecuencia."
      },
      {
        "level": 15,
        "name": "Disparo supremo",
        "text": "Tus disparos arcanos infligen daño adicional que sube con tu nivel."
      }
    ],
    "caballero": [
      {
        "level": 3,
        "name": "Competencia en habilidades",
        "text": "Ganás competencia en una habilidad: Historia, Perspicacia, Interpretación o Persuasión, o aprendés un idioma."
      },
      {
        "level": 3,
        "name": "Nacido para el mando",
        "text": "Podés dirigir la batalla: una vez por descanso corto ordenás a un aliado atacar o moverse como reacción."
      },
      {
        "level": 7,
        "name": "Rasgo del señor",
        "text": "Ganás un rasgo de caballero relacionado con tu liderazgo, como un rango o un estandarte."
      },
      {
        "level": 10,
        "name": "Golpe de ruptura",
        "text": "Cuando impactás con un ataque, podés dar una orden a un aliado que ataca con ventaja."
      },
      {
        "level": 15,
        "name": "Llamada al orden",
        "text": "Cuando un aliado a 30 pies falla una salvación contra miedo o encantamiento, podés repetirla."
      }
    ],
    "samurai": [
      {
        "level": 3,
        "name": "Espíritu de lucha",
        "text": "Acción adicional: ganás ventaja en tus ataques con arma hasta el final del turno y PG temporales. Usos limitados por descanso largo."
      },
      {
        "level": 3,
        "name": "Competencia adicional",
        "text": "Ganás competencia en una habilidad (Historia, Perspicacia, Interpretación o Persuasión) o aprendés un idioma."
      },
      {
        "level": 7,
        "name": "Cortesano elegante",
        "text": "Sumás tu modificador de Sabiduría a las pruebas de Persuasión y ganás competencia en salvaciones de Sabiduría."
      },
      {
        "level": 10,
        "name": "Resistencia incansable",
        "text": "Cuando tirás iniciativa y no te quedan usos de Espíritu de lucha, recuperás uno."
      },
      {
        "level": 15,
        "name": "Golpe de rápido",
        "text": "Cuando usás la acción Atacar, podés renunciar a la ventaja para hacer un ataque adicional con el arma."
      },
      {
        "level": 18,
        "name": "Fuerte hasta el final",
        "text": "Si caés a 0 PG no morís: podés actuar de nuevo hasta que termine tu espíritu de lucha."
      }
    ],
    "psiquico": [
      {
        "level": 3,
        "name": "Poder psiónico",
        "text": "Ganás una reserva de dados psiónicos y poderes: Golpe psiónico, Barrera protectora y Fuerza telecinética."
      },
      {
        "level": 3,
        "name": "Reserva de dados psiónicos",
        "text": "Tenés dados psiónicos (d6, luego d8 y d10) que se recuperan en descansos; los gastás en tus poderes mentales."
      },
      {
        "level": 7,
        "name": "Adepto telequinético",
        "text": "Ganás Salto telequinético y Empuje telecinético, para moverte y desplazar a otros con la mente."
      },
      {
        "level": 10,
        "name": "Maestro guardián",
        "text": "Con Barrera protectora podés proteger a aliados cercanos y reducir daño de varios ataques."
      },
      {
        "level": 15,
        "name": "Maestro psiónico",
        "text": "Ganás más poder psiónico: gastás dados para lanzar conjuros de nivel alto o curar."
      }
    ],
    "runico": [
      {
        "level": 3,
        "name": "Cantor de runas",
        "text": "Aprendés a conocer idiomas y herramientas de runas; ganás competencia con herramientas y la habilidad de escribir en idioma gigante."
      },
      {
        "level": 3,
        "name": "Poder rúnico",
        "text": "Usás una reserva de runas (nube, fuego, hielo, colina, tormenta, piedra) para reforzar tu equipo o a tus aliados."
      },
      {
        "level": 7,
        "name": "Poder rúnico mejorado",
        "text": "Tus runas son más intensas: ganás nuevas runas y mejorás el efecto de las existentes."
      },
      {
        "level": 10,
        "name": "Gigantismo",
        "text": "Acción adicional: crecés al tamaño Grande y ganás ventajas contra fuerza y daño adicional. Una vez por descanso largo."
      },
      {
        "level": 15,
        "name": "Maestría rúnica",
        "text": "Tus runas se vuelven más potentes y podés combinar varias a la vez."
      }
    ],
    "magia-salvaje": [
      {
        "level": 1,
        "name": "Oleadas de magia salvaje",
        "text": "Después de lanzar un conjuro, el DM puede pedirte tirar un d20: con un 1 se activa un efecto aleatorio de la tabla de magia salvaje."
      },
      {
        "level": 1,
        "name": "Mareas del caos",
        "text": "Una vez por descanso largo, ganás ventaja en una tirada de ataque, prueba o salvación; a cambio, el DM podrá hacerte tirar en la tabla salvaje."
      },
      {
        "level": 6,
        "name": "Doblar la suerte",
        "text": "Reacción: gastás 2 puntos de hechicería para añadir o restar 1d4 a la tirada de otra criatura que veas."
      },
      {
        "level": 14,
        "name": "Caos controlado",
        "text": "Cuando tirás en la tabla de magia salvaje, podés tirar dos veces y elegir el resultado que prefieras."
      },
      {
        "level": 18,
        "name": "Bombardeo de hechizos",
        "text": "Cuando tirás el máximo en daño de un conjuro, podés volver a tirar ese dado y sumar el nuevo resultado."
      }
    ],
    "alma-divina": [
      {
        "level": 1,
        "name": "Magia divina",
        "text": "Podés elegir conjuros de clérigo como si fueran de hechicero, además de recibir un conjuro de afinidad según tu alineamiento."
      },
      {
        "level": 1,
        "name": "Favorecido por los dioses",
        "text": "Si fallás una salvación o un ataque, podés sumar 2d4 al resultado. Una vez por descanso corto o largo."
      },
      {
        "level": 6,
        "name": "Curación empoderada",
        "text": "Cuando vos o un aliado cercano tira dados de curación, gastás 1 punto de hechicería para volver a tirarlos."
      },
      {
        "level": 14,
        "name": "Alas angelicales",
        "text": "Acción adicional: te surgen alas de celestial y ganás velocidad de vuelo de 30 pies hasta que las descartes."
      },
      {
        "level": 18,
        "name": "Recuperación sobrenatural",
        "text": "Cuando estás por debajo de la mitad de tus PG, recuperás la mitad de tus PG máximos. Una vez por descanso largo."
      }
    ],
    "magia-sombras": [
      {
        "level": 1,
        "name": "Ojo del oscuro",
        "text": "Ganás visión en la oscuridad (120 pies) y siempre tenés preparado el conjuro Oscuridad, que podés lanzar con puntos de hechicería."
      },
      {
        "level": 1,
        "name": "Fortaleza del oscuro",
        "text": "Cuando caés a 0 PG y no es un impacto crítico, quedás en 1 PG en su lugar. Se recupera con descanso largo."
      },
      {
        "level": 6,
        "name": "Sabueso de mal presagio",
        "text": "Acción adicional: gastás 3 puntos de hechicería para invocar a un sabueso espectral que persigue y ataca a un enemigo."
      },
      {
        "level": 14,
        "name": "Caminar por las sombras",
        "text": "Mientras estás en penumbra u oscuridad, te teletransportás hasta 120 pies a otro lugar oscuro."
      },
      {
        "level": 18,
        "name": "Forma de las sombras",
        "text": "Acción: tomás una forma sombría y ganás resistencia al daño de todos los tipos salvo radiante."
      }
    ],
    "tormenta-h": [
      {
        "level": 1,
        "name": "Magia de la tormenta",
        "text": "Cuando lanzás un conjuro de nivel 1 o superior, podés volar 10 pies sin provocar ataques de oportunidad. Hablás el idioma primordial (auran)."
      },
      {
        "level": 6,
        "name": "Corazón de la tormenta",
        "text": "Ganás resistencia al daño de trueno y relámpago y, al lanzar un conjuro, infligís daño a las criaturas cercanas."
      },
      {
        "level": 6,
        "name": "Guía de la tormenta",
        "text": "Podés controlar el clima en tu entorno o hacerlo no te moleste, con efectos menores sobre la lluvia y el viento."
      },
      {
        "level": 14,
        "name": "Furia de la tormenta",
        "text": "Reacción: cuando un enemigo cercano te impacta, lo golpeás con un relámpago y lo empujás. Usos según tu Carisma por descanso largo."
      },
      {
        "level": 18,
        "name": "Alma de la tormenta",
        "text": "Ganás inmunidad al daño de trueno y relámpago y velocidad de vuelo de 60 pies."
      }
    ],
    "mente-aberrante": [
      {
        "level": 1,
        "name": "Habla psiónica",
        "text": "Podés comunicarte telepáticamente con cualquier criatura a 30 pies que entienda un idioma, sin importar cuál."
      },
      {
        "level": 1,
        "name": "Conjuros psiónicos",
        "text": "Tu mente es la fuente de tu magia: siempre tenés preparados conjuros como Brazos de Hadar o Detectar pensamientos."
      },
      {
        "level": 6,
        "name": "Defensas psiónicas",
        "text": "Ganás resistencia al daño psíquico y ventaja en las salvaciones contra hechizar y asustar."
      },
      {
        "level": 14,
        "name": "Revelación en carne",
        "text": "Acción adicional: tu cuerpo se transforma. Ganás beneficios como volar, nadar o moverte por espacios muy estrechos."
      },
      {
        "level": 18,
        "name": "Implosión de disonancia",
        "text": "Acción: liberás una onda de energía psíquica que daña y aturde a las criaturas cercanas. Una vez por descanso largo."
      }
    ],
    "alma-mecanica": [
      {
        "level": 1,
        "name": "Magia de la mecánica",
        "text": "Siempre tenés preparados conjuros de orden y protección como Alarma y Protección contra el bien y el mal."
      },
      {
        "level": 1,
        "name": "Restaurar equilibrio",
        "text": "Reacción: cuando una criatura a 60 pies hace una tirada con ventaja o desventaja, anulás ese efecto. Usos según tu Carisma."
      },
      {
        "level": 6,
        "name": "Baluarte de la ley",
        "text": "Acción: gastás puntos de hechicería para crear una protección que da absorber daño a vos o a un aliado."
      },
      {
        "level": 14,
        "name": "Trance del orden",
        "text": "Acción adicional: durante 1 minuto, los ataques contra vos no pueden tener ventaja y tus tiradas pasan a valer al menos 10."
      },
      {
        "level": 18,
        "name": "Legión mecánica",
        "text": "Acción: invocás a Módulos que combaten por vos. Una vez por descanso largo."
      }
    ],
    "abjuracion": [
      {
        "level": 2,
        "name": "Erudito de abjuración",
        "text": "Copiar un conjuro de abjuración a tu libro te cuesta la mitad de oro y tiempo."
      },
      {
        "level": 2,
        "name": "Protección arcana",
        "text": "Cuando lanzás un conjuro de abjuración, creás una barrera mágica con PG igual a tu nivel de mago + tu Inteligencia que absorbe daño."
      },
      {
        "level": 6,
        "name": "Protección proyectada",
        "text": "Cuando una criatura a 30 pies recibe daño, podés usar tu protección arcana para absorberlo."
      },
      {
        "level": 10,
        "name": "Abjuración mejorada",
        "text": "Cuando lanzás un conjuro de contraconjuro o disipar magia, sumás tu bonificador de competencia a la prueba de característica."
      },
      {
        "level": 14,
        "name": "Resistencia a conjuros",
        "text": "Ganás ventaja en salvaciones contra conjuros y resistencia al daño de conjuros."
      }
    ],
    "adivinacion": [
      {
        "level": 2,
        "name": "Erudito de adivinación",
        "text": "Copiar un conjuro de adivinación a tu libro te cuesta la mitad de oro y tiempo."
      },
      {
        "level": 2,
        "name": "Portento",
        "text": "Al terminar un descanso largo tirás dos d20 y guardás los resultados. Podés sustituir cualquier tirada tuya o ajena por uno de esos valores."
      },
      {
        "level": 6,
        "name": "Adivinación experta",
        "text": "Cuando lanzás un conjuro de adivinación de nivel 2 o superior, recuperás un espacio de menor nivel."
      },
      {
        "level": 10,
        "name": "El tercer ojo",
        "text": "Acción: ganás un beneficio hasta que descanses: visión en la oscuridad, ver lo invisible, ver el Plano Etéreo o comprender idiomas."
      },
      {
        "level": 14,
        "name": "Gran portento",
        "text": "Ahora tirás tres d20 para Portento en lugar de dos."
      }
    ],
    "conjuracion": [
      {
        "level": 2,
        "name": "Erudito de conjuración",
        "text": "Copiar un conjuro de conjuración a tu libro te cuesta la mitad de oro y tiempo."
      },
      {
        "level": 2,
        "name": "Conjuración menor",
        "text": "Acción: creás un objeto no mágico (hasta 3 pies de lado y 10 libras) que dura una hora."
      },
      {
        "level": 6,
        "name": "Transposición benigna",
        "text": "Acción: te teletransportás hasta 30 pies o intercambiás lugar con una criatura voluntaria. Se recupera con descanso largo o al lanzar un conjuro de conjuración."
      },
      {
        "level": 10,
        "name": "Conjuración concentrada",
        "text": "Cuando mantenés la concentración en un conjuro de conjuración, esa concentración no se rompe por daño."
      },
      {
        "level": 14,
        "name": "Criaturas duraderas",
        "text": "Las criaturas que invocás con conjuros de conjuración ganan PG adicionales."
      }
    ],
    "encantamiento": [
      {
        "level": 2,
        "name": "Erudito de encantamiento",
        "text": "Copiar un conjuro de encantamiento a tu libro te cuesta la mitad de oro y tiempo."
      },
      {
        "level": 2,
        "name": "Mirada hipnótica",
        "text": "Acción: hipnotizás a una criatura a 5 pies; queda hechizada e incapacitada hasta el final de tu próximo turno. Se recupera con descanso largo."
      },
      {
        "level": 6,
        "name": "Encantamiento instintivo",
        "text": "Reacción: cuando una criatura te ataca, la forzás a elegir otro objetivo con una salvación de Sabiduría."
      },
      {
        "level": 10,
        "name": "Encantamiento dividido",
        "text": "Cuando lanzás un conjuro de encantamiento de nivel 1 a 5 que afecte a una sola criatura, podés afectar a otra más."
      },
      {
        "level": 14,
        "name": "Alterar recuerdos",
        "text": "Cuando hechizás a una criatura con un conjuro de encantamiento, podés hacer que olvide que fue hechizada."
      }
    ],
    "ilusion": [
      {
        "level": 2,
        "name": "Erudito de ilusión",
        "text": "Copiar un conjuro de ilusión a tu libro te cuesta la mitad de oro y tiempo."
      },
      {
        "level": 2,
        "name": "Ilusión menor mejorada",
        "text": "Aprendés el truco Ilusión menor. Si ya lo conocés, aprendés otro truco de mago. Podés crear imágenes y sonidos a la vez."
      },
      {
        "level": 6,
        "name": "Ilusiones maleables",
        "text": "Cuando lanzás un conjuro de ilusión con duración de 1 minuto o más, podés cambiar su naturaleza como acción."
      },
      {
        "level": 10,
        "name": "Yo ilusorio",
        "text": "Reacción: cuando una criatura te ataca, interponés un doble ilusorio y el ataque falla. Se recupera con descanso corto o largo."
      },
      {
        "level": 14,
        "name": "Realidad ilusoria",
        "text": "Cuando lanzás un conjuro de ilusión, podés hacer real un objeto no mágico del conjuro durante 1 minuto."
      }
    ],
    "nigromancia": [
      {
        "level": 2,
        "name": "Erudito de nigromancia",
        "text": "Copiar un conjuro de nigromancia a tu libro te cuesta la mitad de oro y tiempo."
      },
      {
        "level": 2,
        "name": "Cosecha lúgubre",
        "text": "Cuando matás con un conjuro de nivel 1 o superior, recuperás PG igual al doble (o triple si es de nigromancia) del nivel del conjuro."
      },
      {
        "level": 6,
        "name": "Siervos no muertos",
        "text": "Aprendés Animar a los muertos. Los muertos vivientes que levantás tienen más PG y daño."
      },
      {
        "level": 10,
        "name": "Inmunidad a lo no muerto",
        "text": "Ganás resistencia al daño necrótico y tus PG máximos no pueden reducirse."
      },
      {
        "level": 14,
        "name": "Dominar a los no muertos",
        "text": "Acción: controlás a un muerto viviente: debe superar una salvación o queda bajo tu mando."
      }
    ],
    "transmutacion": [
      {
        "level": 2,
        "name": "Erudito de transmutación",
        "text": "Copiar un conjuro de transmutación a tu libro te cuesta la mitad de oro y tiempo."
      },
      {
        "level": 2,
        "name": "Alquimista menor",
        "text": "Con 10 minutos de trabajo podés transformar un material (madera, piedra, hierro, cobre o plata) en otro del mismo volumen."
      },
      {
        "level": 6,
        "name": "Piedra del transmutador",
        "text": "Con 8 horas creás una piedra con un beneficio (visión en la oscuridad, velocidad, resistencia o competencia en Constitución)."
      },
      {
        "level": 10,
        "name": "Cambiaformas",
        "text": "Aprendés el conjuro Polimorfar y podés lanzarlo sobre vos mismo sin gastar espacio, solo a una bestia de VD 1 o menor."
      },
      {
        "level": 14,
        "name": "Maestro transmutador",
        "text": "Acción: consumís tu piedra del transmutador para curar, revivir, envejecer o transformar materiales."
      }
    ],
    "magia-guerra": [
      {
        "level": 2,
        "name": "Agudeza arcana",
        "text": "Sumás tu Inteligencia a las tiradas de iniciativa. Además ganás un bonificador a tu CA como reacción defensiva."
      },
      {
        "level": 2,
        "name": "Defensa táctica",
        "text": "Reacción: cuando fallás una salvación, ganás +2 a la tirada hasta tu próximo turno."
      },
      {
        "level": 6,
        "name": "Poder de la voluntad",
        "text": "Reacción: cuando fallás una salvación de Sabiduría, la repetís. Una vez por descanso corto."
      },
      {
        "level": 10,
        "name": "Magia de la reserva",
        "text": "Podés cambiar un espacio de conjuro de un nivel a otro, o recuperar un conjuro gastado al hacer un truco."
      },
      {
        "level": 14,
        "name": "Deflexión arcana",
        "text": "Reacción: cuando un ataque te impacta, ganás +2 de CA; a cambio quedás exhausto de conjuros."
      }
    ],
    "canto-espada": [
      {
        "level": 2,
        "name": "Entrenamiento en combate",
        "text": "Ganás competencia con armadura ligera y con una arma de una mano a tu elección. Usás tu arma como canalizador de conjuros."
      },
      {
        "level": 2,
        "name": "Canción de la espada",
        "text": "Acción adicional: durante 1 minuto ganás +CA, velocidad, ventaja en pruebas de concentración y +Inteligencia a la CA mientras uses una arma. Usos según tu bonificador de competencia."
      },
      {
        "level": 6,
        "name": "Ataque adicional",
        "text": "Podés atacar dos veces en vez de una cuando usás la acción Atacar. Podés lanzar un truco en lugar de uno de esos ataques."
      },
      {
        "level": 10,
        "name": "Canción de la defensa",
        "text": "Cuando recibís daño durante tu Canción de la espada, podés gastar un espacio de conjuro para reducirlo."
      },
      {
        "level": 14,
        "name": "Canción de la victoria",
        "text": "Mientras dura tu Canción de la espada, sumás tu Inteligencia al daño de tus ataques cuerpo a cuerpo."
      }
    ],
    "escribas": [
      {
        "level": 2,
        "name": "Pluma maravillosa",
        "text": "Con 10 minutos de trabajo creás una pluma mágica que sirve como canalizador y escribe conjuros sin coste material."
      },
      {
        "level": 2,
        "name": "Copista",
        "text": "Podés copiar conjuros a tu libro más rápido y barato, y transformar espacios gastados en conjuros del libro."
      },
      {
        "level": 6,
        "name": "Mente del archivo",
        "text": "Ganás conocimiento instantáneo: podés intercambiar conjuros preparados con otros del libro como acción adicional."
      },
      {
        "level": 10,
        "name": "Maestría del estudioso",
        "text": "Una vez por descanso corto, podés leer un conjuro de un pergamino o libro ajeno y lanzarlo."
      },
      {
        "level": 14,
        "name": "Maestro de los glifos",
        "text": "Podés grabar glifos arcanos que se activan cuando alguien se acerca y lanzan conjuros que vos elijas."
      }
    ],
    "sombra": [
      {
        "level": 3,
        "name": "Artes de las sombras",
        "text": "Gastás 2 puntos de ki para lanzar Oscuridad, Visión en la oscuridad, Pasar sin dejar rastro o Silencio sin componentes."
      },
      {
        "level": 6,
        "name": "Paso de sombras",
        "text": "Acción adicional: te teletransportás hasta 60 pies entre zonas de penumbra u oscuridad. Tras eso, tenés ventaja en tu primer ataque cuerpo a cuerpo."
      },
      {
        "level": 11,
        "name": "Manto de sombras",
        "text": "Acción: si estás en penumbra u oscuridad, te volvés invisible hasta que ataques, lances un conjuro o ilumines el lugar."
      },
      {
        "level": 17,
        "name": "Oportunista",
        "text": "Reacción: cuando una criatura a 5 pies es impactada por un aliado, hacés un ataque cuerpo a cuerpo contra ella."
      }
    ],
    "cuatro-elementos": [
      {
        "level": 3,
        "name": "Disciplinas elementales",
        "text": "Aprendés Sintonía elemental y una disciplina elemental. Gastás puntos de ki para lanzar conjuros elementales (Manos ardientes, Ola atronadora, etc.)."
      },
      {
        "level": 6,
        "name": "Disciplinas adicionales",
        "text": "Aprendés una disciplina elemental adicional (Aliento de la tormenta, Puño de la tormenta, etc.)."
      },
      {
        "level": 11,
        "name": "Disciplinas adicionales",
        "text": "Aprendés otra disciplina y mejoras tus capacidades elementales."
      },
      {
        "level": 17,
        "name": "Disciplinas supremas",
        "text": "Aprendés la última disciplina y alcanzás el máximo dominio sobre los cuatro elementos."
      }
    ],
    "alma-solar": [
      {
        "level": 3,
        "name": "Rayo radiante",
        "text": "Aprendés Llama sagrada y una acción adicional para disparar un rayo solar con tu ki."
      },
      {
        "level": 3,
        "name": "Arco de fuego",
        "text": "Acción: gastás ki para lanzar un ataque a distancia con un rayo radiante de 30 pies."
      },
      {
        "level": 6,
        "name": "Estallido de fuego",
        "text": "Acción: gastás ki para hacer explotar una esfera de luz radiante; las criaturas cercanas deben superar una salvación."
      },
      {
        "level": 11,
        "name": "Escudo solar",
        "text": "Reacción: cuando recibís un ataque cuerpo a cuerpo, el atacante sufre daño radiante por el calor que desprendés."
      },
      {
        "level": 17,
        "name": "Aura solar",
        "text": "Acción adicional: emitís luz brillante y radiante durante 1 minuto; las criaturas cercanas sufren daño radiante cada turno."
      }
    ],
    "misericordia": [
      {
        "level": 3,
        "name": "Implementos de misericordia",
        "text": "Ganás competencia en Perspicacia y Medicina, y una máscara que podés usar para ocultarte o transmitir emociones."
      },
      {
        "level": 3,
        "name": "Mano de curación",
        "text": "Cuando usás Ráfaga de golpes, podés gastar un ataque para curar a una criatura con ki en lugar de dañarla."
      },
      {
        "level": 3,
        "name": "Mano de daño",
        "text": "Cuando impactás con Ráfaga de golpes, podés infligir daño necrótico adicional."
      },
      {
        "level": 6,
        "name": "Toque físico",
        "text": "Tu mano de curación elimina enfermedades, maldiciones y estados, y tu mano de daño puede envenenar o cegar al objetivo."
      },
      {
        "level": 11,
        "name": "Ráfaga de curación y daño",
        "text": "Cuando usás Ráfaga de golpes, podés curar o dañar sin gastar ki extra y con efectos más fuertes."
      },
      {
        "level": 17,
        "name": "Mano de la misericordia final",
        "text": "Acción: revivís a una criatura muerta hace menos de 24 horas gastando ki. Una vez por descanso largo."
      }
    ],
    "yo-astral": [
      {
        "level": 3,
        "name": "Brazos del yo astral",
        "text": "Acción adicional: invocás brazos astrales espectrales que atacan con Sabiduría y alcanzan 10 pies, además de ayudar a defender."
      },
      {
        "level": 6,
        "name": "Visaje del yo astral",
        "text": "Acción adicional: aparece un rostro astral que te da visión en la oscuridad, ventaja contra miedo o te permite hablar con voz amplificada."
      },
      {
        "level": 11,
        "name": "Cuerpo del yo astral",
        "text": "Cuando invocás brazos y visaje al mismo tiempo, ganás beneficios adicionales de defensa y una reacción de resistencia."
      },
      {
        "level": 17,
        "name": "Despertar del yo astral",
        "text": "Acción: tu forma astral se completa; ganás +2 a la CA, brazos adicionales y un ataque extra con tus brazos astrales."
      }
    ],
    "antiguos": [
      {
        "level": 3,
        "name": "Conjuros del juramento",
        "text": "Siempre tenés preparados conjuros de naturaleza y luz, como Golpe de trampa o Paso brumoso."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Ira de la naturaleza",
        "text": "Acción: enredás a una criatura con enredaderas espectrales. Si falla una salvación, queda apresada."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Expulsar a los infieles",
        "text": "Acción: feéricos e infernales cercanos que te oigan deben superar una salvación de Sabiduría o quedan ahuyentados."
      },
      {
        "level": 7,
        "name": "Aura de guardia",
        "text": "Vos y los aliados a 10 pies ganáis resistencia al daño de conjuros mientras estés consciente. El alcance sube a 30 pies en nivel 18."
      },
      {
        "level": 15,
        "name": "Centinela inmortal",
        "text": "Cuando caés a 0 PG y no morís al instante, quedás en 1 PG. Una vez por descanso largo. No envejecés de forma natural."
      },
      {
        "level": 20,
        "name": "Campeón ancestral",
        "text": "Acción: tu forma se transforma en la de un campeón ancestral durante 1 minuto: resistís el daño, tus conjuros más rápidos y recuperás PG cada turno."
      }
    ],
    "venganza": [
      {
        "level": 3,
        "name": "Conjuros del juramento",
        "text": "Siempre tenés preparados conjuros de venganza y cacería, como Marca del cazador y Zancada brumosa."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Abjurar enemigo",
        "text": "Acción: asustás a una criatura (o a varias, si no es infernal ni muerto viviente) con tu presencia divina durante 1 minuto."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Voto de enemistad",
        "text": "Acción adicional: elegís una criatura a 10 pies y obtenés ventaja en ataques contra ella durante 1 minuto."
      },
      {
        "level": 7,
        "name": "Vengador implacable",
        "text": "Cuando impactás con un ataque de oportunidad, podés mover hasta tu velocidad sin provocar otro ataque."
      },
      {
        "level": 15,
        "name": "Alma de venganza",
        "text": "Cuando una criatura bajo tu Voto de enemistad hace un ataque, podés reaccionar con un ataque cuerpo a cuerpo."
      },
      {
        "level": 20,
        "name": "Ángel vengador",
        "text": "Acción: durante 1 hora tomás forma de ángel vengador: aura de miedo, alas y volás con ventaja en ataques."
      }
    ],
    "corona": [
      {
        "level": 3,
        "name": "Conjuros del juramento",
        "text": "Siempre tenés preparados conjuros de autoridad y protección, como Orden imperiosa y Vínculo protector."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Desafío del campeón",
        "text": "Acción: elegís criaturas a 30 pies; no pueden alejarse de vos sin superar una salvación de Sabiduría."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Turno del Fiel",
        "text": "Acción: ordenás a un aliado actuar con ventaja en sus ataques hasta tu siguiente turno."
      },
      {
        "level": 7,
        "name": "Defensa divina",
        "text": "Reacción: cuando un aliado cercano recibe daño, lo reducís con tus PG. Podés aumentar tu resistencia."
      },
      {
        "level": 15,
        "name": "Sed de sangre",
        "text": "Cuando impactás, ganás PG temporales y velocidad adicional hasta el final de tu turno."
      },
      {
        "level": 20,
        "name": "Campeón de la corona",
        "text": "Acción: durante 1 minuto tus ataques cuerpo a cuerpo infligen daño radiante adicional y los aliados que te vean ganan ventaja en salvaciones de miedo."
      }
    ],
    "conquista": [
      {
        "level": 3,
        "name": "Conjuros del juramento",
        "text": "Siempre tenés preparados conjuros de dominio y miedo, como Orden imperiosa y Brazos de Hadar."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Presencia conquistadora",
        "text": "Acción: criaturas cercanas deben superar una salvación de Sabiduría o quedan asustadas y velocidad reducida."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Golpe guiado",
        "text": "Acción: durante 1 minuto ganás +10 a un ataque cuando lo declarás antes de tirar."
      },
      {
        "level": 7,
        "name": "Aura de conquista",
        "text": "Cuando una criatura asustada empieza su turno a 10 pies, sufre daño psíquico y su velocidad es 0."
      },
      {
        "level": 15,
        "name": "Desprecio por la derrota",
        "text": "Cuando un enemigo asustado cae a 0 PG, infligís daño psíquico a otro enemigo cercano."
      },
      {
        "level": 20,
        "name": "Invencible conquistador",
        "text": "Acción: durante 1 minuto ganás resistencia a todo el daño y tus ataques cuerpo a cuerpo son críticos con 19 o 20."
      }
    ],
    "redencion": [
      {
        "level": 3,
        "name": "Conjuros del juramento",
        "text": "Siempre tenés preparados conjuros de paz y defensa, como Santuario y Aliviar a una criatura."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Aliento de paz",
        "text": "Acción: durante 1 minuto emitís un aura de paz; criaturas cercanas no pueden atacar a otro si fallan una salvación."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Emisario de paz",
        "text": "Acción adicional: ganás ventaja en pruebas de Persuasión y tus palabras son más creíbles durante 10 minutos."
      },
      {
        "level": 7,
        "name": "Aura del guardián",
        "text": "Reacción: cuando una criatura a 10 pies recibe daño, el daño se transfiere a vos con resistencia."
      },
      {
        "level": 15,
        "name": "Espíritu protector",
        "text": "Al comienzo de tu turno, si estás por debajo de la mitad de tus PG, recuperás PG."
      },
      {
        "level": 20,
        "name": "Emisario de la redención",
        "text": "Aura permanente de 30 pies: tus aliados ganan resistencia al daño de criaturas hostiles y los enemigos sufren parte del daño que causan."
      }
    ],
    "gloria": [
      {
        "level": 3,
        "name": "Conjuros del juramento",
        "text": "Siempre tenés preparados conjuros de heroísmo, como Heroísmo y Aumentar/Reducir."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Atleta sin igual",
        "text": "Acción adicional: durante 10 minutos ganás ventaja en pruebas de Atletismo y Acrobacias y duplicás tu salto."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Golpe inspirador",
        "text": "Cuando atacás con un arma, podés dar PG temporales a aliados cercanos."
      },
      {
        "level": 7,
        "name": "Aura de vivacidad",
        "text": "Tu velocidad aumenta 10 pies y la de los aliados a 10 pies cerca de vos. El alcance crece a 30 pies en nivel 18."
      },
      {
        "level": 15,
        "name": "Defensa gloriosa",
        "text": "Reacción: cuando una criatura te ataca, reducís el daño y devolvés daño radiante al atacante."
      },
      {
        "level": 20,
        "name": "Leyenda viviente",
        "text": "Acción adicional: durante 1 minuto ganás ventaja en salvaciones y tus ataques fallidos se convierten en impactos una vez."
      }
    ],
    "vigilantes": [
      {
        "level": 3,
        "name": "Conjuros del juramento",
        "text": "Siempre tenés preparados conjuros de protección contra amenazas extraplanares, como Escudo de fe y Resguardo."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Atención del vigilante",
        "text": "Durante 10 minutos, vos y tus aliados ganan +INT a la iniciativa y una ventaja contra sorpresas."
      },
      {
        "level": 3,
        "name": "Canalizar divinidad: Vigilia contra criaturas",
        "text": "Acción: expulsás a las criaturas de otros planos de tu zona con una salvación de Carisma."
      },
      {
        "level": 7,
        "name": "Escudo contra extraplanares",
        "text": "Reacción: tus conjuros de protección también afectan a criaturas cercanas; ganás resistencia al daño de seres de otros planos."
      },
      {
        "level": 15,
        "name": "Golpe del vigilante",
        "text": "Cuando impactás a una criatura de otro plano, infligís daño adicional y la devolvés a su plano si falla una salvación."
      },
      {
        "level": 20,
        "name": "Alma del vigilante",
        "text": "Acción: durante 1 minuto emitís un aura de luz que protege a tus aliados de criaturas de otros planos."
      }
    ],
    "asesino": [
      {
        "level": 3,
        "name": "Bonificación de competencia",
        "text": "Ganás competencia con el kit de disfraz y el kit de envenenador."
      },
      {
        "level": 3,
        "name": "Asesinar",
        "text": "Tenés ventaja en ataques contra criaturas que aún no actuaron en el combate. Además, cualquier impacto contra una criatura sorprendida es un golpe crítico."
      },
      {
        "level": 9,
        "name": "Experto en infiltración",
        "text": "Con 7 días y 25 po, creás una identidad falsa con documentos y conexiones. Podés imitar la voz o la escritura de otra persona."
      },
      {
        "level": 13,
        "name": "Impostor",
        "text": "Imitás el habla, la escritura y los modales de otra persona tras estudiarla 3 horas, con gran precisión."
      },
      {
        "level": 17,
        "name": "Golpe mortal",
        "text": "Cuando atacás a una criatura sorprendida, esta debe superar una salvación de Constitución o recibe daño doble de tu ataque."
      }
    ],
    "embaucador-arcano": [
      {
        "level": 3,
        "name": "Lanzamiento de conjuros",
        "text": "Aprendés conjuros de mago (sobre todo de encantamiento e ilusión) y los lanzás con Inteligencia."
      },
      {
        "level": 3,
        "name": "Mano de mago mejorada",
        "text": "Tu Mano de mago es invisible y podés usarla para robar, abrir cerraduras o usar herramientas."
      },
      {
        "level": 9,
        "name": "Emboscada mágica",
        "text": "Si estás escondido cuando lanzás un conjuro, el objetivo tiene desventaja en su salvación."
      },
      {
        "level": 13,
        "name": "Embaucador versátil",
        "text": "Acción adicional: tu Mano de mago distrae a un enemigo y te da ventaja contra él."
      },
      {
        "level": 17,
        "name": "Ladrón de conjuros",
        "text": "Reacción: cuando una criatura te lanza un conjuro, lo robás y la criatura no puede lanzarlo. Podés lanzarlo hasta ocho horas después."
      }
    ],
    "mente-maestra": [
      {
        "level": 3,
        "name": "Maestro de la intriga",
        "text": "Ganás competencia en kit de disfraz, juegos de naipes y dos idiomas. Imitás acentos y modales de forma convincente."
      },
      {
        "level": 3,
        "name": "Maestro de las tácticas",
        "text": "Podés usar la acción Ayudar como acción adicional y desde una distancia de 30 pies."
      },
      {
        "level": 9,
        "name": "Perspicacia para los pensamientos",
        "text": "Con una conversación breve, podés conocer los sentimientos y pensamientos superficiales de otra criatura."
      },
      {
        "level": 13,
        "name": "Engaño sin falla",
        "text": "Cuando engañás a alguien, la criatura no percibe el engaño y no puede obtener información de tus palabras."
      },
      {
        "level": 17,
        "name": "Alma de la maestría",
        "text": "Si fallás una tirada de ataque o prueba, la tratás como un 10."
      }
    ],
    "explorador-p": [
      {
        "level": 3,
        "name": "Brazo del explorador",
        "text": "Ganás Atletismo y Supervivencia con expertise y movimiento sobre terreno difícil como si nada."
      },
      {
        "level": 3,
        "name": "Salto ágil",
        "text": "Cuando usás la acción Correr, tu salto aumenta y podés destrabarte con una acción adicional."
      },
      {
        "level": 9,
        "name": "Emboscada sin igual",
        "text": "Con ventaja en la iniciativa, ganás un ataque adicional en el primer turno con daño furtivo."
      },
      {
        "level": 13,
        "name": "Rapidez de pies",
        "text": "Cuando no usás armadura pesada, tu velocidad de caminata aumenta 10 pies."
      },
      {
        "level": 17,
        "name": "Golpe sorpresa",
        "text": "Cuando atacás a una criatura que no te vio, tus ataques furtivos infligen dados adicionales."
      }
    ],
    "espadachin": [
      {
        "level": 3,
        "name": "Esgrima",
        "text": "Ganás Persuasión e Interpretación con expertise y ventaja con un arma sutil."
      },
      {
        "level": 3,
        "name": "Aplomo audaz",
        "text": "Sumás tu bonificador de Carisma a las tiradas de iniciativa y podés moverte sin provocar ataques de oportunidad cuando atacás."
      },
      {
        "level": 9,
        "name": "Panache",
        "text": "Acción: provocás o encantás a una criatura con tu elegancia y fanfarronería. Cuando la atacás, ganás un bonificador."
      },
      {
        "level": 13,
        "name": "Maniobra elegante",
        "text": "Acción adicional: ganás ventaja en ataques con una criatura que te vea y que no sea hostil hacia otro."
      },
      {
        "level": 17,
        "name": "Maestro del duelo",
        "text": "Cuando fallás un ataque, podés repetirlo una vez. Se recupera con descanso corto o largo."
      }
    ],
    "fantasma": [
      {
        "level": 3,
        "name": "Susurros de los muertos",
        "text": "Al terminar un descanso, ganás competencia en una habilidad o herramienta como si un fantasma te la enseñara."
      },
      {
        "level": 3,
        "name": "Tirada de los muertos",
        "text": "Cuando tirás un ataque o prueba, podés usar dados del pasado para volver a tirar con resultados guardados."
      },
      {
        "level": 9,
        "name": "Fichas fantasma",
        "text": "Ganás una ficha de fantasma que podés usar para recuperar vitalidad o repetir tiradas, con un costo."
      },
      {
        "level": 13,
        "name": "Llama fantasma",
        "text": "Tu Ataque furtivo puede infligir daño necrótico adicional y terminar un efecto sobre vos."
      },
      {
        "level": 17,
        "name": "Silencio fantasma",
        "text": "Acción: te volvés incorpóreo hasta tu próximo turno y atravesás criaturas y objetos."
      }
    ],
    "hoja-alma": [
      {
        "level": 3,
        "name": "Cuchillas psíquicas",
        "text": "Ganás cuchillas psíquicas: armas de energía mental que podés usar con acción adicional para atacar con daño psíquico."
      },
      {
        "level": 3,
        "name": "Dados psiónicos",
        "text": "Tenés una reserva de dados psiónicos que gastás para potenciar tus cuchillas y poderes mentales."
      },
      {
        "level": 9,
        "name": "Velo del alma",
        "text": "Acción: te volvés invisible y silencioso durante 1 hora; el efecto se rompe al atacar."
      },
      {
        "level": 13,
        "name": "Teletransporte psíquico",
        "text": "Acción adicional: te teletransportás hasta 30 pies a un espacio visible gastando un dado psiónico."
      },
      {
        "level": 17,
        "name": "Rasgar la mente",
        "text": "Cuando impactás con una cuchilla psíquica, el objetivo debe superar una salvación o queda aturdido."
      }
    ],
    "kensei": [
      {
        "level": 3,
        "name": "Senda del kensei",
        "text": "Elegís un arma cuerpo a cuerpo y una a distancia (sin propiedad pesada ni especial) como armas kensei: cuentan como armas de monje y ganás competencia con ellas."
      },
      {
        "level": 3,
        "name": "Parada ágil",
        "text": "Si hacés un golpe sin armas como parte de la acción Atacar con un arma kensei, ganás +2 a la CA hasta el comienzo de tu próximo turno."
      },
      {
        "level": 3,
        "name": "Disparo de kensei",
        "text": "Acción adicional: tus ataques a distancia con un arma kensei infligen 1d4 de daño adicional hasta el final del turno."
      },
      {
        "level": 3,
        "name": "Camino del pincel",
        "text": "Ganás competencia con herramientas de caligrafía o de pintor."
      },
      {
        "level": 6,
        "name": "Uno con la espada",
        "text": "Tus ataques con armas kensei cuentan como mágicos. Además, una vez por turno al impactar, podés gastar 1 ki para infligir daño adicional igual a tu dado de Artes marciales."
      },
      {
        "level": 11,
        "name": "Afilar la hoja",
        "text": "Acción adicional: gastás hasta 3 ki para dar a un arma kensei un bonificador al ataque y al daño igual al ki gastado durante 1 minuto."
      },
      {
        "level": 17,
        "name": "Precisión infalible",
        "text": "Una vez por turno, si fallás un ataque con un arma de monje, podés repetir la tirada de ataque."
      }
    ],
    "maestro-borracho": [
      {
        "level": 3,
        "name": "Competencias adicionales",
        "text": "Ganás competencia en Interpretación y en las herramientas de cervecero."
      },
      {
        "level": 3,
        "name": "Técnica del borracho",
        "text": "Cuando usás Ráfaga de golpes, ganás los beneficios de Destrabarse y tu velocidad aumenta 10 pies hasta el final del turno."
      },
      {
        "level": 6,
        "name": "Tambaleo con gracia",
        "text": "Reacción: cuando un enemigo te ataca podés moverte a un espacio adyacente a él y volver a tirar el ataque contra ti con desventaja si te mueve a donde no te alcanza."
      },
      {
        "level": 11,
        "name": "Suerte del borracho",
        "text": "Cuando hacés una prueba, ataque o salvación con desventaja, podés gastar 2 ki para anular la desventaja."
      },
      {
        "level": 17,
        "name": "Frenesí embriagado",
        "text": "Con Ráfaga de golpes podés atacar a cada criatura distinta una vez, usando el mismo número de ataques que de ráfagas; no podés atacar dos veces a la misma."
      }
    ],
    "inquisitivo": [
      {
        "level": 3,
        "name": "Oído para el engaño",
        "text": "Cuando hacés una prueba de Perspicacia para saber si alguien miente, un resultado de 7 o menos en el d20 cuenta como 8."
      },
      {
        "level": 3,
        "name": "Ojo para el detalle",
        "text": "Acción adicional: hacés una prueba de Sabiduría (Percepción) para descubrir algo oculto o una de Inteligencia (Investigación) para decifrar una pista."
      },
      {
        "level": 3,
        "name": "Combate perspicaz",
        "text": "Si una criatura está a 5 pies de vos y la analizás con Perspicacia contra su Engaño, podés usar Ataque furtivo contra ella sin ventaja."
      },
      {
        "level": 9,
        "name": "Ojo firme",
        "text": "Ganás ventaja en pruebas de Percepción e Investigación si te movés a no más de la mitad de tu velocidad ese turno."
      },
      {
        "level": 13,
        "name": "Ojo infalible",
        "text": "Percibís ilusiones y criaturas transformadas: ganás visión ciega a 30 pies contra criaturas disfrazadas por magia."
      },
      {
        "level": 17,
        "name": "Ojo para la debilidad",
        "text": "Si identificás una debilidad del objetivo con Perspicacia, tu Ataque furtivo contra él inflige 3d6 de daño adicional."
      }
    ],
    "vida": [
      {
        "level": 17,
        "name": "Sanación suprema",
        "text": "Al tirar dados para curar con un conjuro o Canalizar divinidad, usás el valor máximo de cada dado en lugar de tirarlo."
      }
    ],
    "draconico": [
      {
        "level": 14,
        "name": "Alas de dragón",
        "text": "Acción adicional: te brotan alas de dragón y ganás velocidad de vuelo igual a tu velocidad. Las alas duran hasta que las descartes; no podés invocarlas con una armadura que las impida. Se vuelven a usar tras un descanso largo."
      },
      {
        "level": 18,
        "name": "Presencia dracónica",
        "text": "Acción: gastás 5 puntos de hechicería para emanar un aura de 60 pies de pavor o encanto (a tu elección) durante 1 minuto. Las criaturas hostiles deben superar una salvación de Sabiduría o quedan asustadas o hechizadas."
      }
    ],
    "infernal": [
      {
        "level": 14,
        "name": "Arrojar al infierno",
        "text": "Al impactar con un ataque, podés enviar al objetivo al Infierno: desaparece hasta el final de tu próximo turno y vuelve con 10d10 de daño psíquico si no es infernal. Una vez por descanso largo."
      }
    ],
    "berserker": [
      {
        "level": 14,
        "name": "Represalia",
        "text": "Reacción: cuando una criatura a 5 pies te hace daño, podés hacerle un ataque cuerpo a cuerpo."
      }
    ],
    "conocimiento-b": [
      {
        "level": 14,
        "name": "Pericia inigualable",
        "text": "Al hacer una prueba de característica, podés gastar una Inspiración bárdica y sumar el dado al resultado. Podés hacerlo después de tirar, pero antes de saber si triunfaste."
      }
    ],
    "tierra": [
      {
        "level": 14,
        "name": "Santuario de la naturaleza",
        "text": "Cuando una bestia o planta te ataca, debe superar una salvación de Sabiduría contra tu CD de conjuros o debe elegir otro objetivo. Si falla, pierde el ataque. Si la supera, queda inmune a este efecto durante 24 horas."
      }
    ],
    "cazador": [
      {
        "level": 15,
        "name": "Defensa superior del cazador",
        "text": "Elegís una: Evasión, Mantenerse firme contra la marea (reacción: desviás un ataque fallido contra otra criatura) o Esquivar lo inesperado (reacción: mitad de daño de un atacante que veas)."
      }
    ],
    "campeon": [
      {
        "level": 15,
        "name": "Crítico superior",
        "text": "Tus ataques con arma logran crítico con un 18, 19 o 20 en el d20."
      },
      {
        "level": 18,
        "name": "Superviviente",
        "text": "Al comienzo de cada uno de tus turnos recuperás 5 + tu modificador de Constitución en PG si tenés la mitad de tus PG o menos (y al menos 1 PG)."
      }
    ],
    "evocacion": [
      {
        "level": 10,
        "name": "Evocación potenciada",
        "text": "Sumás tu modificador de Inteligencia a una tirada de daño de cualquier conjuro de evocación de mago que lances."
      },
      {
        "level": 14,
        "name": "Sobrecanalizar",
        "text": "Al lanzar un conjuro de mago de nivel 1 a 5 que haga daño, podés hacerle el daño máximo. La primera vez no sufrís daño; cada uso posterior antes de un descanso largo te hace 2d12 de daño necrótico por nivel del conjuro (se suma por uso)."
      }
    ],
    "mano-abierta": [
      {
        "level": 11,
        "name": "Tranquilidad",
        "text": "Al final de un descanso largo ganás el efecto de santuario hasta tu próximo descanso largo. Termina si atacás o lanzás un conjuro que afecte a un enemigo."
      },
      {
        "level": 17,
        "name": "Palma vibrante",
        "text": "Al impactar con un golpe sin armas, gastás 3 ki para dejar vibraciones imperceptibles en el objetivo durante tantos días como tu nivel. Más tarde, como acción, lo matás si falla una salvación de Constitución (o hace 10d10 de daño necrótico si la supera)."
      }
    ],
    "devocion": [
      {
        "level": 15,
        "name": "Pureza de espíritu",
        "text": "Siempre estás bajo los efectos de Protección contra el bien y el mal."
      },
      {
        "level": 20,
        "name": "Halo sagrado",
        "text": "Acción: durante 1 minuto emitís luz solar a 30 pies; los enemigos en ella sufren 10 de daño radiante al comenzar su turno y tenés ventaja en salvaciones contra conjuros de infernales y muertos vivientes. Una vez por descanso largo."
      }
    ],
    "ladron": [
      {
        "level": 13,
        "name": "Usar objeto mágico",
        "text": "Ignorás los requisitos de clase, raza y nivel para usar objetos mágicos."
      },
      {
        "level": 17,
        "name": "Reflejos de ladrón",
        "text": "Hacés dos turnos en la primera ronda de cualquier combate: uno con tu iniciativa y otro con tu iniciativa −10. No podés hacerlo si estás sorprendido."
      }
    ]
  };
  for (const [id, feats] of Object.entries(BOOK_FEATURES)) {
    const sub = SUBCLASSES[id];
    if (!sub) continue;
    const have = new Set(sub.features.map((f) => f.level));
    const add = sub.features.length ? feats.filter((f) => !have.has(f.level)) : feats;
    sub.features = sub.features.concat(add).sort((a, b) => a.level - b.level);
  }
  // Subclases de la Guía del DM, Wildemount y Gloria de los gigantes, con texto propio.
  Object.assign(SUBCLASSES, {
    "muerte": {
      "id": "muerte",
      "name": "Dominio de la Muerte",
      "classKey": "Clerigo",
      "book": "dmg",
      "features": [
        {
          "level": 1,
          "name": "Conjuros de dominio",
          "text": "Siempre preparados: Falsa vida y Rayo de enfermedad; más adelante Ceguera/sordera, Rayo debilitador, Animar a los muertos, Toque vampírico, Marchitar, Guarda contra la muerte, Caparazón antivida y Nube aniquiladora. Ganás competencia con armas marciales."
        },
        {
          "level": 1,
          "name": "Segador",
          "text": "Aprendés un truco de nigromancia de cualquier lista; los de un solo objetivo pueden afectar a dos que estén a 5 pies entre sí."
        },
        {
          "level": 2,
          "name": "Canalizar: Toque de la muerte",
          "text": "Al acertar un ataque cuerpo a cuerpo, sumás daño necrótico igual a 5 + el doble de tu nivel de clérigo."
        },
        {
          "level": 6,
          "name": "Destrucción ineludible",
          "text": "Tu daño necrótico de clérigo ignora la resistencia."
        },
        {
          "level": 8,
          "name": "Golpe divino",
          "text": "Una vez por turno sumás 1d8 necrótico a un golpe con arma (2d8 a nivel 14)."
        },
        {
          "level": 17,
          "name": "Segador mejorado",
          "text": "Los conjuros de nigromancia de nivel 1 a 5 de un objetivo pueden afectar a dos."
        }
      ]
    },
    "rompejuramentos": {
      "id": "rompejuramentos",
      "name": "Rompejuramentos",
      "classKey": "Paladin",
      "book": "dmg",
      "features": [
        {
          "level": 3,
          "name": "Conjuros de juramento",
          "text": "Represalia infernal e Infligir heridas; más adelante Corona de locura, Oscuridad, Animar a los muertos, Lanzar maldición, Marchitar, Confusión, Contagio y Dominar persona."
        },
        {
          "level": 3,
          "name": "Canalizar divinidad",
          "text": "Controlar muerto viviente (obedece 24 horas) o Aspecto terrible (asusta a las criaturas que elijas a 30 pies)."
        },
        {
          "level": 7,
          "name": "Aura de odio",
          "text": "Vos y los infernales y muertos vivientes a 10 pies sumáis tu Carisma al daño cuerpo a cuerpo (30 pies a nivel 18)."
        },
        {
          "level": 15,
          "name": "Resistencia sobrenatural",
          "text": "Resistencia al daño contundente, cortante y perforante de armas no mágicas."
        },
        {
          "level": 20,
          "name": "Señor del terror",
          "text": "Durante 1 minuto te rodea una penumbra que daña a los asustados y desde la que atacan las sombras."
        }
      ]
    },
    "eco": {
      "id": "eco",
      "name": "Caballero Eco",
      "classKey": "Guerrero",
      "book": "wildemount",
      "features": [
        {
          "level": 3,
          "name": "Manifestar eco",
          "text": "Como acción adicional creás un eco tuyo (CA 14 + competencia, 1 PG) desde el que podés atacar, y podés intercambiar lugares con él."
        },
        {
          "level": 3,
          "name": "Desatar encarnación",
          "text": "Sumás un ataque desde el eco, tantas veces como tu modificador de Constitución por descanso largo."
        },
        {
          "level": 7,
          "name": "Avatar del eco",
          "text": "Ves y oís a través del eco hasta a 1.000 pies durante 10 minutos."
        },
        {
          "level": 10,
          "name": "Mártir de sombra",
          "text": "Con tu reacción interponés el eco para que reciba un ataque dirigido a otro. Una vez por descanso."
        },
        {
          "level": 15,
          "name": "Recuperar potencial",
          "text": "Cuando destruyen tu eco ganás 2d6 + Constitución PG temporales."
        },
        {
          "level": 18,
          "name": "Legión de uno",
          "text": "Podés mantener dos ecos a la vez."
        }
      ]
    },
    "cronurgia": {
      "id": "cronurgia",
      "name": "Magia Cronúrgica",
      "classKey": "Mago",
      "book": "wildemount",
      "features": [
        {
          "level": 2,
          "name": "Desplazamiento cronal",
          "text": "Con tu reacción obligás a repetir una tirada de d20 (dos veces por descanso largo)."
        },
        {
          "level": 2,
          "name": "Conciencia temporal",
          "text": "Sumás tu Inteligencia a la iniciativa."
        },
        {
          "level": 6,
          "name": "Estasis momentánea",
          "text": "Encerrás en el tiempo a una criatura Grande o menor, que queda incapacitada."
        },
        {
          "level": 10,
          "name": "Suspensión arcana",
          "text": "Guardás un conjuro de nivel 4 o menor en una cuenta para que otro lo libere."
        },
        {
          "level": 14,
          "name": "Futuro convergente",
          "text": "Decidís el resultado de una tirada; ganás un nivel de agotamiento."
        }
      ]
    },
    "graviturgia": {
      "id": "graviturgia",
      "name": "Magia Graviturgia",
      "classKey": "Mago",
      "book": "wildemount",
      "features": [
        {
          "level": 2,
          "name": "Ajustar densidad",
          "text": "Duplicás o reducís a la mitad el peso de una criatura u objeto."
        },
        {
          "level": 6,
          "name": "Pozo gravitacional",
          "text": "Tus conjuros pueden mover 5 pies a su objetivo."
        },
        {
          "level": 10,
          "name": "Atracción violenta",
          "text": "Con tu reacción sumás daño a un golpe con arma o a una caída."
        },
        {
          "level": 14,
          "name": "Horizonte de sucesos",
          "text": "Un campo gravitatorio daña y frena a los enemigos a 30 pies."
        }
      ]
    },
    "gigante": {
      "id": "gigante",
      "name": "Senda del Gigante",
      "classKey": "Barbaro",
      "book": "gigantes",
      "features": [
        {
          "level": 3,
          "name": "Poder del gigante",
          "text": "Aprendés gigante (u otro idioma) y el truco Saber druídico o Taumaturgia."
        },
        {
          "level": 3,
          "name": "Estragos del gigante",
          "text": "En furia tus armas arrojadizas suman el daño de furia, ganás 5 pies de alcance y te volvés Grande."
        },
        {
          "level": 6,
          "name": "Hendedor elemental",
          "text": "Imbuís un arma con ácido, frío, fuego, trueno o relámpago: +1d6, se puede arrojar y vuelve a tu mano."
        },
        {
          "level": 10,
          "name": "Impulso poderoso",
          "text": "Como acción adicional lanzás a una criatura Mediana o menor hasta 30 pies."
        },
        {
          "level": 14,
          "name": "Coloso demiúrgico",
          "text": "Más alcance, podés ser Enorme y el Hendedor sube a 2d6."
        }
      ]
    }
  });
  const norm = (s) => String(s || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
  const PLACEHOLDER = /^(Senda primaria|Colegio de bardo|Patrón de otro mundo|Dominio divino|Círculo druídico|Arquetipo de explorador|Arquetipo marcial|Origen hechicero|Tradición arcana|Tradición monástica|Juramento sagrado|Arquetipo de pícaro|Rasgo de .+)$/;

  /** Subclases de una clase: [{ id, name, book, srd }]. */
  function subclassesOf(classKey) {
    return Object.values(SUBCLASSES).filter((s) => s.classKey === classKey).map((s) => ({ id: s.id, name: s.name, book: s.book, srd: s.book === 'srd51', hasText: s.features.length > 0 }));
  }

  /** Rasgos de clase de los niveles 2..level, a partir de las filas de la tabla de progresión. */
  function classFeaturesUpTo(classKey, progLevels, level) {
    const texts = FEATURE_TEXT[classKey] || {};
    const out = [];
    for (let l = 2; l <= Math.min(level, progLevels.length); l++) {
      for (const raw of String(progLevels[l - 1] || '').split(' · ')) {
        const name = norm(raw);
        if (!name || PLACEHOLDER.test(name)) continue;
        if (name === 'Mejora de característica') { out.push({ level: l, name, text: MC_TEXT }); continue; }
        if (texts[name]) out.push({ level: l, name: raw.trim(), text: texts[name] });
      }
    }
    return out;
  }

  /** Rasgos de una subclase hasta cierto nivel. */
  function subclassFeaturesUpTo(subId, level) {
    return (SUBCLASSES[subId]?.features || []).filter((f) => f.level <= level);
  }

  return { MC_TEXT, FEATURE_TEXT, CHOICE, SUBCLASSES, subclassesOf, classFeaturesUpTo, subclassFeaturesUpTo };
});
