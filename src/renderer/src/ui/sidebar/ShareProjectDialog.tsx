import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoaderCircle, Share2, UserMinus, X } from 'lucide-react'
import type { FriendPerson, FriendsState } from '@shared/friends'
import type { SharedMode, SharedPermission, SharedState } from '@shared/sharedProjects'
import { sharedPersonName } from '@shared/sharedProjects'
import type { ProjectSummary } from '@shared/types'
import { api } from '@/lib/api'
import { friendFaceSvg } from '@/lib/friendFace'
import { t } from '@/lib/i18n'
import { useCowork } from '@/store/cowork'
import { useEscape } from '../common/hooks'
import { cx, errorText } from '../common/util'
import s from './SearchDialog.module.css'
import f from './FriendsDialog.module.css'
import d from './ShareProjectDialog.module.css'
import { toBody } from '../common/toBody'
import { CaraSvg } from '@/lib/CaraSvg'

function Face({ clave, size = 30 }: { clave: string; size?: number }) {
  const svg = useMemo(() => friendFaceSvg(clave), [clave])
  return <CaraSvg className={f.face} svg={svg} style={{ width: size, height: size }} />
}

const permissionLabel = (p: SharedPermission | undefined): string => (p === 'ver' ? t('Solo ver') : t('Colaborar'))

/**
 * «Compartir con un amigo» (kywai Cloud): cada amigo tiene su propia copia del proyecto y se sincronizan por Mi cuenta.
 * El dueño invita, elige quién lanza tareas y quita gente; un invitado ve quién lo compartió y puede salir.
 */
