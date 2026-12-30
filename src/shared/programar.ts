// Programar sin el contexto de marketing (3 dic 2026: «desde que dijimos que kywai sería de marketing, la parte de
// crear software está fatal, más lenta y más tonta»). Desde la bienvenida con especialistas (1.196.0) y sus paquetes de
// habilidades (1.215.0), cada especialista es una copia de su motor (Claude, Codex, Gemini…) que en CADA encargo lleva
// su oficio de marketing: sus reglas, hasta 15 000 caracteres de habilidades enteras y la lista de su paquete con «lee
// entera la que encaje antes de empezar». Su ficha («crear o rehacer una página web», «arreglar velocidad y diseño»)
// atraía las tareas de código. Y desde 1.210.0 un mensaje directo de 80 letras o menos («hazme una app de tareas en
// React») iba con razonamiento bajo también en Hermes, Gemini y el catálogo.
//
// Aquí está lo puro: qué es programar. Los especialistas de marketing se quitaron de kywai el 15 dic 2026 (están en el
// repo kywai-marketing); los que ya se crearon siguen trabajando como su motor, sin oficio.
import { taskCategory } from './taskCategory'

/** Habla de redes o de publicar: entonces «página» o «app» no es programar («la página de Facebook», «la app de Instagram»). */
const SOCIAL = /\b(instagram|facebook|tiktok|linkedin|youtube|whatsapp|twitter|threads|pinterest|post|posts|reel|reels|historia|historias|stories|carrusel|publicaci[oó]n|publicaciones|publicar|anuncio|anuncios|campa[nñ]a|seguidores|hashtags?)\b/

/** ¿Es trabajo de programar (código, scripts, apps o webs)? Mira el título y la descripción, como taskCategory. */
export function isProgramming(title: string, description = ''): boolean {
  const c = taskCategory(title, description)
  if (c !== 'code' && c !== 'web') return false
  return !SOCIAL.test(`${title}\n${description}`.toLowerCase())
}
