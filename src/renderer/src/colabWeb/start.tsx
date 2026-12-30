import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/fonts.css'
import '../styles/tokens.css'
import '../styles/theme-liquido.css'
import '../styles/themes.css'
import '../styles/theme-petroleo.css'
import '../styles/motion.css'
import { applyTheme, storedTheme } from '../lib/theme'
import { aparienciaDelPortal } from './apariencia'
import { applyLang } from '../lib/i18n'
import { ColabApp } from './ColabApp'
import { cargarAsistente } from './asistente'
import { chatWeb } from './chat'
import { registrarChatBarra } from '@/ui/space/pizarra/chatBarra'

// Desde el 19 dic 2026 («la interfaz de Google Colab hay que rehacerla también con el nuevo estilo»), Colab lleva
// el estilo de kywai.app y de Mi kywai: grafito y cobre, oscuro de fábrica. Siempre en oscuro, como Mi kywai (sin
// selector de claro/oscuro desde el 19 dic 2026), así las dos páginas se ven igual.
aparienciaDelPortal()
// El botón del chat de la barra solo existe donde alguien le dice cómo hablar con el chat (aquí, por el portal).
registrarChatBarra(chatWeb)
applyTheme(storedTheme())
applyLang()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ColabApp />
  </StrictMode>
)

// La barra para hablar con tus agentes: a qué proyecto de tu espacio va lo que pidas (y si están trabajando).
void cargarAsistente()
window.addEventListener('focus', () => void cargarAsistente())
