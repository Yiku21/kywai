// «Compartir con un amigo» de una pizarra (kywai Cloud): el dueño invita eligiendo permiso
// (colaborar o solo ver), cambia permisos y quita gente; un invitado ve quién lo invitó y puede salir.
// Los agentes NO se invitan: los de cada usuario entran solos con el permiso de su usuario (D22).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoaderCircle, Search, Share2, UserMinus, X } from 'lucide-react'
import type { FriendPerson, FriendsState } from '@shared/friends'
import type { Pizarra, PizarraPermiso } from '@shared/pizarras'
import { PIZARRA_PERMISOS } from '@shared/pizarras'
import { api } from '@/lib/api'
import { blobatar } from '@/lib/blobatar/blob'
import { animarCara } from '@/lib/caraViva'
import { t } from '@/lib/i18n'
import { useEscape } from '../../common/hooks'
import { cx, errorText } from '../../common/util'
import { toBody } from '../../common/toBody'
import s from '../../sidebar/SearchDialog.module.css'
import f from '../../sidebar/FriendsDialog.module.css'
import d from '../../sidebar/ShareProjectDialog.module.css'
import m from './PizarraShareDialog.module.css'
import { CaraSvg } from '@/lib/CaraSvg'

function Face({ clave, size = 30 }: { clave: string; size?: number }) {
  const svg = useMemo(() => animarCara(blobatar(clave, { background: 'circle', title: '' })), [clave])
  return <CaraSvg className={f.face} svg={svg} style={{ width: size, height: size }} />
}

const nombreDe = (p: { nombre: string; codigo: string }): string => p.nombre || p.codigo

