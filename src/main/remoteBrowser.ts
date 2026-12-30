// La extensión de kywai para el navegador (carpeta extension-navegador/): el Chrome o Edge de la persona, con sus cuentas
// ya abiertas, como una herramienta más de los agentes (mi_navegador_… en coworkMcp.ts). La extensión es un equipo del
// puente (deviceBridge.ts, tipo «browser»): pregunta a su espacio si hay trabajo y lo hace en sus pestañas permitidas.
// Aquí solo se manda cada acción y se lee su respuesta; los permisos de clic, escribir y teclas se piden en coworkMcp.ts
// y la extensión comprueba por su cuenta el interruptor general y los sitios que la persona dejó.
import { deviceBridge } from './deviceBridge'
import { readJobLines } from './jobLines'

export type RemoteBrowserOutput = string | { text: string; image: { data: string; mimeType: string } }

/** ¿Hay algún navegador con la extensión conectada y con «Dejar que los agentes usen este navegador» encendido? */
export function remoteBrowserAvailable(): boolean {
  return deviceBridge.browserDevices().length > 0
}

/** Una acción en el navegador de la persona. Falla con un texto que el agente puede leer y contar. */
export async function remoteBrowserCall(name: string, args: Record<string, unknown>, meta: { agentName: string; runId?: string }): Promise<RemoteBrowserOutput> {
  const target = deviceBridge.browserDevices()[0]
  if (!target) throw new Error('El navegador de la persona no está conectado con la extensión de kywai encendida. No lo intentes de otra forma y dilo en tu respuesta.')
  const res = await deviceBridge.browser(JSON.stringify({ name, args, agentName: meta.agentName, ...(meta.runId ? { runId: meta.runId } : {}) }), target.id)
  let out: RemoteBrowserOutput | null = null
  let failed = ''
  await readJobLines(res.body, (l) => {
    const line = l as unknown as { result?: unknown; error?: unknown }
    if (typeof line.error === 'string') failed = line.error
    const r = line.result
    if (typeof r === 'string') out = r
    else if (r && typeof r === 'object') {
      const o = r as { text?: unknown; image?: { data?: unknown; mimeType?: unknown } }
      const img = o.image
      out = img && typeof img.data === 'string' && typeof img.mimeType === 'string' ? { text: String(o.text ?? ''), image: { data: img.data, mimeType: img.mimeType } } : String(o.text ?? '')
    }
  })
  if (failed) throw new Error(failed)
  if (out === null) throw new Error(`${target.name} no contestó a tiempo. Mira la página otra vez antes de seguir.`)
  return out
}