export function ShareProjectDialog({ project, onClose }: { project: ProjectSummary; onClose: () => void }) {
  const [friends, setFriends] = useState<FriendsState | null>(null)
  const [shared, setShared] = useState<SharedState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [permission, setPermission] = useState<SharedPermission>('colaborar')
  const [confirmLeave, setConfirmLeave] = useState(false)
  const live = useCowork((st) => st.projects.find((p) => p.id === project.id)) ?? project
  const link = live.shared && !live.shared.cerrado ? live.shared : undefined
  const [mode, setMode] = useState<SharedMode>(link?.modo ?? 'aprobacion')

  useEscape(true, onClose)

  const load = useCallback(async () => {
    const a = api
    if (!a?.sharedState) return
    try {
      const [fr, sh] = await Promise.all([a.friendsState(), a.sharedState()])
      setFriends(fr)
      setShared(sh)
      setError(null)
    } catch (e) {
      setError(errorText(e))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const run = async (key: string, fn: () => Promise<{ ok: boolean; aviso: string }>) => {
    setBusy(key)
    try {
      const r = await fn()
      setNote({ text: r.aviso, ok: r.ok })
      if (r.ok) setPicked([])
      await load()
    } catch (e) {
      setNote({ text: errorText(e), ok: false })
    } finally {
      setBusy(null)
    }
  }

  const info = link ? shared?.proyectos.find((p) => p.id === link.id) : undefined
  const owner = !link || link.soy === 'dueno'
  const members = info?.miembros ?? []
  const candidates: FriendPerson[] = (friends?.amigos ?? []).filter((p) => !p.soporte && !members.some((m) => m.clave === p.clave))
  const topes = shared?.topes

  const toggle = (clave: string) => setPicked((list) => (list.includes(clave) ? list.filter((x) => x !== clave) : [...list, clave]))

  const body = () => {
    if (error && !shared) return <p className={f.error} role="alert">{error}</p>
    if (!shared || !friends) {
      return (
        <p className={f.loading}>
          <LoaderCircle size={16} className={f.spin} aria-hidden="true" /> {t('Cargando…')}
        </p>
      )
    }
    if (!shared.available) return <p className={f.empty}>{t('Compartir proyectos está en kywai Cloud: entra con tu cuenta de kywai para usarlo.')}</p>

    if (!owner && link) {
      return (
        <div className={d.content}>
          <p className={d.lead}>
            {t('{name} compartió este proyecto contigo. Tienes tu propia copia y se sincroniza sola.', { name: link.dueno || t('Tu colaborador') })}
          </p>
          <dl className={d.facts}>
            <dt>{t('Tu permiso')}</dt>
            <dd>{permissionLabel(link.permiso)}</dd>
            <dt>{t('Tareas')}</dt>
            <dd>{link.modo === 'todos' ? t('Las lanzas tú, con tus agentes y tus créditos') : t('Lo que pides le llega al dueño para que lo apruebe')}</dd>
          </dl>
          <button
            type="button"
            className={d.danger}
            disabled={!!busy}
            onClick={() => (confirmLeave ? void run('leave', () => api!.sharedLeave(project.id)).then(onClose) : setConfirmLeave(true))}
          >
            {confirmLeave ? t('Pulsa otra vez para salir') : t('Salir del proyecto')}
          </button>
          <p className={f.hint}>{t('Si sales, te quedas con tu copia, pero deja de recibir cambios.')}</p>
        </div>
      )
    }

    return (
      <div className={d.content}>
        <p className={d.lead}>{t('Cada colaborador tiene su propia copia del proyecto: podéis trabajar aunque el otro no esté. Las tareas corren en el espacio de quien las lanza, con sus agentes y sus créditos.')}</p>

        <fieldset className={d.modes}>
          <legend>{t('Quién lanza tareas')}</legend>
          {(['aprobacion', 'todos'] as const).map((m) => (
            <label key={m} className={cx(d.mode, mode === m && d.modeOn)}>
              <input
                type="radio"
                name="share-mode"
                checked={mode === m}
                onChange={() => {
                  setMode(m)
                  if (link) void run('mode', () => api!.sharedMode(project.id, m))
                }}
              />
              <span>
                <strong>{m === 'aprobacion' ? t('Con mi aprobación') : t('Cualquier colaborador')}</strong>
                <small>{m === 'aprobacion' ? t('Tus colaboradores piden y tú decides si se lanza.') : t('Cualquiera que colabore lanza tareas sin pedirte permiso.')}</small>
              </span>
            </label>
          ))}
        </fieldset>

        {link && (
          <section className={f.group}>
            <h3>{t('Con quién lo compartes')}</h3>
            {members.length === 0 && <p className={f.hint}>{t('Todavía no hay nadie. Invita a un colaborador abajo.')}</p>}
            {members.map((m) => (
              <div key={m.clave} className={f.row}>
                <Face clave={m.clave} />
                <span className={f.who}>
                  <strong>{sharedPersonName(m)}</strong>
                  <small className={f.status}>{m.estado === 'invitado' ? t('Invitación enviada') : t('Dentro')}</small>
                </span>
                <select
                  className={d.select}
                  aria-label={t('Permiso de {name}', { name: sharedPersonName(m) })}
                  value={m.permiso ?? 'colaborar'}
                  disabled={!!busy}
                  onChange={(e) => void run('perm' + m.clave, () => api!.sharedPermission(project.id, m.clave, e.target.value as SharedPermission))}
                >
                  <option value="colaborar">{t('Colaborar')}</option>
                  <option value="ver">{t('Solo ver')}</option>
                </select>
                <button
                  type="button"
                  className={f.ghost}
                  title={t('Quitar del proyecto')}
                  aria-label={t('Quitar a {name} del proyecto', { name: sharedPersonName(m) })}
                  disabled={!!busy}
                  onClick={() => void run('rm' + m.clave, () => api!.sharedRemove(project.id, m.clave))}
                >
                  <UserMinus size={14} aria-hidden="true" />
                </button>
              </div>
            ))}
          </section>
        )}

        <section className={f.group}>
          <h3>{link ? t('Invitar a más colaboradores') : t('Elige con quién compartirlo')}</h3>
          {candidates.length === 0 && (
            <p className={f.hint}>{(friends.amigos.length ? t('Ya están todos tus colaboradores.') : t('Todavía no tienes colaboradores en kywai. Añade a alguien en Colaboradores para compartir.'))}</p>
          )}
          {candidates.map((p) => (
            <label key={p.clave} className={cx(f.row, d.pick, picked.includes(p.clave) && d.picked)}>
              <input type="checkbox" checked={picked.includes(p.clave)} onChange={() => toggle(p.clave)} />
              <Face clave={p.clave} />
              <span className={f.who}>
                <strong>{p.nombre || p.codigo}</strong>
                {p.nombre && <small>{p.codigo}</small>}
              </span>
            </label>
          ))}
        </section>

        {candidates.length > 0 && (
          <div className={d.actions}>
            <select className={d.select} aria-label={t('Permiso')} value={permission} onChange={(e) => setPermission(e.target.value as SharedPermission)}>
              <option value="colaborar">{t('Colaborar')}</option>
              <option value="ver">{t('Solo ver')}</option>
            </select>
            <button
              type="button"
              className={f.primary}
              disabled={!picked.length || !!busy}
              onClick={() => void run('share', () => api!.sharedShare(project.id, picked, permission, mode))}
            >
              <Share2 size={15} aria-hidden="true" /> {link ? t('Invitar') : t('Compartir')}
            </button>
          </div>
        )}

        {note && (
          <p className={cx(f.note, !note.ok && f.noteError)} role="status">
            {note.text}
          </p>
        )}

        {topes && (
          <p className={f.hint}>
            {t('Tu plan: {p} proyectos compartidos a la vez, con {a} colaboradores cada uno.', { p: topes.proyectos, a: topes.amigos })}
          </p>
        )}

        {link && (
          <button
            type="button"
            className={d.danger}
            disabled={!!busy}
            onClick={() => (confirmLeave ? void run('leave', () => api!.sharedLeave(project.id)).then(onClose) : setConfirmLeave(true))}
          >
            {confirmLeave ? t('Pulsa otra vez para dejar de compartir') : t('Dejar de compartir')}
          </button>
        )}
      </div>
    )
  }

  return toBody(
    <div className={s.backdrop} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx(s.box, d.box)} role="dialog" aria-modal="true" aria-label={t('Compartir «{name}»', { name: live.name })}>
        <div className={f.head}>
          <Share2 size={18} aria-hidden="true" className={f.headIcon} />
          <h2 className={f.title}>{t('Compartir «{name}»', { name: live.name })}</h2>
          <button type="button" className={cx(f.icon, f.close)} onClick={onClose} aria-label={t('Cerrar')}>
            <X size={17} />
          </button>
        </div>
        {body()}
      </div>
    </div>
  )
}
