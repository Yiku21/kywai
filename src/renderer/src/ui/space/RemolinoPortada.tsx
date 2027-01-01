// Portada del espacio en la Interfaz Remolino (en prueba, 3 dic 2026; maqueta diseno-corporativo/kywai-remolino.html).
// Inicio es un resumen para ver lo de hoy de un vistazo (3 dic: «un cliente escribió un correo, un post obtuvo tantos
// comentarios, tienes una reunión en tantas horas… y si le das te lleva a lo importante»): cada tarjeta lleva a su sitio.
// Al lado, el logo de kywai en grande. Nada se quita: el menú de arriba (RemolinoNav) lleva a Chats y a Equipo (3D/2D).
import { esOscuro, setApariencia, useApariencia } from '@/lib/theme'
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AlignLeft, ArrowRight, ExternalLink, Link2, Users, BarChart3, Boxes, Bell, MapPin, RefreshCw, StickyNote, Trash2, X, CalendarClock, CalendarDays, ChevronLeft, ChevronRight, FileDown, FileText, FolderOpen, History, MessageSquare, Moon, Plus, Radio, Search, Store, Sun } from 'lucide-react'
import { fromArtifact } from '@/lib/preview'
import { useCowork, useData } from '@/store/cowork'
import { locale, t } from '@/lib/i18n'
import type { AgentConfig, Artifact, ConversationSummary, Routine, Task } from '@shared/types'
import { api } from '@/lib/api'
import { useComposer } from '@/ui/left/composerStore'
import { MetalLiquido } from '@/ui/left/MetalLiquido'
import { needsYou } from '@shared/inbox'
import { tareasFallidas } from '@shared/tareasFallidas'
import { WEEK_ORDER, dayKey, dayShort, monthGrid, nextRoutineRun } from '@shared/routines'
import { eventosCalendario, eventosEjemplo, ordenCalendario, proximosEventos, type Evento } from './remolinoCalendario'
import { COLORES_CUENTA, NOMBRE_PROVEEDOR, avisoCalendarios, eventosGoogleLocales, type CuentaGoogle, type EstadoGoogleCalendario, type EventoGoogle } from '@shared/googleCalendario'
import { useInboxAlert } from '@/lib/inboxAlert'
import type { LeftTab } from '@/store/cowork'
import { VentanaInicio, type VentanaInicioId } from './VentanaInicio'
import { RutinasDeInicio } from '../left/PlantillasRutinas'
import { cx } from '@/ui/common/util'
import { abrirFallidas } from '../trace/irALaTarea'
import { myAccountUrl } from '../header/myAccount'
import { greeting } from '@/ui/left/DayBrief'
import s from './RemolinoPortada.module.css'
import { useAlguienEnMarcha } from '@/lib/useLiveScreens'

const KEY = 'aicowork.remolinoVista'
const subs = new Set<() => void>()

/** Las tres vistas de Remolino, como en la maqueta: Inicio (la portada a toda página), Chats y Equipo (el espacio 3D/2D). */
export type RemolinoVista = 'inicio' | 'chats' | 'calendario' | 'afondo' | 'grabaciones' | 'codigo' | 'colab' | 'equipo'

/**
 * La vista es de ESTA ventana, no del equipo: un hilo abierto en el panel, el chat de al lado u otra pestaña son la misma
 * interfaz y, si la compartieran, al abrirse mandarían esta ventana a Inicio (29 dic 2026). Se guarda aparte solo
 * para que una recarga la deje donde estaba; al cerrar la app se olvida.
 */
let actual: RemolinoVista | null = null

function guardada(): RemolinoVista {
  try {
    const v = sessionStorage.getItem(KEY)
    return v === 'chats' || v === 'calendario' || v === 'afondo' || v === 'grabaciones' || v === 'codigo' || v === 'colab' || v === 'equipo' ? v : 'inicio'
  } catch {
    return 'inicio'
  }
}

const read = (): RemolinoVista => (actual ??= guardada())

/** La vista elegida ahora, fuera de React. */
export const remolinoVistaActual = read

/** La vista de Remolino elegida en esta ventana (por defecto, Inicio). */
export function useRemolinoVista(): RemolinoVista {
  return useSyncExternalStore((l) => (subs.add(l), () => subs.delete(l)), read)
}

export function setRemolinoVista(v: RemolinoVista): void {
  actual = v
  try {
    sessionStorage.setItem(KEY, v)
  } catch {
    /* sin almacenamiento */
  }
  subs.forEach((l) => l())
}

/** Módulos de la barra lateral que ocupan el sitio del chat, dentro de «Espacio de trabajo». */
export const esModulo = (v: RemolinoVista): boolean => v === 'afondo' || v === 'codigo'

/** De un módulo (Investigación o Revisar código) de vuelta al chat; en las demás vistas no hace nada. */
export function cerrarModulo(): void {
  if (esModulo(read())) setRemolinoVista('chats')
}

/** Una tarjeta del resumen de Inicio: algo que pasó y adónde lleva al pulsarla. */
interface Aviso {
  id: string
  /** De qué va: Clientes (verde) o Agenda y tu equipo (naranja), los colores de las gotas del logo. */
  tipo: 'clientes' | 'agenda'
  titulo: string
  detalle?: string
  boton: string
  ir: () => void
}

const COLOR: Record<Aviso['tipo'], string> = { clientes: '#08ba7d', agenda: '#fe7c13' }

function enCuanto(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000))
  if (min < 60) return t('en {n} min', { n: min })
  const h = Math.round(min / 60)
  return h < 24 ? t('en {n} h', { n: h }) : t('en {n} días', { n: Math.round(h / 24) })
}

function abrirChats(tab?: LeftTab): void {
  setRemolinoVista('chats')
  if (tab) useCowork.getState().setLeftTab(tab)
}

