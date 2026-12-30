import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioLines, Download, LoaderCircle, Mic, NotebookPen, Pencil, Play, RefreshCw, Trash2, TriangleAlert } from 'lucide-react'
import { PALABRAS_RESUMEN, duracion, formatoHora, porDias, tituloGrabacion, tramoDudoso, type Grabacion, type GrabacionDetalle } from '@shared/grabaciones'
import { MAX_NOMBRE_VOZ, limpiarNombreVoz } from '@shared/vocesConocidas'
import { api } from '@/lib/api'
import { locale, t } from '@/lib/i18n'
import { MarkdownView } from '../common/MarkdownView'
import u from '../common/ui.module.css'
import { cx, errorText } from '../common/util'
import { ReproductorGrabacion } from './ReproductorGrabacion'
import { TonoSelector } from './RemolinoPortada'
import r from './RemolinoPortada.module.css'
import s from './Grabaciones.module.css'

const nombreDe = (g: Grabacion): string => (!g.nombre && g.estado === 'grabando' ? t('Grabando ahora') : tituloGrabacion(g))
const horaDe = (g: Grabacion): string => new Date(g.inicio).toLocaleTimeString(locale(), formatoHora())
/** Con su palabra delante: «0:20 · 0:02» no dejaba claro cuál era la hora y cuál la duración. */
const duraDe = (g: Grabacion): string => t('Dura {time}', { time: duracion(g.segundos) })

export function nombreDelDia(dia: number, ahora = Date.now()): string {
  const hoy = new Date(ahora).setHours(0, 0, 0, 0)
  const ayer = new Date(hoy)
  ayer.setDate(ayer.getDate() - 1)
  if (dia === hoy) return t('Hoy')
  if (dia === ayer.getTime()) return t('Ayer')
  const otroAnio = new Date(dia).getFullYear() !== new Date(ahora).getFullYear()
  return new Date(dia).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', ...(otroAnio ? { year: 'numeric' } : {}) })
}

const estadoDe = (g: Grabacion): string =>
  g.estado === 'grabando' ? t('Grabando…') : g.estado === 'procesando' ? t('Preparando el texto…') : g.estado === 'error' ? t('Falta la transcripción') : ''

/** «Grabaciones» (21 dic 2026): lo que graba kywai pocket, por días y con el nombre que le pone Nia. */
export function Grabaciones() {
  const [lista, setLista] = useState<Grabacion[] | null>(null)
  const [elegida, setElegida] = useState<string | null>(null)
  const [fallo, setFallo] = useState('')
  const detalle = useRef<HTMLElement>(null)

  const cargar = useCallback(async () => {
    try {
      setLista((await api?.grabaciones?.()) ?? [])
      setFallo('')
    } catch (e) {
      setFallo(errorText(e))
    }
  }, [])
  useEffect(() => {
    void cargar()
    return api?.onEvent((e) => {
      if (e.kind === 'grabaciones.updated') void cargar()
    })
  }, [cargar])

  const actual = lista?.find((g) => g.id === elegida) ?? lista?.[0]
  const elegir = (id: string): void => {
    setElegida(id)
    // En una pantalla estrecha el detalle queda debajo de la lista.
    if (window.matchMedia?.('(max-width: 1000px)').matches) requestAnimationFrame(() => detalle.current?.scrollIntoView({ block: 'start' }))
  }

  return (
    <div className={r.hoja}>
      <TonoSelector />
      <div className={cx(r.calendario, s.hoja)}>
        <header className={r.calCabeza}>
          <AudioLines size={40} strokeWidth={1.6} aria-hidden="true" className={r.calIcono} />
          <span>
            <h2 className={r.calTituloGrande}>{t('Grabaciones')}</h2>
            <p className={r.iniSub}>{t('Lo que graba kywai pocket: el audio, todo lo que se habló y el resumen de Nia.')}</p>
          </span>
        </header>
        {fallo && (
          <p className={s.aviso} role="alert">
            <TriangleAlert size={16} aria-hidden="true" />
            {fallo}
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void cargar()}>
              {t('Reintentar')}
            </button>
          </p>
        )}
        {lista?.length === 0 && !fallo && <Vacio />}
        {actual && (
          <>
            <nav className={cx(r.calTarjeta, s.lista)} aria-label={t('Grabaciones por días')}>
              {porDias(lista!).map(({ dia, grabaciones }) => (
                <section key={dia} className={s.dia}>
                  <h3 className={s.diaTitulo}>{nombreDelDia(dia)}</h3>
                  {grabaciones.map((g) => (
                    <button key={g.id} type="button" className={cx(r.calProx, s.fila)} aria-current={g.id === actual.id ? 'true' : undefined} onClick={() => elegir(g.id)}>
                      {g.tipo === 'nota' ? <NotebookPen size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
                      <span>
                        <span className={s.filaNombre}>{nombreDe(g)}</span>
                        <span className={s.filaDatos}>
                          {horaDe(g)} · {duraDe(g)}
                          {estadoDe(g) && <span className={cx(g.estado !== 'procesando' && s.vivo)}> · {estadoDe(g)}</span>}
                        </span>
                      </span>
                    </button>
                  ))}
                </section>
              ))}
            </nav>
            <section ref={detalle} className={cx(r.calTarjeta, s.detalle)} aria-label={nombreDe(actual)}>
              <Detalle key={actual.id} g={actual} />
            </section>
          </>
        )}
      </div>
    </div>
  )
}

