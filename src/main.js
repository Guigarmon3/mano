import './style.css';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import {
  clasificarGesto,
  detectarSwipe,
  limpiarHistorial,
  puntoPalma,
} from './gestures.js';
import {
  MODOS,
  ORDEN_GESTOS,
  etiquetaGesto,
  etiquetaSwipe,
  iconoGesto,
  iconoSwipe,
} from './acciones.js';

const $ = (selector) => document.querySelector(selector);

const ui = {
  estadoPc: $('#estado-pc'),
  textoPc: $('#texto-pc'),
  estadoCamara: $('#estado-camara'),
  textoCamara: $('#texto-camara'),
  abrirAjustes: $('#abrir-ajustes'),
  marco: $('#marco-camara'),
  video: $('#video'),
  lienzo: $('#lienzo'),
  vacio: $('#vacio'),
  vacioTitulo: $('#vacio-titulo'),
  vacioTexto: $('#vacio-texto'),
  activarCamara: $('#activar-camara'),
  hud: $('#hud'),
  hudMano: $('#hud-mano'),
  hudGesto: $('#hud-gesto'),
  hudFps: $('#hud-fps'),
  progreso: $('#progreso'),
  simuladores: $('#simuladores'),
  modos: $('#modos'),
  indicador: $('#modos-indicador'),
  pistaModo: $('#pista-modo'),
  obsLinea: $('#obs-linea'),
  obsLineaTexto: $('#obs-linea-texto'),
  gestos: $('#gestos'),
  swipes: $('#swipes'),
  gestoActivo: $('#gesto-activo'),
  registro: $('#registro'),
  limpiarRegistro: $('#limpiar-registro'),
  toast: $('#toast'),
  toastTexto: $('#toast-texto'),
  cajon: $('#cajon'),
  cajonFondo: $('#cajon-fondo'),
  cerrarAjustes: $('#cerrar-ajustes'),
  ajusteWs: $('#ajuste-ws'),
  conectarWs: $('#conectar-ws'),
  estadoWs: $('#estado-ws'),
  obsUrl: $('#ajuste-obs-url'),
  obsPass: $('#ajuste-obs-pass'),
  mic: $('#ajuste-mic'),
  guardarObs: $('#guardar-obs'),
  probarObs: $('#probar-obs'),
  notaObs: $('#nota-obs'),
  listaEscenas: $('#lista-escenas'),
  rapidas: $('#rapidas'),
  datoLan: $('#dato-lan'),
  datoToken: $('#dato-token'),
  copiarPair: $('#copiar-pair'),
};

const HOLD_MS = 420;
const COOLDOWN_MS = 620;
const SWIPE_COOLDOWN_MS = 760;
const PERDIDA_MS = 260;
const INTERVALO_DETECCION = 1000 / 30;
const CLAVES_MODOS = Object.keys(MODOS);

const NOMBRES_CORTOS = {
  palm: 'Palma',
  fist: 'Puño',
  peace: 'Victoria',
  thumbsUp: 'Pulgar',
};

const NOMBRES_SWIPE_CORTOS = {
  left: 'Izquierda',
  right: 'Derecha',
  up: 'Arriba',
  down: 'Abajo',
};

const estado = {
  modo: CLAVES_MODOS.includes(localStorage.getItem('mano.modo'))
    ? localStorage.getItem('mano.modo')
    : 'obs',
  ws: null,
  wsUrl: localStorage.getItem('mano.ws') || urlWsPorDefecto(),
  timerReconexion: null,
  primeraConexion: true,
  obs: null,
  pair: null,
  stream: null,
  camara: false,
  activando: false,
  landmarker: null,
  raf: null,
  ultimoVideoTime: -1,
  ultimaDeteccion: 0,
  fallosDeteccion: 0,
  hayMano: false,
  manoDesde: 0,
  destacado: null,
  ultimoGesto: null,
  ultimoGestoEn: 0,
  candidato: null,
  desde: 0,
  disparado: false,
  ultimoEvento: 0,
  ultimoSwipe: 0,
  suavizado: null,
  historial: [],
  contador: 0,
  pendientes: new Map(),
  cards: new Map(),
  swipeChips: new Map(),
  fpsMarcas: [],
  ultimoFps: 0,
  cargandoAjustes: false,
};

let timerToast = null;

// ---------------------------------------------------------------- utilidades

function urlWsPorDefecto() {
  const protocolo = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocolo}//${location.host}/ws`;
}

function horaCorta(fecha = new Date()) {
  return fecha.toLocaleTimeString('es-ES', { hour12: false });
}

function aviso(texto, tipo = 'info') {
  if (!texto) return;
  ui.toastTexto.textContent = texto;
  ui.toast.hidden = false;
  ui.toast.classList.remove('esta-visible', 'toast--error', 'toast--ok');
  if (tipo === 'error') ui.toast.classList.add('toast--error');
  if (tipo === 'ok') ui.toast.classList.add('toast--ok');
  requestAnimationFrame(() => ui.toast.classList.add('esta-visible'));
  clearTimeout(timerToast);
  timerToast = setTimeout(() => {
    ui.toast.classList.remove('esta-visible');
    setTimeout(() => {
      if (!ui.toast.classList.contains('esta-visible')) ui.toast.hidden = true;
    }, 380);
  }, 3400);
}

