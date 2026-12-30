// Obscura (https://github.com/h4ckf0r0day/obscura, Apache-2.0): navegador ligero sin ventana, hecho en Rust sobre V8. Desde
// el 21 dic 2026 viene de serie para LEER webs, sin encender nada en Extensiones:
//   · se instala solo en segundo plano (autoInstallObscura), en versión fija y comprobando su huella (setup.ts);
//   · desde el 27 dic 2026 es el RESPALDO de Blood Browser (blood.ts): «leer_pagina» lo usa si Blood falta o no puede con la
//     página (renderPage, cleanPage.ts);
//   · la habilidad de serie «navegador-obscura» (obscuraSkill.ts) enseña a los agentes a usarlo desde su terminal.
// Para pulsar, escribir o recorrer una web en varios pasos sigue estando agent-browser (Chrome de verdad, más compatible), y
// para webs con la cuenta de la persona, la pestaña «Navegador».
//
// Siempre SIN modo sigilo, sin proxies y con el mismo nombre (User-Agent) con el que kywai lee cualquier web: si una web
// no quiere robots, se respeta. En kywai Cloud el programa ya va dentro de la imagen del espacio (nube/docker/Dockerfile).
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { which } from './linuxDesktop'
import { detectObscura, installTool, obscuraInstallCommand, refreshPath } from './setup'

const DAY = 24 * 3600_000

/** Dónde se apunta el último intento de instalarlo (como mucho uno al día si falla). */
export function obscuraMarker(home = homedir()): string {
  return join(home, '.local', 'share', 'kywai', 'obscura', '.instalacion-automatica.json')
}

export interface AutoInstallDeps {
  now?: number
  env?: NodeJS.ProcessEnv
  marker?: string
  /** ¿Hay programa ya hecho para este equipo? */
  available?: boolean
  detect?: () => Promise<boolean>
  install?: () => Promise<{ ok: boolean; message: string }>
}

/**
 * Una función que instala un programa si falta, en segundo plano y como mucho una vez al día si falla (la usan Obscura y
 * Blood Browser). En kywai Cloud no instala nada: viene en la imagen. Devuelve si queda instalado.
 */
export function autoInstaller(tool: { name: string; off: string; marker: () => string; available: () => boolean; detect: () => Promise<boolean>; install: () => Promise<{ ok: boolean; message: string }> }): (d?: AutoInstallDeps) => Promise<boolean> {
  let installing: Promise<boolean> | null = null
  return (d = {}) => {
    const env = d.env ?? process.env
    if (env[tool.off] === '1') return Promise.resolve(false)
    if (installing) return installing
    installing = (async () => {
      try {
        const detect = d.detect ?? tool.detect
        if (await detect()) return true
        if (env['KYWAI_CLOUD'] === '1' || !(d.available ?? tool.available())) return false
        const now = d.now ?? Date.now()
        const marker = d.marker ?? tool.marker()
        try {
          const last = JSON.parse(readFileSync(marker, 'utf8')) as { at?: number } | null
          if (typeof last?.at === 'number' && now - last.at < DAY) return false
        } catch {
          // Primera vez.
        }
        // Si lanza (hay otra instalación en curso), no cuenta como intento: se prueba en el próximo arranque.
        const r = await (d.install ?? tool.install)()
        try {
          mkdirSync(dirname(marker), { recursive: true })
          writeFileSync(marker, JSON.stringify({ at: now }))
        } catch {
          // Sin permiso para apuntarlo: se sigue igual.
        }
        if (!r.ok) {
          console.warn(`[cowork] no se pudo instalar ${tool.name}:`, r.message)
          return false
        }
        await refreshPath().catch(() => undefined)
        return await detect()
      } finally {
        installing = null
      }
    })()
    return installing
  }
}

/** Instala Obscura si falta. Se apaga con KYWAI_NO_OBSCURA=1. */
export const autoInstallObscura = autoInstaller({
  name: 'Obscura',
  off: 'KYWAI_NO_OBSCURA',
  marker: obscuraMarker,
  available: () => !!obscuraInstallCommand(),
  detect: detectObscura,
  install: () => installTool('obscura')
})

/** Lo que necesita un programa para arrancar y salir a internet. Lo demás (claves, tokens) no se le pasa: ejecuta código de la web. */
const ENV_KEYS = ['PATH', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'TZ', 'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'SSL_CERT_FILE', 'SSL_CERT_DIR']

export function obscuraEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(env).filter(([k]) => ENV_KEYS.includes(k.toUpperCase())))
}

/** Los argumentos para abrir una página y sacar su HTML ya dibujado. Sin `--stealth` ni `--allow-private-network`, a propósito. */
export function obscuraArgs(url: string, userAgent: string): string[] {
  return ['fetch', '--dump', 'html', '--quiet', '--timeout', '15', '--user-agent', userAgent, '--', url]
}

/**
 * El HTML de una página pública tras ejecutar su JavaScript, o null si Obscura no está o no pudo con ella. La dirección ya
 * viene comprobada (publicUrl); además Obscura corta por su cuenta las locales y privadas, también tras una redirección.
 */
export function renderPage(url: string, userAgent: string, signal?: AbortSignal, program = which(process.platform === 'win32' ? 'obscura.exe' : 'obscura')): Promise<string | null> {
  if (!program) return Promise.resolve(null)
  return new Promise((resolve) => {
    execFile(program, obscuraArgs(url, userAgent), { env: obscuraEnv(), signal, timeout: 25_000, killSignal: 'SIGKILL', maxBuffer: 8_000_000, windowsHide: true, encoding: 'utf8' }, (err, out) =>
      resolve(err || !out.trim() ? null : out)
    )
  })
}
