import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Bot, Check, ChevronRight, CircleCheck, CircleDashed, CircleMinus, CircleX, ExternalLink, Eye, GitCommitHorizontal, GitMerge, LoaderCircle, RefreshCw, RotateCcw, Search, Send, TriangleAlert, Wrench } from 'lucide-react'
import {
  pasosParaFusionar,
  prId,
  sePuedeFusionar,
  type PrArchivo,
  type PrCi,
  type PrDetalle,
  type PrFalta,
  type PrFila,
  type PrGrupo,
  type PrHallazgo,
  type PrLista,
  type PrPiloto,
  type PrPilotoEstado,
  type PrRef,
  type PrRevision
} from '@shared/revisarPr'
import { api } from '@/lib/api'
import { commentsMessage, type LineComment } from '@/lib/diffLines'
import { locale, t } from '@/lib/i18n'
import { useCowork, useData } from '@/store/cowork'
import { MarkdownView } from '../common/MarkdownView'
import { ConectarGitHub } from '../common/ConectarGitHub'
import u from '../common/ui.module.css'
import { cx, errorText } from '../common/util'
import { useComposer } from '../left/composerStore'
import { DiffReview } from '../left/Messages'
import { setRemolinoVista } from './RemolinoPortada'
import r from './RemolinoPortada.module.css'
import s from './RevisarCodigo.module.css'
import { SeDibuja } from '../common/SeDibuja'

type Filtro = 'todos' | PrGrupo
/** Cada cuánto se vuelve a mirar GitHub con la sección abierta y a la vista. */
const CADA_MS = 60_000
const CLAVE_AGENTE = 'kywai.revisarCodigo.agente'

const FILTROS: Array<[Filtro, string]> = [
  ['todos', t('Todos')],
  ['tuyos', t('Tuyos')],
  ['aprobar', t('Para aprobar')],
  ['fusionados', t('Fusionados')]
]

function hace(ts: number): string {
  const min = Math.max(1, Math.round((Date.now() - ts) / 60_000))
  if (min < 60) return t('hace {n} min', { n: min })
  const h = Math.round(min / 60)
  if (h < 24) return t('hace {n} h', { n: h })
  return new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
}

function Lineas({ add, del }: { add: number; del: number }) {
  return (
    <span className={s.lineas}>
      <span className={s.mas}>+{add}</span> <span className={s.menos}>−{del}</span>
    </span>
  )
}

/** Vuelve a pedir algo cada `CADA_MS`, solo con la ventana a la vista. */
function useCadaRato(fn: () => void): void {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    const id = setInterval(() => document.visibilityState === 'visible' && ref.current(), CADA_MS)
    return () => clearInterval(id)
  }, [])
}

/** Manda un encargo al chat: en una conversación nueva del proyecto de ese repositorio (o del abierto, si no hay). */
async function mandarAlEquipo(text: string, projectId?: string): Promise<void> {
  const st = useCowork.getState()
  const pid = projectId ?? st[st.mode].project?.id
  if (api && pid) st.loadProjectState(await api.newConversation(pid))
  st.setLeftTab('chat')
  setRemolinoVista('chats')
  useComposer.getState().requestSend(text)
}

