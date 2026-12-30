// kywai 2.0: «Abrir kywai al iniciar sesión». Lo que se abre es la app de Tauri (su ejecutable llega en
// KYWAI_EXE desde src-tauri/src/lib.rs), nunca el Node del núcleo. Windows: la clave Run del usuario;
// macOS: un LaunchAgent del usuario; Linux: ~/.config/autostart (linuxDesktop.ts).
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { tr } from '@shared/i18n'
import { linuxAutostartEnabled, setLinuxAutostart } from './linuxDesktop'

/** Nombre de la entrada en la clave Run de Windows y etiqueta del LaunchAgent de macOS. */
export const NOMBRE_WINDOWS = 'kywai'
export const ETIQUETA_MAC = 'app.kywai.inicio'
const CLAVE_RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'

/** El ejecutable de la app de Tauri, o null si el núcleo no lo arrancó Tauri (desarrollo, banco, nube). */
export function exeDeKywai(env: NodeJS.ProcessEnv = process.env): string | null {
  const exe = (env.KYWAI_EXE ?? '').trim()
  return exe && existsSync(exe) ? exe : null
}

/** El LaunchAgent de macOS que abre `exe` al iniciar sesión. */
export function plistMac(exe: string): string {
  const x = exe.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${ETIQUETA_MAC}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${x}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
`
}

export function archivoMac(home = homedir()): string {
  return join(home, 'Library', 'LaunchAgents', `${ETIQUETA_MAC}.plist`)
}

/** Las órdenes de reg.exe para consultar, poner o quitar la entrada de Windows. */
export function ordenWindows(accion: 'leer' | 'poner' | 'quitar', exe = ''): string[] {
  if (accion === 'leer') return ['query', CLAVE_RUN, '/v', NOMBRE_WINDOWS]
  if (accion === 'poner') return ['add', CLAVE_RUN, '/v', NOMBRE_WINDOWS, '/t', 'REG_SZ', '/d', `"${exe}"`, '/f']
  return ['delete', CLAVE_RUN, '/v', NOMBRE_WINDOWS, '/f']
}

/** ¿Está puesto «Abrir al iniciar sesión»? */
export function abreAlIniciar(plataforma: NodeJS.Platform = process.platform): boolean {
  if (plataforma === 'win32') return spawnSync('reg.exe', ordenWindows('leer'), { windowsHide: true }).status === 0
  if (plataforma === 'darwin') return existsSync(archivoMac())
  if (plataforma === 'linux') return linuxAutostartEnabled()
  return false
}

/** Pone o quita «Abrir al iniciar sesión» para la app de Tauri. Sin KYWAI_EXE avisa: no hay nada que abrir. */
export function ponerAbrirAlIniciar(abrir: boolean, plataforma: NodeJS.Platform = process.platform, exe = exeDeKywai()): void {
  if (abrir && !exe) throw new Error(tr('No encuentro la app de kywai para abrirla al iniciar sesión.'))
  if (plataforma === 'win32') {
    const r = spawnSync('reg.exe', abrir ? ordenWindows('poner', exe!) : ordenWindows('quitar'), { windowsHide: true, encoding: 'utf8' })
    // Quitar algo que no estaba no es un fallo.
    if (r.status !== 0 && abrir) throw new Error(tr('No se pudo poner kywai al iniciar sesión: {message}', { message: (r.stderr || '').trim() }))
    return
  }
  if (plataforma === 'darwin') {
    const f = archivoMac()
    if (abrir) {
      mkdirSync(dirname(f), { recursive: true })
      writeFileSync(f, plistMac(exe!))
    } else rmSync(f, { force: true })
    return
  }
  if (plataforma === 'linux') setLinuxAutostart(abrir, exe ? [exe] : [])
}
