import { useRef, useState } from 'react'
import { FolderLock, Hand, Settings2, ShieldCheck, Unlock, type LucideIcon } from 'lucide-react'
import type { AgentAccess, ProjectSummary } from '@shared/types'
import { api } from '@/lib/api'
import { playUi } from '@/lib/audio'
import { t } from '@/lib/i18n'
import { useCowork } from '@/store/cowork'
import { menuKeyNav, Popover } from '../common/Popover'
import { cx, errorText } from '../common/util'
import { FullAccessDialog } from '../settings/FullAccessDialog'
import u from '../common/ui.module.css'
import s from './Composer.module.css'

const LEVELS: { id: AgentAccess; icon: LucideIcon; label: () => string; detail: () => string }[] = [
  { id: 'full', icon: Unlock, label: () => t('Acceso completo'), detail: () => t('Ejecutan comandos, instalan y usan internet sin pedir permiso') },
  { id: 'ask', icon: Hand, label: () => t('Preguntarme antes'), detail: () => t('Lo que no tienen permitido te lo piden en el chat antes de hacerlo') },
  { id: 'project', icon: FolderLock, label: () => t('Solo el proyecto'), detail: () => t('Solo editan la carpeta del proyecto; no instalan ni usan internet') }
]

/**
 * Permisos de los agentes solo en este proyecto, junto al selector de esfuerzo: lo mismo que «/permisos», a la vista.
 * Si el proyecto tiene los suyos, el icono se marca; «Ajuste general» los quita. Vale para las tareas nuevas.
 */
export function AccessPicker({ project, onError }: { project: ProjectSummary; onError: (msg: string) => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const general = useCowork((st) => st.config.agentAccess)
  const own = project.agentAccess ?? null
  const nameOf = (a: AgentAccess): string => (LEVELS.find((l) => l.id === a) ?? LEVELS[0]).label()
  const title = own ? t('Permisos en este proyecto: {name}', { name: nameOf(own) }) : t('Permisos en este proyecto: ajuste general ({name})', { name: nameOf(general) })

  async function choose(access: AgentAccess | null, sure = false): Promise<void> {
    setOpen(false)
    if (!api || access === own) return
    // Subir a acceso completo se explica y se confirma; si el proyecto ya trabajaba así, no hay nada que avisar.
    if (access === 'full' && !sure && (own ?? general) !== 'full') return setAsking(true)
    setBusy(true)
    try {
      const fresh = await api.setProjectAccess(project.id, access)
      useCowork.setState((st) => ({
        projects: st.projects.map((p) => (p.id === fresh.id ? fresh : p)),
        ...(st.live.project?.id === fresh.id ? { live: { ...st.live, project: fresh } } : {})
      }))
    } catch (e) {
      onError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const rows: { id: AgentAccess | null; icon: LucideIcon; label: string; detail: string }[] = [
    { id: null, icon: Settings2, label: t('Ajuste general'), detail: t('Lo que elegiste para todos los proyectos: {name}', { name: nameOf(general) }) },
    ...LEVELS.map((l) => ({ id: l.id, icon: l.icon, label: l.label(), detail: l.detail() }))
  ]
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={cx(u.iconBtn, s.tool, own && s.effortOn)}
        data-tour="permisos"
        onClick={() => {
          playUi(open ? 'close' : 'open')
          setOpen(!open)
        }}
        disabled={busy}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={title}
        title={title}
      >
        {/* Siempre el escudo: la mano de «Preguntarme antes» se confundiría con la de manos libres. */}
        <ShieldCheck size={18} aria-hidden="true" />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={ref} side="above" role="menu" ariaLabel={t('Permisos en este proyecto')} className={s.effortMenu} initialFocus="first" onKeyDown={menuKeyNav}>
        {rows.map((r) => (
          <button key={r.id ?? 'general'} type="button" role="menuitemradio" aria-checked={r.id === own} className={cx(s.effortItem, r.id === own && s.effortItemOn)} onClick={() => void choose(r.id)}>
            <r.icon size={16} aria-hidden="true" />
            <span>
              <strong>{r.label}</strong>
              <small>{r.detail}</small>
            </span>
          </button>
        ))}
        <p className={s.effortNote}>{t('Solo en este proyecto y para las tareas nuevas.')}</p>
      </Popover>
      {asking && (
        <FullAccessDialog
          project={project.name}
          onClose={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false)
            void choose('full', true)
          }}
        />
      )}
    </>
  )
}
