// El chat de la barra de agentes (web de kywai Colab): un panel que se despliega sobre la barra con lo que contestan los agentes,
// lo que te preguntan (con sus opciones), el plan que espera tu visto bueno y los permisos, para contestarles sin salir de la pizarra.
import { useCallback, useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, LoaderCircle, Send, X } from 'lucide-react'
import type { AgentQuestionAnswer } from '@shared/types'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { esperaTuRespuesta, type ChatBarraApi, type ChatEstado, type ChatMensaje, type ChatPregunta } from './chatBarra'
import s from './PizarraChat.module.css'

/** Cada cuánto se mira el chat: rápido con el panel abierto, algo menos mientras los agentes trabajan, y poco si no pasa nada. */
const CADA_ABIERTO_MS = 3000
const CADA_TRABAJANDO_MS = 5000
const CADA_QUIETO_MS = 30_000

/**
 * Lee el chat del proyecto mientras haga falta: sin el panel abierto solo mientras los agentes trabajan (y una vez más al
 * terminar), para poder avisar de lo nuevo y de lo que espera tu respuesta.
 */
export function useChatBarra(api: ChatBarraApi | null, abierto: boolean, trabaja: boolean): { estado: ChatEstado | null; fallo: boolean; refrescar: () => Promise<void> } {
  const [estado, setEstado] = useState<ChatEstado | null>(null)
  const [fallo, setFallo] = useState(false)
  const vivo = useRef(true)
  const ultimoTrabaja = useRef(trabaja)

  const refrescar = useCallback(async (): Promise<void> => {
    if (!api) return
    const e = await api.cargar()
    if (!vivo.current) return
    setFallo(!e)
    if (e) setEstado(e)
  }, [api])

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
    }
  }, [])

  // Al abrirse el panel y al terminar el trabajo se mira ya; el resto, por turnos.
  useEffect(() => {
    if (!api) return
    const termino = ultimoTrabaja.current && !trabaja
    ultimoTrabaja.current = trabaja
    void refrescar()
    if (termino) {
      const id = window.setTimeout(() => void refrescar(), 2500)
      return () => window.clearTimeout(id)
    }
  }, [api, abierto, trabaja, refrescar])

  useEffect(() => {
    if (!api) return
    const cada = abierto ? CADA_ABIERTO_MS : trabaja ? CADA_TRABAJANDO_MS : CADA_QUIETO_MS
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') void refrescar()
    }, cada)
    return () => window.clearInterval(id)
  }, [api, abierto, trabaja, refrescar])

  return { estado, fallo, refrescar }
}

/** Lo que enseña el botón del chat: algo que espera tu respuesta, o cuántos mensajes nuevos de los agentes hay desde la última vez. */
export function avisoDelChat(estado: ChatEstado | null, visto: number): { necesita: boolean; nuevos: number } {
  const ms = estado?.mensajes ?? []
  return { necesita: ms.some(esperaTuRespuesta), nuevos: ms.filter((m) => m.autor === 'agente' && m.fecha > visto).length }
}

function Pregunta({ q, valor, alCambiar }: { q: ChatPregunta; valor: { elegidas: number[]; texto: string }; alCambiar: (v: { elegidas: number[]; texto: string }) => void }) {
  const alternar = (i: number): void => {
    if (q.varias) alCambiar({ ...valor, elegidas: valor.elegidas.includes(i) ? valor.elegidas.filter((x) => x !== i) : [...valor.elegidas, i] })
    else alCambiar({ elegidas: valor.elegidas[0] === i ? [] : [i], texto: '' })
  }
  return (
    <fieldset className={s.pregunta}>
      <legend>{q.pregunta}</legend>
      {q.opciones.map((o, i) => (
        <button key={`${i}-${o.texto}`} type="button" className={cx(s.opcion, valor.elegidas.includes(i) && s.opcionOn)} aria-pressed={valor.elegidas.includes(i)} onClick={() => alternar(i)}>
          <span className={s.opcionMarca} aria-hidden="true">{valor.elegidas.includes(i) && <Check size={12} />}</span>
          <span className={s.opcionTexto}>
            {o.texto}
            {o.recomendada && <em className={s.recomendada}>{t('Recomendada')}</em>}
            {o.detalle && <small>{o.detalle}</small>}
          </span>
        </button>
      ))}
      <input
        className={s.propia}
        value={valor.texto}
        maxLength={500}
        placeholder={t('Escribe tu propia respuesta…')}
        aria-label={t('Escribe tu propia respuesta…')}
        onChange={(e) => alCambiar({ elegidas: q.varias ? valor.elegidas : [], texto: e.target.value })}
        onKeyDown={(e) => e.stopPropagation()}
      />
    </fieldset>
  )
}

