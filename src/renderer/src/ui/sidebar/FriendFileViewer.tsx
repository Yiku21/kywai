import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, X } from 'lucide-react'
import { t } from '@/lib/i18n'
import { isTextual, previewKind, type PreviewKind } from '@/lib/preview'
import { useEscape } from '../common/hooks'
import { PreviewContent } from '../preview/FilePreview'
import s from './FriendFileViewer.module.css'
import { SeDibuja } from '../common/SeDibuja'

/** Hasta dónde se lee un archivo de texto para enseñarlo (más grande, mejor descargarlo). */
const TEXT_MAX = 5 * 1024 * 1024

/** Cómo se enseña un archivo del chat. Lo que necesita el proyecto (Office por LibreOffice) o podría ejecutar código
 *  (HTML) no se pinta: el HTML se ve como texto y lo demás queda en «Descargar». */
export function friendViewKind(name: string, mime?: string): PreviewKind {
  const kind = previewKind(name, mime)
  if (kind === 'office') return 'other'
  return kind
}

type Loaded = { status: 'loading' } | { status: 'ready'; text?: string; url?: string } | { status: 'error' }

/**
 * Un archivo del chat de Amigos, visto dentro de kywai (antes, pulsarlo abría «Guardar como»). Ocupa toda la ventana
 * con un velo detrás; las fotos salen enteras y lo demás (Markdown, texto, código, PDF, vídeo, hojas, Word,
 * presentaciones…) en un panel con el mismo visor que los archivos del proyecto. Arriba van el nombre, Descargar y
 * Cerrar. Se cierra con Esc, con la X o pulsando fuera.
 *   src: la dirección para verlo (las fotos, con ?ver=1); download: la de bajarlo tal cual.
 */
export function FriendFileViewer({
  src,
  download,
  name,
  mime,
  size,
  onClose
}: {
  src: string
  download: string
  name: string
  mime?: string
  size?: number
  onClose: () => void
}) {
  const close = useRef<HTMLButtonElement>(null)
  const kind = friendViewKind(name, mime)
  const image = kind === 'image'
  const [loaded, setLoaded] = useState<Loaded>(image || kind === 'other' ? { status: 'ready' } : { status: 'loading' })
  useEscape(true, onClose)
  useEffect(() => {
    // El foco va a Cerrar y, al salir, vuelve a lo que lo abrió en el chat.
    const before = document.activeElement as HTMLElement | null
    close.current?.focus()
    return () => before?.focus?.()
  }, [])
  useEffect(() => {
    if (image || kind === 'other') return
    const textual = isTextual(kind) && kind !== 'svg'
    if (textual && size && size > TEXT_MAX) return setLoaded({ status: 'ready' })
    // El archivo llega como descarga (application/octet-stream): se lee aquí y se le pone el tipo que le toca, así el
    // visor lo pinta sin pasar por «Guardar como».
    let alive = true
    let made: string | null = null
    fetch(download, { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const blob = await res.blob()
        if (!alive) return
        if (textual) {
          const text = await blob.slice(0, TEXT_MAX).text()
          if (alive) setLoaded({ status: 'ready', text })
          return
        }
        made = URL.createObjectURL(new Blob([blob], { type: typeFor(kind, name, mime) }))
        setLoaded({ status: 'ready', url: made })
      })
      .catch(() => alive && setLoaded({ status: 'error' }))
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [download, image, kind, mime, name, size])

  const content = image ? (
    <img className={s.image} src={src} alt={name} onClick={(e) => e.stopPropagation()} />
  ) : (
    <div className={s.panel} onClick={(e) => e.stopPropagation()}>
      {loaded.status === 'loading' ? (
        <SeDibuja forma="documento" label={t('Cargando contenido…')} />
      ) : loaded.status === 'error' ? (
        <div className={s.state} role="alert">
          <span>{t('No se pudo abrir el archivo')}</span>
          <a className={s.download} href={download} download={name}>
            <Download size={14} aria-hidden="true" />
            {t('Descargar')}
          </a>
        </div>
      ) : (
        <PreviewContent
          item={{ projectId: '', relPath: name, name, mime, size }}
          kind={kind === 'html' ? 'code' : kind}
          source={kind === 'html'}
          text={loaded.text}
          url={loaded.url}
          readOnly
        />
      )}
    </div>
  )

  return createPortal(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-label={name} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <header className={s.bar} onClick={(e) => e.stopPropagation()}>
        <span className={s.name} translate="no" title={name}>
          {name}
        </span>
        <a className={s.btn} href={download} download={name} title={t('Descargar')} aria-label={t('Descargar')}>
          <Download size={18} aria-hidden="true" />
        </a>
        <button ref={close} type="button" className={s.btn} onClick={onClose} title={t('Cerrar')} aria-label={t('Cerrar')}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      {content}
    </div>,
    document.body
  )
}

const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  ogv: 'video/ogg',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
  opus: 'audio/ogg'
}

/** El tipo con el que se pinta el archivo (el servidor lo manda como descarga, sin tipo). */
function typeFor(kind: PreviewKind, name: string, mime?: string): string {
  const ext = name.toLowerCase().split('.').pop() ?? ''
  if (TYPES[ext]) return TYPES[ext]
  if (mime && mime !== 'application/octet-stream') return mime
  return kind === 'pdf' ? 'application/pdf' : 'application/octet-stream'
}
