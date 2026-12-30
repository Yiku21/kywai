import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ArrowLeft, Check, Crown, Info, LoaderCircle, LogOut, MoreHorizontal, Send, UserPlus, Users, X } from 'lucide-react'
import {
  FRIEND_TEXT_MAX,
  GROUP_MAX_MEMBERS,
  GROUP_NAME_MAX,
  type FriendGroup,
  type FriendPerson,
  type FriendsResult,
  type GroupMessage
} from '@shared/friends'
import { api } from '@/lib/api'
import { friendFaceSvg } from '@/lib/friendFace'
import { locale, t } from '@/lib/i18n'
import { Popover } from '../common/Popover'
import { cx, errorText } from '../common/util'
import f from './FriendsDialog.module.css'
import p from './FriendsPanel.module.css'
import g from './GroupChat.module.css'
import { CaraSvg } from '@/lib/CaraSvg'

/** Cada cuánto se miran los mensajes nuevos del grupo abierto. */
const CHAT_EVERY = 4000

/** La clave con la que Amigos recuerda un grupo abierto (los amigos usan su ID tal cual). */
export const groupKey = (id: string): string => `g:${id}`

const nameOf = (person: FriendPerson): string => person.nombre || person.codigo

function Face({ seed, size = 34 }: { seed: string; size?: number }) {
  const svg = useMemo(() => friendFaceSvg(seed), [seed])
  return <CaraSvg className={f.face} svg={svg} style={{ width: size, height: size }} />
}

/** La cara de un grupo (la misma para quienes están dentro). */
export function GroupFace({ group, size = 38 }: { group: FriendGroup; size?: number }) {
  return <Face seed={group.id} size={size} />
}

