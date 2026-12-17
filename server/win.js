import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';

const PS = 'powershell.exe';

function ps(script, timeout = 8000) {
  return new Promise((resolve, reject) => {
    execFile(
      PS,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error((stderr || error.message || '').trim() || 'Error de PowerShell'));
          return;
        }
        resolve(stdout.trim());
      },
    );
  });
}

function comillas(texto) {
  return String(texto).replace(/'/g, "''");
}

const VK = {
  playpause: 0xb3,
  next: 0xb0,
  prev: 0xb1,
  volup: 0xaf,
  voldown: 0xae,
  mute: 0xad,
};

export function puedeAbrir(ruta) {
  return existsSync(ruta);
}

export async function teclaMedia(nombre, repeticiones = 1) {
  const vk = VK[nombre];
  if (!vk) throw new Error(`Tecla multimedia desconocida: ${nombre}`);
  const veces = Math.max(1, Math.min(10, repeticiones));
  const hex = `0x${vk.toString(16).toUpperCase()}`;
  const script = `
$sig = '[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);'
Add-Type -MemberDefinition $sig -Name K -Namespace W | Out-Null
for ($i = 0; $i -lt ${veces}; $i++) {
  [W.K]::keybd_event(${hex}, 0, 0, [UIntPtr]::Zero)
  [W.K]::keybd_event(${hex}, 0, 2, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 35
}
`;
  await ps(script);
}

export async function abrir(destino) {
  if (!destino) throw new Error('No hay destino configurado');
  await ps(`Start-Process -FilePath '${comillas(destino)}'`);
}

export async function bloquear() {
  await new Promise((resolve, reject) => {
    execFile('rundll32.exe', ['user32.dll,LockWorkStation'], { windowsHide: true }, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

export async function capturaPantalla() {
  await ps(`Start-Process -FilePath 'ms-screenclip:'`);
}
