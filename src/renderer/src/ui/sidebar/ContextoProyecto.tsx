import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react'
import { ArrowLeft, Check, FileText, FolderGit2, LoaderCircle, Lock, Plug, Plus, RotateCcw, Search, ShieldCheck, TriangleAlert, X } from 'lucide-react'
import { appDirecta } from '@shared/appsDirectas'
import type { ConnectorApp } from '@shared/connectors'
import { mismoRepo, repoDeGitHub, type RepoDeProyecto, type ReposDeCuenta } from '@shared/reposDeProyecto'
import type { AgentAccess } from '@shared/types'
import { api, isCloud } from '@/lib/api'
import { t } from '@/lib/i18n'
import { useCowork } from '@/store/cowork'
import { ConectarGitHub } from '../common/ConectarGitHub'
import u from '../common/ui.module.css'
import { cx, errorText } from '../common/util'
import { droppedPaths } from '../left/dropFiles'
import { FullAccessDialog } from '../settings/FullAccessDialog'
import { Logo } from '../settings/ConnectorsPieces'
import { openSettings } from '../settings/openSettings'
import s from './ContextoProyecto.module.css'

/** Un repositorio elegido: sin estado mientras el proyecto aún no se ha creado. */
export type RepoElegido = Pick<RepoDeProyecto, 'repo'> & Partial<RepoDeProyecto>

export interface ContextoProps {
  nombre: string
  repos: RepoElegido[]
  onRepo: (repo: string, poner: boolean) => void
  documentos: Array<{ id: string; name: string }>
  onDocumentos: (cambio: { anadir?: string[]; quitar?: string[] }) => void
  acceso: AgentAccess | null
  onAcceso: (a: AgentAccess | null) => void
  onError: (msg: string) => void
}

/**
 * Lo que se le da al equipo para trabajar en un proyecto (29 dic 2026, pedido por el equipo): repositorios de su cuenta de
 * GitHub, archivos, las apps conectadas y los permisos. Vale al crear el proyecto y después.
 */