function notaObs(texto, tipo = '') {
  ui.notaObs.textContent = texto;
  ui.notaObs.classList.remove('esta-ok', 'esta-error');
  if (tipo === 'ok') ui.notaObs.classList.add('esta-ok');
  if (tipo === 'error') ui.notaObs.classList.add('esta-error');
}

function registrar({ hora = new Date(), etiqueta, detalle = '', tipo = 'ok' }) {
  const vacio = ui.registro.querySelector('.registro__vacio');
  if (vacio) vacio.remove();

  const li = document.createElement('li');
  li.className = `entrada entrada--${tipo}`;
  li.innerHTML =
    '<span class="entrada__hora"></span>' +
    '<span class="entrada__texto"><strong></strong><span></span></span>' +
    '<span class="entrada__estado"></span>';
  li.querySelector('.entrada__hora').textContent = horaCorta(hora);
  li.querySelector('strong').textContent = etiqueta;
  li.querySelector('.entrada__texto span').textContent = detalle;
  ui.registro.prepend(li);

  while (ui.registro.children.length > 40) ui.registro.lastElementChild.remove();
  return li;
}

function registroVacio() {
  ui.registro.replaceChildren();
  const li = document.createElement('li');
  li.className = 'registro__vacio';
  li.textContent = 'Aún no hay acciones. Haz un gesto delante de la cámara o prueba los botones de abajo.';
  ui.registro.appendChild(li);
}

function pulsarMarco() {
  ui.marco.classList.remove('esta-disparando');
  void ui.marco.offsetWidth;
  ui.marco.classList.add('esta-disparando');
  setTimeout(() => ui.marco.classList.remove('esta-disparando'), 620);
}

function vibrar(ms = 24) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // el móvil decidirá
  }
}

// ---------------------------------------------------------------- acciones

function enviarAccion(accion, etiqueta, { payload, origen = 'gesto' } = {}) {
  if (!accion) return;

  if (!estado.ws || estado.ws.readyState !== WebSocket.OPEN) {
    registrar({ etiqueta, detalle: 'El agente no está conectado', tipo: 'error' });
    aviso('Agente sin conexión. Arranca el PC con npm run agent.', 'error');
    return;
  }

  const id = ++estado.contador;
  const entrada = registrar({
    etiqueta,
    detalle: origen === 'prueba' ? 'Enviando · prueba manual' : 'Enviando…',
    tipo: 'pendiente',
  });

  estado.pendientes.set(id, { entrada });
  estado.ultimoEvento = performance.now();
  vibrar(origen === 'gesto' ? 26 : 14);

  try {
    estado.ws.send(JSON.stringify({ id, action: accion, payload }));
  } catch (e) {
    estado.pendientes.delete(id);
    entrada.classList.remove('entrada--pendiente');
    entrada.classList.add('entrada--error');
    entrada.querySelector('.entrada__texto span').textContent = e.message || 'No se pudo enviar';
  }
}

function alRecibir(mensaje) {
  if (mensaje.type === 'hello') {
    actualizarOBS(mensaje.obs);
    marcarPcConectado(true);
    if (estado.primeraConexion) {
      estado.primeraConexion = false;
      aviso(`Agente conectado · v${mensaje.version}`, 'ok');
    }
    return;
  }

  if (mensaje.type === 'status') {
    actualizarOBS(mensaje.obs);
    return;
  }

  if (mensaje.type === 'pong') return;

  if (mensaje.type !== 'ack') return;

  const pendiente = estado.pendientes.get(mensaje.id);
  estado.pendientes.delete(mensaje.id);

  if (!pendiente?.entrada) return;

  const entrada = pendiente.entrada;
  entrada.classList.remove('entrada--pendiente');
  entrada.classList.add(mensaje.ok ? 'entrada--ok' : 'entrada--error');
  entrada.querySelector('.entrada__texto span').textContent = mensaje.ok
    ? `${mensaje.message || 'Hecho'}${mensaje.ms != null ? ` · ${mensaje.ms} ms` : ''}`
    : mensaje.error || 'Error al ejecutar';

  if (mensaje.ok) aviso(mensaje.message || 'Hecho', 'ok');
  else aviso(mensaje.error || 'No se pudo ejecutar la acción', 'error');
}

// ---------------------------------------------------------------- WebSocket

function marcarPcConectado(conectado) {
  ui.estadoPc.classList.toggle('esta-ok', conectado);
  ui.estadoPc.classList.toggle('esta-error', !conectado && !estado.timerReconexion);
  ui.textoPc.textContent = conectado ? 'PC conectado' : 'PC sin conexión';
}

