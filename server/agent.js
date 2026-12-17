import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import dgram from 'node:dgram';
import os from 'node:os';
import { WebSocketServer } from 'ws';
import { Obs } from './obs.js';
import { crearAcciones, listaAcciones } from './actions.js';

const SERVER_DIR = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(SERVER_DIR, '..');
const CONFIG_PATH = join(SERVER_DIR, 'config.json');
const DIST = join(ROOT, 'dist');
const VERSION = '0.1.0';

const DEFAULTS = {
  port: 8765,
  token: '',
  obs: {
    url: 'ws://127.0.0.1:4455',
    password: '',
    micInput: 'Mic/Aux',
  },
  apps: {
    discord: 'discord://',
    obs: 'C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe',
  },
};

async function cargarConfig() {
  let guardada = {};
  try {
    guardada = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  } catch {
    // primera ejecución
  }

  const config = {
    ...DEFAULTS,
    ...guardada,
    obs: { ...DEFAULTS.obs, ...(guardada.obs || {}) },
    apps: { ...DEFAULTS.apps, ...(guardada.apps || {}) },
  };

  let cambiada = false;
  if (!config.token) {
    config.token = randomBytes(4).toString('hex');
    cambiada = true;
  }
  if (cambiada || !existsSync(CONFIG_PATH)) {
    await writeFile(CONFIG_PATH, JSON.stringify(config, null, 2) + '\n');
  }
  return config;
}

const config = await cargarConfig();
const getConfig = () => config;
let obs;
let acciones;
const LAN = await ipPreferida();

function broadcast(mensaje) {
  const texto = JSON.stringify(mensaje);
  for (const cliente of wss.clients) {
    if (cliente.readyState === 1) cliente.send(texto);
  }
}

obs = new Obs(getConfig, (snapshot) => broadcast({ type: 'status', obs: snapshot }));
acciones = crearAcciones({ obs, getConfig });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
};

function esLocal(addr = '') {
  const limpia = addr.replace(/^::ffff:/, '');
  return limpia === '127.0.0.1' || limpia === '::1' || limpia === 'localhost';
}

function tokenDe(req, url) {
  return url.searchParams.get('token') || req.headers['x-mano-token'] || '';
}

function autorizado(req, url) {
  return esLocal(req.socket.remoteAddress) || tokenDe(req, url) === config.token;
}

function ipLan() {
  const candidatas = [];
  for (const [nombre, interfaces] of Object.entries(os.networkInterfaces())) {
    for (const i of interfaces || []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const virtual =
        /virtualbox|vmware|hyper-?v|vethernet|docker|wsl|loopback|tailscale|zerotier|vpn/i.test(
          nombre,
        ) || i.address.startsWith('192.168.56.');
      candidatas.push({ nombre, direccion: i.address, virtual });
    }
  }
  const reales = candidatas.filter((c) => !c.virtual);
  return (reales[0] || candidatas[0])?.direccion || 'localhost';
}

async function ipPreferida() {
  // El sistema elige la interfaz con ruta por defecto (la Wi-Fi/Ethernet real),
  // sin enviar ningún paquete.
  try {
    const ip = await new Promise((resolve, reject) => {
      const socket = dgram.createSocket('udp4');
      const temporizador = setTimeout(() => {
        try {
          socket.close();
        } catch {
          // ya cerrado
        }
        reject(new Error('Tiempo de espera'));
      }, 800);

      socket.once('error', (error) => {
        clearTimeout(temporizador);
        try {
          socket.close();
        } catch {
          // ya cerrado
        }
        reject(error);
      });

      socket.connect(53, '1.1.1.1', () => {
        clearTimeout(temporizador);
        const direccion = socket.address().address;
        socket.close();
        resolve(direccion);
      });
    });

    if (ip && !ip.startsWith('127.')) return ip;
  } catch {
    // sin ruta por defecto: usamos la lista de interfaces
  }
  return ipLan();
}

function cors(req, res) {
  const origen = req.headers.origin;
  if (origen && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origen)) {
    res.setHeader('Access-Control-Allow-Origin', origen);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Mano-Token');
  }
}

