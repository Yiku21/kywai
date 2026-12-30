// La app de verdad: main.tsx la importa cuando ya está cargado el diccionario del idioma (lib/langPack.ts).
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/fonts.css'
import './styles/tokens.css'
import './styles/theme-liquido.css'
import './styles/themes.css'
import './styles/theme-petroleo.css'
import './styles/motion.css'
import { App } from './App'
import { ChatPaneApp } from './ui/pane/ChatPaneApp'
import { AppGuard } from './ui/space/ViewGuard'
import { boundChat } from './lib/chatPane'
import { applyTheme, storedTheme } from './lib/theme'
import { applyLang } from './lib/i18n'
import { useCowork } from './store/cowork'
import { startDialogMotion } from './lib/dialogMotion'
import { startCalmSync } from './lib/motion'
import { startTouchFeedback } from './lib/touchFeedback'
import { startDetalles } from './lib/detallesGlobales'
import { startTransiciones } from './lib/transiciones'
import { startMovimientoPremium } from './lib/movimientoPremium'
import { startAwayPause } from './lib/awayPause'
import { applyAcento } from './lib/acento'

// Acceso de depuración en desarrollo.
if (import.meta.env.DEV) (window as unknown as { __cowork: typeof useCowork }).__cowork = useCowork

// El tema de este dispositivo, antes de pintar nada (sin parpadeo).
applyTheme(storedTheme())
// Su color de acento (Ajustes → Apariencia → Color de acento): cobre de fábrica.
applyAcento()
// El idioma de este dispositivo (atributo lang de la página).
applyLang()
// Las ventanas se van con suavidad (las entradas las hace styles/motion.css).
startDialogMotion()
startCalmSync()
// Detalles finos en toda la interfaz: iconos que se cruzan, pulso de «hecho», listas que se estiran, imágenes que se
// descubren y ventanas que crecen desde el clic (lib/detallesGlobales.ts).
startDetalles()
// Transiciones: pestañas cuya marca se desliza, cuadrículas que se reordenan al filtrar, listas en cascada, insignias
// que saltan, borde con luz en las tarjetas, acordeones que empujan y cabeceras que se encogen (lib/transiciones.ts).
startTransiciones()
// Movimiento premium: pestañas que se funden, títulos que viajan de la lista a su detalle, barras de iconos que se
// amplían como un dock y listas de datos que desenfocan lo demás (lib/movimientoPremium.ts).
startMovimientoPremium()
// Onda al pulsar y resalte que se desliza entre filas (lib/touchFeedback.ts).
startTouchFeedback()
// Los peluches y el 2D dejan de animarse mientras kywai no está delante (lib/awayPause.ts).
startAwayPause()

// Un archivo soltado fuera del chat no hace nada: si no, la ventana se iría a ese archivo
// (en el escritorio se quedaba en negro y en el navegador salía de kywai).
const isFileDrag = (e: DragEvent): boolean => Array.from(e.dataTransfer?.types ?? []).includes('Files')
window.addEventListener('dragover', (e) => {
  if (!isFileDrag(e) || e.defaultPrevented) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'none'
})
window.addEventListener('drop', (e) => {
  if (isFileDrag(e)) e.preventDefault()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* ?chatProject=…&chatConversation=…: solo ese chat (el de al lado o una ventana suelta). */}
    {/* Si algo falla al dibujar, sale un aviso con «Volver a abrir» en vez de una ventana en blanco. */}
    <AppGuard>{boundChat ? <ChatPaneApp /> : <App />}</AppGuard>
  </StrictMode>
)
