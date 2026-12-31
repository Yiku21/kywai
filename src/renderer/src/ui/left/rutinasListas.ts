// Rutinas ya pensadas para empezar con un toque: salen en Inicio (las tres primeras, y todas en la ventana de «Ver todas») y en la
// pestaña Rutinas. Todas solo miran y cuentan: ninguna cambia nada, por eso no pasan por «Primero observa».
import { BarChart3, BookOpen, CalendarCheck, FileText, FolderSearch, GitPullRequest, GitPullRequestArrow, Globe, HeartPulse, Lightbulb, ListChecks, Mail, MessageSquareQuote, Newspaper, Radar, ReceiptText, RefreshCw, ScanSearch, Telescope, UsersRound, Wallet, type LucideIcon } from 'lucide-react'
import type { RoutineTrigger } from '@shared/types'
import { fillHere } from '@shared/readyTeams'
import { t } from '@/lib/i18n'

export type CategoriaRutina = 'productividad' | 'codigo' | 'marketing' | 'negocio'

export const CATEGORIAS_RUTINA: Array<{ id: CategoriaRutina; nombre: string }> = [
  { id: 'productividad', nombre: t('Productividad') },
  { id: 'codigo', nombre: t('Código') },
  { id: 'marketing', nombre: t('Marketing') },
  { id: 'negocio', nombre: t('Negocio') }
]

export interface PlantillaRutina {
  id: string
  categoria: CategoriaRutina
  nombre: string
  /** Una frase corta con lo que hace. */
  resumen: string
  /** Lo que se envía al chat cada vez. */
  peticion: string
  /** Radar de novedades: los temas de partida (se cambian en el formulario). */
  radar?: string
  cuando: RoutineTrigger
  icono: LucideIcon
}

const LABORABLES = [1, 2, 3, 4, 5]
/** Cuántas se ven en Inicio; las demás, en la ventana de «Ver todas». */
export const PLANTILLAS_EN_INICIO = 3

/** Empezar de cero en vez de con una plantilla. */
export const RUTINA_EN_BLANCO = 'en-blanco'

