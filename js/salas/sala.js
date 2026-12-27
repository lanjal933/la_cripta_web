/**
 * Pantalla de la sala de juego (pages/sala.html): crear o entrar, esperar, jugar y charlar.
 * El servidor guarda el registro de jugadas; acá se rehace la partida con js/salas/motor.js.
 */
(function () {
  'use strict';
  var M = window.CriptaSalas, JUEGOS = window.CriptaJuegos;
  var api = window.apiClient || apiClient;
  var params = new URLSearchParams(location.search);
  var code = (params.get('c') || '').toUpperCase();
  var deps = { C: window.CriptaCombat, AI: window.CriptaCombatAI, SC: window.CriptaScenarios, CH: window.CriptaContrahechizo };
  var $ = function (id) { return document.getElementById(id); };
  var lienzo = document.getElementById('mesaCanvas'); // lo comparten las historias y la cancha
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var room = null;          // última vista del servidor (sin el registro)
  var log = [], round = 0;  // registro de la partida en curso
  var partida = null;       // historia | combate | contrahechizo
  var config = null, story = null, storyId = '';
  var mounted = null;       // { session, ui } del tablero en pantalla
  var sending = false, syncing = false, again = false, socket = null, live = false, screen = '';
  var shownRoll = '', shownScene = '';

  function game() { return JUEGOS.find(function (j) { return j.id === room.game; }) || { titulo: 'Juego', tipo: '' }; }
  function isHost() { return room && room.hostId === room.me; }
  function nameOf(id) { var p = room.players.find(function (x) { return x.id === id; }); return p ? (p.pj ? p.pj.name : p.name) : 'Alguien'; }
  var R = window.CriptaReglas;
  var misPjs = null;        // mis personajes de Cripta20
  async function loadPjs() {
    if (misPjs) return;
    misPjs = [];
    try { misPjs = await api.get('/characters'); } catch (e) { misPjs = null; return; }
    screen = '';
    render();
  }
  /** Retrato, o la ficha dibujada según especie y clase. */
  function ficha(p, extra) {
    var pj = p && p.pj, inicial = esc(String((pj ? pj.name : p ? p.name : '?')).slice(0, 1).toUpperCase());
    var src = '';
    if (pj) {
      var r = String(pj.race || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      var raza = ['aasimar', 'draconido', 'semielfo', 'semiorco', 'elfo', 'enano', 'gnomo', 'mediano', 'tiefling', 'humano'].find(function (x) { return r.indexOf(x) >= 0; }) || 'humano';
      src = pj.portrait || (pj.classKey ? '../images/vtt/tokens/cenital/raza-clase/' + raza + '_' + pj.classKey + '.svg' : '');
    }
    return '<span class="sala-ficha ' + (extra || '') + '" aria-hidden="true">' + inicial + (src ? '<img src="' + esc(src) + '" alt="" onerror="this.remove()">' : '') + '</span>';
  }

  function notice(text) {
    var el = $('salaAviso');
    el.textContent = text || '';
    el.hidden = !text;
    clearTimeout(notice.t);
    if (text) notice.t = setTimeout(function () { el.hidden = true; }, 5000);
  }

  function screenHtml(key, html) {
    var box = $('salaJuego');
    // Si no cambió nada, no se redibuja (no se pierde el foco ni el número escrito)
    if (screen === key + html) return false;
    screen = key + html;
    mounted = null;
    box.innerHTML = html;
    return true;
  }

  // ───────────── Red ─────────────

  function reset(view) {
    round = view.round; log = []; partida = null; config = null; mounted = null; screen = '';
    shownRoll = ''; shownScene = '';
    $('salaChat').innerHTML = '';
    $('salaBandeja').hidden = true;
  }

  async function take(view) {
    if (!view.member) { room = view; return render(); }
    if (round !== view.round) reset(view);
    var from = view.from || 0;
    room = view;
    if (from > log.length) return sync(); // falta un tramo: se pide de nuevo
    var fresh = view.log.slice(log.length - from);
    if (fresh.length && room.game.indexOf('historia:') === 0) await loadStory();
    var changed = false;
    fresh.forEach(function (entry) {
      log.push(entry);
      if (entry.a.t === 'chat') addChat(entry);
      else changed = applyEntry(entry) || changed;
    });
    render(changed);
  }

  async function sync() {
    if (syncing) { again = true; return; }
    syncing = true;
    try {
      await take(await api.get('/rooms/' + encodeURIComponent(code) + '?desde=' + log.length + '&round=' + round));
    } catch (e) {
      if (e.status === 401) return needLogin();
      if (e.status === 404) return dead(e.message);
      notice(e.message);
    } finally {
      syncing = false;
      if (again) { again = false; sync(); }
    }
  }

  async function post(path, body) {
    try {
      await take(await api.post('/rooms/' + encodeURIComponent(code) + '/' + path, Object.assign({ seq: log.length, round: round }, body || {})));
      return true;
    } catch (e) {
      if (e.status === 401) { needLogin(); return false; }
      notice(e.message);
      sync();
      return false;
    }
  }

  /** Una jugada a la vez: un doble toque no juega dos veces. */
  async function act(a) {
    if (sending) return;
    sending = true;
    document.body.classList.add('is-sending');
    await post('actions', { a: a });
    sending = false;
    document.body.classList.remove('is-sending');
  }

  function connect() {
    var origin = (window.API_BASE_URL || '').replace(/\/api\/?$/, '');
    var s = document.createElement('script');
    s.src = origin + '/socket.io/socket.io.js';
    s.onload = function () {
      socket = window.io(origin, { auth: { token: api.token }, transports: ['websocket', 'polling'] });
      socket.on('connect', watch);
      socket.on('disconnect', function () { live = false; });
      socket.on('room:change', function (d) { if (d.code === code) sync(); });
    };
    document.head.appendChild(s);
    // Sin conexión en vivo se consulta seguido; con ella, de vez en cuando por las dudas
    var last = 0;
    setInterval(function () {
      if (document.hidden || !room || !room.member) return;
      if (Date.now() - last < (live ? 20000 : 3000)) return;
      last = Date.now();
      sync();
    }, 1000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) sync(); });
  }
  function watch() {
    if (socket && room && room.member) socket.emit('room:watch', code, function (r) { live = !!(r && r.ok); });
  }

  // ───────────── Partida ─────────────

  async function loadStory() {
    var id = room.game.slice(9);
    if (storyId === id) return;
    var res = await fetch('../content/aventuras/' + id + '/historia.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('No se pudo abrir la historia');
    story = await res.json();
    storyId = id;
  }

  function applyEntry(entry) {
    var kind = room.game.split(':')[0];
    if (kind === 'historia') {
      if (!partida) partida = M.storySession({ story: story, players: room.players, hostId: room.hostId }, deps);
      return partida.apply(entry);
    }
    if (entry.a.t === 'config' && !partida && entry.u === room.hostId) {
      config = entry.a;
      partida = kind === 'combate'
        ? M.combatSession({ scenarioId: room.game.slice(8), seed: room.seed, players: room.players, versus: !!config.versus }, deps)
        : M.chSession({ seed: room.seed, players: room.players, target: config.target }, deps);
      return true;
    }
    if (entry.a.t === 'cmd' && partida) return !partida.apply(entry.u, entry.a.cmd, room.hostId).error;
    return false;
  }

  // ───────────── Pantallas ─────────────

  function needLogin() {
    sessionStorage.setItem('postLoginReturn', location.href);
    $('salaHead').innerHTML = '';
    screenHtml('login', '<section class="sala-tarjeta"><h1>Entrá para jugar en grupo</h1><p>Para que cada quien tenga su lugar en la sala hace falta una cuenta. Después volvés directo acá.</p>' +
      '<div class="sala-botones"><a class="btn-primary" href="cuenta.html#entrar">Iniciar sesión</a><a class="btn-secondary" href="aventuras.html">Volver a Juegos</a></div></section>');
  }

  function dead(message) {
    room = null;
    $('salaHead').innerHTML = '';
    $('salaLado').hidden = true;
    screenHtml('dead', '<section class="sala-tarjeta"><h1>' + esc(message) + '</h1><p>Las salas sin uso se cierran a los tres días.</p><div class="sala-botones"><a class="btn-primary" href="aventuras.html">Volver a Juegos</a></div></section>');
  }

  function render(changed) {
    if (!room) return;
    renderHead();
    // Con tablero en pantalla, la gente y la charla van abajo para que el mapa tenga todo el ancho
    var kindNow = room.game.split(':')[0];
    document.querySelector('.sala').classList.toggle('is-tablero', !!(room.member && room.status === 'jugando' && partida &&
      (kindNow !== 'historia' || (partida.s && partida.s.fase === 'combate'))));
    if (!room.member) {
      $('salaLado').hidden = true;
      var full = room.status !== 'lobby';
      screenHtml('join', '<section class="sala-tarjeta"><p class="col-label">Sala ' + esc(room.code) + '</p><h1>' + esc(game().titulo) + '</h1>' +
        '<p>' + (full ? 'Esta partida ya empezó. Pedile a quien creó la sala que la reinicie para sumarte.' : 'Te esperan: ' + room.players.map(function (p) { return esc(p.name); }).join(', ') + '.') + '</p>' +
        '<div class="sala-botones">' + (full ? '' : '<button class="btn-primary" data-do="join">Sumarme</button>') + '<a class="btn-secondary" href="aventuras.html">Volver a Juegos</a></div></section>');
      return;
    }
    $('salaLado').hidden = false;
    renderPeople();
    if (room.status === 'lobby') return renderLobby();
    var kind = room.game.split(':')[0];
    if (kind === 'historia') return renderStory();
    if (!partida) return renderConfig(kind);
    if (kind === 'combate') return renderCombat(partida, changed, function (won) {
      return (isHost() ? '<button type="button" class="btn-primary" data-do="reset">Jugar otra vez</button>' : '<p class="cx-muted">Quien creó la sala puede reiniciarla.</p>') +
        '<a class="btn-secondary" href="aventuras.html">Volver a Juegos</a>';
    });
    renderCourt(changed);
  }

  function renderHead() {
    var g = game();
    var html = '<div><a class="sala-volver" href="aventuras.html">← Juegos</a><p class="sala-titulo">' + esc(g.titulo) + '</p></div>' +
      (room.member ? '<div class="sala-codigo"><button type="button" data-do="share" title="Copiar el enlace de la sala">Sala <strong>' + esc(room.code) + '</strong> · invitar</button>' +
        (isHost() && room.status !== 'lobby' ? '<button type="button" data-do="reset">Reiniciar</button>' : '') + '</div>' : '');
    var h = $('salaHead');
    if (h.innerHTML !== html) h.innerHTML = html;
  }

  function renderPeople() {
    // En una historia el grupo se ve arriba, con su vida: la lista del costado sobra
    var enHistoria = !!(room.status === 'jugando' && partida && partida.pending && partida.s.fase !== 'modo' && partida.s.fase !== 'combate');
    ($('salaGente').closest('section') || $('salaGente')).hidden = enHistoria;
    if (enHistoria) return;
    var s = room.status === 'jugando' && partida && partida.s ? partida.s : null;
    var turn = s && (s.fase === 'tirada' || (s.modo === 'turnos' && s.fase === 'eligiendo')) ? partida.turnPlayer().id : '';
    var html = room.players.map(function (p, i) {
      var tags = [];
      if (p.id === room.hostId) tags.push('creó la sala');
      if (room.game === 'contrahechizo') tags.push(i % 2 ? 'Lacre' : 'Hueso');
      if (s && s.fase === 'eligiendo' && s.modo === 'votos') tags.push(s.votos[p.id] != null ? 'ya votó' : 'pensando');
      if (p.pj) tags.unshift(esc(p.name) + ' · ' + esc(p.pj.class) + ' ' + p.pj.level);
      return '<li' + (p.id === turn ? ' class="is-turn"' : '') + '>' + ficha(p) +
        '<span class="sala-nombre">' + esc(p.pj ? p.pj.name : p.name) + (p.id === room.me ? ' (vos)' : '') + (tags.length ? '<small>' + tags.join(' · ') + '</small>' : '') + '</span></li>';
    }).join('');
    if ($('salaGente').innerHTML !== html) $('salaGente').innerHTML = html;
  }

  function renderLobby() {
    $('salaBandeja').hidden = true;
    var g = game();
    var link = location.origin + location.pathname + '?c=' + room.code;
    var options = JUEGOS.map(function (j) { return '<option value="' + j.id + '"' + (j.id === room.game ? ' selected' : '') + '>' + esc(j.titulo) + '</option>'; }).join('');
    screenHtml('lobby', '<section class="sala-tarjeta sala-espera">' +
      (g.img ? '<img class="sala-portada" src="' + g.img + '" alt="">' : '') +
      '<h1>' + esc(g.titulo) + '</h1><p>' + esc(g.texto || '') + '</p>' +
      pjPicker() +
      '<div class="sala-invitar"><p class="col-label">Código de la sala</p><p class="sala-grande">' + esc(room.code) + '</p>' +
      '<p class="sala-enlace">' + esc(link) + '</p><button type="button" class="btn-secondary" data-do="share">Invitar</button></div>' +
      (isHost()
        ? '<label class="sala-campo">Juego<select id="salaElegir">' + options + '</select></label>' +
          '<div class="sala-botones"><button type="button" class="btn-primary" data-do="start">Empezar (' + room.players.length + ')</button></div>'
        : '<p class="sala-espera-txt">Esperando a que ' + esc(nameOf(room.hostId)) + ' empiece la partida.</p><div class="sala-botones"><button type="button" class="btn-secondary" data-do="leave">Salir de la sala</button></div>') +
      '</section>');
  }

  function pjPicker() {
    loadPjs();
    var me = room.players.find(function (p) { return p.id === room.me; });
    var elegido = me && me.pj ? me.pj.id : '';
    var lista = room.players.map(function (p) {
      return '<li>' + ficha(p) + '<span><strong>' + esc(p.pj ? p.pj.name : p.name) + '</strong><small>' +
        (p.pj ? esc(p.pj.race + ' · ' + p.pj.class + ' ' + p.pj.level + ' · ' + p.pj.hp + ' PG · CA ' + p.pj.ac) : 'sin personaje: juega con uno genérico') + '</small></span></li>';
    }).join('');
    var mine = (misPjs || []).map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (c.id === elegido ? ' selected' : '') + '>' + esc(c.name) + ' · ' + esc(c.classLabel || c.class || '') + ' ' + c.level + '</option>';
    }).join('');
    return '<div class="sala-grupo"><ul class="sala-pjs">' + lista + '</ul>' +
      (misPjs && !misPjs.length
        ? '<p class="sala-espera-txt">Todavía no tenés personajes. <a href="personajes.html">Creá uno en Cripta20</a> y aparece acá.</p>'
        : '<label class="sala-campo">Tu personaje<select id="salaPj"><option value="">Sin personaje</option>' + mine + '</select></label>') + '</div>';
  }

  function renderConfig(kind) {
    var html = '<section class="sala-tarjeta"><h1>¿Cómo juegan?</h1>';
    if (!isHost()) html += '<p>' + esc(nameOf(room.hostId)) + ' está eligiendo.</p>';
    else if (kind === 'combate') {
      html += '<p>Cada quien maneja a un personaje. Si son más que los héroes, se turnan ronda a ronda.</p><div class="sala-opciones">' +
        opt('Todos contra la Cripta', 'La Cripta mueve a los enemigos.', { t: 'config' }) +
        (room.players.length > 1 ? opt('Una persona lleva a los enemigos', esc(room.players[room.players.length - 1].name) + ' juega de villano contra el resto.', { t: 'config', versus: true }) : '') + '</div>';
    } else {
      html += '<p>' + (room.players.length > 1 ? 'Los equipos se arman por orden de llegada.' : 'Solo estás vos: vas contra la Cripta.') + '</p><div class="sala-opciones">' +
        [3, 5, 7].map(function (n) { return opt('A ' + n + ' puntos', '', { t: 'config', target: n }); }).join('') + '</div>';
    }
    screenHtml('config', html + '</section>');
  }
  function opt(title, text, a) {
    return '<button type="button" class="sala-opcion" data-act="' + esc(JSON.stringify(a)) + '"><strong>' + title + '</strong>' + (text ? '<span>' + text + '</span>' : '') + '</button>';
  }

  // ───────────── Historia ─────────────

  function sign(n) { return (n < 0 ? '−' : '+') + Math.abs(n); }
  function playerById(id) { return room.players.find(function (p) { return p.id === id; }); }

  function renderStory() {
    var h = partida;
    if (!h || h.s.fase === 'modo') {
      $('salaBandeja').hidden = true;
      return void screenHtml('modo', '<section class="sala-tarjeta"><h1>¿Cómo deciden?</h1>' + (isHost()
        ? '<div class="sala-opciones">' + opt('Por votación', 'Cada quien vota y gana la mayoría. Si hay empate, decide el azar.', { t: 'modo', modo: 'votos' }) +
          opt('Por turnos', 'Lo charlan y decide una persona distinta cada vez.', { t: 'modo', modo: 'turnos' }) + '</div>' +
          '<p class="sala-espera-txt">Cada decisión pide una tirada. Lo que sale mal cuesta tiempo, sospecha o vida.</p>'
        : '<p>' + esc(nameOf(room.hostId)) + ' está eligiendo.</p>') + '</section>');
    }
    var s = h.s;
    if (s.fase === 'combate') {
      $('salaBandeja').hidden = true;
      return renderCombat(s.combate, true, function (won) {
        return '<button type="button" class="btn-primary" data-act="' + esc(JSON.stringify({ t: 'post' })) + '">' + (won ? 'Continuar la historia' : 'Reintentar el combate') + '</button>';
      });
    }
    var sc = h.scene(), time = R.hora(s.minutos), alarma = !!h.story.sospecha;
    var head = '<header class="hist-head"><p class="col-label">' + esc([sc.capitulo, sc.lugar].filter(Boolean).join(' · ') || h.story.titulo) + '</p><h1>' + esc(sc.titulo) + '</h1></header>';

    var texto = sc.html;
    if (sc.siMapa && s.inventario.some(function (x) { return /map/.test(x); })) texto += sc.siMapa;

    // La tarjeta de la escena y la zona de juego se redibujan por separado: un voto no hace saltar el texto
    var key = 'hist:' + s.escena;
    if (screen !== key) {
      screen = key;
      mounted = null;
      $('salaJuego').innerHTML = '<article class="hist"><div class="hist-arte" id="histArte"></div>' + head + '<div id="histEstado"></div>' +
        '<div class="hist-texto">' + texto + '</div>' +
        (sc.debate ? '<p class="hist-debate"><strong>Para charlar:</strong> ' + esc(sc.debate) + '</p>' : '') +
        '<div class="hist-accion" id="histAccion" aria-live="polite"></div><div id="histDiario"></div></article>';
      $('salaJuego').querySelectorAll('.hist-texto img').forEach(function (img) { img.addEventListener('error', function () { img.remove(); }); });
      if (shownScene && shownScene !== s.escena) $('salaHead').scrollIntoView({ block: 'start' });
      shownScene = s.escena;
    }
    paintArt(h, time);
    put('histEstado', stateHtml(h, time, alarma));
    put('histAccion', actionHtml(h, alarma));
    var diario = '<details class="hist-diario"><summary>Diario: lo que pasó hasta acá</summary><ol>' +
      s.diario.slice().reverse().map(function (d) { return '<li class="is-' + d.tone + '">' + esc(d.text) + '</li>'; }).join('') + '</ol></details>';
    var open = $('histDiario').querySelector('details');
    put('histDiario', open && open.open ? diario.replace('<details ', '<details open ') : diario);
    throwDie(s);
  }

  /** El dibujo de la escena cambia con la hora, la sospecha y si llevan la esfera. */
  function paintArt(h, time) {
    var box = $('histArte'), art = window.CriptaEscenas;
    if (!box || !art) return;
    var s = h.s, sc = h.scene();
    // Los finales al aire libre hablan de la luz del sol
    var sol = sc.final && /^escape/.test(sc.final.clave || '') && time.momento === 'noche';
    var opts = { momento: sol ? 'amanecer' : time.momento, esfera: s.inventario.indexOf('mysterious_orb') >= 0, alerta: s.sospecha >= 60 ? 80 : 0 };
    var clave = art.claveDe(h.story.id, s.escena, sc.titulo);
    var key = [clave, opts.momento, opts.esfera, opts.alerta].join('|');
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.innerHTML = art.svg(clave, opts);
  }

  function stateHtml(h, time, alarma) {
    var s = h.s;
    var out = '<div class="hist-hud"><div class="hist-dato"><span>Día ' + time.dia + ' · ' + time.nombre + '</span><strong>' + time.hora + '</strong></div>';
    if (alarma) {
      var nivel = s.sospecha >= 80 ? 'A punto de atraparlos' : s.sospecha >= 60 ? 'Alerta: todo es más difícil' : s.sospecha >= 30 ? 'Los guardias sospechan' : 'Todo tranquilo';
      out += '<div class="hist-dato hist-sospecha"><span>Sospecha ' + s.sospecha + '/100 · ' + nivel + '</span><meter min="0" max="100" high="60" optimum="0" low="30" value="' + s.sospecha + '"></meter></div>';
      out += '<div class="hist-dato"><span>Capturas</span><strong>' + s.capturas + ' de 3</strong></div>';
    }
    out += '</div><ul class="hist-grupo">' + room.players.map(function (p) {
      var v = s.vida[p.id];
      return '<li class="' + (v.hp ? '' : 'is-down') + (s.pide && s.pide.quien === p.id ? ' is-turn' : '') + '">' + ficha(p) +
        '<span class="hist-pj"><strong>' + esc(nameOf(p.id)) + '</strong><small>' + (v.hp ? v.hp + '/' + v.max + ' PG' : 'Fuera de combate') + '</small>' +
        '<span class="hist-vida"><i style="width:' + Math.round(100 * v.hp / v.max) + '%"></i></span></span></li>';
    }).join('') + '</ul>';
    out += '<div class="hist-mochila"><p class="col-label">Mochila del grupo</p>' + (s.inventario.length
      ? '<ul>' + s.inventario.map(function (id) { var o = R.objeto(id); return '<li><span aria-hidden="true">' + o.icono + '</span><span><strong>' + esc(o.nombre) + '</strong><small>' + esc(o.texto) + '</small></span></li>'; }).join('') + '</ul>'
      : '<p>Vacía. Lo que encuentren queda acá y ayuda en las tiradas.</p>') + '</div>';
    return out;
  }

  /** Lo que aporta cada persona a una tirada, antes de tirar. */
  function prospect(h, p, spec) {
    var own = R.modDe(p.pj, spec.k), help = R.ayudaDe(h.s.inventario, spec.k);
    var parts = [own == null ? 'modificador a elección' : esc(p.pj.name) + ' ' + sign(own)].concat(help.por.map(esc));
    return { own: own, total: own == null ? null : own + help.mas, ventaja: spec.ventaja || help.ventaja || !!spec.ayuda, text: parts.join(' · ') };
  }

  function dieHtml(t) {
    return '<div class="hist-tiro ' + (t.ok ? 'is-ok' : 'is-mal') + '"><strong>' + esc(t.quien) + '</strong> · ' + esc(t.habilidad) + ': d20 ' +
      (t.dados.length > 1 ? t.dados.join(' y ') + ' (' + t.modo + ': ' + t.usado + ')' : t.usado) + ' ' + sign(t.mod) + ' = <b>' + t.total + '</b> contra CD ' + t.cd +
      ' · ' + (t.ok ? 'Éxito' : 'Fallo') + (t.objetos && t.objetos.length ? '<small>' + t.objetos.map(esc).join(' · ') + '</small>' : '') + '</div>';
  }

  function relatoHtml(s) {
    if (!s.relato.length) return '';
    return '<div class="hist-relato"><p class="col-label">Qué está pasando</p><ul>' + s.relato.map(function (d) { return '<li class="is-' + d.tone + '">' + esc(d.text) + '</li>'; }).join('') + '</ul></div>';
  }

  function btn(label, a, kind) { return '<button type="button" class="' + (kind || 'btn-secondary') + '" data-act="' + esc(JSON.stringify(a)) + '">' + label + '</button>'; }

  function rollControls(own) {
    return '<div class="hist-tirar">' + (own == null ? '<label>Tu modificador<select id="histMod">' + mods() + '</select></label>' : '') +
      '<button type="button" class="btn-primary" data-do="roll">🎲 Tirar el d20</button></div>';
  }

  function actionHtml(h, alarma) {
    var s = h.s, sc = h.scene(), me = playerById(room.me), turn = h.turnPlayer(), mine = turn.id === room.me;
    var out = '';
    if (s.tiro && s.fase !== 'grupo') out += dieHtml(s.tiro);
    if (s.resultado && s.resultado.texto && s.fase !== 'grupo') out += '<div class="hist-resultado">' + (/^</.test(s.resultado.texto) ? s.resultado.texto : '<p>' + esc(s.resultado.texto) + '</p>') + '</div>';
    out += relatoHtml(s);

    if (s.fase === 'tirada') {
      var spec = s.pide, p = playerById(spec.quien), info = prospect(h, p, spec), myRoll = spec.quien === room.me;
      out += '<div class="hist-pedido"><p class="hist-pregunta">' + (myRoll ? 'Te toca tirar ' : 'Tira ' + esc(nameOf(spec.quien)) + ': ') + esc(spec.habilidad) + '</p>' +
        '<p class="hist-cifras">Hay que llegar a <b>' + spec.cd + '</b>' + (spec.cd !== spec.base ? ' (normal ' + spec.base + ': ' + (spec.cd > spec.base ? 'más difícil' : 'más fácil') + ' por la hora o la alerta)' : '') +
        (info.ventaja ? ' · con ventaja' : '') + (spec.desventaja ? ' · con desventaja' : '') + '</p>' +
        '<p>' + esc(spec.motivo) + '</p><p class="hist-aporte">' + info.text + '</p>';
      if (myRoll) out += rollControls(info.own);
      var others = room.players.filter(function (x) { return x.id !== spec.quien && h.conscious(x.id); });
      if ((myRoll || isHost()) && others.length) {
        out += '<div class="hist-pasar"><span>¿Mejor otra persona?</span>' + others.map(function (x) {
          var alt = prospect(h, x, spec);
          return btn(esc(nameOf(x.id)) + (alt.total == null ? '' : ' (' + sign(alt.total) + ')'), { t: 'pasar', a: x.id });
        }).join('') + '</div>';
      }
      if (spec.ayuda) out += '<p class="hist-aporte">' + esc(nameOf(spec.ayuda)) + ' está ayudando.</p>';
      else if (!myRoll && h.conscious(room.me)) out += btn('🤝 Ayudar (da ventaja)', { t: 'ayudar' });
      if (!myRoll && isHost()) out += btn('Se ausentó: que tire otra', { t: 'saltar' });
      out += '</div>';
    } else if (s.fase === 'grupo') {
      var g = s.grupo, mineDone = g.tiros[room.me], can = h.conscious(room.me) && !mineDone, info2 = prospect(h, me, g);
      out += '<div class="hist-pedido is-grupo"><p class="hist-pregunta">' + esc(g.titulo) + ' · tiran todos</p><p>' + esc(g.motivo) + '</p>' +
        '<p class="hist-cifras">' + esc(g.habilidad) + ' contra <b>' + g.cd + '</b>. Se supera si al menos la mitad lo logra.</p>' +
        '<ul class="hist-tiradores">' + room.players.map(function (x) {
          var t = g.tiros[x.id];
          return '<li class="' + (t ? (t.ok ? 'is-ok' : 'is-mal') : '') + '">' + ficha(x) + '<span>' + esc(nameOf(x.id)) + '</span><strong>' + (t ? t.total + (t.ok ? ' ✓' : ' ✗') : h.conscious(x.id) ? 'falta' : 'caído') + '</strong></li>';
        }).join('') + '</ul>';
      if (can) out += '<p class="hist-aporte">' + info2.text + '</p>' + rollControls(info2.own);
      if (isHost() && !can) out += btn('Tirar por quienes faltan', { t: 'saltar' });
      out += '</div>';
    } else if (s.fase === 'eligiendo') {
      var turnos = s.modo === 'turnos', myVote = s.votos[room.me];
      out += '<p class="hist-pregunta">' + (turnos ? (mine ? 'Te toca decidir' : 'Decide ' + esc(nameOf(turn.id))) : '¿Qué hacen?') + '</p><ul class="hist-opciones">' +
        sc.opciones.map(function (o, i) {
          var locked = h.locked(o), voters = Object.keys(s.votos).filter(function (u) { return s.votos[u] === i; }).map(nameOf);
          var off = locked || (turnos && !mine);
          var check = h.checkOf(o), k = R.clave(check.habilidad), aid = R.ayudaDe(s.inventario, k);
          return '<li><button type="button" class="hist-opcion' + (myVote === i ? ' is-mine' : '') + (o.tipo === 'dangerous' ? ' is-peligro' : '') + '" data-vote="' + i + '"' + (off ? ' disabled' : '') + '>' +
            '<strong>' + esc(o.texto) + (locked ? ' · te falta un objeto de valor' : '') + '</strong>' +
            (o.detalle ? '<span>' + esc(o.detalle) + '</span>' : '') +
            '<span class="hist-marcas"><i>🎲 ' + esc(R.nombreDe(k)) + '</i>' + (o.tipo === 'dangerous' ? '<i class="is-mal">peligroso</i>' : '') +
            aid.por.map(function (t) { return '<i class="is-ok">' + esc(t) + '</i>'; }).join('') + '</span>' +
            (voters.length ? '<em>Votó: ' + voters.map(esc).join(', ') + '</em>' : '') + '</button></li>';
        }).join('') + '</ul>';
      var voted = Object.keys(s.votos).length;
      if (!turnos && voted && (isHost() || voted * 2 > room.players.length)) out += btn('Cerrar la votación (' + voted + ' de ' + room.players.length + ')', { t: 'cerrar' });
      if (turnos && isHost() && !mine) out += btn('Pasar el turno', { t: 'cerrar' });
      if (!s.descansos[R.hora(s.minutos).dia] && (isHost() || !turnos)) out += btn('😴 Descansar 8 horas' + (alarma ? ' (+10 sospecha)' : ''), { t: 'descansar' });
    } else if (s.fase === 'resultado') {
      out += btn('Continuar', { t: 'seguir', escena: s.escena }, 'btn-primary');
    } else if (s.fase === 'fin') {
      var caidos = room.players.filter(function (x) { return !s.vida[x.id].hp; }).map(function (x) { return nameOf(x.id); });
      var time = R.hora(s.minutos);
      out += '<div class="hist-fin"><p class="hist-pregunta">' + (s.derrota ? 'Quedaron presos para siempre' : 'Fin de la historia') + '</p><ul>' +
        '<li>Terminó el día ' + time.dia + ' a las ' + time.hora + '.</li><li>Decisiones: ' + s.decisiones + '.' + (alarma ? ' Capturas: ' + s.capturas + '.' : '') + '</li>' +
        (s.inventario.indexOf('mysterious_orb') >= 0 && !s.derrota ? '<li>🔮 La esfera sale con ustedes: todavía pulsa, y alguien la está buscando.</li>' : '') +
        (caidos.length ? '<li>No llegaron en pie: ' + caidos.map(esc).join(', ') + '.</li>' : '') + '</ul>' +
        (isHost() ? '<button type="button" class="btn-primary" data-do="reset">Jugar otra vez</button>' : '') +
        '<a class="btn-secondary" href="aventuras.html">Volver a Juegos</a></div>';
    }
    return out;
  }

  function put(id, html) { var el = $(id); if (el && el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } }

  function mods() {
    var saved = +(localStorage.getItem('salaMod') || 3), out = '';
    for (var i = -3; i <= 12; i++) out += '<option value="' + i + '"' + (i === saved ? ' selected' : '') + '>' + (i >= 0 ? '+' : '') + i + '</option>';
    return out;
  }

  /** La misma tirada rueda en la pantalla de todos: el número ya lo decidió el servidor. */
  function throwDie(s) {
    var tray = $('salaBandeja');
    if (!s.tiro) { tray.hidden = true; return; }
    var key = s.diario.length + ':' + s.tiro.total + ':' + s.tiro.quien;
    if (key === shownRoll) return;
    shownRoll = key;
    if (!window.MesaDados || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (lienzo.parentNode !== tray) tray.appendChild(lienzo);
    tray.hidden = false;
    var list = s.tiro.dados.map(function (v, i) { return { sides: 20, value: v, dropped: s.tiro.dados.length > 1 && v !== s.tiro.usado, kept: v === s.tiro.usado }; });
    window.MesaDados.roll(list);
  }

  // ───────────── Tableros ─────────────

  function renderCombat(session, changed, endButtons) {
    if (mounted && mounted.session === session) { if (changed) mounted.ui.update(); return; }
    var box = $('salaJuego');
    box.innerHTML = '<div id="combat-app" class="sala-tablero"></div>';
    screen = 'combate';
    mounted = { session: session };
    mounted.ui = window.CriptaCombatUI.mount({
      el: box.firstChild, session: session, me: room.me,
      send: function (cmd) { act({ t: 'cmd', cmd: cmd }); },
      endButtons: endButtons,
      bindEnd: function () {}
    });
    extraButtons(box);
  }

  function renderCourt(changed) {
    if (mounted && mounted.session === partida) { if (changed) mounted.ui.update(); return; }
    var box = $('salaJuego');
    box.innerHTML = '<div class="cx sala-tablero" id="contrahechizo-sala"></div>';
    screen = 'cancha';
    mounted = { session: partida };
    mounted.ui = window.CriptaContrahechizoUI.mount({
      el: box.firstChild, session: partida, me: room.me,
      send: function (cmd) { act({ t: 'cmd', cmd: cmd }); },
      endButtons: function () {
        return (isHost() ? '<button type="button" class="btn-primary" data-do="reset">Jugar otra vez</button>' : '<p class="cx-muted">Quien creó la sala puede reiniciarla.</p>') +
          '<a class="btn-secondary" href="aventuras.html">Volver a Juegos</a>';
      },
      bindEnd: function () {}
    });
    extraButtons(box);
  }

  function extraButtons(box) {
    if (!isHost() || room.players.length < 2) return;
    var p = document.createElement('p');
    p.className = 'sala-ausente';
    p.innerHTML = '<button type="button" class="btn-secondary" data-act="' + esc(JSON.stringify({ t: 'cmd', cmd: { c: 'auto' } })) + '">¿Alguien se ausentó? Que la Cripta juegue este turno</button>';
    box.appendChild(p);
  }

  // ───────────── Charla ─────────────

  function addChat(entry) {
    var li = document.createElement('li');
    if (entry.u === room.me) li.className = 'is-mine';
    li.innerHTML = '<strong>' + esc(nameOf(entry.u)) + '</strong> ' + esc(String(entry.a.txt || '').slice(0, 240));
    var list = $('salaChat');
    list.appendChild(li);
    while (list.children.length > 100) list.removeChild(list.firstChild);
    list.scrollTop = list.scrollHeight;
  }

  // ───────────── Toques ─────────────

  async function share() {
    var url = location.origin + location.pathname + '?c=' + room.code;
    var text = 'Sumate a mi sala de ' + game().titulo + ' en La Cripta (código ' + room.code + ')';
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: 'La Cripta', text: text, url: url });
      await navigator.clipboard.writeText(url);
      notice('Enlace copiado. Pegalo en Discord o donde quieras.');
    } catch (e) {
      if (e && e.name !== 'AbortError') notice('Copiá este enlace: ' + url);
    }
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('.sala [data-do], .sala [data-act], .sala [data-vote]');
    if (!b || b.disabled) return;
    if (b.dataset.vote != null) return void act({ t: 'voto', i: +b.dataset.vote, escena: partida.s.escena });
    if (b.dataset.act) return void act(JSON.parse(b.dataset.act));
    var what = b.dataset.do;
    if (what === 'share') share();
    else if (what === 'join') post('join').then(watch);
    else if (what === 'start') post('start');
    else if (what === 'leave') api.post('/rooms/' + code + '/leave', {}).then(function () { location.href = 'aventuras.html'; }, function (e) { notice(e.message); });
    else if (what === 'reset') { if (room.status !== 'jugando' || confirm('¿Volver a la sala de espera? La partida en curso se pierde para todos.')) post('reset'); }
    else if (what === 'roll') { var sel = $('histMod'), mod = sel ? +sel.value : 0; if (sel) localStorage.setItem('salaMod', mod); act({ t: 'tirar', mod: mod }); }
  });
  document.addEventListener('change', function (ev) {
    if (ev.target.id === 'salaElegir') post('game', { game: ev.target.value });
    if (ev.target.id === 'salaPj') post('character', { characterId: ev.target.value || null });
  });
  $('salaChatForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var input = $('salaChatTxt'), txt = input.value.trim();
    if (!txt || !room || room.status !== 'jugando') { if (txt) notice('La charla se abre cuando empieza la partida.'); return; }
    input.value = '';
    post('actions', { a: { t: 'chat', txt: txt } });
  });

  // ───────────── Arranque ─────────────

  (async function () {
    if (!api.isLoggedIn()) return needLogin();
    var crear = params.get('crear');
    try {
      if (!code && crear) {
        var made = await api.post('/rooms', { game: crear });
        code = made.code;
        history.replaceState(null, '', 'sala.html?c=' + code);
        await take(made);
      } else if (code) {
        await sync();
      } else {
        location.replace('aventuras.html');
        return;
      }
    } catch (e) {
      if (e.status === 401) return needLogin();
      return dead(e.message);
    }
    connect();
    watch();
  })();
})();
