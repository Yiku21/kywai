import { flushSync } from 'react-dom'
import { driver, type Driver, type DriveStep } from 'driver.js'
import 'driver.js/dist/driver.css'
import './IntroTour.css'
import type { SettingsTab } from '@/store/cowork'
import { useCowork } from '@/store/cowork'
import { t } from '@/lib/i18n'
import { remolinoVistaActual, setRemolinoVista, type RemolinoVista } from '@/ui/space/RemolinoPortada'

/**
 * Introducción guiada de kywai (driver.js, MIT): oscurece la ventana, ilumina cada botón y explica en dos frases
 * para qué sirve, de Inicio y Chats a los Ajustes. Rehecha el 8 dic 2026 («hay que rehacer la introducción por
 * todos los cambios que hicimos»): recorre las secciones de arriba (abre cada una cuando hace falta), habla del
 * robotito que coordina y de la cuenta arriba a la derecha. Siempre se puede omitir («Omitir», la ✕ o Esc) y volver a ver desde
 * ⚙ → «Ver la introducción». Cada sitio se marca en la interfaz con `data-tour="<id>"`; los que no se ven (ventana
 * estrecha, espacio oculto, funciones que solo existen en la nube) se saltan solos.
 */

/** Se apunta en este dispositivo al terminarla u omitirla, para no volver a sacarla sola. */
export const INTRO_SEEN_KEY = 'kywai.introduccion.vista'
/** Evento para abrirla desde cualquier sitio (la rueda ⚙). */
export const INTRO_EVENT = 'kywai:introduccion'

export interface IntroStep {
  /** `data-tour` del sitio que se ilumina; sin él, el globo sale en el centro. */
  id?: string
  title: string
  text: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  /** Pestaña de Ajustes que tiene que estar abierta en este paso (la abre y cierra la propia introducción). */
  settings?: SettingsTab
  /** Sección que tiene que estar abierta (Inicio, Chats o el espacio digital). Sigue valiendo en los pasos de después. */
  vista?: RemolinoVista
  /** Último paso de «Lo esencial»: lleva el botón «Enseñarme todo», que abre la segunda parte. */
  more?: boolean
}

/** Las dos partes: «Lo esencial» sale sola la primera vez; «Todo lo demás» se abre al final con «Enseñarme todo». */
export type IntroPart = 'esencial' | 'todo'

/** Los pasos de una parte, en orden. Los textos van por t() para que salgan en todos los idiomas. */
export function introSteps(part: IntroPart = 'esencial'): IntroStep[] {
  return part === 'esencial' ? essentialSteps() : restSteps()
}

