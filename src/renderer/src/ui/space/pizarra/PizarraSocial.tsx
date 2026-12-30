// Pizarras: lo social del lienzo (como Miro): comentarios fijados con hilo, reacciones con emoji y votos.
// Solo pinta y avisa de lo que se hace; PizarraView guarda los cambios en el documento.
import { useEffect, useRef, useState } from 'react'
import { Check, MessageSquare, RotateCcw, Send, Trash2, X } from 'lucide-react'
import type { PizarraComentario, PizarraReaccion, PizarraVoto } from '@shared/pizarraItems'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import s from './PizarraSocial.module.css'

/** Los emoji con los que se reacciona. */
export const PIZARRA_EMOJIS = ['👍', '❤️', '😂', '🎉', '👀', '✅', '❌', '🔥'] as const

const COLORES = ['#207efe', '#08ba7d', '#fe7c13']
/** Un color estable por persona (de la paleta de kywai). */
export function colorDe(uid: string): string {
  let h = 0
  for (const ch of uid) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORES[h % COLORES.length]
}

const inicial = (nombre: string): string => (nombre.trim().slice(0, 1) || '?').toUpperCase()

/** Cuánto va a cada sitio: lo que se ve de un hilo se coloca dentro del lienzo sin salirse. */
function colocar(pos: { left: number; top: number }, limites: { w: number; h: number }, ancho: number, alto: number): { left: number; top: number } {
  return { left: Math.max(8, Math.min(pos.left, limites.w - ancho - 8)), top: Math.max(8, Math.min(pos.top, limites.h - alto - 8)) }
}

/** El globo de un comentario en el lienzo. */
export function PinComentario({ c, pos, nombre, abierto, alAbrir }: { c: PizarraComentario; pos: { left: number; top: number }; nombre: string; abierto: boolean; alAbrir: () => void }) {
  const n = c.respuestas.length
  return (
    <button
      type="button"
      className={cx(s.pin, abierto && s.pinOn, c.resuelto && s.pinResuelto)}
      style={{ left: pos.left, top: pos.top, background: colorDe(c.autor) }}
      title={`${nombre}: ${c.texto}`.slice(0, 120)}
      aria-label={t('Comentario de {name}', { name: nombre })}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={alAbrir}
    >
      {c.resuelto ? <Check size={13} aria-hidden="true" /> : inicial(nombre)}
      {n > 0 && <span className={s.pinN}>{n + 1}</span>}
    </button>
  )
}

interface HiloProps {
  c: PizarraComentario
  pos: { left: number; top: number }
  limites: { w: number; h: number }
  nombreDe: (uid: string) => string
  /** El dueño de la pizarra o quien escribió el comentario pueden borrarlo. */
  puedoBorrar: boolean
  /** Con permiso de solo ver se lee el hilo, pero no se contesta ni se resuelve. */
  puedoEscribir: boolean
  alResponder: (texto: string) => void
  alResolver: () => void
  alBorrar: () => void
  alCerrar: () => void
}

/** Un comentario con sus respuestas: se puede contestar, resolver (o reabrir) y borrar. */
export function HiloComentario({ c, pos, limites, nombreDe, puedoBorrar, puedoEscribir, alResponder, alResolver, alBorrar, alCerrar }: HiloProps) {
  const [texto, setTexto] = useState('')
  const lugar = colocar({ left: pos.left + 18, top: pos.top - 6 }, limites, 300, 320)
  const enviar = (): void => {
    const v = texto.trim()
    if (!v) return
    alResponder(v)
    setTexto('')
  }
  const fila = (autor: string, cuerpo: string, creado: number, clave: string) => (
    <div key={clave} className={s.msg}>
      <span className={s.msgAvatar} style={{ background: colorDe(autor) }} aria-hidden="true">{inicial(nombreDe(autor))}</span>
      <span className={s.msgCuerpo}>
        <strong>{nombreDe(autor)}</strong>
        <small>{new Date(creado).toLocaleString()}</small>
        <span className={s.msgTexto}>{cuerpo}</span>
      </span>
    </div>
  )
  return (
    <div className={s.hilo} style={lugar} role="dialog" aria-label={t('Comentario')} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
      <div className={s.hiloCab}>
        <MessageSquare size={14} aria-hidden="true" />
        <span className={s.hiloTitulo}>{c.resuelto ? t('Comentario resuelto') : t('Comentario')}</span>
        {puedoEscribir && (
          <button type="button" className={s.icono} onClick={alResolver} title={c.resuelto ? t('Reabrir') : t('Resolver')} aria-label={c.resuelto ? t('Reabrir') : t('Resolver')}>
            {c.resuelto ? <RotateCcw size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
          </button>
        )}
        {puedoBorrar && (
          <button type="button" className={cx(s.icono, s.iconoMal)} onClick={alBorrar} title={t('Borrar el comentario')} aria-label={t('Borrar el comentario')}>
            <Trash2 size={14} aria-hidden="true" />
          </button>
        )}
        <button type="button" className={s.icono} onClick={alCerrar} title={t('Cerrar')} aria-label={t('Cerrar')}>
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <div className={s.hiloCuerpo}>
        {fila(c.autor, c.texto, c.creado, 'raiz')}
        {c.respuestas.map((r, i) => fila(r.autor, r.texto, r.creado, 'r' + i))}
      </div>
      {puedoEscribir && (
      <div className={s.entrada}>
        <input
          className={s.campo}
          value={texto}
          placeholder={t('Responder…')}
          maxLength={2000}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') enviar()
            if (e.key === 'Escape') alCerrar()
          }}
        />
        <button type="button" className={s.enviar} onClick={enviar} disabled={!texto.trim()} aria-label={t('Enviar')} title={t('Enviar')}>
          <Send size={14} aria-hidden="true" />
        </button>
      </div>
      )}
    </div>
  )
}

