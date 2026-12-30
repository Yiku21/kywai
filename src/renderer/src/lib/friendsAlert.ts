import { create } from 'zustand'
import type { FriendGroup, FriendPerson, FriendsState } from '@shared/friends'
import { useCowork } from '@/store/cowork'
import { api, isClient, isWeb } from './api'
import { playAlert } from './audio'
import { t } from './i18n'
import { isQuietTime, useInboxAlert, AWAKE_MS } from './inboxAlert'

/**
 * Aviso de Amigos (kywai Cloud): cuando un amigo te escribe o te manda una solicitud, el número del botón «Amigos»
 * sube y late, suena la marimba de amigos (canal de efectos) y, con kywai en segundo plano, sale un aviso del sistema
 * con su nombre (nunca el texto del mensaje). No suena por lo que ya esperaba al abrir kywai ni si tienes esa
 * conversación abierta delante. Antes lo miraba la barra lateral cada 30 s y solo con la ventana a la vista.
 */

/** Cada cuánto se mira con kywai a la vista, y con kywai minimizado o en otra pestaña. */
export const LOOK_EVERY = 10_000
export const LOOK_HIDDEN_EVERY = 30_000

interface FriendsAlertState {
  /** Solicitudes + mensajes sin leer + invitaciones a proyectos compartidos; null fuera de kywai Cloud. */
  count: number | null
  /** Sube cada vez que llega algo nuevo: el número del botón late. */
  bump: number
  /** Clave del amigo cuya conversación está abierta en el panel (para no sonar por lo que ya estás viendo). */
  chat: string | null
  /** Clave del amigo cuya conversación hay que abrir al abrir el panel (clic en el aviso del sistema). */
  openWith: string | null
}

export const useFriendsAlert = create<FriendsAlertState>(() => ({ count: null, bump: 0, chat: null, openWith: null }))

/** Lo que importa de una mirada: los mensajes sin leer de cada amigo y quién te ha pedido ser tu amigo. */
export interface FriendsSnapshot {
  unread: Record<string, number>
  requests: string[]
}

export function friendsSnapshot(st: FriendsState): FriendsSnapshot {
  const unread: Record<string, number> = {}
  for (const p of st.amigos) if (p.sin_leer) unread[p.clave] = p.sin_leer
  // Los grupos van con su clave «g:<id>» (la misma con la que Amigos recuerda el grupo abierto).
  for (const g of st.grupos ?? []) if (g.sin_leer) unread[`g:${g.id}`] = g.sin_leer
  return { unread, requests: st.recibidas.map((p) => p.clave) }
}

/**
 * Qué ha llegado entre dos miradas. La primera (prev null) solo fija el punto de partida: lo que ya esperaba al abrir
 * kywai no suena. [watching]: la conversación que tienes abierta y a la vista; lo suyo no cuenta.
 */
export function friendsArrivals(prev: FriendsSnapshot | null, next: FriendsSnapshot, watching: string | null): { from: string[]; requests: string[] } {
  if (!prev) return { from: [], requests: [] }
  const from = Object.entries(next.unread)
    .filter(([clave, n]) => clave !== watching && n > (prev.unread[clave] ?? 0))
    .map(([clave]) => clave)
  const requests = next.requests.filter((clave) => !prev.requests.includes(clave))
  return { from, requests }
}

/** El título del aviso del sistema: quién te ha escrito o quién quiere ser tu amigo. */
export function friendsNoticeTitle(from: FriendPerson[], requests: FriendPerson[], groups: FriendGroup[] = []): string {
  const name = (p: FriendPerson) => p.nombre || p.codigo
  if (groups.length === 1 && !from.length) return t('Mensajes nuevos en {name}', { name: groups[0].nombre })
  if (groups.length) return t('{n} chats con mensajes nuevos', { n: from.length + groups.length })
  if (from.length > 1) return t('{n} colaboradores te han escrito', { n: from.length })
  if (from.length === 1) return t('{name} te ha escrito', { name: name(from[0]) })
  if (requests.length > 1) return t('{n} solicitudes de colaboración nuevas', { n: requests.length })
  return t('{name} quiere colaborar contigo', { name: name(requests[0]) })
}

const PREFIX = /^\(\d+\+?\) /

/** En el navegador, la pestaña lleva delante cuántos avisos de amigos hay: «(2) kywai». */
function titleBadge(): () => void {
  const apply = () => {
    const n = useFriendsAlert.getState().count ?? 0
    const base = document.title.replace(PREFIX, '')
    const next = n > 0 ? `(${n > 99 ? '99+' : n}) ${base}` : base
    if (document.title !== next) document.title = next
  }
  const stop = useFriendsAlert.subscribe((st, before) => st.count !== before.count && apply())
  // Otras partes de la interfaz cambian el título (la conversación abierta): se vuelve a poner el número delante.
  const head = document.querySelector('title')
  const watcher = head ? new MutationObserver(apply) : null
  watcher?.observe(head!, { childList: true, characterData: true, subtree: true })
  return () => {
    stop()
    watcher?.disconnect()
  }
}