/** Lo esencial: lo que hace falta para el primer encargo, en un minuto. Empieza en Inicio, que es donde abre kywai. */
function essentialSteps(): IntroStep[] {
  return [
    {
      title: t('Bienvenido a kywai'),
      text: t('kywai junta tus IA en un solo equipo. Tú le pides algo al coordinador (el robotito de kywai): te contesta o lo reparte, y cada agente hace su parte. Te enseño lo esencial en un minuto; puedes omitirlo cuando quieras.'),
      vista: 'inicio'
    },
    {
      id: 'secciones',
      title: t('Las secciones'),
      text: t('Inicio para empezar; Espacio de trabajo, con tus proyectos, conversaciones y el equipo trabajando; Calendario, con tus eventos, tareas y rutinas; y Colab, una pizarra para pensar en equipo.'),
      side: 'bottom'
    },
    {
      id: 'inicio-escribir',
      title: t('Pide lo que quieras'),
      text: t('Escribe como a un compañero y pulsa la flecha. Lo sencillo te lo contesta al momento y lo grande lo convierte en un plan para el equipo. Con el «+» adjuntas archivos o imágenes, y debajo tienes rutinas listas que el equipo hace solo a su hora.'),
      side: 'bottom'
    },
    { id: 'inicio-proximo', title: t('Próximo'), text: t('Lo que viene en tu calendario: eventos, tareas y rutinas. «Ver calendario» lo abre entero.'), side: 'top' },
    {
      id: 'inicio-accesos',
      title: t('Accesos rápidos'),
      text: t('Buscar, Historial, Archivos, Rutinas, En vivo, Tienda y Uso y coste. Se abren en una ventana encima, sin salir de Inicio.'),
      side: 'top'
    },
    {
      id: 'escribir',
      vista: 'chats',
      title: t('El chat'),
      text: t('En Espacio de trabajo hablas con tu equipo. Con «@» le hablas a un agente concreto y con «/» ves todas las órdenes. En el «+» tienes todas las funciones de kywai, tus archivos y tus conectores, y el micrófono convierte tu voz en texto.'),
      side: 'top'
    },
    {
      id: 'pestanas',
      title: t('Todo el proyecto a mano'),
      text: t('Chat, Tareas (quién hace cada cosa y en qué va), Tablero, Resultados (lo que entrega el equipo), Archivos, Memoria (lo que el equipo recuerda del proyecto), Rutinas y Secretos (claves que los agentes usan sin verlas).'),
      side: 'bottom'
    },
    { id: 'te-necesita', title: t('Te necesita'), text: t('Cuando un agente necesita que decidas algo (aprobar un plan, dar un permiso, poner una clave), aparece aquí con botones para responder al momento.'), side: 'right' },
    {
      id: 'espacio-abrir',
      title: t('Espacio digital'),
      text: t('Tu equipo en 3D: cada agente con su forma y su color, y el robotito es quien coordina. Ves quién trabaja, espera o termina. Mientras no lo miras, está parado y no gasta.'),
      side: 'left'
    },
    {
      id: 'cuota',
      title: t('Cuota restante'),
      text: t('Lo que le queda a tus suscripciones (Claude, GPT, Gemini…). Un punto avisa si alguna se está acabando; púlsala para ver cada una. Cuando una se agota, kywai pasa el trabajo a otro agente.'),
      side: 'bottom'
    },
    {
      id: 'cuenta',
      title: t('Tu cuenta y los Ajustes'),
      text: t('Desde aquí abres tu cuenta y los Ajustes: apariencia automática, clara u oscura, color de acento, idioma, sonido, tus agentes y sus permisos. Aquí también vuelves a ver esta introducción.'),
      side: 'bottom'
    },
    {
      id: 'ajustes',
      title: t('Los Ajustes'),
      text: t('Apariencia automática, clara u oscura, color de acento, idioma, sonido, tus agentes y sus permisos. Desde aquí también vuelves a ver esta introducción.'),
      side: 'right'
    },
    {
      id: 'inicio-escribir',
      vista: 'inicio',
      title: t('¡Listo para empezar!'),
      text: t('Prueba ahora: escribe tu primera tarea, por ejemplo «Hazme una web para mi tienda». ¿Quieres conocer el resto de botones y los Ajustes? Pulsa «Enseñarme todo».'),
      side: 'bottom',
      more: true
    }
  ]
}

