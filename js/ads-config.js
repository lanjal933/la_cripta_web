// Publicidad de La Cripta. Editá este archivo y subí el cambio; no hay que tocar las páginas.
//
// GOOGLE ADSENSE
// 1. Cuando Google apruebe el sitio, copiá tu ID de editor (empieza con ca-pub-) en client.
// 2. En AdSense > Anuncios > Por bloque de anuncios, creá los bloques y pegá cada número en bloques.
// Un hueco con su número cargado muestra el anuncio de Google.
//
// ANUNCIOS PROPIOS (se usan en los huecos sin número de Google)
//   title  texto grande (obligatorio)
//   text   una línea de detalle
//   href   a dónde lleva (https://… o una página del sitio)
//   cta    texto del botón
//   image  imagen opcional, por ejemplo 'images/anuncios/dados.jpg' (ancho ideal: 600 px)
// Los huecos de una página se reparten los anuncios sin repetir mientras alcancen.
// En la web publicada, un hueco sin nada no se ve.
// Anuncios de la casa: se ven mientras no haya bloque de Google
const DE_LA_CASA = [
  { title: 'Sumate al Discord', text: 'Ahí se arman las expediciones de La Cripta.', href: 'https://discord.gg/gsdHM8fDeB', cta: 'Entrar al Discord' },
  { title: 'Creá tu personaje', text: 'Asistente paso a paso para D&D 5e.', href: 'pages/creacion-personaje.html', cta: 'Empezar' },
  { title: 'La Cripta en Instagram', text: 'Seguí las novedades de la comunidad.', href: 'https://www.instagram.com/la_cripta_comunidad_dnd', cta: 'Ver Instagram' }
];

window.CRIPTA_ADS = {
  adsense: {
    client: 'ca-pub-3153289621679960',
    bloques: {
      banner: '',   // franjas anchas, entre secciones y al final de cada página
      sidebar: '',  // columna derecha del Inicio, arriba
      sidebar2: '', // columna derecha del Inicio, abajo
      rail: ''      // columnas a los costados en pantallas muy anchas (160 x 600)
    }
  },

  sidebar: DE_LA_CASA,
  sidebar2: DE_LA_CASA,
  banner: DE_LA_CASA,
  rail: DE_LA_CASA
};
