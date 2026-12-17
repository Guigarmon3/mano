import { abrir, bloquear, capturaPantalla, puedeAbrir, teclaMedia } from './win.js';

function urlSegura(valor) {
  try {
    const u = new URL(valor);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function crearAcciones({ obs, getConfig }) {
  const acciones = {
    ping: {
      descripcion: 'Comprobar que el agente responde',
      async ejecutar() {
        return { message: 'Agente conectado' };
      },
    },

    'app.discord': {
      descripcion: 'Abrir Discord',
      async ejecutar() {
        const destino = getConfig().apps.discord || 'discord://';
        await abrir(destino);
        return { message: 'Abriendo Discord' };
      },
    },

    'app.obs': {
      descripcion: 'Abrir OBS',
      async ejecutar() {
        const ruta = getConfig().apps.obs;
        if (!puedeAbrir(ruta)) {
          throw new Error(`No encuentro OBS en "${ruta}". Cámbialo en server/config.json.`);
        }
        await abrir(ruta);
        return { message: 'Abriendo OBS' };
      },
    },

    'app.url': {
      descripcion: 'Abrir una URL',
      async ejecutar(payload = {}) {
        if (!urlSegura(payload.url)) throw new Error('URL no válida');
        await abrir(payload.url);
        return { message: 'Abriendo URL' };
      },
    },

    'media.playpause': {
      descripcion: 'Play / pausa',
      async ejecutar() {
        await teclaMedia('playpause');
        return { message: 'Play / pausa' };
      },
    },

    'media.next': {
      descripcion: 'Siguiente pista',
      async ejecutar() {
        await teclaMedia('next');
        return { message: 'Siguiente pista' };
      },
    },

    'media.prev': {
      descripcion: 'Pista anterior',
      async ejecutar() {
        await teclaMedia('prev');
        return { message: 'Pista anterior' };
      },
    },

    'media.volup': {
      descripcion: 'Subir volumen',
      async ejecutar() {
        await teclaMedia('volup', 3);
        return { message: 'Volumen +' };
      },
    },

    'media.voldown': {
      descripcion: 'Bajar volumen',
      async ejecutar() {
        await teclaMedia('voldown', 3);
        return { message: 'Volumen −' };
      },
    },

    'media.mute': {
      descripcion: 'Silenciar el sistema',
      async ejecutar() {
        await teclaMedia('mute');
        return { message: 'Silencio del sistema' };
      },
    },

    'system.lock': {
      descripcion: 'Bloquear Windows',
      async ejecutar() {
        await bloquear();
        return { message: 'PC bloqueado' };
      },
    },

    'system.screenshot': {
      descripcion: 'Abrir la captura de pantalla',
      async ejecutar() {
        await capturaPantalla();
        return { message: 'Captura de pantalla' };
      },
    },

    'obs.scene.next': {
      descripcion: 'Siguiente escena de OBS',
      async ejecutar() {
        const escena = await obs.escenaSiguiente(1);
        return { message: `Escena: ${escena}`, scene: escena };
      },
    },

    'obs.scene.prev': {
      descripcion: 'Escena anterior de OBS',
      async ejecutar() {
        const escena = await obs.escenaSiguiente(-1);
        return { message: `Escena: ${escena}`, scene: escena };
      },
    },

    'obs.scene.set': {
      descripcion: 'Ir a una escena concreta',
      async ejecutar(payload = {}) {
        const escena = await obs.irAEscena(payload.scene);
        return { message: `Escena: ${escena}`, scene: escena };
      },
    },

    'obs.mic.toggle': {
      descripcion: 'Silenciar / activar el micrófono',
      async ejecutar() {
        const silenciado = await obs.alternarMicrofono();
        return {
          message: silenciado ? 'Micrófono silenciado' : 'Micrófono activo',
          muted: silenciado,
        };
      },
    },

    'obs.record.toggle': {
      descripcion: 'Empezar / parar grabación',
      async ejecutar() {
        const activo = await obs.alternarGrabacion();
        return { message: activo ? 'Grabando' : 'Grabación detenida', active: activo };
      },
    },

    'obs.stream.toggle': {
      descripcion: 'Empezar / parar directo',
      async ejecutar() {
        const activo = await obs.alternarDirecto();
        return { message: activo ? 'En directo' : 'Directo detenido', active: activo };
      },
    },

    'obs.status': {
      descripcion: 'Consultar el estado de OBS',
      async ejecutar() {
        const estado = await obs.estado();
        return {
          message: estado.connected ? 'OBS conectado' : 'OBS sin conexión',
          ...estado,
        };
      },
    },
  };

  return acciones;
}

export function listaAcciones(acciones) {
  return Object.entries(acciones).map(([id, a]) => ({ id, descripcion: a.descripcion }));
}
