// La cadena de audio de la voz y los personajes. Sin nada de pantalla: sirve igual en vivo
// que en un OfflineAudioContext.
(function () {
  // [clave, etiqueta, mínimo, máximo, paso, neutro]
  var CONTROLES = [
    ['tono', 'Tono (semitonos)', -12, 12, 1, 0],
    ['doble', 'Segunda voz (semitonos)', -12, 12, 1, 0],
    ['dobleMezcla', 'Volumen de la segunda voz', 0, 100, 5, 0],
    ['graves', 'Cuerpo (graves)', -12, 18, 1, 0],
    ['medios', 'Nasal (medios)', -12, 18, 1, 0],
    ['agudos', 'Brillo (agudos)', -18, 12, 1, 0],
    ['corte', 'Voz de radio', 0, 100, 5, 0],
    ['aspereza', 'Aspereza', 0, 100, 5, 0],
    ['metal', 'Metálico', 0, 100, 5, 0],
    ['temblor', 'Temblor', 0, 100, 5, 0],
    ['eco', 'Eco', 0, 100, 5, 0],
    ['cueva', 'Cueva (reverberación)', 0, 100, 5, 0],
    ['volumen', 'Volumen final', 0, 200, 5, 100]
  ];

  var VOCES = [
    ['Mi voz', 'Sin efectos', {}],
    ['Orco', 'Grave y áspero', { tono: -4, graves: 8, aspereza: 30 }],
    ['Dragón', 'Enorme, en su guarida', { tono: -6, doble: -12, dobleMezcla: 45, graves: 10, aspereza: 20, cueva: 45 }],
    ['Demonio', 'Dos voces a la vez', { tono: -3, doble: -8, dobleMezcla: 80, aspereza: 40, cueva: 30, graves: 6 }],
    ['Gigante', 'Lento y profundo', { tono: -7, graves: 12, agudos: -8, cueva: 20 }],
    ['Enano', 'Ronco y con cuerpo', { tono: -2, graves: 6, medios: 6, aspereza: 15 }],
    ['Goblin', 'Chillón y nasal', { tono: 5, medios: 10, graves: -8, aspereza: 20 }],
    ['Hada', 'Aguda y brillante', { tono: 8, agudos: 6, graves: -10, eco: 20, cueva: 20 }],
    ['Elfo', 'Clara y etérea', { tono: 2, doble: 12, dobleMezcla: 12, agudos: 5, cueva: 25 }],
    ['Fantasma', 'Lejana y temblorosa', { tono: 2, temblor: 55, eco: 45, cueva: 70, graves: -6 }],
    ['Liche', 'Seca y sepulcral', { tono: -3, doble: 7, dobleMezcla: 35, metal: 20, cueva: 50 }],
    ['Gólem', 'Metal y piedra', { tono: -4, metal: 65, graves: 6, cueva: 15 }],
    ['Telepatía', 'Dentro de la cabeza', { doble: 12, dobleMezcla: 30, eco: 55, cueva: 40, agudos: -4 }],
    ['Cuerno mensajero', 'A través de un artefacto', { corte: 80, aspereza: 25, medios: 8 }],
    ['Narrador en cripta', 'Tu voz, con sala de piedra', { tono: -1, graves: 4, cueva: 40 }]
  ];

  function neutros() {
    var v = {};
    CONTROLES.forEach(function (c) { v[c[0]] = c[5]; });
    return v;
  }

  // Respuesta de una sala de piedra: ruido que se apaga
  function sala(ctx) {
    var n = Math.round(ctx.sampleRate * 2.8);
    var buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = buf.getChannelData(c);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6);
    }
    return buf;
  }

  function curva(cantidad) {
    var k = cantidad * 0.6, n = 1024, c = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = i * 2 / (n - 1) - 1;
      c[i] = (1 + k) * x / (1 + k * Math.abs(x));
    }
    return c;
  }

  // Requiere que el worklet 'cambio-de-tono' ya esté cargado en ctx
  function crear(ctx) {
    var G = function (v) { var g = ctx.createGain(); g.gain.value = v; return g; };
    var F = function (tipo, frec, q) {
      var f = ctx.createBiquadFilter(); f.type = tipo; f.frequency.value = frec; if (q) f.Q.value = q; return f;
    };
    var T = function () {
      return new AudioWorkletNode(ctx, 'cambio-de-tono', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] });
    };

    var entrada = G(1), tono = T(), doble = T(), dobleG = G(0), suma = G(1);
    var graves = F('lowshelf', 220), medios = F('peaking', 1400, 1.1), agudos = F('highshelf', 3500);
    var pasaAltos = F('highpass', 20), pasaBajos = F('lowpass', 20000);
    var forma = ctx.createWaveShaper(); forma.oversample = '2x';
    var limpio = G(1), sucio = G(0), trasRuido = G(1);
    var anillo = G(0), anilloOsc = ctx.createOscillator(), anilloProf = G(1), seco = G(1), metalG = G(0), trasMetal = G(1);
    var tremolo = G(1), lfo = ctx.createOscillator(), lfoProf = G(0);
    var voz = G(1), eco = ctx.createDelay(1), ecoVuelta = G(0.45), ecoG = G(0);
    var reverb = ctx.createConvolver(), reverbG = G(0);
    var volumen = G(1), limitador = ctx.createDynamicsCompressor();

    entrada.connect(tono).connect(suma);
    entrada.connect(doble).connect(dobleG).connect(suma);
    suma.connect(pasaAltos).connect(pasaBajos).connect(graves).connect(medios).connect(agudos);
    agudos.connect(limpio).connect(trasRuido);
    agudos.connect(forma).connect(sucio).connect(trasRuido);
    // Modulador en anillo: la voz multiplicada por un zumbido
    anilloOsc.frequency.value = 55;
    anilloOsc.connect(anilloProf).connect(anillo.gain);
    trasRuido.connect(seco).connect(trasMetal);
    trasRuido.connect(anillo).connect(metalG).connect(trasMetal);
    lfo.frequency.value = 6.5;
    lfo.connect(lfoProf).connect(tremolo.gain);
    trasMetal.connect(tremolo).connect(voz);
    voz.connect(volumen);
    eco.delayTime.value = 0.23;
    voz.connect(eco); eco.connect(ecoVuelta).connect(eco); eco.connect(ecoG).connect(volumen);
    reverb.buffer = sala(ctx);
    voz.connect(reverb).connect(reverbG).connect(volumen);
    limitador.threshold.value = -6; limitador.ratio.value = 12; limitador.attack.value = 0.003;
    var tope = G(0.8); // margen: el compresor compensa ganancia y las voces dobles saturaban
    volumen.connect(limitador).connect(tope);
    anilloOsc.start(); lfo.start();

    function ajustar(valores) {
      var v = Object.assign(neutros(), valores);
      var t = ctx.currentTime;
      var poner = function (param, x) { param.setTargetAtTime(x, t, 0.02); };
      tono.parameters.get('semitonos').value = v.tono;
      doble.parameters.get('semitonos').value = v.doble;
      poner(dobleG.gain, v.dobleMezcla / 100);
      poner(graves.gain, v.graves); poner(medios.gain, v.medios); poner(agudos.gain, v.agudos);
      poner(pasaAltos.frequency, 20 + v.corte * 6);          // hasta 620 Hz
      poner(pasaBajos.frequency, 20000 - v.corte * 172);     // hasta 2800 Hz
      forma.curve = v.aspereza ? curva(v.aspereza) : null;
      poner(limpio.gain, v.aspereza ? 0 : 1);
      poner(sucio.gain, v.aspereza ? 1 - v.aspereza / 250 : 0);
      poner(seco.gain, 1 - v.metal / 100);
      poner(metalG.gain, v.metal / 100);
      poner(tremolo.gain, 1 - v.temblor / 200);
      poner(lfoProf.gain, v.temblor / 200);
      poner(ecoG.gain, v.eco / 120);
      poner(reverbG.gain, v.cueva / 80);
      poner(volumen.gain, v.volumen / 100);
    }

    return { entrada: entrada, salida: tope, ajustar: ajustar };
  }

  window.CriptaVoz = { CONTROLES: CONTROLES, VOCES: VOCES, neutros: neutros, crear: crear };
})();