/** «Revisar código» (24 dic 2026): los pull requests de tu cuenta de GitHub, qué les falta y qué cambian. */
export function RevisarCodigo() {
  const [lista, setLista] = useState<PrLista | null>(null)
  const [fallo, setFallo] = useState('')
  const [cargando, setCargando] = useState(false)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [repo, setRepo] = useState('')
  const [busca, setBusca] = useState('')
  const [elegido, setElegido] = useState('')
  const [piloto, setPiloto] = useState<PrPiloto | null>(null)
  const detalle = useRef<HTMLElement>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      setLista((await api?.prLista?.()) ?? null)
      setFallo('')
    } catch (e) {
      setFallo(errorText(e))
    } finally {
      setCargando(false)
    }
  }, [])
  useEffect(() => void cargar(), [cargar])
  useEffect(() => {
    const mirar = (): void => void api?.prPiloto?.().then(setPiloto, () => undefined)
    mirar()
    return api?.onEvent((e) => e.kind === 'prs.updated' && mirar())
  }, [])
  useCadaRato(() => !lista?.problema && void cargar())

  const prs = useMemo(() => lista?.prs ?? [], [lista])
  const repos = useMemo(() => [...new Set(prs.map((p) => p.repo))].sort(), [prs])
  const delRepo = useMemo(() => prs.filter((p) => !repo || p.repo === repo), [prs, repo])
  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return delRepo.filter((p) => (filtro === 'todos' || p.grupos.includes(filtro)) && (!q || `${p.title} ${p.repo} #${p.number} ${p.author} ${p.branch}`.toLowerCase().includes(q)))
  }, [delRepo, filtro, busca])
  const actual = visibles.find((p) => prId(p) === elegido) ?? visibles[0]
  const elegir = (p: PrFila): void => {
    setElegido(prId(p))
    // En una pantalla estrecha el detalle queda debajo de la lista.
    if (window.matchMedia?.('(max-width: 1000px)').matches) requestAnimationFrame(() => detalle.current?.scrollIntoView({ block: 'start' }))
  }

  return (
    <div className={cx(r.hoja, s.raiz)}>
      <div className={cx(r.calendario, s.hoja)}>
        {/* El nombre ya está en la barra lateral (Noa): aquí, solo para lectores de pantalla. */}
        <h2 className="sr-only">{t('Revisar código')}</h2>
        {fallo && (
          <p className={s.aviso} role="alert">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>{fallo}</span>
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void cargar()}>
              {t('Reintentar')}
            </button>
          </p>
        )}
        {!lista && !fallo && <p className={s.nota}>{t('Mirando tu cuenta de GitHub…')}</p>}
        {lista?.problema && (
          <ConectarGitHub className={cx(r.calTarjeta, s.conectar)} alEntrar={() => void cargar()}>
            {t('Verás aquí los pull requests de todos tus repositorios, qué le falta a cada uno y qué cambia. kywai instala lo que haga falta en este equipo.')}
          </ConectarGitHub>
        )}
        {lista && !lista.problema && (
          <>
            <nav className={cx(r.calTarjeta, s.lista)} aria-label={t('Pull requests')}>
              <div className={s.buscador}>
                <label className={s.campo}>
                  <Search size={14} aria-hidden="true" />
                  <input type="search" value={busca} placeholder={t('Buscar')} aria-label={t('Buscar un pull request')} onChange={(e) => setBusca(e.target.value)} />
                </label>
                {repos.length > 1 && (
                  <select className={s.select} value={repo} aria-label={t('Repositorio')} onChange={(e) => setRepo(e.target.value)}>
                    <option value="">{t('Todos los repositorios')}</option>
                    {repos.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                )}
                <button type="button" className={u.iconBtn} onClick={() => void cargar()} disabled={cargando} aria-label={t('Actualizar')} title={t('Actualizar')}>
                  <RefreshCw size={16} className={cx(cargando && u.spin)} aria-hidden="true" />
                </button>
              </div>
              {piloto && <Piloto p={piloto} alCambiar={setPiloto} />}
              <div className={s.filtros} role="group" aria-label={t('Qué pull requests ver')}>
                {FILTROS.map(([id, nombre]) => {
                  const n = id === 'todos' ? delRepo.length : delRepo.filter((p) => p.grupos.includes(id)).length
                  return (
                    <button key={id} type="button" className={s.filtro} aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
                      {nombre} <span className={s.cuenta}>{n}</span>
                    </button>
                  )
                })}
              </div>
              <div className={s.filas}>
                {visibles.map((p) => (
                  <Fila key={prId(p)} p={p} ajeno={p.author !== lista.login} elegida={p === actual} onClick={() => elegir(p)} />
                ))}
                {!visibles.length && <p className={s.nota}>{filtro === 'aprobar' && !busca ? t('Nadie más tiene pull requests abiertos ahora. Los que suban otras personas a tus repositorios saldrán aquí.') : prs.length ? t('Ninguno con ese filtro.') : t('Tu cuenta no tiene pull requests todavía.')}</p>}
              </div>
            </nav>
            <section ref={detalle} className={cx(r.calTarjeta, s.detalle)} aria-label={actual ? actual.title : t('Pull request')}>
              {actual && <Detalle key={prId(actual)} p={actual} login={lista.login} piloto={piloto} alPiloto={setPiloto} alCambiar={() => void cargar()} />}
            </section>
          </>
        )}
      </div>
    </div>
  )
}

