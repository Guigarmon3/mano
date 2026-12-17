# MANO

Tu mano es el mando. Una app local que mira tu mano con la cámara y dispara acciones en Windows: escenas de OBS, micrófono, Discord, música, volumen o bloquear el PC.

Sin nube, sin cuentas y sin mandos: la cámara, el modelo de mano y las decisiones se quedan en tu ordenador.

```
Cámara → MediaPipe Hand Landmarker → gestos → WebSocket → agente Node → Windows
```

**Estado:** fase 0 terminada. Laboratorio de gestos en el navegador + agente de PC. La app Android con CameraX llega en la fase 1.

---

## Arrancar

Requisitos: Windows 10/11, Node 20 o superior, una webcam y OBS si quieres controlarlo.

```bash
npm install
npm run setup      # copia el WASM de MediaPipe y descarga el modelo (ya incluido)
```

En desarrollo, dos terminales:

```bash
npm run agent      # agente de Windows en el puerto 8765
npm run dev        # interfaz Vite en http://localhost:5173
```

Abre **http://localhost:5173**, pulsa **Activar cámara** y concede el permiso.

Uso normal, un solo proceso:

```bash
npm run build
npm start          # interfaz + agente en http://localhost:8765
```

`npm start` sirve la interfaz ya compilada. Si cambias el código, vuelve a ejecutar `npm run build`.

---

## Cómo se usa

1. Deja el móvil o la webcam a unos 50–70 cm de la mano.
2. Busca luz frontal y un fondo sin muchas manos o caras.
3. Mantén el gesto hasta que la barra ámbar se complete (unos 0,4 s).
4. El gesto se dispara una vez. Para repetirlo, baja la mano o cambia de gesto.

La tira **Prueba manual** lanza las mismas acciones sin cámara. Sirve para comprobar que el agente y OBS responden antes de pelear con los gestos.

### Modos

**OBS**

| Gesto | Acción |
|---|---|
| Palma | Siguiente escena |
| Puño | Silenciar / activar micrófono |
| Victoria | Empezar / parar grabación |
| Pulgar arriba | Empezar / parar directo |
| Swipe izquierda / derecha | Escena anterior / siguiente |

**Media**

| Gesto | Acción |
|---|---|
| Palma | Play / pausa |
| Puño | Silenciar el sistema |
| Victoria | Siguiente pista |
| Pulgar arriba | Pista anterior |
| Swipe izquierda / derecha | Pista anterior / siguiente |
| Swipe arriba / abajo | Volumen + / − |

**Apps**

| Gesto | Acción |
|---|---|
| Palma | Abrir Discord |
| Puño mantenido 1,6 s | Bloquear Windows |
| Victoria | Abrir OBS |
| Pulgar arriba | Captura de pantalla |

El puño de Apps pide mantener: así no bloqueas el PC sin querer. En la prueba manual, el botón de bloquear pide confirmación.

Cambia de modo con las pestañas o con las teclas **1 / 2 / 3**. `Esc` cierra los ajustes.

---

## OBS

1. Abre OBS.
2. Ve a **Herramientas → Servidor WebSocket de OBS**.
3. Activa **Habilitar servidor WebSocket**. Puerto `4455`.
4. Si usas contraseña, escríbela ahí. Déjala en blanco si no usas.
5. En MANO, abre **Ajustes → OBS**, rellena la URL (`ws://127.0.0.1:4455`), la contraseña y la entrada del micrófono.
6. Pulsa **Guardar**. MANO guarda y prueba la conexión; las escenas aparecen como botones.

La entrada de micrófono debe llamarse igual que en el mezclador de OBS. Por defecto suele ser `Mic/Aux`. Si no la encuentra, el agente te dirá qué cambiar.

Si OBS está cerrado, la línea de estado lo indica y las acciones de OBS devuelven un error claro. No rompen nada.

---

## Discord, OBS y el resto

- **Discord** se abre con el protocolo `discord://`, así que necesita Discord de escritorio instalado.
- **Abrir OBS** usa la ruta de `server/config.json` → `apps.obs`:
  `C:\Program Files\obs-studio\bin\64bit\obs64.exe`.
  Si lo tienes en otro sitio, cambia esa ruta.
