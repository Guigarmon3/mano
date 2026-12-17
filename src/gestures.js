// Reconocimiento de gestos a partir de los 21 landmarks de MediaPipe.
// Coordenadas normalizadas [0,1]. No depende del tamaño del vídeo.

const DEDOS = [
  { nombre: 'index', mcp: 5, pip: 6, dip: 7, tip: 8 },
  { nombre: 'middle', mcp: 9, pip: 10, dip: 11, tip: 12 },
  { nombre: 'ring', mcp: 13, pip: 14, dip: 15, tip: 16 },
  { nombre: 'pinky', mcp: 17, pip: 18, dip: 19, tip: 20 },
];

export const NOMBRES_GESTO = {
  palm: 'Palma',
  fist: 'Puño',
  peace: 'Victoria',
  thumbsUp: 'Pulgar arriba',
};

export const NOMBRES_SWIPE = {
  left: 'Swipe izquierda',
  right: 'Swipe derecha',
  up: 'Swipe arriba',
  down: 'Swipe abajo',
};

export function distancia(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function angulo(a, b, c) {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 < 1e-6 || m2 < 1e-6) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function dedosExtendidos(lm) {
  const muneca = lm[0];
  const out = {};

  for (const dedo of DEDOS) {
    const mcp = lm[dedo.mcp];
    const pip = lm[dedo.pip];
    const tip = lm[dedo.tip];
    const largo = distancia(muneca, tip) > distancia(muneca, pip) * 1.08;
    const recto = angulo(mcp, pip, tip) > 145;
    out[dedo.nombre] = largo && recto;
  }

  const base = lm[2];
  const ip = lm[3];
  const tip = lm[4];
  const indiceMcp = lm[5];
  out.thumb =
    distancia(tip, indiceMcp) > distancia(ip, indiceMcp) * 1.05 &&
    angulo(base, ip, tip) > 135;

  return out;
}

export function clasificarGesto(lm) {
  if (!lm || lm.length !== 21) return null;

  const f = dedosExtendidos(lm);
  const cuatro = [f.index, f.middle, f.ring, f.pinky].filter(Boolean).length;
  const escala = Math.max(distancia(lm[0], lm[9]), 1e-4);
  const pulgarArriba = lm[4].y < lm[0].y - escala * 0.25;

  if (cuatro === 0) {
    if (f.thumb && pulgarArriba) return 'thumbsUp';
    return 'fist';
  }

  if (f.index && f.middle && !f.ring && !f.pinky) return 'peace';

  if (f.index && f.middle && f.ring && f.pinky) return 'palm';

  return null;
}

export function puntoPalma(lm) {
  // base del dedo corazón: más estable que la punta o la muñeca
  return { x: 1 - lm[9].x, y: lm[9].y };
}

export function detectarSwipe(historial, ahora, opciones = {}) {
  const { umbral = 0.16, ventana = 320, minDt = 80 } = opciones;

  const recientes = historial.filter((p) => ahora - p.t <= ventana);
  if (recientes.length < 3) return null;

  const primero = recientes[0];
  const ultimo = recientes[recientes.length - 1];
  const dt = ultimo.t - primero.t;
  if (dt < minDt) return null;

  const dx = ultimo.x - primero.x;
  const dy = ultimo.y - primero.y;

  if (Math.abs(dx) > umbral && Math.abs(dx) > Math.abs(dy) * 1.3) {
    return dx > 0 ? 'right' : 'left';
  }
  if (Math.abs(dy) > umbral && Math.abs(dy) > Math.abs(dx) * 1.3) {
    return dy > 0 ? 'down' : 'up';
  }
  return null;
}

export function limpiarHistorial(historial, ahora, ventana = 320) {
  while (historial.length && ahora - historial[0].t > ventana) historial.shift();
  return historial;
}