function Preguntas({ m, proyecto, api, alTerminar }: { m: ChatMensaje; proyecto: string; api: ChatBarraApi; alTerminar: () => void }) {
  const items = m.preguntas!.items
  const [vals, setVals] = useState(() => items.map(() => ({ elegidas: [] as number[], texto: '' })))
  const [enviando, setEnviando] = useState(false)
  const [fallo, setFallo] = useState(false)
  const respuestas = (): AgentQuestionAnswer[] =>
    items.map((q, i) => {
      const v = vals[i]
      const texto = v.texto.trim()
      if (q.varias) return v.elegidas.length || texto ? { choices: v.elegidas, ...(texto ? { text: texto } : {}) } : { skipped: true }
      if (texto) return { text: texto }
      return v.elegidas.length ? { choice: v.elegidas[0] } : { skipped: true }
    })
  const mandar = async (r: AgentQuestionAnswer[]): Promise<void> => {
    setEnviando(true)
    setFallo(false)
    const ok = await api.responder(proyecto, m.id, r)
    setEnviando(false)
    if (ok) alTerminar()
    else setFallo(true)
  }
  const algo = vals.some((v) => v.elegidas.length || v.texto.trim())
  return (
    <div className={s.tarjeta}>
      {items.map((q, i) => (
        <Pregunta key={i} q={q} valor={vals[i]} alCambiar={(v) => setVals(vals.map((x, j) => (j === i ? v : x)))} />
      ))}
      {fallo && <p className={s.fallo} role="alert">{t('No se pudo enviar. Inténtalo de nuevo.')}</p>}
      <div className={s.acciones}>
        <button type="button" className={s.primario} disabled={!algo || enviando} onClick={() => void mandar(respuestas())}>
          {enviando ? <LoaderCircle size={13} className={s.giro} aria-hidden="true" /> : <Send size={13} aria-hidden="true" />} {t('Enviar respuestas')}
        </button>
        <button type="button" className={s.secundario} disabled={enviando} onClick={() => void mandar(items.map(() => ({ skipped: true })))}>
          {t('Omitir')}
        </button>
      </div>
    </div>
  )
}

function Plan({ m, proyecto, api, alTerminar }: { m: ChatMensaje; proyecto: string; api: ChatBarraApi; alTerminar: () => void }) {
  const [enviando, setEnviando] = useState(false)
  const [fallo, setFallo] = useState(false)
  const plan = m.plan!
  const decidir = async (accion: 'aprobar' | 'rechazar'): Promise<void> => {
    setEnviando(true)
    setFallo(false)
    const ok = await api.plan(proyecto, m.id, accion)
    setEnviando(false)
    if (ok) alTerminar()
    else setFallo(true)
  }
  return (
    <div className={s.tarjeta}>
      <p className={s.tarjetaTitulo}>{t('Plan por aprobar')}</p>
      <ul className={s.tareas}>
        {plan.tareas.map((x, i) => (
          <li key={i}>
            {x.titulo}
            {x.agente && <small> · {x.agente}</small>}
          </li>
        ))}
      </ul>
      {plan.estado === 'pending' ? (
        <>
          {fallo && <p className={s.fallo} role="alert">{t('No se pudo enviar. Inténtalo de nuevo.')}</p>}
          <div className={s.acciones}>
            <button type="button" className={s.primario} disabled={enviando} onClick={() => void decidir('aprobar')}>
              <Check size={13} aria-hidden="true" /> {t('Aprobar y empezar')}
            </button>
            <button type="button" className={s.secundario} disabled={enviando} onClick={() => void decidir('rechazar')}>
              {t('Descartar')}
            </button>
          </div>
        </>
      ) : (
        <p className={s.estado}>{plan.estado === 'approved' ? t('Plan aprobado') : plan.estado === 'rejected' ? t('Plan descartado') : t('Plan revisado')}</p>
      )}
    </div>
  )
}

function Permiso({ m, proyecto, api, alTerminar }: { m: ChatMensaje; proyecto: string; api: ChatBarraApi; alTerminar: () => void }) {
  const [enviando, setEnviando] = useState(false)
  const [fallo, setFallo] = useState(false)
  const p = m.permiso!
  if (p.estado !== 'pending' || p.acciones.length === 0) return null
  const contestar = async (accion: string): Promise<void> => {
    setEnviando(true)
    setFallo(false)
    const ok = await api.permiso(proyecto, p.id, accion)
    setEnviando(false)
    if (ok) alTerminar()
    else setFallo(true)
  }
  return (
    <div className={s.tarjeta}>
      {fallo && <p className={s.fallo} role="alert">{t('No se pudo enviar. Inténtalo de nuevo.')}</p>}
      <div className={s.acciones}>
        {p.acciones.map((a, i) => (
          <button key={a.id} type="button" className={i === 0 ? s.primario : s.secundario} disabled={enviando} onClick={() => void contestar(a.id)}>
            {a.etiqueta}
          </button>
        ))}
      </div>
    </div>
  )
}