const CI_ICONO: Record<PrCi, ReactNode> = {
  verde: <CircleCheck size={14} className={s.bien} aria-hidden="true" />,
  rojo: <CircleX size={14} className={s.mal} aria-hidden="true" />,
  marcha: <CircleDashed size={14} className={s.marcha} aria-hidden="true" />,
  ninguna: <CircleMinus size={14} className={s.neutro} aria-hidden="true" />
}
const CI_TEXTO: Record<PrCi, string> = { verde: t('En verde'), rojo: t('Falla'), marcha: t('En marcha'), ninguna: t('Sin comprobaciones') }

function Fila({ p, ajeno, elegida, onClick }: { p: PrFila; ajeno: boolean; elegida: boolean; onClick: () => void }) {
  return (
    <button type="button" className={cx(r.calProx, s.fila)} aria-current={elegida ? 'true' : undefined} onClick={onClick}>
      <span className={s.filaArriba}>
        <span className={s.filaTitulo}>{p.title}</span>
        <span className={s.filaHora}>{hace(p.updatedAt)}</span>
      </span>
      <span className={s.filaAbajo}>
        <span className={s.filaRepo}>
          {p.repo.split('/')[1]} #{p.number}
          {ajeno && ` · ${p.author}`}
        </span>
        <Lineas add={p.add} del={p.del} />
        <span className={s.filaEstado}>
          {p.state === 'fusionado' ? (
            <>
              <GitMerge size={14} className={s.fusionado} aria-hidden="true" /> {t('Fusionado')}
            </>
          ) : (
            <>
              {CI_ICONO[p.ci]} {p.draft ? t('Borrador') : CI_TEXTO[p.ci]}
            </>
          )}
        </span>
      </span>
    </button>
  )
}

/** El interruptor del piloto automático (main/pilotoPr.ts). */
function Piloto({ p, alCambiar }: { p: PrPiloto; alCambiar: (p: PrPiloto) => void }) {
  const [fallo, setFallo] = useState('')
  return (
    <div className={s.piloto} data-on={p.on}>
      <Send size={16} aria-hidden="true" />
      <span>
        <b>{t('Piloto automático')}</b>
        <small>{fallo || (p.on ? t('Revisa tus pull requests y manda al equipo a arreglarlos. Nunca los fusiona.') : t('Que kywai los revise y los arregle solo. Gasta cuota de tus agentes; nunca los fusiona.'))}</small>
      </span>
      <button type="button" role="switch" aria-checked={p.on} aria-label={t('Piloto automático')} className={s.interruptor} onClick={() => void api?.setPrPiloto?.(!p.on).then((x) => (setFallo(''), alCambiar(x)), (e) => setFallo(errorText(e)))}>
        <span className={cx(u.switch, p.on && u.switchOn)} aria-hidden="true" />
      </button>
    </div>
  )
}

const PILOTO_TEXTO: Record<PrPilotoEstado, string> = {
  borrador: t('No lo toca: sigue en borrador.'),
  'sin-proyecto': t('No puede: su repositorio no es ningún proyecto de kywai.'),
  esperando: t('Esperando a que acaben las comprobaciones.'),
  arreglando: t('El equipo lo está arreglando.'),
  revisando: t('Un agente lo está revisando.'),
  rendido: t('Lo intentó tres veces y no queda listo: necesita que lo mires.'),
  listo: t('Revisado y sin nada que arreglar.')
}