/** Todo lo demás: la barra lateral y el chat, el espacio digital y cada pestaña de los Ajustes. */
function restSteps(): IntroStep[] {
  return [
    {
      title: t('Todo lo demás'),
      text: t('Ahora, el resto de kywai: la barra lateral, el chat, el espacio digital y cada pestaña de los Ajustes. Puedes omitirlo cuando quieras.'),
      vista: 'chats'
    },
    { id: 'logo', title: t('Barra lateral'), text: t('El logo abre y pliega la barra lateral, para tener más sitio cuando lo necesites.'), side: 'bottom' },
    { id: 'nuevo-chat', title: t('Nuevo chat'), text: t('Empieza una conversación nueva en el proyecto abierto. Su atajo de teclado sale al lado.'), side: 'right' },
    { id: 'buscar', title: t('Buscar'), text: t('Encuentra cualquier chat, proyecto o resultado escribiendo una palabra.'), side: 'right' },
    { id: 'historial', title: t('Historial'), text: t('Todo lo que has pedido, ordenado por fecha, para volver a cualquier conversación.'), side: 'right' },
    { id: 'amigos', title: t('Colaboradores'), text: t('Añade colaboradores con su ID, chatea con ellos, envíales archivos y comparte proyectos para trabajar juntos.'), side: 'right' },
    { id: 'proyectos', title: t('Tus proyectos'), text: t('Tus proyectos y sus chats. Arrástralos para ordenarlos o llevarlos a Favoritos. Con clic derecho: renombrar, compartir con un colaborador, abrir al lado, abrir en otra ventana, bifurcar o mover. El botón de al lado filtra y ordena.'), side: 'right' },
    { id: 'importar', title: t('Traer tus chats'), text: t('Importa tus conversaciones de Claude Code, Codex, ChatGPT o Claude.ai para seguirlas aquí.'), side: 'right' },
    { id: 'herramientas', title: t('El menú «+» y dictar'), text: t('En el «+» subes archivos, eliges una función, usas tus conectores o enciendes Investigación. También puedes arrastrar archivos al chat y dictar con el micrófono: se convierte en texto.'), side: 'top' },
    { id: 'esfuerzo', title: t('Esfuerzo'), text: t('Cuánto piensan los agentes: rápido para lo sencillo, a fondo para lo difícil. En «Auto» lo decide kywai.'), side: 'top' },
    { id: 'hablar', title: t('Hablar con kywai'), text: t('Habla en directo, como en una llamada: le pides tareas con la voz y te cuenta cómo van.'), side: 'top' },
    { id: 'enviar', title: t('Enviar'), text: t('Manda tu encargo. El coordinador lo divide en tareas, te enseña el plan si lo pides y el equipo se pone a trabajar. Mientras trabaja, aquí puedes detenerlo.'), side: 'top' },
    { id: 'equipo', title: t('Estado del equipo'), text: t('El punto se mueve cuando algún agente está trabajando. Quieto, el equipo espera tu siguiente encargo.'), side: 'bottom' },
    { id: 'vista', vista: 'equipo', title: t('3D o 2D'), text: t('El mismo espacio en 3D o dibujado en 2D. El 2D gasta mucho menos en ordenadores justos.'), side: 'bottom' },
    { id: 'mas-espacio', title: t('Más opciones del espacio'), text: t('Modo noche (o que siga la hora de tu reloj) y el navegador de kywai, donde entras con tus cuentas para que los agentes lean y recorran esas webs por ti.'), side: 'bottom' },
    { id: 'musica', title: t('Música'), text: t('Música con luces al ritmo: YouTube, radios y ytm-rs, mientras tu equipo trabaja.'), side: 'bottom' },
    { id: 'ocultar-espacio', title: t('Cerrar el espacio'), text: t('Cierra el espacio: se para y el chat ocupa toda la ventana. Lo vuelves a abrir con «Espacio digital», en el borde derecho del chat.'), side: 'bottom' },
    { id: 'ajustes-ventana', settings: 'general', title: t('Ajustes · General'), text: t('Idioma, atajos sobre el chat y tus datos: copia de seguridad, pasar a kywai cloud e importar de otras apps.'), side: 'right' },
    { id: 'ajustes-ventana', settings: 'look', title: t('Ajustes · Apariencia'), text: t('Automática (sigue a tu sistema), clara u oscura, el color de acento y el espacio 3D (Oficina o Ciudad digital), con su calidad y menos efectos si tu ordenador va justo.'), side: 'right' },
    { id: 'ajustes-ventana', settings: 'sound', title: t('Ajustes · Sonido y voz'), text: t('Volumen, música, efectos y avisos, las voces de los agentes, «Hablar con kywai» y el silencio de noche.'), side: 'right' },
    { id: 'ajustes-ventana', settings: 'agents', title: t('Ajustes · Agentes'), text: t('Conecta y configura tus agentes (cuenta, programa e inicio de sesión), mira cómo rinde cada uno y sus cuotas, elige sus permisos, si apruebas cada plan, la revisión con ojos nuevos y cuántas tareas a la vez.'), side: 'right' },
    {
      id: 'configurar-agentes',
      settings: 'agents',
      title: t('Conectar un agente'),
      text: t('Pulsa «Abrir» y sigue los pasos: eliges el agente, kywai instala su programa, inicias sesión con tu cuenta (Claude, ChatGPT…) o pegas una clave, y lo pruebas. ¿Sin suscripción? Hay agentes gratis, como Kilo, Gemini con la clave gratis de AI Studio o un modelo local.'),
      side: 'left'
    },
    { id: 'ajustes-ventana', settings: 'connectors', title: t('Ajustes · Conectores'), text: t('Las apps con las que trabajan los agentes (Gmail, Drive, GitHub, Notion…), cada una con su botón para conectarla o desconectarla. kywai nunca ve tus contraseñas.'), side: 'right' },
    { id: 'ajustes-ventana', settings: 'extensions', title: t('Ajustes · Extensiones'), text: t('Dales herramientas nuevas a tus agentes: servidores MCP y habilidades.'), side: 'right' },
    { id: 'ajustes-ventana', settings: 'connection', title: t('Ajustes · Conexión'), text: t('Usa kywai desde el móvil, el navegador u otro ordenador, y pide trabajo a tu equipo desde Telegram, Slack, Teams o WhatsApp.'), side: 'right' },
    { id: 'ajustes-ventana', settings: 'advanced', title: t('Ajustes · Avanzado'), text: t('Modo demo (un equipo trabajando de mentira, sin gastar nada), medidor de rendimiento, recargar la interfaz y desinstalar kywai.'), side: 'right' },
    { id: 'ajustes-ventana', settings: 'about', title: t('Ajustes · Acerca de'), text: t('Tu versión y las actualizaciones, reiniciar kywai, reportar un problema y apoyar el proyecto.'), side: 'right' },
    {
      id: 'inicio-escribir',
      vista: 'inicio',
      title: t('¡Ya lo sabes todo!'),
      text: t('Prueba ahora: escribe tu primera tarea, por ejemplo «Hazme una web para mi tienda». Esta introducción sigue en tu cuenta (o en ⚙) → «Ver la introducción».'),
      side: 'bottom'
    }
  ]
}