function conectarWS(url = estado.wsUrl, { manual = false } = {}) {
  clearTimeout(estado.timerReconexion);
  estado.timerReconexion = null;

  if (estado.ws) {
    const anterior = estado.ws;
    estado.ws = null;
    try {
      anterior.close();
    } catch {
      // ignorar
    }
  }

  if (!/^wss?:\/\//i.test(url)) {
    ui.estadoWs.textContent = 'URL no válida';
    ui.estadoWs.classList.add('esta-error');
    if (manual) aviso('La dirección debe empezar por ws:// o wss://', 'error');
    return;
  }

  let ws;
  try {
    ws = new WebSocket(url);
  } catch (e) {
    ui.estadoWs.textContent = 'No se pudo abrir';
    ui.estadoWs.classList.add('esta-error');
    aviso(e.message, 'error');
    return;
  }

  estado.ws = ws;
  estado.wsUrl = url;
  localStorage.setItem('mano.ws', url);
  ui.estadoWs.textContent = 'Conectando…';
  ui.estadoWs.classList.remove('esta-ok', 'esta-error');

  ws.addEventListener('open', () => {
    ui.estadoWs.textContent = 'Conectado';
    ui.estadoWs.classList.remove('esta-error');
    ui.estadoWs.classList.add('esta-ok');
    marcarPcConectado(true);
  });

  ws.addEventListener('message', (evento) => {
    let mensaje;
    try {
      mensaje = JSON.parse(evento.data);
    } catch {
      return;
    }
    alRecibir(mensaje);
  });

  ws.addEventListener('close', () => {
    if (estado.ws !== ws) return;

    for (const pendiente of estado.pendientes.values()) {
      const entrada = pendiente.entrada;
      entrada.classList.remove('entrada--pendiente');
      entrada.classList.add('entrada--error');
      entrada.querySelector('.entrada__texto span').textContent = 'Conexión perdida';
    }
    estado.pendientes.clear();

    ui.estadoWs.textContent = 'Sin conexión';
    ui.estadoWs.classList.remove('esta-ok');
    ui.estadoWs.classList.add('esta-error');
    marcarPcConectado(false);
    if (manual) aviso('No pude conectar con el agente', 'error');
    estado.timerReconexion = setTimeout(() => conectarWS(url), 3000);
  });

  ws.addEventListener('error', () => {
    if (estado.ws === ws) marcarPcConectado(false);
  });
}

// ---------------------------------------------------------------- modos

function construirModos() {
  for (const [clave, modo] of Object.entries(MODOS)) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'boton-modo';
    boton.dataset.modo = clave;
    boton.textContent = modo.nombre;
    boton.setAttribute('role', 'tab');
    boton.setAttribute('aria-selected', String(clave === estado.modo));
    boton.addEventListener('click', () => aplicarModo(clave));
    ui.modos.appendChild(boton);
  }
}

function aplicarModo(clave, silencioso = false) {
  if (!MODOS[clave]) return;
  estado.modo = clave;
  localStorage.setItem('mano.modo', clave);
  document.body.dataset.modo = clave;

  const indice = CLAVES_MODOS.indexOf(clave);
  ui.indicador.style.transform = `translateX(${indice * 100}%)`;
  for (const boton of ui.modos.querySelectorAll('.boton-modo')) {
    boton.setAttribute('aria-selected', String(boton.dataset.modo === clave));
  }

  ui.pistaModo.textContent = MODOS[clave].pista;

  estado.candidato = null;
  estado.desde = performance.now();
  estado.disparado = false;

  renderizarGestos();
  renderizarSwipes();
  renderizarSimuladores();
  actualizarGestoUI(null, null, 0);

  if (!silencioso) aviso(`Modo ${MODOS[clave].nombre}`, 'ok');
}

function renderizarGestos() {
  const modo = MODOS[estado.modo];
  ui.gestos.replaceChildren();
  estado.cards.clear();

  for (const gesto of ORDEN_GESTOS) {
    const mapping = modo.gestos[gesto] || {};
    const card = document.createElement('div');
    card.className = 'gesto';
    card.dataset.gesto = gesto;

    const etiquetaMantener = mapping.mantener
      ? `<span class="gesto__mantener">Mantén ${(mapping.mantener / 1000)
          .toFixed(1)
          .replace('.', ',')} s</span>`
      : '';

    card.innerHTML =
      `<div class="gesto__cabecera">` +
      `<span class="gesto__icono">${iconoGesto(gesto)}</span>` +
      `${etiquetaMantener}` +
      `</div>` +
      `<span class="gesto__nombre">${etiquetaGesto(gesto)}</span>` +
      `<span class="gesto__accion${mapping.accion ? '' : ' gesto__accion--vacia'}">${
        mapping.accion ? mapping.etiqueta : 'Sin acción'
      }</span>`;

    ui.gestos.appendChild(card);
    estado.cards.set(gesto, card);
  }
}

function renderizarSwipes() {
  const swipes = MODOS[estado.modo].swipes || {};
  ui.swipes.replaceChildren();
  estado.swipeChips.clear();

  for (const [direccion, mapping] of Object.entries(swipes)) {
    if (!mapping?.accion) continue;
    const chip = document.createElement('div');
    chip.className = 'swipe';
    chip.dataset.swipe = direccion;
    chip.title = `${etiquetaSwipe(direccion)} · ${mapping.etiqueta}`;
    chip.innerHTML = `${iconoSwipe(direccion)}<strong>${mapping.etiqueta}</strong>`;
    ui.swipes.appendChild(chip);
    estado.swipeChips.set(direccion, chip);
  }
}

function crearChipPrueba(icono, texto, titulo, alPulsar) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'chip-prueba';
  boton.title = titulo;
  boton.innerHTML = `${icono}<span>${texto}</span>`;
  boton.addEventListener('click', () => {
    boton.classList.add('esta-lanzado');
    setTimeout(() => boton.classList.remove('esta-lanzado'), 680);
    alPulsar();
  });
  return boton;
}

