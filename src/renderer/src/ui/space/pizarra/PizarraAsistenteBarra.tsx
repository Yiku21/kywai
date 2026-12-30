// La barra del asistente de kywai (abajo, como la de IA de Miro): sugerencias y una caja para pedirle algo a kywai.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FileText, LoaderCircle, MessageSquare, Paperclip, Send, X } from 'lucide-react'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { LogoMark } from '../../header/LogoMark'
import { SUGERENCIAS } from './pizarraAsistente'
import s from './PizarraAsistenteBarra.module.css'

interface Props {
  /** kywai está haciendo algo ahora (un agente trabajando en el chat). */
  trabajando: boolean
  /** Con solo ver, el asistente solo puede leer y contestar. */
  soloLectura: boolean
  /** Manda la petición, con las fotos y archivos adjuntos. Devuelve false si no se pudo (sin proyecto, sin conexión…). */
  alEnviar: (peticion: string, archivos: File[]) => Promise<boolean>
  alCerrar: () => void
  /** Estado de la voz en directo (el logo de la barra la enciende y la cuelga). Sin esto, el logo es solo adorno. */
  voz?: { activa: boolean; conectando: boolean; alPulsar: () => void }
  /** El chat con los agentes (solo en la web): su botón, lo que avisa y el panel que se despliega encima de la barra. */
  chat?: { abierto: boolean; alternar: () => void; necesita: boolean; nuevos: number; panel: ReactNode }
}

const CLAVE_PLEGADO = 'kywai.colab.asistente.plegado'
function leerPlegado(): boolean {
  try {
    return window.localStorage.getItem(CLAVE_PLEGADO) === '1'
  } catch {
    return false
  }
}

/** Lo que se puede adjuntar a un pedido: hasta seis archivos de 20 MB (lo que admite la subida al espacio). */
export const MAX_ADJUNTOS = 6
export const MAX_ADJUNTO_MB = 20

/** La miniatura de una foto adjunta (se libera al quitarla o al enviar). */
function Miniatura({ archivo }: { archivo: File }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!archivo.type.startsWith('image/') || typeof URL.createObjectURL !== 'function') return
    const u = URL.createObjectURL(archivo)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [archivo])
  return url ? <img src={url} alt="" className={s.miniatura} /> : <FileText size={16} aria-hidden="true" className={s.miniaturaIcono} />
}