const selector = (id: string): string =>
  id === 'logo'
    ? '[data-kywai-logo]'
    : // En Ajustes se ilumina la pestaña abierta: el globo queda al lado y deja ver la ventana.
      id === 'ajustes-ventana'
      ? '[data-tour="ajustes-ventana"] [role="tab"][aria-selected="true"]'
      : `[data-tour="${id}"]`

/** Se ve de verdad: existe, ocupa sitio y no está dentro de algo oculto o inerte. */
function visible(id: string): boolean {
  const el = document.querySelector(selector(id))
  if (!el) return false
  const r = el.getBoundingClientRect()
  if (r.width < 2 || r.height < 2) return false
  if (el.closest('[inert], [aria-hidden="true"]')) return false
  // Que no quede tapado ni fuera de la ventana: en Inicio el chat sigue montado debajo de la portada, y los botones del
  // espacio cerrado quedan a la derecha, fuera de la vista. Lo que queda más abajo sí vale (el globo hace scroll).
  const x = r.left + r.width / 2
  const y = r.top + r.height / 2
  if (x < 0 || x > window.innerWidth) return false
  if (y < 0 || y > window.innerHeight || typeof document.elementFromPoint !== 'function') return true
  const top = document.elementFromPoint(x, y)
  return !top || el.contains(top) || top.contains(el)
}

