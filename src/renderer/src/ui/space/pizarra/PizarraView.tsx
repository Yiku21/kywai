// Pizarras colaborativas: el lienzo en vivo. Mundo infinito con pan y zoom, herramientas (notas, texto,
// formas, líneas, garabato e imágenes), selección (mover, redimensionar, rotar, colores, bloquear, duplicar,
// borrar), presencia de los demás (cursores) y exportación a PNG/PDF. El contenido vive en el documento
// Yjs (pizarraDoc.ts); la sync (pizarraSync.ts) manda lo local y trae lo de los demás: lo que haces aquí lo
// ven todos al momento y queda guardado en el servidor.
import { useEffect, useRef, useState } from 'react'
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceBetween, AlignStartHorizontal,
  AlignStartVertical, AlignVerticalSpaceBetween, ArrowLeft, Bot, BringToFront, Circle, Copy, Diamond, Download, Hand, Lock, LockOpen, Maximize2, Minus, MoveUpRight, Slash, MoreHorizontal,
  Accessibility, EllipsisVertical, Eye, Grid3x3, Keyboard, Minimize2, SquareDashedMousePointer, ZoomIn, ChevronLeft, ChevronRight, FilePlus2, Frame, LayoutTemplate, MessageSquare, MousePointer2, Paperclip, Pencil, Plus, Presentation, Redo2, SlidersHorizontal, Smile, Square, Sticker, StickyNote, ThumbsUp, Trash2, Triangle, Type, Undo2, Users, X,
  Shapes, ImageDown, ChevronUp, ChevronDown, LayoutList, PenLine, Highlighter, Eraser, Timer, Map as IconoMapa
} from 'lucide-react'
import { PizarraMinimapa } from './PizarraMinimapa'
import { locale, t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { PizarraSync } from '@/lib/pizarraSync'
import {
  agregarComentario, agregarItem, agregarReaccion, agregarVoto, borrarComentario, crearHistorial, dibujarPlantilla, eliminarItem, leerAjustes,
  agregarMarco, eliminarMarco, leerComentarios, leerCronometro, ponerCronometro, leerReunion, ponerReunion, leerVotacion, ponerVotacion, tipoVotoSesion, leerItem, leerItems, leerMarcos, leerReacciones, leerVotos, parcheItem, parcheMarco, ponerAjustes, quitarReaccion, quitarVoto, resolverComentario, responderComentario,
  suscribirCambios, type PizarraDoc
} from '@/lib/pizarraDoc'
import type { PizarraAjustes, PizarraItem, PizarraPresencia, PizarraTipo } from '@shared/pizarraItems'
import { PIZARRA_AJUSTES_BASE, PIZARRA_COLORES_FORMA, PIZARRA_COLORES_NOTA } from '@shared/pizarraItems'
import { PizarraItemView } from './PizarraItemView'
import { cajaPizarra, exportarImagen, exportarPDF } from './pizarraExport'
import { aJSON, aMarkdown, textoPlano } from './pizarraExportTexto'
import { etiquetasDe } from './pizarraEtiquetas'
import type { UndoManager } from 'yjs'
import { PizarraAjustesMenu } from './PizarraAjustesMenu'
import { PizarraMenuTablero, type Entrada } from './PizarraMenuTablero'
import { PizarraAtajos } from './PizarraAtajos'
import { PizarraAsistenteBarra } from './PizarraAsistenteBarra'
import { PizarraBarraMiro, PizarraFiltro } from './PizarraBarraMiro'
import { PizarraBarraTexto } from './PizarraBarraTexto'
import { PizarraFormasPanel, type FormaElegida } from './PizarraFormasPanel'
import { PizarraBarraLinea, esLineaEditable } from './PizarraBarraLinea'
import { PizarraBarraNota, conExtras } from './PizarraBarraNota'
import { PizarraBarraImagen, esImagen } from './PizarraBarraImagen'
import { CronometroVisible, MenuCronometro } from './PizarraCronometro'
import { GrabadorTalktrack, ReproductorTalktrack } from './PizarraTalktrack'
import { anadirPaso, formatoGrabacion, pasosDe, type PasoTalktrack } from './talktrackPasos'
import { AvisoReunion, BarraVotacion, MenuReunion, ResultadosVotacion, VotoSesion, resultadosVotacion, votacionAbierta, votosGastados } from './PizarraReunion'

/** Lo que se puede ampliar con el «+» de Miro: notas, formas y textos sueltos (no fichas). */
const esConectable = (it: { kind: string; data: Record<string, unknown> }): boolean =>
  ['stickyNote', 'rectangle', 'ellipse', 'rhombus', 'triangle'].includes(it.kind) || (it.kind === 'text' && it.data.documento !== true && it.data.pegatina !== true)
import { opcionesLinea } from './pizarraLineas'
import { cambiosDeEstilo, cambiosOcultar, cambiosSinEstilo, convertir, esDelTipo, peticionTraducir, type Convertible } from './pizarraEstilos'
import { promptAsistente } from './pizarraAsistente'
import { conTextoParcial } from './pizarraAgenteVivo'
import { factorDeZoom, ruedaAcerca } from './pizarraUtil'
import { useAgenteVivo } from './useAgenteVivo'
import { api } from '@/lib/api'
import { canTalkLive, startLiveVoice, stopLiveVoice, useLiveVoice } from '@/lib/liveVoice'
import { registrarPizarraParaLaVoz } from './encargoVoz'
import { chatBarra } from './chatBarra'
import { PizarraChat, avisoDelChat, useChatBarra } from './PizarraChat'
import { useCowork } from '@/store/cowork'
import { PizarraCompartirChat } from './PizarraCompartirChat'
import { PizarraBarras } from './PizarraBarras'
import { geometriaBarras } from './pizarraBarrasGeo'
import { HiloComentario, Insignias, NuevoComentario, PinComentario, SelectorEmoji } from './PizarraSocial'
import { PizarraPegatinas } from './PizarraPegatinas'
import { PizarraAnadirMenu } from './PizarraAnadirMenu'
import { PizarraPlantillasDialog } from './PizarraPlantillasDialog'
import { PLANTILLAS_RAPIDAS, centrarPlano, guardarMiPlantilla, leerMisPlantillas, planoDeMia, plantillaPorId, type CategoriaPlantilla, type Plano } from './pizarraPlantillas'
import { PizarraMenuContextual, type AccionMenu } from './PizarraMenuContextual'
import { clonarPara, copiarEstilo, copiarItems, hayCopiados, leerCopiados, leerEstilo, reordenarVarios, tieneColor, tieneFormato, tieneTexto, type ModoOrden } from './pizarraAcciones'
import { ASAS, alinear, cajaDeTodos, distribuir, enCuadro, redimensionarCaja, type Asa, type Caja, type ModoAlinear } from './pizarraSeleccion'
import {
  colorMarco, descargarBlob, hijosDeMarco, dimensionesImagen, escalonesLienzo, fondoClaro, guardarPrefs, hexSha256, leerPrefs, mimeDeNombre, type AnchoLienzo, type PizarraPrefs
} from './pizarraUtil'
import { COLORES_TONO, tonoDe } from '@shared/pizarraFicha'
import s from './PizarraView.module.css'

/** Los marcos de estado («Hecho», «En marcha», «Esperando…», «Fallos», «Ideas») llevan una franja de su color arriba, como en Miro. */
/** Los colores de fondo que se pueden dar a un marco (el primero, '', es el gris de siempre). */
/** Los formatos de marco de Miro: el marco toma ese tamaño sin moverse de su esquina. */
const FORMATOS_MARCO: Array<{ id: string; nombre: string; w: number; h: number }> = [
  { id: 'a4', nombre: 'A4 vertical', w: 794, h: 1123 },
  { id: 'a4h', nombre: 'A4 horizontal', w: 1123, h: 794 },
  { id: 'carta', nombre: 'Carta', w: 816, h: 1056 },
  { id: '169', nombre: '16:9', w: 1280, h: 720 },
  { id: '43', nombre: '4:3', w: 1024, h: 768 },
  { id: '11', nombre: '1:1', w: 1080, h: 1080 },
  { id: 'movil', nombre: 'Móvil', w: 390, h: 844 },
  { id: 'tablet', nombre: 'Tableta', w: 768, h: 1024 },
  { id: 'escritorio', nombre: 'Escritorio', w: 1440, h: 1024 }
]
const COLORES_MARCO = ['', '#fef3c7', '#dcfce7', '#dbeafe', '#fce7f3', '#ede9fe', '#ffedd5', '#f1f5f9', '#1e293b', '#134e4a']

function estiloTonoMarco(nombre: string): React.CSSProperties {
  const tono = tonoDe(nombre)
  return tono ? { borderTop: `6px solid ${COLORES_TONO[tono].fuerte}` } : {}
}

/** Una pizarra abierta: lo que dio el portal (url en vivo, token y permiso). */
export interface PizarraAbierta {
  id: string
  nombre: string
  colab: string
  acceso: string | null
  permiso: 'colaborar' | 'ver'
  soy: 'dueno' | 'miembro'
  /** Plantilla con la que se creó (se dibuja la primera vez que se abre, si sigue vacía). */
  plantilla: string
}

interface Props {
  pizarra: PizarraAbierta
  yo: { uid: string; nombre: string; color: string }
  onVolver: () => void
  /** Abre el diálogo de compartir (lo pone el panel). */
  onCompartir?: () => void
  /** Renombra la pizarra (solo el dueño; lo hace el panel con la capa social). */
  onRenombrar?: (nombre: string) => void
  /** Pide al portal un acceso nuevo (dirección en vivo y token): si la conexión no se logra, el que había puede estar viejo. */
  onRenovar?: () => Promise<{ colab: string; acceso: string | null } | null>
}

type Herramienta =
  | 'seleccionar' | 'mano' | 'nota' | 'texto' | 'rectangulo' | 'elipse' | 'rombo' | 'triangulo'
  | 'linea' | 'flecha' | 'lapis' | 'imagen' | 'comentario' | 'marco'
type P = { x: number; y: number }
type Gestos =
  | { tipo: 'pan'; ultimo: P; derecho?: { inicio: P; movido: boolean } }
  | { tipo: 'mover'; id: string; inicio: P; orig: P; todos: Array<{ id: string; x: number; y: number }> }
  | { tipo: 'marquee'; inicio: P; previos: string[] }
  | { tipo: 'marcoMover'; id: string; inicio: P; orig: P; hijos: Array<{ id: string; x: number; y: number }> }
  | { tipo: 'marcoRedim'; id: string; inicio: P; origW: number; origH: number }
  | { tipo: 'dibujarMarco'; inicio: P }
  | { tipo: 'redim'; id: string; asa: Asa; orig: { x: number; y: number; w: number; h: number; rotation: number }; proporcion: boolean }
  | { tipo: 'rotar'; id: string; centro: P }
  | { tipo: 'dibujar'; inicio: P; fin: P; kind: 'linea' | 'flecha' | 'lapis'; puntos: P[] }
  | { tipo: 'goma' }

type FormatoExport = 'png' | 'jpg' | 'webp' | 'pdf' | 'md' | 'json'

/** Lo que se escribe en el portapapeles del sistema al copiar objetos: al pegar, si coincide, se pegan los objetos. */
const MARCA_PORTAPAPELES = 'kywai-pizarra:copiado'

const HERRAMIENTAS: Array<{ id: Herramienta; icono: typeof Square; texto: string }> = [
  { id: 'seleccionar', icono: MousePointer2, texto: 'Seleccionar (V)' },
  { id: 'mano', icono: Hand, texto: 'Mover el lienzo (H)' },
  { id: 'nota', icono: StickyNote, texto: 'Nota (N)' },
  { id: 'texto', icono: Type, texto: 'Texto (T)' },
  { id: 'rectangulo', icono: Square, texto: 'Rectángulo (R)' },
  { id: 'elipse', icono: Circle, texto: 'Elipse (E)' },
  { id: 'rombo', icono: Diamond, texto: 'Rombo (D)' },
  { id: 'triangulo', icono: Triangle, texto: 'Triángulo (G)' },
  { id: 'linea', icono: Slash, texto: 'Línea (L)' },
  { id: 'flecha', icono: MoveUpRight, texto: 'Flecha (A)' },
  { id: 'lapis', icono: Pencil, texto: 'Dibujar a mano (P)' },
  { id: 'marco', icono: Frame, texto: 'Marco (F)' },
  { id: 'comentario', icono: MessageSquare, texto: 'Comentario (C)' },
  { id: 'imagen', icono: Paperclip, texto: 'Adjuntar un archivo o una imagen (I)' }
]

export function PizarraView({ pizarra, yo, onVolver, onCompartir, onRenombrar, onRenovar }: Props) {
  const [sync, setSync] = useState<PizarraSync | null>(null)
  // La dirección en vivo y el token: salen del portal al abrir, pero pueden quedarse viejos (la pizarra se abrió antes de que
  // el servidor estuviera listo, el servidor cambió de sitio, el token caducó). Si no se logra conectar, se piden de nuevo.
  const [acc, setAcc] = useState({ colab: pizarra.colab, acceso: pizarra.acceso })
  const accRef = useRef(acc)
  accRef.current = acc
  const onRenovarRef = useRef(onRenovar)
  onRenovarRef.current = onRenovar
  const renovando = useRef(false)
  const renovarAcceso = async (): Promise<void> => {
    if (!onRenovarRef.current || renovando.current) return
    renovando.current = true
    try {
      const n = await onRenovarRef.current()
      if (n && n.colab && (n.colab !== accRef.current.colab || n.acceso !== accRef.current.acceso)) setAcc({ colab: n.colab, acceso: n.acceso })
    } catch {
      /* sin portal ahora: se vuelve a intentar más tarde */
    } finally {
      renovando.current = false
    }
  }
  // Sin dirección (el portal aún no tenía el servidor de pizarras): se pregunta cada 10 s hasta que la haya.
  useEffect(() => {
    if (acc.colab) return
    const en = window.setInterval(() => void renovarAcceso(), 10000)
    return () => window.clearInterval(en)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acc.colab])
  const [, setTick] = useState(0)
  // La vista (mover y zoom) se aplica al momento sobre el DOM y solo se pasa a React cada ~110 ms: así mover y hacer zoom no
  // repinta todos los objetos en cada rueda o cada arrastre (con cientos de objetos se notaba a tirones). `vista` es lo último
  // que ya vio React (lo usan los cursores, la barra flotante y el %); `vistaRef` es lo más reciente.
  const [vista, setVistaReact] = useState({ x: 60, y: 60, zoom: 1 })
  const mundoRef = useRef<HTMLDivElement>(null)
  const reticulaRef = useRef<HTMLDivElement>(null)
  const vistaPendiente = useRef<number | null>(null)
  const [herramienta, setHerramienta] = useState<Herramienta>('seleccionar')
  // La selección es una lista (cuadro de selección, Mayús+clic, Ctrl+A); `seleccion` es el objeto cuando hay uno solo.
  const [seleccionIds, setSeleccionIds] = useState<string[]>([])
  const seleccion = seleccionIds.length === 1 ? seleccionIds[0] : null
  const setSeleccion = (id: string | null): void => setSeleccionIds(id ? [id] : [])
  const [marcoSel, setMarcoSel] = useState<string | null>(null)
  const [renombrandoMarco, setRenombrandoMarco] = useState<string | null>(null)
  const [previaMarco, setPreviaMarco] = useState<Caja | null>(null)
  const [presentando, setPresentando] = useState<number | null>(null)
  const [pegatinas, setPegatinas] = useState(false)
  const [formas, setFormas] = useState(false)
  const [minimapa, setMinimapa] = useState(false)
  const [listaMarcos, setListaMarcos] = useState(false)
  const [menuCrono, setMenuCrono] = useState(false)
  const [menuReunion, setMenuReunion] = useState(false)
  // Talktrack: la grabación en curso y el que se está reproduciendo.
  const [grabacion, setGrabacion] = useState<{ stream: MediaStream; inicio: number } | null>(null)
  const grabador = useRef<{ rec: MediaRecorder; trozos: Blob[]; pasos: PasoTalktrack[]; latido: number; descartar: boolean } | null>(null)
  const [reproduciendo, setReproduciendo] = useState<{ url: string; tipo: string; pasos: PasoTalktrack[]; autor: string } | null>(null)
  // Si sigo a quien trae a todos (se puede dejar de seguir) y si ya cerré los resultados de esta votación.
  const [sigoReunion, setSigoReunion] = useState(true)
  const [resultadosVistos, setResultadosVistos] = useState<string | null>(null)
  // El lápiz de Miro: bolígrafo, marcador (ancho y translúcido) o goma; con su color y grosor.
  const [lapiz, setLapiz] = useState<{ modo: 'boligrafo' | 'marcador' | 'goma'; color: string; grosor: number }>({ modo: 'boligrafo', color: '#1e293b', grosor: 3 })
  // Una herramienta «fija» (doble clic en ella) sigue activa después de cada uso; si no, vuelve a Seleccionar.
  const [fija, setFija] = useState(false)
  const fijaRef = useRef(fija)
  fijaRef.current = fija
  const [anadir, setAnadir] = useState(false)
  const [atajos, setAtajos] = useState(false)
  const [compartirChat, setCompartirChat] = useState<PizarraItem | null>(null)
  const [pantallaCompleta, setPantallaCompleta] = useState(false)
  const [galeria, setGaleria] = useState<{ cat: CategoriaPlantilla | 'mias' | null } | null>(null)
  const [hilo, setHilo] = useState<string | null>(null)
  const [borradorCom, setBorradorCom] = useState<{ x: number; y: number; objeto: string } | null>(null)
  const [emojis, setEmojis] = useState(false)
  const [marquesina, setMarquesina] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const [previa, setPrevia] = useState<PizarraItem | null>(null)
  const [estado, setEstado] = useState<{ conectado: boolean; error?: string }>({ conectado: false })
  const [presencia, setPresencia] = useState<PizarraPresencia[]>([])
  const [permiso, setPermiso] = useState(pizarra.permiso)
  const [aviso, setAviso] = useState<string | null>(null)
  const [menu, setMenu] = useState<'exportar' | 'ajustes' | 'tablero' | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [renombrando, setRenombrando] = useState(false)
  const gestos = useRef<Gestos | null>(null)
  /** El menú contextual que llegó con el botón derecho aún pulsado (macOS): se abre al soltar si no se movió la pizarra. */
  const menuPendiente = useRef<{ x: number; y: number; id: string | null } | null>(null)
  /** Cuándo se soltó el botón derecho tras mover la pizarra (para no abrir el menú que llega justo después). */
  const panDerechoReciente = useRef(0)
  const viewportRef = useRef<HTMLDivElement>(null)
  const vistaRef = useRef(vista)
  if (vistaPendiente.current === null) vistaRef.current = vista
  const setVista = (n: { x: number; y: number; zoom: number } | ((v: { x: number; y: number; zoom: number }) => { x: number; y: number; zoom: number })): void => {
    const next = typeof n === 'function' ? n(vistaRef.current) : n
    vistaRef.current = next
    if (mundoRef.current) mundoRef.current.style.transform = `translate(${next.x}px, ${next.y}px) scale(${next.zoom})`
    const g = reticulaRef.current
    if (g) {
      const tam = Number(g.dataset.tam) || 24
      g.style.backgroundSize = `${tam * next.zoom}px ${tam * next.zoom}px`
      g.style.backgroundPosition = `${next.x}px ${next.y}px`
    }
    if (vistaPendiente.current === null) {
      vistaPendiente.current = window.setTimeout(() => {
        vistaPendiente.current = null
        setVistaReact(vistaRef.current)
      }, 110)
    }
  }
  useEffect(
    () => () => {
      if (vistaPendiente.current !== null) window.clearTimeout(vistaPendiente.current)
    },
    []
  )
  const docRef = useRef<PizarraDoc | null>(null)
  const plantillaPendiente = useRef(!!pizarra.plantilla)
  const ajustado = useRef(false)
  const ultimoCursor = useRef<P & { t: number }>({ x: 0, y: 0, t: 0 })
  const archivoRef = useRef<HTMLInputElement>(null)
  const puntoImagen = useRef<P | null>(null)
  // Lo personal de cada uno (la rueda, los cursores) y la barra espaciadora para mover el lienzo.
  const [prefs, setPrefs] = useState<PizarraPrefs>(leerPrefs)
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs
  const espacio = useRef(false)
  const [arrastrandoArchivo, setArrastrandoArchivo] = useState(false)
  // El menú de clic derecho (en píxeles del lienzo) y el historial de deshacer.
  const [ctx, setCtx] = useState<{ x: number; y: number; id: string | null; punto: P } | null>(null)
  const historial = useRef<UndoManager | null>(null)
  // Los archivos de la pizarra se piden al servidor con el token (no se pueden poner en un <img> directo): se
  // guardan como blob y se enseñan desde ahí.
  const blobs = useRef(new Map<string, string>())
  const pidiendo = useRef(new Set<string>())

  const soloLectura = permiso === 'ver'
  const doc = sync?.doc ?? null
  const items = doc ? leerItems(doc) : []
  // Lo que crean los agentes no sale de golpe: su cursor va objeto por objeto y escribe el texto (useAgenteVivo).
  const agenteVivo = useAgenteVivo(items, !!sync?.completo)
  const itemsVisibles = items.filter((i) => !agenteVivo.ocultos.has(i.id)).map((i) => conTextoParcial(i, agenteVivo.parciales))
  const ajustes: PizarraAjustes = doc ? leerAjustes(doc) : PIZARRA_AJUSTES_BASE
  const sel = seleccion ? items.find((i) => i.id === seleccion) ?? null : null
  const selItems = items.filter((i) => seleccionIds.includes(i.id))
  const marcos = doc ? leerMarcos(doc) : []
  const comentarios = doc ? leerComentarios(doc) : []
  const votos = doc ? leerVotos(doc) : []
  const reacciones = doc ? leerReacciones(doc) : []
  const cronometro = doc ? leerCronometro(doc) : null
  const reunion = doc ? leerReunion(doc) : null
  const soyLider = !!reunion && reunion.lider === yo.uid
  const votacion = doc ? leerVotacion(doc) : null
  const [ahoraVoto, setAhoraVoto] = useState(Date.now())
  const votoAbierto = votacionAbierta(votacion, ahoraVoto)
  const quedanVotos = votacion ? Math.max(0, votacion.porPersona - votosGastados(votos, votacion, yo.uid)) : 0

  // ---------- la sync: un WebSocket por pizarra (D21) ----------
  useEffect(() => {
    if (!acc.colab) return
    const s = new PizarraSync({
      base: acc.colab,
      id: pizarra.id,
      token: acc.acceso,
      yo,
      onEstado: setEstado,
      onFallos: () => void renovarAcceso(),
      onSacado: () => {
        setAviso(t('Ya no estás en esta pizarra'))
        onVolver()
      },
      onRol: (r) => setPermiso(r === 'ver' ? 'ver' : 'colaborar'),
      onDeny: (m) => setAviso(m || t('Ahora solo puedes ver esta pizarra'))
    })
    docRef.current = s.doc
    const um = crearHistorial(s.doc)
    historial.current = um
    const avisaHistorial = (): void => setTick((c) => c + 1)
    um.on('stack-item-added', avisaHistorial)
    um.on('stack-item-popped', avisaHistorial)
    const off = suscribirCambios(s.doc, () => {
      // El dueño crea con plantilla: el primer estado completo, si la pizarra sigue vacía, se dibuja.
      if (plantillaPendiente.current && s.completo && leerItems(s.doc).length === 0 && pizarra.permiso !== 'ver') {
        plantillaPendiente.current = false
        dibujarPlantilla(s.doc, pizarra.plantilla, yo.uid)
      }
      if (!ajustado.current && s.completo) {
        ajustado.current = true
        window.requestAnimationFrame(ajustarVista)
      }
      setTick((c) => c + 1)
    })
    const offP = s.suscribirPresencia(() => setPresencia(s.obtenerPresencia()))
    setSync(s)
    s.conectar()
    return () => {
      off()
      offP()
      um.destroy()
      historial.current = null
      s.desconectar()
      docRef.current = null
      setSync(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pizarra.id, acc.colab, acc.acceso])

  useEffect(() => {
    if (!aviso) return
    const en = window.setTimeout(() => setAviso(null), 3500)
    return () => window.clearTimeout(en)
  }, [aviso])

  // Si el agente va a escribir fuera de lo que se ve, la vista le sigue (centra su cursor) para que se le vea trabajar.
  useEffect(() => {
    const c = agenteVivo.cursor
    const r = viewportRef.current
    if (!c || !r) return
    const v = vistaRef.current
    const px = c.x * v.zoom + v.x
    const py = c.y * v.zoom + v.y
    if (px < 40 || py < 40 || px > r.clientWidth - 40 || py > r.clientHeight - 90) setVista((a) => ({ ...a, x: r.clientWidth / 2 - c.x * a.zoom, y: r.clientHeight / 2 - c.y * a.zoom }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agenteVivo.cursor?.x, agenteVivo.cursor?.y])

  // ---------- vista (pan/zoom) ----------
  const aMundo = (cx: number, cy: number): P => {
    const r = viewportRef.current?.getBoundingClientRect()
    const v = vistaRef.current
    return { x: (cx - (r?.left ?? 0) - v.x) / v.zoom, y: (cy - (r?.top ?? 0) - v.y) / v.zoom }
  }

  const ajustarVista = (): void => {
    const el = viewportRef.current
    const d = docRef.current
    if (!el || !d) return
    const lista = leerItems(d)
    const r = el.getBoundingClientRect()
    if (!lista.length) {
      setVista({ x: 60, y: 60, zoom: 1 })
      return
    }
    const caja = cajaPizarra(lista)
    // La barra de herramientas tapa la izquierda y el asistente la parte de abajo: se encaja en lo que queda libre.
    const izq = r.width > 560 ? 84 : 0
    const abajo = r.height > 520 ? 90 : 0
    const libreW = r.width - izq
    const libreH = r.height - abajo
    const z = Math.max(0.08, Math.min(2, libreW / caja.w, libreH / caja.h))
    setVista({ x: izq + (libreW - caja.w * z) / 2 - caja.x * z, y: (libreH - caja.h * z) / 2 - caja.y * z, zoom: z })
  }

  // La rueda acerca y aleja en el punto del cursor (con Mayús mueve de lado) y arrastrar el fondo mueve el lienzo; con Ctrl
  // siempre hay zoom (también el gesto de pellizcar). En «Mi vista» se puede fijar para que la rueda siempre mueva o siempre haga zoom.
  // El listener es no pasivo para poder detener el desplazamiento de la página.
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    let ultimaRueda: { t: number; acerca: boolean } | null = null
    const fn = (e: WheelEvent): void => {
      e.preventDefault()
      setCtx(null)
      const v = vistaRef.current
      const r = el.getBoundingClientRect()
      const cx = e.clientX - r.left
      const cy = e.clientY - r.top
      const rueda = prefsRef.current.rueda
      let acerca = (rueda === 'zoom' && !e.shiftKey) || e.ctrlKey || e.metaKey
      if (!acerca && rueda === 'auto' && !e.shiftKey) {
        ultimaRueda = ruedaAcerca(ultimaRueda, e, window.devicePixelRatio || 1)
        acerca = ultimaRueda.acerca
      } else ultimaRueda = null
      if (!acerca) {
        const lado = e.shiftKey && e.deltaX === 0
        setVista({ ...v, x: v.x - (lado ? e.deltaY : e.deltaX), y: v.y - (lado ? 0 : e.deltaY) })
        return
      }
      const zoom = Math.min(4, Math.max(0.08, v.zoom * factorDeZoom(e)))
      const k = zoom / v.zoom
      setVista({ x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, zoom })
    }
    el.addEventListener('wheel', fn, { passive: false })
    return () => el.removeEventListener('wheel', fn)
  }, [pizarra.id])

  // ---------- atajos ----------
  useEffect(() => {
    const fn = (e: KeyboardEvent): void => {
      const tgt = e.target as HTMLElement | null
      if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable)) return
      const d = docRef.current
      const simple = e.key.toLowerCase()
      const ctrl = e.ctrlKey || e.metaKey
      const hay = seleccionIds.length > 0
      if (presentando !== null) {
        if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) {
          e.preventDefault()
          irAMarco(presentando + 1)
        } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) {
          e.preventDefault()
          irAMarco(presentando - 1)
        } else if (e.key === 'Escape') setPresentando(null)
        return
      }
      if (e.key === 'Escape') {
        setMarcoSel(null)
        setSeleccionIds([])
        setEditando(null)
        setHerramienta('seleccionar')
        setFija(false)
        setMenu(null)
        setCtx(null)
      } else if (ctrl && !e.altKey && simple === 'a' && d) {
        e.preventDefault()
        setSeleccionIds(leerItems(d).map((i) => i.id))
      } else if (ctrl && !e.altKey && simple === 'c' && hay) {
        if (copiar(seleccionIds[0])) e.preventDefault()
      } else if (ctrl && !e.altKey && simple === 'x' && hay && !soloLectura) {
        e.preventDefault()
        cortar(seleccionIds[0])
      } else if (ctrl && e.altKey && simple === 'c' && seleccion) {
        e.preventDefault()
        copiarEstiloDe(seleccion)
      } else if (ctrl && e.altKey && simple === 'v' && hay && !soloLectura) {
        e.preventDefault()
        seleccionIds.forEach((id) => pegarEstiloEn(id))
      } else if (ctrl && !e.shiftKey && simple === 'z') {
        e.preventDefault()
        deshacer()
      } else if (ctrl && (simple === 'y' || (e.shiftKey && simple === 'z'))) {
        e.preventDefault()
        rehacer()
      } else if (e.key === 'Tab' && seleccion && seleccionIds.length === 1 && !soloLectura && d) {
        const it = leerItem(d, seleccion)
        if (it && esConectable(it)) {
          e.preventDefault()
          crearConectado(it, e.shiftKey ? 'abajo' : 'derecha')
        }
      } else if (e.key === 'Enter' && seleccion && !soloLectura) {
        editar(seleccion)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && marcoSel && !hay && !soloLectura && d) {
        eliminarMarco(d, marcoSel)
        setMarcoSel(null)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && hay && !soloLectura) {
        borrar(seleccionIds[0])
      } else if (ctrl && simple === 'd' && hay && !soloLectura) {
        e.preventDefault()
        duplicar(seleccionIds[0])
      } else if (ctrl && simple === 'l' && hay && !soloLectura) {
        bloquearAlternar(seleccionIds[0])
      } else if (!ctrl && !e.altKey) {
        const h = HERRAMIENTAS.find((x) => x.texto.endsWith(`(${e.key.toUpperCase()})`))
        if (h) elegirHerramienta(h.id)
      }
    }
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seleccionIds, soloLectura, marcoSel, presentando])

  // ---------- crear ----------
  const zMax = (): number => {
    const d = docRef.current
    if (!d) return 0
    return leerItems(d).reduce((m, i) => Math.max(m, i.z), 0)
  }

  const crear = (kind: PizarraTipo, p: P, w: number, h: number, data: Record<string, unknown>): void => {
    const d = docRef.current
    if (!d) return
    const id = agregarItem(d, {
      kind, x: p.x - w / 2, y: p.y - h / 2, w, h, rotation: 0, z: zMax() + 1, locked: false, data,
      creadoPor: yo.uid, creado: Date.now()
    })
    setSeleccion(id)
    soltarHerramienta()
    if (kind === 'stickyNote' || kind === 'text') setEditando(id)
  }

  /** La goma de Miro: borra los trazos a mano que toca (solo los dibujos, nunca notas ni formas). */
  const borrarTrazosEn = (p: P): void => {
    const d = docRef.current
    if (!d || soloLectura) return
    const radio = 10 / vistaRef.current.zoom
    for (const it of leerItems(d)) {
      if (it.kind !== 'freehand' || it.locked) continue
      if (p.x < it.x - radio || p.y < it.y - radio || p.x > it.x + it.w + radio || p.y > it.y + it.h + radio) continue
      const pts = Array.isArray(it.data.puntos) ? (it.data.puntos as unknown[]) : []
      const toca = pts.some((q) => Array.isArray(q) && Math.hypot(it.x + Number(q[0]) - p.x, it.y + Number(q[1]) - p.y) <= radio + (Number(it.data.grosor) || 3) / 2)
      if (toca) eliminarItem(d, it.id)
    }
  }
  const alPunteroAbajo = (e: React.PointerEvent): void => {
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return
    const el = viewportRef.current
    if (!el) return
    // Clic derecho y arrastrar mueve la pizarra (como en Miro); si se suelta sin moverse, sale el menú contextual.
    if (e.button === 2) {
      gestos.current = { tipo: 'pan', ultimo: { x: e.clientX, y: e.clientY }, derecho: { inicio: { x: e.clientX, y: e.clientY }, movido: false } }
      menuPendiente.current = null
      el.setPointerCapture?.(e.pointerId)
      return
    }
    setMenu(null)
    setCtx(null)
    setEmojis(false)
    setPegatinas(false)
    setFormas(false)
    setAnadir(false)
    setMarcoSel(null)
    setRenombrandoMarco(null)
    if (herramienta !== 'comentario') setBorradorCom(null)
    if (!(e.target as HTMLElement).closest('[data-pizarra-hilo]')) setHilo(null)
    const p = aMundo(e.clientX, e.clientY)
    const enObjeto = !!(e.target as HTMLElement).closest('[data-pizarra-item]')
    if (e.button === 1 || espacio.current || herramienta === 'mano') {
      gestos.current = { tipo: 'pan', ultimo: { x: e.clientX, y: e.clientY } }
      el.setPointerCapture?.(e.pointerId)
      return
    }
    if (e.button !== 0) return
    if (herramienta === 'seleccionar') {
      // Como en Miro: arrastrar el fondo con el botón izquierdo dibuja un cuadro que selecciona todo lo que toca (con Mayús suma a
      // lo que ya estaba seleccionado); la pizarra se mueve con el botón derecho, la rueda pulsada, Espacio o la mano. Un clic sin
      // arrastrar en el fondo quita la selección.
      if (!enObjeto) {
        if (!e.shiftKey) setSeleccionIds([])
        gestos.current = { tipo: 'marquee', inicio: p, previos: e.shiftKey ? seleccionIds : [] }
        el.setPointerCapture?.(e.pointerId)
      }
      return
    }
    if (herramienta === 'comentario') {
      if (!soloLectura) iniciarComentario(p, (e.target as HTMLElement).closest('[data-pizarra-item]')?.getAttribute('data-pizarra-item') ?? '')
      return
    }
    if (herramienta === 'marco') {
      if (!soloLectura) {
        gestos.current = { tipo: 'dibujarMarco', inicio: p }
        el.setPointerCapture?.(e.pointerId)
      }
      return
    }
    if (soloLectura || !doc || enObjeto) return
    switch (herramienta) {
      case 'nota':
        crear('stickyNote', p, 220, 220, { texto: '', color: PIZARRA_COLORES_NOTA[items.length % PIZARRA_COLORES_NOTA.length] })
        break
      case 'texto':
        crear('text', p, 280, 56, { texto: '', color: '#111827' })
        break
      case 'rectangulo':
        crear('rectangle', p, 200, 140, { color: PIZARRA_COLORES_FORMA[items.length % PIZARRA_COLORES_FORMA.length] })
        break
      case 'elipse':
        crear('ellipse', p, 200, 140, { color: PIZARRA_COLORES_FORMA[items.length % PIZARRA_COLORES_FORMA.length] })
        break
      case 'rombo':
        crear('rhombus', p, 180, 140, { color: PIZARRA_COLORES_FORMA[items.length % PIZARRA_COLORES_FORMA.length] })
        break
      case 'triangulo':
        crear('triangle', p, 180, 150, { color: PIZARRA_COLORES_FORMA[items.length % PIZARRA_COLORES_FORMA.length] })
        break
      case 'linea':
      case 'flecha':
        gestos.current = { tipo: 'dibujar', inicio: p, fin: p, kind: herramienta, puntos: [p] }
        break
      case 'lapis':
        if (lapiz.modo === 'goma') {
          gestos.current = { tipo: 'goma' }
          borrarTrazosEn(p)
        } else gestos.current = { tipo: 'dibujar', inicio: p, fin: p, kind: 'lapis', puntos: [p] }
        break
      case 'imagen':
        puntoImagen.current = p
        archivoRef.current?.click()
        break
    }
    el.setPointerCapture?.(e.pointerId)
  }

  // ---------- mover / redimensionar / rotar / dibujar ----------
  /** Con «Imantar a la retícula», pega la medida al cuadro más cercano. */
  const imanta = (v: number): number => (ajustes.imantar ? Math.round(v / ajustes.reticulaTam) * ajustes.reticulaTam : v)

  const alPunteroMueve = (e: React.PointerEvent): void => {
    const p = aMundo(e.clientX, e.clientY)
    const g = gestos.current
    if (g?.tipo !== 'pan') {
      const ahora = Date.now()
      if (Math.hypot(p.x - ultimoCursor.current.x, p.y - ultimoCursor.current.y) > 4 || ahora - ultimoCursor.current.t > 400) {
        ultimoCursor.current = { x: p.x, y: p.y, t: ahora }
        sync?.moverCursor(p.x, p.y)
      }
    }
    if (!g) return
    if (g.tipo === 'goma') {
      borrarTrazosEn(p)
      return
    }
    const d = docRef.current
    if (g.tipo === 'pan') {
      // El desplazamiento se calcula ANTES: React ejecuta el actualizador más tarde, cuando `g.ultimo` ya cambió
      // y el resultado era siempre 0 (por eso la pizarra no se movía al arrastrar).
      const dx = e.clientX - g.ultimo.x
      const dy = e.clientY - g.ultimo.y
      g.ultimo = { x: e.clientX, y: e.clientY }
      if (g.derecho && !g.derecho.movido && Math.hypot(e.clientX - g.derecho.inicio.x, e.clientY - g.derecho.inicio.y) > 4) g.derecho.movido = true
      setVista((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
      return
    }
    if (!d) return
    if (g.tipo === 'dibujarMarco') {
      setPreviaMarco({ x: Math.min(g.inicio.x, p.x), y: Math.min(g.inicio.y, p.y), w: Math.abs(p.x - g.inicio.x), h: Math.abs(p.y - g.inicio.y) })
      return
    }
    if (g.tipo === 'marcoMover') {
      const dx = Math.round((p.x - g.inicio.x) * 10) / 10
      const dy = Math.round((p.y - g.inicio.y) * 10) / 10
      d.transact(() => {
        parcheMarco(d, g.id, { x: Math.round((g.orig.x + dx) * 10) / 10, y: Math.round((g.orig.y + dy) * 10) / 10 })
        for (const h of g.hijos) parcheItem(d, h.id, { x: Math.round((h.x + dx) * 10) / 10, y: Math.round((h.y + dy) * 10) / 10 })
      })
      return
    }
    if (g.tipo === 'marcoRedim') {
      parcheMarco(d, g.id, { w: Math.max(120, Math.round(g.origW + p.x - g.inicio.x)), h: Math.max(90, Math.round(g.origH + p.y - g.inicio.y)) })
      return
    }
    if (g.tipo === 'marquee') {
      setMarquesina({ x: Math.min(g.inicio.x, p.x), y: Math.min(g.inicio.y, p.y), w: Math.abs(p.x - g.inicio.x), h: Math.abs(p.y - g.inicio.y) })
      setSeleccionIds(Array.from(new Set([...g.previos, ...enCuadro(leerItems(d), g.inicio, p)])))
      return
    }
    if (g.tipo === 'mover') {
      const dx = p.x - g.inicio.x
      const dy = p.y - g.inicio.y
      d.transact(() => {
        for (const o of g.todos) {
          const nx = imanta(Math.round((o.x + dx) * 10) / 10)
          const ny = imanta(Math.round((o.y + dy) * 10) / 10)
          const it = leerItem(d, o.id)
          if (it && (Math.abs(it.x - nx) > 0.01 || Math.abs(it.y - ny) > 0.01)) parcheItem(d, o.id, { x: nx, y: ny })
        }
      })
      return
    }
    if (g.tipo === 'redim') {
      // Las imágenes conservan su forma (Mayús la libera); lo demás es libre (Mayús la conserva).
      const r = redimensionarCaja(g.orig, g.asa, p, { proporcion: e.shiftKey ? !g.proporcion : g.proporcion })
      parcheItem(d, g.id, { x: r.x, y: r.y, w: imanta(r.w), h: imanta(r.h) })
      return
    }
    if (g.tipo === 'rotar') {
      let ang = (Math.atan2(p.y - g.centro.y, p.x - g.centro.x) * 180) / Math.PI + 90
      const paso = e.shiftKey ? 15 : 1
      ang = Math.round(ang / paso) * paso
      parcheItem(d, g.id, { rotation: ((ang % 360) + 360) % 360 })
      return
    }
    // dibujar (líneas y garabato): se muestra una previa local hasta soltar.
    if (g.kind === 'lapis') {
      const ult = g.puntos[g.puntos.length - 1]
      if (Math.hypot(p.x - ult.x, p.y - ult.y) > 2) g.puntos.push(p)
    } else g.fin = p
    const minx = Math.min(...g.puntos.map((q) => q.x))
    const miny = Math.min(...g.puntos.map((q) => q.y))
    const maxx = Math.max(...g.puntos.map((q) => q.x))
    const maxy = Math.max(...g.puntos.map((q) => q.y))
    setPrevia(
      g.kind === 'lapis'
        ? { id: '__previa__', kind: 'freehand', x: minx, y: miny, w: Math.max(1, maxx - minx), h: Math.max(1, maxy - miny), rotation: 0, z: 99999, locked: true, data: { puntos: g.puntos.map((q) => [q.x - minx, q.y - miny]), color: lapiz.color, grosor: lapiz.modo === 'marcador' ? Math.max(12, lapiz.grosor * 4) : lapiz.grosor, ...(lapiz.modo === 'marcador' ? { marcador: true } : {}) }, creadoPor: yo.uid, creado: 0, actualizado: 0 }
        : { id: '__previa__', kind: g.kind === 'linea' ? 'line' : 'arrow', x: g.inicio.x, y: g.inicio.y, w: g.fin.x - g.inicio.x, h: g.fin.y - g.inicio.y, rotation: 0, z: 99999, locked: true, data: { p1: [0, 0], p2: [g.fin.x - g.inicio.x, g.fin.y - g.inicio.y], color: PIZARRA_COLORES_FORMA[0] }, creadoPor: yo.uid, creado: 0, actualizado: 0 }
    )
  }

  const alPunteroArriba = (e: React.PointerEvent): void => {
    const g = gestos.current
    gestos.current = null
    if (g?.tipo === 'pan' && g.derecho) {
      if (g.derecho.movido) {
        // Se movió la pizarra: el menú contextual que llega al soltar (Windows, Linux) no se abre.
        panDerechoReciente.current = Date.now()
      } else if (menuPendiente.current) {
        // macOS manda el menú al pulsar: se abre ahora, al soltar sin haber movido.
        const m = menuPendiente.current
        menuPendiente.current = null
        abrirMenuContextual(m.x, m.y, m.id)
      }
    }
    if (g?.tipo === 'marquee') setMarquesina(null)
    if (g?.tipo === 'dibujarMarco') {
      const dd = docRef.current
      const q = aMundo(e.clientX, e.clientY)
      const w = Math.abs(q.x - g.inicio.x)
      const h = Math.abs(q.y - g.inicio.y)
      setPreviaMarco(null)
      if (dd && !soloLectura && w >= 60 && h >= 60) {
        const n = leerMarcos(dd).length + 1
        const id = agregarMarco(dd, { nombre: `${t('Marco')} ${n}`, x: Math.round(Math.min(g.inicio.x, q.x)), y: Math.round(Math.min(g.inicio.y, q.y)), w: Math.round(w), h: Math.round(h), orden: n })
        setMarcoSel(id)
        setSeleccionIds([])
      }
      soltarHerramienta()
    }
    try {
      viewportRef.current?.releasePointerCapture(e.pointerId)
    } catch {
      /* no se había capturado */
    }
    if (g?.tipo === 'dibujar') {
      const d = docRef.current
      if (d && !soloLectura) {
        const z = zMax() + 1
        const color = PIZARRA_COLORES_FORMA[items.length % PIZARRA_COLORES_FORMA.length]
        if (g.kind === 'lapis') {
          if (g.puntos.length > 2) {
            let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity
            for (const q of g.puntos) {
              minx = Math.min(minx, q.x); miny = Math.min(miny, q.y)
              maxx = Math.max(maxx, q.x); maxy = Math.max(maxy, q.y)
            }
            const id = agregarItem(d, {
              kind: 'freehand', x: minx, y: miny, w: Math.max(1, maxx - minx), h: Math.max(1, maxy - miny), rotation: 0, z, locked: false,
              data: { puntos: g.puntos.map((q) => [Math.round((q.x - minx) * 10) / 10, Math.round((q.y - miny) * 10) / 10]), color: lapiz.color, grosor: lapiz.modo === 'marcador' ? Math.max(12, lapiz.grosor * 4) : lapiz.grosor, ...(lapiz.modo === 'marcador' ? { marcador: true } : {}) },
              creadoPor: yo.uid, creado: Date.now()
            })
            setSeleccion(id)
            soltarHerramienta()
          }
        } else {
          const w = g.fin.x - g.inicio.x
          const h = g.fin.y - g.inicio.y
          if (Math.hypot(w, h) >= 12) {
            const id = agregarItem(d, {
              kind: g.kind === 'linea' ? 'line' : 'arrow', x: g.inicio.x, y: g.inicio.y, w, h, rotation: 0, z, locked: false,
              data: { p1: [0, 0], p2: [w, h], color }, creadoPor: yo.uid, creado: Date.now()
            })
            setSeleccion(id)
            soltarHerramienta()
          }
        }
      }
      setPrevia(null)
    }
  }

  // ---------- sobre los objetos ----------
  const alArranqueObjeto = (e: React.PointerEvent, it: PizarraItem): void => {
    if (herramienta !== 'seleccionar' || e.button !== 0) return
    e.stopPropagation()
    // Mayús o Ctrl+clic suma o quita el objeto de la selección.
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      setSeleccionIds((ids) => (ids.includes(it.id) ? ids.filter((i) => i !== it.id) : [...ids, it.id]))
      return
    }
    // Si ya forma parte de una selección múltiple, se mueve todo el grupo; si no, solo él.
    const grupo = seleccionIds.length > 1 && seleccionIds.includes(it.id)
    if (!grupo) setSeleccionIds([it.id])
    if (soloLectura) return
    const movibles = (grupo ? selItems : [it]).filter((o) => !o.locked)
    if (!movibles.length) return
    gestos.current = { tipo: 'mover', id: it.id, inicio: aMundo(e.clientX, e.clientY), orig: { x: it.x, y: it.y }, todos: movibles.map((o) => ({ id: o.id, x: o.x, y: o.y })) }
    viewportRef.current?.setPointerCapture?.(e.pointerId)
  }

  /** «Enlazar a» un marco (como en Miro): va a ese marco; en una presentación, salta a su diapositiva. */
  const irAlMarcoEnlazado = (it: PizarraItem): void => {
    const d = docRef.current
    const id = typeof it.data.enlaceMarco === 'string' ? it.data.enlaceMarco : ''
    const lista = d ? leerMarcos(d) : []
    const k = lista.findIndex((m) => m.id === id)
    if (k < 0) return
    if (presentando !== null) irAMarco(k)
    else { encuadrar(lista[k], 30); setMarcoSel(lista[k].id) }
  }
  const alDobleClick = (it: PizarraItem): void => {
    if (it.kind === 'file' && pasosDe(it.data)) {
      void reproducirTalktrack(it)
      return
    }
    if (it.kind === 'file') {
      void descargarArchivo(it)
      return
    }
    if (soloLectura) return
    setSeleccion(it.id)
    if (tieneTexto(it.kind)) setEditando(it.id)
  }

  const alGuardarTexto = (id: string, texto: string): void => {
    const d = docRef.current
    const it = d && leerItem(d, id)
    if (it && texto !== (typeof it.data.texto === 'string' ? it.data.texto : '')) parcheItem(d, id, { data: { ...it.data, texto } })
    setEditando(null)
  }

  const alHandle = (e: React.PointerEvent, tipo: 'redim' | 'rotar', it: PizarraItem, asa: Asa = 'se'): void => {
    e.stopPropagation()
    e.preventDefault()
    if (tipo === 'redim') {
      gestos.current = {
        tipo: 'redim', id: it.id, asa, orig: { x: it.x, y: it.y, w: it.w, h: it.h, rotation: it.rotation },
        proporcion: it.kind === 'image' || it.kind === 'gif'
      }
    } else gestos.current = { tipo: 'rotar', id: it.id, centro: { x: it.x + it.w / 2, y: it.y + it.h / 2 } }
    viewportRef.current?.setPointerCapture?.(e.pointerId)
  }

  // ---------- copiar, pegar, estilo, orden y menú de clic derecho ----------
  const objeto = (id: string | null): PizarraItem | null => {
    const d = docRef.current
    return d && id ? leerItem(d, id) : null
  }
  const centroVista = (): P => {
    const r = viewportRef.current?.getBoundingClientRect()
    return aMundo((r?.left ?? 0) + (r?.width ?? 600) / 2, (r?.top ?? 0) + (r?.height ?? 400) / 2)
  }
  /** Sobre qué objetos actúa una acción: toda la selección si el objeto está en ella; si no, solo él. */
  const ambito = (id: string | null): string[] => (id ? (seleccionIds.includes(id) ? seleccionIds : [id]) : [])
  const objetosDe = (id: string | null): PizarraItem[] => ambito(id).map((i) => objeto(i)).filter((i): i is PizarraItem => !!i)
  const copiar = (id: string | null): boolean => {
    const lista = objetosDe(id)
    if (!lista.length) return false
    copiarItems(lista)
    // Al pegar con Ctrl+V se distingue lo copiado aquí de otro texto del sistema.
    navigator.clipboard?.writeText(MARCA_PORTAPAPELES)?.catch(() => undefined)
    return true
  }
  const borrar = (id: string | null): void => {
    const d = docRef.current
    const ids = objetosDe(id).filter((i) => !i.locked).map((i) => i.id)
    if (!d || !ids.length || soloLectura) return
    d.transact(() => ids.forEach((i) => eliminarItem(d, i)))
    setSeleccionIds((s0) => s0.filter((i) => !ids.includes(i)))
    setEditando(null)
  }
  const cortar = (id: string | null): void => {
    if (soloLectura || !objetosDe(id).some((i) => !i.locked)) return
    if (copiar(id)) borrar(id)
  }
  const duplicar = (id: string | null): void => {
    const d = docRef.current
    const lista = objetosDe(id)
    if (!d || !lista.length || soloLectura) return
    let z = zMax()
    const nuevos: string[] = []
    d.transact(() => {
      for (const it of lista) nuevos.push(agregarItem(d, { ...it, id: '', x: it.x + 24, y: it.y + 24, z: ++z, locked: false, creadoPor: yo.uid, creado: Date.now() }))
    })
    setSeleccionIds(nuevos)
  }
  /** Pega lo copiado con su centro en `donde` (por defecto, donde está el cursor o el centro de la vista). */
  const pegar = (donde?: P): void => {
    const d = docRef.current
    if (!d || soloLectura || !hayCopiados()) return
    const base = donde ?? (ultimoCursor.current.t ? { x: ultimoCursor.current.x, y: ultimoCursor.current.y } : centroVista())
    const lista = leerCopiados()
    // El grupo se pega con su centro en el punto, conservando cómo estaban colocados entre sí.
    const caja = cajaDeTodos(lista)
    const dx = base.x - (caja ? caja.x + caja.w / 2 : 0)
    const dy = base.y - (caja ? caja.y + caja.h / 2 : 0)
    let z = zMax()
    const nuevos: string[] = []
    d.transact(() => {
      for (const it of lista) nuevos.push(agregarItem(d, clonarPara(it, { x: it.x + dx, y: it.y + dy }, ++z, yo.uid)))
    })
    setSeleccionIds(nuevos)
    soltarHerramienta()
  }
  const editar = (id: string | null): void => {
    const it = objeto(id)
    if (!it || it.locked || soloLectura || !tieneTexto(it.kind)) return
    setSeleccion(it.id)
    setEditando(it.id)
  }
  const copiarEstiloDe = (id: string | null): void => {
    const it = objeto(id)
    if (it) copiarEstilo(it)
  }
  const pegarEstiloEn = (id: string | null): void => {
    const d = docRef.current
    const it = objeto(id)
    const color = leerEstilo()
    if (!d || !it || !color || it.locked || soloLectura || !tieneColor(it.kind)) return
    parcheItem(d, it.id, { data: { ...it.data, color } })
  }
  const ordenar = (id: string | null, modo: ModoOrden): void => {
    const d = docRef.current
    if (!d || !id || soloLectura) return
    const cambios = reordenarVarios(leerItems(d), ambito(id), modo)
    if (!cambios.length) return
    d.transact(() => cambios.forEach((c) => parcheItem(d, c.id, { z: c.z })))
  }
  const bloquearAlternar = (id: string | null): void => {
    const d = docRef.current
    const lista = objetosDe(id)
    if (!d || !lista.length || soloLectura) return
    const bloquear = lista.some((i) => !i.locked)
    d.transact(() => lista.forEach((i) => parcheItem(d, i.id, { locked: bloquear })))
  }
  /** Alinear o repartir los objetos seleccionados (se necesitan dos para alinear y tres para repartir). */
  const colocar = (cambios: Array<{ id: string; x: number; y: number }>): void => {
    const d = docRef.current
    if (!d || !cambios.length || soloLectura) return
    d.transact(() => cambios.forEach((c) => parcheItem(d, c.id, { x: c.x, y: c.y })))
  }
  const alinearSel = (modo: ModoAlinear): void => colocar(alinear(selItems, modo))
  const distribuirSel = (eje: 'horizontal' | 'vertical'): void => colocar(distribuir(selItems, eje))
  const deshacer = (): void => {
    if (soloLectura) return
    historial.current?.undo()
    setSeleccionIds((ids) => ids.filter((i) => docRef.current && leerItem(docRef.current, i)))
  }
  const rehacer = (): void => {
    if (soloLectura) return
    historial.current?.redo()
  }

  // ---------- el menú del tablero (⋮) ----------
  useEffect(() => {
    const fn = (): void => setPantallaCompleta(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', fn)
    return () => document.removeEventListener('fullscreenchange', fn)
  }, [])
  const cambiarPrefs = (p: Partial<PizarraPrefs>): void => {
    const n = { ...prefs, ...p }
    setPrefs(n)
    guardarPrefs(n)
  }
  const alternarPantallaCompleta = (): void => {
    if (document.fullscreenElement) void document.exitFullscreen?.()
    else void document.documentElement.requestFullscreen?.()
  }
  const zoomAl100 = (): void => {
    const r = viewportRef.current?.getBoundingClientRect()
    const cx = (r?.width ?? 0) / 2
    const cy = (r?.height ?? 0) / 2
    setVista((v) => ({ x: cx - ((cx - v.x) / v.zoom), y: cy - ((cy - v.y) / v.zoom), zoom: 1 }))
  }
  const entradasTablero = (): Entrada[] => {
    const hay = seleccionIds.length > 0
    const esc = !soloLectura
    return [
      {
        texto: t('Tablero'), icono: Frame,
        sub: [
          { texto: t('Renombrar'), icono: Pencil, off: pizarra.soy !== 'dueno' || !onRenombrar, alElegir: () => setRenombrando(true) },
          { texto: t('Compartir con un colaborador'), icono: Users, off: !onCompartir, alElegir: () => onCompartir?.() },
          { sep: true },
          {
            texto: t('Exportar'), icono: Download,
            sub: ([['png', t('Imagen (PNG)')], ['jpg', t('Imagen (JPG)')], ['webp', t('Imagen (WebP)')], ['pdf', t('Documento (PDF)')], ['md', t('Texto (Markdown)')], ['json', t('Datos (JSON)')]] as Array<[FormatoExport, string]>).map(([f, texto]) => ({ texto, alElegir: () => void alExportar(f) }))
          },
          { texto: t('Guardar como plantilla'), icono: Square, off: !esc, alElegir: () => setGaleria({ cat: 'mias' }) },
          { sep: true },
          { texto: t('Volver a la lista de pizarras'), icono: ArrowLeft, alElegir: onVolver }
        ]
      },
      {
        texto: t('Editar'), icono: Pencil,
        sub: [
          { texto: t('Deshacer'), icono: Undo2, atajo: 'Ctrl+Z', off: !esc || !historial.current?.canUndo(), alElegir: deshacer },
          { texto: t('Rehacer'), icono: Redo2, atajo: 'Ctrl+Mayús+Z', off: !esc || !historial.current?.canRedo(), alElegir: rehacer },
          { sep: true },
          { texto: t('Copiar'), icono: Copy, atajo: 'Ctrl+C', off: !hay, alElegir: () => copiar(seleccionIds[0]) },
          { texto: t('Cortar'), icono: Trash2, atajo: 'Ctrl+X', off: !hay || !esc, alElegir: () => cortar(seleccionIds[0]) },
          { texto: t('Pegar'), icono: Plus, atajo: 'Ctrl+V', off: !esc || !hayCopiados(), alElegir: () => pegar() },
          { texto: t('Duplicar'), icono: Copy, atajo: 'Ctrl+D', off: !hay || !esc, alElegir: () => duplicar(seleccionIds[0]) },
          { texto: t('Borrar'), icono: Trash2, atajo: 'Supr', off: !hay || !esc, alElegir: () => borrar(seleccionIds[0]) },
          { sep: true },
          { texto: t('Seleccionar todo'), icono: SquareDashedMousePointer, atajo: 'Ctrl+A', alElegir: () => docRef.current && setSeleccionIds(leerItems(docRef.current).map((i) => i.id)) }
        ]
      },
      {
        texto: t('Ver'), icono: Eye,
        sub: [
          {
            texto: t('Retícula'), icono: Grid3x3,
            sub: [
              { texto: t('Ninguna'), marcado: !ajustes.reticulas, off: !esc, alElegir: () => sync && ponerAjustes(sync.doc, { reticulas: false }) },
              { texto: t('Puntos'), marcado: ajustes.reticulas && ajustes.reticulaEstilo === 'puntos', off: !esc, alElegir: () => sync && ponerAjustes(sync.doc, { reticulas: true, reticulaEstilo: 'puntos' }) },
              { texto: t('Líneas'), marcado: ajustes.reticulas && ajustes.reticulaEstilo === 'lineas', off: !esc, alElegir: () => sync && ponerAjustes(sync.doc, { reticulas: true, reticulaEstilo: 'lineas' }) }
            ]
          },
          { texto: t('Ver los cursores de los demás'), interruptor: prefs.cursores, mantener: true, alElegir: () => cambiarPrefs({ cursores: !prefs.cursores }) },
          { texto: t('Comentarios en la pizarra'), interruptor: prefs.comentarios, mantener: true, alElegir: () => cambiarPrefs({ comentarios: !prefs.comentarios }) },
          { texto: t('Barras de desplazamiento'), interruptor: prefs.barras, mantener: true, alElegir: () => cambiarPrefs({ barras: !prefs.barras }) },
          { texto: t('Dimensiones de los objetos'), interruptor: prefs.dimensiones, mantener: true, alElegir: () => cambiarPrefs({ dimensiones: !prefs.dimensiones }) },
          { texto: t('Botones de deshacer y rehacer'), interruptor: prefs.deshacer, mantener: true, alElegir: () => cambiarPrefs({ deshacer: !prefs.deshacer }) },
          ...(hayAsistente ? [{ texto: t('Asistente de kywai'), interruptor: prefs.asistente, mantener: true, alElegir: () => cambiarPrefs({ asistente: !prefs.asistente }) }] : []),
          { sep: true },
          { texto: t('Ajustar a la ventana'), icono: Maximize2, alElegir: ajustarVista },
          { texto: t('Zoom al 100%'), icono: ZoomIn, alElegir: zoomAl100 },
          { texto: pantallaCompleta ? t('Salir de la pantalla completa') : t('Pantalla completa'), icono: pantallaCompleta ? Minimize2 : Maximize2, alElegir: alternarPantallaCompleta }
        ]
      },
      {
        texto: t('Preferencias'), icono: SlidersHorizontal,
        sub: [
          { texto: t('La rueda acerca y el trackpad mueve'), marcado: prefs.rueda === 'auto', alElegir: () => cambiarPrefs({ rueda: 'auto' }) },
          { texto: t('La rueda mueve el lienzo'), marcado: prefs.rueda === 'pan', alElegir: () => cambiarPrefs({ rueda: 'pan' }) },
          { texto: t('La rueda acerca y aleja'), marcado: prefs.rueda === 'zoom', alElegir: () => cambiarPrefs({ rueda: 'zoom' }) },
          { sep: true },
          { texto: t('Imantar a la retícula'), interruptor: ajustes.imantar, mantener: true, off: !esc, alElegir: () => sync && ponerAjustes(sync.doc, { imantar: !ajustes.imantar, ...(!ajustes.imantar && !ajustes.reticulas ? { reticulas: true } : {}) }) },
          { sep: true },
          { texto: t('Ajustes de la pizarra'), icono: SlidersHorizontal, alElegir: () => setMenu('ajustes') }
        ]
      },
      {
        texto: t('Accesibilidad'), icono: Accessibility,
        sub: [
          { texto: t('Atajos de teclado'), icono: Keyboard, alElegir: () => setAtajos(true) },
          { texto: t('Zoom al 100%'), icono: ZoomIn, alElegir: zoomAl100 }
        ]
      }
    ]
  }

  // ---------- que se adapte al tamaño del panel ----------
  const raizRef = useRef<HTMLDivElement>(null)
  const [escalon, setEscalon] = useState<{ ancho: AnchoLienzo; bajo: boolean }>({ ancho: 'l', bajo: false })
  useEffect(() => {
    const el = raizRef.current
    if (!el) return
    const medir = (): void => {
      const n = escalonesLienzo(el.clientWidth, el.clientHeight)
      setEscalon((a) => (a.ancho === n.ancho && a.bajo === n.bajo ? a : n))
    }
    medir()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', medir)
      return () => window.removeEventListener('resize', medir)
    }
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // ---------- el asistente de kywai (barra de abajo) ----------
  const proyectoActivo = useCowork((c) => c.live.project)
  // El asistente necesita el motor de la app (sus agentes): la web de Colab (colabWeb/store.ts) no lo tiene y no enseña la barra.
  const hayAsistente = useCowork((c) => (c as { sinAsistente?: boolean }).sinAsistente !== true)
  const asistenteOn = prefs.asistente && hayAsistente
  const trabajaKywai = useCowork((c) => (c.live.activeRunIds?.length ?? 0) > 0)
  // El chat con los agentes (solo en la web, donde alguien le dice cómo hablar con el chat): lo que contestan, lo que preguntan y cómo contestarles.
  const chatApi = chatBarra()
  const [chatAbierto, setChatAbierto] = useState(false)
  const [chatVisto, setChatVisto] = useState(0)
  const chatIniciado = useRef(false)
  const chat = useChatBarra(chatApi, chatAbierto, trabajaKywai)
  const avisoChat = avisoDelChat(chat.estado, chatVisto)
  useEffect(() => {
    const ms = chat.estado?.mensajes
    if (!ms) return
    // Lo que ya había al abrir la pizarra no cuenta como nuevo; lo que llega después sí, hasta abrir el chat.
    if (chatAbierto || !chatIniciado.current) {
      chatIniciado.current = true
      setChatVisto(ms.reduce((a, m) => Math.max(a, m.fecha), 0))
    }
  }, [chat.estado, chatAbierto])
  const enviarDelChat = async (texto: string): Promise<boolean> => {
    if (!api || !proyectoActivo) return false
    try {
      await api.sendMessage({ projectId: proyectoActivo.id, text: texto, filePaths: [] })
      return true
    } catch {
      return false
    }
  }
  const chatEnBarra = chatApi
    ? {
        abierto: chatAbierto,
        alternar: () => setChatAbierto((v) => !v),
        necesita: avisoChat.necesita,
        nuevos: avisoChat.nuevos,
        panel: <PizarraChat api={chatApi} estado={chat.estado} fallo={chat.fallo} trabajando={trabajaKywai} refrescar={chat.refrescar} alEnviar={enviarDelChat} alCerrar={() => setChatAbierto(false)} />
      }
    : undefined
  // El logo de la barra enciende y cuelga la conversación por voz en directo (la llamada sale en el lado, como en el chat).
  const fase = useLiveVoice((v) => v.phase)
  const llamada = fase !== 'off' && fase !== 'error' && fase !== 'setup'
  const vozEnVivo = canTalkLive() ? { activa: llamada, conectando: fase === 'connecting', alPulsar: () => (llamada ? stopLiveVoice() : void startLiveVoice()) } : undefined
  const pedirAKywai = async (peticion: string, archivos: File[] = []): Promise<boolean> => {
    if (!api || !proyectoActivo) {
      setAviso(t('Abre o crea un proyecto en kywai para pedirle cosas desde aquí.'))
      return false
    }
    // Las fotos y archivos adjuntos se guardan donde corre kywai (en la app, en tu equipo; en la web, en tu espacio) y los
    // agentes los reciben como adjuntos del mensaje, igual que en el chat.
    const rutas: string[] = []
    for (const f of archivos) {
      try {
        rutas.push(await api.savePastedFile(f.name || 'adjunto', new Uint8Array(await f.arrayBuffer())))
      } catch {
        setAviso(t('No se pudo subir {name}. Inténtalo de nuevo.', { name: f.name }))
        return false
      }
    }
    const texto = promptAsistente({
      nombre: pizarra.nombre, id: pizarra.id,
      peticion: peticion || t('Mira lo que te adjunto y haz lo que haga falta en la pizarra.'),
      items, marcos, seleccion: seleccionIds, centro: centroVista(), soloLeer: soloLectura
    })
    try {
      await api.sendMessage({ projectId: proyectoActivo.id, text: texto, filePaths: rutas })
      setAviso(t('Se lo he pedido a kywai: verás los cambios aparecer aquí en directo, y lo que cuenta, en el chat.'))
      return true
    } catch {
      setAviso(t('No se pudo pedir a kywai. Inténtalo de nuevo.'))
      return false
    }
  }

  /** Aplica de una vez (un solo deshacer) los cambios de «Estilos» u «Ocultar» de la barra de selección. */
  const aplicarCambios = (cambios: Array<{ id: string; data: Record<string, unknown> }>): void => {
    const d = docRef.current
    if (!d || soloLectura || !cambios.length) return
    d.transact(() => cambios.forEach((c) => parcheItem(d, c.id, { data: c.data })))
  }
  /** El formato de texto de la barra en uno o varios objetos a la vez (null en un campo lo quita). */
  const formatoVarios = (lista: PizarraItem[], patch: Record<string, unknown>, vale: (kind: string) => boolean = tieneFormato): void => {
    const d = docRef.current
    if (!d || soloLectura) return
    d.transact(() => {
      for (const it of lista) {
        if (it.locked || !vale(it.kind)) continue
        const data: Record<string, unknown> = { ...it.data }
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === '') delete data[k]
          else data[k] = v
        }
        parcheItem(d, it.id, { data })
      }
    })
  }
  /**
   * El «+» de Miro alrededor de un objeto (y Tab): crea otro igual, vacío, a ese lado y unido con una flecha; si el hueco
   * está ocupado, baja (o se aparta) hasta encontrar sitio. Sirve para mapas mentales y diagramas sin dibujar flechas.
   */
  const crearConectado = (it: PizarraItem, dir: 'derecha' | 'izquierda' | 'arriba' | 'abajo'): void => {
    const d = docRef.current
    if (!d || soloLectura || it.locked || !esConectable(it)) return
    const hueco = 90
    const w = Math.abs(it.w)
    const h = Math.abs(it.h)
    const horizontal = dir === 'derecha' || dir === 'izquierda'
    let nx = it.x + (dir === 'derecha' ? w + hueco : dir === 'izquierda' ? -(w + hueco) : 0)
    let ny = it.y + (dir === 'abajo' ? h + hueco : dir === 'arriba' ? -(h + hueco) : 0)
    const todos = leerItems(d).filter((o) => o.id !== it.id && !['line', 'arrow', 'connector', 'freehand'].includes(o.kind))
    const ocupado = (): boolean => todos.some((o) => o.x < nx + w && o.x + Math.abs(o.w) > nx && o.y < ny + h && o.y + Math.abs(o.h) > ny)
    for (let k = 0; k < 20 && ocupado(); k++) {
      if (horizontal) ny += h + 30
      else nx += w + 30
    }
    const { texto: _t, ...resto } = it.data
    const z = zMax() + 1
    const ahora = Date.now()
    const nuevo = agregarItem(d, { kind: it.kind, x: nx, y: ny, w, h, rotation: 0, z, locked: false, data: { ...resto, texto: '' }, creadoPor: yo.uid, creado: ahora })
    const borde = (c: P, hacia: P): P => {
      const vx = hacia.x - c.x
      const vy = hacia.y - c.y
      const k = Math.min(Math.abs(w / 2 / (vx || 1e-9)), Math.abs(h / 2 / (vy || 1e-9)))
      return { x: c.x + vx * k, y: c.y + vy * k }
    }
    const c1 = { x: it.x + w / 2, y: it.y + h / 2 }
    const c2 = { x: nx + w / 2, y: ny + h / 2 }
    const a = horizontal ? { x: dir === 'derecha' ? it.x + w : it.x, y: c1.y } : borde(c1, c2)
    const b = horizontal ? { x: dir === 'derecha' ? nx : nx + w, y: c2.y } : borde(c2, c1)
    agregarItem(d, {
      kind: 'arrow', x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y, rotation: 0, z: z + 1, locked: false,
      data: { p1: [0, 0], p2: [b.x - a.x, b.y - a.y], color: '#64748b', ...(horizontal && Math.abs(b.y - a.y) > 4 ? { trazado: 'curva' } : {}) },
      creadoPor: yo.uid, creado: ahora
    })
    setSeleccion(nuevo)
    setEditando(nuevo)
  }
  /** Tamaño S, M o L de las notas (como en Miro): cuadradas, sin moverse de su centro. */
  const tamanoNotas = (lista: PizarraItem[], lado: number): void => {
    const d = docRef.current
    if (!d || soloLectura) return
    d.transact(() => {
      for (const it of lista) {
        if (it.locked || it.kind !== 'stickyNote') continue
        parcheItem(d, it.id, { x: it.x + it.w / 2 - lado / 2, y: it.y + it.h / 2 - lado / 2, w: lado, h: lado })
      }
    })
  }
  /** Da la vuelta a las líneas: el principio pasa a ser el final (con sus puntas). */
  const invertirLineas = (lista: PizarraItem[]): void => {
    const d = docRef.current
    if (!d || soloLectura) return
    d.transact(() => {
      for (const it of lista) {
        if (it.locked || !esLineaEditable(it.kind)) continue
        const o = opcionesLinea(it.kind, it.data)
        parcheItem(d, it.id, { data: { ...it.data, p1: it.data.p2 ?? [it.w, it.h], p2: it.data.p1 ?? [0, 0], inicio: o.fin, fin: o.inicio } })
      }
    })
  }
  /** «Convertir en» de Miro: el mismo objeto pasa a ser una nota, un texto o una forma, con su texto y su formato. */
  const convertirObjeto = (it: PizarraItem, a: Convertible): void => {
    const d = docRef.current
    const c = convertir(it, a)
    if (!d || soloLectura || !c) return
    parcheItem(d, it.id, { kind: c.kind as PizarraItem['kind'], w: c.w, h: c.h, data: c.data })
  }
  const barraMiro = (lista: PizarraItem[]): React.ReactNode => (
    <PizarraBarraMiro
      items={lista}
      alEstilo={(p) => aplicarCambios(cambiosDeEstilo(lista, p))}
      alQuitarEstilo={() => aplicarCambios(cambiosSinEstilo(lista))}
      alTraducir={(idioma) => void pedirAKywai(peticionTraducir(idioma, lista.length))}
      alOcultar={(o) => aplicarCambios(cambiosOcultar(lista, o))}
    />
  )

  // La voz en directo de la web (colabWeb/liveVoice.ts) da sus órdenes por aquí: con el contexto de esta pizarra, igual que
  // lo escrito en la barra. En la app nadie lo lee.
  const pedirRef = useRef(pedirAKywai)
  pedirRef.current = pedirAKywai
  const avisarRef = useRef(setAviso)
  avisarRef.current = setAviso
  useEffect(() => {
    registrarPizarraParaLaVoz({ nombre: pizarra.nombre, encargar: (texto) => pedirRef.current(texto), avisar: (texto) => avisarRef.current(texto) })
    return () => registrarPizarraParaLaVoz(null)
  }, [pizarra.nombre])

  // ---------- las herramientas de la barra ----------
  const soltarHerramienta = (): void => {
    if (!fijaRef.current) setHerramienta('seleccionar')
  }
  const elegirHerramienta = (id: Herramienta): void => {
    if (id === 'imagen') {
      // El clip abre el selector de archivos al momento (no es una herramienta que haya que usar con otro clic).
      if (soloLectura) return
      puntoImagen.current = null
      archivoRef.current?.click()
      return
    }
    if (soloLectura && id !== 'seleccionar' && id !== 'mano') return
    setFija(false)
    setHerramienta(id)
  }
  const fijarHerramienta = (id: Herramienta): void => {
    if (id === 'imagen' || id === 'seleccionar' || id === 'mano' || soloLectura) return
    setHerramienta(id)
    setFija(true)
  }

  // ---------- marcos, presentar, formato y pegatinas ----------
  const alArranqueMarco = (e: React.PointerEvent, m: { id: string; x: number; y: number; w: number; h: number }): void => {
    // Con la mano, la barra espaciadora o Mayús (cuadro de selección) sigue el gesto de siempre de la pizarra.
    if (herramienta !== 'seleccionar' || e.button !== 0 || espacio.current || e.shiftKey) return
    e.stopPropagation()
    setMenu(null)
    setCtx(null)
    setMarcoSel(m.id)
    setSeleccionIds([])
    if (soloLectura) return
    // Lo que está dentro del marco se mueve con él, todo junto (como en Miro).
    const hijos = hijosDeMarco(m, items).map((i) => ({ id: i.id, x: i.x, y: i.y }))
    gestos.current = { tipo: 'marcoMover', id: m.id, inicio: aMundo(e.clientX, e.clientY), orig: { x: m.x, y: m.y }, hijos }
    viewportRef.current?.setPointerCapture?.(e.pointerId)
  }
  const alHandleMarco = (e: React.PointerEvent, m: { id: string; w: number; h: number }): void => {
    e.stopPropagation()
    e.preventDefault()
    gestos.current = { tipo: 'marcoRedim', id: m.id, inicio: aMundo(e.clientX, e.clientY), origW: m.w, origH: m.h }
    viewportRef.current?.setPointerCapture?.(e.pointerId)
  }
  /** Encaja una zona del lienzo en la pantalla. */
  const encuadrar = (c: Caja, margen = 60, zoomMax = 4): void => {
    const r = viewportRef.current?.getBoundingClientRect()
    if (!r) return
    const z = Math.max(0.08, Math.min(zoomMax, (r.width - 2 * margen) / c.w, (r.height - 2 * margen) / c.h))
    setVista({ x: (r.width - c.w * z) / 2 - c.x * z, y: (r.height - c.h * z) / 2 - c.y * z, zoom: z })
  }
  /** Modo presentar: recorre los marcos en orden, uno a pantalla completa. */
  const irAMarco = (i: number): void => {
    const d = docRef.current
    const lista = d ? leerMarcos(d) : []
    if (!lista.length) return
    const k = Math.max(0, Math.min(lista.length - 1, i))
    setPresentando(k)
    setMenu(null)
    setCtx(null)
    encuadrar(lista[k], 30)
  }
  const ponerPegatina = (emoji: string, tipo: 'emoji' | 'pegatina'): void => {
    const d = docRef.current
    if (!d || soloLectura) return
    const c = centroVista()
    const lado = tipo === 'pegatina' ? 120 : 64
    setSeleccion(agregarItem(d, {
      kind: 'text', x: c.x - lado / 2, y: c.y - lado / 2, w: lado, h: lado, rotation: 0, z: zMax() + 1, locked: false,
      data: { texto: emoji, color: '#111827', tamano: tipo === 'pegatina' ? 84 : 44, alinear: 'center', ...(tipo === 'pegatina' ? { pegatina: true } : {}) },
      creadoPor: yo.uid, creado: Date.now()
    }))
    setPegatinas(false)
    soltarHerramienta()
  }
  /** Pone una forma de la biblioteca (o un icono) en el centro de la vista, como al arrastrarla desde el panel de Miro. */
  const ponerForma = (f: FormaElegida): void => {
    const d = docRef.current
    if (!d || soloLectura) return
    const c = centroVista()
    const color = PIZARRA_COLORES_FORMA[items.length % PIZARRA_COLORES_FORMA.length]
    const [kind, w, h, data]: [PizarraTipo, number, number, Record<string, unknown>] =
      'icono' in f ? ['rectangle', 96, 96, { icono: f.icono, color: '#1e293b' }]
      : 'silueta' in f ? ['rectangle', 200, 140, { silueta: f.silueta, color }]
      : [f.kind, f.kind === 'rectangle' || f.kind === 'ellipse' ? 200 : 180, f.kind === 'triangle' ? 150 : 140, { color }]
    setSeleccion(agregarItem(d, { kind, x: c.x - w / 2, y: c.y - h / 2, w, h, rotation: 0, z: zMax() + 1, locked: false, data, creadoPor: yo.uid, creado: Date.now() }))
    if (!fijaRef.current) setFormas(false)
    soltarHerramienta()
  }
  /** Guarda lo que hay en la pizarra como plantilla propia (en este equipo). */
  const guardarComoPlantilla = (nombre: string): boolean => {
    const d = docRef.current
    return !!d && guardarMiPlantilla(nombre, leerItems(d), leerMarcos(d)) !== null
  }
  /** Pone una plantilla en el centro de lo que se ve, como objetos y marcos normales (se pueden mover y editar). */
  const insertarPlantilla = (id: string): void => {
    const d = docRef.current
    const def = plantillaPorId(id)
    const mia = id.startsWith('mia:') ? leerMisPlantillas().find((m) => m.id === id) : undefined
    if (!d || (!def && !mia) || soloLectura) return
    const base: Plano = def ? def.construir(yo.uid) : planoDeMia(mia!, yo.uid)
    const plano = centrarPlano(base, centroVista())
    let z = zMax()
    const nuevos: string[] = []
    let orden = leerMarcos(d).length
    d.transact(() => {
      for (const m of plano.marcos) agregarMarco(d, { ...m, orden: ++orden })
      for (const it of plano.items) nuevos.push(agregarItem(d, { ...it, z: ++z }))
    })
    setSeleccionIds(nuevos)
    setMarcoSel(null)
    setAnadir(false)
    setGaleria(null)
    soltarHerramienta()
    const caja = cajaDeTodos([...plano.items, ...plano.marcos.map((m) => ({ x: m.x, y: m.y, w: m.w, h: m.h }))])
    if (caja) encuadrar({ x: caja.x, y: caja.y - 40, w: caja.w, h: caja.h + 40 }, 80, 1)
  }

  // ---------- comentarios, reacciones y votos ----------
  const nombreDe = (uid: string): string => (uid === yo.uid ? yo.nombre : presencia.find((p) => p.uid === uid)?.nombre || (uid.includes('~') ? t('Un agente') : t('Alguien')))
  const iniciarComentario = (p: P, idObjeto: string): void => {
    if (soloLectura) return
    const o = objeto(idObjeto || null)
    setHilo(null)
    setBorradorCom(o ? { x: p.x - o.x, y: p.y - o.y, objeto: o.id } : { x: p.x, y: p.y, objeto: '' })
  }
  const enviarComentario = (texto: string): void => {
    const d = docRef.current
    if (!d || !borradorCom) return
    const id = agregarComentario(d, { objeto: borradorCom.objeto, x: borradorCom.x, y: borradorCom.y, autor: yo.uid, texto: texto.slice(0, 2000), creado: Date.now(), resuelto: false })
    setBorradorCom(null)
    setHilo(id)
    soltarHerramienta()
  }
  const alternarReaccion = (id: string, emoji: string): void => {
    const d = docRef.current
    if (!d || soloLectura) return
    if (leerReacciones(d).some((r) => r.objeto === id && r.uid === yo.uid && r.emoji === emoji)) quitarReaccion(d, id, yo.uid, emoji)
    else agregarReaccion(d, { objeto: id, uid: yo.uid, emoji })
    setTick((c) => c + 1)
  }
  const alternarVoto = (id: string): void => {
    const d = docRef.current
    if (!d || soloLectura) return
    if (leerVotos(d).some((v) => v.objeto === id && v.uid === yo.uid && v.tipo === 'point')) quitarVoto(d, id, yo.uid, 'point')
    else agregarVoto(d, { objeto: id, uid: yo.uid, tipo: 'point' })
    setTick((c) => c + 1)
  }

  // ---------- reunión (como en Miro): traer a todos y sesión de votación ----------
  const vistaCentro = (): { cx: number; cy: number; zoom: number } => {
    const el = viewportRef.current
    const v = vistaRef.current
    return { cx: ((el?.clientWidth ?? 800) / 2 - v.x) / v.zoom, cy: ((el?.clientHeight ?? 600) / 2 - v.y) / v.zoom, zoom: v.zoom }
  }
  const traerATodos = (si: boolean): void => {
    const d = docRef.current
    if (!d) return
    ponerReunion(d, si ? { lider: yo.uid, nombre: yo.nombre, ...vistaCentro() } : null)
    setMenuReunion(false)
  }
  // Quien guía publica lo que mira (el centro y el zoom) cada vez que se mueve.
  useEffect(() => {
    const d = docRef.current
    if (!d || !soyLider) return
    const c = vistaCentro()
    const r = leerReunion(d)
    if (r && Math.abs(r.cx - c.cx) < 1 && Math.abs(r.cy - c.cy) < 1 && Math.abs(r.zoom - c.zoom) < 0.005) return
    ponerReunion(d, { lider: yo.uid, nombre: yo.nombre, ...c })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, soyLider])
  // Los demás ven lo mismo, mientras sigan a quien guía.
  const claveReunion = reunion && !soyLider && sigoReunion ? `${reunion.cx}|${reunion.cy}|${reunion.zoom}` : ''
  useEffect(() => {
    if (!reunion || !claveReunion) return
    const el = viewportRef.current
    if (!el) return
    setVista({ x: el.clientWidth / 2 - reunion.cx * reunion.zoom, y: el.clientHeight / 2 - reunion.cy * reunion.zoom, zoom: reunion.zoom })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveReunion])
  // Cuando alguien empieza a traer a todos, se le sigue de nuevo aunque antes se dejara.
  const liderActual = reunion?.lider ?? ''
  useEffect(() => { if (liderActual) setSigoReunion(true) }, [liderActual])
  // La votación con tiempo se cierra sola al llegar a cero.
  useEffect(() => {
    if (!votacion || votacion.terminada || votacion.fin === null) return
    const id = window.setInterval(() => setAhoraVoto(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [votacion?.id, votacion?.terminada, votacion?.fin])
  const empezarVotacion = (porPersona: number, minutos: number | null): void => {
    const d = docRef.current
    if (!d || soloLectura) return
    if (votacion) ponerVotacion(d, null)
    ponerVotacion(d, { id: Math.random().toString(36).slice(2, 10), creador: yo.uid, porPersona, fin: minutos === null ? null : Date.now() + minutos * 60000, terminada: false })
    setAhoraVoto(Date.now())
    setMenuReunion(false)
  }
  const votarSesion = (id: string, sumar: boolean): void => {
    const d = docRef.current
    if (!d || !votacion || !votacionAbierta(leerVotacion(d), Date.now())) return
    const tipo = tipoVotoSesion(votacion.id)
    if (sumar) {
      if (votacion.porPersona - votosGastados(leerVotos(d), votacion, yo.uid) <= 0) return
      agregarVoto(d, { objeto: id, uid: yo.uid, tipo })
    } else quitarVoto(d, id, yo.uid, tipo)
    setTick((c) => c + 1)
  }
  const verResultados = !!votacion && !votoAbierto && resultadosVistos !== votacion.id
  /** Dónde cae un comentario en la pantalla: si es de un objeto, lo sigue cuando se mueve. */
  const posComentario = (c: { objeto: string; x: number; y: number }): { left: number; top: number } | null => {
    const o = c.objeto ? items.find((i) => i.id === c.objeto) : null
    if (c.objeto && !o) return null
    const wx = (o ? o.x : 0) + c.x
    const wy = (o ? o.y : 0) + c.y
    return { left: wx * vista.zoom + vista.x, top: wy * vista.zoom + vista.y }
  }

  const alMenuContextual = (e: React.MouseEvent): void => {
    e.preventDefault()
    const id = (e.target as HTMLElement).closest('[data-pizarra-item]')?.getAttribute('data-pizarra-item') ?? null
    // Tras mover la pizarra con el botón derecho no sale el menú; con el botón aún pulsado (macOS) se deja para cuando se suelte.
    if (Date.now() - panDerechoReciente.current < 400) return
    const g = gestos.current
    if (g?.tipo === 'pan' && g.derecho) {
      menuPendiente.current = { x: e.clientX, y: e.clientY, id }
      return
    }
    abrirMenuContextual(e.clientX, e.clientY, id)
  }

  const abrirMenuContextual = (clientX: number, clientY: number, id: string | null): void => {
    const el = viewportRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setMenu(null)
    if (!id) setSeleccionIds([])
    else if (!seleccionIds.includes(id)) setSeleccionIds([id])
    setEditando(null)
    setCtx({ x: clientX - r.left, y: clientY - r.top, id, punto: aMundo(clientX, clientY) })
  }

  /** Los objetos sobre los que actúa el menú: toda la selección si el clic fue en uno de ellos, o solo ese. */
  const delMenu = (id: string | null): PizarraItem[] => {
    if (!id) return []
    const lista = seleccionIds.includes(id) ? seleccionIds : [id]
    return lista.map((i) => objeto(i)).filter((x): x is PizarraItem => !!x)
  }
  /** «Copiar como imagen» de Miro: lo seleccionado, en PNG, al portapapeles. */
  const copiarComoImagen = async (lista: PizarraItem[]): Promise<void> => {
    if (!lista.length) return
    try {
      const imagenes = await cargarImagenes()
      const png = await exportarImagen({ items: lista, ajustes, imagenes }, 'png')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      setAviso(t('Imagen copiada'))
    } catch {
      setAviso(t('No se pudo copiar la imagen'))
    }
  }
  /** «Crear marco» de Miro: un marco que envuelve lo seleccionado, con un poco de aire. */
  const crearMarcoAlrededor = (lista: PizarraItem[]): void => {
    const d = docRef.current
    const c = cajaDeTodos(lista)
    if (!d || soloLectura || !c) return
    const aire = 40
    agregarMarco(d, { nombre: `${t('Marco')} ${marcos.length + 1}`, x: c.x - aire, y: c.y - aire - 24, w: c.w + aire * 2, h: c.h + aire * 2 + 24, orden: marcos.length })
  }
  /** «Exportar a CSV» de Miro: una fila por objeto con su tipo, texto, color y sitio. */
  const exportarCsv = (lista: PizarraItem[]): void => {
    if (!lista.length) return
    const celda = (v: unknown): string => {
      const x = String(v ?? '').replace(/\r?\n/g, ' ')
      return /[",;]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x
    }
    const filas = [['tipo', 'texto', 'color', 'etiquetas', 'x', 'y'], ...lista.map((it) => [it.kind, textoPlano(it), it.data.color ?? '', etiquetasDe(it.data).join(' | '), Math.round(it.x), Math.round(it.y)])]
    const nombre = pizarra.nombre.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'pizarra'
    descargarBlob(new Blob(['\ufeff' + filas.map((f) => f.map(celda).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }), `${nombre}.csv`)
    setAviso(t('Listo: el archivo está en tu carpeta de descargas'))
  }
  const alElegirMenu = (a: AccionMenu): void => {
    const c = ctx
    setCtx(null)
    if (!c) return
    switch (a) {
      case 'copiar': copiar(c.id); break
      case 'cortar': cortar(c.id); break
      case 'pegar': pegar(c.punto); break
      case 'duplicar': duplicar(c.id); break
      case 'borrar': borrar(c.id); break
      case 'editar': editar(c.id); break
      case 'copiarEstilo': copiarEstiloDe(c.id); break
      case 'pegarEstilo': pegarEstiloEn(c.id); break
      case 'frente': case 'subir': case 'bajar': case 'fondo': ordenar(c.id, a); break
      case 'bloquear': bloquearAlternar(c.id); break
      case 'descargar': { const it = objeto(c.id); if (it) void descargarArchivo(it); break }
      case 'nota': crear('stickyNote', c.punto, 220, 220, { texto: '', color: PIZARRA_COLORES_NOTA[items.length % PIZARRA_COLORES_NOTA.length] }); break
      case 'texto': crear('text', c.punto, 280, 56, { texto: '', color: '#111827' }); break
      case 'todo': { const d = docRef.current; if (d) setSeleccionIds(leerItems(d).map((i) => i.id)); break }
      case 'izquierda': case 'centro': case 'derecha': case 'arriba': case 'medio': case 'abajo': alinearSel(a); break
      case 'repartirH': distribuirSel('horizontal'); break
      case 'repartirV': distribuirSel('vertical'); break
      case 'comentar': iniciarComentario(c.punto, c.id ?? ''); break
      case 'plantilla': setGaleria({ cat: 'mias' }); break
      case 'chat': { const it = objeto(c.id); if (it) setCompartirChat(it); break }
      case 'ajustar': ajustarVista(); break
      case 'reticula': if (sync) ponerAjustes(sync.doc, { reticulas: !ajustes.reticulas }); break
      case 'png': case 'jpg': case 'webp': case 'pdf': case 'md': case 'json': void alExportar(a); break
      case 'imagen': void copiarComoImagen(delMenu(c.id)); break
      case 'crearMarco': crearMarcoAlrededor(delMenu(c.id)); break
      case 'csv': exportarCsv(delMenu(c.id)); break
      case 'vaciar': { const it = objeto(c.id); const d = docRef.current; if (it && d && !it.locked) parcheItem(d, it.id, { data: { ...it.data, texto: '' } }); break }
      case 'info': {
        const it = objeto(c.id)
        if (it) setAviso(t('Lo creó {name} el {date}', { name: nombreDe(it.creadoPor), date: new Date(it.creado).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' }) }))
        break
      }
    }
  }

  // ---------- archivos e imágenes ----------
  /** La dirección de un archivo de la pizarra en colab-server (en modo desarrollo, sin token, va con el uid). */
  const urlColab = (ruta: string): string =>
    `${acc.colab}/api/pizarras/${pizarra.id}/${ruta}${acc.acceso ? '' : `?uid=${encodeURIComponent(yo.uid)}`}`
  const cabeceraColab = (): Record<string, string> => (acc.acceso ? { Authorization: `Bearer ${acc.acceso}` } : {})

  /** Pide un archivo al servidor (con el token) y lo deja como blob con su tipo; devuelve la url del blob. */
  const blobDe = async (sha: string, tipo: string): Promise<string> => {
    const hay = blobs.current.get(sha)
    if (hay) return hay
    const res = await fetch(urlColab(`imagenes/${sha}`), { headers: cabeceraColab() })
    if (!res.ok) throw new Error('descarga')
    const url = URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: tipo || 'application/octet-stream' }))
    blobs.current.set(sha, url)
    return url
  }

  /** Para que PizarraItemView la ponga en un <img>: si aún no se ha traído, la pide y repinta al llegar. */
  const urlImagen = (sha: string, tipo: string): string => {
    const hay = blobs.current.get(sha)
    if (hay) return hay
    if (!pidiendo.current.has(sha)) {
      pidiendo.current.add(sha)
      blobDe(sha, tipo)
        .then(() => setTick((c) => c + 1))
        .catch(() => window.setTimeout(() => pidiendo.current.delete(sha), 8000))
    }
    return ''
  }

  useEffect(() => {
    const guardados = blobs.current
    const pedidos = pidiendo.current
    return () => {
      guardados.forEach((u) => URL.revokeObjectURL(u))
      guardados.clear()
      pedidos.clear()
    }
  }, [pizarra.id])

  /** Sube unos bytes a Colab y devuelve su huella (sha256). */
  const subirBuffer = async (buf: Uint8Array<ArrayBuffer>): Promise<string> => {
    const sha = await hexSha256(buf)
    const res = await fetch(urlColab(`imagenes/${sha}`), {
      method: 'PUT', body: buf, headers: { 'Content-Type': 'application/octet-stream', ...cabeceraColab() }
    })
    if (!res.ok) throw new Error('subida ' + res.status)
    return sha
  }

  // ---------- Talktrack (como en Miro) ----------
  const empezarTalktrack = async (conCamara: boolean): Promise<void> => {
    setMenuReunion(false)
    if (soloLectura || grabador.current) return
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: conCamara ? { width: 320, height: 320, facingMode: 'user' } : false })
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      } catch {
        setAviso(t('No se pudo usar el micrófono. Revisa el permiso en los ajustes del sistema.'))
        return
      }
    }
    const tipo = formatoGrabacion(stream.getVideoTracks().length > 0, (x) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(x))
    let rec: MediaRecorder
    try {
      rec = new MediaRecorder(stream, tipo ? { mimeType: tipo } : undefined)
    } catch {
      stream.getTracks().forEach((tr) => tr.stop())
      setAviso(t('Este equipo no puede grabar.'))
      return
    }
    const inicio = Date.now()
    const g = { rec, trozos: [] as Blob[], pasos: [] as PasoTalktrack[], latido: 0, descartar: false }
    const apuntar = (): void => { g.pasos = anadirPaso(g.pasos, { t: Date.now() - inicio, ...vistaCentro() }) }
    apuntar()
    g.latido = window.setInterval(apuntar, 150)
    rec.ondataavailable = (e) => { if (e.data.size) g.trozos.push(e.data) }
    rec.onstop = () => {
      window.clearInterval(g.latido)
      stream.getTracks().forEach((tr) => tr.stop())
      grabador.current = null
      setGrabacion(null)
      if (g.descartar || !g.trozos.length) return
      const mime = rec.mimeType || tipo || 'audio/webm'
      void guardarTalktrack(new Blob(g.trozos, { type: mime.split(';')[0] }), g.pasos, Date.now() - inicio)
    }
    rec.start(1000)
    grabador.current = g
    setGrabacion({ stream, inicio })
  }
  const pararTalktrack = (descartar: boolean): void => {
    const g = grabador.current
    if (!g) return
    g.descartar = descartar
    g.pasos = anadirPaso(g.pasos, { t: Date.now() - (grabacion?.inicio ?? Date.now()), ...vistaCentro() })
    if (g.rec.state !== 'inactive') g.rec.stop()
  }
  const guardarTalktrack = async (blob: Blob, pasos: PasoTalktrack[], duracion: number): Promise<void> => {
    const d = docRef.current
    if (!d) return
    setOcupado(true)
    try {
      const buf = new Uint8Array(await blob.arrayBuffer())
      const sha = await subirBuffer(buf)
      blobs.current.set(sha, URL.createObjectURL(blob))
      const c = pasos[0] ?? { cx: 0, cy: 0 }
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm'
      const id = agregarItem(d, {
        kind: 'file', x: c.cx - 130, y: c.cy - 44, w: 260, h: 88, rotation: 0, z: zMax() + 1, locked: false,
        data: { src: sha, nombre: `Talktrack ${new Date().toLocaleString(locale())}.${ext}`, tipo: blob.type, tamano: blob.size, talktrack: pasos, duracion, autorNombre: yo.nombre },
        creadoPor: yo.uid, creado: Date.now()
      })
      setSeleccion(id)
      setAviso(t('Talktrack guardado: doble clic en él para verlo'))
    } catch {
      setAviso(t('No se pudo guardar el Talktrack'))
    }
    setOcupado(false)
  }
  const reproducirTalktrack = async (it: PizarraItem): Promise<void> => {
    const pasos = pasosDe(it.data)
    const sha = typeof it.data.src === 'string' ? it.data.src : ''
    if (!pasos || !sha) return
    const tipo = typeof it.data.tipo === 'string' ? it.data.tipo : 'audio/webm'
    try {
      const url = await blobDe(sha, tipo)
      const autor = typeof it.data.autorNombre === 'string' && it.data.autorNombre ? it.data.autorNombre : nombreDe(it.creadoPor)
      setReproduciendo({ url, tipo, pasos, autor })
    } catch {
      setAviso(t('No se pudo abrir el Talktrack'))
    }
  }
  useEffect(() => () => { const g = grabador.current; if (g) { g.descartar = true; if (g.rec.state !== 'inactive') g.rec.stop() } }, [])

  /** Sube un archivo (imagen o cualquier otro, hasta 100 MB) y lo pone en el lienzo. */
  const adjuntar = async (f: File, donde?: P): Promise<void> => {
    const d = docRef.current
    if (!d || soloLectura) return
    if (f.size > 100 * 1024 * 1024) {
      setAviso(t('El archivo pesa demasiado: como mucho 100 MB'))
      return
    }
    setOcupado(true)
    try {
      const buf = new Uint8Array(await f.arrayBuffer())
      const sha = await subirBuffer(buf)
      const tipo = f.type || mimeDeNombre(f.name)
      const pos = donde ?? puntoImagen.current ?? aMundo((viewportRef.current?.getBoundingClientRect().left ?? 0) + 300, (viewportRef.current?.getBoundingClientRect().top ?? 0) + 220)
      blobs.current.set(sha, URL.createObjectURL(new Blob([buf], { type: tipo })))
      let id: string
      if (tipo.startsWith('image/')) {
        const dim = await dimensionesImagen(f).catch(() => ({ w: 320, h: 240 }))
        const esc = Math.min(1, 420 / Math.max(dim.w, dim.h))
        id = agregarItem(d, {
          kind: tipo === 'image/gif' ? 'gif' : 'image', x: pos.x - (dim.w * esc) / 2, y: pos.y - (dim.h * esc) / 2,
          w: Math.max(40, dim.w * esc), h: Math.max(40, dim.h * esc), rotation: 0, z: zMax() + 1, locked: false,
          data: { src: sha, nombre: f.name, tipo, tamano: f.size }, creadoPor: yo.uid, creado: Date.now()
        })
      } else {
        id = agregarItem(d, {
          kind: 'file', x: pos.x - 130, y: pos.y - 44, w: 260, h: 88, rotation: 0, z: zMax() + 1, locked: false,
          data: { src: sha, nombre: f.name, tipo, tamano: f.size }, creadoPor: yo.uid, creado: Date.now()
        })
      }
      setSeleccion(id)
      soltarHerramienta()
      setTick((c) => c + 1)
    } catch {
      setAviso(t('No se pudo subir el archivo'))
    }
    setOcupado(false)
  }

  const alArchivo = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const lista = Array.from(e.target.files ?? [])
    e.target.value = ''
    for (const [i, f] of lista.entries()) {
      const base = puntoImagen.current
      await adjuntar(f, base ? { x: base.x + i * 40, y: base.y + i * 40 } : undefined)
    }
  }

  /** Baja un archivo adjunto y lo guarda en la carpeta de descargas. */
  const descargarArchivo = async (it: PizarraItem): Promise<void> => {
    const sha = typeof it.data.src === 'string' ? it.data.src : ''
    if (!sha) return
    const nombre = typeof it.data.nombre === 'string' && it.data.nombre ? it.data.nombre : 'archivo'
    const tipo = typeof it.data.tipo === 'string' ? it.data.tipo : mimeDeNombre(nombre)
    setOcupado(true)
    try {
      const url = await blobDe(sha, tipo)
      const b = await (await fetch(url)).blob()
      descargarBlob(b, nombre)
      setAviso(t('Listo: el archivo está en tu carpeta de descargas'))
    } catch {
      setAviso(t('No se pudo descargar el archivo'))
    }
    setOcupado(false)
  }

  /** El archivo de un objeto (imagen, GIF o archivo) como File, para llevarlo a un chat. */
  const archivoDe = async (it: PizarraItem): Promise<File> => {
    const sha = typeof it.data.src === 'string' ? it.data.src : ''
    const nombre = typeof it.data.nombre === 'string' && it.data.nombre ? it.data.nombre : 'archivo'
    const tipo = typeof it.data.tipo === 'string' && it.data.tipo ? it.data.tipo : mimeDeNombre(nombre)
    if (!sha) throw new Error(t('Ese objeto no tiene archivo.'))
    const url = await blobDe(sha, tipo)
    return new File([await (await fetch(url)).blob()], nombre, { type: tipo })
  }

  // Arrastrar archivos desde el escritorio al lienzo.
  const alSoltar = (e: React.DragEvent): void => {
    e.preventDefault()
    setArrastrandoArchivo(false)
    if (soloLectura) return
    const base = aMundo(e.clientX, e.clientY)
    Array.from(e.dataTransfer.files).forEach((f, i) => void adjuntar(f, { x: base.x + i * 40, y: base.y + i * 40 }))
  }

  // Ctrl+V fuera de un cuadro de texto: archivos o imágenes del sistema, objetos copiados de la pizarra o texto suelto.
  useEffect(() => {
    const fn = (e: ClipboardEvent): void => {
      const tgt = e.target as HTMLElement | null
      if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable)) return
      if (soloLectura) return
      const archivos = Array.from(e.clipboardData?.files ?? [])
      const texto = e.clipboardData?.getData('text/plain') ?? ''
      const cursor = ultimoCursor.current.t ? { x: ultimoCursor.current.x, y: ultimoCursor.current.y } : centroVista()
      if (archivos.length) {
        e.preventDefault()
        archivos.forEach((f, i) => void adjuntar(f, { x: cursor.x + i * 40, y: cursor.y + i * 40 }))
      } else if (hayCopiados() && (texto === MARCA_PORTAPAPELES || !texto.trim())) {
        e.preventDefault()
        pegar()
      } else if (texto.trim()) {
        e.preventDefault()
        crear('text', cursor, 320, 60, { texto: texto.trim().slice(0, 4000), color: '#111827' })
      }
    }
    window.addEventListener('paste', fn)
    return () => window.removeEventListener('paste', fn)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soloLectura, pizarra.id])

  // La barra espaciadora (mantenida) convierte el arrastre en mover el lienzo.
  useEffect(() => {
    const quien = (e: KeyboardEvent): boolean => {
      const tgt = e.target as HTMLElement | null
      return !!tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable)
    }
    const abajo = (e: KeyboardEvent): void => {
      if (e.code === 'Space' && !quien(e)) {
        espacio.current = true
        e.preventDefault()
      }
    }
    const arriba = (e: KeyboardEvent): void => {
      if (e.code === 'Space') espacio.current = false
    }
    window.addEventListener('keydown', abajo)
    window.addEventListener('keyup', arriba)
    return () => {
      window.removeEventListener('keydown', abajo)
      window.removeEventListener('keyup', arriba)
    }
  }, [])
  // ---------- exportar ----------
  const cargarImagenes = async (): Promise<Record<string, HTMLImageElement>> => {
    const cache: Record<string, HTMLImageElement> = {}
    for (const it of items) {
      if (it.kind !== 'image' && it.kind !== 'gif') continue
      const sha = typeof it.data.src === 'string' ? it.data.src : ''
      if (!sha || cache[sha]) continue
      try {
        const nombre = typeof it.data.nombre === 'string' ? it.data.nombre : ''
        const url = await blobDe(sha, typeof it.data.tipo === 'string' && it.data.tipo ? it.data.tipo : mimeDeNombre(nombre))
        cache[sha] = await new Promise<HTMLImageElement>((ok, mal) => {
          const x = new Image()
          x.onload = () => ok(x)
          x.onerror = mal
          x.src = url
        })
      } catch {
        /* sin esa imagen: se dibuja como tarjeta */
      }
    }
    return cache
  }
  const alExportar = async (tipo: FormatoExport): Promise<void> => {
    setMenu(null)
    setOcupado(true)
    try {
      const nombre = pizarra.nombre.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'pizarra'
      if (tipo === 'png' || tipo === 'jpg' || tipo === 'webp') {
        const imagenes = await cargarImagenes()
        descargarBlob(await exportarImagen({ items, ajustes, imagenes }, tipo), `${nombre}.${tipo}`)
      } else if (tipo === 'pdf') {
        const imagenes = await cargarImagenes()
        descargarBlob(await exportarPDF({ items, ajustes, imagenes }), `${nombre}.pdf`)
      } else if (tipo === 'md') {
        const md = aMarkdown({
          nombre: pizarra.nombre, items, marcos, comentarios, nombreDe,
          textos: { fuera: t('Fuera de los marcos'), comentarios: t('Comentarios'), resuelto: t('resuelto') }
        })
        descargarBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${nombre}.md`)
      } else {
        const j = aJSON({ nombre: pizarra.nombre, items, marcos, comentarios, votos, reacciones, ajustes })
        descargarBlob(new Blob([j], { type: 'application/json' }), `${nombre}.json`)
      }
      setAviso(t('Listo: el archivo está en tu carpeta de descargas'))
    } catch {
      setAviso(t('No se pudo exportar la pizarra'))
    }
    setOcupado(false)
  }

  // ---------- barra de acciones de la selección ----------
  const colores = sel ? (sel.kind === 'stickyNote' ? PIZARRA_COLORES_NOTA : PIZARRA_COLORES_FORMA) : []
  const esLinea = !!sel && ['line', 'arrow', 'connector', 'freehand'].includes(sel.kind)
  const parcheSel = (p: Parameters<typeof parcheItem>[2]): void => {
    const d = docRef.current
    if (sel && d) parcheItem(d, sel.id, p)
  }

  return (
    <div ref={raizRef} className={cx(s.raiz, presentando !== null && s.presentando)} data-ancho={escalon.ancho} data-alto={escalon.bajo ? 'bajo' : 'normal'} data-asistente={asistenteOn ? 'si' : 'no'}>
      <div className={s.cab}>
        <button type="button" className={s.btnVolver} onClick={onVolver} aria-label={t('Volver a la lista de pizarras')} title={t('Volver a la lista de pizarras')}>
          <ArrowLeft size={17} aria-hidden="true" />
        </button>
        {renombrando && onRenombrar ? (
          <input
            className={s.tituloInput}
            defaultValue={pizarra.nombre}
            autoFocus
            maxLength={80}
            onBlur={(e) => {
              const v = e.currentTarget.value.trim()
              if (v) onRenombrar(v)
              setRenombrando(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') setRenombrando(false)
            }}
          />
        ) : (
          <span className={s.titulo} title={pizarra.soy === 'dueno' ? t('Doble clic para renombrar') : undefined} onDoubleClick={() => pizarra.soy === 'dueno' && onRenombrar && setRenombrando(true)}>
            {pizarra.nombre}
          </span>
        )}
        {soloLectura && <span className={s.soloVer}>{t('Solo ver')}</span>}
        <div className={s.menuWrap}>
          <button type="button" className={cx(s.btnCab, menu === 'tablero' && s.btnCabOn)} onClick={() => setMenu(menu === 'tablero' ? null : 'tablero')} title={t('Menú del tablero')} aria-label={t('Menú del tablero')} aria-expanded={menu === 'tablero'}>
            <EllipsisVertical size={16} aria-hidden="true" />
          </button>
          {menu === 'tablero' && <PizarraMenuTablero entradas={entradasTablero()} alCerrar={() => setMenu(null)} />}
        </div>
        <div className={s.flex} />
        <div className={s.presencia} title={t('Quién está ahora en la pizarra')}>
          <span className={s.avatar} style={{ background: yo.color }}>{yo.nombre.slice(0, 1).toUpperCase()}</span>
          {presencia.slice(0, 4).map((p) => (
            <button
              type="button"
              key={p.uid}
              className={cx(s.avatar, p.agente && s.avatarAgente)}
              style={{ background: p.color }}
              title={t('Ir a donde está {name}', { name: p.nombre || t('Alguien') })}
              aria-label={t('Ir a donde está {name}', { name: p.nombre || t('Alguien') })}
              onClick={() => {
                const el = viewportRef.current
                if (el && p.x !== null && p.y !== null) setVista((v) => ({ ...v, x: el.clientWidth / 2 - (p.x ?? 0) * v.zoom, y: el.clientHeight / 2 - (p.y ?? 0) * v.zoom }))
              }}
            >
              {p.agente ? <Bot size={11} aria-hidden="true" /> : p.nombre.slice(0, 1).toUpperCase() || '?'}
            </button>
          ))}
          {presencia.length > 4 && <span className={s.avatarMas}>{presencia.length - 4 + '…'}</span>}
          <span className={s.presenciaN}>{presencia.length + 1}</span>
        </div>
        <span className={cx(s.estado, !estado.conectado && s.estadoMal)} title={estado.error ?? ''}>
          <span className={s.estadoPunto} aria-hidden="true" />
          <span className={s.estadoTxt}>{estado.conectado ? t('En vivo') : t('Reconectando…')}</span>
        </span>
        <button
          type="button"
          className={s.btnCompartir}
          onClick={onCompartir}
          disabled={!onCompartir}
          title={onCompartir ? t('Compartir con un colaborador') : t('Solo quien creó la pizarra puede compartirla.')}
          aria-label={t('Compartir con un colaborador')}
        >
          <Users size={15} aria-hidden="true" />
          <span className={s.btnCompartirTxt}>{t('Compartir')}</span>
        </button>
        <div className={s.acciones}>
          {marcos.length > 0 && (
            <button type="button" className={s.btnCab} onClick={() => irAMarco(0)} title={t('Presentar los marcos')} aria-label={t('Presentar los marcos')}>
              <Presentation size={16} aria-hidden="true" />
            </button>
          )}
          <div className={s.menuWrap}>
            <button type="button" className={cx(s.btnCab, menu === 'exportar' && s.btnCabOn)} onClick={() => setMenu(menu === 'exportar' ? null : 'exportar')} title={t('Exportar la pizarra')} aria-label={t('Exportar la pizarra')}>
              <Download size={16} aria-hidden="true" />
            </button>
            {menu === 'exportar' && (
              <div className={s.menu} role="menu">
                {([['png', t('Imagen (PNG)')], ['jpg', t('Imagen (JPG)')], ['webp', t('Imagen (WebP)')], ['pdf', t('Documento (PDF)')], ['md', t('Texto (Markdown)')], ['json', t('Datos (JSON)')]] as Array<[FormatoExport, string]>).map(([f, texto]) => (
                  <button key={f} type="button" role="menuitem" className={s.menuItem} disabled={ocupado} onClick={() => void alExportar(f)}>
                    {texto}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className={s.menuWrap}>
            <button type="button" className={cx(s.btnCab, menu === 'ajustes' && s.btnCabOn)} onClick={() => setMenu(menu === 'ajustes' ? null : 'ajustes')} title={t('Ajustes de la pizarra')} aria-label={t('Ajustes de la pizarra')}>
              <SlidersHorizontal size={16} aria-hidden="true" />
            </button>
            {menu === 'ajustes' && (
              <PizarraAjustesMenu
                ajustes={ajustes}
                prefs={prefs}
                soloLectura={soloLectura}
                alAjustes={(a) => sync && ponerAjustes(sync.doc, a)}
                alPrefs={(p) => {
                  const n = { ...prefs, ...p }
                  setPrefs(n)
                  guardarPrefs(n)
                }}
              />
            )}
          </div>
        </div>
      </div>

      <div
        ref={viewportRef}
        className={s.lienzo}
        data-pizarra-lienzo=""
        style={{ ...(ajustes.fondo ? { background: ajustes.fondo } : {}), cursor: herramienta === 'seleccionar' ? 'default' : herramienta === 'mano' ? 'grab' : 'crosshair' }}
        onPointerDown={alPunteroAbajo}
        onPointerMove={alPunteroMueve}
        onPointerUp={alPunteroArriba}
        onPointerCancel={alPunteroArriba}
        onContextMenu={alMenuContextual}
        onDragOver={(e) => {
          if (soloLectura || !Array.from(e.dataTransfer.types).includes('Files')) return
          e.preventDefault()
          setArrastrandoArchivo(true)
        }}
        onDragLeave={() => setArrastrandoArchivo(false)}
        onDrop={alSoltar}
      >
        {ajustes.reticulas && (
          <div
            ref={reticulaRef}
            data-tam={ajustes.reticulaTam}
            className={cx(s.reticula, ajustes.reticulaEstilo === 'lineas' && s.reticulaLineas)}
            style={{
              ['--reticula-color' as string]: fondoClaro(ajustes.fondo) ? 'rgba(15, 23, 42, 0.14)' : 'rgba(148, 163, 184, 0.22)',
              backgroundSize: `${ajustes.reticulaTam * vistaRef.current.zoom}px ${ajustes.reticulaTam * vistaRef.current.zoom}px`,
              backgroundPosition: `${vistaRef.current.x}px ${vistaRef.current.y}px`,
              ...(ajustes.reticulaEstilo === 'puntos'
                ? { backgroundImage: `radial-gradient(circle, ${fondoClaro(ajustes.fondo) ? 'rgba(15, 23, 42, 0.32)' : 'rgba(148, 163, 184, 0.45)'} 1px, transparent 1.6px)` }
                : {})
            }}
            aria-hidden="true"
          />
        )}
        {arrastrandoArchivo && <div className={s.soltar} aria-hidden="true">{t('Suelta aquí para adjuntar')}</div>}
        {ctx && (
          <PizarraMenuContextual
            x={ctx.x}
            y={ctx.y}
            limites={{ w: viewportRef.current?.clientWidth || 800, h: viewportRef.current?.clientHeight || 600 }}
            item={objeto(ctx.id)}
            multiples={seleccionIds.length}
            soloLectura={soloLectura}
            hayCopiados={hayCopiados()}
            hayEstilo={leerEstilo() !== null}
            reticula={ajustes.reticulas}
            alElegir={alElegirMenu}
          />
        )}
        <div ref={mundoRef} className={s.mundo} style={{ transform: `translate(${vistaRef.current.x}px, ${vistaRef.current.y}px) scale(${vistaRef.current.zoom})` }}>
          {marcos.map((m) => (
            <div key={m.id} className={cx(s.marco, marcoSel === m.id && s.marcoOn)} style={{ left: m.x, top: m.y, width: m.w, height: m.h, background: m.color || colorMarco(ajustes.fondo), ...estiloTonoMarco(m.nombre) }} data-pizarra-marco={m.id} onPointerDown={(e) => alArranqueMarco(e, m)}>
              {renombrandoMarco === m.id ? (
                <input
                  className={s.marcoInput}
                  defaultValue={m.nombre}
                  autoFocus
                  maxLength={80}
                  onPointerDown={(e) => e.stopPropagation()}
                  onBlur={(e) => {
                    const v = e.currentTarget.value.trim()
                    if (v && docRef.current) parcheMarco(docRef.current, m.id, { nombre: v })
                    setRenombrandoMarco(null)
                  }}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Enter') e.currentTarget.blur()
                    if (e.key === 'Escape') setRenombrandoMarco(null)
                  }}
                />
              ) : (
                <div className={s.marcoTitulo} style={{ color: fondoClaro(ajustes.fondo) ? '#1e293b' : undefined }} onPointerDown={(e) => alArranqueMarco(e, m)} onDoubleClick={() => !soloLectura && setRenombrandoMarco(m.id)} title={soloLectura ? undefined : t('Doble clic para renombrar')}>
                  {tonoDe(m.nombre) && <span className={s.marcoPunto} style={{ background: COLORES_TONO[tonoDe(m.nombre)!].fuerte }} aria-hidden="true" />}
                  {m.nombre}
                </div>
              )}
              {marcoSel === m.id && !soloLectura && <div className={s.handle} style={{ right: -6, bottom: -6 }} title={t('Redimensionar')} onPointerDown={(e) => alHandleMarco(e, m)} />}
            </div>
          ))}
          {previaMarco && <div className={cx(s.marco, s.marcoOn)} style={{ left: previaMarco.x, top: previaMarco.y, width: previaMarco.w, height: previaMarco.h }} aria-hidden="true" />}
          {itemsVisibles.map((it) => (
            <PizarraItemView
              key={it.id}
              item={it}
              seleccionado={seleccionIds.includes(it.id)}
              editando={editando === it.id}
              soloLectura={soloLectura}
              urlImagen={urlImagen}
              alArrastrar={(e) => alArranqueObjeto(e, it)}
              alEditar={() => alDobleClick(it)}
              alGuardarTexto={(tx) => alGuardarTexto(it.id, tx)}
              alCambiarData={(data) => docRef.current && parcheItem(docRef.current, it.id, { data })}
              autor={it.data.verAutor === true ? nombreDe(it.creadoPor) : undefined}
              marcoEnlazado={typeof it.data.enlaceMarco === 'string' ? marcos.find((m) => m.id === it.data.enlaceMarco)?.nombre || (marcos.some((m) => m.id === it.data.enlaceMarco) ? t('Marco') : undefined) : undefined}
              alIrAlEnlace={() => irAlMarcoEnlazado(it)}
            />
          ))}
          {previa && (
            <PizarraItemView item={previa} seleccionado={false} editando={false} soloLectura urlImagen={urlImagen} alArrastrar={() => undefined} alEditar={() => undefined} alGuardarTexto={() => undefined} />
          )}
          {items.map((it) => {
            const rs = reacciones.filter((r) => r.objeto === it.id)
            const vs = votos.filter((v) => v.objeto === it.id && !v.tipo.startsWith('sesion:'))
            if (!rs.length && !vs.length) return null
            return (
              <div key={'ins' + it.id} style={{ position: 'absolute', left: Math.min(it.x, it.x + it.w), top: Math.max(it.y, it.y + it.h) + 6 }}>
                <Insignias reacciones={rs} votos={vs} yo={yo.uid} soloLectura={soloLectura} alReaccionar={(em) => alternarReaccion(it.id, em)} alVotar={() => alternarVoto(it.id)} />
              </div>
            )
          })}
          {votoAbierto && votacion && items.filter((it) => it.kind !== 'line' && it.kind !== 'arrow' && it.kind !== 'connector' && it.kind !== 'freehand').map((it) => {
            const mios = votos.filter((v) => v.objeto === it.id && v.uid === yo.uid && v.tipo === tipoVotoSesion(votacion.id)).length
            return (
              <div key={'vs' + it.id} style={{ position: 'absolute', left: Math.max(it.x, it.x + it.w), top: Math.min(it.y, it.y + it.h), transform: `translate(-100%, -50%) scale(${1 / vista.zoom})`, transformOrigin: 'right center', zIndex: 5 }}>
                <VotoSesion mios={mios} quedan={quedanVotos} alSumar={() => votarSesion(it.id, true)} alQuitar={() => votarSesion(it.id, false)} />
              </div>
            )
          })}
          {prefs.dimensiones && !soloLectura && (() => {
            const c = selItems.length > 1 ? cajaDeTodos(selItems) : sel ? { x: Math.min(sel.x, sel.x + sel.w), y: Math.min(sel.y, sel.y + sel.h), w: Math.abs(sel.w), h: Math.abs(sel.h) } : null
            if (!c) return null
            return <div className={s.dimension} style={{ left: c.x + c.w / 2, top: c.y + c.h + 12 / vista.zoom, fontSize: 12 / vista.zoom }}>{Math.round(c.w)} × {Math.round(c.h)}</div>
          })()}
          {marquesina && <div className={s.marquesina} style={{ left: marquesina.x, top: marquesina.y, width: marquesina.w, height: marquesina.h }} aria-hidden="true" />}
          {selItems.length > 1 && (() => {
            const c = cajaDeTodos(selItems)
            return c ? <div className={s.selGrupo} style={{ left: c.x - 6, top: c.y - 6, width: c.w + 12, height: c.h + 12 }} aria-hidden="true" /> : null
          })()}
          {sel && !soloLectura && !sel.locked && !esLinea && (
            <div className={s.selCaja} style={{ left: sel.x, top: sel.y, width: Math.abs(sel.w), height: Math.abs(sel.h), transform: `rotate(${sel.rotation}deg)` }} aria-hidden="true">
              {(Object.keys(ASAS) as Asa[]).map((asa) => (
                <div key={asa} className={cx(s.handle, s['asa_' + asa])} title={t('Redimensionar')} onPointerDown={(e) => alHandle(e, 'redim', sel, asa)} />
              ))}
              <div className={s.handle} style={{ left: '50%', top: -30 }} title={t('Rotar')} onPointerDown={(e) => alHandle(e, 'rotar', sel)} />
            </div>
          )}
        </div>
        {marcoSel && !soloLectura && !sel && selItems.length === 0 && (() => {
          const m = marcos.find((x) => x.id === marcoSel)
          if (!m) return null
          const ancho = viewportRef.current?.clientWidth || 800
          const arriba = m.y * vista.zoom + vista.y - 104
          const top = arriba < 8 ? (m.y + m.h) * vista.zoom + vista.y + 14 : arriba
          const left = Math.max(190, Math.min(ancho - 190, (m.x + m.w / 2) * vista.zoom + vista.x))
          return (
            <div className={s.barraSel} style={{ left, top }} role="toolbar" aria-label={t('Color del marco')} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
              <select
                className={s.selectMarco}
                value={FORMATOS_MARCO.find((f) => Math.abs(f.w - m.w) < 2 && Math.abs(f.h - m.h) < 2)?.id ?? ''}
                onChange={(e) => {
                  const f = FORMATOS_MARCO.find((x) => x.id === e.currentTarget.value)
                  if (f && docRef.current) parcheMarco(docRef.current, m.id, { w: f.w, h: f.h })
                }}
                title={t('Formato del marco')}
                aria-label={t('Formato del marco')}
              >
                <option value="">{t('Personalizado')}</option>
                {FORMATOS_MARCO.map((f) => (
                  <option key={f.id} value={f.id}>{t(f.nombre)}</option>
                ))}
              </select>
              <span className={s.sep} aria-hidden="true" />
              <span className={s.contador}>{t('Fondo')}</span>
              <span className={s.barraSelColores}>
                {COLORES_MARCO.map((c) => (
                  <button
                    key={c || 'gris'}
                    type="button"
                    className={cx(s.punto, (m.color ?? '') === c && s.puntoOn)}
                    style={{ background: c || colorMarco(ajustes.fondo) }}
                    title={c ? t('Cambiar el color') : t('Color de siempre')}
                    aria-label={c ? t('Cambiar el color') : t('Color de siempre')}
                    onClick={() => docRef.current && parcheMarco(docRef.current, m.id, { color: c })}
                  />
                ))}
              </span>
              <span className={s.sep} aria-hidden="true" />
              <button type="button" className={s.btnSel} onClick={() => setRenombrandoMarco(m.id)} title={t('Cambiar el nombre')} aria-label={t('Cambiar el nombre')}>
                <Pencil size={15} aria-hidden="true" />
              </button>
              <button type="button" className={s.btnSel} onClick={() => void copiarComoImagen(hijosDeMarco(m, items))} title={t('Copiar como imagen')} aria-label={t('Copiar como imagen')}>
                <ImageDown size={15} aria-hidden="true" />
              </button>
              <button type="button" className={s.btnSel} onClick={() => setSeleccionIds(hijosDeMarco(m, items).map((i) => i.id))} title={t('Seleccionar lo que hay dentro')} aria-label={t('Seleccionar lo que hay dentro')}>
                <SquareDashedMousePointer size={15} aria-hidden="true" />
              </button>
              <button type="button" className={cx(s.btnSel, s.btnSelMal)} onClick={() => { if (docRef.current) { eliminarMarco(docRef.current, m.id); setMarcoSel(null) } }} title={t('Borrar el marco')} aria-label={t('Borrar el marco')}>
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </div>
          )
        })()}
        {sel && !soloLectura && !sel.locked && editando !== sel.id && seleccionIds.length === 1 && esConectable(sel) && (() => {
          const x0 = Math.min(sel.x, sel.x + sel.w) * vista.zoom + vista.x
          const y0 = Math.min(sel.y, sel.y + sel.h) * vista.zoom + vista.y
          const x1 = Math.max(sel.x, sel.x + sel.w) * vista.zoom + vista.x
          const y1 = Math.max(sel.y, sel.y + sel.h) * vista.zoom + vista.y
          const sitios = [
            { dir: 'derecha' as const, left: x1 + 22, top: (y0 + y1) / 2 },
            { dir: 'izquierda' as const, left: x0 - 22, top: (y0 + y1) / 2 },
            { dir: 'abajo' as const, left: (x0 + x1) / 2, top: y1 + 22 },
            { dir: 'arriba' as const, left: (x0 + x1) / 2, top: y0 - 22 }
          ]
          return sitios.map((p) => (
            <button key={p.dir} type="button" className={s.masConectado} style={{ left: p.left, top: p.top }} onPointerDown={(e) => e.stopPropagation()} onClick={() => crearConectado(sel, p.dir)} title={t('Añadir una idea conectada (Tab)')} aria-label={t('Añadir una idea conectada (Tab)')}>
              <Plus size={12} aria-hidden="true" />
            </button>
          ))
        })()}
        {sel && !soloLectura && (() => {
          const ancho = viewportRef.current?.clientWidth || 800
          const arriba = Math.min(sel.y, sel.y + sel.h) * vista.zoom + vista.y - 56
          const abajo = Math.max(sel.y, sel.y + sel.h) * vista.zoom + vista.y + 14
          const top = arriba < 8 ? abajo : arriba
          const left = Math.max(150, Math.min(ancho - 150, (sel.x + sel.w / 2) * vista.zoom + vista.x))
          return (
            <div className={s.barraSel} style={{ left, top }} role="toolbar" aria-label={t('Acciones del objeto')} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
              {!sel.locked && tieneColor(sel.kind) && (
                <>
                  <span className={s.barraSelColores} aria-label={t('Color')}>
                    {colores.map((c) => (
                      <button key={c} type="button" className={cx(s.punto, typeof sel.data.color === 'string' && sel.data.color === c && s.puntoOn)} style={{ background: c }} title={t('Cambiar el color')} aria-label={t('Cambiar el color')} onClick={() => parcheSel({ data: { ...sel.data, color: c } })} />
                    ))}
                  </span>
                  <span className={s.sep} aria-hidden="true" />
                </>
              )}
              {!sel.locked && esImagen(sel.kind) && <PizarraBarraImagen items={[sel]} alDatos={(p) => formatoVarios([sel], p, esImagen)} />}
              {!sel.locked && conExtras(sel.kind) && <PizarraBarraNota items={[sel]} alDatos={(p) => formatoVarios([sel], p, conExtras)} alTamanoNota={(l) => tamanoNotas([sel], l)} marcos={marcos.map((m) => ({ id: m.id, nombre: m.nombre }))} />}
              {!sel.locked && esLineaEditable(sel.kind) && <PizarraBarraLinea items={[sel]} alCambiar={(p) => formatoVarios([sel], p, esLineaEditable)} alInvertir={() => invertirLineas([sel])} />}
              {!sel.locked && tieneFormato(sel.kind) && <PizarraBarraTexto items={[sel]} alFormato={(p) => formatoVarios([sel], p)} alConvertir={(a) => convertirObjeto(sel, a)} />}
              {!sel.locked && (
                <>
                  {barraMiro([sel])}
                  <span className={s.sep} aria-hidden="true" />
                </>
              )}
              <button type="button" className={s.btnSel} onClick={() => bloquearAlternar(sel.id)} title={sel.locked ? t('Desbloquear el objeto') : t('Bloquear el objeto')} aria-label={sel.locked ? t('Desbloquear el objeto') : t('Bloquear el objeto')}>
                {sel.locked ? <LockOpen size={15} aria-hidden="true" /> : <Lock size={15} aria-hidden="true" />}
              </button>
              {!sel.locked && (
                <>
                  <button type="button" className={s.btnSel} onClick={() => ordenar(sel.id, 'frente')} title={t('Traer al frente')} aria-label={t('Traer al frente')}>
                    <BringToFront size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className={cx(s.btnSel, emojis && s.btnSelOn)} onClick={() => setEmojis((v) => !v)} title={t('Reaccionar')} aria-label={t('Reaccionar')} aria-expanded={emojis}>
                    <Smile size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className={cx(s.btnSel, votos.some((v) => v.objeto === sel.id && v.uid === yo.uid) && s.btnSelOn)} onClick={() => alternarVoto(sel.id)} title={t('Votar')} aria-label={t('Votar')}>
                    <ThumbsUp size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className={s.btnSel} onClick={() => duplicar(sel.id)} title={t('Duplicar (Ctrl+D)')} aria-label={t('Duplicar (Ctrl+D)')}>
                    <Copy size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className={cx(s.btnSel, s.btnSelMal)} onClick={() => borrar(sel.id)} title={t('Borrar (Supr)')} aria-label={t('Borrar (Supr)')}>
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </>
              )}
              <span className={s.sep} aria-hidden="true" />
              {emojis && (
                <div style={{ position: 'absolute', left: '50%', top: 'calc(100% + 8px)', transform: 'translateX(-50%)', zIndex: 45 }}>
                  <SelectorEmoji elegidos={reacciones.filter((r) => r.objeto === sel.id && r.uid === yo.uid).map((r) => r.emoji)} alElegir={(em) => alternarReaccion(sel.id, em)} />
                </div>
              )}
              <button
                type="button"
                className={s.btnSel}
                title={t('Más opciones')}
                aria-label={t('Más opciones')}
                onClick={() => setCtx({ x: left + 90, y: top + 40, id: sel.id, punto: centroVista() })}
              >
                <MoreHorizontal size={15} aria-hidden="true" />
              </button>
            </div>
          )
        })()}
        {selItems.length > 1 && !soloLectura && (() => {
          const c = cajaDeTodos(selItems)
          if (!c) return null
          const ancho = viewportRef.current?.clientWidth || 800
          const arriba = c.y * vista.zoom + vista.y - 62
          const top = arriba < 8 ? (c.y + c.h) * vista.zoom + vista.y + 16 : arriba
          const left = Math.max(190, Math.min(ancho - 190, (c.x + c.w / 2) * vista.zoom + vista.x))
          const boton = (texto: string, Icono: typeof AlignStartVertical, alClic: () => void, apagado = false) => (
            <button type="button" className={s.btnSel} disabled={apagado} onClick={alClic} title={texto} aria-label={texto}>
              <Icono size={15} aria-hidden="true" />
            </button>
          )
          return (
            <div className={s.barraSel} style={{ left, top }} role="toolbar" aria-label={t('Acciones de la selección')} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
              <PizarraFiltro items={selItems} alFiltrar={(kind) => setSeleccionIds(selItems.filter((i) => esDelTipo(i, kind)).map((i) => i.id))} />
              <span className={s.sep} aria-hidden="true" />
              <PizarraBarraTexto items={selItems} alFormato={(p) => formatoVarios(selItems, p)} />
              <PizarraBarraNota items={selItems} alDatos={(p) => formatoVarios(selItems, p, conExtras)} alTamanoNota={(l) => tamanoNotas(selItems, l)} marcos={marcos.map((m) => ({ id: m.id, nombre: m.nombre }))} />
              <PizarraBarraLinea items={selItems} alCambiar={(p) => formatoVarios(selItems, p, esLineaEditable)} alInvertir={() => invertirLineas(selItems)} />
              {boton(t('A la izquierda'), AlignStartVertical, () => alinearSel('izquierda'))}
              {boton(t('Al centro'), AlignCenterVertical, () => alinearSel('centro'))}
              {boton(t('A la derecha'), AlignEndVertical, () => alinearSel('derecha'))}
              {boton(t('Arriba'), AlignStartHorizontal, () => alinearSel('arriba'))}
              {boton(t('En medio'), AlignCenterHorizontal, () => alinearSel('medio'))}
              {boton(t('Abajo'), AlignEndHorizontal, () => alinearSel('abajo'))}
              <span className={s.sep} aria-hidden="true" />
              {boton(t('Repartir en horizontal'), AlignHorizontalSpaceBetween, () => distribuirSel('horizontal'), selItems.length < 3)}
              {boton(t('Repartir en vertical'), AlignVerticalSpaceBetween, () => distribuirSel('vertical'), selItems.length < 3)}
              <span className={s.sep} aria-hidden="true" />
              {barraMiro(selItems)}
              <span className={s.sep} aria-hidden="true" />
              {boton(selItems.every((i) => i.locked) ? t('Desbloquear el objeto') : t('Bloquear el objeto'), selItems.every((i) => i.locked) ? LockOpen : Lock, () => bloquearAlternar(selItems[0].id))}
              {boton(t('Duplicar (Ctrl+D)'), Copy, () => duplicar(selItems[0].id))}
              <button type="button" className={cx(s.btnSel, s.btnSelMal)} onClick={() => borrar(selItems[0].id)} title={t('Borrar (Supr)')} aria-label={t('Borrar (Supr)')}>
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </div>
          )
        })()}
        {prefs.comentarios && comentarios.map((c) => {
          const pos = posComentario(c)
          if (!pos) return null
          return (
            <div key={'pin' + c.id} data-pizarra-hilo="">
              <PinComentario c={c} pos={pos} nombre={nombreDe(c.autor)} abierto={hilo === c.id} alAbrir={() => { setBorradorCom(null); setHilo(hilo === c.id ? null : c.id) }} />
            </div>
          )
        })}
        {prefs.comentarios && hilo && (() => {
          const c = comentarios.find((x) => x.id === hilo)
          const pos = c && posComentario(c)
          if (!c || !pos) return null
          return (
            <div data-pizarra-hilo="">
              <HiloComentario
                c={c}
                pos={pos}
                limites={{ w: viewportRef.current?.clientWidth || 800, h: viewportRef.current?.clientHeight || 600 }}
                nombreDe={nombreDe}
                puedoEscribir={!soloLectura}
                puedoBorrar={!soloLectura && (c.autor === yo.uid || pizarra.soy === 'dueno')}
                alResponder={(texto) => docRef.current && responderComentario(docRef.current, c.id, { autor: yo.uid, texto, creado: Date.now() })}
                alResolver={() => docRef.current && resolverComentario(docRef.current, c.id, !c.resuelto)}
                alBorrar={() => { if (docRef.current) borrarComentario(docRef.current, c.id); setHilo(null) }}
                alCerrar={() => setHilo(null)}
              />
            </div>
          )
        })()}
        {borradorCom && (() => {
          const pos = posComentario(borradorCom)
          if (!pos) return null
          return (
            <div data-pizarra-hilo="">
              <NuevoComentario pos={pos} limites={{ w: viewportRef.current?.clientWidth || 800, h: viewportRef.current?.clientHeight || 600 }} alEnviar={enviarComentario} alCancelar={() => { setBorradorCom(null); soltarHerramienta() }} />
            </div>
          )
        })()}
        {prefs.barras && (() => {
          const r = viewportRef.current
          const g = geometriaBarras(vista, r?.clientWidth || 800, r?.clientHeight || 600, cajaDeTodos([...items, ...marcos.map((m) => ({ x: m.x, y: m.y, w: m.w, h: m.h }))]))
          return <PizarraBarras h={g.h} v={g.v} alMover={(dx, dy) => setVista((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))} />
        })()}
        {prefs.cursores && [...presencia.filter((p) => !agenteVivo.cursores.some((c) => c.uid === p.uid)), ...agenteVivo.cursores.map((c) => ({ uid: c.uid, nombre: c.nombre, color: c.color, agente: true, x: c.x, y: c.y, ts: 0 }))]
          .filter((p) => p.x !== null && p.y !== null)
          .map((p) => (
            <div key={p.uid} className={cx(s.cursor, p.agente && s.cursorAgente)} style={{ left: (p.x ?? 0) * vista.zoom + vista.x, top: (p.y ?? 0) * vista.zoom + vista.y, borderColor: p.color, color: p.color }} aria-hidden="true">
              {p.agente && <Bot size={10} className={s.cursorBot} style={{ color: p.color }} />}
              <span className={s.cursorNombre}>{p.nombre || p.uid}</span>
            </div>
          ))}
      </div>

      <div className={s.barraHerr} role="toolbar" aria-label={t('Herramientas de la pizarra')} onWheel={(e) => { if (escalon.ancho === 'xs' || escalon.bajo) e.currentTarget.scrollLeft += e.deltaY }}>
        {HERRAMIENTAS.map((h) => (
          <button key={h.id} type="button" className={cx(s.herr, herramienta === h.id && s.herrOn, herramienta === h.id && fija && s.herrFija, soloLectura && !['seleccionar', 'mano'].includes(h.id) && s.herrOff)} onClick={() => elegirHerramienta(h.id)} onDoubleClick={() => fijarHerramienta(h.id)} title={t(h.texto)} aria-label={t(h.texto)} aria-pressed={herramienta === h.id}>
            <h.icono size={16} aria-hidden="true" />
          </button>
        ))}
        <span className={s.herrSep} aria-hidden="true" />
        <button type="button" className={cx(s.herr, anadir && s.herrOn, soloLectura && s.herrOff)} onClick={() => !soloLectura && setAnadir((v) => !v)} title={t('Añadir a la pizarra')} aria-label={t('Añadir a la pizarra')} aria-expanded={anadir}>
          <FilePlus2 size={16} aria-hidden="true" />
        </button>
        <button type="button" className={cx(s.herr, soloLectura && s.herrOff)} onClick={() => !soloLectura && setGaleria({ cat: null })} title={t('Plantillas')} aria-label={t('Plantillas')}>
          <LayoutTemplate size={16} aria-hidden="true" />
        </button>
        <button type="button" className={cx(s.herr, menuCrono && s.herrOn, soloLectura && s.herrOff)} onClick={() => { if (!soloLectura) { setMenuCrono((v) => !v); setListaMarcos(false); setFormas(false); setPegatinas(false); setAnadir(false) } }} title={t('Cronómetro')} aria-label={t('Cronómetro')} aria-expanded={menuCrono}>
          <Timer size={16} aria-hidden="true" />
        </button>
        <button type="button" className={cx(s.herr, menuReunion && s.herrOn)} onClick={() => { setMenuReunion((v) => !v); setMenuCrono(false); setListaMarcos(false); setFormas(false); setPegatinas(false); setAnadir(false) }} title={t('Reunión')} aria-label={t('Reunión')} aria-expanded={menuReunion}>
          <Users size={16} aria-hidden="true" />
        </button>
        <button type="button" className={cx(s.herr, listaMarcos && s.herrOn)} onClick={() => { setListaMarcos((v) => !v); setFormas(false); setPegatinas(false); setAnadir(false) }} title={t('Lista de marcos')} aria-label={t('Lista de marcos')} aria-expanded={listaMarcos}>
          <LayoutList size={16} aria-hidden="true" />
        </button>
        <button type="button" className={cx(s.herr, formas && s.herrOn, soloLectura && s.herrOff)} onClick={() => { if (!soloLectura) { setFormas((v) => !v); setPegatinas(false); setAnadir(false) } }} title={t('Formas')} aria-label={t('Formas')} aria-expanded={formas}>
          <Shapes size={16} aria-hidden="true" />
        </button>
        <button type="button" className={cx(s.herr, pegatinas && s.herrOn, soloLectura && s.herrOff)} onClick={() => !soloLectura && setPegatinas((v) => !v)} title={t('Pegatinas')} aria-label={t('Pegatinas')} aria-expanded={pegatinas}>
          <Sticker size={16} aria-hidden="true" />
        </button>
        {prefs.deshacer && <span className={s.herrSep} aria-hidden="true" />}
        {prefs.deshacer && <><button type="button" className={cx(s.herr, (soloLectura || !historial.current?.canUndo()) && s.herrOff)} onClick={deshacer} disabled={soloLectura || !historial.current?.canUndo()} title={t('Deshacer (Ctrl+Z)')} aria-label={t('Deshacer (Ctrl+Z)')}>
          <Undo2 size={16} aria-hidden="true" />
        </button>
        <button type="button" className={cx(s.herr, (soloLectura || !historial.current?.canRedo()) && s.herrOff)} onClick={rehacer} disabled={soloLectura || !historial.current?.canRedo()} title={t('Rehacer (Ctrl+Mayús+Z)')} aria-label={t('Rehacer (Ctrl+Mayús+Z)')}>
          <Redo2 size={16} aria-hidden="true" />
        </button></>}
      </div>

      {anadir && (
        <div className={s.popHerr}>
          <PizarraAnadirMenu ids={PLANTILLAS_RAPIDAS} alElegir={insertarPlantilla} alGaleria={(cat) => { setAnadir(false); setGaleria({ cat }) }} />
        </div>
      )}
      {herramienta === 'lapis' && !soloLectura && (
        <div className={s.popHerr}>
          <div className={s.panelLapiz} role="dialog" aria-label={t('Lápiz')}>
            {([['boligrafo', PenLine, 'Bolígrafo'], ['marcador', Highlighter, 'Marcador'], ['goma', Eraser, 'Goma']] as const).map(([m, Icono, nombre]) => (
              <button key={m} type="button" className={cx(s.btnSel, lapiz.modo === m && s.btnSelOn)} onClick={() => setLapiz((l) => ({ ...l, modo: m, color: m === 'marcador' && l.modo !== 'marcador' ? '#facc15' : m === 'boligrafo' && l.modo === 'marcador' ? '#1e293b' : l.color }))} title={t(nombre)} aria-label={t(nombre)} aria-pressed={lapiz.modo === m}>
                <Icono size={16} aria-hidden="true" />
              </button>
            ))}
            {lapiz.modo !== 'goma' && (
              <>
                <span className={s.sepH} aria-hidden="true" />
                {(lapiz.modo === 'marcador' ? ['#facc15', '#4ade80', '#60a5fa', '#f472b6', '#fb923c'] : ['#1e293b', '#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c']).map((c) => (
                  <button key={c} type="button" className={cx(s.punto, lapiz.color === c && s.puntoOn)} style={{ background: c }} onClick={() => setLapiz((l) => ({ ...l, color: c }))} title={t('Cambiar el color')} aria-label={t('Cambiar el color')} />
                ))}
                <span className={s.sepH} aria-hidden="true" />
                {[2, 3, 5, 8].map((g) => (
                  <button key={g} type="button" className={cx(s.btnSel, lapiz.grosor === g && s.btnSelOn)} onClick={() => setLapiz((l) => ({ ...l, grosor: g }))} title={t('Grosor')} aria-label={`${t('Grosor')} ${g}`}>
                    <span className={s.puntoGrosor} style={{ width: g + 3, height: g + 3, background: lapiz.color }} aria-hidden="true" />
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      )}
      {menuCrono && (
        <div className={s.popHerr}>
          <MenuCronometro alPoner={(min) => { const d = docRef.current; if (d) ponerCronometro(d, { total: min * 60000, fin: Date.now() + min * 60000, pausa: null }); setMenuCrono(false) }} />
        </div>
      )}
      {menuReunion && (
        <div className={s.popHerr}>
          <MenuReunion reunion={reunion} soyLider={soyLider} cursores={prefs.cursores} puedeEditar={!soloLectura} alTraer={traerATodos} alCursores={() => cambiarPrefs({ cursores: !prefs.cursores })} alVotar={empezarVotacion} alTalktrack={(cam) => void empezarTalktrack(cam)} grabando={!!grabacion} />
        </div>
      )}
      {grabacion && <GrabadorTalktrack stream={grabacion.stream} inicio={grabacion.inicio} alParar={() => pararTalktrack(false)} alDescartar={() => pararTalktrack(true)} />}
      {reproduciendo && !grabacion && (
        <ReproductorTalktrack
          {...reproduciendo}
          alVista={(c) => { const el = viewportRef.current; if (el) setVista({ x: el.clientWidth / 2 - c.cx * c.zoom, y: el.clientHeight / 2 - c.cy * c.zoom, zoom: c.zoom }) }}
          alCerrar={() => setReproduciendo(null)}
        />
      )}
      {reunion && presentando === null && (
        <AvisoReunion reunion={reunion} soyLider={soyLider} siguiendo={sigoReunion} alParar={() => traerATodos(false)} alDejar={() => setSigoReunion(false)} alVolver={() => setSigoReunion(true)} />
      )}
      {votoAbierto && votacion && (
        <BarraVotacion v={votacion} quedan={quedanVotos} puedoTerminar={!soloLectura && votacion.creador === yo.uid} alTerminar={() => { const d = docRef.current; if (d) ponerVotacion(d, { ...votacion, terminada: true }); setAhoraVoto(Date.now()) }} />
      )}
      {verResultados && votacion && (
        <ResultadosVotacion
          filas={resultadosVotacion(votos, votacion)}
          items={items}
          puedoCerrar={!soloLectura && votacion.creador === yo.uid}
          alIr={(id) => { const it = items.find((i) => i.id === id); if (it) { setSeleccion(id); encuadrar({ x: Math.min(it.x, it.x + it.w), y: Math.min(it.y, it.y + it.h), w: Math.abs(it.w) || 1, h: Math.abs(it.h) || 1 }, 120, 1.5) } }}
          alCerrar={() => { const d = docRef.current; if (d) ponerVotacion(d, null) }}
          alOcultar={() => setResultadosVistos(votacion.id)}
        />
      )}
      {cronometro && (
        <CronometroVisible c={cronometro} puedeEditar={!soloLectura} alPoner={(c) => { const d = docRef.current; if (d) ponerCronometro(d, c) }} />
      )}
      {listaMarcos && (
        <div className={s.popHerr}>
          <div className={s.listaMarcos} role="dialog" aria-label={t('Lista de marcos')}>
            <strong className={s.listaMarcosTit}>{t('Marcos')}</strong>
            {marcos.length === 0 && <p className={s.listaMarcosVacia}>{t('Aún no hay marcos. Dibuja uno con la herramienta Marco (F).')}</p>}
            {[...marcos].sort((a, b) => a.orden - b.orden).map((m, i, todos) => (
              <div key={m.id} className={s.filaMarco}>
                <button type="button" className={s.filaMarcoIr} onClick={() => { encuadrar(m, 30); setMarcoSel(m.id) }}>
                  <span className={s.filaMarcoNum}>{i + 1}</span>
                  <span className={s.filaMarcoMuestra} style={{ background: m.color || colorMarco(ajustes.fondo), aspectRatio: `${Math.max(1, m.w)} / ${Math.max(1, m.h)}` }} aria-hidden="true" />
                  <span className={s.filaMarcoNombre}>{m.nombre}</span>
                </button>
                {!soloLectura && (
                  <>
                    <button type="button" className={s.btnSel} disabled={i === 0} onClick={() => { const d = docRef.current; const o = todos[i - 1]; if (d && o) d.transact(() => { parcheMarco(d, m.id, { orden: o.orden }); parcheMarco(d, o.id, { orden: m.orden }) }) }} title={t('Subir un puesto')} aria-label={t('Subir un puesto')}>
                      <ChevronUp size={14} aria-hidden="true" />
                    </button>
                    <button type="button" className={s.btnSel} disabled={i === todos.length - 1} onClick={() => { const d = docRef.current; const o = todos[i + 1]; if (d && o) d.transact(() => { parcheMarco(d, m.id, { orden: o.orden }); parcheMarco(d, o.id, { orden: m.orden }) }) }} title={t('Bajar un puesto')} aria-label={t('Bajar un puesto')}>
                      <ChevronDown size={14} aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {formas && (
        <div className={s.popHerr}>
          <PizarraFormasPanel alElegir={ponerForma} alCerrar={() => setFormas(false)} />
        </div>
      )}
      {pegatinas && (
        <div className={s.popHerr}>
          <PizarraPegatinas alElegir={ponerPegatina} alSubirGif={() => { setPegatinas(false); puntoImagen.current = null; archivoRef.current?.click() }} />
        </div>
      )}

      <div className={s.zoom} aria-label={t('Zoom')}>
        <button type="button" className={s.btnZoom} onClick={() => setVista((v) => ({ ...v, zoom: Math.max(0.08, v.zoom / 1.25) }))} aria-label={t('Alejar')}>
          <Minus size={14} aria-hidden="true" />
        </button>
        <button type="button" className={s.zoomPct} onClick={ajustarVista} title={t('Ajustar a la ventana')}>
          {Math.round(vista.zoom * 100)}%
        </button>
        <button type="button" className={s.btnZoom} onClick={() => setVista((v) => ({ ...v, zoom: Math.min(4, v.zoom * 1.25) }))} aria-label={t('Acercar')}>
          <Plus size={14} aria-hidden="true" />
        </button>
        <button type="button" className={s.btnZoom} onClick={ajustarVista} title={t('Ajustar a la ventana')} aria-label={t('Ajustar a la ventana')}>
          <Maximize2 size={14} aria-hidden="true" />
        </button>
        <button type="button" className={cx(s.btnZoom, minimapa && s.btnZoomOn)} onClick={() => setMinimapa((m) => !m)} title={t('Minimapa')} aria-label={t('Minimapa')} aria-pressed={minimapa}>
          <IconoMapa size={14} aria-hidden="true" />
        </button>
      </div>
      {minimapa && presentando === null && (
        <PizarraMinimapa
          items={items}
          marcos={marcos}
          vista={vista}
          ancho={viewportRef.current?.clientWidth ?? 800}
          alto={viewportRef.current?.clientHeight ?? 600}
          alIr={(x, y) => {
            const el = viewportRef.current
            if (el) setVista((v) => ({ ...v, x: el.clientWidth / 2 - x * v.zoom, y: el.clientHeight / 2 - y * v.zoom }))
          }}
        />
      )}

      {asistenteOn && presentando === null && !galeria && <PizarraAsistenteBarra trabajando={trabajaKywai} soloLectura={soloLectura} alEnviar={pedirAKywai} alCerrar={() => cambiarPrefs({ asistente: false })} voz={vozEnVivo} chat={chatEnBarra} />}
      {atajos && <PizarraAtajos alCerrar={() => setAtajos(false)} />}
      {compartirChat && <PizarraCompartirChat item={compartirChat} obtenerArchivo={() => archivoDe(compartirChat)} alAviso={setAviso} alCerrar={() => setCompartirChat(null)} />}
      {doc && estado.conectado && items.length === 0 && marcos.length === 0 && !previa && !borradorCom && herramienta === 'seleccionar' && presentando === null && (
        <div className={s.vacia} role="note">
          <strong>{soloLectura ? t('Todavía no hay nada en esta pizarra') : t('Tu pizarra está vacía')}</strong>
          {!soloLectura && (
            <>
              <span>{t('Elige una herramienta de la izquierda o empieza con una plantilla.')}</span>
              <div className={s.vaciaBotones}>
                <button type="button" className={s.vaciaPrimario} onClick={() => setGaleria({ cat: null })}>
                  <LayoutTemplate size={15} aria-hidden="true" /> {t('Elegir una plantilla')}
                </button>
                <button type="button" className={s.vaciaSecundario} onClick={() => setHerramienta('nota')}>
                  <StickyNote size={15} aria-hidden="true" /> {t('Añadir una nota')}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {galeria && <PizarraPlantillasDialog inicial={galeria.cat} alElegir={insertarPlantilla} alGuardarActual={guardarComoPlantilla} alCerrar={() => setGaleria(null)} />}
      {herramienta !== 'seleccionar' && presentando === null && (
        <div className={s.pista} role="status">
          {fija
            ? t('Herramienta fija: {name}. Esc para soltarla.', { name: t(HERRAMIENTAS.find((h) => h.id === herramienta)?.texto ?? '') })
            : t('Herramienta: {name}. Esc para volver a Seleccionar. Doble clic en ella para dejarla fija.', { name: t(HERRAMIENTAS.find((h) => h.id === herramienta)?.texto ?? '') })}
        </div>
      )}
      {presentando !== null && (
        <div className={s.presentacion} role="toolbar" aria-label={t('Presentación')}>
          <button type="button" className={s.btnSel} onClick={() => irAMarco(presentando - 1)} disabled={presentando <= 0} aria-label={t('Marco anterior')} title={t('Marco anterior')}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span className={s.presentacionTitulo}>{presentando + 1} / {marcos.length} · {marcos[presentando]?.nombre ?? ''}</span>
          <button type="button" className={s.btnSel} onClick={() => irAMarco(presentando + 1)} disabled={presentando >= marcos.length - 1} aria-label={t('Marco siguiente')} title={t('Marco siguiente')}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <button type="button" className={s.btnSel} onClick={() => setPresentando(null)} aria-label={t('Salir de la presentación')} title={t('Salir de la presentación')}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {aviso && <div className={s.aviso} role="status">{aviso}</div>}
      {ocupado && <div className={s.ocupado} role="status">{t('Un momento…')}</div>}
      <input ref={archivoRef} type="file" multiple className={s.oculto} onChange={(e) => void alArchivo(e)} aria-hidden="true" tabIndex={-1} />
    </div>
  )
}
