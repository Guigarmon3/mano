import { NOMBRES_GESTO, NOMBRES_SWIPE } from './gestures.js';

export const MODOS = {
  obs: {
    nombre: 'OBS',
    pista: 'Swipe ← → cambia de escena',
    gestos: {
      palm: { accion: 'obs.scene.next', etiqueta: 'Siguiente escena' },
      fist: { accion: 'obs.mic.toggle', etiqueta: 'Micrófono' },
      peace: { accion: 'obs.record.toggle', etiqueta: 'Grabar' },
      thumbsUp: { accion: 'obs.stream.toggle', etiqueta: 'Directo' },
    },
    swipes: {
      left: { accion: 'obs.scene.prev', etiqueta: 'Escena anterior' },
      right: { accion: 'obs.scene.next', etiqueta: 'Siguiente escena' },
    },
  },

  media: {
    nombre: 'Media',
    pista: 'Swipe ↕ volumen · ← → pista',
    gestos: {
      palm: { accion: 'media.playpause', etiqueta: 'Play / pausa' },
      fist: { accion: 'media.mute', etiqueta: 'Silenciar sistema' },
      peace: { accion: 'media.next', etiqueta: 'Siguiente pista' },
      thumbsUp: { accion: 'media.prev', etiqueta: 'Pista anterior' },
    },
    swipes: {
      left: { accion: 'media.prev', etiqueta: 'Pista anterior' },
      right: { accion: 'media.next', etiqueta: 'Siguiente pista' },
      up: { accion: 'media.volup', etiqueta: 'Volumen +' },
      down: { accion: 'media.voldown', etiqueta: 'Volumen −' },
    },
  },

  apps: {
    nombre: 'Apps',
    pista: 'Palma Discord · Victoria OBS',
    gestos: {
      palm: { accion: 'app.discord', etiqueta: 'Abrir Discord' },
      fist: { accion: 'system.lock', etiqueta: 'Bloquear PC', mantener: 1600 },
      peace: { accion: 'app.obs', etiqueta: 'Abrir OBS' },
      thumbsUp: { accion: 'system.screenshot', etiqueta: 'Captura' },
    },
    swipes: {},
  },
};

export const ORDEN_GESTOS = ['palm', 'fist', 'peace', 'thumbsUp'];

export function etiquetaGesto(gesto) {
  return NOMBRES_GESTO[gesto] || gesto;
}

export function etiquetaSwipe(dir) {
  return NOMBRES_SWIPE[dir] || dir;
}

const SVG = {
  palm: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>`,
  fist: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 12V9.5a1.5 1.5 0 0 1 3 0V11"/><path d="M10 11V8.5a1.5 1.5 0 0 1 3 0V11"/><path d="M13 11V9a1.5 1.5 0 0 1 3 0v2"/><path d="M7 11h9.5a2.5 2.5 0 0 1 2.5 2.5V16a5 5 0 0 1-5 5h-3a5 5 0 0 1-5-5v-3.5A1.5 1.5 0 0 1 7.5 11"/><path d="M6 12.5H4.5A1.5 1.5 0 0 0 3 14v2a1.5 1.5 0 0 0 1.5 1.5H6"/></svg>`,
  peace: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 15V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 11V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 11V8a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-6 6h-.7a5 5 0 0 1-4.2-2.3L4 15.2a1.5 1.5 0 0 1 2.6-1.5L8 16"/></svg>`,
  thumbsUp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>`,
  left: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>`,
  right: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
  up: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`,
  down: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>`,
};

export function iconoGesto(tipo) {
  return SVG[tipo] || '';
}

export function iconoSwipe(dir) {
  return SVG[dir] || '';
}