/**
 * Los pasos de esta ventana: fuera los sitios que ahora no se ven y las pestañas de Ajustes que no hay. Cada paso sale
 * con su sección (la última que se pidió antes), y `showVista` la abre para mirar si el sitio se ve allí.
 */
export function availableSteps(
  steps: IntroStep[],
  opts: { hasBackend: boolean; live?: boolean; isVisible?: (id: string) => boolean; showVista?: (v: RemolinoVista) => void }
): IntroStep[] {
  const seen = opts.isVisible ?? visible
  let vista: RemolinoVista | undefined
  const out: IntroStep[] = []
  for (const step of steps) {
    vista = step.vista ?? vista
    const st: IntroStep = vista ? { ...step, vista } : step
    // «Configurar agentes…» solo está con los datos reales (no en el Modo demo).
    if (st.id === 'configurar-agentes' && opts.live === false) continue
    if (st.settings) {
      if (opts.hasBackend || !['agents', 'connectors', 'extensions'].includes(st.settings)) out.push(st)
      continue
    }
    if (st.id) {
      if (vista) opts.showVista?.(vista)
      if (!seen(st.id)) continue
      // Con la cuenta arriba a la derecha, la rueda ⚙ de la barra lateral lleva a lo mismo: se explica una sola vez.
      if (st.id === 'ajustes' && seen('cuenta')) continue
    }
    out.push(st)
  }
  return out
}

/** Abre una sección como el menú de arriba (cerrando Colab, En vivo o Colaboradores si estaban abiertos). */
function showVista(v: RemolinoVista): void {
  if (remolinoVistaActual() === v) return
  flushSync(() => {
    if (v !== 'colab') useCowork.setState({ pizarrasOpen: false, pizarraActiva: null, liveOpen: false, friendsOpen: false })
    setRemolinoVista(v)
  })
}

export function introSeen(): boolean {
  try {
    return localStorage.getItem(INTRO_SEEN_KEY) === '1'
  } catch {
    return false
  }
}

function markSeen(): void {
  try {
    localStorage.setItem(INTRO_SEEN_KEY, '1')
  } catch {
    // Sin almacenamiento (ventana privada): volverá a salir la próxima vez.
  }
}

let current: Driver | null = null

/** Lo que tarda una sección en colocarse al abrirla (el chat entra abriéndose: --spring-soft-ms, 480 ms). */
const VISTA_MS = 520