function renderizarSimuladores() {
  const modo = MODOS[estado.modo];
  ui.simuladores.replaceChildren();

  for (const gesto of ORDEN_GESTOS) {
    const mapping = modo.gestos[gesto];
    if (!mapping?.accion) continue;
    ui.simuladores.appendChild(
      crearChipPrueba(
        iconoGesto(gesto),
        NOMBRES_CORTOS[gesto] || etiquetaGesto(gesto),
        `${etiquetaGesto(gesto)} · ${mapping.etiqueta}`,
        () => simularGesto(gesto),
      ),
    );
  }

  for (const [direccion, mapping] of Object.entries(modo.swipes || {})) {
    if (!mapping?.accion) continue;
    ui.simuladores.appendChild(
      crearChipPrueba(
        iconoSwipe(direccion),
        NOMBRES_SWIPE_CORTOS[direccion] || etiquetaSwipe(direccion),
        `${etiquetaSwipe(direccion)} · ${mapping.etiqueta}`,
        () => simularSwipe(direccion),
      ),
    );
  }
}

function simularGesto(gesto) {
  const mapping = MODOS[estado.modo].gestos[gesto];
  if (!mapping?.accion) return;
  if (mapping.accion === 'system.lock' && !window.confirm('¿Bloquear el PC ahora?')) return;
  destacarGesto(gesto);
  pulsarMarco();
  enviarAccion(mapping.accion, `${etiquetaGesto(gesto)} · ${mapping.etiqueta}`, {
    origen: 'prueba',
  });
}

function simularSwipe(direccion) {
  const mapping = MODOS[estado.modo].swipes?.[direccion];
  if (!mapping?.accion) return;
  destacarSwipe(direccion);
  pulsarMarco();
  enviarAccion(mapping.accion, `${etiquetaSwipe(direccion)} · ${mapping.etiqueta}`, {
    origen: 'prueba',
  });
}

function destacarGesto(gesto) {
  const card = estado.cards.get(gesto);
  if (!card) return;
  estado.destacado = { gesto, hasta: performance.now() + 720 };
  card.classList.add('esta-activo');
  setTimeout(() => {
    if (estado.candidato !== gesto && performance.now() >= (estado.destacado?.hasta || 0)) {
      card.classList.remove('esta-activo');
    }
  }, 720);
}

function destacarSwipe(direccion) {
  const chip = estado.swipeChips.get(direccion);
  if (!chip) return;
  chip.classList.add('esta-lanzado');
  setTimeout(() => chip.classList.remove('esta-lanzado'), 720);
}

// ---------------------------------------------------------------- OBS

function actualizarOBS(obs) {
  if (!obs) return;
  estado.obs = obs;

  const conectado = Boolean(obs.connected);
  ui.obsLinea.classList.toggle('esta-conectado', conectado);
  if (conectado) {
    ui.obsLineaTexto.textContent = obs.currentScene
      ? `OBS · ${obs.currentScene}`
      : 'OBS conectado';
    ui.obsLinea.title = 'Abrir ajustes de OBS';
  } else {
    ui.obsLineaTexto.textContent = 'OBS sin conexión';
    ui.obsLinea.title = obs.error || 'Abre los ajustes para conectar OBS';
  }

  renderizarEscenas();
}

function renderizarEscenas() {
  ui.listaEscenas.replaceChildren();

  if (!estado.obs?.connected) {
    const p = document.createElement('p');
    p.className = 'nota';
    p.textContent = 'Conecta OBS para ver y cambiar sus escenas desde aquí.';
    ui.listaEscenas.appendChild(p);
    return;
  }

  for (const nombre of estado.obs.scenes || []) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'escena-chip';
    boton.textContent = nombre;
    if (nombre === estado.obs.currentScene) boton.classList.add('esta-actual');
    boton.addEventListener('click', () =>
      enviarAccion('obs.scene.set', `Escena · ${nombre}`, {
        payload: { scene: nombre },
        origen: 'ajuste',
      }),
    );
    ui.listaEscenas.appendChild(boton);
  }
}

// ---------------------------------------------------------------- cámara

function mensajeCamara(error) {
  switch (error?.name) {
    case 'NotAllowedError':
      return 'Permiso de cámara denegado. Pulsa el candado de la barra de direcciones y permite la cámara.';
    case 'NotFoundError':
      return 'No encuentro ninguna cámara conectada.';
    case 'NotReadableError':
      return 'La cámara está en uso por otra aplicación.';
    case 'OverconstrainedError':
      return 'La cámara no acepta esa resolución.';
    default:
      return error?.message || 'No se pudo abrir la cámara.';
  }
}

