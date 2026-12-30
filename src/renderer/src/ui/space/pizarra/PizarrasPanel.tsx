// Pizarras (kywai Cloud): la pestaña «Pizarras» del panel del espacio. Lista las pizarras del usuario
// (las suyas y las de sus amigos), las invitaciones pendientes y crea nuevas con plantilla. Al abrir una,
// el lienzo en vivo (PizarraView) ocupa el panel, como Amigos con sus chats.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, LayoutTemplate, LoaderCircle, MoreHorizontal, Plus, Trash2, UserPlus, X } from 'lucide-react'
import type { PizarraDetalle, PizarrasState } from '@shared/pizarras'
import { PIZARRA_NOMBRE_MAX } from '@shared/pizarras'
import { PIZARRA_PLANTILLAS } from '@shared/pizarraItems'
import type { FriendPerson } from '@shared/friends'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { useCowork } from '@/store/cowork'
import { useEscape } from '../../common/hooks'
import { Popover } from '../../common/Popover'
import { cx, errorText, plural } from '../../common/util'
import { blobatar } from '@/lib/blobatar/blob'
import { animarCara } from '@/lib/caraViva'
import { PizarraShareDialog } from './PizarraShareDialog'
import { PizarraView } from './PizarraView'
import { EscenaViva, PortadaPizarra } from './PizarrasVitrina'
import p from './PizarrasPanel.module.css'
import f from '../../sidebar/FriendsDialog.module.css'
import { CaraSvg } from '@/lib/CaraSvg'
import { SeDibuja } from '../../common/SeDibuja'

/** El color del cursor de presencia: una paleta sin morado (regla de kywai), estable por uid. */
const COLORES_CURSOR = ['#207efe', '#08ba7d', '#fe7c13', '#0ea5e9', '#f59e0b', '#e11d48']
export function colorPresencia(uid: string): string {
  let h = 0
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0
  return COLORES_CURSOR[h % COLORES_CURSOR.length]
}

function Face({ clave, size = 30 }: { clave: string; size?: number }) {
  const svg = animarCara(blobatar(clave, { background: 'circle', title: '' }))
  return <CaraSvg className={f.face} svg={svg} style={{ width: size, height: size }} />
}

/** Lo que hace falta para montar el lienzo: el detalle del portal (url en vivo y token) y quién soy. */
async function cargarApertura(id: string, uid: string): Promise<{ detalle: PizarraDetalle; yo: { uid: string; nombre: string; color: string } }> {
  const a = api!
  const detalle = await a.pizarrasDetail(id)
  let nombre = t('Tú')
  let clave = uid
  try {
    const fr = await a.friendsState()
    const yo: FriendPerson | undefined = fr.yo
    if (yo) {
      nombre = yo.nombre || yo.codigo
      clave = yo.clave
    }
  } catch {
    /* sin amigos no hay nombre: se usa el uid */
  }
  return { detalle, yo: { uid, nombre, color: colorPresencia(clave) } }
}

/** El lienzo en vivo de una pizarra abierta, dentro del panel. */
function PizarraAbierta({ id, uid, onVolver, alRenombrar }: { id: string; uid: string; onVolver: () => void; alRenombrar: (n: string) => Promise<void> }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof cargarApertura>> | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    setData(null)
    setError(null)
    cargarApertura(id, uid)
      .then((d) => vivo && setData(d))
      .catch((e) => vivo && setError(errorText(e)))
    return () => {
      vivo = false
    }
  }, [id, uid])
  if (error) {
    return (
      <div className={p.vacio}>
        <p className={f.error} role="alert">{error}</p>
        <button type="button" className={f.primary} onClick={onVolver}>{t('Volver a la lista de pizarras')}</button>
      </div>
    )
  }
  if (!data) {
    return (
      <SeDibuja forma="pizarra" label={t('Abriendo la pizarra…')} />
    )
  }
  return (
    <PizarraView
      pizarra={{
        id: data.detalle.id,
        nombre: data.detalle.nombre,
        colab: data.detalle.colab,
        acceso: data.detalle.acceso,
        permiso: data.detalle.permiso,
        soy: data.detalle.soy,
        plantilla: data.detalle.plantilla
      }}
      yo={data.yo}
      onVolver={onVolver}
      onCompartir={data.detalle.soy === 'dueno' ? () => useCowork.setState({ pizarraCompartirId: id }) : undefined}
      onRenombrar={data.detalle.soy === 'dueno' ? (n) => void alRenombrar(n) : undefined}
      onRenovar={async () => {
        const d = await api!.pizarrasDetail(id)
        return { colab: d.colab, acceso: d.acceso }
      }}
    />
  )
}

