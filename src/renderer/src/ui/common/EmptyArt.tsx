import tareas from '@/assets/vacios/tareas.webp'
import tablero from '@/assets/vacios/tablero.webp'
import resultados from '@/assets/vacios/resultados.webp'
import archivos from '@/assets/vacios/archivos.webp'
import memoria from '@/assets/vacios/memoria.webp'
import rutinas from '@/assets/vacios/rutinas.webp'
import secretos from '@/assets/vacios/secretos.webp'
import mods from '@/assets/vacios/mods.webp'
import musica from '@/assets/vacios/musica.webp'
import u from './ui.module.css'

const ART = { tareas, tablero, resultados, archivos, memoria, rutinas, secretos, mods, musica }
export type EmptyArtId = keyof typeof ART

/**
 * La ilustración de un estado vacío: una imagen hecha con Nano Banana Pro (webp 320×320) en el mismo estilo para todas las
 * pantallas, en lugar de un icono suelto. Es decorativa: el texto de debajo dice lo que pasa.
 */
export function EmptyArt({ id, size = 132 }: { id: EmptyArtId; size?: number }) {
  return <img className={u.emptyArt} src={ART[id]} alt="" width={size} height={size} draggable={false} decoding="async" />
}