async function cargarModelo() {
  if (estado.landmarker) return;

  try {
    const vision = await FilesetResolver.forVisionTasks('/mediapipe');
    const opciones = (delegate) => ({
      baseOptions: {
        modelAssetPath: '/models/hand_landmarker.task',
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    });

    try {
      estado.landmarker = await HandLandmarker.createFromOptions(vision, opciones('GPU'));
    } catch {
      estado.landmarker = await HandLandmarker.createFromOptions(vision, opciones('CPU'));
    }
  } catch (error) {
    const fallo = new Error('No pude cargar el modelo de mano');
    fallo.name = 'ErrorModelo';
    fallo.causa = error;
    throw fallo;
  }
}

async function activarCamara() {
  if (estado.camara || estado.activando) return;

  estado.activando = true;
  ui.activarCamara.disabled = true;
  ui.activarCamara.querySelector('span').textContent = 'Pidiendo cámara…';
  ui.vacioTexto.textContent = 'Concede el permiso de cámara cuando el navegador lo pida.';

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: 'user',
      },
      audio: false,
    });

    estado.stream = stream;
    ui.video.srcObject = stream;
    await ui.video.play();

    estado.camara = true;
    estado.fallosDeteccion = 0;
    ui.video.classList.add('esta-visible');
    ui.lienzo.classList.add('esta-visible');
    ui.vacio.classList.add('esta-oculto');
    ui.hud.classList.add('esta-visible');
    ui.hudMano.textContent = 'CARGANDO MODELO';
    ui.hudGesto.textContent = '…';
    marcarCamara(true);

    await cargarModelo();
    if (!estado.raf) bucle();
  } catch (error) {
    detenerStream();
    estado.camara = false;
    ui.video.classList.remove('esta-visible');
    ui.lienzo.classList.remove('esta-visible');
    ui.vacio.classList.remove('esta-oculto');
    ui.hud.classList.remove('esta-visible');
    marcarCamara(false);

    if (error?.name === 'ErrorModelo') {
      ui.vacioTitulo.textContent = 'Falta el modelo de mano';
      ui.vacioTexto.textContent =
        'No pude cargar MediaPipe. Ejecuta «npm run setup» en el PC y recarga la página.';
      aviso('No pude cargar el modelo de MediaPipe. Ejecuta npm run setup.', 'error');
    } else {
      ui.vacioTitulo.textContent = 'No pude abrir la cámara';
      ui.vacioTexto.textContent = mensajeCamara(error);
      aviso(mensajeCamara(error), 'error');
    }
  } finally {
    estado.activando = false;
    ui.activarCamara.disabled = false;
    ui.activarCamara.querySelector('span').textContent = 'Activar cámara';
  }
}

function detenerStream() {
  if (!estado.stream) return;
  for (const pista of estado.stream.getTracks()) pista.stop();
  estado.stream = null;
  ui.video.srcObject = null;
}

function apagarCamara({ avisar = true } = {}) {
  estado.camara = false;
  if (estado.raf) cancelAnimationFrame(estado.raf);
  estado.raf = null;
  detenerStream();

  ui.video.classList.remove('esta-visible');
  ui.lienzo.classList.remove('esta-visible');
  ui.vacio.classList.remove('esta-oculto');
  ui.hud.classList.remove('esta-visible');
  ui.hudMano.textContent = 'SIN MANO';
  ui.hudGesto.textContent = '—';
  ui.hudFps.textContent = '— fps';

  estado.suavizado = null;
  estado.historial.length = 0;
  estado.candidato = null;
  estado.hayMano = false;
  estado.ultimoVideoTime = -1;

  const contexto = ui.lienzo.getContext('2d');
  contexto?.clearRect(0, 0, ui.lienzo.width, ui.lienzo.height);

  marcarCamara(false);
  actualizarGestoUI(null, null, 0);

  ui.vacioTitulo.textContent = 'Tu mano es el mando';
  ui.vacioTexto.textContent =
    'Enciende la cámara, pon la mano a medio metro y prueba los gestos. El vídeo no sale de este ordenador.';

  if (avisar) aviso('Cámara apagada');}

function marcarCamara(activa) {
  ui.estadoCamara.classList.toggle('esta-ok', activa);
  ui.estadoCamara.classList.toggle('esta-andando', activa);
  ui.textoCamara.textContent = activa ? 'Cámara activa' : 'Cámara apagada';
}

// ---------------------------------------------------------------- bucle

function bucle() {
  estado.raf = null;
  if (!estado.camara) return;
  estado.raf = requestAnimationFrame(bucle);

  const video = ui.video;
  if (!estado.landmarker || video.readyState < 2 || !video.videoWidth) return;
  if (video.currentTime === estado.ultimoVideoTime) return;

  estado.ultimoVideoTime = video.currentTime;
  const ahora = performance.now();

  if (ahora - estado.ultimaDeteccion < INTERVALO_DETECCION) return;
  estado.ultimaDeteccion = ahora;

  let resultado;
  try {
    resultado = estado.landmarker.detectForVideo(video, ahora);
    estado.fallosDeteccion = 0;
  } catch (error) {
    estado.fallosDeteccion += 1;
    if (estado.fallosDeteccion === 1) console.error(error);
    if (estado.fallosDeteccion > 14) {
      aviso('MediaPipe dejó de responder. Recarga la página.', 'error');
      apagarCamara({ avisar: false });
    }
    return;
  }

  procesar(resultado, ahora);
  dibujar(resultado);
  contarFps(ahora);
}

function procesar(resultado, ahora) {
  const landmarks = resultado?.landmarks?.[0] || null;
  estado.hayMano = Boolean(landmarks);

  if (!landmarks) {
    estado.suavizado = null;
    estado.historial.length = 0;
    estado.manoDesde = 0;
    gestionarGesto(null, ahora);
    return;
  }

  if (!estado.manoDesde) estado.manoDesde = ahora;

  const palma = puntoPalma(landmarks);
  if (!estado.suavizado) {
    estado.suavizado = { x: palma.x, y: palma.y };
  } else {
    const suavidad = 0.45;
    estado.suavizado.x += (palma.x - estado.suavizado.x) * suavidad;
    estado.suavizado.y += (palma.y - estado.suavizado.y) * suavidad;
  }

  estado.historial.push({ ...estado.suavizado, t: ahora });
  limpiarHistorial(estado.historial, ahora, 360);

  if (
    ahora - estado.manoDesde > 320 &&
    ahora - estado.ultimoSwipe > SWIPE_COOLDOWN_MS &&
    ahora - estado.ultimoEvento > COOLDOWN_MS
  ) {
    const direccion = detectarSwipe(estado.historial, ahora, { umbral: 0.17, ventana: 360 });
    const mapping = direccion ? MODOS[estado.modo].swipes?.[direccion] : null;

    if (direccion && mapping?.accion) {
      estado.ultimoSwipe = ahora;
      estado.historial.length = 0;
      estado.candidato = null;
      estado.desde = ahora;
      estado.disparado = false;
      destacarSwipe(direccion);
      pulsarMarco();
      enviarAccion(mapping.accion, `${etiquetaSwipe(direccion)} · ${mapping.etiqueta}`, {
        origen: 'gesto',
      });
    }
  }

  gestionarGesto(clasificarGesto(landmarks), ahora);
}

