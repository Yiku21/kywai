// Revisión de seguridad de habilidades y plugins con SkillSpector (NVIDIA, Apache-2.0,
// https://github.com/NVIDIA/SkillSpector): antes de que una habilidad nueva llegue a los agentes, se pasa por su
// análisis estático (71 patrones: inyección de instrucciones, robo de datos, código peligroso, YARA…), sin IA ni
// claves. Si dice «no instalar» y coincide con una regla YARA (malware conocido), kywai no la instala; si solo lo dice el
// análisis estático (da muchas falsas alarmas: hasta docx o pptx oficiales), o dice «con cuidado», la instala y avisa
// de por qué (decisión del equipo, 2 dic 2026).
// Sin SkillSpector en el equipo todo sigue como antes (se instala en Extensiones con un botón; necesita uv).

import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { tr } from '@shared/i18n'
import type { SkillScanResult } from '@shared/extensions'

const SCAN_TIMEOUT_MS = 3 * 60 * 1000

interface Issue {
  severity?: string
  category?: string
  pattern?: string
  location?: { file?: string; start_line?: number }
}

interface Report {
  risk_assessment?: { score?: number; recommendation?: string }
  issues?: Issue[]
}

type Runner = (args: string[]) => Promise<{ code: number | null; missing: boolean }>

const run: Runner = (args) =>
  new Promise((resolve) => {
    execFile('skillspector', args, { timeout: SCAN_TIMEOUT_MS, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err) => {
      const e = err as (NodeJS.ErrnoException & { code?: number | string }) | null
      resolve({ code: e ? (typeof e.code === 'number' ? e.code : null) : 0, missing: e?.code === 'ENOENT' })
    })
  })

let runner: Runner = run

/** Para las pruebas: otra forma de lanzar SkillSpector. */
export function __setSkillScanRunnerForTests(r: Runner | null): void {
  runner = r ?? run
}

const SEVERITY_ORDER = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']

/** Coincidencia con una regla YARA de SkillSpector (firmas de malware conocidas, no un patrón genérico). */
const isYara = (x: Issue): boolean => /yara/i.test(`${x.category ?? ''} ${x.pattern ?? ''}`)

/** Las razones más graves, en una línea cada una («Inyección de instrucciones · SKILL.md:5»). */
export function scanReasons(issues: Issue[], max = 3): string[] {
  const rank = (s?: string): number => {
    const i = SEVERITY_ORDER.indexOf(String(s ?? '').toUpperCase())
    return i < 0 ? SEVERITY_ORDER.length : i
  }
  const seen = new Set<string>()
  const out: string[] = []
  for (const x of [...issues].sort((a, b) => rank(a.severity) - rank(b.severity))) {
    const what = [x.category, x.pattern].filter(Boolean).join(': ')
    const where = x.location?.file ? ` · ${x.location.file}${x.location.start_line ? `:${x.location.start_line}` : ''}` : ''
    if (!what || seen.has(what)) continue
    const line = `${what}${where}`
    seen.add(what)
    out.push(line.slice(0, 160))
    if (out.length >= max) break
  }
  return out
}

/**
 * Revisa una carpeta (una habilidad o un plugin entero). null si SkillSpector no está instalado o no pudo
 * terminar: entonces no se bloquea nada (la revisión es una ayuda, no un requisito).
 */
export async function scanSkillFolder(dir: string): Promise<SkillScanResult | null> {
  const out = mkdtempSync(join(tmpdir(), 'kywai-skillspector-'))
  const file = join(out, 'informe.json')
  try {
    const r = await runner(['scan', dir, '--no-llm', '--format', 'json', '--output', file])
    if (r.missing) return null
    let report: Report
    try {
      report = JSON.parse(readFileSync(file, 'utf8')) as Report
    } catch {
      return null
    }
    const rec = String(report.risk_assessment?.recommendation ?? '').toUpperCase()
    const issues = report.issues ?? []
    const yara = issues.filter(isYara)
    // «No instalar» solo bloquea con una coincidencia YARA; sin ella se queda en «con cuidado».
    const verdict = rec === 'DO_NOT_INSTALL' ? (yara.length ? 'block' : 'caution') : rec === 'CAUTION' ? 'caution' : rec === 'SAFE' ? 'safe' : null
    if (!verdict) return null
    // Al bloquear, la razón YARA va primero: es la que decide.
    const reasons = verdict === 'safe' ? [] : verdict === 'block' ? [...scanReasons(yara, 1), ...scanReasons(issues.filter((x) => !isYara(x)), 2)] : scanReasons(issues)
    return { verdict, score: Math.max(0, Math.min(100, Number(report.risk_assessment?.score) || 0)), reasons }
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
}

/** El aviso para el usuario cuando SkillSpector bloquea algo. */
export function blockedMessage(name: string, scan: SkillScanResult): string {
  return tr('SkillSpector no recomienda instalar «{name}» (riesgo {score}/100): {reasons}. No se ha instalado.', {
    name,
    score: scan.score,
    reasons: scan.reasons.join('; ') || tr('patrones peligrosos')
  })
}

/** El aviso cuando se instala con cuidado. */
export function cautionMessage(name: string, scan: SkillScanResult): string {
  return tr('SkillSpector pide revisar «{name}» (riesgo {score}/100): {reasons}', { name, score: scan.score, reasons: scan.reasons.join('; ') })
}
