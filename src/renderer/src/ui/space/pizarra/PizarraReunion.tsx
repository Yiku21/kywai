// Herramientas para dirigir una reunión en la pizarra, como las de Miro: «Traer a todos» (los demás ven lo
// mismo que tú mientras dure), ocultar los cursores y la sesión de votación con votos limitados y tiempo.
import { useEffect, useState } from 'react'
import { Eye, EyeOff, Mic, Minus, Plus, Users, Video, Vote, X } from 'lucide-react'
import type { PizarraItem, PizarraVoto } from '@shared/pizarraItems'
import { tipoVotoSesion, type PizarraReunion, type PizarraVotacion } from '@/lib/pizarraDoc'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { mmss } from './PizarraCronometro'
import s from './PizarraView.module.css'

/** Cuántos votos de la sesión ha gastado `uid`. */
export function votosGastados(votos: PizarraVoto[], v: PizarraVotacion, uid: string): number {
  const tipo = tipoVotoSesion(v.id)
  return votos.filter((x) => x.tipo === tipo && x.uid === uid).length
}

/** Los objetos votados en la sesión, de más a menos votos. */
export function resultadosVotacion(votos: PizarraVoto[], v: PizarraVotacion): Array<{ objeto: string; n: number }> {
  const tipo = tipoVotoSesion(v.id)
  const cuenta = new Map<string, number>()
  for (const x of votos) if (x.tipo === tipo) cuenta.set(x.objeto, (cuenta.get(x.objeto) ?? 0) + 1)
  return [...cuenta.entries()].map(([objeto, n]) => ({ objeto, n })).sort((a, b) => b.n - a.n)
}

/** ¿Se puede votar ahora? (sesión en marcha y con tiempo). */
export function votacionAbierta(v: PizarraVotacion | null, ahora: number): boolean {
  return !!v && !v.terminada && (v.fin === null || v.fin > ahora)
}

