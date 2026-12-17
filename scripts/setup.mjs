import { cp, mkdir, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const wasmSrc = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const wasmDst = join(root, 'public/mediapipe');
const modelDst = join(root, 'public/models/hand_landmarker.task');
const modelUrl =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

await mkdir(wasmDst, { recursive: true });
await mkdir(dirname(modelDst), { recursive: true });

await cp(wasmSrc, wasmDst, { recursive: true });
console.log('WASM de MediaPipe copiado a public/mediapipe');

if (!existsSync(modelDst) || (await stat(modelDst)).size < 1_000_000) {
  console.log('Descargando hand_landmarker.task...');
  const res = await fetch(modelUrl);
  if (!res.ok) throw new Error(`No se pudo descargar el modelo: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(modelDst, buf);
  console.log(`Modelo guardado (${(buf.length / 1_048_576).toFixed(1)} MB)`);
} else {
  console.log('Modelo ya presente');
}