/** Arranca la introducción: «Lo esencial» o «Todo lo demás» (si ya hay una en marcha, no hace nada). */
export function startIntro(part: IntroPart = 'esencial'): void {
  if (current?.isActive()) return
  const { hasBackend, mode } = useCowork.getState()
  // Se miran todas las secciones de una vez, sin pintar nada entre medias y sin transiciones (el chat entra abriéndose
  // y, a medio abrir, sus botones aún no se ven), y se vuelve a la que estaba abierta.
  const before = remolinoVistaActual()
  const root = document.documentElement
  root.classList.add('kywai-intro-scan')
  let steps: IntroStep[]
  try {
    steps = availableSteps(introSteps(part), { hasBackend, live: mode === 'live', showVista })
    showVista(before)
  } finally {
    void root.offsetWidth
    root.classList.remove('kywai-intro-scan')
  }
  if (steps.length === 0) return
  let more = false
  const settingsOf = (i: number | undefined): SettingsTab | null => (i === undefined ? null : (steps[i]?.settings ?? null))
  let openedSettings = false
  // La ventana de Ajustes se abre o cambia de pestaña antes de pasar al paso que la necesita.
  const showSettings = (tab: SettingsTab | null): void => {
    if (tab) openedSettings = true
    // Al momento (flushSync): el paso siguiente busca la pestaña ya abierta, no la anterior.
    if (tab || openedSettings) flushSync(() => useCowork.setState({ settingsTab: tab }))
  }
  let moving = 0
  const go = (d: Driver, to: number): void => {
    if (to < 0 || moving) return
    if (to >= steps.length) return d.destroy()
    showSettings(settingsOf(to))
    const v = steps[to]?.vista
    if (!v || v === remolinoVistaActual()) return d.moveTo(to)
    // Otra sección: se abre y se espera a que termine de colocarse antes de iluminar el sitio.
    showVista(v)
    moving = window.setTimeout(() => {
      moving = 0
      if (d.isActive()) d.moveTo(to)
    }, VISTA_MS)
  }

  const driveSteps: DriveStep[] = steps.map((st, i) => ({
    ...(st.id ? { element: selector(st.id) } : {}),
    ...(st.settings ? { waitForElement: 1500 } : {}),
    popover: {
      title: st.title,
      description: st.text,
      ...(st.side ? { side: st.side, align: 'start' as const } : {}),
      // En el primer paso no hay «Atrás».
      ...(i === 0 ? { showButtons: ['next' as const, 'close' as const] } : {}),
      // En el que lleva «Enseñarme todo» no cabe también el «11 de 11».
      ...(st.more ? { showProgress: false } : {})
    }
  }))

  const d = driver({
    steps: driveSteps,
    popoverClass: 'kywai-intro',
    showProgress: true,
    progressText: t('{actual} de {total}', { actual: '{{current}}', total: '{{total}}' }),
    nextBtnText: t('Siguiente'),
    prevBtnText: t('Atrás'),
    doneBtnText: t('Empezar'),
    closeBtnLabel: t('Omitir la introducción'),
    stagePadding: 6,
    stageRadius: 12,
    overlayOpacity: 0.7,
    // Sin saltos por su cuenta: lo que no se ve ya se quitó antes, y el sitio del paso siguiente puede estar en otra
    // sección que aún no está abierta (si no, creería que el paso actual es el último).
    skipMissingElement: false,
    allowClose: true,
    onNextClick: (_el, _st, { driver: dr }) => go(dr, (dr.getActiveIndex() ?? 0) + 1),
    onPrevClick: (_el, _st, { driver: dr }) => go(dr, (dr.getActiveIndex() ?? 0) - 1),
    onPopoverRender: (popover, { driver: dr }) => {
      // Al final de «Lo esencial», «Enseñarme todo» abre la segunda parte en cuanto se cierra esta.
      if (dr.isLastStep() && steps[dr.getActiveIndex() ?? -1]?.more) {
        const all = document.createElement('button')
        all.type = 'button'
        all.className = 'kywai-intro-more'
        all.textContent = t('Enseñarme todo')
        all.addEventListener('click', () => {
          more = true
          dr.destroy()
        })
        popover.footer.insertBefore(all, popover.footer.firstChild)
      }
      // «Omitir» siempre a la vista (además de la ✕ y de Esc), salvo en el último paso.
      if (dr.isLastStep()) return
      const skip = document.createElement('button')
      skip.type = 'button'
      skip.className = 'kywai-intro-skip'
      skip.textContent = t('Omitir')
      skip.addEventListener('click', () => dr.destroy())
      popover.footer.insertBefore(skip, popover.footer.firstChild)
    },
    onDestroyed: () => {
      window.removeEventListener('keydown', onKey, true)
      markSeen()
      if (openedSettings) useCowork.setState({ settingsTab: null })
      current = null
      if (more) window.setTimeout(() => startIntro('todo'), 0)
    }
  })
  // Esc cierra la introducción antes que nadie: si no, la ventana de Ajustes se cerraría sola y el globo se quedaría
  // señalando algo que ya no está.
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || !d.isActive()) return
    e.preventDefault()
    e.stopImmediatePropagation()
    d.destroy()
  }
  window.addEventListener('keydown', onKey, true)
  current = d
  if (steps[0].vista) showVista(steps[0].vista)
  d.drive()
}
