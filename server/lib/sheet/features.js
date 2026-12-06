// Rasgos por nivel y subclases de La Cripta. Módulo compartido: backend (require) y navegador
// (window.CriptaFeatures). La copia de js/character/sheet/ se genera con `node server/scripts/sync-sheet.js`.
//
// Los textos de rasgos y de las subclases marcadas `book: 'srd51'` son mecánicas del SRD 5.1
// (Wizards of the Coast LLC, CC-BY-4.0), resumidas y traducidas por La Cripta. De las subclases de otros
// libros (Manual del jugador, Xanathar, Tasha) solo se registra el nombre y el libro, nunca su texto:
// un DM revisa sus rasgos. Si un admin apaga el libro, la subclase deja de poder elegirse.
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
    "features": []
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
