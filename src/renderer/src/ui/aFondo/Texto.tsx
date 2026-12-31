import { createContext, lazy, Suspense, useContext, useMemo, type ReactNode } from 'react'
import { FileCode2, FileText } from 'lucide-react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { citasAEnlaces, leerEnlaceCita, type AFondoCita } from '@shared/aFondo'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import md from '../common/MarkdownView.module.css'
import s from './AFondo.module.css'
import { nombreDe } from './nombreDe'

// Mermaid pesa: solo se carga con el primer diagrama.
const Diagrama = lazy(() => import('./Diagrama').then((m) => ({ default: m.Diagrama })))

const Abrir = createContext<(c: AFondoCita) => void>(() => undefined)
const plugins = [remarkGfm]

/** La ficha de un archivo citado: al pulsarla se ven esas líneas. */
export function Cita({ cita }: { cita: AFondoCita }) {
  const abrir = useContext(Abrir)
  const lineas = cita.desde ? (cita.hasta && cita.hasta > cita.desde ? `${cita.desde}-${cita.hasta}` : `${cita.desde}`) : ''
  const Icono = /\.(md|mdx|txt|rst)$/i.test(cita.ruta) ? FileText : FileCode2
  // El nombre es lo que se busca con la vista; la carpeta se recorta si no cabe.
  const corte = cita.ruta.lastIndexOf('/') + 1
  const nombre = nombreDe(cita.ruta)
  return (
    <button type="button" className={s.cita} title={nombre} aria-label={lineas ? t('Ver {ruta}, líneas {lineas}', { ruta: nombre, lineas }) : t('Ver {name}', { name: nombre })} onClick={() => abrir(cita)}>
      <Icono size={12} aria-hidden="true" />
      {corte > 0 && <span className={s.citaCarpeta}>{cita.ruta.slice(0, corte)}</span>}
      <span>{nombre.slice(corte)}</span>
      {/* En un documento, las líneas de su texto no dicen nada: basta la página. */}
      {lineas && nombre === cita.ruta && <span className={s.citaLineas}>{lineas}</span>}
    </button>
  )
}

const plano = (n: ReactNode): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(plano).join('') : '')

/** El texto de una página o una respuesta: Markdown con citas y diagramas. `prefijo` separa los apartados de cada texto. */
export function Texto({ texto, prefijo, onCita }: { texto: string; prefijo: string; onCita: (c: AFondoCita) => void }) {
  const fuente = useMemo(() => citasAEnlaces(texto), [texto])
  const componentes = useMemo<Components>(
    () => ({
      h2: ({ node, children }) => <h2 id={`${prefijo}-apartado-${node?.position?.start.line ?? 0}`}>{children}</h2>,
      a: ({ href, children }) => {
        const cita = leerEnlaceCita(href)
        if (cita) return <Cita cita={cita} />
        return /^https?:/i.test(href ?? '') ? (
          <a href={href} target="_blank" rel="noreferrer noopener">
            {children}
          </a>
        ) : (
          <>{children}</>
        )
      },
      // Una imagen de un texto que sale de código ajeno avisaría a su servidor al abrirla: no se carga ninguna.
      img: () => null,
      table: ({ node: _n, ...p }) => (
        <div className={md.tableWrap}>
          <table {...p} />
        </div>
      ),
      pre: ({ children }) => {
        const hijo = (Array.isArray(children) ? children[0] : children) as { props?: { className?: string; children?: ReactNode } } | undefined
        if (!/language-mermaid/.test(hijo?.props?.className ?? '')) return <pre>{children}</pre>
        return (
          <Suspense fallback={<div className={s.diagrama} />}>
            <Diagrama codigo={plano(hijo?.props?.children).trim()} />
          </Suspense>
        )
      }
    }),
    [prefijo]
  )
  return (
    <Abrir.Provider value={onCita}>
      <div className={cx(md.md, s.texto)}>
        <Markdown remarkPlugins={plugins} components={componentes}>
          {fuente}
        </Markdown>
      </div>
    </Abrir.Provider>
  )
}

export function Citas({ rutas, onCita }: { rutas: string[]; onCita: (c: AFondoCita) => void }) {
  return (
    <Abrir.Provider value={onCita}>
      {rutas.map((ruta) => (
        <Cita key={ruta} cita={{ ruta }} />
      ))}
    </Abrir.Provider>
  )
}