function Vacio() {
  return (
    <section className={cx(r.calTarjeta, s.vacio)}>
      <h3 className={s.titulo}>{t('Todavía no hay grabaciones')}</h3>
      <p className={r.sub}>{t('Deja tu kywai pocket grabando en una reunión o una charla y aquí tendrás el audio, el texto y el resumen.')}</p>
      <ol>
        <li>{t('En kywai pocket, abre Nia y entra en «Audio y consumo».')}</li>
        <li>{t('Toca «Grabar» y déjalo sobre la mesa. Puedes apagar la pantalla: sigue grabando.')}</li>
        <li>{t('Para terminar, pulsa el botón de voz. Lo demás lo hace Nia.')}</li>
      </ol>
    </section>
  )
}

function Detalle({ g }: { g: Grabacion }) {
  const [datos, setDatos] = useState<GrabacionDetalle | null>(null)
  const [url, setUrl] = useState('')
  const [nombre, setNombre] = useState<string | null>(null)
  const [fallo, setFallo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [voz, setVoz] = useState<number | null>(null)
  const audio = useRef<HTMLAudioElement>(null)

  // La lista se renueva con cada cambio (`g` nuevo): entonces se vuelve a pedir el texto.
  useEffect(() => {
    let vivo = true
    api?.grabacion?.(g.id).then(
      (d) => vivo && setDatos(d),
      (e) => vivo && setFallo(errorText(e))
    )
    return () => {
      vivo = false
    }
  }, [g])

  const ruta = g.audio ? `${g.carpeta}/${g.audio}` : ''
  useEffect(() => {
    let vivo = true
    setUrl('')
    if (ruta) api?.readArtifact(g.projectId, ruta).then((x) => vivo && setUrl(x.url ?? ''), (e) => vivo && setFallo(errorText(e)))
    return () => {
      vivo = false
    }
  }, [g.projectId, ruta])

  const hacer = async (fn: () => Promise<unknown> | undefined): Promise<void> => {
    setOcupado(true)
    setFallo('')
    try {
      await fn()
    } catch (e) {
      setFallo(errorText(e))
    } finally {
      setOcupado(false)
    }
  }
  const guardarNombre = (): void => {
    const nuevo = nombre?.trim()
    setNombre(null)
    if (nuevo && nuevo !== g.nombre) void hacer(() => api?.renombrarGrabacion?.(g.id, nuevo))
  }
  const bajar = (archivo: string): void => void hacer(() => api?.downloadFile?.(g.projectId, `${g.carpeta}/${archivo}`))
  const saltar = (segundo: number): void => {
    if (!audio.current) return
    audio.current.currentTime = segundo
    void audio.current.play().catch(() => undefined)
  }

  const tramos = datos?.tramos ?? []
  const voces = datos?.voces ?? []
  const vozDe = (i: number): string => voces[i]?.nombre || t('Persona {n}', { n: i + 1 })
  const guardarVoz = (i: number, quien: string, recordar: boolean): void =>
    void hacer(async () => {
      try {
        const d = await api?.nombrarVozGrabacion?.(g.id, i, quien, recordar)
        if (d) setDatos(d)
      } finally {
        setVoz(null)
      }
    })
  const palabras = tramos.reduce((n, x) => n + x.texto.split(' ').length, 0)
  const sinResumen = g.estado === 'lista' && !g.resumida && palabras >= PALABRAS_RESUMEN
  return (
    <>
      <header className={s.cabeza}>
        <div>
          {nombre === null ? (
            <h3 className={s.nombre}>{nombreDe(g)}</h3>
          ) : (
            <input
              className={s.campo}
              value={nombre}
              maxLength={80}
              autoFocus
              aria-label={t('Nombre de la grabación')}
              onChange={(e) => setNombre(e.target.value)}
              onBlur={guardarNombre}
              onKeyDown={(e) => {
                if (e.key === 'Enter') guardarNombre()
                if (e.key === 'Escape') setNombre(null)
              }}
            />
          )}
          <p className={s.filaDatos}>
            {new Date(g.inicio).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {horaDe(g)} · {duraDe(g)}
          </p>
        </div>
        <button type="button" className={u.iconBtn} aria-label={t('Cambiar el nombre')} title={t('Cambiar el nombre')} disabled={ocupado} onClick={() => setNombre(g.nombre)}>
          <Pencil size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={u.iconBtn}
          aria-label={t('Borrar la grabación')}
          title={t('Borrar la grabación')}
          disabled={ocupado}
          onClick={() => {
            if (window.confirm(t('¿Borrar «{name}»? Se borran el audio, la transcripción y el resumen.', { name: nombreDe(g) }))) void hacer(() => api?.borrarGrabacion?.(g.id))
          }}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </header>

      {fallo && (
        <p className={s.aviso} role="alert">
          <TriangleAlert size={16} aria-hidden="true" />
          {fallo}
        </p>
      )}
      {g.estado === 'grabando' && (
        <p className={s.aviso} role="status">
          <Mic size={16} aria-hidden="true" className={s.vivo} />
          {t('kywai pocket está grabando. El texto va apareciendo aquí; el audio y el resumen, al terminar.')}
        </p>
      )}
      {g.estado === 'procesando' && (
        <p className={s.aviso} role="status">
          <LoaderCircle size={16} aria-hidden="true" className={u.spin} />
          {t('Nia está terminando de pasar el audio a texto y de preparar el resumen. Puede tardar unos minutos.')}
        </p>
      )}
      {g.incompleta && (
        <p className={s.aviso}>
          <TriangleAlert size={16} aria-hidden="true" />
          {t('Se cortó antes de terminar (sin batería o sin internet). Está todo lo que llegó.')}
        </p>
      )}
      {g.estado === 'error' && (
        <p className={s.aviso} role="alert">
          <TriangleAlert size={16} aria-hidden="true" />
          {t('No se pudo pasar todo el audio a texto. El audio está guardado.')} {g.error}
        </p>
      )}

      {url && <ReproductorGrabacion key={url} url={url} nombre={nombreDe(g)} segundos={g.segundos} audio={audio} />}
      <div className={s.botones}>
        {(g.estado === 'error' || sinResumen) && (
          <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={ocupado} onClick={() => void hacer(() => api?.reintentarGrabacion?.(g.id))}>
            <RefreshCw size={16} aria-hidden="true" />
            {g.estado === 'error' ? t('Reintentar') : t('Hacer el resumen')}
          </button>
        )}
        {api?.downloadFile && g.audio && (
          <button type="button" className={u.btn} onClick={() => bajar(g.audio!)}>
            <Download size={16} aria-hidden="true" />
            {t('Bajar el audio')}
          </button>
        )}
        {api?.downloadFile && g.estado === 'lista' && tramos.length > 0 && (
          <button type="button" className={u.btn} onClick={() => bajar('transcripcion.md')}>
            <Download size={16} aria-hidden="true" />
            {t('Bajar la transcripción')}
          </button>
        )}
        {api?.downloadFile && g.estado === 'lista' && g.resumida && (
          <button type="button" className={u.btn} onClick={() => bajar('resumen.md')}>
            <Download size={16} aria-hidden="true" />
            {t('Bajar el resumen')}
          </button>
        )}
      </div>

      {datos?.resumen && (
        <section>
          <h4 className={s.titulo}>{t('Resumen de Nia')}</h4>
          <MarkdownView text={datos.resumen} />
        </section>
      )}
      {voces.length > 0 && (
        <section>
          <h4 className={s.titulo}>{t('Quién habla')}</h4>
          <div className={s.voces}>
            {voces.map((v, i) => (
              <button key={i} type="button" className={s.voz} aria-expanded={voz === i} disabled={ocupado} onClick={() => setVoz(voz === i ? null : i)}>
                <span className={s.vozNombre}>{vozDe(i)}</span>
                <span className={s.filaDatos}>{duracion(v.segundos)}</span>
                <Pencil size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
          {voz !== null && voces[voz] && (
            <NombreVoz
              key={voz}
              antes={voces[voz].nombre}
              quien={vozDe(voz)}
              ocupado={ocupado}
              oir={url ? () => saltar(tramos.find((x) => x.voz === voz)?.s ?? 0) : undefined}
              guardar={(nombre, recordar) => guardarVoz(voz, nombre, recordar)}
            />
          )}
        </section>
      )}
      {tramos.length > 0 && (
        <section>
          <h4 className={s.titulo}>{t('Transcripción completa')}</h4>
          {datos?.dudosa && (
            <p className={cx(s.aviso, s.dudosa)}>
              <TriangleAlert size={16} aria-hidden="true" />
              {t('No se oyó bien: este texto puede tener palabras equivocadas. Escucha el audio para estar seguro.')}
            </p>
          )}
          <ol className={s.tramos}>
            {tramos.map((x, i) => (
              <li key={i}>
                <button type="button" className={s.hora} disabled={!url} aria-label={t('Oír desde {time}', { time: duracion(x.s) })} onClick={() => saltar(x.s)}>
                  {duracion(x.s)}
                </button>
                <span className={cx((datos?.dudosa || tramoDudoso(x)) && s.dudoso)}>
                  {tramoDudoso(x) && <span className={s.marca}>{t('Dudoso')}</span>}
                  {x.voz !== undefined && (voces.length > 1 || voces[x.voz]?.nombre) && <strong className={s.quien}>{vozDe(x.voz)}</strong>}
                  {x.texto}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {g.estado === 'lista' && datos && tramos.length === 0 && <p className={s.aviso}>{t('No se oyó hablar a nadie en esta grabación.')}</p>}
    </>
  )
}

/** Decir quién es una voz: solo en esta grabación o para reconocerla siempre. */
function NombreVoz({ antes, quien, ocupado, oir, guardar }: { antes: string; quien: string; ocupado: boolean; oir?: () => void; guardar: (nombre: string, recordar: boolean) => void }) {
  const [nombre, setNombre] = useState(antes)
  const limpio = limpiarNombreVoz(nombre)
  return (
    <form
      className={s.ponNombre}
      onSubmit={(e) => {
        e.preventDefault()
        if (limpio) guardar(limpio, false)
      }}
    >
      <div className={s.ponFila}>
        <input className={s.campo} value={nombre} maxLength={MAX_NOMBRE_VOZ} autoFocus aria-label={t('Nombre de {quien}', { quien })} placeholder={t('¿Quién es?')} onChange={(e) => setNombre(e.target.value)} />
        {oir && (
          <button type="button" className={u.btn} onClick={oir}>
            <Play size={16} aria-hidden="true" />
            {t('Oír')}
          </button>
        )}
      </div>
      <div className={s.botones}>
        <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={ocupado || !limpio} onClick={() => guardar(limpio, true)}>
          {t('Guardar y reconocer su voz')}
        </button>
        <button type="submit" className={u.btn} disabled={ocupado || !limpio}>
          {t('Solo en esta grabación')}
        </button>
      </div>
      <p className={s.nota}>{t('Para reconocer su voz, pídele permiso antes. Queda guardada solo en tu espacio y la borras cuando quieras en Ajustes → «Personaliza a Nia».')}</p>
    </form>
  )
}