function enMovimiento(ahora) {
  const historial = estado.historial;
  if (historial.length < 3) return false;

  const ultimo = historial[historial.length - 1];
  let maximo = 0;
  for (let i = historial.length - 1; i >= 0; i -= 1) {
    if (ahora - historial[i].t > 250) break;
    maximo = Math.max(maximo, Math.hypot(historial[i].x - ultimo.x, historial[i].y - ultimo.y));
  }
  return maximo > 0.05;
}

function gestionarGesto(bruto, ahora) {
  if (bruto) {
    estado.ultimoGesto = bruto;
    estado.ultimoGestoEn = ahora;
  }

  const vigente =
    bruto || (ahora - estado.ultimoGestoEn < PERDIDA_MS ? estado.ultimoGesto : null);

  if (vigente !== estado.candidato) {
    estado.candidato = vigente;
    estado.desde = ahora;
    estado.disparado = false;
  }

  const mapping = vigente ? MODOS[estado.modo].gestos[vigente] : null;

  if (vigente && estado.hayMano && enMovimiento(ahora)) {
    estado.desde = ahora;
    estado.disparado = false;
  }

  const hold = mapping?.mantener ?? HOLD_MS;
  const transcurrido = Math.max(0, ahora - estado.desde);
  const progreso = mapping?.accion ? Math.min(1, transcurrido / hold) : 0;

  actualizarGestoUI(vigente, mapping, progreso);

  if (!mapping?.accion || !estado.hayMano) return;

  if (!estado.disparado && transcurrido >= hold && ahora - estado.ultimoEvento > COOLDOWN_MS) {
    estado.disparado = true;
    destacarGesto(vigente);
    pulsarMarco();
    enviarAccion(mapping.accion, `${etiquetaGesto(vigente)} · ${mapping.etiqueta}`, {
      origen: 'gesto',
    });
  }
}

function actualizarGestoUI(vigente, mapping, progreso) {
  const activo = Boolean(vigente && mapping?.accion);

  ui.marco.classList.toggle('esta-activo', activo);

  const mostrarProgreso = activo && progreso > 0.02 && progreso < 0.999;
  ui.progreso.classList.toggle('esta-visible', mostrarProgreso);
  ui.progreso.firstElementChild.style.transform = `scaleX(${progreso.toFixed(3)})`;

  if (vigente) {
    ui.hudGesto.textContent = etiquetaGesto(vigente);
    ui.hudMano.textContent = 'MANO EN CUADRO';
  } else {
    ui.hudGesto.textContent = '—';
    ui.hudMano.textContent = estado.hayMano ? 'MANO EN CUADRO' : 'SIN MANO';
  }

  ui.gestoActivo.textContent = vigente
    ? mapping?.accion
      ? progreso >= 1
        ? 'lanzado'
        : 'detectado'
      : 'sin acción'
    : 'en espera';

  const ahora = performance.now();
  const resaltado = estado.destacado && estado.destacado.hasta > ahora ? estado.destacado.gesto : null;

  for (const [gesto, card] of estado.cards) {
    card.classList.toggle('esta-activo', (activo && gesto === vigente) || gesto === resaltado);
  }
}

function contarFps(ahora) {
  estado.fpsMarcas.push(ahora);
  const limite = ahora - 1000;
  while (estado.fpsMarcas.length && estado.fpsMarcas[0] < limite) estado.fpsMarcas.shift();

  if (ahora - estado.ultimoFps > 450) {
    ui.hudFps.textContent = `${estado.fpsMarcas.length} fps`;
    estado.ultimoFps = ahora;
  }
}

// ---------------------------------------------------------------- dibujo

const CONEXIONES = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

const PUNTAS = new Set([4, 8, 12, 16, 20]);

