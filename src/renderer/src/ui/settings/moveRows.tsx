// Lo común de «Copia de seguridad» y «Pasar a kywai cloud»: el tamaño legible y la fila del informe «antes / ahora»
// de cada cosa que se lleva (antes cada diálogo tenía su copia).
import { CircleAlert, CircleCheck } from 'lucide-react'
import type { MoveCloudRow } from '@shared/types'
import { t } from '@/lib/i18n'

export function size(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export const ROW_LABEL: Record<MoveCloudRow['what'], () => string> = {
  projects: () => t('Proyectos'),
  chats: () => t('Chats'),
  messages: () => t('Mensajes'),
  attachments: () => t('Adjuntos'),
  memory: () => t('Notas de memoria'),
  routines: () => t('Rutinas'),
  skills: () => t('Habilidades'),
  agents: () => t('Agentes'),
  secrets: () => t('Claves y secretos'),
  files: () => t('Archivos comprobados')
}

/** Una fila del informe: qué es, cuántas había, cuántas hay y si está bien. */
export function ReportRow({ row: r }: { row: MoveCloudRow }) {
  return (
    <tr>
      <td>{ROW_LABEL[r.what]()}</td>
      <td>{r.before}</td>
      <td>{r.after}</td>
      <td>{r.ok ? <CircleCheck size={14} style={{ color: 'var(--live)' }} aria-label={t('Bien')} /> : <CircleAlert size={14} style={{ color: 'var(--warn, #e0a030)' }} aria-label={t('Falta')} />}</td>
    </tr>
  )
}
