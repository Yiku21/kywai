// Mejora continua (15 dic 2026: «quiero que kywai se mejore solo; que siempre busque cómo mejorarse, encontrar
// fallos y corregirlos»). El repaso semanal (skillTuneUp.ts) ya mejoraba las habilidades y ahora saca también lecciones
// de cada proyecto, pero solo arrancaba si alguien escribía «/repasar-habilidades» una vez. Aquí se deja su rutina
// creada sola, una vez, para todo el que use kywai: los domingos de madrugada, en el proyecto con más uso reciente.
//
// - No cuesta nada si la semana fue bien: el repaso no despierta a ningún agente sin problemas que mirar.
// - Se crea UNA vez (queda apuntado en config.repasoAuto): si la borras o la pausas, kywai no la vuelve a poner.
// - `mejoraContinua: false` en config.json lo apaga del todo.
// - Las habilidades mejoradas quedan provisionales hasta que las confirmes; las lecciones valen ya (la memoria se
//   mantiene sola, como en Claude Projects) y cada una vuelve solo a su proyecto: nada sale del equipo ni pasa de un proyecto a otro.
import { getConfig, saveConfig } from './config'
import * as store from './projects'
import { createRoutine } from './routines'
import { reviewHome, TUNEUP_ROUTINE } from './skillTuneUp'

/** Al arrancar kywai: deja la rutina del repaso semanal si nunca se puso. Devuelve el proyecto donde se creó. */
export function ensureWeeklyReview(now = Date.now()): string | null {
  const cfg = getConfig()
  if (cfg.mejoraContinua === false || cfg.repasoAuto) return null
  const list = store.listProjects().flatMap((p) => {
    try {
      return [{ id: p.id, updatedAt: p.updatedAt, routines: store.getProject(p.id).routines ?? [] }]
    } catch {
      return []
    }
  })
  const home = reviewHome(list)
  if (!home.already && !home.projectId) return null // sin proyectos todavía: se intenta en el próximo arranque
  if (home.projectId) {
    try {
      createRoutine(home.projectId, { ...TUNEUP_ROUTINE, enabled: true }, now)
    } catch {
      return null // p. ej. el proyecto ya tiene 50 rutinas: se intenta en el próximo arranque
    }
  }
  cfg.repasoAuto = now
  saveConfig()
  return home.projectId
}
