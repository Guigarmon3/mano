import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clasificarGesto,
  detectarSwipe,
  limpiarHistorial,
} from '../src/gestures.js';

const X = { index: 0.38, middle: 0.5, ring: 0.62, pinky: 0.72 };
const MCP = { index: 5, middle: 9, ring: 13, pinky: 17 };

function mano({ index = true, middle = true, ring = true, pinky = true, thumb = false } = {}) {
  const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  lm[0] = { x: 0.5, y: 0.9, z: 0 };
  lm[9] = { x: 0.5, y: 0.62, z: 0 };

  const extendidos = { index, middle, ring, pinky };
  for (const [nombre, base] of Object.entries(MCP)) {
    const x = X[nombre];
    lm[base] = { x, y: 0.62, z: 0 };
    if (extendidos[nombre]) {
      lm[base + 1] = { x, y: 0.48, z: 0 };
      lm[base + 2] = { x, y: 0.36, z: 0 };
      lm[base + 3] = { x, y: 0.24, z: 0 };
    } else {
      lm[base + 1] = { x, y: 0.7, z: 0 };
      lm[base + 2] = { x, y: 0.76, z: 0 };
      lm[base + 3] = { x, y: 0.8, z: 0 };
    }
  }

  if (thumb) {
    lm[1] = { x: 0.38, y: 0.78, z: 0 };
    lm[2] = { x: 0.3, y: 0.7, z: 0 };
    lm[3] = { x: 0.24, y: 0.62, z: 0 };
    lm[4] = { x: 0.18, y: 0.54, z: 0 };
  } else {
    lm[1] = { x: 0.4, y: 0.78, z: 0 };
    lm[2] = { x: 0.36, y: 0.74, z: 0 };
    lm[3] = { x: 0.34, y: 0.72, z: 0 };
    lm[4] = { x: 0.4, y: 0.7, z: 0 };
  }

  return lm;
}

test('reconoce palma abierta', () => {
  assert.equal(clasificarGesto(mano({ thumb: true })), 'palm');
});

test('reconoce puño', () => {
  assert.equal(clasificarGesto(mano({ index: false, middle: false, ring: false, pinky: false })), 'fist');
});

test('reconoce victoria', () => {
  assert.equal(clasificarGesto(mano({ index: true, middle: true, ring: false, pinky: false })), 'peace');
});

test('reconoce pulgar arriba', () => {
  assert.equal(
    clasificarGesto(mano({ index: false, middle: false, ring: false, pinky: false, thumb: true })),
    'thumbsUp',
  );
});

test('devuelve null si no hay mano', () => {
  assert.equal(clasificarGesto(null), null);
  assert.equal(clasificarGesto([]), null);
});

test('detecta swipe derecha e izquierda', () => {
  const derecha = [
    { x: 0.3, y: 0.5, t: 0 },
    { x: 0.45, y: 0.5, t: 90 },
    { x: 0.6, y: 0.5, t: 200 },
  ];
  assert.equal(detectarSwipe(derecha, 200), 'right');

  const izquierda = derecha.map((p) => ({ ...p, x: 1 - p.x }));
  assert.equal(detectarSwipe(izquierda, 200), 'left');
});

test('detecta swipe vertical', () => {
  const arriba = [
    { x: 0.5, y: 0.65, t: 0 },
    { x: 0.5, y: 0.5, t: 90 },
    { x: 0.5, y: 0.35, t: 200 },
  ];
  assert.equal(detectarSwipe(arriba, 200), 'up');

  const abajo = arriba.map((p) => ({ ...p, y: 1 - p.y }));
  assert.equal(detectarSwipe(abajo, 200), 'down');
});

test('no dispara con movimiento corto', () => {
  const corto = [
    { x: 0.5, y: 0.5, t: 0 },
    { x: 0.55, y: 0.5, t: 100 },
    { x: 0.58, y: 0.5, t: 200 },
  ];
  assert.equal(detectarSwipe(corto, 200), null);
});

test('limpia el historial viejo', () => {
  const h = [
    { x: 0.1, y: 0.1, t: 0 },
    { x: 0.2, y: 0.2, t: 100 },
    { x: 0.3, y: 0.3, t: 500 },
  ];
  limpiarHistorial(h, 500, 320);
  assert.deepEqual(h, [{ x: 0.3, y: 0.3, t: 500 }]);
});
