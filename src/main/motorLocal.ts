// Deja en marcha en ESTE equipo el programa con el que corre un modelo local (Ollama o LM Studio): lo instala si falta y
// lo enciende si está apagado. Lo pide el espacio de kywai Cloud por el puente (puenteNucleo.ts) cuando la persona pulsa
// «Descargar» o «Encender» en «Modelos locales» con los modelos de este ordenador prestados.
import { spawn } from 'node:child_process'
import { tr } from '@shared/i18n'
import { OLLAMA_URL } from './agents/ollama'
import { ensureLmsServer, lmsPath } from './agents/lmstudio'
import { which } from './linuxDesktop'
import { installTool, refreshPath } from './setup'

export type MotorLocal = 'ollama' | 'lmstudio'

export function esMotorLocal(v: unknown): v is MotorLocal {
  return v === 'ollama' || v === 'lmstudio'
}

const NOMBRE: Record<MotorLocal, string> = { ollama: 'Ollama', lmstudio: 'LM Studio' }

function ollamaPath(): string | null {
  return which(process.platform === 'win32' ? 'ollama.exe' : 'ollama')
}

/** ¿Está instalado, aunque esté apagado? */
export function motorInstalado(motor: MotorLocal): boolean {
  return motor === 'lmstudio' ? !!lmsPath() : !!ollamaPath()
}

async function ollamaResponde(): Promise<boolean> {
  try {
    return (await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(2000) })).ok
  } catch {
    return false
  }
}

/** Enciende el servidor de Ollama; sigue encendido aunque se cierre kywai, como el suyo. */
function ollamaServe(): void {
  const bin = ollamaPath()
  if (!bin) return
  const child = spawn(bin, ['serve'], { detached: true, stdio: 'ignore', windowsHide: true })
  child.on('error', (e) => console.warn('[modelos] no se pudo encender Ollama', e.message))
  child.unref()
}

export interface MotorDeps {
  installed: (m: MotorLocal) => boolean
  install: (m: MotorLocal) => Promise<{ ok: boolean; message: string }>
  running: (m: MotorLocal) => Promise<boolean>
  start: (m: MotorLocal) => void
  sleep: (ms: number) => Promise<void>
}

const REAL: MotorDeps = {
  installed: motorInstalado,
  install: (m) => installTool(m),
  running: (m) => (m === 'lmstudio' ? ensureLmsServer() : ollamaResponde()),
  start: (m) => {
    if (m === 'ollama') ollamaServe()
  },
  sleep: (ms) => new Promise((r) => setTimeout(r, ms))
}

/** Instala (si falta) y enciende el programa. Devuelve cómo acabó, para enseñarlo en el espacio. */
export async function prepararMotor(motor: MotorLocal, log: (line: string) => void = () => undefined, deps: MotorDeps = REAL): Promise<{ ok: boolean; message: string }> {
  const name = NOMBRE[motor]
  if (await deps.running(motor)) return { ok: true, message: tr('{name} ya está encendido', { name }) }
  if (deps === REAL) await refreshPath().catch(() => undefined)
  if (!deps.installed(motor)) {
    log(tr('Instalando {engine} en este equipo…', { engine: name }))
    const r = await deps.install(motor)
    if (!r.ok) return r
  }
  log(tr('Encendiendo {engine} en tu equipo…', { engine: name }))
  // Recién instalado se abre solo: un momento antes de encenderlo a mano, para no tener dos a la vez.
  for (let i = 0; i < 20; i++) {
    if (await deps.running(motor)) return { ok: true, message: tr('{name} está encendido', { name }) }
    if (i === 2) deps.start(motor)
    await deps.sleep(1500)
  }
  return { ok: false, message: tr('{name} está instalado, pero aún no responde: ábrelo en tu equipo y vuelve a probar.', { name }) }
}
