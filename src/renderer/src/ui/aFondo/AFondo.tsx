import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowUp, BookOpenText, ChevronRight, CircleAlert, Download, FileText, Folder, FolderOpen, GitBranch, Globe, LoaderCircle, ShieldCheck, Telescope, MessageCircleQuestion, Play, RefreshCw, Search, Square, Trash2, Waypoints } from 'lucide-react'
import { apartados, esTema, type AFondoCita, type AFondoDetalle, type AFondoPagina, type AFondoResumen } from '@shared/aFondo'
import type { ProjectSummary } from '@shared/types'
import { api, isWeb } from '@/lib/api'
import { locale, t } from '@/lib/i18n'
import { droppedPaths } from '../left/dropFiles'
import { requestServerFolder } from '@/lib/serverFiles'
import { useCowork } from '@/store/cowork'
import u from '../common/ui.module.css'
import { cx, errorText } from '../common/util'
import r from '../space/RemolinoPortada.module.css'
import { Archivo } from './Archivo'
import { Mapa } from './Mapa'
import { Citas, Texto } from './Texto'
import s from './AFondo.module.css'
import { SeDibuja } from '../common/SeDibuja'

const trabajando = (g: Pick<AFondoResumen, 'estado'>): boolean => g.estado === 'leyendo' || g.estado === 'indice' || g.estado === 'escribiendo'
const cuando = (ts: number): string => new Date(ts).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** Lo que abre el selector de archivos; el motor comprueba lo demás (main/aFondo/leerDocumento.ts). */
const DOCUMENTOS = '.pdf,.docx,.doc,.pptx,.ppt,.xlsx,.xls,.odt,.ods,.odp,.rtf,.epub,.pages,.numbers,.png,.jpg,.jpeg,.webp,.tif,.tiff'

function leyendo({ avance: a }: Pick<AFondoResumen, 'avance'>): string {
  if (a?.fase === 'preparar') return t('Instalando el lector de documentos (solo la primera vez)…')
  if (a?.fase === 'bajar') return t('Bajando el documento…')
  if (a?.fase === 'escaneo') return a.hecho ? t('Leyendo lo escaneado: {n} de {total}', { n: a.hecho, total: a.total ?? 0 }) : t('Leyendo lo escaneado…')
  return a?.hecho ? t('Leyendo el documento: {n} de {total}', { n: a.hecho, total: a.total ?? 0 }) : t('Leyendo el documento…')
}

function estadoDe(g: Pick<AFondoResumen, 'estado' | 'listas' | 'origen' | 'avance'>, total: number): string {
  if (g.estado === 'leyendo') return g.origen.tipo === 'documento' ? leyendo(g) : g.origen.tipo === 'web' ? t('Leyendo la web…') : t('Leyendo el código…')
  if (g.estado === 'indice') return g.origen.tipo === 'tema' ? t('Pensando qué buscar…') : t('Preparando el índice…')
  if (g.estado === 'escribiendo') return g.origen.tipo === 'tema' ? t('Investigando: {n} de {total} páginas', { n: g.listas, total }) : t('Escribiendo: {n} de {total} páginas', { n: g.listas, total })
  if (g.estado === 'parado') return total ? t('Parado en {n} de {total} páginas', { n: g.listas, total }) : t('Parado antes de empezar')
  if (g.estado === 'error') return t('No se pudo terminar')
  return total === 1 ? t('1 página') : t('{n} páginas', { n: total })
}