/** El cuadro para escribir un comentario nuevo donde se hizo clic. */
export function NuevoComentario({ pos, limites, alEnviar, alCancelar }: { pos: { left: number; top: number }; limites: { w: number; h: number }; alEnviar: (texto: string) => void; alCancelar: () => void }) {
  const [texto, setTexto] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus(), [])
  const lugar = colocar({ left: pos.left + 12, top: pos.top - 6 }, limites, 300, 110)
  const enviar = (): void => {
    const v = texto.trim()
    if (v) alEnviar(v)
  }
  return (
    <div className={s.nuevo} style={lugar} role="dialog" aria-label={t('Nuevo comentario')} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
      <input
        ref={ref}
        className={s.campo}
        value={texto}
        placeholder={t('Escribe un comentario…')}
        maxLength={2000}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') enviar()
          if (e.key === 'Escape') alCancelar()
        }}
      />
      <button type="button" className={s.enviar} onClick={enviar} disabled={!texto.trim()} aria-label={t('Enviar')} title={t('Enviar')}>
        <Send size={14} aria-hidden="true" />
      </button>
      <button type="button" className={s.icono} onClick={alCancelar} aria-label={t('Cancelar')} title={t('Cancelar')}>
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  )
}

/** Las reacciones y los votos de un objeto, debajo de él: un clic en una suma o quita la tuya. */
export function Insignias({ reacciones, votos, yo, alReaccionar, alVotar, soloLectura }: { reacciones: PizarraReaccion[]; votos: PizarraVoto[]; yo: string; alReaccionar: (emoji: string) => void; alVotar: () => void; soloLectura: boolean }) {
  const porEmoji = new Map<string, { n: number; mia: boolean }>()
  for (const r of reacciones) {
    const x = porEmoji.get(r.emoji) ?? { n: 0, mia: false }
    x.n++
    if (r.uid === yo) x.mia = true
    porEmoji.set(r.emoji, x)
  }
  const miVoto = votos.some((v) => v.uid === yo)
  if (!porEmoji.size && !votos.length) return null
  return (
    <div className={s.insignias} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
      {votos.length > 0 && (
        <button type="button" className={cx(s.chip, miVoto && s.chipMio)} disabled={soloLectura} onClick={alVotar} title={t('Votos')} aria-label={t('Votos: {n}', { n: votos.length })}>
          <span className={s.punto} aria-hidden="true" />{votos.length}
        </button>
      )}
      {Array.from(porEmoji).map(([emoji, x]) => (
        <button key={emoji} type="button" className={cx(s.chip, x.mia && s.chipMio)} disabled={soloLectura} onClick={() => alReaccionar(emoji)} aria-label={`${emoji} ${x.n}`}>
          <span aria-hidden="true">{emoji}</span>{x.n}
        </button>
      ))}
    </div>
  )
}

/** La fila de emoji para reaccionar al objeto seleccionado. */
export function SelectorEmoji({ elegidos, alElegir }: { elegidos: string[]; alElegir: (emoji: string) => void }) {
  return (
    <div className={s.selectorEmoji} role="menu" aria-label={t('Reaccionar')} onPointerDown={(e) => e.stopPropagation()}>
      {PIZARRA_EMOJIS.map((e) => (
        <button key={e} type="button" role="menuitem" className={cx(s.emoji, elegidos.includes(e) && s.emojiOn)} onClick={() => alElegir(e)} aria-label={e}>
          {e}
        </button>
      ))}
    </div>
  )
}