export function plantillasRutinas(): PlantillaRutina[] {
  const aqui = fillHere()
  return [
    {
      id: 'informe-semanal',
      categoria: 'productividad',
      nombre: t('Informe semanal'),
      resumen: t('Lo que se hizo esta semana, por temas, y lo que queda.'),
      peticion: t('Prepara el informe de esta semana: agrupa por temas los cambios, los PR y las tareas terminadas, y acaba con lo que queda pendiente. Si el proyecto no tiene repositorio, hazlo con sus tareas y archivos. No cambies nada.'),
      cuando: { type: 'weekly', days: [5], time: '18:00' },
      icono: BarChart3
    },
    {
      id: 'actualizaciones',
      categoria: 'codigo',
      nombre: t('Actualizaciones'),
      resumen: t('Versiones nuevas y fallos de seguridad, sin actualizar nada.'),
      peticion: t('Mira las dependencias del proyecto y dime cuáles tienen versión nueva o fallos de seguridad conocidos, empezando por lo urgente. No actualices nada.'),
      cuando: { type: 'weekly', days: [1], time: '09:30' },
      icono: RefreshCw
    },
    {
      id: 'pr-pendientes',
      categoria: 'codigo',
      nombre: t('PR que esperan'),
      resumen: t('Los PR que necesitan atención y a quién le toca.'),
      peticion: t('Haz la lista de los PR abiertos que necesitan atención: qué les falta (revisión, pruebas en rojo, conflictos) y a quién le toca. No los cambies ni comentes en ellos.'),
      cuando: { type: 'weekly', days: LABORABLES, time: '09:15' },
      icono: GitPullRequest
    },
    {
      id: 'preparar-el-dia',
      categoria: 'productividad',
      nombre: t('Preparar mi día'),
      resumen: t('Tu agenda, tus tareas y por dónde empezar.'),
      peticion: t('Prepara mi día: lo que tengo hoy en el calendario, las tareas pendientes y las tres cosas por las que empezar. No cambies nada.'),
      cuando: { type: 'weekly', days: LABORABLES, time: '08:00' },
      icono: CalendarCheck
    },
    {
      id: 'correos',
      categoria: 'productividad',
      nombre: t('Correos por contestar'),
      resumen: t('Los que esperan respuesta, con lo que podrías decir.'),
      peticion: t('Mira mi correo y dime qué mensajes esperan una respuesta mía, los más urgentes primero, con una propuesta corta para cada uno. No envíes nada.'),
      cuando: { type: 'weekly', days: LABORABLES, time: '08:30' },
      icono: Mail
    },
    {
      id: 'radar',
      categoria: 'productividad',
      nombre: t('Radar de novedades'),
      resumen: t('Lo importante de tus temas cada mañana, sin repetidos y en tu idioma.'),
      peticion: t('Prepara mi radar de novedades con la lista que trae kywai. Puntúa cada una de 0 a 10 por lo que me aporta, quita las que no lleguen a 7 y junta las que cuenten lo mismo. Abre las mejores para comprobar que es verdad lo que dicen. Cuéntame como mucho siete, de más a menos importante: el título traducido a mi idioma, qué ha pasado en dos frases, por qué me importa y su enlace. Si ninguna llega, dímelo en una frase. No cambies nada.'),
      radar: t('inteligencia artificial'),
      cuando: { type: 'daily', time: '08:00' },
      icono: Radar
    },
    {
      id: 'noticias',
      categoria: 'productividad',
      nombre: t('Noticias de mi sector'),
      resumen: t('Lo importante de la semana, con sus enlaces.'),
      peticion: t('Busca las noticias más importantes de los últimos siete días sobre {aqui}. Cuéntame cada una en dos frases, con su enlace y por qué me importa.', { aqui }),
      cuando: { type: 'weekly', days: [1], time: '09:00' },
      icono: Newspaper
    },
    {
      id: 'revision-diaria',
      categoria: 'codigo',
      nombre: t('Revisión diaria del código'),
      resumen: t('Los cambios del último día, con sus fallos y riesgos.'),
      peticion: t('Revisa los cambios que entraron en la rama principal desde ayer y dime qué fallos o riesgos ves, empezando por lo más grave. No cambies nada.'),
      cuando: { type: 'weekly', days: LABORABLES, time: '09:00' },
      icono: ScanSearch
    },
    {
      id: 'pruebas',
      categoria: 'codigo',
      nombre: t('Salud de las pruebas'),
      resumen: t('Pasa las pruebas y cuenta las que fallan o van y vienen.'),
      peticion: t('Pasa las pruebas del proyecto y dime cuáles fallan, cuáles fallan solo a veces y cuál parece la causa. No arregles nada todavía.'),
      cuando: { type: 'daily', time: '07:30' },
      icono: HeartPulse
    },
    {
      id: 'novedades',
      categoria: 'codigo',
      nombre: t('Borrador de novedades'),
      resumen: t('Lo nuevo desde la última versión, contado para la gente.'),
      peticion: t('Escribe un borrador de las novedades desde la última versión, para quien usa el producto y sin palabras técnicas. Déjalo como borrador: no publiques nada.'),
      cuando: { type: 'weekly', days: [5], time: '16:00' },
      icono: FileText
    },
    {
      id: 'documentacion',
      categoria: 'codigo',
      nombre: t('Documentación al día'),
      resumen: t('Si el README y las guías siguen diciendo la verdad.'),
      peticion: t('Compara el README y la documentación con el código y dime qué ya no es verdad o falta por explicar. No cambies nada.'),
      cuando: { type: 'weekly', days: [3], time: '10:00' },
      icono: BookOpen
    },
    {
      id: 'repositorio',
      categoria: 'codigo',
      nombre: t('Repaso del repositorio'),
      resumen: t('Ramas viejas, cambios sin guardar y pendientes sueltos.'),
      peticion: t('Repasa el repositorio: ramas abandonadas, cambios sin guardar y notas TODO repartidas por el código. Dime qué limpiarías y por qué. No borres nada.'),
      cuando: { type: 'weekly', days: [5], time: '17:00' },
      icono: FolderSearch
    },
    {
      id: 'revisar-pr',
      categoria: 'codigo',
      nombre: t('Revisar PR'),
      resumen: t('Al llegar un PR de GitHub: revisarlo'),
      peticion: t('Revisa el PR que acaba de llegar: qué cambia, si hay fallos y qué mejorarías.'),
      cuando: { type: 'webhook' },
      icono: GitPullRequestArrow
    },
    {
      id: 'atascadas',
      categoria: 'productividad',
      nombre: t('Tareas atascadas'),
      resumen: t('Lo que lleva días parado y qué lo desbloquea.'),
      peticion: t('Mira las tareas del proyecto y dime cuáles llevan días paradas o fallaron, por qué, y cuál sería el siguiente paso de cada una. No las lances.'),
      cuando: { type: 'weekly', days: [1, 4], time: '10:00' },
      icono: ListChecks
    },
    {
      id: 'competencia',
      categoria: 'marketing',
      nombre: t('Vigilar la competencia'),
      resumen: t('Lo que han lanzado o cambiado estas empresas.'),
      peticion: t('Mira qué han lanzado o cambiado en los últimos siete días estas empresas: {aqui}. Dime lo que importa, con sus enlaces, y qué podría aprender de ello.', { aqui }),
      cuando: { type: 'weekly', days: [4], time: '09:00' },
      icono: Telescope
    },
    {
      id: 'marca',
      categoria: 'marketing',
      nombre: t('Lo que dicen de mi marca'),
      resumen: t('Reseñas y menciones nuevas, y cuáles contestar.'),
      peticion: t('Busca reseñas y menciones públicas de los últimos siete días sobre {aqui}. Resume lo bueno y lo malo, con enlaces, y dime cuáles convendría contestar. No publiques ni contestes nada.', { aqui }),
      cuando: { type: 'weekly', days: [2], time: '09:00' },
      icono: MessageSquareQuote
    },
    {
      id: 'mi-web',
      categoria: 'marketing',
      nombre: t('Mi web en Google'),
      resumen: t('Cómo se encuentra tu web y qué mejorar primero.'),
      peticion: t('Revisa la web {aqui}: títulos, descripciones, enlaces rotos, velocidad y cómo aparece en los buscadores. Dime las tres mejoras que más ayudarían. No cambies nada.', { aqui }),
      cuando: { type: 'weekly', days: [3], time: '09:30' },
      icono: Globe
    },
    {
      id: 'ideas-contenido',
      categoria: 'marketing',
      nombre: t('Ideas para escribir'),
      resumen: t('Cinco temas que tu público busca esta semana.'),
      peticion: t('Propón cinco temas para escribir esta semana dirigidos a {aqui}: qué se pregunta la gente, un título para cada uno y los puntos que tocaría. Solo ideas: no publiques nada.', { aqui }),
      cuando: { type: 'weekly', days: [1], time: '10:00' },
      icono: Lightbulb
    },
    {
      id: 'facturas',
      categoria: 'negocio',
      nombre: t('Facturas por cobrar'),
      resumen: t('Las que vencen o ya vencieron, con un recordatorio listo.'),
      peticion: t('Mira las facturas que tenga en mis archivos, mi correo y mis apps conectadas, y dime cuáles están por vencer o ya vencieron, con el importe y un recordatorio escrito para cada una. No envíes nada.'),
      cuando: { type: 'weekly', days: [1], time: '09:00' },
      icono: ReceiptText
    },
    {
      id: 'clientes',
      categoria: 'negocio',
      nombre: t('Clientes que esperan'),
      resumen: t('Quién sigue sin respuesta y qué le dirías.'),
      peticion: t('Mira mis conversaciones con clientes y dime a quién le debo una respuesta o hace tiempo que no escribo, con una propuesta de mensaje para cada uno. No envíes nada.'),
      cuando: { type: 'weekly', days: LABORABLES, time: '10:00' },
      icono: UsersRound
    },
    {
      id: 'gastos',
      categoria: 'negocio',
      nombre: t('Repaso de gastos'),
      resumen: t('En qué se fue el dinero y qué llama la atención.'),
      peticion: t('Repasa los gastos de la última semana que veas en mis archivos, mi correo y mis apps conectadas: agrúpalos, señala los repetidos o raros y las suscripciones que podría quitar. No canceles ni pagues nada.'),
      cuando: { type: 'weekly', days: [5], time: '12:00' },
      icono: Wallet
    }
  ]
}
