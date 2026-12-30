import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { CoworkApi } from '@shared/types'
import { t } from '../../lib/i18n'
import { useComposer, type ComposerDeliverable } from './composerStore'
import { formatBytes, layoutDrops, MAX_ATTACHMENT_BYTES, type Drop } from './dropLayout'
import s from './AttachDrops.module.css'

/** Radio de la burbuja y de su interior (en unidades del SVG, que mide 40×40). */
const R = 18
const INNER = 16

/**
 * Los adjuntos como gotas, junto a la lista de adjuntos: cada archivo cae dentro de una burbuja de cristal como una gota
 * de los colores de kywai, de tamaño según lo que pesa, y las gotas se funden como líquido. Se ve lo cargado que va el
 * mensaje sin leer números: ámbar si pesa mucho (tardará en enviarse) y rojo si algo pasa del límite y no se enviará.
 * Al enviar, las gotas suben y la burbuja se vacía.
 */
export function AttachDrops({
  api,
  files,
  deliverables,
  big = false
}: {
  api: CoworkApi | null
  files: string[]
  deliverables: ComposerDeliverable[]
  /** La burbuja grande de adjuntar: se ve aunque esté vacía y no es un elemento de la lista de adjuntos. */
  big?: boolean
}) {
  const uid = useId().replace(/:/g, '')
  const [sizes, setSizes] = useState<Record<string, number | null>>({})
  const sentNonce = useComposer((c) => c.sentNonce)

  // Lo que pesa cada archivo nuevo (una sola vez por archivo).
  useEffect(() => {
    const missing = files.filter((p) => !(p in sizes))
    if (!missing.length || !api?.fileSizes) return
    let alive = true
    api
      .fileSizes(missing)
      .then((got) => {
        if (!alive) return
        setSizes((prev) => {
          const next = { ...prev }
          missing.forEach((p, i) => (next[p] = typeof got[i] === 'number' ? got[i] : null))
          return next
        })
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [api, files]) // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo(
    () => [...files.map((p) => ({ key: p, bytes: sizes[p] ?? null })), ...deliverables.map((d) => ({ key: `d:${d.id}`, bytes: null }))],
    [files, deliverables, sizes]
  )
  const { drops, fill } = useMemo(() => layoutDrops(items, INNER), [items])

  // Al enviar: lo último que había sube y se va (una copia que dura lo que la animación).
  const last = useRef<Drop[]>([])
  const [rising, setRising] = useState<{ drops: Drop[]; nonce: number } | null>(null)
  const seenNonce = useRef(sentNonce)
  useEffect(() => {
    if (sentNonce !== seenNonce.current) {
      seenNonce.current = sentNonce
      if (last.current.length) setRising({ drops: last.current, nonce: sentNonce })
    }
  }, [sentNonce])
  useEffect(() => {
    if (!rising) return
    const id = window.setTimeout(() => setRising(null), 900)
    return () => window.clearTimeout(id)
  }, [rising])
  useEffect(() => {
    if (drops.length) last.current = drops
  }, [drops])

  const shown = drops.length ? drops : (rising?.drops ?? [])
  if (!shown.length && !big) return null
  const over = drops.some((d) => d.tooBig)
  const heavy = !over && fill >= 0.7
  const known = items.reduce((a, i) => a + (i.bytes ?? 0), 0)
  const label = over
    ? t('Algún archivo pesa más de {max}: no se enviará', { max: formatBytes(MAX_ATTACHMENT_BYTES) })
    : drops.length
      ? (known > 0 ? t('{n} archivos · {size}', { n: drops.length, size: formatBytes(known) }) : t('{n} archivos', { n: drops.length })) + (heavy ? t(' · pesa mucho: tardará en enviarse') : '')
      : rising
        ? t('Enviando…')
        : t('Sin archivos todavía')
  const isRising = !drops.length && !!rising

  const Wrap = big ? 'div' : 'li'
  return (
    <Wrap className={big ? s.wrapBig : s.wrap} title={label} aria-hidden={isRising || undefined}>
      <svg
        className={[s.bubble, big && s.big, heavy && s.heavy, over && s.over, isRising && s.rising].filter(Boolean).join(' ')}
        viewBox="-20 -20 40 40"
        width={big ? 132 : 40}
        height={big ? 132 : 40}
        role="img"
        aria-label={label}
      >
        <defs>
          <filter id={`goo${uid}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="1.4" result="b" />
            <feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7" />
          </filter>
          <clipPath id={`in${uid}`}>
            <circle r={R - 0.8} />
          </clipPath>
          <radialGradient id={`glass${uid}`} cx="40%" cy="32%" r="75%">
            <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
            <stop offset="0.7" stopColor="#fff" stopOpacity="0.03" />
            <stop offset="1" stopColor="#000" stopOpacity="0.18" />
          </radialGradient>
        </defs>
        {big && <circle className={s.tint} r={R} />}
        <circle className={s.glass} r={R} fill={`url(#glass${uid})`} />
        <g clipPath={isRising ? undefined : `url(#in${uid})`}>
          <g filter={`url(#goo${uid})`} key={isRising ? `r${rising?.nonce}` : 'live'}>
            {shown.map((d, i) => (
              <g key={d.key} className={s.drop} style={{ transform: `translate(${d.x}px, ${d.y}px)`, ['--i' as string]: i }}>
                <circle className={s.blob} r={d.r} fill={d.color} />
                <circle className={s.gleam} cx={-d.r * 0.35} cy={-d.r * 0.4} r={d.r * 0.32} />
              </g>
            ))}
          </g>
          {shown
            .filter((d) => d.tooBig)
            .map((d) => (
              <circle key={`x${d.key}`} cx={d.x} cy={d.y} r={d.r} className={s.tooBig} />
            ))}
        </g>
        <ellipse className={s.shine} cx="-6" cy="-9" rx="7" ry="3" transform="rotate(-28 -6 -9)" />
        <circle className={s.rim} r={R} />
      </svg>
    </Wrap>
  )
}