/** Guarda la guía en un archivo HTML que se abre en cualquier navegador (24 dic 2026). Lo de hacerlo pesa: se carga al pulsar. */
function Descargar({ id, nombre, className, fallo }: { id: string; nombre: string; className?: string; fallo: (x: string) => void }) {
  const [ocupado, setOcupado] = useState(false)
  async function bajar(): Promise<void> {
    if (ocupado) return
    setOcupado(true)
    fallo('')
    try {
      await (await import('./descargar')).descargarGuia(id)
    } catch (e) {
      fallo(errorText(e))
    }
    setOcupado(false)
  }
  return (
    <button type="button" className={cx(u.iconBtn, u.iconBtnSm, className)} aria-label={`${t('Descargar')}: ${nombre}`} title={t('Descargar para leerla en el navegador')} aria-busy={ocupado} onClick={() => void bajar()}>
      {ocupado ? <LoaderCircle size={15} className={s.gira} aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
    </button>
  )
}

/** «Investigación» (24 dic 2026): das una web, un repositorio, una carpeta o un proyecto y kywai lo explica por páginas. */
export function AFondo() {
  const [abierta, setAbierta] = useState<string | null>(null)
  return (
    <div className={cx(r.hoja, s.raiz)}>
      {abierta ? (
        <Guia key={abierta} id={abierta} volver={() => setAbierta(null)} />
      ) : (
        <Portada abrir={setAbierta} />
      )}
    </div>
  )
}

/** Las guías que hay, al día con cada aviso del motor. */
function useAviso(fn: (guia: string) => void): void {
  const ultimo = useRef(fn)
  ultimo.current = fn
  useEffect(() => api?.onEvent((e) => e.kind === 'aFondo.updated' && ultimo.current(e.guia)), [])
}

function ElegirAgente({ valor, cambiar }: { valor: string; cambiar: (id: string) => void }) {
  const todos = useCowork((st) => st.config.agents)
  const agentes = todos.filter((a) => a.enabled && !a.isSubagent)
  return (
    <label className={s.quien}>
      <span>{t('Lo escribe')}</span>
      <select value={agentes.some((a) => a.id === valor) ? valor : ''} onChange={(e) => cambiar(e.target.value)}>
        <option value="">{t('Que elija kywai')}</option>
        {agentes.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </label>
  )
}

function Portada({ abrir }: { abrir: (id: string) => void }) {
  const [guias, setGuias] = useState<AFondoResumen[] | null>(null)
  const [proyectos, setProyectos] = useState<ProjectSummary[]>([])
  const [valor, setValor] = useState('')
  const [agente, setAgente] = useState('')
  const [fallo, setFallo] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const cargar = useCallback(() => {
    api?.aFondoLista?.().then(setGuias, (e) => setFallo(errorText(e)))
  }, [])
  useEffect(() => {
    cargar()
    api?.listProjects().then(setProyectos, () => undefined)
  }, [cargar])
  useAviso(cargar)

  async function crear(input: { projectId?: string; valor?: string; nombre?: string }): Promise<void> {
    if (ocupado) return
    setOcupado(true)
    setFallo('')
    try {
      const g = await api!.aFondoCrear!({ ...input, ...(agente ? { agenteId: agente } : {}) })
      abrir(g.id)
    } catch (e) {
      setFallo(errorText(e))
      setOcupado(false)
    }
  }
  async function elegirCarpeta(): Promise<void> {
    const dir = await requestServerFolder()
    if (dir) void crear({ valor: dir })
  }

  const elegir = useRef<HTMLInputElement>(null)
  const [encima, setEncima] = useState(false)
  async function documento(file: File | undefined): Promise<void> {
    if (!file || ocupado) return
    setOcupado(true)
    setFallo('')
    try {
      const { paths, error } = await droppedPaths(api!, [file])
      if (!paths[0]) throw new Error(error ?? t('No se pudo abrir ese archivo.'))
      const g = await api!.aFondoCrear!({ valor: paths[0], nombre: file.name, ...(agente ? { agenteId: agente } : {}) })
      abrir(g.id)
    } catch (e) {
      setFallo(errorText(e))
      setOcupado(false)
    }
  }

  const q = valor.trim().toLowerCase()
  const tema = esTema(valor) && !proyectos.some((x) => x.name.toLowerCase() === q)
  const cercanos = proyectos.filter((p) => !q || p.name.toLowerCase().includes(q)).slice(0, 6)
  return (
    <div className={s.portada}>
      <header className={r.calCabeza}>
        <BookOpenText size={40} strokeWidth={1.6} aria-hidden="true" className={r.calIcono} />
        <span>
          <h2 className={r.calTituloGrande}>{t('Investigación')}</h2>
          <p className={r.iniSub}>{t('Pregunta algo y varios agentes lo buscan en internet a la vez, o dale un documento, una web o un código y te lo explica. Siempre dice de dónde sale cada cosa.')}</p>
        </span>
      </header>
      <form
        className={s.pedir}
        data-soltar={encima || undefined}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('Files')) return
          e.preventDefault()
          setEncima(true)
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setEncima(false)}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return
          e.preventDefault()
          e.stopPropagation()
          setEncima(false)
          void documento(e.dataTransfer.files[0])
        }}
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          // Escribir el nombre exacto de un proyecto vale como elegirlo.
          const p = proyectos.find((x) => x.name.toLowerCase() === q)
          if (q) void crear(p ? { projectId: p.id } : { valor })
        }}
      >
        <div className={s.campo}>
          <Search size={16} aria-hidden="true" />
          <input value={valor} onChange={(e) => setValor(e.target.value)} placeholder={t('Una pregunta, una web, un repositorio, una carpeta o un proyecto')} aria-label={t('Qué quieres investigar')} spellCheck={false} autoCapitalize="off" />
          <input
            ref={elegir}
            type="file"
            hidden
            accept={DOCUMENTOS}
            onChange={(e) => {
              void documento(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} disabled={ocupado} title={t('PDF, escaneos, Word, Excel, PowerPoint y más. También puedes soltarlo aquí.')} onClick={() => elegir.current?.click()}>
            <FileText size={14} aria-hidden="true" />
            {t('Elegir documento')}
          </button>
          {isWeb && (
            <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} disabled={ocupado} onClick={() => void elegirCarpeta()}>
              <FolderOpen size={14} aria-hidden="true" />
              {t('Elegir carpeta')}
            </button>
          )}
          <button type="submit" className={cx(u.btn, u.btnPrimary, s.explicar)} disabled={!q || ocupado}>
            {ocupado && <LoaderCircle size={14} className={s.gira} aria-hidden="true" />}
            {tema ? t('Investigar') : t('Explicar')}
          </button>
        </div>
        {fallo && (
          <p className={s.aviso} role="alert">
            {fallo}
          </p>
        )}
        <div className={s.debajo}>
          {cercanos.length > 0 && (
            <div className={s.proyectos}>
              <span>{t('Tus proyectos')}</span>
              {cercanos.map((p) => (
                <button key={p.id} type="button" className={cx(u.btn, u.btnSm)} disabled={ocupado} onClick={() => void crear({ projectId: p.id })}>
                  <Folder size={13} aria-hidden="true" />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          )}
          <ElegirAgente valor={agente} cambiar={setAgente} />
        </div>
      </form>
      {guias && guias.length > 0 && (
        <section className={s.guias} aria-label={t('Ya explicados')}>
          <h3 className={u.sectionLabel}>{t('Ya explicados')}</h3>
          <ul>
            {guias.map((g) => (
              <li key={g.id}>
                <button type="button" className={s.tarjeta} onClick={() => abrir(g.id)}>
                  {g.origen.tipo === 'tema' ? <Telescope size={18} aria-hidden="true" /> : g.origen.tipo === 'web' ? <Globe size={18} aria-hidden="true" /> : g.origen.tipo === 'repo' ? <GitBranch size={18} aria-hidden="true" /> : g.origen.tipo === 'archivo' || g.origen.tipo === 'documento' ? <FileText size={18} aria-hidden="true" /> : <Folder size={18} aria-hidden="true" />}
                  <strong>{g.nombre}</strong>
                  <span data-mal={g.estado === 'error' || undefined}>
                    {trabajando(g) && <LoaderCircle size={12} className={s.gira} aria-hidden="true" />}
                    {estadoDe(g, g.paginas)}
                  </span>
                  <small>{[g.agente, cuando(g.actualizado), g.commit].filter(Boolean).join(' · ')}</small>
                </button>
                {g.listas > 0 && <Descargar id={g.id} nombre={g.nombre} className={s.bajar} fallo={setFallo} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

type Vista = { tipo: 'mapa' } | { tipo: 'preguntas' } | { tipo: 'pagina'; id: string }

function Guia({ id, volver }: { id: string; volver: () => void }) {
  const [g, setG] = useState<AFondoDetalle | null>(null)
  const [fallo, setFallo] = useState('')
  const [vista, setVista] = useState<Vista | null>(null)
  const [cita, setCita] = useState<AFondoCita | null>(null)
  const [borrando, setBorrando] = useState(false)
  const [preguntando, setPreguntando] = useState(false)
  const cuerpo = useRef<HTMLDivElement>(null)

  const cargar = useCallback(() => {
    api?.aFondoDetalle?.(id).then(setG, (e) => setFallo(errorText(e)))
  }, [id])
  useEffect(cargar, [cargar])
  // Con varias páginas a la vez llegan avisos muy seguidos: se pide una vez por tanda.
  const espera = useRef(0)
  useAviso((guia) => {
    if (guia !== id) return
    window.clearTimeout(espera.current)
    espera.current = window.setTimeout(cargar, 120)
  })
  useEffect(() => () => window.clearTimeout(espera.current), [])

  // Al rehacer la guía cambian las páginas: si la abierta ya no está, la primera.
  const pagina = vista?.tipo === 'pagina' ? (g?.paginas.find((p) => p.id === vista.id) ?? g?.paginas[0]) : !vista ? g?.paginas[0] : undefined
  const clave = vista?.tipo === 'mapa' || vista?.tipo === 'preguntas' ? vista.tipo : pagina?.id
  useEffect(() => {
    // Entre llaves: Chrome devuelve una promesa y React la tomaría por la limpieza del efecto.
    cuerpo.current?.scrollTo?.({ top: 0 })
  }, [clave])

  async function hacer(fn: () => Promise<unknown> | undefined): Promise<void> {
    setFallo('')
    try {
      await fn()
    } catch (e) {
      setFallo(errorText(e))
    }
    cargar()
  }

  const indice = useMemo(() => (pagina?.texto ? apartados(pagina.texto) : []), [pagina?.texto])
  if (!g)
    return (
      <div className={s.guia}>
        <Cabeza volver={volver} nombre="" />
        {fallo ? <p className={cx(s.aviso, s.solo)} role="alert">{fallo}</p> : <SeDibuja className={s.carga} forma="documento" label={t('Abriendo…')} />}
      </div>
    )
  const enMarcha = trabajando(g)
  const web = g.origen.tipo === 'web'
  const doc = g.origen.tipo === 'documento'
  const tema = g.origen.tipo === 'tema'
  const leidas = Object.keys(g.direcciones ?? {}).length
  const faltan = g.paginas.some((p) => p.estado !== 'lista') || !g.paginas.length

  return (
    <div className={s.guia} data-archivo={cita ? '' : undefined}>
      <Cabeza volver={volver} nombre={g.nombre}>
        <span className={s.estado} role="status">
          {enMarcha && <LoaderCircle size={13} className={s.gira} aria-hidden="true" />}
          {estadoDe(g, g.paginas.length)}
        </span>
        {enMarcha ? (
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void hacer(() => api!.aFondoParar!(id))}>
            <Square size={13} aria-hidden="true" />
            {t('Parar')}
          </button>
        ) : (
          <>
            {faltan && (
              <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary, s.explicar)} onClick={() => void hacer(() => api!.aFondoSeguir!(id))}>
                <Play size={13} aria-hidden="true" />
                {t('Seguir')}
              </button>
            )}
            {g.paginas.length > 0 && (
              <button type="button" className={cx(u.btn, u.btnSm)} title={tema ? t('Busca otra vez en internet y escribe todas las páginas de nuevo') : doc ? t('Lee el documento otra vez y escribe todas las páginas de nuevo') : web ? t('Lee la web otra vez y escribe todas las páginas de nuevo') : t('Lee el código otra vez y escribe todas las páginas de nuevo')} onClick={() => void hacer(() => api!.aFondoReescribir!(id))}>
                <RefreshCw size={13} aria-hidden="true" />
                {t('Escribir de nuevo')}
              </button>
            )}
          </>
        )}
        {g.listas > 0 && <Descargar id={id} nombre={g.nombre} fallo={setFallo} />}
        {borrando ? (
          <button type="button" autoFocus className={cx(u.btn, u.btnSm, u.btnDanger)} onBlur={() => setBorrando(false)} onClick={() => void api!.aFondoBorrar!(id).then(volver, (e) => setFallo(errorText(e)))}>
            {t('¿Borrar la guía?')}
          </button>
        ) : (
          <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Borrar la guía')} title={t('Borrar la guía')} onClick={() => setBorrando(true)}>
            <Trash2 size={15} aria-hidden="true" />
          </button>
        )}
      </Cabeza>

      <nav className={s.indice} aria-label={t('Páginas')}>
        {!web && !doc && !tema && (
          <button type="button" aria-current={clave === 'mapa' ? 'page' : undefined} disabled={!g.paginas.length} onClick={() => setVista({ tipo: 'mapa' })}>
            <Waypoints size={15} aria-hidden="true" />
            <span>{t('Mapa del código')}</span>
          </button>
        )}
        {web && leidas > 0 && <p className={s.leidas}>{g.webSigue ? t('Páginas de la web leídas: {n}. Tiene más; para otra parte, pon su dirección.', { n: leidas }) : t('Páginas de la web leídas: {n}', { n: leidas })}</p>}
        {tema && leidas > 0 && <p className={s.leidas}>{t('Fuentes leídas: {n}', { n: leidas })}</p>}
        {doc && g.documento && (
          <p className={s.leidas}>
            {g.documento.leidas < g.documento.total && <>{t('Páginas leídas: {n} de {total}.', { n: g.documento.leidas, total: g.documento.total })} </>}
            {g.documento.lector === 'mineru' ? (
              // Lo pide la licencia de MinerU cuando se usa en línea: no quitar.
              <a href="https://github.com/opendatalab/MinerU" target="_blank" rel="noreferrer noopener">
                {t('Leído con {name}', { name: 'MinerU' })}
              </a>
            ) : (
              t('Leído con el lector sencillo: sin tablas ni páginas escaneadas.')
            )}
          </p>
        )}
        {g.preguntas.length > 0 && (
          <button type="button" aria-current={clave === 'preguntas' ? 'page' : undefined} onClick={() => setVista({ tipo: 'preguntas' })}>
            <MessageCircleQuestion size={15} aria-hidden="true" />
            <span>{t('Preguntas ({n})', { n: g.preguntas.length })}</span>
          </button>
        )}
        {g.paginas.length > 0 && <h3 className={u.sectionLabel}>{t('Páginas')}</h3>}
        {g.paginas.map((p, i) => (
          <button key={p.id} type="button" aria-current={clave === p.id ? 'page' : undefined} data-estado={p.estado} onClick={() => setVista({ tipo: 'pagina', id: p.id })}>
            <i>{p.estado === 'escribiendo' ? <LoaderCircle size={12} className={s.gira} aria-label={t('Escribiendo')} /> : p.estado === 'error' ? <CircleAlert size={13} aria-label={t('No se pudo escribir')} /> : i + 1}</i>
            <span>{p.titulo}</span>
            {p.vieja && <em title={t('Sus archivos han cambiado desde que se escribió')} aria-label={t('Sus archivos han cambiado desde que se escribió')} />}
          </button>
        ))}
        {g.sinCubrir.length > 0 && !enMarcha && (
          <details className={s.sinCubrir}>
            <summary>{g.sinCubrir.length === 1 ? t('1 carpeta sin explicar') : t('{n} carpetas sin explicar', { n: g.sinCubrir.length })}</summary>
            {g.sinCubrir.map((c) => (
              <button key={c} type="button" title={t('Escribir una página sobre esta carpeta')} onClick={() => void hacer(() => api!.aFondoCubrir!(id, c))}>
                <Folder size={13} aria-hidden="true" />
                <span>{c}</span>
              </button>
            ))}
          </details>
        )}
      </nav>

      <div className={s.cuerpo} ref={cuerpo}>
        <main className={s.hojaTexto} data-ancha={clave === 'mapa' || undefined}>
          {(fallo || g.error) && (
            <p className={s.aviso} role="alert">
              {fallo || g.error}
            </p>
          )}
          {clave === 'mapa' ? (
            <Mapa id={id} version={`${g.commit}/${g.paginas.map((p) => p.id).join()}`} onPagina={(x) => setVista({ tipo: 'pagina', id: x })} onCita={setCita} />
          ) : clave === 'preguntas' ? (
            <Preguntas g={g} onCita={setCita} borrar={(x) => void hacer(() => api!.aFondoOlvidarPregunta!(id, x))} />
          ) : pagina ? (
            <>
              <Pagina p={pagina} tema={tema} enMarcha={enMarcha} onCita={setCita} reescribir={() => void hacer(() => api!.aFondoReescribir!(id, pagina.id))} />
              <Vecinas paginas={g.paginas} actual={pagina.id} abrir={(x) => setVista({ tipo: 'pagina', id: x })} />
            </>
          ) : (
            enMarcha && <p className={s.pista}>{tema ? t('Primero decide qué buscar. Después, cada parte busca sus fuentes, se escribe y otro agente la comprueba; puedes salir y volver.') : doc ? t('Primero lee el documento y prepara el índice. Las páginas irán saliendo aquí según se escriben; puedes salir y volver.') : web ? t('Primero lee la web y prepara el índice. Las páginas irán saliendo aquí según se escriben; puedes salir y volver.') : t('Primero lee el código y prepara el índice. Las páginas irán saliendo aquí según se escriben; puedes salir y volver.')}</p>
          )}
        </main>
        {g.paginas.length > 0 && (
          <Preguntar
            nombre={g.nombre}
            ocupado={preguntando}
            enviar={async (pregunta) => {
              setPreguntando(true)
              setVista({ tipo: 'preguntas' })
              await hacer(() => api!.aFondoPreguntar!(id, { pregunta, ...(pagina ? { paginaId: pagina.id } : {}) }))
              setPreguntando(false)
            }}
          />
        )}
      </div>

      {cita ? (
        <Archivo id={id} cita={cita} direccion={g.direcciones?.[cita.ruta]} cerrar={() => setCita(null)} />
      ) : (
        <aside className={s.enPagina}>
          {pagina && indice.length > 1 && (
            <nav aria-label={t('En esta página')}>
              <h3>{t('En esta página')}</h3>
              {indice.map((a) => (
                <button key={a.id} type="button" onClick={() => document.getElementById(`${pagina.id}-${a.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                  {a.titulo}
                </button>
              ))}
            </nav>
          )}
        </aside>
      )}
    </div>
  )
}

function Cabeza({ volver, nombre, children }: { volver: () => void; nombre: string; children?: React.ReactNode }) {
  return (
    <header className={s.cabeza}>
      <button type="button" className={u.iconBtn} aria-label={t('Volver a la lista')} title={t('Volver a la lista')} onClick={volver}>
        <ArrowLeft size={18} aria-hidden="true" />
      </button>
      <h1 title={nombre}>{nombre}</h1>
      {children}
    </header>
  )
}

function Pagina({ p, tema, enMarcha, onCita, reescribir }: { p: AFondoPagina; tema: boolean; enMarcha: boolean; onCita: (c: AFondoCita) => void; reescribir: () => void }) {
  const archivos = p.archivos.filter((a) => /\.[^/]+$/.test(a))
  return (
    <article className={s.pagina}>
      <h1>{p.titulo}</h1>
      <p className={s.descripcion}>{p.descripcion}</p>
      {archivos.length > 0 && (
        <details className={s.fuentes}>
          <summary>
            <ChevronRight size={14} aria-hidden="true" />
            {t('De dónde sale')}
            <span>{archivos.length}</span>
          </summary>
          <div className={s.hallados}>
            <Citas rutas={archivos} onCita={onCita} />
          </div>
        </details>
      )}
      {p.vieja && (
        <p className={s.aviso} data-leve="">
          {t('Sus archivos han cambiado desde que se escribió. Escríbela otra vez para ponerla al día.')}
        </p>
      )}
      {p.estado === 'error' && (
        <p className={s.aviso} role="alert">
          {t('Esta página no se pudo escribir.')} {p.error}
        </p>
      )}
      {p.texto ? <Texto texto={p.texto} prefijo={p.id} onCita={onCita} /> : p.estado === 'escribiendo' ? <Hueco /> : p.estado === 'pendiente' && <p className={s.pista}>{enMarcha ? (p.resumen ? t('La respuesta corta se escribe al final, con lo que encuentren las demás páginas.') : t('En la cola: se escribe en cuanto acabe alguna de las de antes.')) : t('Esta página aún no está escrita. Pulsa «Seguir».')}</p>}
      {p.dudas && p.dudas.length > 0 && p.estado === 'lista' && (
        <section className={s.dudas} aria-label={t('Dudas de quien la comprobó')}>
          <h2>{t('Dudas de quien la comprobó')}</h2>
          <ul>
            {p.dudas.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </section>
      )}
      {tema && p.estado === 'lista' && (
        <p className={s.revisada} data-falta={!p.revisada || undefined}>
          {p.revisada ? <ShieldCheck size={14} aria-hidden="true" /> : <CircleAlert size={14} aria-hidden="true" />}
          {!p.revisada ? t('Ningún otro agente pudo comprobarla: mira sus fuentes antes de fiarte.') : p.corregidas ? t('Comprobada con sus fuentes por {name}. Correcciones: {n}.', { name: p.revisada, n: p.corregidas }) : t('Comprobada con sus fuentes por {name}.', { name: p.revisada })}
        </p>
      )}
      {!enMarcha && p.estado !== 'pendiente' && (
        <footer>
          {p.agente && <span>{t('Escrita por {name}', { name: p.agente })}</span>}
          <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={reescribir}>
            <RefreshCw size={13} aria-hidden="true" />
            {p.estado === 'error' ? t('Reintentar') : t('Escribir otra vez esta página')}
          </button>
        </footer>
      )}
    </article>
  )
}

/** La página de antes y la de después, para leerlas seguidas. */
function Vecinas({ paginas, actual, abrir }: { paginas: AFondoPagina[]; actual: string; abrir: (id: string) => void }) {
  const i = paginas.findIndex((p) => p.id === actual)
  const [antes, despues] = [paginas[i - 1], paginas[i + 1]]
  return (
    <nav className={s.vecinas} aria-label={t('Página anterior y siguiente')}>
      {antes && (
        <button type="button" onClick={() => abrir(antes.id)}>
          <small>{t('Anterior')}</small>
          {antes.titulo}
        </button>
      )}
      {despues && (
        <button type="button" data-siguiente="" onClick={() => abrir(despues.id)}>
          <small>{t('Siguiente')}</small>
          {despues.titulo}
        </button>
      )}
    </nav>
  )
}

const Hueco = () => (
  <div className={s.hueco} role="status" aria-label={t('Escribiendo')}>
    {[96, 88, 92, 60].map((w) => (
      <span key={w} className={u.shimmer} style={{ width: `${w}%` }} />
    ))}
  </div>
)

function Preguntas({ g, onCita, borrar }: { g: AFondoDetalle; onCita: (c: AFondoCita) => void; borrar: (id: string) => void }) {
  const fin = useRef<HTMLElement>(null)
  const ultima = g.preguntas[g.preguntas.length - 1]
  useEffect(() => {
    fin.current?.scrollIntoView?.({ block: 'start' })
  }, [ultima?.id, ultima?.respuesta])
  return (
    <div className={s.preguntas}>
      <h1>{t('Preguntas')}</h1>
      {g.preguntas.map((p) => (
        <section key={p.id} ref={p === ultima ? fin : undefined}>
          <header>
            <h2>{p.pregunta}</h2>
            {(p.respuesta || p.error) && (
              <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Borrar esta pregunta')} title={t('Borrar esta pregunta')} onClick={() => borrar(p.id)}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            )}
          </header>
          {p.respuesta ? <Texto texto={p.respuesta} prefijo={p.id} onCita={onCita} /> : p.error ? <p className={s.aviso} role="alert">{t('No se pudo contestar.')} {p.error}</p> : <Hueco />}
          {p.agente && <small>{p.agente}</small>}
        </section>
      ))}
    </div>
  )
}

function Preguntar({ nombre, ocupado, enviar }: { nombre: string; ocupado: boolean; enviar: (pregunta: string) => Promise<void> }) {
  const [texto, setTexto] = useState('')
  const mandar = (): void => {
    const x = texto.trim()
    if (!x || ocupado) return
    setTexto('')
    void enviar(x)
  }
  const pista = t('Pregunta lo que quieras sobre {nombre}', { nombre })
  return (
    <form
      className={s.preguntar}
      onSubmit={(e) => {
        e.preventDefault()
        mandar()
      }}
    >
      <textarea
        rows={1}
        value={texto}
        placeholder={pista}
        aria-label={pista}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            mandar()
          }
        }}
      />
      <button type="submit" aria-label={t('Preguntar')} title={t('Preguntar')} disabled={!texto.trim() || ocupado}>
        {ocupado ? <LoaderCircle size={16} className={s.gira} aria-hidden="true" /> : <ArrowUp size={16} aria-hidden="true" />}
      </button>
    </form>
  )
}