function Burbuja({ m, proyecto, api, alTerminar }: { m: ChatMensaje; proyecto: string; api: ChatBarraApi; alTerminar: () => void }) {
  return (
    <div className={cx(s.mensaje, m.autor === 'yo' && s.mio, m.error && s.error)} data-autor={m.autor}>
      <span className={s.quien}>{m.autor === 'yo' ? t('Tú') : m.nombre || 'kywai'}</span>
      {m.texto.trim() && (
        <div className={s.texto}>
          {m.autor === 'yo' ? m.texto : <Markdown remarkPlugins={[remarkGfm]} components={{ a: ({ node: _n, ...p }) => <a {...p} target="_blank" rel="noreferrer noopener" /> }}>{m.texto}</Markdown>}
          {m.escribiendo && <span className={s.escribiendo}>{t('Escribiendo…')}</span>}
        </div>
      )}
      {m.preguntas && (m.preguntas.contestada ? <p className={s.estado}>{t('Contestado')}</p> : <Preguntas m={m} proyecto={proyecto} api={api} alTerminar={alTerminar} />)}
      {m.plan && <Plan m={m} proyecto={proyecto} api={api} alTerminar={alTerminar} />}
      {m.permiso && <Permiso m={m} proyecto={proyecto} api={api} alTerminar={alTerminar} />}
    </div>
  )
}

interface Props {
  api: ChatBarraApi
  estado: ChatEstado | null
  fallo: boolean
  /** Los agentes están trabajando ahora. */
  trabajando: boolean
  refrescar: () => Promise<void>
  /** Manda lo que escribes tal cual a los agentes (sin el contexto de la pizarra: es una respuesta). */
  alEnviar: (texto: string) => Promise<boolean>
  alCerrar: () => void
}

export function PizarraChat({ api, estado, fallo, trabajando, refrescar, alEnviar, alCerrar }: Props) {
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [avisoEnvio, setAvisoEnvio] = useState(false)
  const lista = useRef<HTMLDivElement>(null)
  const ultimo = estado?.mensajes[estado.mensajes.length - 1]?.id
  // Baja al último mensaje cuando llega algo nuevo.
  useEffect(() => {
    const el = lista.current
    if (el) el.scrollTop = el.scrollHeight
  }, [ultimo, estado?.mensajes.length])

  const enviar = async (): Promise<void> => {
    const v = texto.trim()
    if (!v || enviando) return
    setEnviando(true)
    setAvisoEnvio(false)
    const ok = await alEnviar(v)
    setEnviando(false)
    if (ok) {
      setTexto('')
      window.setTimeout(() => void refrescar(), 1200)
    } else setAvisoEnvio(true)
  }

  return (
    <section className={s.panel} aria-label={t('Chat con tus agentes')} onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>
      <header className={s.cabecera}>
        <strong>{t('Chat con tus agentes')}</strong>
        {trabajando && (
          <span className={s.trabajando} role="status">
            <LoaderCircle size={12} className={s.giro} aria-hidden="true" /> {t('Los agentes están trabajando…')}
          </span>
        )}
        <button type="button" className={s.cerrar} onClick={alCerrar} aria-label={t('Cerrar el chat')} title={t('Cerrar el chat')}>
          <X size={15} aria-hidden="true" />
        </button>
      </header>
      <div ref={lista} className={s.lista}>
        {!estado && !fallo && (
          <p className={s.vacio} role="status">
            <LoaderCircle size={14} className={s.giro} aria-hidden="true" />
          </p>
        )}
        {!estado && fallo && (
          <p className={s.vacio} role="alert">
            {t('No se pudo cargar el chat.')}{' '}
            <button type="button" className={s.enlace} onClick={() => void refrescar()}>
              {t('Reintentar')}
            </button>
          </p>
        )}
        {estado && estado.mensajes.length === 0 && <p className={s.vacio}>{t('Aún no hay mensajes. Pídele algo a kywai y aquí verás qué contesta.')}</p>}
        {estado?.mensajes.map((m) => (
          <Burbuja key={m.id} m={m} proyecto={estado.proyecto} api={api} alTerminar={() => void refrescar()} />
        ))}
      </div>
      {avisoEnvio && <p className={s.fallo} role="alert">{t('No se pudo enviar. Inténtalo de nuevo.')}</p>}
      <div className={s.escribir}>
        <input
          className={s.campo}
          value={texto}
          maxLength={2000}
          placeholder={t('Escribe a tus agentes…')}
          aria-label={t('Escribe a tus agentes…')}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void enviar()
            }
          }}
        />
        <button type="button" className={cx(s.enviar, texto.trim() && s.enviarOn)} disabled={!texto.trim() || enviando} onClick={() => void enviar()} aria-label={t('Enviar')} title={t('Enviar')}>
          {enviando ? <LoaderCircle size={14} className={s.giro} aria-hidden="true" /> : <Send size={14} aria-hidden="true" />}
        </button>
      </div>
    </section>
  )
}
