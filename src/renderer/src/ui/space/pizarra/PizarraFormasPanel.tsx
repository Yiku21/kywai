// La biblioteca de formas de kywai Colab, como la de Miro: buscador, formas básicas, diagrama de flujo, bocadillos e iconos.
// Elegir una la pone en el centro de la vista (o convierte lo seleccionado en ella, si se abre desde «Convertir en»).
import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { FORMAS, GRUPOS_FORMA, normalizar, type FormaDef } from './pizarraFormas'
import { palabrasIcono, useIconos } from './PizarraIconos'
import s from './PizarraFormasPanel.module.css'

/** Lo que se elige: un tipo de siempre, una forma de la biblioteca o un icono. */
export type FormaElegida = { kind: 'rectangle' | 'ellipse' | 'triangle' | 'rhombus' } | { silueta: string } | { icono: string }

const BASICOS: Array<{ kind: 'rectangle' | 'ellipse' | 'triangle' | 'rhombus'; nombre: string; d: string }> = [
  { kind: 'rectangle', nombre: 'Rectángulo', d: 'M2 2 H98 V98 H2 Z' },
  { kind: 'ellipse', nombre: 'Elipse', d: 'M50 2 A48 48 0 1 1 50 98 A48 48 0 1 1 50 2 Z' },
  { kind: 'triangle', nombre: 'Triángulo', d: 'M50 2 L98 98 H2 Z' },
  { kind: 'rhombus', nombre: 'Rombo', d: 'M50 2 L98 50 L50 98 L2 50 Z' }
]

const MAX_ICONOS = 120

function Miniatura({ d }: { d: string }) {
  return (
    <svg viewBox="-4 -4 108 108" width="26" height="26" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

interface Props {
  alElegir: (f: FormaElegida) => void
  alCerrar?: () => void
  /** Título del panel (p. ej. «Convertir en»). */
  titulo?: string
  /** Sin iconos (al convertir, un icono no lleva texto bien). */
  sinIconos?: boolean
}

export function PizarraFormasPanel({ alElegir, alCerrar, titulo, sinIconos }: Props) {
  const [q, setQ] = useState('')
  const [cerrados, setCerrados] = useState<Record<string, boolean>>({})
  const iconos = useIconos()
  const nq = normalizar(q.trim())
  const coincide = (nombre: string, extra = ''): boolean => !nq || normalizar(`${t(nombre)} ${nombre} ${extra}`).includes(nq)
  const listaIconos = useMemo(() => {
    if (!iconos || sinIconos) return []
    const nombres = Object.keys(iconos)
    const filtrados = nq ? nombres.filter((n) => palabrasIcono(n).includes(nq) || n.toLowerCase().includes(nq.replace(/\s+/g, ''))) : nombres
    return filtrados.slice(0, MAX_ICONOS)
  }, [iconos, nq, sinIconos])
  const grupo = (id: string, nombre: string, contenido: React.ReactNode, n: number) =>
    n > 0 && (
      <section key={id} className={s.grupo}>
        <button type="button" className={s.grupoCab} onClick={() => setCerrados((c) => ({ ...c, [id]: !c[id] }))} aria-expanded={!cerrados[id]}>
          <span>{t(nombre)}</span>
          {cerrados[id] ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
        </button>
        {!cerrados[id] && <div className={s.rejilla}>{contenido}</div>}
      </section>
    )
  const boton = (key: string, nombre: string, d: string, f: FormaElegida) => (
    <button key={key} type="button" className={s.forma} onClick={() => alElegir(f)} title={t(nombre)} aria-label={t(nombre)}>
      <Miniatura d={d} />
    </button>
  )
  const deGrupo = (g: string): FormaDef[] => FORMAS.filter((f) => f.grupo === g && coincide(f.nombre, f.id))
  const basicos = BASICOS.filter((b) => coincide(b.nombre, b.kind))
  return (
    <div className={s.panel} role="dialog" aria-label={titulo ?? t('Formas')}>
      <div className={s.cab}>
        <strong>{titulo ?? t('Formas')}</strong>
        {alCerrar && (
          <button type="button" className={s.cerrar} onClick={alCerrar} aria-label={t('Cerrar')}>
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>
      <label className={s.buscar}>
        <Search size={14} aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.currentTarget.value)} placeholder={t('Buscar formas')} aria-label={t('Buscar formas')} autoFocus />
      </label>
      <div className={s.lista}>
        {GRUPOS_FORMA.map((g) => {
          const fs = deGrupo(g.id)
          const extra = g.id === 'basicas' ? basicos : []
          return grupo(
            g.id,
            g.nombre,
            <>
              {extra.map((b) => boton(b.kind, b.nombre, b.d, { kind: b.kind }))}
              {fs.map((f) => boton(f.id, f.nombre, f.d, { silueta: f.id }))}
            </>,
            fs.length + extra.length
          )
        })}
        {!sinIconos &&
          grupo(
            'iconos',
            'Iconos',
            listaIconos.map((n) => <BotonIcono key={n} nombre={n} alElegir={() => alElegir({ icono: n })} />),
            iconos ? listaIconos.length : 1
          )}
        {!sinIconos && !iconos && <p className={s.vacio}>{t('Cargando…')}</p>}
      </div>
    </div>
  )
}

function BotonIcono({ nombre, alElegir }: { nombre: string; alElegir: () => void }) {
  const iconos = useIconos()
  const Icono = iconos?.[nombre]
  return (
    <button type="button" className={cx(s.forma, s.icono)} onClick={alElegir} title={palabrasIcono(nombre)} aria-label={palabrasIcono(nombre)}>
      {Icono && <Icono size={22} aria-hidden="true" />}
    </button>
  )
}
