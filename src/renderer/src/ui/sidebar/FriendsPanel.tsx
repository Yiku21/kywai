import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import {
  Check,
  Copy,
  Download,
  FileText,
  Info,
  LoaderCircle,
  Mail,
  MessageCircle,
  Mic,
  MoreHorizontal,
  Paperclip,
  Pause,
  Phone,
  Play,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X
} from 'lucide-react'
import type { FriendGroup, FriendLast, FriendMessage, FriendPerson, FriendsState } from '@shared/friends'
import type { SharedProject } from '@shared/sharedProjects'
import { sharedPersonName } from '@shared/sharedProjects'
import { useCowork } from '@/store/cowork'
import { FRIEND_FILES_PER_MESSAGE, FRIEND_FILE_MAX, FRIEND_NAME_MAX, FRIEND_TEXT_MAX, friendFileUrl, friendKey, voiceNoteSeconds } from '@shared/friends'
import { uploadFriendFile as uploadFile } from '@/lib/friendUpload'
import { FriendFileViewer } from './FriendFileViewer'
import { api } from '@/lib/api'
import { useFriendsAlert } from '@/lib/friendsAlert'
import { friendFaceSvg } from '@/lib/friendFace'
import { copyText } from '@/lib/clipboard'
import { canCall, startCall, useCall } from '@/lib/friendCall'
import { locale, t } from '@/lib/i18n'
import { canRecordVoiceNote, startVoiceNote, type VoiceNote } from '@/lib/voiceNote'
import { Popover } from '../common/Popover'
import { cx, errorText } from '../common/util'
import { GroupChat, GroupFace, GroupPreview, NewGroup, groupKey } from './GroupChat'
import f from './FriendsDialog.module.css'
import p from './FriendsPanel.module.css'
import { CaraSvg } from '@/lib/CaraSvg'
import { IconSwap } from '../common/IconSwap'
import { SeDibuja } from '../common/SeDibuja'

/** Cada cuánto se miran los mensajes nuevos de la conversación abierta, y la lista. */
const CHAT_EVERY = 4000
const LIST_EVERY = 15000

type View = 'amigos' | 'chats'

/** Lo último que se miraba (pestaña y conversación): al volver del 3D, Amigos se queda donde estaba. */
const remembered: { view: View; clave: string | null } = { view: 'chats', clave: null }

function Face({ p: person, size = 34 }: { p: FriendPerson; size?: number }) {
  const svg = useMemo(() => friendFaceSvg(person.clave), [person.clave])
  return <CaraSvg className={f.face} svg={svg} style={{ width: size, height: size }} />
}

const nameOf = (person: FriendPerson): string => person.nombre || person.codigo

function sizeText(bytes: number): string {
  return bytes >= 1048576
    ? `${(bytes / 1048576).toLocaleString(locale(), { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024)).toLocaleString(locale())} KB`
}

/** Mm:ss de una duración en segundos. */
function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Solo suena una nota a la vez: al darle a otra, la anterior se para. */
let playing: HTMLAudioElement | null = null

/** Nota de voz de un amigo: ▶ / ⏸, barra de avance y la duración (la que lleva en el nombre). */
function VoiceNotePlayer({ code, m }: { code: string; m: FriendMessage }) {
  const a = m.archivo!
  const total = voiceNoteSeconds(a.nombre)
  const audio = useRef<HTMLAudioElement>(null)
  const [on, setOn] = useState(false)
  const [pos, setPos] = useState(0)
  const [failed, setFailed] = useState(false)
  const length = total ?? (audio.current && Number.isFinite(audio.current.duration) ? audio.current.duration : 0)
  const toggle = () => {
    const el = audio.current
    if (!el) return
    if (!el.paused) return el.pause()
    if (playing && playing !== el) playing.pause()
    playing = el
    setFailed(false)
    el.play().catch(() => setFailed(true))
  }
  useEffect(() => () => void (playing === audio.current && (playing = null)), [])
  return (
    <span className={p.voice}>
      <button type="button" className={p.voicePlay} onClick={toggle} aria-label={on ? t('Pausar la nota de voz') : t('Reproducir la nota de voz')}>
        {on ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
      </button>
      <span className={p.voiceBar} aria-hidden="true">
        <span style={{ width: `${length ? Math.min(100, (pos / length) * 100) : 0}%` }} />
      </span>
      <span className={p.voiceTime}>{failed ? t('No se pudo reproducir') : clock(on || pos ? pos : length)}</span>
      <a className={p.voiceDown} href={friendFileUrl(code, m.id)} download={a.nombre} title={t('Descargar')} aria-label={t('Descargar')}>
        <Download size={14} aria-hidden="true" />
      </a>
      <audio
        ref={audio}
        preload="none"
        src={friendFileUrl(code, m.id, true)}
        onPlay={() => setOn(true)}
        onPause={() => setOn(false)}
        onEnded={() => {
          setOn(false)
          setPos(0)
        }}
        onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)}
        onError={() => {
          setOn(false)
          setFailed(true)
        }}
      />
    </span>
  )
}

