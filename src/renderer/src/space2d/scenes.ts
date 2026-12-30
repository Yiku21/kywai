// La versión 2D de cada tema: qué decorado dibujar y con qué colores. Si existe la ilustración del tema en
// assets/espacio2d/<carpeta>/ (fondo.webp, fondo-noche.webp, delante.webp, plataforma.webp, percha.webp), se usa esa;
// si no, se dibuja el decorado de su familia con código (SVG). Para cambiar el dibujo de un tema basta con poner o
// cambiar esas imágenes: el encargo con tamaños y nombres está en assets/espacio2d/LEEME.md.
import type { ThemeId } from '@/lib/theme'

export type Family = 'ciudad' | 'oficina'

export interface Look {
  family: Family
  /** Cielo o fondo, de arriba abajo. */
  sky: [string, string]
  /** Suelo, de delante (abajo) a lejos. */
  ground: [string, string]
  /** Color de la luz del tema: líneas de la cotorra, brillos, ventanas. */
  accent: string
  /** Segundo color (detalles). */
  accent2: string
  /** Texto y fondo de las etiquetas. */
  ink: string
  pill: string
  /** Plataforma donde se pone cada agente: [arriba, abajo, borde]. */
  plat: [string, string, string]
}

const city = (sky: [string, string], ground: [string, string], accent: string, accent2: string, light = false): Look => ({
  family: 'ciudad',
  sky,
  ground,
  accent,
  accent2,
  ink: light ? '#24262e' : '#eef2ff',
  pill: light ? 'rgba(255,255,255,0.86)' : 'rgba(10,14,30,0.78)',
  plat: light ? ['#ffffff', '#cfd6e4', accent] : ['#2a3150', '#141a30', accent]
})

const LOOKS: Record<ThemeId, Look> = {
  clasico: city(['#080c22', '#1b2154'], ['#141a3d', '#222a5e'], '#3f7bff', '#8b5cff'),
  marfil: city(['#efe7d6', '#fbf7ee'], ['#e6dcc6', '#d9ccb0'], '#2f8f68', '#d4a24a', true),
  oficina: {
    family: 'oficina', sky: ['#dff0fb', '#f6fafc'], ground: ['#d9dde3', '#c6ccd4'], accent: '#3f7bff', accent2: '#2f8f68',
    ink: '#1d2430', pill: 'rgba(255,255,255,0.9)', plat: ['#f4f6f9', '#c3cad4', '#3f7bff']
  },
  sede: {
    family: 'oficina', sky: ['#0a1022', '#1a2442'], ground: ['#1c2230', '#252c3c'], accent: '#ffcf6b', accent2: '#5fb8ff',
    ink: '#eef2ff', pill: 'rgba(14,18,30,0.84)', plat: ['#2e3546', '#1a1f2c', '#ffcf6b']
  }
}

/** La carpeta de imágenes del tema (la Ciudad digital tiene una por color: ciudad-<color>). */
export function sceneFolder(theme: ThemeId): string {
  return LOOKS[theme].family === 'ciudad' ? `ciudad-${theme}` : theme
}

/** Cómo se ve el tema en 2D. */
export function lookFor(theme: ThemeId): Look {
  return LOOKS[theme]
}

/** Si la interfaz del tema es clara (para la sombra y el contraste de las etiquetas). */
export function isLight(look: Look): boolean {
  const hex = look.sky[1].replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return (r * 299 + g * 587 + b * 114) / 1000 > 150
}