function dibujar(resultado) {
  const contexto = ui.lienzo.getContext('2d');
  if (!contexto) return;

  const rect = ui.lienzo.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const ancho = Math.max(1, Math.round(rect.width * dpr));
  const alto = Math.max(1, Math.round(rect.height * dpr));

  if (ui.lienzo.width !== ancho || ui.lienzo.height !== alto) {
    ui.lienzo.width = ancho;
    ui.lienzo.height = alto;
  }

  contexto.setTransform(dpr, 0, 0, dpr, 0, 0);
  contexto.clearRect(0, 0, rect.width, rect.height);

  const landmarks = resultado?.landmarks?.[0];
  if (!landmarks) return;

  const videoAncho = ui.video.videoWidth || 16;
  const videoAlto = ui.video.videoHeight || 9;
  const escala = Math.max(rect.width / videoAncho, rect.height / videoAlto);
  const anchoDibujo = videoAncho * escala;
  const altoDibujo = videoAlto * escala;
  const offsetX = (rect.width - anchoDibujo) / 2;
  const offsetY = (rect.height - altoDibujo) / 2;

  const punto = (indice) => ({
    x: offsetX + (1 - landmarks[indice].x) * anchoDibujo,
    y: offsetY + landmarks[indice].y * altoDibujo,
  });

  const palma = [0, 1, 5, 9, 13, 17].map(punto);
  contexto.beginPath();
  contexto.moveTo(palma[0].x, palma[0].y);
  for (let i = 1; i < palma.length; i += 1) contexto.lineTo(palma[i].x, palma[i].y);
  contexto.closePath();
  contexto.fillStyle = 'rgba(255, 180, 105, 0.07)';
  contexto.fill();

  contexto.save();
  contexto.lineCap = 'round';
  contexto.lineJoin = 'round';
  contexto.strokeStyle = 'rgba(255, 205, 155, 0.55)';
  contexto.lineWidth = 1.4;
  contexto.shadowColor = 'rgba(255, 170, 90, 0.45)';
  contexto.shadowBlur = 8;

  for (const [a, b] of CONEXIONES) {
    const inicio = punto(a);
    const fin = punto(b);
    contexto.beginPath();
    contexto.moveTo(inicio.x, inicio.y);
    contexto.lineTo(fin.x, fin.y);
    contexto.stroke();
  }

  for (let i = 0; i < landmarks.length; i += 1) {
    const p = punto(i);
    const esPunta = PUNTAS.has(i);
    contexto.beginPath();
    contexto.arc(p.x, p.y, esPunta ? 3.4 : i === 0 ? 4.2 : 2.2, 0, Math.PI * 2);
    contexto.fillStyle = esPunta ? '#ffd9ad' : 'rgba(255, 240, 220, 0.85)';
    contexto.shadowColor = 'rgba(255, 170, 90, 0.85)';
    contexto.shadowBlur = esPunta ? 14 : 7;
    contexto.fill();
  }

  contexto.restore();
}

// ---------------------------------------------------------------- ajustes

async function api(ruta, opciones = {}) {
  let respuesta;
  try {
    respuesta = await fetch(ruta, {
      headers: { 'Content-Type': 'application/json' },
      ...opciones,
    });
  } catch {
    throw new Error('No puedo conectar con el agente. Arranca «npm run agent».');
  }

  let datos = {};
  try {
    datos = await respuesta.json();
  } catch {
    // respuesta sin cuerpo
  }

  if (!respuesta.ok) {
    const error = new Error(datos.error || `Error ${respuesta.status}`);
    error.datos = datos;
    throw error;
  }
  return datos;
}

async function cargarAjustes({ silencioso = false } = {}) {
  if (estado.cargandoAjustes) return;
  estado.cargandoAjustes = true;

  try {
    const datos = await api('/api/config');
    if (datos.config) {
      ui.obsUrl.value = datos.config.obs.url || '';
      ui.mic.value = datos.config.obs.micInput || 'Mic/Aux';
      ui.obsPass.value = '';
      ui.obsPass.placeholder = datos.config.obs.hasPassword ? '•••••• (guardada)' : 'Sin contraseña';
    }
  } catch (error) {
    if (!silencioso) notaObs(`No pude leer la configuración: ${error.message}`, 'error');
  }

  try {
    const par = await api('/api/pair');
    estado.pair = par;
    ui.datoLan.textContent = `http://${par.lan}:${par.port}`;
    ui.datoToken.textContent = par.token;
  } catch {
    estado.pair = null;
    ui.datoLan.textContent = 'Solo desde el PC';
    ui.datoToken.textContent = '—';
  } finally {
    estado.cargandoAjustes = false;
  }
}

async function guardarOBS() {
  const obs = {
    url: ui.obsUrl.value.trim(),
    micInput: ui.mic.value.trim() || 'Mic/Aux',
    password: ui.obsPass.value || '__KEEP__',
  };

  ui.guardarObs.disabled = true;
  notaObs('Guardando…');

  try {
    const datos = await api('/api/config', {
      method: 'POST',
      body: JSON.stringify({ obs }),
    });

    ui.obsPass.value = '';
    ui.obsPass.placeholder = datos.config.obs.hasPassword ? '•••••• (guardada)' : 'Sin contraseña';
    notaObs('Guardado. Probando conexión…');
    await probarOBS();
  } catch (error) {
    notaObs(error.message, 'error');
    aviso(error.message, 'error');
  } finally {
    ui.guardarObs.disabled = false;
  }
}

async function probarOBS() {
  ui.probarObs.disabled = true;
  notaObs('Conectando con OBS…');

  try {
    const datos = await api('/api/obs/test', { method: 'POST' });
    actualizarOBS(datos.obs);
    const escenas = datos.obs?.scenes?.length || 0;
    notaObs(
      `OBS conectado · ${escenas} ${escenas === 1 ? 'escena' : 'escenas'}${
        datos.obs?.version ? ` · WebSocket ${datos.obs.version}` : ''
      }`,
      'ok',
    );
    aviso('OBS conectado', 'ok');
  } catch (error) {
    if (error.datos?.obs) actualizarOBS(error.datos.obs);
    notaObs(error.message, 'error');
    aviso('No se pudo conectar con OBS', 'error');
  } finally {
    ui.probarObs.disabled = false;
  }
}

