import OBSWebSocket from 'obs-websocket-js';

const AYUDA =
  'No se pudo conectar con OBS. Abre OBS, activa Herramientas → Servidor WebSocket y revisa la URL y la contraseña.';

function ordenarEscenas(scenes) {
  return (scenes || [])
    .slice()
    .sort((a, b) => (a.sceneIndex ?? 0) - (b.sceneIndex ?? 0))
    .map((s) => s.sceneName);
}

export class Obs {
  constructor(getConfig, onStatus) {
    this.getConfig = getConfig;
    this.onStatus = onStatus;
    this.obs = new OBSWebSocket();
    this.connected = false;
    this.connecting = null;
    this.currentScene = null;
    this.scenes = [];
    this.version = null;
    this.error = null;

    this.obs.on('ConnectionClosed', () => {
      this.connected = false;
      this.error = 'OBS cerró la conexión';
      this.emit();
    });

    this.obs.on('ConnectionError', (e) => {
      this.connected = false;
      this.error = e?.message || 'Error de conexión con OBS';
      this.emit();
    });

    this.obs.on('CurrentProgramSceneChanged', (e) => {
      this.currentScene = e.sceneName;
      this.emit();
    });

    this.obs.on('SceneListChanged', () => {
      this.refrescarEscenas().catch(() => {});
    });
  }

  snapshot() {
    return {
      connected: this.connected,
      url: this.getConfig().obs.url,
      currentScene: this.currentScene,
      scenes: this.scenes,
      version: this.version,
      error: this.error,
    };
  }

  emit() {
    try {
      this.onStatus?.(this.snapshot());
    } catch {
      // el estado nunca debe tumbar el agente
    }
  }

  async conectar() {
    if (this.connected) return this.snapshot();
    if (this.connecting) return this.connecting;

    this.connecting = (async () => {
      const { url, password } = this.getConfig().obs;
      if (!url) throw new Error('Falta la URL de OBS en Ajustes');

      try {
        const info = await this.obs.connect(url, password || undefined, { rpcVersion: 1 });
        this.connected = true;
        this.error = null;
        this.version = info?.obsWebSocketVersion || null;
        await this.refrescarEscenas();
        this.emit();
        return this.snapshot();
      } catch (e) {
        this.connected = false;
        this.error = `${AYUDA}${e?.message ? ` (${e.message})` : ''}`;
        this.emit();
        throw new Error(this.error);
      } finally {
        this.connecting = null;
      }
    })();

    return this.connecting;
  }

  async asegurar() {
    if (!this.connected) await this.conectar();
  }

  async refrescarEscenas() {
    const data = await this.obs.call('GetSceneList');
    this.scenes = ordenarEscenas(data.scenes);
    this.currentScene = data.currentProgramSceneName || this.currentScene;
  }

  async escenaSiguiente(delta) {
    await this.asegurar();
    const data = await this.obs.call('GetSceneList');
    const escenas = ordenarEscenas(data.scenes);
    if (!escenas.length) throw new Error('OBS no tiene escenas');

    const actual = data.currentProgramSceneName;
    const indice = Math.max(0, escenas.indexOf(actual));
    const siguiente = escenas[(indice + delta + escenas.length) % escenas.length];

    await this.obs.call('SetCurrentProgramScene', { sceneName: siguiente });
    this.scenes = escenas;
    this.currentScene = siguiente;
    this.error = null;
    this.emit();
    return siguiente;
  }

  async irAEscena(nombre) {
    if (!nombre) throw new Error('Falta el nombre de la escena');
    await this.asegurar();
    await this.obs.call('SetCurrentProgramScene', { sceneName: nombre });
    this.currentScene = nombre;
    this.error = null;
    this.emit();
    return nombre;
  }

  async alternarMicrofono() {
    const { micInput } = this.getConfig().obs;
    await this.asegurar();
    try {
      const r = await this.obs.call('ToggleInputMute', { inputName: micInput });
      this.error = null;
      this.emit();
      return Boolean(r.inputMuted);
    } catch (e) {
      if (e?.code === 600 || /not found|no existe/i.test(e?.message || '')) {
        throw new Error(
          `No encuentro la entrada de audio "${micInput}". Cámbiala en Ajustes → OBS.`,
        );
      }
      throw e;
    }
  }

  async alternarGrabacion() {
    await this.asegurar();
    const r = await this.obs.call('ToggleRecord');
    this.emit();
    return Boolean(r.outputActive);
  }

  async alternarDirecto() {
    await this.asegurar();
    const r = await this.obs.call('ToggleStream');
    this.emit();
    return Boolean(r.outputActive);
  }

  async estado() {
    if (!this.connected) return this.snapshot();
    try {
      await this.refrescarEscenas();
      this.error = null;
    } catch (e) {
      this.connected = false;
      this.error = e?.message || AYUDA;
    }
    this.emit();
    return this.snapshot();
  }

  async desconectar() {
    try {
      await this.obs.disconnect();
    } catch {
      // ya estaba cerrado
    }
    this.connected = false;
    this.currentScene = null;
    this.scenes = [];
    this.error = null;
    this.emit();
  }
}