export function PizarraShareDialog({ pizarra, alCambiar, onClose }: { pizarra: Pizarra; alCambiar: () => Promise<void> | void; onClose: () => void }) {
  const [friends, setFriends] = useState<FriendsState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [permiso, setPermiso] = useState<PizarraPermiso>('colaborar')
  const [confirmSalir, setConfirmSalir] = useState(false)
  const [pestana, setPestana] = useState<'invitar' | 'acceso'>('invitar')
  const [q, setQ] = useState('')

  useEscape(true, onClose)

  const load = useCallback(async (): Promise<void> => {
    const a = api
    if (!a?.pizarrasState) return
    try {
      setFriends(await a.friendsState())
      setError(null)
    } catch (e) {
      setError(errorText(e))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const run = async (key: string, fn: () => Promise<{ ok: boolean; aviso: string }>): Promise<void> => {
    setBusy(key)
    try {
      const r = await fn()
      setNote({ text: r.aviso, ok: r.ok })
      if (r.ok) setPicked(null)
      await alCambiar()
    } catch (e) {
      setNote({ text: errorText(e), ok: false })
    } finally {
      setBusy(null)
    }
  }

  const dueno = pizarra.soy === 'dueno'
  const miembros = pizarra.miembros.filter((m) => m.clave !== pizarra.dueno.clave)
  const todosCandidatos = (friends?.amigos ?? []).filter((p) => !p.soporte && !miembros.some((x) => x.clave === p.clave))
  const quitar = (s0: string): string => s0.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const consulta = quitar(q.trim())
  const candidatos = consulta ? todosCandidatos.filter((p) => quitar(`${p.nombre} ${p.codigo} ${p.clave}`).includes(consulta)) : todosCandidatos

  const body = () => {
    if (error && !friends) return <p className={f.error} role="alert">{error}</p>
    if (!friends) {
      return (
        <p className={f.loading}>
          <LoaderCircle size={16} className={f.spin} aria-hidden="true" /> {t('Cargando…')}
        </p>
      )
    }
    if (!dueno) {
      return (
        <div className={d.content}>
          <p className={f.hint}>{t('{name} te invitó a esta pizarra.', { name: nombreDe(pizarra.dueno) })}</p>
          <dl className={d.facts}>
            <dt>{t('Tu permiso')}</dt>
            <dd>{pizarra.permiso === 'ver' ? t('Solo ver') : t('Colaborar')}</dd>
          </dl>
          <button
            type="button"
            className={f.primary}
            disabled={!!busy}
            onClick={() => (confirmSalir ? void run('salir', () => api!.pizarrasAct(pizarra.id, 'salir')).then(onClose) : setConfirmSalir(true))}
          >
            {confirmSalir ? t('Pulsa otra vez para salir') : t('Salir de la pizarra')}
          </button>
          {note && (
            <p className={cx(f.note, !note.ok && f.noteError)} role="status">
              {note.text}
            </p>
          )}
        </div>
      )
    }
    return (
      <div className={d.content}>
        <div className={m.pestanas} role="tablist">
          {([['invitar', t('Invitar')], ['acceso', t('Acceso')]] as const).map(([id, texto]) => (
            <button key={id} type="button" role="tab" aria-selected={pestana === id} className={cx(m.pestana, pestana === id && m.pestanaOn)} onClick={() => setPestana(id)}>
              {texto}
            </button>
          ))}
        </div>

        {pestana === 'invitar' ? (
          <>
            <label className={m.buscador}>
              <Search size={16} aria-hidden="true" />
              <input value={q} placeholder={t('Escribe el nombre o el ID de un colaborador')} aria-label={t('Escribe el nombre o el ID de un colaborador')} onChange={(e) => setQ(e.target.value)} />
            </label>
            <section className={f.group}>
              <h3>{t('Tus colaboradores')}</h3>
              {candidatos.length === 0 && (
                <p className={f.hint}>
                  {todosCandidatos.length
                    ? t('Ningún colaborador coincide con eso.')
                    : friends.amigos.length
                      ? t('Ya están todos tus colaboradores.')
                      : t('Todavía no tienes colaboradores en kywai. Añade a alguien en Colaboradores para compartir.')}
                </p>
              )}
              {candidatos.map((p: FriendPerson) => (
                <label key={p.clave} className={cx(f.row, d.pick, picked === p.clave && d.picked)}>
                  <input type="radio" name="invitar-a" checked={picked === p.clave} onChange={() => setPicked(p.clave)} />
                  <Face clave={p.clave} />
                  <span className={f.who}>
                    <strong>{p.nombre || p.codigo}</strong>
                    {p.nombre && <small>{p.codigo}</small>}
                  </span>
                </label>
              ))}
            </section>

            {todosCandidatos.length > 0 && (
              <div className={d.actions}>
                <select className={d.select} aria-label={t('Permiso')} value={permiso} onChange={(e) => setPermiso(e.target.value as PizarraPermiso)}>
                  {PIZARRA_PERMISOS.map((p) => (
                    <option key={p} value={p}>{p === 'ver' ? t('Solo ver') : t('Colaborar')}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className={f.primary}
                  disabled={!picked || !!busy}
                  onClick={() => {
                    if (!picked) return
                    // El amigo entra cuando acepte su invitación; sus agentes usarán la pizarra con el mismo permiso.
                    void run('inv', () => api!.pizarrasInvite(pizarra.id, picked, permiso))
                  }}
                >
                  <Share2 size={15} aria-hidden="true" /> {t('Invitar')}
                </button>
              </div>
            )}
            <p className={m.nota}>{t('Con «Colaborar», esa persona y sus agentes pueden editar la pizarra; con «Solo ver», solo pueden mirarla. Tus agentes ya están en todas tus pizarras.')}</p>
          </>
        ) : (
          <section className={f.group}>
            <h3>{t('Acceso a la pizarra')}</h3>
            <div className={f.row}>
              <Face clave={pizarra.dueno.clave} />
              <span className={f.who}>
                <strong>{t('{name} (tú)', { name: nombreDe(pizarra.dueno) })}</strong>
              </span>
              <span className={m.propietario}>{t('Propietario')}</span>
            </div>
            {miembros.length === 0 && <p className={f.hint}>{t('Todavía no hay nadie. Invita a un colaborador abajo.')}</p>}
            {miembros.map((x) => (
              <div key={x.clave} className={f.row}>
                <Face clave={x.clave} />
                <span className={f.who}>
                  <strong>{nombreDe(x)}</strong>
                  <small className={f.status}>{x.estado === 'invitado' ? t('Invitación enviada') : t('Dentro')}</small>
                </span>
                <select
                  className={d.select}
                  aria-label={t('Permiso de {name}', { name: nombreDe(x) })}
                  value={x.permiso}
                  disabled={!!busy}
                  onChange={(e) => void run('perm' + x.clave, () => api!.pizarrasSetPermiso(pizarra.id, x.codigo, e.target.value as PizarraPermiso))}
                >
                  {PIZARRA_PERMISOS.map((p) => (
                    <option key={p} value={p}>{p === 'ver' ? t('Solo ver') : t('Colaborar')}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className={f.ghost}
                  title={t('Quitar de la pizarra')}
                  aria-label={t('Quitar a {name} de la pizarra', { name: nombreDe(x) })}
                  disabled={!!busy}
                  onClick={() => void run('rm' + x.clave, () => api!.pizarrasRemove(pizarra.id, x.codigo))}
                >
                  <UserMinus size={14} aria-hidden="true" />
                </button>
              </div>
            ))}
          </section>
        )}

        {note && (
          <p className={cx(f.note, !note.ok && f.noteError)} role="status">
            {note.text}
          </p>
        )}
      </div>
    )
  }

  return toBody(
    <div className={s.backdrop} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx(s.box, d.box)} role="dialog" aria-modal="true" aria-label={t('Compartir la pizarra «{name}»', { name: pizarra.nombre })}>
        <div className={f.head}>
          <Share2 size={18} aria-hidden="true" className={f.headIcon} />
          <h2 className={f.title}>{t('Compartir la pizarra «{name}»', { name: pizarra.nombre })}</h2>
          <button type="button" className={cx(f.icon, f.close)} onClick={onClose} aria-label={t('Cerrar')}>
            <X size={17} />
          </button>
        </div>
        {body()}
      </div>
    </div>
  )
}