- **Teclas multimedia** (`play/pausa`, siguiente, volumen) van al reproductor activo de Windows mediante PowerShell. Tardan unos 300–500 ms la primera vez.
- **Bloquear PC** usa el bloqueo nativo de Windows. Pide confirmación en la prueba manual y 1,6 s de puño en el modo Apps.
- **Captura** abre la herramienta de recortes de Windows.

---

## Red local y token

El agente escucha en `0.0.0.0:8765` para que el móvil pueda conectarse.

- Desde **localhost** no hace falta token.
- Desde otro dispositivo de la red hace falta un token, que se genera la primera vez y se guarda en `server/config.json`.
- El token y la IP de la red aparecen al arrancar el agente y en **Ajustes → Emparejar móvil**.
- `/api/config`, `/api/pair` y `/api/obs/test` solo responden en localhost.

La primera vez, Windows Firewall puede preguntar. Permite el acceso en redes privadas.

No compartas el token: quien lo tenga en tu red puede lanzar acciones en el PC.

---

## Problemas frecuentes

**La cámara no arranca**
- Concede el permiso en el candado de la barra de direcciones.
- Cierra otras apps que estén usando la webcam (Teams, Zoom, OBS con cámara virtual).
- El navegador solo deja usar la cámara en `localhost` o HTTPS. Por eso la versión de móvil será una app Android y no una web abierta por `http://192.168...`.

**OBS: `ECONNREFUSED 127.0.0.1:4455`**
- OBS no está abierto o el servidor WebSocket está desactivado.
- Revisa el puerto y la contraseña en OBS y en Ajustes.

**No encuentro la entrada de audio**
- Copia el nombre exacto del mezclador de OBS (por ejemplo `Mic/Aux`) en Ajustes → OBS → Entrada de micrófono.

**Los gestos se disparan solos o cuesta que salten**
- Mejora la luz y deja la mano entera en el cuadro.
- Ajusta los umbrales en `src/gestures.js` y los tiempos en `src/main.js`:
  `HOLD_MS` (confirmación), `COOLDOWN_MS` (espera entre acciones), `umbral` del swipe.

**Falta el modelo o el WASM**
```bash
npm run setup
```
y recarga la página.

**El puerto 8765 está ocupado**
- Cierra la otra instancia de MANO. El agente avisa y termina.

---

## Qué está probado

- 9 tests de gestos con `npm test`.
- Carga real de MediaPipe, modelo y WASM desde los archivos locales.
- Detección de una palma real en una foto, clasificación correcta y dibujo de los 21 puntos.
- Flujo completo con cámara simulada: gesto → WebSocket → agente → tecla multimedia, en desarrollo y en el build servido por el agente.
- Todavía **no** está probado contra OBS real: falta abrir OBS y activar su servidor WebSocket.
- Falta la prueba con tu webcam y tu mano para afinar los umbrales.

---

## Estructura

```
mano/
├─ index.html              interfaz
├─ src/
│  ├─ main.js              cámara, MediaPipe, gestos, WebSocket, ajustes
│  ├─ gestures.js          clasificador de gestos y swipes (funciones puras)
│  ├─ acciones.js          modos, mapas de gestos y iconos
│  └─ style.css            estilos
├─ server/
│  ├─ agent.js             HTTP + WebSocket + estáticos
│  ├─ actions.js           registro de acciones
│  ├─ obs.js               cliente de OBS WebSocket
│  ├─ win.js               PowerShell: teclas, apps, bloqueo, captura
│  └─ config.json          configuración local (se crea/actualiza solo)
├─ public/
│  ├─ mediapipe/           WASM local
│  ├─ models/              hand_landmarker.task
│  └─ fonts/               Bebas Neue + Space Grotesk
├─ tests/gestures.test.js
└─ scripts/setup.mjs
```

---

## Siguiente fase: Android

La app Android será Kotlin + CameraX + MediaPipe Hand Landmarker. Reutilizará la misma lógica de gestos y el mismo protocolo WebSocket, con el token de emparejamiento y vibración al disparar. El navegador no sirve para esto porque bloquea la cámara en una IP local por HTTP.

Antes de empezar la app conviene probar los gestos con la webcam y ajustar:

- Qué gestos son cómodos de verdad.
- Cuánto tiene que durar la confirmación.
- Si el swipe izquierda/derecha se confunde con la palma.
- Si el modo OBS es el que más vas a usar.

Cuando estén finos, se porta a Android y se añade el QR de emparejamiento.