/** Un resumen corto de un objeto para la lista de resultados. */
export function resumenItem(it: PizarraItem | undefined): string {
  if (!it) return t('Un objeto borrado')
  const txt = it.data.texto ?? it.data.titulo
  if (typeof txt === 'string' && txt.trim()) return txt.replace(/[#*_`>]/g, '').trim().slice(0, 60)
  return t('Un objeto sin texto')
}

/** El menú de reunión (el botón de la barra de herramientas). */
export function MenuReunion({ reunion, soyLider, cursores, puedeEditar, alTraer, alCursores, alVotar, alTalktrack, grabando }: {
  reunion: PizarraReunion | null
  soyLider: boolean
  cursores: boolean
  puedeEditar: boolean
  alTraer: (si: boolean) => void
  alCursores: () => void
  alVotar: (porPersona: number, minutos: number | null) => void
  /** Empieza a grabar un Talktrack (con la cámara o solo la voz). */
  alTalktrack?: (conCamara: boolean) => void
  grabando?: boolean
}) {
  const [por, setPor] = useState(3)
  const [min, setMin] = useState<number | null>(5)
  return (
    <div className={s.menuReunion} role="dialog" aria-label={t('Reunión')}>
      <strong className={s.listaMarcosTit}>{t('Reunión')}</strong>
      <button type="button" className={s.filaReunion} onClick={() => alTraer(!soyLider)} disabled={!!reunion && !soyLider}>
        <Users size={15} aria-hidden="true" />
        <span>{soyLider ? t('Dejar de traer a todos') : t('Traer a todos a mi vista')}</span>
      </button>
      <button type="button" className={s.filaReunion} onClick={alCursores} aria-pressed={!cursores}>
        {cursores ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
        <span>{cursores ? t('Ocultar los cursores') : t('Ver los cursores')}</span>
      </button>
      {puedeEditar && alTalktrack && (
        <>
          <span className={s.sepV} aria-hidden="true" />
          <strong className={s.listaMarcosTit}>{t('Talktrack')}</strong>
          <button type="button" className={s.filaReunion} onClick={() => alTalktrack(true)} disabled={grabando}>
            <Video size={15} aria-hidden="true" />
            <span>{t('Grabar con cámara y voz')}</span>
          </button>
          <button type="button" className={s.filaReunion} onClick={() => alTalktrack(false)} disabled={grabando}>
            <Mic size={15} aria-hidden="true" />
            <span>{t('Grabar solo la voz')}</span>
          </button>
        </>
      )}
      {puedeEditar && (
        <>
          <span className={s.sepV} aria-hidden="true" />
          <strong className={s.listaMarcosTit}>{t('Votación')}</strong>
          <div className={s.filaVotos}>
            <span>{t('Votos por persona')}</span>
            <button type="button" className={s.btnSel} onClick={() => setPor((n) => Math.max(1, n - 1))} aria-label={t('Menos votos')}><Minus size={13} aria-hidden="true" /></button>
            <span className={s.numVotos}>{por}</span>
            <button type="button" className={s.btnSel} onClick={() => setPor((n) => Math.min(20, n + 1))} aria-label={t('Más votos')}><Plus size={13} aria-hidden="true" /></button>
          </div>
          <div className={s.filaVotos}>
            <span>{t('Tiempo')}</span>
            {[null, 3, 5, 10].map((m) => (
              <button key={String(m)} type="button" className={cx(s.chipVotos, min === m && s.chipVotosOn)} onClick={() => setMin(m)}>
                {m === null ? t('Sin límite') : t('{n} min', { n: m })}
              </button>
            ))}
          </div>
          <button type="button" className={s.vaciaPrimario} onClick={() => alVotar(por, min)}>
            <Vote size={15} aria-hidden="true" /> {t('Empezar la votación')}
          </button>
        </>
      )}
    </div>
  )
}

/** El aviso de arriba mientras alguien trae a todos. */
export function AvisoReunion({ reunion, soyLider, siguiendo, alParar, alDejar, alVolver }: {
  reunion: PizarraReunion
  soyLider: boolean
  siguiendo: boolean
  alParar: () => void
  alDejar: () => void
  alVolver: () => void
}) {
  return (
    <div className={s.avisoReunion} role="status">
      <Users size={14} aria-hidden="true" />
      {soyLider ? (
        <>
          <span>{t('Todos ven lo mismo que tú')}</span>
          <button type="button" className={s.botonEntradaMini} onClick={alParar}>{t('Parar')}</button>
        </>
      ) : siguiendo ? (
        <>
          <span>{t('Sigues a {name}', { name: reunion.nombre || t('Alguien') })}</span>
          <button type="button" className={s.botonEntradaMini} onClick={alDejar}>{t('Dejar de seguir')}</button>
        </>
      ) : (
        <>
          <span>{t('{name} está guiando la reunión', { name: reunion.nombre || t('Alguien') })}</span>
          <button type="button" className={s.botonEntradaMini} onClick={alVolver}>{t('Seguir')}</button>
        </>
      )}
    </div>
  )
}

/** La barra de la votación en marcha: votos que te quedan, tiempo y (quien la empezó) terminar. */
export function BarraVotacion({ v, quedan, puedoTerminar, alTerminar }: {
  v: PizarraVotacion
  quedan: number
  puedoTerminar: boolean
  alTerminar: () => void
}) {
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => {
    if (v.fin === null) return
    const id = window.setInterval(() => setAhora(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [v.fin])
  return (
    <div className={cx(s.avisoReunion, s.barraVotacion)} role="status">
      <Vote size={15} aria-hidden="true" />
      <span>{t('Votación: te quedan {n} de {total}', { n: quedan, total: v.porPersona })}</span>
      {v.fin !== null && <span className={s.cronometroNum}>{mmss(Math.max(0, v.fin - ahora))}</span>}
      <span className={s.ayudaVotacion}>{t('Pulsa + en lo que quieras votar')}</span>
      {puedoTerminar && <button type="button" className={s.botonEntradaMini} onClick={alTerminar}>{t('Terminar')}</button>}
    </div>
  )
}

/** El botón de votar que sale sobre cada objeto durante la votación. */
export function VotoSesion({ mios, quedan, alSumar, alQuitar }: { mios: number; quedan: number; alSumar: () => void; alQuitar: () => void }) {
  return (
    <div className={s.votoSesion} onPointerDown={(e) => e.stopPropagation()}>
      {mios > 0 && (
        <button type="button" onClick={alQuitar} aria-label={t('Quitar un voto')}>
          <Minus size={12} aria-hidden="true" />
        </button>
      )}
      {mios > 0 && <span>{mios}</span>}
      <button type="button" onClick={alSumar} disabled={quedan <= 0} aria-label={t('Votar')}>
        <Plus size={12} aria-hidden="true" />
      </button>
    </div>
  )
}

/** Los resultados al terminar: lo más votado arriba; pulsar uno lo enseña. */
export function ResultadosVotacion({ filas, items, puedoCerrar, alIr, alCerrar, alOcultar }: {
  filas: Array<{ objeto: string; n: number }>
  items: PizarraItem[]
  puedoCerrar: boolean
  alIr: (id: string) => void
  alCerrar: () => void
  alOcultar: () => void
}) {
  return (
    <div className={s.resultadosVotacion} role="dialog" aria-label={t('Resultados de la votación')}>
      <div className={s.resultadosCab}>
        <strong>{t('Resultados de la votación')}</strong>
        <button type="button" className={s.btnSel} onClick={alOcultar} aria-label={t('Cerrar')}><X size={14} aria-hidden="true" /></button>
      </div>
      {filas.length === 0 && <p className={s.listaMarcosVacia}>{t('Nadie votó.')}</p>}
      <ol className={s.listaResultados}>
        {filas.map((f) => (
          <li key={f.objeto}>
            <button type="button" onClick={() => alIr(f.objeto)}>
              <span className={s.resultadoTexto}>{resumenItem(items.find((i) => i.id === f.objeto))}</span>
              <span className={s.resultadoN}>{t('{n} votos', { n: f.n })}</span>
            </button>
          </li>
        ))}
      </ol>
      {puedoCerrar && <button type="button" className={s.vaciaSecundario} onClick={alCerrar}>{t('Cerrar y borrar los votos')}</button>}
    </div>
  )
}
