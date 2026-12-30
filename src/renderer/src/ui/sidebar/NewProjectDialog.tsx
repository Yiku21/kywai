import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FolderOpen, X } from 'lucide-react'
import { MAX_REPOS, mismoRepo } from '@shared/reposDeProyecto'
import type { AgentAccess, NewProjectExtra, ProjectSummary } from '@shared/types'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { playSfx } from '@/lib/audio'
import { useCowork } from '@/store/cowork'
import { cx, errorText } from '../common/util'
import { toBody } from '../common/toBody'
import { useEscape } from '../common/hooks'
import { ContextoProyecto } from './ContextoProyecto'
import u from '../common/ui.module.css'
import s from './NewProjectDialog.module.css'

const baseName = (p: string): string => p.split(/[\\/]/).filter(Boolean).pop() || p

/**
 * Ventana «Nuevo proyecto» (barra lateral y selector de proyectos): el nombre, de qué trata (va a las instrucciones del
 * proyecto) y el contexto: repositorios de GitHub, archivos, apps y permisos. Con `project` es «Ajustes del proyecto»: lo
 * de la columna del contexto se aplica al momento y el nombre y las instrucciones, al guardar.
 */
export function NewProjectDialog({ project, onClose, onCreated }: { project?: ProjectSummary; onClose: () => void; onCreated?: (p: ProjectSummary) => void | Promise<void> }) {
  const [name, setName] = useState(project?.name ?? '')
  const [about, setAbout] = useState('')
  /** Las instrucciones que ya tenía; null mientras se leen (guardar antes las borraría). */
  const [antes, setAntes] = useState<string | null>(project ? null : '')
  const [paths, setPaths] = useState<string[]>([])
  const [elegidos, setElegidos] = useState<string[]>([])
  const [acceso, setAcceso] = useState<AgentAccess | null>(project?.agentAccess ?? null)
  const [documentos, setDocumentos] = useState<Array<{ id: string; name: string }>>([])
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  busyRef.current = busy
  const [error, setError] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  // Lo que cambia solo (un repositorio que termina de llegar) viene de la lista de proyectos.
  const vivo = useCowork((st) => (project ? st.projects.find((p) => p.id === project.id) : undefined)) ?? project

  /** Proyecto ya creado: si falla lo de después (abrirlo), el reintento no crea otro igual. */
  const createdRef = useRef<ProjectSummary | null>(null)

  // El foco va al nombre solo al abrir (no en cada repintado de quien abre la ventana).
  useEffect(() => {
    nameRef.current?.focus()
  }, [])
  useEffect(() => {
    if (!project) return
    api?.proyectoContexto?.(project.id).then(
      (c) => {
        setAbout(c.about)
        setAntes(c.about)
        setDocumentos(c.documentos)
      },
      (e) => setError(errorText(e))
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id])
  // Escape cierra (salvo mientras se crea), respetando la pila de ventanas abiertas.
  useEscape(true, () => {
    if (!busyRef.current) onClose()
  })

  const refrescar = (p: ProjectSummary): void =>
    useCowork.setState((st) => ({
      projects: st.projects.map((x) => (x.id === p.id ? p : x)),
      ...(st.live.project?.id === p.id ? { live: { ...st.live, project: p } } : {})
    }))
  const aplicar = (fn: () => Promise<ProjectSummary | undefined> | undefined): void => {
    setError(null)
    void fn()?.then((p) => p && refrescar(p), (e) => setError(errorText(e)))
  }

  function onRepo(repo: string, poner: boolean): void {
    if (project) return aplicar(() => (poner ? api?.proyectoRepoAnadir?.(project.id, repo) : api?.proyectoRepoQuitar?.(project.id, repo)))
    setError(null)
    if (poner && elegidos.length >= MAX_REPOS) return setError(t('Un proyecto admite hasta {n} repositorios', { n: MAX_REPOS }))
    setElegidos((x) => (poner ? [...x, repo] : x.filter((r) => !mismoRepo(r, repo))))
    // Sin nombre puesto, vale el del primer repositorio.
    if (poner && !name.trim()) setName(repo.split('/')[1])
  }

  function onDocumentos(c: { anadir?: string[]; quitar?: string[] }): void {
    setError(null)
    if (project) void api?.proyectoContexto?.(project.id, c).then((x) => setDocumentos(x.documentos), (e) => setError(errorText(e)))
    else setPaths((p) => [...new Set([...p, ...(c.anadir ?? [])])].filter((x) => !c.quitar?.includes(x)).slice(0, 30))
  }

  function onAcceso(a: AgentAccess | null): void {
    setAcceso(a)
    if (project) aplicar(() => api?.setProjectAccess(project.id, a))
  }

  async function guardar(e: FormEvent): Promise<void> {
    e.preventDefault()
    const n = name.trim()
    if (!api || !n || busy || antes === null) return
    setBusy(true)
    setError(null)
    try {
      if (project) {
        if (about !== antes) await api.setInstructions(project.id, about)
        if (n !== vivo?.name) refrescar(await api.renameProject(project.id, n))
      } else {
        let p = createdRef.current
        if (!p) {
          const extra: NewProjectExtra = {
            ...(about.trim() ? { about: about.trim() } : {}),
            ...(paths.length ? { filePaths: paths } : {}),
            ...(elegidos.length ? { repos: elegidos } : {}),
            ...(acceso ? { agentAccess: acceso } : {})
          }
          p = await api.createProject(n, Object.keys(extra).length ? extra : undefined)
          createdRef.current = p
          playSfx('projectCreated')
        }
        await onCreated?.(p)
      }
      onClose()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return toBody(
    <div
      className={s.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-project-title"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <form className={s.dialog} onSubmit={(e) => void guardar(e)}>
        <div className={s.main}>
          <header className={s.head}>
            <span className={s.headIcon} aria-hidden="true">
              <FolderOpen size={20} />
            </span>
            <div>
              <h2 id="new-project-title" className={s.title}>
                {project ? t('Ajustes del proyecto') : t('Nuevo proyecto')}
              </h2>
              <p className={s.subtitle}>{t('Cuéntale al equipo de qué va')}</p>
            </div>
          </header>

          <label className={s.field}>
            <span className={s.label}>{t('Nombre')}</span>
            <input
              ref={nameRef}
              className={s.input}
              value={name}
              maxLength={80}
              placeholder={t('Lanzamiento de la nueva web')}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <label className={cx(s.field, s.grow)}>
            <span className={s.label}>
              {t('¿De qué trata el proyecto?')}
              <span className={s.optional}>{t('(opcional)')}</span>
            </span>
            <textarea
              className={s.textarea}
              value={about}
              maxLength={8000}
              disabled={antes === null}
              placeholder={t('Rediseñar la web para que más visitas pidan presupuesto. Público: pequeñas empresas de Chicago.')}
              onChange={(e) => setAbout(e.target.value)}
            />
          </label>
        </div>

        <section className={s.side} aria-label={t('Contexto')}>
          <div className={s.sideHead}>
            <span className={s.label}>
              {t('Contexto')}
              <span className={s.optional}>{t('(opcional)')}</span>
            </span>
            <button type="button" className={cx(u.iconBtn, u.iconBtnSm, s.close)} aria-label={t('Cerrar')} onClick={onClose} disabled={busy}>
              <X size={18} />
            </button>
          </div>
          <div className={s.contexto}>
            <ContextoProyecto
              nombre={name.trim()}
              repos={project ? (vivo?.repos ?? []) : elegidos.map((repo) => ({ repo }))}
              onRepo={onRepo}
              documentos={project ? documentos : paths.map((p) => ({ id: p, name: baseName(p) }))}
              onDocumentos={onDocumentos}
              acceso={acceso}
              onAcceso={onAcceso}
              onError={setError}
            />
          </div>

          {error && (
            <p className={s.error} role="alert">
              {error}
            </p>
          )}

          <footer className={s.foot}>
            <button type="button" className={u.btn} onClick={onClose} disabled={busy}>
              {t('Cancelar')}
            </button>
            <button type="submit" className={cx(u.btn, s.create)} disabled={!name.trim() || busy || antes === null}>
              {project ? (busy ? t('Guardando…') : t('Guardar')) : busy ? t('Creando…') : t('Crear proyecto')}
            </button>
          </footer>
        </section>
      </form>
    </div>
  )
}
