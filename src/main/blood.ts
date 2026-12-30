// Blood Browser (https://github.com/context-dot-dev/blood-browser, MIT): navegador ligero sin ventana y con motor propio.
// Desde el 27 dic 2026 (decisión del dueño) es el navegador POR DEFECTO de los agentes y de la app para webs públicas:
//   · se instala solo en segundo plano, en versión fija y comprobando su huella (setup.ts);
//   · «leer_pagina» lo usa antes que Obscura cuando una página se dibuja con JavaScript (cleanPage.ts);
//   · la habilidad de serie «navegador-blood» (bloodSkill.ts) enseña a los agentes a usarlo desde su terminal.
// De respaldo quedan Obscura (obscura.ts), si Blood no está o deja la página a medias, y agent-browser (Chrome de verdad).
// La pestaña «Navegador», con las cuentas de la persona, sigue siendo Chrome: Blood no tiene ventana.
//
// Es muy nuevo y nadie ha auditado su seguridad. Por eso aquí solo se usa su orden «run»: corta las direcciones locales y
// privadas (también tras una redirección o desde el código de la página), cosa que sus órdenes sueltas («markdown URL») no
// hacen. Corre sin claves en el entorno y con una carpeta personal vacía. En kywai Cloud, además, no puede leer los archivos
// del espacio (nube/docker/blood-aislado.py). Se presenta con su nombre («blood-browser») y no lleva modo sigilo.
import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { which } from './linuxDesktop'
import { autoInstaller, obscuraEnv, type AutoInstallDeps } from './obscura'
import { bloodInstallCommand, detectBlood, installTool } from './setup'

/** Dónde se apunta el último intento de instalarlo (como mucho uno al día si falla). */
export function bloodMarker(home = homedir()): string {
  return join(home, '.local', 'share', 'kywai', 'blood-browser', '.instalacion-automatica.json')
}

/** Lo instala si falta (igual que Obscura). Se apaga con KYWAI_NO_BLOOD=1. En kywai Cloud viene en la imagen. */
export const autoInstallBlood: (d?: AutoInstallDeps) => Promise<boolean> = autoInstaller({
  name: 'Blood Browser',
  off: 'KYWAI_NO_BLOOD',
  marker: bloodMarker,
  available: () => !!bloodInstallCommand(),
  detect: detectBlood,
  install: () => installTool('blood')
})

/**
 * El guion que abre una página y devuelve su HTML ya dibujado. «run» no espera a que la página termine: se mira cada
 * cuarto de segundo hasta que su texto deja de crecer (casi 1 s quieto; 3 s si aún está casi vacía).
 */
export function bloodScript(url: string): string {
  return [
    `await page.goto(${JSON.stringify(url)})`,
    'let last = -1, still = 0',
    'for (let i = 0; i < 32; i++) {',
    "  const n = Number(await page.evaluate('document.body ? document.body.innerText.length : 0')) || 0",
    '  still = n === last ? still + 1 : 0',
    '  last = n',
    '  if (still >= (n < 200 ? 12 : 3)) break',
    '  await page.wait(250)',
    '}',
    'return await page.html()'
  ].join('\n')
}

/** El HTML de una página pública tras ejecutar su JavaScript, o null si Blood no está, está apagado o no pudo con ella. */
export async function renderBlood(url: string, _userAgent: string, signal?: AbortSignal, program = which(process.platform === 'win32' ? 'blood-browser.exe' : 'blood-browser')): Promise<string | null> {
  if (!program || process.env['KYWAI_NO_BLOOD'] === '1') return null
  let dir = ''
  try {
    dir = await mkdtemp(join(tmpdir(), 'kywai-blood-'))
    const script = join(dir, 'leer.js')
    await writeFile(script, bloodScript(url), 'utf8')
    const env = { ...obscuraEnv(), HOME: dir, USERPROFILE: dir }
    return await new Promise((resolve) => {
      execFile(program, ['run', script], { env, signal, timeout: 25_000, killSignal: process.platform === 'win32' ? 'SIGKILL' : 'SIGTERM', maxBuffer: 8_000_000, windowsHide: true, encoding: 'utf8' }, (err, out) =>
        resolve(err || !out.trim() ? null : out)
      )
    })
  } catch {
    return null
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}