function json(res, codigo, datos) {
  const cuerpo = JSON.stringify(datos);
  res.writeHead(codigo, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(cuerpo),
    'Cache-Control': 'no-store',
  });
  res.end(cuerpo);
}

async function leerJSON(req) {
  let datos = '';
  for await (const chunk of req) {
    datos += chunk;
    if (datos.length > 1_000_000) throw new Error('Cuerpo demasiado grande');
  }
  if (!datos) return {};
  return JSON.parse(datos);
}

function configPublica() {
  return {
    port: config.port,
    obs: {
      url: config.obs.url,
      micInput: config.obs.micInput,
      hasPassword: Boolean(config.obs.password),
    },
    apps: { ...config.apps },
  };
}

function servirEstatico(req, res, url) {
  if (!existsSync(DIST)) {
    if (url.pathname === '/') {
      const html = `<!doctype html><meta charset="utf-8"><title>MANO agente</title>
      <style>body{background:#0a0907;color:#f4ead8;font:16px system-ui;padding:48px;max-width:620px}
      code{color:#ffb86b} a{color:#5ce1ff}</style>
      <h1>MANO · agente</h1>
      <p>El agente está funcionando. La interfaz de desarrollo está en
      <a href="http://localhost:5173">http://localhost:5173</a>.</p>
      <p>Para servir la interfaz desde aquí: <code>npm run build && npm start</code>.</p>
      <p>Estado: <a href="/api/status">/api/status</a></p>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
      return;
    }
    json(res, 404, { ok: false, error: 'Interfaz no compilada. Ejecuta npm run dev o npm run build.' });
    return;
  }

  let ruta = decodeURIComponent(url.pathname);
  if (ruta === '/') ruta = '/index.html';

  let archivo = resolve(DIST, '.' + ruta);
  if (!archivo.startsWith(DIST)) {
    json(res, 403, { ok: false, error: 'Prohibido' });
    return;
  }

  if (!existsSync(archivo) || !statSync(archivo).isFile()) {
    if (!extname(ruta)) {
      archivo = join(DIST, 'index.html');
    } else {
      json(res, 404, { ok: false, error: 'No encontrado' });
      return;
    }
  }

  const ext = extname(archivo).toLowerCase();
  const cache = /^\/(assets|mediapipe|models|fonts)\//.test(ruta)
    ? 'public, max-age=31536000, immutable'
    : 'no-store';
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  createReadStream(archivo).pipe(res);
}

const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  try {
    if (url.pathname === '/api/status' && req.method === 'GET') {
      if (!autorizado(req, url)) {
        json(res, 401, { ok: false, error: 'Token no válido' });
        return;
      }
      json(res, 200, {
        ok: true,
        version: VERSION,
        platform: process.platform,
        obs: obs.snapshot(),
        acciones: listaAcciones(acciones),
      });
      return;
    }

    if (url.pathname === '/api/pair' && req.method === 'GET') {
      if (!esLocal(req.socket.remoteAddress)) {
        json(res, 403, { ok: false, error: 'Solo desde localhost' });
        return;
      }
      json(res, 200, { ok: true, token: config.token, port: config.port, lan: LAN });
      return;
    }

    if (url.pathname === '/api/config' && req.method === 'GET') {
      if (!esLocal(req.socket.remoteAddress)) {
        json(res, 403, { ok: false, error: 'Solo desde localhost' });
        return;
      }
      json(res, 200, { ok: true, config: configPublica() });
      return;
    }

    if (url.pathname === '/api/config' && req.method === 'POST') {
      if (!esLocal(req.socket.remoteAddress)) {
        json(res, 403, { ok: false, error: 'Solo desde localhost' });
        return;
      }
      const cuerpo = await leerJSON(req);
      if (cuerpo.obs && typeof cuerpo.obs === 'object') {
        if (typeof cuerpo.obs.url === 'string' && cuerpo.obs.url.trim()) {
          const nueva = cuerpo.obs.url.trim();
          if (!/^wss?:\/\//i.test(nueva)) throw new Error('La URL de OBS debe empezar por ws:// o wss://');
          config.obs.url = nueva;
        }
        if (typeof cuerpo.obs.micInput === 'string') {
          config.obs.micInput = cuerpo.obs.micInput.trim() || 'Mic/Aux';
        }
        if (typeof cuerpo.obs.password === 'string' && cuerpo.obs.password !== '__KEEP__') {
          config.obs.password = cuerpo.obs.password;
        }
      }
      await writeFile(CONFIG_PATH, JSON.stringify(config, null, 2) + '\n');
      await obs.desconectar();
      json(res, 200, { ok: true, config: configPublica() });
      return;
    }

    if (url.pathname === '/api/obs/test' && req.method === 'POST') {
      if (!esLocal(req.socket.remoteAddress)) {
        json(res, 403, { ok: false, error: 'Solo desde localhost' });
        return;
      }
      try {
        const estado = await obs.conectar();
        json(res, 200, { ok: true, obs: estado });
      } catch (e) {
        json(res, 502, { ok: false, error: e.message, obs: obs.snapshot() });
      }
      return;
    }

    if (url.pathname.startsWith('/api/')) {
      json(res, 404, { ok: false, error: 'Ruta no encontrada' });
      return;
    }

    servirEstatico(req, res, url);
  } catch (e) {
    json(res, 500, { ok: false, error: e.message || 'Error interno' });
  }
});

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }
  if (!autorizado(req, url)) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  const local = esLocal(req.socket.remoteAddress);
  ws.send(
    JSON.stringify({
      type: 'hello',
      version: VERSION,
      local,
      obs: obs.snapshot(),
      acciones: listaAcciones(acciones),
    }),
  );

  ws.on('message', async (raw) => {
    let mensaje;
    try {
      mensaje = JSON.parse(raw.toString());
    } catch {
      ws.send(JSON.stringify({ type: 'ack', ok: false, error: 'JSON no válido' }));
      return;
    }

    if (mensaje.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', at: Date.now() }));
      return;
    }

    const { id, action, payload } = mensaje;
    const accion = acciones[action];

    if (!accion) {
      ws.send(JSON.stringify({ type: 'ack', id, ok: false, error: `Acción desconocida: ${action}` }));
      return;
    }

    const inicio = Date.now();
    try {
      const resultado = await accion.ejecutar(payload || {});
      const respuesta = {
        type: 'ack',
        id,
        ok: true,
        action,
        ms: Date.now() - inicio,
        ...resultado,
      };
      ws.send(JSON.stringify(respuesta));
      console.log(`[${new Date().toLocaleTimeString('es-ES')}] ${action} → ${resultado.message || 'ok'} (${respuesta.ms} ms)`);
    } catch (e) {
      ws.send(
        JSON.stringify({
          type: 'ack',
          id,
          ok: false,
          action,
          error: e.message || 'Error al ejecutar la acción',
          ms: Date.now() - inicio,
        }),
      );
      console.log(`[${new Date().toLocaleTimeString('es-ES')}] ${action} ✕ ${e.message}`);
    }
  });
});

const latido = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`El puerto ${config.port} ya está ocupado. Cierra la otra instancia de MANO.`);
    process.exit(1);
  }
  console.error(e);
});

server.listen(config.port, '0.0.0.0', () => {
  console.log('');
  console.log(`  MANO agente v${VERSION}`);
  console.log(`  API:      http://localhost:${config.port}/api/status`);
  console.log(`  Interfaz: http://localhost:5173  (npm run dev)`);
  if (existsSync(DIST)) console.log(`  Build:    http://localhost:${config.port}`);
  console.log(`  LAN:      http://${LAN}:${config.port}  token ${config.token}`);
  console.log(`  OBS:      ${config.obs.url}  (mic: ${config.obs.micInput})`);
  console.log('');

  // Intento silencioso: si OBS está abierto, la interfaz ya muestra la escena.
  setTimeout(() => {
    obs.conectar().catch(() => {});
  }, 900);
});

async function cerrar() {
  clearInterval(latido);
  for (const ws of wss.clients) ws.close();
  wss.close();
  server.close();
  await obs.desconectar();
  process.exit(0);
}

process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