export function RemolinoPortada() {
  const inbox = useCowork((st) => st.inbox)
  const projects = useCowork((st) => st.projects)
  const tick = useCowork((st) => st.conversationsTick)
  const routines = useData((d) => d.routines)
  const tasks = useData((d) => d.tasks)
  const agents = useData((d) => d.agents)
  const artifacts = useData((d) => d.artifacts)
  const notasCal = useData((d) => d.calendario)
  const modo = useCowork((st) => st.mode)
  // Lo próximo del calendario (8 dic 2026: «le falta algo de calendario, como eventos futuros»): los 3 siguientes en 30 días, cada cosa una sola vez.
  const [desde] = useState(() => Date.now())
  const proximosCal = useMemo(() => {
    const to = desde + 30 * 864e5
    const reales = eventosCalendario({ routines: routines as Routine[], inbox, notas: notasCal, from: desde, to, now: desde })
    const demo = modo === 'demo' ? eventosEjemplo(desde).filter((e) => e.at >= desde && e.at < to) : []
    return proximosEventos([...demo, ...reales], desde, 3)
  }, [routines, inbox, notasCal, modo, desde])
  const todas = Object.values(tasks) as Task[]
  const fallos = tareasFallidas(todas)
  const ahora = Date.now()
  // Lo que te necesita: preguntas y permisos de la campanita, tareas que fallaron y rutinas de las próximas 24 h.
  const avisos: Aviso[] = []
  for (const i of inbox.filter(needsYou).slice(0, 3)) {
    avisos.push({ id: i.id, tipo: 'clientes', titulo: i.title, detalle: i.detail, boton: t('Ver'), ir: () => useInboxAlert.getState().requestOpen() })
  }
  if (fallos.length) {
    avisos.push({ id: 'fallos', tipo: 'agenda', titulo: fallos.length === 1 ? t('1 tarea te necesita') : t('{n} tareas te necesitan', { n: fallos.length }), detalle: fallos[0].title, boton: t('Revisar'), ir: () => abrirFallidas(fallos, 'todas') })
  }
  const proximas = (routines as Routine[])
    .map((r) => ({ r, at: nextRoutineRun(r) }))
    .filter((x): x is { r: Routine; at: number } => x.at != null && x.at - ahora < 86_400_000)
    .sort((x, y) => x.at - y.at)
    .slice(0, 2)
  for (const { r, at } of proximas) {
    avisos.push({ id: `r-${r.id}`, tipo: 'agenda', titulo: `${r.name} ${enCuanto(at - ahora)}`, detalle: r.request, boton: t('Ver'), ir: () => abrirChats('routines') })
  }
  // Las últimas conversaciones, para seguir donde lo dejaste.
  const [recientes, setRecientes] = useState<ConversationSummary[]>([])
  useEffect(() => {
    if (!api) return
    let vivo = true
    void api.recentConversations(5).then((l) => vivo && setRecientes(l.filter((c) => c.messageCount > 0)), () => undefined)
    return () => {
      vivo = false
    }
  }, [tick])
  const nombreProyecto = (id: string): string => projects.find((p) => p.id === id)?.name ?? ''
  const abrirConversacion = async (c: ConversationSummary): Promise<void> => {
    if (!api) return
    try {
      useCowork.getState().loadProjectState(await api.openConversation(c.projectId, c.id))
    } catch {
      return
    }
    abrirChats('chat')
  }
  // Lo último que entregó el equipo: al pulsarlo se abre en la vista previa, en Chats.
  const resultados = useMemo(() => (Object.values(artifacts) as Artifact[]).sort((x, y) => y.createdAt - x.createdAt).slice(0, 4), [artifacts])
  const verResultado = (a: Artifact): void => {
    abrirChats('results')
    useCowork.getState().openPreview(resultados.map(fromArtifact), resultados.indexOf(a))
  }
  // Atajos a lo que más se usa. Archivos, Rutinas y En vivo se abren encima del Inicio, como «Uso y coste» (7 dic 2026).
  const [ventana, setVentana] = useState<VentanaInicioId | null>(null)
  const enMarcha = useAlguienEnMarcha()
  const accesos: Array<{ id: string; nombre: string; icono: typeof Plus; ir: () => void }> = [
    { id: 'buscar', nombre: t('Buscar'), icono: Search, ir: () => useCowork.setState({ searchOpen: true }) },
    { id: 'historial', nombre: t('Historial'), icono: History, ir: () => useCowork.setState({ historyOpen: true }) },
    { id: 'archivos', nombre: t('Archivos'), icono: FolderOpen, ir: () => setVentana('archivos') },
    { id: 'rutinas', nombre: t('Rutinas'), icono: CalendarClock, ir: () => setVentana('rutinas') },
    // «En vivo» solo mientras alguien trabaja (15 dic 2026): sin nadie no hay nada que ver.
    ...(enMarcha ? [{ id: 'vivo', nombre: t('En vivo'), icono: Radio, ir: () => setVentana('vivo') }] : []),
    { id: 'tienda', nombre: t('Tienda'), icono: Store, ir: () => useCowork.setState({ storeOpen: true }) },
    { id: 'modelos', nombre: t('Modelos'), icono: Boxes, ir: () => useCowork.setState({ modelosOpen: 'locales', usageRunId: null }) },
    { id: 'uso', nombre: t('Uso y coste'), icono: BarChart3, ir: () => useCowork.setState({ modelosOpen: 'uso', usageRunId: null }) }
  ]
  // La caja grande: lo que escribas se envía en el chat abierto y te lleva a Chats.
  const [texto, setTexto] = useState('')
  // Rutinas listas en vez de ideas sueltas (24 dic 2026): al elegir una se abre ya rellena, para mirarla y crearla.
  const [plantilla, setPlantilla] = useState<string | null>(null)
  const [verResultados, setVerResultados] = useState(false)
  const enviar = (): void => {
    const x = texto.trim()
    if (!x) return
    abrirChats('chat')
    useComposer.getState().requestSend(x)
    setTexto('')
  }
  // El «+» de la portada abre el mismo menú «+» del chat (subir, tus entregas, Drive, Funciones, Conectores…).
  const abrirMas = (): void => {
    abrirChats('chat')
    useComposer.getState().setMasOpen(true)
  }
  return (
    <div className={s.hoja} data-refract="before">
      <div className={s.inicio}>
        <TonoSelector />
        {/*
          Inicio «A · Centrado y sereno» (8 dic 2026: «la pantalla de inicio me parece fea»): el saludo grande en
          serif, la caja de escribir como protagonista, rutinas listas debajo, y abajo los recientes (o lo último entregado) y una
          fila discreta de accesos.
        */}
        <div className={s.iniCentro}>
          <header className={s.iniCabeza}>
            <h2 className={s.iniTitulo}>{greeting(Date.now())}</h2>
            <p className={s.iniSub}>{t('¿Qué hacemos hoy? Tu equipo de {n} agentes está listo.', { n: Object.keys(agents).length })}</p>
          </header>

            <form
              className={s.iniCaja}
              data-tour="inicio-escribir"
              onSubmit={(e) => {
                e.preventDefault()
                enviar()
              }}
            >
              <label htmlFor="inicio-pedir" className="sr-only">
                {t('Pide algo a tu equipo')}
              </label>
              <textarea
                id="inicio-pedir"
                className={s.iniTexto}
                rows={1}
                value={texto}
                placeholder={t('Escribe un mensaje, una idea, una tarea o una pregunta…')}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    enviar()
                  }
                }}
              />
              <button type="button" className={s.iniAdjuntar} onClick={abrirMas} aria-label={t('Añadir: archivos, funciones, conectores…')} title={t('Añadir: archivos, funciones, conectores…')}>
                <Plus size={18} aria-hidden="true" />
              </button>
              <button type="submit" className={s.iniEnviar} disabled={!texto.trim()} aria-label={t('Enviar')} title={t('Enviar')}>
                <MetalLiquido activo={!!texto.trim()} />
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            </form>

          <section className={s.iniRutinas} aria-labelledby="inicio-rutinas" data-tour="inicio-rutinas">
            <div className={s.iniFilaTitulo}>
              <h3 id="inicio-rutinas" className={cx(s.iniPestana, s.iniPestanaFija)}>
                {t('Rutinas')}
              </h3>
              <button type="button" className={s.iniMas} aria-haspopup="dialog" aria-label={t('Ver todas las rutinas')} onClick={() => setVentana('plantillas')}>
                {t('Ver todas')}
              </button>
            </div>
            <RutinasDeInicio onElegir={setPlantilla} />
          </section>

          {avisos.length > 0 && (
            <section className={s.iniBloque} aria-labelledby="inicio-necesita">
              <h3 id="inicio-necesita" className={s.iniSeccion}>
                {t('Te necesita')}
              </h3>
              <div className={cx(s.avisos, s.iniAvisos)}>
                {avisos.map((x) => (
                  <button key={x.id} type="button" className={s.aviso} style={{ ['--c' as string]: COLOR[x.tipo] }} onClick={x.ir}>
                    <span className={s.gota} aria-hidden="true" />
                    <span className={s.filaTexto}>
                      <b>{x.titulo}</b>
                      {x.detalle && <small>{x.detalle}</small>}
                    </span>
                    <span className={s.enlace}>{x.boton}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className={s.iniProximo} aria-labelledby="inicio-proximo" data-tour="inicio-proximo">
            <div className={s.iniFilaTitulo}>
              <h3 id="inicio-proximo" className={cx(s.iniPestana, s.iniPestanaFija)}>
                {t('Próximo')}
              </h3>
              <button type="button" className={s.iniMas} onClick={() => setRemolinoVista('calendario')}>
                {t('Ver calendario')}
              </button>
            </div>
            {proximosCal.length === 0 ? (
              <p className={s.iniVacio}>{t('Nada a la vista este mes.')}</p>
            ) : (
              <div className={s.iniEventos}>
                {proximosCal.map((e) => {
                  const d = new Date(e.at)
                  return (
                    <button key={e.id} type="button" className={s.iniEvento} style={{ ['--c' as string]: COLOR_EVENTO[e.tipo] }} onClick={() => setRemolinoVista('calendario')}>
                      <span className={s.iniEventoFecha} aria-hidden="true">
                        <small>{d.toLocaleDateString(locale(), { month: 'short' }).replace('.', '')}</small>
                        <b>{d.getDate()}</b>
                      </span>
                      <span className={s.iniEventoTexto}>
                        <b>{e.titulo}</b>
                        <small>
                          <span className={s.iniEventoPunto} aria-hidden="true" />
                          {mayuscula(d.toLocaleDateString(locale(), { weekday: 'short' }).replace('.', ''))} · {hora(e.at)}
                        </small>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          <section className={s.iniRecientes} aria-label={t('Recientes')} data-tour="inicio-recientes">
            <div className={s.iniFilaTitulo}>
              <div className={s.iniPestanas} role="tablist">
                <button type="button" role="tab" aria-selected={!verResultados} className={s.iniPestana} onClick={() => setVerResultados(false)}>
                  {t('Recientes')}
                </button>
                <button type="button" role="tab" aria-selected={verResultados} className={s.iniPestana} onClick={() => setVerResultados(true)}>
                  {t('Resultados')}
                </button>
              </div>
              <button type="button" className={s.iniMas} onClick={() => abrirChats(verResultados ? 'results' : 'chat')}>
                {verResultados ? t('Ver todos') : t('Ver todas')}
              </button>
            </div>
            <div className={s.iniFilas}>
              {!verResultados && recientes.length === 0 && <p className={s.iniVacio}>{t('Aún no tienes conversaciones. Escribe arriba para empezar.')}</p>}
              {!verResultados &&
                recientes.map((c) => (
                  <button key={c.id} type="button" className={s.iniChat} onClick={() => void abrirConversacion(c)}>
                    <MessageSquare size={16} aria-hidden="true" />
                    <span className={s.iniFilaUna}>
                      <b>{c.title || t('Nuevo chat')}</b>
                      <small>{nombreProyecto(c.projectId)}</small>
                    </span>
                    <span className={s.iniHora}>{cuando(c.updatedAt)}</span>
                  </button>
                ))}
              {verResultados && resultados.length === 0 && <p className={s.iniVacio}>{t('Aquí saldrá lo que entregue tu equipo.')}</p>}
              {verResultados &&
                resultados.map((a) => (
                  <button key={a.id} type="button" className={s.iniChat} onClick={() => verResultado(a)}>
                    <FileText size={16} aria-hidden="true" />
                    <span className={s.iniFilaUna}>
                      <b>{a.name}</b>
                      <small>{(a.agentId && (agents[a.agentId] as AgentConfig | undefined)?.name) || nombreProyecto(a.projectId)}</small>
                    </span>
                    <span className={s.iniHora}>{cuando(a.createdAt)}</span>
                  </button>
                ))}
            </div>
          </section>

          <nav className={s.iniAccesosFila} aria-label={t('Accesos rápidos')} data-tour="inicio-accesos">
            {accesos.map(({ id, nombre, icono: Icono, ir }) => (
              <button key={id} type="button" className={s.iniAccesoMini} onClick={ir}>
                <Icono size={15} aria-hidden="true" />
                <span>{nombre}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>
      {ventana && (
        <VentanaInicio
          id={ventana}
          onClose={() => setVentana(null)}
          onElegirPlantilla={(id) => {
            setVentana(null)
            setPlantilla(id)
          }}
        />
      )}
      {plantilla && <VentanaInicio id="rutinas" plantilla={plantilla} onClose={() => setPlantilla(null)} />}
    </div>
  )
}

/** «hace 5 min», «hace 3 h» o la fecha corta. */
function cuando(ts: number): string {
  const min = Math.max(1, Math.round((Date.now() - ts) / 60000))
  if (min < 60) return t('hace {n} min', { n: min })
  const h = Math.round(min / 60)
  if (h < 24) return t('hace {n} h', { n: h })
  return new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
}

/** El menú de texto de arriba (Inicio, Espacio de trabajo, Calendario…), en la cabecera. El mundo 3D está dentro de Chats. */
export function RemolinoNav() {
  const vista = useRemolinoVista()
  const colab = useCowork((st) => st.pizarrasOpen)
  // Ir a otra sección cierra lo que estaba abierto en el sitio del 3D (Colab, En vivo, Amigos): en Chats el chat ocupa todo.
  const ir = (v: RemolinoVista): void => (useCowork.setState({ ...(colab ? { pizarrasOpen: false, pizarraActiva: null } : {}), liveOpen: false, friendsOpen: false }), setRemolinoVista(v))
  const items: Array<[RemolinoVista, string]> = [
    ['inicio', t('Inicio')],
    ['chats', t('Espacio de trabajo')],
    ['calendario', t('Calendario')],
    // Las de kywai pocket, que solo funciona con kywai Cloud.
    ...(myAccountUrl() !== null && api?.grabaciones ? [['grabaciones', t('Grabaciones')] as [RemolinoVista, string]] : [])
  ]
  // Equipo, Investigación y Revisar código viven dentro de Chats: Chats sigue marcado.
  const actual = (v: RemolinoVista): 'page' | undefined => (vista === v || (v === 'chats' && (vista === 'equipo' || esModulo(vista))) ? 'page' : undefined)
  return (
    <nav className={s.nav} aria-label={t('Secciones')} data-tour="secciones">
      {items.map(([id, nombre]) => (
        <button key={id} type="button" className={s.navItem} aria-current={actual(id)} onClick={() => ir(id)}>
          {nombre}
        </button>
      ))}
      {/* kywai Colab: la pizarra a toda página (entra directo en la última que usaste). */}
      <button type="button" className={s.navItem} aria-current={vista === 'colab' ? 'page' : undefined} onClick={() => (useCowork.setState({ pizarrasOpen: true, friendsOpen: false, liveOpen: false }), setRemolinoVista('colab'))}>
        {t('Colab')}
      </button>
    </nav>
  )
}

const COLOR_EVENTO: Record<Evento['tipo'], string> = { ...COLOR, nota: '#1f7cf2', recordatorio: '#1f7cf2', google: '#1f7cf2' }
const colorDe = (e: Evento): string => e.color ?? COLOR_EVENTO[e.tipo]

function irA(e: Evento): void {
  if (e.donde === 'bandeja') useInboxAlert.getState().requestOpen()
  else abrirChats(e.donde === 'rutinas' ? 'routines' : e.donde === 'tareas' ? 'tasks' : undefined)
}

const mayuscula = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1)

const hora = (ts: number): string => new Date(ts).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })

/**
 * Calendario (Remolino, en prueba): el mes con todo lo que tiene fecha (rutinas, publicaciones programadas, avisos,
 * notas y el «Resumen del día» de lo que hizo el equipo) y, a la derecha, el día elegido con cada cosa y adónde lleva. Ver remolinoCalendario.ts.
 */
export function RemolinoCalendario() {
  const mode = useCowork((st) => st.mode)
  const inbox = useCowork((st) => st.inbox)
  const routines = useData((d) => d.routines)
  const notas = useData((d) => d.calendario)
  const projectId = useData((d) => d.project?.id)
  const google = useGoogleCal(mode !== 'demo')
  const [abierto, setAbierto] = useState<Evento | null>(null)
  const [ahora] = useState(() => Date.now())
  const hoy = new Date(ahora)
  const [mes, setMes] = useState(() => new Date(hoy.getFullYear(), hoy.getMonth(), 1))
  const [elegido, setElegido] = useState(() => dayKey(hoy))
  const dias = useMemo(() => monthGrid(mes.getFullYear(), mes.getMonth()), [mes])
  const eventos = useMemo(() => {
    const from = dias[0].getTime()
    const to = new Date(dias[41].getFullYear(), dias[41].getMonth(), dias[41].getDate() + 1).getTime()
    const reales = eventosCalendario({ routines: routines as Routine[], inbox, notas, google: google ? { eventos: google.eventos, color: colorCalendario(google) } : undefined, from, to, now: ahora })
    const demo = mode === 'demo' ? eventosEjemplo(ahora).filter((e) => e.at >= from && e.at < to) : []
    return [...demo, ...reales].sort(ordenCalendario)
  }, [dias, routines, inbox, notas, google, mode, ahora])
  const porDia = useMemo(() => {
    const m = new Map<string, Evento[]>()
    for (const e of eventos) m.set(dayKey(e.at), [...(m.get(dayKey(e.at)) ?? []), e])
    return m
  }, [eventos])
  const mover = (n: number): void => setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1))
  const delDia = porDia.get(elegido) ?? []
  const diaElegido = dias.find((d) => dayKey(d) === elegido) ?? hoy
  const claveHoy = dayKey(hoy)
  // Lo próximo (desde ahora), para la columna de la izquierda: al pulsarlo se elige su día.
  const proximos = proximosEventos(eventos.filter((e) => !e.parte || e.parte === 'solo' || e.parte === 'inicio'), ahora, 5)
  return (
    <div className={s.hoja} data-refract="before">
      <TonoSelector />
      <div className={s.calendario}>
        <header className={s.calCabeza}>
          <CalendarDays size={40} strokeWidth={1.6} aria-hidden="true" className={s.calIcono} />
          <span>
            <h2 className={s.calTituloGrande}>{t('Calendario')}</h2>
            <p className={s.iniSub}>{t('Rutinas, notas, recordatorios y el resumen de cada día.')}</p>
          </span>
          <button type="button" className={s.calChat} onClick={() => abrirChats('chat')}>
            <MessageSquare size={16} aria-hidden="true" />
            {t('Chat')}
          </button>
        </header>
        <aside className={cx(s.calTarjeta, s.calProximos)}>
          <h3 className={s.iniSeccion}>{t('Próximo')}</h3>
          {proximos.length === 0 && <p className={s.sub}>{t('Nada a la vista este mes.')}</p>}
          <div className={s.calLista}>
            {proximos.map((e, i) => (
              // Solo el primero del día elegido va resaltado, como en la maqueta (no todo el bloque del mismo día).
              <button key={e.id} type="button" className={s.calProx} aria-current={i === proximos.findIndex((x) => dayKey(x.at) === elegido) ? 'date' : undefined} onClick={() => setElegido(dayKey(e.at))}>
                <CalendarDays size={18} aria-hidden="true" />
                <span className={s.filaTexto}>
                  <b>{e.titulo}</b>
                  <small>
                    {e.dia
                      ? `${new Date(e.at).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })} · ${t('Todo el día')}`
                      : new Date(e.at).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </small>
                </span>
              </button>
            ))}
          </div>
          <button type="button" className={s.calVerRutinas} onClick={() => abrirChats('routines')}>
            {t('Ver todas las rutinas')}
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </aside>
        <div className={cx(s.calTarjeta, s.calMes)}>
          <div className={s.calBarra}>
            <button type="button" className={s.calFlecha} aria-label={t('Mes anterior')} onClick={() => mover(-1)}>
              <ChevronLeft size={16} />
            </button>
            <h2 className={s.titulo}>{mayuscula(mes.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }))}</h2>
            <button type="button" className={s.calFlecha} aria-label={t('Mes siguiente')} onClick={() => mover(1)}>
              <ChevronRight size={16} />
            </button>
            <button type="button" className={s.calHoy} onClick={() => (setMes(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), setElegido(claveHoy))}>
              {t('Hoy')}
            </button>
          </div>
          <div className={s.calRejilla} role="grid" aria-label={t('Calendario')}>
            {WEEK_ORDER.map((d) => (
              <span key={d} className={s.calSemana}>
                {dayShort(d)}
              </span>
            ))}
            {dias.map((d) => {
              const k = dayKey(d)
              const lista = porDia.get(k) ?? []
              // Como en Google Calendar: el día es una casilla y cada evento se pulsa para ver su ficha (no un botón
              // dentro de otro). Los de todo el día van en barra de su color; los de hora, punto + hora + nombre.
              return (
                <div
                  key={k}
                  role="gridcell"
                  tabIndex={0}
                  className={s.calDia}
                  data-fuera={d.getMonth() !== mes.getMonth() || undefined}
                  data-hoy={k === claveHoy || undefined}
                  aria-selected={k === elegido}
                  onClick={() => setElegido(k)}
                  onKeyDown={(ev) => (ev.key === 'Enter' || ev.key === ' ') && (ev.preventDefault(), setElegido(k))}
                >
                  <span className={s.calNum}>{d.getDate()}</span>
                  {lista.slice(0, 4).map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      className={s.calChip}
                      data-dia={e.dia || undefined}
                      data-parte={e.parte}
                      data-hecho={e.hecho || undefined}
                      data-mal={e.mal || undefined}
                      style={{ ['--c' as string]: colorDe(e) }}
                      title={e.titulo}
                      onClick={(ev) => {
                        ev.stopPropagation()
                        setElegido(k)
                        if (e.nota || e.google) setAbierto(e)
                        else irA(e)
                      }}
                    >
                      {!e.dia && <span className={s.calChipHora}>{hora(e.at)}</span>}
                      <span className={s.calChipNombre}>
                        {e.tipo === 'recordatorio' && <Bell size={10} aria-hidden="true" />}
                        {/* En los días que sigue una barra, el nombre ya se lee en el primero. */}
                        {e.parte === 'medio' || e.parte === 'fin' ? '\u00a0' : e.titulo}
                      </span>
                    </button>
                  ))}
                  {lista.length > 4 && <span className={s.calMas}>{t('+{n} más', { n: lista.length - 4 })}</span>}
                </div>
              )
            })}
          </div>
        </div>
        <aside className={cx(s.calTarjeta, s.calLado)}>
          <h3 className={s.iniSeccion}>{t('Detalle del día')}</h3>
          <span className={s.fecha}>{diaElegido.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          {projectId && mode !== 'demo' && <NuevaNota projectId={projectId} dia={diaElegido} google={google} />}
          {delDia.length === 0 && <p className={s.sub}>{t('Nada este día. Apunta una nota o un recordatorio, o díselo al equipo en el chat: «recuérdame el jueves…».')}</p>}
          <div className={s.avisos}>
            {delDia.map((e) =>
              e.google ? (
                <button key={e.id} type="button" className={s.aviso} data-hecho={e.hecho || undefined} style={{ ['--c' as string]: colorDe(e) }} onClick={() => setAbierto(e)}>
                  <span className={s.gota} aria-hidden="true" />
                  <span className={s.filaTexto}>
                    <b>{e.titulo}</b>
                    <small>
                      {e.dia ? t('Todo el día') : hora(e.at)} · {nombreCuenta(google, e.google.cuenta)}
                    </small>
                  </span>
                </button>
              ) : e.nota ? (
                <div key={e.id} className={s.aviso} data-nota="" data-hecho={e.hecho || undefined} style={{ ['--c' as string]: COLOR_EVENTO[e.tipo] }} onClick={() => setAbierto(e)}>
                  <span className={s.notaIcono} aria-hidden="true">
                    {e.tipo === 'recordatorio' ? <Bell size={14} /> : <StickyNote size={14} />}
                  </span>
                  <span className={s.filaTexto}>
                    <b>{e.titulo}</b>
                    {e.nota.texto && <small>{e.nota.texto}</small>}
                    <small>
                      {hora(e.at)} · {e.nota.googleId ? 'Google Calendar' : e.nota.agente ? e.nota.agente : t('Tú')}
                      {e.tipo === 'recordatorio' && e.hecho ? ` · ${t('Avisado')}` : ''}
                    </small>
                  </span>
                  {projectId && (
                    <button type="button" className={s.notaBorrar} aria-label={t('Borrar')} title={t('Borrar')} onClick={(ev) => (ev.stopPropagation(), void api?.borrarNotaCalendario(projectId, e.nota!.id).catch(() => undefined))}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ) : (
                <button key={e.id} type="button" className={s.aviso} data-hecho={e.hecho || undefined} style={{ ['--c' as string]: COLOR_EVENTO[e.tipo] }} onClick={() => irA(e)}>
                  <span className={s.gota} aria-hidden="true" />
                  <span className={s.filaTexto}>
                    <b>{e.titulo}</b>
                    <small>
                      {hora(e.at)}
                      {e.mal ? ` · ${t('Falló')}` : e.hecho ? ` · ${t('Hecho')}` : ''}
                    </small>
                  </span>
                  <span className={s.enlace}>{t('Abrir')}</span>
                </button>
              )
            )}
          </div>
          {mode !== 'demo' && <GoogleCalendario estado={google} />}
        </aside>
      </div>
      {abierto && <FichaEvento evento={abierto} google={google} projectId={projectId} onClose={() => setAbierto(null)} />}
    </div>
  )
}

/** Claro u Oscuro a mano, arriba a la derecha de Inicio y Calendario, como en la maqueta AF (lo mismo que Ajustes → Apariencia). */
export function TonoSelector() {
  const oscuro = esOscuro(useApariencia())
  return (
    <div className={s.iniTono} role="radiogroup" aria-label={t('Apariencia')}>
      <button type="button" role="radio" aria-checked={!oscuro} className={s.iniTonoBtn} onClick={() => setApariencia('claro')}>
        <Sun size={15} aria-hidden="true" />
        {t('Claro')}
      </button>
      <button type="button" role="radio" aria-checked={oscuro} className={s.iniTonoBtn} onClick={() => setApariencia('oscuro')}>
        <Moon size={15} aria-hidden="true" />
        {t('Oscuro')}
      </button>
    </div>
  )
}

/**
 * Apuntar una nota o un recordatorio en el día elegido (por defecto a las 9:00). Con cuentas de Google Calendar se
 * puede guardar, en vez de en kywai, como evento de una de ellas: se crea allí y sale aquí con su color.
 */
function NuevaNota({ projectId, dia, google }: { projectId: string; dia: Date; google: EstadoGoogleCalendario | null }) {
  const [tipo, setTipo] = useState<'nota' | 'recordatorio'>('nota')
  const [titulo, setTitulo] = useState('')
  const [horaTxt, setHoraTxt] = useState('09:00')
  const [donde, setDonde] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  // Los calendarios por enlace iCal solo se leen: no salen para guardar.
  const cuentas = (google?.cuentas ?? []).filter((c) => c.proveedor !== 'ical')
  const cuenta = cuentas.find((c) => c.id === donde)
  const guardar = async (ev: React.FormEvent): Promise<void> => {
    ev.preventDefault()
    const x = titulo.trim()
    if (!x || !api) return
    const [h, m] = horaTxt.split(':').map(Number)
    const at = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), h || 0, m || 0).getTime()
    const zona = Intl.DateTimeFormat().resolvedOptions().timeZone
    setError('')
    setGuardando(true)
    try {
      if (cuenta) {
        if (cuenta.proveedor === 'microsoft' ? !google?.puedeCrearMicrosoft : !google?.puedeCrear)
          throw new Error(t('Para crear eventos en {app}, deja que tus agentes actúen en Ajustes → Conectores → {app}.', { app: NOMBRE_PROVEEDOR[cuenta.proveedor ?? 'google'] }))
        await api.googleCalendarioCrear?.({ cuenta: cuenta.id, titulo: x, at }, zona)
      } else {
        await api.crearNotaCalendario(projectId, { tipo, at, titulo: x }, zona)
      }
      setTitulo('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setGuardando(false)
    }
  }
  return (
    <form className={s.calNueva} onSubmit={(e) => void guardar(e)}>
      {!cuenta && (
        <div className={s.calTipos} role="radiogroup" aria-label={t('Qué apuntar')}>
          {(['nota', 'recordatorio'] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={tipo === k} className={s.calTipo} onClick={() => setTipo(k)}>
              {k === 'nota' ? <StickyNote size={13} aria-hidden="true" /> : <Bell size={13} aria-hidden="true" />}
              {k === 'nota' ? t('Nota') : t('Recordatorio')}
            </button>
          ))}
        </div>
      )}
      <label className={s.oculto} htmlFor="cal-nueva-titulo">
        {cuenta ? t('Nombre del evento') : tipo === 'nota' ? t('Escribe una nota') : t('¿Qué te recuerdo?')}
      </label>
      <input
        id="cal-nueva-titulo"
        className={s.calCampo}
        value={titulo}
        maxLength={140}
        placeholder={cuenta ? t('Nombre del evento') : tipo === 'nota' ? t('Escribe una nota') : t('¿Qué te recuerdo?')}
        onChange={(e) => setTitulo(e.target.value)}
      />
      <div className={s.calFila}>
        <label className={s.calHora}>
          <span>{t('Hora')}</span>
          <input type="time" value={horaTxt} onChange={(e) => setHoraTxt(e.target.value)} />
        </label>
        <button type="submit" className={s.calApuntar} disabled={!titulo.trim() || guardando}>
          {t('Apuntar')}
        </button>
      </div>
      {cuentas.length > 0 && (
        <label className={s.calDonde}>
          <span className={s.calPunto} style={{ ['--c' as string]: cuenta?.color ?? COLOR_EVENTO.nota }} aria-hidden="true" />
          <span>{t('Guardar en')}</span>
          <select value={donde} onChange={(e) => setDonde(e.target.value)}>
            <option value="">{t('Solo kywai')}</option>
            {cuentas.map((c) => (
              <option key={c.id} value={c.id}>
                {`${NOMBRE_PROVEEDOR[c.proveedor ?? 'google']} · ${c.nombre}`}
              </option>
            ))}
          </select>
        </label>
      )}
      {error && <p className={s.calError}>{error}</p>}
    </form>
  )
}

/** Las cuentas de Google Calendar y sus eventos (de toda la app). null mientras se mira o en Demo. */
function useGoogleCal(activo: boolean): EstadoGoogleCalendario | null {
  const [estado, setEstado] = useState<EstadoGoogleCalendario | null>(null)
  useEffect(() => {
    if (!activo || !api?.googleCalendario) return
    let vivo = true
    const poner = (e: EstadoGoogleCalendario): void => {
      if (vivo) setEstado(local(e))
    }
    // Lo guardado, y detrás los enlaces iCal atrasados. Se usa su respuesta y no solo el aviso del núcleo: si acaba
    // muy pronto, el aviso sale antes de que esta pantalla esté escuchando.
    void api
      .googleCalendario()
      .then((e) => (poner(e), api?.googleCalendarioSincronizar?.({ enlaces: true })))
      .then((e) => e && poner(e))
      .catch(() => undefined)
    const off = api.onEvent((e) => {
      if (e.kind === 'googleCalendario.updated') poner(e.estado)
    })
    // Al volver de conectar una cuenta en el navegador: se pregunta qué cuentas hay y se trae la nueva.
    const alVolver = (): void => {
      if (!pendienteDeConectar) return
      pendienteDeConectar = false
      void api?.googleCalendarioSincronizar?.({ comprobar: true }).catch(() => undefined)
    }
    window.addEventListener('focus', alVolver)
    return () => {
      vivo = false
      off()
      window.removeEventListener('focus', alVolver)
    }
  }, [activo])
  return estado
}

/** Los días enteros de Google, en el día de esta pantalla (el núcleo puede ir en otra zona). */
const local = (e: EstadoGoogleCalendario): EstadoGoogleCalendario => ({ ...e, eventos: eventosGoogleLocales(e.eventos) })

/** Se abrió el navegador para conectar una cuenta: al volver a kywai se comprueba. */
let pendienteDeConectar = false

/** El color de cada evento de Google: el de su calendario (o el de su cuenta). */
function colorCalendario(g: EstadoGoogleCalendario): (e: EventoGoogle) => string {
  const mapa = new Map<string, string>()
  for (const c of g.cuentas ?? []) {
    mapa.set(c.id, c.color)
    for (const k of c.calendarios) mapa.set(`${c.id}:${k.id}`, k.color)
  }
  return (e) => mapa.get(`${e.cuenta}:${e.calendario}`) ?? mapa.get(e.cuenta) ?? COLOR_EVENTO.google
}

function nombreCuenta(g: EstadoGoogleCalendario | null, id: string): string {
  return g?.cuentas?.find((c) => c.id === id)?.nombre ?? 'Google Calendar'
}

/** «hace 3 h» para la última sincronización. */
function haceCuanto(ms: number | null): string {
  if (ms == null) return t('Aún sin sincronizar')
  return t('Sincronizado {cuando}', { cuando: cuando(ms) })
}

/**
 * Google Calendar en el lado del Calendario: cada cuenta con su color (como «Mis calendarios» de Google), sus
 * calendarios con su casilla y su color, añadir otra cuenta, quitar una y sincronizar ya.
 */
function GoogleCalendario({ estado }: { estado: EstadoGoogleCalendario | null }) {
  const [error, setError] = useState('')
  const [quitando, setQuitando] = useState<string | null>(null)
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({})
  const [ical, setIcal] = useState<string | null>(null)
  const [anadiendo, setAnadiendo] = useState(false)
  // El aviso de atraso aparece aunque el Calendario se quede abierto.
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 60_000)
    return () => clearInterval(reloj)
  }, [])
  if (!estado) return null
  const hacer = (p: Promise<unknown> | undefined): void => {
    setError('')
    void p?.catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }
  const anadirIcal = (ev: React.FormEvent): void => {
    ev.preventDefault()
    if (!ical?.trim() || !api?.googleCalendarioAnadirIcal) return
    setError('')
    setAnadiendo(true)
    void api
      .googleCalendarioAnadirIcal(ical.trim())
      .then(() => setIcal(null))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setAnadiendo(false))
  }
  // Los otros calendarios: por su enlace iCal (Apple iCloud, Yahoo, Proton, el del trabajo…).
  const botonesAnadir = (
    <>
      <div className={s.calAnadir}>
        {estado.cuentas !== null && (
          <>
            <button type="button" className={s.calHoy} onClick={() => anadir('google')}>
              <Plus size={14} aria-hidden="true" />
              Google
            </button>
            <button type="button" className={s.calHoy} onClick={() => anadir('microsoft')}>
              <Plus size={14} aria-hidden="true" />
              Microsoft
            </button>
          </>
        )}
        <button type="button" className={s.calHoy} aria-expanded={ical !== null} onClick={() => setIcal((x) => (x === null ? '' : null))}>
          <Link2 size={14} aria-hidden="true" />
          {t('Otro (enlace iCal)')}
        </button>
      </div>
      {ical !== null && (
        <form className={s.calNueva} onSubmit={anadirIcal}>
          <label className={s.sub} htmlFor="cal-ical">
            {t('Pega el enlace iCal del calendario (Apple iCloud, Yahoo, Proton…). Se lee solo y se pone al día una vez al día y al abrir el Calendario.')}
          </label>
          <input id="cal-ical" className={s.calCampo} value={ical} inputMode="url" placeholder="webcal:// … .ics" autoFocus onChange={(e) => setIcal(e.target.value)} />
          <div className={s.calFila}>
            <button type="submit" className={s.calApuntar} disabled={!ical.trim() || anadiendo}>
              {anadiendo ? t('Añadiendo…') : t('Añadir')}
            </button>
          </div>
        </form>
      )}
    </>
  )
  const anadir = (proveedor: 'google' | 'microsoft'): void => {
    setError('')
    void api
      ?.googleCalendarioAnadirCuenta?.(proveedor)
      .then((r) => {
        if ('error' in r) setError(r.error === 'none' ? t('Primero conecta tus apps (Ajustes → Conectores).') : r.error === 'offline' ? t('Sin conexión con kywai. Inténtalo de nuevo en un momento.') : r.error)
        else {
          // Se abre en el navegador (en la nube, en el de quien mira); al volver a kywai se trae la cuenta nueva.
          pendienteDeConectar = true
          void api?.openExternal(r.url)
        }
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }
  if (estado.cuentas === null) {
    return (
      <div className={s.calGoogleCaja}>
        <span className={s.fecha}>{t('Mis calendarios')}</span>
        <p className={s.sub}>
          {t('Conecta Google Calendar u Outlook para traer tus eventos aquí y crear los tuyos allí.')}{' '}
          <button type="button" className={s.calEnlace} onClick={() => useCowork.setState({ settingsTab: 'connectors' })}>
            {t('Conectar')}
          </button>
        </p>
        {botonesAnadir}
        {error && <p className={s.calError}>{error}</p>}
      </div>
    )
  }
  const sincronizar = (): void => hacer(api?.googleCalendarioSincronizar?.({ todas: true, comprobar: true }))
  const aviso = estado.sincronizando ? null : avisoCalendarios(estado.cuentas, ahora)
  return (
    <div className={s.calGoogleCaja}>
      <div className={s.calGoogleCabeza}>
        <span className={s.fecha}>{t('Mis calendarios')}</span>
        {estado.cuentas.length > 0 && (
          <button type="button" className={s.calIconoBtn} aria-label={t('Sincronizar ahora')} title={t('Sincronizar ahora')} disabled={estado.sincronizando} onClick={sincronizar}>
            <RefreshCw size={14} aria-hidden="true" data-girando={estado.sincronizando || undefined} />
          </button>
        )}
      </div>
      {aviso && (
        <div className={s.calAtraso} role="status" data-fallo={aviso.fallan.length > 0 || undefined}>
          <p>
            {aviso.fallan.length > 0 && `${t('No se pudo sincronizar {cuentas}.', { cuentas: aviso.fallan.map((c) => c.nombre).join(', ') })} `}
            {aviso.desde != null && `${t('Última sincronización: {cuando}.', { cuando: cuando(aviso.desde) })} `}
            {t('Puede faltar algún evento nuevo.')}
          </p>
          <button type="button" className={s.calEnlace} onClick={sincronizar}>
            {t('Sincronizar ahora')}
          </button>
        </div>
      )}
      {estado.cuentas.length === 0 && <p className={s.sub}>{t('Añade tus calendarios de Google, Microsoft u otros (personales y de trabajo): cada uno con su color.')}</p>}
      <ul className={s.calCuentas}>
        {estado.cuentas.map((c) => (
          <li key={c.id} className={s.calCuenta}>
            <div className={s.calCuentaFila}>
              <ColorPunto color={c.color} etiqueta={t('Color de {cuenta}', { cuenta: c.nombre })} onColor={(color) => hacer(api?.googleCalendarioColor?.(c.id, null, color))} />
              <button type="button" className={s.calCuentaNombre} aria-expanded={!!abiertas[c.id]} onClick={() => setAbiertas((a) => ({ ...a, [c.id]: !a[c.id] }))}>
                <b>{c.nombre}</b>
                <small>
                  {NOMBRE_PROVEEDOR[c.proveedor ?? 'google']} · {c.error ? t('No se pudo sincronizar: {motivo}', { motivo: c.error }) : haceCuanto(c.sincronizada)}
                </small>
              </button>
              {quitando === c.id ? (
                <span className={s.calQuitar}>
                  <button type="button" className={s.calEnlace} onClick={() => (setQuitando(null), hacer(api?.googleCalendarioQuitarCuenta?.(c.id)))}>
                    {t('Quitar')}
                  </button>
                  <button type="button" className={s.calEnlace} onClick={() => setQuitando(null)}>
                    {t('Cancelar')}
                  </button>
                </span>
              ) : (
                <button type="button" className={s.calIconoBtn} aria-label={t('Quitar la cuenta {cuenta}', { cuenta: c.nombre })} title={t('Quitar la cuenta')} onClick={() => setQuitando(c.id)}>
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              )}
            </div>
            {abiertas[c.id] && c.calendarios.length > 0 && (
              <ul className={s.calCalendarios}>
                {c.calendarios.map((k) => (
                  <li key={k.id} className={s.calCuentaFila}>
                    <input type="checkbox" checked={k.visible} aria-label={t('Ver {calendario}', { calendario: k.nombre })} onChange={(e) => hacer(api?.googleCalendarioVer?.(c.id, k.id, e.target.checked))} style={{ accentColor: k.color }} />
                    <ColorPunto color={k.color} etiqueta={t('Color de {cuenta}', { cuenta: k.nombre })} onColor={(color) => hacer(api?.googleCalendarioColor?.(c.id, k.id, color))} />
                    <span className={s.calCalNombre}>{k.nombre}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {botonesAnadir}
      {error && <p className={s.calError}>{error}</p>}
    </div>
  )
}

/** Un punto de color que, al pulsarlo, deja elegir otro de la paleta. */
function ColorPunto({ color, etiqueta, onColor }: { color: string; etiqueta: string; onColor: (c: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <span className={s.calColorCaja}>
      <button type="button" className={s.calPunto} style={{ ['--c' as string]: color }} aria-label={etiqueta} title={etiqueta} aria-expanded={abierto} onClick={() => setAbierto((x) => !x)} />
      {abierto && (
        <span className={s.calPaleta} role="radiogroup" aria-label={etiqueta}>
          {COLORES_CUENTA.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={c === color}
              aria-label={c}
              className={s.calPunto}
              style={{ ['--c' as string]: c }}
              onClick={() => (setAbierto(false), onColor(c))}
            />
          ))}
        </span>
      )}
    </span>
  )
}

/** La ficha de un evento al pulsarlo, como la de Google Calendar: color, nombre, cuándo, dónde, detalles y de qué calendario. */
function FichaEvento({ evento, google, projectId, onClose }: { evento: Evento; google: EstadoGoogleCalendario | null; projectId?: string; onClose: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onClose])
  const g = evento.google
  const n = evento.nota
  const inicio = g?.at ?? n?.at ?? evento.at
  const cuenta = g ? google?.cuentas?.find((c) => c.id === g.cuenta) : undefined
  const calendario = g ? cuenta?.calendarios.find((k) => k.id === g.calendario) : undefined
  const texto = g?.texto ?? n?.texto
  return (
    <div className={s.fichaFondo} onClick={onClose}>
      <div className={s.ficha} role="dialog" aria-modal="true" aria-label={evento.titulo} onClick={(e) => e.stopPropagation()}>
        <div className={s.fichaBarra}>
          {n && projectId && (
            <button type="button" className={s.calIconoBtn} aria-label={t('Borrar')} title={t('Borrar')} onClick={() => (void api?.borrarNotaCalendario(projectId, n.id).catch(() => undefined), onClose())}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
          )}
          <button type="button" className={s.calIconoBtn} aria-label={t('Cerrar')} title={t('Cerrar')} onClick={onClose} autoFocus>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className={s.fichaFila}>
          <span className={s.fichaColor} style={{ ['--c' as string]: colorDe(evento) }} aria-hidden="true" />
          <div>
            <h3 className={s.fichaTitulo}>{evento.titulo}</h3>
            <p className={s.fichaCuando}>{g ? cuandoEvento(g) : `${fechaLarga(inicio)} · ${hora(inicio)}`}</p>
          </div>
        </div>
        {g?.ubicacion && (
          <div className={s.fichaFila}>
            <MapPin size={18} aria-hidden="true" />
            <span>{g.ubicacion}</span>
          </div>
        )}
        {g?.invitados && (
          <div className={s.fichaFila}>
            <Users size={18} aria-hidden="true" />
            <span>
              {g.invitados.total === 1 ? t('1 invitado') : t('{n} invitados', { n: g.invitados.total })}
              {g.invitados.si > 0 && <small className={s.fichaSub}>{t('{n} sí', { n: g.invitados.si })}</small>}
            </span>
          </div>
        )}
        {texto && (
          <div className={s.fichaFila}>
            <AlignLeft size={18} aria-hidden="true" />
            <span className={s.fichaTexto}>{conEnlaces(texto)}</span>
          </div>
        )}
        <div className={s.fichaFila}>
          {n?.tipo === 'recordatorio' ? <Bell size={18} aria-hidden="true" /> : <CalendarDays size={18} aria-hidden="true" />}
          <span>
            {g
              ? // Un calendario principal se llama como el correo: ahí se enseña el nombre de la cuenta.
                (calendario?.nombre && !calendario.nombre.includes('@') && calendario.nombre !== 'Calendar' ? calendario.nombre : (cuenta?.nombre ?? NOMBRE_PROVEEDOR[cuenta?.proveedor ?? 'google']))
              : n?.tipo === 'recordatorio'
                ? t('Recordatorio de kywai · {quien}', { quien: n.agente ?? t('Tú') })
                : t('Nota de kywai · {quien}', { quien: n?.agente ?? t('Tú') })}
          </span>
        </div>
        {n?.informe && projectId && (
          // El «Resumen del día» trae su informe detallado (.md) y, si se pudo hacer, el mismo en PDF.
          <div className={s.fichaInformes}>
            <button type="button" className={s.fichaAbrir} onClick={() => (useCowork.getState().openPreview([{ projectId, relPath: n.informe!, name: n.informe!.split('/').pop()!, mime: 'text/markdown' }]), onClose())}>
              <FileText size={16} aria-hidden="true" />
              {t('Ver informe completo')}
            </button>
            {n.informePdf && (
              <button type="button" className={s.fichaAbrir} onClick={() => (useCowork.getState().openPreview([{ projectId, relPath: n.informePdf!, name: n.informePdf!.split('/').pop()!, mime: 'application/pdf' }]), onClose())}>
                <FileDown size={16} aria-hidden="true" />
                {t('Informe en PDF')}
              </button>
            )}
          </div>
        )}
        {g?.enlace && (
          <button type="button" className={s.fichaAbrir} onClick={() => void api?.openExternal(g.enlace!)}>
            <ExternalLink size={16} aria-hidden="true" />
            {abrirEn(cuenta)}
          </button>
        )}
      </div>
    </div>
  )
}

/** «Abrir en Google Calendar», «Abrir en Outlook» o, en un calendario por enlace, «Abrir enlace». */
function abrirEn(cuenta: CuentaGoogle | undefined): string {
  const p = cuenta?.proveedor ?? 'google'
  return p === 'ical' ? t('Abrir enlace') : t('Abrir en {app}', { app: NOMBRE_PROVEEDOR[p] })
}

/** El texto con sus enlaces pulsables (se abren en el navegador). */
function conEnlaces(texto: string): ReactNode[] {
  return texto.split(/(https?:\/\/[^\s<>"]+)/g).map((trozo, i) =>
    i % 2 ? (
      <a key={i} href={trozo} className={s.fichaEnlace} onClick={(e) => (e.preventDefault(), void api?.openExternal(trozo))}>
        {trozo.replace(/^https?:\/\//, '').slice(0, 48)}
        {trozo.replace(/^https?:\/\//, '').length > 48 ? '…' : ''}
      </a>
    ) : (
      trozo
    )
  )
}

const fechaLarga = (ms: number): string => mayuscula(new Date(ms).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }))

/** «Jueves, 24 de diciembre», «14 – 19 de noviembre» o «Martes, 15 de septiembre · 4:05 – 6:10». */
function cuandoEvento(e: EventoGoogle): string {
  if (e.todoElDia) {
    const ultimo = e.fin ? e.fin - 1 : e.at
    if (dayKey(ultimo) === dayKey(e.at)) return fechaLarga(e.at)
    // Como Google: «8 – 12 de diciembre de 2026» (el mes y el año solo una vez si coinciden).
    return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', year: 'numeric' }).formatRange(e.at, ultimo)
  }
  if (!e.fin) return `${fechaLarga(e.at)} · ${hora(e.at)}`
  if (dayKey(e.fin) === dayKey(e.at)) return `${fechaLarga(e.at)} · ${hora(e.at)} – ${hora(e.fin)}`
  return `${fechaLarga(e.at)}, ${hora(e.at)} – ${fechaLarga(e.fin)}, ${hora(e.fin)}`
}
