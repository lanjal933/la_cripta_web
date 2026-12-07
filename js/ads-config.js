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
// Cada hueco muestra uno al azar. En la web publicada, un hueco sin nada no se ve.
window.CRIPTA_ADS = {
  adsense: {
    client: '',
    bloques: {
      banner: '',   // franjas anchas, entre secciones y al final de cada página
      sidebar: '',  // columna derecha del Inicio, arriba
      sidebar2: '', // columna derecha del Inicio, abajo
      rail: ''      // columnas a los costados en pantallas muy anchas (160 x 600)
    }
  },

  sidebar: [
    {
      title: 'Tu anuncio puede ir acá',
      text: 'Tiendas de dados, ilustradores, otras mesas: escribinos en el Discord.',
      href: 'https://discord.gg/gsdHM8fDeB',
      cta: 'Escribirnos'
    }
  ],
  sidebar2: [],
  banner: [],
  rail: []
};
