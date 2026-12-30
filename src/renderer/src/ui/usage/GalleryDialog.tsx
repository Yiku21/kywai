import { useMemo, useState, type CSSProperties } from 'react'
import { BarChart3, FileText, Globe, Images, LayoutGrid, List, Network, Presentation, Search, X } from 'lucide-react'
import type { Artifact } from '@shared/types'
import { fileTypeOf } from '@shared/fileTypes'
import { useCowork, useData } from '@/store/cowork'
import { isWeb } from '@/lib/api'
import { projectFileUrl } from '@/lib/localRefs'
import { fromArtifact, previewKind } from '@/lib/preview'
import { t } from '@/lib/i18n'
import { useEscapeClose } from '../common/hooks'
import { cx, shortTime } from '../common/util'
import { useAgentLookup } from '../common/agents'
import { artifactLabel, KindTile } from '../common/icons'
import { FileThumb } from '../left/FileThumb'
import { useComposer } from '../left/composerStore'
import u from '../common/ui.module.css'
import r from '../header/RemoteAccess.module.css'
import g from './GalleryDialog.module.css'
import { toBody } from '../common/toBody'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'

type Tab = 'all' | 'pages' | 'docs' | 'media' | 'diagrams' | 'code'
type Sort = 'recent' | 'name'

/** En qué pestaña cae cada resultado. */
export function galleryTab(a: Pick<Artifact, 'name' | 'kind'>): Exclude<Tab, 'all'> | null {
  const ext = a.name.toLowerCase().split('.').pop() ?? ''
  if (a.kind === 'html' || ext === 'html' || ext === 'htm') return 'pages'
  if (['mmd', 'mermaid', 'drawio', 'excalidraw', 'dot', 'puml'].includes(ext)) return 'diagrams'
  const type = fileTypeOf(a.name, undefined, a.kind)
  if (type === 'image' || type === 'video' || type === 'audio') return 'media'
  if (type === 'document') return 'docs'
  if (type === 'code') return 'code'
  return null
}

const TABS: { id: Tab; label: () => string }[] = [
  { id: 'all', label: () => t('Todo') },
  { id: 'pages', label: () => t('Páginas') },
  { id: 'docs', label: () => t('Documentos') },
  { id: 'media', label: () => t('Imágenes y vídeos') },
  { id: 'diagrams', label: () => t('Diagramas') },
  { id: 'code', label: () => t('Código') }
]

/** «Crear algo nuevo»: deja la petición empezada en el chat para que la termines. */
const MAKE: { icon: typeof Globe; label: () => string; text: () => string }[] = [
  { icon: Globe, label: () => t('Página web'), text: () => t('Hazme una página web de ') },
  { icon: FileText, label: () => t('Informe'), text: () => t('Escribe un informe sobre ') },
  { icon: Network, label: () => t('Diagrama'), text: () => t('Dibuja un diagrama de ') },
  { icon: Presentation, label: () => t('Presentación'), text: () => t('Prepara una presentación sobre ') },
  { icon: BarChart3, label: () => t('Panel de datos'), text: () => t('Monta un panel con los datos de ') }
]

/** La portada de una tarjeta: foto o vídeo de verdad, la página web en pequeño o el icono de su tipo. */
function Cover({ a }: { a: Artifact }) {
  const fallback = (
    <span className={g.iconCover}>
      <KindTile kind={a.kind} name={a.name || a.relPath} size={44} />
    </span>
  )
  if (previewKind(a.name) === 'html' && a.projectId) {
    return (
      <span className={g.pageCover} aria-hidden="true">
        {/* Sin scripts ni nada que pulsar: solo se ve. */}
        <iframe src={projectFileUrl(a.projectId, a.relPath, isWeb)} sandbox="" loading="lazy" tabIndex={-1} title="" />
      </span>
    )
  }
  return <FileThumb projectId={a.projectId} relPath={a.relPath} name={a.name} enabled fallback={fallback} className={g.mediaCover} />
}

/**
 * Galería de resultados (idea de OpenCognit, 7 dic 2026): todo lo que hicieron los agentes del proyecto en una
 * cuadrícula grande con su portada, por tipo y por agente, y botones para pedir algo nuevo.
 */
