/**
 * Prioridad baja para el trabajo pesado de fondo (ComfyUI, ffmpeg, voces, renders del estudio de vídeo).
 *
 * Nació el 26 nov 2026 en el PC Windows del dueño (24 hilos): con una tanda de vídeos en marcha, ComfyUI en modo CPU
 * (~13 hilos) y el script del estudio de vídeo (~4 hilos) llevaban la CPU al 91-97 % y la interfaz de kywai daba saltos
 * (la tarjeta gráfica estaba al 0 %). Esos programas arrancaban con prioridad normal, la misma que la ventana de kywai,
 * y la repartían a medias. Con prioridad baja el sistema atiende primero a la interfaz y deja a los trabajos lo que
 * sobra: tardan casi lo mismo si el equipo está libre y no frenan el chat si no lo está.
 *
 * El proceso hijo hereda la prioridad de su padre, así que basta con bajar la del programa que lanzamos (un navegador
 * o un ffmpeg que arranque después ya nace con ella). Si algo falla (el programa ya terminó, el sistema no lo deja)
 * no pasa nada: sigue con la normal. `KYWAI_JOBS_NORMAL_PRIORITY=1` lo apaga.
 */
import { constants, setPriority } from 'node:os'

/** Baja la prioridad del proceso `pid` a «por debajo de lo normal». true si se pudo. */
export function lowerPriority(pid: number | undefined): boolean {
  if (!pid || process.env.KYWAI_JOBS_NORMAL_PRIORITY === '1') return false
  try {
    setPriority(pid, constants.priority.PRIORITY_BELOW_NORMAL)
    return true
  } catch {
    return false
  }
}