export function ContextoProyecto(p: ContextoProps) {
  const [eligiendo, setEligiendo] = useState(false)
  if (eligiendo) return <ElegirRepos repos={p.repos} onRepo={p.onRepo} onError={p.onError} onVolver={() => setEligiendo(false)} />
  return (
    <div>
      {api?.reposDeCuenta && (
        <section className={s.bloque} aria-label={t('Repositorios de GitHub')}>
          <div className={s.cabeza}>
            <FolderGit2 size={16} aria-hidden="true" />
            <span>{t('Repositorios de GitHub')}</span>
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => setEligiendo(true)}>
              <Plus size={14} aria-hidden="true" />
              {t('Añadir')}
            </button>
          </div>
          {p.repos.length === 0 ? (
            <p className={s.ayuda}>{t('El equipo trabaja en el código y te deja los cambios en un pull request.')}</p>
          ) : (
            <ul className={s.lista}>
              {p.repos.map((r) => (
                <li key={r.repo} className={s.fila}>
                  {r.estado === 'trayendo' ? <LoaderCircle size={15} className={u.spin} aria-hidden="true" /> : r.estado === 'error' ? <TriangleAlert size={15} aria-hidden="true" /> : <FolderGit2 size={15} aria-hidden="true" />}
                  <span className={s.texto}>
                    <b title={r.repo}>{r.repo}</b>
                    {r.estado === 'trayendo' && <small>{t('Trayéndolo… puedes ir escribiendo')}</small>}
                    {r.estado === 'error' && <small className={s.mal}>{r.error}</small>}
                    {r.estado === 'listo' && <small>{r.principal ? t('Listo: aquí trabaja el equipo') : t('Listo')}</small>}
                  </span>
                  {r.estado === 'error' && (
                    <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Reintentar')} title={t('Reintentar')} onClick={() => p.onRepo(r.repo, true)}>
                      <RotateCcw size={14} />
                    </button>
                  )}
                  <Quitar nombre={r.repo} onClick={() => p.onRepo(r.repo, false)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <Archivos {...p} />
      <Apps />
      <Permisos {...p} />
    </div>
  )
}

function Quitar({ nombre, onClick }: { nombre: string; onClick: () => void }) {
  return (
    <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Quitar {name}', { name: nombre })} title={t('Quitar {name}', { name: nombre })} onClick={onClick}>
      <X size={14} />
    </button>
  )
}

function ElegirRepos({ repos, onRepo, onError, onVolver }: Pick<ContextoProps, 'repos' | 'onRepo' | 'onError'> & { onVolver: () => void }) {
  const [cuenta, setCuenta] = useState<ReposDeCuenta | null>(null)
  const [busca, setBusca] = useState('')
  const cargar = useCallback(() => {
    setCuenta(null)
    api?.reposDeCuenta?.().then(setCuenta, (e) => {
      setCuenta({ repos: [] })
      onError(errorText(e))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(cargar, [cargar])
  const q = busca.trim().toLowerCase()
  const lista = useMemo(() => (cuenta?.repos ?? []).filter((r) => !q || `${r.repo} ${r.descripcion}`.toLowerCase().includes(q)).slice(0, 100), [cuenta, q])
  // Uno que no es de tu cuenta: vale pegar su dirección.
  const pegado = repoDeGitHub(busca)
  const otro = pegado && !cuenta?.repos.some((r) => mismoRepo(r.repo, pegado)) ? pegado : null
  const fila = (repo: string, detalle: string, privado = false) => {
    const puesto = repos.some((r) => mismoRepo(r.repo, repo))
    return (
      <li key={repo}>
        <button type="button" className={s.repo} aria-pressed={puesto} onClick={() => onRepo(repo, !puesto)}>
          {privado ? <Lock size={15} aria-label={t('Privado')} /> : <FolderGit2 size={15} aria-hidden="true" />}
          <span className={s.texto}>
            <b title={repo}>{repo}</b>
            {detalle && <small>{detalle}</small>}
          </span>
          {puesto ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
        </button>
      </li>
    )
  }
  return (
    <div className={s.elegir}>
      <div className={s.cabeza}>
        <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Volver')} title={t('Volver')} onClick={onVolver}>
          <ArrowLeft size={16} />
        </button>
        <span>{t('Repositorios de GitHub')}</span>
        {repos.length > 0 && (
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={onVolver}>
            {t('Listo')}
          </button>
        )}
      </div>
      {!cuenta?.problema && (
        <label className={s.buscar}>
          <Search size={15} aria-hidden="true" />
          <input
            autoFocus
            value={busca}
            spellCheck={false}
            aria-label={t('Busca o pega la dirección de un repositorio')}
            placeholder={t('Busca o pega la dirección de un repositorio')}
            onChange={(e) => setBusca(e.target.value)}
            // Intro aquí no crea el proyecto.
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          />
        </label>
      )}
      {!cuenta ? (
        <p className={s.ayuda} role="status">
          {t('Cargando…')}
        </p>
      ) : cuenta.problema ? (
        <ConectarGitHub alEntrar={cargar}>{t('Elige entre los repositorios de tu cuenta, también los privados. Solo hay que hacerlo una vez.')}</ConectarGitHub>
      ) : (
        <ul className={s.repos}>
          {otro && fila(otro, t('Añadir este repositorio'))}
          {lista.map((r) => fila(r.repo, r.descripcion, r.privado))}
          {!otro && lista.length === 0 && <li className={s.ayuda}>{t('Ningún repositorio con ese nombre.')}</li>}
        </ul>
      )}
    </div>
  )
}

function Archivos({ documentos, onDocumentos, onError }: ContextoProps) {
  const [encima, setEncima] = useState(false)
  const elegir = (): void => void api?.pickFiles('any').then((anadir) => anadir.length && onDocumentos({ anadir }), (e) => onError(errorText(e)))
  const soltar = async (e: DragEvent): Promise<void> => {
    e.preventDefault()
    setEncima(false)
    if (!api) return
    const r = await droppedPaths(api, [...e.dataTransfer.files])
    if (r.paths.length) onDocumentos({ anadir: r.paths })
    if (r.error) onError(r.error)
  }
  return (
    <section className={s.bloque} aria-label={t('Archivos')}>
      <div className={s.cabeza}>
        <FileText size={16} aria-hidden="true" />
        <span>{t('Archivos')}</span>
      </div>
      {documentos.length > 0 && (
        <ul className={s.lista}>
          {documentos.map((d) => (
            <li key={d.id} className={s.fila}>
              <FileText size={15} aria-hidden="true" />
              <span className={s.texto}>
                <b title={d.name}>{d.name}</b>
              </span>
              <Quitar nombre={d.name} onClick={() => onDocumentos({ quitar: [d.id] })} />
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className={cx(s.soltar, encima && s.encima)}
        onClick={elegir}
        onDragOver={(e) => (e.preventDefault(), setEncima(true))}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => void soltar(e)}
      >
        <Plus size={15} aria-hidden="true" />
        {t('Suelta archivos o carpetas, o haz clic')}
      </button>
    </section>
  )
}

/** Las apps son de toda la cuenta, no de un proyecto: aquí se ve cuáles hay y se va a conectar otra sin perder lo escrito. */
function Apps() {
  const [apps, setApps] = useState<ConnectorApp[]>([])
  const ajustes = useCowork((st) => !!st.settingsTab)
  useEffect(() => {
    if (ajustes) return
    let vivo = true
    void Promise.all([
      api?.appsDirectasEstado?.().then((x) => x.connected.filter((c) => c.status === 'active').map((c) => ({ slug: c.slug, name: appDirecta(c.slug)?.name ?? c.slug, logo: null })), () => []) ?? [],
      api?.connectorsList?.('').then((x) => (x.status === 'ok' ? x.connected.filter((c) => c.status === 'active') : []), () => []) ?? []
    ]).then(([a, b]) => {
      const por = new Map<string, ConnectorApp>()
      for (const x of [...a, ...b]) if (!por.has(x.slug)) por.set(x.slug, x)
      if (vivo) setApps([...por.values()])
    })
    return () => {
      vivo = false
    }
  }, [ajustes])
  return (
    <section className={s.bloque} aria-label={t('Apps conectadas')}>
      <div className={s.cabeza}>
        <Plug size={16} aria-hidden="true" />
        <span>{t('Apps conectadas')}</span>
        <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => openSettings('connectors')}>
          <Plus size={14} aria-hidden="true" />
          {t('Conectar')}
        </button>
      </div>
      {apps.length === 0 ? (
        <p className={s.ayuda}>{t('Gmail, Notion, Drive, Slack… Los agentes las usan en todos tus proyectos.')}</p>
      ) : (
        <div className={s.apps}>
          {apps.slice(0, 12).map((a) => (
            <span key={a.slug} className={s.app}>
              <Logo app={a} small />
              {a.name}
            </span>
          ))}
          {apps.length > 12 && <span className={s.app}>+{apps.length - 12}</span>}
        </div>
      )}
    </section>
  )
}

function Permisos({ nombre, acceso, onAcceso }: ContextoProps) {
  const general = useCowork((st) => st.config.agentAccess)
  const [avisar, setAvisar] = useState(false)
  const nombres: Record<AgentAccess, string> = { full: t('Acceso completo'), ask: t('Preguntarme antes'), project: t('Solo el proyecto') }
  const detalle: Record<AgentAccess, string> = {
    full: t('Ejecutan comandos, instalan y usan internet sin pedir permiso'),
    ask: t('Lo que no tienen permitido te lo piden en el chat antes de hacerlo'),
    project: t('Solo editan la carpeta del proyecto; no instalan ni usan internet')
  }
  return (
    <section className={s.bloque} aria-label={t('Permisos de los agentes')}>
      <div className={s.cabeza}>
        <ShieldCheck size={16} aria-hidden="true" />
        <span>{t('Permisos de los agentes')}</span>
      </div>
      {isCloud ? (
        <p className={s.ayuda}>{t('En kywai Cloud trabajan libres dentro de tu espacio y te preguntan antes de tocar tu equipo.')}</p>
      ) : (
        <>
          <select
            className={s.permiso}
            aria-label={t('Permisos de los agentes')}
            value={acceso ?? ''}
            onChange={(e) => {
              const a = (e.currentTarget.value || null) as AgentAccess | null
              // Subir a acceso completo se explica y se confirma, como en el chat.
              if (a === 'full' && (acceso ?? general) !== 'full') setAvisar(true)
              else onAcceso(a)
            }}
          >
            <option value="">{t('Ajuste general ({name})', { name: nombres[general] })}</option>
            {(['full', 'ask', 'project'] as const).map((a) => (
              <option key={a} value={a}>
                {nombres[a]}
              </option>
            ))}
          </select>
          <p className={s.ayuda}>{detalle[acceso ?? general]}</p>
        </>
      )}
      {avisar && (
        <FullAccessDialog
          project={nombre || undefined}
          onClose={() => setAvisar(false)}
          onConfirm={() => {
            setAvisar(false)
            onAcceso('full')
          }}
        />
      )}
    </section>
  )
}