export function PizarraAsistenteBarra({ trabajando, soloLectura, alEnviar, alCerrar, voz, chat }: Props) {
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [chips, setChips] = useState(true)
  // La barrita de arriba lo esconde (queda solo el logo de kywai para volver a abrirlo); se recuerda entre sesiones.
  const [plegado, setPlegado] = useState(leerPlegado)
  const plegar = (v: boolean): void => {
    setPlegado(v)
    try {
      window.localStorage.setItem(CLAVE_PLEGADO, v ? '1' : '0')
    } catch {
      /* sin almacenamiento: solo esta vez */
    }
  }
  const ref = useRef<HTMLInputElement>(null)
  const selector = useRef<HTMLInputElement>(null)
  const [adjuntos, setAdjuntos] = useState<File[]>([])
  const [aviso, setAviso] = useState('')
  const [encima, setEncima] = useState(false)
  // Pegar (Ctrl+V / Cmd+V), arrastrar o el clip: todo entra por aquí.
  const anadir = (nuevos: File[]): void => {
    if (!nuevos.length) return
    const grandes = nuevos.some((f) => f.size > MAX_ADJUNTO_MB * 1024 * 1024)
    const validos = nuevos.filter((f) => f.size > 0 && f.size <= MAX_ADJUNTO_MB * 1024 * 1024)
    const caben = [...adjuntos, ...validos].slice(0, MAX_ADJUNTOS)
    setAdjuntos(caben)
    setAviso(grandes || adjuntos.length + validos.length > MAX_ADJUNTOS ? t('Máximo {n} archivos de hasta {mb} MB cada uno.', { n: MAX_ADJUNTOS, mb: MAX_ADJUNTO_MB }) : '')
  }
  const hayArchivos = (dt: DataTransfer | null): boolean => !!dt && Array.from(dt.types ?? []).includes('Files')
  const enviar = async (): Promise<void> => {
    const v = texto.trim()
    if ((!v && adjuntos.length === 0) || enviando) return
    setEnviando(true)
    try {
      if (await alEnviar(v, adjuntos)) {
        setTexto('')
        setAdjuntos([])
        setAviso('')
      }
    } finally {
      setEnviando(false)
    }
  }
  if (plegado) {
    return (
      <button type="button" className={s.logoPlegado} onPointerDown={(e) => e.stopPropagation()} onClick={() => plegar(false)} aria-label={t('Abrir el asistente de kywai')} title={t('Abrir el asistente de kywai')}>
        <LogoMark size={30} />
        {trabajando && <span className={s.puntoTrabajando} aria-hidden="true" />}
      </button>
    )
  }
  return (
    <div
      className={cx(s.raiz, encima && s.raizEncima)}
      role="group"
      aria-label={t('Asistente de kywai')}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={(e) => {
        if (!hayArchivos(e.dataTransfer)) return
        e.preventDefault()
        e.stopPropagation()
        setEncima(true)
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={(e) => {
        if (!hayArchivos(e.dataTransfer)) return
        e.preventDefault()
        e.stopPropagation() // lo soltado en la barra es para kywai, no para la pizarra
        setEncima(false)
        anadir(Array.from(e.dataTransfer.files))
      }}
    >
      {chat?.abierto && chat.panel}
      <button type="button" className={s.barrita} onClick={() => plegar(true)} aria-label={t('Esconder el asistente')} title={t('Esconder el asistente')}>
        <span aria-hidden="true" />
      </button>
      {chips && (
        <div className={s.chipsFila}>
        <div className={s.chips}>
          {SUGERENCIAS.map((g) => (
            <button
              key={g.id}
              type="button"
              className={s.chip}
              onClick={() => {
                setTexto(g.peticion())
                ref.current?.focus()
              }}
            >
              {g.texto()}
            </button>
          ))}
        </div>
          <button type="button" className={s.chipCerrar} onClick={() => setChips(false)} aria-label={t('Ocultar las sugerencias')} title={t('Ocultar las sugerencias')}>
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
      {trabajando && (
        <div className={s.trabajando} role="status">
          <LoaderCircle size={13} className={s.giro} aria-hidden="true" /> {t('kywai está trabajando… verás los cambios aparecer aquí.')}
        </div>
      )}
      {(adjuntos.length > 0 || aviso) && (
        <div className={s.adjuntos}>
          {adjuntos.map((f, i) => (
            <span key={`${f.name}-${i}`} className={s.adjunto}>
              <Miniatura archivo={f} />
              <span className={s.adjuntoNombre}>{f.name}</span>
              <button type="button" className={s.adjuntoQuitar} onClick={() => setAdjuntos(adjuntos.filter((_, j) => j !== i))} aria-label={t('Quitar {name}', { name: f.name })} title={t('Quitar {name}', { name: f.name })}>
                <X size={12} aria-hidden="true" />
              </button>
            </span>
          ))}
          {aviso && <span className={s.adjuntosAviso} role="status">{aviso}</span>}
        </div>
      )}
      <div className={s.caja}>
        {voz ? (
          <button
            type="button"
            className={cx(s.icono, s.iconoVoz, voz.activa && s.iconoVozOn, voz.conectando && s.iconoVozConectando)}
            onClick={voz.alPulsar}
            aria-pressed={voz.activa}
            aria-label={voz.activa ? t('Colgar la conversación por voz') : t('Hablar con kywai por voz')}
            title={voz.activa ? t('Colgar la conversación por voz') : t('Hablar con kywai: conversación por voz en directo. Le puedes interrumpir y te cuenta cómo va el trabajo.')}
          >
            <LogoMark size={26} />
          </button>
        ) : (
          <span className={s.icono} aria-hidden="true">
            <LogoMark size={26} />
          </span>
        )}
        <input
          ref={ref}
          className={s.campo}
          value={texto}
          maxLength={2000}
          placeholder={soloLectura ? t('Pregúntale algo a kywai sobre esta pizarra…') : t('Pídele algo a kywai: lo hará aquí mismo…')}
          aria-label={t('Pídele algo a kywai')}
          onChange={(e) => setTexto(e.target.value)}
          onFocus={() => setChips(true)}
          onPaste={(e) => {
            // Una foto o un archivo pegado (captura, copiar un archivo…) se adjunta; el texto pegado entra como siempre.
            const files = Array.from(e.clipboardData?.files ?? [])
            if (files.length === 0) return
            e.preventDefault()
            anadir(files)
          }}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void enviar()
            }
          }}
        />
        <input
          ref={selector}
          type="file"
          multiple
          hidden
          data-testid="asistente-archivos"
          onChange={(e) => {
            anadir(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        {chat && (
          <button
            type="button"
            className={cx(s.cerrar, s.chatBoton, chat.abierto && s.chatBotonOn)}
            onClick={chat.alternar}
            aria-pressed={chat.abierto}
            aria-label={t('Chat con tus agentes')}
            title={chat.necesita ? t('Un agente espera tu respuesta') : t('Chat con tus agentes: lo que contestan, lo que preguntan y cómo contestarles')}
          >
            <MessageSquare size={16} aria-hidden="true" />
            {(chat.necesita || chat.nuevos > 0) && (
              <span className={cx(s.chatAviso, chat.necesita && s.chatAvisoUrgente)} aria-hidden="true">
                {chat.necesita ? '!' : chat.nuevos > 9 ? '9+' : chat.nuevos}
              </span>
            )}
          </button>
        )}
        <button type="button" className={s.cerrar} onClick={() => selector.current?.click()} aria-label={t('Adjuntar fotos o archivos')} title={t('Adjuntar fotos o archivos')}>
          <Paperclip size={16} aria-hidden="true" />
        </button>
        <button type="button" className={cx(s.enviar, (texto.trim() || adjuntos.length > 0) && s.enviarOn)} disabled={(!texto.trim() && adjuntos.length === 0) || enviando} onClick={() => void enviar()} aria-label={t('Enviar a kywai')} title={t('Enviar a kywai')}>
          {enviando ? <LoaderCircle size={15} className={s.giro} aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
        </button>
        <button type="button" className={s.cerrar} onClick={alCerrar} aria-label={t('Ocultar el asistente')} title={t('Ocultar el asistente')}>
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

