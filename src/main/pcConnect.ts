// «Conectar kywai cloud con este PC», la parte de la nube: qué equipos hay conectados y qué hace cada uno («/equipos»),
// e instalar en uno de ellos un programa del catálogo («/instalar blender»), que quien coordina lanza después de que el
// usuario dijera que sí. En un kywai propio (sin nube) el programa se instala en este mismo equipo.
import { bridgeActive, deviceBridge, type BridgeDeviceOverview } from './deviceBridge'
import { readJobLines } from './jobLines'
import { installProgram } from './programs'
import { catalogProgram, parsePackageRef, PROGRAM_CATALOG, searchPrograms } from '@shared/programCatalog'
import { pcLabel, pcVerdict } from '@shared/pcPower'
import { tr } from '@shared/i18n'

/** «/instalar <programa> [en <equipo>]» y «/equipos». */
export function parseInstallRequest(text: string): { program: string; device?: string } | null {
  const m = /^\s*\/(?:instalar|install)\b\s*(.*)$/is.exec(text)
  if (!m) return null
  const rest = m[1].trim()
  const on = /^(.*?)\s+(?:en|on)\s+(.+)$/i.exec(rest)
  const program = (on ? on[1] : rest).trim()
  return { program, ...(on ? { device: on[2].trim() } : {}) }
}

export function wantsDevices(text: string): boolean {
  return /^\s*\/(?:equipos|devices)\s*$/i.test(text)
}

/** El programa que se pide, si se entiende: del catálogo, un paquete «winget:Id»…, o el mejor que case por nombre. */
export function resolveProgram(raw: string): string | null {
  if (catalogProgram(raw)) return catalogProgram(raw)!.id
  if (parsePackageRef(raw)) return raw.trim()
  // Por nombre aproximado («blender 4», «el krita»), pero solo si de verdad nombra el programa.
  const q = raw.toLowerCase()
  const found = searchPrograms(raw, 1)[0]
  return found && (q.includes(found.id) || q.includes(found.name.toLowerCase()) || found.name.toLowerCase().startsWith(q.trim())) ? found.id : null
}

/** «/equipos»: los equipos conectados, qué hace cada uno y lo que tarda (Markdown para el chat). */
export function devicesMarkdown(list: BridgeDeviceOverview[] = deviceBridge.overview()): string {
  if (!bridgeActive()) return tr('Esto es para kywai cloud: con la app de escritorio abierta en tus equipos y «Conectar kywai cloud con este PC» encendido, aquí ves cuáles trabajan para la nube.')
  if (!list.length) return tr('No hay ningún equipo conectado. Abre la app de escritorio de kywai en tu PC o tu Mac y enciende «Conectar kywai cloud con este PC» en ⚙ → Ajustes → Este PC.')
  const lines = [tr('**Equipos conectados ({n})**', { n: list.length }), '']
  for (const d of list) {
    const can = [
      ...(d.engines.some((e) => e === 'ollama' || e === 'lmstudio' || e === 'colibri') ? [tr('modelos de IA')] : [])
    ]
    const head = `- **${d.name}**${d.inUse ? ` (${tr('lo estás usando')})` : ''}${d.hardware ? ` · ${pcLabel(d.hardware)}` : ''}`
    lines.push(head)
    if (d.hardware) lines.push(`  ${tr(pcVerdict(d.hardware))}.`)
    lines.push(`  ${can.length ? tr('Hace: {what}.', { what: can.join(', ') }) : tr('Conectado, sin nada encendido todavía.')}${d.pending ? ` ${tr('Ahora con {n} trabajos.', { n: d.pending })}` : ''}`)
    if (d.programs.length) lines.push(`  ${tr('Programas: {list}.', { list: d.programs.map((id) => catalogProgram(id)?.name ?? id).join(', ') })}`)
  }
  lines.push('', tr('Con varios equipos, kywai da cada parte de un pedido al que antes la termina (lo que tarda cada uno y lo que ya tiene en cola), y si uno se apaga lo sigue otro o la nube.'))
  return lines.join('\n')
}

/** Instala el programa en el equipo que se nombra (o el que usas) y devuelve el texto para el chat. */
export async function installForUser(req: { program: string; device?: string }, onStep: (text: string) => void = () => undefined, signal?: AbortSignal): Promise<string> {
  if (!req.program) return tr('¿Qué programa instalo? Por ejemplo: «/instalar blender». Los que conozco: {list}.', { list: PROGRAM_CATALOG.slice(0, 12).map((p) => p.id).join(', ') + '…' })
  const id = resolveProgram(req.program)
  if (!id) return tr('No conozco «{name}». Puedo instalar cualquiera de mi catálogo (escribe «/instalar» y el nombre) o un paquete de winget, Homebrew o Flathub («/instalar winget:Id», «/instalar cask:nombre», «/instalar flatpak:id»).', { name: req.program })
  const name = catalogProgram(id)?.name ?? id
  if (!bridgeActive()) {
    onStep(tr('Instalando {name} en este equipo', { name }))
    const r = await installProgram(id, (l) => onStep(l))
    return r.ok ? tr('Listo: {message}. Ya lo puedo usar en tus tareas.', { message: r.message }) : `${r.message}${r.url ? ` · ${r.url}` : ''}`
  }
  const target = req.device ? deviceBridge.findDevice(req.device) : deviceBridge.device()
  if (!target) return req.device ? tr('No encuentro el equipo «{device}» conectado. Mira cuáles hay con «/equipos».', { device: req.device }) : tr('No hay ningún equipo conectado. Abre la app de escritorio de kywai en tu PC o tu Mac y enciende «Conectar kywai cloud con este PC» en ⚙ → Ajustes → Este PC.')
  onStep(tr('Instalando {name} en {device}', { name, device: target.name }))
  let res: Response
  try {
    res = await deviceBridge.install(id, target.id, signal)
  } catch (e) {
    return tr('No pude pedirle a {device} que instale {name}: {message}', { device: target.name, name, message: (e as Error).message })
  }
  let result: { ok: boolean; message: string; url?: string } | null = null
  let failed = ''
  await readJobLines(res.body, (l) => {
    const line = l as unknown as { step?: string; result?: { ok: boolean; message: string; url?: string }; error?: string }
    if (line.step) onStep(tr('Instalando {name} en {device}: {line}', { name, device: target.name, line: line.step.slice(0, 120) }))
    if (line.result) result = line.result
    if (line.error) failed = line.error
  })
  const r = result as { ok: boolean; message: string; url?: string } | null
  if (r?.ok) return tr('Listo: {message} en {device}. Ya lo puedo usar en tus tareas.', { message: r.message, device: target.name })
  if (r) return `${r.message}${r.url ? ` · ${r.url}` : ''}`
  return tr('{device} no terminó de instalar {name}: {message}', { device: target.name, name, message: failed || tr('se cortó la conexión') })
}