function when(seconds: number): string {
  const d = new Date(seconds * 1000)
  const today = new Date().toDateString() === d.toDateString()
  return today
    ? d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/** Quién escribió lo último del grupo (para la lista de chats). */
export function GroupPreview({ group }: { group: FriendGroup }) {
  const last = group.ultimo
  if (!last) return <span className={p.preview}>{t('Grupo nuevo. Saluda para empezar.')}</span>
  return <span className={p.preview}>{`${last.mio ? t('Tú') : last.de}: ${last.texto}`}</span>
}

/**
 * Formulario para crear un grupo: un nombre y los amigos que entran (hasta 19 más tú). Quien lo crea es su administrador.
 */
export function NewGroup({ friends, onDone, onCancel }: { friends: FriendPerson[]; onDone: (group: FriendGroup | null) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const q = search.trim().toLowerCase()
  const shown = friends.filter((x) => !q || nameOf(x).toLowerCase().includes(q) || x.codigo.toLowerCase().includes(q))
  const full = chosen.length >= GROUP_MAX_MEMBERS - 1

  const toggle = (clave: string) => setChosen((old) => (old.includes(clave) ? old.filter((c) => c !== clave) : old.length >= GROUP_MAX_MEMBERS - 1 ? old : [...old, clave]))

  const create = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !chosen.length || busy || !api) return
    setBusy(true)
    setError(null)
    try {
      const r = await api.friendsGroupCreate(name.trim(), chosen)
      if (r.ok && r.grupo) onDone(r.grupo)
      else setError(r.aviso || t('No se pudo crear el grupo. Inténtalo de nuevo.'))
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className={g.new} onSubmit={(e) => void create(e)}>
      <div className={g.newHead}>
        <button type="button" className={f.icon} onClick={onCancel} aria-label={t('Volver')} title={t('Volver')}>
          <ArrowLeft size={17} aria-hidden="true" />
        </button>
        <strong>{t('Nuevo grupo')}</strong>
      </div>
      <label className={g.field}>
        <span>{t('Nombre del grupo')}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={GROUP_NAME_MAX} placeholder={t('Por ejemplo, Equipo del proyecto')} autoComplete="off" autoFocus />
      </label>
      <div className={g.pickHead}>
        <span>{t('Elige a quién añadir')}</span>
        <small>{t('{n} de {max}', { n: chosen.length + 1, max: GROUP_MAX_MEMBERS })}</small>
      </div>
      {friends.length > 6 && (
        <input className={g.find} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Buscar entre tus colaboradores')} aria-label={t('Buscar entre tus colaboradores')} spellCheck={false} />
      )}
      <div className={g.friends} role="group" aria-label={t('Elige a quién añadir')}>
        {shown.map((x) => {
          const on = chosen.includes(x.clave)
          return (
            <button key={x.clave} type="button" role="checkbox" aria-checked={on} disabled={!on && full} className={cx(f.row, f.friend, g.pick, on && g.picked)} onClick={() => toggle(x.clave)}>
              <Face seed={x.clave} />
              <span className={f.who}>
                <strong>{nameOf(x)}</strong>
                {x.nombre && <small>{x.codigo}</small>}
              </span>
              <span className={g.box} aria-hidden="true">
                {on && <Check size={13} />}
              </span>
            </button>
          )
        })}
      </div>
      <p className={g.rule}>{t('Quien crea el grupo lo administra. Los miembros se ven entre sí (nombre e ID) aunque no sean colaboradores. Solo texto, sin llamadas de grupo.')}</p>
      {error && (
        <p className={f.noteError} role="alert">
          {error}
        </p>
      )}
      <div className={g.actions}>
        <button type="button" className={f.ghost} onClick={onCancel}>
          {t('Cancelar')}
        </button>
        <button type="submit" className={f.primary} disabled={!name.trim() || !chosen.length || busy}>
          {busy ? <LoaderCircle size={15} className={f.spin} aria-hidden="true" /> : <Users size={15} aria-hidden="true" />} {t('Crear grupo')}
        </button>
      </div>
    </form>
  )
}

/**
 * La conversación de un grupo (solo texto). El menú «⋯» abre los miembros: quien administra añade amigos suyos, quita gente y
 * cambia el nombre; cualquiera puede salir del grupo.
 */
export function GroupChat({
  group,
  friends,
  onGone,
  onChanged
}: {
  group: FriendGroup
  /** Tus amigos (para añadir al grupo). */
  friends: FriendPerson[]
  /** El grupo ya no existe o saliste de él. */
  onGone: () => void
  /** Cambió algo (leído, miembros, nombre): hay que volver a pedir la lista. */
  onChanged: () => void
}) {
  const [list, setList] = useState<GroupMessage[] | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [members, setMembers] = useState(false)
  const [menu, setMenu] = useState(false)
  const [rename, setRename] = useState(group.nombre)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null)
  const [leaving, setLeaving] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const last = useRef(0)
  const input = useRef<HTMLTextAreaElement>(null)

  const merge = (more: GroupMessage[]) => {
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
        const more = await api!.friendsGroupMessages(group.id, last.current)
        if (!alive) return
        if (first) setList([])
        const el = box.current
        const near = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80
        merge(more)
        if (first || more.length) onChanged()
        if (first || (more.length && near)) requestAnimationFrame(() => box.current && (box.current.scrollTop = box.current.scrollHeight))
        setError(null)
      } catch (e) {
        if (!alive) return
        if (first) {
          onGone()
          return
        }
        setError(errorText(e))
        // Si te quitaron del grupo, la lista ya no lo trae y Amigos lo cierra.
        onChanged()
      }
      if (alive) timer = window.setTimeout(() => void tick(false), document.hidden ? CHAT_EVERY * 4 : CHAT_EVERY)
    }
    void tick(true)
    input.current?.focus()
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id])

  useEffect(() => setRename(group.nombre), [group.nombre])

  const send = async (e?: FormEvent) => {
    e?.preventDefault()
    const value = text.trim()
    if (!value || sending) return
    setSending(true)
    setError(null)
    try {
      merge([await api!.friendsGroupSend(group.id, value)])
      setText('')
      requestAnimationFrame(() => box.current && (box.current.scrollTop = box.current.scrollHeight))
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSending(false)
      input.current?.focus()
    }
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send()
    }
  }

  const act = async (key: string, fn: () => Promise<FriendsResult>) => {
    setBusy(key)
    try {
      const r = await fn()
      setNote({ text: r.aviso, ok: r.ok })
      onChanged()
      return r
    } catch (e) {
      setNote({ text: errorText(e), ok: false })
      return null
    } finally {
      setBusy(null)
    }
  }

  const leave = async () => {
    const r = await act('salir', () => api!.friendsGroupAct(group.id, 'salir'))
    if (r?.ok) onGone()
  }

  const inGroup = new Set(group.miembros.map((m) => m.clave))
  const canAdd = group.admin && group.miembros.length < GROUP_MAX_MEMBERS ? friends.filter((x) => !inGroup.has(x.clave)) : []

  return (
    <div className={cx(f.chat, p.chat)}>
      <div className={cx(f.chatHead, p.headRel)}>
        <GroupFace group={group} size={30} />
        <span className={f.who}>
          <strong>{group.nombre}</strong>
          <small>{t('{n} miembros', { n: group.miembros.length })}</small>
        </span>
        <span className={p.info}>
          <button type="button" className={p.infoBtn} aria-describedby="group-info" aria-label={t('Privacidad del grupo')}>
            <Info size={14} aria-hidden="true" />
          </button>
          <span id="group-info" role="tooltip" className={p.infoTip}>
            {t('Lo ven todos los miembros del grupo, que también ven el nombre y el ID de los demás. Solo texto.')}
          </span>
        </span>
        <button
          ref={menuButton}
          type="button"
          className={f.icon}
          onClick={() => setMenu((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={menu}
          aria-label={t('Más opciones de {name}', { name: group.nombre })}
          title={t('Más opciones de {name}', { name: group.nombre })}
        >
          <MoreHorizontal size={17} aria-hidden="true" />
        </button>
        <Popover open={menu} onClose={() => setMenu(false)} anchorRef={menuButton} align="end" role="menu" ariaLabel={t('Más opciones de {name}', { name: group.nombre })} className={p.chatMenu}>
          <button
            type="button"
            role="menuitem"
            className={p.menuItem}
            onClick={() => {
              setMenu(false)
              setMembers(true)
              setNote(null)
            }}
          >
            <Users size={15} aria-hidden="true" /> {group.admin ? t('Miembros y ajustes') : t('Miembros')}
          </button>
          <button
            type="button"
            role="menuitem"
            className={p.menuItem}
            onClick={() => {
              setMenu(false)
              setMembers(true)
              setLeaving(true)
              setNote(null)
            }}
          >
            <LogOut size={15} aria-hidden="true" /> {t('Salir del grupo')}
          </button>
        </Popover>
      </div>

      {members ? (
        <div className={g.members}>
          <div className={g.newHead}>
            <button
              type="button"
              className={f.icon}
              onClick={() => {
                setMembers(false)
                setLeaving(false)
              }}
              aria-label={t('Volver al chat')}
              title={t('Volver al chat')}
            >
              <ArrowLeft size={17} aria-hidden="true" />
            </button>
            <strong>{t('Miembros')}</strong>
          </div>
          {group.admin && (
            <form
              className={g.renameRow}
              onSubmit={(e) => {
                e.preventDefault()
                if (rename.trim() && rename.trim() !== group.nombre) void act('nombre', () => api!.friendsGroupAct(group.id, 'nombre', rename.trim()))
              }}
            >
              <label className="sr-only" htmlFor="group-rename">
                {t('Nombre del grupo')}
              </label>
              <input id="group-rename" value={rename} onChange={(e) => setRename(e.target.value)} maxLength={GROUP_NAME_MAX} autoComplete="off" />
              <button type="submit" className={f.primary} disabled={!rename.trim() || rename.trim() === group.nombre || !!busy}>
                {t('Cambiar nombre')}
              </button>
            </form>
          )}
          <div className={g.memberList}>
            {group.miembros.map((m) => (
              <div key={m.clave} className={f.row}>
                <Face seed={m.clave} />
                <span className={f.who}>
                  <strong>
                    {nameOf(m)}
                    {m.yo ? ` · ${t('Tú')}` : ''}
                  </strong>
                  {m.nombre && <small translate="no">{m.codigo}</small>}
                </span>
                {m.admin && (
                  <span className={g.badge}>
                    <Crown size={12} aria-hidden="true" /> {t('Admin')}
                  </span>
                )}
                {group.admin && !m.yo && (
                  <button
                    type="button"
                    className={f.icon}
                    disabled={!!busy}
                    onClick={() => void act(m.clave, () => api!.friendsGroupAct(group.id, 'quitar', m.clave))}
                    aria-label={t('Quitar a {name} del grupo', { name: nameOf(m) })}
                    title={t('Quitar a {name} del grupo', { name: nameOf(m) })}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {group.admin && canAdd.length > 0 && (
            <section className={f.group}>
              <h3>{t('Añadir colaboradores')}</h3>
              {canAdd.map((x) => (
                <div key={x.clave} className={f.row}>
                  <Face seed={x.clave} />
                  <span className={f.who}>
                    <strong>{nameOf(x)}</strong>
                    {x.nombre && <small translate="no">{x.codigo}</small>}
                  </span>
                  <button type="button" className={f.primarySmall} disabled={!!busy} onClick={() => void act('+' + x.clave, () => api!.friendsGroupAct(group.id, 'anadir', x.clave))}>
                    <UserPlus size={14} aria-hidden="true" /> {t('Añadir')}
                  </button>
                </div>
              ))}
            </section>
          )}
          {group.admin && group.miembros.length >= GROUP_MAX_MEMBERS && <p className={f.hint}>{t('Un grupo puede tener 20 personas como mucho.')}</p>}
          {note && (
            <p className={cx(f.note, !note.ok && f.noteError)} role="status">
              {note.text}
            </p>
          )}
          {leaving ? (
            <div className={p.confirmBar} role="alertdialog" aria-label={t('Salir del grupo')}>
              <span>{group.admin && group.miembros.length > 1 ? t('Saldrás del grupo y dejarás de ver sus mensajes. Pasará a administrarlo el miembro más antiguo.') : t('Saldrás del grupo y dejarás de ver sus mensajes.')}</span>
              <button type="button" className={f.danger} disabled={!!busy} onClick={() => void leave()}>
                {t('Sí, salir')}
              </button>
              <button type="button" className={f.ghost} onClick={() => setLeaving(false)}>
                {t('Cancelar')}
              </button>
            </div>
          ) : (
            <button type="button" className={cx(f.ghost, g.leave)} onClick={() => setLeaving(true)}>
              <LogOut size={14} aria-hidden="true" /> {t('Salir del grupo')}
            </button>
          )}
        </div>
      ) : (
        <>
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
                  {!m.mio && <strong className={g.author}>{m.de ? nameOf(m.de) : t('Alguien')}</strong>}
                  <p>{m.texto}</p>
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
          <form className={f.compose} onSubmit={(e) => void send(e)}>
            <div className={f.composeBox}>
              <label className="sr-only" htmlFor="group-text">
                {t('Escribe un mensaje')}
              </label>
              <textarea
                id="group-text"
                ref={input}
                rows={2}
                value={text}
                maxLength={FRIEND_TEXT_MAX}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKey}
                placeholder={t('Escribe un mensaje')}
              />
            </div>
            <button type="submit" className={f.primary} disabled={!text.trim() || sending} aria-label={t('Enviar')}>
              <Send size={15} aria-hidden="true" />
            </button>
          </form>
        </>
      )}
    </div>
  )
}
