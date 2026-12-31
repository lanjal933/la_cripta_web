// Pantalla del modulador: micrófono, personajes, ajustes, voces propias y grabación.
// Todo el audio se procesa en el navegador; no se envía a ningún lado.
(function () {
  var V = window.CriptaVoz;
  var $ = function (id) { return document.getElementById(id); };
  var GUARDADAS = 'criptaVoces';

  var valores = V.neutros();
  var activa = 'Mi voz';
  var privadas = []; // voces de ADMIN: las entrega la API, no están en la web
  var ctx, cadena, micro, fuente, medidor, grabador, destinoGrabacion, propio;

  function propias() {
    try { return JSON.parse(localStorage.getItem(GUARDADAS)) || []; } catch (e) { return []; }
  }

  function todas() {
    return V.VOCES.concat(privadas, propias().map(function (p) { return [p.nombre, 'Voz tuya', p.valores, true]; }));
  }

  function aviso(texto, mal) {
    $('estado').textContent = texto;
    $('estado').classList.toggle('mal', !!mal);
  }

  function pintarVoces() {
    var caja = $('voces');
    caja.textContent = '';
    todas().forEach(function (voz, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = privadas.indexOf(voz) > -1 ? 'voz privada' : 'voz';
      b.setAttribute('aria-pressed', voz[0] === activa);
      var nombre = document.createElement('strong');
      nombre.textContent = voz[0];
      var detalle = document.createElement('span');
      detalle.textContent = voz[1];
      b.append(nombre, detalle);
      if (i < 10) {
        var tecla = document.createElement('kbd');
        tecla.textContent = (i + 1) % 10;
        b.append(tecla);
      }
      b.onclick = function () { elegir(voz); };
      caja.append(b);
    });
    $('borrar').hidden = !propias().some(function (p) { return p.nombre === activa; });
  }

  function pintarControles() {
    V.CONTROLES.forEach(function (c) {
      $('c-' + c[0]).value = valores[c[0]];
      $('o-' + c[0]).textContent = valores[c[0]];
    });
  }

  function aplicar() { if (cadena) cadena.ajustar(valores); }

  function elegir(voz) {
    var volumen = valores.volumen;
    activa = voz[0];
    valores = Object.assign(V.neutros(), voz[2], { volumen: volumen });
    pintarControles();
    pintarVoces();
    aplicar();
  }

  function armarControles() {
    V.CONTROLES.forEach(function (c) {
      var fila = document.createElement('label');
      fila.className = 'control';
      fila.innerHTML = '<span></span><output id="o-' + c[0] + '"></output>';
      fila.querySelector('span').textContent = c[1];
      var r = document.createElement('input');
      r.type = 'range'; r.id = 'c-' + c[0]; r.min = c[2]; r.max = c[3]; r.step = c[4];
      r.oninput = function () {
        valores[c[0]] = Number(r.value);
        $('o-' + c[0]).textContent = r.value;
        aplicar();
      };
      fila.append(r);
      $('controles').append(fila);
    });
  }

  async function listarDispositivos() {
    var lista = await navigator.mediaDevices.enumerateDevices();
    [['entrada', 'audioinput', 'Micrófono'], ['salida', 'audiooutput', 'Salida']].forEach(function (d) {
      var sel = $(d[0]), antes = sel.value;
      sel.textContent = '';
      sel.add(new Option(d[0] === 'salida' ? 'No enviar, solo probar' : 'Predeterminado del sistema', ''));
      lista.filter(function (x) { return x.kind === d[1] && x.deviceId && x.deviceId !== 'default'; })
        .forEach(function (x, i) { sel.add(new Option(x.label || d[2] + ' ' + (i + 1), x.deviceId)); });
      sel.value = antes;
      if (sel.selectedIndex < 0) sel.value = '';
    });
    var sinSalida = !('setSinkId' in AudioContext.prototype);
    $('salida').disabled = sinSalida;
    $('sinSalida').hidden = !sinSalida;
  }

  async function abrirMicro() {
    var id = $('entrada').value;
    // Apagados de entrada: el filtro de eco toma tu propia voz en vivo por un eco y la corta
    var filtrar = $('filtros').checked;
    var nuevo = await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: id ? { exact: id } : undefined, echoCancellation: filtrar, noiseSuppression: filtrar, autoGainControl: false }
    });
    if (micro) micro.getTracks().forEach(function (t) { t.stop(); });
    if (fuente) fuente.disconnect();
    micro = nuevo;
    fuente = ctx.createMediaStreamSource(micro);
    fuente.connect(cadena.entrada);
    fuente.connect(medidor);
  }

  // Sin cable virtual, el audio sale directo y la casilla lo abre o lo cierra. Con cable, la
  // salida principal es para Discord y vos te escuchás por una copia en la salida de la PC.
  // Al grabar o reproducir una toma no te escuchás: el micrófono la volvería a tomar (eco).
  async function escucha() {
    if (!ctx) return;
    // Elegir parlantes o auriculares como salida no es un cable: ahí una copia sonaría dos veces
    var elegida = $('salida').selectedOptions[0];
    var cable = !!$('salida').value && /cable|voicemeeter|virtual/i.test(elegida.text);
    var ocupado = (grabador && grabador.state === 'recording') || !$('audio').paused;
    var quiero = $('escuchar').checked && !ocupado;
    propio.gain.value = cable || quiero ? 1 : 0;
    $('monitor').pause();
    if (cable && quiero) {
      $('monitor').srcObject = destinoGrabacion.stream;
      await $('monitor').play();
    }
  }

  async function encender() {
    $('encender').disabled = true;
    try {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      await ctx.audioWorklet.addModule('../js/modulador/tono-worklet.js');
      cadena = V.crear(ctx);
      medidor = ctx.createAnalyser();
      medidor.fftSize = 512;
      destinoGrabacion = ctx.createMediaStreamDestination();
      propio = ctx.createGain();
      cadena.salida.connect(propio).connect(ctx.destination);
      cadena.salida.connect(destinoGrabacion);
      await abrirMicro();
      await listarDispositivos();
      if ($('salida').value) await ctx.setSinkId($('salida').value);
      await escucha();
      aplicar();
      await ctx.resume();
      $('encender').textContent = 'Apagar micrófono';
      $('grabar').disabled = false;
      aviso('Micrófono encendido. Usá auriculares para que no se acople.');
      medir();
    } catch (e) {
      await apagar();
      aviso(e.name === 'NotAllowedError' ? 'El navegador bloqueó el micrófono. Permitilo desde el candado de la barra de direcciones.'
        : e.name === 'NotFoundError' ? 'No encontré ningún micrófono.'
        : 'No pude encender el audio: ' + e.message, true);
    }
    $('encender').disabled = false;
  }

  async function apagar() {
    if (grabador && grabador.state === 'recording') grabador.stop();
    if (micro) micro.getTracks().forEach(function (t) { t.stop(); });
    if (ctx) await ctx.close();
    $('monitor').pause();
    $('monitor').srcObject = null;
    ctx = cadena = micro = fuente = null;
    $('encender').textContent = 'Encender micrófono';
    $('grabar').disabled = true;
    $('nivel').style.transform = 'scaleX(0)';
    aviso('Micrófono apagado.');
  }

  function medir() {
    if (!ctx) return;
    var d = new Float32Array(medidor.fftSize);
    medidor.getFloatTimeDomainData(d);
    var pico = 0;
    for (var i = 0; i < d.length; i++) pico = Math.max(pico, Math.abs(d[i]));
    $('nivel').style.transform = 'scaleX(' + Math.min(1, Math.sqrt(pico)) + ')';
    requestAnimationFrame(medir);
  }

  function grabar() {
    if (grabador && grabador.state === 'recording') return grabador.stop();
    var trozos = [];
    grabador = new MediaRecorder(destinoGrabacion.stream);
    grabador.ondataavailable = function (e) { trozos.push(e.data); };
    grabador.onstop = function () {
      var blob = new Blob(trozos, { type: grabador.mimeType });
      var url = URL.createObjectURL(blob);
      $('audio').src = url;
      $('bajar').href = url;
      $('bajar').download = activa.toLowerCase().replace(/\s+/g, '-') + (blob.type.indexOf('mp4') > -1 ? '.m4a' : '.webm');
      $('toma').hidden = false;
      $('grabar').textContent = 'Grabar';
      escucha();
    };
    $('audio').pause();
    grabador.start();
    $('grabar').textContent = 'Detener grabación';
    escucha();
  }

  // Con sesión de ADMIN en la Cripta aparecen las voces exclusivas
  function cargarPrivadas() {
    var token = localStorage.getItem('token');
    if (!token) return;
    var local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    var api = local ? 'http://localhost:3000/api' : 'https://api-nvwk.onrender.com/api';
    fetch(api + '/voices', { headers: { Authorization: 'Bearer ' + token } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d) return;
        privadas = d.voces.map(function (v) { return [v.nombre, v.detalle + ' · solo admin', v.valores]; });
        pintarVoces();
      })
      .catch(function () { /* sin conexión: quedan las voces comunes */ });
  }

  armarControles();
  pintarControles();
  pintarVoces();
  cargarPrivadas();

  if (!navigator.mediaDevices || !window.AudioWorkletNode) {
    $('encender').disabled = true;
    aviso('Este navegador no permite modular la voz. Probá con Chrome o Edge, entrando por https.', true);
  } else {
    listarDispositivos();
    navigator.mediaDevices.addEventListener('devicechange', listarDispositivos);
  }

  $('encender').onclick = function () { return ctx ? apagar() : encender(); };
  $('grabar').onclick = grabar;
  $('escuchar').onchange = escucha;
  $('audio').onplay = $('audio').onpause = escucha;
  $('entrada').onchange = $('filtros').onchange = function () {
    if (ctx) abrirMicro().catch(function (e) { aviso('No pude usar ese micrófono: ' + e.message, true); });
  };
  $('salida').onchange = function () {
    if (ctx) ctx.setSinkId($('salida').value).then(escucha).catch(function (e) { aviso('No pude usar esa salida: ' + e.message, true); });
  };

  $('guardar').onsubmit = function (e) {
    e.preventDefault();
    var nombre = $('nombre').value.trim();
    if (!nombre) return;
    if (V.VOCES.concat(privadas).some(function (v) { return v[0].toLowerCase() === nombre.toLowerCase(); })) {
      return aviso('Ese nombre ya es de una voz incluida. Usá otro.', true);
    }
    var lista = propias().filter(function (p) { return p.nombre !== nombre; });
    lista.push({ nombre: nombre, valores: valores });
    localStorage.setItem(GUARDADAS, JSON.stringify(lista));
    activa = nombre;
    $('nombre').value = '';
    pintarVoces();
    aviso('Voz «' + nombre + '» guardada en este navegador.');
  };
  $('borrar').onclick = function () {
    localStorage.setItem(GUARDADAS, JSON.stringify(propias().filter(function (p) { return p.nombre !== activa; })));
    elegir(V.VOCES[0]);
  };

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range') return;
    if (!/^[0-9]$/.test(e.key)) return;
    var voz = todas()[(Number(e.key) + 9) % 10];
    if (voz) elegir(voz);
  });
})();