function Attachment({ code, m }: { code: string; m: FriendMessage }) {
  const a = m.archivo!
  if (!a.disponible) {
    return (
      <span className={cx(f.file, f.fileGone)}>
        <FileText size={18} aria-hidden="true" />
        <span>
          <strong>{a.audio ? t('Nota de voz') : a.nombre}</strong>
          <small>{t('Ya no está: los archivos se guardan 30 días.')}</small>
        </span>
      </span>
    )
  }
  if (a.audio) return <VoiceNotePlayer code={code} m={m} />
  return <FileAttachment code={code} m={m} />
}

/** Un archivo del chat: si es una foto, su miniatura. Al pulsar la foto o la tarjeta se ve dentro de kywai (fotos,
 *  Markdown, texto, PDF, vídeo…); la flecha de la tarjeta es la que lo descarga. */
function FileAttachment({ code, m }: { code: string; m: FriendMessage }) {
  const a = m.archivo!
  const [open, setOpen] = useState(false)
  return (
    <>
      {a.imagen && (
        <button type="button" className={f.image} onClick={() => setOpen(true)} title={t('Ver en grande')} aria-label={t('Ver {name} en grande', { name: a.nombre })}>
          <img src={friendFileUrl(code, m.id, true)} alt={a.nombre} loading="lazy" />
        </button>
      )}
      {open && (
        <FriendFileViewer
          src={friendFileUrl(code, m.id, !!a.imagen)}
          download={friendFileUrl(code, m.id)}
          name={a.nombre}
          mime={a.tipo}
          size={a.tamano}
          onClose={() => setOpen(false)}
        />
      )}
      <span className={f.file}>
        <button type="button" className={f.fileOpen} onClick={() => setOpen(true)} title={t('Ver {name}', { name: a.nombre })} aria-label={t('Ver {name}', { name: a.nombre })}>
          <FileText size={18} aria-hidden="true" />
          <span>
            <strong>{a.nombre}</strong>
            <small>{sizeText(a.tamano)}</small>
          </span>
        </button>
        <a className={f.fileDown} href={friendFileUrl(code, m.id)} download={a.nombre} title={t('Descargar')} aria-label={`${t('Descargar')}: ${a.nombre}`}>
          <Download size={16} aria-hidden="true" />
        </a>
      </span>
    </>
  )
}

