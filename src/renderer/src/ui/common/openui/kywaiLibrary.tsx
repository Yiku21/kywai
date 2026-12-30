// Las piezas con las que un agente puede responder en el chat en vez de solo texto (OpenUI, interfaz generativa): tarjetas,
// cifras, tablas, gráficos de barras, avisos y botones. El agente escribe un bloque ```openui con su lenguaje y el chat lo
// dibuja con estas piezas (OpenUIBlock.tsx). Lo que el agente puede usar y cómo se le explica: OPENUI_GUIDE en
// src/main/coordinatorGuide.ts; si añades o cambias una pieza aquí, cámbiala también allí (lo vigila kywaiLibrary.test.ts).
import './guard'
import { useState } from 'react'
import { createLibrary, defineComponent, useIsStreaming, useTriggerAction, action } from '@openuidev/react-lang'
import { z } from 'zod/v4'
import { cx } from '../util'
import s from './OpenUIBlock.module.css'

const tone = z.enum(['info', 'success', 'warning', 'danger'])

export const Text = defineComponent({
  name: 'Text',
  description: 'Un párrafo de texto',
  props: z.object({
    text: z.string(),
    style: z.enum(['normal', 'muted', 'strong']).optional()
  }),
  component: ({ props }) => <p className={cx(s.text, props.style === 'muted' && s.muted, props.style === 'strong' && s.strong)}>{props.text}</p>
})

export const Callout = defineComponent({
  name: 'Callout',
  description: 'Aviso destacado (info, success, warning o danger)',
  props: z.object({
    text: z.string(),
    tone: tone.optional(),
    title: z.string().optional()
  }),
  component: ({ props }) => (
    <div className={cx(s.callout, s[`tone_${props.tone ?? 'info'}`])} role="note">
      {props.title && <strong className={s.calloutTitle}>{props.title}</strong>}
      <span>{props.text}</span>
    </div>
  )
})

export const Stat = defineComponent({
  name: 'Stat',
  description: 'Una cifra con su etiqueta',
  props: z.object({
    label: z.string(),
    value: z.union([z.string(), z.number()]),
    hint: z.string().optional(),
    trend: z.enum(['up', 'down', 'flat']).optional()
  }),
  component: ({ props }) => (
    <div className={s.stat}>
      <span className={s.statLabel}>{props.label}</span>
      <span className={s.statValue}>
        {String(props.value ?? '')}
        {props.trend && <span className={cx(s.trend, s[`trend_${props.trend}`])} aria-hidden="true">{props.trend === 'up' ? '▲' : props.trend === 'down' ? '▼' : '■'}</span>}
      </span>
      {props.hint && <span className={s.statHint}>{props.hint}</span>}
    </div>
  )
})

export const Stats = defineComponent({
  name: 'Stats',
  description: 'Fila de cifras (Stat)',
  props: z.object({ items: z.array(Stat.ref) }),
  component: ({ props, renderNode }) => <div className={s.stats}>{renderNode(props.items)}</div>
})

const cell = z.union([z.string(), z.number(), z.null()])

