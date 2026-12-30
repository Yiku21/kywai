// agent-browser (https://github.com/vercel-labs/agent-browser, Apache-2.0): el navegador de los agentes por defecto.
// Es un programa de consola (hecho en Rust) que maneja Chrome por el protocolo CDP y devuelve cada página como una lista
// de elementos con un código para cada uno (@e1, @e2…), que el agente usa para pulsar y escribir. Los agentes (Claude,
// Codex, Gemini, Hermes) ya tienen terminal: no hace falta ningún servidor MCP. Lo que sí lleva kywai es:
//   · el programa instalado solo, en segundo plano (esta función), con su Chrome si el equipo no tiene ninguno;
//   · la habilidad de serie «navegador-agent-browser» (builtinSkills.ts), que dice cuándo usarlo y las reglas de seguridad;
//   · una línea en la guía del coordinador (coordinatorGuide.ts).
// En kywai Cloud el programa ya va dentro de la imagen (docker/Dockerfile de kywai-cloud), con el Chromium del espacio.
// Desde el 27 dic 2026 el de por defecto es Blood Browser (blood.ts); este queda para muchos pasos, vídeo o localhost.
// Convive con Obscura (de respaldo para leer) y con el navegador de kywai (pestaña «Navegador», con la sesión de la
// persona): agent-browser es para páginas hechas con JavaScript que no necesitan una cuenta.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { detectAgentBrowser, installTool, refreshPath, sh } from './setup'

/** ¿Dice la salida de «agent-browser doctor» que ya hay un Chrome que usar? (el de la persona o el que bajó el programa). */
export function chromeFound(doctorOut: string): boolean {
  return /^\s*pass\s+.*chrome/im.test(doctorOut)
}

/** Dónde se apunta que ya se intentó (como mucho una vez al día, para no insistir en cada arranque si falla). */
export function agentBrowserMarker(home = homedir()): string {
  return join(home, '.local', 'share', 'kywai', 'agent-browser', '.instalacion-automatica.json')
}

export interface AgentBrowserDeps {
  now?: number
  env?: NodeJS.ProcessEnv
  marker?: string
  detect?: () => Promise<boolean>
  install?: () => Promise<{ ok: boolean; message: string }>
  doctor?: () => Promise<string>
  installChrome?: () => Promise<void>
}

let running: Promise<boolean> | null = null

const DAY = 24 * 3600_000

interface Marker {
  /** Cuándo se intentó instalar el programa por última vez. */
  at?: number
  /** Cuándo se miró por última vez si hay un Chrome que usar. */
  chromeAt?: number
}

function readMarker(path: string): Marker {
  try {
    const m = JSON.parse(readFileSync(path, 'utf8')) as Marker
    return m && typeof m === 'object' ? m : {}
  } catch {
    return {}
  }
}

function writeMarker(path: string, m: Marker): void {
  try {
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, JSON.stringify(m))
  } catch {
    // Sin permiso para apuntarlo: se sigue igual.
  }
}

/**
 * Lo instala si falta, en segundo plano y como mucho una vez al día (si falla, no insiste en cada arranque). Si el
 * equipo no tiene ningún Chrome, baja el suyo («agent-browser install», Chrome for Testing). Se apaga con
 * KYWAI_NO_AGENT_BROWSER=1. En kywai Cloud no hace nada: viene en la imagen. Devuelve si queda instalado.
 */
export function autoInstallAgentBrowser(d: AgentBrowserDeps = {}): Promise<boolean> {
  const env = d.env ?? process.env
  const detect = d.detect ?? detectAgentBrowser
  if (env['KYWAI_NO_AGENT_BROWSER'] === '1') return Promise.resolve(false)
  if (running) return running
  running = (async () => {
    try {
      const now = d.now ?? Date.now()
      const path = d.marker ?? agentBrowserMarker()
      const m = readMarker(path)
      if (!(await detect())) {
        if (env['KYWAI_CLOUD'] === '1') return false
        if (typeof m.at === 'number' && now - m.at < DAY) return false
        m.at = now
        writeMarker(path, m)
        const r = await (d.install ?? (() => installTool('agentbrowser')))()
        if (!r.ok) {
          console.warn('[cowork] no se pudo instalar agent-browser:', r.message)
          return false
        }
        await refreshPath().catch(() => undefined)
      }
      // Con Chrome o sin él: si el equipo no tiene ninguno, se baja el de agent-browser (se mira una vez al día).
      if (env['KYWAI_CLOUD'] !== '1' && !(typeof m.chromeAt === 'number' && now - m.chromeAt < DAY)) {
        m.chromeAt = now
        writeMarker(path, m)
        const out = await (d.doctor ?? (async () => (await sh('agent-browser doctor', 60_000)).out))().catch(() => '')
        if (out && !chromeFound(out)) await (d.installChrome ?? (async () => void (await sh('agent-browser install', 15 * 60_000))))().catch(() => undefined)
      }
      return await detect()
    } finally {
      running = null
    }
  })()
  return running
}