function aplicarWsDesdeAjustes() {
  const url = ui.ajusteWs.value.trim() || urlWsPorDefecto();
  if (!/^wss?:\/\//i.test(url)) {
    ui.estadoWs.textContent = 'URL no válida';
    ui.estadoWs.classList.add('esta-error');
    return;
  }
  ui.estadoWs.classList.remove('esta-error', 'esta-ok');
  ui.estadoWs.textContent = 'Conectando…';
  conectarWS(url, { manual: true });
}

async function copiarEmparejamiento() {
  if (!estado.pair) {
    aviso('Abre esta interfaz desde el PC para ver los datos de red.', 'error');
    return;
  }
  const texto = `MANO · agente\nRed: http://${estado.pair.lan}:${estado.pair.port}\nToken: ${estado.pair.token}`;
  try {
    await navigator.clipboard.writeText(texto);
    aviso('Datos de emparejamiento copiados', 'ok');
  } catch {
    aviso('No pude copiar. Selecciona el texto a mano.', 'error');
  }
}

function abrirAjustes() {
  ui.cajonFondo.hidden = false;
  requestAnimationFrame(() => {
    ui.cajonFondo.classList.add('esta-visible');
    ui.cajon.classList.add('esta-abierto');
  });
  ui.cajon.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  cargarAjustes();
  setTimeout(() => ui.cerrarAjustes.focus(), 250);
}

function cerrarAjustesPuerta() {
  ui.cajon.classList.remove('esta-abierto');
  ui.cajonFondo.classList.remove('esta-visible');
  ui.cajon.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  setTimeout(() => {
    ui.cajonFondo.hidden = true;
  }, 420);
  ui.abrirAjustes.focus();
}

function construirRapidas() {
  const acciones = [
    { accion: 'ping', etiqueta: 'Probar agente' },
    { accion: 'app.discord', etiqueta: 'Abrir Discord' },
    { accion: 'app.obs', etiqueta: 'Abrir OBS' },
    { accion: 'obs.mic.toggle', etiqueta: 'Micrófono OBS' },
    { accion: 'obs.record.toggle', etiqueta: 'Grabar / parar' },
    { accion: 'obs.stream.toggle', etiqueta: 'Directo / parar' },
    { accion: 'media.playpause', etiqueta: 'Play / pausa' },
    { accion: 'media.mute', etiqueta: 'Silenciar sistema' },
    { accion: 'system.screenshot', etiqueta: 'Captura de pantalla' },
    { accion: 'system.lock', etiqueta: 'Bloquear PC', peligro: true },
  ];

  ui.rapidas.replaceChildren();

  for (const item of acciones) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = `rapida${item.peligro ? ' rapida--peligro' : ''}`;
    boton.textContent = item.etiqueta;
    boton.addEventListener('click', () => {
      if (item.peligro && !window.confirm('¿Bloquear el PC ahora?')) return;
      enviarAccion(item.accion, item.etiqueta, { origen: 'ajuste' });
    });
    ui.rapidas.appendChild(boton);
  }

  const camara = document.createElement('button');
  camara.type = 'button';
  camara.className = 'rapida';
  camara.textContent = 'Encender / apagar cámara';
  camara.addEventListener('click', () => {
    if (estado.camara) apagarCamara();
    else activarCamara();
  });
  ui.rapidas.appendChild(camara);
}

// ---------------------------------------------------------------- eventos

function enlazarEventos() {
  ui.abrirAjustes.addEventListener('click', abrirAjustes);
  ui.cerrarAjustes.addEventListener('click', cerrarAjustesPuerta);
  ui.cajonFondo.addEventListener('click', cerrarAjustesPuerta);
  ui.obsLinea.addEventListener('click', abrirAjustes);

  ui.activarCamara.addEventListener('click', activarCamara);
  ui.estadoCamara.addEventListener('click', () => {
    if (estado.camara) apagarCamara();
  });

  ui.limpiarRegistro.addEventListener('click', () => {
    registroVacio();
    aviso('Registro limpio');
  });

  ui.guardarObs.addEventListener('click', guardarOBS);
  ui.probarObs.addEventListener('click', probarOBS);
  ui.conectarWs.addEventListener('click', aplicarWsDesdeAjustes);
  ui.copiarPair.addEventListener('click', copiarEmparejamiento);

  ui.ajusteWs.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') aplicarWsDesdeAjustes();
  });

  ui.obsPass.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') guardarOBS();
  });

  window.addEventListener('keydown', (evento) => {
    if (evento.target instanceof HTMLElement && evento.target.closest('input, textarea')) return;

    if (evento.key === 'Escape') {
      if (ui.cajon.classList.contains('esta-abierto')) cerrarAjustesPuerta();
      return;
    }

    const atajos = { 1: CLAVES_MODOS[0], 2: CLAVES_MODOS[1], 3: CLAVES_MODOS[2] };
    if (atajos[evento.key]) aplicarModo(atajos[evento.key]);
  });
}

// ---------------------------------------------------------------- arranque

function iniciar() {
  document.body.dataset.modo = estado.modo;
  construirModos();
  construirRapidas();
  enlazarEventos();
  aplicarModo(estado.modo, true);
  registroVacio();

  ui.ajusteWs.value = estado.wsUrl;
  conectarWS();

  cargarAjustes({ silencioso: true });
}

iniciar();
