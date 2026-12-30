import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { AtSign, Check, ChevronRight, FileSearch, FolderPlus, LayoutGrid, Plug, Search, Settings2, Upload } from 'lucide-react'
import type { Artifact, CoworkApi } from '@shared/types'
import type { ConnectedConnector } from '@shared/connectors'
import { FUNCION_CATS, buscarFunciones, funcionCommand, type Funcion } from '@shared/funciones'
import { t } from '@/lib/i18n'
import { cx, errorText } from '../common/util'
import { FileTypeIcon } from '../common/icons'
import { CommandGlyph } from './commandIcons'
import s from './MasMenu.module.css'

/** La app de Google Drive en Composio (Ajustes → Conectores). */
export const DRIVE_SLUG = 'googledrive'

type Sub = 'entregas' | 'funciones' | 'conectores'

/** Atajo de «Subir» (como Ctrl+U en Claude): en Mac, Cmd+U. */
export const isUploadShortcut = (e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): boolean =>
  (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'u'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

/**
 * El menú «+» de la caja de escribir (26 dic 2026, tomando como modelo el «+» de Claude): en un solo sitio todo lo
 * que se puede añadir a un mensaje. Arriba lo que se adjunta (subir, tus entregas, Google Drive, una carpeta); en medio
 * las funciones y los conectores, cada uno con su submenú a la derecha; abajo, el modo Investigación. Sustituye al
 * botón «Funciones» y al clip, que iban por separado.
 */
export function MasMenu({
  api,
  canAttach,
  uploadTitle,
  artifacts,
  onUpload,
  onEntrega,
  onFolder,
  folderName,
  onDrive,
  onChooseFuncion,
  research,
  onResearch,
  onManageConnectors,
  onClose
}: {
  api: CoworkApi | null
  canAttach: boolean
  /** Por qué no se puede subir (demo, sin motor), si no se puede. */
  uploadTitle: string | null
  /** Lo que ya hicieron los agentes en este proyecto, lo más nuevo primero. */
  artifacts: Artifact[]
  onUpload: () => void
  onEntrega: (a: Artifact) => void
  /** Elegir la carpeta del proyecto (solo en la app de escritorio, con un proyecto abierto). */
  onFolder: (() => void) | null
  /** La carpeta que ya tiene el proyecto, si tiene. */
  folderName: string | null
  /** Con Google Drive conectado: el cuadro se prepara para pedir algo de Drive. */
  onDrive: () => void
  onChooseFuncion: (fn: Funcion) => void
  research: boolean
  onResearch: () => void
  onManageConnectors: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [sub, setSub] = useState<Sub | null>(null)
  const [query, setQuery] = useState('')
  const [connected, setConnected] = useState<ConnectedConnector[] | null>(null)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)
  const funcs = useMemo(() => buscarFunciones(query, null), [query])

  // Las apps conectadas (para Google Drive y el submenú Conectores). Sin cuenta o sin red, se queda en «sin conectar».
  useEffect(() => {
    if (!api?.connectorsList) {
      setConnected([])
      return
    }
    let alive = true
    api
      .connectorsList('')
      .then((st) => alive && setConnected(st.status === 'ok' ? st.connected : []))
      .catch(() => alive && setConnected([]))
    return () => {
      alive = false
    }
  }, [api])

  // Escape (primero cierra el submenú) o un clic fuera lo cierran. El botón «+» lo abre y lo cierra él mismo.
  useEffect(() => {
    // Al cerrar, el foco vuelve a la fila del submenú o al botón «+» (no se queda perdido en la página).
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (sub) {
        setSub(null)
        ref.current?.querySelector<HTMLElement>(`[data-sub="${sub}"]`)?.focus()
      } else {
        onClose()
        document.querySelector<HTMLElement>('[data-mas-toggle]')?.focus()
      }
    }
    // Un clic en el chat de al lado (otra ventana dentro de esta) no llega aquí como clic: la ventana pierde el foco.
    const onBlur = (): void => onClose()
    const onDown = (e: PointerEvent): void => {
      const el = e.target as Element | null
      if (ref.current?.contains(el) || el?.closest('[data-mas-toggle]')) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('blur', onBlur)
    }
  }, [sub, onClose])

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-top]:not([disabled])')?.focus()
  }, [])

  const drive = connected?.find((c) => c.slug === DRIVE_SLUG && c.status === 'active') ?? null

  async function connectDrive(): Promise<void> {
    if (!api?.connectorsConnect) {
      onManageConnectors()
      return
    }
    setConnecting(true)
    setConnectError(null)
    try {
      const r = await api.connectorsConnect(DRIVE_SLUG)
      if ('url' in r) void api.openExternal(r.url)
      else setConnectError(r.error)
    } catch (e) {
      setConnectError(errorText(e))
    } finally {
      setConnecting(false)
    }
  }

  // Flechas arriba y abajo entre las opciones; a la derecha abre el submenú y a la izquierda vuelve.
  function onMenuKey(e: ReactKeyboardEvent<HTMLDivElement>): void {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[data-top]:not([disabled])') ?? [])
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = items.length
      items[e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n]?.focus()
    } else if (e.key === 'ArrowRight') {
      const k = (document.activeElement as HTMLElement | null)?.dataset.sub as Sub | undefined
      if (!k) return
      e.preventDefault()
      setSub(k)
      requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-panel="${k}"] input, [data-panel="${k}"] [role="menuitem"]`)?.focus())
    }
  }

  function onSubKey(e: ReactKeyboardEvent<HTMLDivElement>, k: Sub): void {
    // Las teclas del submenú no llegan al menú de fuera (que movería el foco por las opciones de la izquierda).
    if (e.key.startsWith('Arrow')) e.stopPropagation()
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'))
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = items.length
      if (!n) return
      items[e.key === 'ArrowDown' ? (i + 1) % n : i <= 0 ? n - 1 : i - 1]?.focus()
    } else if (e.key === 'ArrowLeft' && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault()
      setSub(null)
      ref.current?.querySelector<HTMLElement>(`[data-sub="${k}"]`)?.focus()
    }
  }

  const row = (k: Sub, icon: ReactNode, label: string, extra?: ReactNode): ReactNode => (
    <button
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      aria-expanded={sub === k}
      data-sub={k}
      data-top=""
      className={cx(s.item, sub === k && s.itemOn)}
      onMouseEnter={() => setSub(k)}
      onFocus={() => sub && sub !== k && setSub(null)}
      onClick={() => setSub(sub === k ? null : k)}
    >
      <span className={s.icon} aria-hidden="true">
        {icon}
      </span>
      <span className={s.label}>{label}</span>
      {extra}
      <ChevronRight size={15} className={s.chev} aria-hidden="true" />
    </button>
  )

  const plain = (icon: ReactNode, label: string, onClick: () => void, opts: { disabled?: boolean; hint?: ReactNode; title?: string } = {}): ReactNode => (
    <button
      type="button"
      role="menuitem"
      data-top=""
      className={s.item}
      disabled={opts.disabled}
      title={opts.title}
      onMouseEnter={() => setSub(null)}
      onFocus={() => setSub(null)}
      onClick={onClick}
    >
      <span className={s.icon} aria-hidden="true">
        {icon}
      </span>
      <span className={s.label}>{label}</span>
      {opts.hint}
    </button>
  )

  return (
    <div ref={ref} className={s.menu} role="menu" aria-label={t('Añadir al mensaje')} onKeyDown={onMenuKey} data-testid="mas-menu">
      {plain(<Upload size={17} />, t('Subir archivos'), onUpload, {
        disabled: !canAttach,
        title: uploadTitle ?? undefined,
        hint: <kbd className={s.kbd}>{isMac ? '⌘U' : 'Ctrl+U'}</kbd>
      })}
      {row('entregas', <AtSign size={17} />, t('Tus entregas'))}
      <div className={s.itemWrap} onMouseEnter={() => setSub(null)}>
        <button
          type="button"
          role="menuitem"
          data-top=""
          className={s.item}
          disabled={!drive}
          onFocus={() => setSub(null)}
          onClick={onDrive}
          title={drive ? t('Pide en el chat lo que quieras de tu Google Drive') : t('Conecta Google Drive para usar sus archivos')}
        >
          <span className={s.icon} aria-hidden="true">
            <DriveGlyph />
          </span>
          <span className={cx(s.label, s.wrap)}>{t('Agregar desde Google Drive')}</span>
        </button>
        {connected && !drive && (
          <button type="button" className={s.connect} onClick={() => void connectDrive()} disabled={connecting}>
            {connecting ? t('Abriendo…') : t('Conectar')}
          </button>
        )}
      </div>
      {connectError && <p className={s.error} role="alert">{connectError}</p>}
      {onFolder &&
        plain(<FolderPlus size={17} />, folderName ? t('Cambiar carpeta') : t('Agregar carpeta'), onFolder, {
          title: folderName ? t('Ahora trabajan en {name}', { name: folderName }) : t('Elige la carpeta en la que trabajan los agentes')
        })}
      <div className={s.sep} role="separator" />
      {row('funciones', <LayoutGrid size={17} />, t('Funciones'))}
      {row(
        'conectores',
        <Plug size={17} />,
        t('Conectores'),
        connected && connected.length > 0 ? (
          <span className={s.logos} aria-hidden="true">
            {connected.slice(0, 3).map((c) => (
              <AppLogo key={c.slug} app={c} />
            ))}
          </span>
        ) : null
      )}
      <div className={s.sep} role="separator" />
      <button
        type="button"
        role="menuitemcheckbox"
        data-top=""
        aria-checked={research}
        className={cx(s.item, research && s.itemChecked)}
        onMouseEnter={() => setSub(null)}
        onFocus={() => setSub(null)}
        onClick={onResearch}
        title={t('El equipo busca en varias fuentes, las contrasta y te da un informe con las fuentes citadas')}
      >
        <span className={s.icon} aria-hidden="true">
          <FileSearch size={17} />
        </span>
        <span className={s.label}>{t('Investigación')}</span>
        {research && <Check size={15} className={s.check} aria-hidden="true" />}
      </button>

      {sub === 'entregas' && (
        <div className={s.sub} data-panel="entregas" role="menu" aria-label={t('Tus entregas')} onKeyDown={(e) => onSubKey(e, 'entregas')}>
          {artifacts.length === 0 ? (
            <p className={s.empty}>{t('Aquí saldrá lo que hagan los agentes en este proyecto.')}</p>
          ) : (
            <div className={s.scroll}>
              {artifacts.slice(0, 30).map((a) => (
                <button key={a.id} type="button" role="menuitem" className={s.item} onClick={() => onEntrega(a)} title={a.relPath}>
                  <span className={s.icon} aria-hidden="true">
                    <FileTypeIcon name={a.name || a.relPath} size={16} />
                  </span>
                  <span className={s.label}>{a.name || a.relPath}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {sub === 'funciones' && (
        <div className={cx(s.sub, s.subWide)} data-panel="funciones" role="menu" aria-label={t('Funciones')} onKeyDown={(e) => onSubKey(e, 'funciones')}>
          <label className={s.search}>
            <Search size={14} aria-hidden="true" />
            <input
              id="mas-funciones-buscar"
              value={query}
              placeholder={t('Buscar funciones')}
              aria-label={t('Buscar una función')}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && funcs[0]) {
                  e.preventDefault()
                  onChooseFuncion(funcs[0])
                }
              }}
            />
          </label>
          <div className={s.scroll}>
            {funcs.length === 0 && <p className={s.empty}>{t('Nada con «{q}». Escríbelo con tus palabras en el chat y kywai lo hace.', { q: query })}</p>}
            {FUNCION_CATS.map((c) => {
              const items = funcs.filter((f) => f.cat === c.id)
              if (!items.length) return null
              return (
                <div key={c.id} role="group" aria-label={t(c.label)}>
                  <div className={s.group}>{t(c.label)}</div>
                  {items.map((fn) => {
                    const cmd = funcionCommand(fn)
                    return (
                      <button key={fn.command} id={`mas-funcion-${fn.command}`} type="button" role="menuitem" className={s.item} title={t(fn.blurb)} onClick={() => onChooseFuncion(fn)}>
                        <span className={s.icon} aria-hidden="true">
                          {cmd && <CommandGlyph icon={cmd.icon} />}
                        </span>
                        <span className={s.label}>{t(fn.title)}</span>
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {sub === 'conectores' && (
        <div className={s.sub} data-panel="conectores" role="menu" aria-label={t('Conectores')} onKeyDown={(e) => onSubKey(e, 'conectores')}>
          {connected === null ? (
            <p className={s.empty}>{t('Cargando…')}</p>
          ) : connected.length === 0 ? (
            <p className={s.empty}>{t('Aún no tienes apps conectadas. Conecta Gmail, Drive, GitHub, Notion y más para que los agentes trabajen con ellas.')}</p>
          ) : (
            <div className={s.scroll}>
              {connected.map((c) => (
                <div key={c.slug} role="menuitem" tabIndex={-1} className={cx(s.item, s.static)} title={c.status === 'active' ? t('Conectada') : t('Hay que volver a conectarla')}>
                  <span className={s.icon} aria-hidden="true">
                    <AppLogo app={c} />
                  </span>
                  <span className={s.label}>{c.name}</span>
                  {c.status !== 'active' && <span className={s.warn}>{t('Volver a conectar')}</span>}
                </div>
              ))}
            </div>
          )}
          <div className={s.sep} role="separator" />
          <button type="button" role="menuitem" className={s.item} onClick={onManageConnectors}>
            <span className={s.icon} aria-hidden="true">
              <Settings2 size={16} />
            </span>
            <span className={s.label}>{t('Agregar o administrar conectores')}</span>
          </button>
        </div>
      )}
    </div>
  )
}

function AppLogo({ app }: { app: { name: string; logo: string | null } }) {
  return app.logo ? <img className={s.logo} src={app.logo} alt="" /> : <span className={s.initial}>{app.name.slice(0, 1).toUpperCase()}</span>
}

/** El triángulo de Google Drive en sus tres colores de marca (es el logo de la app, no un color de la interfaz). */
function DriveGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 87.3 78" aria-hidden="true">
      <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
      <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" fill="#00ac47" />
      <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335" />
      <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
      <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
      <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
    </svg>
  )
}