function when(seconds: number): string {
  const d = new Date(seconds * 1000)
  const today = new Date().toDateString() === d.toDateString()
  return today
    ? d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/** Hora corta para la lista de chats: hoy la hora; antes, el día. */
export function chatTime(seconds: number, now = new Date()): string {
  const d = new Date(seconds * 1000)
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return t('ayer')
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
}

/** Amigos con los que ya hablaron (o con algo sin leer), el último movimiento primero. */
export function chatsOf(friends: FriendPerson[]): FriendPerson[] {
  return friends
    .filter((x) => x.ultimo || x.sin_leer)
    .sort((a, b) => (b.ultimo?.creado ?? 0) - (a.ultimo?.creado ?? 0) || nameOf(a).localeCompare(nameOf(b)))
}

/** Una conversación de la pestaña «Chats»: con un amigo o de un grupo. */
export type ChatItem = { kind: 'friend'; friend: FriendPerson } | { kind: 'group'; group: FriendGroup }

/** Las conversaciones con amigos y los grupos juntos, lo último que se movió primero (un grupo nuevo cuenta desde que se creó). */
export function chatItems(friends: FriendPerson[], groups: FriendGroup[] = []): ChatItem[] {
  const at = (x: ChatItem) => (x.kind === 'friend' ? (x.friend.ultimo?.creado ?? 0) : (x.group.ultimo?.creado ?? x.group.creado))
  const title = (x: ChatItem) => (x.kind === 'friend' ? nameOf(x.friend) : x.group.nombre)
  return [...chatsOf(friends).map((friend): ChatItem => ({ kind: 'friend', friend })), ...groups.map((group): ChatItem => ({ kind: 'group', group }))].sort(
    (a, b) => at(b) - at(a) || title(a).localeCompare(title(b))
  )
}

function Preview({ last }: { last: FriendLast | undefined }) {
  if (!last) return null
  const mine = last.mio ? `${t('Tú')}: ` : ''
  if (last.audio) {
    return (
      <span className={p.preview}>
        {mine}
        <Mic size={12} aria-hidden="true" /> {t('Nota de voz')}
      </span>
    )
  }
  if (last.archivo !== undefined) {
    return (
      <span className={p.preview}>
        {mine}
        <Paperclip size={12} aria-hidden="true" /> {last.archivo || t('Archivo')}
        {last.texto ? ` · ${last.texto}` : ''}
      </span>
    )
  }
  return <span className={p.preview}>{mine + last.texto}</span>
}

/**
 * Amigos de kywai Cloud dentro del panel del espacio digital (donde está el 3D): dos botones, «Amigos» (todos tus amigos)
 * y «Chats» (tus conversaciones), la conversación debajo, y un menú «⋯» con tu ID, añadir, solicitudes e invitaciones.
 * Todo vive en el portal de Mi cuenta (lo mismo se ve en cuenta.kywai.app → Amigos).
 */
export function FriendsPanel() {
  const [state, setState] = useState<FriendsState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null)
  const [view, setView] = useState<View>(remembered.view)
  const [open, setOpen] = useState<FriendPerson | null>(null)
  const [groupId, setGroupId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [code, setCode] = useState('')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  /** Lo que se está escribiendo en «Tu nombre» (null: aún no se tocó, se ve el nombre guardado). */
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [nameNote, setNameNote] = useState<{ text: string; ok: boolean } | null>(null)
  const [invites, setInvites] = useState<SharedProject[]>([])
  const [menu, setMenu] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)

  // Al volver del 3D, Amigos se queda donde estaba (pestaña y conversación).
  const wanted = useRef(remembered.clave)
  useEffect(() => {
    remembered.view = view
    remembered.clave = groupId ? groupKey(groupId) : (open?.clave ?? null)
  }, [view, open, groupId])

  // La conversación abierta no hace sonar la marimba de amigos (lo ves llegar); al cerrar el panel, vuelve a sonar.
  useEffect(() => {
    useFriendsAlert.setState({ chat: groupId ? groupKey(groupId) : (open?.clave ?? null) })
  }, [open, groupId])
  useEffect(() => () => useFriendsAlert.setState({ chat: null }), [])
  // Clic en el aviso del sistema («X te ha escrito») o conversación que se miraba antes: se abre.
  const openWith = useFriendsAlert((st) => st.openWith)
  useEffect(() => {
    if (!state) return
    const target = openWith ?? wanted.current
    if (!target) return
    const friend = state.amigos.find((x) => x.clave === target)
    const group = (state.grupos ?? []).find((x) => groupKey(x.id) === target)
    if (friend) {
      setOpen(friend)
      if (openWith) setView('chats')
    } else if (group) {
      setGroupId(group.id)
      if (openWith) setView('chats')
    }
    if (openWith) useFriendsAlert.setState({ openWith: null })
    wanted.current = null
  }, [openWith, state])

  const load = useCallback(async (): Promise<FriendsState | null> => {
    const a = api
    if (!a) return null
    try {
      const next = await a.friendsState()
      setState(next)
      setError(null)
      // Invitaciones a proyectos compartidos: se aceptan aquí mismo.
      if (a.sharedState) {
        const sh = await a.sharedState().catch(() => null)
        setInvites(sh ? sh.proyectos.filter((x) => x.estado === 'invitado') : [])
      }
      return next
    } catch (e) {
      setError(errorText(e))
      return null
    }
  }, [])

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => void load(), LIST_EVERY)
    return () => window.clearInterval(timer)
  }, [load])

  const run = async (key: string, fn: () => Promise<{ ok: boolean; aviso: string }>) => {
    setBusy(key)
    try {
      const r = await fn()
      setNote({ text: r.aviso, ok: r.ok })
      await load()
    } catch (e) {
      setNote({ text: errorText(e), ok: false })
    } finally {
      setBusy(null)
    }
  }

  const add = (e: FormEvent) => {
    e.preventDefault()
    const value = code.trim()
    if (!value || !api) return
    const before = state
    void run('add', async () => {
      const r = await api!.friendsAdd(value)
      if (!r.ok) return r
      // El portal contesta en el idioma de la cuenta de la web; el aviso de lo que pasó se dice aquí, en el de la app.
      const key = friendKey(value)
      const next = await load()
      if (key && next?.enviadas.some((x) => x.clave === key)) return { ok: true, aviso: t('Solicitud enviada. Cuando la acepte, aparecerá en tu lista de colaboradores.') }
      if (key && next?.amigos.some((x) => x.clave === key) && !before?.amigos.some((x) => x.clave === key)) return { ok: true, aviso: t('¡Ahora son colaboradores!') }
      return r
    }).then(() => setCode(''))
  }

  const myName = state?.yo?.nombre ?? ''
  const nameValue = nameDraft ?? myName
  const nameChanged = nameValue.trim() !== myName

  /** Cambia el nombre que ven tus amigos (el mismo del portal: se ve igual en Mi cuenta → Amigos). */
  const saveName = async (e: FormEvent) => {
    e.preventDefault()
    if (!api || !nameChanged || busy) return
    const value = nameValue.trim()
    setBusy('name')
    try {
      const r = await api.friendsName(value)
      if (r.ok) {
        setNameNote({ text: value ? t('Guardado. Tus colaboradores ya ven el nombre nuevo.') : t('Listo. Tus colaboradores verán tu ID en lugar de un nombre.'), ok: true })
        setNameDraft(null)
        await load()
      } else {
        setNameNote({ text: r.aviso, ok: false })
      }
    } catch (err) {
      setNameNote({ text: errorText(err), ok: false })
    } finally {
      setBusy(null)
    }
  }

  const copyId = async () => {
    if (!state?.yo) return
    try {
      await copyText(state.yo.codigo)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      /* Sin portapapeles: el ID se puede seleccionar a mano. */
    }
  }

  const goTo = (next: View) => {
    setView(next)
    setOpen(null)
    setGroupId(null)
    setCreating(false)
  }

  const groups = useMemo(() => state?.grupos ?? [], [state])
  const openGroup = groupId ? groups.find((x) => x.id === groupId) : undefined
  // Si te quitan del grupo (o sales), deja de estar en la lista y se cierra.
  useEffect(() => {
    if (groupId && state && !openGroup) setGroupId(null)
  }, [groupId, state, openGroup])

  const unread = (state?.amigos.reduce((n, x) => n + (x.sin_leer ?? 0), 0) ?? 0) + groups.reduce((n, x) => n + x.sin_leer, 0)
  const waiting = (state?.recibidas.length ?? 0) + invites.length
  const chats = useMemo(() => chatItems(state?.amigos ?? [], groups), [state, groups])
  const q = search.trim().toLowerCase()
  const shown = useMemo(
    () => (state?.amigos ?? []).filter((x) => !q || nameOf(x).toLowerCase().includes(q) || x.codigo.toLowerCase().includes(q)),
    [state, q]
  )

  const ready = !!state && state.available

  return (
    <div className={p.panel} data-refract="before" data-tab-panel="">
      {error && !state ? (
        <p className={f.error} role="alert">
          {error}
        </p>
      ) : !state ? (
        <SeDibuja label={t('Cargando…')} />
      ) : !state.available ? (
        <p className={f.empty}>{t('Colaboradores está en kywai Cloud: entra con tu cuenta de kywai para usarlo.')}</p>
      ) : null}

      {ready && (
        <>
          <div className={p.nav}>
            <div className={p.seg} role="tablist" aria-label={t('Colaboradores')}>
              <button type="button" role="tab" aria-selected={view === 'amigos'} className={cx(p.segOpt, view === 'amigos' && p.segOn)} onClick={() => goTo('amigos')}>
                <Users size={15} aria-hidden="true" /> {t('Colaboradores')}
              </button>
              <button type="button" role="tab" aria-selected={view === 'chats'} className={cx(p.segOpt, view === 'chats' && p.segOn)} onClick={() => goTo('chats')}>
                <MessageCircle size={15} aria-hidden="true" /> {t('Chats')}
                {unread > 0 && (
                  <span className={f.unread} data-badge="" aria-label={t('{n} mensajes sin leer', { n: unread })}>
                    {unread}
                  </span>
                )}
              </button>
            </div>
            <button
              ref={menuButton}
              type="button"
              className={cx(f.icon, p.more, menu && p.moreOn)}
              onClick={() => setMenu((o) => !o)}
              aria-haspopup="dialog"
              aria-expanded={menu}
              aria-label={t('Más opciones de Colaboradores')}
              title={t('Más opciones de Colaboradores')}
            >
              <MoreHorizontal size={17} aria-hidden="true" />
              {waiting > 0 && <span className={p.moreDot} aria-hidden="true" />}
            </button>
          </div>

          <Popover open={menu} onClose={() => setMenu(false)} anchorRef={menuButton} align="end" role="dialog" ariaLabel={t('Más opciones de Colaboradores')} className={p.menu}>
            {state.yo && (
              <div className={f.me}>
                <span className={f.meLabel}>{t('Tu ID de kywai')}</span>
                <button type="button" className={f.meCode} onClick={() => void copyId()} title={t('Copiar')}>
                  <span translate="no">{state.yo.codigo}</span>
                  <IconSwap k={copied ? 'ok' : 'copy'} pulse={copied}>
                    {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  </IconSwap>
                </button>
                <span className={f.meHint}>{copied ? t('Copiado') : t('Pásaselo a quien quieras tener de colaborador.')}</span>
                <form className={f.meName} onSubmit={(e) => void saveName(e)}>
                  <label className={f.meLabel} htmlFor="friend-name">
                    {t('Tu nombre para tus colaboradores')}
                  </label>
                  <span className={f.nameRow}>
                    <input
                      id="friend-name"
                      value={nameValue}
                      onChange={(e) => {
                        setNameDraft(e.target.value)
                        setNameNote(null)
                      }}
                      placeholder={t('Tu nombre (si no, verán tu ID)')}
                      maxLength={FRIEND_NAME_MAX}
                      autoComplete="off"
                    />
                    <button type="submit" className={f.primarySmall} disabled={!nameChanged || busy === 'name'}>
                      {t('Guardar')}
                    </button>
                  </span>
                  {nameNote && (
                    <span className={cx(f.meHint, !nameNote.ok && f.noteError)} role="status">
                      {nameNote.text}
                    </span>
                  )}
                </form>
              </div>
            )}
            <form className={f.add} onSubmit={add}>
              <label className="sr-only" htmlFor="friend-code">
                {t('ID de tu colaborador')}
              </label>
              <input
                id="friend-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t('ID de tu colaborador')}
                maxLength={20}
                autoComplete="off"
                spellCheck={false}
              />
              <button type="submit" className={f.primary} disabled={!code.trim() || busy === 'add'}>
                <UserPlus size={15} aria-hidden="true" /> {t('Añadir')}
              </button>
            </form>
            {note && (
              <p className={cx(f.note, !note.ok && f.noteError)} role="status">
                {note.text}
              </p>
            )}

            {invites.length > 0 && (
              <section className={f.group}>
                <h3>
                  {t('Te invitan a un proyecto')} <span className={f.count}>{invites.length}</span>
                </h3>
                {invites.map((x) => (
                  <div key={x.id} className={cx(f.row, f.incoming)}>
                    <Face p={x.dueno} />
                    <span className={f.who}>
                      <strong>{x.nombre}</strong>
                      <small>{t('De {name}', { name: sharedPersonName(x.dueno) })}</small>
                    </span>
                    <button
                      type="button"
                      className={f.primarySmall}
                      disabled={!!busy}
                      onClick={() =>
                        void run(x.id + 'a', async () => {
                          const r = await api!.sharedAccept(x.id)
                          if (r.result.ok && r.projectId) {
                            // Se abre la copia nueva: los mensajes y archivos van llegando en unos segundos.
                            const list = await api!.listProjects()
                            useCowork.getState().setProjects(list)
                            useCowork.getState().loadProjectState(await api!.loadProject(r.projectId))
                          }
                          return r.result
                        })
                      }
                    >
                      {t('Aceptar')}
                    </button>
                    <button type="button" className={f.ghost} disabled={!!busy} onClick={() => void run(x.id + 'r', () => api!.sharedDecline(x.id))}>
                      {t('Rechazar')}
                    </button>
                  </div>
                ))}
              </section>
            )}

            {state.recibidas.length > 0 && (
              <section className={f.group}>
                <h3>
                  {t('Te quieren añadir')} <span className={f.count}>{state.recibidas.length}</span>
                </h3>
                {state.recibidas.map((x) => (
                  <div key={x.clave} className={cx(f.row, f.incoming)}>
                    <Face p={x} />
                    <span className={f.who}>
                      <strong>{nameOf(x)}</strong>
                      {x.nombre && <small>{x.codigo}</small>}
                    </span>
                    <button type="button" className={f.primarySmall} disabled={!!busy} onClick={() => void run(x.clave + 'a', () => api!.friendsAct(x.clave, 'aceptar'))}>
                      {t('Aceptar')}
                    </button>
                    <button type="button" className={f.ghost} disabled={!!busy} onClick={() => void run(x.clave + 'r', () => api!.friendsAct(x.clave, 'rechazar'))}>
                      {t('Rechazar')}
                    </button>
                  </div>
                ))}
              </section>
            )}

            {state.enviadas.length > 0 && (
              <section className={f.group}>
                <h3>{t('Solicitudes enviadas')}</h3>
                {state.enviadas.map((x) => (
                  <div key={x.clave} className={f.row}>
                    <Face p={x} />
                    <span className={f.who}>
                      <strong>{nameOf(x)}</strong>
                      <small className={f.status}>{t('Esperando respuesta')}</small>
                    </span>
                    <button type="button" className={f.ghost} disabled={!!busy} onClick={() => void run(x.clave + 'c', () => api!.friendsAct(x.clave, 'cancelar'))}>
                      {t('Cancelar')}
                    </button>
                  </div>
                ))}
              </section>
            )}

            <label className={f.mail}>
              <input type="checkbox" checked={!!state.avisos} disabled={!!busy} onChange={(e) => void run('mail', () => api!.friendsEmails(e.target.checked))} />
              <Mail size={14} aria-hidden="true" /> {t('Avisarme por correo de las solicitudes nuevas')}
            </label>
          </Popover>

          {creating ? (
            <NewGroup
              friends={state.amigos.filter((x) => !x.soporte)}
              onCancel={() => setCreating(false)}
              onDone={(group) => {
                setCreating(false)
                setView('chats')
                // El grupo nuevo se abre cuando ya está en la lista (si no, se cerraría solo).
                void load().then(() => group && setGroupId(group.id))
              }}
            />
          ) : openGroup ? (
            <GroupChat key={openGroup.id} group={openGroup} friends={state.amigos.filter((x) => !x.soporte)} onGone={() => setGroupId(null)} onChanged={() => void load()} />
          ) : open ? (
            <Chat
              key={open.clave}
              friend={open}
              onGone={() => {
                setOpen(null)
                void load()
              }}
              onRemove={() => void run(open.clave + 'q', () => api!.friendsAct(open.clave, 'quitar')).then(() => setOpen(null))}
              onRead={() => void load()}
            />
          ) : view === 'amigos' ? (
            <div className={p.list}>
              {state.amigos.length > 0 && (
                <label className={p.search}>
                  <Search size={15} aria-hidden="true" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Buscar entre tus colaboradores')} aria-label={t('Buscar entre tus colaboradores')} spellCheck={false} />
                </label>
              )}
              {state.amigos.length === 0 && <p className={f.hint}>{t('Todavía no tienes colaboradores en kywai. Pasa tu ID o añade el de alguien para empezar.')}</p>}
              {state.amigos.length > 0 && shown.length === 0 && <p className={f.hint}>{t('Ningún colaborador coincide con «{q}».', { q: search.trim() })}</p>}
              {shown.map((x) => (
                <button key={x.clave} type="button" className={cx(f.row, f.friend)} onClick={() => setOpen(x)}>
                  <Face p={x} />
                  <span className={f.who}>
                    <strong>{nameOf(x)}</strong>
                    {x.nombre && <small>{x.codigo}</small>}
                  </span>
                  {!!x.sin_leer && (
                    <span className={f.unread} data-badge="" aria-label={t('{n} mensajes sin leer', { n: x.sin_leer })}>
                      {x.sin_leer}
                    </span>
                  )}
                  <MessageCircle size={16} aria-hidden="true" className={p.rowChat} />
                </button>
              ))}
            </div>
          ) : (
            <div className={p.list}>
              {state.amigos.length > 0 && (
                <button type="button" className={cx(f.row, f.friend, p.newGroup)} onClick={() => setCreating(true)}>
                  <span className={p.newGroupIcon} aria-hidden="true">
                    <Plus size={16} />
                  </span>
                  <span className={f.who}>
                    <strong>{t('Nuevo grupo')}</strong>
                    <small className={f.status}>{t('Chatea con varios colaboradores a la vez')}</small>
                  </span>
                </button>
              )}
              {chats.length === 0 && (
                <div className={f.pick}>
                  <MessageCircle size={30} aria-hidden="true" />
                  <p>{state.amigos.length ? t('Todavía no hay conversaciones. Elige a un colaborador en «Colaboradores» para escribirle.') : t('Cuando tengas colaboradores, aquí podrás escribirles.')}</p>
                </div>
              )}
              {chats.map((x) =>
                x.kind === 'group' ? (
                  <button key={groupKey(x.group.id)} type="button" className={cx(f.row, f.friend, p.chatRow)} onClick={() => setGroupId(x.group.id)}>
                    <GroupFace group={x.group} size={38} />
                    <span className={f.who}>
                      <strong>{x.group.nombre}</strong>
                      <GroupPreview group={x.group} />
                    </span>
                    <span className={p.chatMeta}>
                      <time>{chatTime(x.group.ultimo?.creado ?? x.group.creado)}</time>
                      {x.group.sin_leer > 0 && (
                        <span className={f.unread} data-badge="" aria-label={t('{n} mensajes sin leer', { n: x.group.sin_leer })}>
                          {x.group.sin_leer}
                        </span>
                      )}
                    </span>
                  </button>
                ) : (
                  <button key={x.friend.clave} type="button" className={cx(f.row, f.friend, p.chatRow)} onClick={() => setOpen(x.friend)}>
                    <Face p={x.friend} size={38} />
                    <span className={f.who}>
                      <strong>{nameOf(x.friend)}</strong>
                      <Preview last={x.friend.ultimo} />
                    </span>
                    <span className={p.chatMeta}>
                      {x.friend.ultimo && <time>{chatTime(x.friend.ultimo.creado)}</time>}
                      {!!x.friend.sin_leer && (
                        <span className={f.unread} data-badge="" aria-label={t('{n} mensajes sin leer', { n: x.friend.sin_leer })}>
                          {x.friend.sin_leer}
                        </span>
                      )}
                    </span>
                  </button>
                )
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** Lo que se oye/ve mientras se graba: la onda de las últimas lecturas del micrófono. */
const BARS = 22

function Chat({ friend, onGone, onRemove, onRead }: { friend: FriendPerson; onGone: () => void; onRemove: () => void; onRead: () => void }) {
  const [list, setList] = useState<FriendMessage[] | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [attached, setAttached] = useState<File[]>([])
  /** Cuántos archivos lleva enviados la tanda en curso (para «Enviando 2 de 5…»). */
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [menu, setMenu] = useState(false)
  const calling = useCall((st) => st.phase !== 'idle' || st.busy)
  const [recording, setRecording] = useState(false)
  const [wave, setWave] = useState<number[]>([])
  const [elapsed, setElapsed] = useState(0)
  const note = useRef<VoiceNote | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const last = useRef(0)
  const input = useRef<HTMLTextAreaElement>(null)

  const merge = (more: FriendMessage[]) => {
    if (!more.length) return
    setList((old) => {
      const seen = new Set((old ?? []).map((m) => m.id))
      const next = [...(old ?? []), ...more.filter((m) => !seen.has(m.id))].sort((a, b) => a.id - b.id)
      last.current = next.length ? next[next.length - 1].id : 0
      return next
    })
  }

  useEffect(() => {
    let alive = true
    let timer = 0
    const tick = async (first: boolean) => {
      try {
        const more = await api!.friendsMessages(friend.clave, last.current)
        if (!alive) return
        if (first) setList([])
        const el = box.current
        const near = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80
        merge(more)
        if (first || more.length) onRead()
        if (first || (more.length && near)) requestAnimationFrame(() => box.current && (box.current.scrollTop = box.current.scrollHeight))
        setError(null)
      } catch (e) {
        if (!alive) return
        if (first) {
          onGone()
          return
        }
        setError(errorText(e))
      }
      if (alive) timer = window.setTimeout(() => void tick(false), document.hidden ? CHAT_EVERY * 4 : CHAT_EVERY)
    }
    void tick(true)
    input.current?.focus()
    return () => {
      alive = false
      window.clearTimeout(timer)
      note.current?.cancel()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friend.clave])

  // Mientras se graba: el cronómetro y la onda se renuevan unas 8 veces por segundo.
  useEffect(() => {
    if (!recording) return
    const timer = window.setInterval(() => {
      const n = note.current
      if (!n) return
      setElapsed(n.seconds())
      setWave((w) => [...w.slice(-(BARS - 1)), n.level()])
    }, 120)
    return () => window.clearInterval(timer)
  }, [recording])

  /** Añade archivos a lo que se va a mandar (varios a la vez); los que pasan de 100 MB o sobran del tope se avisan y se dejan. */
  const pick = (files: FileList | File[] | null | undefined) => {
    // Primero se copia la lista: la del selector es «viva» y vaciarlo (value = '') la deja a cero antes de leerla.
    const incoming = files ? [...files] : []
    if (picker.current) picker.current.value = ''
    if (!incoming.length) return
    const fits = incoming.filter((file) => file.size <= FRIEND_FILE_MAX)
    const room = Math.max(0, FRIEND_FILES_PER_MESSAGE - attached.length)
    const take = fits.slice(0, room)
    if (take.length < incoming.length) {
      setError(
        fits.length < incoming.length
          ? t('Un archivo es demasiado grande: como mucho 100 MB cada uno.')
          : t('Como mucho {n} archivos cada vez.', { n: FRIEND_FILES_PER_MESSAGE })
      )
    } else {
      setError(null)
    }
    if (take.length) setAttached((old) => [...old, ...take])
    input.current?.focus()
  }

  /** Manda lo que sea (texto o archivo) y deja la conversación al final. */
  const deliver = async (job: () => Promise<FriendMessage>, after?: () => void) => {
    setSending(true)
    setError(null)
    try {
      merge([await job()])
      after?.()
      requestAnimationFrame(() => box.current && (box.current.scrollTop = box.current.scrollHeight))
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSending(false)
      setProgress(null)
      input.current?.focus()
    }
  }

  /** Varios archivos: se mandan uno detrás de otro (el texto va con el primero). Si uno falla, los que quedan siguen adjuntos. */
  const deliverFiles = async (files: File[], value: string) => {
    setSending(true)
    setError(null)
    let sent = 0
    try {
      for (const file of files) {
        setBatch({ done: sent, total: files.length })
        setProgress(0)
        merge([await uploadFile(friend.clave, file, sent === 0 ? value : '', setProgress)])
        sent++
        setAttached((old) => old.slice(1))
        if (sent === 1) setText('')
        requestAnimationFrame(() => box.current && (box.current.scrollTop = box.current.scrollHeight))
      }
    } catch (err) {
      setError(sent ? `${t('Se mandaron {done} de {total}.', { done: sent, total: files.length })} ${errorText(err)}` : errorText(err))
    } finally {
      setSending(false)
      setProgress(null)
      setBatch(null)
      input.current?.focus()
    }
  }

  const send = async (e?: FormEvent) => {
    e?.preventDefault()
    const value = text.trim()
    if ((!value && !attached.length) || sending) return
    if (attached.length) return deliverFiles(attached, value)
    await deliver(() => api!.friendsSend(friend.clave, value), () => setText(''))
  }

  const startRecording = async () => {
    if (recording || sending) return
    setError(null)
    try {
      note.current = await startVoiceNote(() => void sendRecording())
    } catch {
      setError(t('No se pudo usar el micrófono. Revisa el permiso y vuelve a intentarlo.'))
      return
    }
    setWave([])
    setElapsed(0)
    setRecording(true)
  }

  const cancelRecording = () => {
    note.current?.cancel()
    note.current = null
    setRecording(false)
  }

  const sendRecording = async () => {
    const current = note.current
    if (!current) return
    note.current = null
    setRecording(false)
    const file = await current.stop()
    if (!file) return setError(t('La nota de voz es demasiado corta.'))
    await deliver(() => uploadFile(friend.clave, file, '', setProgress))
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send()
    }
  }

  const canVoice = canRecordVoiceNote()

  return (
    <div className={cx(f.chat, p.chat)}>
      <div className={cx(f.chatHead, p.headRel)}>
        <Face p={friend} size={30} />
        <span className={f.who}>
          <strong>{nameOf(friend)}</strong>
          <small translate="no">{friend.codigo}</small>
        </span>
        <span className={p.info}>
          <button type="button" className={p.infoBtn} aria-describedby="friend-info" aria-label={t('Privacidad de la conversación')}>
            <Info size={14} aria-hidden="true" />
          </button>
          <span id="friend-info" role="tooltip" className={p.infoTip}>
            {friend.soporte
              ? t('Es el equipo de kywai. Solo te escribe si hace falta, y solo ve esta conversación.')
              : `${t('Solo lo ven tú y tu colaborador. Si dejan de ser colaboradores, la conversación se borra para los dos.')} ${t('Los archivos se guardan 30 días.')}`}
          </span>
        </span>
        {canCall() && !friend.soporte && (
          <button
            type="button"
            className={f.icon}
            onClick={() => void startCall(friend)}
            disabled={calling}
            aria-label={t('Llamar a {name}', { name: nameOf(friend) })}
            title={calling ? t('Ya hay una llamada en marcha') : t('Llamar a {name}', { name: nameOf(friend) })}
          >
            <Phone size={17} aria-hidden="true" />
          </button>
        )}
        {!friend.soporte && (
        <button
          ref={menuButton}
          type="button"
          className={f.icon}
          onClick={() => setMenu((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={menu}
          aria-label={t('Más opciones de {name}', { name: nameOf(friend) })}
          title={t('Más opciones de {name}', { name: nameOf(friend) })}
        >
          <MoreHorizontal size={17} aria-hidden="true" />
        </button>
        )}
        <Popover open={menu && !friend.soporte} onClose={() => setMenu(false)} anchorRef={menuButton} align="end" role="menu" ariaLabel={t('Más opciones de {name}', { name: nameOf(friend) })} className={p.chatMenu}>
          <button
            type="button"
            role="menuitem"
            className={p.menuItem}
            onClick={() => {
              setMenu(false)
              setConfirm(true)
            }}
          >
            <Trash2 size={15} aria-hidden="true" /> {t('Quitar colaborador')}
          </button>
        </Popover>
      </div>
      {confirm && (
        <div className={p.confirmBar} role="alertdialog" aria-label={t('Quitar colaborador')}>
          <span>{t('Dejarán de ser colaboradores y se borra la conversación para los dos. No se le avisa.')}</span>
          <button type="button" className={f.danger} onClick={onRemove}>
            {t('Sí, quitar')}
          </button>
          <button type="button" className={f.ghost} onClick={() => setConfirm(false)}>
            {t('Cancelar')}
          </button>
        </div>
      )}
      <div className={f.messages} ref={box} role="log" aria-live="polite" aria-label={t('Mensajes')} tabIndex={0}>
        {list === null ? (
          <p className={f.loading}>
            <LoaderCircle size={16} className={f.spin} aria-hidden="true" />
          </p>
        ) : list.length === 0 ? (
          <p className={f.hint}>{t('Todavía no se han escrito. Saluda para empezar.')}</p>
        ) : (
          list.map((m) => (
            <div key={m.id} className={cx(f.msg, m.mio && f.mine)}>
              {m.archivo && <Attachment code={friend.clave} m={m} />}
              {m.texto && <p>{m.texto}</p>}
              <time dateTime={new Date(m.creado * 1000).toISOString()}>{when(m.creado)}</time>
            </div>
          ))
        )}
      </div>
      {error && (
        <p className={f.noteError} role="alert">
          {error}
        </p>
      )}
      {progress !== null && (
        <p className={f.progress} role="status">
          {batch && batch.total > 1
            ? t('Subiendo el archivo {i} de {total}… {n} %', { i: batch.done + 1, total: batch.total, n: Math.round(progress * 100) })
            : t('Subiendo… {n} %', { n: Math.round(progress * 100) })}
        </p>
      )}
      {recording ? (
        <div className={p.recording} role="status" aria-label={t('Grabando una nota de voz')}>
          <button type="button" className={cx(f.icon, p.recDiscard)} onClick={cancelRecording} title={t('Descartar la nota de voz')} aria-label={t('Descartar la nota de voz')}>
            <Trash2 size={18} aria-hidden="true" />
          </button>
          <span className={p.recTime}>
            <span className={p.recDot} aria-hidden="true" /> {clock(elapsed)}
          </span>
          <span className={p.recWave} aria-hidden="true">
            {Array.from({ length: BARS }, (_, i) => {
              const v = wave[wave.length - BARS + i] ?? 0
              return <i key={i} style={{ height: `${Math.round(14 + v * 86)}%` }} />
            })}
          </span>
          <button type="button" className={f.primary} onClick={() => void sendRecording()} aria-label={t('Enviar la nota de voz')} title={t('Enviar la nota de voz')}>
            <Send size={15} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <form className={f.compose} onSubmit={(e) => void send(e)}>
          <input ref={picker} type="file" className="sr-only" tabIndex={-1} aria-hidden="true" multiple onChange={(e) => pick(e.target.files)} />
          <button
            type="button"
            className={cx(f.icon, f.attach)}
            onClick={() => picker.current?.click()}
            disabled={sending}
            title={t('Adjuntar archivos (hasta 100 MB cada uno)')}
            aria-label={t('Adjuntar archivos (hasta 100 MB cada uno)')}
          >
            <Paperclip size={18} />
          </button>
          <div className={f.composeBox}>
            {attached.map((file, i) => (
              <span className={f.chip} key={`${file.name}-${file.size}-${i}`}>
                <FileText size={14} aria-hidden="true" />
                <span>
                  {file.name} · {sizeText(file.size)}
                </span>
                <button type="button" onClick={() => setAttached((old) => old.filter((_, j) => j !== i))} disabled={sending} aria-label={`${t('Quitar el archivo')}: ${file.name}`}>
                  <X size={14} />
                </button>
              </span>
            ))}
            <label className="sr-only" htmlFor="friend-text">
              {t('Escribe un mensaje')}
            </label>
            <textarea
              id="friend-text"
              ref={input}
              rows={2}
              value={text}
              maxLength={FRIEND_TEXT_MAX}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKey}
              onPaste={(e) => {
                const pasted = [...e.clipboardData.files]
                if (pasted.length) {
                  e.preventDefault()
                  pick(pasted)
                }
              }}
              placeholder={t('Escribe un mensaje')}
            />
          </div>
          {canVoice && (
            <button
              type="button"
              className={cx(f.icon, f.attach)}
              onClick={() => void startRecording()}
              disabled={sending || !!text.trim() || attached.length > 0}
              title={t('Grabar una nota de voz')}
              aria-label={t('Grabar una nota de voz')}
            >
              <Mic size={18} aria-hidden="true" />
            </button>
          )}
          <button type="submit" className={f.primary} disabled={(!text.trim() && !attached.length) || sending} aria-label={t('Enviar')}>
            <Send size={15} aria-hidden="true" />
          </button>
        </form>
      )}
    </div>
  )
}