/** Crear una pizarra: nombre y plantilla (lo dibuja el lienzo al abrirse por primera vez). */
function CrearPizarra({ alCerrar, alCreada, ocupado }: { alCerrar: () => void; alCreada: (id: string) => void; ocupado: boolean }) {
  const [nombre, setNombre] = useState('')
  const [plantilla, setPlantilla] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEscape(true, alCerrar)
  useEffect(() => input.current?.focus(), [])
  const crear = async (): Promise<void> => {
    const n = nombre.trim()
    if (!n) {
      setError(t('Ponle un nombre a la pizarra'))
      return
    }
    setBusy(true)
    try {
      const r = await api!.pizarrasCreate(n, plantilla)
      if (!r.ok || !r.id) throw new Error(r.aviso || t('No se pudo crear la pizarra'))
      alCreada(r.id)
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  return (
    <div className={p.crear} role="dialog" aria-modal="true" aria-label={t('Nueva pizarra')}>
      <div className={p.crearCab}>
        <h3>{t('Nueva pizarra')}</h3>
        <button type="button" className={f.ghost} onClick={alCerrar} aria-label={t('Cerrar')}>
          <X size={15} aria-hidden="true" />
        </button>
      </div>
      <input
        ref={input}
        className={p.crearInput}
        value={nombre}
        placeholder={t('Nombre de la pizarra')}
        maxLength={PIZARRA_NOMBRE_MAX}
        onChange={(e) => setNombre(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void crear()
        }}
      />
      <div className={p.plantillas} role="radiogroup" aria-label={t('Plantilla')}>
        {PIZARRA_PLANTILLAS.map((pl) => (
          <button
            key={pl.id || 'vacia'}
            type="button"
            role="radio"
            aria-checked={plantilla === pl.id}
            className={cx(p.plantilla, plantilla === pl.id && p.plantillaOn)}
            onClick={() => setPlantilla(pl.id)}
          >
            <LayoutTemplate size={16} aria-hidden="true" />
            <span>{t(pl.nombre)}</span>
          </button>
        ))}
      </div>
      {error && <p className={f.error} role="alert">{error}</p>}
      <div className={p.crearPie}>
        <button type="button" className={f.ghost} onClick={alCerrar} disabled={busy || ocupado}>
          {t('Cancelar')}
        </button>
        <button type="button" className={f.primary} onClick={() => void crear()} disabled={busy || ocupado || !nombre.trim()}>
          {busy ? <LoaderCircle size={15} className={f.spin} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />} {t('Crear la pizarra')}
        </button>
      </div>
    </div>
  )
}

const ULTIMA = 'aicowork.colabUltima'

/** La pizarra que abriste la última vez en este dispositivo (para que Colab de Remolino entre directo en ella). */
function leerUltima(): string | null {
  try {
    return localStorage.getItem(ULTIMA)
  } catch {
    return null
  }
}

/**
 * `directo` (Colab en la Interfaz Remolino, 3 dic 2026: «Colab tiene que ser la pizarra»): al entrar abre la
 * última pizarra que usaste (o la primera que tengas) en vez de la lista; «Volver» sigue llevando a la lista.
 */
export function PizarrasPanel({ directo = false }: { directo?: boolean } = {}) {
  const [state, setState] = useState<PizarrasState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ texto: string; ok: boolean } | null>(null)
  const [creando, setCreando] = useState(false)
  const [compartirId, setCompartirId] = useState<string | null>(null)
  const [menuDe, setMenuDe] = useState<string | null>(null)
  const menuRef = useRef<HTMLElement | null>(null)
  const [cerrandoId, setCerrandoId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const activa = useCowork((st) => st.pizarraActiva)
  const yaEntro = useRef(false)
  useEffect(() => {
    if (!activa) return
    try {
      localStorage.setItem(ULTIMA, activa)
    } catch {
      /* sin almacenamiento */
    }
  }, [activa])
  useEffect(() => {
    if (!directo || yaEntro.current || !state || activa) return
    yaEntro.current = true
    const mias = state.pizarras.filter((x) => x.estado !== 'invitado')
    const ultima = leerUltima()
    const elegida = mias.find((x) => x.id === ultima) ?? mias[0]
    if (elegida) useCowork.setState({ pizarraActiva: elegida.id })
  }, [directo, state, activa])

  const recargar = useCallback(async (): Promise<void> => {
    const a = api
    if (!a?.pizarrasState) return
    try {
      setState(await a.pizarrasState())
      setError(null)
    } catch (e) {
      setError(errorText(e))
    }
  }, [])

  useEffect(() => {
    void recargar()
  }, [recargar])

  useEffect(() => {
    if (!aviso) return
    const en = window.setTimeout(() => setAviso(null), 4000)
    return () => window.clearTimeout(en)
  }, [aviso])

  // El diálogo de compartir vive aquí (también desde el lienzo, por pizarraCompartirId).
  const compartirPedida = useCowork((st) => st.pizarraCompartirId)
  useEffect(() => {
    if (compartirPedida) setCompartirId(compartirPedida)
  }, [compartirPedida])

  const accion = async (fn: () => Promise<{ ok: boolean; aviso: string }>, luego?: () => void): Promise<void> => {
    setBusy(true)
    try {
      const r = await fn()
      setAviso({ texto: r.aviso, ok: r.ok })
      if (r.ok) {
        await recargar()
        luego?.()
      }
    } catch (e) {
      setAviso({ texto: errorText(e), ok: false })
    }
    setBusy(false)
  }

  const abrir = (id: string): void => {
    setMenuDe(null)
    useCowork.setState({ pizarraActiva: id })
  }

  if (activa) {
    return (
      <>
        {state?.yo ? (
          <PizarraAbierta
            id={activa}
            uid={state.yo}
            onVolver={() => useCowork.setState({ pizarraActiva: null })}
            alRenombrar={(n) => accion(() => api!.pizarrasRename(activa, n))}
          />
        ) : (
          <SeDibuja forma="pizarra" label={t('Cargando…')} />
        )}
        {compartirId && state?.pizarras.find((p) => p.id === compartirId) && (
          <PizarraShareDialog
            pizarra={state.pizarras.find((p) => p.id === compartirId)!}
            alCambiar={() => recargar()}
            onClose={() => {
              setCompartirId(null)
              useCowork.setState({ pizarraCompartirId: null })
            }}
          />
        )}
      </>
    )
  }

  if (!state) {
    return (
      <div className={p.panel} data-refract="before" data-tab-panel="">
        {error ? (
          <div className={p.vacio}>
            <p className={f.error} role="alert">{error}</p>
            <button type="button" className={f.primary} onClick={() => void recargar()}>{t('Volver a intentarlo')}</button>
          </div>
        ) : (
          <SeDibuja forma="pizarra" label={t('Cargando…')} />
        )}
      </div>
    )
  }

  if (!state.available) {
    return (
      <div className={p.panel} data-refract="before" data-tab-panel="">
        <div className={p.vacio}>
          <LayoutTemplate size={28} className={p.vacioIcono} aria-hidden="true" />
          <p>{t('kywai Colab es de kywai Cloud: entra con tu cuenta de kywai para crear pizarras y compartirlas con tus colaboradores.')}</p>
        </div>
      </div>
    )
  }

  const invitadas = state.pizarras.filter((p) => p.estado === 'invitado')
  const dentro = state.pizarras.filter((p) => p.estado === 'dentro')
  const compartir = compartirId ? state.pizarras.find((p) => p.id === compartirId) : null
  // Cuántas personas distintas hay en tus pizarras (tú incluido).
  const personas = new Set(dentro.flatMap((b) => [b.dueno.codigo, ...b.miembros.map((m) => m.codigo)])).size

  return (
    <div className={p.panel} data-refract="before" data-tab-panel="">
      <div className={cx(p.cuerpo, p.vitrina)}>
        <header className={p.heroe}>
          <div className={p.heroeTexto}>
            <span className={p.antetitulo}>kywai Colab</span>
            <h2>{t('Tus pizarras')}</h2>
            <p>{t('Pizarras compartidas con tus colaboradores, donde vuestros agentes también trabajan.')}</p>
            <div className={p.cifras}>
              <span>
                <b>
                  {state.topes.usados}
                  <small>/{state.topes.pizarras}</small>
                </b>
                <em title={t('Pizarras que te permite tu plan')}>{t('pizarras de tu plan')}</em>
              </span>
              <span>
                <b>{personas}</b>
                <em>{t('personas en tus pizarras')}</em>
              </span>
            </div>
            <button type="button" className={p.metal} onClick={() => setCreando(true)} disabled={busy}>
              <Plus size={16} aria-hidden="true" /> {t('Nueva pizarra')}
            </button>
          </div>
          <EscenaViva />
        </header>

        {invitadas.length > 0 && (
          <section className={p.invitaciones} aria-label={t('Te invitan a una pizarra')}>
            <h3 className={p.seccion}>{t('Te invitan a una pizarra')}</h3>
            {invitadas.map((b) => (
              <div key={b.id} className={cx(f.row, p.invitacion)}>
                <Face clave={b.dueno.clave} />
                <span className={f.who}>
                  <strong>{b.nombre}</strong>
                  <small>{t('de {name}', { name: b.dueno.nombre || b.dueno.codigo })}</small>
                </span>
                <button type="button" className={f.primarySmall} disabled={busy} onClick={() => void accion(() => api!.pizarrasAct(b.id, 'aceptar'), () => abrir(b.id))}>
                  <Check size={14} aria-hidden="true" /> {t('Aceptar')}
                </button>
                <button type="button" className={f.ghost} disabled={busy} onClick={() => void accion(() => api!.pizarrasAct(b.id, 'rechazar'))}>
                  <X size={14} aria-hidden="true" /> {t('Rechazar')}
                </button>
              </div>
            ))}
          </section>
        )}

        <section aria-label={t('Tus pizarras y las de tus colaboradores')}>
          <h3 className={p.seccion}>{t('Pizarras')}</h3>
          {dentro.length === 0 && !invitadas.length && (
            <p className={f.empty}>
              {t('Todavía no tienes pizarras. Crea una e invita a tus colaboradores a trabajar juntos.')}
            </p>
          )}
          <div className={p.rejilla}>
            {dentro.map((b) => (
              <div key={b.id} className={cx(p.fila, p.tarjeta)}>
                <button type="button" className={p.abrir} onClick={() => abrir(b.id)} aria-label={t('Abrir la pizarra «{name}»', { name: b.nombre })}>
                  <PortadaPizarra id={b.id} />
                  <span className={p.tarjetaPie}>
                    <span className={f.who}>
                      <strong>{b.nombre}</strong>
                      <small>
                        {b.soy === 'dueno' ? t('Tu pizarra') : t('de {name}', { name: b.dueno.nombre || b.dueno.codigo })} · {plural(b.miembros.length + 1, t('persona'), t('personas'))}
                      </small>
                    </span>
                    <span className={p.caras} aria-hidden="true">
                      {[b.dueno, ...b.miembros].slice(0, 4).map((m) => (
                        <Face key={m.codigo} clave={m.clave} size={24} />
                      ))}
                    </span>
                  </span>
                  {b.permiso === 'ver' && b.soy === 'miembro' && <span className={p.soloVer}>{t('Solo ver')}</span>}
                </button>
                {b.soy === 'dueno' && (
                  <div className={p.menuWrap}>
                    <button
                      type="button"
                      className={cx(f.ghost, p.menuBoton, menuDe === b.id && p.menuOn)}
                      aria-label={t('Más opciones de la pizarra «{name}»', { name: b.nombre })}
                      aria-haspopup="menu"
                      ref={(el) => {
                        if (menuDe === b.id && el) menuRef.current = el
                      }}
                      onClick={(e) => {
                        menuRef.current = e.currentTarget
                        setMenuDe(menuDe === b.id ? null : b.id)
                      }}
                    >
                      <MoreHorizontal size={15} aria-hidden="true" />
                    </button>
                    {menuDe === b.id && (
                      <Popover open onClose={() => setMenuDe(null)} anchorRef={menuRef} align="end" role="menu" ariaLabel={t('Opciones de la pizarra')}>
                        <button type="button" role="menuitem" className={p.menuItem} onClick={() => { setMenuDe(null); setCompartirId(b.id) }}>
                          <UserPlus size={15} aria-hidden="true" /> {t('Compartir con un colaborador')}
                        </button>
                        <button type="button" role="menuitem" className={p.menuItem} onClick={() => { setMenuDe(null); setCerrandoId(b.id) }}>
                          <Trash2 size={15} aria-hidden="true" /> {t('Cerrar la pizarra')}
                        </button>
                      </Popover>
                    )}
                  </div>
                )}
              </div>
            ))}
            <button type="button" className={p.tarjetaNueva} onClick={() => setCreando(true)} disabled={busy}>
              <span className={p.tarjetaNuevaIcono} aria-hidden="true">
                <Plus size={22} />
              </span>
              {t('Nueva pizarra')}
            </button>
          </div>
        </section>
      </div>

      {aviso && (
        <div className={cx(p.aviso, !aviso.ok && p.avisoMal)} role="status">
          {aviso.texto}
        </div>
      )}

      {creando && (
        <CrearPizarra
          ocupado={busy}
          alCerrar={() => setCreando(false)}
          alCreada={(id) => {
            setCreando(false)
            void recargar().then(() => abrir(id))
          }}
        />
      )}

      {compartir && (
        <PizarraShareDialog pizarra={compartir} alCambiar={() => recargar()} onClose={() => setCompartirId(null)} />
      )}

      {cerrandoId && (
        <div className={p.cerrar} role="alertdialog" aria-label={t('Cerrar la pizarra')}>
          <p>{t('¿Cerrar la pizarra? Se borra de la nube y de tu lista; quien esté dentro deja de verla.')}</p>
          <div className={p.crearPie}>
            <button type="button" className={f.ghost} onClick={() => setCerrandoId(null)} disabled={busy}>
              {t('Cancelar')}
            </button>
            <button
              type="button"
              className={f.danger}
              disabled={busy}
              onClick={() =>
                void accion(() => api!.pizarrasAct(cerrandoId, 'cerrar'), () => {
                  setCerrandoId(null)
                  useCowork.setState({ pizarraActiva: null })
                })
              }
            >
              {t('Cerrarla')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