/** Qué hace el piloto automático con este pull request, y cómo decirle que lo lleve o que lo deje. */
function PilotoDe({ d, p, alCambiar }: { d: PrDetalle; p: PrPiloto; alCambiar: (p: PrPiloto) => void }) {
  const f = p.prs[prId(d)]
  const fuera = f?.modo === 'no'
  const llevar = fuera || f?.estado === 'rendido' || (f?.estado === 'borrador' && f.modo !== 'si')
  return (
    <p className={s.pilotoDe}>
      <Send size={15} aria-hidden="true" />
      <span>
        <b>{t('Piloto automático')}</b> · {fuera ? t('Le dijiste que no lo toque.') : f?.estado ? PILOTO_TEXTO[f.estado] : t('Lo mirará en unos minutos.')}
      </span>
      <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={() => void api?.setPrPilotoEn?.(d, llevar ? 'si' : 'no').then(alCambiar, () => undefined)}>
        {f?.estado === 'rendido' && !fuera ? t('Que lo intente otra vez') : llevar ? t('Que lo lleve') : t('No tocar este')}
      </button>
    </p>
  )
}

type Pestana = 'cambios' | 'revision' | 'resumen' | 'commits'

function Detalle({ p, login, piloto, alPiloto, alCambiar }: { p: PrFila; login: string; piloto: PrPiloto | null; alPiloto: (p: PrPiloto) => void; alCambiar: () => void }) {
  const [d, setD] = useState<PrDetalle | null>(null)
  const [fallo, setFallo] = useState('')
  const [pestana, setPestana] = useState<Pestana>('cambios')
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  const vivo = useRef(true)
  const ref = useMemo<PrRef>(() => ({ repo: p.repo, number: p.number }), [p.repo, p.number])

  const cargar = useCallback(async () => {
    try {
      const x = await api?.prDetalle?.(ref)
      if (vivo.current && x) (setD(x), setFallo(''))
    } catch (e) {
      if (vivo.current) setFallo(errorText(e))
    }
  }, [ref])
  useEffect(() => {
    vivo.current = true
    void cargar()
    const off = api?.onEvent((e) => e.kind === 'prs.updated' && void cargar())
    return () => {
      vivo.current = false
      off?.()
    }
  }, [cargar])
  useCadaRato(() => void cargar())
  // GitHub calcula si choca la primera vez que se le pregunta: se vuelve a mirar en unos segundos.
  useEffect(() => {
    if (d?.state !== 'abierto' || d.conflictos !== 'mirando') return
    const id = setTimeout(() => void cargar(), 4000)
    return () => clearTimeout(id)
  }, [d, cargar])

  const verArchivo = (path: string): void => {
    setPestana('cambios')
    setAbiertos((a) => new Set(a).add(path))
    requestAnimationFrame(() => document.getElementById(`pr-${path}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }
  const comentar = (c: LineComment[]): void => {
    const texto = commentsMessage(t('Sobre el pull request #{n} «{title}» ({url}), rama `{branch}`, cambia esto y súbelo a la misma rama:', { n: p.number, title: p.title, url: p.url, branch: p.branch }), c)
    void mandarAlEquipo(texto, d?.projectId).catch((e) => setFallo(errorText(e)))
  }

  const rev = d?.revisionAgente
  return (
    <>
      <header className={s.cabeza}>
        <div>
          <h3 className={s.titulo}>{p.title}</h3>
          <p className={s.datos}>
            <span>
              {p.repo} #{p.number}
            </span>
            <span>{p.author}</span>
            <code>
              {p.branch} → {p.base}
            </code>
            <Lineas add={p.add} del={p.del} />
            <span>{hace(p.updatedAt)}</span>
          </p>
        </div>
        <a className={cx(u.btn, u.btnSm)} href={p.url} target="_blank" rel="noreferrer">
          {t('Ver en GitHub')}
          <ExternalLink size={13} aria-hidden="true" />
        </a>
      </header>
      {fallo && (
        <p className={s.aviso} role="alert">
          <TriangleAlert size={16} aria-hidden="true" />
          <span>{fallo}</span>
        </p>
      )}
      {!d && !fallo && <SeDibuja forma="documento" label={t('Cargando…')} />}
      {d && (
        <>
          <Estado d={d} login={login} alCambiar={() => (void cargar(), alCambiar())} enManos={!!piloto?.on && piloto.prs[prId(d)]?.estado === 'arreglando'} />
          {piloto?.on && d.state === 'abierto' && d.author === login && <PilotoDe d={d} p={piloto} alCambiar={alPiloto} />}
          <div className={s.barra}>
            <div className={s.pestanas} role="tablist" aria-label={t('Partes del pull request')}>
              {(
                [
                  ['cambios', t('Cambios'), d.totalArchivos],
                  ['revision', t('Revisión'), rev?.estado === 'lista' ? rev.hallazgos.length : undefined],
                  ['resumen', t('Descripción'), undefined],
                  ['commits', t('Commits'), d.totalCommits]
                ] as Array<[Pestana, string, number | undefined]>
              ).map(([id, nombre, n]) => (
                <button key={id} type="button" role="tab" aria-selected={pestana === id} className={s.pestana} onClick={() => setPestana(id)}>
                  {nombre}
                  {n !== undefined && <span className={s.cuenta}>{n}</span>}
                </button>
              ))}
            </div>
            <PedirRevision d={d} alPedir={() => (setPestana('revision'), void cargar())} alFallar={setFallo} />
          </div>
          <div role="tabpanel" className={s.panel}>
            {pestana === 'cambios' && <Cambios d={d} abiertos={abiertos} setAbiertos={setAbiertos} alComentar={comentar} />}
            {pestana === 'revision' && <Revision rev={rev} headSha={d.headSha} verArchivo={verArchivo} />}
            {pestana === 'resumen' && (d.body.replace(/<!--[\s\S]*?-->/g, '').trim() ? <MarkdownView text={d.body.replace(/<!--[\s\S]*?-->/g, '')} /> : <p className={s.nota}>{t('No tiene descripción.')}</p>)}
            {pestana === 'commits' && (
              <ul className={s.commits}>
                {d.commits.map((c) => (
                  <li key={c.sha}>
                    <GitCommitHorizontal size={15} aria-hidden="true" />
                    <span className={s.commitTitulo}>{c.title}</span>
                    <code>{c.sha.slice(0, 7)}</code>
                    <span>{c.author}</span>
                    <span>{hace(c.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </>
  )
}

const PASO_ICONO: Record<PrFalta['estado'], ReactNode> = {
  bien: <CircleCheck size={16} className={s.bien} aria-hidden="true" />,
  mal: <CircleX size={16} className={s.mal} aria-hidden="true" />,
  marcha: <CircleDashed size={16} className={s.marcha} aria-hidden="true" />,
  neutro: <CircleMinus size={16} className={s.neutro} aria-hidden="true" />
}
const PASO_NOMBRE: Record<PrFalta['id'], string> = { borrador: t('Borrador'), checks: t('Comprobaciones'), revision: t('Aprobación'), conflictos: t('Fusión') }

/** Qué le falta para fusionarse, y los botones que lo resuelven. */
/** `enManos`: el piloto ya se lo encargó al equipo; no se ofrece encargarlo otra vez. */
function Estado({ d, login, enManos, alCambiar }: { d: PrDetalle; login: string; enManos: boolean; alCambiar: () => void }) {
  const [ocupado, setOcupado] = useState('')
  const [fallo, setFallo] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  if (d.state !== 'abierto') {
    return (
      <section className={s.estado} data-estado={d.state === 'fusionado' ? 'fusionado' : 'neutro'}>
        <p className={s.estadoTitulo}>
          {d.state === 'fusionado' ? <GitMerge size={17} className={s.fusionado} aria-hidden="true" /> : <CircleMinus size={17} className={s.neutro} aria-hidden="true" />}
          {d.state === 'fusionado' ? t('Fusionado en {base}', { base: d.base }) : t('Cerrado sin fusionar')}
          {d.mergedAt && <span className={s.estadoHora}>{hace(d.mergedAt)}</span>}
        </p>
      </section>
    )
  }
  const pasos = pasosParaFusionar(d)
  const faltan = pasos.filter((x) => x.estado === 'mal').length
  const esperando = pasos.some((x) => x.estado === 'marcha')
  const puede = sePuedeFusionar(d)
  const hacer = async (id: string, fn: () => Promise<unknown>): Promise<void> => {
    setOcupado(id)
    setFallo('')
    try {
      await fn()
      alCambiar()
    } catch (e) {
      setFallo(errorText(e))
    } finally {
      setOcupado('')
      setConfirmar(false)
    }
  }
  const accion = (a: 'listo' | 'aprobar' | 'repetir' | 'actualizar' | 'fusionar'): void => void hacer(a, async () => api?.prAccion?.(d, a, d.headSha))
  const arreglar = (): void =>
    void hacer('arreglar', async () => {
      const e = await api?.prEncargo?.(d)
      if (e) await mandarAlEquipo(e.text, e.projectId)
    })
  const hayQueArreglar = d.checks.some((c) => c.estado === 'mal') || d.conflictos === 'si' || d.comentarios.length > 0 || !!d.revisionAgente?.hallazgos.length
  const boton = (id: string, nombre: string, icono: ReactNode, fn: () => void, clase?: string): ReactNode => (
    <button type="button" className={cx(u.btn, u.btnSm, clase)} disabled={!!ocupado} onClick={fn}>
      {ocupado === id ? <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> : icono}
      {nombre}
    </button>
  )
  return (
    <section className={s.estado} data-estado={faltan ? 'mal' : esperando ? 'marcha' : 'bien'}>
      <div className={s.estadoCabeza}>
        <p className={s.estadoTitulo}>
          {PASO_ICONO[faltan ? 'mal' : esperando ? 'marcha' : 'bien']}
          {faltan === 1 ? t('Falta una cosa para poder fusionarlo') : faltan ? t('Faltan {n} cosas para poder fusionarlo', { n: faltan }) : esperando ? t('Esperando a GitHub') : t('Listo para fusionar')}
        </p>
        <span className={s.botones}>
          {hayQueArreglar && !enManos && boton('arreglar', t('Que lo arregle el equipo'), <Wrench size={13} aria-hidden="true" />, arreglar, faltan ? u.btnPrimary : undefined)}
          {puede !== 'no' &&
            (confirmar ? (
              <>
                {boton('fusionar', puede === 'avisando' ? t('Sí, fusionar aunque no esté en verde') : t('Sí, fusionar en {base}', { base: d.base }), <GitMerge size={13} aria-hidden="true" />, () => accion('fusionar'), u.btnPrimary)}
                {boton('no', t('Cancelar'), null, () => setConfirmar(false))}
              </>
            ) : (
              boton('fusionar', t('Fusionar'), <GitMerge size={13} aria-hidden="true" />, () => setConfirmar(true), faltan ? undefined : u.btnPrimary)
            ))}
        </span>
      </div>
      {fallo && (
        <p className={s.aviso} role="alert">
          <TriangleAlert size={16} aria-hidden="true" />
          <span>{fallo}</span>
        </p>
      )}
      <ul className={s.pasos}>
        {pasos.map((x) => (
          <li key={x.id}>
            {PASO_ICONO[x.estado]}
            <span>
              <b>{PASO_NOMBRE[x.id]}</b> · {x.texto}
            </span>
            {x.id === 'borrador' && boton('listo', t('Quitar el borrador'), <Check size={13} aria-hidden="true" />, () => accion('listo'), u.btnGhost)}
            {x.id === 'checks' && x.estado === 'mal' && d.checks.some((c) => c.estado === 'mal' && c.runId) && boton('repetir', t('Repetir'), <RotateCcw size={13} aria-hidden="true" />, () => accion('repetir'), u.btnGhost)}
            {x.id === 'conflictos' && d.atrasado && d.conflictos === 'no' && boton('actualizar', t('Poner la rama al día'), <RotateCcw size={13} aria-hidden="true" />, () => accion('actualizar'), u.btnGhost)}
            {/* GitHub no deja aprobar lo tuyo. */}
            {x.id === 'revision' && d.revision !== 'aprobada' && d.author !== login && boton('aprobar', t('Aprobar'), <Check size={13} aria-hidden="true" />, () => accion('aprobar'), u.btnGhost)}
          </li>
        ))}
      </ul>
      {d.checks.some((c) => c.estado === 'mal') && (
        <ul className={s.rojos}>
          {d.checks
            .filter((c) => c.estado === 'mal' && c.url)
            .map((c) => (
              <li key={c.name}>
                <a href={c.url} target="_blank" rel="noreferrer">
                  {t('Ver por qué falla «{name}»', { name: c.name })} <ExternalLink size={11} aria-hidden="true" />
                </a>
              </li>
            ))}
        </ul>
      )}
      {d.comentarios.length > 0 && (
        <details className={s.comentarios}>
          <summary>{d.comentarios.length === 1 ? t('1 comentario sin resolver') : t('{n} comentarios sin resolver', { n: d.comentarios.length })}</summary>
          <ul>
            {d.comentarios.map((c, i) => (
              <li key={i}>
                <b>{c.author}</b>
                {c.path && (
                  <code>
                    {c.path}
                    {c.line ? `:${c.line}` : ''}
                  </code>
                )}
                <p>{c.body}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

/** Elegir quién revisa y pedírselo. */
function PedirRevision({ d, alPedir, alFallar }: { d: PrDetalle; alPedir: () => void; alFallar: (e: string) => void }) {
  const agentes = useData((x) => x.agents)
  const opciones = Object.values(agentes).filter((a) => a.enabled && !a.isSubagent && !a.plannerOnly)
  const [agente, setAgente] = useState(() => localStorage.getItem(CLAVE_AGENTE) ?? '')
  const elegido = opciones.some((a) => a.id === agente) ? agente : ''
  const enMarcha = d.revisionAgente?.estado === 'en-marcha'
  return (
    <span className={s.pedir}>
      <select
        className={s.select}
        value={elegido}
        disabled={enMarcha}
        aria-label={t('Quién lo revisa')}
        onChange={(e) => {
          setAgente(e.target.value)
          localStorage.setItem(CLAVE_AGENTE, e.target.value)
        }}
      >
        <option value="">{t('El mejor disponible')}</option>
        {opciones.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <button type="button" className={cx(u.btn, u.btnSm)} disabled={enMarcha} onClick={() => void api?.prRevisar?.(d, elegido || undefined).then(alPedir, (e) => alFallar(errorText(e)))}>
        {enMarcha ? <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> : <Bot size={14} aria-hidden="true" />}
        {enMarcha ? t('Revisando…') : t('Revisar con un agente')}
      </button>
    </span>
  )
}

const GRAVEDAD: Record<PrHallazgo['gravedad'], string> = { grave: t('Grave'), media: t('Media'), leve: t('Leve') }

function Hallazgo({ h, verArchivo }: { h: PrHallazgo; verArchivo?: (path: string) => void }) {
  return (
    <li className={s.hallazgo}>
      <span className={s.gravedad} data-gravedad={h.gravedad}>
        {GRAVEDAD[h.gravedad]}
      </span>
      <div>
        <p className={s.hallazgoTitulo}>{h.titulo}</p>
        {h.detalle && <p>{h.detalle}</p>}
        {h.archivo && verArchivo && (
          <button type="button" className={s.enlace} onClick={() => verArchivo(h.archivo!)}>
            {h.archivo}
            {h.linea ? `:${h.linea}` : ''}
          </button>
        )}
      </div>
    </li>
  )
}

function Revision({ rev, headSha, verArchivo }: { rev?: PrRevision; headSha: string; verArchivo: (path: string) => void }) {
  if (!rev) return <p className={s.nota}>{t('Un agente puede leer el cambio entero y decirte qué puede fallar y por dónde empezar a mirarlo. No cambia nada.')}</p>
  if (rev.estado === 'en-marcha') {
    return (
      <p className={s.nota} role="status">
        <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('{name} lo está leyendo. Suele tardar unos minutos; puedes seguir con otra cosa.', { name: rev.agentName })}
      </p>
    )
  }
  if (rev.estado === 'error') {
    return (
      <p className={s.aviso} role="alert">
        <TriangleAlert size={16} aria-hidden="true" />
        <span>{rev.error}</span>
      </p>
    )
  }
  return (
    <div className={s.revision}>
      <p className={s.datos}>
        <span>{t('Revisado por {name}', { name: rev.agentName })}</span>
        <span>{hace(rev.at)}</span>
      </p>
      {rev.sha !== headSha && (
        <p className={s.aviso}>
          <TriangleAlert size={16} aria-hidden="true" />
          <span>{t('Se subieron cambios después de esta revisión.')}</span>
        </p>
      )}
      {rev.parcial && (
        <p className={s.aviso}>
          <TriangleAlert size={16} aria-hidden="true" />
          <span>{t('El cambio es muy largo y el agente no lo vio entero.')}</span>
        </p>
      )}
      {rev.resumen && <MarkdownView text={rev.resumen} />}
      <h4 className={u.sectionLabel}>{t('Lo que encontró')}</h4>
      {rev.hallazgos.length ? (
        <ul className={s.hallazgos}>
          {rev.hallazgos.map((h, i) => (
            <Hallazgo key={i} h={h} verArchivo={verArchivo} />
          ))}
        </ul>
      ) : (
        <p className={s.nota}>{t('Ningún fallo concreto.')}</p>
      )}
      {rev.recorrido.length > 0 && (
        <>
          <h4 className={u.sectionLabel}>{t('Por dónde empezar a leer')}</h4>
          <ol className={s.recorrido}>
            {rev.recorrido.map((x) => (
              <li key={x.archivo}>
                <button type="button" className={s.enlace} onClick={() => verArchivo(x.archivo)}>
                  {x.archivo}
                </button>
                <p>{x.porque}</p>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}

const ESTADO_ARCHIVO: Record<PrArchivo['status'], string> = { A: t('nuevo'), M: '', D: t('borrado'), R: t('renombrado') }

function Cambios({ d, abiertos, setAbiertos, alComentar }: { d: PrDetalle; abiertos: Set<string>; setAbiertos: (f: (a: Set<string>) => Set<string>) => void; alComentar: (c: LineComment[]) => void }) {
  const hallazgos = d.revisionAgente?.estado === 'lista' ? d.revisionAgente.hallazgos : []
  const alternar = (path: string): void =>
    setAbiertos((a) => {
      const n = new Set(a)
      if (!n.delete(path)) n.add(path)
      return n
    })
  return (
    <>
      <ul className={s.archivos}>
        {d.archivos.map((a) => {
          const abierto = abiertos.has(a.path)
          const suyos = hallazgos.filter((h) => h.archivo === a.path)
          const corte = a.path.lastIndexOf('/') + 1
          return (
            <li key={a.path} id={`pr-${a.path}`}>
              <button type="button" className={s.archivo} aria-expanded={abierto} onClick={() => alternar(a.path)}>
                <ChevronRight size={14} className={cx(s.flecha, abierto && s.flechaAbierta)} aria-hidden="true" />
                <span className={s.ruta}>
                  <span>{a.path.slice(0, corte)}</span>
                  {a.path.slice(corte)}
                </span>
                {ESTADO_ARCHIVO[a.status] && <span className={s.etiqueta}>{ESTADO_ARCHIVO[a.status]}</span>}
                {suyos.length > 0 && <span className={cx(s.etiqueta, s.etiquetaMal)}>{suyos.length === 1 ? t('1 aviso') : t('{n} avisos', { n: suyos.length })}</span>}
                {a.ojo && (
                  <span className={cx(s.etiqueta, s.etiquetaOjo)} title={a.ojo}>
                    <Eye size={12} aria-hidden="true" /> {a.ojo}
                  </span>
                )}
                <Lineas add={a.add} del={a.del} />
              </button>
              {abierto && (
                <div className={s.parche}>
                  {suyos.length > 0 && (
                    <ul className={s.hallazgos}>
                      {suyos.map((h, i) => (
                        <Hallazgo key={i} h={h.linea ? { ...h, titulo: t('Línea {n}: {text}', { n: h.linea, text: h.titulo }) } : h} />
                      ))}
                    </ul>
                  )}
                  {a.patch ? <DiffReview patch={`diff --git a/${a.path} b/${a.path}\n${a.patch}`} onSend={alComentar} /> : <p className={s.nota}>{a.status === 'R' && !a.add && !a.del ? t('Solo cambió de nombre.') : t('GitHub no enseña este cambio aquí (es binario o muy largo).')}</p>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {d.totalArchivos > d.archivos.length && (
        <a className={s.enlace} href={`${d.url}/files`} target="_blank" rel="noreferrer">
          {t('{n} archivos más en GitHub', { n: d.totalArchivos - d.archivos.length })}
        </a>
      )}
    </>
  )
}