export const Table = defineComponent({
  name: 'Table',
  description: 'Tabla: nombres de columna y filas de celdas',
  props: z.object({
    columns: z.array(z.string()),
    rows: z.array(z.array(cell))
  }),
  component: ({ props }) => (
    <div className={s.tableWrap}>
      <table className={s.table}>
        <thead>
          <tr>
            {(props.columns ?? []).map((c, i) => (
              <th key={i}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(props.rows ?? []).map((row, r) => (
            <tr key={r}>
              {(Array.isArray(row) ? row : []).map((v, i) => (
                <td key={i} className={typeof v === 'number' ? s.num : undefined}>
                  {v == null ? '' : String(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
})

/** Las barras se miden contra la mayor; los negativos o lo que no es número cuentan como 0. */
export function barWidths(values: unknown[]): number[] {
  const nums = values.map((v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0))
  const max = Math.max(0, ...nums)
  return nums.map((v) => (max > 0 ? Math.round((v / max) * 1000) / 10 : 0))
}

export const BarChart = defineComponent({
  name: 'BarChart',
  description: 'Gráfico de barras: etiquetas y valores (mismo orden)',
  props: z.object({
    labels: z.array(z.string()),
    values: z.array(z.number()),
    title: z.string().optional(),
    unit: z.string().optional()
  }),
  component: ({ props }) => {
    const labels = props.labels ?? []
    const values = props.values ?? []
    const widths = barWidths(values)
    return (
      <figure className={s.chart}>
        {props.title && <figcaption className={s.chartTitle}>{props.title}</figcaption>}
        {labels.map((label, i) => (
          <div key={i} className={s.bar}>
            <span className={s.barLabel} title={label}>{label}</span>
            <span className={s.barTrack}>
              <span className={s.barFill} style={{ width: `${widths[i] ?? 0}%` }} />
            </span>
            <span className={s.barValue}>
              {values[i] ?? ''}
              {props.unit ? ` ${props.unit}` : ''}
            </span>
          </div>
        ))}
      </figure>
    )
  }
})

export const Progress = defineComponent({
  name: 'Progress',
  description: 'Barra de progreso (value sobre max, 100 si no se dice)',
  props: z.object({
    label: z.string(),
    value: z.number(),
    max: z.number().optional()
  }),
  component: ({ props }) => {
    const max = props.max && props.max > 0 ? props.max : 100
    const pct = Math.max(0, Math.min(100, ((props.value ?? 0) / max) * 100))
    return (
      <div className={s.progress}>
        <span className={s.progressHead}>
          <span>{props.label}</span>
          <span className={s.muted}>{Math.round(pct)} %</span>
        </span>
        <span className={s.barTrack} role="progressbar" aria-label={props.label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          <span className={s.barFill} style={{ width: `${pct}%` }} />
        </span>
      </div>
    )
  }
})

export const List = defineComponent({
  name: 'List',
  description: 'Lista de puntos (numerada si ordered es true)',
  props: z.object({
    items: z.array(z.string()),
    ordered: z.boolean().optional()
  }),
  component: ({ props }) => {
    const items = (props.items ?? []).map((x, i) => <li key={i}>{x}</li>)
    return props.ordered ? <ol className={s.list}>{items}</ol> : <ul className={s.list}>{items}</ul>
  }
})

export const Button = defineComponent({
  name: 'Button',
  description: 'Botón. Sin acción, al pulsarlo envía su texto al chat',
  props: z.object({
    label: z.string(),
    action: action().optional(),
    variant: z.enum(['primary', 'secondary', 'danger']).optional()
  }),
  component: function KywaiButton({ props }) {
    const trigger = useTriggerAction()
    const streaming = useIsStreaming()
    const [used, setUsed] = useState(false)
    return (
      <button
        type="button"
        className={cx(s.button, s[`btn_${props.variant ?? 'secondary'}`], used && s.used)}
        disabled={streaming || used}
        onClick={() => {
          // Un clic basta: el botón queda pulsado para no mandar dos veces lo mismo.
          setUsed(true)
          void trigger(props.label, undefined, props.action as Parameters<typeof trigger>[2])
        }}
      >
        {props.label}
      </button>
    )
  }
})

export const Buttons = defineComponent({
  name: 'Buttons',
  description: 'Fila de botones',
  props: z.object({ buttons: z.array(Button.ref) }),
  component: ({ props, renderNode }) => <div className={s.buttons}>{renderNode(props.buttons)}</div>
})

const leaf = z.union([Text.ref, Callout.ref, Stats.ref, Table.ref, BarChart.ref, Progress.ref, List.ref, Buttons.ref])

export const Section = defineComponent({
  name: 'Section',
  description: 'Bloque con título dentro de una tarjeta',
  props: z.object({
    title: z.string(),
    children: z.array(leaf)
  }),
  component: ({ props, renderNode }) => (
    <section className={s.section}>
      <h4 className={s.sectionTitle}>{props.title}</h4>
      <div className={s.stack}>{renderNode(props.children)}</div>
    </section>
  )
})

export const Columns = defineComponent({
  name: 'Columns',
  description: 'Secciones lado a lado (para comparar)',
  props: z.object({ children: z.array(Section.ref) }),
  component: ({ props, renderNode }) => <div className={s.columns}>{renderNode(props.children)}</div>
})

export const Card = defineComponent({
  name: 'Card',
  description: 'La tarjeta que lo contiene todo',
  props: z.object({
    children: z.array(z.union([leaf, Section.ref, Columns.ref])),
    title: z.string().optional(),
    subtitle: z.string().optional()
  }),
  component: ({ props, renderNode }) => (
    <div className={s.card}>
      {(props.title || props.subtitle) && (
        <header className={s.cardHead}>
          {props.title && <h3 className={s.cardTitle}>{props.title}</h3>}
          {props.subtitle && <span className={s.muted}>{props.subtitle}</span>}
        </header>
      )}
      <div className={s.stack}>{renderNode(props.children)}</div>
    </div>
  )
})

export const kywaiLibrary = createLibrary({
  components: [Card, Section, Columns, Text, Callout, Stats, Stat, Table, BarChart, Progress, List, Buttons, Button],
  root: 'Card'
})