/** Aviso de Windows o del Mac (escritorio con kywai Cloud; en el navegador, solo si ya diste permiso a la página). */
function systemNotice(title: string, clave: string | undefined): void {
  if (typeof Notification === 'undefined') return
  const show = () => {
    try {
      const n = new Notification(title, { body: t('Pulsa para abrir Colaboradores'), tag: 'kywai-amigos', silent: true })
      n.onclick = () => {
        window.focus()
        useFriendsAlert.setState({ openWith: clave ?? null })
        useCowork.setState({ friendsOpen: true })
        n.close()
      }
    } catch {
      /* Sin avisos del sistema aquí: quedan el sonido y el número. */
    }
  }
  if (Notification.permission === 'granted') show()
  else if (isClient && Notification.permission === 'default') void Notification.requestPermission().then((p) => p === 'granted' && show(), () => {})
}

let started = false

/** Mira Amigos mientras la interfaz esté conectada (una vez, al arrancar). */
export function startFriendsAlert(): () => void {
  if (started || !api?.friendsState) return () => {}
  started = true
  let alive = true
  let off = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let prev: FriendsSnapshot | null = null
  let lastActive = Date.now()
  const awake = () => {
    lastActive = Date.now()
  }
  window.addEventListener('keydown', awake, { passive: true })
  window.addEventListener('pointerdown', awake, { passive: true })
  const stopTitle = isWeb ? titleBadge() : () => {}

  const look = async () => {
    if (!alive || off || useCowork.getState().mode !== 'live') return
    try {
      const st = await api!.friendsState()
      if (!alive) return
      if (!st.available) {
        // Fuera de kywai Cloud no hay Amigos: sin botón y sin volver a mirar.
        off = true
        useFriendsAlert.setState({ count: null })
        return
      }
      useCowork.setState({ friendsAvailable: true })
      // Las invitaciones a proyectos compartidos también se avisan en Amigos (allí se aceptan).
      const invites = await (api!.sharedState?.().then((x) => x.invitaciones, () => 0) ?? Promise.resolve(0))
      if (!alive) return
      const next = friendsSnapshot(st)
      const visible = !document.hidden && document.hasFocus()
      const chat = useFriendsAlert.getState().chat
      const watching = visible && useCowork.getState().friendsOpen ? chat : null
      const { from, requests } = friendsArrivals(prev, next, watching)
      prev = next
      const alert = useFriendsAlert.getState()
      const arrived = from.length > 0 || requests.length > 0
      useFriendsAlert.setState({ count: st.pendientes + invites, bump: arrived ? alert.bump + 1 : alert.bump })
      if (!arrived) return
      const now = Date.now()
      // «Silencio de noche» de los avisos (Ajustes): de noche y sin usar kywai, solo el número.
      const quiet = isQuietTime(useInboxAlert.getState().quiet, new Date(now)) && now - lastActive > AWAKE_MS
      if (!quiet) playAlert('friendMessage')
      if (!visible) {
        const people = (claves: string[], list: FriendPerson[]) => claves.flatMap((c) => list.filter((p) => p.clave === c))
        const fromPeople = people(from, st.amigos)
        const fromGroups = (st.grupos ?? []).filter((g) => from.includes(`g:${g.id}`))
        const asking = people(requests, st.recibidas)
        if (fromPeople.length || fromGroups.length || asking.length) {
          // Un solo chat: el clic lo abre. Con varios, solo se abre Amigos.
          const only = fromPeople.length + fromGroups.length === 1 ? (fromPeople[0]?.clave ?? `g:${fromGroups[0].id}`) : undefined
          systemNotice(friendsNoticeTitle(fromPeople, asking, fromGroups), only)
        }
      }
    } catch {
      /* Sin conexión con Mi cuenta: se deja como estaba y se reintenta. */
    }
  }
  let busy = false
  const loop = async () => {
    // Una sola mirada a la vez: si ya hay una en marcha, ella misma programa la siguiente.
    if (busy || !alive || off) return
    clearTimeout(timer)
    busy = true
    try {
      await look()
    } finally {
      busy = false
    }
    if (alive && !off) timer = setTimeout(() => void loop(), document.hidden ? LOOK_HIDDEN_EVERY : LOOK_EVERY)
  }
  void loop()
  // Al cerrar el panel (ya leíste) o al volver a kywai, se mira enseguida.
  const again = () => void loop()
  const stopStore = useCowork.subscribe((st, before) => {
    if ((st.friendsOpen !== before.friendsOpen && !st.friendsOpen) || (st.mode === 'live' && before.mode !== 'live')) again()
  })
  const onVisible = () => !document.hidden && again()
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    alive = false
    started = false
    clearTimeout(timer)
    stopStore()
    stopTitle()
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('keydown', awake)
    window.removeEventListener('pointerdown', awake)
  }
}
