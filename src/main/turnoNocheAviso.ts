// El resumen de la mañana del turno de noche (turnoNoche.ts), como un solo aviso de «Te necesita».
import { tl, type Msg } from '@shared/i18n'
import type { InboxInput } from './inbox'
import type { ResumenDeNoche, TarjetaDeNoche } from './turnoNoche'

/** Tarjetas de cada lista que se nombran (el resto se cuenta en el título). */
const NOMBRADAS = 5

const nombre = (t: TarjetaDeNoche): string => {
  const linea = t.card.text.split('\n')[0]!.trim()
  return linea.length > 90 ? `${linea.slice(0, 89).trimEnd()}…` : linea
}

export function resumenDeNoche(r: ResumenDeNoche): InboxInput {
  const filas = (lista: TarjetaDeNoche[], marca: string): string[] => lista.slice(0, NOMBRADAS).map((t) => `${marca} ${nombre(t)}`)
  const detail: (string | Msg)[] = [...filas(r.hechas, '✓'), ...filas(r.fallidas, '✗'), ...filas(r.esperan, '…')]
  if (r.tope) detail.push(tl('Paró al llegar al tope de cuota de {name}.', { name: r.tope }))
  if (r.gasto.length) detail.push(tl('Cuota gastada: {list}.', { list: r.gasto.map((g) => `${g.label} ${g.pct} %`).join(', ') }))
  if (r.quedan) detail.push(tl('Quedan {n} para la próxima noche.', { n: r.quedan }))
  if (r.hechas.length) detail.push(tl('Todo está sin publicar: revísalo en el Tablero.'))
  const proyectos = new Set([...r.hechas, ...r.fallidas, ...r.esperan].map((t) => t.projectId))
  return {
    kind: 'message',
    title: tl('Turno de noche: {ok} terminadas, {mal} sin terminar', { ok: r.hechas.length, mal: r.fallidas.length + r.esperan.length }),
    detail,
    ...(proyectos.size === 1 ? { projectId: [...proyectos][0] } : {}),
    actions: [{ id: 'dismiss', label: tl('Entendido') }]
  }
}