export function GalleryDialog({ onClose }: { onClose: () => void }) {
  const rz = useResizableWin('galeria')
  const artifacts = useData((d) => d.artifacts)
  const openPreview = useCowork((st) => st.openPreview)
  const lookup = useAgentLookup()
  const [tab, setTab] = useState<Tab>('all')
  const [agent, setAgent] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('recent')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  useEscapeClose(onClose)

  const all = useMemo(() => Object.values(artifacts), [artifacts])
  const agents = useMemo(() => [...new Set(all.map((a) => a.agentId).filter((id): id is string => !!id))], [all])
  const counts = useMemo(() => {
    const c: Record<Tab, number> = { all: all.length, pages: 0, docs: 0, media: 0, diagrams: 0, code: 0 }
    for (const a of all) {
      const k = galleryTab(a)
      if (k) c[k]++
    }
    return c
  }, [all])
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = all.filter((a) => (tab === 'all' || galleryTab(a) === tab) && (!agent || a.agentId === agent) && (!q || a.name.toLowerCase().includes(q)))
    return list.sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b.createdAt - a.createdAt))
  }, [all, tab, agent, query, sort])

  const make = (text: string): void => {
    const c = useComposer.getState()
    c.setText(text)
    c.requestFocus()
    useCowork.getState().setMobileView('chat')
    onClose()
  }

  return toBody(
    <div className={r.backdrop} role="dialog" aria-modal="true" aria-labelledby="gallery-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={rz.ref} className={cx(r.dialog, g.dialog)} style={rz.style}>
        <header className={r.head} onDoubleClick={titleDoubleClick(rz)}>
          <Images size={20} aria-hidden="true" className={r.headIcon} />
          <div>
            <h2 id="gallery-title" className={r.title}>
              {t('Galería de resultados')}
            </h2>
            <p className={r.subtitle}>{t('Páginas, documentos, diagramas, imágenes y vídeos que hicieron tus agentes en este proyecto.')}</p>
          </div>
          <MaxButton rz={rz} />
          <button type="button" className={cx(u.iconBtn, r.close)} aria-label={t('Cerrar')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className={g.body}>
          <section aria-label={t('Crear algo nuevo')}>
            <h3 className={g.label}>{t('Crear algo nuevo')}</h3>
            <div className={g.make}>
              {MAKE.map((m) => (
                <button key={m.label()} type="button" className={g.makeBtn} onClick={() => make(m.text())}>
                  <m.icon size={16} aria-hidden="true" />
                  {m.label()}
                </button>
              ))}
            </div>
          </section>

          <div className={g.bar}>
            <div className={g.tabs} role="tablist" aria-label={t('Tipo')}>
              {TABS.map((x) => (
                <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} className={cx(g.tab, tab === x.id && g.tabOn)} onClick={() => setTab(x.id)}>
                  {x.label()}
                  <span className={g.count}>{counts[x.id]}</span>
                </button>
              ))}
            </div>
            <label className={g.search}>
              <Search size={14} aria-hidden="true" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Buscar resultados')} aria-label={t('Buscar resultados')} />
            </label>
            <select className={g.select} value={agent} onChange={(e) => setAgent(e.target.value)} aria-label={t('Agente')}>
              <option value="">{t('Todos los agentes')}</option>
              {agents.map((id) => (
                <option key={id} value={id}>
                  {lookup(id).name}
                </option>
              ))}
            </select>
            <select className={g.select} value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label={t('Orden')}>
              <option value="recent">{t('Más recientes')}</option>
              <option value="name">{t('Por nombre')}</option>
            </select>
            <span className={g.views} role="group" aria-label={t('Vista')}>
              <button type="button" className={cx(g.viewBtn, view === 'grid' && g.tabOn)} aria-pressed={view === 'grid'} onClick={() => setView('grid')} title={t('Ver como cuadrícula')}>
                <LayoutGrid size={14} aria-hidden="true" />
              </button>
              <button type="button" className={cx(g.viewBtn, view === 'list' && g.tabOn)} aria-pressed={view === 'list'} onClick={() => setView('list')} title={t('Ver como lista')}>
                <List size={14} aria-hidden="true" />
              </button>
            </span>
          </div>

          {shown.length === 0 ? (
            <p className={g.empty}>{all.length ? t('Nada coincide con lo que buscas.') : t('Sin resultados por ahora')}</p>
          ) : (
            <ul className={cx(g.grid, view === 'list' && g.list)} data-reflow="" data-stagger="">
              {shown.map((a, i) => {
                const look = lookup(a.agentId)
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      className={g.card}
                      style={{ '--c': look.color } as CSSProperties}
                      onClick={() => openPreview(shown.map(fromArtifact), i)}
                      aria-label={t('Abrir {name}, {kind} creado por {agent}', { name: a.name, kind: artifactLabel(a), agent: look.name })}
                    >
                      {view === 'grid' && (
                        <span className={g.cover}>
                          <Cover a={a} />
                          <span className={g.kind}>{artifactLabel(a)}</span>
                        </span>
                      )}
                      {view === 'list' && <KindTile kind={a.kind} name={a.name} size={28} />}
                      <span className={g.info}>
                        <span className={g.name} title={a.name}>
                          {a.name}
                        </span>
                        <span className={g.meta}>
                          <span className={g.dot} aria-hidden="true" />
                          {look.name} · {shortTime(a.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
      {rz.grips}
    </div>
  )
}
