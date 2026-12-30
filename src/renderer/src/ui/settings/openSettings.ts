// Abrir Ajustes desde cualquier sitio (rueda ⚙, Ctrl+,, avisos, Conectores…). Va aparte de SettingsDialog.tsx para que
// quien solo abre Ajustes (la cabecera, la barra lateral, el chat) no cargue la ventana entera al arrancar: la ventana se
// carga la primera vez que se abre (App.tsx).
import { api } from '@/lib/api'
import { useCowork, type SettingsTab } from '@/store/cowork'

/** Qué sección abrir la próxima vez que se entre en una pestaña (p. ej. «Hablar con kywai» desde su aviso). */
let wantSection: string | null = null

/** La sección que pidió un aviso, una sola vez (la lee la pestaña al abrirse). */
export function takeWantedSection(): string | null {
  const want = wantSection
  wantSection = null
  return want
}

/** Página de Ko-fi del autor: «Apoyar kywai» la abre en el navegador para quien quiera invitar a un café. */
export const DONATE_URL = 'https://ko-fi.com/yilsander'

/** Abre (o cierra) la ventana de Ajustes desde cualquier sitio (rueda ⚙, Ctrl+,). Sin pestaña, abre solo la barra de secciones. */
export function openSettings(tab: SettingsTab | null = 'menu'): void {
  useCowork.setState({ settingsTab: tab })
}

/** Abre Ajustes → Sonido y voz con «Hablar con kywai» desplegado (desde el aviso de la voz sin configurar). */
export function openLiveVoiceSettings(): void {
  wantSection = 'talk'
  // Si General ya estaba abierta, se cierra y se vuelve a abrir para que la sección se despliegue.
  openSettings(null)
  setTimeout(() => openSettings('sound'), 0)
  let tries = 0
  const find = (): void => {
    const el = document.getElementById('ajustes-hablar-con-kywai')
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    else if (tries++ < 10) setTimeout(find, 60)
  }
  setTimeout(find, 60)
}

/** Abre una pestaña de Ajustes con una de sus secciones desplegada (desde Conectores: Slack, Teams…). */
export function openSettingsAt(tab: SettingsTab, section?: string): void {
  wantSection = section ?? null
  openSettings(null)
  setTimeout(() => openSettings(tab), 0)
  if (!section) return
  let tries = 0
  const find = (): void => {
    const el = document.getElementById(`ajustes-seccion-${section}`)
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    else if (tries++ < 10) setTimeout(find, 60)
  }
  setTimeout(find, 60)
}

/** Ctrl+, (⌘, en el Mac), como en otras apps. */
export function isSettingsKey(e: KeyboardEvent): boolean {
  return (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === ','
}

export function openDonate(): void {
  if (api) void api.openExternal(DONATE_URL).catch(() => {})
  else window.open(DONATE_URL, '_blank', 'noopener')
}
